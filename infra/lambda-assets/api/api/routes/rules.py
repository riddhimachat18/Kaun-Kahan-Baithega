"""Routes 28–32: rule CRUD and bulk confirm."""
from __future__ import annotations
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, delete_item, query, batch_write,
    version_update, new_id, KkbError, Code,
)
from services.common.ownership import require_owns


def list_rules(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)
    items, cursor = query(f"WED#{wid}", sk_begins="CON#")
    # optional filters
    event_id = req.query.get("eventId")
    status   = req.query.get("status")
    out = []
    for it in items:
        clean = {k: v for k, v in it.items() if k not in ("PK","SK")}
        if event_id:
            scope = clean.get("scope", {})
            if not scope.get("allEvents") and event_id not in scope.get("eventIds", []):
                continue
        if status and clean.get("status") != status:
            continue
        out.append(clean)
    return Response(200, {"rules": out, "nextCursor": cursor})


def create_rule(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)
    # Validate subjects exist
    _validate_subjects(wid, body.get("subjects", []))
    now = now_iso()
    cid = new_id("rule")
    item = {
        "PK": f"WED#{wid}", "SK": f"CON#{cid}",
        "id": cid,
        "type":       body.get("type", "apart"),
        "strength":   body.get("strength", "soft"),
        "weight":     body.get("weight", 50),
        "subjects":   body.get("subjects", []),
        "target":     body.get("target"),
        "scope":      body.get("scope", {"allEvents": True}),
        "source":     body.get("source", {"kind": "manual"}),
        "status":     body.get("status", "active"),
        "reasonText": body.get("reasonText", ""),
        "reasonTextEn": body.get("reasonTextEn", ""),
        "version": 1, "createdAt": now, "updatedAt": now,
    }
    batch_write([item])
    out = {k: v for k, v in item.items() if k not in ("PK","SK")}
    return Response(201, {"rule": out})


def patch_rule(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    cid  = req.path_params["cid"]
    body = req.body or {}
    require_owns(sub, wid)
    allowed_keys = ("type","strength","weight","subjects","target","scope","status",
                    "reasonText","reasonTextEn")
    allowed = {k: body[k] for k in allowed_keys if k in body}
    if "subjects" in allowed:
        _validate_subjects(wid, allowed["subjects"])
    updated = version_update(f"WED#{wid}", f"CON#{cid}", body, allowed)
    out = {k: v for k, v in updated.items() if k not in ("PK","SK")}
    return Response(200, {"rule": out})


def delete_rule(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    cid = req.path_params["cid"]
    require_owns(sub, wid)
    delete_item(f"WED#{wid}", f"CON#{cid}")
    return Response(200, {"deleted": True})


def confirm_rules(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)
    now     = now_iso()
    confirm = body.get("confirm", [])
    reject  = body.get("reject",  [])
    updated_ids = []

    for cid in confirm:
        item = get_item(f"WED#{wid}", f"CON#{cid}")
        if item:
            from services.common.dynamo import update_item as _ui
            _ui(f"WED#{wid}", f"CON#{cid}",
                update_expr="SET #s = :s, updatedAt = :now",
                expr_names={"#s": "status"},
                expr_vals={":s": "active", ":now": now})
            updated_ids.append(cid)

    for cid in reject:
        delete_item(f"WED#{wid}", f"CON#{cid}")

    return Response(200, {"confirmed": confirm, "rejected": reject})


def _validate_subjects(wid: str, subjects: list):
    for subj in subjects:
        kind = subj.get("kind")
        sid  = subj.get("id")
        if not sid:
            continue
        if kind == "guest":
            if not get_item(f"WED#{wid}", f"GST#{sid}"):
                raise KkbError(Code.RULE_INVALID,
                               details={"message": f"Guest {sid} not found"})
        elif kind == "family":
            if not get_item(f"WED#{wid}", f"FAM#{sid}"):
                raise KkbError(Code.RULE_INVALID,
                               details={"message": f"Family {sid} not found"})
