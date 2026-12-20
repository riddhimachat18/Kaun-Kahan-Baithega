"""Domain pruning — compute allowed tables for each guest (spec section 6.4)."""
from __future__ import annotations
import math
from typing import Any


def _dist(x1, y1, x2, y2) -> float:
    return math.hypot(x1 - x2, y1 - y2)


def compute_allowed(
    guest: dict[str, Any],
    tables: list[dict[str, Any]],
    rules:  list[dict[str, Any]],
    features: list[dict[str, Any]],
    constants: dict[str, Any],
) -> list[str]:
    """
    Return list of table IDs that satisfy every HARD domain rule for this guest.
    Hard domain rules: accessible_seat, near_feature, away_from_feature,
                       fixed_table, not_table.
    """
    near_exit_m = constants["scoreThresholds"]["nearExitM"]

    # Build feature-distance map for each table
    tbl_feature_dist: dict[str, dict[str, float]] = {}
    for t in tables:
        fd: dict[str, float] = {}
        for f in features:
            ftype = f["type"]
            d = _dist(t["x"], t["y"], f["x"], f["y"])
            if ftype not in fd or d < fd[ftype]:
                fd[ftype] = d
        # distanceToExit
        exit_dists = [_dist(t["x"], t["y"], f["x"], f["y"])
                      for f in features if f["type"] in ("door", "ramp")]
        fd["_exit"] = min(exit_dists) if exit_dists else float("inf")
        tbl_feature_dist[t["id"]] = fd

    allowed = set(t["id"] for t in tables)
    gid = guest["id"]

    for rule in rules:
        if rule.get("strength") != "hard":
            continue
        rtype    = rule.get("type")
        subjects = rule.get("subjects", [])
        guest_ids = {s["id"] for s in subjects if s.get("kind") == "guest"}
        if gid not in guest_ids:
            continue

        target  = rule.get("target") or {}
        cfg_f   = constants.get("features", {})

        if rtype == "accessible_seat":
            allowed &= {t["id"] for t in tables if t.get("accessible")}

        elif rtype == "fixed_table":
            tid = target.get("tableId")
            if tid:
                allowed &= {tid}

        elif rtype == "not_table":
            tid = target.get("tableId")
            if tid:
                allowed.discard(tid)

        elif rtype == "near_feature":
            ftype    = target.get("featureType")
            max_dist = rule.get("maxDistM",
                                constants["ruleDefaults"]["nearFeatureMaxDistM"])
            # Warm-seat shorthand: warmth >= threshold qualifies
            warm_threshold = constants["scoreThresholds"]["warmWarmth"]
            qualifying = set()
            for t in tables:
                fd = tbl_feature_dist[t["id"]]
                if ftype in ("heater", "bonfire"):
                    # either physically close or already warm
                    if (fd.get(ftype, float("inf")) <= max_dist
                            or t.get("warmth", 0) >= warm_threshold):
                        qualifying.add(t["id"])
                else:
                    if fd.get(ftype, float("inf")) <= max_dist:
                        qualifying.add(t["id"])
            allowed &= qualifying

        elif rtype == "away_from_feature":
            ftype    = target.get("featureType")
            min_dist = rule.get("minDistM",
                                constants["ruleDefaults"]["awayFromFeatureMinDistM"])
            quiet_threshold = constants["scoreThresholds"]["quietNoise"]
            qualifying = set()
            for t in tables:
                fd = tbl_feature_dist[t["id"]]
                if ftype in ("dj_speaker", "stage"):
                    # either physically far or already quiet
                    if (fd.get(ftype, float("inf")) >= min_dist
                            or t.get("noise", 100) <= quiet_threshold):
                        qualifying.add(t["id"])
                else:
                    if fd.get(ftype, float("inf")) >= min_dist:
                        qualifying.add(t["id"])
            allowed &= qualifying

    return list(allowed)
