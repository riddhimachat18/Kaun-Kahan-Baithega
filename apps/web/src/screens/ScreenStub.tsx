/** Placeholder for screens built in later steps; keeps every route of design 5.1 navigable. */
import { Header } from "@/app/Header";
import { EventTabs } from "@/app/EventTabs";
import { MandalaCorner } from "@/ui/motifs";
import { Avatar } from "@/ui/Avatar";
import { useT } from "@/i18n/useT";

interface StubProps {
  id: string;
  title: string;
  titleHi: string;
  step: string;
  eventScoped?: boolean;
}

export function ScreenStub({ id, title, titleHi, step, eventScoped = false }: StubProps) {
  const t = useT();
  return (
    <>
      <Header title={title} titleHi={titleHi} />
      {eventScoped && <EventTabs />}
      <main className="px-4 py-6 md:px-8">
        <section className="kkb-card relative mx-auto flex max-w-2xl items-center gap-6 p-8">
          <MandalaCorner pos="tl" />
          <MandalaCorner pos="br" />
          <Avatar avatar="munna" name="Munna" size={96} />
          <div>
            <p className="text-xs uppercase tracking-wide text-ink-600">{id}</p>
            <h2 className="font-display text-q1 text-ink-900">
              {title} <span className="font-quirky text-q3 text-gold-700" lang="hi">{titleHi}</span>
            </h2>
            <p className="mt-1 text-md text-ink-900">{t("stub.soon")}</p>
            <p className="text-sm text-ink-600">{t("stub.body")} ({step})</p>
          </div>
        </section>
      </main>
    </>
  );
}
