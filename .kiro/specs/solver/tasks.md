# Tasks: solver (Phase 4)

Prerequisites: Phase 3 (`backend-core`) is deployed; `kkb-main` table exists; seed is loaded.

---

## Task group 1 — Directory structure and shared utilities

- [ ] **1.1** Create the directory tree:
  ```
  services/solver/precheck/
  services/solver/solver/
  services/solver/save_plan/
  services/solver/tests/fixtures/
  ```
- [ ] **1.2** Write `services/solver/options.py` with stub `generate_options(clash, context)` returning `[]`.
- [ ] **1.3** Write `services/solver/apply.py` with stub `apply_option(clash, option_id, context, dynamo)`.
- [ ] **1.4** Write `services/solver/requirements.txt`: `ortools>=9.11,<10`, `boto3`, `pytest`, `moto[dynamodb,s3]`.

**Acceptance:** `python -c "from services.solver.options import generate_options"` exits 0.

---

## Task group 2 — `kkb-precheck`: union-find and domain helpers

- [ ] **2.1** Write `services/solver/precheck/union_find.py`: `UnionFind` class with `union`, `find`, `components`.
- [ ] **2.2** Write `services/solver/precheck/domains.py`: `compute_allowed(guest, tables, rules, features, constants)` returns a list of table IDs satisfying all hard `accessible_seat`, `near_feature`, `away_from_feature`, `fixed_table`, `not_table` rules for the guest.
- [ ] **2.3** Write `services/solver/precheck/graph.py`: `greedy_max_clique(adj)` on the hard `apart` graph.
- [ ] **2.4** Write tests in `services/solver/tests/test_precheck.py` for each helper.

**Acceptance:** `pytest services/solver/tests/test_precheck.py -k "union_find or domain or clique"` passes.

---

## Task group 3 — `kkb-precheck`: five clash checks

- [ ] **3.1** Write `services/solver/precheck/checks.py` with `run_checks(context) -> list[clash]` implementing all five checks in order (spec section 8.2).
- [ ] **3.2** Write `services/solver/precheck/handler.py`:
  - Load job, event, guests, tables, rules, features from DynamoDB.
  - Call `run_checks`.
  - On clash: call `generate_options` for each, write clashes to DynamoDB, return `{ ok: false, clashes }`.
  - On pass: serialise solver input, write to S3, return `{ ok: true, inputKey }`.
- [ ] **3.3** Write fixture files `clash_contradiction.json`, `clash_group_too_big.json`, `clash_feature_capacity.json`, `clash_no_allowed_table.json`, `clash_apart_overload.json`, `clash_capacity.json`.
- [ ] **3.4** Add tests in `test_fixtures.py` asserting the correct clash `kind` for each of these fixtures.

**Acceptance:** `pytest services/solver/tests/test_fixtures.py -k "clash"` passes (all 6 clash kinds detected).

---

## Task group 4 — CP-SAT unit aggregation and domain pruning

- [ ] **4.1** Write `services/solver/solver/units.py`: `build_units(inp)` returning a list of `Unit` dataclasses.
- [ ] **4.2** Write `services/solver/solver/model.py`: `build_x(m, units, allowed)` creates boolean variables only for `(unit, table)` pairs in domain.
- [ ] **4.3** Add `services/solver/tests/test_precheck.py` test: a 2-guest, 2-table trivial input produces 4 boolean variables (2 × 2).

**Acceptance:** Unit test passes.

---

## Task group 5 — CP-SAT hard constraints

- [ ] **5.1** `add_exactly_one(m, x, units)` — each unit on exactly one table.
- [ ] **5.2** `add_capacity(m, x, units, tables)` — sum(size × x) ≤ capacity per table.
- [ ] **5.3** `add_hard_apart(m, x, units, rules)`.
- [ ] **5.4** `add_hard_together(m, x, units, rules)` — anchor-based equality.
- [ ] **5.5** `add_kids_with_family(m, x, units, inp)`.
- [ ] **5.6** `add_locks(m, x, units, inp)` — repair only.
- [ ] **5.7** `add_symmetry_breaking(m, x, units, tables)` — interchangeable table ordering.
- [ ] **5.8** Write `services/solver/tests/test_model.py` with unit tests for each constraint function (use small synthetic inputs).

**Acceptance:** `pytest services/solver/tests/test_model.py` passes.

---

## Task group 6 — CP-SAT objective (soft terms)

- [ ] **6.1** Write `services/solver/solver/model.py::soft_terms(m, x, units, inp)` returning a list of `(coefficient, cp_var)` tuples for all soft rule types, warmth/noise needs, family cohesion, side mixing, and even fill.
- [ ] **6.2** Verify: on the trivial fixture (no soft rules), `soft_terms` returns an empty list.
- [ ] **6.3** On a fixture with one soft `together` rule (weight 50), `soft_terms` includes a term with coefficient 500 (50 × 10).

