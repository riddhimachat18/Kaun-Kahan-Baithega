#!/usr/bin/env bash
# Deploys kkb-gossip-live (Lambda + public function URL + S3 bucket for voice notes).
# Run from the repo root:  AWS_PROFILE=kkb-winterhacks bash services/gossip_live/deploy.sh
# Safe to run again: it updates the code instead of failing.
set -euo pipefail
REGION="${AWS_REGION:-ap-south-1}"
FN="kkb-gossip-live"
ROLE="kkb-gossip-live-role"
MODEL_ID="${MODEL_ID:-apac.amazon.nova-lite-v1:0}"
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="kkb-gossip-live-${ACCOUNT}"
HERE="$(cd "$(dirname "$0")" && pwd)"

echo "Account $ACCOUNT, region $REGION, model $MODEL_ID"

# 1. Bucket for voice notes (objects expire after 3 days)
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  aws s3api create-bucket --bucket "$BUCKET" --region "$REGION" --create-bucket-configuration LocationConstraint="$REGION" >/dev/null
  aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  aws s3api put-bucket-lifecycle-configuration --bucket "$BUCKET" --lifecycle-configuration '{"Rules":[{"ID":"expire","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":3}}]}'
  echo "Created bucket $BUCKET"
fi

# 2. IAM role
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  echo "Created role $ROLE; waiting for it to propagate"
  NEW_ROLE=1
fi
aws iam put-role-policy --role-name "$ROLE" --policy-name kkb-gossip-live --policy-document "{
  \"Version\": \"2012-10-17\",
  \"Statement\": [
    {\"Effect\":\"Allow\",\"Action\":[\"logs:CreateLogGroup\",\"logs:CreateLogStream\",\"logs:PutLogEvents\"],\"Resource\":\"*\"},
    {\"Effect\":\"Allow\",\"Action\":[\"s3:PutObject\",\"s3:GetObject\"],\"Resource\":\"arn:aws:s3:::${BUCKET}/*\"},
    {\"Effect\":\"Allow\",\"Action\":[\"transcribe:StartTranscriptionJob\",\"transcribe:GetTranscriptionJob\"],\"Resource\":\"*\"},
    {\"Effect\":\"Allow\",\"Action\":[\"bedrock:InvokeModel\",\"bedrock:Converse\"],\"Resource\":\"*\"}
  ]}"
[ "${NEW_ROLE:-0}" = 1 ] && sleep 12
ROLE_ARN=$(aws iam get-role --role-name "$ROLE" --query Role.Arn --output text)

# 3. Function
TMP=$(mktemp -d); cp "$HERE/handler.py" "$TMP/"; (cd "$TMP" && zip -q fn.zip handler.py)
if aws lambda get-function --function-name "$FN" --region "$REGION" >/dev/null 2>&1; then
  aws lambda update-function-code --function-name "$FN" --zip-file "fileb://$TMP/fn.zip" --region "$REGION" >/dev/null
  aws lambda wait function-updated --function-name "$FN" --region "$REGION"
  aws lambda update-function-configuration --function-name "$FN" --region "$REGION" \
    --environment "Variables={BUCKET=$BUCKET,MODEL_ID=$MODEL_ID}" >/dev/null
  echo "Updated $FN"
else
  aws lambda create-function --function-name "$FN" --region "$REGION" --runtime python3.12 --architectures arm64 \
    --handler handler.lambda_handler --role "$ROLE_ARN" --zip-file "fileb://$TMP/fn.zip" \
    --timeout 120 --memory-size 512 --environment "Variables={BUCKET=$BUCKET,MODEL_ID=$MODEL_ID}" >/dev/null
  aws lambda wait function-active-v2 --function-name "$FN" --region "$REGION"
  # Cap parallel runs so a public URL can't run up a bill.
  aws lambda put-function-concurrency --function-name "$FN" --reserved-concurrent-executions 3 --region "$REGION" >/dev/null || true
  echo "Created $FN"
fi

# 4. Public function URL with CORS
if ! aws lambda get-function-url-config --function-name "$FN" --region "$REGION" >/dev/null 2>&1; then
  aws lambda create-function-url-config --function-name "$FN" --region "$REGION" --auth-type NONE \
    --cors '{"AllowOrigins":["*"],"AllowMethods":["POST"],"AllowHeaders":["content-type"],"MaxAge":3600}' >/dev/null
  aws lambda add-permission --function-name "$FN" --region "$REGION" --statement-id public-url \
    --action lambda:InvokeFunctionUrl --principal "*" --function-url-auth-type NONE >/dev/null
  aws lambda add-permission --function-name "$FN" --region "$REGION" --statement-id public-url-invoke \
    --action lambda:InvokeFunction --principal "*" --invoked-via-function-url >/dev/null 2>&1 || true
fi
URL=$(aws lambda get-function-url-config --function-name "$FN" --region "$REGION" --query FunctionUrl --output text)
rm -rf "$TMP"

echo
echo "Done. Function URL:"
echo "  $URL"
echo
echo "Quick test:"
echo "  curl -s -X POST \"$URL\" -H 'content-type: application/json' -d '{\"text\":\"Sharma uncle ko Gupta ji se door rakhna\",\"guests\":[{\"id\":\"g1\",\"name\":\"Rakesh Sharma\",\"aliases\":[\"Sharma uncle\"]},{\"id\":\"g2\",\"name\":\"Suresh Gupta\",\"aliases\":[\"Gupta ji\"]}]}'"
