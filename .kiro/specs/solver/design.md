# Design: solver (Phase 4)

Source of truth: `docs/01-requirements-backend-spec.md` sections 6, 7, 8.

---

## 1. Repository layout (new directories)

```
services/
  solver/
    precheck/
      handler.py          # kkb-precheck Lambda entry
      checks.py           # five static clash checks
      domains.py          # domain pruning (allowed[g])
      union_find.py       # for together/contradiction check
      graph.py            # max-clique for apart_overload
    solver/
      handler.py          # kkb-solver Lambda entry
      model.py            # CP-SAT model builder
      units.py            # unit aggregation
      repair.py           # repair-mode additions
      progress.py         # S3 progress callback
      conflicts.py        # conflict core (assumption literals)
    save_plan/
      handler.py          # kkb-save-plan Lambda entry
      diff.py             # plan diff computation
      messages.py         # job message templates
      stats.py            # score + stats computation
    options.py            # clash option generators (shared)
    apply.py              # option apply (DynamoDB transaction)
    Dockerfile            # container image for kkb-solver
    requirements.txt      # ortools, boto3
    tests/
      fixtures/           # 12 JSON fixture files
      test_fixtures.py
      test_precheck.py
      test_options.py
      test_diff.py
```

---

## 2. Data flow

```
POST /solve
  → kkb-api creates JOB item (status=queued)
  → starts kkb-solve SFN

kkb-solve SFN
  Step 1: UpdateItem job status=running, stage=validating, progress=5
  Step 2: kkb-precheck
            load event from DynamoDB
            expand families → guest IDs
            merge implicit rules
            run 5 checks
            if clash → write clashes, return ok=false
            else     → write input.json to S3, return ok=true, inputKey
  Step 3: Choice ok==false → kkb-save-plan({outcome:infeasible}) → end
  Step 4: UpdateItem job stage=solving, progress=25
  Step 5: kkb-solver
            read input.json
            build units
            prune domains
            build CP-SAT model
            (repair: add move costs, locks, hints)
            solve with progress callback every 2s
            if FEASIBLE/OPTIMAL → build output.json
            if INFEASIBLE       → run conflict core, write output.json
            write output.json
            return outputKey
  Step 6: kkb-save-plan
            read output.json
            write Plan item, event currentPlanId, job succeeded/infeasible
  Catch → UpdateItem job status=failed
```

---

## 3. `kkb-precheck`: detailed design

### 3.1 Input

```python
# From DynamoDB
job = get_item("JOB#<jid>", "META")   # has weddingId, eventId, mode, options
event_items = query("WED#<wid>")       # all items for the shaadi
```

### 3.2 Build the solver context

```python
guests    = [g for g in all_guests if attending(g, event_id, options)]
tables    = layout["tables"]
features  = layout["features"]
rules     = expand_families(all_rules, families, guests)   # replace familyId subjects
rules    += implicit_rules(guests, families)                # from needs and keepTogether
rules     = deduplicate(rules)
```

### 3.3 Five checks

```python
# 1. Capacity
if len(guests) > sum(t["capacity"] for t in tables):
    return clash("capacity", ...)

# 2. Together components (union-find)
uf = UnionFind(guests)
for r in hard_together_rules:
    for pair in combinations(r.guest_ids, 2):
        uf.union(*pair)
for component in uf.components():
    for r_apart in hard_apart_rules:
        if r_apart.guestA in component and r_apart.guestB in component:
            return clash("contradiction", ...)
    max_cap = max(table_max_capacity(component, tables, rules))
    if len(component) > max_cap:
        return clash("group_too_big", ...)

# 3. Domains
for g in guests:
    allowed = compute_allowed(g, tables, rules, features)
    if not allowed:
        return clash("no_allowed_table", g)

# 4. Feature capacity
for feature_type in ["warm", "quiet", "accessible", "near_exit"]:
    needy  = guests_needing(feature_type, guests, rules)
    seats  = qualifying_seats(feature_type, tables, constants)
    if len(needy) > seats:
        return clash("feature_capacity", ...)
# pairwise
for combo in [("warm","accessible"), ("warm","quiet"), ("quiet","accessible")]:
    ...

# 5. Apart overload
graph = build_apart_graph(hard_apart_rules)
clique = greedy_max_clique(graph)
if len(clique) > len(tables):
    return clash("apart_overload", ...)
```

### 3.4 Write solver input

