/**
 * S11 Niyam Ledger and Rishta Graph (design 6.11): grouped, filterable rule cards that
 * edit strength, weight and scope inline through the queue, the "+ Naya niyam" O5
 * editor, and the d3-force relationship graph with its legend.
 */
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { useOverlays } from "@/app/overlays";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { GotaBorder, MandalaCorner } from "@/ui/motifs";
import { PlusIcon, TrashIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";
import { mutate } from "@/api/queue";
import { useShaadiStore, type Snapshot } from "@/store/shaadiStore";
import { cacheSnapshot } from "@/store/loaders";
import { RULE_GROUPS, FEATURE_LABEL, scopeLabelOf, type Rule } from "@/features/rules";
import { RishtaGraph } from "./rules/RishtaGraph";
import { RuleEditor } from "./rules/RuleEditor";

type View = "ledger" | "graph";
type StrengthFilter = "all" | "hard" | "soft";
type SourceFilter = "all" | "gossip" | "manual";

export function Rules() {
  const t = useT();
  const { wid, snapshot } = useWeddingParams();
  const openRuleCreate = useOverlays((s) => s.openRuleCreate);
  const openRuleEdit = useOverlays((s) => s.openRuleEdit);
  const [view, setView] = useState<View>("ledger");
  const [eventFilter, setEventFilter] = useState("");
  const [strengthFilter, setStrengthFilter] = useState<StrengthFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [statusFilter, setStatusFilter] = useState("all");

  if (!wid || !snapshot) return null;

  const eventLabels = Object.fromEntries(snapshot.events.map((e) => [e.id, e.label]));
  const rules = useMemo(
    () =>
      snapshot.rules.filter((r) => {
        if (eventFilter) {
          const inScope = r.scope?.allEvents || (r.scope?.eventIds ?? []).includes(eventFilter);
          if (!inScope) return false;
        }
        if (strengthFilter !== "all" && r.strength !== strengthFilter) return false;
        if (sourceFilter !== "all" && (r.source?.kind ?? "manual") !== sourceFilter) return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        return true;
      }),
    [snapshot.rules, eventFilter, strengthFilter, sourceFilter, statusFilter],
  );

  const patch = (rule: Rule, patchBody: Record<string, unknown>) => {
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/rules/${rule.id}`,
      body: { version: rule.version, ...patchBody },
      weddingId: wid,
      coalesceKey: `rule:${wid}:${rule.id}`,
      debounceMs: 800,
      apply: "rulePatched",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({
          ...s,
          rules: s.rules.map((r) => (r.id === rule.id ? { ...r, ...patchBody, version: r.version + 1 } : r)),
        }));
        cacheSnapshot(wid);
      },
    });
  };

  const remove = (rule: Rule) =>
    mutate({
      method: "DELETE",
      path: `/weddings/${wid}/rules/${rule.id}`,
      weddingId: wid,
      apply: "ruleDeleted",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({ ...s, rules: s.rules.filter((r) => r.id !== rule.id) }));
        cacheSnapshot(wid);
      },
    });

  const guestOf = (id: string) => snapshot.guests.find((g) => g.id === id);

  return (
    <>
      <Header title={t("rules.title")} titleHi="नियम" />
      <EventTabs />
      <main className="space-y-6 px-4 pb-12 md:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex overflow-hidden rounded-full border border-gold-700" role="tablist" aria-label={t("rules.title")}>
            {(["ledger", "graph"] as View[]).map((v) => (
              <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)}
                className={`kkb-focus px-4 py-1.5 text-sm ${view === v ? "bg-cream-200 text-ink-900" : "text-ink-600"}`}>
                {v === "ledger" ? t("rules.ledger") : t("rules.graph")}
              </button>
            ))}
          </div>
          <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} aria-label={t("gossip.scope")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm text-ink-900">
            <option value="">{t("gossip.scopeAll")}</option>
            {snapshot.events.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
          <select value={strengthFilter} onChange={(e) => setStrengthFilter(e.target.value as StrengthFilter)} aria-label={t("rules.strength")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm text-ink-900">
            <option value="all">{t("rules.strength")}</option>
            <option value="hard">{t("rules.hard")}</option>
            <option value="soft">{t("rules.soft")}</option>
          </select>
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value as SourceFilter)} aria-label={t("rules.source")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm text-ink-900">
            <option value="all">{t("rules.source")}</option>
            <option value="gossip">{t("rules.fromGossip")}</option>
            <option value="manual">{t("rules.fromManual")}</option>
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t("rules.status")} className="kkb-paper kkb-focus px-2 py-1.5 text-sm text-ink-900">
            <option value="all">{t("rules.status")}</option>
            <option value="active">{t("rules.statusActive")}</option>
            <option value="proposed">{t("rules.statusProposed")}</option>
            <option value="disabled">{t("rules.statusDisabled")}</option>
          </select>
          <Button quirky className="ml-auto" onClick={openRuleCreate}><PlusIcon size={16} /> {t("rules.new")}</Button>
        </div>

        {view === "ledger" ? (
          rules.length === 0 ? (
            <div className="kkb-card relative mx-auto max-w-md p-8 text-center">
              <MandalaCorner pos="tl" />
              <Avatar avatar="dadi" name="Dadi" size={88} />
              <p className="mt-3 text-md text-ink-900">{t("rules.empty")}</p>
            </div>
          ) : (
            <div className="space-y-8">
              {RULE_GROUPS.map((group) => {
                const groupRules = rules.filter((r) => group.types.includes(r.type));
                if (groupRules.length === 0) return null;
                return (
                  <section key={group.key}>
                    <h2 className="font-quirky text-md text-gold-700">{t(group.key)}</h2>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      {groupRules.map((rule) => (
                        <motion.article key={rule.id} layout className="kkb-card relative p-4">
                          <GotaBorder edge="bottom" />
                          <div className="flex items-start gap-3">
                            {(rule.subjects ?? []).slice(0, 3).map((s) =>
                              s.kind === "guest" ? (
                                <Avatar key={s.id} avatar={guestOf(s.id)?.avatar ?? "mummy"} name={guestOf(s.id)?.name ?? "?"} size={40} ring={guestOf(s.id)?.side ?? "none"} />
                              ) : (
                                <span key={s.id} className="rounded-full border border-gold-700 px-2 py-1 text-xs text-ink-600">
                                  {snapshot.families.find((f) => f.id === s.id)?.name.split(",")[0] ?? "Khandaan"}
                                </span>
                              ),
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-md text-ink-900">{rule.reasonText || rule.type}</p>
                              <p className="mt-1 text-xs text-ink-600">
                                {rule.target?.featureType ? `${FEATURE_LABEL[rule.target.featureType as keyof typeof FEATURE_LABEL] ?? rule.target.featureType} · ` : ""}
                                {scopeLabelOf(rule.scope, eventLabels)}
                                {rule.source?.kind === "gossip" && ` · ${t("rules.fromGossip")}`}
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className={`rounded-full border px-2 text-xs ${rule.strength === "hard" ? "border-clash-500 text-clash-500" : "border-marigold-500 text-marigold-500"}`}>
                              {rule.strength === "hard" ? t("rules.hard") : t("rules.soft")}
                            </span>
                            {rule.strength === "soft" && (
                              <label className="flex items-center gap-1 text-xs text-ink-600">
                                <input type="range" min={1} max={100} defaultValue={rule.weight ?? 50}
                                  onChange={(e) => patch(rule, { weight: Number(e.target.value) })}
                                  aria-label={t("gossip.weight")} className="accent-marigold-500" />
                                <span className="kkb-num">{rule.weight ?? 50}</span>
                              </label>
                            )}
                            <button type="button" onClick={() => patch(rule, { strength: rule.strength === "hard" ? "soft" : "hard" })}
                              className="kkb-focus rounded-full border border-cream-200 px-2 py-0.5 text-xs text-ink-600 hover:bg-cream-100">
                              {rule.strength === "hard" ? t("rules.makeSoft") : t("rules.makeHard")}
                            </button>
                            <button type="button" onClick={() => openRuleEdit(rule.id)} className="kkb-focus rounded-full border border-cream-200 px-2 py-0.5 text-xs text-peacock-600 hover:bg-cream-100">
                              {t("cta.editRule")}
                            </button>
                            <button type="button" aria-label={t("rules.delete")} onClick={() => remove(rule)} className="kkb-focus ml-auto rounded-full p-1 text-ink-600 hover:bg-cream-100">
                              <TrashIcon size={16} />
                            </button>
                          </div>
                        </motion.article>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )
        ) : (
          <RishtaGraph
            wid={wid}
            guests={snapshot.guests.map((g) => ({ id: g.id, name: g.name, avatar: g.avatar, side: g.side, familyId: g.familyId ?? null }))}
            rules={snapshot.rules}
            onEdgeClick={(rule) => openRuleEdit(rule.id)}
          />
        )}
      </main>
      <RuleEditor wid={wid} />
    </>
  );
}
