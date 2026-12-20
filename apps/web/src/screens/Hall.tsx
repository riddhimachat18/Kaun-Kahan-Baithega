/**
 * S12 Mandap – venue floor plan.
 * Upload the plan the venue sent (image) as a backdrop, set the hall's real width, then
 * place tables and fixed-size fixtures (heater, DJ, stage, doors…) on top. Fixtures are
 * locked in place by default so they don't move while you arrange tables. Warmth / noise
 * per table come from features/hallScores.ts (spec 6.1); layout autosaves via route 26.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Stage, Layer, Rect, Circle, Line, Text, Group, Image as KImage } from "react-konva";
import type Konva from "konva";
import { useNavigate } from "react-router-dom";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Button } from "@/ui/Button";
import { rawRequest, isApiError } from "@/api/client";
import { useShaadiStore } from "@/store/shaadiStore";
import { cacheSnapshot } from "@/store/loaders";
import { useUiStore } from "@/store/uiStore";
import { computeTableScores, warmthColor, noiseColor, snap, tableFlags } from "@/features/hallScores";
import constantsJson from "@kkb/contract/constants.json";
import { FIXTURES, FIXTURE_BY_TYPE, fixtureHalf, tableRadiusM } from "./hall/fixtures";
import { loadFloorPlan, saveFloorPlan, removeFloorPlan, readPlanFile, type FloorPlan } from "./hall/floorPlanStore";

/* ------------------------------------------------------------------ types */
interface HallMeta { widthM: number; heightM: number; shape: "rect"; indoor: boolean; }
interface TableItem {
  id: string; label: string; shape: "round"; capacity: number;
  x: number; y: number; rotation: number; accessible: boolean; reservedFor: null;
  warmth: number; noise: number; distanceToExit: number | null;
}
interface FeatureItem { id: string; type: string; x: number; y: number; radiusM: null; label: string | null; }
interface Layout { hall: HallMeta; tables: TableItem[]; features: FeatureItem[]; computedAt: string; version: number; }
type Heatmap = "off" | "warmth" | "noise";
type PaletteItem = { kind: "table"; capacity: number } | { kind: "fixture"; type: string };

const PX = 32; // canvas px per metre at zoom 1
const REACH = constantsJson.features as Record<string, { reachM: number }>;
const INK = "#3A0D12";

/* ------------------------------------------------------------------ copy */
const COPY = {
  en: {
    title: "Mandap", upload: "Upload venue floor plan", replace: "Replace plan", removePlan: "Remove plan",
    planHint: "PNG or JPG from the venue. For a PDF, take a screenshot first.",
    planOpacity: "Plan visibility", locked: "Fixtures locked", unlocked: "Fixtures movable",
    heat: { off: "Plain", warmth: "Warmth", noise: "Noise" },
    auto: "Auto-place tables", fit: "Fit", tables: "Tables", fixtures: "Venue fixtures",
    seats: (n: number) => `Round table, ${n} seats`, dragHint: "Drag onto the plan, or click to add in the middle.",
    hallSize: "Hall size", width: "Width (m)", length: "Length (m)", outdoor: "Outdoor / tent",
    widthHint: "Set the real width; length follows the plan's shape.",
    selectHint: "Click a table or fixture to edit it.", name: "Name", capacity: "Seats", accessible: "Wheelchair friendly",
    warmth: "Warmth", noise: "Noise", exit: "To nearest door", remove: "Remove",
    fixedNote: "Fixtures have a fixed real size. Unlock fixtures in the toolbar to move them.",
    summary: (t: number, s: number) => `${t} tables · ${s} seats`, saving: "Saving…", saved: "Saved",
    affected: (n: number) => `${n} seated guests are now on a table that breaks a rule.`, seeSeating: "Open seating",
    legendW: ["Cold", "Normal", "Warm", "Hot"], legendN: ["Quiet", "", "", "Loud"],
    badFile: "That file isn't an image. Upload a PNG or JPG.",
  },
  hinglish: {
    title: "Mandap", upload: "Venue ka floor plan daalo", replace: "Plan badlo", removePlan: "Plan hatao",
    planHint: "Venue se mila PNG ya JPG. PDF ho to pehle screenshot le lo.",
    planOpacity: "Plan kitna dikhe", locked: "Fixtures fixed hain", unlocked: "Fixtures hila sakte ho",
    heat: { off: "Saada", warmth: "Garmi", noise: "Shor" },
    auto: "Tables khud lagao", fit: "Poora dikhao", tables: "Tables", fixtures: "Venue ki cheezein",
    seats: (n: number) => `Gol table, ${n} kursiyan`, dragHint: "Plan par kheencho, ya click karke beech mein daalo.",
    hallSize: "Hall ka size", width: "Chaudai (m)", length: "Lambai (m)", outdoor: "Bahar / tent",
    widthHint: "Asli chaudai daalo; lambai plan ke hisaab se aa jayegi.",
    selectHint: "Badalne ke liye kisi table ya cheez par click karo.", name: "Naam", capacity: "Kursiyan", accessible: "Wheelchair ke liye theek",
    warmth: "Garmi", noise: "Shor", exit: "Darwaze se doori", remove: "Hatao",
    fixedNote: "In cheezon ka size asli hai aur fixed hai. Hilane ke liye upar se fixtures unlock karo.",
    summary: (t: number, s: number) => `${t} tables · ${s} kursiyan`, saving: "Save ho raha hai…", saved: "Save ho gaya",
    affected: (n: number) => `${n} mehmaan ab aisi table par hain jo kisi niyam ke khilaaf hai.`, seeSeating: "Seating kholo",
    legendW: ["Thanda", "Normal", "Garam", "Bahut garam"], legendN: ["Shaant", "", "", "Shor"],
    badFile: "Ye image nahi hai. PNG ya JPG daalo.",
  },
};