```python
solver_input = {
    "jobId": job_id, "mode": mode, "timeLimitSec": time_limit,
    "workers": SOLVER_WORKERS, "seed": SOLVER_SEED,
    "guests": [{"id": g["id"], "familyId": g.get("familyId"), ...} for g in guests],
    "tables": [{"id": t["id"], "capacity": t["capacity"], "warmth": t["warmth"],
                "noise": t["noise"], "accessible": t["accessible"],
                "distanceToExit": t["distanceToExit"],
                "featureDistances": feature_distances(t, features)} for t in tables],
    "rules": serialise_rules(rules),
    "base": base_assignment if mode == "repair" else None,
    "options": options,
}
s3.put_object(Key=f"jobs/{job_id}/input.json", Body=json.dumps(solver_input))
```

---

## 4. `kkb-solver`: CP-SAT model

### 4.1 Unit aggregation (`units.py`)

```python
def build_units(inp):
    # Hard-together groups and must-families → one unit each
    groups = union_find_groups(inp.rules, inp.guests, inp.families)
    units = []
    for group in groups:
        units.append(Unit(id=group_id(group), member_ids=group,
                          size=len(group), is_group=True))
    for g in solo_guests(inp.guests, groups):
        units.append(Unit(id=g["id"], member_ids=[g["id"]], size=1))
    return units
```

### 4.2 Model construction (`model.py`)

Follows the skeleton in spec section 6.7 exactly. Key implementation notes:

- `x[(u.id, t.id)]` only created when `t.id in allowed[u.id]`.
- Symmetry-breaking group: tables are "interchangeable" when they have the same `capacity`, `warmth` bucket (within 5), `noise` bucket (within 5), `accessible` flag, `distanceToExit` bucket (within 2 m), and no rule `target.tableId` points at them. Order by table ID deterministically.
- Soft `together` indicator: use `z[(a,b,t)]` auxiliary booleans linked to `x[a,t]` and `x[b,t]`; `same[(a,b)] = sum_t z[(a,b,t)]`.
- Family cohesion: `fam_uses_table[(fam_id, t_id)]` boolean = `OR` over members.

### 4.3 Repair mode (`repair.py`)

```python
def add_repair_terms(m, x, units, inp):
    terms = []
    for u in units:
        for member_id in u.member_ids:
            base_tbl = inp.base.get(member_id)
            if not base_tbl:
                continue
            if (u.id, base_tbl) not in x:
                continue   # table gone or domain pruned it
            cost = (inp.options["moveCostNotified"]
                    if inp.base_notified.get(member_id)
                    else inp.options["moveCostUnnotified"])
            # objective: subtract cost if unit is NOT at its base table
            stay = m.NewBoolVar(f"stay_{u.id}_{base_tbl}")
            m.Add(stay == x[(u.id, base_tbl)])
            terms.append((cost, stay))
    return terms

def add_hints(m, x, units, base):
    for u in units:
        for member_id in u.member_ids:
            base_tbl = base.get(member_id)
            if base_tbl and (u.id, base_tbl) in x:
                m.AddHint(x[(u.id, base_tbl)], 1)
```

### 4.4 Conflict core (`conflicts.py`)

```python
def find_conflicts(inp):
    m = cp_model.CpModel()
    # rebuild with assumption literals
    a = {r.id: m.NewBoolVar(f"a_{r.id}") for r in inp.hard_rules}
    # add all constraints OnlyEnforceIf(a[r.id])
    build_model_with_assumptions(m, x, units, inp, a)
    # capacity and exactly-one are unconditional
    m.AddAssumptions([a[r.id] for r in inp.hard_rules])
    s = cp_model.CpSolver()
    s.parameters.max_time_in_seconds = 10
    s.Solve(m)
    core = set(s.SufficientAssumptionsForInfeasibility())
    # deletion filter
    for rule_id in list(core):
        candidate = core - {rule_id}
        m2 = rebuild_with_subset(inp, candidate)
        s2 = cp_model.CpSolver()
        s2.parameters.max_time_in_seconds = 2
        if s2.Solve(m2) == cp_model.INFEASIBLE:
            core = candidate
    return build_solver_core_clash(core, inp)
```

---

## 5. `kkb-save-plan`: design

### 5.1 Build Plan item

```python
assignments = {}
for unit in units:
    for member_id in unit.member_ids:
        table_id = solver_output["assignments"][unit.id]["tableId"]
        seat     = assign_seat(member_id, table_id, unit, inp)  # section 6.5
        assignments[member_id] = {
            "tableId": table_id,
            "seat": seat,
            "locked": inp.base_locked.get(member_id, False),
            "notified": inp.base_notified.get(member_id, False),
        }
```

### 5.2 Score computation

```python
achieved = sum(r.weight for r in soft_rules if satisfied(r, assignments))
total    = sum(r.weight for r in soft_rules)
score = {
    "total": round(100 * achieved / total) if total else 100,
    "softSatisfied": achieved,
    "softTotal": total,
    "warmthMet": count_warmth_met(assignments, tables, guests),
    "warmthNeeded": count_warmth_needed(guests, rules),
}
```

