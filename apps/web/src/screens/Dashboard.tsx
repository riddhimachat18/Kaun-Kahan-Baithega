/**
 * S2 Shaadi Dashboard (design 6.2): invitation cards with the cover chibi peeking over
 * the edge, 3D tilt and gold shimmer on hover, and the "+ Nayi Shaadi" card first.
 */
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { Header } from "@/app/Header";
import { useShaadiStore, sortWeddings, type Wedding } from "@/store/shaadiStore";
import { loadWeddings, cacheWeddings } from "@/store/loaders";
import { mutate } from "@/api/queue";
import { rawRequest, newUuid, isApiError } from "@/api/client";
import { Avatar } from "@/ui/Avatar";
import { Diya, GotaBorder, Haathi, MandalaCorner } from "@/ui/motifs";
import { DotsIcon } from "@/ui/icons";
import { ConfirmDialog } from "@/ui/ConfirmDialog";
import { toast } from "@/ui/toastStore";
import { useT } from "@/i18n/useT";
import { useUiStore } from "@/store/uiStore";
import { broadcast } from "@/store/broadcast";
import { NewShaadi } from "./NewShaadi";

function formatDate(d?: string | null): string | null {
  if (!d) return null;
  return new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function WeddingCard({ w, onDelete, onDuplicate }: { w: Wedding; onDelete: () => void; onDuplicate: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const reduced = useUiStore((s) => s.prefs.reducedMotion);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [menu, setMenu] = useState(false);
  const [flip, setFlip] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: MouseEvent) => {
    if (reduced || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setTilt({ x: ((e.clientY - r.top) / r.height - 0.5) * -4, y: ((e.clientX - r.left) / r.width - 0.5) * 4 });
  };
  const open = () => {
    if (reduced) return navigate(`/shaadi/${w.id}`);
    setFlip(true);
    window.setTimeout(() => navigate(`/shaadi/${w.id}`), 380);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      animate={{ rotateX: tilt.x, rotateY: flip ? 180 : tilt.y }}
      transition={{ duration: flip ? 0.45 : 0.2 }}
      style={{ transformPerspective: 900 }}
      className="group relative pt-10"
    >
      <div className="absolute left-6 top-0 z-10 transition-transform duration-200 group-hover:-translate-y-1.5">
        <Avatar avatar={w.coverAvatar ?? "ladki"} name={w.title} size={72} ring="both" />
      </div>
      <div
        role="link"
        tabIndex={0}
        onClick={open}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open()}
        className="kkb-card kkb-shimmer kkb-focus relative flex h-[240px] cursor-pointer flex-col p-6 pt-12"
      >
        <MandalaCorner pos="tr" size={64} />
        <GotaBorder edge="bottom" />
        <h3 className="font-display text-q1 text-ink-900">{w.title}</h3>
        <svg viewBox="0 0 120 8" className="mt-1 h-2 w-28 text-gold-500" aria-hidden="true">
          <path d="M2 4 Q 30 0 60 4 T 118 4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <p className="mt-2 text-sm text-ink-600">{[formatDate(w.date), w.city].filter(Boolean).join(" · ") || " "}</p>
        <div className="mt-auto flex flex-wrap gap-4 text-sm text-ink-900">
          <span><b className="kkb-num font-display text-md">{w.stats.guests}</b> {t("dash.guests")}</span>
          <span><b className="kkb-num font-display text-md">{w.stats.events}</b> {t("dash.events")}</span>
          <span><b className="kkb-num font-display text-md">{w.stats.seatedPct}%</b> {t("dash.seated")}</span>
          {w.stats.openClashes > 0 && (
            <span className="flex items-center gap-1 text-clash-500">
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-clash-500 text-[10px] font-bold text-cream-50">!</span>
              <b className="kkb-num">{w.stats.openClashes}</b> {t("dash.clashes")}
            </span>
          )}
        </div>
      </div>
      <div className="absolute right-4 top-14 z-10">
        <button
          type="button"
          aria-label="Menu"
          aria-expanded={menu}
          onClick={(e) => {
            e.stopPropagation();
            setMenu((m) => !m);
          }}
          className="kkb-focus rounded-full p-1.5 text-ink-600 hover:bg-cream-100"
        >
          <DotsIcon size={20} />
        </button>
        {menu && (
          <div className="kkb-card-flat absolute right-0 mt-1 w-48 overflow-hidden py-1 shadow-card" onMouseLeave={() => setMenu(false)}>
            <button type="button" className="kkb-focus block w-full px-4 py-2 text-left text-sm hover:bg-cream-100" onClick={() => { setMenu(false); onDuplicate(); }}>
              {t("dash.menu.duplicate")}
            </button>
            <button type="button" className="kkb-focus block w-full px-4 py-2 text-left text-sm text-clash-500 hover:bg-cream-100" onClick={() => { setMenu(false); onDelete(); }}>
              {t("dash.menu.delete")}
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function NewCard({ onClick }: { onClick: () => void }) {
  const t = useT();
  return (
    <div className="pt-10">
      <button
        type="button"
        onClick={onClick}
        className="kkb-focus group flex h-[240px] w-full flex-col items-center justify-center gap-3 rounded-card border-2 border-dashed border-gold-500 text-gold-300 transition hover:bg-velvet-600"
      >
        <span className="text-4xl leading-none">+</span>
        <span className="flex items-end gap-1 font-hand text-q2">
          <span className="inline-block w-24 border-b-2 border-dashed border-gold-500" />
          <Diya size={18} flameOnly />
          <span className="font-display">ki Shaadi</span>
        </span>
        <span className="font-quirky text-md">{t("dash.new")}</span>
      </button>
    </div>
  );
}

export function Dashboard({ newOpen = false }: { newOpen?: boolean }) {
  const t = useT();
  const navigate = useNavigate();
  const weddings = useShaadiStore((s) => s.weddings);
  const loaded = useShaadiStore((s) => s.weddingsLoaded);
  const [confirm, setConfirm] = useState<Wedding | null>(null);

  useEffect(() => {
    void loadWeddings();
  }, []);

  const remove = (w: Wedding) => {
    setConfirm(null);
    const before = useShaadiStore.getState().weddings;
    mutate({
      method: "DELETE",
      path: `/weddings/${w.id}`,
      optimistic: () => {
        useShaadiStore.getState().removeWedding(w.id);
        cacheWeddings();
        broadcast({ type: "weddings" });
      },
      rollback: () => {
        useShaadiStore.getState().setWeddings(before);
        cacheWeddings();
      },
    });
  };

  const duplicate = async (w: Wedding) => {
    try {
      const res = await rawRequest<{ wedding: Wedding }>("POST", `/weddings/${w.id}/duplicate`, {}, { "Idempotency-Key": newUuid() });
      useShaadiStore.getState().upsertWedding(res.wedding);
      cacheWeddings();
      toast({ kind: "success", title: t("dash.duplicated", { title: res.wedding.title }), avatar: res.wedding.coverAvatar ?? "ladki" });
    } catch (e) {
      toast({ kind: "error", title: isApiError(e) ? e.messageHi : t("error.page") });
    }
  };

  const list = sortWeddings(weddings);

  return (
    <>
      <Header title={t("dash.title")} titleHi={t("dash.titleHi")} />
      <main className="px-4 pb-12 md:px-8">
        {!loaded ? (
          <div className="grid gap-8 pt-10 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="kkb-skeleton kkb-shimmer h-[240px] rounded-card bg-velvet-600" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid gap-8 sm:grid-cols-2 xl:grid-cols-3">
              <NewCard onClick={() => navigate("/new")} />
              {list.map((w) => (
                <WeddingCard key={w.id} w={w} onDelete={() => setConfirm(w)} onDuplicate={() => void duplicate(w)} />
              ))}
            </div>
            {list.length === 0 && (
              <div className="mt-12 flex flex-col items-center gap-4 text-center">
                <Haathi size={180} />
                <p className="font-quirky text-q2 text-gold-300">{t("dash.empty")}</p>
              </div>
            )}
          </>
        )}
      </main>
      <ConfirmDialog
        open={!!confirm}
        title={confirm ? t("dash.delete.title", { title: confirm.title }) : ""}
        body={t("dash.delete.body")}
        confirmLabel={t("dash.delete.yes")}
        onConfirm={() => confirm && remove(confirm)}
        onCancel={() => setConfirm(null)}
      />
      <NewShaadi open={newOpen} onClose={() => navigate("/shaadiyan")} />
    </>
  );
}
