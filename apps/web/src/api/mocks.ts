/**
 * MSW bootstrap for VITE_USE_MOCKS=true. The mock database lives in memory, so it is
 * mirrored to localStorage after every mocked response and restored on boot; that way a
 * reload keeps shaadis created during the session, the same way the real backend would.
 */
import { setupWorker } from "msw/browser";
import { handlers, getMockDb } from "@kkb/contract/mocks";

const KEY = "kkb.mockdb";

function restore(): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) Object.assign(getMockDb(), JSON.parse(raw));
  } catch {
    localStorage.removeItem(KEY);
  }
}

let saveTimer: number | undefined;
function save(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(getMockDb()));
    } catch {
      /* quota: mocks fall back to in-memory only */
    }
  }, 150);
}

export async function startMocks(): Promise<void> {
  restore();
  const worker = setupWorker(...handlers);
  worker.events.on("response:mocked", save);
  await worker.start({ onUnhandledRequest: "bypass", quiet: true });
}

/** Dev helper: wipe the mock DB back to the seed (call from the console as kkbResetMocks()). */
export function resetMocks(): void {
  localStorage.removeItem(KEY);
  location.reload();
}
