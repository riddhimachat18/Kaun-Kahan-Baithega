FROM public.ecr.aws/lambda/python:3.12-arm64
RUN dnf install -y pango cairo libffi-devel 2>/dev/null || true
RUN pip install --no-cache-dir weasyprint boto3
COPY services/export/ ${LAMBDA_TASK_ROOT}/
COPY services/common/ ${LAMBDA_TASK_ROOT}/services/common/
COPY packages/contract/constants.json ${LAMBDA_TASK_ROOT}/services/common/
CMD ["export.handler.lambda_handler"]
