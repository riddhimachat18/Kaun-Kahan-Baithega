interface ToranProps {
  className?: string;
}

/** Marigold-and-mango-leaf string hung across the header (design 2.3). Sways once on mount. */
export function Toran({ className = "" }: ToranProps) {
  const hangs = Array.from({ length: 24 }, (_, i) => i);
  return (
    <svg
      viewBox="0 0 1200 56"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`w-full h-14 text-gold-500 animate-sway ${className}`}
    >
      <path d="M0 8 Q 300 20 600 8 T 1200 8" fill="none" stroke="currentColor" strokeWidth="2" />
      {hangs.map((i) => {
        const x = 25 + i * 50;
        const drop = 10 + (i % 3) * 4;
        const marigold = i % 2 === 0;
        return marigold ? (
          <g key={i}>
            <line x1={x} y1="12" x2={x} y2={drop + 6} stroke="currentColor" strokeWidth="1.4" />
            <circle cx={x} cy={drop + 12} r="6" fill="var(--kkb-marigold-500)" stroke="currentColor" strokeWidth="1" />
            <circle cx={x} cy={drop + 20} r="4" fill="var(--kkb-marigold-500)" stroke="currentColor" strokeWidth="1" />
          </g>
        ) : (
          <g key={i}>
            <line x1={x} y1="12" x2={x} y2={drop + 2} stroke="currentColor" strokeWidth="1.4" />
            <path
              d={`M${x} ${drop + 2} l 6 12 q -6 6 -12 0 z`}
              fill="none"
              stroke="var(--kkb-mehendi-600)"
              strokeWidth="1.4"
            />
          </g>
        );
      })}
    </svg>
  );
}
