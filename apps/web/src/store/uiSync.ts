/**
 * Mirrors UI state to the server (route 3, debounced 3 s) and adopts a newer server copy
 * on boot when the planner last used another device (spec 9.2 step 4).
 */
import type { components } from "@kkb/contract/types";
import { getJson, rawRequest, isApiError } from "@/api/client";
import { useUiStore } from "./uiStore";

type ServerUi = components["schemas"]["UiState"];

function toServer(): Record<string, unknown> {
  const s = useUiStore.getState();
  return {
    lastRoute: s.lastRoute,
    lastWeddingId: s.lastWeddingId,
    lastEventIdByWedding: s.lastEventIdByWedding,
    jukebox: { trackId: s.jukebox.trackId, positionSec: s.jukebox.positionSec, playing: false, volume: s.jukebox.volume },
    dismissedTips: s.dismissedTips,
    activeJobs: s.activeJobs
      .filter((j) => j.kind !== "gossip")
      .map((j) => ({ jobId: j.jobId, weddingId: j.weddingId, eventId: j.eventId, kind: j.kind })),
    prefs: s.prefs,
    version: s.serverVersion ?? 1,
  };
}

let timer: number | undefined;
let lastSent = "";

async function push(retry = true): Promise<void> {
  const body = toServer();
  const key = JSON.stringify({ ...body, version: 0 });
  if (key === lastSent) return;
  try {
    const res = await rawRequest<{ uiState: ServerUi }>("PUT", "/me/ui-state", body);
    lastSent = key;
    useUiStore.setState({ serverVersion: res.uiState.version ?? null });
  } catch (e) {
    if (retry && isApiError(e) && e.code === "VERSION_CONFLICT") {
      const current = (e.details as { current?: ServerUi } | undefined)?.current;
      useUiStore.setState({ serverVersion: current?.version ?? null });
      await push(false);
    }
  }
}

export async function startUiSync(): Promise<void> {
  try {
    const { uiState } = await getJson<{ uiState: ServerUi }>("/me/ui-state");
    const local = useUiStore.getState();
    if (uiState.updatedAt && uiState.updatedAt > local.updatedAt) {
      // Adopt prefs/jukebox from the other device; never navigate away from this session's route.
      local.adoptServer({
        ...uiState,
        jukebox: uiState.jukebox
          ? { ...local.jukebox, trackId: uiState.jukebox.trackId ?? null, positionSec: uiState.jukebox.positionSec ?? 0, volume: uiState.jukebox.volume ?? local.jukebox.volume }
          : undefined,
        prefs: uiState.prefs ? { ...local.prefs, ...uiState.prefs } as never : undefined,
      } as never);
    } else {
      useUiStore.setState({ serverVersion: uiState.version ?? null });
    }
  } catch {
    /* offline: localStorage copy is enough */
  }
  useUiStore.subscribe(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void push(), 3000);
  });
}
