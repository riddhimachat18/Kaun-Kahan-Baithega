/** Guest popover on the board: name, needs, lock / pakka / close. */
import { Button } from "@/ui/Button";
import { Avatar } from "@/ui/Avatar";
import { LockIcon, TickIcon } from "@/ui/icons";
import { useT } from "@/i18n/useT";

interface GuestPopoverProps {
  guestId: string;
  name: string;
  avatar: string;
  side: string;
  locked: boolean;
  notified: boolean;
  onLock: () => void;
  onNotify: () => void;
  onClose: () => void;
}

export function GuestPopover({ guestId, name, avatar, side, locked, notified, onLock, onNotify, onClose }: GuestPopoverProps) {
  const t = useT();
  return (
    <div className="kkb-card absolute z-30 w-52 p-3 shadow-red" role="dialog" aria-label={name}>
      <button type="button" aria-label="Close" onClick={onClose} className="kkb-focus absolute right-2 top-2 text-xs text-ink-600">✕</button>
      <div className="flex items-center gap-2">
        <Avatar avatar={avatar as "mummy"} name={name} size={40} ring={side as "ladkewale"} />
        <p className="text-sm font-semibold text-ink-900">{name}</p>
      </div>
      <div className="mt-3 flex gap-2">
        <Button variant={locked ? "primary" : "onCream"} className="flex-1 py-1 text-xs" onClick={onLock}>
          <LockIcon size={14} /> {locked ? t("board.unlock") : t("board.lock")}
        </Button>
        <Button variant={notified ? "primary" : "onCream"} className="flex-1 py-1 text-xs" onClick={onNotify}>
          <TickIcon size={14} /> {notified ? t("board.pakka") : t("board.markPakka")}
        </Button>
      </div>
    </div>
  );
}
