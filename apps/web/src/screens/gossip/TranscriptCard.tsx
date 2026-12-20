/** Transcript sticky-note with Devanagari/Latin toggle and swept-in name highlights. */
import { useState } from "react";
import { motion } from "motion/react";
import { Avatar } from "@/ui/Avatar";
import { MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { useShaadiStore } from "@/store/shaadiStore";

interface Segment {
  text: string;
  guestId?: string;
}

/** Build text segments from highlight offsets; guests render as inline avatar chips. */
function segmentsOf(latin: string, highlights: { start: number; end: number; guestId: string }[] | null | undefined): Segment[] {
  const hs = [...(highlights ?? [])].sort((a, b) => a.start - b.start);
  const out: Segment[] = [];
  let cursor = 0;
  for (const h of hs) {
    if (h.start > cursor) out.push({ text: latin.slice(cursor, h.start) });
    out.push({ text: latin.slice(h.start, h.end).trim(), guestId: h.guestId });
    cursor = Math.max(cursor, h.end);
  }
  if (cursor < latin.length) out.push({ text: latin.slice(cursor) });
  return out.filter((s) => s.text.length > 0);
}

export function TranscriptCard({ wid, transcript, transcriptLatin, highlights }: {
  wid: string;
  transcript: string | null;
  transcriptLatin: string | null;
  highlights: { start: number; end: number; guestId: string }[] | null | undefined;
}) {
  const t = useT();
  const [latin, setLatin] = useState(false);
  const guests = useShaadiStore((s) => s.snapshots[wid]?.guests ?? []);
  const body = (latin ? transcriptLatin : transcript) ?? transcriptLatin ?? "";
  const segments = segmentsOf(transcriptLatin ?? body, highlights);

  return (
    <section className="kkb-card relative p-5">
      <MandalaCorner pos="tr" size={64} />
      <div className="flex items-center justify-between">
        <h3 className="font-quirky text-md text-ink-900">{t("gossip.transcript")}</h3>
        <button type="button" aria-pressed={latin} onClick={() => setLatin((v) => !v)}
          className="kkb-focus rounded-full border border-gold-700 px-3 py-0.5 text-xs text-ink-600">
          {latin ? "देवनागरी" : "Latin"}
        </button>
      </div>
      <p className="kkb-paper mt-3 min-h-24 border-l-4 border-marigold-500 p-4 font-hand text-body leading-relaxed text-ink-900">
        {segments.length === 0 ? body : segments.map((seg, i) =>
          seg.guestId ? (
            <motion.span
              key={i}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.06 }}
              className="mx-1 inline-flex items-center gap-1 rounded-full bg-cream-200 px-2 align-middle"
            >
              <Avatar avatar={guests.find((g) => g.id === seg.guestId)?.avatar ?? "mummy"} name={guests.find((g) => g.id === seg.guestId)?.name ?? seg.text} size={20} />
              <span className="text-sm">{seg.text}</span>
            </motion.span>
          ) : (
            <span key={i}>{seg.text}</span>
          ),
        )}
      </p>
    </section>
  );
}
