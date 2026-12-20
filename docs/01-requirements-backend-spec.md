# Kaun Kahan Baithega: requirements and backend spec

Dec 20, 2026 

## 0. Free plan constraints (overrides the rest of this spec)

The project runs on AWS's new project-based Free plan. Where this section conflicts with later sections, this section wins.

| Topic | Spec said | Free plan reality | What we do |
| --- | --- | --- | --- |
| Region | ap-south-1 | One fixed region per project, set by the contact address. Confirm in AWS Settings > View all projects > Overview > Additional info > Region | Deploy everything to the project region. Never create Lambda, API Gateway or other regional resources elsewhere |
| People | IAM users per person | No IAM users and no IAM Identity Center or Organizations (enabling them would also end the Free plan) | Invite team members by email in AWS Settings. Each person runs `aws login --profile kkb-winterhacks` |
| Bedrock | Nova Pro via APAC cross-region inference profile | Bedrock is included, but cross-region inference is not. Nova Pro and Nova Lite are not in-region in Mumbai | `BEDROCK_MODEL_ID` must be a model that is ON_DEMAND in the project region and supports Converse tool use. List them with `aws bedrock list-foundation-models --region <project-region> --by-inference-type ON_DEMAND --query "modelSummaries[].modelId"`. Keep the extraction code model-agnostic (Converse API only) |
| Transcribe | Batch jobs for voice gossip | Paid plan only | Voice notes are transcribed in the browser with the Web Speech API (`SpeechRecognition`, `lang: "hi-IN"`) and sent as text gossip (route 34, `kind: "text"`). The `kkb-gossip` state machine keeps the text path only. If the project upgrades to the Paid plan, the Transcribe path of section 5 can be switched back on |
| Budget | USD 15 budget alarm | Free plan never charges the card; usage spends the USD 100+ Free Tier credits (6 months) | Still create a budget alert at USD 20 of credits so heavy Bedrock use is noticed |
| Services used | Cognito, API Gateway, Lambda (zip + container), ECR, DynamoDB, S3, Step Functions, CloudFormation/CDK, CloudWatch, X-Ray, Amplify, Bedrock | All in the Free plan list | No change |
| Not allowed | | Lambda@Edge, CloudFormation StackSets, any cross-region replication | Not used |

If a service call fails with AccessDenied, run `aws freetier get-account-plan-state --profile kkb-winterhacks` and check the Free plan supported-services list before debugging further.

## 1. Product overview

Kaun Kahan Baithega (KKB) seats every guest at an Indian wedding automatically. It turns family gossip (voice notes and texts in Hinglish) into seating rules, solves the plan with a constraint solver, and repairs it with the fewest possible moves when a family RSVPs late. Built for Amazon WinterHacks on AWS.

This document is the backend and logic spec. Its companion, **Kaun Kahan Baithega: design and UI spec**, covers every screen. Both documents use the same API contract (section 4), so frontend and backend can be built in parallel against it.

### 1.1 Who uses it

| User | What they do | Example |
| --- | --- | --- |
| Planner (main user) | Creates the shaadi, adds guests, draws the hall, runs the solver | The bride’s sibling, a cousin, a wedding planner |
| Family elder (gossip source) | Sends voice notes or texts with seating rules | Mummy: “Sharma uncle ko Gupta ji se door rakhna” |
| Co-planner (stretch) | Edits the same shaadi from another account | The groom’s side planner |

### 1.2 Core concepts

- **Shaadi (project):** one wedding, named by filling in the blank “\_\_\_\_\_ ki Shaadi” (e.g. “Riya ki Shaadi”). A user can hold many.
- **Event (function):** each shaadi has functions: Haldi, Mehendi, Dholki, Sangeet, Cocktail, Shaadi (pheras), Reception, or a custom one. Each event has its own hall layout, RSVP list and seating plans.
- **Guest (mehmaan):** belongs to the shaadi, not to one event. Has a side (ladkewale or ladkiwale), a family (khandaan), an avatar type (one of 8 chibis), and needs (wheelchair, elderly, kids).
- **Rule (niyam):** a seating constraint. Hard rules must hold; soft rules are wishes with a weight.
- **Plan:** a guest-to-table assignment for one event. Plans are versioned.
- **Clash (panga):** a set of rules that cannot all hold together. Shown as a toast and resolved on the Clash Resolver page.
- **Notified (pakka):** a guest who has been told their table. Moving them later is expensive, so the repair solver avoids it.

### 1.3 Core flows

1. **Create a shaadi:** fill the blank, pick the events (Haldi, Sangeet, and so on). Each event is created with an empty hall.
2. **Add guests:** one by one, bulk paste, or CSV import. Pick an avatar for each (auto-suggested from age group and gender).
3. **Send gossip:** record a voice note or type a message. The backend transcribes it, extracts rules, and shows them as cards to confirm, edit or reject.
4. **Draw the hall:** place tables and features (heater, door, stage, DJ speaker, ramp, buffet). The backend computes a warmth and noise score for every table.
5. **Solve:** press “Bitha Do!”. The solver returns a plan, or a clash if rules contradict.
6. **Fix clashes:** a clash toast appears with a stressed chibi and a “!”. It opens the Clash Resolver, where the planner picks which rule gives way.
7. **Notify:** mark guests as told (pakka). Their seats are now expensive to change.
8. **Late RSVP:** “Bua’s family of 7 just confirmed”. Add them, press Repair. The solver moves as few people as possible and shows a diff (“Sirf 3 tables hile”).
9. **Export:** seating chart PDF, table cards, CSV, and a WhatsApp-ready message per guest.

### 1.4 Scope

| In the hackathon build (must) | Stretch (should) | Out of scope |
| --- | --- | --- |
| Shaadi and event CRUD, “\_\_\_\_\_ ki Shaadi” naming | Rishta Graph view of relationships | Payments, vendor booking |
| Guests, families, avatars, per-event RSVP | Hall photo upload with auto-detected layout | Guest-facing RSVP website |
| Voice and text gossip to rules (Transcribe + Bedrock) | Co-planner sharing | Native mobile apps |
| Hall designer with warmth and noise scores | WhatsApp sending via an API | Seat-level (chair) assignment beyond seat index |
| CP-SAT solver, clash detection, minimal-move repair | Plan comparison across events |  |
| Autosave and full state restore | Multi-language UI beyond Hinglish and English |  |
| Exports: PDF, CSV, per-guest message text |  |  |

## 2. Data model and DynamoDB design

All data lives in one DynamoDB table, `kkb-main`, partitioned by shaadi so that one query loads a whole wedding. IDs are ULIDs with a type prefix (`wed_01J…`), so they sort by creation time and their type is readable in logs.

### 2.1 ID prefixes

| Entity | Prefix | Example |
| --- | --- | --- |
| Shaadi | `wed_` | `wed_01JF8Z…` |
| Event | `evt_` | `evt_01JF90…` |
| Guest | `gst_` | `gst_01JF91…` |
| Family | `fam_` | `fam_01JF92…` |
| Table | `tbl_` | `tbl_01JF93…` |
| Feature (heater, door…) | `ftr_` | `ftr_01JF94…` |
| Rule | `con_` | `con_01JF95…` |
| Gossip note | `gsp_` | `gsp_01JF96…` |
| Solve job | `job_` | `job_01JF97…` |
| Plan | `pln_` | `pln_01JF98…` |
| Clash | `clh_` | `clh_01JF99…` |

### 2.2 Entities and fields

Every item carries `createdAt`, `updatedAt` (ISO 8601 UTC) and `version` (integer, starts at 1, raised on every write; used for optimistic locking).

**Shaadi**

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `wed_…` |
| `blank` | string, 1–40 chars | What the user typed in “\_\_\_\_\_ ki Shaadi”, e.g. `Riya` or `Riya aur Kabir` |
| `title` | string | Server-built: `${blank} ki Shaadi` |
| `date` | ISO date, optional | Main wedding day |
| `city` | string, optional |  |
| `sides` | object | `{ ladkewale: { label: "Malhotra parivaar" }, ladkiwale: { label: "Sharma parivaar" } }` |
| `coverAvatar` | enum, optional | One of the 8 avatar keys, for the dashboard card |
| `ownerId` | string | Cognito `sub` |
| `stats` | object | Denormalised for the dashboard: `{ guests, events, openClashes, seatedPct }` |

**Event**

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `evt_…` |
| `type` | enum | `haldi`, `mehendi`, `dholki`, `sangeet`, `cocktail`, `shaadi`, `reception`, `custom` |
| `label` | string | Defaults by type: “Haldi”, “Sangeet”… editable |
| `labelHi` | string | Devanagari label: "हल्दी", "संगीत", "शादी" |
| `date`, `startTime` | ISO date, `HH:mm` | Optional |
| `order` | integer | Display order in the event tabs |
| `currentPlanId` | string or null | The active plan |
| `stats` | object | `{ invited, attending, seated, openClashes }` |

**Guest**

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `gst_…` |
| `name` | string | “Rakesh Sharma” |
| `aliases` | string\[\] | How family refers to them: “Sharma uncle”, “Bade Mama”, “Pinky”. Key for matching gossip |
| `relation` | string, optional | Free text: “bride’s maternal uncle” |
| `side` | enum | `ladkewale`, `ladkiwale`, `both` |
| `familyId` | string or null | `fam_…` |
| `avatar` | enum | `dada`, `dadi`, `papa`, `mummy`, `ladka`, `ladki`, `munna`, `munni` |
| `ageGroup` | enum | `elder`, `adult`, `young`, `child`; drives defaults below |
| `needs` | object | `{ wheelchair: bool, warmSeat: bool, quietSeat: bool, nearExit: bool }` |
| `diet` | enum, optional | `veg`, `nonveg`, `jain`; shown on table cards only |
| `phone` | string, optional | For the WhatsApp message |
| `notes` | string, optional |  |

Defaults applied by the server when a guest is created: `ageGroup: elder` sets `needs.warmSeat = true` and `needs.quietSeat = true` unless the client sent them. `ageGroup: child` adds a soft rule “sit with own family”.

**Family (khandaan)**: `id`, `name` (“Sharma family, Lucknow”), `side`, `headGuestId`, `keepTogether` (enum: `must`, `prefer`, `no`; default `prefer`).

**RSVP** (one per guest per event): `guestId`, `eventId`, `status` (`yes`, `no`, `maybe`, `pending`), `respondedAt`, `lateAdd` (bool, true when added after the event’s first plan existed).

**Layout** (one per event)

| Field | Type | Notes |
| --- | --- | --- |
| `hall` | object | `{ widthM: 40, heightM: 25, shape: "rect", indoor: true }` in metres |
| `tables` | Table\[\] | See below |
| `features` | Feature\[\] | See below |
| `computedAt` | ISO datetime | When warmth and noise were last computed |

Table: `{ id, label ("Table 7" or "Gulab"), shape: round|rect|sofa, capacity (2–20), x, y (metres, centre), rotation (degrees), accessible: bool, reservedFor: "family_head"|"kids"|null, warmth: 0–100 (computed), noise: 0–100 (computed), distanceToExit (computed, m) }`

