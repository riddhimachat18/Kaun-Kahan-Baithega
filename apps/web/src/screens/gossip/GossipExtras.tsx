/**
 * Supporting panels that fill out S10 Gup-Shup: a hero banner with chatting chibis and
 * counters, the three-step "how it works" strip, tappable example bubbles that fill the
 * text box, and a preview of rules already made pakka. Copy lives here (both languages)
 * so this screen's extras do not collide with other screens' edits to the i18n files.
 */
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { Avatar, type AvatarKey } from "@/ui/Avatar";
import { MandalaCorner, GotaBorder } from "@/ui/motifs";
import { useUiStore } from "@/store/uiStore";
import type { Rule, Schemas } from "@/store/shaadiStore";

type Guest = Schemas["Guest"];

const COPY = {
  hinglish: {
    heroTitle: "Ghar ki gup-shup, seating ke niyam",
    heroBody: "Mummy, Nani ya Bua jo bhi bolein, record karo ya likh do. Hum usse seating ke niyam bana denge.",
    notes: "gup-shup",
    pakka: "niyam pakke",
    waiting: "niyam baaki",
    how: "Kaise kaam karta hai",
    step1: "Bolo ya likho",
    step1b: "Hinglish chalegi, naam ya rishta dono",
    step2: "Hum samjhenge",
    step2b: "Naam pehchaan kar niyam banenge",
    step3: "Pakka karo",
    step3b: "Ek tap mein haan ya naa",
    examples: "Aise bolo",
    examplesHint: "Kisi bhi bubble par tap karo, text box mein aa jayega",
    preview: "Ab tak ke pakke niyam",
    previewEmpty: "Abhi koi niyam pakka nahi. Pehli gup-shup bhejo!",
    seeAll: "Saare niyam dekho →",
    waitingBanner: "niyam aapki haan ka intezaar kar rahe hain",
    hard: "Zaroori",
    soft: "Ho sake to",
    bubbleSays: "bol rahi hain",
  },
  en: {
    heroTitle: "Family gossip, turned into seating rules",
    heroBody: "Record or type whatever Mummy, Nani or Bua says. We turn it into seating rules.",
    notes: "gossip notes",
    pakka: "rules confirmed",
    waiting: "rules waiting",
    how: "How it works",
    step1: "Speak or type",
    step1b: "Hinglish is fine, names or relations",
    step2: "We understand it",
    step2b: "Names are matched and rules drafted",
    step3: "Confirm",
    step3b: "One tap to accept or reject",
    examples: "Try saying",
    examplesHint: "Tap any bubble to put it in the text box",
    preview: "Rules confirmed so far",
    previewEmpty: "No rules confirmed yet. Send your first gossip!",
    seeAll: "See all rules →",
    waitingBanner: "rules are waiting for your yes",
    hard: "Must",
    soft: "If possible",
    bubbleSays: "says",
  },
} as const;

export function useGossipCopy() {
  const lang = useUiStore((s) => s.prefs.lang);
  return COPY[lang];
}

/* ------------------------------------------------------------------ hero banner */

const HERO_CAST: { avatar: AvatarKey; line: string; delay: number }[] = [
  { avatar: "mummy", line: "Sharma ji ko door bithana!", delay: 0 },
  { avatar: "dadi", line: "Mujhe heater ke paas", delay: 0.6 },
  { avatar: "ladki", line: "Pinky mere saath", delay: 1.2 },
];

