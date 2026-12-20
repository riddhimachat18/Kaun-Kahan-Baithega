"""Routes 11–14: event CRUD."""
from __future__ import annotations
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, put_item, update_item, delete_item,
    query, batch_write, version_update, new_id, KkbError, Code,
)
from services.common.ownership import require_owns

_EVENT_LABELS = {
    "haldi":     ("Haldi",     "हल्दी"),
    "mehendi":   ("Mehendi",   "मेहंदी"),
    "dholki":    ("Dholki",    "ढोलकी"),
    "sangeet":   ("Sangeet",   "संगीत"),
    "cocktail":  ("Cocktail",  "कॉकटेल"),
    "shaadi":    ("Shaadi",    "शादी"),
    "reception": ("Reception", "रिसेप्शन"),
    "custom":    ("Custom",    "कस्टम"),
}
_DEFAULT_HALL = {"widthM": 30, "heightM": 20, "shape": "rect", "indoor": True}


def _default_layout(wid, eid, now):
    fid = new_id("feature")
    return {
        "PK": f"WED#{wid}", "SK": f"EVT#{eid}#LAYOUT",
        "hall": _DEFAULT_HALL, "tables": [],
        "features": [{"id": fid, "type": "door", "x": 15.0, "y": 20.0, "label": "Main Door"}],
        "computedAt": now, "version": 1, "createdAt": now, "updatedAt": now,
    }


# Route 11
def create_event(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)

    etype = body.get("type", "custom")
    label_default, label_hi_default = _EVENT_LABELS.get(etype, (etype.capitalize(), etype))
    eid  = new_id("event")
    now  = now_iso()

    # Determine order: max existing + 1
    evt_items, _ = query(f"WED#{wid}", sk_begins="EVT#")
    orders = [e.get("order", 0) for e in evt_items
              if "#" not in e["SK"][4:]]
    order  = (max(orders) + 1) if orders else 0

    evt = {
        "PK": f"WED#{wid}", "SK": f"EVT#{eid}",
        "id": eid, "type": etype,
        "label":   body.get("label",   label_default),
        "labelHi": body.get("labelHi", label_hi_default),
        "date":      body.get("date"),
        "startTime": body.get("startTime"),
        "order":     body.get("order", order),
        "currentPlanId": None,
        "stats": {"invited": 0, "attending": 0, "seated": 0, "openClashes": 0},
        "version": 1, "createdAt": now, "updatedAt": now,
    }
    batch_write([evt, _default_layout(wid, eid, now)])
    out = {k: v for k, v in evt.items() if k not in ("PK", "SK")}
    return Response(201, {"event": out})


# Route 12
def patch_event(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    body = req.body or {}
    require_owns(sub, wid)
    allowed = {k: body[k] for k in ("label", "labelHi", "date", "startTime", "order")
               if k in body}
    updated = version_update(f"WED#{wid}", f"EVT#{eid}", body, allowed)
    out = {k: v for k, v in updated.items() if k not in ("PK", "SK")}
    return Response(200, {"event": out})


# Route 13
def delete_event(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    require_owns(sub, wid)
    # Remove event, its layout, RSVPs
    to_del, _ = query(f"WED#{wid}", sk_begins=f"EVT#{eid}")
    for item in to_del:
        delete_item(item["PK"], item["SK"])
    return Response(200, {"deleted": True})


# Route 14
def duplicate_event(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    body = req.body or {}
    require_owns(sub, wid)
    now = now_iso()
    new_eid = new_id("event")

    src_evt    = get_item(f"WED#{wid}", f"EVT#{eid}")
    src_layout = get_item(f"WED#{wid}", f"EVT#{eid}#LAYOUT")
    if not src_evt:
        raise KkbError(Code.NOT_FOUND)

    new_evt = {**src_evt, "PK": f"WED#{wid}", "SK": f"EVT#{new_eid}",
               "id": new_eid, "currentPlanId": None,
               "label": body.get("label", src_evt.get("label", "") + " (copy)"),
               "version": 1, "createdAt": now, "updatedAt": now}
    items = [new_evt]
    if src_layout:
        items.append({**src_layout, "PK": f"WED#{wid}",
                      "SK": f"EVT#{new_eid}#LAYOUT",
                      "version": 1, "createdAt": now, "updatedAt": now})

    # Copy RSVPs if requested
    if body.get("copyRsvps", False):
        rsvp_items, _ = query(f"WED#{wid}", sk_begins=f"EVT#{eid}#RSVP#")
        for r in rsvp_items:
            gid = r["SK"].split("#")[-1]
            items.append({**r, "SK": f"EVT#{new_eid}#RSVP#{gid}"})

    batch_write(items)
    out = {k: v for k, v in new_evt.items() if k not in ("PK", "SK")}
    return Response(201, {"event": out})
