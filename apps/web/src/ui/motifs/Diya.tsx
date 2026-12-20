interface DiyaProps {
  size?: number;
  className?: string;
  /** Cursor mode renders just the flame for the "____ ki Shaadi" caret. */
  flameOnly?: boolean;
}

/** Diya lamp; the flame flickers via the CSS keyframes in tokens-driven index.css. */
export function Diya({ size = 24, className = "", flameOnly = false }: DiyaProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`text-gold-500 ${className}`}>
      {flameOnly ? (
        <g className="kkb-flame">
          <path
            d="M16 4c3 4 5 6 5 9a5 5 0 0 1-10 0c0-3 2-5 5-9z"
            fill="var(--kkb-marigold-500)"
            stroke="currentColor"
            strokeWidth="1"
          />
          <path d="M16 9c1.4 1.8 2.2 3 2.2 4.4a2.2 2.2 0 1 1-4.4 0c0-1.4.8-2.6 2.2-4.4z" fill="var(--kkb-clash-500)" />
        </g>
      ) : (
        <>
          <path
            d="M16 6c2.6 3.4 4.2 5.4 4.2 7.8a4.2 4.2 0 0 1-8.4 0C11.8 11.4 13.4 9.4 16 6z"
            fill="var(--kkb-marigold-500)"
            stroke="currentColor"
            strokeWidth="1"
            className="kkb-flame"
          />
          <path d="M6 22h20l-3 6H9z" fill="var(--kkb-cream-100)" stroke="currentColor" strokeWidth="1.4" />
          <path d="M12 22c2 1.6 6 1.6 8 0" fill="none" stroke="var(--kkb-gold-700)" strokeWidth="1.2" />
        </>
      )}
    </svg>
  );
}
