"""Routes 51–52: export start and poll (Phase 3 stub — returns 202 immediately)."""
from services.api.router import Request, Response
from services.api.routes._base import get_sub, now_iso, get_item, put_item, new_id, KkbError, Code
from services.common.ownership import require_owns


def start_export(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    body = req.body or {}
    require_owns(sub, wid)
    now = now_iso()
    xid = new_id("plan")  # reuse ulid generator
    put_item({
        "PK": f"WED#{wid}", "SK": f"EXP#{xid}",
        "id": xid, "eventId": eid,
        "format": body.get("format", "pdf_chart"),
        "status": "queued",
        "createdAt": now, "updatedAt": now,
    })
    return Response(202, {"export": {"id": xid, "status": "queued"}})


def get_export(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    xid = req.path_params["xid"]
    require_owns(sub, wid)
    item = get_item(f"WED#{wid}", f"EXP#{xid}")
    if not item:
        raise KkbError(Code.NOT_FOUND)
    out = {k: v for k, v in item.items() if k not in ("PK","SK")}
    return Response(200, {"export": out})
