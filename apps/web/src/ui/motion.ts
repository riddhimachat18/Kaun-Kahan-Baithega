/** Motion presets of design spec 7.1, all transform/opacity so reduced-motion fallbacks stay cheap. */
import { useEffect, useState } from "react";

export const pop = { type: "spring" as const, stiffness: 500, damping: 28 };
export const glide = { duration: 0.25, ease: [0.2, 0.8, 0.2, 1] as [number, number, number, number] };
export const thump = {
  initial: { scale: 1.6, rotate: -8, opacity: 0 },
  animate: { scale: [1.6, 0.95, 1], rotate: [-8, -4, 0], opacity: 1 },
  transition: { duration: 0.3 },
};
export const shake = {
  x: [0, -8, 8, -5, 5, 0],
  transition: { duration: 0.36 },
};
export const sway = {
  rotate: [-2, 2, 0],
  transition: { duration: 0.8, ease: "easeInOut" as const },
};
export const hop = {
  y: [0, -24, 0],
  scaleY: [1, 1, 0.85, 1],
  transition: { duration: 0.42 },
};
export const glideUp = { initial: { y: 24, opacity: 0 }, animate: { y: 0, opacity: 1 }, transition: glide };
export const fadeIn = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.12 } };

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : false,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/** Wrap any preset so it degrades to a 120 ms fade when motion is off (design 7.1). */
export function withReduced<T extends object>(preset: T, reduced: boolean): T {
  return reduced ? ({ ...fadeIn } as unknown as T) : preset;
}
