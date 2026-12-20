import type { ReactNode } from "react";

interface JharokhaProps {
  children: ReactNode;
  className?: string;
  width?: number;
}

/**
 * Jharokha arch frame: cream panel with a gold double-outline arch header (design 2.3).
 * Used for modal/drawer headers and the clash resolver frame.
 */
export function Jharokha({ children, className = "", width }: JharokhaProps) {
  return (
    <div className={`relative overflow-hidden ${className}`} style={width ? { width } : undefined}>
      <svg
        viewBox="0 0 640 96"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-24 w-full text-gold-500"
      >
        {/* symmetric cusped arch: shoulders, a rising ogee to the centre peak, a finial dot */}
        <path
          d="M8 94 V58 Q8 42 24 42 H210 Q240 42 262 26 Q292 6 320 6 Q348 6 378 26 Q400 42 430 42 H616 Q632 42 632 58 V94"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M20 94 V62 Q20 52 30 52 H214 Q246 52 270 34 Q296 16 320 16 Q344 16 370 34 Q394 52 426 52 H610 Q620 52 620 62 V94"
          fill="none"
          stroke="var(--kkb-gold-300)"
          strokeWidth="1.2"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx="320" cy="6" r="3.5" fill="var(--kkb-marigold-500)" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative pt-20 px-6 pb-6">{children}</div>
    </div>
  );
}