const newId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function useHtmlImage(src: string | undefined) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) { setImg(null); return; }
    const i = new window.Image();
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);
  return img;
}

/* ================================================================== component */
export function Hall() {
  const lang = useUiStore((s) => s.prefs.lang);
  const c = COPY[lang] ?? COPY.en;
  const navigate = useNavigate();
  const { wid, eventId, snapshot } = useWeddingParams();
  const patchSnapshot = useShaadiStore((s) => s.patchSnapshot);
  const storedLayout = snapshot?.layouts[eventId ?? ""] as Layout | undefined;

  const [layout, setLayout] = useState<Layout | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [heatmap, setHeatmap] = useState<Heatmap>("off");
  const [locked, setLocked] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 24, y: 24 });
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [affected, setAffected] = useState<number>(0);
  const [plan, setPlan] = useState<FloorPlan | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [size, setSize] = useState({ w: 900, h: 560 });
  const containerRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const saveTimer = useRef<number | null>(null);
  const fitted = useRef(false);
  const planImg = useHtmlImage(plan?.dataUrl);

  /* load layout + floor plan */
  useEffect(() => {
    if (storedLayout) setLayout(storedLayout);
    else if (wid && eventId && !layout) {
      setLayout({
        hall: { widthM: 30, heightM: 18, shape: "rect", indoor: true },
        tables: [], features: [{ id: newId("ftr"), type: "door", x: 15, y: 18, radiusM: null, label: null }],
        computedAt: new Date().toISOString(), version: 1,
      });
    }
  }, [storedLayout]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!wid || !eventId) return;
    fitted.current = false;
    loadFloorPlan(wid, eventId).then((p) => setPlan(p ?? null)).catch(() => setPlan(null));
  }, [wid, eventId]);

  /* canvas size */
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setSize({ w: el.clientWidth || 900, h: el.clientHeight || 560 }));
    obs.observe(el);
    return () => obs.disconnect();
  }, [layout === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const fit = useCallback(() => {
    if (!layout) return;
    const z = Math.min((size.w - 48) / (layout.hall.widthM * PX), (size.h - 48) / (layout.hall.heightM * PX));
    const zz = Math.max(0.2, Math.min(3, z));
    setZoom(zz);
    setOffset({ x: (size.w - layout.hall.widthM * PX * zz) / 2, y: (size.h - layout.hall.heightM * PX * zz) / 2 });
  }, [layout, size]);

  // Keep the hall fitted to the canvas until the user zooms or pans themselves.
  useEffect(() => {
    if (layout && size.w > 100 && !fitted.current) fit();
  }, [layout?.hall.widthM, layout?.hall.heightM, size, fit]); // eslint-disable-line react-hooks/exhaustive-deps

  /* save */
  const recompute = (l: Layout): Layout => ({
    ...l, tables: computeTableScores(l.hall, l.tables, l.features) as TableItem[], computedAt: new Date().toISOString(),
  });

  const save = useCallback((l: Layout) => {
    if (!wid || !eventId) return;
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    setSaveState("saving");
    saveTimer.current = window.setTimeout(async () => {
      try {
        const res = await rawRequest<{ layout: Layout; affectedPlans?: { planId: string; guestsNowViolating: number }[] }>(
          "PUT", `/weddings/${wid}/events/${eventId}/layout`,
          { version: l.version, hall: l.hall, tables: l.tables, features: l.features },
        );
        setLayout((cur) => (cur ? { ...cur, version: res.layout.version } : cur));
        patchSnapshot(wid, (s) => ({ ...s, layouts: { ...s.layouts, [eventId]: res.layout } } as typeof s));
        cacheSnapshot(wid);
        setAffected((res.affectedPlans ?? []).reduce((a, p) => a + p.guestsNowViolating, 0));
        setSaveState("saved");
      } catch (e) {
        if (isApiError(e)) console.warn("Mandap autosave failed:", e.messageHi);
        setSaveState("idle");
      }
    }, 700);
  }, [wid, eventId, patchSnapshot]);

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
  const hW = hall.widthM * PX;
  const hH = hall.heightM * PX;
  const selTable = layout.tables.find((t) => t.id === selected);
  const selFeature = layout.features.find((f) => f.id === selected);
  const seats = layout.tables.reduce((a, t) => a + t.capacity, 0);
  const clampX = (m: number) => Math.max(0, Math.min(snap(m), hall.widthM));
  const clampY = (m: number) => Math.max(0, Math.min(snap(m), hall.heightM));

  /* ------------------------------------------------------------------ add items */
  const addItem = (item: PaletteItem, x = hall.widthM / 2, y = hall.heightM / 2) => {
    if (item.kind === "table") {
      const id = newId("tbl");
      update((l) => ({ ...l, tables: [...l.tables, {
        id, label: `Table ${l.tables.length + 1}`, shape: "round", capacity: item.capacity, x: clampX(x), y: clampY(y),
        rotation: 0, accessible: false, reservedFor: null, warmth: 0, noise: 0, distanceToExit: null }] }));
      setSelected(id);
    } else {
      const id = newId("ftr");
      update((l) => ({ ...l, features: [...l.features, { id, type: item.type, x: clampX(x), y: clampY(y), radiusM: null, label: null }] }));
      setSelected(id);
    }
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("text/kkb-palette");
    if (!raw) return;
    const r = e.currentTarget.getBoundingClientRect();
    addItem(JSON.parse(raw) as PaletteItem, (e.clientX - r.left - offset.x) / zoom / PX, (e.clientY - r.top - offset.y) / zoom / PX);
  };

  /* Auto-place round tables of 10 on a grid, keeping clear of fixtures. */
  const autoTables = () => {
    const guestCount = (snapshot.guests ?? []).length || 100;
    const need = Math.max(layout.tables.length, Math.min(40, Math.ceil(guestCount / 10) + 1));
    const gap = 3.8;
    const out: TableItem[] = [];
    for (let y = 2.4; y <= hall.heightM - 2.2 && out.length < need; y += gap) {
      for (let x = 2.4; x <= hall.widthM - 2.2 && out.length < need; x += gap) {
        const blocked = layout.features.some((f) => {
          const { hw, hh } = fixtureHalf(f.type);
          return Math.abs(x - f.x) < hw + 1.9 && Math.abs(y - f.y) < hh + 1.9;
        });
        if (blocked) continue;
        // Reuse existing tables (same id, name, seats) so current seating stays valid; add new ones only if short.
        const existing = layout.tables[out.length];
        out.push(existing ? { ...existing, x, y } : { id: newId("tbl"), label: `Table ${out.length + 1}`, shape: "round", capacity: 10, x, y,
          rotation: 0, accessible: out.length === 0, reservedFor: null, warmth: 0, noise: 0, distanceToExit: null });
      }
    }
    update((l) => ({ ...l, tables: [...out, ...l.tables.slice(out.length)] }));
  };

  /* ------------------------------------------------------------------ floor plan */
  const onPlanFile = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    try {
      const { dataUrl, aspect } = await readPlanFile(file);
      const p: FloorPlan = { dataUrl, aspect, opacity: 0.85, name: file.name };
      await saveFloorPlan(wid, eventId, p);
      setPlan(p);
      update((l) => ({ ...l, hall: { ...l.hall, heightM: Math.max(5, Math.round(l.hall.widthM * aspect * 2) / 2) } }));
      fitted.current = false;
    } catch {
      setFileError(c.badFile);
    }
  };
  const setPlanOpacity = (o: number) => {
    if (!plan) return;
    const p = { ...plan, opacity: o };
    setPlan(p);
    void saveFloorPlan(wid, eventId, p);
  };
  const dropPlan = async () => { await removeFloorPlan(wid, eventId); setPlan(null); };
  const setWidth = (w: number) => {
    const widthM = Math.max(5, Math.min(120, w || 5));
    update((l) => ({ ...l, hall: { ...l.hall, widthM, heightM: plan ? Math.max(5, Math.round(widthM * plan.aspect * 2) / 2) : l.hall.heightM } }));
  };

  /* ------------------------------------------------------------------ zoom */
  const onWheel = (e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    const p = stage?.getPointerPosition();
    if (!p) return;
    const nz = Math.max(0.2, Math.min(3, zoom * (e.evt.deltaY < 0 ? 1.1 : 0.9)));
    const mx = (p.x - offset.x) / zoom, my = (p.y - offset.y) / zoom;
    fitted.current = true;
    setZoom(nz);
    setOffset({ x: p.x - mx * nz, y: p.y - my * nz });
  };
  const zoomBy = (f: number) => {
    const nz = Math.max(0.2, Math.min(3, zoom * f));
    fitted.current = true;
    const cx = size.w / 2, cy = size.h / 2;
    setOffset({ x: cx - ((cx - offset.x) / zoom) * nz, y: cy - ((cy - offset.y) / zoom) * nz });
    setZoom(nz);
  };

  /* ------------------------------------------------------------------ grid */
  const grid: React.ReactNode[] = [];
  if (!planImg) {
    for (let x = 0; x <= hall.widthM; x += 1) grid.push(<Line key={`gx${x}`} points={[x * PX, 0, x * PX, hH]} stroke="#9C742233" strokeWidth={x % 5 === 0 ? 1 : 0.4} listening={false} />);
    for (let y = 0; y <= hall.heightM; y += 1) grid.push(<Line key={`gy${y}`} points={[0, y * PX, hW, y * PX]} stroke="#9C742233" strokeWidth={y % 5 === 0 ? 1 : 0.4} listening={false} />);
  }

  const name = (type: string) => FIXTURE_BY_TYPE[type]?.name[lang] ?? type;
  const tool = "kkb-focus rounded-full border px-3 py-1.5 text-xs font-semibold transition";

  return (
    <>
      <Header title={c.title} titleHi="मंडप" />
      <EventTabs />
      <main className="flex flex-col gap-3 px-4 pb-6 md:px-8">

        {/* ---- Toolbar ---- */}
        <div className="kkb-card-flat flex flex-wrap items-center gap-2 px-4 py-2.5">
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { void onPlanFile(e.target.files?.[0]); e.target.value = ""; }} />
          {plan ? (
            <button type="button" onClick={() => fileRef.current?.click()} className={`${tool} border-gold-700 text-ink-900 hover:bg-cream-100`}>🗺 {c.replace}</button>
          ) : (
            <Button onClick={() => fileRef.current?.click()}>🗺 {c.upload}</Button>
          )}
          {plan && (
            <>
              <label className="flex items-center gap-2 text-xs text-ink-600">
                {c.planOpacity}
                <input type="range" min={0.2} max={1} step={0.05} value={plan.opacity} onChange={(e) => setPlanOpacity(Number(e.target.value))} className="kkb-range w-24" />
              </label>
              <button type="button" onClick={() => void dropPlan()} className={`${tool} border-cream-200 text-ink-600 hover:bg-cream-100`}>{c.removePlan}</button>
            </>
          )}
          <span className="mx-1 h-6 w-px bg-cream-200" />
          <button type="button" aria-pressed={locked} onClick={() => setLocked((v) => !v)}
            className={`${tool} ${locked ? "border-gold-700 bg-cream-200 text-ink-900" : "border-marigold-500 bg-marigold-500 text-ink-900"}`}>
            {locked ? "🔒 " + c.locked : "🔓 " + c.unlocked}
          </button>
          <div className="flex overflow-hidden rounded-full border border-gold-700" role="radiogroup">
            {(["off", "warmth", "noise"] as Heatmap[]).map((h) => (
              <button key={h} type="button" role="radio" aria-checked={heatmap === h} onClick={() => setHeatmap(h)}
                className={`kkb-focus px-3 py-1.5 text-xs font-semibold ${heatmap === h ? "bg-gold-500 text-ink-900" : "text-ink-600 hover:bg-cream-100"}`}>
                {h === "warmth" ? "🔥 " : h === "noise" ? "🔊 " : ""}{c.heat[h]}
              </button>
            ))}
          </div>
          <button type="button" onClick={autoTables} className={`${tool} border-gold-700 text-ink-900 hover:bg-cream-100`}>✨ {c.auto}</button>
          <div className="ml-auto flex items-center gap-3 text-xs text-ink-600">
            <span className="kkb-num">{c.summary(layout.tables.length, seats)}</span>
            <span className={saveState === "saving" ? "text-marigold-500" : "text-mehendi-600"}>
              {saveState === "saving" ? c.saving : saveState === "saved" ? "✓ " + c.saved : ""}
            </span>
          </div>
        </div>
        {fileError && <p role="alert" className="text-sm text-gold-300">{fileError}</p>}
        {affected > 0 && (
          <div className="kkb-card-flat flex items-center justify-between gap-3 border-l-4 border-marigold-500 px-4 py-2 text-sm text-ink-900">
            {c.affected(affected)}
            <button type="button" onClick={() => navigate(`/shaadi/${wid}/${eventId}/seating`)} className="kkb-focus font-semibold text-peacock-600 underline">{c.seeSeating}</button>
          </div>
        )}

        <div className="flex h-[calc(100vh-340px)] min-h-[440px] gap-3">
          {/* ---- Palette ---- */}
          <aside className="kkb-card-flat flex w-60 shrink-0 flex-col gap-2 overflow-y-auto p-3">
            <p className="text-[11px] text-ink-600">{c.dragHint}</p>
            <h3 className="mt-1 text-xs font-bold uppercase tracking-wide text-gold-700">{c.tables}</h3>
            {[10, 8, 6].map((n) => (
              <PaletteButton key={n} item={{ kind: "table", capacity: n }} onAdd={addItem}
                icon={<TableGlyph seats={n} />} title={c.seats(n)} />
            ))}
            <h3 className="mt-3 text-xs font-bold uppercase tracking-wide text-gold-700">{c.fixtures}</h3>
            {FIXTURES.map((f) => (
              <PaletteButton key={f.type} item={{ kind: "fixture", type: f.type }} onAdd={addItem}
                icon={<span className="flex h-8 w-8 items-center justify-center rounded-md text-lg" style={{ background: f.color + "22", border: `1.5px solid ${f.color}` }}>{f.icon}</span>}
                title={f.name[lang]} sub={f.effect[lang]} />
            ))}
          </aside>

          {/* ---- Canvas ---- */}
          <div ref={containerRef} className="relative flex-1 overflow-hidden rounded-card border border-gold-500/50 bg-velvet-900/70"
            onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
            <Stage ref={stageRef} width={size.w} height={size.h} x={offset.x} y={offset.y} scaleX={zoom} scaleY={zoom}
              draggable onWheel={onWheel}
              onDragEnd={(e) => { if (e.target === stageRef.current) fitted.current = true; if (e.target === stageRef.current) setOffset({ x: e.target.x(), y: e.target.y() }); }}
              onClick={(e) => { if (e.target === stageRef.current || e.target.name() === "floor") setSelected(null); }}>
              <Layer>
                <Rect name="floor" x={-6} y={-6} width={hW + 12} height={hH + 12} fill="#FFFDF8" cornerRadius={6} shadowColor="#000" shadowBlur={18} shadowOpacity={0.35} />
                {planImg && plan && <KImage image={planImg} x={0} y={0} width={hW} height={hH} opacity={plan.opacity} listening={false} />}
                {grid}
                <Rect x={0} y={0} width={hW} height={hH} stroke={INK} strokeWidth={planImg ? 1 : 3} listening={false} />

                {/* reach ring for the selected fixture */}
                {selFeature && REACH[selFeature.type] && (
                  <Circle x={selFeature.x * PX} y={selFeature.y * PX} radius={REACH[selFeature.type].reachM * PX}
                    stroke={FIXTURE_BY_TYPE[selFeature.type]?.color ?? INK} strokeWidth={1.5} dash={[8, 6]}
                    fill={(FIXTURE_BY_TYPE[selFeature.type]?.color ?? INK) + "14"} listening={false} />
                )}

                {/* fixtures */}
                {layout.features.map((f) => {
                  const d = FIXTURE_BY_TYPE[f.type];
                  const col = d?.color ?? INK;
                  const isSel = selected === f.id;
                  const label = (f.label || name(f.type)).toUpperCase();
                  return (
                    <Group key={f.id} x={f.x * PX} y={f.y * PX} draggable={!locked}
                      onDragEnd={(e) => { const x = e.target.x() / PX, y = e.target.y() / PX; update((l) => ({ ...l, features: l.features.map((ff) => ff.id === f.id ? { ...ff, x: clampX(x), y: clampY(y) } : ff) })); }}
                      onClick={(e) => { e.cancelBubble = true; setSelected(f.id); }}
                      onTap={(e) => { e.cancelBubble = true; setSelected(f.id); }}>
                      {d?.shape.kind === "circle" ? (
                        <>
                          <Circle radius={d.shape.r * PX} fill={col + "33"} stroke={isSel ? "#B8860B" : col} strokeWidth={isSel ? 3 : 2} />
                          <Text text={d.icon} fontSize={Math.max(12, d.shape.r * PX * 1.1)} offsetX={Math.max(12, d.shape.r * PX * 1.1) / 2} offsetY={Math.max(12, d.shape.r * PX * 1.1) / 2} />
                          <Text text={label} y={d.shape.r * PX + 3} width={90} offsetX={45} align="center" fontSize={9} fontStyle="bold" fill={INK} fontFamily="Mukta, sans-serif" />
                        </>
                      ) : (() => {
                        const w = (d?.shape.kind === "rect" ? d.shape.w : 1) * PX;
                        const h = (d?.shape.kind === "rect" ? d.shape.h : 1) * PX;
                        const thin = h < 16;
                        return (
                          <>
                            <Rect x={-w / 2} y={-h / 2} width={w} height={h} fill={col + "26"} stroke={isSel ? "#B8860B" : col} strokeWidth={isSel ? 3 : 2} cornerRadius={2} />
                            {thin ? (
                              <Text text={`${d?.icon ?? ""} ${label}`} y={h / 2 + 3} width={Math.max(w, 90)} offsetX={Math.max(w, 90) / 2} align="center" fontSize={9} fontStyle="bold" fill={INK} fontFamily="Mukta, sans-serif" />
                            ) : (
                              <Text text={`${d?.icon ?? ""}\n${label}`} x={-w / 2} y={-h / 2} width={w} height={h} align="center" verticalAlign="middle" fontSize={Math.min(13, h / 3)} fontStyle="bold" fill={INK} fontFamily="Mukta, sans-serif" lineHeight={1.2} />
                            )}
                          </>
                        );
                      })()}
                      {locked && isSel && <Text text="🔒" x={8} y={-24} fontSize={12} />}
                    </Group>
                  );
                })}

                {/* tables with chairs */}
                {layout.tables.map((tb) => {
                  const r = tableRadiusM(tb.capacity) * PX;
                  const chairR = 0.2 * PX;
                  const isSel = selected === tb.id;
                  const flags = tableFlags(tb);
                  const fill = heatmap === "warmth" ? warmthColor(tb.warmth) : heatmap === "noise" ? noiseColor(tb.noise) : "#FFFFFF";
                  return (
                    <Group key={tb.id} x={tb.x * PX} y={tb.y * PX} draggable
                      onDragEnd={(e) => { const x = e.target.x() / PX, y = e.target.y() / PX; update((l) => ({ ...l, tables: l.tables.map((t) => t.id === tb.id ? { ...t, x: clampX(x), y: clampY(y) } : t) })); }}
                      onClick={(e) => { e.cancelBubble = true; setSelected(tb.id); }}
                      onTap={(e) => { e.cancelBubble = true; setSelected(tb.id); }}>
                      {Array.from({ length: tb.capacity }, (_, i) => {
                        const a = (i / tb.capacity) * Math.PI * 2 - Math.PI / 2;
                        return <Circle key={i} x={Math.cos(a) * (r + chairR * 0.9)} y={Math.sin(a) * (r + chairR * 0.9)} radius={chairR} fill="#FFFFFF" stroke={INK} strokeWidth={1} />;
                      })}
                      <Circle radius={r} fill="#FFFFFF" stroke={isSel ? "#B8860B" : INK} strokeWidth={isSel ? 3 : 1.4} />
                      {heatmap !== "off" && <Circle radius={r} fill={fill} listening={false} />}
                      <Text text={tb.label} width={r * 1.8} offsetX={r * 0.9} offsetY={heatmap !== "off" ? 12 : 8} align="center" wrap="none" ellipsis fontSize={Math.min(12, r / 2.6)} fontStyle="bold" fill={INK} fontFamily="Mukta, sans-serif" />
                      <Text text={heatmap === "warmth" ? `${tb.warmth}°` : heatmap === "noise" ? `${tb.noise} dB` : `${tb.capacity}`} width={r * 2} offsetX={r} offsetY={-4} align="center" fontSize={10} fill="#7A4B4F" fontFamily="Mukta, sans-serif" />
                      {flags.includes("warm") && <Text text="🔥" x={r * 0.45} y={-r - 6} fontSize={11} />}
                      {tb.accessible && <Text text="♿" x={-r * 0.45 - 11} y={-r - 6} fontSize={11} />}
                    </Group>
                  );
                })}
              </Layer>
            </Stage>

            {/* zoom controls + legend */}
            <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-gold-500/60 bg-cream-50 px-1 py-1 text-ink-900 shadow-pill">
              <button type="button" onClick={() => zoomBy(0.85)} className="kkb-focus h-7 w-7 rounded-full hover:bg-cream-200" aria-label="Zoom out">−</button>
              <span className="kkb-num w-12 text-center text-xs">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => zoomBy(1.15)} className="kkb-focus h-7 w-7 rounded-full hover:bg-cream-200" aria-label="Zoom in">+</button>
              <button type="button" onClick={() => { fitted.current = false; fit(); }} className="kkb-focus rounded-full px-2 text-xs font-semibold hover:bg-cream-200">{c.fit}</button>
            </div>
            {heatmap !== "off" && (
              <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full border border-gold-500/60 bg-cream-50 px-3 py-1.5 text-[11px] text-ink-900">
                {(heatmap === "warmth" ? [20, 45, 65, 90] : [10, 40, 60, 90]).map((v, i) => (
                  <span key={i} className="flex items-center gap-1">
                    <span className="h-3 w-3 rounded-full border border-ink-600/30" style={{ background: heatmap === "warmth" ? warmthColor(v) : noiseColor(v) }} />
                    {(heatmap === "warmth" ? c.legendW : c.legendN)[i]}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* ---- Inspector ---- */}
          <aside className="kkb-card-flat flex w-60 shrink-0 flex-col gap-3 overflow-y-auto p-4">
            {selTable ? (
              <>
                <Field label={c.name}>
                  <input value={selTable.label} onChange={(e) => update((l) => ({ ...l, tables: l.tables.map((t) => t.id === selTable.id ? { ...t, label: e.target.value } : t) }))}
                    className="kkb-paper kkb-focus block w-full px-2 py-1.5 text-sm text-ink-900" />
                </Field>
                <Field label={c.capacity}>
                  <input type="number" min={2} max={20} value={selTable.capacity}
                    onChange={(e) => update((l) => ({ ...l, tables: l.tables.map((t) => t.id === selTable.id ? { ...t, capacity: Math.max(2, Math.min(20, Number(e.target.value) || 2)) } : t) }))}
                    className="kkb-paper kkb-focus block w-full px-2 py-1.5 text-sm text-ink-900" />
                </Field>
                <label className="flex items-center gap-2 text-sm text-ink-900">
                  <input type="checkbox" checked={selTable.accessible} onChange={(e) => update((l) => ({ ...l, tables: l.tables.map((t) => t.id === selTable.id ? { ...t, accessible: e.target.checked } : t) }))}
                    className="kkb-focus h-4 w-4 accent-mehendi-600" />
                  ♿ {c.accessible}
                </label>
                <div className="space-y-2 rounded-input bg-cream-100 p-3 text-sm text-ink-900">
                  <Meter label={"🔥 " + c.warmth} v={selTable.warmth} color={warmthColor(Math.max(selTable.warmth, 60))} />
                  <Meter label={"🔊 " + c.noise} v={selTable.noise} color={noiseColor(Math.max(selTable.noise, 60))} />
                  {selTable.distanceToExit !== null && <div className="text-xs text-ink-600">🚪 {c.exit}: <b className="kkb-num text-ink-900">{selTable.distanceToExit} m</b></div>}
                </div>
                <Button variant="danger" onClick={() => { update((l) => ({ ...l, tables: l.tables.filter((t) => t.id !== selTable.id) })); setSelected(null); }}>{c.remove}</Button>
              </>
            ) : selFeature ? (
              <>
                <h3 className="font-display text-md text-ink-900">{FIXTURE_BY_TYPE[selFeature.type]?.icon} {name(selFeature.type)}</h3>
                <p className="text-xs text-ink-600">{FIXTURE_BY_TYPE[selFeature.type]?.effect[lang]}</p>
                <Field label={c.name}>
                  <input value={selFeature.label ?? ""} placeholder={name(selFeature.type)}
                    onChange={(e) => update((l) => ({ ...l, features: l.features.map((f) => f.id === selFeature.id ? { ...f, label: e.target.value || null } : f) }))}
                    className="kkb-paper kkb-focus block w-full px-2 py-1.5 text-sm text-ink-900" />
                </Field>
                <p className="rounded-input bg-cream-100 p-2 text-xs text-ink-600">{c.fixedNote}</p>
                <Button variant="danger" onClick={() => { update((l) => ({ ...l, features: l.features.filter((f) => f.id !== selFeature.id) })); setSelected(null); }}>{c.remove}</Button>
              </>
            ) : (
              <p className="text-sm text-ink-600">{c.selectHint}</p>
            )}

            <div className="mt-auto space-y-2 border-t border-cream-200 pt-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-gold-700">{c.hallSize}</h3>
              <div className="grid grid-cols-2 gap-2">
                <Field label={c.width}>
                  <input type="number" min={5} max={120} value={hall.widthM} onChange={(e) => setWidth(Number(e.target.value))}
                    className="kkb-paper kkb-focus block w-full px-2 py-1 text-sm text-ink-900" />
                </Field>
                <Field label={c.length}>
                  <input type="number" min={5} max={120} value={hall.heightM} disabled={!!plan}
                    onChange={(e) => update((l) => ({ ...l, hall: { ...l.hall, heightM: Math.max(5, Math.min(120, Number(e.target.value) || 5)) } }))}
                    className="kkb-paper kkb-focus block w-full px-2 py-1 text-sm text-ink-900 disabled:opacity-60" />
                </Field>
              </div>
              {plan && <p className="text-[11px] text-ink-600">{c.widthHint}</p>}
              {!plan && <p className="text-[11px] text-ink-600">{c.planHint}</p>}
              <label className="flex items-center gap-2 text-sm text-ink-900">
                <input type="checkbox" checked={!hall.indoor} onChange={(e) => update((l) => ({ ...l, hall: { ...l.hall, indoor: !e.target.checked } }))}
                  className="kkb-focus h-4 w-4 accent-mehendi-600" />
                {c.outdoor}
              </label>
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}

/* ------------------------------------------------------------------ small parts */
function PaletteButton({ item, onAdd, icon, title, sub }: { item: PaletteItem; onAdd: (i: PaletteItem) => void; icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <button type="button" draggable onDragStart={(e) => e.dataTransfer.setData("text/kkb-palette", JSON.stringify(item))}
      onClick={() => onAdd(item)}
      className="kkb-focus flex cursor-grab items-center gap-3 rounded-input border border-cream-200 bg-white px-2 py-1.5 text-left transition hover:-translate-y-0.5 hover:border-gold-500 active:cursor-grabbing">
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold leading-tight text-ink-900">{title}</span>
        {sub && <span className="block text-[11px] leading-tight text-ink-600">{sub}</span>}
      </span>
    </button>
  );
}

function TableGlyph({ seats }: { seats: number }) {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
      {Array.from({ length: seats }, (_, i) => {
        const a = (i / seats) * Math.PI * 2;
        return <circle key={i} cx={16 + Math.cos(a) * 12} cy={16 + Math.sin(a) * 12} r="2.6" fill="#fff" stroke={INK} strokeWidth="1" />;
      })}
      <circle cx="16" cy="16" r="8.5" fill="#fff" stroke={INK} strokeWidth="1.3" />
    </svg>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs text-ink-600"><span className="mb-1 block">{label}</span>{children}</label>;
}

function Meter({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs"><span>{label}</span><b className="kkb-num">{v}/100</b></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream-200"><div className="h-full rounded-full" style={{ width: `${v}%`, background: color }} /></div>
    </div>
  );
}
