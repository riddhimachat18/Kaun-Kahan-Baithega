/**
 * S8 Bulk add and CSV import (design 6.8): Kalam paste tab with live preview chips and
 * inferred avatars, gift-box CSV drop zone with column mapping and row errors, and the
 * commit button (routes 17-18). Avatars drop into a basket while the commit runs.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { Header } from "@/app/Header";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { rawRequest, isApiError } from "@/api/client";
import { defaultAvatar, type Gender, type AgeGroup } from "@/features/guests";
import { loadSnapshot } from "@/store/loaders";

type Tab = "paste" | "csv";

interface ParsedGuest {
  name: string;
  alias: string | null;
  side: "ladkewale" | "ladkiwale" | "both";
  ageGroup: AgeGroup;
  gender: Gender;
}

interface PreviewRow {
  row: number;
  guest: { name: string; aliases: string[]; side: string; familyId: string | null; ageGroup: string; gender: string; wheelchair: boolean; phone: string | null; rsvp: Record<string, string> };
  errors: string[];
}

function parseLine(line: string): ParsedGuest | null {
  const raw = line.trim();
  if (!raw) return null;
  const aliasMatch = raw.match(/\(([^)]+)\)/);
  const name = raw.replace(/\([^)]*\)/g, "").trim();
  if (!name) return null;
  const lower = raw.toLowerCase();
  const side: ParsedGuest["side"] =
    /ladkew|ladke/.test(lower) ? "ladkewale" : /ladkiw/.test(lower) ? "ladkiwale" : "both";
  const age: AgeGroup = /bacch|child|kid|munna|munni|bachcha/i.test(lower)
    ? "child"
    : /bade|buzurg|elder|dada|dadi|nana|nani/i.test(lower)
      ? "elder"
      : /young|didi|bhaiya|ladka|ladki/i.test(lower)
        ? "young"
        : "adult";
  const gender: Gender = /(devi|devi|nani|dadi|aunty|didi|behen|beti|\b(f|female)\b)/i.test(lower)
    ? "f"
    : /(ji maharaj|kumar|\b(m|male)\b|bhai|beta|mama|chacha|tau)/i.test(lower)
      ? "m"
      : "x";
  return { name, alias: aliasMatch ? aliasMatch[1].trim() : null, side, ageGroup: age, gender };
}

const COLUMNS = ["name", "aliases", "side", "family", "age_group", "gender", "wheelchair", "phone"] as const;

export function GuestImport() {
  const t = useT();
  const navigate = useNavigate();
  const { wid, snapshot } = useWeddingParams();
  const [tab, setTab] = useState<Tab>("paste");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [csvName, setCsvName] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewRow[] | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});

  const parsed = useMemo(
    () => text.split(/\n+/).map(parseLine).filter(Boolean) as ParsedGuest[],
    [text],
  );

  const sangeetLikeEvent = snapshot?.events[0];

  const addFromPaste = async () => {
    if (!wid || parsed.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await rawRequest("POST", `/weddings/${wid}/guests`, {
        guests: parsed.map((p) => ({
          name: p.name,
          aliases: p.alias ? [p.alias] : [],
          side: p.side,
          familyId: null,
          avatar: defaultAvatar(p.ageGroup, p.gender),
          ageGroup: p.ageGroup,
          gender: p.gender,
          needs: { wheelchair: false, warmSeat: p.ageGroup === "elder", quietSeat: p.ageGroup === "elder", nearExit: false },
          rsvp: {},
        })),
      });
      await loadSnapshot(wid);
      navigate(`/shaadi/${wid}/guests`);
    } catch (e) {
      setBusy(false);
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    }
  };

  const onCsv = async (file: File) => {
    if (!wid) return;
    setBusy(true);
    setError(null);
    setCsvName(file.name);
    setPreview(null);
    try {
      const res = await rawRequest<{ preview: PreviewRow[]; columnsDetected: Record<string, string> }>(
        "POST",
        `/weddings/${wid}/guests/import`,
        { s3Key: `guests/${wid}/${file.name}`, commit: false },
      );
      setPreview(res.preview);
      const detected = Object.fromEntries(
        Object.entries(res.columnsDetected ?? {}).map(([k, v]) => [k, String(v)]),
      );
      setMapping(detected);
    } catch (e) {
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    } finally {
      setBusy(false);
    }
  };

  const commit = async () => {
    if (!wid || !csvName) return;
    setBusy(true);
    setError(null);
    try {
      await rawRequest("POST", `/weddings/${wid}/guests/import`, {
        s3Key: `guests/${wid}/${csvName}`,
        commit: true,
        mapping,
      });
      await loadSnapshot(wid);
      navigate(`/shaadi/${wid}/guests`);
    } catch (e) {
      setError(isApiError(e) ? e.messageHi : t("error.page"));
      setBusy(false);
    }
  };

  return (
    <>
      <Header title={t("import.title")} titleHi="सबको एक साथ जोड़ो" />
      <main className="mx-auto max-w-4xl space-y-6 px-4 pb-12 md:px-8">
        <div className="inline-flex overflow-hidden rounded-full border border-gold-700" role="tablist" aria-label={t("import.title")}>
          {(["paste", "csv"] as Tab[]).map((v) => (
            <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
              className={`kkb-focus px-4 py-1.5 text-sm ${tab === v ? "bg-cream-200 text-ink-900" : "text-ink-600"}`}>
              {v === "paste" ? t("import.pasteTab") : t("import.csvTab")}
            </button>
          ))}
        </div>

        {tab === "paste" ? (
          <section className="kkb-card relative p-6">
            <MandalaCorner pos="tl" />
            <label className="block text-sm text-ink-600">
              {t("import.pasteLabel")}
              <textarea
                data-autofocus
                rows={7}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("import.pastePlaceholder")}
                className="kkb-paper kkb-focus mt-2 block w-full px-3 py-2 font-hand text-body text-ink-900"
              />
            </label>
            <AnimatePresence>
              {parsed.length > 0 && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex flex-wrap gap-3">
                  {parsed.map((p, i) => (
                    <motion.span key={`${p.name}-${i}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-2 rounded-full bg-cream-100 px-3 py-1">
                      <Avatar avatar={defaultAvatar(p.ageGroup, p.gender)} name={p.name} size={32} ring={p.side} />
                      <span className="text-sm text-ink-900">
                        {p.name}
                        {p.alias && <span className="ml-1 text-xs text-ink-600">({p.alias})</span>}
                      </span>
                    </motion.span>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
            {error && <p role="alert" className="mt-4 text-sm text-clash-500">{error}</p>}
            <div className="mt-6 flex justify-end">
              <Button quirky busy={busy} disabled={parsed.length === 0} onClick={() => void addFromPaste()}>
                {busy ? t("common.loading") : t("import.addAll")}
              </Button>
            </div>
          </section>
        ) : (
          <section className="kkb-card relative p-6">
            <MandalaCorner pos="tr" />
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) void onCsv(file);
              }}
              className="relative mx-auto flex h-48 w-72 items-end justify-center rounded-card border-2 border-dashed border-gold-500 bg-cream-100"
              aria-label={t("import.dropzone")}
            >
              <motion.div
                aria-hidden="true"
                className="absolute inset-x-6 top-4 h-8 rounded-full border-2 border-gold-500 bg-cream-50"
                animate={busy ? { y: [-6, -2, -6] } : { y: 0 }}
                transition={{ repeat: Infinity, duration: 1.4 }}
              />
              <div className="m-6 text-center">
                <p className="font-quirky text-md text-ink-900">{csvName ?? t("import.dropzone")}</p>
                <label className="mt-3 inline-block cursor-pointer rounded-full border border-gold-700 px-3 py-1 text-sm text-ink-900">
                  {t("import.pickCsv")}
                  <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onCsv(f); }} />
                </label>
              </div>
            </div>

            {preview && (
              <div className="mt-6 space-y-4">
                <fieldset>
                  <legend className="text-sm font-semibold text-ink-900">{t("import.mapping")}</legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {COLUMNS.map((col) => (
                      <label key={col} className="flex items-center gap-2 text-sm text-ink-600">
                        <span className="w-28">{col}</span>
                        <select value={mapping[col] ?? ""} onChange={(e) => setMapping((m) => ({ ...m, [col]: e.target.value }))} aria-label={col} className="kkb-paper kkb-focus block flex-1 px-2 py-1 text-sm text-ink-900">
                          <option value="">{t("import.none")}</option>
                          {Object.values(mapping).map((h) => <option key={h} value={h}>{h}</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-sm text-ink-900">
                    <thead>
                      <tr className="bg-cream-100 text-left text-xs uppercase text-ink-600">
                        <th className="px-2 py-1">#</th><th className="px-2 py-1">{t("guests.name")}</th><th className="px-2 py-1">{t("guests.side")}</th><th className="px-2 py-1">{t("import.errors")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.map((r) => (
                        <tr key={r.row} className="border-t border-cream-200">
                          <td className="px-2 py-1 text-ink-600">{r.row}</td>
                          <td className="px-2 py-1">{r.guest.name || "—"}</td>
                          <td className="px-2 py-1">{r.guest.side}</td>
                          <td className="px-2 py-1 text-clash-500">{r.errors.join("; ") || "✓"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <AnimatePresence>
              {busy && (
                <motion.div className="mt-6 flex h-16 items-end justify-center gap-2" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {["dada", "dadi", "papa", "mummy"].map((a, i) => (
                    <motion.span key={a} animate={{ y: [-0, 18] }} transition={{ repeat: Infinity, repeatType: "reverse", duration: 0.5, delay: i * 0.1 }}>
                      <Avatar avatar={a as "dada"} name={a} size={32} />
                    </motion.span>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {error && <p role="alert" className="mt-4 text-sm text-clash-500">{error}</p>}
            {preview && (
              <div className="mt-6 flex justify-end">
                <Button quirky busy={busy} onClick={() => void commit()}>{busy ? t("common.loading") : t("import.addAll")}</Button>
              </div>
            )}
          </section>
        )}
      </main>
    </>
  );
}
