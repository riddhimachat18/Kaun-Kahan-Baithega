---
inclusion: fileMatch
fileMatchPattern: "{services,infra,packages}/**"
---

# Backend rules

The full backend spec is the source of truth:

#[[file:docs/01-requirements-backend-spec.md]]

- Single DynamoDB table `kkb-main` with the key layout in section 2.3; optimistic locking on `version`.
- Every route checks ownership through the `USER#<sub>` / `WED#<wid>` membership item.
- Error format and codes exactly as section 4.1, with `messageHi`.
- Solver: OR-Tools CP-SAT in a container-image Lambda; fixed random seed; repair mode with move costs (sections 6 and 7).
- The demo test must pass: adding a 7-person must-together family to the seed Sangeet changes at most 3 tables and moves 0 notified guests in under 5 s.
- Never log phone numbers or transcripts at INFO.
