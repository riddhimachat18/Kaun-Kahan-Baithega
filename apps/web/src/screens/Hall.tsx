/**
 * S12 Mandap – Hall Designer (design 6.12, MVP scope):
 * react-konva canvas with 1 m grid, zoom / pan, palette drag-and-drop for round tables
 * + heater / door / stage / DJ speaker / ramp features, inspector panel, Garmi / Shor
 * heatmaps computed client-side with the spec 6.1 formula, "Auto tables lagao", and
 * autosave (route 26, debounced 800 ms). Undo/redo, marquee-select and keyboard nudge
 * are deferred to after the demo.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Stage, Layer, Rect, Circle, Line, Text, Group, RegularPolygon } from "react-konva";
import type Konva from "konva";
import { useNavigate } from "react-router-dom";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Button } from "@/ui/Button";
import { FlameIcon, EarIcon, DoorIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";
import { rawRequest, isApiError } from "@/api/client";
import { useShaadiStore } from "@/store/shaadiStore";
import { cacheSnapshot } from "@/store/loaders";
import { computeTableScores, warmthColor, noiseColor, snap, tableFlags } from "@/features/hallScores";

/* ------------------------------------------------------------------ types */
interface HallMeta { widthM: number; heightM: number; shape: "rect"; indoor: boolean; }
interface TableItem {
  id: string; label: string; shape: "round"; capacity: number;
  x: number; y: number; rotation: number; accessible: boolean; reservedFor: null;
  warmth: number; noise: number; distanceToExit: number | null;
}
interface FeatureItem {
  id: string; type: string; x: number; y: number; radiusM: null; label: string | null;
}
interface Layout {
  hall: HallMeta; tables: TableItem[]; features: FeatureItem[];
  computedAt: string; version: number;
}

/* ------------------------------------------------------------------ constants */
const PX_PER_M = 32; // canvas pixels per metre
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 3.0;
const GRID_M = 1; // 1 m grid

type PaletteItem =
  | { kind: "table"; label: string; capacity: number }
  | { kind: "feature"; type: string; label: string; emoji: string };

const PALETTE: PaletteItem[] = [
  { kind: "table", label: "Table (10)", capacity: 10 },
  { kind: "table", label: "Table (6)", capacity: 6 },
  { kind: "feature", type: "heater", label: "Angithi / Heater", emoji: "🔥" },
  { kind: "feature", type: "door", label: "Darwaza / Door", emoji: "🚪" },
  { kind: "feature", type: "stage", label: "Stage", emoji: "🎭" },
  { kind: "feature", type: "dj_speaker", label: "DJ Speaker", emoji: "🔊" },
  { kind: "feature", type: "ramp", label: "Ramp / Ramp", emoji: "♿" },
];

function newId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

type Heatmap = "off" | "garmi" | "shor";

