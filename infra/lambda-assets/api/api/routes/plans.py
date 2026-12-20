"""Routes 38, 40–46: solve start, plan CRUD, manual moves, notify, lock, diff."""
from __future__ import annotations
import json
import os
import time
import boto3
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, put_item, update_item, query,
    batch_write, version_update, new_id, KkbError, Code, REGION,
)
from services.common.ownership import require_owns
from services.common.dynamo import ConditionalCheckFailed

SOLVE_SFN_ARN = os.environ.get("SOLVE_SFN_ARN", "")


# Route 38
def start_solve(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    body = req.body or {}
    require_owns(sub, wid)

    # Rate limit: max 3 running jobs per user
    # (simple check: count non-terminal JOB items for this user via a scan approach)
    # For Phase 3 we skip the full scan and just create; Phase 4 solver will enforce.

    now    = now_iso()
    job_id = new_id("job")
    mode   = body.get("mode", "fresh")
    opts   = body.get("options", {})

    job_item = {
        "PK": f"JOB#{job_id}", "SK": "META",
        "id": job_id, "weddingId": wid, "eventId": eid,
        "mode": mode,
        "basePlanId": body.get("basePlanId"),
        "timeLimitSec": body.get("timeLimitSec", 20),
        "options": opts,
        "status": "queued", "progress": 0, "stage": "queued",
        "stats": {}, "clashIds": [], "planId": None,
        "createdAt": now, "updatedAt": now,
        "ttl": int(time.time()) + 7 * 86400,
    }
    put_item(job_item)

    if SOLVE_SFN_ARN:
        sfn = boto3.client("stepfunctions", region_name=REGION)
        sfn.start_execution(
            stateMachineArn=SOLVE_SFN_ARN,
            name=f"{job_id}",
            input=json.dumps({
                "weddingId": wid, "eventId": eid, "jobId": job_id,
                "mode": mode, "timeLimitSec": job_item["timeLimitSec"],
            }),
        )

    return Response(202, {"job": {"id": job_id, "status": "queued", "progress": 0}})


# Route 40
def list_plans(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    require_owns(sub, wid)
    items, cursor = query(f"WED#{wid}", sk_begins=f"EVT#{eid}#PLAN#")
    out = []
    for it in items:
        clean = {k: v for k, v in it.items() if k not in ("PK","SK")}
        # Summary only: drop full assignments to keep payload small
        clean.pop("assignments", None)
        out.append(clean)
    return Response(200, {"plans": out, "nextCursor": cursor})


# Route 41
def get_plan(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    pid = req.path_params["pid"]
    require_owns(sub, wid)

    if pid == "current":
        evt = get_item(f"WED#{wid}", f"EVT#{eid}")
        if not evt or not evt.get("currentPlanId"):
            raise KkbError(Code.NOT_FOUND)
        pid = evt["currentPlanId"]

    plan = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}")
    if not plan:
        raise KkbError(Code.NOT_FOUND)

    out = {k: v for k, v in plan.items() if k not in ("PK","SK")}

    # Build tablesView for fast rendering
    layout = get_item(f"WED#{wid}", f"EVT#{eid}#LAYOUT")
    if layout:
        tables_view = _build_tables_view(out.get("assignments",{}), layout["tables"])
        out["tablesView"] = tables_view

    return Response(200, {"plan": out})


def _build_tables_view(assignments: dict, tables: list) -> list:
    tbl_map: dict[str, list] = {}
    for gid, asgn in assignments.items():
        tid = asgn.get("tableId")
        if tid:
            tbl_map.setdefault(tid, []).append(gid)
    view = []
    for t in tables:
        tid   = t["id"]
        gids  = tbl_map.get(tid, [])
        flags = []
        if t.get("warmth", 0)  >= 70: flags.append("warm")
        if t.get("noise",  100) <= 35: flags.append("quiet")
        if t.get("accessible"):        flags.append("accessible")
        view.append({
            "tableId":  tid,
            "guestIds": gids,
            "fill":     len(gids),
            "capacity": t.get("capacity", 0),
            "warmth":   t.get("warmth", 0),
            "flags":    flags,
        })
    return view


# Route 42
def apply_moves(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    pid  = req.path_params["pid"]
    body = req.body or {}
    require_owns(sub, wid)

    plan = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}")
    if not plan:
        raise KkbError(Code.NOT_FOUND)

    layout  = get_item(f"WED#{wid}", f"EVT#{eid}#LAYOUT") or {"tables": []}
    tbl_cap = {t["id"]: t.get("capacity", 10) for t in layout.get("tables", [])}
    tbl_fill: dict[str, int] = {}
    assignments = dict(plan.get("assignments") or {})
    for asgn in assignments.values():
        tid = asgn.get("tableId")
        if tid:
            tbl_fill[tid] = tbl_fill.get(tid, 0) + 1

    new_violations = []
    new_clash_ids  = []

    for move in (body.get("moves") or []):
        gid   = move["guestId"]
        to_id = move["toTableId"]
        # Check capacity
        fill  = tbl_fill.get(to_id, 0)
        cap   = tbl_cap.get(to_id, 10)
        if fill >= cap:
            raise KkbError(Code.TABLE_FULL,
                           message=f"Table {to_id} is full ({fill}/{cap}).",
                           message_hi=f"Yeh table {fill}/{cap} bhar gaya hai.")
        # Apply move
        old_tid = assignments.get(gid, {}).get("tableId")
        if old_tid:
            tbl_fill[old_tid] = max(0, tbl_fill.get(old_tid, 1) - 1)
        tbl_fill[to_id] = fill + 1
        if gid not in assignments:
            assignments[gid] = {}
        assignments[gid]["tableId"] = to_id
        assignments[gid]["seat"]    = move.get("seat")

    # Check hard rules (detect violations only, never refuse)
    rules_items, _ = query(f"WED#{wid}", sk_begins="CON#")
    hard_rules = [r for r in rules_items if r.get("strength") == "hard"]
    for r in hard_rules:
        violation = _check_rule_violation(r, assignments)
        if violation:
            # Create a manual_move clash
            clid = new_id("clash")
            clash = {
                "PK": f"WED#{wid}", "SK": f"CLH#{clid}",
                "id": clid, "eventId": eid, "status": "open",
                "kind": "manual_move",
                "ruleIds": [r["id"]],
                "guestIds": violation,
                "headline": "Niyam toot gaya! Manual move se clash hua.",
                "headlineEn": "A hard rule was broken by this manual move.",
                "explanation": "",
                "options": [],
                "detectedBy": "manual_move",
                "createdAt": now_iso(), "version": 1,
            }
            put_item(clash)
            new_clash_ids.append(clid)
            new_violations.append({
                "ruleId":   r["id"],
                "strength": "hard",
                "guestIds": violation,
                "headline": "Niyam toot gaya!",
            })

    # Save updated plan
    updated = version_update(
        f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}", body,
        {"assignments": assignments, "origin": "manual"},
    )
    out = {k: v for k, v in updated.items() if k not in ("PK","SK")}
    return Response(200, {"plan": out,
                          "newViolations": new_violations,
                          "newClashIds": new_clash_ids})


def _check_rule_violation(rule: dict, assignments: dict) -> list[str]:
    """Return list of guestIds involved in a violation, or [] if no violation."""
    rtype    = rule.get("type")
    subjects = rule.get("subjects", [])
    gids     = [s["id"] for s in subjects if s.get("kind") == "guest" and "id" in s]
    if len(gids) < 2:
        return []
    table_of = {gid: assignments.get(gid, {}).get("tableId") for gid in gids}
    if rtype == "apart":
        tables = [t for t in table_of.values() if t]
        if len(tables) != len(set(tables)):
            return gids
    elif rtype == "together":
        tables = {t for t in table_of.values() if t}
        if len(tables) > 1:
            return gids
    return []


# Route 43
def activate_plan(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    pid = req.path_params["pid"]
    require_owns(sub, wid)
    plan = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}")
    if not plan:
        raise KkbError(Code.NOT_FOUND)
    update_item(f"WED#{wid}", f"EVT#{eid}",
                update_expr="SET currentPlanId = :p, updatedAt = :now",
                expr_vals={":p": pid, ":now": now_iso()})
    return Response(200, {"activated": pid})


# Route 44
def notify_guests(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    pid  = req.path_params["pid"]
    body = req.body or {}
    require_owns(sub, wid)

    plan = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}")
    if not plan:
        raise KkbError(Code.NOT_FOUND)
    assignments = dict(plan.get("assignments") or {})
    now         = now_iso()

    target_gids = (list(assignments.keys()) if body.get("all")
                   else body.get("guestIds", []))
    for gid in target_gids:
        if gid in assignments:
            assignments[gid]["notified"]   = True
            assignments[gid]["notifiedAt"] = now

    version_update(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}",
                   {"version": plan["version"]},
                   {"assignments": assignments})
    return Response(200, {"notified": target_gids})


