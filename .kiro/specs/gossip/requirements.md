# Spec: gossip (Phase 5)

Source of truth: `docs/01-requirements-backend-spec.md` sections 3.3, 5.1–5.7.
Free-plan constraint (spec section 0): Amazon Transcribe is not available on the Free plan. Voice gossip is transcribed in the browser with the Web Speech API and sent as `kind: "text"`. Build the **text path first**; the voice path shares it.

---

## R1 — `kkb-gossip` state machine

**R1.1** The state machine is `kkb-gossip` (Standard workflow) with input `{ weddingId, gossipId, kind, s3Key? }`.

**R1.2 — Text path** (`kind == "text"`, default for the Free plan):  
1. `UpdateItem` gossip `status = parsing`.  
2. Invoke `kkb-gossip-parse` with retry (2 attempts, backoff 2×) on `ThrottlingException`.  
3. `Succeed`.  
4. Any failure → `Catch` → `UpdateItem` gossip `status = failed, error`.

**R1.3 — Voice path** (`kind == "voice"`, only when Transcribe is available):  
1. `StartTranscriptionJob` (SDK integration) with `IdentifyLanguage: true`, `LanguageOptions: ["hi-IN", "en-IN"]`, `Settings.ShowSpeakerLabels: false`. Job name = `gossipId`. Output to `s3://kkb-media-…/voice/transcripts/`.  
2. `Wait 5s` → `GetTranscriptionJob` → `Choice` on `TranscriptionJobStatus`:  
   - `IN_PROGRESS` → loop back (max 60 iterations).  
   - `FAILED` → `UpdateItem` gossip `status = failed, error`.  
   - `COMPLETED` → continue.  
3. `UpdateItem` gossip `status = parsing`.  
4. Invoke `kkb-gossip-parse`.  
5. `Succeed` or `Catch` → `UpdateItem` gossip `status = failed`.

**R1.4** The CDK SFN definition always includes both branches; the `kind == "text"` choice skips the Transcribe steps. On the Free plan the voice upload route (33) still works (the browser has already transcribed and sent text); the SFN just never takes the Transcribe branch.

---

## R2 — `kkb-gossip-parse` Lambda

**R2.1** Reads the gossip item from DynamoDB, retrieves the transcript (for text gossip, the `text` field; for voice gossip, the Transcribe output from S3).

**R2.2 — Romanisation**  
Builds `transcriptLatin` from the raw transcript:  
- If the transcript is already Latin script (text gossip), `transcriptLatin = transcript`.  
- If Devanagari, use the `indic-transliteration` Python package (or a Bedrock call as fallback) to romanise, keeping English words intact.

**R2.3 — Roster filtering**  
For rosters over 300 guests, include only guests whose name, alias, relation or family name shares a token (after lowercasing and stripping honorifics) with the transcript, plus every elder. This keeps prompts under 30 k tokens (spec section 5.2).

**R2.4 — Bedrock extraction**  
One Bedrock Converse call with:  
- System prompt exactly as in spec section 5.2 (loaded from `services/gossip/prompts/extract_v1.txt`; never inline the prompt in code).  
- User message template from spec section 5.2 with `<roster>`, `<families>`, `<features>`, `<transcript_original>`, `<transcript_latin>`.  
- `inferenceConfig: { temperature: 0, maxTokens: 2000 }`.  
- `toolConfig: { tools: [emit_rules], toolChoice: { tool: { name: "emit_rules" } } }`.  
- The `emit_rules` tool schema is exactly as in spec section 5.3.  
- `BEDROCK_MODEL_ID` from env var; `BEDROCK_REGION` from env var.

**R2.5 — Bedrock validation and retry**  
Validate the tool input with Pydantic. On a validation error, retry once with the error appended as a user message. On a second failure, mark gossip `failed` with `error.code = EXTRACTION_INVALID`.

**R2.6 — Confidence and auto-confirm**  
Rules with `confidence >= 0.9` and no ambiguity are saved `active` if `autoConfirmAbove` setting is on (default off). Otherwise all rules are `proposed`.

---

## R3 — Name resolution (`services/gossip/resolve.py`)

Resolves each `people[]` entry from the Bedrock output to a guest ID, family ID, or ambiguity. Implements spec section 5.4 exactly.

**R3.1 — Normalise mention**  
Lowercase, romanise if Devanagari, strip honorifics (`ji`, `sahab`, `uncle`, `aunty`, `didi`, `bhaiya`, `bhai`, `wale`, `wali`) into a separate `honorific` field. "Sharma uncle ji" → core `sharma`, honorific `uncle`.

**R3.2 — Exact alias hit**  
If the full normalised mention equals a normalised alias of exactly one guest, resolve with score 1.0.

**R3.3 — Fuzzy scoring**  
`max(token_set_ratio(core, guest.name), max(token_set_ratio(core, alias) for alias in guest.aliases))` with `rapidfuzz`.  
Bonuses:  
- +0.10 if the honorific fits the guest (`uncle`/`aunty` → adult or elder; `didi`/`bhaiya` → young; `nani`/`dadi`/`nana`/`dada` → elder).  
- +0.10 if relation words in the mention match the guest's `relation` field.  
- +0.05 if Bedrock's own `guestId` matches.

