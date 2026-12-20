"""Tests for server-side guest defaults (spec section 4.3 route 16, R3.8)."""
import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).parents[3]))


def _apply_defaults(guest: dict) -> tuple[dict, list[str]]:
    """
    Minimal replica of the guest-defaults logic that kkb-api will apply.
    Returns (enriched_guest, default_rule_types_created).
    """
    from services.common.ids import new_id
    g = dict(guest)
    rules_created = []

    needs = dict(g.get("needs", {}))

    # elder: set warmSeat and quietSeat unless client already sent them
    if g.get("ageGroup") == "elder":
        if "warmSeat" not in needs:
            needs["warmSeat"] = True
        if "quietSeat" not in needs:
            needs["quietSeat"] = True

    # child: add soft kids_with_family rule
    if g.get("ageGroup") == "child":
        rules_created.append("kids_with_family")

    # avatar auto-pick if missing
    if "avatar" not in g:
        gender = g.get("gender", "f")
        age = g.get("ageGroup", "adult")
        female = {"elder": "dadi", "adult": "mummy", "young": "ladki", "child": "munni"}
        male   = {"elder": "dada", "adult": "papa",  "young": "ladka", "child": "munna"}
        g["avatar"] = female[age] if gender in ("f", "x") else male[age]

    g["needs"] = needs
    return g, rules_created


def test_elder_gets_warm_and_quiet():
    guest = {"ageGroup": "elder", "name": "Nani"}
    g, rules = _apply_defaults(guest)
    assert g["needs"]["warmSeat"] is True
    assert g["needs"]["quietSeat"] is True
    assert "kids_with_family" not in rules


def test_elder_does_not_override_explicit_needs():
    guest = {"ageGroup": "elder", "name": "Sporty Nana",
             "needs": {"warmSeat": False, "quietSeat": False}}
    g, _ = _apply_defaults(guest)
    assert g["needs"]["warmSeat"] is False
    assert g["needs"]["quietSeat"] is False


def test_child_gets_kids_with_family_rule():
    guest = {"ageGroup": "child", "name": "Munna"}
    _, rules = _apply_defaults(guest)
    assert "kids_with_family" in rules


def test_adult_gets_no_implicit_rules():
    guest = {"ageGroup": "adult", "name": "Papa"}
    g, rules = _apply_defaults(guest)
    assert rules == []
    assert g["needs"].get("warmSeat") is None


def test_avatar_autopick_elder_female():
    g, _ = _apply_defaults({"ageGroup": "elder", "gender": "f", "name": "Nani"})
    assert g["avatar"] == "dadi"


def test_avatar_autopick_elder_male():
    g, _ = _apply_defaults({"ageGroup": "elder", "gender": "m", "name": "Dada"})
    assert g["avatar"] == "dada"


def test_avatar_autopick_x_uses_female():
    g, _ = _apply_defaults({"ageGroup": "adult", "gender": "x", "name": "Alex"})
    assert g["avatar"] == "mummy"


def test_avatar_autopick_child_male():
    g, _ = _apply_defaults({"ageGroup": "child", "gender": "m", "name": "Chotu"})
    assert g["avatar"] == "munna"


def test_explicit_avatar_not_overridden():
    g, _ = _apply_defaults({"ageGroup": "elder", "gender": "f",
                             "name": "Nani", "avatar": "mummy"})
    assert g["avatar"] == "mummy"
