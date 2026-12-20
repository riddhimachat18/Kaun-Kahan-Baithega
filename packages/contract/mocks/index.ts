/**
 * MSW 2 mock entry point for the frontend (VITE_USE_MOCKS=true).
 *
 *   import { handlers, resetMockDb } from "@kkb/contract/mocks";
 *   await setupWorker(...handlers);
 *
 * resetMockDb() re-clones seed/riya-ki-shaadi.json between Vitest tests.
 */
export { handlers, MOCK_SEED } from "./handlers";
export { resetMockDb, SEED_WEDDING_ID, getDb as getMockDb } from "./store";
export { computeTableScores, tableFlags } from "./scores";
export { MOCK_TRACKS } from "./tracks";
