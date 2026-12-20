/**
 * S20 Settings (design 6.20): sound, motion, language, gossip defaults, account, data.
 * All preference writes go through uiStore (persisted locally and mirrored to route 3
 * by uiSync.ts).
 */
import { Header } from "@/app/Header";
import { Button } from "@/ui/Button";
import { GotaBorder, MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";
import { useUiStore } from "@/store/uiStore";
import { useShaadiStore } from "@/store/shaadiStore";
import { resetDemoCache } from "@/store/persist";

export function Settings() {
  const t = useT();
  const prefs = useUiStore((s) => s.prefs);
  const setPrefs = useUiStore((s) => s.setPrefs);
  const jukebox = useUiStore((s) => s.jukebox);
  const setJukebox = useUiStore((s) => s.setJukebox);
  const snapshots = useShaadiStore((s) => s.snapshots);

  const downloadData = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), snapshots }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kkb-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const signOut = () => {
    localStorage.removeItem("kkb.ui");
    window.location.href = "/";
  };

  return (
    <>
      <Header title={t("settings.title")} titleHi="सेटिंग्स" />
      <main className="mx-auto grid max-w-3xl gap-4 px-4 pb-12 md:px-8 md:grid-cols-2">
        {/* Sound */}
        <section className="kkb-card relative p-5">
          <MandalaCorner pos="tr" size={64} />
          <h2 className="font-display text-q3 text-ink-900">{t("settings.sound")}</h2>
          <label className="mt-3 flex items-center gap-2 text-sm text-ink-900">
            <input type="checkbox" checked={prefs.sound} onChange={(e) => setPrefs({ sound: e.target.checked })} className="kkb-focus h-4 w-4 accent-mehendi-600" />
            {t("settings.soundOn")}
          </label>
          <label className="mt-3 block text-sm text-ink-600">
            {t("settings.volume")}
            <input type="range" min={0} max={100} value={Math.round(jukebox.volume * 100)}
              onChange={(e) => setJukebox({ volume: Number(e.target.value) / 100 })}
              className="mt-1 block w-full accent-marigold-500" />
          </label>
        </section>

        {/* Motion */}
        <section className="kkb-card relative p-5">
          <h2 className="font-display text-q3 text-ink-900">{t("settings.motion")}</h2>
          <label className="mt-3 flex items-center gap-2 text-sm text-ink-900">
            <input type="checkbox" checked={prefs.reducedMotion} onChange={(e) => setPrefs({ reducedMotion: e.target.checked })} className="kkb-focus h-4 w-4 accent-mehendi-600" />
            {t("settings.lessMotion")}
          </label>
          <p className="mt-2 text-xs text-ink-600">{t("settings.motionHint")}</p>
        </section>

        {/* Language */}
        <section className="kkb-card relative p-5">
          <h2 className="font-display text-q3 text-ink-900">{t("settings.language")}</h2>
          <div className="mt-3 flex gap-2">
            {(["hinglish", "en"] as const).map((l) => (
              <button key={l} type="button" aria-pressed={prefs.lang === l} onClick={() => setPrefs({ lang: l })}
                className={`kkb-focus rounded-full border px-4 py-1 text-sm ${prefs.lang === l ? "border-gold-700 bg-cream-200 text-ink-900" : "border-cream-200 text-ink-600"}`}>
                {l === "hinglish" ? "Hinglish" : "English"}
              </button>
            ))}
          </div>
        </section>

        {/* Gossip defaults */}
        <section className="kkb-card relative p-5">
          <GotaBorder edge="bottom" />
          <h2 className="font-display text-q3 text-ink-900">{t("settings.gossip")}</h2>
          <p className="mt-2 text-xs text-ink-600">{t("settings.gossipHint")}</p>
          <p className="mt-2 text-sm text-ink-600">{t("settings.autoConfirm")}: {t("common.off")}</p>
        </section>

        {/* Account */}
        <section className="kkb-card relative p-5">
          <h2 className="font-display text-q3 text-ink-900">{t("settings.account")}</h2>
          <p className="mt-2 text-sm text-ink-600">demo@kkb.app</p>
          <Button variant="danger" className="mt-3" onClick={signOut}>{t("settings.signOut")}</Button>
        </section>

        {/* Data + demo reset */}
        <section className="kkb-card relative p-5">
          <h2 className="font-display text-q3 text-ink-900">{t("settings.data")}</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button variant="onCream" onClick={downloadData}>{t("settings.download")}</Button>
            <Button variant="danger" onClick={() => void resetDemoCache()}>{t("settings.resetDemo")}</Button>
          </div>
          <p className="mt-2 text-xs text-ink-600">{t("settings.resetDemoHint")}</p>
        </section>
      </main>
    </>
  );
}
