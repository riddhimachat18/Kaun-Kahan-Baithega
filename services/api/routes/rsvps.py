"""Routes 23–24: RSVP list and batch update."""
from __future__ import annotations
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, query, batch_write, KkbError, Code,
)
from services.common.ownership import require_owns


def get_rsvps(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    require_owns(sub, wid)
    items, _ = query(f"WED#{wid}", sk_begins=f"EVT#{eid}#RSVP#")
    rsvps = {}
    for it in items:
        gid = it["SK"].split("#")[-1]
        rsvps[gid] = {k: v for k, v in it.items() if k not in ("PK","SK")}
    return Response(200, {"rsvps": rsvps})


def put_rsvps(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    body = req.body or {}
    require_owns(sub, wid)

    updates = body.get("updates", [])
    now     = now_iso()
    items   = []
    for u in updates:
        gid    = u["guestId"]
        status = u["status"]
        items.append({
            "PK": f"WED#{wid}", "SK": f"EVT#{eid}#RSVP#{gid}",
            "guestId": gid, "eventId": eid,
            "status": status, "respondedAt": now,
            "lateAdd": u.get("lateAdd", False),
        })
    if items:
        batch_write(items)

    # Synchronous lightweight precheck to detect planStale
    plan_stale = False
    new_yes = [u for u in updates if u["status"] == "yes"]
    if new_yes:
        from services.common.dynamo import get_item as _gi
        evt = _gi(f"WED#{wid}", f"EVT#{eid}")
        if evt and evt.get("currentPlanId"):
            plan_stale = True

    return Response(200, {
        "updated": len(items),
        "planStale": plan_stale,
        "delta": {"added": len([u for u in updates if u["status"] == "yes"]),
                  "removed": len([u for u in updates if u["status"] == "no"])},
        "newClashIds": [],
    })
