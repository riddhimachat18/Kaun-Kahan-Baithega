"""
kkb-gossip-live: voice or text gossip -> Amazon Transcribe -> Amazon Bedrock (Nova) -> seating rules.

Called by the web app through a Lambda function URL (POST, JSON):
  { "text": "...",                      # typed gossip, or
    "audioBase64": "...", "mimeType": "audio/webm",   # a recorded voice note
    "guests": [{ "id", "name", "aliases": [], "relation" }],
    "features": ["heater", "dj_speaker", ...] }        # optional
Returns { transcript, transcriptLatin, languageCode, rules: [...], unknownNames: [...], timings }.

Voice notes are written to S3 and transcribed with a batch job that auto-detects
Hindi (hi-IN) or Indian English (en-IN); the Lambda polls until the job finishes.
Bedrock is called through the Converse API with one forced tool so the rules come
back as strict JSON. Uses only the Python standard library and the runtime's Boto3.
"""
import base64
import json
import os
import time
import urllib.request
import uuid

import boto3

REGION = os.environ.get("AWS_REGION", "ap-south-1")
BUCKET = os.environ["BUCKET"]
MODEL_ID = os.environ.get("MODEL_ID", "apac.amazon.nova-lite-v1:0")
MAX_AUDIO_BYTES = 4_000_000
MAX_TEXT = 2_000

s3 = boto3.client("s3", region_name=REGION)
transcribe = boto3.client("transcribe", region_name=REGION)
bedrock = boto3.client("bedrock-runtime", region_name=REGION)

RULE_TYPES = ["apart", "together", "near_feature", "away_from_feature", "accessible_seat", "kids_with_family"]
FEATURES = ["heater", "bonfire", "door", "open_side", "ac_vent", "stage", "dj_speaker", "buffet", "ramp", "washroom", "mandap"]

TOOL = {
    "toolSpec": {
        "name": "propose_rules",
        "description": "Return the seating rules found in the family's gossip.",
        "inputSchema": {"json": {
            "type": "object",
            "properties": {
                "transcriptLatin": {"type": "string", "description": "The gossip written in Latin-script Hinglish (romanised if it was Devanagari)."},
                "rules": {"type": "array", "items": {
                    "type": "object",
                    "properties": {
                        "type": {"type": "string", "enum": RULE_TYPES},
                        "strength": {"type": "string", "enum": ["hard", "soft"],
                                     "description": "hard if the family insists (zaroor, hi, kabhi nahi, ladai, baat band); soft if it is a wish (ho sake to, accha rahega)."},
                        "guestIds": {"type": "array", "items": {"type": "string"},
                                     "description": "IDs from the guest list. Two or more for apart/together; one or more otherwise."},
                        "featureType": {"type": "string", "enum": FEATURES, "description": "For near_feature / away_from_feature only."},
                        "reasonText": {"type": "string", "description": "Short reason in simple Hinglish, Latin script."},
                        "reasonTextEn": {"type": "string", "description": "The same reason in plain English."},
                        "quote": {"type": "string", "description": "The exact words from the gossip this rule came from."},
                        "confidence": {"type": "number", "description": "0 to 1."},
                    },
                    "required": ["type", "strength", "guestIds", "reasonText", "reasonTextEn", "quote", "confidence"],
                }},
                "unknownNames": {"type": "array", "items": {"type": "string"},
                                 "description": "People mentioned who are not in the guest list, or who match more than one guest."},
            },
            "required": ["transcriptLatin", "rules", "unknownNames"],
        }},
    }
}

SYSTEM = (
    "You turn Indian family wedding gossip into seating rules. The gossip is Hinglish, Hindi or English. "
    "Match every person to the guest list by name, alias or relation (Nani, Bua, Sharma uncle, Gupta ji). "
    "Use only guest IDs from the list; if a person is missing or ambiguous, put them in unknownNames and skip that rule. "
    "Rule types: apart (keep these people at different tables), together (same table), near_feature / away_from_feature "
    "(heater = warmth, dj_speaker or stage = noise, door = cold/draught, ramp = step-free), accessible_seat (wheelchair), "
    "kids_with_family (children sit with their parents). Bad knees or feeling cold means near_feature heater. "
    "Headaches from noise means away_from_feature dj_speaker. Write reasonText in simple everyday Hinglish in Latin script. "
    "Always answer by calling propose_rules."
)


