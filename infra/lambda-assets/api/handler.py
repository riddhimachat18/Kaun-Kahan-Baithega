"""
kkb-api Lambda entry point.
Parses the API Gateway HTTP API v2 event, dispatches through the router,
formats the response.
"""
from __future__ import annotations
import json
import logging
import os
from typing import Any

logger = logging.getLogger()
logger.setLevel(os.environ.get("LOG_LEVEL", "INFO"))

# ---------------------------------------------------------------------------
# Import and wire all routes
# ---------------------------------------------------------------------------
from services.api.router import Router, Request, Response
from services.api.routes import (
    health, me, weddings, events, guests, families,
    rsvps, layout, rules, gossip, jobs, plans, clashes, exports, tracks,
)

router = Router()

# --- meta ---
router.add("GET",    "/health",                                              health.get_health)

# --- me ---
router.add("GET",    "/me/ui-state",                                         me.get_ui_state)
router.add("PUT",    "/me/ui-state",                                         me.put_ui_state)

# --- weddings ---
router.add("GET",    "/weddings",                                            weddings.list_weddings)
router.add("POST",   "/weddings",                                            weddings.create_wedding)
router.add("GET",    "/weddings/{wid}",                                      weddings.get_wedding)
router.add("PATCH",  "/weddings/{wid}",                                      weddings.patch_wedding)
router.add("DELETE", "/weddings/{wid}",                                      weddings.delete_wedding)
router.add("POST",   "/weddings/{wid}/duplicate",                            weddings.duplicate_wedding)
router.add("GET",    "/weddings/{wid}/snapshot",                             weddings.get_snapshot)

# --- events ---
router.add("POST",   "/weddings/{wid}/events",                               events.create_event)
router.add("PATCH",  "/weddings/{wid}/events/{eid}",                         events.patch_event)
router.add("DELETE", "/weddings/{wid}/events/{eid}",                         events.delete_event)
router.add("POST",   "/weddings/{wid}/events/{eid}/duplicate",               events.duplicate_event)

# --- guests ---
router.add("GET",    "/weddings/{wid}/guests",                               guests.list_guests)
router.add("POST",   "/weddings/{wid}/guests",                               guests.create_guests)
router.add("POST",   "/weddings/{wid}/guests/import-url",                    guests.import_url)
router.add("POST",   "/weddings/{wid}/guests/import",                        guests.import_csv)
router.add("PATCH",  "/weddings/{wid}/guests/{gid}",                         guests.patch_guest)
router.add("DELETE", "/weddings/{wid}/guests/{gid}",                         guests.delete_guest)

# --- families ---
router.add("GET",    "/weddings/{wid}/families",                             families.list_families)
router.add("POST",   "/weddings/{wid}/families",                             families.create_family)
router.add("PATCH",  "/weddings/{wid}/families/{fid}",                       families.patch_family)
router.add("DELETE", "/weddings/{wid}/families/{fid}",                       families.delete_family)

# --- rsvps ---
router.add("GET",    "/weddings/{wid}/events/{eid}/rsvps",                   rsvps.get_rsvps)
router.add("PUT",    "/weddings/{wid}/events/{eid}/rsvps",                   rsvps.put_rsvps)

# --- layout ---
router.add("GET",    "/weddings/{wid}/events/{eid}/layout",                  layout.get_layout)
router.add("PUT",    "/weddings/{wid}/events/{eid}/layout",                  layout.put_layout)
router.add("POST",   "/weddings/{wid}/events/{eid}/layout/preview-scores",   layout.preview_scores)

# --- rules ---
router.add("GET",    "/weddings/{wid}/rules",                                rules.list_rules)
router.add("POST",   "/weddings/{wid}/rules",                                rules.create_rule)
router.add("PATCH",  "/weddings/{wid}/rules/{cid}",                          rules.patch_rule)
router.add("DELETE", "/weddings/{wid}/rules/{cid}",                          rules.delete_rule)
router.add("POST",   "/weddings/{wid}/rules/confirm",                        rules.confirm_rules)

