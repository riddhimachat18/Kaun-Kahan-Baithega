"""Routes 2–3: GET/PUT /me/ui-state"""
from services.api.router import Request, Response
from services.api.routes._base import get_sub, now_iso, get_item, put_item, version_update, now_iso


def get_ui_state(req: Request) -> Response:
    sub  = get_sub(req)
    item = get_item(f"USER#{sub}", "UISTATE")
    if not item:
        default = {
            "lastRoute": None, "lastWeddingId": None,
            "lastEventIdByWedding": {}, "jukebox": None,
            "dismissedTips": [], "activeJobs": [],
            "prefs": {"sound": True, "reducedMotion": False, "lang": "hinglish"},
            "updatedAt": now_iso(), "version": 0,
        }
        return Response(200, {"uiState": default})
    item.pop("PK", None); item.pop("SK", None)
    return Response(200, {"uiState": item})


def put_ui_state(req: Request) -> Response:
    sub  = get_sub(req)
    body = req.body or {}
    existing = get_item(f"USER#{sub}", "UISTATE")
    if not existing:
        # first save
        item = {**body, "PK": f"USER#{sub}", "SK": "UISTATE",
                "version": 1, "updatedAt": now_iso()}
        put_item(item)
        item.pop("PK"); item.pop("SK")
        return Response(200, {"uiState": item})
    fields = {k: v for k, v in body.items()
              if k not in ("version", "PK", "SK", "updatedAt")}
    updated = version_update(f"USER#{sub}", "UISTATE", body, fields)
    updated.pop("PK", None); updated.pop("SK", None)
    return Response(200, {"uiState": updated})