Feature: `{ id, type: heater|bonfire|door|open_side|ac_vent|stage|dj_speaker|buffet|ramp|washroom|mandap, x, y, radiusM (optional override), label }`

**Rule (constraint)**

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `con_…` |
| `type` | enum | See section 6.2 for all types |
| `strength` | enum | `hard` or `soft` |
| `weight` | integer 1–100 | Soft rules only; default 50 |
| `subjects` | Ref\[\] | `[{ kind: "guest", id }, { kind: "family", id }]` |
| `target` | object, optional | For feature rules: `{ featureType: "heater" }` or `{ tableId }` |
| `scope` | object | `{ allEvents: true }` or `{ eventIds: ["evt_…"] }` |
| `source` | object | \`{ kind: "gossip" |
| `status` | enum | `proposed` (from gossip, awaiting confirmation), `active`, `disabled` |
| `reasonText` | string | Human line shown on the card: “Nani ke ghutne kharab hain, heater ke paas” |

**Gossip note**: `id`, `kind` (`voice`, `text`), `s3Key` (voice only), `durationSec`, `languageCode` (detected: `hi-IN`, `en-IN`), `transcript`, `status` (`uploaded`, `transcribing`, `parsing`, `ready`, `failed`), `proposedRuleIds`, `ambiguities` (see section 5.5), `error`.

**Solve job**: `id`, `weddingId`, `eventId`, `mode` (`fresh`, `repair`), `status` (`queued`, `running`, `succeeded`, `infeasible`, `failed`), `progress` (0–100), `stage` (`validating`, `building`, `solving`, `saving`), `planId`, `clashIds`, `stats` (`{ solveMs, objective, moves }`), `ttl` (epoch seconds, 7 days).

**Plan**

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `pln_…` |
| `eventId` | string |  |
| `versionNo` | integer | 1, 2, 3… per event; shown as “Plan v3” |
| `basedOnPlanId` | string or null | For repairs |
| `assignments` | map | `{ "gst_…": { tableId: "tbl_…", seat: 3, locked: false, notified: true, notifiedAt } }` |
| `unseated` | string\[\] | Guests attending but with no seat (only if capacity runs out) |
| `score` | object | `{ total: 0–100, softSatisfied: 41, softTotal: 47, warmthMet: 12, warmthNeeded: 12 }` |
| `violations` | Violation\[\] | Soft rules broken: `{ ruleId, guestIds, penalty }`; hard ones only after manual moves |
| `diff` | object, optional | Repairs only: `{ moved: [{ guestId, fromTableId, toTableId }], added: [], removed: [], tablesChanged: 3 }` |
| `origin` | enum | `solver`, `repair`, `manual` |

**Clash**: `id`, `eventId`, `status` (`open`, `resolved`, `ignored`), `kind` (see section 8.1), `ruleIds` (the minimal set that conflicts), `guestIds`, `headline` (“Nani heater ke paas, par Sharma uncle bhi wahin!”), `explanation`, `options` (resolution choices, section 8.3), `resolvedOptionId`, `detectedBy` (`precheck`, `solver_core`, `manual_move`).

**UI state** (per user): `lastRoute`, `lastWeddingId`, `lastEventIdByWedding` (map), `jukebox` (`{ trackId, positionSec, playing: false, volume }`), `dismissedTips` (string\[\]), `prefs` (`{ sound: true, reducedMotion: false, lang: "hinglish" }`).

### 2.3 Key layout

| Item | PK | SK |
| --- | --- | --- |
| Shaadi | `WED#<wid>` | `META` |
| Event | `WED#<wid>` | `EVT#<eid>` |
| Layout | `WED#<wid>` | `EVT#<eid>#LAYOUT` |
| RSVP | `WED#<wid>` | `EVT#<eid>#RSVP#<gid>` |
| Plan | `WED#<wid>` | `EVT#<eid>#PLAN#<pid>` |
| Guest | `WED#<wid>` | `GST#<gid>` |
| Family | `WED#<wid>` | `FAM#<fid>` |
| Rule | `WED#<wid>` | `CON#<cid>` |
| Gossip | `WED#<wid>` | `GSP#<id>` |
| Clash | `WED#<wid>` | `CLH#<clid>` |
| Membership | `USER#<sub>` | `WED#<wid>` (holds title, date, stats copy for the dashboard) |
| UI state | `USER#<sub>` | `UISTATE` |
| Solve job | `JOB#<jid>` | `META` (TTL on `ttl`) |

Access patterns:

1. Dashboard: `Query PK = USER#<sub>, begins_with(SK, "WED#")`.
2. Load a whole shaadi in one call: `Query PK = WED#<wid>` (paginate; a 400-guest wedding with 7 events is about 3,500 items, well under 1 MB per page across 2–4 pages).
3. One event’s RSVPs: `Query PK = WED#<wid>, begins_with(SK, "EVT#<eid>#RSVP#")`.
4. One event’s plans: `begins_with(SK, "EVT#<eid>#PLAN#")`.
5. Poll a job: `GetItem PK = JOB#<jid>`.

No GSI is needed for the must-have scope. Plans store assignments as a map inside one item: 400 guests × about 90 bytes is about 36 KB, under the 400 KB item limit.

Writes use `ConditionExpression: version = :expected`. A mismatch returns HTTP 409 `VERSION_CONFLICT` with the current item, so the client can merge (section 9).

## 3. AWS services and setup

The backend runs in **ap-south-1 (Mumbai)** on 11 AWS services, deployed with one AWS CDK app (TypeScript) in `infra/`. The frontend is hosted on Amplify Hosting and signs in with Cognito through Amplify JS.

*Diagram: One API Lambda fronts the data; two workflows do the slow work (system architecture · 11 AWS components)*

![System architecture](img/architecture.png)

Quick reads (lists, CRUD) go straight through the API Lambda. Slow work (transcribing, rule extraction, solving) runs in Step Functions; the client polls `GET /v1/jobs/{jobId}` every 1.5 seconds until it finishes. Both workflows write their results to DynamoDB.

### 3.1 Services and exact settings

| # | Service | Resource name | Settings |
| --- | --- | --- | --- |
| 1 | IAM + Budgets | `kkb-budget` | Monthly budget USD 15 with email alert at 50% and 90%. Never use root keys; one IAM user or SSO role for CDK deploys |
| 2 | Cognito | `kkb-users` user pool, `kkb-web` app client | Email + password sign-in, email verification on, no client secret (SPA), access token 60 min, refresh token 30 days. Optional Google federated sign-in |
| 3 | Amplify Hosting | `kkb-web` app | Connected to the GitHub repo `apps/web`, branch `main`; build `pnpm build`, output `dist`; SPA rewrite rule `</^[^.]+$/>` → `/index.html` (200) |
| 4 | DynamoDB | `kkb-main` | On-demand capacity, PK `PK` (S), SK `SK` (S), TTL attribute `ttl`, point-in-time recovery on, deletion protection on |
| 5 | S3 | `kkb-media-<accountId>` | Block all public access; prefixes `voice/`, `exports/`, `layouts/`, `tracks/`; CORS allows `PUT`, `GET` from the Amplify domain and `http://localhost:5173`; lifecycle: delete `voice/` after 30 days, `exports/` after 7 days; SSE-S3 encryption |
| 6 | API Gateway | `kkb-http-api` (HTTP API) | JWT authorizer with issuer `https://cognito-idp.ap-south-1.amazonaws.com/<poolId>`, audience = app client id; route `ANY /v1/{proxy+}` → `kkb-api`; `GET /v1/health` unauthenticated; CORS for the same two origins; throttling 50 req/s burst 100 |
| 7 | Lambda | 6 functions (table 3.2) | Python 3.12, arm64, structured JSON logs, X-Ray tracing on |
| 8 | Step Functions | `kkb-gossip`, `kkb-solve` | Standard workflows; state machines in section 3.3 |
| 9 | Transcribe | (no resource) | Batch `StartTranscriptionJob` with `IdentifyLanguage: true`, `LanguageOptions: ["hi-IN", "en-IN"]`, output to `s3://kkb-media-…/voice/transcripts/` |
| 10 | Bedrock | (no resource) | In the console, request model access for Amazon Nova Pro (and optionally Anthropic Claude Sonnet as a fallback). Call through the Converse API with tool use for strict JSON. Model id in env var `BEDROCK_MODEL_ID`; in ap-south-1 use the APAC cross-region inference profile id shown in the console |
| 11 | CloudWatch | log groups per function | 14-day retention; alarm on `kkb-solver` errors > 0 in 5 min and API 5xx > 5 in 5 min |

Check service and model availability in ap-south-1 in the console before the first deploy. If a Bedrock model is missing there, deploy only the Bedrock calls against us-east-1 (cross-region call from the Lambda) and keep everything else in Mumbai.

### 3.2 Lambda functions

| Function | Package | Memory / timeout | Does | IAM permissions (least privilege) |
| --- | --- | --- | --- | --- |
| `kkb-api` | zip, with `pydantic`, `ulid-py`, `boto3` | 512 MB / 15 s | Every `/v1` route: CRUD, presigned URLs, starting workflows, job polling, warmth/noise compute | DynamoDB read/write on `kkb-main`; S3 `PutObject`/`GetObject` on the bucket; `states:StartExecution` on both workflows |
| `kkb-gossip-parse` | zip, `boto3`, `rapidfuzz` | 1024 MB / 60 s | Reads transcript, calls Bedrock, resolves names to guests, writes proposed rules | DynamoDB read/write; S3 `GetObject` on `voice/`; `bedrock:InvokeModel`, `bedrock:Converse` on the model/profile ARN |
| `kkb-precheck` | zip | 512 MB / 30 s | Loads the event, runs static clash checks (section 8.2), builds the solver input JSON into S3 | DynamoDB read; S3 `PutObject` on `jobs/` |
| `kkb-solver` | **container image** (`public.ecr.aws/lambda/python:3.12` + `ortools`) | 3008 MB / 120 s | Builds and solves the CP-SAT model (sections 6 and 7), finds conflict cores (section 8) | S3 `GetObject`/`PutObject` on `jobs/` only |
| `kkb-save-plan` | zip | 512 MB / 30 s | Writes plan, clashes, diff, stats; updates event and shaadi stats; marks job done | DynamoDB read/write; S3 `GetObject` on `jobs/` |
| `kkb-export` | container image (`weasyprint`) | 1536 MB / 60 s | Renders seating chart PDF and table cards; CSV | DynamoDB read; S3 `PutObject` on `exports/` |

The solver gets a container image because OR-Tools plus its native libraries can exceed the 250 MB unzipped zip limit on some builds; images allow 10 GB.

### 3.3 Step Functions state machines

**`kkb-gossip`** (input: `{ weddingId, gossipId, kind, s3Key? }`)

