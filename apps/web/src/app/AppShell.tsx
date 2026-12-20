/**
 * App shell (design 4): rail, header, event tabs, content, toasts and the jukebox. The
 * shell never unmounts, so music and polling survive navigation. It also records the
 * route for restore-on-reload (spec 9.2 step 1).
 */
import { useEffect } from "react";
import { Outlet, useLocation, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { SideRail, MobileBar } from "./SideRail";
import { Toaster } from "@/ui/Toaster";
import { OfflineStrip } from "@/ui/SavePill";
import { Jukebox } from "@/features/jukebox/Jukebox";
import { useUiStore } from "@/store/uiStore";

export function AppShell() {
  const { pathname, search } = useLocation();
  const { wid, event } = useParams();
  const reduced = useUiStore((s) => s.prefs.reducedMotion);

  useEffect(() => {
    const ui = useUiStore.getState();
    ui.setLastRoute(pathname + search);
    if (wid) ui.setLastWedding(wid);
    if (wid && event) ui.setLastEvent(wid, event);
  }, [pathname, search, wid, event]);

  useEffect(() => {
    document.documentElement.classList.toggle("kkb-reduced", reduced);
  }, [reduced]);

  return (
    <div className="kkb-carpet min-h-screen">
      <SideRail />
      <div className="min-h-screen pb-20 md:pb-0 md:pl-[72px]">
        <OfflineStrip />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={event ?? wid ?? pathname.split("/")[1] ?? "root"}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
            transition={{ duration: 0.2 }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </div>
      <MobileBar />
      <Jukebox floating />
      <Toaster />
    </div>
  );
}
