/**
 * S5 Event setup sheet (design 6.5): right drawer on desktop / bottom sheet on mobile.
 * Create mode adds an event with a default layout (route 11); edit mode patches label,
 * Devanagari label, date, start time and order (route 12), duplicates hall + RSVPs from
 * another event (route 14) and deletes with an O6 confirm listing what is lost.
 */
import { useEffect, useState } from "react";
import { Drawer } from "@/ui/Drawer";
import { Button } from "@/ui/Button";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { useT } from "@/i18n/useT";
import { useOverlays } from "@/app/overlays";
import { useShaadiStore, type Snapshot } from "@/store/shaadiStore";
import { EVENT_META, EVENT_ORDER, accentText, type EventType } from "@/features/events";
import { mutate } from "@/api/queue";
import { rawRequest, isApiError } from "@/api/client";
import { withFreshStats } from "@/store/derive";
import { cacheSnapshot, loadSnapshot } from "@/store/loaders";
import { TrashIcon } from "@/ui/icons";
import { toast } from "@/ui/toastStore";

export function EventSheet({ wid, snapshot }: { wid: string; snapshot: Snapshot }) {
  const t = useT();
  const sheet = useOverlays((s) => s.eventSheet);
  const close = useOverlays((s) => s.closeEventSheet);
  const event = useShaadiStore((s) => (sheet.mode === "edit" ? s.snapshots[wid]?.events.find((e) => e.id === sheet.eventId) : undefined));
  const open = sheet.mode !== "closed";

  const [type, setType] = useState<EventType>("sangeet");
  const [label, setLabel] = useState("");
  const [labelHi, setLabelHi] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [order, setOrder] = useState(snapshot.events.length);
  const [seatMaybes, setSeatMaybes] = useState(false);
  const [copyFrom, setCopyFrom] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (sheet.mode === "edit" && event) {
      setType(event.type);
      setLabel(event.label);
      setLabelHi(event.labelHi ?? "");
      setDate(event.date ?? "");
      setStartTime(event.startTime ?? "");
      setOrder(event.order);
      setSeatMaybes(false);
      setCopyFrom("");
    } else if (sheet.mode === "create") {
      setType("sangeet");
      setLabel("");
      setLabelHi("");
      setDate("");
      setStartTime("");
      setOrder(snapshot.events.length);
    }
    setError(null);
  }, [sheet, event, snapshot.events.length]);

  const patch = (patchBody: Record<string, unknown>) => {
    if (sheet.mode !== "edit" || !event) return;
    mutate({
      method: "PATCH",
      path: `/weddings/${wid}/events/${event.id}`,
      body: { version: event.version, ...patchBody },
      weddingId: wid,
      coalesceKey: `event:${wid}:${event.id}`,
      debounceMs: 800,
      apply: "eventPatched",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => withFreshStats({
          ...s,
          events: s.events.map((e) => (e.id === event.id ? { ...e, ...patchBody, version: e.version + 1 } : e)),
        }));
        cacheSnapshot(wid);
      },
    });
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const meta = EVENT_META[type];
      const body = {
        type,
        label: label || meta.label,
        labelHi: labelHi || meta.labelHi,
        date: date || undefined,
        startTime: startTime || undefined,
        order,
      };
      if (copyFrom) {
        await rawRequest("POST", `/weddings/${wid}/events/${copyFrom}/duplicate`);
        if (body.label !== EVENT_META[type].label || body.labelHi !== EVENT_META[type].labelHi || date || startTime) {
          const dupList = await import("@/store/loaders").then(({ loadSnapshot }) => loadSnapshot(wid));
          void dupList;
        }
      } else {
        await rawRequest("POST", `/weddings/${wid}/events`, body);
      }
      await loadSnapshot(wid);
      toast({ kind: "success", title: t("event.created") });
      setBusy(false);
      close();
    } catch (e) {
      setBusy(false);
      setError(isApiError(e) ? e.messageHi : t("error.page"));
    }
  };

  const remove = () => {
    if (sheet.mode !== "edit" || !event) return;
    setConfirmDelete(false);
    mutate({
      method: "DELETE",
      path: `/weddings/${wid}/events/${event.id}`,
      weddingId: wid,
      apply: "eventDeleted",
      optimistic: () => {
        useShaadiStore.getState().patchSnapshot(wid, (s) => withFreshStats({
          ...s,
          events: s.events.filter((e) => e.id !== event.id),
          layouts: Object.fromEntries(Object.entries(s.layouts).filter(([id]) => id !== event.id)),
          rsvps: Object.fromEntries(Object.entries(s.rsvps).filter(([id]) => id !== event.id)),
          currentPlans: Object.fromEntries(Object.entries(s.currentPlans).filter(([id]) => id !== event.id)),
          openClashes: s.openClashes.filter((k) => k.eventId !== event.id),
        }));
        cacheSnapshot(wid);
      },
    });
    close();
  };

  return (
    <>
      <Drawer
        open={open}
        onClose={close}
        title={sheet.mode === "edit" ? t("event.editTitle") : t("event.newTitle")}
        titleHi={sheet.mode === "edit" ? event?.labelHi : "नया समारोह"}
        width={420}
        labelledBy="kkb-event-sheet"
      >
        <div className="space-y-5">
          <fieldset>
            <legend className="text-sm text-ink-600">{t("event.type")}</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {EVENT_ORDER.map((e) => {
                const meta = EVENT_META[e];
                const on = type === e;
                return (
                  <button key={e} type="button" aria-pressed={on} onClick={() => { setType(e); if (!label) setLabel(meta.label); if (!labelHi) setLabelHi(meta.labelHi); }}
                    className="kkb-focus rounded-full border-2 px-3 py-1 text-sm"
                    style={{ borderColor: meta.accent, background: on ? meta.accent : "transparent", color: on ? accentText(e) : "var(--kkb-ink-900)" }}>
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-ink-600">
              {t("event.label")}
              <input data-autofocus value={label} onChange={(e) => { setLabel(e.target.value); patch({ label: e.target.value }); }} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
            </label>
            <label className="text-sm text-ink-600">
              {t("event.labelHi")}
              <input value={labelHi} lang="hi" onChange={(e) => { setLabelHi(e.target.value); patch({ labelHi: e.target.value }); }} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
            </label>
            <label className="text-sm text-ink-600">
              {t("event.date")}
              <input type="date" value={date} onChange={(e) => { setDate(e.target.value); patch({ date: e.target.value || null }); }} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
            </label>
            <label className="text-sm text-ink-600">
              {t("event.startTime")}
              <input type="time" value={startTime} onChange={(e) => { setStartTime(e.target.value); patch({ startTime: e.target.value || null }); }} className="kkb-paper kkb-focus mt-1 block w-full px-3 py-2 text-md text-ink-900" />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm text-ink-900">
            <input type="checkbox" checked={seatMaybes} onChange={(e) => setSeatMaybes(e.target.checked)} className="kkb-focus h-4 w-4 accent-mehendi-600" />
            {t("event.seatMaybes")}
          </label>

          {sheet.mode === "create" && (
            <label className="block text-sm text-ink-600">
              {t("event.copyFrom")}
              <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value)} aria-label={t("event.copyFrom")} className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900">
                <option value="">{t("import.none")}</option>
                {snapshot.events.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
              </select>
            </label>
          )}

          {sheet.mode === "edit" && (
            <label className="block text-sm text-ink-600">
              {t("event.duplicateFrom")}
              <select defaultValue="" onChange={(e) => { const v = e.target.value; if (!v) return; void rawRequest("POST", `/weddings/${wid}/events/${v}/duplicate`).then(() => loadSnapshot(wid)); }}
                aria-label={t("event.duplicateFrom")} className="kkb-paper kkb-focus mt-1 block w-full px-2 py-1.5 text-sm text-ink-900">
                <option value="">{t("import.none")}</option>
                {snapshot.events.filter((e) => e.id !== event?.id).map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
              </select>
            </label>
          )}

          {error && <p role="alert" className="text-sm text-clash-500">{error}</p>}

          <div className="flex items-center justify-between pt-2">
            {sheet.mode === "edit" ? (
              <Button variant="danger" onClick={() => setConfirmDelete(true)}><TrashIcon size={16} /> {t("event.delete")}</Button>
            ) : (
              <span />
            )}
            {sheet.mode === "create" && (
              <Button quirky busy={busy} onClick={() => void create()}>{busy ? t("common.loading") : t("event.create")}</Button>
            )}
          </div>
        </div>
      </Drawer>

      {sheet.mode === "edit" && (
        <ConfirmDialog
          open={confirmDelete}
          title={t("event.deleteTitle", { label: event?.label ?? "" })}
          body={t("event.deleteBody")}
          confirmLabel={t("event.delete")}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </>
  );
}
