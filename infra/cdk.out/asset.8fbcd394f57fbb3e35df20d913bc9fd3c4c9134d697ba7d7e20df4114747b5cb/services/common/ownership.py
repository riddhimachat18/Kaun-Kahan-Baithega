"""Ownership check: every route with {wid} calls require_owns() first (spec 4.1)."""
from __future__ import annotations
from .dynamo import get_item
from .errors import KkbError, Code


def require_owns(sub: str, wid: str, resource=None) -> dict:
    """
    Check that USER#<sub> has a WED#<wid> membership item.
    Returns the membership item on success.
    Raises KkbError(NOT_FOUND) on failure — 404, never 403, so IDs don't leak.
    """
    item = get_item(f"USER#{sub}", f"WED#{wid}", resource=resource)
    if not item:
        raise KkbError(Code.NOT_FOUND)
    return item
