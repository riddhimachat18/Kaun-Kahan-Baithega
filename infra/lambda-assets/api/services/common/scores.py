"""
Warmth / noise / distanceToExit computation (spec section 6.1).
Numerically identical to packages/contract/mocks/scores.ts and seed/generate-seed.mjs.
constants.json is loaded once at cold-start.
"""
from __future__ import annotations
import json
import math
from pathlib import Path
from typing import Any

# ---------------------------------------------------------------------------
# Load constants.json — bundled alongside this module in the Lambda zip
# ---------------------------------------------------------------------------
_HERE = Path(__file__).parent

def _load_constants() -> dict:
    # Try the services/common/ directory first, then walk up to find packages/contract/
    candidates = [
        _HERE / "constants.json",
        _HERE.parent.parent / "packages" / "contract" / "constants.json",
    ]
    for p in candidates:
        if p.exists():
            return json.loads(p.read_text(encoding="utf-8"))
    raise FileNotFoundError(
        "constants.json not found. Expected at services/common/constants.json "
        "or packages/contract/constants.json"
    )

CONST = _load_constants()
_FEATURES       = CONST["features"]          # { "heater": { group, strength, reachM }, ... }
_EXIT_FEATURES  = set(CONST["exitFeatures"]) # { "door", "ramp" }
_BASE_INDOOR    = CONST["warmth"]["baseIndoor"]
_BASE_OUTDOOR   = CONST["warmth"]["baseOutdoor"]
_NOISE_BASE     = CONST["noiseBase"]
_THRESHOLDS     = CONST["scoreThresholds"]


def compute_scores(
    hall: dict[str, Any],
    tables: list[dict[str, Any]],
    features: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Mutates each table dict in-place, adding warmth, noise, distanceToExit.
    Returns the same list for convenience.

    hall:     { "indoor": bool, ... }
    tables:   [ { "id", "x", "y", ... }, ... ]
    features: [ { "type", "x", "y", "radiusM"?, ... }, ... ]
    """
    base  = _BASE_INDOOR if hall.get("indoor", True) else _BASE_OUTDOOR
    exits = [f for f in features if f["type"] in _EXIT_FEATURES]

    for t in tables:
        warmth = float(base)
        noise  = float(_NOISE_BASE)

        for f in features:
            cfg = _FEATURES.get(f["type"])
            if cfg is None:
                continue  # unscored feature (ramp, washroom, mandap)

            d = max(math.hypot(t["x"] - f["x"], t["y"] - f["y"]), 0.01)
            # optional radiusM override scales the strength proportionally
            strength = cfg["strength"]
            if f.get("radiusM"):
                strength = cfg["strength"] * (f["radiusM"] / cfg["reachM"])
            decay = math.exp(-d / cfg["reachM"])

            if cfg["group"] == "warm":
                warmth += strength * decay
            elif cfg["group"] == "cold":
                warmth -= strength * decay
            elif cfg["group"] == "loud":
                noise  += strength * decay

        t["warmth"] = int(max(0, min(100, round(warmth))))
        t["noise"]  = int(max(0, min(100, round(noise))))

        if exits:
            dist = min(math.hypot(t["x"] - e["x"], t["y"] - e["y"]) for e in exits)
            t["distanceToExit"] = round(dist, 1)
        else:
            t["distanceToExit"] = None

    return tables


def table_flags(t: dict[str, Any]) -> list[str]:
    """Return ['warm', 'quiet', 'accessible', 'near_exit'] flags that apply."""
    flags = []
    if t.get("warmth", 0) >= _THRESHOLDS["warmWarmth"]:
        flags.append("warm")
    if t.get("noise", 100) <= _THRESHOLDS["quietNoise"]:
        flags.append("quiet")
    if t.get("accessible"):
        flags.append("accessible")
    d = t.get("distanceToExit")
    if d is not None and d <= _THRESHOLDS["nearExitM"]:
        flags.append("near_exit")
    return flags
