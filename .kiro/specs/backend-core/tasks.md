# Tasks: backend-core (Phase 3)

Run each task group and verify its acceptance criteria before moving to the next.

---

## Task group 1 — Pydantic model generation

- [ ] **1.1** Install `datamodel-code-generator` in `services/common/` dev-requirements.
- [ ] **1.2** Write `services/common/Makefile` (or `generate.sh`) with target `gen-models`:
  ```
  datamodel-codegen \
    --input ../../packages/contract/openapi.yaml \
    --input-file-type openapi \
    --output models.py \
    --target-python-version 3.12 \
    --use-annotated \
    --field-constraints
  ```
- [ ] **1.3** Run the command; commit the generated `services/common/models.py`.
- [ ] **1.4** Verify: `python -c "from services.common.models import Guest, Rule, Plan; print('ok')"` exits 0.

**Acceptance:** `models.py` exists, imports cleanly, and contains a class for every schema in `openapi.yaml`.

---

## Task group 2 — Shared helpers (`services/common/`)

- [ ] **2.1** Write `ids.py`: `new_id(prefix)` returns a ULID string prefixed with `wed_`, `gst_`, etc.
- [ ] **2.2** Write `errors.py`: `KkbError` exception with `code`, `message`, `messageHi`, `details`; and `error_response(exc)` → `{ "error": { ... } }` dict. Include all codes from spec 4.1.
- [ ] **2.3** Write `dynamo.py`: wrappers `get_item`, `put_item`, `update_item`, `query`, `batch_write`, `transact_write` that propagate `ConditionalCheckFailedException` and `TransactionCanceledException` as Python exceptions.
- [ ] **2.4** Write `ownership.py`: `require_owns(sub, wid, table)` raises `KkbError(NOT_FOUND)` when the membership item is missing.
- [ ] **2.5** Write `scores.py`: `compute_scores(hall, tables, features)` identical to `packages/contract/mocks/scores.ts`; reads strengths from `constants.json` bundled in the same directory.
- [ ] **2.6** Bundle `packages/contract/constants.json` into `services/common/` (symlink or copy step in CDK bundling).
- [ ] **2.7** Write `services/api/tests/test_scores.py`: assert that the seed Sangeet Gulab table returns `warmth >= 70` given the seed layout features.

**Acceptance:** `pytest services/common/ services/api/tests/test_scores.py` passes.

---

## Task group 3 — CDK stack skeleton

- [ ] **3.1** `cd infra && npm init -y && npm install aws-cdk-lib constructs typescript`.
- [ ] **3.2** Write `infra/bin/app.ts` (CDK app entry) and `infra/lib/kkb-stack.ts` (empty stack).
- [ ] **3.3** Add `infra/cdk.json` with `app: "npx ts-node bin/app.ts"`.
- [ ] **3.4** `npx cdk synth` exits 0 with an empty stack.

**Acceptance:** `npx cdk synth` produces CloudFormation JSON without errors.

---

## Task group 4 — CDK: Cognito + DynamoDB + S3

- [ ] **4.1** Add Cognito user pool `kkb-users` per R2.2 (email+password, email verification, no client secret, token TTLs).
- [ ] **4.2** Add `kkb-web` app client (SPA, no client secret, auth flows `USER_PASSWORD_AUTH`, `REFRESH_TOKEN_AUTH`).
- [ ] **4.3** Add DynamoDB table `kkb-main` per R2.3 (on-demand, PK/SK, TTL, PITR, deletion protection).
- [ ] **4.4** Add S3 bucket `kkb-media-${accountId}` per R2.4 (block public, CORS, lifecycle rules, SSE-S3).
- [ ] **4.5** `npx cdk synth` reflects all three resources.

**Acceptance:** Synth contains `AWS::Cognito::UserPool`, `AWS::DynamoDB::Table`, `AWS::S3::Bucket`.

---

## Task group 5 — CDK: API Gateway + Lambda stubs

- [ ] **5.1** Create all six Lambda functions as CDK constructs with correct memory, timeout, runtime (Python 3.12 arm64), and environment variables from spec table 3.4. Use inline `Code.fromAsset("../services/<service>")` for zip Lambdas; use `DockerImageCode.fromImageAsset` for solver and export.
- [ ] **5.2** Write a stub `handler.py` for each service that returns `{ "statusCode": 200, "body": "{}" }`.
- [ ] **5.3** Add HTTP API `kkb-http-api` with:
  - JWT authorizer (issuer = Cognito endpoint, audience = client id).
  - Route `ANY /v1/{proxy+}` → `kkb-api`.
  - Route `GET /v1/health` (no auth).
  - CORS for the two origins.
  - Throttling.
