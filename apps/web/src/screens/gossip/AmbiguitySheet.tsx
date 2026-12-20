/** O4 ambiguity sheet: "Kaunse Gupta ji?" with candidate cards, create-guest and skip. */
import { useState } from "react";
import type { components } from "@kkb/contract/types";
import { Modal } from "@/ui/Modal";
import { Button } from "@/ui/Button";
import { Avatar } from "@/ui/Avatar";
import { MandalaCorner } from "@/ui/motifs";
import { useT } from "@/i18n/useT";

type Ambiguity = components["schemas"]["Ambiguity"];
type Guest = components["schemas"]["Guest"];

export function AmbiguitySheet({ open, ambiguity, guests, onClose, onAnswer }: {
  open: boolean;
  ambiguity: Ambiguity | null;
  guests: Guest[];
  onClose: () => void;
  onAnswer: (answer: { ambiguityId: string; guestId?: string; createGuestName?: string; skip?: boolean }) => void;
}) {
  const t = useT();
  const [createName, setCreateName] = useState("");
  if (!ambiguity) return null;
  return (
    <Modal open={open} onClose={onClose} width={640} labelledBy="kkb-amb-title">
      <MandalaCorner pos="tl" size={72} />
      <h2 id="kkb-amb-title" className="font-quirky text-q1 text-ink-900">{t("gossip.ambiguityTitle")}</h2>
      <p className="mt-1 font-hand text-md text-ink-600">“{ambiguity.quote ?? ambiguity.mention}”</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {(ambiguity.candidates ?? []).map((c) => {
          const guest = guests.find((g) => g.id === c.guestId);
          return (
            <button key={c.guestId} type="button"
              onClick={() => onAnswer({ ambiguityId: ambiguity.id, guestId: c.guestId })}
              className="kkb-card kkb-focus p-3 text-left transition hover:-translate-y-1">
              <Avatar avatar={guest?.avatar ?? "papa"} name={c.name} size={56} ring={guest?.side ?? "none"} />
              <p className="mt-2 text-sm font-semibold text-ink-900">{c.name}</p>
              <p className="text-xs text-ink-600">{guest?.relation ?? "—"}</p>
              <p className="kkb-num text-xs text-gold-700">{Math.round(c.score * 100)}%</p>
            </button>
          );
        })}
        <div className="kkb-card p-3">
          <p className="text-sm font-semibold text-ink-900">{t("gossip.createGuest")}</p>
          <input value={createName} onChange={(e) => setCreateName(e.target.value)} placeholder={ambiguity.mention}
            aria-label={t("gossip.createGuest")}
            className="kkb-paper kkb-focus mt-2 block w-full px-2 py-1 text-sm text-ink-900" />
          <Button variant="onCream" className="mt-2 px-3 py-1 text-sm"
            onClick={() => onAnswer({ ambiguityId: ambiguity.id, createGuestName: createName || ambiguity.mention })}>
            {t("families.create")}
          </Button>
        </div>
        <button type="button" onClick={() => onAnswer({ ambiguityId: ambiguity.id, skip: true })}
          className="kkb-focus rounded-card border border-dashed border-gold-500 p-3 text-sm text-ink-600 hover:bg-cream-100">
          {t("cta.later")}
        </button>
      </div>
      <p className="mt-4 text-xs text-ink-600">{t("gossip.aliasLearned")}</p>
    </Modal>
  );
}
