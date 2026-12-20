"""Routes 33–36 + route 37: gossip submit, list, get, resolve."""
from __future__ import annotations
import os
import boto3
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, put_item, query, batch_write,
    paginate_response, new_id, KkbError, Code, BUCKET, REGION,
)
from services.common.ownership import require_owns

GOSSIP_SFN_ARN = os.environ.get("GOSSIP_SFN_ARN", "")

_CONTENT_TYPE_TO_FORMAT = {
    "audio/webm": "webm",
    "audio/mp4":  "mp4",
    "audio/mpeg": "mp3",
    "audio/wav":  "wav",
    "audio/ogg":  "ogg",
}


# Route 33
def upload_url(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)

    content_type = body.get("contentType", "audio/webm")
    duration_sec = body.get("durationSec", 0)
    if duration_sec > 300:
        raise KkbError(Code.TOO_LARGE, message="Voice note max 5 minutes.",
                       message_hi="Awaaz note 5 minute se zyada nahi ho sakti.")

    ext     = _CONTENT_TYPE_TO_FORMAT.get(content_type, "webm")
    gsid    = new_id("gossip")
    s3_key  = f"voice/{wid}/{gsid}.{ext}"
    now     = now_iso()

    # Create gossip item immediately so the client has an ID
    gossip_item = {
        "PK": f"WED#{wid}", "SK": f"GSP#{gsid}",
        "id": gsid, "kind": "voice", "s3Key": s3_key,
        "durationSec": duration_sec,
        "status": "uploaded",
        "version": 1, "createdAt": now, "updatedAt": now,
    }
    put_item(gossip_item)

    s3  = boto3.client("s3", region_name=REGION)
    url = s3.generate_presigned_url(
        "put_object",
        Params={"Bucket": BUCKET, "Key": s3_key, "ContentType": content_type},
        ExpiresIn=300,
    )
    return Response(200, {"uploadUrl": url, "s3Key": s3_key,
                           "gossipId": gsid, "expiresIn": 300})


# Route 34
def submit_gossip(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)

    kind       = body.get("kind", "text")
    now        = now_iso()
    event_scope = body.get("eventScope", {"allEvents": True})

    if kind == "text":
        gsid = new_id("gossip")
        text = body.get("text", "")
        if len(text) > 4000:
            raise KkbError(Code.TOO_LARGE)
        gossip_item = {
            "PK": f"WED#{wid}", "SK": f"GSP#{gsid}",
            "id": gsid, "kind": "text",
            "text": text,
            "transcript": text,
            "transcriptLatin": text,
            "eventScope": event_scope,
            "status": "transcribing",
            "version": 1, "createdAt": now, "updatedAt": now,
        }
        put_item(gossip_item)
    else:
        # Voice — gossip item already created by route 33; update it
        gsid = body.get("gossipId", "")
        gossip_item = get_item(f"WED#{wid}", f"GSP#{gsid}")
        if not gossip_item:
            raise KkbError(Code.NOT_FOUND)
        # On Free plan, browser sends transcript alongside the voice submission
        transcript = body.get("transcript", "")
        gossip_item["transcript"]      = transcript
        gossip_item["transcriptLatin"] = transcript
        gossip_item["eventScope"]      = event_scope
        gossip_item["status"]          = "transcribing"
        gossip_item["updatedAt"]       = now
        put_item(gossip_item)

    # Start the gossip state machine
    if GOSSIP_SFN_ARN:
        import json
        sfn = boto3.client("stepfunctions", region_name=REGION)
        sfn.start_execution(
            stateMachineArn=GOSSIP_SFN_ARN,
            name=f"{gsid}-{int(now_iso_epoch())}",
            input=json.dumps({
                "weddingId": wid, "gossipId": gsid,
                "kind": kind,
                "s3Key": gossip_item.get("s3Key"),
            }),
        )

    return Response(202, {"gossip": {"id": gsid, "status": "transcribing"}})


def now_iso_epoch():
    import time
    return int(time.time())


