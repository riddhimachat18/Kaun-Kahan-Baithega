"""
Load seed/riya-ki-shaadi.json into the deployed DynamoDB kkb-main table.
Idempotent: a second run overwrites without duplicating.

Usage:
  python seed/load-seed.py [--table kkb-main] [--region ap-south-1] [--profile kkb-winterhacks]
"""
from __future__ import annotations
import json
import sys
import argparse
from pathlib import Path

HERE = Path(__file__).parent


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument("--table",   default="kkb-main")
    p.add_argument("--region",  default="ap-south-1")
    p.add_argument("--profile", default=None)
    return p.parse_args()


def build_dynamo_items(seed: dict) -> list[dict]:
    """Convert the seed snapshot shape into DynamoDB PK/SK items."""
    items: list[dict] = []
    wid = seed["wedding"]["id"]
    sub = seed["wedding"].get("ownerId", "seed-demo-user")

    # Wedding META
    items.append({**seed["wedding"], "PK": f"WED#{wid}", "SK": "META"})

    # Membership item (for dashboard query)
    items.append({
        "PK": f"USER#{sub}", "SK": f"WED#{wid}",
        "id": wid,
        "blank": seed["wedding"]["blank"],
        "title": seed["wedding"]["title"],
        "date":  seed["wedding"].get("date"),
        "stats": seed["wedding"].get("stats", {}),
    })

    # Events
    for evt in seed.get("events", []):
        eid = evt["id"]
        items.append({**evt, "PK": f"WED#{wid}", "SK": f"EVT#{eid}"})

    # Layouts (keyed by eventId in the seed)
    for eid_key, layout in seed.get("layouts", {}).items():
        eid = eid_key  # already "evt_…" format
        items.append({**layout, "PK": f"WED#{wid}", "SK": f"EVT#{eid}#LAYOUT"})

    # Guests
    for guest in seed.get("guests", []):
        gid = guest["id"]
        items.append({**guest, "PK": f"WED#{wid}", "SK": f"GST#{gid}"})

    # Families
    for family in seed.get("families", []):
        fid = family["id"]
        items.append({**family, "PK": f"WED#{wid}", "SK": f"FAM#{fid}"})

    # Rules
    for rule in seed.get("rules", []):
        cid = rule["id"]
        items.append({**rule, "PK": f"WED#{wid}", "SK": f"CON#{cid}"})

    # RSVPs (seed stores as { eventId: { guestId: status } })
    for eid_key, guest_map in seed.get("rsvps", {}).items():
        eid = eid_key
        for gid, status in guest_map.items():
            items.append({
                "PK": f"WED#{wid}", "SK": f"EVT#{eid}#RSVP#{gid}",
                "guestId": gid, "eventId": eid, "status": status,
                "lateAdd": False,
            })

    # Plans (seed stores as { eventId: plan })
    for eid_key, plan in seed.get("currentPlans", {}).items():
        eid  = eid_key
        pid  = plan.get("id", f"pln_seed_{eid}")
        items.append({**plan, "PK": f"WED#{wid}", "SK": f"EVT#{eid}#PLAN#{pid}"})

    # Open clashes
    for clash in seed.get("openClashes", []):
        clid = clash["id"]
        items.append({**clash, "PK": f"WED#{wid}", "SK": f"CLH#{clid}"})

    return items


def _decimal_safe(obj):
    """Recursively convert float to Decimal for DynamoDB."""
    from decimal import Decimal
    if isinstance(obj, dict):
        return {k: _decimal_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_decimal_safe(v) for v in obj]
    if isinstance(obj, float):
        return Decimal(str(obj))
    return obj


def main():
    args = parse_args()

    import boto3
    session_kwargs: dict = {"region_name": args.region}
    if args.profile:
        session_kwargs["profile_name"] = args.profile
    session  = boto3.Session(**session_kwargs)
    resource = session.resource("dynamodb")
    table    = resource.Table(args.table)

    seed_path = HERE / "riya-ki-shaadi.json"
    seed = json.loads(seed_path.read_text(encoding="utf-8"))

    items = build_dynamo_items(seed)
    items = [_decimal_safe(item) for item in items]

    print(f"Writing {len(items)} items for '{seed['wedding']['title']}' …")
    with table.batch_writer() as batch:
        for item in items:
            batch.put_item(Item=item)

    print(f"Done. Wrote {len(items)} items to '{args.table}' in {args.region}.")


if __name__ == "__main__":
    main()
