"""Tests for union-find, domain pruning, greedy clique, and all 5 clash checks."""
import sys
from pathlib import Path
import pytest

sys.path.insert(0, str(Path(__file__).parents[3]))

from services.solver.precheck.union_find import UnionFind
from services.solver.precheck.graph      import build_apart_graph, greedy_max_clique
from services.solver.precheck.checks     import run_checks

# ── UnionFind ─────────────────────────────────────────────────────────────────

def test_union_find_basic():
    uf = UnionFind(["a", "b", "c", "d"])
    uf.union("a", "b")
    uf.union("c", "d")
    assert uf.same_component("a", "b")
    assert uf.same_component("c", "d")
    assert not uf.same_component("a", "c")


def test_union_find_components():
    uf = UnionFind(["a", "b", "c", "d"])
    uf.union("a", "b")
    uf.union("b", "c")
    comps = uf.components()
    sizes = sorted(len(c) for c in comps)
    assert sizes == [1, 3]


def test_union_find_all_separate():
    uf = UnionFind(["x", "y", "z"])
    comps = uf.components()
    assert len(comps) == 3


# ── Max clique ────────────────────────────────────────────────────────────────

def test_clique_triangle():
    adj = {"a": {"b", "c"}, "b": {"a", "c"}, "c": {"a", "b"}}
    clique = greedy_max_clique(adj)
    assert len(clique) >= 3


def test_clique_empty():
    assert greedy_max_clique({}) == []


def test_apart_graph_builder():
    rules = [{
        "type": "apart", "strength": "hard",
        "subjects": [{"kind": "guest", "id": "g1"}, {"kind": "guest", "id": "g2"}],
    }]
    adj = build_apart_graph(rules)
    assert "g2" in adj["g1"]
    assert "g1" in adj["g2"]


# ── Clash checks ──────────────────────────────────────────────────────────────

def _tables(n=3, cap=4, accessible=False, warmth=50, noise=50):
    return [{"id": f"tbl_{i}", "capacity": cap, "x": float(i * 5),
              "y": 5.0, "warmth": warmth, "noise": noise,
              "accessible": accessible} for i in range(n)]

def _guests(n=5):
    return [{"id": f"gst_{i}", "name": f"Guest {i}"} for i in range(n)]

def _context(guests=None, tables=None, rules=None, features=None):
    return {
        "guests":   guests   or _guests(3),
        "tables":   tables   or _tables(2, cap=5),
        "rules":    rules    or [],
        "features": features or [],
    }


def test_no_clashes_simple():
    ctx = _context(_guests(3), _tables(2, cap=5))
    assert run_checks(ctx) == []


def test_capacity_clash():
    ctx = _context(_guests(11), _tables(2, cap=5))
    clashes = run_checks(ctx)
    assert any(c["kind"] == "capacity" for c in clashes)


def test_contradiction_clash():
    guests = [{"id": "g1"}, {"id": "g2"}]
    tables = _tables(3, cap=2)
    rules = [
        {"id": "r1", "type": "together", "strength": "hard",
         "subjects": [{"kind":"guest","id":"g1"}, {"kind":"guest","id":"g2"}]},
        {"id": "r2", "type": "apart",    "strength": "hard",
         "subjects": [{"kind":"guest","id":"g1"}, {"kind":"guest","id":"g2"}]},
    ]
    clashes = run_checks(_context(guests, tables, rules))
    assert any(c["kind"] == "contradiction" for c in clashes)


def test_group_too_big():
    guests = [{"id": f"g{i}"} for i in range(6)]
    tables = _tables(3, cap=3)  # max cap = 3, group = 6
    rules = [{"id": "r1", "type": "together", "strength": "hard",
              "subjects": [{"kind":"guest","id":g["id"]} for g in guests]}]
    clashes = run_checks(_context(guests, tables, rules))
    assert any(c["kind"] == "group_too_big" for c in clashes)


def test_no_allowed_table():
    guests = [{"id": "g1", "name": "Sick Guest"}]
    tables = [{"id": "tbl_1", "capacity": 5, "x": 20.0, "y": 20.0,
                "warmth": 10, "noise": 80, "accessible": False}]
    # Hard near_feature rule but heater is 50m away → no qualifying table
    rules = [{"id": "r1", "type": "near_feature", "strength": "hard",
              "maxDistM": 3,
              "subjects": [{"kind": "guest", "id": "g1"}],
              "target": {"featureType": "heater"}}]
    features = [{"type": "heater", "id": "f1", "x": 0.0, "y": 0.0}]
    clashes = run_checks(_context(guests, tables, rules, features))
    assert any(c["kind"] == "no_allowed_table" for c in clashes)


def test_apart_overload():
    # 4 guests all mutually apart but only 3 tables
    guests = [{"id": f"g{i}"} for i in range(4)]
    tables = _tables(3, cap=2)
    rules = []
    for i in range(4):
        for j in range(i + 1, 4):
            rules.append({
                "id": f"r{i}{j}", "type": "apart", "strength": "hard",
                "subjects": [{"kind":"guest","id":f"g{i}"},
                              {"kind":"guest","id":f"g{j}"}],
            })
    clashes = run_checks(_context(guests, tables, rules))
    assert any(c["kind"] == "apart_overload" for c in clashes)


def test_feature_capacity_warm():
    # 5 guests need warm seats, only 1 warm table with 2 seats
    guests = [{"id": f"g{i}", "name": f"G{i}"} for i in range(5)]
    tables = [
        {"id": "tbl_warm", "capacity": 2, "x": 1.0, "y": 1.0,
          "warmth": 85, "noise": 30, "accessible": False},
        {"id": "tbl_cold", "capacity": 10, "x": 20.0, "y": 20.0,
          "warmth": 20, "noise": 30, "accessible": False},
    ]
    features = [{"type": "heater", "id": "f1", "x": 1.5, "y": 1.5}]
    rules = [{"id": f"r{i}", "type": "near_feature", "strength": "hard",
              "subjects": [{"kind":"guest","id":f"g{i}"}],
              "target": {"featureType": "heater"}}
             for i in range(5)]
    clashes = run_checks(_context(guests, tables, rules, features))
    assert any(c["kind"] == "feature_capacity" for c in clashes)
