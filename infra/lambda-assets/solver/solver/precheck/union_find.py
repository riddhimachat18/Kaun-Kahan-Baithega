"""Union-Find (Disjoint Set Union) for together-group detection."""
from __future__ import annotations


class UnionFind:
    def __init__(self, members: list[str]):
        self._parent: dict[str, str] = {m: m for m in members}
        self._rank:   dict[str, int] = {m: 0 for m in members}

    def find(self, x: str) -> str:
        if self._parent.setdefault(x, x) != x:
            self._parent[x] = self.find(self._parent[x])  # path compression
        return self._parent[x]

    def union(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra == rb:
            return
        # union by rank
        if self._rank[ra] < self._rank.get(rb, 0):
            ra, rb = rb, ra
        self._parent[rb] = ra
        if self._rank.get(ra, 0) == self._rank.get(rb, 0):
            self._rank[ra] = self._rank.get(ra, 0) + 1

    def components(self) -> list[list[str]]:
        """Return all connected components as lists of member IDs."""
        groups: dict[str, list[str]] = {}
        for m in self._parent:
            root = self.find(m)
            groups.setdefault(root, []).append(m)
        return list(groups.values())

    def same_component(self, a: str, b: str) -> bool:
        return self.find(a) == self.find(b)
