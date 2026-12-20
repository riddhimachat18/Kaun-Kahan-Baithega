"""Route 53: GET /tracks — reads static tracks.json."""
from __future__ import annotations
import json
import os
from pathlib import Path
from services.api.router import Request, Response

_TRACKS_PATHS = [
    Path(__file__).parents[3] / "apps" / "web" / "public" / "tracks" / "tracks.json",
]

def get_tracks(req: Request) -> Response:
    for p in _TRACKS_PATHS:
        if p.exists():
            data = json.loads(p.read_text(encoding="utf-8"))
            return Response(200, data)
    # Fallback: empty list so the route still works
    return Response(200, {"tracks": []})
