/** Guest-side helpers shared by S6/S7/S8: avatar defaults and RSVP pill cycling. */
import type { components } from "@kkb/contract/types";
import type { AvatarKey } from "@/ui/Avatar";

export type Guest = components["schemas"]["Guest"];
export type GuestInput = components["schemas"]["GuestInput"];
export type Family = components["schemas"]["Family"];
export type Rule = components["schemas"]["Rule"];
export type RsvpStatus = components["schemas"]["RsvpStatus"];

export type AgeGroup = components["schemas"]["AgeGroup"];
export type Gender = components["schemas"]["Gender"];

/** Backend route-16 default: pick the avatar from age group and gender ('x' uses the female face). */
export function defaultAvatar(ageGroup: AgeGroup = "adult", gender: Gender = "x"): AvatarKey {
  const female = gender === "m" ? false : true;
  return ({
    elder: female ? "dadi" : "dada",
    adult: female ? "mummy" : "papa",
    young: female ? "ladki" : "ladka",
    child: female ? "munni" : "munna",
  } as Record<string, AvatarKey>)[ageGroup] ?? "mummy";
}

export const AGE_LABEL: Record<AgeGroup, string> = {
  elder: "Bade buzurg",
  adult: "Adult",
  young: "Young",
  child: "Bachcha",
};

export const NEXT_RSVP: Record<RsvpStatus, RsvpStatus> = {
  yes: "no",
  no: "maybe",
  maybe: "pending",
  pending: "yes",
};

export const SIDE_LABEL: Record<string, string> = {
  ladkewale: "Ladkewale",
  ladkiwale: "Ladkiwale",
  both: "Dono",
};

/** Needs shown as icons with plain words (design 6.7); order matches the drawer toggles. */
export const NEED_ICONS: { key: keyof Guest["needs"]; labelKey: string }[] = [
  { key: "wheelchair", labelKey: "needs.wheelchair" },
  { key: "warmSeat", labelKey: "needs.warm" },
  { key: "quietSeat", labelKey: "needs.quiet" },
  { key: "nearExit", labelKey: "needs.exit" },
];

/** Rules naming this guest (drawer footer, board popovers). */
export function rulesForGuest(rules: Rule[], guestId: string): Rule[] {
  return rules.filter((r) => (r.subjects ?? []).some((s) => s.kind === "guest" && s.id === guestId));
}
