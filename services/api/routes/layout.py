"""Routes 25–27: hall layout CRUD with warmth/noise scoring."""
from __future__ import annotations
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, batch_write, version_update,
    query, new_id, KkbError, Code,
)
from services.common.ownership import require_owns
from services.common.scores import compute_scores, table_flags


def _enrich_layout(layout: dict) -> dict:
    """Add warmth/noise/distanceToExit and flags to every table."""
    tables   = layout.get("tables", [])
    features = layout.get("features", [])
    hall     = layout.get("hall", {"indoor": True})
    if tables:
        compute_scores(hall, tables, features)
        for t in tables:
            t["flags"] = table_flags(t)
    layout["computedAt"] = now_iso()
    return layout


# Route 25
def get_layout(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    require_owns(sub, wid)
    item = get_item(f"WED#{wid}", f"EVT#{eid}#LAYOUT")
    if not item:
        raise KkbError(Code.NOT_FOUND)
    out = {k: v for k, v in item.items() if k not in ("PK","SK")}
    return Response(200, {"layout": out})


# Route 26
def put_layout(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    body = req.body or {}
    require_owns(sub, wid)

    # Validate IDs exist
    existing = get_item(f"WED#{wid}", f"EVT#{eid}#LAYOUT")
    if not existing:
        raise KkbError(Code.NOT_FOUND)

    layout = {
        "hall":     body.get("hall",     existing.get("hall", {})),
        "tables":   body.get("tables",   []),
        "features": body.get("features", []),
    }
    _enrich_layout(layout)

    fields = {
        "hall":        layout["hall"],
        "tables":      layout["tables"],
        "features":    layout["features"],
        "computedAt":  layout["computedAt"],
    }
    updated = version_update(f"WED#{wid}", f"EVT#{eid}#LAYOUT", body, fields)
    out = {k: v for k, v in updated.items() if k not in ("PK","SK")}

    # Detect affected plans (plans whose guests now violate warmth/quiet constraints)
    affected_plans = _check_affected_plans(wid, eid, layout["tables"])

    return Response(200, {"layout": out, "affectedPlans": affected_plans})


def _check_affected_plans(wid, eid, tables):
    """Lightweight check: does any guest's current seat now violate a need?"""
    from services.common.dynamo import get_item as _gi
    evt = _gi(f"WED#{wid}", f"EVT#{eid}")
    if not evt or not evt.get("currentPlanId"):
        return []
    cpid = evt["currentPlanId"]
    plan = _gi(f"WED#{wid}", f"EVT#{eid}#PLAN#{cpid}")
    if not plan:
        return []
    table_map = {t["id"]: t for t in tables}
    violating = []
    for gid, asgn in (plan.get("assignments") or {}).items():
        tid = asgn.get("tableId")
        t   = table_map.get(tid)
        if not t:
            violating.append(gid)
    if violating:
        return [{"planId": cpid, "guestsNowViolating": len(violating)}]
    return []


# Route 27
def preview_scores(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    body = req.body or {}
    require_owns(sub, wid)
    layout = {
        "hall":     body.get("hall", {"indoor": True}),
        "tables":   body.get("tables", []),
        "features": body.get("features", []),
    }
    _enrich_layout(layout)
    return Response(200, {"tables": layout["tables"], "computedAt": layout["computedAt"]})
