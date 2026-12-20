interface MandalaCornerProps {
  pos?: "tl" | "tr" | "bl" | "br";
  size?: number;
  className?: string;
}

const POS_CLASS: Record<string, string> = {
  tl: "top-0 left-0",
  tr: "top-0 right-0 rotate-90",
  bl: "bottom-0 left-0 -rotate-90",
  br: "bottom-0 right-0 rotate-180",
};

/** Quarter mandala laid into a card corner, gold at 35% (design 2.3). */
export function MandalaCorner({ pos = "tl", size = 72, className = "" }: MandalaCornerProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      aria-hidden="true"
      className={`absolute ${POS_CLASS[pos]} pointer-events-none text-gold-500 opacity-35 ${className}`}
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M0 0 H96 M0 0 V96" />
        <path d="M96 8 Q 8 8 8 96" />
        <path d="M96 20 Q 20 20 20 96" />
        <circle cx="30" cy="30" r="18" />
        <circle cx="30" cy="30" r="9" />
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i * Math.PI) / 4;
          const x = 30 + Math.cos(a) * 23;
          const y = 30 + Math.sin(a) * 23;
          return <circle key={i} cx={x} cy={y} r="3.4" />;
        })}
        <path d="M84 34 Q 66 44 74 62 Q 58 58 52 74 Q 44 60 30 66" />
      </g>
    </svg>
  );
}
