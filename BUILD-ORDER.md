# Building Kaun Kahan Baithega with Kiro

Build one Kiro **spec** per phase (Kiro panel → Specs → +). For each spec, paste the prompt below, let Kiro write `requirements.md`, `design.md` and `tasks.md` in `.kiro/specs/<name>/`, review them against the docs, then run the tasks one at a time. Use Vibe chat only for small fixes.

The steering files in `.kiro/steering/` load the right doc automatically: `project.md` always, `frontend.md` when you touch `apps/web/`, `backend.md` when you touch `services/`, `infra/` or `packages/`. The `frontend-design` skill is in `.kiro/skills/`; check that it shows under Agent Steering & Skills.

## Phase 0: setup (15 min)

1. Open this folder in Kiro. `git init`, first commit.
2. Check the panel lists 3 steering files and the `frontend-design` skill.
3. Optional hook (Kiro panel → Agent Hooks): on save in `services/solver/**`, run `pytest services/solver`.

## Phase 1: contract (do first, half a day) — spec `contract`

> Create packages/contract from section 4 of docs/01-requirements-backend-spec.md: openapi.yaml for all 53 routes with the exact request/response examples, generated TypeScript types (openapi-typescript), MSW 2 handlers with the mock behaviour of section 4.4, seed/riya-ki-shaadi.json (96 guests, 12 families, 3 events, 18 rules, 1 open clash), and constants.json with the score thresholds and feature strengths/reaches of section 6.1.

Everything after this can run in parallel: frontend (Phase 2) in one Kiro window or branch, backend (Phases 3–5) in another.

## Phase 2: frontend on mocks — spec `frontend`

Paste the build prompt from section 10 of `docs/02-design-ui-spec.md`. Do its steps 1–9 as separate task groups, checking the running app after each. Copy `assets/avatars/*.png` to `apps/web/public/avatars/` and add 4–6 royalty-free MP3s plus `tracks.json` to `apps/web/public/tracks/`.

If time is short, build in this priority: shell + jukebox → New Shaadi blank → Guests → Hall → Seating Board + solving show → clash toast + Clash Resolver → Gup-Shup (text first) → the rest.

## Phase 3: backend core — spec `backend-core`

> Build steps 2 and 3 of the prompt in section 11.1 of docs/01-requirements-backend-spec.md: the CDK stack of section 3 and the kkb-api Lambda with all CRUD routes, ownership checks, versioning, idempotency and warmth/noise scoring.

Deploy, then point the frontend's `.env` at the API with mocks still on.

## Phase 4: solver and clashes — spec `solver` (the heart of the demo)

> Build steps 4 and 5 of the prompt in section 11.1: precheck, CP-SAT solver, repair mode, conflict core, save-plan with diff and messages, clash option generators and apply. Include the 12 solver fixtures and the demo assertion of section 7.4.

## Phase 5: gossip — spec `gossip`

> Build step 6 of the prompt in section 11.1: the kkb-gossip state machine, Transcribe (hi-IN, en-IN), the Bedrock extraction with the exact prompt and emit_rules tool of 5.2–5.3, name resolution, ambiguities and alias learning.

Do text gossip first (skips Transcribe); add voice once text works. Enable Bedrock model access in the console before starting.

## Phase 6: integrate and rehearse

1. Exports and `GET /tracks` only if needed (step 7 of 11.1).
2. Set `VITE_USE_MOCKS=false`, run the Playwright path of backend spec 10.5, fix the gaps.
3. Rehearse the demo: create "Riya ki Shaadi" → gossip → hall → Bitha Do! → clash toast → Suljhao → Bua ki family → "Sirf 3 tables hile".
4. Record the demo video with the jukebox on royalty-free tracks only.
