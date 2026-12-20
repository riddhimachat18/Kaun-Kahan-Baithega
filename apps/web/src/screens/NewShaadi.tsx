/**
 * S3 New Shaadi (design 6.3): the "_____ ki Shaadi" blank with a diya cursor, details,
 * event chips, then the शुभ विवाह stamp with marigold petals. The draft survives closing
 * the modal or reloading (UI state "newShaadi").
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import type { components } from "@kkb/contract/types";
import { Modal } from "@/ui/Modal";
import { Button } from "@/ui/Button";
import { Avatar, type AvatarKey } from "@/ui/Avatar";
import { Diya } from "@/ui/motifs";
import { Petals } from "@/ui/Petals";
import { useT } from "@/i18n/useT";
import { useUiStore } from "@/store/uiStore";
import { useShaadiStore, type Wedding, type ShaadiEvent } from "@/store/shaadiStore";
import { cacheWeddings } from "@/store/loaders";
import { idbSet, KEYS } from "@/store/persist";
import { rawRequest, isApiError, newUuid } from "@/api/client";
import { EVENT_META, EVENT_ORDER, DEFAULT_EVENTS, accentText, type EventType } from "@/features/events";

type Snapshot = components["schemas"]["SnapshotResponse"];

interface Draft {
  step: 1 | 2 | 3;
  blank: string;
  date: string;
  city: string;
  ladkewale: string;
  ladkiwale: string;
  cover: AvatarKey;
  events: EventType[];
  key: string;
}

const AVATARS: AvatarKey[] = ["dada", "dadi", "papa", "mummy", "ladka", "ladki", "munna", "munni"];
const PLACEHOLDERS = ["Riya", "Kabir aur Meera", "Pinky", "Bunty"];

const freshDraft = (): Draft => ({
  step: 1,
  blank: "",
  date: "",
  city: "",
  ladkewale: "",
  ladkiwale: "",
  cover: "ladki",
  events: DEFAULT_EVENTS,
  key: newUuid(),
});

export function NewShaadi({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const stored = useUiStore((s) => s.drafts.newShaadi as Draft | undefined);
  const setDraft = useUiStore((s) => s.setDraft);
  const clearDraft = useUiStore((s) => s.clearDraft);
  const draft = stored ?? freshDraft();
  const update = (patch: Partial<Draft>) => setDraft("newShaadi", { ...draft, ...patch });

  const [shake, setShake] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [ph, setPh] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || draft.blank) return;
    const id = window.setInterval(() => setPh((n) => (n + 1) % PLACEHOLDERS.length), 2000);
    return () => window.clearInterval(id);
  }, [open, draft.blank]);

  const cleanBlank = draft.blank.trim().replace(/\s*ki\s+shaadi$/i, "");

  const next = () => {
    if (draft.step === 1 && !cleanBlank) {
      setError(t("new.empty"));
      setShake((n) => n + 1);
      inputRef.current?.focus();
      return;
    }
    setError(null);
    update({ step: (Math.min(3, draft.step + 1) as Draft["step"]), blank: cleanBlank });
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await rawRequest<{ wedding: Wedding; events: ShaadiEvent[] }>(
        "POST",
        "/weddings",
        {
          blank: cleanBlank,
          date: draft.date || undefined,
          city: draft.city || undefined,
          sides: {
            ladkewale: { label: draft.ladkewale ? `${draft.ladkewale} parivaar` : "Ladkewale" },
            ladkiwale: { label: draft.ladkiwale ? `${draft.ladkiwale} parivaar` : "Ladkiwale" },
          },
          events: EVENT_ORDER.filter((e) => draft.events.includes(e)),
          coverAvatar: draft.cover,
        },
        { "Idempotency-Key": draft.key },
      );
      const store = useShaadiStore.getState();
      store.upsertWedding(res.wedding);
      cacheWeddings();
      // Seed an empty snapshot so the Wedding Home renders instantly, then the server copy replaces it.
      const snap: Snapshot = {
        wedding: res.wedding,
        events: res.events,
        guests: [],
        families: [],
        rules: [],
        rsvps: Object.fromEntries(res.events.map((e) => [e.id, {}])),
        layouts: {},
        currentPlans: {},
        openClashes: [],
        serverTime: new Date().toISOString(),
      };
      store.setSnapshot(res.wedding.id, snap, true);
      void idbSet(KEYS.snapshot(res.wedding.id), snap);
      setStamped(true);
      window.setTimeout(() => {
        clearDraft("newShaadi");
        setStamped(false);
        navigate(`/shaadi/${res.wedding.id}`);
      }, 1500);
    } catch (e) {
      setError(isApiError(e) ? (e.code === "DUPLICATE" ? t("new.duplicate") : e.messageHi) : t("error.page"));
      if (isApiError(e) && e.code === "DUPLICATE") update({ step: 1, key: newUuid() });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} width={680} labelledBy="kkb-new-title">
      <div className="relative">
        <div className="flex items-center justify-between">
          <h2 id="kkb-new-title" className="font-display text-q1 text-ink-900">
            {t("new.title")} <span className="font-quirky text-q3 text-gold-700" lang="hi">{t("new.titleHi")}</span>
          </h2>
          <div className="mr-10 flex gap-1" aria-label={`Step ${draft.step} of 3`}>
            {[1, 2, 3].map((n) => (
              <span key={n} className={n <= draft.step ? "" : "opacity-30 grayscale"}>
                <Diya size={22} />
              </span>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          {draft.step === 1 && (
            <motion.div key="s1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="py-10">
              <motion.label
                key={shake}
                animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : undefined}
                transition={{ duration: 0.36 }}
                className="flex flex-wrap items-end justify-center gap-3 font-display text-h1 text-ink-900 md:text-hero"
              >
                <span className="relative inline-flex items-end">
                  <input
                    ref={inputRef}
                    data-autofocus
                    value={draft.blank}
                    maxLength={40}
                    onChange={(e) => update({ blank: e.target.value })}
                    onKeyDown={(e) => e.key === "Enter" && next()}
                    placeholder={PLACEHOLDERS[ph]}
                    aria-label="Kiski shaadi? (name)"
                    size={Math.max(6, draft.blank.length + 1)}
                    className={`kkb-focus border-b-[3px] bg-transparent px-1 text-center font-hand text-h2 text-ink-900 caret-transparent placeholder:text-ink-600/40 md:text-h1 ${
                      draft.blank ? "border-solid border-gold-500" : "border-dashed border-gold-500"
                    }`}
                  />
                  <span className="pointer-events-none absolute -right-3 bottom-2" aria-hidden="true">
                    <Diya size={22} flameOnly />
                  </span>
                </span>
                <motion.span layout transition={{ type: "spring", stiffness: 400, damping: 30 }}>
                  {t("new.kiShaadi")}
                </motion.span>
              </motion.label>
              {error && <p role="alert" className="mt-4 text-center text-md text-clash-500">{error}</p>}
            </motion.div>
          )}

          {draft.step === 2 && (
            <motion.div key="s2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="grid gap-4 py-6 md:grid-cols-2">
              <p className="font-quirky text-q3 text-ink-900 md:col-span-2">{t("new.step2")}</p>
              <label className="text-sm text-ink-600">
                {t("new.date")}
                <input type="date" value={draft.date} onChange={(e) => update({ date: e.target.value })} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
              </label>
              <label className="text-sm text-ink-600">
                {t("new.city")}
                <input value={draft.city} onChange={(e) => update({ city: e.target.value })} placeholder="Jaipur" className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
              </label>
              <label className="text-sm text-ink-600">
                {t("new.ladkewale")}
                <span className="mt-1 flex items-center gap-2">
                  <input value={draft.ladkewale} onChange={(e) => update({ ladkewale: e.target.value })} placeholder="Malhotra" className="kkb-paper kkb-focus block w-full px-3 py-2 text-md text-ink-900" />
                  <span className="text-md text-ink-900">{t("new.parivaar")}</span>
                </span>
              </label>
              <label className="text-sm text-ink-600">
                {t("new.ladkiwale")}
                <span className="mt-1 flex items-center gap-2">
                  <input value={draft.ladkiwale} onChange={(e) => update({ ladkiwale: e.target.value })} placeholder="Sharma" className="kkb-paper kkb-focus block w-full px-3 py-2 text-md text-ink-900" />
                  <span className="text-md text-ink-900">{t("new.parivaar")}</span>
                </span>
              </label>
              <fieldset className="md:col-span-2">
                <legend className="text-sm text-ink-600">{t("new.cover")}</legend>
                <div className="mt-2 grid grid-cols-8 gap-2">
                  {AVATARS.map((a) => (
                    <motion.button
                      key={a}
                      type="button"
                      aria-pressed={draft.cover === a}
                      onClick={() => update({ cover: a })}
                      animate={draft.cover === a ? { y: [0, -6, 0] } : { y: 0 }}
                      transition={{ type: "spring", stiffness: 500, damping: 28 }}
                      className="kkb-focus rounded-full"
                    >
                      <Avatar avatar={a} name={a} size={56} ring={draft.cover === a ? "both" : "none"} />
                    </motion.button>
                  ))}
                </div>
              </fieldset>
            </motion.div>
          )}

          {draft.step === 3 && (
            <motion.div key="s3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="py-6">
              <p className="font-quirky text-q3 text-ink-900">{t("new.step3")}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                {EVENT_ORDER.filter((e) => e !== "custom").map((e) => {
                  const meta = EVENT_META[e];
                  const on = draft.events.includes(e);
                  return (
                    <motion.button
                      key={e}
                      type="button"
                      aria-pressed={on}
                      whileTap={{ scale: 0.94 }}
                      animate={on ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                      onClick={() => update({ events: on ? draft.events.filter((x) => x !== e) : [...draft.events, e] })}
                      className="kkb-focus rounded-full border-2 px-4 py-2 text-left"
                      style={{ borderColor: meta.accent, background: on ? meta.accent : "transparent", color: on ? accentText(e) : "var(--kkb-ink-900)" }}
                    >
                      <span className="block text-sm font-semibold">{meta.label}</span>
                      <span className="block font-quirky text-xs opacity-80" lang="hi">{meta.labelHi}</span>
                    </motion.button>
                  );
                })}
              </div>
              {error && <p role="alert" className="mt-4 text-md text-clash-500">{error}</p>}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex justify-between">
          {draft.step > 1 ? (
            <Button variant="onCream" onClick={() => update({ step: (draft.step - 1) as Draft["step"] })}>
              {t("new.back")}
            </Button>
          ) : (
            <span />
          )}
          {draft.step < 3 ? (
            <Button quirky onClick={next}>
              {t("new.next")}
            </Button>
          ) : (
            <Button quirky busy={busy} onClick={() => void create()} disabled={draft.events.length === 0}>
              {busy ? t("new.creating") : t("new.create")}
            </Button>
          )}
        </div>

        <AnimatePresence>
          {stamped && (
            <motion.div
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
              initial={{ scale: 1.6, rotate: -8, opacity: 0 }}
              animate={{ scale: [1.6, 0.95, 1], rotate: [-8, -4, -8], opacity: 1 }}
              transition={{ duration: 0.3 }}
            >
              <span className="rounded-input border-4 border-velvet-500 px-6 py-2 font-quirky text-hero text-velvet-500 opacity-90" lang="hi">
                शुभ विवाह
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {stamped && <Petals />}
    </Modal>
  );
}
