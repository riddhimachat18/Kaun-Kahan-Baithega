/**
 * Event tabs (design 4.4): accent-coloured pills with Devanagari labels, a seated-progress
 * ring and a clash dot; switching keeps the current screen and plays a curtain wipe.
 */
import { useLocation, useNavigate } from "react-router-dom";
import { EVENT_META, accentText } from "@/features/events";
import { useWeddingParams } from "./useWeddingParams";
import { useUiStore } from "@/store/uiStore";
import { toast } from "@/ui/toastStore";

function Ring({ pct, color }: { pct: number; color: string }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r={r} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <circle cx="9" cy="9" r={r} fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 9 9)" strokeLinecap="round" />
    </svg>
  );
}

export function EventTabs() {
  const { wid, eventId, snapshot } = useWeddingParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const setLastEvent = useUiStore((s) => s.setLastEvent);
  if (!wid || !snapshot) return null;
  const events = [...snapshot.events].sort((a, b) => a.order - b.order);
  const lastEvent = useUiStore.getState().lastEventIdByWedding[wid];
  const activeId = eventId ?? lastEvent ?? events[0]?.id;

  const go = (eid: string) => {
    setLastEvent(wid, eid);
    const parts = pathname.split("/").filter(Boolean); // shaadi, wid, [event], screen...
    if (eventId && parts[2] === eventId) {
      parts[2] = eid;
      navigate(`/${parts.join("/")}`);
    } else {
      navigate(`/shaadi/${wid}/${eid}/seating`);
    }
  };

  return (
    <div className="flex gap-2 overflow-x-auto px-4 pb-3 md:px-8" role="tablist" aria-label="Functions">
      {events.map((ev) => {
        const meta = EVENT_META[ev.type];
        const active = ev.id === activeId;
        const pct = ev.stats.attending ? Math.round((ev.stats.seated / ev.stats.attending) * 100) : 0;
        return (
          <button
            key={ev.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => go(ev.id)}
            className="kkb-focus relative flex shrink-0 items-center gap-2 rounded-full border-2 px-4 py-1.5 text-left transition"
            style={{
              borderColor: meta.accent,
              background: active ? meta.accent : "transparent",
              color: active ? accentText(ev.type) : "var(--kkb-gold-300)",
            }}
          >
            <Ring pct={pct} color={active ? accentText(ev.type) : meta.accent} />
            <span className="leading-tight">
              <span className="block text-sm font-semibold">{ev.label}</span>
              <span className="block font-quirky text-xs opacity-80" lang="hi">{ev.labelHi}</span>
            </span>
            {ev.stats.openClashes > 0 && <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full bg-clash-500 ring-2 ring-velvet-800" aria-label="has clashes" />}
          </button>
        );
      })}
      <button
        type="button"
        aria-label="Add event"
        onClick={() => toast({ kind: "info", title: "Naya function", body: "Event sheet (S5) agle step mein aayegi." })}
        className="kkb-focus shrink-0 rounded-full border-2 border-dashed border-gold-500 px-4 text-gold-300 hover:bg-velvet-600"
      >
        +
      </button>
    </div>
  );
}
