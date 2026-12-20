"""Routes 15–20: guest CRUD, CSV import."""
from __future__ import annotations
import csv, io, os
import boto3
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, put_item, update_item, delete_item,
    query, batch_write, version_update, idempotent_post,
    paginate_response, new_id, KkbError, Code, BUCKET, REGION,
)
from services.common.ownership import require_owns

_FEMALE_AVATAR = {"elder": "dadi", "adult": "mummy", "young": "ladki", "child": "munni"}
_MALE_AVATAR   = {"elder": "dada", "adult": "papa",  "young": "ladka", "child": "munna"}


def _apply_defaults(g: dict, wid: str) -> tuple[dict, list[dict]]:
    """Fill in server-side defaults; return (enriched guest, [new default rules])."""
    needs = dict(g.get("needs", {}))
    rules = []
    age   = g.get("ageGroup", "adult")

    if age == "elder":
        if "warmSeat"  not in needs: needs["warmSeat"]  = True
        if "quietSeat" not in needs: needs["quietSeat"] = True

    if age == "child":
        now = now_iso()
        rule_id = new_id("rule")
        rules.append({
            "PK": f"WED#{wid}", "SK": f"CON#{rule_id}",
            "id": rule_id, "type": "kids_with_family",
            "strength": "soft", "weight": 70,
            "subjects": [{"kind": "guest", "id": g["id"]}],
            "scope": {"allEvents": True},
            "source": {"kind": "default"},
            "status": "active",
            "reasonText": "Bachche apni family ke saath baithenge",
            "reasonTextEn": "Children sit with their family",
            "version": 1, "createdAt": now, "updatedAt": now,
        })

    if "avatar" not in g:
        gender = g.get("gender", "f")
        g["avatar"] = _FEMALE_AVATAR[age] if gender in ("f", "x") else _MALE_AVATAR[age]

    g["needs"] = needs
    return g, rules


# Route 15
def list_guests(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)
    items, cursor = query(f"WED#{wid}", sk_begins="GST#")
    out = [{k: v for k, v in it.items() if k not in ("PK", "SK")} for it in items]
    return Response(200, paginate_response(out, cursor))


# Route 16
def create_guests(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    idem_key = req.headers.get("idempotency-key")
    require_owns(sub, wid)

    guest_inputs = body.get("guests", [])
    if len(guest_inputs) > 200:
        raise KkbError(Code.TOO_LARGE,
                       message="Max 200 guests per call.",
                       message_hi="Ek baar mein 200 se zyada guests nahi.")

    def _create():
        now      = now_iso()
        db_items = []
        guests_out = []
        rule_ids_created = []

        for g in guest_inputs:
            gid  = new_id("guest")
            rsvp_data = g.pop("rsvp", {})
            g    = {**g, "id": gid, "PK": f"WED#{wid}", "SK": f"GST#{gid}",
                    "version": 1, "createdAt": now, "updatedAt": now}
            g, default_rules = _apply_defaults(g, wid)
            db_items.append(g)
            for r in default_rules:
                db_items.append(r)
                rule_ids_created.append(r["id"])
            # RSVP items
            for eid, status in rsvp_data.items():
                db_items.append({
                    "PK": f"WED#{wid}", "SK": f"EVT#{eid}#RSVP#{gid}",
                    "guestId": gid, "eventId": eid, "status": status,
                    "respondedAt": now, "lateAdd": False,
                })
            guests_out.append({k: v for k, v in g.items() if k not in ("PK", "SK")})

        batch_write(db_items)
        return 201, {"guests": guests_out, "defaultRulesCreated": rule_ids_created}

    status, out = idempotent_post(idem_key, _create)
    return Response(status, out)


# Route 17
def import_url(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)
    s3     = boto3.client("s3", region_name=REGION)
    key    = f"voice/imports/{wid}/{new_id('guest')}.csv"
    url    = s3.generate_presigned_url(
        "put_object",
        Params={"Bucket": BUCKET, "Key": key,
                "ContentType": body.get("contentType", "text/csv")},
        ExpiresIn=300,
    )
    return Response(200, {"uploadUrl": url, "s3Key": key})


# Route 18
def import_csv(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)
    s3_key = body.get("s3Key", "")
    commit = body.get("commit", False)

    s3  = boto3.client("s3", region_name=REGION)
    obj = s3.get_object(Bucket=BUCKET, Key=s3_key)
    raw = obj["Body"].read().decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(raw))
    rows   = list(reader)
    columns_detected = reader.fieldnames or []

    preview = []
    parsed_guests = []
    for i, row in enumerate(rows):
        name = row.get("name", "").strip()
        if not name:
            preview.append({"row": i + 1, "guest": None, "errors": ["name required"]})
            continue
        g = {
            "name":     name,
            "aliases":  [a.strip() for a in row.get("aliases", "").split(";") if a.strip()],
            "side":     row.get("side", "ladkiwale").strip(),
            "ageGroup": row.get("age_group", "adult").strip(),
            "gender":   row.get("gender", "f").strip(),
            "needs":    {"wheelchair": row.get("wheelchair", "").lower() == "yes"},
            "phone":    row.get("phone", "").strip() or None,
        }
        preview.append({"row": i + 1, "guest": g, "errors": []})
        parsed_guests.append(g)

    if not commit:
        return Response(200, {"preview": preview, "columnsDetected": columns_detected})

    # Commit: batch create
    mapping = body.get("mapping", {})
    # re-use create_guests logic
    now      = now_iso()
    db_items = []
    guests_out = []
    for g in parsed_guests:
        gid = new_id("guest")
        g   = {**g, "id": gid, "PK": f"WED#{wid}", "SK": f"GST#{gid}",
               "version": 1, "createdAt": now, "updatedAt": now}
        g, default_rules = _apply_defaults(g, wid)
        db_items.append(g)
        db_items.extend(default_rules)
        guests_out.append({k: v for k, v in g.items() if k not in ("PK", "SK")})
    batch_write(db_items)
    return Response(201, {"guests": guests_out, "count": len(guests_out)})


# Route 19
def patch_guest(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    gid  = req.path_params["gid"]
    body = req.body or {}
    require_owns(sub, wid)
    allowed_keys = ("name", "aliases", "relation", "side", "familyId", "avatar",
                    "ageGroup", "gender", "needs", "diet", "phone", "notes")
    allowed = {k: body[k] for k in allowed_keys if k in body}
    updated = version_update(f"WED#{wid}", f"GST#{gid}", body, allowed)
    out = {k: v for k, v in updated.items() if k not in ("PK", "SK")}
    return Response(200, {"guest": out})


# Route 20
def delete_guest(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    gid = req.path_params["gid"]
    require_owns(sub, wid)
    delete_item(f"WED#{wid}", f"GST#{gid}")
    # Remove all RSVP items for this guest
    rsvp_items, _ = query(f"WED#{wid}", sk_begins="EVT#")
    for it in rsvp_items:
        if it["SK"].endswith(f"#RSVP#{gid}"):
            delete_item(it["PK"], it["SK"])
    return Response(200, {"deleted": True})
