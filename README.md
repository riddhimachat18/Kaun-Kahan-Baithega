# Kaun Kahan Baithega (कौन कहाँ बैठेगा?)

**Who sits where?** A seating planner for Indian weddings. Families tell the app their gossip in Hinglish ("Sharma uncle ko Gupta ji se door rakhna"), it turns that into seating rules, seats every guest across every function, flags clashes with a stressed chibi, and repairs the plan with the fewest moves when RSVPs change late.

Built for **Amazon WinterHacks 2026**.

- **Live site:** https://kkb-site.amplify.app (landing page; "Explore the app" opens the demo wedding, *Riya ki Shaadi*)
- **App:** https://kkb-site.amplify.app/shaadiyan

---

## The problem

An Indian wedding has 200 to 1,000 guests and four or five functions (Haldi, Mehendi, Sangeet, Shaadi, Reception), each in a different hall. The rules that matter live in people's heads: who isn't speaking to whom, who needs warmth on a December lawn, which children sit with their mothers, who uses a wheelchair. Charts are still made on paper or spreadsheets, and one late RSVP undoes hours of work.

**Who it's for:** families planning their own wedding, wedding planners running several at once, and banquet halls and caterers who need the final chart and table cards.

## What it does

| Screen | What you can do |
|---|---|
| **Landing** (`/`) | Project overview, how it works, how it uses AWS |
| **Dashboard** (`/shaadiyan`) | All weddings ("_____ ki Shaadi"), create a new one with its functions |
| **Wedding home** | Countdown, per-function stats, what to do next |
| **Mehmaan** (guests) | Guest list with sides, families, nicknames, needs (wheelchair, warm, quiet, near exit), RSVPs per function, bulk paste/CSV import |
| **Khandaan** (families) | Group guests into families, choose "always together / if possible / doesn't matter" |
| **Gup-Shup** (gossip) | Speak or type gossip. Voice goes through Amazon Transcribe; rules come back as cards (Confirm / Nahi / Badlo). Unclear names ("Which Gupta ji?") are asked, not guessed |
| **Niyam** (rules) | Every rule as a list or a relationship graph; must vs if-possible |
| **Mandap** (hall) | Upload the venue's floor plan, place tables (drawn with chairs) and fixed-size fixtures (heater, DJ, stage, mandap, buffet, door, AC, ramp, washroom). Fixtures are locked by default. Warmth and noise heatmaps per table; auto-place tables |
| **Seating** | "Sabko bithao" seats everyone; floor-plan view or table list; drag guests between tables (full tables swap); breaking a hard rule raises a clash toast instantly |
| **Pange** (clashes) | Each clash shows the rules in conflict and fixes to pick from (add a heater, undo the move, soften a rule…) |
| **Late RSVPs** | Add late guests; the plan repairs itself and shows exactly what changed. Guests already told their table are protected |
| **Share** | Per-guest WhatsApp messages, seating chart PDF, table cards, CSV |
| **Extras** | Jukebox (baraat, sangeet, shehnai), Hinglish/English switch, works offline and syncs, state saved across tabs and reloads |

## Architecture

```
Browser (React app on AWS Amplify Hosting)
   │
   ├── Voice / text gossip ──► AWS Lambda function URL  "kkb-gossip-live"
   │                              ├─ Amazon S3            (voice note, expires after 3 days)
   │                              ├─ Amazon Transcribe    (auto language ID: hi-IN / en-IN)
   │                              ├─ Amazon Bedrock       (Amazon Nova Lite, Converse API + forced tool use → JSON rules)
   │                              └─ Amazon CloudWatch    (logs)
   │
   └── App API (CDK stack, infra/) ──► Amazon API Gateway (HTTP API, Cognito JWT)
                                          └─ AWS Lambda (Python 3.12, arm64) ─► Amazon DynamoDB (single table "kkb-main")
                                          └─ AWS Step Functions: kkb-gossip, kkb-solve (pre-check → OR-Tools CP-SAT → save plan)
```

The frontend and backend share one OpenAPI contract (`packages/contract/openapi.yaml`, 53 endpoints). The frontend also ships a complete mock of that contract (MSW), so the demo runs fully in the browser; the live gossip pipeline is called directly and falls back to the mock if it is unavailable.

## AWS usage

### AWS services

| Service | How we use it | Status |
|---|---|---|
| **AWS Amplify Hosting** | Hosts the landing page and the app | ✅ Live |
| **AWS Lambda** | `kkb-gossip-live` (voice/text → rules) behind a function URL; plus the API, pre-check, solver and save-plan functions in the CDK stack | ✅ Live (gossip) |
| **Amazon S3** | Stores voice notes while Transcribe reads them (3-day lifecycle) | ✅ Live |
| **Amazon Transcribe** | Batch transcription with automatic language identification across Hindi and Indian English | ✅ Live |
| **Amazon Bedrock (Amazon Nova Lite)** | Converse API with one forced tool (`propose_rules`) so the model returns strict JSON rules, matched to real guest IDs from the roster | ⏳ Wired in; waiting on AWS new-account verification |
| **Amazon CloudWatch** | Logs for every invocation; alarms on solver errors and API 5xx in the stack | ✅ Live |
| **AWS IAM** | Least-privilege roles per function | ✅ Live |
| **Amazon DynamoDB, API Gateway, Cognito, Step Functions, ECR, AWS Budgets, CloudFormation** | Defined in the CDK stack in `infra/` | 🛠 Defined in code |

### AWS open source
- **AWS Cloud Development Kit (CDK)** — the backend stack in `infra/lib/kkb-stack.ts` (aws-cdk-lib, CDK CLI)
- **AWS SDK for Python (Boto3)** — every Lambda
- **AWS Lambda Python base image** — container images for the solver and export functions

