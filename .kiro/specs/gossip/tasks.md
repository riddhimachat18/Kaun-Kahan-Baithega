# Tasks: gossip (Phase 5)

Prerequisites: Phase 3 deployed (`kkb-api` live); `kkb-gossip` state machine exists from Phase 3 CDK; Bedrock model access enabled in the console.

Build the **text path first** (tasks 1–9), verify it end-to-end, then add voice (task 10).

---

## Task group 1 — Directory and prompt files

- [ ] **1.1** Create `services/gossip/prompts/`.
- [ ] **1.2** Write `services/gossip/prompts/extract_v1.txt` with the exact system prompt from spec section 5.2 (copy verbatim; no paraphrase).
- [ ] **1.3** Write `services/gossip/prompts/emit_rules_schema.json` with the `emit_rules` tool spec from spec section 5.3 wrapped in Converse `toolSpec` format.
- [ ] **1.4** Write `services/gossip/requirements.txt`: `boto3`, `rapidfuzz`, `indic-transliteration`, `pydantic`, `pytest`, `moto[dynamodb,s3]`.

**Acceptance:** Both prompt files exist and are non-empty; `python -c "import rapidfuzz, indic_transliteration"` exits 0 in the gossip venv.

---

## Task group 2 — Transcript helpers

- [ ] **2.1** Write `services/gossip/transcribe.py`:
  - `get_transcript(gossip_item, s3)` → `(transcript: str, transcript_latin: str)`.
  - For `kind == "text"`: return `gossip_item["text"]` and its romanised form.
  - For `kind == "voice"`: read Transcribe JSON from S3, extract transcript, romanise.
- [ ] **2.2** Write `romanise_if_devanagari(text)` per design section 3.3: split on whitespace, transliterate only Devanagari words, leave Latin words unchanged.
- [ ] **2.3** Write `services/gossip/tests/test_transcribe.py`:
  - Assert "शर्मा अंकल" romanises to a Latin string (non-Devanagari).
  - Assert "Sharma uncle" is returned unchanged.
  - Assert mixed "शर्मा uncle" produces "Sharma uncle" (or similar Latin equivalent).

**Acceptance:** `pytest services/gossip/tests/test_transcribe.py` passes.

---

## Task group 3 — Bedrock extraction

- [ ] **3.1** Write `services/gossip/extract.py`:
  - Load `extract_v1.txt` and `emit_rules_schema.json` at module level.
  - `build_user_message(transcript, transcript_latin, roster, families, features) -> str`.
  - `extract_rules(transcript, transcript_latin, roster, context, bedrock) -> dict`.
  - Validation + one retry on `ValidationError`; raise `GossipError("EXTRACTION_INVALID")` on second failure.
- [ ] **3.2** Write `services/gossip/prompts/emit_rules_pydantic.py` (or add to `extract.py`): a Pydantic `EmitRulesInput` model matching the tool schema exactly.
- [ ] **3.3** Write `services/gossip/tests/fixtures/` with 6 recorded Bedrock response files (design section 8 format).
- [ ] **3.4** Write `services/gossip/tests/test_extract.py`:
  - For each of the 6 transcripts (using the recorded fixture), `extract_rules` returns validated rules matching `expected_rule_types` and `expected_strength`.
  - All `reasonText` values are ≤ 70 characters.

**Acceptance:** `pytest services/gossip/tests/test_extract.py` passes (6/6 transcripts).

---

## Task group 4 — Name resolution

- [ ] **4.1** Write `services/gossip/resolve.py` per design section 5 and spec section 5.4:
  - `normalise(mention) -> (core, honorific)`.
  - `score_guest(core, honorific, guest) -> float` using `rapidfuzz.fuzz.token_set_ratio` plus bonuses.
  - `score_family(core, family) -> float`.
  - `resolve_names(raw_rules, roster, families) -> (resolved, ambiguities)`.
