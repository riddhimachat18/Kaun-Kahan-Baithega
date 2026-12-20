"""
Lightweight path+method router for the kkb-api Lambda.
No frameworks — just a list of (method, template, handler) tuples.
"""
from __future__ import annotations
import re
from typing import Callable, Any

# Compiled once at cold-start
_PARAM_RE = re.compile(r"\{(\w+)\}")


class Request:
    __slots__ = ("method", "path", "path_params", "query", "headers", "body", "claims", "request_id")

    def __init__(self, method, path, path_params, query, headers, body, claims, request_id):
        self.method       = method
        self.path         = path
        self.path_params  = path_params  # dict[str, str]
        self.query        = query        # dict[str, str]
        self.headers      = headers      # dict[str, str] (lower-cased keys)
        self.body         = body         # parsed JSON dict or None
        self.claims       = claims       # Cognito JWT claims dict
        self.request_id   = request_id


class Response:
    __slots__ = ("status", "body")

    def __init__(self, status: int, body: Any):
        self.status = status
        self.body   = body


class Router:
    def __init__(self):
        self._routes: list[tuple[str, re.Pattern, list[str], Callable]] = []

    def add(self, method: str, template: str, handler: Callable) -> None:
        param_names = _PARAM_RE.findall(template)
        pattern = re.compile(
            "^" + _PARAM_RE.sub(r"([^/]+)", template) + "$"
        )
        self._routes.append((method.upper(), pattern, param_names, handler))

    def dispatch(self, req: Request) -> Response:
        from services.common.errors import KkbError, Code, error_response
        try:
            for method, pattern, param_names, handler in self._routes:
                if req.method != method:
                    continue
                m = pattern.match(req.path)
                if m:
                    req.path_params = dict(zip(param_names, m.groups()))
                    return handler(req)
            return Response(404, {"error": {"code": "NOT_FOUND",
                                            "message": "Route not found.",
                                            "messageHi": "Yeh route nahi mili.",
                                            "details": {}}})
        except KkbError as exc:
            return Response(exc.http_status, error_response(exc))
        except Exception as exc:
            import traceback, logging
            logging.error("Unhandled: %s\n%s", exc, traceback.format_exc())
            ke = KkbError(Code.INTERNAL)
            return Response(500, error_response(ke))
