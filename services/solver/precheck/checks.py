"""
Five static clash checks (spec section 8.2).
run_checks(context) -> list[clash_dict]
"""
from __future__ import annotations
import json
from pathlib import Path
from typing import Any

from .union_find import UnionFind
from .domains    import compute_allowed
from .graph      import build_apart_graph, greedy_max_clique

_HERE   = Path(__file__).parent
_CONST_PATHS = [
    _HERE.parent.parent / "common" / "constants.json",
    _HERE.parent.parent.parent / "packages" / "contract" / "constants.json",
]
def _load_constants():
    for p in _CONST_PATHS:
        if p.exists():
            return json.loads(p.read_text(encoding="utf-8"))
    raise FileNotFoundError("constants.json not found")

CONST = _load_constants()


def run_checks(context: dict[str, Any]) -> list[dict]:
    """
    context keys: guests, tables, features, rules, options
    Returns a list of clash dicts (may be empty).
    """
    guests   = context["guests"]
    tables   = context["tables"]
    features = context["features"]
    rules    = context["rules"]

    clashes: list[dict] = []

    # ── 1. Capacity ───────────────────────────────────────────────────────────
    total_seats = sum(t.get("capacity", 0) for t in tables)
    if len(guests) > total_seats:
        clashes.append(_make_clash(
            kind="capacity",
            rule_ids=[],
            guest_ids=[g["id"] for g in guests],
            headline=f"Mehmaan {len(guests)}, kursiyan {total_seats}. Ek table aur?",
            headline_en=f"{len(guests)} guests, {total_seats} seats. Need another table?",
        ))
        return clashes  # other checks meaningless

    # ── 2. Together components ────────────────────────────────────────────────
    uf = UnionFind([g["id"] for g in guests])
    hard_together = [r for r in rules
                     if r.get("type") == "together" and r.get("strength") == "hard"]
    for r in hard_together:
        gids = _rule_guest_ids(r)
        for i in range(1, len(gids)):
            uf.union(gids[0], gids[i])

    hard_apart = [r for r in rules
                  if r.get("type") == "apart" and r.get("strength") == "hard"]

    for component in uf.components():
        if len(component) < 2:
            continue
        comp_set = set(component)

        # Contradiction check
        for r in hard_apart:
            pair = _rule_guest_ids(r)
            if len(pair) >= 2 and pair[0] in comp_set and pair[1] in comp_set:
                # Find together chain linking the pair
                chain_ids = [r2["id"] for r2 in hard_together
                             if any(g in comp_set for g in _rule_guest_ids(r2))]
                clashes.append(_make_clash(
                    kind="contradiction",
                    rule_ids=[r["id"]] + chain_ids,
                    guest_ids=list(comp_set),
                    headline="Saath bhi, door bhi? Faisla karo!",
                    headline_en="Same guests must be together AND apart — contradiction!",
                ))

        # Group too big
        allowed_per = [compute_allowed({"id": gid}, tables, rules, features, CONST)
                       for gid in component]
        allowed_union = set.union(*[set(a) for a in allowed_per]) if allowed_per else set()
        max_cap = max(
            (t.get("capacity", 0) for t in tables if t["id"] in allowed_union),
            default=0,
        )
        if len(component) > max_cap:
            together_ids = [r["id"] for r in hard_together
                            if any(g in comp_set for g in _rule_guest_ids(r))]
            clashes.append(_make_clash(
                kind="group_too_big",
                rule_ids=together_ids,
                guest_ids=list(comp_set),
                headline=(f"Group ke {len(component)} log, "
                          f"sabse badi table {max_cap} ki!"),
                headline_en=(f"Group of {len(component)} but largest table "
                             f"seats {max_cap}."),
            ))

    # ── 3. Domains ────────────────────────────────────────────────────────────
    for guest in guests:
        allowed = compute_allowed(guest, tables, rules, features, CONST)
        if not allowed:
            hard_domain_rules = [
                r for r in rules
                if r.get("strength") == "hard"
                and guest["id"] in _rule_guest_ids(r)
                and r.get("type") in ("accessible_seat", "near_feature",
                                      "away_from_feature", "fixed_table", "not_table")
            ]
            clashes.append(_make_clash(
                kind="no_allowed_table",
                rule_ids=[r["id"] for r in hard_domain_rules],
                guest_ids=[guest["id"]],
                headline=f"{guest.get('name','?')} ke liye koi bhi table theek nahi!",
                headline_en=f"No table satisfies all hard rules for {guest.get('name','?')}.",
            ))

    # ── 4. Feature capacity (Hall's condition) ────────────────────────────────
    for feature_need in _feature_need_groups(guests, rules, tables, CONST):
        needy_guests = feature_need["guests"]
        qualifying_seats = feature_need["seats"]
        if len(needy_guests) > qualifying_seats:
            clashes.append(_make_clash(
                kind="feature_capacity",
                rule_ids=feature_need["rule_ids"],
                guest_ids=needy_guests,
                headline=(f"{feature_need['label']} ke paas sirf "
                          f"{qualifying_seats} kursiyan, par "
                          f"{len(needy_guests)} log!"),
                headline_en=(f"Only {qualifying_seats} seats qualify for "
                             f"{feature_need['label']}, but {len(needy_guests)} "
                             f"guests need it."),
            ))

    # ── 5. Apart overload ─────────────────────────────────────────────────────
    adj    = build_apart_graph(hard_apart)
    clique = greedy_max_clique(adj)
    if len(clique) > len(tables):
        apart_ids = [
            r["id"] for r in hard_apart
            if all(gid in clique for gid in _rule_guest_ids(r)[:2])
        ]
        clashes.append(_make_clash(
            kind="apart_overload",
            rule_ids=apart_ids,
            guest_ids=clique,
            headline=(f"{len(clique)} log ek doosre se door, "
                      f"par tables sirf {len(tables)}!"),
            headline_en=(f"{len(clique)} mutual apart rules but only "
                         f"{len(tables)} tables."),
        ))

    return clashes