- [ ] **4.2** Write `services/gossip/tests/conftest.py` with the `sample_roster` fixture (the 8 canonical seed anchor guests: Nani, Sharma uncle, Suresh Gupta, Ramesh Gupta, Tauji, Pinky, Bunty, Sudha).
- [ ] **4.3** Write `services/gossip/tests/test_resolve.py`:
  - "Sharma uncle" resolves to the Sharma uncle guest (score ≥ 0.85, top gap ≥ 0.08).
  - "Gupta ji" produces an ambiguity with Suresh and Ramesh Gupta as top candidates.
  - "Nani" resolves exactly to the Nani guest.
  - "Tauji" resolves to Tauji.
  - "dulhe ke chacha" (no match) produces an ambiguity with "create new guest" option.
  - Score for a guest with wrong age-group honorific is not boosted.

**Acceptance:** `pytest services/gossip/tests/test_resolve.py` passes.

---

## Task group 5 — Ambiguity and alias learning

- [ ] **5.1** Write `services/gossip/ambiguity.py`:
  - `apply_resolve(gossip, answers, dynamo) -> updated_gossip` per design section 7.
  - `avatar_from_honorific(honorific) -> str` (uncle → papa, aunty → mummy, nani → dadi, etc.).
- [ ] **5.2** Write `services/gossip/tests/test_ambiguity.py`:
  - Resolving "Gupta ji" to Suresh Gupta adds "Gupta ji" (or its normalised form) to Suresh's aliases.
  - After resolving, the blocked rule becomes `active`.
  - `skip: true` leaves the rule `proposed` with no resolved subject.
  - `createGuest` creates a guest with the inferred avatar and then resolves.

**Acceptance:** `pytest services/gossip/tests/test_ambiguity.py` passes.

---

## Task group 6 — Duplicate and contradiction detection

- [ ] **6.1** Write `services/gossip/rules_writer.py`:
  - `find_duplicate(rule, existing_rules) -> existing_rule | None`: same `type` + same normalised subject set.
  - `is_stronger(new, existing) -> bool`: `hard` > `soft`; higher weight wins.
  - `find_contradiction(rule, existing_rules) -> existing_rule | None`: `together` ↔ `apart` for the same pair.
  - `write_rules(resolved, ambiguities, existing_rules, dynamo) -> list[proposed_rule]`.
- [ ] **6.2** Write `services/gossip/tests/test_pipeline.py`:
  - Sending the same transcript twice: second run produces no new rules (duplicates detected); the existing rule's `source.quotes` has two entries.
  - Sending `together` after an `apart` for the same pair: new rule is `proposed` with `conflictsWith` set.

**Acceptance:** `pytest services/gossip/tests/test_pipeline.py -k "duplicate or contradiction"` passes.

---

## Task group 7 — Full pipeline integration

- [ ] **7.1** Write `services/gossip/pipeline.py` per design section 2.
- [ ] **7.2** Write `services/gossip/handler.py`: Lambda entry that reads the gossip item, calls `run_pipeline`, updates DynamoDB.
- [ ] **7.3** Write `services/gossip/tests/test_pipeline.py::test_full_pipeline` using mocked Bedrock and mocked DynamoDB (moto):
  - Text gossip for transcript 1 ("Sharma uncle ko Gupta ji se door rakhna…") produces one `apart` rule with `status: proposed` and one ambiguity ("Gupta ji").
  - After route-37 resolution to Suresh Gupta: rule becomes `active`, Suresh has "Gupta ji" as alias.
  - Gossip item `status = ready`.

**Acceptance:** `pytest services/gossip/tests/test_pipeline.py::test_full_pipeline` passes.

---

## Task group 8 — `kkb-gossip-parse` deployment

- [ ] **8.1** Enable Bedrock model access in the console for the model in `BEDROCK_MODEL_ID`. Confirm the model is ON_DEMAND in the project region. Record the model ID in `DECISIONS.md`.
- [ ] **8.2** Deploy the updated `kkb-gossip-parse` Lambda code via `cdk deploy`.
- [ ] **8.3** Invoke `kkb-gossip-parse` manually from the console with a test gossip item (kind: text, transcript: "Nani ko heater ke paas bithana").
- [ ] **8.4** Assert the Lambda returns without error and the gossip item in DynamoDB moves to `status = ready` with at least one proposed rule.