# Route 35
def list_gossip(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)
    items, cursor = query(f"WED#{wid}", sk_begins="GSP#")
    out = [{k: v for k, v in it.items() if k not in ("PK","SK")} for it in items]
    return Response(200, paginate_response(out, cursor))


# Route 36
def get_gossip(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    gsid = req.path_params["gsid"]
    require_owns(sub, wid)
    item = get_item(f"WED#{wid}", f"GSP#{gsid}")
    if not item:
        raise KkbError(Code.NOT_FOUND)
    out = {k: v for k, v in item.items() if k not in ("PK","SK")}
    # Load proposed rules
    if item.get("proposedRuleIds"):
        rules = []
        for cid in item["proposedRuleIds"]:
            r = get_item(f"WED#{wid}", f"CON#{cid}")
            if r:
                rules.append({k: v for k, v in r.items() if k not in ("PK","SK")})
        out["proposedRules"] = rules
    return Response(200, {"gossip": out})


# Route 37
def resolve_gossip(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    gsid = req.path_params["gsid"]
    body = req.body or {}
    require_owns(sub, wid)
    gossip_item = get_item(f"WED#{wid}", f"GSP#{gsid}")
    if not gossip_item:
        raise KkbError(Code.NOT_FOUND)
    # Delegate to ambiguity module (Phase 5); for Phase 3 return the item as-is
    # so the route is wired and returns 200.
    answers    = body.get("answers", [])
    ambigs     = gossip_item.get("ambiguities", [])
    ambig_map  = {a["id"]: a for a in ambigs}
    now        = now_iso()

    for answer in answers:
        amb_id  = answer.get("ambiguityId")
        guest_id = answer.get("guestId")
        skip    = answer.get("skip", False)
        if amb_id not in ambig_map:
            continue
        if skip:
            ambig_map[amb_id]["status"] = "skipped"
        elif guest_id:
            ambig_map[amb_id]["resolvedGuestId"] = guest_id
            ambig_map[amb_id]["status"]          = "resolved"
            # Add mention as alias to the guest
            mention = ambig_map[amb_id].get("mention", "")
            if mention:
                _append_alias(wid, guest_id, mention)
            # Activate blocked rules
            for rule_id in ambig_map[amb_id].get("blocksRuleIds", []):
                _activate_rule(wid, rule_id, guest_id, ambig_map[amb_id])

    gossip_item["ambiguities"] = list(ambig_map.values())
    gossip_item["updatedAt"]   = now
    put_item(gossip_item)
    out = {k: v for k, v in gossip_item.items() if k not in ("PK","SK")}
    return Response(200, {"gossip": out})


def _append_alias(wid, gid, mention):
    from services.common.dynamo import update_item as _ui, get_item as _gi
    guest = _gi(f"WED#{wid}", f"GST#{gid}")
    if not guest:
        return
    aliases = list(guest.get("aliases", []))
    core = mention.lower().strip()
    if core not in [a.lower() for a in aliases]:
        aliases.append(mention)
        _ui(f"WED#{wid}", f"GST#{gid}",
            update_expr="SET aliases = :a, updatedAt = :now",
            expr_vals={":a": aliases, ":now": now_iso()})


def _activate_rule(wid, rule_id, guest_id, ambiguity):
    from services.common.dynamo import update_item as _ui, get_item as _gi
    rule = _gi(f"WED#{wid}", f"CON#{rule_id}")
    if not rule:
        return
    # Replace ambiguous subject with resolved guest
    subjects = rule.get("subjects", [])
    for s in subjects:
        if s.get("ambiguityId") == ambiguity.get("id"):
            s["kind"] = "guest"
            s["id"]   = guest_id
            s.pop("ambiguityId", None)
    _ui(f"WED#{wid}", f"CON#{rule_id}",
        update_expr="SET #s = :s, #st = :st, updatedAt = :now",
        expr_names={"#s": "subjects", "#st": "status"},
        expr_vals={":s": subjects, ":st": "active", ":now": now_iso()})
