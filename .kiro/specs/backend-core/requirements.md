# Spec: backend-core (Phase 3)

Source of truth: `docs/01-requirements-backend-spec.md` sections 2–4 and 6.1.
Pydantic models are generated from the existing `packages/contract/openapi.yaml`; do NOT rewrite the contract.

---

## R1 — Pydantic model generation

**R1.1** Run `datamodel-code-generator` against `packages/contract/openapi.yaml` and emit `services/common/models.py`.  
**R1.2** The generated file is committed but never hand-edited; regeneration is a one-command script (`make gen-models` or similar documented in `services/common/README.md`).  
**R1.3** All Lambda packages import from `services/common/models` for request and response validation; they do not define their own duplicate schemas.

---

## R2 — CDK stack (`infra/`)

**R2.1** One CDK app (`infra/bin/app.ts`, stack `KkbStack`) deploys every resource in spec section 3.1 to the project's assigned region (default `ap-south-1`).

**R2.2 — Cognito** (`kkb-users` user pool, `kkb-web` app client)  
- Email + password sign-in; email verification on; no client secret (SPA).  
- Access token 60 min, refresh token 30 days.  
- Google federated sign-in wired but optional.  

**R2.3 — DynamoDB** (`kkb-main`)  
- On-demand capacity; PK `PK` (S), SK `SK` (S); TTL attribute `ttl`; point-in-time recovery on; deletion protection on.

**R2.4 — S3** (`kkb-media-<accountId>`)  
- Block all public access.  
- Prefixes: `voice/`, `exports/`, `layouts/`, `tracks/`.  
- CORS allows `PUT` and `GET` from the Amplify domain and `http://localhost:5173`.  
- Lifecycle: delete `voice/` after 30 days, `exports/` after 7 days.  
- SSE-S3 encryption.

**R2.5 — API Gateway** (`kkb-http-api`, HTTP API)  
- JWT authorizer: issuer `https://cognito-idp.<region>.amazonaws.com/<poolId>`, audience = app client id.  
- Route `ANY /v1/{proxy+}` → `kkb-api`; `GET /v1/health` unauthenticated.  
- CORS for the same two origins.  
- Throttling 50 req/s burst 100.

**R2.6 — Lambda functions** (Python 3.12, arm64, structured JSON logs, X-Ray on)  
Deploy all six functions from spec table 3.2 (`kkb-api`, `kkb-gossip-parse`, `kkb-precheck`, `kkb-solver`, `kkb-save-plan`, `kkb-export`) with the memory/timeout and IAM permissions listed there.  
`kkb-solver` and `kkb-export` are container-image Lambdas; the others are zip-packaged.

**R2.7 — Step Functions** (`kkb-gossip`, `kkb-solve`)  
Standard workflows wired exactly as in spec sections 3.3.  

**R2.8 — CloudWatch**  
- Log groups per function, 14-day retention.  
- Alarm: `kkb-solver` errors > 0 in 5 min.  
- Alarm: API 5xx > 5 in 5 min.

**R2.9 — Budget**  
AWS Budget `kkb-budget` at USD 20 of credit spend with email alerts at 50 % and 90 %.

**R2.10 — Outputs**  
CDK outputs: `ApiUrl`, `UserPoolId`, `UserPoolClientId`, `MediaBucket`, `GossipSfnArn`, `SolveSfnArn`.  
These are printed at the end of `cdk deploy` and must also be written to `infra/outputs.json` for the seed-load script.

**R2.11 — Environment variables**  
Every Lambda receives the variables in spec table 3.4 as CDK `environment` entries.  
`BEDROCK_MODEL_ID` defaults to the first `ON_DEMAND` in-region model that supports Converse tool use; note the actual id in `DECISIONS.md`.

---

## R3 — `kkb-api` Lambda

**R3.1 — Router**  
Lightweight router (no framework heavier than Pydantic); routes match the 53 operations in `openapi.yaml` exactly.