### 5.3 Diff (repair only)

```python
def compute_diff(new_assignments, base_assignments, notified_set):
    moved = []
    for gid, new_a in new_assignments.items():
        old_a = base_assignments.get(gid)
        if old_a and old_a["tableId"] != new_a["tableId"]:
            moved.append({"guestId": gid,
                          "fromTableId": old_a["tableId"],
                          "toTableId": new_a["tableId"]})
    added   = [gid for gid in new_assignments if gid not in base_assignments]
    removed = [gid for gid in base_assignments if gid not in new_assignments]
    tables_changed = len({m["fromTableId"] for m in moved} | {m["toTableId"] for m in moved})
    notified_moved = sum(1 for m in moved if m["guestId"] in notified_set)
    return {"moved": moved, "added": added, "removed": removed,
            "tablesChanged": tables_changed, "notifiedMoved": notified_moved}
```

### 5.4 Job message templates

```python
def pick_message(diff, unseated):
    if unseated:
        return (f"Kursiyan khatam! {len(unseated)} log khade hain. Ek table aur lagao?",
                f"No seats left! {len(unseated)} guests are standing. Add a table?")
    n = diff["tablesChanged"]
    k = diff["notifiedMoved"]
    if k == 0 and n <= 3:
        return (f"Sirf {n} tables hile, baaki sab apni jagah!",
                f"Only {n} tables shifted, everyone else stayed put!")
    if k == 0:
        return (f"{n} tables badle, par jinko bata diya tha woh wahin hain.",
                f"{n} tables changed, but notified guests kept their seats.")
    return (f"{k} pakke mehmaan hilane pade. Unko phir se batana hoga!",
            f"{k} notified guests had to move. Update them with their new seats!")
```

---

## 6. Option generators (`options.py`)

Each function takes the clash and the full event context (guests, tables, rules, features) and returns a list of option dicts with Hinglish + English fields.

```python
def generate_options(clash, context) -> list[dict]:
    generators = {
        "contradiction":    gen_contradiction_options,
        "group_too_big":    gen_group_too_big_options,
        "feature_capacity": gen_feature_capacity_options,
        "no_allowed_table": gen_no_allowed_table_options,
        "apart_overload":   gen_apart_overload_options,
        "capacity":         gen_capacity_options,
        "solver_core":      gen_solver_core_options,
        "manual_move":      gen_manual_move_options,
        "lock_broken":      gen_lock_broken_options,
    }
    return generators[clash["kind"]](clash, context)
```

Each generator returns 2–4 options ordered by `cost` (layout changes before rule softening before hard rule drops).

---

## 7. Test fixtures: structure

Each fixture JSON follows the solver input schema (spec section 6.3) plus a `expected` block:

```json
{
  "description": "Repair: 7-person Bua family, 20 notified, seed Sangeet",
  "mode": "repair",
  "timeLimitSec": 20,
  "guests": [ ... 96+7 guests ... ],
  "tables": [ ... 10 tables of 10 ... ],
  "rules": [ ... ],
  "base": { "gst_xxx": { "tableId": "tbl_xxx", "notified": true }, ... },
  "options": { "respectLocks": true, "moveCostNotified": 1000, "moveCostUnnotified": 10, "allowSplitFamilies": false },
  "expected": {
    "outcome": "FEASIBLE",
    "maxTablesChanged": 3,
    "maxNotifiedMoved": 0,
    "maxElapsedSec": 5
  }
}
```

---

## 8. Dockerfile

```dockerfile
FROM public.ecr.aws/lambda/python:3.12-arm64
RUN pip install --no-cache-dir "ortools>=9.11,<10" boto3
COPY services/solver/ ${LAMBDA_TASK_ROOT}/
# constants.json also needed
COPY packages/contract/constants.json ${LAMBDA_TASK_ROOT}/
CMD ["solver.handler.lambda_handler"]
```

Build and push to ECR with CDK `DockerImageCode.fromImageAsset(".", { file: "services/solver/Dockerfile" })`.

---

## 9. Key implementation decisions

- **OR-Tools version**: use `ortools>=9.11` (the latest stable CP-SAT with `SufficientAssumptionsForInfeasibility`). Record the exact version in `DECISIONS.md`.
- **Interchangeable tables**: bucket warmth/noise into 10-point bands for symmetry-breaking; exact matching was too strict on real layouts.
- **Family cohesion term**: count the number of distinct tables the family uses; `fam_uses_table[(f,t)] = OR(x[m,t] for m in family.members)` modelled with `AddBoolOr`/`AddImplication` to avoid quadratic auxiliary variables.
- **Progress JSON**: written to S3 (not DynamoDB) to avoid hot-key writes during solving; `kkb-api` reads it on `GET /jobs/{jid}` while `stage = solving`.