- [ ] **5.4** Grant each Lambda exactly the IAM permissions from spec table 3.2 (use CDK `grant*` methods and `addToRolePolicy`).
- [ ] **5.5** Add CDK outputs: `ApiUrl`, `UserPoolId`, `UserPoolClientId`, `MediaBucket`.
- [ ] **5.6** `npx cdk deploy --outputs-file outputs.json` succeeds and `outputs.json` contains all four keys.

**Acceptance:** `curl <ApiUrl>/v1/health` returns `{"status":"ok","time":"..."}`.

---

## Task group 6 — CDK: Step Functions

- [ ] **6.1** Write the `kkb-gossip` state machine per spec section 3.3 in CDK (use `sfn.Pass`, `sfn.Choice`, `tasks.LambdaInvoke`, `tasks.CallAwsService` for Transcribe).
  - On the Free plan Transcribe is disabled; the Choice on `kind == "text"` skips directly to step 5.
- [ ] **6.2** Write the `kkb-solve` state machine per spec section 3.3.
- [ ] **6.3** Export both SFN ARNs as CDK outputs and pass them to `kkb-api` via `GOSSIP_SFN_ARN` and `SOLVE_SFN_ARN`.
- [ ] **6.4** `npx cdk deploy` succeeds; both state machines appear in the AWS console.

**Acceptance:** `aws stepfunctions list-state-machines` lists `kkb-gossip` and `kkb-solve`.

---

## Task group 7 — CDK: CloudWatch + Budget

- [ ] **7.1** Add log groups per Lambda with 14-day retention.
- [ ] **7.2** Add CloudWatch alarm: `kkb-solver` Lambda errors > 0 in 5 min.
- [ ] **7.3** Add CloudWatch alarm: API Gateway 5xx > 5 in 5 min.
- [ ] **7.4** Add `AWS::Budgets::Budget` with monthly limit USD 20, alert at 50 % and 90 % (email from env var `ALERT_EMAIL` or hardcoded).

**Acceptance:** Alarms appear in CloudWatch; budget appears in AWS Billing console.

---

## Task group 8 — `kkb-api` router and health

- [ ] **8.1** Write `services/api/router.py` (path-template matching, method dispatch).
- [ ] **8.2** Write `services/api/routes/health.py`: `GET /health` → `{ "status": "ok", "time": <ISO UTC> }` (no auth, no DB call).
- [ ] **8.3** Write `services/api/handler.py`: parse API Gateway HTTP API event, dispatch, format response; include `requestId` in every structured log line.
- [ ] **8.4** Write `services/api/tests/test_ownership.py` and `test_idempotency.py` (mock DynamoDB with `moto`).

**Acceptance:** `pytest services/api/tests/` passes; `GET /v1/health` returns 200.

---

## Task group 9 — CRUD: shaadis and events (routes 4–14)

- [ ] **9.1** `GET /weddings` — query `USER#<sub>` items, return list of shaadi summaries.
- [ ] **9.2** `POST /weddings` — create shaadi (strip trailing "ki Shaadi" from blank), create events, default layouts, write membership item; idempotent; return spec 4.3 shape.
- [ ] **9.3** `GET /weddings/{wid}` — ownership check, return shaadi + events.
- [ ] **9.4** `PATCH /weddings/{wid}` — optimistic lock, update blank/date/city/sides.
- [ ] **9.5** `DELETE /weddings/{wid}` — soft-delete (set `deletedAt`, TTL 7 days).
- [ ] **9.6** `POST /weddings/{wid}/duplicate` — copy guests/families/rules/layouts/events (no plans/clashes/gossip); rewrite IDs; return copy report.
- [ ] **9.7** `GET /weddings/{wid}/snapshot` — one `Query PK=WED#<wid>`, group by SK prefix, assemble per spec 4.3; paginate if > 1 MB.
- [ ] **9.8** `POST /weddings/{wid}/events` — create event with default 30×20 m layout.
- [ ] **9.9** `PATCH /weddings/{wid}/events/{eid}` — edit label/labelHi/date/startTime/order; optimistic lock.
- [ ] **9.10** `DELETE /weddings/{wid}/events/{eid}` — delete event (and its RSVPs, layout, plans).
- [ ] **9.11** `POST /weddings/{wid}/events/{eid}/duplicate` — copy layout and RSVPs to a new event.

**Acceptance:** Integration smoke tests (moto) for POST /weddings → GET /weddings/{wid}/snapshot returns all created events.

---

## Task group 10 — CRUD: guests and families (routes 15–22)

