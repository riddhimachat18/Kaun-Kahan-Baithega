# AWS setup for Kaun Kahan Baithega

The project uses a regular AWS account on the Paid plan (upgraded from the Free plan; remaining Free Tier credits still apply to eligible usage, and usage beyond them is billed). Region: `ap-south-1` (Mumbai). CLI profile used everywhere: `kkb-winterhacks`.

## Part 1: AWS console (account owner, about 15 minutes)

1. **Secure the root user.** Sign in at [console.aws.amazon.com](https://console.aws.amazon.com/) with the account email and add MFA (account menu > Security credentials > Assign MFA device). Use root only for billing and account settings after this.
2. **Create an IAM user for each person.** IAM > Users > Create user (for example `riddhima-admin` and one for the teammate), tick "Provide user access to the AWS Management Console", attach `AdministratorAccess` (fine for a hackathon), and add MFA to each user. Everyone signs in with their own user; never share passwords or keys.
3. **Budget alert (important now that usage can be billed).** Billing and Cost Management > Budgets > Create budget > Monthly cost budget, USD 15, email alerts at 50% and 90%.
4. **Region.** Switch the console to Asia Pacific (Mumbai) `ap-south-1`. Everything for the project goes there.
5. **Bedrock model access.** In Bedrock (Mumbai) > Model access, make sure Amazon Nova Pro is available. Calls go through the APAC cross-region inference profile shown in the console (backend spec section 3.1). If Nova is not offered, use the spec's fallback of calling Bedrock in `us-east-1`.
6. **Transcribe.** No setup; the gossip workflow calls it in `ap-south-1` with `hi-IN` and `en-IN`.

## Part 2: AWS CLI and Agent Toolkit (Terminal, each person, signed in to the console as their IAM user)

1. Prerequisites:
   ```bash
   curl --version && uv --version || curl -LsSf https://astral.sh/uv/install.sh | sh
   ```
2. Install the AWS CLI v2 (skip if `aws --version` already shows `aws-cli/2`):
   ```bash
   curl -fsSL 'https://awscli.amazonaws.com/v2/install.sh' | bash
   echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
   ```
3. Set the region and sign in (a browser opens; choose "Continue with Root or IAM user" and sign in as your IAM user):
   ```bash
   aws configure set region ap-south-1 --profile kkb-winterhacks
   aws login --region ap-south-1 --profile kkb-winterhacks
   ```
4. Check access (prints the account ID):
   ```bash
   aws sts get-caller-identity --profile kkb-winterhacks
   ```
5. Agent Toolkit wizard (must use `us-east-1`, the only region the toolkit service runs in; the app still deploys to Mumbai). Pick Kiro when asked:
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
   If the wizard updated other tools' MCP files, add the same `env` block to the `aws-mcp` entry in each.
7. Verify (prints a list of skills), then restart Kiro:
   ```bash
   aws agent-toolkit list-available-skills --region us-east-1 --profile kkb-winterhacks
   ```

Sign-in lasts 12 hours; `aws login --profile kkb-winterhacks` renews it without the browser for up to 90 days.

## Part 3: before the first backend deploy

Docker Desktop must be running (the solver Lambda is a container image). Bootstrap CDK once:

```bash
npx aws-cdk bootstrap aws://<ACCOUNT_ID>/ap-south-1 --profile kkb-winterhacks
```

## Cost hygiene

- Keep the budget alert on, and remove provisioned concurrency after the demo (backend spec 10.1).
- After the hackathon, `cdk destroy` the stack so nothing keeps running.
