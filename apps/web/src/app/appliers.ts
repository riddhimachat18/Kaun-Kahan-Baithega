/**
 * Global queue wiring: conflict and error toasts (design 9.3 items 4 and 7). Screen
 * modules register their own appliers with registerApplier() as they are built.
 */
import { onConflict, onQueueError } from "@/api/queue";
import { toast } from "@/ui/toastStore";
import { t } from "@/i18n/useT";
import { loadSnapshot } from "@/store/loaders";

export function wireQueueFeedback(): void {
  onConflict((item) => {
    toast({ kind: "conflict", title: t("toast.conflict"), avatar: "papa", avatarName: "Papa" });
    if (item.weddingId) void loadSnapshot(item.weddingId);
  });
  onQueueError((err) => {
    toast({ kind: "error", title: err.messageHi || t("error.page"), avatar: "papa", avatarName: "Papa" });
  });
}
