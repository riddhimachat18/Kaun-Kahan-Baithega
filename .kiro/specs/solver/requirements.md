# Spec: solver (Phase 4)

Source of truth: `docs/01-requirements-backend-spec.md` sections 6, 7, 8, and 10.5.
This phase builds `kkb-precheck`, the CP-SAT solver, `kkb-save-plan`, the `kkb-solve` state machine, and all clash resolution logic. The contract and CDK stack from Phase 3 are prerequisites.

---

## R1 — `kkb-precheck` Lambda

**R1.1** Reads the job input from DynamoDB (`JOB#<jid>` meta + event data from `WED#<wid>`).  
**R1.2** Expands family subjects in rules to guest ID lists (all attending members).  
**R1.3** Merges implicit rules from guest `needs` and family `keepTogether` (spec section 6.2) with the explicit rules; deduplicates by guest+type.  
**R1.4** Drops guests whose RSVP is not `yes` (or `maybe` when `event.seatMaybes` is true).  
**R1.5** Runs all five static clash checks in order (spec section 8.2):  
  1. Capacity: attending guests > total seats.  
  2. Together components (union-find): contradiction within a component; component size > max allowed table capacity.  
  3. Domains: `allowed[g]` after applying hard `accessible_seat`, `near_feature`, `away_from_feature`, `fixed_table`, `not_table` rules. Empty domain → `no_allowed_table`.  
  4. Feature capacity (Hall's condition): guests whose domain is limited to qualifying tables vs qualifying seats; run pairwise unions (warm ∩ accessible, etc.).  
  5. Apart overload: greedy max-clique in hard `apart` graph; clique > table count.  

**R1.6** On any check failure, writes the clash(es) with their `options` (section 8.4) to DynamoDB and returns `{ ok: false, clashes: [...] }`.  
**R1.7** On success, serialises the solver input JSON (spec section 6.3) to `s3://kkb-media-…/jobs/<jobId>/input.json` and returns `{ ok: true, inputKey: "jobs/<jobId>/input.json" }`.  
**R1.8** The solver input includes: `jobId`, `mode`, `timeLimitSec`, `workers`, `seed` (from `constants.json`), guests (attending only), tables (with `featureDistances`), rules (expanded), `base` (for repair), `options`.

---

## R2 — `kkb-solver` Lambda (container image)

**R2.1** Container image based on `public.ecr.aws/lambda/python:3.12` with `ortools` installed.  
**R2.2** Reads `input.json` from S3.

**R2.3 — Units**  
Groups guests into units before model construction (spec section 6.4):  
- Each hard `together` group (from both explicit rules and `keepTogether: must` families) forms one unit with `size = sum of members`.  
- Remaining solo guests are their own units.  

**R2.4 — Domain pruning**  
Computes `allowed[unit]` = tables satisfying every hard `accessible_seat`, `near_feature`, `away_from_feature`, `fixed_table`, `not_table` rule for all members of the unit.  
Creates `x[u,t]` boolean variables only for `t in allowed[u]`.  
Empty `allowed[u]` after precheck means a logic error; log and emit `no_allowed_table` clash.

**R2.5 — Hard constraints** (spec section 6.4)  
1. Each unit on exactly one table: `AddExactlyOne`.  
2. Capacity per table: `sum(unit.size * x[u,t]) <= capacity[t]`.  
3. Hard `apart`: for each pair (a,b) sharing allowed tables, `x[a,t] + x[b,t] <= 1`.  
4. Hard `together` (across units in the same group): anchor-based equality constraints.  
5. `kids_with_family`: for child c, for each table t, `x[c,t] <= sum_{a in adults} x[a,t]`.  
6. Locked guests (repair only): `x[g, baseTable[g]] == 1` unless that table is not in `allowed[g]`.  
7. Symmetry breaking: for interchangeable tables (same capacity, same feature distances, no rules naming them), add `used[t_i] >= used[t_{i+1}]`.

**R2.6 — Objective** (spec section 6.4, maximise)  
- Soft `together` pair kept: `weight × 10`.  
- Soft `apart` pair broken: `-weight × 10`.  
- Warmth need: `sum_t x[g,t] × warmth[t]` × `rule_weight / 10`.  
- Quiet need: `sum_t x[g,t] × (100 − noise[t])` × `rule_weight / 10`.  
- Family cohesion: `−40 × (tables family spans − 1)`.  
- Side mixing: `+15 per mixed table` (if enabled).  
- Even fill: `−2 × max(0, capacity − fill − 3)` per used table.

**R2.7 — Repair mode** (spec section 7.2)  
- Base assignment loaded from `input.base`.  
- Move cost: `−moveCostNotified × (1 − x[g, base[g]])` for notified; `−moveCostUnnotified × ...` otherwise.  
- Table-change penalty: `−50 × changed[t]` where `changed[t] = OR(guests whose membership differs from base)`.  
- `AddHint(x[g, base[g]], 1)` for every base guest.  
- Locked guests are hard-fixed (constraint, not hint) unless their table was removed.

**R2.8 — Solver parameters**  
`max_time_in_seconds = min(timeLimitSec, SOLVER_MAX_SECONDS)` (from env / constants).  
`num_search_workers = SOLVER_WORKERS`.  
`random_seed = seed` (fixed; default 7).  
`log_search_progress = False`.

**R2.9 — Progress callback**  
Every 2 seconds, write `{ "progress": 25 + 70 * elapsed / limit }` to `s3://…/jobs/<jobId>/progress.json`.

**R2.10 — Conflict core** (spec section 8.3), when CP-SAT returns `INFEASIBLE`:  
1. Rebuild model with assumption literal `a_r` per hard rule (enforce each rule's constraints `OnlyEnforceIf(a_r)`).  
2. `AddAssumptions([a_r for r in hard_rules])`, solve 10 s.  
3. Read `SufficientAssumptionsForInfeasibility()`.  
4. Deletion filter: for each rule in the set, re-solve without it; drop if still infeasible; cap at 8 re-solves of 2 s each.  
5. Return one `solver_core` clash with the minimal rule set.

**R2.11 — Seat assignment** (cosmetic; spec section 6.5)  
After table selection, assign seat indexes 0–N by a greedy pass: elders and wheelchair users first at accessible edge; families in contiguous arcs; soft-apart pairs maximise index distance.

**R2.12 — Output**  
Write solver output JSON (spec section 6.6) to `s3://…/jobs/<jobId>/output.json` and return `{ status, outputKey }`.

---

## R3 — `kkb-save-plan` Lambda

**R3.1** Reads `output.json` from S3.  
**R3.2** On `FEASIBLE` / `OPTIMAL`:  
- Build a Plan item (spec section 2.2) with assignments, unseated, `score`, `violations`, `diff` (repair), `origin`.  
- `score.total = round(100 × achieved soft weight / total soft weight)`.  
- For repair: compute `diff` by comparing assignments with the base plan; count `tablesChanged` and `notifiedMoved`.  
- Set the event's `currentPlanId`.  
- Raise the plan's `versionNo`.  
- Update event stats and shaadi stats.  
- Pick the job `message` from the templates in spec section 7.3.  
- Set job `status = succeeded`, `progress = 100`.  

**R3.3** On `INFEASIBLE`:  
- Write clash items (from `output.conflicts`) with their options (R4).  
- Set job `status = infeasible`, `clashIds`.  

**R3.4** On `UNKNOWN`:  
- Set job `status = failed`, `error.code = SOLVER_TIMEOUT`.

**R3.5** All writes are in a DynamoDB `TransactWriteItems` where possible (plan + event update + job update together).

---

## R4 — Clash option generators (spec section 8.4)

Implemented in `services/solver/options.py`, called by both `kkb-precheck` and `kkb-save-plan`.

| Kind | Options generated |
|---|---|
| `contradiction` | Keep `apart` (drop each `together` link); keep `together` (drop `apart`); make `apart` soft |
| `group_too_big` | `opt_bigger_table`: replace largest allowed table with long table; allow split (soft `together` weight 90); drop `maybe` guests |
| `feature_capacity` | Add heater/ramp next to next-best table; soften k least-urgent guests (youngest first for warmth, never wheelchair); mark another table accessible |
| `no_allowed_table` | Drop or soften the one rule that empties the domain; move the feature |
| `apart_overload` | Add tables (count needed); soften `apart` rules with lowest weight or confidence |
| `capacity` | Add `ceil(overflow/10)` round tables; seat `maybe` guests only if room |
| `solver_core` | Soften one rule of the core per option (softest source first: gossip lowest confidence); add a table |
| `manual_move` | Undo the move; move the other person to nearest non-breaking table; keep it and soften the rule |
| `lock_broken` | Unlock the guest; recreate the table |

Each option carries `id`, `label` (Hinglish), `labelEn`, `effect` (Hinglish), `effectEn`, `cost` (`low`/`medium`/`high`), and `recommended` flag.

**R4.1** Option application (`POST /weddings/{wid}/clashes/{clid}/resolve`):  
- Validate the `optionId` is one of the generated ones for this clash.  
- Apply in one `TransactWriteItems` (rule update or layout update).  
- Set clash `status = resolved`, `resolvedOptionId`.  
- Run prechecks for the event; auto-resolve other open clashes fixed by the change (`resolvedBy: "cascade"`).  
- If `thenRepair: true`, create a repair job and return its `jobId`.

---

## R5 — `kkb-solve` state machine

Exactly as spec section 3.3:

1. `UpdateItem` job `status = running, stage = validating, progress = 5`.  
2. `Invoke kkb-precheck` → `{ ok, inputKey?, clashes[] }`.  
3. `Choice: ok == false` → `Invoke kkb-save-plan({ outcome: "infeasible", clashes })` → end.  
4. `UpdateItem` job `stage = solving, progress = 25`.  
5. `Invoke kkb-solver({ inputKey, mode, timeLimitSec })` → `{ status, outputKey }`. Retry once on `Lambda.ServiceException`.  
6. `Invoke kkb-save-plan({ outputKey })`.  
7. Catch anywhere → `UpdateItem` job `status = failed, error.code`.

---

## R6 — Solver fixtures and tests

**R6.1** `services/solver/tests/fixtures/` holds 12 JSON fixture files:  
1. `trivial_2g_2t.json` — 2 guests, 2 tables, no rules.  
2. `400g_40t_fresh.json` — 400 guests, 40 tables, 60 rules (mix of hard and soft).  
3. `clash_contradiction.json` — same pair under `together` and `apart`.  
4. `clash_group_too_big.json` — 14-person `must`-together family, biggest table 10.  
5. `clash_feature_capacity.json` — 14 warm-seat needs, only 10 warm seats.  
6. `clash_no_allowed_table.json` — one guest whose hard rules leave no table.  
7. `clash_apart_overload.json` — clique of 12 mutual `apart`, 10 tables.  
8. `clash_capacity.json` — 102 guests, 100 seats.  
9. `repair_0_notified_moves.json` — 7-person late family added; 20 guests notified; seed Sangeet layout.  
10. `repair_lock_broken.json` — locked guest's table removed.  
11. `solver_core.json` — passes all static checks, CP-SAT is infeasible.  
12. `manual_move_clash.json` — manual move that breaks a hard `apart` rule.

**R6.2** `services/solver/tests/test_fixtures.py` asserts:  
- Fixtures 1–2: solver returns `FEASIBLE` or `OPTIMAL`.  
- Fixtures 3–8: precheck returns the correct clash `kind` and the `ruleIds` match.  
- Fixture 9 (demo test, spec section 7.4): `tablesChanged <= 3`, `notifiedMoved == 0`, elapsed time < 5 s.  
- Fixture 10: clash `kind = lock_broken`.  
- Fixture 11: solver returns `INFEASIBLE` and the conflict core contains only the truly conflicting rules.  
- Fixture 12: `manual_move` clash is created with the correct `guestIds`.

**R6.3** The demo test in fixture 9 is a required passing test; CI failure on this fixture blocks the PR.

---

## R7 — Non-functional

**R7.1** Fresh solve of 100 guests / 10 tables completes in < 5 s.  
**R7.2** Fresh solve of 400 guests / 40 tables completes in < 25 s.  
**R7.3** Repair of 7 late guests on 400 completes in < 8 s.  
**R7.4** Precheck-only clash (job end to end) completes in < 2 s.  
**R7.5** Fixed random seed (default 7) makes the solver deterministic: same input → same plan.  
**R7.6** Never log phone numbers or transcript text at INFO level.
