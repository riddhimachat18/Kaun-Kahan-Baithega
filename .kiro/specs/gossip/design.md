# Design: gossip (Phase 5)

Source of truth: `docs/01-requirements-backend-spec.md` sections 3.3, 5.

---

## 1. Repository layout

```
services/gossip/
  handler.py                  # kkb-gossip-parse Lambda entry
  pipeline.py                 # orchestrates the 5-step pipeline
  transcribe.py               # romanisation + transcript fetch (voice path)
  extract.py                  # Bedrock Converse call + tool validation
  resolve.py                  # name resolution with rapidfuzz
  ambiguity.py                # ambiguity creation, route-37 apply logic
  rules_writer.py             # dedup, contradiction, write proposed rules
  prompts/
    extract_v1.txt            # exact system prompt from spec section 5.2
    emit_rules_schema.json    # emit_rules tool schema from spec section 5.3
  requirements.txt            # boto3, rapidfuzz, indic-transliteration, pydantic
  tests/
    fixtures/                 # recorded Bedrock responses for 6 transcripts
      transcript_1_bedrock.json
      transcript_2_bedrock.json
      transcript_3_bedrock.json
      transcript_4_bedrock.json
      transcript_5_bedrock.json
      transcript_6_bedrock.json
    test_resolve.py
    test_extract.py
    test_pipeline.py
    test_ambiguity.py
    conftest.py               # mock Bedrock + mock DynamoDB with moto
```

---

## 2. Pipeline flow (`pipeline.py`)

```python
def run_pipeline(gossip_item, wedding_context, dynamo, s3, bedrock):
    # Step 1: get transcript
    transcript, transcript_latin = get_transcript(gossip_item, s3)

    # Step 2: filter roster
    roster = filter_roster(wedding_context.guests, transcript_latin,
                            wedding_context.families)

    # Step 3: Bedrock extraction
    raw_rules = extract_rules(transcript, transcript_latin,
                              roster, wedding_context, bedrock)
    # raw_rules is the validated emit_rules tool input

    # Step 4: name resolution
    resolved, ambiguities = resolve_names(raw_rules["rules"], roster,
                                           wedding_context.families)

    # Step 5: dedup, contradiction, write
    proposed_rules = write_rules(resolved, ambiguities,
                                  wedding_context.existing_rules, dynamo)

    # Update gossip item
    dynamo.update_gossip(gossip_item["id"], {
        "status": "ready",
        "transcript": transcript,
        "transcriptLatin": transcript_latin,
        "proposedRuleIds": [r["id"] for r in proposed_rules],
        "ambiguities": ambiguities,
        "highlights": build_highlights(proposed_rules, transcript_latin),
    })
```

---

## 3. Transcript handling (`transcribe.py`)

### 3.1 Text gossip (primary path)

```python
def get_transcript(gossip_item, s3):
    if gossip_item["kind"] == "text":
        t = gossip_item["text"]
        return t, romanise_if_devanagari(t)
```

### 3.2 Voice gossip (secondary path, behind Transcribe check)

```python
def get_transcript(gossip_item, s3):
    if gossip_item["kind"] == "voice":
        # Transcribe job result was written to S3 by the SFN
        transcript_key = f"voice/transcripts/{gossip_item['id']}.json"
        result = json.loads(s3.get_object(Key=transcript_key)["Body"].read())
        t = result["results"]["transcripts"][0]["transcript"]
        return t, romanise_if_devanagari(t)
```

### 3.3 Romanisation

```python
from indic_transliteration import sanscript
from indic_transliteration.sanscript import transliterate

def romanise_if_devanagari(text: str) -> str:
    # Split into words; romanise only Devanagari words; leave Latin words intact
    parts = []
    for word in text.split():
        if any('\u0900' <= ch <= '\u097F' for ch in word):
            parts.append(transliterate(word, sanscript.DEVANAGARI, sanscript.ITRANS))
        else:
            parts.append(word)
    return " ".join(parts)
```

---

## 4. Bedrock extraction (`extract.py`)