**Acceptance:** Unit tests for 6.2 and 6.3 pass.

---

## Task group 7 — Solver entry point (fresh solve)

- [ ] **7.1** Write `services/solver/solver/handler.py`:
  - Read `input.json` from S3.
  - `build_units` → `prune_domains` → `build_x` → add all constraints → `soft_terms`.
  - `m.Maximize(sum(c*v for c,v in terms))`.
  - Solve with parameters from input.
  - If FEASIBLE/OPTIMAL: `build_output(s, x, units, inp)` and write `output.json`.
  - If INFEASIBLE: run `find_conflicts` (stub for now), write `output.json`.
  - Return `{ status, outputKey }`.
- [ ] **7.2** Add fixture `trivial_2g_2t.json` and `400g_40t_fresh.json`.
- [ ] **7.3** Test: trivial fixture solves in < 1 s and returns FEASIBLE.
- [ ] **7.4** Test: 400-guest fixture solves in < 25 s and returns FEASIBLE or OPTIMAL.

**Acceptance:** `pytest services/solver/tests/test_fixtures.py -k "trivial or 400"` passes.

---

## Task group 8 — Repair mode

- [ ] **8.1** Write `services/solver/solver/repair.py`: `add_repair_terms`, `add_hints` per design section 4.3.
- [ ] **8.2** In `handler.py`, when `inp.mode == "repair"`, call `add_repair_terms` and `add_hints` before solving.
- [ ] **8.3** Add fixture `repair_0_notified_moves.json` (the demo test): 96+7 guests, 10 tables of 10, 20 notified, 7-person `must`-together family added, `moveCostNotified=1000`, `moveCostUnnotified=10`.
- [ ] **8.4** Write test asserting: `tablesChanged <= 3`, `notifiedMoved == 0`, elapsed time < 5 s.
- [ ] **8.5** Add `repair_lock_broken.json` and test that the solver emits a `lock_broken` clash.

**Acceptance:** The demo test (8.4) passes. This test must never be skipped in CI.

---

## Task group 9 — Conflict core

- [ ] **9.1** Write `services/solver/solver/conflicts.py`: `find_conflicts(inp)` per design section 4.4 and spec section 8.3.
- [ ] **9.2** Add fixture `solver_core.json`: passes all static checks but is infeasible.
- [ ] **9.3** Test: `find_conflicts` returns a `solver_core` clash whose `ruleIds` is a subset of all hard rules and is truly minimal (re-solve with any one removed → still infeasible? no: test that removing any single rule from the core makes it feasible).

**Acceptance:** `pytest test_fixtures.py -k "solver_core"` passes.

---

## Task group 10 — Seat assignment (cosmetic)

- [ ] **10.1** Write `services/solver/solver/model.py::assign_seats(assignments, units, tables, inp)` greedy pass: elders/wheelchair first, families in arcs, soft-apart pairs maximise index distance.
- [ ] **10.2** Test: seats are non-negative integers in range `[0, capacity)` with no duplicates within a table.

**Acceptance:** Unit test passes.

---

## Task group 11 — `kkb-save-plan`

- [ ] **11.1** Write `services/solver/save_plan/diff.py`: `compute_diff(new, base, notified)` per design section 5.3.
- [ ] **11.2** Write `services/solver/save_plan/stats.py`: `compute_score(assignments, soft_rules, tables, guests)`.
- [ ] **11.3** Write `services/solver/save_plan/messages.py`: `pick_message(diff, unseated)` per design section 5.4 (Hinglish + English).
- [ ] **11.4** Write `services/solver/save_plan/handler.py`:
  - On FEASIBLE/OPTIMAL: build Plan, compute diff (repair), score, message; `TransactWriteItems` (plan + event + job).
  - On INFEASIBLE: write clashes, `UpdateItem` job.
  - On UNKNOWN: `UpdateItem` job `status=failed, error.code=SOLVER_TIMEOUT`.
- [ ] **11.5** Write `services/solver/tests/test_diff.py`: assert `tablesChanged` and `notifiedMoved` for a known before/after assignment.

**Acceptance:** `pytest test_diff.py` passes.

---

## Task group 12 — Clash option generators

