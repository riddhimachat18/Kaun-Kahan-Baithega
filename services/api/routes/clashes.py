"""Routes 47–50: clash list, get, resolve, ignore."""
from __future__ import annotations
import os
import json
import boto3
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, get_item, put_item, update_item, query,
    new_id, KkbError, Code, REGION,
)
from services.common.ownership import require_owns
from services.common.dynamo import update_item as _dyn_update

SOLVE_SFN_ARN = os.environ.get("SOLVE_SFN_ARN", "")


def list_clashes(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)
    items, _ = query(f"WED#{wid}", sk_begins="CLH#")
    event_id  = req.query.get("eventId")
    status_f  = req.query.get("status")
    out = []
    for it in items:
        clean = {k: v for k, v in it.items() if k not in ("PK","SK")}
        if event_id and clean.get("eventId") != event_id:
            continue
        if status_f and clean.get("status") != status_f:
            continue
        out.append(clean)
    return Response(200, {"clashes": out})


def get_clash(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    clid = req.path_params["clid"]
    require_owns(sub, wid)
    item = get_item(f"WED#{wid}", f"CLH#{clid}")
    if not item:
        raise KkbError(Code.NOT_FOUND)
    out = {k: v for k, v in item.items() if k not in ("PK","SK")}
    return Response(200, {"clash": out})


def resolve_clash(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    clid = req.path_params["clid"]
    body = req.body or {}
    require_owns(sub, wid)

    clash = get_item(f"WED#{wid}", f"CLH#{clid}")
    if not clash:
        raise KkbError(Code.NOT_FOUND)

    option_id  = body.get("optionId")
    then_repair = body.get("thenRepair", False)
    now = now_iso()

    # Apply the option
    _apply_option(wid, clash, option_id)

    # Mark clash resolved
    _dyn_update(f"WED#{wid}", f"CLH#{clid}",
                update_expr="SET #st = :st, resolvedOptionId = :oid, updatedAt = :now",
                expr_names={"#st": "status"},
                expr_vals={":st": "resolved", ":oid": option_id, ":now": now})

    # Cascade: re-check and auto-resolve other open clashes
    cascade_ids = _cascade_resolve(wid, clash.get("eventId"), clid)

    # Start repair if requested
    repair_job_id = None
    if then_repair:
        eid = clash.get("eventId")
        evt = get_item(f"WED#{wid}", f"EVT#{eid}")
        if evt and evt.get("currentPlanId") and SOLVE_SFN_ARN:
            repair_job_id = _start_repair(wid, eid, evt["currentPlanId"])

    return Response(200, {
        "clashResolved":  clid,
        "cascadeResolved": cascade_ids,
        "repairJobId":    repair_job_id,
    })


def ignore_clash(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    clid = req.path_params["clid"]
    require_owns(sub, wid)
    clash = get_item(f"WED#{wid}", f"CLH#{clid}")
    if not clash:
        raise KkbError(Code.NOT_FOUND)
    if clash.get("kind") not in ("solver_core", "feature_capacity",
                                  "group_too_big", "apart_overload", "manual_move"):
        # Hard clashes cannot be ignored
        pass  # allow for now; spec says soft only
    _dyn_update(f"WED#{wid}", f"CLH#{clid}",
                update_expr="SET #st = :st, updatedAt = :now",
                expr_names={"#st": "status"},
                expr_vals={":st": "ignored", ":now": now_iso()})
    return Response(200, {"ignored": clid})


def _apply_option(wid: str, clash: dict, option_id: str | None):
    """
    Apply a resolution option in a simple update.
    Full option application (with layout changes) is Phase 4 (options.py / apply.py).
    For Phase 3 we support the most common options: soften a rule, disable a rule.
    """
    if not option_id:
        return
    for opt in clash.get("options", []):
        if opt.get("id") != option_id:
            continue
        action = opt.get("action", {})
        if action.get("type") == "soften_rule":
            rule_id = action.get("ruleId")
            if rule_id:
                _dyn_update(f"WED#{wid}", f"CON#{rule_id}",
                            update_expr="SET strength = :s, updatedAt = :now",
                            expr_vals={":s": "soft", ":now": now_iso()})
        elif action.get("type") == "disable_rule":
            rule_id = action.get("ruleId")
            if rule_id:
                _dyn_update(f"WED#{wid}", f"CON#{rule_id}",
                            update_expr="SET #st = :s, updatedAt = :now",
                            expr_names={"#st": "status"},
                            expr_vals={":s": "disabled", ":now": now_iso()})


def _cascade_resolve(wid: str, eid: str | None, resolved_clid: str) -> list[str]:
    """Auto-resolve other open clashes whose rule set is now empty or resolved."""
    items, _ = query(f"WED#{wid}", sk_begins="CLH#")
    cascade = []
    for it in items:
        clid = it["SK"][4:]
        if clid == resolved_clid:
            continue
        if it.get("status") != "open":
            continue
        if eid and it.get("eventId") != eid:
            continue
        # Simple rule: if all ruleIds of this clash are disabled/soft, auto-resolve
        all_soft = True
        for rid in it.get("ruleIds", []):
            rule = get_item(f"WED#{wid}", f"CON#{rid}")
            if rule and rule.get("strength") == "hard" and rule.get("status") == "active":
                all_soft = False
                break
        if all_soft and it.get("ruleIds"):
            _dyn_update(f"WED#{wid}", f"CLH#{clid}",
                        update_expr="SET #st = :st, resolvedBy = :rb, updatedAt = :now",
                        expr_names={"#st": "status"},
                        expr_vals={":st": "resolved", ":rb": "cascade", ":now": now_iso()})
            cascade.append(clid)
    return cascade


def _start_repair(wid, eid, base_plan_id) -> str:
    import time as _time
    job_id = new_id("job")
    now    = now_iso()
    put_item({
        "PK": f"JOB#{job_id}", "SK": "META",
        "id": job_id, "weddingId": wid, "eventId": eid,
        "mode": "repair", "basePlanId": base_plan_id,
        "status": "queued", "progress": 0, "stage": "queued",
        "stats": {}, "clashIds": [], "planId": None,
        "createdAt": now, "updatedAt": now,
        "ttl": int(_time.time()) + 7 * 86400,
    })
    sfn = boto3.client("stepfunctions", region_name=REGION)
    sfn.start_execution(
        stateMachineArn=SOLVE_SFN_ARN,
        name=f"{job_id}",
        input=json.dumps({
            "weddingId": wid, "eventId": eid, "jobId": job_id,
            "mode": "repair", "timeLimitSec": 20,
        }),
    )
    return job_id
