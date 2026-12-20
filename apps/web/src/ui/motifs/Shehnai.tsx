interface ShehnaiProps {
  size?: number;
  className?: string;
}

/** Shehnai line icon (jukebox tray, sound settings). */
export function Shehnai({ size = 24, className = "" }: ShehnaiProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`text-gold-500 ${className}`}>
      <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
        <path d="M6 26c6-2 8-6 8-10l4-8" />
        <path d="M18 8c2-2 5-2 7 0s2 5 0 7l-6 4" />
        <path d="M12 16c2 1.6 5 1.6 7 0" />
        <circle cx="27" cy="15" r="2" fill="var(--kkb-rani-500)" stroke="none" />
        <path d="M9 27.5c1 1 2.4 1 3.4 0" />
      </g>
    </svg>
  );
}
