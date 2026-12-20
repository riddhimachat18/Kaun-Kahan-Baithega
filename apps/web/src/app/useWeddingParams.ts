import { useParams } from "react-router-dom";
import { useSnapshot } from "@/store/shaadiStore";

/** Route params shared by the shell: wedding id, event id and the wedding's snapshot. */
export function useWeddingParams() {
  const { wid, event } = useParams<{ wid?: string; event?: string }>();
  const snapshot = useSnapshot(wid);
  return { wid, eventId: event, snapshot };
}