# ── Helpers ──────────────────────────────────────────────────────────────────

def _rule_guest_ids(rule: dict) -> list[str]:
    return [s["id"] for s in rule.get("subjects", [])
            if s.get("kind") == "guest" and "id" in s]


def _make_clash(*, kind, rule_ids, guest_ids, headline, headline_en) -> dict:
    return {
        "kind":        kind,
        "ruleIds":     rule_ids,
        "guestIds":    guest_ids,
        "headline":    headline,
        "headlineEn":  headline_en,
        "explanation": "",
        "options":     [],
        "status":      "open",
        "detectedBy":  "precheck",
    }


def _feature_need_groups(guests, rules, tables, const):
    """
    For each feature need type (warm, quiet, accessible, near_exit),
    compute how many guests need it and how many seats qualify.
    Returns list of { guests, seats, rule_ids, label }.
    """
    warm_t  = const["scoreThresholds"]["warmWarmth"]
    quiet_t = const["scoreThresholds"]["quietNoise"]
    exit_m  = const["scoreThresholds"]["nearExitM"]

    gid_set = {g["id"] for g in guests}

    def qualifying_seat_count(pred):
        return sum(t.get("capacity", 0) for t in tables if pred(t))

    groups = []

    # Warm-seat
    warm_rule_ids = [r["id"] for r in rules
                     if r.get("type") in ("near_feature",)
                     and r.get("strength") == "hard"
                     and (r.get("target") or {}).get("featureType") in ("heater", "bonfire")]
    warm_guest_ids = list({gid for r in rules
                           if r["id"] in warm_rule_ids
                           for gid in _rule_guest_ids(r)
                           if gid in gid_set})
    if warm_guest_ids:
        seats = qualifying_seat_count(lambda t: t.get("warmth", 0) >= warm_t)
        groups.append({"guests": warm_guest_ids, "seats": seats,
                       "rule_ids": warm_rule_ids, "label": "heater/warm"})

    # Accessible
    acc_rule_ids = [r["id"] for r in rules
                   if r.get("type") == "accessible_seat"
                   and r.get("strength") == "hard"]
    acc_guest_ids = list({gid for r in rules
                          if r["id"] in acc_rule_ids
                          for gid in _rule_guest_ids(r)
                          if gid in gid_set})
    # Also from wheelchair need
    for g in guests:
        if g.get("needs", {}).get("wheelchair") and g["id"] not in acc_guest_ids:
            acc_guest_ids.append(g["id"])
    if acc_guest_ids:
        seats = qualifying_seat_count(lambda t: t.get("accessible", False))
        groups.append({"guests": acc_guest_ids, "seats": seats,
                       "rule_ids": acc_rule_ids, "label": "accessible"})

    # Quiet
    quiet_rule_ids = [r["id"] for r in rules
                      if r.get("type") == "away_from_feature"
                      and r.get("strength") == "hard"
                      and (r.get("target") or {}).get("featureType") in ("dj_speaker", "stage")]
    quiet_guest_ids = list({gid for r in rules
                            if r["id"] in quiet_rule_ids
                            for gid in _rule_guest_ids(r)
                            if gid in gid_set})
    if quiet_guest_ids:
        seats = qualifying_seat_count(lambda t: t.get("noise", 100) <= quiet_t)
        groups.append({"guests": quiet_guest_ids, "seats": seats,
                       "rule_ids": quiet_rule_ids, "label": "quiet/away-from-DJ"})

    return groups