1. `Choice: kind` → `text` skips to step 5.
2. `StartTranscriptionJob` (SDK integration `arn:aws:states:::aws-sdk:transcribe:startTranscriptionJob`), job name = `gossipId`.
3. `Wait 5s` → `GetTranscriptionJob` → `Choice` on `TranscriptionJobStatus`: `IN_PROGRESS` loops (max 60 loops), `FAILED` → mark gossip failed.
4. `UpdateItem` gossip `status = parsing`.
5. `Invoke kkb-gossip-parse` with retry (2 attempts, backoff 2×) on `ThrottlingException`.
6. `Succeed`. Any failure → `Catch` → `UpdateItem` gossip `status = failed`, `error`.

**`kkb-solve`** (input: `{ weddingId, eventId, jobId, mode, timeLimitSec }`)

1. `UpdateItem` job `status = running, stage = validating, progress = 5`.
2. `Invoke kkb-precheck` → returns `{ ok, inputKey, clashes[] }`.
3. `Choice: ok == false` → `Invoke kkb-save-plan` with `{ outcome: "infeasible", clashes }` → end.
4. `UpdateItem` job `stage = solving, progress = 25`.
5. `Invoke kkb-solver` with `{ inputKey, mode, timeLimitSec }` → `{ status, outputKey }`. Retry once on `Lambda.ServiceException`.
6. `Invoke kkb-save-plan` with `{ outputKey }` → writes plan or clashes, sets job `succeeded` or `infeasible`, `progress = 100`.
7. `Catch` anywhere → job `status = failed` with `error.code`.

### 3.4 Environment variables

| Variable | Used by | Example |
| --- | --- | --- |
| `TABLE_NAME` | all | `kkb-main` |
| `MEDIA_BUCKET` | api, gossip-parse, precheck, solver, save-plan, export | `kkb-media-123456789012` |
| `GOSSIP_SFN_ARN`, `SOLVE_SFN_ARN` | api | state machine ARNs |
| `BEDROCK_MODEL_ID` | gossip-parse | Nova Pro inference profile id |
| `BEDROCK_REGION` | gossip-parse | `ap-south-1` (or `us-east-1`) |
| `SOLVER_MAX_SECONDS` | solver | `25` |
| `SOLVER_WORKERS` | solver | `4` |
| `ALLOWED_ORIGINS` | api | `https://main.<id>.amplifyapp.com,http://localhost:5173` |
| `LOG_LEVEL` | all | `INFO` |

Frontend `.env`: `VITE_API_BASE_URL`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, `VITE_AWS_REGION`, `VITE_USE_MOCKS` (`true` while the backend is not ready).

### 3.5 Repository layout

```
kaun-kahan-baithega/
  apps/web/                 React + Vite + TS frontend
  services/api/             kkb-api Lambda (Python)
  services/gossip/          kkb-gossip-parse
  services/solver/          kkb-precheck, kkb-solver (Dockerfile), kkb-save-plan
  services/export/          kkb-export (Dockerfile)
  packages/contract/        openapi.yaml + generated TS types + zod schemas + MSW mocks
  infra/                    AWS CDK app (TypeScript)
  seed/                     demo shaadi JSON (Riya ki Shaadi, 96 guests, 3 events)
```

`packages/contract/openapi.yaml` is the single source of truth for section 4. The frontend generates types with `openapi-typescript`; the backend validates with Pydantic models generated by `datamodel-code-generator`. A change to an endpoint starts with a change to this file.

## 4. Shared API contract

Every screen in the design spec calls only the endpoints below. Frontend and backend both build against `packages/contract/openapi.yaml`, generated from this section; the frontend uses MSW mocks of the same shapes until the backend is live (`VITE_USE_MOCKS=true`).

### 4.1 Conventions

- **Base URL:** `${VITE_API_BASE_URL}/v1`. JSON only, UTF-8 (Devanagari text is stored and returned as is).
- **Auth:** `Authorization: Bearer <Cognito access token>` on every route except `GET /v1/health`. The API Lambda checks that the caller owns (or is a member of) the shaadi in the path; otherwise `404` (not `403`, so IDs don’t leak).
- **Casing:** JSON fields in camelCase. Enums in lower snake case.
- **Timestamps:** ISO 8601 UTC strings. Dates `YYYY-MM-DD`.
- **Optimistic locking:** every mutable object returns `version`. `PATCH` and `PUT` bodies must send `version`; a stale one returns `409`.
- **Idempotency:** `POST` routes that create things accept header `Idempotency-Key` (a client UUID). A repeat within 24 hours returns the first response. The client sends one on every create so retries after a dropped connection don’t double-create guests.
- **Pagination:** list routes return `{ items: [...], nextCursor: string | null }`; pass `?cursor=` for the next page; default `limit=200`, max 500.
- **Errors:** always this shape, with a Hinglish `messageHi` for toasts:

```json
{
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "This item changed since you loaded it.",
    "messageHi": "Kisi aur ne pehle badal diya. Naya version dekh lo.",
    "details": { "current": { "...": "current item" } }
  }
}
```

| HTTP | `code` | When |
| --- | --- | --- |
| 400 | `VALIDATION_FAILED` | Body fails the schema; `details.fields` lists `{ path, issue }` |
| 401 | `UNAUTHENTICATED` | Missing or expired token |
| 404 | `NOT_FOUND` | Unknown ID or not the caller’s shaadi |
| 409 | `VERSION_CONFLICT` | Stale `version` |
| 409 | `DUPLICATE` | Same shaadi title already exists for this user |
| 413 | `TOO_LARGE` | Voice note over 5 minutes or 25 MB; more than 1,000 guests |
| 422 | `RULE_INVALID` | Rule refers to a guest, family or feature that does not exist |
| 422 | `TABLE_FULL` | Manual move into a full table |
| 429 | `RATE_LIMITED` | More than 3 solve jobs running for one user |
| 500 | `INTERNAL` | Anything else; `details.requestId` for logs |

### 4.2 Endpoint list

All paths below sit under `/v1`.

