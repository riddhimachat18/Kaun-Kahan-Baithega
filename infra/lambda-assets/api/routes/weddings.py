"""Routes 4–10: shaadi CRUD + snapshot."""
from __future__ import annotations
import time
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, put_item, update_item, delete_item,
    query, batch_write, version_update, idempotent_post, paginate_response,
    new_id, KkbError, Code, BUCKET, REGION,
)
from services.common.scores import compute_scores

_DEFAULT_HALL = {"widthM": 30, "heightM": 20, "shape": "rect", "indoor": True}
_DEFAULT_DOOR = {"type": "door", "x": 15.0, "y": 20.0, "label": "Main Door"}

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


def _strip_suffix(blank: str) -> str:
    for suffix in (" ki Shaadi", " Ki Shaadi"):
        if blank.endswith(suffix):
            blank = blank[: -len(suffix)]
    return blank.strip()


def _build_default_layout(wid: str, eid: str, now: str) -> dict:
    ftr_id = new_id("feature")
    door = {**_DEFAULT_DOOR, "id": ftr_id}
    return {
        "PK": f"WED#{wid}",
        "SK": f"EVT#{eid}#LAYOUT",
        "hall": _DEFAULT_HALL,
        "tables": [],
        "features": [door],
        "computedAt": now,
        "version": 1,
        "createdAt": now,
        "updatedAt": now,
    }


# ── Route 4 ─────────────────────────────────────────────────────────────────
def list_weddings(req: Request) -> Response:
    sub = get_sub(req)
    items, cursor = query(f"USER#{sub}", sk_begins="WED#")
    weddings = []
    for it in items:
        it.pop("PK"); it.pop("SK", None)
        weddings.append(it)
    return Response(200, paginate_response(weddings, cursor))


# ── Route 5 ─────────────────────────────────────────────────────────────────
def create_wedding(req: Request) -> Response:
    sub  = get_sub(req)
    body = req.body or {}
    idem_key = req.headers.get("idempotency-key")

    def _create():
        blank = _strip_suffix(body.get("blank", "").strip())
        if not blank:
            raise KkbError(Code.VALIDATION_FAILED,
                           details={"fields": [{"path": "blank", "issue": "required"}]})
        # duplicate check
        existing, _ = query(f"USER#{sub}", sk_begins="WED#")
        for ex in existing:
            if ex.get("blank", "").lower() == blank.lower():
                raise KkbError(Code.DUPLICATE)

        wid  = new_id("wedding")
        now  = now_iso()
        event_types = body.get("events", [])
        events_out  = []
        db_items    = []

        # Shaadi item
        shaadi = {
            "PK": f"WED#{wid}", "SK": "META",
            "id": wid, "blank": blank,
            "title": f"{blank} ki Shaadi",
            "date":  body.get("date"),
            "city":  body.get("city"),
            "sides": body.get("sides", {}),
            "coverAvatar": body.get("coverAvatar"),
            "ownerId": sub,
            "stats": {"guests": 0, "events": len(event_types),
                      "openClashes": 0, "seatedPct": 0},
            "version": 1, "createdAt": now, "updatedAt": now,
        }
        db_items.append(shaadi)

        # Membership item
        db_items.append({
            "PK": f"USER#{sub}", "SK": f"WED#{wid}",
            "id": wid, "blank": blank,
            "title": shaadi["title"],
            "date":  body.get("date"),
            "stats": shaadi["stats"],
        })

        # Events + layouts
        for order, etype in enumerate(event_types):
            eid = new_id("event")
            label, label_hi = _EVENT_LABELS.get(etype, (etype.capitalize(), etype))
            evt = {
                "PK": f"WED#{wid}", "SK": f"EVT#{eid}",
                "id": eid, "type": etype,
                "label": label, "labelHi": label_hi,
                "order": order, "currentPlanId": None,
                "stats": {"invited": 0, "attending": 0, "seated": 0, "openClashes": 0},
                "version": 1, "createdAt": now, "updatedAt": now,
            }
            db_items.append(evt)
            db_items.append(_build_default_layout(wid, eid, now))
            events_out.append({k: v for k, v in evt.items() if k not in ("PK", "SK")})

        batch_write(db_items)
        shaadi_out = {k: v for k, v in shaadi.items() if k not in ("PK", "SK")}
        return 201, {"wedding": shaadi_out, "events": events_out}

    status, body_out = idempotent_post(idem_key, _create)
    return Response(status, body_out)


