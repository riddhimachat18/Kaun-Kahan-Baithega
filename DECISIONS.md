# DECISIONS.md

Choices made where the specs were silent. Newest last.

## 2026-12-20 — Phase 1 contract (`packages/contract`)

- **openapi.yaml servers block:** paths are written relative to `/v1` (`servers: [{url: "/v1"}]`), matching section 4.1's "`${VITE_API_BASE_URL}/v1`" base. The 53-route table maps to 41 unique path templates hosting 55 operations (rows 21 and 22 each carry two methods on one template). `openapi-typescript` keys types by these relative paths.
- **Route 21/22 split:** `GET/POST /weddings/{wid}/families` and `PATCH/DELETE /weddings/{wid}/families/{fid}` are separate operations with separate `operationId`s (`listFamilies`/`createFamilies`, `patchFamily`/`deleteFamily`).
- **`GET /tracks` (route 53) stays in the contract** even though the MVP reads `apps/web/public/tracks/tracks.json`; the route returns the identical `{ tracks: [...] }` shape.
- **Spec-exact examples:** every request/response example printed in section 4.3 is embedded verbatim under its route (including the spec's `"…"` placeholder keys). Routes the spec left without examples carry examples built from the seed's real ids so frontend and backend tests share one vocabulary.
- **English twins (10.3):** every user-facing string schema carries both fields — `headline`/`headlineEn`, `message`/`messageEn`, `explanation`/`explanationEn`, `reasonText`/`reasonTextEn`, and clash option `label`/`labelEn`, `effect`/`effectEn`.
- **types.ts is generated, never hand-edited:** `pnpm --filter @kkb/contract gen:types` (script `openapi-typescript openapi.yaml -o types.ts`). The seed generator is regenerable the same way (`gen:seed` runs `node seed/generate-seed.mjs`).
- **constants.json location:** `packages/contract/constants.json` holds `SCORE_THRESHOLDS` (warm ≥ 70 warmth, quiet ≤ 35 noise, near exit ≤ 8 m), the warmth base (indoor 50 / outdoor 30), noise base 10, and the section 6.1 feature strengths/reaches. It also carries the adjacent shared numbers (rule distance defaults, implicit need weights, solver/repair defaults, input limits) so the API, solver and mocks read one file. `@kkb/contract` re-exports `SCORE_THRESHOLDS` and `FEATURE_SCORES`.
- **Seed file shape:** `seed/riya-ki-shaadi.json` mirrors the snapshot payload of route 10 (`wedding`, `events`, `families`, `guests`, `rules`, `rsvps`, `layouts`, `plans`, `currentPlans`, `openClashes`) plus a `seedMeta` block, so the mocks can load it directly. It is generated deterministically by `seed/generate-seed.mjs`, which also asserts the section 4.4 counts (96/12/3/18/1), the section 7.4 Sangeet facts (10 tables of 10, 20 notified guests) and computes every table's warmth/noise/distanceToExit with the section 6.1 formula.
- **Seed contents:** events are Haldi, Sangeet, Shaadi. The Sangeet layout has exactly one warm table (Gulab, warmth ≥ 70, capacity 10, one heater beside it) while 14 elders carry hard warm-seat rules, producing the single open `feature_capacity` clash with the spec's exact headline and options (`opt_add_heater`, `opt_soften`, `opt_bigger_table`). Canonical gossip anchors (Nani, Sharma uncle, Suresh/Ramesh Gupta, Tauji, Pinky, Bunty, wheelchair bua Sudha) exist as real guests so the canned ambiguity resolves against them. No Bua family: it is added live during the demo repair.
- **Warm/noise math duplication:** the formula exists twice on purpose — `seed/generate-seed.mjs` (for fixture numbers) and `packages/contract/mocks/scores.ts` (for layout PUT / preview-scores mocks). The Python implementation in `kkb-api` (Phase 3) must match both; the numbers in the committed seed pin the expectation.
- **Mock seed-loading:** the mocks import the seed JSON directly (Vite/TS `resolveJsonModule`); no runtime file reads.
- **Mock jobs and jobs clock:** `POST /solve` records a job; `GET /jobs/{id}` derives status from wall time (queued <1 s, running 25/60/90 until 4 s, then terminal), materialising a new plan version cloned from the seed plan (repair diffs report `tablesChanged: 3`, `notifiedMoved: 0`, with the "Sirf 3 tables hile" message). Terminal outcomes turn `infeasible` when the event still has an open clash backed by active hard rules (mock rule 1), which the seeded Sangeet satisfies until the clash is resolved.
- **Mock gossip:** text gossip skips "uploaded" and walks transcribing/parsing only for voice; both kinds land `ready` after 3 s with two canned proposed rules (the apart rule stays blocked by the "Gupta ji" ambiguity until route 37 answers it; the chosen alias is appended to the guest, per 5.5).
- **Version enforcement:** all PUT/PATCH handlers compare the body `version` with the stored version and return the section 4.1 error envelope with `details.current`; `?mockFail=<code>` (any documented code) short-circuits any route with that error (mock rules 3-4).
- **Rate limiting mock:** `POST /solve` counts non-terminal jobs across all mock weddings and returns 429 `RATE_LIMITED` at 3, standing in for the real per-user limit.
- **Duplicate wedding copy semantics:** route 9 rewrites guest/family/rule/table/event ids (plans, clashes and gossip are never copied) and rebuilds `title` from the new blank; the response reports what was copied.
- **MSW paths:** handlers match `/v1/...` path-only patterns, which works against same-origin requests and the dev server proxy alike.
- **Package manager:** pnpm is the intended workspace tool (BUILD-ORDER.md); this phase used plain `npm`/`npx` only because pnpm was not installed on the authoring machine. `packages/contract/package.json` is manager-agnostic.

## 2026-12-20 — Phase 2, steps 2–4 (app shell, state layer, first screens)

- **Install fix:** `d3-force` was pinned to `^3.0.3`, which does not exist (latest 3.0.0); this is what stopped the first `npm install`. Now `^3.0.0`.
- **Vite alias fix:** the object-form alias `"@kkb/contract"` prefix-matched `@kkb/contract/mocks` and `/types`, breaking the build. Aliases are now an array of exact-match regexes.
- **One install is enough:** `packages/contract` imports `msw` but has no `node_modules` in a fresh clone. `vite.config.ts` dedupes `msw`/`react`/`react-dom` and `tsconfig.json` maps `msw` to `apps/web/node_modules`, so `npm install` in `apps/web` alone runs the app.
- **Carpet CSS fix:** `.kkb-carpet > * { position: relative }` overrode Tailwind's `fixed` on the side rail and pushed every page down by a screen height. Now `:where(.kkb-carpet) > :where(*)` (zero specificity).
- **Mock persistence:** MSW keeps its DB in memory, so `src/api/mocks.ts` mirrors it to `localStorage` (`kkb.mockdb`) after each mocked response and restores it on boot; a reload keeps shaadis created in the session. `@kkb/contract/mocks` now also exports `getMockDb`. Dev helpers in mock mode: `kkbResetMocks()` and `kkbToast({...})` in the browser console.
- **Mutation queue (`src/api/queue.ts`):** every write goes through `mutate()`; IndexedDB-backed, one leader tab drains it (`navigator.locks`), per-key coalescing, Idempotency-Key = queue item id, one field-merge retry on 409, 1→30 s backoff offline, `keepalive` flush on `pagehide`/hidden. Screens register response appliers with `registerApplier(name, fn)` so replayed items after a reload still update the store.
- **Restore on reload:** opening `/` on a fresh load jumps to `lastRoute` (spec 9.2 step 1). In-app navigation to `/` (logo) is unaffected.
- **Jukebox:** one shared `<audio>` (`features/jukebox/player.ts`); position saved every 2 s; after reload shows "▶ Phir se bajao?" because browsers block autoplay. Beat-synced toran pulse (design 4.2, optional) is not built yet.
- **Tracks are placeholders:** the 6 MP3s in `public/tracks/` are silent. Replace with real royalty-free files (Pixabay Music / YouTube Audio Library) and update `license`/`source` in `tracks.json` before the demo video.
- **Event chips:** dark accents (sangeet, reception, mehendi, cocktail) use cream text when filled (`accentText()` in `features/events.ts`).
- **Routes:** every screen of design 5.1 has a route; unbuilt ones render `ScreenStub` with the step that builds them. `/dev/theme` keeps the step-1 theme preview.
- **Built so far:** shell (rail, header, event tabs, mobile bar, save pill, offline strip, toasts incl. the clash toast), state layer, S0 Splash, S2 Dashboard, S3 New Shaadi, S4 Wedding Home, 404. Next: S5 Event sheet, S6–S9 guests and families (rest of step 4).

## 2026-12-20 — Phase 2, step 4 finished (S5–S9)

- **S5 Event sheet:** right drawer on desktop / bottom sheet on mobile. Create mode posts route 11 and refreshes the snapshot (the applier also seeds the client with the default 30×20 m one-door layout so Hall renders before the next fetch). "Copy hall and RSVPs" uses route 14 (event duplicate); edit mode patches label/labelHi/date/start/order through the queue (route 12, 800 ms debounce, coalesced per event) and delete is an O6 confirm listing layout, RSVPs and plans.
- **"Seat maybes too" is client-side for now:** the shared contract's Event schema has no `seatMaybes` field, so the sheet keeps the toggle locally (draft) and it is not sent. When the backend adds the field, change the contract first and then wire the body here.
- **S6 counters** read the first event (guests route is wedding-scoped, not event-scoped); the current event comes from the event tabs on the same screen.
- **RSVP batching:** flips write the store at once and drain as one PUT per event (400 ms debounce). Consecutive flips of *different* guests accumulate into the pending body; flips of the *same* guest coalesce to the latest status because the queue merges bodies per coalesce key.
- **Bulk actions** set RSVP per event, set family (per-guest PATCHes coalesced individually) and delete (immediate queue items). Row selection is per-filtered-view.
- **S7 drawer** autosaves every change through `mutate()` (800 ms debounce, coalesced per guest) — no Save button, per design 6.7. Creating a family from inside the drawer POSTs route 21 first so the guest body can carry the fresh `familyId`. New guests POST route 16 immediately (not queued) because the response assigns ids and default rules; the snapshot reloads right after.
- **Avatar defaults** mirror route 16's server rule (`features/guests.ts defaultAvatar`), including gender `x` taking the female face; age-group changes re-pick the avatar and pre-switch warm/quiet needs for elders.
- **S8 CSV tab runs against the mock preview:** the file's name/s3Key are sent to routes 17/18, but the mock returns its canned preview rows and columns, so mapping dropdowns list the detected headers. Paste parsing is heuristic (alias in parentheses, side/age/gender keyword detection) and infers avatars client-side.
- **S9 assignment UX:** drag-and-drop plus an Enter/click fallback picker (keyboard parity for the DnD gesture). Keep-together segmented patches are coalesced per family.
- **Expression fallback:** only happy/stressed PNGs exist yet, so empty-state "sleepy" and success "cheering" moments render the happy face with text cues; swap in `_sleepy`/`_cheer` files when the generator grows those faces.
- **Copy keys** for all of the above were added to both `hinglish.json` and `en.json` (design 8: both languages always ship together).


## 2026-12-20 — AWS Free plan (project-based sign-up)

- The AWS account is on the new project-based Free plan. Section 0 of `docs/01-requirements-backend-spec.md` lists the overrides: fixed project region, team members invited by email (no IAM users), Bedrock without cross-region inference (pick an ON_DEMAND in-region model for `BEDROCK_MODEL_ID`), and no Amazon Transcribe.
- Voice gossip: transcribed in the browser with the Web Speech API (hi-IN) and sent as text gossip; the Transcribe branch of `kkb-gossip` is not built unless the project upgrades to the Paid plan.
- `.kiro/steering/aws-agent-rules.md` holds AWS Agent Toolkit's rules for the new AWS experience.

## 2026-12-20 — Toran and background motifs

- The header toran is now a realistic bandhanwar: beaded rope, mango leaves, marigold clusters and gold teardrop hangings with tassels. It is one seamless 150 x 176 SVG unit (`public/textures/toran-unit.svg`) tiled with `repeat-x`, rendered 124 px tall.
- The carpet background layer shows gold line-art motifs at 9% opacity: the mandala tile (`bg-brocade.svg`, 240 px repeat) plus two large ornate paisleys (`paisley.svg`) as watermarks at the top right and bottom left.
- All three SVGs are original, generated by `assets/motifs/gen.py` + `gen2.py` (run `python3 gen2.py` inside `assets/motifs`). They are static assets, so their hex colours live in the files rather than tokens.

## 2026-12-20 — Demo crunch: steps 6–9 (5 hours to deadline)

- **S12 scope cut for the demo:** palette carries round tables of 10 and 6 plus the five demo features (heater, door, stage, DJ speaker, ramp); rect/sofa shapes, undo/redo, marquee multi-select and arrow-key nudging are deferred. Palette → canvas uses HTML5 drag-and-drop (`text/kkb-palette`) rather than pointer-capture because Konva nodes and the DOM palette live in different trees; canvas drag-to-move uses Konva's own `draggable`.
- **Hall autosave** PUTs route 26 with the whole layout (client keeps table/feature ids, so offline draws survive); `affectedPlans` drives the marigold banner. Warmth/noise recompute runs on every local edit through `features/hallScores.ts`, which imports `constants.json` from the contract alias so the numbers match the seed and the backend.
- **Plan type shared:** `features/seatPlan.ts` exports `SeatPlan`; Seating, Late Arrivals, Diff and Export all import it (a first attempt re-exported the type from `Seating.tsx` and created a circular self-import).
- **Diff and Late Arrivals are overlays on the Seating route**, driven by `?diff=<pid>` and `?late` query params rather than nested routes; the router keeps the spec's `/diff/:pid` and `/late` paths by rendering `<Seating />` and having Seating read its params. A successful repair auto-navigates to `?diff=<newPid>` because the mock plan carries a diff (design 5.3 step 7).
- **Board moves** POST route 42 directly (not via the mutation queue): the response rewrites the whole plan including new violations and clash ids, so queueing would race the poll loop; failure rolls the optimistic assignment back.
- **Stale banner** rises when the Late Arrivals panel opens while a plan exists; the RSVP batch's `planStale` flag is not wired into it (the mock returns it only on the batch response, and the demo triggers the banner through the panel).
- **Export busy marker:** route 51's response id is stored in the same state slot that names the pending card format; route 52 polls until `succeeded` and swaps the card's button for a download link. WhatsApp texts are built client-side from the current plan (name, table label, warm-seat note) with per-message and copy-all clipboard buttons.
- **Settings** writes only UI-store prefs (sound, volume, reduced motion, language); sign-out clears `kkb.ui` and reloads, and the data card dumps every cached snapshot as JSON. Auto-confirm is displayed as off with a hint because the contract has no setting field yet.
- **All copy keys** for these screens shipped in both languages in the same commit.

## 2026-12-20 — Demo-readiness pass (feature freeze)

- **Mocks run in production:** `USE_MOCKS` now defaults to true unless `VITE_USE_MOCKS=false`, so the Amplify build boots the MSW worker without extra config. `vite preview` over the production `dist/` serves `/`, `/mockServiceWorker.js`, `/tracks/tracks.json`, avatars and textures with 200s; the mocks module loads through the chunk graph (it is dynamically imported in `main.tsx`, so it does not appear in `index.html`). Amplify's SPA rewrite `</^[^.]+$/>` only catches extension-less routes, so `/mockServiceWorker.js` and the hashed assets serve as files.
- **Gossip demo path:** three example bubbles above the textarea fill it with the spec's canonical transcripts ("Sharma uncle ko Gupta ji se door…"), and when a polled note turns `ready` the snapshot reloads so its proposed rules carry server `version`s — Pakka now PATCHes and Nahi deletes the real records instead of no-op optimistic writes.
- **Late Arrivals → repair timing:** the panel waits 600 ms after flipping RSVPs before starting the repair solve, so the 400 ms-debounced RSVP batch lands first and the solver sees the new attendance.
- **Diff view labels:** moved guests render names and table labels from the snapshot instead of raw ids.
- **Splash record:** fills with `--kkb-velvet-900` (a `--kkb-vinyl` token never existed, so the record body rendered transparent).
- **Reset demo (Settings):** `resetDemoCache()` clears the `kkb-cache` IndexedDB store (snapshots, weddings list, queue) plus `kkb.mockdb` and `kkb.ui` from localStorage, then reloads — the MSW restore finds no mirror and re-seeds "Riya ki Shaadi" clean for the next take.


## 2026-12-20 — Step 5: S10 Gup-Shup and S11 Niyam (MediaRecorder path)


- **Voice capture:** `features/gossip/recorder.ts` wraps MediaRecorder (webm on Chrome/Firefox, mp4 on Safari, silence on iOS <17 that blocks getUserMedia) + an `AudioContext` / `AnalyserNode` for the 32-band waveform. The 250 ms `timeslice` on `mr.start(250)` ensures `ondataavailable` fires promptly before `onstop`, so the blob is always complete.
- **Upload progress:** an `XMLHttpRequest` replaces `fetch` for the S3 PUT because `xhr.upload.onprogress` gives byte-level progress; `fetch` with a `ReadableStream` body cannot observe progress cross-origin in Safari.
- **Text fallback:** `kind: "text"` submits directly through route 34 without touching routes 33 or S3. It goes through the same polling loop as voice so the transcript and rule cards render identically.
- **Ambiguity order:** the O4 sheet resolves ambiguities one at a time (index cursor `ambiguityIdx`); each answer calls route 37 and refreshes the note, so the next remaining ambiguity shows up automatically.
- **`gossip.micUnsupported` replaces the Free-plan `gossip.speechUnavailable`:** the Free-plan SpeechRecognition module (`speech.ts`) is deleted; `recorder.ts` only exists in the step-5 source tree onwards.
- **`TKey` widened to `string`:** compile-time key-checking for the i18n helper was causing noise as we add keys; `string` is correct since the dicts are plain JSON and `format()` falls back to the key when a string is missing. If strict checking is wanted later, use a `satisfies` assertion on the JSON imports.
- **Rishta Graph d3 typing:** `forceLink<Node, never>` with a `.id((d) => (d as Node).id)` cast is the minimal type-safe pattern that avoids the `never` incompatibility from d3-force's generics — the alternative of using `SimulationLinkDatum<Node>` requires listing explicit source/target node references rather than string ids, which complicates the runtime model.
- **`waveform.ts` retained** for use in S10 as an alternative waveform source (mic-only, without the full MediaRecorder). The recorder already drives the analyser from the same stream so `waveform.ts` is not used in the final Gossip screen, but it stays for potential reuse (e.g. a voice-preview playback analyser in S19).


- The AWS account was upgraded from the Free plan to the Paid plan, so the Free plan overrides are removed: section 0 is gone from `docs/01-requirements-backend-spec.md`, the S10 browser-speech note is gone from `docs/02-design-ui-spec.md`, and the original plan stands (Amazon Transcribe for voice gossip via MediaRecorder + presigned upload, Nova Pro through the APAC cross-region inference profile, IAM users per person, region `ap-south-1`).
- `docs/03-aws-setup.md` replaces `docs/03-aws-setup-free-plan.md` and describes the regular-account setup with IAM users, a USD 15 budget alert and Agent Toolkit.
- `.kiro/steering/aws-agent-rules.md` now holds AWS Agent Toolkit's rules for the advanced (regular account) experience.
- The two earlier entries about the Free plan describe what was tried; this entry supersedes them.

## 2026-12-20 — Background, header, Gup-Shup polish (Claude)
- Carpet background: paisley watermarks removed; only the gold mandala tile (bg-brocade.svg) remains at 0.09 opacity.
- Header: "Sambhal liya" SavePill removed from all pages (OfflineStrip still shows when offline).
- Gup-Shup (S10): added hero banner (chatting chibis + counts of notes / rules pakka / rules waiting), a 3-step how-it-works strip, tappable example gossip bubbles that fill the text box, a confirmed-rules preview with link to Rules, and an avatar picker in place of the source dropdown. Copy for these lives in screens/gossip/GossipExtras.tsx so the shared i18n files stay untouched. Voice/text/poll logic unchanged.
- Readable text on red: inside .kkb-carpet the ink tokens flip to cream/gold; cards, paper, cream/gold fills and form fields flip them back to dark ink (theme/index.css). Tailwind colours now go through a color-mix helper so opacity modifiers (text-gold-300/80, bg-velvet-900/70, border-gold-500/30) actually render; before, those classes produced no colour.

## 2026-12-20 — Mandap floor plans, Seating floor view, copy pass (Claude)
- Mandap: upload the venue's floor plan (image, stored per event in IndexedDB "kkb-floorplans"); hall width sets the scale and length follows the image. Fixtures (screens/hall/fixtures.ts) have fixed real sizes and are locked by default; tables render with chairs. Auto-place keeps existing table ids so current plans stay valid.
- Seating: floor view (tables where Mandap put them, plan faintly behind, guests around each table) plus the card list; plain toolbar stats; searchable unseated tray.
- Mock fix: solving an event with no plan now builds a plan from that event's tables instead of copying another event's plan.
- Copy: rewrote ~170 Hinglish strings to plain everyday Hinglish, added missing keys (cta.solve and others that rendered raw), fixed seed/mock data lines (e.g. "Gulab table ko 14 kursiyon wala bana do").