- [ ] **12.1** Implement `gen_contradiction_options`, `gen_group_too_big_options`, `gen_feature_capacity_options`, `gen_no_allowed_table_options`, `gen_apart_overload_options`, `gen_capacity_options` in `options.py`.
- [ ] **12.2** Implement `gen_solver_core_options`, `gen_manual_move_options`, `gen_lock_broken_options`.
- [ ] **12.3** Every option carries `id`, `label` (Hinglish), `labelEn`, `effect` (Hinglish), `effectEn`, `cost`, `recommended` (bool).
- [ ] **12.4** Write `services/solver/tests/test_options.py`: for each clash kind, assert the returned options have the correct ids and costs, and all string fields are non-empty.

**Acceptance:** `pytest test_options.py` passes.

---

## Task group 13 — Option apply (`apply.py`)

- [ ] **13.1** Implement `apply_option(clash, option_id, context, dynamo)`:
  - Parse the option id to determine what to change.
  - Build the DynamoDB `TransactWriteItems` call (rule update or layout update + clash resolve).
  - Cascade-resolve other open clashes made obsolete by the change.
  - Return `{ clashResolved: True, cascadeResolved: [ids], newClashIds: [] }`.
- [ ] **13.2** Add `manual_move_clash.json` fixture and test: apply `undo_move` option → clash is resolved.
- [ ] **13.3** Test: applying `opt_add_heater` on a `feature_capacity` clash inserts a new feature into the layout item.

**Acceptance:** `pytest test_options.py -k "apply"` passes.

---

## Task group 14 — Progress callback

- [ ] **14.1** Write `services/solver/solver/progress.py`: `ProgressCallback` subclass of `cp_model.CpSolverSolutionCallback`; on each call, write `{ "progress": 25 + 70 * elapsed / limit }` to `s3://…/jobs/<jobId>/progress.json` if at least 2 s since last write.
- [ ] **14.2** Verify `GET /jobs/{jobId}` while stage=solving reads this S3 file and returns the progress value.

**Acceptance:** Manual test: submit a 400-guest solve, poll `GET /jobs/{jid}` during solving → `progress` increases from 25 toward 95.

---

## Task group 15 — Docker build and ECR push

- [ ] **15.1** Write `services/solver/Dockerfile` per design section 8.
- [ ] **15.2** `docker build -t kkb-solver -f services/solver/Dockerfile .` exits 0.
- [ ] **15.3** CDK deploys the updated container image for `kkb-solver`.
- [ ] **15.4** Invoke `kkb-solver` from the console with the trivial fixture `input.json` in S3 → returns FEASIBLE.

**Acceptance:** Lambda invocation returns FEASIBLE within 10 s.

---

## Task group 16 — End-to-end solve flow

- [ ] **16.1** `POST /weddings/{wid}/events/{eid}/solve` with `mode: fresh` on the seed Sangeet.
- [ ] **16.2** Poll `GET /jobs/{jid}` until `status == succeeded`.
- [ ] **16.3** `GET /weddings/{wid}/events/{eid}/plans/current` → 200 with 81 assigned guests, `score.total > 0`.
- [ ] **16.4** `POST /solve` with `mode: repair`, add Bua's 7-person family first (via route 16) and RSVP them `yes` (route 24).
- [ ] **16.5** Poll until succeeded; assert response `stats.tablesChanged <= 3`, `stats.notifiedMoved == 0`, elapsed < 5 s.

**Acceptance:** 16.5 passes. This is the demo assertion.

---

## Task group 17 — End-to-end clash flow

- [ ] **17.1** Create a fresh event with a `feature_capacity` clash setup (more warm-seat guests than warm seats).
- [ ] **17.2** `POST /solve` → job ends `infeasible` with `clashIds`.
- [ ] **17.3** `GET /weddings/{wid}/clashes/{clid}` → 200 with `kind: feature_capacity` and 2–4 options.
- [ ] **17.4** `POST /weddings/{wid}/clashes/{clid}/resolve` with `opt_soften` → 200; clash `status = resolved`.
- [ ] **17.5** `POST /solve` again → succeeds.

**Acceptance:** All five steps return the expected HTTP codes and body shapes.

---

## Task group 18 — Full fixture suite

- [ ] **18.1** Ensure all 12 fixture files exist in `services/solver/tests/fixtures/`.
- [ ] **18.2** `pytest services/solver/tests/test_fixtures.py` — all 12 assertions pass.

**Acceptance:** 12/12 fixture tests pass with `pytest -v`.

---

## Task group 19 — Branch and PR

- [ ] **19.1** Commit all solver work on branch `phase-4-solver` (branched from `phase-3-backend`).
- [ ] **19.2** Open PR to `phase-3-backend` (or `main`) titled `Phase 4: solver, precheck, clashes`.
- [ ] **19.3** PR description includes the demo assertion result (`tablesChanged`, `notifiedMoved`, elapsed ms).

**Acceptance:** PR is open; demo assertion test passes in CI.