# ── Route 6 ─────────────────────────────────────────────────────────────────
def get_wedding(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)
    item = get_item(f"WED#{wid}", "META")
    if not item:
        raise KkbError(Code.NOT_FOUND)
    # Also fetch events
    evt_items, _ = query(f"WED#{wid}", sk_begins="EVT#")
    events = [
        {k: v for k, v in e.items() if k not in ("PK", "SK")}
        for e in evt_items
        if "#LAYOUT" not in e["SK"] and "#RSVP" not in e["SK"]
           and "#PLAN" not in e["SK"]
    ]
    item_out = {k: v for k, v in item.items() if k not in ("PK", "SK")}
    return Response(200, {"wedding": item_out, "events": events})


# ── Route 7 ─────────────────────────────────────────────────────────────────
def patch_wedding(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)
    allowed = {k: body[k] for k in ("blank", "date", "city", "sides", "coverAvatar")
               if k in body}
    if "blank" in allowed:
        allowed["blank"] = _strip_suffix(allowed["blank"])
        allowed["title"] = f"{allowed['blank']} ki Shaadi"
    updated = version_update(f"WED#{wid}", "META", body, allowed)
    # Sync membership item title if blank changed
    if "title" in allowed:
        try:
            update_item(f"USER#{sub}", f"WED#{wid}",
                        update_expr="SET title = :t, blank = :b",
                        expr_vals={":t": allowed["title"], ":b": allowed.get("blank", "")})
        except Exception:
            pass
    out = {k: v for k, v in updated.items() if k not in ("PK", "SK")}
    return Response(200, {"wedding": out})


# ── Route 8 ─────────────────────────────────────────────────────────────────
def delete_wedding(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)
    now = now_iso()
    ttl = int(time.time()) + 7 * 86400
    update_item(f"WED#{wid}", "META",
                update_expr="SET deletedAt = :d, #ttl = :ttl",
                expr_names={"#ttl": "ttl"},
                expr_vals={":d": now, ":ttl": ttl})
    delete_item(f"USER#{sub}", f"WED#{wid}")
    return Response(200, {"deleted": True})


