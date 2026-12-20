/**
 * S9 Khandaan (design 6.9): family cards with side bands and member clusters, the
 * keep-together segmented control (route 22), drag-and-drop from the unassigned column
 * and a keyboard fallback picker, plus "+ Naya khandaan".
 */
import { useMemo, useState } from "react";
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { useWeddingParams } from "@/app/useWeddingParams";
import { Avatar } from "@/ui/Avatar";
import { Button } from "@/ui/Button";
import { Modal } from "@/ui/Modal";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { GotaBorder, MandalaCorner } from "@/ui/motifs";
import { PlusIcon, TrashIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";
import { mutate } from "@/api/queue";
import { rawRequest, isApiError } from "@/api/client";
import { useShaadiStore, type Snapshot } from "@/store/shaadiStore";
import { cacheSnapshot } from "@/store/loaders";

type Family = Snapshot["families"][number];
type Guest = Snapshot["guests"][number];

const KEEP = [
  { value: "must", labelKey: "families.keepMust" },
  { value: "prefer", labelKey: "families.keepPrefer" },
  { value: "no", labelKey: "families.keepNo" },
] as const;

const sideBand = (side: string) => (side === "ladkewale" ? "bg-peacock-600" : side === "ladkiwale" ? "bg-rani-500" : "bg-gold-700");

function FamilyCard({ wid, family, members, unassigned, onPickUnassigned }: {
  wid: string;
  family: Family;
  members: Guest[];
  unassigned: Guest[];
  onPickUnassigned: (fid: string) => void;
}) {
  const t = useT();
  const [dragOver, setDragOver] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const patch = (patchBody: Record<string, unknown>) =>
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/families/${family.id}`,
      body: { version: family.version, ...patchBody },
      weddingId: wid,
      coalesceKey: `family:${wid}:${family.id}`,
      debounceMs: 800,
      apply: "familyPatched",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({
          ...s,
          families: s.families.map((f) => (f.id === family.id ? { ...f, ...patchBody, version: f.version + 1 } : f)),
        }));
        cacheSnapshot(wid);
      },
    });

  const drop = (gid: string) => {
    const guest = unassigned.find((g) => g.id === gid);
    if (!guest) return;
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/guests/${gid}`,
      body: { version: guest.version, familyId: family.id },
      weddingId: wid,
      coalesceKey: `guest:${wid}:${gid}`,
      debounceMs: 400,
      apply: "guestPatched",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({
          ...s,
          guests: s.guests.map((g) => (g.id === gid ? { ...g, familyId: family.id } : g)),
        }));
        cacheSnapshot(wid);
      },
    });
  };

  return (
    <article
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); drop(e.dataTransfer.getData("text/kkb-guest")); }}
      className={`kkb-card relative overflow-hidden p-4 transition ${dragOver ? "scale-[1.02]" : ""}`}
    >
      <span className={`absolute inset-x-0 top-0 h-2 ${sideBand(family.side)}`} aria-hidden="true" />
      <GotaBorder edge="bottom" />
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-md text-ink-900">{family.name}</h3>
          <p className="text-xs text-ink-600">{members.length} {t("families.members")}</p>
        </div>
        <button type="button" aria-label={t("families.delete")} onClick={() => setConfirmDelete(true)} className="kkb-focus rounded-full p-1 text-ink-600 hover:bg-cream-100">
          <TrashIcon size={18} />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        {members.map((m) => (
          <span key={m.id} className={m.id === family.headGuestId ? "-translate-y-1.5" : ""}>
            <Avatar avatar={m.avatar} name={m.name} size={m.id === family.headGuestId ? 48 : 36} ring={m.side} />
          </span>
        ))}
      </div>
      <div className="mt-3">
        <span className="text-xs text-ink-600">{t("families.keepTogether")}</span>
        <div className="mt-1 flex flex-wrap gap-1" role="group" aria-label={t("families.keepTogether")}>
          {KEEP.map((k) => (
            <button key={k.value} type="button" aria-pressed={family.keepTogether === k.value}
              onClick={() => patch({ keepTogether: k.value })}
              className={`kkb-focus rounded-full border px-2.5 py-0.5 text-xs ${family.keepTogether === k.value ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
              {t(k.labelKey)}
            </button>
          ))}
        </div>
      </div>
      <button type="button" onClick={() => onPickUnassigned(family.id)} className="kkb-focus mt-3 rounded-full border border-dashed border-gold-500 px-3 py-1 text-xs text-ink-600 hover:bg-cream-100">
        {t("families.addMember")}
      </button>
      <ConfirmDialog
        open={confirmDelete}
        title={t("families.deleteTitle", { name: family.name })}
        body={t("families.deleteBody", { n: members.length })}
        confirmLabel={t("families.delete")}
        onConfirm={() => {
          setConfirmDelete(false);
          mutate({
            method: "DELETE",
            path: `/weddings/${wid}/families/${family.id}`,
            weddingId: wid,
            apply: "familyDeleted",
            optimistic: () => {
              useShaadiStore.getState().patchSnapshot(wid, (s) => ({
                ...s,
                families: s.families.filter((f) => f.id !== family.id),
                guests: s.guests.map((g) => (g.familyId === family.id ? { ...g, familyId: null } : g)),
              }));
              cacheSnapshot(wid);
            },
          });
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </article>
  );
}

export function Families() {
  const t = useT();
  const { wid, snapshot } = useWeddingParams();
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSide, setNewSide] = useState<"ladkewale" | "ladkiwale" | "both">("ladkewale");
  const [pickFamily, setPickFamily] = useState<string | null>(null);
  const [pickGuest, setPickGuest] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const unassigned = useMemo(
    () => (snapshot ? snapshot.guests.filter((g) => !g.familyId) : []),
    [snapshot],
  );

  if (!wid || !snapshot) return null;
  const families = snapshot.families;

  const assign = (fid: string | null) => {
    if (!pickGuest) return;
    const guest = snapshot.guests.find((g) => g.id === pickGuest);
    if (!guest) return;
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/guests/${guest.id}`,
      body: { version: guest.version, familyId: fid },
      weddingId: wid,
      coalesceKey: `guest:${wid}:${guest.id}`,
      debounceMs: 400,
      apply: "guestPatched",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => ({
          ...s,
          guests: s.guests.map((g) => (g.id === guest.id ? { ...g, familyId: fid } : g)),
        }));
        cacheSnapshot(wid);
      },
    });
    setPickGuest(null);
    setPickFamily(null);
  };

  const create = async () => {
    if (!newName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await rawRequest("POST", `/weddings/${wid}/families`, {
        name: newName.trim(),
        side: newSide,
        keepTogether: "prefer",
      });
      await import("@/store/loaders").then(({ loadSnapshot }) => loadSnapshot(wid));
      setBusy(false);
      setNewOpen(false);
      setNewName("");
    } catch (e) {
      setBusy(false);
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    }
  };

  return (
    <>
      <Header title={t("families.title")} titleHi="ख़ानदान" />
      <EventTabs />
      <main className="grid gap-8 px-4 pb-12 md:px-8 lg:grid-cols-[280px_1fr]">
        <aside className="kkb-card p-4">
          <h2 className="font-quirky text-md text-ink-900">{t("families.unassigned")}</h2>
          <p className="mt-1 text-xs text-ink-600">{t("families.dragHint")}</p>
          <ul className="mt-3 space-y-2">
            {unassigned.length === 0 && <li className="text-sm text-ink-600">{t("families.allAssigned")}</li>}
            {unassigned.map((g) => (
              <li key={g.id} className="flex items-center gap-2">
                <span draggable tabIndex={0} role="button"
                  aria-label={g.name}
                  onDragStart={(e) => e.dataTransfer.setData("text/kkb-guest", g.id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setPickGuest(g.id); }}
                  onClick={() => setPickGuest(g.id)}
                  className="kkb-focus flex cursor-grab items-center gap-2 rounded-full bg-cream-100 px-2 py-1"
                >
                  <Avatar avatar={g.avatar} name={g.name} size={32} ring={g.side} />
                  <span className="text-sm text-ink-900">{g.name}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>

        <div>
          <Button quirky onClick={() => setNewOpen(true)}><PlusIcon size={16} /> {t("families.new")}</Button>
          <div className="mt-4 columns-1 gap-4 md:columns-2 xl:columns-3 [&>*]:mb-4">
            {families.map((f) => (
              <FamilyCard
                key={f.id}
                wid={wid}
                family={f}
                members={snapshot.guests.filter((g) => g.familyId === f.id)}
                unassigned={unassigned}
                onPickUnassigned={(fid) => { setPickFamily(fid); }}
              />
            ))}
          </div>
        </div>
      </main>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} width={460} labelledBy="kkb-new-family">
        <h2 id="kkb-new-family" className="font-display text-q1 text-ink-900">{t("families.new")}</h2>
        <label className="mt-4 block text-sm text-ink-600">
          {t("families.name")}
          <input data-autofocus value={newName} onChange={(e) => setNewName(e.target.value)} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
        </label>
        <div className="mt-3 flex gap-2" role="group" aria-label={t("guests.side")}>
          {(["ladkewale", "ladkiwale", "both"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={newSide === s} onClick={() => setNewSide(s)}
              className={`kkb-focus rounded-full border px-3 py-1 text-sm ${newSide === s ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
              {s === "ladkewale" ? "Ladkewale" : s === "ladkiwale" ? "Ladkiwale" : "Dono"}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-clash-500">{error}</p>}
        <div className="mt-6 flex justify-end">
          <Button quirky busy={busy} onClick={() => void create()}>{busy ? t("common.loading") : t("families.create")}</Button>
        </div>
      </Modal>

      <Modal open={pickGuest !== null} onClose={() => { setPickGuest(null); setPickFamily(null); }} width={420} labelledBy="kkb-pick-family">
        <MandalaCorner pos="tl" size={64} />
        <h2 id="kkb-pick-family" className="font-display text-q2 text-ink-900">{t("families.pickTitle")}</h2>
        <p className="mt-1 text-sm text-ink-600">
          {snapshot.guests.find((g) => g.id === pickGuest)?.name ?? ""} → {t("guests.drawer.family")}
        </p>
        <div className="mt-4 max-h-72 space-y-1 overflow-y-auto">
          <button type="button" onClick={() => assign(null)} className="kkb-focus block w-full rounded-input px-3 py-2 text-left text-sm text-ink-900 hover:bg-cream-100">
            {t("guests.drawer.noFamily")}
          </button>
          {families.map((f) => (
            <button key={f.id} type="button" onClick={() => assign(f.id)} className="kkb-focus block w-full rounded-input px-3 py-2 text-left text-sm text-ink-900 hover:bg-cream-100"
              style={{ outlineOffset: pickFamily === f.id ? "2px" : undefined }}>
              {f.name}
            </button>
          ))}
        </div>
      </Modal>
    </>
  );
}