# Route 45
def lock_guests(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    eid  = req.path_params["eid"]
    pid  = req.path_params["pid"]
    body = req.body or {}
    require_owns(sub, wid)

    plan = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}")
    if not plan:
        raise KkbError(Code.NOT_FOUND)
    assignments = dict(plan.get("assignments") or {})
    locked_val  = body.get("locked", True)

    for gid in body.get("guestIds", []):
        if gid in assignments:
            assignments[gid]["locked"] = locked_val

    version_update(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}",
                   {"version": plan["version"]},
                   {"assignments": assignments})
    return Response(200, {"locked": locked_val, "count": len(body.get("guestIds", []))})


# Route 46
def get_diff(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    eid = req.path_params["eid"]
    pid = req.path_params["pid"]
    require_owns(sub, wid)

    plan = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{pid}")
    if not plan:
        raise KkbError(Code.NOT_FOUND)

    against_pid = req.query.get("against")
    if not against_pid:
        return Response(200, {"diff": plan.get("diff", {})})

    other = get_item(f"WED#{wid}", f"EVT#{eid}#PLAN#{against_pid}")
    if not other:
        raise KkbError(Code.NOT_FOUND)

    a1 = plan.get("assignments",  {}) or {}
    a2 = other.get("assignments", {}) or {}
    all_gids = set(a1) | set(a2)
    moved, added, removed = [], [], []

    for gid in all_gids:
        t1 = a1.get(gid, {}).get("tableId")
        t2 = a2.get(gid, {}).get("tableId")
        if t1 and not t2:
            removed.append(gid)
        elif t2 and not t1:
            added.append(gid)
        elif t1 != t2:
            moved.append({"guestId": gid, "fromTableId": t2, "toTableId": t1})

    tables_changed = len({m["fromTableId"] for m in moved} | {m["toTableId"] for m in moved})
    notified_moved = sum(1 for m in moved
                         if a1.get(m["guestId"], {}).get("notified"))

    diff = {"moved": moved, "added": added, "removed": removed,
            "tablesChanged": tables_changed, "notifiedMoved": notified_moved}
    return Response(200, {"diff": diff})
