interface DholProps {
  size?: number;
  className?: string;
}

/** Dhol line icon with two beaters (jukebox, band mode). */
export function Dhol({ size = 24, className = "" }: DholProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`text-gold-500 ${className}`}>
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M8 10h16l-2 14H10z" />
        <path d="M8 10c0 3 4 5 8 5s8-2 8-5" />
        <path d="M12 24v3M20 24v3" />
        <path d="M4 8l6 3M28 6l-6 4" />
      </g>
      <circle cx="16" cy="17" r="2" fill="var(--kkb-rani-500)" />
    </svg>
  );
}
