/**
 * One table on the Seating Board: avatar grid, fill counter, heatmap badges.
 * Drag target for dnd-kit; glows gold when dragging over (allowed) or mirchi (forbidden).
 */
import { useDroppable, useDraggable } from "@dnd-kit/core";
import { Avatar } from "@/ui/Avatar";
import { tableFlags } from "@/features/hallScores";

interface Guest {
  id: string; name: string; avatar: string; side: string;
  needs?: { wheelchair?: boolean; warmSeat?: boolean; quietSeat?: boolean };
}
interface Assignment { tableId: string; seat: number | null; locked: boolean; notified: boolean; }

interface TableCardProps {
  tableId: string;
  label: string;
  capacity: number;
  warmth: number;
  noise: number;
  accessible: boolean;
  guests: Guest[];
  assignments: Record<string, Assignment>;
  hasViolation: boolean;
  onGuestClick: (gid: string) => void;
  onTableClick: () => void;
  forbidden?: boolean;
}

export function TableCard({ tableId, label, capacity, warmth, noise, accessible, guests, assignments, hasViolation, onGuestClick, onTableClick, forbidden }: TableCardProps) {
  const { isOver, setNodeRef } = useDroppable({ id: tableId });
  const fill = guests.length;
  const flags = tableFlags({ warmth, noise, accessible });
  const isFull = fill >= capacity;
  const borderColor = isOver && !forbidden
    ? "border-gold-500 ring-2 ring-gold-500/50"
    : isOver && forbidden
      ? "border-clash-500 ring-2 ring-clash-500/50"
      : hasViolation
        ? "border-clash-500"
        : "border-gold-500/40";

  return (
    <div
      ref={setNodeRef}
      onClick={onTableClick}
      className={`kkb-card-flat relative cursor-pointer p-3 transition ${borderColor} ${isOver ? "scale-[1.02]" : ""}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-ink-900">{label}</span>
        <span className={`kkb-num rounded-full px-2 text-xs ${isFull ? "bg-clash-500 text-cream-50" : "bg-cream-200 text-ink-600"}`}>{fill}/{capacity}</span>
      </div>
      <div className="mt-1 flex flex-wrap gap-0.5">
        {flags.map((f) => (
          <span key={f} className="text-xs">{f === "warm" ? "🔥" : f === "quiet" ? "🤫" : f === "accessible" ? "♿" : ""}</span>
        ))}
        {hasViolation && <span className="ml-auto text-xs text-clash-500">!</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {guests.map((g) => (
          <CardGuest key={g.id} guest={g} stressed={hasViolation} locked={!!assignments[g.id]?.locked}
            notified={!!assignments[g.id]?.notified} onClick={() => onGuestClick(g.id)} />
        ))}
      </div>
    </div>
  );
}

function CardGuest({ guest, stressed, locked, notified, onClick }: { guest: Guest; stressed: boolean; locked: boolean; notified: boolean; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: guest.id });
  return (
    <button ref={setNodeRef} {...listeners} {...attributes} type="button" title={guest.name} aria-label={guest.name}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={`kkb-focus relative cursor-grab rounded-full active:cursor-grabbing ${isDragging ? "opacity-30" : ""}`}>
      <Avatar avatar={guest.avatar as "mummy"} name={guest.name} size={36} ring={guest.side as "ladkewale"} expression={stressed ? "stressed" : "happy"} />
      {locked && <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 text-[10px]">🔒</span>}
      {notified && <span className="pointer-events-none absolute -bottom-0.5 -left-0.5 text-[10px]">✅</span>}
    </button>
  );
}
