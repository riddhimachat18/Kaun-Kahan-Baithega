import { useState } from "react";

export type AvatarKey = "dada" | "dadi" | "papa" | "mummy" | "ladka" | "ladki" | "munna" | "munni";
export type AvatarExpression = "happy" | "stressed" | "cheer" | "sleepy" | "talk";

export const AVATAR_LABEL: Record<AvatarKey, string> = {
  dada: "Dada ji",
  dadi: "Dadi ji",
  papa: "Papa",
  mummy: "Mummy",
  ladka: "Bhaiya",
  ladki: "Didi",
  munna: "Munna",
  munni: "Munni",
};

interface AvatarProps {
  avatar: AvatarKey;
  name: string;
  size?: number;
  expression?: AvatarExpression;
  ring?: "ladkewale" | "ladkiwale" | "both" | "none";
  className?: string;
}

const RING: Record<string, string> = {
  ladkewale: "ring-peacock-600",
  ladkiwale: "ring-rani-500",
  both: "ring-gold-500",
  none: "ring-0",
};

/**
 * Chibi avatar with alt text, initials fallback and side-coloured ring (design 3.3).
 * Only happy and stressed PNGs exist yet; cheer/sleepy/talk render the happy face for now.
 */
export function Avatar({
  avatar,
  name,
  size = 40,
  expression = "happy",
  ring = "none",
  className = "",
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const suffix = expression === "stressed" ? "_stressed" : "";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const alt = `${name}, ${AVATAR_LABEL[avatar] ?? "parivaar"}`;
  if (failed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full bg-cream-50 text-gold-700 font-quirky ring-2 ${RING[ring]} ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(12, size / 3) }}
        role="img"
        aria-label={alt}
      >
        {initials || "क"}
      </span>
    );
  }
  return (
    <img
      src={`/avatars/${avatar}${suffix}.png`}
      alt={alt}
      width={size}
      height={size}
      loading={size >= 96 ? "eager" : "lazy"}
      onError={() => setFailed(true)}
      className={`rounded-full object-cover bg-cream-100 ring-2 ${RING[ring]} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
