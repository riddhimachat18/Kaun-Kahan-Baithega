/**
 * S10 Gup-Shup (design 6.10): MediaRecorder voice recorder (webm/mp4, max 5:00) with a
 * mic-driven 32-bar waveform ring and a talking chibi source avatar; text box fallback
 * for voices that don't want to record. Voice flow: route 33 (presigned URL) → PUT to S3
 * → route 34 (kind: "voice") → poll route 36 every 1.5 s through "Sun rahe hain →
 * Samajh rahe hain → Ho gaya". Transcript highlights sweep in as avatar chips; proposed
 * rule cards offer Pakka stamp / Nahi crumple / Badlo editor; O4 ambiguity sheet resolves
 * "which Gupta ji?"; history lists past cassette-tape notes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { useOverlays } from "@/app/overlays";
import { Avatar, type AvatarKey } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Rangoli, MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { getJson, rawRequest, isApiError } from "@/api/client";
import { mutate } from "@/api/queue";
import { useShaadiStore, type GossipNoteView } from "@/store/shaadiStore";
import { withFreshStats } from "@/store/derive";
import { cacheSnapshot, loadSnapshot } from "@/store/loaders";
import { startRecording, mediaRecorderSupported, type RecordingHandle, type RecordingResult } from "@/features/gossip/recorder";
import { TranscriptCard } from "./gossip/TranscriptCard";
import { RuleCard } from "./gossip/RuleCard";
import { AmbiguitySheet } from "./gossip/AmbiguitySheet";
import { GossipHero, HowItWorks, ExampleBubbles, RulesPreview } from "./gossip/GossipExtras";
import { GOSSIP_LIVE_URL, runLiveGossip, type LiveResult } from "@/features/gossip/live";
import type { Rule } from "@/store/shaadiStore";

const SOURCES: AvatarKey[] = ["mummy", "dada", "dadi", "papa", "ladki", "ladka"];
const MAX_SEC = 300;
const EXAMPLES = [
  "Sharma uncle ko Gupta ji se door rakhna, dono ki 2019 se baat band hai",
  "Nani ko heater ke paas bithana, unke ghutne kharab hain",
  "Ho sake to Pinky aur Bunty ko saath bitha dena",
];

type StatusStep = "idle" | "recording" | "uploading" | "sun" | "samajh" | "ready" | "failed";

function fmt(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function Gossip() {
  const t = useT();
  const { wid, snapshot } = useWeddingParams();
  const openRuleEdit = useOverlays((s) => s.openRuleEdit);
  const notes = useShaadiStore((s) => (wid ? s.gossipNotes[wid] : undefined));
  const upsertNote = useShaadiStore((s) => s.upsertGossipNote);
  const setNotes = useShaadiStore((s) => s.setGossipNotes);

  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(new Array(32).fill(0.08));
  const [typed, setTyped] = useState("");
  const [source, setSource] = useState<AvatarKey>("mummy");
  const [scopeAll, setScopeAll] = useState(true);
  const [scopeEvents, setScopeEvents] = useState<string[]>([]);
  const [status, setStatus] = useState<StatusStep>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [activeNote, setActiveNote] = useState<GossipNoteView | null>(null);
  const [ambiguityIdx, setAmbiguityIdx] = useState(0);
  const [ambiguityOpen, setAmbiguityOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRef = useRef<RecordingHandle | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fromVoiceRef = useRef(false);
  const [liveMeta, setLiveMeta] = useState<{ lang: string | null; model: string; transcribeMs?: number; bedrockMs?: number; unknown: string[] } | null>(null);
  const pollRef = useRef<number | null>(null);
  const events = useMemo(() => (snapshot ? [...snapshot.events].sort((a, b) => a.order - b.order) : []), [snapshot]);
  const guests = snapshot?.guests ?? [];

  /* ------------------------------------------------------------------ load history */
  useEffect(() => {
    if (!wid) return;
    void getJson<{ items: GossipNoteView[] }>(`/weddings/${wid}/gossip`)
      .then((r) => setNotes(wid, r.items))
      .catch(() => undefined);
  }, [wid, setNotes]);

  /* ------------------------------------------------------------------ cleanup on unmount */
  useEffect(() => () => {
    handleRef.current?.stop();
    if (pollRef.current) window.clearInterval(pollRef.current);
  }, []);

  /* ------------------------------------------------------------------ poll route 36 */
  const pollNote = useCallback((gsid: string) => {
    if (!wid) return;
    setStatus("sun");
    let tries = 0;
    if (pollRef.current) window.clearInterval(pollRef.current);
    pollRef.current = window.setInterval(async () => {
      tries++;
      try {
        const res = await getJson<{ gossip: GossipNoteView }>(`/weddings/${wid}/gossip/${gsid}`);
        // Demo highlights are offsets into the demo's Latin text; drop them for a real (Devanagari) transcript.
        const g = fromVoiceRef.current ? { ...res.gossip, highlights: [] } : res.gossip;
        upsertNote(wid, g);
        setActiveNote(g);
        if (g.status === "parsing") setStatus("samajh");
        if (g.status === "ready" || g.status === "failed") {
          if (pollRef.current) window.clearInterval(pollRef.current);
          pollRef.current = null;
          setStatus(g.status === "ready" ? "ready" : "failed");
          // Refresh the snapshot so the newly proposed rules carry server versions in
          // the store; Pakka/Nahi then patch and delete the real records.
          if (g.status === "ready") void loadSnapshot(wid);
        }
      } catch { /* keep polling */ }
      if (tries > 60 && pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
        setStatus("failed");
        setError(t("gossip.pollTimeout"));
      }
    }, 1500);
  }, [wid, upsertNote, t]);

  /* ------------------------------------------------------------------ live: Transcribe + Bedrock via function URL */
  // Returns true when the live path handled the note; false means fall back to the regular flow.
  // Returns true when handled; a string when only Transcribe worked (the transcript); false to fall back fully.
  const runLive = async (input: { text?: string; blob?: Blob; mimeType?: string; durationSec?: number }): Promise<boolean | string> => {
    if (!GOSSIP_LIVE_URL || !wid) return false;
    const kind = input.blob ? "voice" : "text";
    const pendingId = `live_${Date.now().toString(36)}`;
    setActiveNote({ id: pendingId, kind, status: "processing", text: input.text ?? null, durationSec: input.durationSec ?? null });
    setStatus(kind === "voice" ? "sun" : "samajh");
    setLiveMeta(null);
    const flip = kind === "voice" ? window.setTimeout(() => setStatus("samajh"), 6000) : null;
    let result: LiveResult;
    try {
      result = await runLiveGossip(input, guests);
    } catch (e) {
      if (flip) window.clearTimeout(flip);
      console.warn("Live gossip failed, using demo flow:", e);
      setActiveNote(null);
      const tr = (e as { transcript?: string }).transcript;
      return input.blob && tr ? tr : false;
    }
    if (flip) window.clearTimeout(flip);
    const scope = scopeAll ? { allEvents: true } : { eventIds: scopeEvents.length ? scopeEvents : [events[0]?.id].filter(Boolean) as string[] };
    const created: Rule[] = [];
    for (const r of result.rules) {
      try {
        const res = await rawRequest<{ rule: Rule }>("POST", `/weddings/${wid}/rules`, {
          type: r.type,
          strength: r.strength,
          subjects: r.guestIds.map((id) => ({ kind: "guest", id })),
          ...(r.featureType ? { target: { featureType: r.featureType } } : {}),
          scope,
          reasonText: r.reasonText,
          reasonTextEn: r.reasonTextEn,
          status: "proposed",
          source: { kind: "gossip", gossipId: pendingId, quote: r.quote },
          confidence: r.confidence,
        });
        created.push(res.rule);
      } catch (e) { console.warn("Rule not saved:", e); }
    }
    const note: GossipNoteView = {
      id: pendingId, kind, status: "ready",
      transcript: result.transcript, transcriptLatin: result.transcriptLatin,
      text: input.text ?? result.transcriptLatin, durationSec: input.durationSec ?? null,
      highlights: [], proposedRules: created, proposedRuleIds: created.map((r) => r.id),
      ambiguities: [], createdAt: new Date().toISOString(),
    };
    upsertNote(wid, note);
    setActiveNote(note);
    setLiveMeta({ lang: result.languageCode, model: result.modelId, transcribeMs: result.timings.transcribeMs, bedrockMs: result.timings.bedrockMs, unknown: result.unknownNames ?? [] });
    setStatus("ready");
    void loadSnapshot(wid);
    return true;
  };

  /* ------------------------------------------------------------------ voice flow: route 33 → PUT → route 34 */
  const submitVoice = async (result: RecordingResult) => {
    if (!wid) return;
    setBusy(true);
    const live = await runLive({ blob: result.blob, mimeType: result.mimeType, durationSec: result.durationSec });
    if (live === true) { setBusy(false); return; }
    if (typeof live === "string") {
      // Amazon Transcribe heard it; read the real transcript through the regular text flow.
      setBusy(false);
      await submitText(live);
      return;
    }
    setError(null);
    setStatus("uploading");
    try {
      // route 33: get presigned PUT URL
      const urlRes = await rawRequest<{ uploadUrl: string; s3Key: string; gossipId: string; expiresIn: number }>(
        "POST",
        `/weddings/${wid}/gossip/upload-url`,
        { contentType: result.mimeType, durationSec: result.durationSec },
      );
      // PUT the blob to S3 with progress tracking
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", urlRes.uploadUrl);
        xhr.setRequestHeader("Content-Type", result.mimeType);
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setUploadProgress(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed: ${xhr.status}`)));
        xhr.onerror = () => reject(new Error("Upload failed"));
        xhr.send(result.blob);
      });
      setUploadProgress(100);
      // route 34: submit voice gossip
      const submitRes = await rawRequest<{ gossip: { id: string; status: string } }>(
        "POST",
        `/weddings/${wid}/gossip`,
        {
          gossipId: urlRes.gossipId,
          kind: "voice",
          s3Key: urlRes.s3Key,
          eventScope: scopeAll ? { allEvents: true } : { eventIds: scopeEvents.length ? scopeEvents : [events[0]?.id].filter(Boolean) as string[] },
        },
      );
      const note: GossipNoteView = {
        id: submitRes.gossip.id,
        kind: "voice",
        status: submitRes.gossip.status,
        durationSec: result.durationSec,
      };
      upsertNote(wid, note);
      setActiveNote(note);
      pollNote(submitRes.gossip.id);
    } catch (e) {
      setStatus("failed");
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    } finally {
      setBusy(false);
      setUploadProgress(0);
    }
  };

  /* ------------------------------------------------------------------ mic button */
  const toggleRecording = async () => {
    if (recording) {
      handleRef.current?.stop();
      handleRef.current = null;
      setRecording(false);
      setStatus("uploading"); // onstop fires submitVoice
      return;
    }
    setError(null);
    setSeconds(0);
    setLevels(new Array(32).fill(0.08));
    setStatus("recording");
    const handle = await startRecording({
      onTimeUpdate: (s) => {
        setSeconds(s);
        if (s >= MAX_SEC) {
          handleRef.current?.stop();
          handleRef.current = null;
          setRecording(false);
        }
      },
      onWave: setLevels,
      onStop: (result) => void submitVoice(result),
      onError: (msg) => {
        setRecording(false);
        setStatus("failed");
        setError(t("gossip.micUnsupported") + " — " + msg);
      },
    });
    if (handle) {
      handleRef.current = handle;
      setRecording(true);
    } else {
      setStatus("failed");
    }
  };

  /* ------------------------------------------------------------------ text submit */
  const submitText = async (override?: string) => {
    if (!wid) return;
    const fromVoice = typeof override === "string";
    fromVoiceRef.current = fromVoice;
    const text = (fromVoice ? override : typed).trim();
    if (!text) { setError(t("gossip.emptyText")); return; }
    setBusy(true);
    setError(null);
    if (!fromVoice && (await runLive({ text })) === true) { setTyped(""); setBusy(false); return; }
    setStatus("sun");
    try {
      const res = await rawRequest<{ gossip: { id: string; status: string } }>(
        "POST",
        `/weddings/${wid}/gossip`,
        {
          kind: "text",
          text,
          eventScope: scopeAll ? { allEvents: true } : { eventIds: scopeEvents.length ? scopeEvents : [events[0]?.id].filter(Boolean) as string[] },
        },
      );
      const note: GossipNoteView = { id: res.gossip.id, kind: "text", status: res.gossip.status, text };
      upsertNote(wid, note);
      setActiveNote(note);
      setTyped("");
      pollNote(res.gossip.id);
    } catch (e) {
      setStatus("failed");
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    } finally {
      setBusy(false);
    }
  };

  /* ------------------------------------------------------------------ rule actions */
  const confirmRule = (ruleId: string) => {
    if (!wid) return;
    const v = useShaadiStore.getState().snapshots[wid]?.rules.find((r) => r.id === ruleId)?.version;
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/rules/${ruleId}`,
      body: { version: v, status: "active" },
      weddingId: wid,
      apply: "rulePatched",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => withFreshStats({
          ...s,
          rules: s.rules.map((r) => (r.id === ruleId ? { ...r, status: "active" as const, blockedBy: undefined } : r)),
        }));
        cacheSnapshot(wid);
      },
    });
  };

  const confirmAll = () => {
    if (!wid || !activeNote) return;
    const ids = (activeNote.proposedRules ?? []).map((r) => r.id);
    mutate({
      method: "POST",
      path: `/weddings/${wid}/rules/confirm`,
      body: { confirm: ids, reject: [] },
      weddingId: wid,
      apply: "rulesConfirmed",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => withFreshStats({
          ...s,
          rules: s.rules.map((r) => (ids.includes(r.id) ? { ...r, status: "active" as const, blockedBy: undefined } : r)),
        }));
        cacheSnapshot(wid);
      },
    });
  };

  const rejectRule = (ruleId: string) => {
    if (!wid) return;
    mutate({
      method: "DELETE",
      path: `/weddings/${wid}/rules/${ruleId}`,
      weddingId: wid,
      apply: "ruleDeleted",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({ ...s, rules: s.rules.filter((r) => r.id !== ruleId) }));
        cacheSnapshot(wid);
      },
    });
    // remove from active note's proposed list locally
    if (activeNote) setActiveNote({ ...activeNote, proposedRules: (activeNote.proposedRules ?? []).filter((r) => r.id !== ruleId) });
  };

  const answerAmbiguity = async (answer: { ambiguityId: string; guestId?: string; createGuestName?: string; skip?: boolean }) => {
    if (!wid || !activeNote) return;
    setAmbiguityOpen(false);
    try {
      const res = await rawRequest<{ gossip: GossipNoteView }>(
        "POST",
        `/weddings/${wid}/gossip/${activeNote.id}/resolve`,
        { answers: [{ ambiguityId: answer.ambiguityId, ...(answer.guestId ? { guestId: answer.guestId } : {}), ...(answer.createGuestName ? { createGuest: { name: answer.createGuestName, side: "ladkewale" as const } } : {}), ...(answer.skip ? { skip: true } : {}) }] },
      );
      upsertNote(wid, res.gossip);
      setActiveNote(res.gossip);
      await import("@/store/loaders").then(({ loadSnapshot }) => loadSnapshot(wid));
    } catch (e) {
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    }
  };

  if (!wid || !snapshot) return null;
  const proposedRules = activeNote?.proposedRules ?? [];
  const ambiguities = activeNote?.ambiguities ?? [];
  const currentAmbiguity = ambiguities[ambiguityIdx] ?? null;
  const confirmedActive = snapshot.rules.filter((r) => r.status === "active").length;
  const waitingRules = snapshot.rules.filter((r) => r.status === "proposed").length;
  const pickExample = (text: string) => {
    setTyped(text);
    window.setTimeout(() => {
      textRef.current?.focus();
      textRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  };

  return (
    <>
      <Header title={t("gossip.title")} titleHi="गपशप" />
      <EventTabs />
      <main className="grid gap-6 px-4 pb-12 md:px-8 lg:grid-cols-[5fr_7fr]">
        <GossipHero notes={(notes ?? []).length} pakka={confirmedActive} waiting={waitingRules} />
        <HowItWorks />

        {/* ----------------------------- Left: recorder */}
        <div className="space-y-5">
          <section className="kkb-card relative p-6">
            <MandalaCorner pos="tl" />
            {/* Rangoli ring / waveform */}
            <div className="relative mx-auto flex h-44 w-44 items-center justify-center">
              <Rangoli size={160} spin={recording} />
              {recording && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                  {levels.map((lv, i) => {
                    const angle = (i / levels.length) * Math.PI * 2;
                    const r = 82;
                    return (
                      <span
                        key={i}
                        className="absolute left-1/2 top-1/2 rounded-full bg-gold-300"
                        style={{
                          width: 4,
                          height: 4 + lv * 28,
                          transform: `translate(${Math.cos(angle) * r}px, ${Math.sin(angle) * r}px) rotate(${(angle * 180) / Math.PI}deg)`,
                          transformOrigin: "top center",
                          opacity: 0.5 + lv * 0.5,
                        }}
                      />
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                aria-pressed={recording}
                aria-label={recording ? t("gossip.stop") : (mediaRecorderSupported() ? t("gossip.record") : t("gossip.micUnsupported"))}
                disabled={!mediaRecorderSupported() || status === "uploading"}
                onClick={() => void toggleRecording()}
                className="kkb-focus absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gold-500 font-quirky text-q3 text-ink-900 shadow-pill disabled:opacity-50"
              >
                {status === "uploading" ? "⏳" : recording ? "■" : "🎙"}
              </button>
            </div>

            <p className="mt-2 text-center font-quirky text-md text-ink-900">
              {status === "recording" ? fmt(seconds) + " / 5:00" : t("gossip.recordCta")}
            </p>

            {/* Upload progress bar */}
            {status === "uploading" && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream-200" aria-label={t("gossip.uploading")}>
                <div className="h-full bg-gold-500 transition-all" style={{ width: `${uploadProgress}%` }} />
              </div>
            )}

            {/* Gossip source avatar */}
            <div className="mt-4 flex items-center justify-center gap-3">
              <motion.span
                animate={recording ? { y: [0, -5, 0] } : { y: 0 }}
                transition={{ repeat: recording ? Infinity : 0, duration: 0.6 }}
              >
                <Avatar avatar={source} name={t("gossip.source")} size={52} ring="both" expression={recording ? "talk" : "happy"} />
              </motion.span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("gossip.source")}>
                {SOURCES.filter((k) => k !== source).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={false}
                    onClick={() => setSource(k)}
                    className="kkb-focus rounded-full opacity-70 transition hover:-translate-y-0.5 hover:opacity-100"
                  >
                    <Avatar avatar={k} name={k} size={32} />
                  </button>
                ))}
              </div>
            </div>

            {!mediaRecorderSupported() && (
              <p className="mt-3 text-center text-sm text-marigold-500">{t("gossip.micUnsupported")}</p>
            )}
            {error && <p role="alert" className="mt-2 text-center text-sm text-clash-500">{error}</p>}
          </section>

          {/* Text fallback */}
          <section className="kkb-card p-5">
            <h3 className="font-quirky text-md text-ink-900">{t("gossip.typeInstead")}</h3>
          {/* Example bubbles: tap to fill the textarea, then Bhejo (demo path). */}
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setTyped(ex)}
                className="kkb-focus max-w-full truncate rounded-full border border-gold-500 bg-cream-100 px-3 py-1 text-left font-hand text-xs text-ink-900 hover:bg-cream-200"
                title={ex}
              >
                {ex}
              </button>
            ))}
          </div>
            <textarea
              value={typed}
              ref={textRef}
              rows={4}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={t("gossip.placeholder")}
              className="kkb-paper kkb-focus mt-2 block w-full px-3 py-2 font-hand text-body text-ink-900"
            />

            {/* Scope selector */}
            <fieldset className="mt-3">
              <legend className="text-xs text-ink-600">{t("gossip.scope")}</legend>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="button" aria-pressed={scopeAll} onClick={() => setScopeAll(true)}
                  className={`kkb-focus rounded-full border px-3 py-0.5 text-xs ${scopeAll ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
                  {t("gossip.scopeAll")}
                </button>
                {events.map((e) => {
                  const on = scopeEvents.includes(e.id);
                  return (
                    <button key={e.id} type="button" aria-pressed={!scopeAll && on}
                      onClick={() => { setScopeAll(false); setScopeEvents((l) => on ? l.filter((x) => x !== e.id) : [...l, e.id]); }}
                      className={`kkb-focus rounded-full border px-3 py-0.5 text-xs ${!scopeAll && on ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
                      {e.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="mt-4 flex items-center justify-between">
              <div aria-live="polite" className="flex items-center gap-2 text-xs text-ink-600">
                <StatusGlyph step={status} />
                <span>{t(statusLabel(status))}</span>
              </div>
              <Button quirky busy={busy || recording} onClick={() => void submitText()}>
                {busy ? t("common.loading") : t("cta.send")}
              </Button>
            </div>
          </section>

          {/* History */}
          <section className="kkb-card p-5">
            <h3 className="text-sm font-semibold text-ink-900">{t("gossip.history")}</h3>
            <ul className="mt-3 space-y-2">
              {(notes ?? []).length === 0 && <li className="text-sm text-ink-600">{t("gossip.emptyHistory")}</li>}
              {(notes ?? []).map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => setActiveNote(n)}
                    className="kkb-focus flex w-full items-center gap-3 rounded-input px-2 py-1.5 text-left text-sm text-ink-900 hover:bg-cream-100">
                    {/* cassette-tape icon */}
                    <span aria-hidden="true" className="flex h-7 w-11 shrink-0 items-center justify-center rounded-input border-2 border-gold-500 bg-cream-100 font-quirky text-xs text-gold-700">
                      {n.kind === "voice" ? "🎙" : "✍"}
                    </span>
                    <span className="truncate">{n.text?.slice(0, 40) ?? (n.kind === "voice" ? `${n.durationSec ?? "?"}s` : "note")}</span>
                    <span className="ml-auto shrink-0 text-xs text-ink-600">{n.createdAt ? new Date(n.createdAt).toLocaleDateString() : ""}</span>
                    <span className="kkb-num shrink-0 text-xs text-gold-700">{(n.proposedRuleIds ?? n.proposedRules ?? []).length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* ----------------------------- Right: result */}
        <section className="space-y-5">
          {activeNote?.status === "ready" ? (
            <>
              {liveMeta && activeNote.id.startsWith("live_") && <LiveBadge meta={liveMeta} />}
              <TranscriptCard
                wid={wid}
                transcript={activeNote.transcript ?? null}
                transcriptLatin={activeNote.transcriptLatin ?? null}
                highlights={activeNote.highlights}
              />
              <div className="flex items-center justify-between">
                <h3 className="font-quirky text-md text-ink-900">{t("gossip.proposed")}</h3>
                <Button quirky onClick={confirmAll}>{t("cta.confirmAll")}</Button>
              </div>
              <div className="space-y-4">
                <AnimatePresence>
                  {proposedRules.map((rule) => (
                    <RuleCard
                      key={rule.id}
                      // Stay blocked only while the question that blocks the rule is actually available to answer.
                      rule={(rule.blockedBy ?? []).some((id) => ambiguities.some((a) => a.id === id)) ? rule : { ...rule, blockedBy: [] }}
                      guests={guests}
                      onPakka={() => confirmRule(rule.id)}
                      onNahi={() => rejectRule(rule.id)}
                      onBadlo={() => openRuleEdit(rule.id)}
                      blockedMentions={ambiguities.filter((a) => (rule.blockedBy ?? []).includes(a.id)).map((a) => (a as { mention?: string }).mention ?? "").filter(Boolean)}
                      onAmbiguity={() => { setAmbiguityIdx(ambiguities.findIndex((a) => (rule.blockedBy ?? []).includes(a.id))); setAmbiguityOpen(true); }}
                    />
                  ))}
                </AnimatePresence>
                {proposedRules.length === 0 && <p className="text-sm text-ink-600">{t("gossip.noRules")}</p>}
              </div>
              <RulesPreview wid={wid} rules={snapshot.rules} guests={guests} />
            </>
          ) : activeNote && ["sun", "samajh", "uploading"].includes(status) ? (
            <>
              <ProcessingCard status={status} t={t} />
              <ExampleBubbles onPick={pickExample} />
            </>
          ) : (
            <>
              <ExampleBubbles onPick={pickExample} />
              <RulesPreview wid={wid} rules={snapshot.rules} guests={guests} />
            </>
          )}
        </section>
      </main>

      <AmbiguitySheet
        open={ambiguityOpen && currentAmbiguity !== null}
        ambiguity={currentAmbiguity}
        guests={guests}
        onClose={() => setAmbiguityOpen(false)}
        onAnswer={(a) => void answerAmbiguity(a)}
      />
    </>
  );
}

function StatusGlyph({ step }: { step: StatusStep }) {
  const cls =
    step === "ready" ? "text-mehendi-600" :
    step === "failed" ? "text-clash-500" :
    step === "idle" ? "text-ink-600/40" :
    "text-marigold-500";
  const glyph =
    step === "ready" ? "✓" :
    step === "failed" ? "!" :
    step === "samajh" ? "🤔" :
    step === "sun" || step === "uploading" ? "👂" :
    step === "recording" ? "🔴" : "•";
  return <span aria-hidden="true" className={`text-sm ${cls}`}>{glyph}</span>;
}

function statusLabel(step: StatusStep): string {
  if (step === "recording") return "gossip.step.listen";
  if (step === "uploading") return "gossip.uploading";
  if (step === "sun") return "gossip.step.listen";
  if (step === "samajh") return "gossip.step.parse";
  if (step === "ready") return "gossip.step.done";
  if (step === "failed") return "error.page";
  return "gossip.step.idle";
}

function ProcessingCard({ status, t }: { status: StatusStep; t: (k: string, v?: Record<string, string | number>) => string }) {
  return (
    <div className="kkb-card relative p-8 text-center">
      <MandalaCorner pos="tl" />
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-cream-100 text-3xl">
        {status === "uploading" ? "📤" : status === "samajh" ? "🤔" : "👂"}
      </div>
      <p className="font-quirky text-q2 text-ink-900">
        {status === "uploading" ? t("gossip.uploading") : status === "samajh" ? t("gossip.step.parse") : t("gossip.step.listen")}
      </p>
      <p className="mt-2 text-sm text-ink-600">
        {status === "uploading" ? "" : status === "samajh" ? "Sharma uncle ko…" : "Sun rahe hain…"}
      </p>
      <div aria-hidden="true" className="mt-4 flex justify-center gap-1">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="h-2.5 w-2.5 rounded-full bg-marigold-500"
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.2 }} />
        ))}
      </div>
    </div>
  );
}

function LiveBadge({ meta }: { meta: { lang: string | null; model: string; transcribeMs?: number; bedrockMs?: number; unknown: string[] } }) {
  return (
    <div className="kkb-card-flat space-y-1 border-l-4 border-mehendi-600 px-4 py-2 text-xs text-ink-900">
      <p className="font-semibold">⚡ Live on AWS</p>
      <p className="text-ink-600">
        {meta.transcribeMs !== undefined && <>Amazon Transcribe ({meta.lang ?? "auto"}) {(meta.transcribeMs / 1000).toFixed(1)}s · </>}
        Amazon Bedrock ({meta.model.replace(/^.*?amazon\./, "")}) {((meta.bedrockMs ?? 0) / 1000).toFixed(1)}s
      </p>
      {meta.unknown.length > 0 && <p className="text-marigold-500">Not in the guest list: {meta.unknown.join(", ")}</p>}
    </div>
  );
}