- [ ] **10.1** `GET /weddings/{wid}/guests` — paginated list.
- [ ] **10.2** `POST /weddings/{wid}/guests` — create up to 200 per call; apply defaults (R3.8); return `defaultRulesCreated`.
- [ ] **10.3** `POST /weddings/{wid}/guests/import-url` — presigned PUT to `voice/imports/<wid>/<uuid>.csv`, 5-min expiry.
- [ ] **10.4** `POST /weddings/{wid}/guests/import` — parse CSV from S3; on `commit=false` return preview; on `commit=true` create guests (batch route 10.2).
- [ ] **10.5** `PATCH /weddings/{wid}/guests/{gid}` — edit; optimistic lock.
- [ ] **10.6** `DELETE /weddings/{wid}/guests/{gid}` — delete guest; remove from open plans (set unseated); flag rules referencing them.
- [ ] **10.7** `GET/POST /weddings/{wid}/families` — list / create family.
- [ ] **10.8** `PATCH/DELETE /weddings/{wid}/families/{fid}` — edit / delete family.
- [ ] **10.9** Write `services/api/tests/test_guest_defaults.py`: elder sets warmSeat; child creates kids_with_family rule.

**Acceptance:** `pytest test_guest_defaults.py` passes.

---

## Task group 11 — CRUD: RSVPs and layouts (routes 23–27)

- [ ] **11.1** `GET /weddings/{wid}/events/{eid}/rsvps` — query `EVT#<eid>#RSVP#` prefix.
- [ ] **11.2** `PUT /weddings/{wid}/events/{eid}/rsvps` — batch set statuses; run synchronous precheck; include `newClashIds` and `planStale` in response.
- [ ] **11.3** `GET /weddings/{wid}/events/{eid}/layout` — return layout with computed scores.
- [ ] **11.4** `PUT /weddings/{wid}/events/{eid}/layout` — optimistic lock; compute scores; return `affectedPlans`.
- [ ] **11.5** `POST /weddings/{wid}/events/{eid}/layout/preview-scores` — compute scores without saving.

**Acceptance:** PUT layout on the seed Sangeet returns Gulab with `warmth >= 70`.

---

## Task group 12 — CRUD: rules and gossip submit (routes 28–34)

- [ ] **12.1** `GET /weddings/{wid}/rules` — list with optional `?eventId=&status=` filters.
- [ ] **12.2** `POST /weddings/{wid}/rules` — create manual rule; validate subject IDs exist.
- [ ] **12.3** `PATCH /weddings/{wid}/rules/{cid}` — edit/confirm/disable; optimistic lock.
- [ ] **12.4** `DELETE /weddings/{wid}/rules/{cid}` — delete.
- [ ] **12.5** `POST /weddings/{wid}/rules/confirm` — bulk confirm/reject proposed rules.
- [ ] **12.6** `POST /weddings/{wid}/gossip/upload-url` — presigned PUT to `voice/<wid>/<gossipId>.webm` (or .mp4 / .ogg), 5-min expiry; create gossip item with `status: uploaded`.
- [ ] **12.7** `POST /weddings/{wid}/gossip` — text kind: create gossip item, start `kkb-gossip` state machine via `StartExecution`; voice kind: start SFN with `s3Key`; respond 202 `{ "gossip": { "id", "status" } }`.
- [ ] **12.8** `GET /weddings/{wid}/gossip` — list gossip notes (paginated).
- [ ] **12.9** `GET /weddings/{wid}/gossip/{gsid}` — return gossip item (status, transcript, proposed rules, ambiguities). Gossip resolve (route 37) is Phase 5.

**Acceptance:** POST /gossip with text kind writes a gossip item with `status: transcribing` and starts the SFN.

---

## Task group 13 — Plans, clashes, jobs (routes 38–50)

- [ ] **13.1** `POST /weddings/{wid}/events/{eid}/solve` — check for running job (429 if 3+ running for user); create job item; start `kkb-solve` SFN; return `{ job: { id, status: "queued", progress: 0 } }`.
- [ ] **13.2** `GET /jobs/{jobId}` — `GetItem PK=JOB#<jid>`; also read `jobs/<jid>/progress.json` from S3 while `stage = solving`.
- [ ] **13.3** `GET /weddings/{wid}/events/{eid}/plans` — list plan summaries.
- [ ] **13.4** `GET /weddings/{wid}/events/{eid}/plans/{pid}` — full plan (accept `current` as `pid`); include `tablesView`.
- [ ] **13.5** `POST /weddings/{wid}/events/{eid}/plans/{pid}/moves` — apply manual moves (capacity check); detect hard-rule violations; create `manual_move` clashes; never refuse for a rule violation alone.
- [ ] **13.6** `POST /weddings/{wid}/events/{eid}/plans/{pid}/activate` — set event `currentPlanId`.
- [ ] **13.7** `POST /weddings/{wid}/events/{eid}/plans/{pid}/notify` — mark guests pakka (`notified=true`, `notifiedAt`).
- [ ] **13.8** `POST /weddings/{wid}/events/{eid}/plans/{pid}/lock` — lock/unlock guests.
- [ ] **13.9** `GET /weddings/{wid}/events/{eid}/plans/{pid}/diff` — compare two plan versions.
- [ ] **13.10** `GET /weddings/{wid}/clashes` — list with `?eventId=&status=` filter.
- [ ] **13.11** `GET /weddings/{wid}/clashes/{clid}` — full clash with options.
- [ ] **13.12** `POST /weddings/{wid}/clashes/{clid}/resolve` — apply option (DynamoDB transaction); cascade-resolve; optionally start repair job.
- [ ] **13.13** `POST /weddings/{wid}/clashes/{clid}/ignore` — ignore soft clash.

