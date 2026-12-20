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
export const WheelchairIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="5" r="2" />
    <path d="M11 7v5h4l2.5 5" />
    <path d="M8 12h6a5 5 0 1 1-5 6" />
  </Svg>
);
export const FlameIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3c3 3.6 4.6 5.8 4.6 8.4A4.6 4.6 0 0 1 7.4 11.4C7.4 8.8 9 6.6 12 3z" />
    <path d="M12 10c1.2 1.6 1.9 2.6 1.9 3.7a1.9 1.9 0 1 1-3.8 0c0-1.1.7-2.1 1.9-3.7z" />
  </Svg>
);
export const EarIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M8 9a4 4 0 0 1 8 0c0 2.4-2 2.8-2.6 4.2-.4 1-.2 2-1.4 2.8" />
    <path d="M6.6 6.6A6 6 0 0 1 18 9" />
    <path d="M10 15.5v1.2a2.3 2.3 0 0 0 4.6 0" />
  </Svg>
);
export const DoorIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 21V4l12 2v15z" />
    <circle cx="15" cy="12" r="1" fill="currentColor" />
  </Svg>
);
export const LockIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="10" width="12" height="9" rx="2" />
    <path d="M9 10V8a3 3 0 0 1 6 0v2" />
  </Svg>
);
export const TickIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 12.5 10 17l9-10" strokeWidth="2.2" />
  </Svg>
);
export const PlusIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" strokeWidth="2.2" />
  </Svg>
);
export const EditIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 20h4l10-10-4-4L4 16z" />
    <path d="M12.5 7.5 16 11" />
  </Svg>
);
export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h16M9 7V5h6v2" />
    <path d="M6 7l1 13h10l1-13" />
    <path d="M10 11v6M14 11v6" />
  </Svg>
);
export const StampIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 4h6v5l2 4H7l2-4z" />
    <rect x="5" y="16" width="14" height="4" rx="1" />
  </Svg>
);