export function GossipHero({ notes, pakka, waiting }: { notes: number; pakka: number; waiting: number }) {
  const c = useGossipCopy();
  const reduced = useUiStore((s) => s.prefs.reducedMotion);
  return (
    <section className="kkb-card relative overflow-hidden p-6 lg:col-span-2">
      <MandalaCorner pos="tl" />
      <MandalaCorner pos="br" />
      <GotaBorder edge="bottom" />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <h2 className="font-display text-q1 text-ink-900">{c.heroTitle}</h2>
          <p className="mt-2 text-md text-ink-600">{c.heroBody}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Stat n={notes} label={c.notes} tone="text-gold-700" />
            <Stat n={pakka} label={c.pakka} tone="text-mehendi-600" />
            <Stat n={waiting} label={c.waiting} tone={waiting ? "text-marigold-500" : "text-ink-600"} />
          </div>
        </div>
        <div className="flex items-end justify-center gap-4 lg:gap-6" aria-hidden="true">
          {HERO_CAST.map((p) => (
            <div key={p.avatar} className="flex w-32 flex-col items-center gap-2">
              <motion.div
                className="relative w-full rounded-2xl border border-gold-500 bg-cream-100 px-2.5 py-1.5 text-center font-hand text-sm leading-snug text-ink-900 shadow-pill after:absolute after:left-1/2 after:top-full after:-ml-1.5 after:border-[6px] after:border-transparent after:border-t-gold-500 after:content-['']"
                initial={reduced ? false : { opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: p.delay, duration: 0.35 }}
              >
                {p.line}
              </motion.div>
              <motion.div
                animate={reduced ? undefined : { y: [0, -4, 0] }}
                transition={{ repeat: Infinity, duration: 1.6, delay: p.delay }}
              >
                <Avatar avatar={p.avatar} name={p.avatar} size={76} ring="both" />
              </motion.div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Stat({ n, label, tone }: { n: number; label: string; tone: string }) {
  return (
    <span className="inline-flex items-baseline gap-2 rounded-full bg-cream-100 px-4 py-1.5">
      <b className={`kkb-num font-display text-q2 ${tone}`}>{n}</b>
      <span className="text-sm text-ink-600">{label}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ how it works */

export function HowItWorks() {
  const c = useGossipCopy();
  const steps = [
    { n: 1, title: c.step1, body: c.step1b, icon: "🎙" },
    { n: 2, title: c.step2, body: c.step2b, icon: "🧠" },
    { n: 3, title: c.step3, body: c.step3b, icon: "✅" },
  ];
  return (
    <section aria-label={c.how} className="grid gap-3 sm:grid-cols-3 lg:col-span-2">
      {steps.map((s, i) => (
        <div key={s.n} className="relative flex items-center gap-3 rounded-card border border-gold-500/60 bg-velvet-800/60 px-4 py-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gold-500 text-lg" aria-hidden="true">
            {s.icon}
          </span>
          <span>
            <span className="block font-quirky text-md text-gold-300">
              {s.n}. {s.title}
            </span>
            <span className="block text-xs text-gold-300/75">{s.body}</span>
          </span>
          {i < steps.length - 1 && (
            <span aria-hidden="true" className="absolute -right-3 top-1/2 hidden -translate-y-1/2 text-gold-500 sm:block">
              ➜
            </span>
          )}
        </div>
      ))}
    </section>
  );
}

/* ------------------------------------------------------------------ example bubbles */

const EXAMPLES: { avatar: AvatarKey; who: string; text: string }[] = [
  { avatar: "mummy", who: "Mummy", text: "Sharma uncle ko Gupta ji se door rakhna, dono ki baat band hai." },
  { avatar: "dadi", who: "Nani", text: "Nani ko heater ke paas bithana, unke ghutne kharab hain." },
  { avatar: "ladki", who: "Didi", text: "Ho sake to Pinky aur Bunty ko saath bitha dena." },
  { avatar: "papa", who: "Papa", text: "Tauji ko DJ ke paas mat bithana, unhe shor pasand nahi." },
  { avatar: "mummy", who: "Mummy", text: "Bachche apni mummy ke saath hi baithenge." },
  { avatar: "dada", who: "Dada ji", text: "Sudha bua ko wheelchair wali table chahiye, darwaze ke paas." },
];

export function ExampleBubbles({ onPick }: { onPick: (text: string) => void }) {
  const c = useGossipCopy();
  return (
    <section className="kkb-card relative p-6">
      <MandalaCorner pos="tr" size={64} />
      <h3 className="font-quirky text-q3 text-ink-900">{c.examples}</h3>
      <p className="text-xs text-ink-600">{c.examplesHint}</p>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {EXAMPLES.map((e, i) => (
          <li key={i}>
            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onPick(e.text)}
              className="kkb-focus flex w-full items-start gap-3 rounded-input p-2 text-left hover:bg-cream-100"
            >
              <Avatar avatar={e.avatar} name={e.who} size={40} />
              <span className="relative flex-1 rounded-2xl rounded-tl-sm border border-cream-200 bg-cream-100 px-3 py-2">
                <span className="block text-[11px] font-semibold uppercase tracking-wide text-gold-700">
                  {e.who} {c.bubbleSays}
                </span>
                <span className="block font-hand text-md leading-snug text-ink-900">“{e.text}”</span>
              </span>
            </motion.button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ rules preview */

export function RulesPreview({ wid, rules, guests }: { wid: string; rules: Rule[]; guests: Guest[] }) {
  const c = useGossipCopy();
  const lang = useUiStore((s) => s.prefs.lang);
  const byId = new Map(guests.map((g) => [g.id, g]));
  const active = rules.filter((r) => r.status === "active").slice(-6).reverse();
  const waiting = rules.filter((r) => r.status === "proposed").length;
  return (
    <section className="kkb-card relative p-6">
      <GotaBorder edge="bottom" />
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-quirky text-q3 text-ink-900">{c.preview}</h3>
        <Link to={`/shaadi/${wid}/rules`} className="kkb-focus text-sm text-peacock-600 hover:underline">
          {c.seeAll}
        </Link>
      </div>
      {waiting > 0 && (
        <p className="mt-3 rounded-input bg-marigold-500/15 px-3 py-2 text-sm text-ink-900">
          <b className="kkb-num">{waiting}</b> {c.waitingBanner}
        </p>
      )}
      {active.length === 0 ? (
        <p className="mt-4 text-sm text-ink-600">{c.previewEmpty}</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {active.map((r) => {
            const people = r.subjects
              .filter((s) => s.kind === "guest")
              .map((s) => byId.get(s.id))
              .filter(Boolean) as Guest[];
            const text = (lang === "en" ? r.reasonTextEn : undefined) ?? r.reasonText ?? r.type;
            return (
              <li key={r.id} className="flex items-center gap-3 rounded-input bg-cream-100 px-3 py-2">
                <span className="flex -space-x-2">
                  {people.slice(0, 3).map((g) => (
                    <Avatar key={g.id} avatar={g.avatar} name={g.name} size={30} />
                  ))}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{text}</span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    r.strength === "hard" ? "bg-velvet-500 text-cream-50" : "bg-cream-200 text-ink-600"
                  }`}
                >
                  {r.strength === "hard" ? c.hard : c.soft}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
