/** 72 px side rail (design 4.1) with gold line icons, tooltips, badges and the jukebox at its foot. */
import type { ComponentType } from "react";
import { NavLink } from "react-router-dom";
import { motion } from "motion/react";
import { useT, type TKey } from "@/i18n/useT";
import { useUiStore } from "@/store/uiStore";
import { useWeddingParams } from "./useWeddingParams";
import { Jukebox } from "@/features/jukebox/Jukebox";
import {
  MonogramIcon,
  HomeIcon,
  GuestsIcon,
  GossipIcon,
  RulesIcon,
  HallIcon,
  SeatingIcon,
  ClashIcon,
  GearIcon,
} from "@/ui/icons";

interface NavItem {
  key: string;
  label: TKey;
  to: string | null;
  icon: ComponentType<{ size?: number; className?: string }>;
  badge?: number;
  clash?: boolean;
}

export function useNavItems(): NavItem[] {
  const { wid, eventId, snapshot } = useWeddingParams();
  const lastEvent = useUiStore((s) => (wid ? s.lastEventIdByWedding[wid] : undefined));
  const ev = eventId ?? lastEvent ?? snapshot?.events[0]?.id;
  const pendingRsvp =
    snapshot && ev ? Object.values(snapshot.rsvps[ev] ?? {}).filter((r) => r === "pending").length : 0;
  const proposed = snapshot?.rules.filter((r) => r.status === "proposed").length ?? 0;
  const clashes = snapshot?.openClashes.length ?? 0;
  const base = wid ? `/shaadi/${wid}` : null;
  return [
    { key: "home", label: "nav.overview", to: base, icon: HomeIcon },
    { key: "guests", label: "nav.guests", to: base && `${base}/guests`, icon: GuestsIcon, badge: pendingRsvp },
    { key: "gossip", label: "nav.gossip", to: base && `${base}/gossip`, icon: GossipIcon, badge: proposed },
    { key: "rules", label: "nav.rules", to: base && `${base}/rules`, icon: RulesIcon },
    { key: "hall", label: "nav.hall", to: base && ev ? `${base}/${ev}/hall` : null, icon: HallIcon },
    { key: "seating", label: "nav.seating", to: base && ev ? `${base}/${ev}/seating` : null, icon: SeatingIcon },
    { key: "clashes", label: "nav.clashes", to: base && `${base}/clashes`, icon: ClashIcon, badge: clashes, clash: true },
  ];
}

function RailLink({ item }: { item: NavItem }) {
  const t = useT();
  const Icon = item.icon;
  if (!item.to) {
    return (
      <span className="flex h-12 w-12 items-center justify-center text-gold-500/30" title={t(item.label)} aria-disabled="true">
        <Icon size={24} />
      </span>
    );
  }
  return (
    <NavLink
      to={item.to}
      end={item.key === "home"}
      aria-label={t(item.label)}
      className="kkb-focus group relative flex h-12 w-12 items-center justify-center rounded-full text-gold-500"
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <>
              <motion.span layoutId="kkb-rail-pill" className="absolute inset-0 rounded-full bg-gold-300/20 ring-1 ring-gold-300" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
              <span className="absolute -left-2.5 h-2 w-2 rounded-full bg-marigold-500" aria-hidden="true" />
            </>
          )}
          <Icon size={24} className={`relative transition group-hover:-translate-y-0.5 ${isActive ? "text-gold-300" : "group-hover:text-gold-300"}`} />
          {!!item.badge && (
            <motion.span
              key={item.badge}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 20 }}
              className={`absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full px-1 text-center text-[11px] font-bold leading-[18px] ${
                item.clash ? "bg-clash-500 text-cream-50 animate-pulseDot" : "bg-gold-300 text-ink-900"
              }`}
            >
              {item.badge}
            </motion.span>
          )}
          <span role="tooltip" className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-full bg-cream-50 px-3 py-1 font-quirky text-sm text-ink-900 opacity-0 shadow-pill transition group-hover:opacity-100 group-focus-visible:opacity-100">
            {t(item.label)}
          </span>
        </>
      )}
    </NavLink>
  );
}

export function SideRail() {
  const t = useT();
  const items = useNavItems();
  return (
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col items-center border-r border-gold-500 bg-velvet-900 py-4 md:flex">
      <NavLink to="/shaadiyan" aria-label={t("nav.home")} className="kkb-focus group relative mb-4 rounded-full text-gold-300">
        <MonogramIcon size={40} />
        <span role="tooltip" className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-full bg-cream-50 px-3 py-1 font-quirky text-sm text-ink-900 opacity-0 shadow-pill transition group-hover:opacity-100">
          {t("nav.home")}
        </span>
      </NavLink>
      <div className="flex flex-col items-center gap-2">
        {items.map((it) => (
          <RailLink key={it.key} item={it} />
        ))}
      </div>
      <div className="flex-1" />
      <RailLink item={{ key: "settings", label: "nav.settings", to: "/settings", icon: GearIcon }} />
      <div className="mt-4">
        <Jukebox />
      </div>
    </nav>
  );
}

/** Mobile bottom bar (design 4.5): 5 items. */
export function MobileBar() {
  const t = useT();
  const items = useNavItems();
  const pick = ["home", "guests", "seating", "clashes"].map((k) => items.find((i) => i.key === k)!);
  const short = (it: NavItem) => (it.key === "seating" ? "Baithak" : it.key === "home" ? "Ghar" : t(it.label).split(" · ")[0]);
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex h-16 items-center justify-around border-t border-gold-500 bg-velvet-900 md:hidden">
      {pick.map((it) => {
        const Icon = it.icon;
        return it.to ? (
          <NavLink key={it.key} to={it.to} end={it.key === "home"} className={({ isActive }) => `kkb-focus relative flex flex-col items-center text-[11px] ${isActive ? "text-gold-300" : "text-gold-500"}`}>
            <Icon size={22} />
            {short(it)}
            {!!it.badge && <span className={`absolute -top-1 right-0 rounded-full px-1 text-[10px] ${it.clash ? "bg-clash-500 text-cream-50" : "bg-gold-300 text-ink-900"}`}>{it.badge}</span>}
          </NavLink>
        ) : (
          <span key={it.key} className="flex flex-col items-center text-[11px] text-gold-500/30">
            <Icon size={22} />
            {short(it)}
          </span>
        );
      })}
      <NavLink to="/settings" className="kkb-focus flex flex-col items-center text-[11px] text-gold-500">
        <GearIcon size={22} />
        {t("nav.more")}
      </NavLink>
    </nav>
  );
}
