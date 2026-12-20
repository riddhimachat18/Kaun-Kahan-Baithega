"""Shared helpers used across route modules."""
from __future__ import annotations
import json
import time
import os
import boto3
from datetime import datetime, timezone

from services.common.dynamo import (
    get_item, put_item, update_item, delete_item, query,
    batch_write, transact_write, ConditionalCheckFailed,
)
from services.common.ownership import require_owns
from services.common.errors import KkbError, Code, error_response
from services.common.ids import new_id
from services.api.router import Request, Response

TABLE   = os.environ.get("TABLE_NAME", "kkb-main")
BUCKET  = os.environ.get("MEDIA_BUCKET", "kkb-media-local")
REGION  = os.environ.get("AWS_REGION", "ap-south-1")


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_sub(req: Request) -> str:
    sub = req.claims.get("sub") or req.claims.get("cognito:username")
    if not sub:
        raise KkbError(Code.UNAUTHENTICATED)
    return sub


def version_update(pk, sk, body: dict, update_fields: dict, extra_expr: str = "") -> dict:
    """
    Apply an optimistic-lock update. body must have 'version'.
    Returns the updated item.
    """
    if "version" not in body:
        raise KkbError(Code.VALIDATION_FAILED, details={"fields": [
            {"path": "version", "issue": "required for update"}]})
    expected = body["version"]
    set_parts = ["#ver = :newver", "updatedAt = :now"]
    names  = {"#ver": "version"}
    values = {":expected": expected, ":newver": expected + 1, ":now": now_iso()}
    for k, v in update_fields.items():
        safe = k.replace(".", "_")
        set_parts.append(f"#{safe} = :{safe}")
        names[f"#{safe}"] = k
        values[f":{safe}"] = v
    update_expr = "SET " + ", ".join(set_parts)
    if extra_expr:
        update_expr += " " + extra_expr
    try:
        return update_item(pk, sk,
                           update_expr=update_expr,
                           condition_expr="#ver = :expected",
                           expr_names=names,
                           expr_vals=values)
    except ConditionalCheckFailed:
        current = get_item(pk, sk)
        raise KkbError(Code.VERSION_CONFLICT, details={"current": current})


def idempotent_post(key: str | None, fn):
    if not key:
        return fn()
    stored = get_item(f"IDEM#{key}", "META")
    if stored:
        return stored["responseStatus"], json.loads(stored["responseBody"])
    status, body = fn()
    put_item({
        "PK": f"IDEM#{key}",
        "SK": "META",
        "responseStatus": status,
        "responseBody": json.dumps(body, default=str),
        "ttl": int(time.time()) + 86400,
    })
    return status, body


def paginate_response(items: list, next_cursor) -> dict:
    return {"items": items, "nextCursor": next_cursor}