**Acceptance:** Manual invocation succeeds; DynamoDB shows `status = ready`.

---

## Task group 9 — End-to-end text gossip

- [ ] **9.1** `POST /weddings/{wid}/gossip` with `{ "kind": "text", "text": "Nani ko heater ke paas bithana, unke ghutne kharab hain", "eventScope": { "allEvents": true } }`.
- [ ] **9.2** Poll `GET /weddings/{wid}/gossip/{gsid}` every 1.5 s until `status = ready`.
- [ ] **9.3** Assert response has `proposedRules` with one `near_feature` rule (heater) and no ambiguities (Nani is in the seed roster).
- [ ] **9.4** `PATCH /weddings/{wid}/rules/{cid}` to confirm (`{ "status": "active", "version": 1 }`) → 200.
- [ ] **9.5** Assert the rule is now `active` on `GET /weddings/{wid}/rules`.
- [ ] **9.6** `POST /weddings/{wid}/gossip` with `{ "kind": "text", "text": "Sharma uncle ko Gupta ji se door rakhna" }`.
- [ ] **9.7** Poll until `status = ready`; assert one `apart` rule and one ambiguity with Suresh and Ramesh as candidates.
- [ ] **9.8** `POST /weddings/{wid}/gossip/{gsid}/resolve` with `{ "answers": [{ "ambiguityId": "amb_1", "guestId": "<suresh_id>" }] }` → 200.
- [ ] **9.9** Assert the `apart` rule is now `active` and Suresh Gupta has "Gupta ji" (or core form) in his aliases.

**Acceptance:** All nine steps return expected HTTP codes and bodies.

---

## Task group 10 — Voice gossip path (Free-plan stub)

On the Free plan, the browser has already transcribed and filled `gossip.text`; the SFN Choice routes it through the text path. This task documents and tests the routing.

- [ ] **10.1** Confirm the SFN state machine's Choice state correctly sends `kind == "voice"` items (sent with a browser-supplied transcript already in the gossip item) through the text path's `UpdateItem status = parsing` → `Invoke kkb-gossip-parse` branch.
- [ ] **10.2** Write a test: submit `{ "kind": "voice", "s3Key": "voice/…/test.webm", "transcript": "Nani ko heater ke paas" }` via route 34. SFN should take the text path (s3Key is recorded but Transcribe is not called).
- [ ] **10.3** Assert gossip reaches `status = ready` with the same near_feature rule as the text path.
- [ ] **10.4** Document in `DECISIONS.md`: "Voice gossip is a browser-transcribed text submission on the Free plan. The SFN Transcribe branch exists in the definition but the kkb-api route 34 always fills gossip.transcript from the client's Web Speech API result and sets kind=voice so the SFN Choice routes to the text path."

**Acceptance:** Voice gossip POST reaches `status = ready` without calling Transcribe.

---

## Task group 11 — Six transcript smoke tests (live flag)

- [ ] **11.1** Write `services/gossip/tests/test_live.py` (marked `@pytest.mark.live`):
  - For each of the 6 transcripts in spec section 5.7, call the real Bedrock `kkb-gossip-parse` Lambda.
  - Assert the expected rule type and strength are returned.
  - Assert `reasonText` ≤ 70 chars for each rule.
- [ ] **11.2** Run `pytest -m live services/gossip/tests/test_live.py` manually (not in automated CI) and record the results.

**Acceptance:** 6/6 live transcript tests pass.

---

## Task group 12 — Branch and PR

- [ ] **12.1** Commit all gossip work on branch `phase-5-gossip` (branched from `phase-4-solver` or `main`).
- [ ] **12.2** Open PR titled `Phase 5: gossip pipeline (text path + ambiguity + alias learning)`.
- [ ] **12.3** PR description includes: Bedrock model ID used, the route-9 end-to-end result, and the note about voice gossip being text-path on the Free plan.

**Acceptance:** PR is open; `pytest services/gossip/tests/` (excluding `live`) passes in CI.