**R3.4 — Family mentions**  
Match families by the same scoring on family names (`token_set_ratio(core, family.name)`) and common patterns ("Sharma family", "Guptas", "Lucknow wale"). A family subject expands to all attending members at solve time.

**R3.5 — Decision thresholds**  
- Top score ≥ 0.85 and gap to second ≥ 0.08 → resolved.  
- Top score 0.55–0.85 or gap < 0.08 → ambiguity with top 4 candidates.  
- Top score < 0.55 → ambiguity with extra option "create new guest" pre-filled with the mention.

**R3.6 — Relation-only mentions**  
Mentions like "dulhe ke chacha" with no personal name are matched only against `relation` and aliases; multiple hits always become an ambiguity.

---

## R4 — Ambiguities, alias learning, duplicates, contradictions

**R4.1 — Ambiguity shape**  
Per spec section 4.3 (route 36): `{ id, mention, quote, candidates: [{ guestId, name, score }], blocksRuleIds }`.  
Rules blocked by an unresolved ambiguity get `status: proposed, blockedBy: [ambiguityId]`.

**R4.2 — Route 37: resolve ambiguity**  
`POST /weddings/{wid}/gossip/{gsid}/resolve` with `{ answers: [{ ambiguityId, guestId } | { ambiguityId, createGuest: {...} } | { ambiguityId, skip: true }] }`:  
- For each `guestId` answer: append the mention as a new alias on the chosen guest (alias learning); rewrite the blocked rules with the resolved `guestId`; activate them if no other ambiguity blocks them.  
- For `createGuest`: create the guest first (avatar inferred from honorific: `uncle → papa`, `aunty → mummy`, `nani → dadi`), then resolve as above.  
- For `skip`: mark the ambiguity skipped; blocked rules remain `proposed` with no subject.  
- Update gossip item with `ambiguities` and `proposedRules`.

**R4.3 — Alias learning**  
When an ambiguity is resolved to a specific guest, the mention string is added to that guest's `aliases` array (spec section 5.5). The next gossip for the same shaadi will resolve the same mention automatically at R3.2.

**R4.4 — Duplicates**  
Before writing, compare each new proposed rule with existing rules of the same `type` and same subject set. If a duplicate exists: keep the stronger (`hard` beats `soft`; higher weight wins); append the new quote to `source.quotes`; set the card `status` to show "Pehle se pata tha".

**R4.5 — Contradictions**  
A new `together` rule whose subjects already have an `apart` rule (and vice versa) is saved with `conflictsWith: [ruleId]`; the UI shows both and asks which stands.

---

## R5 — Test transcripts (spec section 5.7)

The following six inputs must each produce the stated rules when processed by the gossip pipeline:

| Input | Expected rule |
|---|---|
| "Sharma uncle ko Gupta ji se door rakhna, dono ki 2019 se baat band hai" | `apart` hard, Sharma uncle & Gupta ji |
| "Nani ko heater ke paas bithana, unke ghutne kharab hain" | `near_feature` hard heater + `away_from_feature` soft 60 door |
| "Ho sake to Pinky aur Bunty ko saath bitha dena" | `together` soft 60 |
| "Bachche apni mummy ke saath hi baithenge" | `kids_with_family` hard, every child guest |
| "Tauji ko DJ ke paas mat bithana, unhe sunai kam deta hai par shor se sar dukhta hai" | `away_from_feature` hard dj_speaker |
| "Kal mausam achha rahega" | no rules; note explains no seating content |

**R5.1** These tests run against **recorded Bedrock responses** (mocked in `pytest`; not live Bedrock calls) so CI does not need AWS credentials.  
**R5.2** One live smoke test (behind `pytest -m live` flag) calls real Bedrock with transcript 1 and asserts the `apart` rule is returned.  
**R5.3** Each transcript test also verifies that all `reasonText` values are ≤ 70 characters in Latin script.

---

## R6 — Non-functional

**R6.1** Text gossip to proposed rules: < 6 s end-to-end.  
**R6.2** `kkb-gossip-parse` timeout is 60 s; Bedrock call timeout is 30 s (set in boto3 config).  
**R6.3** Never log phone numbers, the full guest roster, or transcript text at INFO level. Log only `gossipId`, `weddingId`, and rule count.  
**R6.4** The system prompt lives in `services/gossip/prompts/extract_v1.txt` and is loaded at cold-start; changing it does not require a code deploy.  
**R6.5** The emit_rules tool schema is defined in `services/gossip/prompts/emit_rules_schema.json` and loaded at cold-start.  
**R6.6** Voice gossip (R1.3) is a blocked feature on the Free plan. The route 33 (upload-url) and 34 (submit with `kind: voice`) work mechanically, but the SFN Choice routes them through the text path with the browser-supplied transcript already in the gossip item.
