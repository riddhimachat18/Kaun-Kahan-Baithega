"""Greedy max-clique for apart_overload detection (spec section 8.2)."""
from __future__ import annotations


def greedy_max_clique(adj: dict[str, set[str]]) -> list[str]:
    """
    Find a large clique in the graph greedily.
    adj: { nodeId: set(neighbours) }
    Not guaranteed minimal, but fast and sufficient for the apart_overload check.
    """
    if not adj:
        return []

    # Sort by degree descending to seed from the most-connected node
    nodes = sorted(adj, key=lambda n: len(adj.get(n, set())), reverse=True)
    best: list[str] = []

    for start in nodes[:min(len(nodes), 20)]:  # try top-20 seeds
        clique = [start]
        candidates = set(adj.get(start, set()))
        for node in sorted(candidates, key=lambda n: len(adj.get(n, set())), reverse=True):
            if all(node in adj.get(c, set()) for c in clique):
                clique.append(node)
                candidates &= adj.get(node, set())
        if len(clique) > len(best):
            best = clique

    return best


def build_apart_graph(hard_apart_rules: list[dict]) -> dict[str, set[str]]:
    """Build adjacency dict from hard apart rules."""
    adj: dict[str, set[str]] = {}
    for rule in hard_apart_rules:
        if rule.get("type") != "apart" or rule.get("strength") != "hard":
            continue
        subjects = rule.get("subjects", [])
        gids = [s["id"] for s in subjects if s.get("kind") == "guest"]
        for i, a in enumerate(gids):
            for b in gids[i + 1:]:
                adj.setdefault(a, set()).add(b)
                adj.setdefault(b, set()).add(a)
    return adj
