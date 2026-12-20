interface PaisleyProps {
  size?: number;
  className?: string;
}

/** The keri (paisley) motif used in the brocade tile, bullets and loaders. */
export function Paisley({ size = 24, className = "" }: PaisleyProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`text-gold-500 ${className}`}>
      <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        <path d="M16 3c-8 2-12 9-10 16 1.6 5.6 7 8.4 12 6.8 4.6-1.4 7-6 5.4-10.2-1.2-3.2-4.8-4.6-7.6-3.2-2.2 1-3.2 3.6-2.2 5.8.8 1.8 2.8 2.6 4.6 1.8" />
        <path d="M22 8c2-2 4-2.4 5.4-1.6" />
        <circle cx="13" cy="14" r="1.1" fill="currentColor" stroke="none" />
        <circle cx="11" cy="20" r="1.1" fill="currentColor" stroke="none" />
      </g>
    </svg>
  );
}
