---
inclusion: always
---

# Kaun Kahan Baithega (KKB): project context

Indian wedding seating app for Amazon WinterHacks. Family gossip (Hinglish voice notes and texts) becomes seating rules; a CP-SAT solver seats every guest; a minimal-move repair handles late RSVPs; clashes show as a toast with a stressed chibi and a "!".

## Source of truth

- Backend, data model, AWS setup, API contract: `docs/01-requirements-backend-spec.md`
- Design, screens, micro-interactions, copy: `docs/02-design-ui-spec.md`
- Build order: `BUILD-ORDER.md`
- AWS account setup (Free plan): `docs/03-aws-setup-free-plan.md`

Where these documents are silent, choose the simplest option and record it in `DECISIONS.md`.

## Hard rules

- The API contract is `packages/contract/openapi.yaml`, written from section 4 of the backend spec. Frontend and backend both build against it. Change the contract file first, never one side only.
- Frontend runs on MSW mocks while `VITE_USE_MOCKS=true`.
- AWS Free plan (project-based): no IAM users, no Transcribe, no cross-region Bedrock inference. Deploy only to the project's region. See section 0 of the backend spec.
- Region `ap-south-1` unless the project's region says otherwise. AWS CDK (TypeScript) in `infra/`. Python 3.12 Lambdas on arm64.
- Avatars live in `assets/avatars/` (copy to `apps/web/public/avatars/`). Keys: dada, dadi, papa, mummy, ladka, ladki, munna, munni; stressed variants end in `_stressed`.
- Jukebox MVP: royalty-free MP3s in `apps/web/public/tracks/` listed in `tracks.json`. No copyrighted songs in the repo.
- Every user-facing string exists in Hinglish and English.
- Never add Co-Authored-By or any AI attribution lines to commit messages.
