/** O6 confirm: states the exact consequence, destructive button on the right. */
import { Modal } from "./Modal";
import { Button } from "./Button";
import { useT } from "@/i18n/useT";

interface ConfirmProps {
  open: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onCancel }: ConfirmProps) {
  const t = useT();
  return (
    <Modal open={open} onClose={onCancel} width={480} labelledBy="kkb-confirm-title">
      <h2 id="kkb-confirm-title" className="font-display text-q1 text-ink-900">{title}</h2>
      {body && <p className="mt-2 text-md text-ink-600">{body}</p>}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="onCream" onClick={onCancel} data-autofocus>
          {t("common.cancel")}
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