```python
def extract_rules(transcript, transcript_latin, roster, context, bedrock):
    system_prompt = Path("prompts/extract_v1.txt").read_text()
    tool_schema   = json.loads(Path("prompts/emit_rules_schema.json").read_text())

    user_msg = build_user_message(transcript, transcript_latin, roster,
                                   context.families, context.features)

    for attempt in range(2):
        response = bedrock.converse(
            modelId=BEDROCK_MODEL_ID,
            system=[{"text": system_prompt}],
            messages=[{"role": "user", "content": [{"text": user_msg}]}],
            inferenceConfig={"temperature": 0, "maxTokens": 2000},
            toolConfig={
                "tools": [{"toolSpec": tool_schema}],
                "toolChoice": {"tool": {"name": "emit_rules"}},
            },
        )
        # Extract the tool use block
        tool_use = next(
            b["toolUse"] for block in response["output"]["message"]["content"]
            for b in [block] if "toolUse" in b
        )
        try:
            validated = EmitRulesInput(**tool_use["input"])
            return validated.dict()
        except ValidationError as exc:
            if attempt == 0:
                user_msg += f"\n\nValidation error: {exc}. Please fix and call emit_rules again."
            else:
                raise GossipError("EXTRACTION_INVALID", str(exc))
```

---

## 5. Name resolution (`resolve.py`)

```python
HONORIFICS = {"ji", "sahab", "uncle", "aunty", "didi", "bhaiya", "bhai", "wale", "wali"}
HONORIFIC_AGE = {
    "uncle": {"adult", "elder"}, "aunty": {"adult", "elder"},
    "didi": {"young"}, "bhaiya": {"young"}, "bhai": {"young"},
    "nani": {"elder"}, "dadi": {"elder"}, "nana": {"elder"}, "dada": {"elder"},
}

def normalise(mention: str) -> tuple[str, str]:
    tokens = mention.lower().split()
    honorifics_found = [t for t in tokens if t in HONORIFICS]
    core_tokens = [t for t in tokens if t not in HONORIFICS]
    return " ".join(core_tokens), honorifics_found[0] if honorifics_found else ""

def score_guest(core, honorific, guest) -> float:
    from rapidfuzz import fuzz
    name_score = fuzz.token_set_ratio(core, guest["name"].lower()) / 100
    alias_score = max(
        (fuzz.token_set_ratio(core, a.lower()) / 100 for a in guest.get("aliases", [])),
        default=0.0,
    )
    base = max(name_score, alias_score)
    if honorific and guest.get("ageGroup") in HONORIFIC_AGE.get(honorific, set()):
        base += 0.10
    if honorific and honorific in guest.get("relation", "").lower():
        base += 0.10
    return min(base, 1.0)

def resolve_names(raw_rules, roster, families):
    resolved = []
    ambiguities = []
    for rule in raw_rules:
        resolved_people = []
        for person in rule["people"]:
            core, honorific = normalise(person["mention"])
            if person.get("guestId") or person.get("familyId"):
                # Bedrock gave an ID: verify it
                ...
            scores = [(g["id"], score_guest(core, honorific, g)) for g in roster]
            scores.sort(key=lambda x: -x[1])
            top_id, top_score = scores[0] if scores else ("", 0.0)
            second_score = scores[1][1] if len(scores) > 1 else 0.0
            if top_score >= 0.85 and (top_score - second_score) >= 0.08:
                resolved_people.append({"kind": "guest", "id": top_id})
            else:
                amb = make_ambiguity(person, scores[:4], top_score, rule["quote"])
                ambiguities.append(amb)
                resolved_people.append({"kind": "ambiguous", "ambiguityId": amb["id"]})
        resolved.append({**rule, "resolvedPeople": resolved_people})
    return resolved, ambiguities
```

---

## 6. Rule writing (`rules_writer.py`)

```python
def write_rules(resolved_rules, ambiguities, existing_rules, dynamo):
    proposed = []
    for r in resolved_rules:
        # Check duplicate
        dup = find_duplicate(r, existing_rules)
        if dup:
            if is_stronger(r, dup):
                dynamo.update_rule(dup["id"], {
                    "strength": r["strength"], "weight": r["weight"],
                    "source.quotes": dup["source"]["quotes"] + [r["quote"]],
                })
            continue  # don't create a new rule card

        # Check contradiction
        contra = find_contradiction(r, existing_rules)

        new_rule = build_rule(r, ambiguities, contra)  # status=proposed
        dynamo.put_rule(new_rule)
        proposed.append(new_rule)
        existing_rules.append(new_rule)
    return proposed
```

---

## 7. Ambiguity resolution (`ambiguity.py`, route 37)

