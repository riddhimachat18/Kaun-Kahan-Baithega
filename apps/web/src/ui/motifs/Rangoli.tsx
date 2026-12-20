interface RangoliProps {
  size?: number;
  className?: string;
  spin?: boolean;
}

/** Multi-colour rangoli ring: solve-button halo and progress rings. Rotates slowly while solving. */
export function Rangoli({ size = 96, className = "", spin = false }: RangoliProps) {
  const petals = Array.from({ length: 12 }, (_, i) => i);
  const colors = [
    "var(--kkb-marigold-500)",
    "var(--kkb-rani-500)",
    "var(--kkb-mehendi-600)",
    "var(--kkb-peacock-600)",
  ];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`text-gold-500 ${spin ? "animate-spinSlow" : ""} ${className}`}
    >
      <g fill="none" strokeWidth="2">
        <circle cx="50" cy="50" r="46" stroke="currentColor" />
        <circle cx="50" cy="50" r="30" stroke="currentColor" strokeDasharray="4 6" />
        <circle cx="50" cy="50" r="8" fill="var(--kkb-marigold-500)" stroke="currentColor" />
        {petals.map((i) => {
          const a = (i * 30 * Math.PI) / 180;
          const x1 = 50 + Math.cos(a) * 30;
          const y1 = 50 + Math.sin(a) * 30;
          const x2 = 50 + Math.cos(a) * 46;
          const y2 = 50 + Math.sin(a) * 46;
          return (
            <path
              key={i}
              d={`M${x1} ${y1} L${x2} ${y2}`}
              stroke={colors[i % colors.length]}
              strokeDasharray={i % 2 ? "2 4" : undefined}
            />
          );
        })}
      </g>
    </svg>
  );
}
