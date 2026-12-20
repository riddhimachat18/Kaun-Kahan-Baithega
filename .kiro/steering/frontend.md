---
inclusion: fileMatch
fileMatchPattern: "apps/web/**"
---

# Frontend rules

Use the `frontend-design` skill in `.kiro/skills/frontend-design/` for every UI decision, within the design direction below.

The full design spec is the source of truth:

#[[file:docs/02-design-ui-spec.md]]

API shapes come from section 4 of:

#[[file:docs/01-requirements-backend-spec.md]]

- Tokens only (design section 2); no raw hex in components.
- Deep red "carpet" background; body text always on cream invitation-card surfaces.
- Fonts: Rozha One (display), Yatra One (Hindi flourishes, quirky buttons), Mukta (body), Kalam (handwritten).
- Every edit goes through `mutate()` and the IndexedDB queue (design 9.3). Restore the exact last route on reload.
- Animations on transform and opacity only, with reduced-motion fallbacks (design 7.1).
- Keyboard focus ring and alt text on every avatar.