**R3.2 — Ownership check**  
Every route that takes `{wid}` queries `GetItem PK=USER#<sub> SK=WED#<wid>`. Missing → `404 NOT_FOUND` (not 403, so IDs don't leak). The `sub` comes from the JWT claims injected by API Gateway.

**R3.3 — Optimistic locking**  
Every `PATCH` / `PUT` body must carry `version`. The write uses `ConditionExpression: #ver = :expected`. A `ConditionalCheckFailedException` returns `409 VERSION_CONFLICT` with `details.current` = the full current item.

**R3.4 — Idempotency-Key**  
On `POST` routes that create resources, store `Idempotency-Key` → response body in a DynamoDB item at `PK=IDEM#<key> SK=META` with `ttl = now + 86400 s`. A repeat within TTL returns the stored response verbatim with the original HTTP status.

**R3.5 — Error format**  
All errors use the envelope from spec section 4.1:  
```json
{ "error": { "code": "...", "message": "...", "messageHi": "...", "details": {} } }
```  
Every code in the spec table is handled (`VALIDATION_FAILED`, `UNAUTHENTICATED`, `NOT_FOUND`, `VERSION_CONFLICT`, `DUPLICATE`, `TOO_LARGE`, `RULE_INVALID`, `TABLE_FULL`, `RATE_LIMITED`, `INTERNAL`).

**R3.6 — Warmth / noise / distanceToExit computation**  
Triggered on `PUT /weddings/{wid}/events/{eid}/layout` and `POST …/layout/preview-scores`.  
Formula from spec section 6.1 and identical to `packages/contract/mocks/scores.ts` and `seed/generate-seed.mjs`:  
```
warmth(t) = clamp(0,100, base + Σ warm s·exp(-d/r) − Σ cold s·exp(-d/r))
noise(t)  = clamp(0,100, 10  + Σ loud s·exp(-d/r))
```  
Feature strengths and reaches come from `packages/contract/constants.json` (read at Lambda cold-start).  
`distanceToExit` = Euclidean distance to nearest `door` or `ramp`, rounded to one decimal.  
Numbers must match the seed Sangeet layout exactly (Gulab warmth ≥ 70, regression test in `services/api/tests/test_scores.py`).

**R3.7 — CRUD routes**  
Implement all routes listed in spec table 4.2 except routes 38 (solve start, delegated to Step Functions) and 36/37 (gossip status/resolve, implemented in Phase 5):  
- Routes 1–35, 39–53, covering: health, UI state, shaadis, events, guests (including defaults from R3.8), families, RSVPs, layouts, rules, gossip submit (route 34, starts the state machine), job poll, plans, manual moves, notify, lock, diff, clashes, exports (stub returning 202), tracks (reads static file / S3).  
- Route 10 (snapshot): load with one `Query PK=WED#<wid>`, group items by SK prefix, assemble the response shape from spec section 4.3.  
- Route 16 (create guests): apply defaults (spec section 4.3: elder sets `warmSeat=true, quietSeat=true`; child adds soft `kids_with_family` rule). Return `defaultRulesCreated`.  
- Route 18 (CSV import): parse uploaded S3 object, return preview on `commit=false`, create guests on `commit=true`.  
- Route 24 (batch RSVP): run a synchronous precheck after writing; include `newClashIds` and `planStale` in the response.  
- Route 26 (save layout): recompute scores, return `affectedPlans`.  
- Route 42 (manual move): validate capacity, apply, detect hard-rule violations, create `manual_move` clashes; never refuse for a rule violation.  
- Route 49 (resolve clash): apply the option in one DynamoDB transaction, cascade-resolve other clashes fixed by the change, start a repair job if `thenRepair=true`.

**R3.8 — Guest defaults**  
Applied server-side when a guest is created (never overwrite fields the client sent):  
- `ageGroup: elder` → `needs.warmSeat = true`, `needs.quietSeat = true`.  
- `ageGroup: child` → create soft `kids_with_family` rule (weight 70).  
- Avatar auto-pick: elder → `dadi`/`dada`; adult → `mummy`/`papa`; young → `ladki`/`ladka`; child → `munni`/`munna`; gender `x` uses female avatar; client can override.

**R3.9 — English twin fields**  
Every user-facing string in API responses has both a Hinglish field and a `*En` English twin (spec section 10.3): `headline`/`headlineEn`, `messageHi`/`message`, `reasonText`/`reasonTextEn`, clash option `label`/`labelEn`, `effect`/`effectEn`.

**R3.10 — Logging**  
Structured JSON logs with `requestId`, `weddingId` on every line. Never log `phone`, `transcript`, or `notes` at INFO level.

---

## R4 — Seed-load script

**R4.1** `seed/load-seed.py` (or `.mjs`) reads `seed/riya-ki-shaadi.json` and `infra/outputs.json` and writes every entity from the seed into the deployed `kkb-main` table using `batch_write_item`.  
**R4.2** The script is idempotent: a second run does not duplicate items.  
**R4.3** Running the script prints the number of items written and the shaadi title.  
**R4.4** Document the command in `README.md` or `seed/README.md`.

---

## R5 — Non-functional

**R5.1** Any CRUD route responds in < 300 ms p95 (excluding cold start).  
**R5.2** Layout save with score recompute completes in < 400 ms p95.  
**R5.3** Snapshot load for 400 guests / 7 events completes in < 1.5 s p95.  
**R5.4** `kkb-api` has a `pytest` unit-test suite (`services/api/tests/`) covering at minimum: warmth/noise formula, ownership check, VERSION_CONFLICT path, Idempotency-Key replay, and guest defaults.
