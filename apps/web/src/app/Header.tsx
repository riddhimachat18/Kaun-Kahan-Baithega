/** Header (design 4.3): swaying toran, shaadi title in Rozha One, breadcrumb, save pill. */
import { useLocation } from "react-router-dom";
import { Toran } from "@/ui/motifs";
import { SavePill } from "@/ui/SavePill";
import { useWeddingParams } from "./useWeddingParams";

const SCREEN_NAMES: Record<string, string> = {
  guests: "Mehmaan",
  import: "Sabko ek saath",
  families: "Khandaan",
  gossip: "Gup-Shup",
  rules: "Niyam",
  hall: "Mandap",
  seating: "Kaun Kahan Baithega",
  late: "Der se aaye mehmaan",
  diff: "Kya badla",
  plans: "Purane plan",
  export: "Bhejo",
  clashes: "Pange",
};

export function Header({ title, titleHi }: { title?: string; titleHi?: string }) {
  const { pathname } = useLocation();
  const { eventId, snapshot } = useWeddingParams();
  const event = snapshot?.events.find((e) => e.id === eventId);
  const parts = pathname.split("/").filter(Boolean);
  const screen = [...parts].reverse().find((p) => SCREEN_NAMES[p]);
  const crumb = [event?.label, screen ? SCREEN_NAMES[screen] : snapshot ? "Ghar" : undefined].filter(Boolean).join(" · ");

  return (
    <header className="relative">
      {/* key = route so the toran sways once on every route change (design 7.2 #7) */}
      <div key={pathname} className="origin-top">
        <Toran />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-4 px-4 pb-2 md:px-8">
        <div>
          <h1 className="font-display text-h2 text-gold-300">
            {snapshot?.wedding.title ?? title}
            {titleHi && <span className="ml-3 font-quirky text-q3 text-marigold-500" lang="hi">{titleHi}</span>}
          </h1>
          {crumb && <p className="text-sm text-gold-300/80">{crumb}</p>}
        </div>
        <SavePill />
      </div>
    </header>
  );
}
