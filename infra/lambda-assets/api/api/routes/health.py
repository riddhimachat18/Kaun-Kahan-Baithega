from services.api.router import Request, Response
from services.api.routes._base import now_iso


def get_health(req: Request) -> Response:
    return Response(200, {"status": "ok", "time": now_iso()})