```python
def apply_resolve(gossip, answers, dynamo):
    for answer in answers:
        amb_id = answer["ambiguityId"]
        amb = find_ambiguity(gossip, amb_id)

        if answer.get("guestId"):
            guest_id = answer["guestId"]
            # Alias learning: add mention as alias
            dynamo.append_alias(guest_id, normalise(amb["mention"])[0])
            # Rewrite blocked rules
            for rule_id in amb["blocksRuleIds"]:
                dynamo.rewrite_rule_subject(rule_id, amb_id, guest_id)
                if no_other_ambiguity_blocks(rule_id, gossip):
                    dynamo.activate_rule(rule_id)

        elif answer.get("createGuest"):
            guest_data = answer["createGuest"]
            guest_data["avatar"] = avatar_from_honorific(amb.get("honorific", ""))
            new_guest = dynamo.create_guest(guest_data)
            apply_resolve(gossip, [{"ambiguityId": amb_id,
                                     "guestId": new_guest["id"]}], dynamo)

        elif answer.get("skip"):
            dynamo.mark_ambiguity_skipped(gossip["id"], amb_id)

    dynamo.update_gossip(gossip["id"], rebuild_proposed_rules(gossip, dynamo))
    return dynamo.get_gossip(gossip["id"])
```

---

## 8. Recorded fixture format (`tests/fixtures/transcript_N_bedrock.json`)

```json
{
  "description": "Sharma uncle apart from Gupta ji",
  "transcript_original": "Sharma uncle ko Gupta ji se door rakhna, dono ki 2019 se baat band hai",
  "transcript_latin": "Sharma uncle ko Gupta ji se door rakhna, dono ki 2019 se baat band hai",
  "bedrock_response": {
    "output": {
      "message": {
        "content": [
          {
            "toolUse": {
              "name": "emit_rules",
              "input": {
                "rules": [{
                  "type": "apart",
                  "strength": "hard",
                  "weight": 100,
                  "people": [
                    { "mention": "Sharma uncle", "candidateIds": [] },
                    { "mention": "Gupta ji",     "candidateIds": [] }
                  ],
                  "quote": "Sharma uncle ko Gupta ji se door rakhna",
                  "reasonText": "2019 se dono ki baat band hai",
                  "confidence": 0.95
                }],
                "note": null
              }
            }
          }
        ]
      }
    }
  },
  "expected_rule_types": ["apart"],
  "expected_strength": "hard"
}
```

---

## 9. Prompt files

### `services/gossip/prompts/extract_v1.txt`
The exact system prompt from spec section 5.2 (verbatim, no paraphrasing).

### `services/gossip/prompts/emit_rules_schema.json`
The exact tool schema from spec section 5.3 wrapped in Converse API's `toolSpec` format:
```json
{
  "name": "emit_rules",
  "description": "Emit seating rules extracted from Indian wedding gossip.",
  "inputSchema": { "json": { ... } }
}
```

---

## 10. `conftest.py` (test helpers)

```python
import pytest, json
from unittest.mock import MagicMock
from pathlib import Path

@pytest.fixture
def mock_bedrock(monkeypatch):
    def fake_converse(transcript_index):
        def _converse(**kwargs):
            return json.loads(
                (Path("tests/fixtures") / f"transcript_{transcript_index}_bedrock.json")
                .read_text()
            )["bedrock_response"]
        return _converse
    return fake_converse

@pytest.fixture
def sample_roster():
    # The canonical gossip anchors from the seed: Nani, Sharma uncle,
    # Suresh Gupta, Ramesh Gupta, Tauji, Pinky, Bunty, wheelchair bua Sudha
    return [...]
```

---

## 11. Key implementation decisions

- **`indic-transliteration` vs Bedrock for romanisation**: use `indic-transliteration` (pure Python, offline, no token cost). Record in `DECISIONS.md`.
- **Bedrock region**: use `BEDROCK_REGION` env var; default to the project region. If the model is not available there, the env var can point to `us-east-1` (a cross-region Python `boto3` call, not a cross-region Lambda deployment, which is allowed). Record in `DECISIONS.md`.
- **Confidence auto-confirm**: off by default; threshold 0.9 is a shaadi-level setting stored in the shaadi item under `settings.autoConfirmAbove`.
- **Alias deduplication**: before appending an alias, normalise it; skip if the guest already has a matching normalised alias.
