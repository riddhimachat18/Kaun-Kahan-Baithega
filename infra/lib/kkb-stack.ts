import * as cdk        from "aws-cdk-lib";
import * as cognito    from "aws-cdk-lib/aws-cognito";
import * as dynamodb   from "aws-cdk-lib/aws-dynamodb";
import * as s3         from "aws-cdk-lib/aws-s3";
import * as lambda     from "aws-cdk-lib/aws-lambda";
import * as apigwv2    from "aws-cdk-lib/aws-apigatewayv2";
import * as apigwv2i   from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as apigwv2a   from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as sfn        from "aws-cdk-lib/aws-stepfunctions";
import * as sfnTasks   from "aws-cdk-lib/aws-stepfunctions-tasks";
import * as logs       from "aws-cdk-lib/aws-logs";
import * as cw         from "aws-cdk-lib/aws-cloudwatch";
import * as budgets    from "aws-cdk-lib/aws-budgets";
import * as iam        from "aws-cdk-lib/aws-iam";
import { Construct }   from "constructs";
import * as path       from "path";

export class KkbStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: cdk.StackProps) {
    super(scope, id, props);

    const region   = this.region;
    const account  = this.account;

    // ── 1. Cognito ───────────────────────────────────────────────────────────
    const userPool = new cognito.UserPool(this, "KkbUsers", {
      userPoolName: "kkb-users",
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      passwordPolicy: {
        minLength: 8,
        requireLowercase: true,
        requireUppercase: false,
        requireDigits: true,
        requireSymbols: false,
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const webClient = userPool.addClient("KkbWeb", {
      userPoolClientName: "kkb-web",
      generateSecret: false,
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
      accessTokenValidity:  cdk.Duration.minutes(60),
      refreshTokenValidity: cdk.Duration.days(30),
      preventUserExistenceErrors: true,
    });

    // ── 2. DynamoDB ──────────────────────────────────────────────────────────
    const table = new dynamodb.Table(this, "KkbMain", {
      tableName:     "kkb-main",
      partitionKey:  { name: "PK", type: dynamodb.AttributeType.STRING },
      sortKey:       { name: "SK", type: dynamodb.AttributeType.STRING },
      billingMode:   dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "ttl",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    // ── 3. S3 ────────────────────────────────────────────────────────────────
    const allowedOrigins = [
      `https://main.${account}.amplifyapp.com`,
      "http://localhost:5173",
    ];

    const mediaBucket = new s3.Bucket(this, "KkbMedia", {
      bucketName:          `kkb-media-${account}`,
      blockPublicAccess:   s3.BlockPublicAccess.BLOCK_ALL,
      encryption:          s3.BucketEncryption.S3_MANAGED,
      enforceSSL:          true,
      removalPolicy:       cdk.RemovalPolicy.RETAIN,
      cors: [{
        allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET],
        allowedOrigins,
        allowedHeaders: ["*"],
      }],
      lifecycleRules: [
        { prefix: "voice/",   expiration: cdk.Duration.days(30) },
        { prefix: "exports/", expiration: cdk.Duration.days(7)  },
      ],
    });

    // ── 4. Environment variables shared by all Lambdas ───────────────────────
    const commonEnv: Record<string, string> = {
      TABLE_NAME:        table.tableName,
      MEDIA_BUCKET:      mediaBucket.bucketName,
      AWS_REGION_DEPLOY: region,
      LOG_LEVEL:         "INFO",
      ALLOWED_ORIGINS:   allowedOrigins.join(","),
    };

    // ── 5. Lambda functions ──────────────────────────────────────────────────
    const repoRoot   = path.join(__dirname, "..", "..");
    const servicesDir = path.join(repoRoot, "services");

    // Uses pre-built asset dirs from infra/lambda-assets/ (run: python infra/prebuild.py first)
    const makeZipFn = (
      name: string, service: string,
      memoryMb: number, timeoutSec: number,
      extraEnv: Record<string, string> = {}
    ) => new lambda.Function(this, name, {
      functionName: name,
      runtime:      lambda.Runtime.PYTHON_3_12,
      architecture: lambda.Architecture.ARM_64,
      handler:      `${service}.handler.lambda_handler`,
      code: lambda.Code.fromAsset(path.join(__dirname, `../lambda-assets/${service}`)),
      memorySize:   memoryMb,
      timeout:      cdk.Duration.seconds(timeoutSec),
      environment:  { ...commonEnv, ...extraEnv },
      tracing:      lambda.Tracing.ACTIVE,
      logRetention: logs.RetentionDays.TWO_WEEKS,
    });

    // kkb-api
    const apiFn = makeZipFn("kkb-api", "api", 512, 15);
    table.grantReadWriteData(apiFn);
    mediaBucket.grantReadWrite(apiFn);

    // kkb-gossip-parse
    const gossipParseFn = makeZipFn("kkb-gossip-parse", "gossip", 1024, 60, {
      BEDROCK_MODEL_ID: process.env.BEDROCK_MODEL_ID ?? "amazon.nova-lite-v1:0",
      BEDROCK_REGION:   process.env.BEDROCK_REGION   ?? region,
    });
    table.grantReadWriteData(gossipParseFn);
    mediaBucket.grantRead(gossipParseFn);
    gossipParseFn.addToRolePolicy(new iam.PolicyStatement({
      actions:   ["bedrock:InvokeModel", "bedrock:Converse"],
      resources: ["*"],
    }));

    // kkb-precheck
    const precheckFn = makeZipFn("kkb-precheck", "solver", 512, 30);
    table.grantReadData(precheckFn);
    mediaBucket.grantWrite(precheckFn);

    // kkb-solver (container image)
    const solverFn = new lambda.DockerImageFunction(this, "KkbSolver", {
      functionName: "kkb-solver",
      code: lambda.DockerImageCode.fromImageAsset(repoRoot, {
        file: "services/solver/Dockerfile",
        platform: cdk.aws_ecr_assets.Platform.LINUX_ARM64,
      }),
      memorySize: 3008,
      timeout:    cdk.Duration.seconds(120),
      architecture: lambda.Architecture.ARM_64,
      environment: {
        ...commonEnv,
        SOLVER_MAX_SECONDS: "25",
        SOLVER_WORKERS:     "4",
      },
      tracing:      lambda.Tracing.ACTIVE,
      logRetention: logs.RetentionDays.TWO_WEEKS,
    });
    mediaBucket.grantReadWrite(solverFn);

    // kkb-save-plan
    const savePlanFn = makeZipFn("kkb-save-plan", "solver", 512, 30);
    table.grantReadWriteData(savePlanFn);
    mediaBucket.grantRead(savePlanFn);

    // kkb-export (container image — stub in Phase 3)
    const exportFn = new lambda.DockerImageFunction(this, "KkbExport", {
      functionName: "kkb-export",
      code: lambda.DockerImageCode.fromImageAsset(repoRoot, {
        file: "services/export/Dockerfile",
        platform: cdk.aws_ecr_assets.Platform.LINUX_ARM64,
      }),
      memorySize: 1536,
      timeout:    cdk.Duration.seconds(60),
      architecture: lambda.Architecture.ARM_64,
      environment: commonEnv,
      tracing:      lambda.Tracing.ACTIVE,
      logRetention: logs.RetentionDays.TWO_WEEKS,
    });
    table.grantReadData(exportFn);
    mediaBucket.grantWrite(exportFn);

    // ── 6. Step Functions ────────────────────────────────────────────────────

    // ── kkb-gossip state machine ─────────────────────────────────────────────
    const markGossipParsing = new sfnTasks.DynamoUpdateItem(this, "MarkGossipParsing", {
      table,
      key: {
        PK: sfnTasks.DynamoAttributeValue.fromString(
          sfn.JsonPath.format("WED#{}", sfn.JsonPath.stringAt("$.weddingId"))),
        SK: sfnTasks.DynamoAttributeValue.fromString(
          sfn.JsonPath.format("GSP#{}", sfn.JsonPath.stringAt("$.gossipId"))),
      },
      updateExpression: "SET #st = :st, updatedAt = :now",
      expressionAttributeNames: { "#st": "status" },
      expressionAttributeValues: {
        ":st":  sfnTasks.DynamoAttributeValue.fromString("parsing"),
        ":now": sfnTasks.DynamoAttributeValue.fromString(
                  sfn.JsonPath.stringAt("$$.Execution.StartTime")),
      },
      resultPath: sfn.JsonPath.DISCARD,
    });

    const markGossipFailed = new sfnTasks.DynamoUpdateItem(this, "MarkGossipFailed", {
      table,
      key: {
        PK: sfnTasks.DynamoAttributeValue.fromString(
          sfn.JsonPath.format("WED#{}", sfn.JsonPath.stringAt("$.weddingId"))),
        SK: sfnTasks.DynamoAttributeValue.fromString(
          sfn.JsonPath.format("GSP#{}", sfn.JsonPath.stringAt("$.gossipId"))),
      },
      updateExpression: "SET #st = :st",
      expressionAttributeNames: { "#st": "status" },
      expressionAttributeValues: {
        ":st": sfnTasks.DynamoAttributeValue.fromString("failed"),
      },
      resultPath: sfn.JsonPath.DISCARD,
    });

    const invokeGossipParse = new sfnTasks.LambdaInvoke(this, "InvokeGossipParse", {
      lambdaFunction: gossipParseFn,
      payloadResponseOnly: true,
      retryOnServiceExceptions: true,
    }).addRetry({
      errors:      ["ThrottlingException"],
      maxAttempts: 2,
      backoffRate: 2,
      interval:    cdk.Duration.seconds(2),
    });

    const gossipDefinition = markGossipParsing
      .next(invokeGossipParse)
      .next(new sfn.Succeed(this, "GossipDone"));

    gossipDefinition.addCatch(markGossipFailed);

    const gossipSfn = new sfn.StateMachine(this, "KkbGossip", {
      stateMachineName: "kkb-gossip",
      definitionBody:   sfn.DefinitionBody.fromChainable(gossipDefinition),
      stateMachineType: sfn.StateMachineType.STANDARD,
      tracingEnabled:   true,
    });

    // ── kkb-solve state machine ───────────────────────────────────────────────
    const updateJobRunning = new sfnTasks.DynamoUpdateItem(this, "UpdateJobRunning", {
      table,
      key: {
        PK: sfnTasks.DynamoAttributeValue.fromString(
          sfn.JsonPath.format("JOB#{}", sfn.JsonPath.stringAt("$.jobId"))),
        SK: sfnTasks.DynamoAttributeValue.fromString("META"),
      },
      updateExpression: "SET #st = :r, stage = :v, progress = :p",
      expressionAttributeNames: { "#st": "status" },
      expressionAttributeValues: {
        ":r": sfnTasks.DynamoAttributeValue.fromString("running"),
        ":v": sfnTasks.DynamoAttributeValue.fromString("validating"),
        ":p": sfnTasks.DynamoAttributeValue.fromNumber(5),
      },
      resultPath: sfn.JsonPath.DISCARD,
    });

    const invokePrecheck = new sfnTasks.LambdaInvoke(this, "InvokePrecheck", {
      lambdaFunction: precheckFn,
      payloadResponseOnly: true,
      resultPath: "$.precheckResult",
    });

    const updateJobSolving = new sfnTasks.DynamoUpdateItem(this, "UpdateJobSolving", {
      table,
      key: {
        PK: sfnTasks.DynamoAttributeValue.fromString(
          sfn.JsonPath.format("JOB#{}", sfn.JsonPath.stringAt("$.jobId"))),
        SK: sfnTasks.DynamoAttributeValue.fromString("META"),
      },
      updateExpression: "SET stage = :s, progress = :p",
      expressionAttributeValues: {
        ":s": sfnTasks.DynamoAttributeValue.fromString("solving"),
        ":p": sfnTasks.DynamoAttributeValue.fromNumber(25),
      },
      resultPath: sfn.JsonPath.DISCARD,
    });

    const invokeSolver = new sfnTasks.LambdaInvoke(this, "InvokeSolver", {
      lambdaFunction: solverFn,
      payloadResponseOnly: true,
      resultPath: "$.solverResult",
    }).addRetry({
      errors:      ["Lambda.ServiceException", "Lambda.AWSLambdaException"],
      maxAttempts: 1,
      interval:    cdk.Duration.seconds(2),
    });

    const invokeSavePlan = new sfnTasks.LambdaInvoke(this, "InvokeSavePlan", {
      lambdaFunction: savePlanFn,
      payloadResponseOnly: true,
    });

    const invokeSavePlanInfeasible = new sfnTasks.LambdaInvoke(this, "InvokeSavePlanInfeasible", {
      lambdaFunction: savePlanFn,
      payloadResponseOnly: true,
      payload: sfn.TaskInput.fromObject({
        "jobId.$":    "$.jobId",
        "outcome":    "infeasible",
        "clashes.$":  "$.precheckResult.clashes",
      }),
    });

    const updateJobFailed = new sfnTasks.DynamoUpdateItem(this, "UpdateJobFailed", {
      table,
      key: {
        PK: sfnTasks.DynamoAttributeValue.fromString(
          sfn.JsonPath.format("JOB#{}", sfn.JsonPath.stringAt("$.jobId"))),
        SK: sfnTasks.DynamoAttributeValue.fromString("META"),
      },
      updateExpression: "SET #st = :f",
      expressionAttributeNames: { "#st": "status" },
      expressionAttributeValues: {
        ":f": sfnTasks.DynamoAttributeValue.fromString("failed"),
      },
      resultPath: sfn.JsonPath.DISCARD,
    });

    const precheckOkChoice = new sfn.Choice(this, "PrecheckOk")
      .when(sfn.Condition.booleanEquals("$.precheckResult.ok", false),
            invokeSavePlanInfeasible)
      .otherwise(updateJobSolving.next(invokeSolver).next(invokeSavePlan));

    const solveDefinition = updateJobRunning
      .next(invokePrecheck)
      .next(precheckOkChoice);

    solveDefinition.addCatch(updateJobFailed);

    const solveSfn = new sfn.StateMachine(this, "KkbSolve", {
      stateMachineName: "kkb-solve",
      definitionBody:   sfn.DefinitionBody.fromChainable(solveDefinition),
      stateMachineType: sfn.StateMachineType.STANDARD,
      tracingEnabled:   true,
    });

    // Wire SFN ARNs into kkb-api
    apiFn.addEnvironment("GOSSIP_SFN_ARN", gossipSfn.stateMachineArn);
    apiFn.addEnvironment("SOLVE_SFN_ARN",  solveSfn.stateMachineArn);
    gossipSfn.grantStartExecution(apiFn);
    solveSfn.grantStartExecution(apiFn);

    // ── 7. API Gateway HTTP API ──────────────────────────────────────────────
    const httpApi = new apigwv2.HttpApi(this, "KkbHttpApi", {
      apiName: "kkb-http-api",
      corsPreflight: {
        allowOrigins: allowedOrigins,
        allowMethods: [
          apigwv2.CorsHttpMethod.GET, apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.PUT, apigwv2.CorsHttpMethod.PATCH,
          apigwv2.CorsHttpMethod.DELETE, apigwv2.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
        maxAge:       cdk.Duration.days(1),
      },
    });

    const jwtAuthorizer = new apigwv2a.HttpJwtAuthorizer("CognitoJwt", 
      `https://cognito-idp.${region}.amazonaws.com/${userPool.userPoolId}`,
      {
        jwtAudience: [webClient.userPoolClientId],
      }
    );

    const apiIntegration = new apigwv2i.HttpLambdaIntegration("ApiIntegration", apiFn);

    // Health (no auth)
    httpApi.addRoutes({
      path:        "/v1/health",
      methods:     [apigwv2.HttpMethod.GET],
      integration: apiIntegration,
    });

    // All other routes (JWT auth)
    httpApi.addRoutes({
      path:        "/v1/{proxy+}",
      methods:     [apigwv2.HttpMethod.ANY],
      integration: apiIntegration,
      authorizer:  jwtAuthorizer,
    });

    // ── 8. CloudWatch alarms ─────────────────────────────────────────────────
    new cw.Alarm(this, "SolverErrors", {
      alarmName:   "kkb-solver-errors",
      metric:      solverFn.metricErrors({ period: cdk.Duration.minutes(5) }),
      threshold:   1,
      evaluationPeriods: 1,
      comparisonOperator: cw.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    });

    new cw.Alarm(this, "Api5xx", {
      alarmName:   "kkb-api-5xx",
      metric:      new cw.Metric({
        namespace:  "AWS/ApiGateway",
        metricName: "5XXError",
        dimensionsMap: { ApiId: httpApi.apiId },
        period:     cdk.Duration.minutes(5),
        statistic:  "Sum",
      }),
      threshold:   5,
      evaluationPeriods: 1,
      comparisonOperator: cw.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    });

    // ── 9. Budget ─────────────────────────────────────────────────────────────
    const alertEmail = process.env.ALERT_EMAIL ?? "admin@example.com";
    new budgets.CfnBudget(this, "KkbBudget", {
      budget: {
        budgetName:   "kkb-budget",
        budgetType:   "COST",
        timeUnit:     "MONTHLY",
        budgetLimit:  { amount: 20, unit: "USD" },
      },
      notificationsWithSubscribers: [
        {
          notification: {
            notificationType:   "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold:          50,
            thresholdType:      "PERCENTAGE",
          },
          subscribers: [{ subscriptionType: "EMAIL", address: alertEmail }],
        },
        {
          notification: {
            notificationType:   "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold:          90,
            thresholdType:      "PERCENTAGE",
          },
          subscribers: [{ subscriptionType: "EMAIL", address: alertEmail }],
        },
      ],
    });

    // ── 10. CDK Outputs ───────────────────────────────────────────────────────
    new cdk.CfnOutput(this, "ApiUrl", {
      exportName: "KkbApiUrl",
      value:      httpApi.apiEndpoint,
      description: "API Gateway HTTP API endpoint",
    });
    new cdk.CfnOutput(this, "UserPoolId", {
      exportName: "KkbUserPoolId",
      value:      userPool.userPoolId,
    });
    new cdk.CfnOutput(this, "UserPoolClientId", {
      exportName: "KkbUserPoolClientId",
      value:      webClient.userPoolClientId,
    });
    new cdk.CfnOutput(this, "MediaBucket", {
      exportName: "KkbMediaBucket",
      value:      mediaBucket.bucketName,
    });
    new cdk.CfnOutput(this, "GossipSfnArn", {
      exportName: "KkbGossipSfnArn",
      value:      gossipSfn.stateMachineArn,
    });
    new cdk.CfnOutput(this, "SolveSfnArn", {
      exportName: "KkbSolveSfnArn",
      value:      solveSfn.stateMachineArn,
    });
  }
}
