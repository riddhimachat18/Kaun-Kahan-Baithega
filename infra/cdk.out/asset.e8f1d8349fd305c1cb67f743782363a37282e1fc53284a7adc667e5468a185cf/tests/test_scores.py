"""
Unit tests for warmth/noise/distanceToExit computation (spec section 6.1).
Numbers are pinned against the seed Sangeet layout from seed/riya-ki-shaadi.json.
"""
import json
import sys
from pathlib import Path

# Make services/ importable
sys.path.insert(0, str(Path(__file__).parents[3]))

from services.common.scores import compute_scores, table_flags

# ---------------------------------------------------------------------------
# Fixtures from seed/riya-ki-shaadi.json Sangeet layout
# ---------------------------------------------------------------------------
SEED_PATH = Path(__file__).parents[3] / "seed" / "riya-ki-shaadi.json"
_seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))
_sangeet_layout = _seed["layouts"]["evt_01JF9ASANGEET00000000"]
HALL     = _sangeet_layout["hall"]
FEATURES = _sangeet_layout["features"]
TABLES   = [dict(t) for t in _sangeet_layout["tables"]]  # fresh copies


def test_gulab_warmth_matches_seed():
    """Gulab table must have warmth >= 70 (spec 6.1 and seed assertion)."""
    result = compute_scores(HALL, [dict(t) for t in TABLES], FEATURES)
    gulab = next(t for t in result if t["label"] == "Gulab")
    assert gulab["warmth"] >= 70, f"Expected warmth >= 70, got {gulab['warmth']}"


def test_gulab_warmth_matches_seed_exact():
    """Gulab warmth must equal the seed-recorded value of 79."""
    result = compute_scores(HALL, [dict(t) for t in TABLES], FEATURES)
    gulab = next(t for t in result if t["label"] == "Gulab")
    assert gulab["warmth"] == 79, f"Expected 79, got {gulab['warmth']}"


def test_all_tables_have_scores():
    """Every table in the layout gets warmth, noise, distanceToExit."""
    result = compute_scores(HALL, [dict(t) for t in TABLES], FEATURES)
    for t in result:
        assert "warmth" in t and 0 <= t["warmth"] <= 100
        assert "noise"  in t and 0 <= t["noise"]  <= 100
        assert "distanceToExit" in t and t["distanceToExit"] is not None


def test_noise_base_without_speakers():
    """A table far from all features should have noise close to 10 (the base)."""
    hall = {"indoor": True}
    tables = [{"id": "t1", "x": 50.0, "y": 50.0}]
    features = []  # no features
    result = compute_scores(hall, tables, features)
    assert result[0]["noise"] == 10


def test_indoor_vs_outdoor_base():
    """Indoor base warmth is 50; outdoor is 30."""
    tables = [{"id": "t1", "x": 50.0, "y": 50.0}]
    r_indoor  = compute_scores({"indoor": True},  [dict(tables[0])], [])
    r_outdoor = compute_scores({"indoor": False}, [dict(tables[0])], [])
    assert r_indoor[0]["warmth"]  == 50
    assert r_outdoor[0]["warmth"] == 30


def test_clamp_max():
    """Scores must not exceed 100."""
    hall = {"indoor": True}
    tables = [{"id": "t1", "x": 0.0, "y": 0.0}]
    # Many bonfires right on top of the table → warmth would exceed 100 without clamp
    features = [{"type": "bonfire", "x": 0.1, "y": 0.1} for _ in range(20)]
    result = compute_scores(hall, tables, features)
    assert result[0]["warmth"] == 100


def test_clamp_min():
    """Scores must not go below 0."""
    hall = {"indoor": False}
    tables = [{"id": "t1", "x": 0.0, "y": 0.0}]
    features = [{"type": "door",     "x": 0.1, "y": 0.1},
                {"type": "open_side","x": 0.2, "y": 0.2},
                {"type": "ac_vent", "x": 0.1, "y": 0.1}]
    result = compute_scores(hall, tables, features)
    assert result[0]["warmth"] >= 0


def test_distance_to_exit_uses_nearest():
    """distanceToExit is the distance to the nearer of two doors."""
    hall = {"indoor": True}
    tables = [{"id": "t1", "x": 0.0, "y": 0.0}]
    features = [
        {"type": "door", "x": 3.0, "y": 4.0},  # d = 5.0
        {"type": "door", "x": 0.0, "y": 2.0},  # d = 2.0
    ]
    result = compute_scores(hall, tables, features)
    assert result[0]["distanceToExit"] == 2.0


def test_no_exit_gives_none():
    """distanceToExit is None when there are no doors or ramps."""
    hall = {"indoor": True}
    tables = [{"id": "t1", "x": 5.0, "y": 5.0}]
    result = compute_scores(hall, tables, [{"type": "stage", "x": 1.0, "y": 1.0}])
    assert result[0]["distanceToExit"] is None


def test_table_flags_warm():
    """table_flags returns 'warm' when warmth >= 70."""
    flags = table_flags({"warmth": 70, "noise": 50, "accessible": False})
    assert "warm" in flags
    flags2 = table_flags({"warmth": 69, "noise": 50, "accessible": False})
    assert "warm" not in flags2


def test_table_flags_quiet():
    flags = table_flags({"warmth": 50, "noise": 35, "accessible": False})
    assert "quiet" in flags
    flags2 = table_flags({"warmth": 50, "noise": 36, "accessible": False})
    assert "quiet" not in flags2


def test_table_flags_accessible():
    flags = table_flags({"warmth": 50, "noise": 50, "accessible": True})
    assert "accessible" in flags


def test_full_sangeet_layout_scores_match_seed():
    """All 10 Sangeet tables must reproduce their seed-recorded warmth values."""
    seed_map = {t["id"]: t for t in _sangeet_layout["tables"]}
    result = compute_scores(HALL, [dict(t) for t in TABLES], FEATURES)
    for t in result:
        expected_w = seed_map[t["id"]]["warmth"]
        expected_n = seed_map[t["id"]]["noise"]
        assert t["warmth"] == expected_w, \
            f"Table {t['label']}: warmth {t['warmth']} != seed {expected_w}"
        assert t["noise"] == expected_n, \
            f"Table {t['label']}: noise {t['noise']} != seed {expected_n}"
