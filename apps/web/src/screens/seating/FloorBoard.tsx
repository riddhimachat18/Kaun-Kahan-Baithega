/**
 * Floor view of the Seating board: tables sit where they were placed in Mandap, with the
 * venue's uploaded floor plan faintly behind. Guests sit around each table; each table is
 * a dnd-kit drop target.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDroppable, useDraggable } from "@dnd-kit/core";
import { Avatar } from "@/ui/Avatar";
import { FIXTURE_BY_TYPE, tableRadiusM } from "../hall/fixtures";
import { loadFloorPlan, type FloorPlan } from "../hall/floorPlanStore";

interface Guest { id: string; name: string; avatar: string; side: string; }
interface Table { id: string; label: string; capacity: number; warmth: number; noise: number; accessible: boolean; x?: number; y?: number; }
interface Feature { id: string; type: string; x: number; y: number; label: string | null; }
interface Assignment { locked: boolean; notified: boolean; }

interface Props {
  wid: string; eventId: string;
  hall: { widthM: number; heightM: number };
  tables: Table[]; features: Feature[];
  seatedAt: (tableId: string) => Guest[];
  violating: Set<string>;
  assignments: Record<string, Assignment>;
  popoverGuest: string | null; popover: ReactNode;
  onGuestClick: (gid: string) => void; onBlank: () => void;
}

const PAD = 28;

export function FloorBoard({ wid, eventId, hall, tables, features, seatedAt, violating, assignments, popoverGuest, popover, onGuestClick, onBlank }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 900, h: 560 });
  const [plan, setPlan] = useState<FloorPlan | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  useEffect(() => { loadFloorPlan(wid, eventId).then((p) => setPlan(p ?? null)).catch(() => setPlan(null)); }, [wid, eventId]);

  const ppm = Math.max(8, Math.min((box.w - PAD * 2) / hall.widthM, (box.h - PAD * 2) / hall.heightM));
  const W = hall.widthM * ppm, H = hall.heightM * ppm;
  const ox = Math.max(PAD, (box.w - W) / 2), oy = Math.max(PAD, (box.h - H) / 2);

  return (
    <div ref={ref} className="relative h-full w-full overflow-auto" onClick={onBlank}>
      <div className="absolute rounded-md bg-[#FFFDF8] shadow-red" style={{ left: ox, top: oy, width: W, height: H }}>
        {plan && <img src={plan.dataUrl} alt="" className="pointer-events-none absolute inset-0 h-full w-full select-none" style={{ opacity: Math.min(plan.opacity, 0.45) }} />}
        <div className="pointer-events-none absolute inset-0 rounded-md border-2 border-[#3A0D12]" />

        {features.map((f) => {
          const d = FIXTURE_BY_TYPE[f.type];
          return (
            <span key={f.id} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#3A0D12]"
              style={{ left: f.x * ppm, top: f.y * ppm, borderColor: d?.color ?? "#3A0D12", background: (d?.color ?? "#3A0D12") + "22" }}>
              {d?.icon} {f.label || d?.name.en || f.type}
            </span>
          );
        })}

        {tables.map((tb) => (
          <FloorTable key={tb.id} table={tb} ppm={ppm} guests={seatedAt(tb.id)} violating={violating} assignments={assignments}
            popoverGuest={popoverGuest} popover={popover} onGuestClick={onGuestClick} />
        ))}
      </div>
    </div>
  );
}

function FloorTable({ table, ppm, guests, violating, assignments, popoverGuest, popover, onGuestClick }: {
  table: Table; ppm: number; guests: Guest[]; violating: Set<string>; assignments: Record<string, Assignment>;
  popoverGuest: string | null; popover: ReactNode; onGuestClick: (gid: string) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({ id: table.id });
  const r = Math.max(28, tableRadiusM(table.capacity) * ppm);
  const av = Math.max(20, Math.min(30, r * 0.62));
  const ring = r + av * 0.62;
  const bad = guests.some((g) => violating.has(g.id));
  const full = guests.length >= table.capacity;
  const hasPopover = popoverGuest && guests.some((g) => g.id === popoverGuest);

  return (
    <div className="absolute" style={{ left: (table.x ?? 0) * ppm, top: (table.y ?? 0) * ppm, zIndex: hasPopover ? 40 : isOver ? 30 : 1 }}>
      {/* drop area covering the table and its chairs */}
      <div ref={setNodeRef} className={`absolute rounded-full ${isOver ? "bg-gold-300/25" : ""}`}
        style={{ width: (ring + av / 2) * 2, height: (ring + av / 2) * 2, left: -(ring + av / 2), top: -(ring + av / 2) }} />
      {/* empty seat dots */}
      {Array.from({ length: table.capacity }, (_, i) => {
        const a = (i / table.capacity) * Math.PI * 2 - Math.PI / 2;
        const g = guests[i];
        const x = Math.cos(a) * ring, y = Math.sin(a) * ring;
        if (!g) {
          return <span key={i} className="absolute rounded-full border border-dashed border-[#7A4B4F] bg-white/80"
            style={{ width: av * 0.7, height: av * 0.7, left: x - av * 0.35, top: y - av * 0.35 }} />;
        }
        return (
          <SeatedGuest key={g.id} guest={g} size={av} left={x - av / 2} top={y - av / 2}
            stressed={violating.has(g.id)} locked={!!assignments[g.id]?.locked} onClick={() => onGuestClick(g.id)} />
        );
      })}
      {/* table top */}
      <div className={`absolute flex flex-col items-center justify-center rounded-full border-2 bg-white text-center transition ${
          isOver ? "scale-110 border-gold-500 ring-4 ring-gold-500/40" : bad ? "border-clash-500 ring-2 ring-clash-500/40" : "border-[#3A0D12]"}`}
        style={{ width: r * 2, height: r * 2, left: -r, top: -r }}>
        <span className="max-w-full truncate px-0.5 text-[10px] font-bold leading-tight text-[#3A0D12]" title={table.label}>{table.label.replace(/^Table\s+/i, "T")}</span>
        <span className={`kkb-num text-[10px] leading-tight ${full ? "font-bold text-clash-500" : "text-[#7A4B4F]"}`}>{guests.length}/{table.capacity}</span>
        {(table.accessible || table.warmth >= 70) && <span className="text-[9px] leading-none">{table.accessible ? "♿" : ""}{table.warmth >= 70 ? "🔥" : ""}</span>}
      </div>
      {hasPopover && <div className="absolute" style={{ left: ring + av / 2 + 4, top: -40 }} onClick={(e) => e.stopPropagation()}>{popover}</div>}
    </div>
  );
}

/** A seated guest: click for details, drag onto another table to move them. */
function SeatedGuest({ guest, size, left, top, stressed, locked, onClick }: {
  guest: Guest; size: number; left: number; top: number; stressed: boolean; locked: boolean; onClick: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: guest.id });
  return (
    <button ref={setNodeRef} {...listeners} {...attributes} type="button" title={guest.name} aria-label={guest.name}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`kkb-focus group absolute cursor-grab rounded-full transition hover:z-20 hover:scale-125 active:cursor-grabbing ${isDragging ? "opacity-30" : ""}`}
      style={{ left, top, width: size, height: size }}>
      <Avatar avatar={guest.avatar as "mummy"} name={guest.name} size={size} ring={guest.side as "ladkewale"} expression={stressed ? "stressed" : "happy"} />
      {locked && <span className="pointer-events-none absolute -bottom-1 -right-1 text-[9px]">🔒</span>}
      <span className="pointer-events-none absolute left-1/2 top-full z-30 mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded-full bg-ink-900 px-2 py-0.5 text-[10px] font-semibold text-cream-50 group-hover:block">{guest.name}</span>
    </button>
  );
}
