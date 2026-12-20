# AWS setup for Kaun Kahan Baithega (Free plan, project-based sign-up)

Our AWS account is on the new project-based Free plan. It has no IAM users: people join the project by email invite. It never charges the card; usage spends the Free Tier credits (USD 100 at sign-up, up to USD 200, valid 6 months). Amazon Transcribe and Bedrock cross-region inference are not available, so see section 0 of `01-requirements-backend-spec.md` for how the app works around them.

Profile name used everywhere: `kkb-winterhacks`.

## Part 1: AWS Settings (browser, project owner, about 10 minutes)

1. **Find the project region.** Go to [settings.aws.com](https://settings.aws.com/) > View all projects > your project > Overview > Additional info > Region. Write it down; every resource goes there. For an Indian address this is usually `ap-south-1` (Mumbai). Below it is called `<project-region>`.
2. **Invite your teammate.** In AWS Settings, open the project's team members and invite them by email. They get access to this project only. Do not create IAM users.
3. **Set a budget alert on credits.** In the AWS console, open Billing and Cost Management > Budgets > Create budget > Monthly cost budget, USD 20, email alerts at 50% and 90%.
4. **Do not turn on** AWS Organizations, IAM Identity Center or Control Tower. They are not part of this experience, and joining Organizations moves the account to the Paid plan and ends the Free Tier credits.

## Part 2: AWS CLI and Agent Toolkit (Terminal on your Mac, each person)

1. Prerequisites:
   ```bash
   curl --version && uv --version || curl -LsSf https://astral.sh/uv/install.sh | sh
   ```
2. Install the AWS CLI v2 (skip if `aws --version` already shows `aws-cli/2`):
   ```bash
   curl -fsSL 'https://awscli.amazonaws.com/v2/install.sh' | bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
   ```
3. Set the region and sign in. A browser opens; sign in the same way you sign in to the project (Google, GitHub or email), then wait for the command to finish:
   ```bash
   aws configure set region <project-region> --profile kkb-winterhacks
   aws login --region <project-region> --profile kkb-winterhacks
   ```
4. Check access (prints the account ID) and the plan (should say `FREE`):
   ```bash
   aws sts get-caller-identity --profile kkb-winterhacks
   aws freetier get-account-plan-state --profile kkb-winterhacks
   ```
5. Run the Agent Toolkit wizard. It must use `us-east-1` because the toolkit service only runs there; our app still deploys to `<project-region>`. Pick Kiro when asked:
   ```bash
   aws configure agent-toolkit --yes --region us-east-1 --profile kkb-winterhacks
   ```
6. Point the AWS MCP server at the profile (otherwise it looks for `default` and fails to start):
   ```bash
   python3 - <<'PY'
   import json, os
   p = os.path.expanduser("~/.kiro/settings/mcp.json")
   d = json.load(open(p))
   d["mcpServers"]["aws-mcp"].setdefault("env", {})["AWS_MCP_PROXY_PROFILES"] = "kkb-winterhacks"
   json.dump(d, open(p, "w"), indent=2)
   print("aws-mcp now uses kkb-winterhacks")
   PY
   ```
   If the wizard says it updated other tools' MCP files, add the same `env` block to the `aws-mcp` entry in each.
7. Verify the toolkit (prints a list of skills):
   ```bash
   aws agent-toolkit list-available-skills --region us-east-1 --profile kkb-winterhacks
   ```
8. Restart Kiro. The repo already has `.kiro/steering/aws-agent-rules.md` with AWS's rules for this experience.

Sign-in lasts 12 hours; `aws login --profile kkb-winterhacks` renews it without the browser for up to 90 days.

## Part 3: choose the Bedrock model (backend, once)

Nova Pro, which the spec first named, is not in-region in Mumbai, and the Free plan blocks cross-region inference. List the models that run directly in the project region:

```bash
aws bedrock list-foundation-models --region <project-region> --by-inference-type ON_DEMAND \
  --query "modelSummaries[?contains(outputModalities, 'TEXT')].[modelId, providerName]" --output table
```

Pick a text model that supports the Converse API with tool use (check its model card in the Bedrock docs), open it once in the Bedrock console's model catalog to accept any access terms, and set it as `BEDROCK_MODEL_ID`. If none fits, tell the team before building section 5.

## Part 4: before the first backend deploy

Docker Desktop must be running (the solver Lambda is a container image). Bootstrap CDK once in the project region:

```bash
npx aws-cdk bootstrap aws://<ACCOUNT_ID>/<project-region> --profile kkb-winterhacks
```

If anything fails with AccessDenied, run `aws freetier get-account-plan-state --profile kkb-winterhacks` and check the [Free plan supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier).
