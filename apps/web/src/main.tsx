/**
 * Boot (design 9.3 item 1): mocks → queue → restore the last route → render. The splash
 * shows while this runs; it never blocks longer than the slowest step.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import "./theme/index.css";
import { Splash } from "./screens/Splash";
import { USE_MOCKS } from "./api/client";
import { initQueue } from "./api/queue";
import { resumeActiveJobs } from "./api/poll";
import { useUiStore } from "./store/uiStore";
import { startUiSync } from "./store/uiSync";
import { wireCrossTabRefresh } from "./store/loaders";
import { wireQueueFeedback } from "./app/appliers";
import { wireJukeboxKeys } from "./features/jukebox/player";

const rootEl = document.getElementById("kkb-root");

async function boot() {
  if (!rootEl) return;
  const root = createRoot(rootEl);
  root.render(<Splash />);

  if (USE_MOCKS) {
    const { startMocks, resetMocks } = await import("./api/mocks");
    await startMocks();
    const { toast } = await import("./ui/toastStore");
    // Dev helpers in mock mode: kkbResetMocks() wipes mock data, kkbToast({...}) previews toasts.
    Object.assign(window, { kkbResetMocks: resetMocks, kkbToast: toast });
  }
  await initQueue();
  wireQueueFeedback();
  wireCrossTabRefresh();
  wireJukeboxKeys();

  // Land where the planner left off (spec 9.2 step 1).
  const last = useUiStore.getState().lastRoute;
  if (last && last !== "/" && window.location.pathname === "/") {
    window.history.replaceState(null, "", last);
  }

  const { router } = await import("./app/routes");
  root.render(
    <StrictMode>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
    </StrictMode>,
  );
  void startUiSync();
  resumeActiveJobs();
}

void boot();
