FROM public.ecr.aws/lambda/python:3.12-arm64
RUN pip install --no-cache-dir "ortools>=9.11,<10" boto3
COPY services/solver/ ${LAMBDA_TASK_ROOT}/
COPY services/common/ ${LAMBDA_TASK_ROOT}/services/common/
COPY packages/contract/constants.json ${LAMBDA_TASK_ROOT}/services/common/
CMD ["solver.handler.lambda_handler"]
