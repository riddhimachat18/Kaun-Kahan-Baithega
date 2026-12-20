/**
 * Job polling (spec 9.5, design 9.3 item 7): 1.5 s, backing off to 5 s while the tab is
 * hidden; active jobs live in UI state so a refresh mid-solve still ends in its toast.
 */
import type { components } from "@kkb/contract/types";
import { getJson } from "./client";
import { useUiStore, type ActiveJob } from "@/store/uiStore";
import { broadcast } from "@/store/broadcast";

export type SolveJob = components["schemas"]["SolveJob"];
type Listener = (job: SolveJob, meta: ActiveJob) => void;

const TERMINAL = new Set(["succeeded", "infeasible", "failed"]);
const running = new Set<string>();
const listeners = new Set<Listener>();
const doneListeners = new Set<Listener>();

/** Progress updates for any polled job. */
export function onJobUpdate(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Fired once when a job reaches succeeded / infeasible / failed. */
export function onJobDone(fn: Listener): () => void {
  doneListeners.add(fn);
  return () => doneListeners.delete(fn);
}

export function trackJob(meta: ActiveJob): void {
  useUiStore.getState().addJob(meta);
  void poll(meta);
}

async function poll(meta: ActiveJob): Promise<void> {
  if (running.has(meta.jobId) || meta.kind === "gossip") return;
  running.add(meta.jobId);
  try {
    for (;;) {
      let job: SolveJob;
      try {
        job = (await getJson<{ job: SolveJob }>(`/jobs/${meta.jobId}`)).job;
      } catch {
        await sleep(5000);
        continue;
      }
      listeners.forEach((fn) => fn(job, meta));
      if (TERMINAL.has(job.status)) {
        useUiStore.getState().removeJob(meta.jobId);
        doneListeners.forEach((fn) => fn(job, meta));
        broadcast({ type: "job-done", jobId: meta.jobId });
        return;
      }
      await sleep(document.visibilityState === "hidden" ? 5000 : 1500);
    }
  } finally {
    running.delete(meta.jobId);
  }
}

export function resumeActiveJobs(): void {
  useUiStore.getState().activeJobs.forEach((j) => void poll(j));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
