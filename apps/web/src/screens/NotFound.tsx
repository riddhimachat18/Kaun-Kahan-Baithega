/** 404 (design 6.21): the baraat took a wrong turn. */
import { Link } from "react-router-dom";
import { Haathi } from "@/ui/motifs";
import { Header } from "@/app/Header";
import { useT } from "@/i18n/useT";

export function NotFound() {
  const t = useT();
  return (
    <>
      <Header title="404" />
      <main className="flex flex-col items-center gap-6 px-4 py-16 text-center">
        <Haathi size={180} />
        <h2 className="font-quirky text-q1 text-gold-300">{t("notfound.title")}</h2>
        <Link to="/shaadiyan" className="kkb-focus rounded-full bg-gold-500 px-6 py-2 font-quirky text-ink-900 shadow-pill">
          {t("notfound.home")}
        </Link>
      </main>
    </>
  );
}
