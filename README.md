# Kaun Kahan Baithega (कौन कहाँ बैठेगा?)

An Indian wedding seating planner. Family gossip in Hinglish ("Sharma uncle ko Gupta ji se door rakhna") becomes seating rules, a constraint solver seats every guest across each function (Haldi, Sangeet, Shaadi…), and when late RSVPs arrive it repairs the plan with as few moves as possible. Clashes between rules show up as a toast with a stressed chibi and the fixes to choose from.

Built for **Amazon WinterHacks 2026**.

## What it does
- **Gup-Shup:** record or type gossip; Amazon Bedrock (Nova) turns it into seating rules, matched to guest names.
- **Mandap:** upload the venue's floor plan, place tables and fixed-size fixtures (heater, DJ, stage, doors); each table gets warmth and noise scores.
- **Seating:** one click seats everyone with an OR-Tools CP-SAT solver; drag guests to fine-tune; rule breaks raise clash toasts.
- **Late RSVPs:** minimal-move repair, plus a "what changed" view.
- **Share:** WhatsApp messages per guest, seating chart PDF, table cards, CSV.

## AWS services
Lambda (Python 3.12, arm64; container image for the solver) · API Gateway HTTP API · DynamoDB · S3 · Amazon Bedrock (Nova Pro) · Amazon Transcribe · Step Functions · Cognito · Amplify Hosting · CloudWatch. Infrastructure is AWS CDK (TypeScript). Region: ap-south-1.

## Run the frontend
```
cd apps/web
npm install
npm run dev
```
The app runs on built-in mock data (MSW) by default. Set `VITE_API_BASE_URL` to use the deployed API.

## Repository layout
- `apps/web` — React + TypeScript + Vite frontend
- `packages/contract` — OpenAPI contract, shared constants, mocks
- `services`, `infra` — Lambda functions and CDK stack
- `seed` — demo wedding data ("Riya ki Shaadi")
- `docs` — requirements, design and AWS setup specs

## AI tools used
- **Kiro** (AWS) — most of the frontend build, from the specs in `docs/` and `.kiro/steering`
- **Claude** (Anthropic) — specs, design docs, chibi icons, parts of the frontend (state, sync queue, Mandap, Seating, styling) and reviews
- **Amazon Bedrock (Nova Pro)** — runtime gossip-to-rules parsing inside the app

## Credits and third-party material
- **Music** (jukebox, `apps/web/public/tracks/`):
  - Baraat — SOURCE, ARTIST, LINK
  - Sangeet — SOURCE, ARTIST, LINK
  - Shehnai — SOURCE, ARTIST, LINK
  Pixabay tracks are under the Pixabay Content License; YouTube Audio Library tracks under their stated licence.
- **Google OR-Tools** (CP-SAT solver) — Apache License 2.0
- **Fonts** (Google Fonts): Rozha One, Yatra One, Mukta, Kalam — SIL Open Font License 1.1
- **frontend-design skill** (`.kiro/skills/frontend-design`, Anthropic) — Apache License 2.0
- **Libraries:** React, React Router, Zustand, Tailwind CSS, Framer Motion (motion), dnd-kit, Konva / react-konva, d3-force, idb-keyval, openapi-fetch, MSW — MIT licensed
- Chibi avatars, toran, mandala and other motifs are original artwork made for this project.
