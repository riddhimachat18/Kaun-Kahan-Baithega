interface KalashProps {
  size?: number;
  className?: string;
}

/** Kalash tick used by the save pill when everything is stored (design 2.3, 7.2 #10). */
export function Kalash({ size = 20, className = "" }: KalashProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`text-gold-500 ${className}`}>
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M8 14h16" />
        <path d="M10 14c0 6 2.6 12 6 12s6-6 6-12" />
        <path d="M13 10c1.6 1 4.4 1 6 0" />
        <circle cx="16" cy="7" r="2.4" />
        <path d="M16 4.6V3" />
        <path d="M12 22c-2 1-3 2.4-3 4M20 22c2 1 3 2.4 3 4" strokeWidth="1.4" />
      </g>
    </svg>
  );
}
