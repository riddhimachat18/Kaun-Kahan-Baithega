/** Pill buttons (design 2.4): press sinks 2 px and spreads a gold ripple from the press point (7.2 #2). */
import { useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "onCream" | "danger" | "ghost";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  quirky?: boolean;
  children: ReactNode;
  busy?: boolean;
}

const VARIANT: Record<Variant, string> = {
  primary: "bg-gold-500 text-ink-900 shadow-pill hover:brightness-105",
  secondary: "border border-gold-500 text-gold-300 hover:bg-velvet-600",
  onCream: "border border-gold-700 text-ink-900 hover:bg-cream-100",
  danger: "border border-clash-500 text-clash-500 hover:bg-cream-100",
  ghost: "text-gold-300 hover:bg-velvet-600",
};

export function Button({ variant = "primary", quirky = false, busy = false, className = "", children, onClick, disabled, ...rest }: ButtonProps) {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const id = Date.now();
    setRipples((rs) => [...rs, { id, x: e.clientX - r.left, y: e.clientY - r.top }]);
    window.setTimeout(() => setRipples((rs) => rs.filter((p) => p.id !== id)), 600);
    onClick?.(e);
  };
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      onClick={handle}
      className={`kkb-focus relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full px-5 py-2 transition active:translate-y-0.5 disabled:opacity-60 ${
        quirky ? "font-quirky text-q3" : "font-body text-md font-semibold"
      } ${VARIANT[variant]} ${className}`}
    >
      {ripples.map((p) => (
        <span
          key={p.id}
          aria-hidden="true"
          className="kkb-ripple pointer-events-none absolute rounded-full"
          style={{ left: p.x, top: p.y }}
        />
      ))}
      <span className="relative inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
