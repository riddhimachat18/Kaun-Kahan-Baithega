/** Gold line-art rail and UI icons (design 4.1). All 24 px, stroke = currentColor. */
import type { ReactNode } from "react";

interface IconProps {
  size?: number;
  className?: string;
}

function Svg({ size = 24, className = "", children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

/** KKB monogram: a gold क inside a paisley. */
export function MonogramIcon({ size = 36, className = "" }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <path
        d="M20 3c9 0 16 7 16 16 0 9-7 18-17 18-6 0-11-4-11-10 0-5 4-9 9-9 4 0 6 3 6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <text x="20" y="27" textAnchor="middle" fontSize="17" fontFamily="'Yatra One', serif" fill="currentColor">
        क
      </text>
    </svg>
  );
}

export const HomeIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 11 12 4l9 7" />
    <path d="M5 10v10h14V10" />
    <path d="M10 20v-5h4v5" />
    <path d="M6 7.5c2 1.4 4 1.4 6 0 2 1.4 4 1.4 6 0" strokeDasharray="1 2" />
  </Svg>
);
export const GuestsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="8.5" cy="9" r="3.5" />
    <circle cx="16" cy="10" r="3" />
    <path d="M2.5 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5" />
    <path d="M14.5 15.2c2.6-.4 5.6 1.2 6.5 4.8" />
  </Svg>
);
export const GossipIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="3" width="6" height="11" rx="3" />
    <path d="M3.5 11a5.5 5.5 0 0 0 11 0M9 16.5V20" />
    <path d="M15 4h6v5h-3l-2 2V9h-1z" />
  </Svg>
);
export const RulesIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 3h11a2 2 0 0 1 2 2v13" />
    <path d="M6 3a2 2 0 0 0-2 2v2h4V5a2 2 0 0 0-2-2z" />
    <path d="M8 7v12a2 2 0 0 0 2 2h9" />
    <path d="M11 9h5M11 12h5" />
    <circle cx="15.5" cy="17" r="2" />
  </Svg>
);
export const HallIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 21V9M20 21V9" />
    <path d="M2.5 9 12 3l9.5 6" />
    <path d="M7 21v-6a5 5 0 0 1 10 0v6" />
    <path d="M3 21h18" />
  </Svg>
);
export const SeatingIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="3.5" r="1.5" />
    <circle cx="12" cy="20.5" r="1.5" />
    <circle cx="3.5" cy="12" r="1.5" />
    <circle cx="20.5" cy="12" r="1.5" />
    <circle cx="6" cy="6" r="1.3" />
    <circle cx="18" cy="18" r="1.3" />
  </Svg>
);
export const ClashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 4l6 6M21 4l-6 6" />
    <path d="M12 8l-2 5h4l-2 5" />
    <path d="M5 17l-2 3M19 17l2 3" />
  </Svg>
);
export const GearIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
  </Svg>
);
export const PlayIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 5v14l11-7z" fill="currentColor" />
  </Svg>
);
export const PauseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 5v14M16 5v14" strokeWidth="3" />
  </Svg>
);
export const NextIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 5l9 7-9 7z" fill="currentColor" />
    <path d="M18 5v14" strokeWidth="2.4" />
  </Svg>
);
export const PrevIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 5l-9 7 9 7z" fill="currentColor" />
    <path d="M6 5v14" strokeWidth="2.4" />
  </Svg>
);
export const DotsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="5" cy="12" r="1.3" fill="currentColor" />
    <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    <circle cx="19" cy="12" r="1.3" fill="currentColor" />
  </Svg>
);
export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);
export const SearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="6" />
    <path d="M20 20l-4.5-4.5" />
  </Svg>
);