| # | Method and path | Purpose | Used by screen |
| --- | --- | --- | --- |
| 1 | `GET /health` | Liveness, no auth | Splash |
| 2 | `GET /me/ui-state` | Restore last route, jukebox, prefs | App shell on load |
| 3 | `PUT /me/ui-state` | Save UI state (debounced) | App shell |
| 4 | `GET /weddings` | List my shaadis | Shaadi Dashboard |
| 5 | `POST /weddings` | Create “\_\_\_\_\_ ki Shaadi” with events | New Shaadi modal |
| 6 | `GET /weddings/{wid}` | Shaadi meta + events + stats | Wedding Home |
| 7 | `PATCH /weddings/{wid}` | Rename blank, date, city, sides | Wedding Home, settings |
| 8 | `DELETE /weddings/{wid}` | Delete (soft for 7 days) | Dashboard card menu |
| 9 | `POST /weddings/{wid}/duplicate` | Copy as template (guests, rules, layouts; no plans) | Dashboard card menu |
| 10 | `GET /weddings/{wid}/snapshot` | Everything for one shaadi in one payload | Any wedding screen on first load |
| 11 | `POST /weddings/{wid}/events` | Add an event | Event tabs “+” |
| 12 | `PATCH /weddings/{wid}/events/{eid}` | Edit label, date, order | Event tabs |
| 13 | `DELETE /weddings/{wid}/events/{eid}` | Delete event | Event tabs |
| 14 | `POST /weddings/{wid}/events/{eid}/duplicate` | Copy layout and RSVPs to a new event | Event tabs |
| 15 | `GET /weddings/{wid}/guests` | List guests | Mehmaan List |
| 16 | `POST /weddings/{wid}/guests` | Create one or many (`{ guests: [...] }`, max 200 per call) | Add guest drawer, bulk paste |
| 17 | `POST /weddings/{wid}/guests/import-url` | Presigned PUT for a CSV | CSV import |
| 18 | `POST /weddings/{wid}/guests/import` | Parse uploaded CSV, return preview or commit | CSV import |
| 19 | `PATCH /weddings/{wid}/guests/{gid}` | Edit guest | Guest drawer |
| 20 | `DELETE /weddings/{wid}/guests/{gid}` | Delete guest (also removes from plans; flags rules) | Guest drawer |
| 21 | `GET/POST /weddings/{wid}/families` | List / create families | Khandaan view |
| 22 | `PATCH/DELETE /weddings/{wid}/families/{fid}` | Edit / delete family | Khandaan view |
| 23 | `GET /weddings/{wid}/events/{eid}/rsvps` | RSVP list for event | Mehmaan List, RSVP panel |
| 24 | `PUT /weddings/{wid}/events/{eid}/rsvps` | Batch set statuses (`{ updates: [{ guestId, status }] }`) | RSVP panel, Late Arrivals |
| 25 | `GET /weddings/{wid}/events/{eid}/layout` | Hall layout with computed scores | Hall Designer, Seating Board |
| 26 | `PUT /weddings/{wid}/events/{eid}/layout` | Save whole layout; returns recomputed warmth/noise | Hall Designer |
| 27 | `POST /weddings/{wid}/events/{eid}/layout/preview-scores` | Compute scores without saving (live heatmap while dragging) | Hall Designer |
| 28 | `GET /weddings/{wid}/rules` | List rules (`?eventId=&status=`) | Niyam Ledger |
| 29 | `POST /weddings/{wid}/rules` | Create a manual rule | Rule editor |
| 30 | `PATCH /weddings/{wid}/rules/{cid}` | Edit, confirm (`status: active`), disable | Gup-Shup cards, Ledger |
| 31 | `DELETE /weddings/{wid}/rules/{cid}` | Delete rule | Ledger |
| 32 | `POST /weddings/{wid}/rules/confirm` | Confirm or reject many proposed rules at once (`{ confirm: [ids], reject: [ids] }`) | Gup-Shup |
| 33 | `POST /weddings/{wid}/gossip/upload-url` | Presigned PUT for a voice note | Gup-Shup recorder |
| 34 | `POST /weddings/{wid}/gossip` | Submit voice (s3Key) or text; starts workflow | Gup-Shup |
| 35 | `GET /weddings/{wid}/gossip` | List past notes | Gup-Shup history |
| 36 | `GET /weddings/{wid}/gossip/{gsid}` | Status, transcript, proposed rules, ambiguities | Gup-Shup (polled) |
| 37 | `POST /weddings/{wid}/gossip/{gsid}/resolve` | Answer ambiguities (“which Sharma uncle?”) | Ambiguity sheet |
| 38 | `POST /weddings/{wid}/events/{eid}/solve` | Start fresh solve or repair; returns `jobId` | Seating Board, Late Arrivals |
| 39 | `GET /jobs/{jobId}` | Poll job | Solving overlay |
| 40 | `GET /weddings/{wid}/events/{eid}/plans` | Plan versions (summaries) | Plan history |
| 41 | `GET /weddings/{wid}/events/{eid}/plans/{pid}` | One plan (use `current` as pid for the active one) | Seating Board |
| 42 | `POST /weddings/{wid}/events/{eid}/plans/{pid}/moves` | Manual drag-and-drop moves; returns new violations and clashes | Seating Board |
| 43 | `POST /weddings/{wid}/events/{eid}/plans/{pid}/activate` | Make a version current | Plan history |
| 44 | `POST /weddings/{wid}/events/{eid}/plans/{pid}/notify` | Mark guests pakka (`{ guestIds }` or `{ all: true }`) | Seating Board, Export |
| 45 | `POST /weddings/{wid}/events/{eid}/plans/{pid}/lock` | Lock or unlock guests to their table (`{ guestIds, locked }`) | Seating Board |
| 46 | `GET /weddings/{wid}/events/{eid}/plans/{pid}/diff?against={pid2}` | Compare two versions | Diff view |
| 47 | `GET /weddings/{wid}/clashes` | List (`?eventId=&status=open`) | Pange Centre, badge |
| 48 | `GET /weddings/{wid}/clashes/{clid}` | One clash with options | Clash Resolver |
| 49 | `POST /weddings/{wid}/clashes/{clid}/resolve` | Apply an option (`{ optionId, thenRepair: bool }`) | Clash Resolver |
| 50 | `POST /weddings/{wid}/clashes/{clid}/ignore` | Ignore (soft clashes only) | Clash Resolver |
| 51 | `POST /weddings/{wid}/events/{eid}/exports` | Start export (\`{ format: pdf\_chart | pdf\_cards |
| 52 | `GET /weddings/{wid}/exports/{xid}` | Poll export; returns presigned download URL | Export screen |
| 53 | `GET /tracks` | Jukebox track list (optional for the MVP: the frontend reads a static file instead, see 4.3) | Jukebox |

`thenRepair: true` on route 49 means “apply the option and immediately start a repair solve”; the response then also carries a `jobId`.

### 4.3 Request and response shapes

**5. `POST /weddings`**

```json
// request
{
  "blank": "Riya",
  "date": "2027-02-14",
  "city": "Jaipur",
  "sides": { "ladkewale": { "label": "Malhotra parivaar" }, "ladkiwale": { "label": "Sharma parivaar" } },
  "events": ["haldi", "mehendi", "sangeet", "shaadi", "reception"],
  "coverAvatar": "ladki"
}
// 201 response
{
  "wedding": { "id": "wed_01JF8Z…", "blank": "Riya", "title": "Riya ki Shaadi", "date": "2027-02-14", "city": "Jaipur",
    "sides": { "...": "..." }, "coverAvatar": "ladki",
    "stats": { "guests": 0, "events": 5, "openClashes": 0, "seatedPct": 0 }, "version": 1,
    "createdAt": "2026-12-20T07:30:00Z", "updatedAt": "2026-12-20T07:30:00Z" },
  "events": [ { "id": "evt_01JF90…", "type": "haldi", "label": "Haldi", "labelHi": "हल्दी", "order": 0, "currentPlanId": null, "version": 1 } ]
}
```

Each new event gets a default layout: a 30 × 20 m indoor hall, one door at the bottom centre, no tables. `blank` is trimmed; if it already ends in “ki Shaadi” that suffix is stripped before building `title`.

**10. `GET /weddings/{wid}/snapshot`** returns everything the wedding screens need in one call (the client caches it, section 9):

```json
{
  "wedding": { "...": "Shaadi" },
  "events": [ { "...": "Event" } ],
  "guests": [ { "...": "Guest" } ],
  "families": [ { "...": "Family" } ],
  "rules": [ { "...": "Rule" } ],
  "rsvps": { "evt_01JF90…": { "gst_01JF91…": "yes" } },
  "layouts": { "evt_01JF90…": { "...": "Layout" } },
  "currentPlans": { "evt_01JF90…": { "...": "Plan" } },
  "openClashes": [ { "...": "Clash" } ],
  "serverTime": "2026-12-20T07:31:00Z"
}
```

**16. `POST /weddings/{wid}/guests`**

```json
// request
{ "guests": [
  { "name": "Kamla Devi", "aliases": ["Nani", "Nani ji"], "relation": "bride's maternal grandmother",
    "side": "ladkiwale", "familyId": "fam_01JF92…", "avatar": "dadi", "ageGroup": "elder", "gender": "f",
    "needs": { "wheelchair": false }, "rsvp": { "evt_01JF90…": "yes", "evt_01JF9A…": "pending" } }
] }
// 201 response
{ "guests": [ { "id": "gst_01JF91…", "name": "Kamla Devi", "needs": { "wheelchair": false, "warmSeat": true, "quietSeat": true, "nearExit": false }, "version": 1, "...": "..." } ],
  "defaultRulesCreated": [ "con_01JF95…" ] }
```

If `avatar` is missing the server picks it from `ageGroup` and the optional `gender` (`f`, `m`, `x`): elder = `dadi`/`dada`, adult = `mummy`/`papa`, young = `ladki`/`ladka`, child = `munni`/`munna`; `x` uses the female avatar of the group and the user can change it.

**18. `POST /weddings/{wid}/guests/import`**: body `{ s3Key, commit: false }` returns `{ preview: [{ row, guest, errors[] }], columnsDetected }`. Then `{ s3Key, commit: true, mapping }` creates them. Accepted columns: `name`, `aliases` (semicolon separated), `side`, `family`, `age_group`, `gender`, `wheelchair`, `phone`, plus one column per event label with `yes/no/maybe`.

**26. `PUT /weddings/{wid}/events/{eid}/layout`**

```json
// request
{ "version": 4,
  "hall": { "widthM": 40, "heightM": 25, "shape": "rect", "indoor": false },
  "tables": [ { "id": "tbl_01JF93…", "label": "Gulab", "shape": "round", "capacity": 10, "x": 8.5, "y": 6, "rotation": 0, "accessible": true, "reservedFor": null } ],
  "features": [ { "id": "ftr_01JF94…", "type": "heater", "x": 9, "y": 4, "label": "Angithi 1" },
                { "id": "ftr_01JF9B…", "type": "door", "x": 20, "y": 25 } ] }
// 200 response: same layout with computed fields
{ "layout": { "version": 5, "tables": [ { "id": "tbl_01JF93…", "warmth": 82, "noise": 30, "distanceToExit": 21.4, "...": "..." } ], "computedAt": "…" },
  "affectedPlans": [ { "planId": "pln_01JF98…", "guestsNowViolating": 3 } ] }
```

The client generates table and feature IDs itself (ULID with prefix) so new items can be drawn offline and saved later.

**30. `PATCH /weddings/{wid}/rules/{cid}`**: any subset of `{ type, strength, weight, subjects, target, scope, status, reasonText }` plus `version`.

**33 and 34. Voice gossip**

```json
// 33 request
{ "contentType": "audio/webm", "durationSec": 42 }
// 33 response
{ "uploadUrl": "https://kkb-media-….s3.ap-south-1.amazonaws.com/voice/wed_…/gsp_….webm?X-Amz-…", "s3Key": "voice/wed_…/gsp_….webm", "gossipId": "gsp_01JF96…", "expiresIn": 300 }
// client PUTs the blob to uploadUrl, then:
// 34 request
{ "gossipId": "gsp_01JF96…", "kind": "voice", "s3Key": "voice/wed_…/gsp_….webm", "eventScope": { "allEvents": true } }
// 34 request, text variant (no upload)
{ "kind": "text", "text": "Sharma uncle ko Gupta ji se door rakhna, aur Nani ko heater ke paas.", "eventScope": { "eventIds": ["evt_01JF9A…"] } }
// 34 response (202)
{ "gossip": { "id": "gsp_01JF96…", "status": "transcribing" } }
```

Accepted audio: `audio/webm` (Chrome MediaRecorder), `audio/mp4` (Safari), `audio/mpeg`, `audio/wav`, `audio/ogg`. Max 5 minutes. Transcribe accepts webm, ogg, mp4, mp3, wav and flac; `kkb-api` maps the content type to Transcribe’s `MediaFormat`.

**36. `GET /weddings/{wid}/gossip/{gsid}`** (when `status = ready`)

```json
{ "gossip": {
  "id": "gsp_01JF96…", "status": "ready", "languageCode": "hi-IN",
  "transcript": "शर्मा अंकल को गुप्ता जी से दूर रखना, और नानी को हीटर के पास।",
  "transcriptLatin": "Sharma uncle ko Gupta ji se door rakhna, aur Nani ko heater ke paas.",
  "highlights": [ { "start": 0, "end": 12, "guestId": "gst_01JF91…" } ],
  "proposedRules": [ {
    "id": "con_01JF95…", "type": "apart", "strength": "hard", "weight": 100,
    "subjects": [ { "kind": "guest", "id": "gst_01JF91…" }, { "kind": "guest", "id": "gst_01JF9C…" } ],
    "status": "proposed", "confidence": 0.92,
    "source": { "kind": "gossip", "gossipId": "gsp_01JF96…", "quote": "Sharma uncle ko Gupta ji se door rakhna" },
    "reasonText": "Sharma uncle aur Gupta ji alag tables par" } ],
  "ambiguities": [ {
    "id": "amb_1", "mention": "Gupta ji", "quote": "Gupta ji se door",
    "candidates": [ { "guestId": "gst_01JF9C…", "name": "Suresh Gupta", "score": 0.81 },
                    { "guestId": "gst_01JF9D…", "name": "Ramesh Gupta", "score": 0.79 } ],
    "blocksRuleIds": [ "con_01JF95…" ] } ]
} }
```

`highlights` offsets index into `transcriptLatin`.

**37. `POST /weddings/{wid}/gossip/{gsid}/resolve`**: `{ answers: [{ ambiguityId: "amb_1", guestId: "gst_01JF9C…" } | { ambiguityId, createGuest: { name: "Gupta ji", side: "ladkewale" } } | { ambiguityId, skip: true }] }` → returns the updated gossip with rules rewritten.

**38. `POST /weddings/{wid}/events/{eid}/solve`**

```json
// request
{ "mode": "repair", "basePlanId": "pln_01JF98…", "timeLimitSec": 20,
  "options": { "respectLocks": true, "moveCostNotified": 1000, "moveCostUnnotified": 10, "allowSplitFamilies": false } }
// 202 response
{ "job": { "id": "job_01JF97…", "status": "queued", "progress": 0 } }
```

`mode: "fresh"` ignores `basePlanId` and the move costs. Only one job per event runs at a time; a second call returns the running job.

**39. `GET /jobs/{jobId}`**

```json
{ "job": { "id": "job_01JF97…", "status": "succeeded", "stage": "saving", "progress": 100,
  "planId": "pln_01JF9E…", "clashIds": [],
  "stats": { "solveMs": 3820, "objective": 1840, "moves": 4, "tablesChanged": 3, "softSatisfied": 41, "softTotal": 47 },
  "message": "Sirf 3 tables hile, baaki sab apni jagah!" } }
```

With `status: "infeasible"`, `planId` is null and `clashIds` lists the new clashes. The client then shows the clash toast.

**41. Plan** (shape from section 2.2), plus `tablesView` for fast rendering: `[{ tableId, guestIds: [...], fill: 8, capacity: 10, warmth: 82, flags: ["warm", "accessible"] }]`.

**42. `POST …/plans/{pid}/moves`**

```json
// request
{ "version": 7, "moves": [ { "guestId": "gst_01JF91…", "toTableId": "tbl_01JF9F…", "seat": null } ] }
// 200 response
{ "plan": { "...": "updated plan, origin: manual" },
  "newViolations": [ { "ruleId": "con_01JF95…", "strength": "hard", "guestIds": ["gst_01JF91…", "gst_01JF9C…"], "headline": "Sharma uncle aur Gupta ji ek hi table par!" } ],
  "newClashIds": [ "clh_01JF99…" ] }
```

Manual moves never fail because a rule breaks: the move is saved and the broken hard rule becomes a clash (`detectedBy: manual_move`). The only refusals are capacity (`422 TABLE_FULL`) and unknown IDs.

**46. Diff**: `{ moved: [{ guestId, fromTableId, toTableId }], added: [guestId], removed: [guestId], tablesChanged: 3, notifiedMoved: 0 }`.

**48. Clash**

```json
{ "clash": {
  "id": "clh_01JF99…", "eventId": "evt_01JF9A…", "status": "open", "kind": "feature_capacity",
  "headline": "Heater ke paas sirf 10 kursiyan, par 14 log garmi maang rahe hain!",
  "explanation": "14 guests need a warm seat. Only Table Gulab (10 seats) has warmth above 70.",
  "ruleIds": [ "con_01JF95…", "…" ], "guestIds": [ "gst_…" ],
  "options": [
    { "id": "opt_add_heater", "label": "Ek aur heater lagao", "effect": "Adds a heater next to Table Chameli (layout change)", "cost": "low", "recommended": true },
    { "id": "opt_soften", "label": "4 logon ki garmi wali shart narm karo", "effect": "Turns 4 youngest warm-seat rules soft", "cost": "medium" },
    { "id": "opt_bigger_table", "label": "Gulab ko 14 seat ka banao", "effect": "Changes Gulab to a 14-seat long table", "cost": "low" } ],
  "detectedBy": "precheck", "createdAt": "…" } }
```

**53. Jukebox music (MVP: no backend).** For the first version, 4–6 royalty-free MP3s (each 2–4 minutes, under 5 MB) ship inside the frontend at `apps/web/public/tracks/`, listed in `public/tracks/tracks.json`: `{ tracks: [{ id, title, titleHi, mood: "baraat"|"sangeet"|"shehnai"|"mehendi", durationSec, file: "/tracks/dhol-baraat.mp3", license, source }] }`. Pick tracks tagged Indian, shehnai, dhol, bhangra or wedding on free-licence libraries such as Pixabay Music or the YouTube Audio Library, and record each track’s licence and source URL in the file. This avoids copyright claims on the demo video. `GET /v1/tracks` returns the same shape and is only needed if tracks later move to S3. A Spotify playlist embed (iFrame API) is the stretch upgrade for real Bollywood songs; it plays full tracks only for visitors logged into Spotify.

### 4.4 Mocking for parallel builds

`packages/contract/mocks/` holds MSW handlers for all 53 routes, backed by an in-memory copy of `seed/riya-ki-shaadi.json` (96 guests, 12 families, 3 events, 18 rules, 1 open clash). Mock rules:

1. `POST /solve` returns a job that walks `queued → running (25, 60, 90) → succeeded` over 4 seconds, then a plan from the seed. If the event has an open hard clash, it ends `infeasible` instead.
2. `POST /gossip` walks `transcribing → parsing → ready` over 3 seconds and returns two canned rules and one ambiguity.
3. `PUT` and `PATCH` routes enforce `version` exactly like the real API, so the conflict path can be tested.
4. A query flag `?mockFail=VERSION_CONFLICT` (any code) forces that error, for building error states.

The backend’s contract tests (section 10) run the same request/response examples against the real API.

## 5. Gossip-to-rules logic

A voice note or text becomes rules in 5 steps: transcribe, normalise, extract with Bedrock, match names to guests, then save as proposed rules for the planner to confirm. Nothing from gossip affects a plan until the planner confirms it.

### 5.1 Pipeline

1. **Transcribe** (voice only). `StartTranscriptionJob` with `IdentifyLanguage: true`, `LanguageOptions: ["hi-IN", "en-IN"]`, `Settings.ShowSpeakerLabels: false`. Hinglish usually comes back as `hi-IN` in Devanagari with English words transliterated ("हीटर"). Store the raw transcript.
2. **Normalise.** Build `transcriptLatin` with a Bedrock call (or the `indic-transliteration` Python package) that romanises Devanagari, keeping English words as English. Both forms go into the extraction prompt; matching uses both.
3. **Extract.** One Bedrock Converse call with the roster, the venue features and the transcript, forced to call the tool `emit_rules` (schema in 5.3). Temperature 0.
4. **Resolve names** (5.4). Every mention becomes a guest ID, a family ID, or an ambiguity.
5. **Save.** Write each rule with `status: proposed`, `source.quote`, `confidence`. Rules blocked by an ambiguity get `status: proposed` and `blockedBy: [ambiguityId]`; the UI shows them greyed until the ambiguity is answered. Set gossip `status: ready`.

### 5.2 Extraction prompt

System prompt for `kkb-gossip-parse` (store in `services/gossip/prompts/extract_v1.txt`):

```text
You turn Indian wedding family gossip into seating rules.
The input is a transcript in Hindi, English or Hinglish (code-mixed), given both in its
original script and romanised. People are named by relation or nickname far more often
than by full name: "Bade Mama", "Sharma uncle", "Pinky didi", "Nani", "dulhe ke chacha".

You get: the guest roster (id, name, aliases, relation, side, family), the families, and
the venue features present in this event (heater, door, stage, dj_speaker, buffet, ramp...).

Rules:
1. Emit only rules the speaker actually asked for or clearly implied. Never invent one.
2. For every person mentioned, copy the exact words used (mention) and, if you are sure,
   the matching guest or family id. If two or more roster entries could fit, leave the id
   empty and list candidate ids. Never guess.
3. Strength: "hard" when the speaker insists or gives a strong reason (fights, health,
   "bilkul", "kabhi nahi", "zaroor", "must"). "soft" for wishes ("achha hoga", "ho sake to",
   "try karna"). Weight 1-100 for soft rules: 30 mild, 60 normal, 85 strong.
4. Health reasons (knees, cold, hearing) map to feature rules: cold or joint pain ->
   near heater / away from door; hearing or headache -> away from dj_speaker and stage;
   wheelchair -> accessible table.
5. "Ek saath", "saath mein", "ek hi table" -> together. "Door rakhna", "alag",
   "aamne-saamne mat" -> apart. "Bachche apne mummy-papa ke saath" -> together with family.
6. reasonText: one short Hinglish line in Latin script, under 70 characters, that a
   family member would say, e.g. "Nani ke ghutne kharab hain, heater ke paas".
7. Keep the quote: the shortest part of the transcript that states the rule.
8. If the gossip says nothing about seating, emit no rules and set note to explain.
Always answer by calling emit_rules.
```

User message template:

```text
<roster>{json list: id, name, aliases, relation, side, familyId, ageGroup}</roster>
<families>{json list: id, name, side}</families>
<features>{json list of feature types present in the scoped events}</features>
<transcript_original>{transcript}</transcript_original>
<transcript_latin>{transcriptLatin}</transcript_latin>
```

For rosters over 300 guests, send only guests whose name, alias, relation or family name shares a token (after lowercasing and stripping honorifics) with the transcript, plus every elder; this keeps the prompt under 30k tokens.

### 5.3 Tool schema `emit_rules`

```json
{
  "name": "emit_rules",
  "input_schema": {
    "type": "object",
    "required": ["rules"],
    "properties": {
      "rules": { "type": "array", "items": {
        "type": "object",
        "required": ["type", "strength", "people", "quote", "reasonText", "confidence"],
        "properties": {
          "type": { "enum": ["apart", "together", "near_feature", "away_from_feature", "accessible_seat", "same_side_mix", "kids_with_family", "fixed_table", "not_table"] },
          "strength": { "enum": ["hard", "soft"] },
          "weight": { "type": "integer", "minimum": 1, "maximum": 100 },
          "people": { "type": "array", "items": {
            "type": "object", "required": ["mention"],
            "properties": {
              "mention": { "type": "string" },
              "guestId": { "type": "string" },
              "familyId": { "type": "string" },
              "candidateIds": { "type": "array", "items": { "type": "string" } } } } },
          "featureType": { "enum": ["heater", "bonfire", "door", "open_side", "ac_vent", "stage", "dj_speaker", "buffet", "ramp", "washroom", "mandap"] },
          "tableLabel": { "type": "string" },
          "quote": { "type": "string" },
          "reasonText": { "type": "string", "maxLength": 80 },
          "confidence": { "type": "number", "minimum": 0, "maximum": 1 } } } },
      "note": { "type": "string" }
    }
  }
}
```

Converse call settings: `inferenceConfig: { temperature: 0, maxTokens: 2000 }`, `toolConfig: { tools: [emit_rules], toolChoice: { tool: { name: "emit_rules" } } }`. Validate the tool input with Pydantic; on a validation error, retry once with the error appended as a user message; on a second failure mark the gossip `failed` with `error.code = EXTRACTION_INVALID`.

### 5.4 Name resolution

Bedrock’s IDs are checked, never trusted blindly. For each `people[]` entry:

1. **Normalise the mention:** lowercase, romanise, strip honorifics and fillers (`ji`, `sahab`, `uncle`, `aunty`, `didi`, `bhaiya`, `bhai`, `wale`, `wali`) into a separate `honorific` field. “Sharma uncle ji” → core `sharma`, honorific `uncle`.
2. **Exact alias hit:** if the full normalised mention equals a normalised alias of exactly one guest, take it (score 1.0).
3. **Fuzzy score** against every guest: `max(token_set_ratio(core, name), token_set_ratio(core, alias_i))` with `rapidfuzz`, plus bonuses: +0.10 if the honorific fits the guest (`uncle`/`aunty` → adult or elder; `didi`/`bhaiya` → young; `nani`/`dadi`/`nana`/`dada` → elder), +0.10 if the relation words match (`mama` in mention and `mama` in relation), +0.05 if Bedrock picked this guest.
4. **Family mentions** (“Sharma family”, “Guptas”, “Lucknow wale”) match families by the same scoring on family names; a family subject expands to all its attending members at solve time.
5. **Decide:** top score ≥ 0.85 and at least 0.08 above the second → resolved. Top score 0.55–0.85 or a gap under 0.08 → ambiguity with the top 4 candidates. Below 0.55 → ambiguity with an extra choice “create new guest” pre-filled with the mention.
6. **Relation words with no name** (“dulhe ke chacha”) are matched only against `relation` and aliases; with several hits they always become an ambiguity.

### 5.5 Ambiguities

Shape is in section 4.3 (route 36). The UI asks “Kaunse Gupta ji?” with chibi cards for the candidates. Answers (route 37) rewrite the blocked rules and, when the planner picks “create new guest”, create the guest with avatar from the honorific (`uncle` → `papa`, `aunty` → `mummy`, `nani` → `dadi`). Each answer is also saved as a new alias on the chosen guest (“Gupta ji” added to Suresh Gupta), so the next gossip resolves it automatically.

### 5.6 Confidence and auto-confirm

- Every gossip rule starts as `proposed`. The planner confirms with one tap per card or “Sab Pakka” for all.
- Optional setting `autoConfirmAbove: 0.9` (off by default): rules with confidence ≥ 0.9 and no ambiguity are saved `active` straight away, with a toast “3 niyam apne aap pakke ho gaye”.
- Duplicates: before saving, compare with existing rules of the same type and same subject set; if one exists, keep the stronger (`hard` beats `soft`, higher weight wins), append the new quote to `source.quotes`, and show the card as “Pehle se pata tha” (already known).
- Contradictions with an existing rule (new `together` vs old `apart` for the same pair) are saved as proposed with `conflictsWith: [ruleId]`; the card shows both and asks which one stands.

### 5.7 Test transcripts

| Input | Expected rules |
| --- | --- |
| “Sharma uncle ko Gupta ji se door rakhna, dono ki 2019 se baat band hai” | `apart` hard between the two guests; reason “2019 se baat band hai” |
| “Nani ko heater ke paas bithana, unke ghutne kharab hain” | `near_feature` hard, heater; plus `away_from_feature` soft 60, door |
| “Ho sake to Pinky aur Bunty ko saath bitha dena” | `together` soft 60 |
| “Bachche apni mummy ke saath hi baithenge” | `kids_with_family` hard for every child guest |
| “Tauji ko DJ ke paas mat bithana, unhe sunai kam deta hai par shor se sar dukhta hai” | `away_from_feature` hard, dj\_speaker |
| “Kal mausam achha rahega” | no rules; note explains there is nothing about seating |

## 6. Seating solver logic

The solver assigns every attending guest to one table with Google OR-Tools CP-SAT. Hard rules are constraints; soft rules, warmth needs and family cohesion are weighted terms in the objective. A 400-guest, 40-table event builds about 16,000 boolean variables and should solve to a good plan in under 20 seconds on 4 workers.

### 6.1 Table scores (computed on every layout save)

Warmth and noise are 0–100 scores per table, computed in `kkb-api` (pure Python, no solver) from the distance `d` in metres between the table centre and each feature. Each feature type has a strength `s` and a reach `r` (metres):

```latex
\text{warmth}(t) = \mathrm{clamp}_{0}^{100}\Big( b + \sum_{f \in \text{warm}} s_f\, e^{-d(t,f)/r_f} - \sum_{f \in \text{cold}} s_f\, e^{-d(t,f)/r_f} \Big)
```

```latex
\text{noise}(t) = \mathrm{clamp}_{0}^{100}\Big( 10 + \sum_{f \in \text{loud}} s_f\, e^{-d(t,f)/r_f} \Big)
```

Base `b` is 50 for an indoor hall and 30 for an outdoor venue (`hall.indoor = false`).

| Feature type | Group | Strength s | Reach r (m) |
| --- | --- | --- | --- |
| `heater` | warm | 45 | 4 |
| `bonfire` | warm | 60 | 6 |
| `door` | cold | 30 | 5 |
| `open_side` | cold | 25 | 6 |
| `ac_vent` | cold | 35 | 4 |
| `dj_speaker` | loud | 70 | 6 |
| `stage` | loud | 40 | 8 |
| `buffet` | loud | 15 | 4 |

`distanceToExit` = distance to the nearest `door` or `ramp`. A table is **warm** if warmth ≥ 70, **quiet** if noise ≤ 35, **near exit** if distance ≤ 8 m. These thresholds live in one config object `SCORE_THRESHOLDS` shared by the API, the solver and the mocks.

### 6.2 Rule types

| Type | Subjects | Hard meaning | Soft meaning (penalty × weight) |
| --- | --- | --- | --- |
| `apart` | 2+ guests or families | Never at the same table | Penalty if at the same table |
| `together` | 2+ guests or families | Same table (total size must fit one table) | Penalty for each pair split |
| `near_feature` | guests | Only tables within `maxDistM` (default 5) of a feature of `featureType`; for heater/bonfire, “warm” tables qualify | Penalty scaled by how far from the feature |
| `away_from_feature` | guests | No table within `minDistM` (default 5); for dj\_speaker/stage, “quiet” tables only | Penalty scaled by closeness |
| `accessible_seat` | guests | Only `accessible: true` tables | (always hard) |
| `fixed_table` | guests | Exactly the given table | Penalty if elsewhere |
| `not_table` | guests | Never the given table | Penalty if there |
| `kids_with_family` | child guests | Same table as at least one adult of their family | Penalty if not |
| `same_side_mix` | a table group or all | (not hard) | Reward tables that mix ladkewale and ladkiwale, for icebreaker tables |

Guest `needs` become implicit rules at solve time, unless an explicit rule for the same guest and type exists: `warmSeat` → soft `near_feature` heater weight 70; `quietSeat` → soft `away_from_feature` dj\_speaker weight 60; `wheelchair` → hard `accessible_seat`; `nearExit` → soft weight 50 to tables near the exit. Family `keepTogether: must` → hard `together`; `prefer` → soft `together` weight 40.

### 6.3 Solver input (written by `kkb-precheck` to `s3://…/jobs/<jobId>/input.json`)

```json
{
  "jobId": "job_…", "mode": "fresh", "timeLimitSec": 20, "workers": 4, "seed": 7,
  "guests": [ { "id": "gst_…", "familyId": "fam_…", "side": "ladkiwale", "ageGroup": "elder" } ],
  "tables": [ { "id": "tbl_…", "capacity": 10, "warmth": 82, "noise": 30, "accessible": true, "distanceToExit": 6.1, "featureDistances": { "heater": 2.3, "dj_speaker": 14.0 } } ],
  "rules": [ { "id": "con_…", "type": "apart", "strength": "hard", "weight": 100, "guestIds": ["gst_a", "gst_b"], "featureType": null, "tableId": null } ],
  "base": null,
  "options": { "allowSplitFamilies": false, "moveCostNotified": 1000, "moveCostUnnotified": 10, "respectLocks": true }
}
```

Precheck has already expanded family subjects into guest IDs, dropped guests whose RSVP is not `yes` (or `maybe`, if the event setting `seatMaybes` is on), and merged the implicit rules. `base` is filled for repairs (section 7).

### 6.4 CP-SAT model

Let G be guests, T tables, `x[g,t]` a boolean “guest g sits at table t”.

**Domain pruning first** (shrinks the model and makes hard feature rules free): for each guest compute `allowed[g]` = tables passing every hard `accessible_seat`, `near_feature`, `away_from_feature`, `fixed_table`, `not_table` rule. Create `x[g,t]` only for `t in allowed[g]`. An empty `allowed[g]` is a clash (precheck catches it first, section 8.2).

**Hard constraints**

1. Each guest exactly one table: `sum_t x[g,t] == 1`.
2. Capacity: `sum_g x[g,t] <= capacity[t]`.
3. `apart` (hard) for each pair (a,b) and each common table t: `x[a,t] + x[b,t] <= 1`.
4. `together` (hard) for a group S: pick an anchor guest a; for each other s and each table t: `x[s,t] == x[a,t]` (tables outside a guest’s domain are treated as 0).
5. `kids_with_family` (hard) for child c with adults A of the same family: for each table t, `x[c,t] <= sum_{a in A} x[a,t]`.
6. Locked guests (repair with `respectLocks`): `x[g, baseTable[g]] == 1`.
7. Symmetry breaking: tables with identical capacity, scores and no rules referring to them are interchangeable; add `used[t_i] >= used[t_{i+1}]` where `used[t] = OR(x[·,t])`. This alone can cut solve time several-fold on weddings with many identical round tables.

**Objective (maximise)**, all integer coefficients:

| Term | Expression | Default weight |
| --- | --- | --- |
| Soft `together` pair kept | `same[a,b] = OR_t AND(x[a,t], x[b,t])` via `z[a,b,t] <= x[a,t]`, `z <= x[b,t]`, `same = sum_t z` | rule weight × 10 |
| Soft `apart` pair broken | `-weight × 10 × sum_t z[a,b,t]` | rule weight × 10 |
| Warm seat need | `sum_t x[g,t] × warmth[t]` for guests with a warmth rule | rule weight × 1 per warmth point / 10 |
| Quiet seat need | `sum_t x[g,t] × (100 - noise[t])` | rule weight / 10 |
| Family cohesion | for each family f and table t, `fam[f,t] = OR_{g in f} x[g,t]`; penalise `sum_t fam[f,t]` (number of tables the family spreads over) | 40 per extra table |
| Side mixing (if enabled) | reward `AND(hasL[t], hasK[t])` | 15 per mixed table |
| Even fill | penalise `empty[t]` seats on used tables above 3: `max(0, capacity - fill - 3)` | 2 per seat |

Guests are aggregated into **units** before building the model to keep it small: each hard `together` group and each `keepTogether: must` family becomes one unit with a size; `x[u,t]` then means the whole unit sits at t, and capacity uses unit sizes. Units shrink a 400-guest wedding to roughly 120–180 units.

**Solver parameters:** `max_time_in_seconds = min(timeLimitSec, SOLVER_MAX_SECONDS)`, `num_search_workers = SOLVER_WORKERS`, `random_seed = seed` (fixed so the same input gives the same plan in a demo), `log_search_progress = false`. A solution callback writes progress (`25 + 70 × elapsed/limit`) to S3 every 2 seconds; `kkb-save-plan` is not involved in progress, the poll route reads `jobs/<jobId>/progress.json` while `stage = solving`.

**Outcomes**

- `OPTIMAL` or `FEASIBLE` → output plan.
- `INFEASIBLE` → run the conflict finder (section 8.3), output clashes.
- `MODEL_INVALID` or `UNKNOWN` with no solution → job `failed`, `error.code = SOLVER_TIMEOUT` with message “Itne log, itni shartein! Thoda time aur do” and a suggestion to retry with 45 seconds.

### 6.5 Seats inside a table

After tables are chosen, seat indexes (0 = facing the stage, clockwise) are set by a small greedy pass, not the solver: elders and wheelchair users get the seats nearest the table’s accessible edge; families sit in a contiguous arc; soft-apart pairs at the same table sit opposite each other (max index distance). Seat indexes are cosmetic and never cause a clash.

### 6.6 Solver output (`jobs/<jobId>/output.json`)

```json
{
  "status": "FEASIBLE", "solveMs": 3820, "objective": 1840,
  "assignments": { "gst_…": { "tableId": "tbl_…", "seat": 3 } },
  "unseated": [],
  "softReport": [ { "ruleId": "con_…", "satisfied": false, "penalty": 600, "guestIds": ["gst_…"] } ],
  "warmth": { "needed": 12, "met": 12 },
  "conflicts": []
}
```

`kkb-save-plan` turns this into a Plan item, computes `score.total = round(100 × achieved soft weight / total soft weight)`, sets the event’s `currentPlanId`, raises the plan `versionNo`, and updates event and shaadi stats.

### 6.7 Solver skeleton (Python)

```python
from ortools.sat.python import cp_model

def solve(inp):
    m = cp_model.CpModel()
    units = build_units(inp)                 # hard-together groups and must-families
    allowed = prune_domains(units, inp)      # hard feature, accessible, fixed, not_table
    x = {(u.id, t.id): m.NewBoolVar(f"x_{u.id}_{t.id}")
         for u in units for t in allowed[u.id]}
    for u in units:
        m.AddExactlyOne(x[u.id, t.id] for t in allowed[u.id])
    for t in inp.tables:
        m.Add(sum(u.size * x[u.id, t.id] for u in units if (u.id, t.id) in x) <= t.capacity)
    add_hard_apart(m, x, units, inp.rules)
    add_kids_with_family(m, x, units, inp)
    add_locks(m, x, units, inp)              # repair only
    add_symmetry_breaking(m, x, units, inp)
    terms = soft_terms(m, x, units, inp)     # list of (coef, var or linear expr)
    if inp.mode == "repair":
        terms += move_cost_terms(m, x, units, inp)   # section 7
        add_hints(m, x, units, inp.base)
    m.Maximize(sum(c * v for c, v in terms))
    s = cp_model.CpSolver()
    s.parameters.max_time_in_seconds = inp.time_limit
    s.parameters.num_search_workers = inp.workers
    s.parameters.random_seed = inp.seed
    status = s.Solve(m, ProgressCallback(inp.job_id))
    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return build_output(s, x, units, inp)
    if status == cp_model.INFEASIBLE:
        return {"status": "INFEASIBLE", "conflicts": find_conflicts(inp)}
    return {"status": "UNKNOWN"}
```

## 7. Last-minute RSVP repair

Repair re-solves the event with the old plan as a starting point and a cost on every move, so a late family of 7 shifts 2–4 tables instead of reshuffling 400 guests. Guests already told their table (notified) cost 100 times more to move than guests who were not.

### 7.1 Triggers

- RSVP changes after a plan exists (route 24): new `yes`, `yes` → `no`, new guest with `yes`. The response carries `{ planStale: true, delta: { added: 7, removed: 0 } }` and the UI shows the “Bua ki family aa gayi!” banner with a **Repair** button.
- Layout change that breaks the current plan (table deleted, capacity lowered, heater moved): `affectedPlans` in route 26.
- Clash resolved with `thenRepair: true` (route 49).
- The planner can always choose **Fresh solve** instead; the UI warns how many notified guests may move.

### 7.2 Model changes in repair mode

Same model as section 6.4, plus:

1. **Base assignment:** `base[g] = previous tableId` for every guest still attending who had a seat. New guests have no base.
2. **Move cost:** for each guest with a base, add `-cost[g] × (1 - x[g, base[g]])` to the objective, where `cost[g] = moveCostNotified` (default 1000) if `notified`, else `moveCostUnnotified` (default 10). If `base[g]` is no longer in `allowed[g]` (the table was deleted or a new hard rule forbids it), the guest must move and pays no cost.
3. **Locks:** `locked` guests are fixed (hard), unless their table no longer exists; then they become a clash of kind `lock_broken`.
4. **Hints:** `AddHint(x[g, base[g]], 1)` for every base guest, so the search starts from the old plan.
5. **Table-change penalty:** `changed[t] = OR` over guests whose membership at t differs from base; subtract 50 per changed table. This favours putting the late family on one or two tables over trickling one person into each of seven.
6. **Freed seats:** guests who cancelled simply disappear from the model, which frees their seats for the newcomers.

The weights mean the solver accepts moving one notified guest only if it saves at least 1000 points of soft-rule penalty, which in practice happens only when the alternative breaks a strong wish for several people.

### 7.3 Diff and message

`kkb-save-plan` compares the new assignments with the base and writes `plan.diff`:

```json
{ "moved": [ { "guestId": "gst_…", "fromTableId": "tbl_7", "toTableId": "tbl_9" } ],
  "added": [ "gst_bua", "gst_fufa", "…" ], "removed": [],
  "tablesChanged": 3, "notifiedMoved": 0 }
```

The job `message` is picked from templates by outcome:

| Outcome | Message |
| --- | --- |
| `tablesChanged ≤ 3`, `notifiedMoved = 0` | “Sirf {n} tables hile, baaki sab apni jagah!” |
| `tablesChanged > 3`, `notifiedMoved = 0` | “{n} tables badle, par jinko bata diya tha woh wahin hain.” |
| `notifiedMoved > 0` | “{k} pakke mehmaan hilane pade. Unko phir se batana hoga!” (and the UI lists them for re-notifying) |
| no seats left | “Kursiyan khatam! {u} log khade hain. Ek table aur lagao?” with the option to add a table |

### 7.4 Demo script check

The seed `Riya ki Shaadi` Sangeet has 96 guests, 10 tables of 10, 20 guests already notified. Adding “Bua’s family” (7 guests, one family, `keepTogether: must`) must give `tablesChanged ≤ 3` and `notifiedMoved = 0` in under 5 seconds. This is an automated test (section 10) so the demo cannot silently regress.

## 8. Clash detection and resolution

Clashes are found in three places: cheap static checks before solving (most clashes), the solver’s conflict core when the model is infeasible, and manual moves that break a hard rule. Each clash names the smallest set of rules that cannot all hold and offers 2–4 concrete fixes, so the planner never sees a bare “no solution”.

### 8.1 Clash kinds

| `kind` | Meaning | Example headline |
| --- | --- | --- |
| `contradiction` | Same people under `together` and `apart`, directly or through a chain of `together` rules | “Pinky ko Bunty ke saath bhi bithana hai aur alag bhi? Faisla karo!” |
| `group_too_big` | A hard `together` group (or must-family) is larger than the biggest allowed table | “Sharma khandaan ke 14 log, sabse badi table 10 ki!” |
| `feature_capacity` | More guests need a feature (heater, quiet, accessible) than seats that qualify | “Heater ke paas sirf 10 kursiyan, par 14 log garmi maang rahe hain!” |
| `no_allowed_table` | A guest’s hard rules leave no table at all | “Tauji ko heater ke paas bhi chahiye aur DJ se door bhi, par aisi koi table nahi!” |
| `apart_overload` | Too many mutual `apart` rules for the number of tables (a clique larger than the table count) | “12 log ek doosre se door, par tables sirf 10!” |
| `capacity` | More attending guests than seats in the hall | “Mehmaan 112, kursiyan 100. Ek table aur?” |
| `solver_core` | Infeasible for a reason the static checks did not name; carries the core | “Kuch shartein aapas mein lad rahi hain” + the list |
| `manual_move` | A hard rule broken by a drag-and-drop | “Sharma uncle aur Gupta ji ek hi table par!” |
| `lock_broken` | A locked guest’s table was removed or changed | “Mama ji ki pakki table hi hata di!” |

### 8.2 Static prechecks (`kkb-precheck`, in this order)

1. **Capacity:** attending guests > total seats → `capacity`.
2. **Together components:** union-find over hard `together` rules and must-families. For each component, if any hard `apart` pair lies inside it → `contradiction` (rule IDs = the apart rule + the shortest chain of together rules linking the pair, found by BFS). If component size > max capacity among tables allowed for all its members → `group_too_big`.
3. **Domains:** compute `allowed[g]` (section 6.4). Empty → `no_allowed_table`, with the hard rules of that guest as the set; the option generator works out which single rule, if dropped, gives a non-empty domain.
4. **Feature capacity (Hall’s condition, simplified):** for each hard feature need (warm, quiet, accessible, near exit), count guests whose domain is limited to the qualifying tables and compare with the qualifying seats. Over → `feature_capacity`. Also run the pairwise union of needs (warm ∩ accessible) because those often collide.
5. **Apart overload:** build the graph of hard `apart` pairs, find a large clique greedily (networkx `max_weight_clique` on the subgraph is fine up to a few hundred nodes); clique size > number of tables → `apart_overload`.

If any check fails, the job ends `infeasible` without running the solver, so the clash appears in about 1 second.

### 8.3 Solver conflict core

When all prechecks pass but CP-SAT returns `INFEASIBLE`:

1. Rebuild the model with an **assumption literal** `a_r` per hard rule r (enforce each rule’s constraints only if `a_r`: `OnlyEnforceIf(a_r)`), capacity and exactly-one kept unconditional.
2. `AddAssumptions([a_r for r in hard_rules])`, solve with a 10-second limit.
3. Read `SufficientAssumptionsForInfeasibility()`: a set of rules that together are infeasible (not always minimal).
4. Shrink it greedily (deletion filter): for each rule in the set, re-solve without it; if still infeasible, drop it from the set. Cap at 8 re-solves of 2 seconds each.
5. Emit one `solver_core` clash with those rule IDs.

### 8.4 Resolution options

Options are generated per kind from templates; each option is an exact change the server can apply. Ranked by `cost`: changes to the layout before changes to soft rules before dropping hard rules, and never touching notified guests first.

| Kind | Options generated (in rank order) |
| --- | --- |
| `contradiction` | Keep `apart`, drop the together link (one option per link in the chain); keep `together`, drop `apart`; make `apart` soft |
| `group_too_big` | Replace the largest allowed table with a long table of the group’s size (`opt_bigger_table`); allow the family to split across 2 neighbouring tables (makes `together` soft, weight 90); drop guests marked `maybe` from the group |
| `feature_capacity` | Add a feature (heater/ramp) next to the next-best table, which the server places at the table edge facing away from doors; turn the needs of the k least urgent guests soft (youngest first for warmth; never for wheelchair); mark another table accessible |
| `no_allowed_table` | Drop or soften the one rule that empties the domain; move the feature |
| `apart_overload` | Add tables (count needed); soften the `apart` rules with the lowest weight or confidence |
| `capacity` | Add `ceil(overflow / 10)` round tables at free spots in the layout; seat `maybe` guests only if room |
| `solver_core` | Soften one rule of the core (one option per rule, softest source first: gossip with lowest confidence); add a table |
| `manual_move` | Undo the move; move the other person instead (to the nearest table that breaks nothing); keep it and soften the rule |
| `lock_broken` | Unlock the guest; recreate the table |

Applying an option (route 49) performs the change in one DynamoDB transaction (rule update or layout update), sets the clash `resolved`, then re-runs prechecks for the event. Other open clashes that the change fixed are auto-resolved with `resolvedBy: "cascade"`. With `thenRepair: true` a repair job starts and its ID is returned.

### 8.5 How the client learns about clashes

- Solve job ends `infeasible` with `clashIds` → the client fetches them and fires the clash toast (stressed chibi + “!”).
- Manual move response has `newClashIds` → same toast, instantly.
- Route 26 and route 24 responses include `newClashIds` when a layout or RSVP change triggers a precheck failure (prechecks run synchronously on these writes, under 300 ms for 400 guests).
- The snapshot and the clash badge use `GET /clashes?status=open`; the badge count is also in `wedding.stats.openClashes`.

## 9. State persistence and autosave

No work is ever lost when the planner switches tabs, closes the browser, or loses network: the server is the source of truth, the browser keeps a full cached copy in IndexedDB, and every edit is queued and saved within about a second.

### 9.1 Three layers

| Layer | What it holds | Where | Written |
| --- | --- | --- | --- |
| Server | Everything (sections 2–8) | DynamoDB | On every queued mutation |
| Cache | Last snapshot per shaadi + the pending mutation queue | IndexedDB (`kkb-cache` DB, via `idb-keyval`) | After every server response and every local edit |
| UI state | Route, selected event, open panels, scroll, zoom of the hall canvas, jukebox track and position, draft text in the gossip box, unsaved form fields | `localStorage` (instant) and `PUT /me/ui-state` (debounced 3 s) | On change |

### 9.2 Load sequence

1. App boots → read `localStorage` UI state → route straight to `lastRoute` (e.g. `/shaadi/wed_…/sangeet/seating`) so the planner lands where they left.
2. Render instantly from the IndexedDB snapshot of that shaadi, if any (marked “cached” in the save pill).
3. In parallel, `GET /weddings/{wid}/snapshot`. On arrival, replace the cache, then **replay the pending mutation queue** on top (see 9.3), then re-render.
4. `GET /me/ui-state`; if its `updatedAt` is newer than the local copy (planner used another device), adopt it, but never navigate away from a route the planner already moved to in this session.

### 9.3 Mutation queue

Every edit goes through one function, `mutate(op)`, never straight to `fetch`:

1. Apply the change to the in-memory store immediately (optimistic UI).
2. Append `{ id: uuid, route, method, body, baseVersion, createdAt }` to the queue in IndexedDB.
3. A single worker drains the queue in order, one request at a time per shaadi, coalescing consecutive edits to the same object (10 drags of one table become one `PUT /layout`). Layout and form edits are debounced 800 ms; RSVP toggles 400 ms; deletes and solve starts are sent at once.
4. On `2xx`: update the stored version from the response, remove the item.
5. On `409 VERSION_CONFLICT`: take `details.current`, re-apply the local change on top (field-level merge: fields the user changed win, others take the server value), retry once. If the same field changed on both sides, keep the server’s value and show a toast “Kisi ne yeh badal diya tha, naya wala rakha”.
6. On network error or `5xx`: keep the item, retry with backoff 1 s, 2 s, 4 s … max 30 s; the save pill shows “Offline, baad mein save hoga”. Retries resume on the `online` event and on app load.
7. On `4xx` other than 409: drop the item, roll back the optimistic change, show the error’s `messageHi`.

`Idempotency-Key` = the queue item’s `id`, so a request that succeeded but whose response was lost is not applied twice.

### 9.4 Leaving the page

- `visibilitychange` to hidden and `pagehide` → flush the debounce timers and send what is queued with `fetch(..., { keepalive: true })` (keepalive requests may carry the auth header, unlike `sendBeacon`).
- Whatever does not make it stays in IndexedDB and is replayed on next load.
- `beforeunload` shows the browser’s leave warning only when the queue has items that never reached the server and the browser is offline.

### 9.5 Long-running jobs survive navigation

The active job IDs (`{ jobId, weddingId, eventId, kind }`) live in the UI state. On load or on returning to the tab, the app resumes polling them, so a solve started before a refresh still ends in the success or clash toast.

### 9.6 Multi-tab

A `BroadcastChannel("kkb")` tells other open tabs when the store changes or a job finishes, so two tabs of the same shaadi stay in step and only one tab (the leader, chosen with the Web Locks API `navigator.locks.request("kkb-queue")`) drains the queue.

## 10. Non-functional requirements, security, cost and testing

### 10.1 Performance targets

| Action | Target (p95) |
| --- | --- |
| Snapshot load, 400 guests, 7 events | < 1.5 s |
| Any CRUD route | < 300 ms |
| Layout save with score recompute | < 400 ms |
| Precheck-only clash (job end to end) | < 2 s |
| Fresh solve, 100 guests / 10 tables | < 5 s |
| Fresh solve, 400 guests / 40 tables | < 25 s |
| Repair, 7 late guests on 400 | < 8 s |
| Text gossip to proposed rules | < 6 s |
| 60-second voice note to proposed rules | < 40 s (Transcribe batch is the slow part) |

Cold starts: give `kkb-api` provisioned concurrency 1 during the demo only (remove after; it costs money while idle).

### 10.2 Security and privacy

- Every route checks ownership through the `USER#<sub> / WED#<wid>` membership item; no route trusts a `weddingId` from the body.
- Presigned URLs: PUT limited to the exact key, content type and 5-minute expiry; GET exports 10 minutes.
- Voice notes are family conversations: auto-deleted after 30 days, and deleting a gossip note deletes its audio and transcript at once. Say so in the UI (“Awaaz 30 din mein mit jaayegi”).
- Bedrock prompts carry guest names and relations only: no phone numbers or notes. Bedrock does not use prompts to train models (confirm current terms in the Bedrock docs before the demo).
- Input limits: names 80 chars, aliases 10 per guest, gossip text 4,000 chars, 1,000 guests per shaadi, 60 tables per event.
- CORS only for the Amplify domain and localhost. No secrets in the frontend bundle; Cognito IDs are not secrets.

### 10.3 Accessibility and language (backend side)

- Every user-facing string the API returns (`headline`, `message`, `messageHi`, `reasonText`, option labels) has an English counterpart in an `en` field so the UI language toggle works: e.g. `headline` (Hinglish) and `headlineEn`.
- Devanagari is stored as UTF-8 NFC; search and matching normalise to NFC first.

### 10.4 Cost estimate (hackathon scale, approximate)

Free tier covers most of Lambda, API Gateway, DynamoDB on-demand and S3 at this scale. Paid items: Transcribe (billed per second of audio; 100 test notes of 1 minute cost a few dollars), Bedrock tokens (each extraction is roughly 3–8k input tokens), and Amplify Hosting build minutes. Expect well under USD 15 for the whole hackathon; the budget alarm in section 3.1 catches surprises. Check current AWS pricing pages before relying on these numbers.

### 10.5 Testing

| Level | Tool | What it covers |
| --- | --- | --- |
| Unit | `pytest` | Warmth/noise formula, name normaliser, union-find contradiction check, option generators, diff builder |
| Solver | `pytest` + fixtures in `services/solver/tests/fixtures/` | 12 fixtures: trivial, 400-guest, every clash kind, repair with 0 notified moves, the demo case of section 7.4 (assert `tablesChanged ≤ 3`, `notifiedMoved == 0`, time < 5 s) |
| Gossip | `pytest` with recorded Bedrock responses; one live smoke test behind a flag | The 6 transcripts of section 5.7 |
| Contract | `schemathesis` against the deployed API using `openapi.yaml` | Every route returns its documented shape and error format |
| Frontend vs mocks | Vitest + MSW | Same examples, so frontend and backend agree on the shapes |
| End to end | Playwright | Create “Riya ki Shaadi” → import seed CSV → text gossip → confirm → draw hall → solve → clash toast → resolve → late RSVP → repair → export PDF; plus refresh mid-solve and check the toast still appears |

### 10.6 Observability

Structured JSON logs with `requestId`, `weddingId`, `jobId` on every line. CloudWatch dashboard `kkb` with: API latency and 5xx, solver duration, solve outcomes (succeeded / infeasible / failed), Bedrock latency and errors, Transcribe failures.

## 11. Build plan and backend build prompt

Build in 6 steps, with the contract first so frontend and backend can split on day one. Each step ends in something demo-able.

1. **Contract (both teams, half a day):** write `openapi.yaml` from section 4, generate TS types and Pydantic models, write the MSW mocks and the seed shaadi. Frontend starts on mocks from here.
2. **Infra and CRUD:** CDK stack (section 3), `kkb-api` routes 1–32 and 40–53 minus solve/gossip logic, score computation (6.1), ownership checks, versioning, idempotency.
3. **Solver:** `kkb-precheck`, `kkb-solver`, `kkb-save-plan`, the `kkb-solve` state machine; fixtures and the section 7.4 test.
4. **Clashes:** prechecks (8.2), conflict core (8.3), option generators and apply (8.4).
5. **Gossip:** `kkb-gossip` state machine, Transcribe, Bedrock extraction, name resolution, ambiguities (section 5).
6. **Polish:** exports, tracks, provisioned concurrency for the demo, Playwright run, switch the frontend from mocks to the live API (`VITE_USE_MOCKS=false`).

### 11.1 Copy-paste prompt for the backend

Paste this into your coding agent together with this whole document.

```text
You are building the backend of "Kaun Kahan Baithega", an Indian wedding seating app, for the
Amazon WinterHacks hackathon. The attached requirements document is the source of truth.
Follow it exactly; where it is silent, choose the simplest option and write it down in
DECISIONS.md.

Stack: AWS CDK (TypeScript) in infra/, Python 3.12 Lambdas on arm64, region ap-south-1.
Services: Cognito, API Gateway HTTP API with JWT authorizer, Lambda, DynamoDB (single table
kkb-main), S3 (kkb-media-<account>), Step Functions (kkb-gossip, kkb-solve), Amazon
Transcribe, Amazon Bedrock (Converse API with tool use), CloudWatch.

Do it in this order and stop after each step to run its tests:
1. packages/contract/openapi.yaml covering all 53 routes of section 4 with the exact
   request/response examples; generate Pydantic models into services/common/models.py.
2. infra/ CDK stack with every resource, setting and IAM policy in section 3. Output the API
   URL, user pool id and client id.
3. services/api: one Lambda handler with a small router for /v1/*. Implement ownership checks
   via the USER#/WED# membership item, optimistic locking with version and DynamoDB
   ConditionExpression, Idempotency-Key storage (24 h TTL), the error format of 4.1, and the
   warmth/noise/distanceToExit computation of 6.1 on every layout save.
4. services/solver: precheck (section 8.2), CP-SAT solver with units, domain pruning, hard
   constraints, objective, symmetry breaking, fixed random seed (section 6), repair mode with
   move costs, locks, hints and table-change penalty (section 7), conflict core with
   assumptions and deletion filter (8.3), save-plan with diff, score and messages (6.6, 7.3).
   The solver Lambda is a container image with ortools.
5. Clash option generators and the apply logic for every kind in 8.4, applied in one
   DynamoDB transaction, with cascade auto-resolve.
6. services/gossip: the kkb-gossip state machine, Transcribe with IdentifyLanguage
   (hi-IN, en-IN), romanisation, the Bedrock extraction with the exact system prompt and the
   emit_rules tool of 5.2-5.3, name resolution with rapidfuzz and the thresholds of 5.4,
   ambiguities and alias learning (5.5), duplicates and contradictions (5.6).
7. Exports (PDF chart, table cards, CSV, per-guest WhatsApp text) and GET /tracks.
8. Tests of section 10.5, including the demo assertion: adding a 7-person must-together family
   to the seed Sangeet changes at most 3 tables and moves 0 notified guests in under 5 s.

Rules: every user-facing string returns Hinglish plus an English twin field. Never log
phone numbers or transcripts at INFO. Do not add Co-Authored-By or any AI attribution lines
to commit messages. Keep each Lambda small and typed; no frameworks heavier than pydantic.
```
