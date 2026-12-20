interface GotaBorderProps {
  edge?: "top" | "bottom";
  className?: string;
}

/** 6 px repeating gota-patti band for card edges. */
export function GotaBorder({ edge = "bottom", className = "" }: GotaBorderProps) {
  const pos = edge === "top" ? "top-0" : "bottom-0";
  return (
    <svg
      aria-hidden="true"
      preserveAspectRatio="none"
      className={`absolute inset-x-0 ${pos} h-1.5 w-full text-gold-500 ${className}`}
      viewBox="0 0 120 6"
    >
      <defs>
        <pattern id={`kkb-gota-${edge}`} width="12" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6 L6 0 L12 6 Z" fill="none" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="6" cy="4.4" r="0.8" fill="currentColor" />
        </pattern>
      </defs>
      <rect width="120" height="6" fill={`url(#kkb-gota-${edge})`} />
    </svg>
  );
}
