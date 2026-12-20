/**
 * Step 1 verification surface: carpet recipe, tokens, fonts and every motif component.
 * Replaced by the real router in step 2 (app shell).
 */
import {
  Toran,
  MandalaCorner,
  Paisley,
  Jharokha,
  Diya,
  Kalash,
  Haathi,
  Rangoli,
  GotaBorder,
  Shehnai,
  Dhol,
} from "@/ui/motifs";
import { Avatar } from "@/ui/Avatar";
import type { AvatarKey } from "@/ui/Avatar";

const ALL_AVATARS: AvatarKey[] = ["dada", "dadi", "papa", "mummy", "ladka", "ladki", "munna", "munni"];

export function StepOnePreview() {
  return (
    <div className="kkb-carpet min-h-screen">
      <Toran />
      <main className="mx-auto max-w-4xl px-8 py-16">
        <h1 className="font-display text-h2 text-gold-300">
          Kaun Kahan Baithega <span className="font-quirky text-q3 text-marigold-500">कौन कहाँ बैठेगा?</span>
        </h1>
        <p className="mt-2 text-sm text-gold-300">Theme step: tokens, carpet, fonts and motifs.</p>

        <section className="kkb-card relative mt-10 p-8">
          <MandalaCorner pos="tl" />
          <MandalaCorner pos="br" />
          <GotaBorder edge="bottom" />
          <h2 className="font-display text-q1 text-ink-900">Mehmaan · मेहमान</h2>
          <p className="mt-2 max-w-[70ch] text-body text-ink-900">
            Body copy sits on cream invitation cards with dark maroon ink, so long text stays readable on the red
            carpet. Numbers use tabular figures: <span className="kkb-num font-display">96</span> guests,
            <span className="kkb-num font-display"> 12</span> khandaan.
          </p>
          <div className="mt-6 flex flex-wrap gap-4">
            {ALL_AVATARS.map((key) => (
              <Avatar key={key} avatar={key} name={key === "dadi" ? "Kamla Devi" : AVATAR_NAMES[key]} size={64} />
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-6">
            <Paisley size={32} />
            <Diya size={32} />
            <Kalash size={32} />
            <Shehnai size={32} />
            <Dhol size={32} />
            <Rangoli size={72} spin />
            <Diya size={20} flameOnly />
          </div>
        </section>

        <section className="mt-10">
          <Jharokha className="kkb-card" width={640}>
            <p className="font-hand text-body text-ink-900">Jharokha arch frame with hand-written Kalam text.</p>
            <Haathi size={140} className="mt-4 justify-center" />
          </Jharokha>
        </section>
      </main>
    </div>
  );
}

const AVATAR_NAMES: Record<AvatarKey, string> = {
  dada: "Dada ji",
  dadi: "Dadi ji",
  papa: "Papa",
  mummy: "Mummy",
  ladka: "Bhaiya",
  ladki: "Didi",
  munna: "Munna",
  munni: "Munni",
};