def lambda_handler(event, context):
    t0 = time.time()
    try:
        body = json.loads(event.get("body") or "{}")
        if event.get("isBase64Encoded"):
            body = json.loads(base64.b64decode(event["body"]))
    except Exception:
        return _resp(400, {"error": "Body must be JSON."})

    guests = body.get("guests") or []
    timings = {}
    language = None

    if body.get("audioBase64"):
        audio = base64.b64decode(body["audioBase64"])
        if len(audio) > MAX_AUDIO_BYTES:
            return _resp(413, {"error": "Voice note too long. Keep it under about two minutes."})
        mime = (body.get("mimeType") or "audio/webm").split(";")[0]
        fmt = {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/mpeg": "mp3", "audio/wav": "wav"}.get(mime, "webm")
        try:
            transcript, language = _transcribe(audio, fmt)
        except Exception as e:  # noqa: BLE001
            return _resp(502, {"error": f"Transcribe failed: {e}"})
        timings["transcribeMs"] = int((time.time() - t0) * 1000)
    else:
        transcript = (body.get("text") or "").strip()[:MAX_TEXT]

    if not transcript:
        return _resp(400, {"error": "Nothing to read. Say or type something."})

    t1 = time.time()
    try:
        out = _extract(transcript, guests)
    except Exception as e:  # noqa: BLE001
        return _resp(502, {"error": f"Bedrock failed: {e}", "transcript": transcript})
    timings["bedrockMs"] = int((time.time() - t1) * 1000)

    known = {g.get("id") for g in guests}
    rules = []
    for r in out.get("rules", []):
        ids = [i for i in r.get("guestIds", []) if i in known]
        if not ids or (r.get("type") in ("apart", "together") and len(ids) < 2):
            continue
        r["guestIds"] = ids
        rules.append(r)

    return _resp(200, {
        "transcript": transcript,
        "transcriptLatin": out.get("transcriptLatin") or transcript,
        "languageCode": language,
        "rules": rules,
        "unknownNames": out.get("unknownNames", []),
        "modelId": MODEL_ID,
        "timings": timings,
    })


def _transcribe(audio: bytes, fmt: str):
    key = f"voice/{uuid.uuid4().hex}.{fmt}"
    s3.put_object(Bucket=BUCKET, Key=key, Body=audio)
    job = f"kkb-{uuid.uuid4().hex[:20]}"
    transcribe.start_transcription_job(
        TranscriptionJobName=job,
        Media={"MediaFileUri": f"s3://{BUCKET}/{key}"},
        MediaFormat=fmt,
        IdentifyLanguage=True,
        LanguageOptions=["hi-IN", "en-IN"],
    )
    deadline = time.time() + 100
    while time.time() < deadline:
        j = transcribe.get_transcription_job(TranscriptionJobName=job)["TranscriptionJob"]
        status = j["TranscriptionJobStatus"]
        if status == "COMPLETED":
            uri = j["Transcript"]["TranscriptFileUri"]
            with urllib.request.urlopen(uri, timeout=10) as f:
                data = json.load(f)
            text = " ".join(t["transcript"] for t in data["results"]["transcripts"]).strip()
            return text, j.get("LanguageCode")
        if status == "FAILED":
            raise RuntimeError(j.get("FailureReason", "job failed"))
        time.sleep(1.2)
    raise TimeoutError("transcription took too long")


def _extract(transcript: str, guests: list):
    roster = "\n".join(
        f'{g.get("id")} | {g.get("name")} | aliases: {", ".join(g.get("aliases") or [])} | {g.get("relation") or ""}'
        for g in guests[:400]
    )
    res = bedrock.converse(
        modelId=MODEL_ID,
        system=[{"text": SYSTEM}],
        messages=[{"role": "user", "content": [{"text": f"Guest list (id | name | aliases | relation):\n{roster}\n\nGossip:\n{transcript}"}]}],
        toolConfig={"tools": [TOOL], "toolChoice": {"tool": {"name": "propose_rules"}}},
        inferenceConfig={"maxTokens": 1500, "temperature": 0},
    )
    for block in res["output"]["message"]["content"]:
        if "toolUse" in block:
            return block["toolUse"]["input"]
    raise RuntimeError("model did not return rules")


def _resp(status: int, body: dict):
    return {"statusCode": status, "headers": {"content-type": "application/json"}, "body": json.dumps(body, ensure_ascii=False)}
