import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    // packages/contract imports "msw" but has no node_modules of its own in a fresh clone;
    // resolve it (and React) from this app so one `npm install` in apps/web is enough.
    dedupe: ["msw", "react", "react-dom"],
    // Array form with exact-match regexes: a plain "@kkb/contract" key would also
    // swallow "@kkb/contract/mocks" and "@kkb/contract/types" (prefix match).
    alias: [
      { find: /^@\/(.*)$/, replacement: path.resolve(here, "src") + "/$1" },
      { find: /^@kkb\/contract$/, replacement: path.resolve(here, "../../packages/contract/index.ts") },
      { find: /^@kkb\/contract\/types$/, replacement: path.resolve(here, "../../packages/contract/types.ts") },
      { find: /^@kkb\/contract\/mocks$/, replacement: path.resolve(here, "../../packages/contract/mocks/index.ts") },
      { find: /^@kkb\/contract\/constants\.json$/, replacement: path.resolve(here, "../../packages/contract/constants.json") },
    ],
  },
  build: { outDir: "dist" },
});
