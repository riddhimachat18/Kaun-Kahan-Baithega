interface HaathiProps {
  size?: number;
  className?: string;
}

/** A pair of gold elephants facing each other (dashboard empty state, 404). */
export function Haathi({ size = 120, className = "" }: HaathiProps) {
  const one = (
    <svg width={size} height={size * 0.72} viewBox="0 0 120 86" aria-hidden="true" className="text-gold-500">
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M20 70c-6-2-10-6-10-12 0-4 2-7 5-8" />
        <path d="M18 50c-6-14 2-30 18-34 12-3 24 2 30 12l10 6c6 4 8 10 6 16" />
        <path d="M78 30c8 2 14 8 16 16" />
        <path d="M96 46c4 10 2 20-6 26H34c-8 0-14-6-16-14" />
        <path d="M40 46c-2 8 0 16 6 22" />
        <path d="M58 44c0 8 2 16 8 22" />
        <path d="M30 22c2 4 6 6 10 6" />
        <circle cx="34" cy="34" r="2.2" fill="currentColor" stroke="none" />
        <path d="M14 58c-2 4-1 8 2 10" />
        <path d="M52 70v8M70 68v10" />
      </g>
    </svg>
  );
  return (
    <div className={`flex items-end gap-6 ${className}`} aria-hidden="true">
      {one}
      <div style={{ transform: "scaleX(-1)" }}>{one}</div>
    </div>
  );
}
