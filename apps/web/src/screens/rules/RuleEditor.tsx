/**
 * O5 rule editor (design 6.11): a sentence builder with two variants — a guest pair
 * ("X ko Y se door/saath zaroor/ho sake to, sab functions/Sangeet mein") or a feature
 * rule ("X ko heater/DJ/darwaze ke paas/door"). The live plain-English preview sits
 * under the sentence. Creates POST route 29; edits PATCH route 30 through the queue.
 */
import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/ui/Modal";
import { Button } from "@/ui/Button";
import { Avatar } from "@/ui/Avatar";
import { MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { useOverlays } from "@/app/overlays";
import { useShaadiStore } from "@/store/shaadiStore";
import { mutate } from "@/api/queue";
import { rawRequest, isApiError } from "@/api/client";
import { FEATURE_LABEL, RULE_TYPES, rulePreview, type FeatureType, type Rule, type RuleType } from "@/features/rules";
import { FeatureGlyph } from "@/ui/FeatureGlyph";

const PAIR_TYPES: RuleType[] = ["apart", "together"];
const FEATURE_TYPES: RuleType[] = ["near_feature", "away_from_feature"];
const FEATURE_OPTIONS: FeatureType[] = ["heater", "bonfire", "door", "open_side", "ac_vent", "stage", "dj_speaker", "buffet", "ramp", "washroom", "mandap"];

export function RuleEditor({ wid }: { wid: string }) {
  const t = useT();
  const editor = useOverlays((s) => s.ruleEditor);
  const close = useOverlays((s) => s.closeRuleEditor);
  const snapshot = useShaadiStore((s) => s.snapshots[wid]);
  const rule = useShaadiStore((s) => (editor.mode === "edit" ? s.snapshots[wid]?.rules.find((r) => r.id === editor.ruleId) : undefined));

  const editing = editor.mode === "edit" && rule;
  const open = editor.mode !== "closed";

  const [variant, setVariant] = useState<"pair" | "feature">("pair");
  const [guestA, setGuestA] = useState("");
  const [guestB, setGuestB] = useState("");
  const [type, setType] = useState<RuleType>("apart");
  const [strength, setStrength] = useState<"hard" | "soft">("hard");
  const [weight, setWeight] = useState(60);
  const [featureType, setFeatureType] = useState<FeatureType>("heater");
  const [scopeAll, setScopeAll] = useState(true);
  const [scopeEvents, setScopeEvents] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editor.mode === "edit" && rule) {
      setVariant((rule.subjects ?? []).length > 1 && PAIR_TYPES.includes(rule.type) ? "pair" : "feature");
      const gs = (rule.subjects ?? []).filter((s) => s.kind === "guest").map((s) => s.id);
      setGuestA(gs[0] ?? "");
      setGuestB(gs[1] ?? "");
      setType(rule.type);
      setStrength(rule.strength);
      setWeight(rule.weight ?? 60);
      setFeatureType((rule.target?.featureType ?? "heater") as FeatureType);
      setScopeAll(Boolean(rule.scope?.allEvents));
      setScopeEvents(rule.scope?.eventIds ?? []);
      setReason(rule.reasonText ?? "");
    } else if (editor.mode === "create") {
      setVariant("pair");
      setGuestA("");
      setGuestB("");
      setType("apart");
      setStrength("hard");
      setWeight(60);
      setFeatureType("heater");
      setScopeAll(true);
      setScopeEvents([]);
      setReason("");
    }
    setError(null);
  }, [editor, rule]);

  const guests = snapshot?.guests ?? [];
  const events = useMemo(() => (snapshot ? [...snapshot.events].sort((a, b) => a.order - b.order) : []), [snapshot]);
  const nameOf = (id: string) => guests.find((g) => g.id === id)?.name ?? "";
  const eventLabels = Object.fromEntries(events.map((e) => [e.id, e.label]));
  const scopeLabel = scopeAll ? t("gossip.scopeAll") : (scopeEvents.map((id) => eventLabels[id] ?? id).join(", ") || t("gossip.scopeAll"));

  const preview = rulePreview({
    subjects: [nameOf(guestA), nameOf(guestB)].filter(Boolean).map((name) => ({ name })),
    type,
    strength,
    featureType: FEATURE_LABEL[featureType] ?? featureType,
    tableLabel: null,
    scopeLabel,
  });

  const submit = async () => {
    if (!guestA) {
      setError(t("rules.pickGuest"));
      return;
    }
    if (variant === "pair" && !guestB) {
      setError(t("rules.pickGuest"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (editing && rule) {
        mutate({
          method: "PATCH",
          path: `/weddings/${wid}/rules/${rule.id}`,
          body: {
            version: rule.version,
            type,
            strength,
            weight: strength === "soft" ? weight : 100,
            reasonText: reason,
            scope: scopeAll ? { allEvents: true } : { eventIds: scopeEvents },
          },
          weddingId: wid,
          coalesceKey: `rule:${wid}:${rule.id}`,
          debounceMs: 0,
          apply: "rulePatched",
        });
      } else {
        await rawRequest("POST", `/weddings/${wid}/rules`, {
          type,
          strength,
          weight: strength === "soft" ? weight : 100,
          subjects: variant === "pair"
            ? [{ kind: "guest", id: guestA }, { kind: "guest", id: guestB }]
            : [{ kind: "guest", id: guestA }],
          target: variant === "feature" ? { featureType } : undefined,
          scope: scopeAll ? { allEvents: true } : { eventIds: scopeEvents },
          reasonText: reason,
        });
        await import("@/store/loaders").then(({ loadSnapshot }) => loadSnapshot(wid));
      }
      setBusy(false);
      close();
    } catch (e) {
      setBusy(false);
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    }
  };

  const typeChoices = variant === "pair" ? PAIR_TYPES : FEATURE_TYPES;

  return (
    <Modal open={open} onClose={close} width={680} labelledBy="kkb-rule-editor">
      <MandalaCorner pos="tr" size={72} />
      <h2 id="kkb-rule-editor" className="font-display text-q1 text-ink-900">
        {editing ? t("rules.editTitle") : t("rules.newTitle")}
      </h2>

      <div className="mt-2 flex gap-2" role="group" aria-label={t("rules.variant")}>
        {(["pair", "feature"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={variant === v} onClick={() => { setVariant(v); setType((v === "pair" ? "apart" : "near_feature")); }}
            className={`kkb-focus rounded-full border px-3 py-1 text-sm ${variant === v ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
            {v === "pair" ? t("rules.variantPair") : t("rules.variantFeature")}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-3 text-md text-ink-900">
        <div className="flex flex-wrap items-center gap-2">
          <Avatar avatar={guests.find((g) => g.id === guestA)?.avatar ?? "mummy"} name={nameOf(guestA) || t("rules.guest")} size={40} />
          <select value={guestA} onChange={(e) => setGuestA(e.target.value)} aria-label={t("rules.guestA")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm">
            <option value="">{t("rules.guest")}</option>
            {guests.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <span className="font-quirky">{t("rules.ko")}</span>
          {variant === "pair" && (
            <>
              <Avatar avatar={guests.find((g) => g.id === guestB)?.avatar ?? "papa"} name={nameOf(guestB) || t("rules.guest")} size={40} />
              <select value={guestB} onChange={(e) => setGuestB(e.target.value)} aria-label={t("rules.guestB")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm">
                <option value="">{t("rules.guest")}</option>
                {guests.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </>
          )}
          <span className="font-quirky">{variant === "pair" ? t("rules.se") : ""}</span>
          <select value={type} onChange={(e) => setType(e.target.value as RuleType)} aria-label={t("rules.type")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm">
            {typeChoices.map((ty) => (
              <option key={ty} value={ty}>{ty === "apart" ? t("rules.apart") : ty === "together" ? t("rules.together") : ty === "near_feature" ? t("rules.near") : t("rules.away")}</option>
            ))}
          </select>
          {variant === "feature" && (
            <select value={featureType} onChange={(e) => setFeatureType(e.target.value as FeatureType)} aria-label={t("rules.feature")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm">
              {FEATURE_OPTIONS.map((f) => <option key={f} value={f}>{FEATURE_LABEL[f] ?? f}</option>)}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={strength} onChange={(e) => setStrength(e.target.value as "hard" | "soft")} aria-label={t("rules.strength")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm">
            <option value="hard">{t("rules.hard")}</option>
            <option value="soft">{t("rules.soft")}</option>
          </select>
          {strength === "soft" && (
            <label className="flex items-center gap-1 text-sm text-ink-600">
              {t("gossip.weight")}
              <input type="range" min={1} max={100} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="accent-marigold-500" />
              <span className="kkb-num">{weight}</span>
            </label>
          )}
          <button type="button" aria-pressed={scopeAll} onClick={() => setScopeAll(true)}
            className={`kkb-focus rounded-full border px-3 py-0.5 text-xs ${scopeAll ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>{t("gossip.scopeAll")}</button>
          {events.map((e) => {
            const on = scopeEvents.includes(e.id);
            return (
              <button key={e.id} type="button" aria-pressed={!scopeAll && on}
                onClick={() => { setScopeAll(false); setScopeEvents((l) => on ? l.filter((x) => x !== e.id) : [...l, e.id]); }}
                className={`kkb-focus rounded-full border px-3 py-0.5 text-xs ${!scopeAll && on ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>{e.label}</button>
            );
          })}
        </div>

        <label className="block text-sm text-ink-600">
          {t("rules.reason")}
          <input value={reason} onChange={(e) => setReason(e.target.value)} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
        </label>

        <p className="rounded-input bg-cream-100 px-3 py-2 text-sm text-ink-900">{preview}</p>
        {error && <p role="alert" className="text-sm text-clash-500">{error}</p>}
      </div>

      <div className="mt-6 flex justify-end">
        <Button quirky busy={busy} onClick={() => void submit()}>{busy ? t("common.loading") : t("rules.save")}</Button>
      </div>
    </Modal>
  );
}
