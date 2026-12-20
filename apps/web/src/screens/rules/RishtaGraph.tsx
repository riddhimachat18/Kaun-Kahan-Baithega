/**
 * Rishta Graph (design 6.11): d3-force layout in SVG. Guest nodes are avatars grouped
 * by soft gold family halos; together edges curve in rani pink with a heart, apart edges
 * are mirchi lightning, feature rules link guests to feature icon nodes with dotted
 * lines. Hard edges are thick, soft edges thin and dashed. Hovering a node highlights
 * its edges and fades the rest to 20%.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { forceSimulation, forceLink, forceManyBody, forceCenter, type Simulation } from "d3-force";
import { Avatar } from "@/ui/Avatar";
import { useT } from "@/i18n/useT";
import { FeatureGlyph } from "@/ui/FeatureGlyph";
import { isFeatureRule, type Rule } from "@/features/rules";

type Guest = { id: string; name: string; avatar: string; side: string; familyId: string | null };
type Node = { id: string; kind: "guest" | "feature"; label: string; avatar?: string; side?: string; x: number; y: number; fx?: number | null; fy?: number | null };
type Link = { source: string; target: string; rule: Rule; kind: "together" | "apart" | "feature" };

const W = 900;
const H = 560;

export function RishtaGraph({ wid, guests, rules, onEdgeClick }: {
  wid: string;
  guests: Guest[];
  rules: Rule[];
  onEdgeClick: (rule: Rule) => void;
}) {
  const t = useT();
  const navigate = useNavigate();
  const simRef = useRef<Simulation<Node, undefined> | null>(null);
  const [, forceTick] = useState(0);
  const [hover, setHover] = useState<string | null>(null);

  const { nodes, links } = useMemo(() => {
    const relevant = rules.filter((r) => r.status !== "disabled");
    const guestIds = new Set<string>();
    for (const r of relevant) for (const s of r.subjects ?? []) if (s.kind === "guest") guestIds.add(s.id);
    const nodeList: Node[] = guests
      .filter((g) => guestIds.has(g.id))
      .map((g, i) => ({ id: g.id, kind: "guest" as const, label: g.name, avatar: g.avatar, side: g.side, familyId: g.familyId, x: 80 + (i % 9) * 90, y: 80 + Math.floor(i / 9) * 90 }));
    const byId = new Map(nodeList.map((n) => [n.id, n]));
    const linkList: Link[] = [];
    const featureNodes = new Map<string, Node>();
    for (const r of relevant) {
      const gs = (r.subjects ?? []).filter((s) => s.kind === "guest").map((s) => s.id);
      if (isFeatureRule(r)) {
        const key = `feature:${r.target?.featureType ?? r.type}`;
        if (!featureNodes.has(key)) {
          featureNodes.set(key, { id: key, kind: "feature", label: r.target?.featureType ?? r.type, x: W / 2, y: H / 2 });
        }
        for (const gid of gs) if (byId.has(gid)) linkList.push({ source: gid, target: key, rule: r, kind: "feature" });
      } else if (gs.length >= 2) {
        linkList.push({ source: gs[0], target: gs[1], rule: r, kind: r.type === "apart" ? "apart" : "together" });
      } else if ((r.subjects ?? []).some((s) => s.kind === "family")) {
        const famIds = (r.subjects ?? []).filter((s) => s.kind === "family").map((s) => s.id);
        const members = guests.filter((g) => g.familyId && famIds.includes(g.familyId)).slice(0, 2).map((g) => g.id);
        if (members.length >= 2) linkList.push({ source: members[0], target: members[1], rule: r, kind: r.type === "apart" ? "apart" : "together" });
      }
    }
    return { nodes: [...nodeList, ...featureNodes.values()], links: linkList };
  }, [guests, rules]);

  useEffect(() => {
    const sim = forceSimulation<Node>(nodes as Node[])
      .force("charge", forceManyBody().strength(-160))
      .force("center", forceCenter(W / 2, H / 2))
      .force(
        "link",
        forceLink<Node, never>(links as never[])
          .id((d) => (d as Node).id)
          .distance(120),
      );
    sim.on("tick", () => forceTick((n) => n + 1));
    simRef.current = sim;
    return () => { sim.stop(); };
  }, [nodes, links]);

  const families = useMemo(() => {
    const groups = new Map<string, Node[]>();
    for (const n of nodes) if (n.kind === "guest" && (n as Node & { familyId?: string | null }).familyId) {
      const fid = (n as Node & { familyId?: string | null }).familyId!;
      groups.set(fid, [...(groups.get(fid) ?? []), n]);
    }
    return [...groups.values()].filter((g) => g.length > 1);
  }, [nodes]);

  const pos = (id: string) => nodes.find((n) => n.id === id) ?? { x: W / 2, y: H / 2 };
  const touched = (l: Link) => !hover || l.source === hover || l.target === hover;

  const drag = (node: Node) => ({
    onPointerDown: (e: React.PointerEvent<SVGGElement>) => {
      (e.target as Element).setPointerCapture(e.pointerId);
      node.fx = node.x;
      node.fy = node.y;
    },
    onPointerMove: (e: React.PointerEvent<SVGGElement>) => {
      if (node.fx == null) return;
      const rect = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
      node.fx = e.clientX - rect.left;
      node.fy = e.clientY - rect.top;
      simRef.current?.alpha(0.3).restart();
    },
    onPointerUp: () => { node.fx = null; node.fy = null; simRef.current?.alpha(0.2).restart(); },
  });

  return (
    <div className="kkb-card relative overflow-hidden p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-[560px] w-full" role="img" aria-label={t("rules.graph.aria")}>
        {families.map((group, i) => {
          const xs = group.map((n) => n.x);
          const ys = group.map((n) => n.y);
          const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
          const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
          const r = Math.max(...xs.map((x) => Math.hypot(x - cx, 0)), ...ys.map((y) => Math.hypot(0, y - cy))) + 34;
          return <circle key={i} cx={cx} cy={cy} r={r} fill="var(--kkb-gold-300)" opacity={0.08} />;
        })}

        {links.map((l, i) => {
          const a = pos(l.source);
          const b = pos(l.target);
          const mid = { x: (a.x + b.x) / 2 + (l.kind === "together" ? -24 : 24), y: (a.y + b.y) / 2 };
          const hard = l.rule.strength === "hard";
          const stroke =
            l.kind === "apart" ? "var(--kkb-clash-500)" :
            l.kind === "together" ? "var(--kkb-rani-500)" : "var(--kkb-gold-700)";
          const d = l.kind === "apart"
            ? `M${a.x} ${a.y} L${mid.x - 8} ${mid.y - 8} L${mid.x + 8} ${mid.y + 8} L${b.x} ${b.y}`
            : `M${a.x} ${a.y} Q ${mid.x} ${mid.y - 40} ${b.x} ${b.y}`;
          return (
            <g key={i} opacity={touched(l) ? 1 : 0.2} onDoubleClick={() => onEdgeClick(l.rule)} className="cursor-pointer">
              <path d={d} fill="none" stroke={stroke} strokeWidth={hard ? 3 : 1.4} strokeDasharray={l.kind === "feature" || !hard ? "4 6" : undefined} />
              {l.kind === "together" && <text x={mid.x} y={mid.y - 4} fontSize="12" fill="var(--kkb-rani-500)" textAnchor="middle">♥</text>}
              {l.kind === "apart" && <text x={mid.x} y={mid.y + 4} fontSize="12" fill="var(--kkb-clash-500)" textAnchor="middle">⚡</text>}
              <title>{l.rule.reasonText || l.rule.type}</title>
            </g>
          );
        })}

        {nodes.map((n) => (
          <g key={n.id} transform={`translate(${n.x},${n.y})`} opacity={!hover || hover === n.id ? 1 : 0.25}
            onPointerEnter={() => setHover(n.id)} onPointerLeave={() => setHover(null)}
            onDoubleClick={() => { if (n.kind === "guest") navigate(`/shaadi/${wid}/guests`); }}
            className="cursor-pointer"
            {...(n.kind === "guest" ? drag(n) : {})}
          >
            {n.kind === "guest" ? (
              <>
                <circle r={26} fill="var(--kkb-cream-50)" stroke="var(--kkb-gold-500)" strokeWidth={hover === n.id ? 2.5 : 1} />
                <foreignObject width={40} height={40} x={-20} y={-20}>
                  <div className="flex justify-center">
                    <Avatar avatar={(n.avatar ?? "mummy") as "mummy"} name={n.label} size={36} ring={n.side === "ladkewale" ? "ladkewale" : n.side === "ladkiwale" ? "ladkiwale" : "both"} />
                  </div>
                </foreignObject>
                <text y={40} textAnchor="middle" fontSize="12" fill="var(--kkb-ink-900)">{n.label.split(" ")[0]}</text>
              </>
            ) : (
              <>
                <circle r={20} fill="var(--kkb-cream-100)" stroke="var(--kkb-gold-700)" />
                <foreignObject width={28} height={28} x={-14} y={-14}>
                  <div className="flex justify-center text-gold-700">
                    <FeatureGlyph type={n.label} size={22} />
                  </div>
                </foreignObject>
                <text y={34} textAnchor="middle" fontSize="11" fill="var(--kkb-ink-600)">{n.label}</text>
              </>
            )}
          </g>
        ))}
      </svg>

      <div className="absolute bottom-3 left-3 rounded-card border border-gold-500 bg-cream-50/90 px-3 py-2 text-xs text-ink-900">
        <p><span className="text-rani-500">♥</span> {t("rules.graph.together")}</p>
        <p><span className="text-clash-500">⚡</span> {t("rules.graph.apart")}</p>
        <p className="text-gold-700">◦ {t("rules.graph.feature")}</p>
      </div>
    </div>
  );
}