**Acceptance:** POST /solve creates a job item in DynamoDB and starts the SFN execution (verify in console).

---

## Task group 14 — Exports and tracks (routes 51–53)

- [ ] **14.1** `POST /weddings/{wid}/events/{eid}/exports` — create export item with `status: queued`, start `kkb-export` Lambda async (or stub with `status: ready` and a placeholder URL for Phase 3).
- [ ] **14.2** `GET /weddings/{wid}/exports/{xid}` — return export item; if `status: ready` include `downloadUrl` (presigned GET, 10-min expiry).
- [ ] **14.3** `GET /tracks` — read `apps/web/public/tracks/tracks.json` from S3 (or return a hardcoded list from an env var file); return `{ tracks: [...] }`.

**Acceptance:** GET /tracks returns a JSON list (can be an empty array if the file is not yet in S3).

---

## Task group 15 — Seed-load script

- [ ] **15.1** Write `seed/load-seed.py` per design section 5.
- [ ] **15.2** Map all seed entities to DynamoDB PK/SK items per spec section 2.3.
- [ ] **15.3** Make the script idempotent (use `put_item` with no condition, so a re-run overwrites).
- [ ] **15.4** Write `seed/README.md`: prerequisites (`pip install boto3`, AWS creds), and the command (`python seed/load-seed.py`).
- [ ] **15.5** Run the script against the deployed table; verify item count in DynamoDB console.

**Acceptance:** Script exits 0, prints `"Wrote N items for 'Riya ki Shaadi'"`, and querying `PK=WED#wed_01JF8ZRIYAKISHAADI01` returns the wedding META item.

---

## Task group 16 — Versioning and error tests

- [ ] **16.1** Write `services/api/tests/test_versioning.py`: PATCH with wrong version → 409 VERSION_CONFLICT with `details.current`.
- [ ] **16.2** Write `services/api/tests/test_idempotency.py`: same POST with same Idempotency-Key twice → second response identical to first; different key → new item.
- [ ] **16.3** Run full test suite: `pytest services/`.

**Acceptance:** All tests pass; test output shows no ERRORs.

---

## Task group 17 — Deploy and smoke test

- [ ] **17.1** `npx cdk deploy --outputs-file infra/outputs.json` (clean deploy from scratch).
- [ ] **17.2** `python seed/load-seed.py`.
- [ ] **17.3** Obtain a Cognito access token (create a test user in the console or via `aws cognito-idp admin-create-user`).
- [ ] **17.4** Smoke-test with curl or Postman:
  - `GET /v1/health` → 200 `{"status":"ok"}`
  - `GET /v1/weddings` (with Bearer token) → 200 `{"items":[]}`
  - `POST /v1/weddings` → 201 with `title: "Riya ki Shaadi"`
  - `GET /v1/weddings/<new_wid>/snapshot` → 200
  - `PUT /v1/weddings/<new_wid>/events/<eid>/layout` (seed Sangeet layout) → 200 with `tables[0].warmth >= 70`
- [ ] **17.5** Record `ApiUrl`, `UserPoolId`, `UserPoolClientId` in a message to the frontend team.
- [ ] **17.6** Add entries to `DECISIONS.md`: actual `BEDROCK_MODEL_ID` chosen, actual AWS region.

**Acceptance:** All five smoke tests pass. `ApiUrl`, `UserPoolId`, and `UserPoolClientId` are written down and shared.

---

## Task group 18 — Branch and PR

- [ ] **18.1** Commit all work on branch `phase-3-backend`.
- [ ] **18.2** Open a PR to `main` titled `Phase 3: backend core (CDK + kkb-api + seed load)`.
- [ ] **18.3** PR description lists the CDK outputs and links the smoke-test results.

**Acceptance:** PR is open and CI (if configured) is green.