Built with **Kiro**, AWS's agentic IDE, using the specs and steering files in `.kiro/`.

## Repository layout

```
apps/web/              React 18 + TypeScript + Vite + Tailwind frontend
  src/screens/         Landing, Dashboard, Gossip, Hall (Mandap), Seating, Clashes, Export, …
  src/features/        jukebox, gossip recorder + live client, hall scoring
  src/api/             openapi-fetch client, offline mutation queue, MSW bootstrap
  public/              avatars, textures, tracks
packages/contract/     openapi.yaml, generated types, constants.json (scoring), MSW mocks
services/
  gossip_live/         handler.py + deploy.sh — the live Transcribe + Bedrock Lambda
  api/                 API Lambda (all routes, tests)
  solver/              pre-check (union-find, domain checks, tests), solver container
  common/              DynamoDB access, models, errors, scoring
infra/                 AWS CDK stack (TypeScript)
seed/                  "Riya ki Shaadi" demo data + DynamoDB loader
docs/                  requirements/backend spec, design/UI spec, AWS setup
DECISIONS.md           log of design and build decisions
```

## Run locally

```bash
cd apps/web
npm install
npm run dev          # http://localhost:5173
```

`apps/web/.env`:

| Variable | Meaning |
|---|---|
| `VITE_USE_MOCKS=true` | Run on the built-in mock API (default) |
| `VITE_GOSSIP_LIVE_URL` | Function URL of `kkb-gossip-live`; empty = gossip uses the mocks |
| `VITE_API_BASE_URL` | Deployed API URL when not using mocks |
| `VITE_AWS_REGION` | `ap-south-1` |

Settings → **Reset demo** restores the seeded wedding.

## Deploy

**Frontend (Amplify, no Git needed)**
```bash
cd apps/web && npm run build && (cd dist && zip -r ../../../deploy/kkb-site.zip .)
```
Amplify → Deployments → upload the zip. Add an SPA rewrite (`</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|mp3|webp)$)([^.]+$)/>` → `/index.html`, 200).

**Live gossip Lambda**
```bash
AWS_PROFILE=<profile> bash services/gossip_live/deploy.sh
```
Creates the S3 bucket, IAM role, Lambda (Python 3.12, arm64, 120 s) and a public function URL with CORS, capped at 3 concurrent runs. Environment: `BUCKET`, `MODEL_ID` (default `apac.amazon.nova-lite-v1:0`).

**Backend stack (CDK)**
```bash
export CDK_DEFAULT_REGION=ap-south-1 BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0 ALERT_EMAIL=<email>
python infra/prebuild.py
cd infra && npm install && npx cdk bootstrap && npx cdk deploy
python seed/load-seed.py --profile <profile>
```
Docker must be running (the solver and export functions are container images).

## How the seating works

- **Scores:** each table gets warmth and noise from nearby fixtures with exponential decay (`packages/contract/constants.json`); "near exit" uses the distance to doors and ramps.
- **Rules:** `apart`, `together`, `near_feature`, `away_from_feature`, `accessible_seat`, `kids_with_family`, `fixed_table`, `not_table`; each is *hard* (never broken) or *soft* (weighted).
- **Pre-check:** union-find over "together" groups and domain checks catch impossible combinations (e.g. 14 people who need a warm seat and only 10 warm chairs) and turn them into clashes with fix options before solving.
- **Solve / repair:** Google OR-Tools CP-SAT. Repair mode adds a move cost per guest (1,000 if they were already told their table, 10 otherwise), so late RSVPs change as little as possible.

## Project status

| Piece | Status |
|---|---|
| Frontend (all screens), mocks, landing page | ✅ Done, live on Amplify |
| Voice → S3 → Transcribe | ✅ Live |
| Transcript → Bedrock rules | ⏳ Code deployed; Bedrock access pending AWS account verification |
| API Lambda, DynamoDB model, pre-check, CDK stack, seed loader | ✅ Code complete |
| OR-Tools solver handler, PDF export Lambda | 🛠 In progress (the demo uses the mock solver) |

## Team

- **Team leader:** product idea and specs; frontend (all screens, theme, chibis, copy, jukebox); AWS account and Amplify deployment; the live Transcribe + Bedrock Lambda; landing page; demo video.
- **Second member:** backend — CDK stack, API Lambda and routes, DynamoDB model, Step Functions, pre-check with tests, seed loader.

## AI tools used

- **Kiro** (AWS) — most of the frontend and backend implementation, driven by the specs in `docs/` and `.kiro/`
- **Claude** (Anthropic) — specs and design docs, chibi icons, parts of the frontend (state, sync queue, Mandap, Seating, landing page, styling), the live gossip Lambda, reviews
- **Amazon Bedrock (Amazon Nova)** — runtime gossip-to-rules extraction inside the app

## Credits and third-party material

- **Music** (`apps/web/public/tracks/`): royalty-free tracks from Pixabay (Pixabay Content License) and the YouTube Audio Library (licence as stated there).
- **Google OR-Tools** — Apache License 2.0
- **Fonts** (Google Fonts): Rozha One, Yatra One, Mukta, Kalam — SIL Open Font License 1.1
- **frontend-design skill** (`.kiro/skills/frontend-design`, Anthropic) — Apache License 2.0
- **Libraries:** React, React Router, Zustand, Tailwind CSS, Motion, dnd-kit, Konva / react-konva, d3-force, idb-keyval, openapi-fetch, MSW — MIT; rapidfuzz — MIT; pydantic — MIT
- Chibi avatars, toran, mandala and other motifs are original artwork made for this project.
