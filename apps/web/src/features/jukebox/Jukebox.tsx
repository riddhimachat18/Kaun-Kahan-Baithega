/**
 * Band Baaja jukebox at the foot of the rail (design 4.2, 7.2 #33): a vinyl record with
 * a gold tonearm that spins up when playing and slows to a stop over 600 ms; click opens
 * a tray with track info, controls, mood tabs, a shehnai volume slider and band mode.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { usePlayer } from "./player";
import { useUiStore, type Mood } from "@/store/uiStore";
import { useT } from "@/i18n/useT";
import { Avatar } from "@/ui/Avatar";
import { Dhol, Shehnai } from "@/ui/motifs";
import { PlayIcon, PauseIcon, NextIcon, PrevIcon, CloseIcon } from "@/ui/icons";

const MOODS: Mood[] = ["all", "baraat", "sangeet", "shehnai", "mehendi"];

function useSpin(playing: boolean, reduced: boolean) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (reduced) return;
    let angle = 0;
    let velocity = 0;
    let last = performance.now();
    let raf = 0;
    const target = () => (playing ? 200 : 0); // 33⅓ rpm ≈ 200°/s
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const goal = target();
      const rate = 200 / 0.6; // reach full speed or stop in 600 ms
      velocity = goal > velocity ? Math.min(goal, velocity + rate * dt) : Math.max(goal, velocity - rate * dt);
      angle = (angle + velocity * dt) % 360;
      if (ref.current) ref.current.style.transform = `rotate(${angle}deg)`;
      if (velocity > 0 || goal > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, reduced]);
  return ref;
}

function Record({ size, playing, reduced }: { size: number; playing: boolean; reduced: boolean }) {
  const discRef = useSpin(playing, reduced);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg ref={discRef} viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
        <circle cx="24" cy="24" r="23" fill="var(--kkb-vinyl)" stroke="var(--kkb-gold-500)" strokeWidth="1" />
        {[19, 16, 13].map((r) => (
          <circle key={r} cx="24" cy="24" r={r} fill="none" stroke="var(--kkb-gold-700)" strokeWidth="0.5" opacity="0.7" />
        ))}
        <circle cx="24" cy="24" r="8" fill="var(--kkb-rani-500)" />
        <path d="M20 24h8M24 20v8" stroke="var(--kkb-gold-300)" strokeWidth="1" opacity="0.8" />
        <circle cx="24" cy="24" r="1.6" fill="var(--kkb-cream-50)" />
      </svg>
      {/* tonearm: drops on play, lifts 18° on pause (300 ms) */}
      <svg
        viewBox="0 0 48 48"
        width={size}
        height={size}
        aria-hidden="true"
        className="absolute inset-0 transition-transform duration-300"
        style={{ transformOrigin: "88% 10%", transform: playing ? "rotate(0deg)" : "rotate(-18deg)" }}
      >
        <circle cx="42" cy="5" r="3" fill="var(--kkb-gold-500)" />
        <path d="M42 5 L34 30 L30 33" stroke="var(--kkb-gold-300)" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      {playing && !reduced && (
        <span aria-hidden="true" className="pointer-events-none absolute -right-1 -top-2 text-gold-300">
          <span className="kkb-note absolute text-sm">♪</span>
          <span className="kkb-note absolute left-2 text-xs" style={{ animationDelay: "0.8s" }}>♫</span>
          <span className="kkb-note absolute left-1 text-sm" style={{ animationDelay: "1.6s" }}>♪</span>
        </span>
      )}
    </div>
  );
}

function Band({ size }: { size: number }) {
  return (
    <div className="flex items-end gap-0.5" style={{ height: size }} aria-hidden="true">
      {(["munna", "ladka", "papa"] as const).map((k, i) => (
        <span key={k} className="kkb-bob inline-block" style={{ animationDelay: `${i * 0.12}s` }}>
          <Avatar avatar={k} name={k} size={Math.round(size / 2.2)} />
        </span>
      ))}
    </div>
  );
}

