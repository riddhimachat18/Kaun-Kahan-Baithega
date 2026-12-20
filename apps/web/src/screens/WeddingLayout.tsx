/** Loads a shaadi's snapshot (cache first, then server) for every /shaadi/:wid route. */
import { useEffect } from "react";
import { Outlet, useParams } from "react-router-dom";
import { loadSnapshot } from "@/store/loaders";
import { useShaadiStore } from "@/store/shaadiStore";
import { NotFound } from "./NotFound";
import { Toran } from "@/ui/motifs";
import { EventSheet } from "@/app/EventSheet";

export function WeddingLayout() {
  const { wid } = useParams<{ wid: string }>();
  const snapshot = useShaadiStore((s) => (wid ? s.snapshots[wid] : undefined));
  const missing = useShaadiStore((s) => (wid ? s.missing[wid] : false));

  useEffect(() => {
    if (wid) void loadSnapshot(wid);
  }, [wid]);

  if (missing && !snapshot) return <NotFound />;
  if (!wid || !snapshot) {
    return (
      <div aria-busy="true">
        <Toran />
        <div className="space-y-4 px-4 py-6 md:px-8">
          <div className="kkb-skeleton kkb-shimmer h-10 w-72 rounded-full bg-velvet-600" />
          <div className="kkb-skeleton kkb-shimmer h-48 rounded-card bg-velvet-600" />
        </div>
      </div>
    );
  }
  return (
    <>
      <Outlet />
      <EventSheet wid={wid} snapshot={snapshot} />
    </>
  );
}