/* ================================================================== component */
export function Hall() {
  const t = useT();
  const navigate = useNavigate();
  const { wid, eventId, snapshot } = useWeddingParams();
  const patchSnapshot = useShaadiStore((s) => s.patchSnapshot);
  const event = snapshot?.events.find((e) => e.id === eventId);
  const storedLayout = snapshot?.layouts[eventId ?? ""] as Layout | undefined;

  const [layout, setLayout] = useState<Layout | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [heatmap, setHeatmap] = useState<Heatmap>("off");
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 24, y: 24 });
  const [affectedBanner, setAffectedBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveTimer = useRef<number | null>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const panStart = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 900, h: 560 });
  const containerRef = useRef<HTMLDivElement>(null);

  /* load layout from snapshot */
  useEffect(() => {
    if (storedLayout) setLayout(storedLayout as Layout);
    else if (wid && eventId && !layout) {
      setLayout({
        hall: { widthM: 30, heightM: 20, shape: "rect", indoor: true },
        tables: [], features: [{ id: newId("ftr"), type: "door", x: 15, y: 20, radiusM: null, label: "Main door" }],
        computedAt: new Date().toISOString(), version: 1,
      });
    }
  }, [storedLayout]);

  /* resize canvas to container */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setCanvasSize({ w: el.clientWidth || 900, h: Math.max(400, window.innerHeight - 280) }));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  /* ------------------------------------------------------------------ score recompute */
  const recompute = useCallback((l: Layout): Layout => {
    const scored = computeTableScores(l.hall, l.tables, l.features);
    return { ...l, tables: scored as TableItem[], computedAt: new Date().toISOString() };
  }, []);

  /* ------------------------------------------------------------------ autosave */
  const save = useCallback((l: Layout) => {
    if (!wid || !eventId) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      setSaving(true);
      try {
        const res = await rawRequest<{ layout: Layout; affectedPlans: { planId: string; guestsNowViolating: number }[] }>(
          "PUT",
          `/weddings/${wid}/events/${eventId}/layout`,
          { version: l.version, hall: l.hall, tables: l.tables, features: l.features },
        );
        const saved = res.layout as Layout;
        setLayout(saved);
        patchSnapshot(wid, (s) => ({ ...s, layouts: { ...s.layouts, [eventId]: saved } } as typeof s));
        cacheSnapshot(wid);
        const violated = (res.affectedPlans ?? []).reduce((a, p) => a + p.guestsNowViolating, 0);
        if (violated > 0) setAffectedBanner(t("hall.affectedPlan", { n: violated }));
      } catch (e) {
        if (isApiError(e)) console.warn("Hall autosave failed:", e.messageHi);
      } finally {
        setSaving(false);
      }
    }, 800);
  }, [wid, eventId, patchSnapshot, t]);

  const update = (fn: (l: Layout) => Layout) => {
    setLayout((prev) => {
      if (!prev) return prev;
      const next = recompute(fn(prev));
      save(next);
      return next;
    });
  };

  if (!wid || !eventId || !snapshot || !layout) return null;
  const hall = layout.hall;
  const hW = hall.widthM * PX_PER_M;
  const hH = hall.heightM * PX_PER_M;
  const selectedTable = layout.tables.find((t) => t.id === selected);
  const selectedFeature = layout.features.find((f) => f.id === selected);

  /* ------------------------------------------------------------------ coordinate helpers */
  const toCanvas = (m: number) => m * PX_PER_M;
  const toMetres = (px: number) => px / PX_PER_M;

  /* ------------------------------------------------------------------ palette drop */
  const onPaletteDragStart = (e: ReactPointerEvent<HTMLButtonElement>, item: PaletteItem) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onCanvasDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("text/kkb-palette");
    if (!raw) return;
    const item: PaletteItem = JSON.parse(raw);
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const mx = snap(toMetres((e.clientX - rect.left - offset.x) / zoom));
    const my = snap(toMetres((e.clientY - rect.top - offset.y) / zoom));
    const sx = Math.max(0, Math.min(mx, hall.widthM));
    const sy = Math.max(0, Math.min(my, hall.heightM));
    if (item.kind === "table") {
      update((l) => ({
        ...l,
        tables: [...l.tables, { id: newId("tbl"), label: `Table ${l.tables.length + 1}`, shape: "round", capacity: item.capacity, x: sx, y: sy, rotation: 0, accessible: false, reservedFor: null, warmth: 0, noise: 0, distanceToExit: null }],
      }));
    } else {
      update((l) => ({
        ...l,
        features: [...l.features, { id: newId("ftr"), type: item.type, x: sx, y: sy, radiusM: null, label: item.label }],
      }));
    }
  };

  /* ------------------------------------------------------------------ Auto tables */
  const autoTables = () => {
    const cols = Math.floor(hall.widthM / 5);
    const rows = Math.floor(hall.heightM / 5);
    const count = Math.min(16, cols * rows);
    const tables: TableItem[] = Array.from({ length: count }, (_, i) => ({
      id: newId("tbl"), label: `Table ${i + 1}`, shape: "round", capacity: 10,
      x: 2.5 + (i % cols) * 5, y: 2.5 + Math.floor(i / cols) * 5,
      rotation: 0, accessible: i === 0, reservedFor: null, warmth: 0, noise: 0, distanceToExit: null,
    }));
    update((l) => ({ ...l, tables }));
  };

  /* ------------------------------------------------------------------ zoom / pan */
  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom((z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z * factor)));
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-konva-table]")) return;
    if (e.button === 1 || e.ctrlKey || e.altKey) {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      panStart.current = { sx: e.clientX, sy: e.clientY, ox: offset.x, oy: offset.y };
    }
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!panStart.current) return;
    setOffset({ x: panStart.current.ox + e.clientX - panStart.current.sx, y: panStart.current.oy + e.clientY - panStart.current.sy });
  };
  const onPointerUp = () => { panStart.current = null; };

  /* ------------------------------------------------------------------ drag a table / feature on canvas */
  const onNodeDragEnd = (id: string, x: number, y: number, isFeature: boolean) => {
    const mx = snap(Math.max(0, Math.min(toMetres(x), hall.widthM)));
    const my = snap(Math.max(0, Math.min(toMetres(y), hall.heightM)));
    if (isFeature) {
      update((l) => ({ ...l, features: l.features.map((f) => f.id === id ? { ...f, x: mx, y: my } : f) }));
    } else {
      update((l) => ({ ...l, tables: l.tables.map((tb) => tb.id === id ? { ...tb, x: mx, y: my } : tb) }));
    }
  };

  /* ------------------------------------------------------------------ inspector helpers */
  const patchTable = (patch: Partial<TableItem>) => {
    if (!selectedTable) return;
    update((l) => ({ ...l, tables: l.tables.map((tb) => tb.id === selectedTable.id ? { ...tb, ...patch } : tb) }));
  };
  const removeSelected = () => {
    update((l) => ({
      ...l,
      tables: l.tables.filter((tb) => tb.id !== selected),
      features: l.features.filter((f) => f.id !== selected),
    }));
    setSelected(null);
  };

  /* ------------------------------------------------------------------ grid lines */
  const gridLines: React.ReactNode[] = [];
  for (let x = 0; x <= hall.widthM; x += GRID_M) {
    gridLines.push(<Line key={`gx${x}`} points={[toCanvas(x), 0, toCanvas(x), toCanvas(hall.heightM)]} stroke="#C8A95040" strokeWidth={x % 5 === 0 ? 1.5 : 0.5} />);
  }
  for (let y = 0; y <= hall.heightM; y += GRID_M) {
    gridLines.push(<Line key={`gy${y}`} points={[0, toCanvas(y), toCanvas(hall.widthM), toCanvas(y)]} stroke="#C8A95040" strokeWidth={y % 5 === 0 ? 1.5 : 0.5} />);
  }

  /* ------------------------------------------------------------------ feature colours */
  const FEAT_COLOR: Record<string, string> = {
    heater: "#FF6B2B", bonfire: "#FF9000", door: "#16807A", open_side: "#9ED8F5",
    ac_vent: "#9ED8F5", stage: "#A3449B", dj_speaker: "#2D3E8C", buffet: "#F4A300",
    ramp: "#4F7D3A", washroom: "#16807A", mandap: "#D4A64A",
  };
  const FEAT_EMOJI: Record<string, string> = {
    heater: "🔥", bonfire: "🪵", door: "🚪", open_side: "🌬", ac_vent: "❄️",
    stage: "🎭", dj_speaker: "🔊", buffet: "🍽", ramp: "♿", washroom: "🚻", mandap: "⛩",
  };

  return (
    <>
      <Header title={t("hall.title")} titleHi="मंडप" />
      <EventTabs />
      <main className="flex h-[calc(100vh-200px)] gap-0 overflow-hidden">

        {/* ---- Palette ---- */}
        <aside className="flex w-44 shrink-0 flex-col gap-2 overflow-y-auto border-r border-gold-500/30 bg-velvet-900/80 px-2 py-4">
          <p className="px-2 text-xs font-semibold text-gold-300">{t("hall.tables")}</p>
          {PALETTE.filter((p) => p.kind === "table").map((item, i) => (
            <button
              key={i}
              type="button"
              draggable
              onDragStart={(e) => { e.dataTransfer.setData("text/kkb-palette", JSON.stringify(item)); }}
              className="kkb-focus flex items-center gap-2 rounded-input border border-gold-500/40 bg-velvet-800 px-3 py-2 text-left text-xs text-gold-300 hover:bg-velvet-600 cursor-grab"
            >
              <span className="text-base">🪑</span> {(item as { label: string }).label}
            </button>
          ))}
          <p className="mt-3 px-2 text-xs font-semibold text-gold-300">{t("hall.features")}</p>
          {PALETTE.filter((p) => p.kind === "feature").map((item, i) => {
            const f = item as { kind: "feature"; type: string; label: string; emoji: string };
            return (
              <button
                key={i}
                type="button"
                draggable
                onDragStart={(e) => { e.dataTransfer.setData("text/kkb-palette", JSON.stringify(item)); }}
                className="kkb-focus flex items-center gap-2 rounded-input border border-gold-500/40 bg-velvet-800 px-3 py-2 text-left text-xs text-gold-300 hover:bg-velvet-600 cursor-grab"
              >
                <span className="text-base">{f.emoji}</span> {f.label}
              </button>
            );
          })}
          <div className="mt-4 border-t border-gold-500/20 pt-3">
            <Button variant="secondary" className="w-full text-xs py-1.5" onClick={autoTables}>{t("hall.auto")}</Button>
          </div>
          {/* Heatmap toggles */}
          <div className="mt-3 border-t border-gold-500/20 pt-3 space-y-1">
            <p className="px-2 text-xs font-semibold text-gold-300">{t("hall.heatmap")}</p>
            {(["off", "garmi", "shor"] as Heatmap[]).map((h) => (
              <button key={h} type="button" aria-pressed={heatmap === h} onClick={() => setHeatmap(h)}
                className={`kkb-focus w-full rounded-input border px-3 py-1.5 text-left text-xs ${heatmap === h ? "border-gold-500 bg-gold-500 text-ink-900" : "border-gold-500/30 text-gold-300 hover:bg-velvet-600"}`}>
                {h === "off" ? "Off" : h === "garmi" ? "🔥 " + t("hall.garmi") : "🔊 " + t("hall.shor")}
              </button>
            ))}
          </div>
          {saving && <p className="px-2 text-xs text-marigold-500">{t("save.saving")}</p>}
          {affectedBanner && (
            <div className="mt-2 rounded-input border border-marigold-500 bg-cream-50 px-2 py-2 text-xs text-ink-900">
              {affectedBanner}
              <button type="button" onClick={() => navigate(`/shaadi/${wid}/${eventId}/seating`)} className="kkb-focus ml-1 text-peacock-600 underline">{t("hall.seeSeating")}</button>
            </div>
          )}
        </aside>

        {/* ---- Canvas ---- */}
        <div
          ref={containerRef}
          className="relative flex-1 overflow-hidden bg-velvet-900"
          onDragOver={(e) => e.preventDefault()}
          onDrop={onCanvasDrop}
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onClick={() => setSelected(null)}
        >
          <Stage
            ref={stageRef}
            width={canvasSize.w}
            height={canvasSize.h}
            onClick={(e) => { if (e.target === stageRef.current) setSelected(null); }}
          >
            {/* Floor + grid */}
            <Layer x={offset.x} y={offset.y} scaleX={zoom} scaleY={zoom}>
              <Rect x={0} y={0} width={hW} height={hH} fill="#FFF9EE" stroke="#D4A64A" strokeWidth={2} cornerRadius={4} />
              {gridLines}

              {/* Heatmap overlay per table */}
              {heatmap !== "off" && layout.tables.map((tb) => {
                const color = heatmap === "garmi" ? warmthColor(tb.warmth) : noiseColor(tb.noise);
                return <Circle key={`hm${tb.id}`} x={toCanvas(tb.x)} y={toCanvas(tb.y)} radius={toCanvas(1.6)} fill={color} />;
              })}

              {/* Features */}
              {layout.features.map((f) => (
                <Group
                  key={f.id}
                  x={toCanvas(f.x)} y={toCanvas(f.y)}
                  draggable
                  onDragEnd={(e) => onNodeDragEnd(f.id, toMetres(e.target.x()), toMetres(e.target.y()), true)}
                  onClick={(e) => { e.cancelBubble = true; setSelected(f.id); }}
                >
                  <Circle radius={12} fill={FEAT_COLOR[f.type] ?? "#D4A64A"} opacity={0.75} />
                  <Text text={FEAT_EMOJI[f.type] ?? "●"} offsetX={8} offsetY={8} fontSize={14} />
                  {selected === f.id && <Circle radius={16} fill="transparent" stroke="#F2D48A" strokeWidth={2} />}
                </Group>
              ))}

              {/* Tables */}
              {layout.tables.map((tb) => {
                const r = Math.sqrt(tb.capacity) * PX_PER_M * 0.28;
                const isSelected = selected === tb.id;
                const flags = tableFlags(tb);
                return (
                  <Group
                    key={tb.id}
                    x={toCanvas(tb.x)} y={toCanvas(tb.y)}
                    draggable
                    onDragEnd={(e) => onNodeDragEnd(tb.id, toMetres(e.target.x()), toMetres(e.target.y()), false)}
                    onClick={(e) => { e.cancelBubble = true; setSelected(tb.id); }}
                  >
                    <Circle
                      radius={r}
                      fill={heatmap === "garmi" ? warmthColor(tb.warmth) : heatmap === "shor" ? noiseColor(tb.noise) : "#FFF1D6"}
                      stroke={isSelected ? "#F2D48A" : "#D4A64A"}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <Text text={tb.label} offsetX={r * 0.9} offsetY={8} width={r * 1.8} align="center" fontSize={11} fill="#3A0D12" fontFamily="Mukta" />
                    <Text text={`${tb.capacity}`} offsetX={r * 0.9} offsetY={-6} width={r * 1.8} align="center" fontSize={10} fill="#7A4B4F" fontFamily="Mukta" />
                    {flags.includes("warm") && <Text text="🔥" offsetX={r + 2} offsetY={8} fontSize={11} />}
                    {flags.includes("quiet") && <Text text="🤫" offsetX={r + 2} offsetY={-6} fontSize={11} />}
                    {tb.accessible && <Text text="♿" offsetX={-r - 14} offsetY={-6} fontSize={11} />}
                  </Group>
                );
              })}
            </Layer>
          </Stage>
          {/* Zoom hint */}
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-full border border-gold-500/40 bg-velvet-900/80 px-3 py-1 text-xs text-gold-300">
            {Math.round(zoom * 100)}% · Scroll to zoom · Ctrl+drag to pan
          </div>
        </div>

        {/* ---- Inspector ---- */}
        <aside className="flex w-56 shrink-0 flex-col gap-4 overflow-y-auto border-l border-gold-500/30 bg-cream-50 px-4 py-5">
          {selectedTable ? (
            <>
              <h3 className="font-display text-md text-ink-900">{t("hall.inspector")}</h3>
              <label className="block text-xs text-ink-600">
                {t("hall.label")}
                <input value={selectedTable.label} onChange={(e) => patchTable({ label: e.target.value })}
                  className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900" />
              </label>
              <label className="block text-xs text-ink-600">
                {t("hall.capacity")}
                <input type="number" min={2} max={20} value={selectedTable.capacity}
                  onChange={(e) => patchTable({ capacity: Math.max(2, Math.min(20, Number(e.target.value))) })}
                  className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900" />
              </label>
              <label className="flex items-center gap-2 text-xs text-ink-600">
                <input type="checkbox" checked={selectedTable.accessible} onChange={(e) => patchTable({ accessible: e.target.checked })}
                  className="kkb-focus h-4 w-4 accent-mehendi-600" />
                {t("hall.accessible")}
              </label>
              <div className="rounded-input bg-cream-100 p-3 text-xs text-ink-900 space-y-1">
                <div className="flex items-center gap-1"><FlameIcon size={14} /> {t("hall.warmth")}: <b className="kkb-num">{selectedTable.warmth}</b></div>
                <div className="flex items-center gap-1"><EarIcon size={14} /> {t("hall.noise")}: <b className="kkb-num">{selectedTable.noise}</b></div>
                {selectedTable.distanceToExit !== null && <div className="flex items-center gap-1"><DoorIcon size={14} /> {selectedTable.distanceToExit} m</div>}
              </div>
              <Button variant="danger" onClick={removeSelected}>{t("hall.remove")}</Button>
            </>
          ) : selectedFeature ? (
            <>
              <h3 className="font-display text-md text-ink-900">{FEAT_EMOJI[selectedFeature.type]} {selectedFeature.type}</h3>
              <label className="block text-xs text-ink-600">
                {t("hall.label")}
                <input value={selectedFeature.label ?? ""} onChange={(e) => update((l) => ({ ...l, features: l.features.map((f) => f.id === selectedFeature.id ? { ...f, label: e.target.value } : f) }))}
                  className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900" />
              </label>
              <Button variant="danger" onClick={removeSelected}>{t("hall.remove")}</Button>
            </>
          ) : (
            <p className="text-xs text-ink-600">{t("hall.selectHint")}</p>
          )}

          {/* Hall settings */}
          <div className="mt-auto border-t border-cream-200 pt-4 space-y-2">
            <h3 className="text-xs font-semibold text-ink-900">{t("hall.settings")}</h3>
            <label className="block text-xs text-ink-600">
              {t("hall.width")} (m)
              <input type="number" min={5} max={120} value={layout.hall.widthM}
                onChange={(e) => update((l) => ({ ...l, hall: { ...l.hall, widthM: Math.max(5, Math.min(120, Number(e.target.value))) } }))}
                className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1 text-sm text-ink-900" />
            </label>
            <label className="block text-xs text-ink-600">
              {t("hall.height")} (m)
              <input type="number" min={5} max={120} value={layout.hall.heightM}
                onChange={(e) => update((l) => ({ ...l, hall: { ...l.hall, heightM: Math.max(5, Math.min(120, Number(e.target.value))) } }))}
                className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1 text-sm text-ink-900" />
            </label>
            <label className="flex items-center gap-2 text-xs text-ink-600">
              <input type="checkbox" checked={!layout.hall.indoor}
                onChange={(e) => update((l) => ({ ...l, hall: { ...l.hall, indoor: !e.target.checked } }))}
                className="kkb-focus h-4 w-4 accent-mehendi-600" />
              {t("hall.outdoor")}
            </label>
          </div>
        </aside>
      </main>
    </>
  );
}