export function Jukebox({ floating = false }: { floating?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { tracks, playing, canResume, loadTracks, toggle, play, next, setVolume, setMood } = usePlayer();
  const jukebox = useUiStore((s) => s.jukebox);
  const reduced = useUiStore((s) => s.prefs.reducedMotion);
  const sound = useUiStore((s) => s.prefs.sound);
  const setJukebox = useUiStore((s) => s.setJukebox);

  useEffect(() => {
    void loadTracks();
  }, [loadTracks]);

  const current = tracks.find((tr) => tr.id === jukebox.trackId) ?? tracks[0];
  const pool = jukebox.mood === "all" ? tracks : tracks.filter((tr) => tr.mood === jukebox.mood);
  const size = floating ? 56 : 48;

  return (
    <div className={floating ? "fixed bottom-20 right-4 z-30 md:hidden" : "relative"}>
      <button
        type="button"
        aria-label={`${t("jukebox.title")}: ${playing ? t("jukebox.pause") : t("jukebox.play")}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
        className="kkb-focus relative rounded-full transition hover:-translate-y-0.5"
      >
        {jukebox.bandMode && playing ? <Band size={size} /> : <Record size={size} playing={playing && !reduced} reduced={reduced} />}
        {reduced && playing && <span className="absolute -right-1 -top-1 text-xs text-gold-300">♫</span>}
      </button>

      {canResume && !playing && !open && (
        <button
          type="button"
          onClick={() => play()}
          className="kkb-focus absolute bottom-1 left-full ml-3 whitespace-nowrap rounded-full bg-cream-50 px-3 py-1 text-xs text-ink-900 shadow-pill"
        >
          {t("jukebox.resume")}
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, x: floating ? 0 : -12, y: floating ? 12 : 0 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            exit={{ opacity: 0, x: floating ? 0 : -12, y: floating ? 12 : 0 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className={`kkb-card absolute z-40 w-[300px] p-5 text-ink-900 ${floating ? "bottom-full right-0 mb-3" : "bottom-0 left-full ml-4"}`}
            role="dialog"
            aria-label={t("jukebox.title")}
          >
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 font-quirky text-q3">
                <Dhol size={22} /> {t("jukebox.title")}
              </p>
              <button type="button" onClick={() => setOpen(false)} aria-label={t("common.close")} className="kkb-focus rounded-full p-1 text-ink-600 hover:bg-cream-100">
                <CloseIcon size={18} />
              </button>
            </div>

            {current ? (
              <div className="mt-3">
                <p className="font-body text-md font-semibold">{current.title}</p>
                <p className="font-quirky text-md text-gold-700" lang="hi">{current.titleHi}</p>
                <span className="mt-1 inline-block rounded-full bg-cream-200 px-2 py-0.5 text-xs capitalize">{current.mood}</span>
              </div>
            ) : (
              <p className="mt-3 text-sm text-ink-600">{t("jukebox.empty")}</p>
            )}

            <div className="mt-4 flex items-center justify-center gap-4">
              <button type="button" aria-label={t("jukebox.prev")} onClick={() => next(-1)} className="kkb-focus rounded-full p-2 hover:bg-cream-100">
                <PrevIcon size={20} />
              </button>
              <button
                type="button"
                aria-label={playing ? t("jukebox.pause") : t("jukebox.play")}
                onClick={toggle}
                className="kkb-focus flex h-12 w-12 items-center justify-center rounded-full bg-gold-500 text-ink-900 shadow-pill"
              >
                {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
              </button>
              <button type="button" aria-label={t("jukebox.next")} onClick={() => next(1)} className="kkb-focus rounded-full p-2 hover:bg-cream-100">
                <NextIcon size={20} />
              </button>
            </div>

            <label className="mt-4 flex items-center gap-3 text-sm text-ink-600">
              <Shehnai size={22} />
              <span className="sr-only">{t("jukebox.volume")}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sound ? jukebox.volume : 0}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="kkb-range kkb-focus w-full"
                aria-label={t("jukebox.volume")}
              />
            </label>

            <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Mood">
              {MOODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={jukebox.mood === m}
                  onClick={() => setMood(m)}
                  className={`kkb-focus rounded-full px-3 py-1 text-xs ${jukebox.mood === m ? "bg-rani-500 text-cream-50" : "bg-cream-100 text-ink-900 hover:bg-cream-200"}`}
                >
                  {t(`jukebox.mood.${m}` as "jukebox.mood.all")}
                </button>
              ))}
            </div>

            {pool.length > 0 && (
              <ul className="mt-3 max-h-32 space-y-1 overflow-y-auto">
                {pool.map((tr) => (
                  <li key={tr.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setJukebox({ positionSec: 0 });
                        play(tr.id);
                      }}
                      className={`kkb-focus flex w-full justify-between rounded-input px-2 py-1 text-left text-sm hover:bg-cream-100 ${tr.id === current?.id ? "font-semibold text-gold-700" : ""}`}
                    >
                      <span>{tr.title}</span>
                      <span className="kkb-num text-ink-600">
                        {Math.floor(tr.durationSec / 60)}:{String(tr.durationSec % 60).padStart(2, "0")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <label className="mt-4 flex cursor-pointer items-center justify-between rounded-input bg-cream-100 px-3 py-2 text-sm">
              <span className="font-quirky">{t("jukebox.band")}</span>
              <input
                type="checkbox"
                checked={jukebox.bandMode}
                onChange={(e) => setJukebox({ bandMode: e.target.checked })}
                className="kkb-focus h-4 w-4 accent-[var(--kkb-rani-500)]"
              />
            </label>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