# ── Route 9 ─────────────────────────────────────────────────────────────────
def duplicate_wedding(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)
    # Load everything
    all_items, _ = query(f"WED#{wid}")
    new_wid  = new_id("wedding")
    now      = now_iso()
    id_map   = {wid: new_wid}

    new_blank = _strip_suffix(body.get("blank", "Copy").strip())
    new_items = []
    guest_count = 0

    for item in all_items:
        sk = item["SK"]
        if sk == "META":
            new_meta = {**item, "PK": f"WED#{new_wid}", "SK": "META",
                        "id": new_wid, "blank": new_blank,
                        "title": f"{new_blank} ki Shaadi",
                        "ownerId": sub, "version": 1,
                        "createdAt": now, "updatedAt": now,
                        "stats": {"guests": 0, "events": 0, "openClashes": 0, "seatedPct": 0}}
            new_items.append(new_meta)
        elif sk.startswith("EVT#") and "#" not in sk[4:]:
            eid = sk[4:]
            new_eid = new_id("event")
            id_map[eid] = new_eid
            new_items.append({**item, "PK": f"WED#{new_wid}",
                               "SK": f"EVT#{new_eid}", "id": new_eid,
                               "currentPlanId": None, "version": 1,
                               "createdAt": now, "updatedAt": now})
        elif "#LAYOUT" in sk:
            eid = sk.split("#")[1][4:]
            new_eid = id_map.get(eid, eid)
            layout_item = {**item, "PK": f"WED#{new_wid}",
                           "SK": f"EVT#{new_eid}#LAYOUT",
                           "version": 1, "createdAt": now, "updatedAt": now}
            new_items.append(layout_item)
        elif sk.startswith("GST#"):
            gid = sk[4:]
            new_gid = new_id("guest")
            id_map[gid] = new_gid
            new_items.append({**item, "PK": f"WED#{new_wid}",
                               "SK": f"GST#{new_gid}", "id": new_gid,
                               "version": 1, "createdAt": now, "updatedAt": now})
            guest_count += 1
        elif sk.startswith("FAM#"):
            fid = sk[4:]
            new_fid = new_id("family")
            id_map[fid] = new_fid
            new_items.append({**item, "PK": f"WED#{new_wid}",
                               "SK": f"FAM#{new_fid}", "id": new_fid,
                               "version": 1, "createdAt": now, "updatedAt": now})
        elif sk.startswith("CON#"):
            cid = sk[4:]
            new_cid = new_id("rule")
            new_items.append({**item, "PK": f"WED#{new_wid}",
                               "SK": f"CON#{new_cid}", "id": new_cid,
                               "version": 1, "createdAt": now, "updatedAt": now})
        # Plans, clashes, gossip are NOT copied

    # Add membership
    new_items.append({"PK": f"USER#{sub}", "SK": f"WED#{new_wid}",
                      "id": new_wid, "blank": new_blank,
                      "title": f"{new_blank} ki Shaadi"})
    batch_write(new_items)
    return Response(201, {"weddingId": new_wid,
                          "title": f"{new_blank} ki Shaadi",
                          "copied": {"guests": guest_count}})


# ── Route 10 ────────────────────────────────────────────────────────────────
def get_snapshot(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)

    all_items, _ = query(f"WED#{wid}")

    wedding, events, guests_list, families_list = None, [], [], []
    rules_list, layouts, rsvps, current_plans, open_clashes = [], {}, {}, {}, []

    for item in all_items:
        sk = item["SK"]
        clean = {k: v for k, v in item.items() if k not in ("PK", "SK")}

        if sk == "META":
            wedding = clean
        elif sk.startswith("EVT#") and "#" not in sk[4:]:
            events.append(clean)
        elif "#LAYOUT" in sk:
            eid = sk.split("#")[1][4:]
            layouts[f"evt_{eid}"] = clean
        elif "#RSVP#" in sk:
            parts   = sk.split("#")
            eid_key = f"evt_{parts[1][4:]}"
            gid     = parts[3]
            rsvps.setdefault(eid_key, {})[gid] = item.get("status", "pending")
        elif "#PLAN#" in sk:
            pass  # skip plan bodies; current_plans loaded below
        elif sk.startswith("GST#"):
            guests_list.append(clean)
        elif sk.startswith("FAM#"):
            families_list.append(clean)
        elif sk.startswith("CON#"):
            rules_list.append(clean)
        elif sk.startswith("CLH#"):
            if clean.get("status") == "open":
                open_clashes.append(clean)

    # Load current plans for each event
    for evt in events:
        cpid = evt.get("currentPlanId")
        eid  = evt["id"]
        if cpid:
            plan = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{cpid}")
            if plan:
                current_plans[eid] = {k: v for k, v in plan.items()
                                      if k not in ("PK", "SK")}

    return Response(200, {
        "wedding":      wedding,
        "events":       events,
        "guests":       guests_list,
        "families":     families_list,
        "rules":        rules_list,
        "rsvps":        rsvps,
        "layouts":      layouts,
        "currentPlans": current_plans,
        "openClashes":  open_clashes,
        "serverTime":   now_iso(),
    })


def require_owns(sub, wid):
    from services.common.ownership import require_owns as _ro
    return _ro(sub, wid)
