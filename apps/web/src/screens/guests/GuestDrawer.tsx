/**
 * S7 Guest drawer (design 6.7): jharokha-headed right drawer with the 8-chibi picker,
 * alias chips, needs toggles in plain words, per-event RSVP pills and the rules that
 * name this guest. Every edit autosaves through mutate() (debounced 800 ms, coalesced).
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import type { components } from "@kkb/contract/types";
import { Drawer } from "@/ui/Drawer";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { Avatar, type AvatarKey } from "@/ui/Avatar";
import { GotaBorder } from "@/ui/motifs";
import { EarIcon, FlameIcon, DoorIcon, WheelchairIcon, TrashIcon, PlusIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";
import { useOverlays } from "@/app/overlays";
import { useShaadiStore, type Snapshot } from "@/store/shaadiStore";
import { mutate } from "@/api/queue";
import { rawRequest, isApiError } from "@/api/client";
import { defaultAvatar, AGE_LABEL, rulesForGuest, type AgeGroup, type Gender, type RsvpStatus } from "@/features/guests";

type Guest = Snapshot["guests"][number];
type Family = Snapshot["families"][number];

const AVATARS: AvatarKey[] = ["dada", "dadi", "papa", "mummy", "ladka", "ladki", "munna", "munni"];
const AGES: AgeGroup[] = ["elder", "adult", "young", "child"];
const GENDERS: Gender[] = ["f", "m", "x"];
const SIDES = ["ladkewale", "ladkiwale", "both"] as const;
const DIETS = ["veg", "nonveg", "jain"] as const;

interface Draft {
  name: string;
  aliases: string[];
  relation: string;
  side: (typeof SIDES)[number];
  familyId: string | null;
  avatar: AvatarKey;
  ageGroup: AgeGroup;
  gender: Gender;
  needs: { wheelchair: boolean; warmSeat: boolean; quietSeat: boolean; nearExit: boolean };
  diet: string | null;
  phone: string | null;
  notes: string | null;
}

const draftFrom = (g?: Guest): Draft => ({
  name: g?.name ?? "",
  aliases: g?.aliases ?? [],
  relation: g?.relation ?? "",
  side: (g?.side ?? "both") as Draft["side"],
  familyId: g?.familyId ?? null,
  avatar: g?.avatar ?? "mummy",
  ageGroup: (g?.ageGroup ?? "adult") as AgeGroup,
  gender: (g?.gender ?? "x") as Gender,
  needs: {
    wheelchair: g?.needs?.wheelchair ?? false,
    warmSeat: g?.needs?.warmSeat ?? (g?.ageGroup ?? "adult") === "elder",
    quietSeat: g?.needs?.quietSeat ?? (g?.ageGroup ?? "adult") === "elder",
    nearExit: g?.needs?.nearExit ?? false,
  },
  diet: g?.diet ?? null,
  phone: g?.phone ?? "",
  notes: g?.notes ?? "",
});

export function GuestDrawer({ wid, snapshot }: { wid: string; snapshot: Snapshot }) {
  const t = useT();
  const mode = useOverlays((s) => s.guestDrawer.mode);
  const guestId = useOverlays((s) => (s.guestDrawer.mode === "edit" ? s.guestDrawer.guestId : undefined));
  const close = useOverlays((s) => s.closeGuestDrawer);
  const guest = useShaadiStore((s) => (guestId ? s.snapshots[wid]?.guests.find((g) => g.id === guestId) : undefined));
  const [draft, setDraft] = useState<Draft>(() => draftFrom(guest));
  const [aliasText, setAliasText] = useState("");
  const [hoverAvatar, setHoverAvatar] = useState<AvatarKey | null>(null);
  const [creatingFamily, setCreatingFamily] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const editing = mode === "edit" && guest;
  const open = mode !== "closed";

  useEffect(() => {
    setDraft(draftFrom(guest));
    setAliasText("");
    setError(null);
  }, [guestId, mode]);

  const families = snapshot.families;
  const rules = useMemo(() => (editing && guest ? rulesForGuest(snapshot.rules, guest.id) : []), [snapshot.rules, editing, guest]);
  const events = [...snapshot.events].sort((a, b) => a.order - b.order);

  /** Autosave path for edits (design 6.7: no Save button). */
  const save = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    if (!editing || !guest) return;
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/guests/${guest.id}`,
      body: {
        version: guest.version,
        name: next.name,
        aliases: next.aliases,
        relation: next.relation || null,
        side: next.side,
        familyId: next.familyId,
        avatar: next.avatar,
        ageGroup: next.ageGroup,
        gender: next.gender,
        needs: next.needs,
        diet: next.diet,
        phone: next.phone || null,
        notes: next.notes || null,
      },
      weddingId: wid,
      coalesceKey: `guest:${wid}:${guest.id}`,
      debounceMs: 800,
      apply: "guestPatched",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({
          ...s,
          guests: s.guests.map((g) =>
            g.id === guest.id
              ? ({ ...g, ...next, version: g.version + 1, updatedAt: new Date().toISOString() } as typeof g)
              : g,
          ),
        }));
      },
    });
  };

  const create = async () => {
    if (!draft.name.trim()) {
      setError(t("guests.drawer.nameNeeded"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let familyId = draft.familyId;
      if (creatingFamily?.trim()) {
        const res = await rawRequest<{ family: Family }>("POST", `/weddings/${wid}/families`, {
          name: creatingFamily.trim(),
          side: draft.side,
          keepTogether: "prefer",
        });
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({
          ...s,
          families: [...s.families, res.family],
        }));
        familyId = res.family.id;
      }
      await rawRequest("POST", `/weddings/${wid}/guests`, {
        guests: [
          {
            name: draft.name.trim(),
            aliases: draft.aliases,
            relation: draft.relation || null,
            side: draft.side,
            familyId,
            avatar: draft.avatar,
            ageGroup: draft.ageGroup,
            gender: draft.gender,
            needs: draft.needs,
            diet: draft.diet,
            phone: draft.phone || null,
            notes: draft.notes || null,
            rsvp: Object.fromEntries(
              events.filter((e) => draft.ageGroup !== "child").map((e) => [e.id, "pending"]),
            ),
          },
        ],
      });
      await import("@/store/loaders").then(({ loadSnapshot }) => loadSnapshot(wid));
      setBusy(false);
      close();
    } catch (e) {
      setBusy(false);
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    }
  };

  const remove = () => {
    if (!editing || !guest) return;
    setConfirmDelete(false);
    mutate({
      method: "DELETE",
      path: `/weddings/${wid}/guests/${guest.id}`,
      weddingId: wid,
      apply: "guestDeleted",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => withGuestsRemoved(s, guest.id));
      },
    });
    close();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={close}
        title={editing ? t("guests.drawer.editTitle") : t("guests.drawer.newTitle")}
        titleHi={editing ? "मेहमान का ब्योरा" : "नया मेहमान"}
        width={480}
        labelledBy="kkb-guest-drawer"
      >
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            <div className="shrink-0">
              <Avatar avatar={hoverAvatar ?? draft.avatar} name={draft.name || t("guests.drawer.avatarAlt")} size={96} expression={hoverAvatar ? "stressed" : "happy"} ring="both" />
            </div>
            <label className="flex-1 text-sm text-ink-600">
              {t("guests.name")}
              <input
                data-autofocus
                value={draft.name}
                onChange={(e) => save({ name: e.target.value })}
                className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900"
              />
            </label>
          </div>

          <fieldset>
            <legend className="text-sm text-ink-600">{t("guests.drawer.avatar")}</legend>
            <div className="mt-2 grid grid-cols-8 gap-2">
              {AVATARS.map((a) => (
                <motion.button
                  key={a}
                  type="button"
                  aria-pressed={draft.avatar === a}
                  aria-label={a}
                  onMouseEnter={() => setHoverAvatar(a)}
                  onMouseLeave={() => setHoverAvatar(null)}
                  onFocus={() => setHoverAvatar(a)}
                  onBlur={() => setHoverAvatar(null)}
                  onClick={() => save({ avatar: a })}
                  animate={draft.avatar === a ? { y: [0, -6, 0] } : { y: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 28 }}
                  className="kkb-focus rounded-full"
                >
                  <Avatar avatar={a} name={a} size={40} ring={draft.avatar === a ? "both" : "none"} expression={hoverAvatar === a ? "stressed" : "happy"} />
                </motion.button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-ink-600">
              {t("guests.drawer.aliases")}
              <div className="mt-1 flex flex-wrap gap-1">
                {draft.aliases.map((al) => (
                  <span key={al} className="inline-flex items-center gap-1 rounded-full bg-cream-200 px-2 py-0.5 text-xs text-ink-900">
                    {al}
                    <button type="button" aria-label={`${t("common.cancel")} ${al}`} className="kkb-focus text-ink-600" onClick={() => save({ aliases: draft.aliases.filter((x) => x !== al) })}>×</button>
                  </span>
                ))}
              </div>
              <div className="mt-1 flex gap-2">
                <input
                  value={aliasText}
                  onChange={(e) => setAliasText(e.target.value)}
                  placeholder={t("guests.drawer.aliasHint")}
                  aria-label={t("guests.drawer.aliases")}
                  className="kkb-paper kkb-focus block w-full px-2 py-1.5 text-sm text-ink-900"
                />
                <Button
                  variant="onCream"
                  className="px-3 py-1"
                  aria-label={t("guests.drawer.aliasAdd")}
                  onClick={() => {
                    const v = aliasText.trim();
                    if (!v) return;
                    save({ aliases: [...new Set([...draft.aliases, v])] });
                    setAliasText("");
                  }}
                >
                  <PlusIcon size={16} />
                </Button>
              </div>
            </label>
            <label className="text-sm text-ink-600">
              {t("guests.drawer.relation")}
              <input value={draft.relation} onChange={(e) => save({ relation: e.target.value })} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
            </label>
          </div>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <div>
              <legend className="text-sm text-ink-600">{t("guests.drawer.side")}</legend>
              <div className="mt-1 flex flex-wrap gap-1">
                {SIDES.map((s) => (
                  <button key={s} type="button" aria-pressed={draft.side === s} onClick={() => save({ side: s })}
                    className={`kkb-focus rounded-full border px-3 py-1 text-sm ${draft.side === s ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
                    {s === "ladkewale" ? "Ladkewale" : s === "ladkiwale" ? "Ladkiwale" : "Dono"}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <legend className="text-sm text-ink-600">{t("guests.drawer.family")}</legend>
              <div className="mt-1 flex gap-2">
                <select
                  value={draft.familyId ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "__new") {
                      setCreatingFamily("");
                      return;
                    }
                    setCreatingFamily(null);
                    save({ familyId: v || null });
                  }}
                  aria-label={t("guests.drawer.family")}
                  className="kkb-paper kkb-focus block w-full px-2 py-1.5 text-sm text-ink-900"
                >
                  <option value="">{t("guests.drawer.noFamily")}</option>
                  {families.map((f) => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                  <option value="__new">{t("guests.drawer.newFamily")}</option>
                </select>
                {creatingFamily !== null && (
                  <input value={creatingFamily} onChange={(e) => setCreatingFamily(e.target.value)} placeholder={t("guests.drawer.familyName")} aria-label={t("guests.drawer.familyName")} className="kkb-paper kkb-focus block w-40 px-2 py-1.5 text-sm text-ink-900" />
                )}
              </div>
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <fieldset>
              <legend className="text-sm text-ink-600">{t("guests.drawer.age")}</legend>
              <div className="mt-1 flex flex-wrap gap-1">
                {AGES.map((a) => (
                  <button key={a} type="button" aria-pressed={draft.ageGroup === a}
                    onClick={() => save({ ageGroup: a, avatar: defaultAvatar(a, draft.gender), needs: { ...draft.needs, warmSeat: a === "elder" || draft.needs.warmSeat, quietSeat: a === "elder" || draft.needs.quietSeat } })}
                    className={`kkb-focus rounded-full border px-3 py-1 text-sm ${draft.ageGroup === a ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
                    {AGE_LABEL[a]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-sm text-ink-600">{t("guests.drawer.gender")}</legend>
              <div className="mt-1 flex flex-wrap gap-1">
                {GENDERS.map((g) => (
                  <button key={g} type="button" aria-pressed={draft.gender === g}
                    onClick={() => save({ gender: g, avatar: defaultAvatar(draft.ageGroup, g) })}
                    className={`kkb-focus rounded-full border px-3 py-1 text-sm ${draft.gender === g ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
                    {g === "f" ? "F" : g === "m" ? "M" : t("guests.drawer.other")}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <fieldset>
            <legend className="text-sm text-ink-600">{t("guests.drawer.needs")}</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {([
                ["wheelchair", t("needs.wheelchair"), <WheelchairIcon key="w" size={18} />],
                ["warmSeat", t("needs.warm"), <FlameIcon key="f" size={18} />],
                ["quietSeat", t("needs.quiet"), <EarIcon key="e" size={18} />],
                ["nearExit", t("needs.exit"), <DoorIcon key="d" size={18} />],
              ] as const).map(([key, label, icon]) => (
                <label key={key} className="flex items-center gap-2 rounded-input bg-cream-100 px-3 py-2 text-sm text-ink-900">
                  <input
                    type="checkbox"
                    checked={draft.needs[key as keyof Draft["needs"]]}
                    onChange={(e) => save({ needs: { ...draft.needs, [key]: e.target.checked } })}
                    className="kkb-focus h-4 w-4 accent-mehendi-600"
                  />
                  <span className="text-gold-700" aria-hidden="true">{icon}</span>
                  {label}
                </label>
              ))}
            </div>
            {draft.ageGroup === "elder" && <p className="mt-1 text-xs text-ink-600">{t("guests.drawer.elderNote")}</p>}
          </fieldset>

          {editing && guest && (
            <fieldset>
              <legend className="text-sm text-ink-600">{t("guests.drawer.rsvp")}</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {events.map((e) => {
                  const status = (snapshot.rsvps[e.id]?.[guest.id] ?? "pending") as RsvpStatus;
                  return (
                    <span key={e.id} className="rounded-full border border-gold-500 bg-cream-100 px-2 py-1 text-xs text-ink-900">
                      {e.label}: <b>{status}</b>
                    </span>
                  );
                })}
              </div>
              <p className="mt-1 text-xs text-ink-600">{t("guests.drawer.rsvpHint")}</p>
            </fieldset>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-ink-600">
              {t("guests.drawer.diet")}
              <select value={draft.diet ?? ""} onChange={(e) => save({ diet: (e.target.value || null) as Draft["diet"] })} aria-label={t("guests.drawer.diet")} className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900">
                <option value="">—</option>
                {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="text-sm text-ink-600">
              {t("guests.drawer.phone")}
              <input value={draft.phone ?? ""} inputMode="tel" onChange={(e) => save({ phone: e.target.value })} className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900" />
            </label>
          </div>
          <label className="block text-sm text-ink-600">
            {t("guests.drawer.notes")}
            <textarea value={draft.notes ?? ""} rows={2} onChange={(e) => save({ notes: e.target.value })} className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900" />
          </label>

          {rules.length > 0 && (
            <section className="relative">
              <GotaBorder edge="bottom" />
              <h3 className="text-sm font-semibold text-ink-900">{t("guests.drawer.rules")}</h3>
              <ul className="mt-1 space-y-1">
                {rules.map((r) => (
                  <li key={r.id}>
                    <Link to={`/shaadi/${wid}/rules`} className="kkb-focus block rounded-input px-2 py-1 text-sm text-peacock-600 hover:bg-cream-100">
                      {r.reasonText || r.type} · {r.strength === "hard" ? t("rules.hard") : t("rules.soft")}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {error && <p role="alert" className="text-sm text-clash-500">{error}</p>}

          <div className="flex items-center justify-between pt-2">
            {editing ? (
              <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                <TrashIcon size={16} /> {t("guests.drawer.delete")}
              </Button>
            ) : (
              <span />
            )}
            {!editing && (
              <Button quirky busy={busy} onClick={() => void create()}>
                {busy ? t("common.loading") : t("guests.drawer.add")}
              </Button>
            )}
          </div>
        </div>
      </Drawer>
      {editing && (
        <ConfirmDialog
          open={confirmDelete}
          title={t("guests.drawer.deleteTitle", { name: draft.name })}
          body={t("guests.drawer.deleteBody")}
          confirmLabel={t("guests.drawer.delete")}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}

/** Local removal used optimistically before the server confirms a delete. */
function withGuestsRemoved(s: Snapshot, gid: string): Snapshot {
  return {
    ...s,
    guests: s.guests.filter((g) => g.id !== gid),
    rsvps: Object.fromEntries(Object.entries(s.rsvps).map(([eid, map]) => {
      const copy = { ...map };
      delete copy[gid];
      return [eid, copy];
    })),
  };
}
