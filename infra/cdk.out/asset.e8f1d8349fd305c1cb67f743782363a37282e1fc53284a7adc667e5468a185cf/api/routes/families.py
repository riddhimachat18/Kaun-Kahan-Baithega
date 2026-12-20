"""Routes 21–22: family CRUD."""
from services.api.router import Request, Response
from services.api.routes._base import (
    get_sub, now_iso, delete_item, query, batch_write,
    version_update, paginate_response, new_id, KkbError, Code,
)
from services.common.ownership import require_owns


def list_families(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    require_owns(sub, wid)
    items, cursor = query(f"WED#{wid}", sk_begins="FAM#")
    out = [{k: v for k, v in it.items() if k not in ("PK","SK")} for it in items]
    return Response(200, paginate_response(out, cursor))


def create_family(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    body = req.body or {}
    require_owns(sub, wid)
    now = now_iso()
    fid = new_id("family")
    item = {
        "PK": f"WED#{wid}", "SK": f"FAM#{fid}",
        "id": fid,
        "name":         body.get("name", ""),
        "side":         body.get("side", "ladkiwale"),
        "headGuestId":  body.get("headGuestId"),
        "keepTogether": body.get("keepTogether", "prefer"),
        "version": 1, "createdAt": now, "updatedAt": now,
    }
    batch_write([item])
    out = {k: v for k, v in item.items() if k not in ("PK","SK")}
    return Response(201, {"family": out})


def patch_family(req: Request) -> Response:
    sub  = get_sub(req)
    wid  = req.path_params["wid"]
    fid  = req.path_params["fid"]
    body = req.body or {}
    require_owns(sub, wid)
    allowed = {k: body[k] for k in ("name","side","headGuestId","keepTogether") if k in body}
    updated = version_update(f"WED#{wid}", f"FAM#{fid}", body, allowed)
    out = {k: v for k, v in updated.items() if k not in ("PK","SK")}
    return Response(200, {"family": out})


def delete_family(req: Request) -> Response:
    sub = get_sub(req)
    wid = req.path_params["wid"]
    fid = req.path_params["fid"]
    require_owns(sub, wid)
    delete_item(f"WED#{wid}", f"FAM#{fid}")
    return Response(200, {"deleted": True})