# --- gossip ---
router.add("POST",   "/weddings/{wid}/gossip/upload-url",                    gossip.upload_url)
router.add("POST",   "/weddings/{wid}/gossip",                               gossip.submit_gossip)
router.add("GET",    "/weddings/{wid}/gossip",                               gossip.list_gossip)
router.add("GET",    "/weddings/{wid}/gossip/{gsid}",                        gossip.get_gossip)
router.add("POST",   "/weddings/{wid}/gossip/{gsid}/resolve",                gossip.resolve_gossip)

# --- jobs ---
router.add("GET",    "/jobs/{jobId}",                                        jobs.get_job)

# --- solve ---
router.add("POST",   "/weddings/{wid}/events/{eid}/solve",                   plans.start_solve)

# --- plans ---
router.add("GET",    "/weddings/{wid}/events/{eid}/plans",                   plans.list_plans)
router.add("GET",    "/weddings/{wid}/events/{eid}/plans/{pid}",             plans.get_plan)
router.add("POST",   "/weddings/{wid}/events/{eid}/plans/{pid}/moves",       plans.apply_moves)
router.add("POST",   "/weddings/{wid}/events/{eid}/plans/{pid}/activate",    plans.activate_plan)
router.add("POST",   "/weddings/{wid}/events/{eid}/plans/{pid}/notify",      plans.notify_guests)
router.add("POST",   "/weddings/{wid}/events/{eid}/plans/{pid}/lock",        plans.lock_guests)
router.add("GET",    "/weddings/{wid}/events/{eid}/plans/{pid}/diff",        plans.get_diff)

# --- clashes ---
router.add("GET",    "/weddings/{wid}/clashes",                              clashes.list_clashes)
router.add("GET",    "/weddings/{wid}/clashes/{clid}",                       clashes.get_clash)
router.add("POST",   "/weddings/{wid}/clashes/{clid}/resolve",               clashes.resolve_clash)
router.add("POST",   "/weddings/{wid}/clashes/{clid}/ignore",                clashes.ignore_clash)

# --- exports ---
router.add("POST",   "/weddings/{wid}/events/{eid}/exports",                 exports.start_export)
router.add("GET",    "/weddings/{wid}/exports/{xid}",                        exports.get_export)

# --- tracks ---
router.add("GET",    "/tracks",                                              tracks.get_tracks)


# ---------------------------------------------------------------------------
# Lambda entry point
# ---------------------------------------------------------------------------

def lambda_handler(event: dict, context: Any) -> dict:
    req = _parse_event(event)
    logger.info(json.dumps({
        "requestId": req.request_id,
        "method":    req.method,
        "path":      req.path,
    }))
    resp = router.dispatch(req)
    return {
        "statusCode": resp.status,
        "headers":    {"Content-Type": "application/json",
                       "Access-Control-Allow-Origin": "*"},
        "body":       json.dumps(resp.body, ensure_ascii=False, default=str),
    }


def _parse_event(event: dict) -> Request:
    ctx     = event.get("requestContext", {})
    http    = ctx.get("http", {})
    auth    = ctx.get("authorizer", {}).get("jwt", {})
    claims  = auth.get("claims", {})
    method  = http.get("method", event.get("httpMethod", "GET")).upper()
    # Strip the stage prefix /v1 if API GW includes it
    raw_path = event.get("rawPath", event.get("path", "/"))
    path = raw_path.removeprefix("/v1") or "/"

    qs_raw  = event.get("queryStringParameters") or {}
    headers_raw = {k.lower(): v for k, v in (event.get("headers") or {}).items()}

    body = None
    raw_body = event.get("body")
    if raw_body:
        try:
            body = json.loads(raw_body)
        except json.JSONDecodeError:
            body = {}

    request_id = ctx.get("requestId", "local")
    return Request(method, path, {}, qs_raw, headers_raw, body, claims, request_id)
