# Continuity Pipeline and Governance: Market Application

This file describes how work moves through `.rules/` in `mnd-market-application`, the customer storefront (buyer web app and Zalo Mini App). A proposal arrives in `input/`. It becomes decisions in `adr/`, specs in `specs/`, a plan in `plans/`, an epic and task briefs in `tasks/`, an activated brief in `tasks/active/`, code, and finally ADRs that later sessions can look up quickly.

The pipeline is adapted from the backend's [RULES.md](backend-api/RULES.md). This repository has no `CONTEXT.md`, so this file also holds the governance that the backend keeps there: the charter, authority order, session startup and teardown, and the templates. If this file disagrees with an approved ADR in this repository, the ADR wins until this file is corrected. Record the conflict and ask the user; do not choose one silently.

## 0. Pipeline at a Glance

| # | Stage | Reads | Writes | Gate to leave the stage |
|---|---|---|---|---|
| 1 | Intake | `input/<file>` | nothing yet | Proposal checked against the roadmap, ADRs, backend contracts, and repository facts |
| 2 | Decide and specify | `adr/INDEX.md`, cited specs, cited backend ADRs | new ADR, spec updates in `specs/`, `specs/<NAME>_PROCESSING_SUMMARY.md`, backend requests | ADR, spec, and summary approved by the user |
| 3 | Plan | approved ADR and spec | `plans/<slug>-plan.md` | Phases, dependencies, task IDs, and gates agreed |
| 4 | Epic and tasks | plan | `tasks/NN-<epic>.md`, `tasks/README.md`, `tasks/backlog/E##-T##-<slug>.md` | Epic approved; immediate-phase briefs staged |
| 5 | Activate | backlog brief, parent epic | move to `tasks/active/`; status `active` | User selects the task and approves the startup statement |
| 6 | Implement | brief, cited ADRs and spec sections, owning app or package | code, tests, brief ledger | Acceptance criteria verified with recorded evidence |
| 7 | Record decisions | what changed during stage 6 | new or superseding ADR, `INDEX.md`, `QUICK-REFERENCE.md`, specs | Every new or changed decision is findable from the index |
| 8 | Review and close | brief, epic | move to `tasks/completed/`; epic checkbox; input removal; the task's commit; the next-step options | Explicit user approval; the commit only on the user's yes |

Each stage's outputs link back to their source, so any task can be traced to the proposal that produced it, and any proposal forward to its tasks.

## 1. Project Charter

Approved by [ADR-001](adr/001-storefront-architecture.md) D1 on 2026-11-23.

* **Core goal:** a buyer storefront for the backend's local market (backend ADR-047), on the web (`apps/buyer-web`) and inside Zalo (`apps/buyer-zalo-app`), from one Yarn monorepo (ADR-001 D2).
* **Repository state (verified 2026-11-22):** only a default `package.json` exists. No application source, workspaces, lint, tests, or build are set up. The directory is not a git repository yet.
* **Invariants:**
  - `.rules/backend-api/` is read-only backend documentation. The only writable location is `.rules/backend-api/input/`, and only for new request files (§3).
  - API contracts come from the backend. Do not build against an endpoint, field, or status value that the backend has not accepted (§3).
  - No secrets in client code, bundles, `VITE_*` values, or commits to a shared remote. App secret keys, OAuth client secrets, and payment credentials belong to the backend. The Zalo app secret is the backend's `ZALO_MINI_APP_SECRET_KEY`. A former dev copy was redacted, but it remains in local commit `1d175eb`: clean that history before any push to a shared remote, and rotate the key before production (ADR-001 D13, ADR-003 D8).
  - The backend owns cart contents, prices, and totals; the client never sends a price (ADR-001 D5).
  - Never display, store, or log a merchant's phone number (ADR-001 D9), and never log or persist a stall's Zalo user ID outside the query cache (ADR-003 D6). Never log or persist tokens or other personal data on the client beyond what an approved ADR allows.
  - Styling goes through `packages/styles` tokens with Sass `@use`; no Tailwind, UI component library, or CDN (ADR-001 D12).
* **Non-goals:** merchant and platform screens (`mnd-admin-webapp`), holding or moving money, server-side rendering, TypeScript, multi-stall carts (ADR-001 D1).
* **Success criteria:** the phase 1 buyer journey (choose a cluster → browse listings → open a stall → cart → checkout with VietQR or cash → see payment instructions) works on both platforms against accepted backend contracts, within the ADR-001 D14 budgets.

Change this section only through an ADR, and point each entry to it.

## 2. Authority Order

When sources disagree, the higher one wins:

1. The user's explicit decision in the current session.
2. Approved ADRs in `.rules/adr/`.
3. For API contracts, roles, and backend behavior: approved backend ADRs, SADs, and implemented backend tasks in `.rules/backend-api/`. A local ADR cannot change a backend contract; it can only request one (§3).
4. Living specs in `.rules/specs/`.
5. Plans in `.rules/plans/`.
6. Epics and task briefs in `.rules/tasks/`.
7. Source code and tests, as evidence of current behavior.
8. Files in `.rules/input/` and `.rules/backend-api/input/`. These are proposals, not authority, including the ones we write. A proposal's example schema, status values, or "already implemented" claims prove nothing.

## 3. Backend Documentation (Read-Only)

`.rules/backend-api/` is a symlink to `../../mnd-store-api/.rules/`. Anything written there goes straight into the backend repository.

| Path | Use it for |
|---|---|
| `backend-api/RULES.md` | The backend pipeline this file is adapted from. |
| `backend-api/adr/INDEX.md`, `QUICK-REFERENCE.md` | Accepted backend decisions; start here. |
| `backend-api/specs/` | Backend SADs and module contracts. |
| `backend-api/plans/`, `backend-api/tasks/` | Whether an endpoint is built or only planned. |
| `backend-api/input/` | Requests sent *to* the backend. **The only writable folder.** |

Rules:

1. Do not create, edit, rename, move, or delete anything under `.rules/backend-api/` except new files in `.rules/backend-api/input/`.
2. In `backend-api/input/`, add only new files written by this project. Do not edit files that others wrote, or our own files after the backend has started reviewing them. To change a request, write a new file that references the earlier one.
3. If the backend docs look wrong or do not match observed API behavior, write a request file. Do not fix them here, and do not copy them into this repository. Link to them by relative path.
4. Until the backend accepts and documents an endpoint, build behind a mock or adapter that is clearly marked provisional, and record the request as a blocker in the task brief.
5. The backend may delete a request file after recording its outcome in an ADR ([backend ADR-016](backend-api/adr/016-input-proposal-disposition.md)). If a request has disappeared, look for its outcome in `backend-api/adr/INDEX.md` before writing a new one.

**Request file:** `.rules/backend-api/input/MARKET-REQ-<YYYY-MM-DD>-<kebab-summary>.md`. It must make sense to a backend reader who has not seen this repository.

```markdown
# MARKET-REQ: <short title>

- **Type:** New endpoint | Change request | Clarification
- **Requested by:** mnd-market-application
- **Date:** <YYYY-MM-DD>
- **Priority:** Blocking | High | Normal
- **Related market task:** <E##-T## or none>
- **Related backend docs:** <relative paths to the ADRs and SADs this touches>

## Problem
What the storefront needs to do and why the current APIs do not support it.

## Current behavior
The existing endpoint or contract, with doc references, or "none".

## Requested change
Method and path, request parameters and body, response shape, status and error codes,
pagination, and the roles or permissions required.

## Example
A sample request and response.

## Constraints and open questions
Compatibility, security, performance, or data-ownership concerns, and anything the backend must decide.
```

## 4. Folder Contract

| Path | Holds | Lifecycle |
|---|---|---|
| `input/` | Unprocessed proposals (URD and SAD drafts). Not authority. | Removed only per §12 |
| `specs/` | Living specs (`02-N_SAD_<Area>.md` per app or shared package), processing summaries, quick references | Edit within task scope |
| `plans/` | One implementation plan per processed input, plus focused cross-cutting sub-plans | Living; progress comes from the epic, never from copied statuses |
| `tasks/README.md` | The single master roadmap: epic index, conflict decisions, dependencies, backend requests in flight | Living; create it with the first epic |
| `tasks/NN-<epic>.md` | Epic brief: goal, boundaries, the `E##-T##` task checklist, dated notes | Moves to `tasks/completed/` when every task is approved |
| `tasks/backlog/` | Staged task briefs (§13A) for the immediate phase | Moved to `active/` on activation |
| `tasks/active/` | The activated brief: at most one per engineer and branch | Moved to `completed/` after approval |
| `tasks/completed/` | Approved task briefs and archived epics | Write-once |
| `adr/NNN-<slug>.md` | One decision per file, numbered from `001` | Append-only; an approved ADR is immutable |
| `adr/INDEX.md`, `adr/QUICK-REFERENCE.md` | The lookup layer for ADRs: catalog, status, integration matrix, one-line boundaries | Create with the first ADR; update with every ADR |
| `backend-api/` | Backend documentation (symlink) | Read-only except new files in `input/` (§3) |

Epic briefs stay in the `tasks/` root, not in `backlog/`. `tasks/README.md` and the ADRs link to them by that path, and the epic is both the checklist of record and the archive unit. `backlog/` holds the task briefs cut from an epic.

Task and ADR numbers here are local to this repository. When citing a backend record, always prefix it: "backend ADR-047", "backend E07-T15".

## 5. Session Bootstrap

Read in this order, and stop as soon as the task is clear:

| Step | Read | Purpose |
|---|---|---|
| 1 | `.rules/RULES.md` (this file) | Rules, authority order, invariants |
| 2 | `.rules/tasks/README.md` | Roadmap position, epic dependencies, open backend requests |
| 3 | `.rules/tasks/active/<task>.md` or `.rules/tasks/NN-<epic>.md` | The selected task, its ledger, and the last checkpoint |
| 4 | `.rules/adr/INDEX.md`, then only the ADRs the task cites | Binding decisions |
| 5 | The cited `.rules/specs/` sections and backend contracts | Contracts the code must meet |
| 6 | The owning app or package code and the nearest test | Current behavior |

Do not read `.rules/input/`, processing summaries, or unrelated epics unless the task requires it.

Kick-off prompts (copy and fill in):

```text
# Resume a task
Read .rules/RULES.md and .rules/tasks/README.md.
Resume <E##-T##> from <.rules/tasks/active/... or epic path>.
Report the last verified checkpoint and blockers, then continue the next recorded step.

# Start a new task
Read .rules/RULES.md and .rules/tasks/README.md.
Activate <E##-T##> from <epic path> per RULES §8, emit the startup statement,
and wait for approval before implementing.

# Process an input proposal
Read .rules/RULES.md and .rules/adr/INDEX.md.
Evaluate .rules/input/<file> against the roadmap, existing ADRs, and the backend contracts;
follow RULES stages 1-4.

# Maintenance / question (no task)
Read .rules/RULES.md. Maintenance: <description>. Touch only <paths>.
```

**Startup statement.** Before implementation, state exactly these three points, without inventing status:

- **Charter anchor:** one sentence tying the deliverable to the storefront goal.
- **Roadmap position:** the epic, phase, and prerequisite status, or a maintenance task outside an epic.
- **Immediate action:** the task ID or maintenance label, the active step, and the first concrete operation.

Before editing, check the workspace (`git status` once the repository is under git). Preserve unrelated or uncommitted user changes. Do not read or print secrets.

## 6. Stage 1: Intake (`input/`)

Run the "Process an input proposal" kick-off prompt (§5).

1. Read the input file and `adr/INDEX.md`. Read only the specs and ADRs it touches.
2. Check every factual claim against the sources: this repository's actual code and tooling, and the backend's accepted contracts in `backend-api/` (endpoints, payloads, status values, authentication, roles). A claim that an endpoint exists or behaves a certain way is unverified until a backend ADR, SAD, or implemented task shows it.
3. Sort each proposal section into one of: **adopted**, **adopted with changes**, **deferred**, or **rejected**. Note the reason and any conflict with an invariant (§1), such as a secret in client code, a backend contract that does not exist, or a client-side rule that the backend must own.
4. List the backend changes the proposal needs. Each becomes a `MARKET-REQ` file in stage 2.
5. Write down the business-policy and product questions you cannot answer from the sources, then ask the user. Do not guess a policy.

**Exit:** the user has answered the open questions, or has chosen to defer or reject the proposal.

## 7. Stage 2: Decide and Specify (`adr/`, `specs/`)

1. **ADR:** create `adr/NNN-<slug>.md`, where `NNN` is the highest existing number plus one. Never reuse a gap. Use the status `PROPOSED`, numbered decisions (`D1`, `D2`, …), a deferred and rejected scope section, and the tasks the ADR authorizes. If it changes an earlier ADR, name the superseded record and section (§10).
2. **Spec:** update the owning `specs/02-N_SAD_<Area>.md`, or add the next number for a new app or shared package. Include the screens and user journeys, state and cache ownership, the backend endpoints used (linked to backend docs, not copied), error handling, platform differences (web versus Zalo), and performance budgets.
3. **Backend requests:** write one `MARKET-REQ` file per missing or changed backend contract (§3), and list them in the ADR.
4. **Processing summary:** create `specs/<NAME>_PROCESSING_SUMMARY.md` (§13C), which maps each proposal section to its disposition and its new location.
5. Add the ADR to `INDEX.md` and `QUICK-REFERENCE.md` with the status `PROPOSED` (§10).

**Exit:** the user approves the ADR, the spec changes, and the summary. Change each status to `APPROVED (YYYY-MM-DD)` and record the decisions the user made. A rejected proposal ends here: its ADR records the rejection, and it goes straight to §12.

## 8. Stages 3 to 5: Plan, Epic and Tasks, Activate

**Plan (`plans/`).**

1. Write `plans/<slug>-plan.md` from the §13B template: scope, the cited ADR and spec, the dependency graph and critical path, phases, the task IDs it allocates (`E##-T##`, reusing existing IDs where the work already exists), and per-phase entry and exit gates.
2. Work that the backend must do is a `MARKET-REQ`, never a task here. Show it in the dependency graph as an external prerequisite, and keep the dependent task blocked or behind a provisional mock until the backend accepts it.
3. The plan sets sequence and gates. The epic and its briefs hold the status of record. If a plan shows checkboxes, tick them only in the same change that ticks the epic.
4. A proposal that produces only one task may keep its plan as a "Plan" section of its processing summary. Say so in the summary.

**Epic and tasks (`tasks/`).**

1. Create `tasks/NN-<slug>.md` (the next epic number) or extend the owning epic: status, goal and ownership, reading list (spec, ADR, summary, plan), prerequisites and boundaries, the task checklist with one-line deliverables, and the verification gates.
2. Add the epic, its dependencies, and its open backend requests to `tasks/README.md`.
3. For the immediate phase only, create `tasks/backlog/E##-T##-<slug>.md` from §13A with the status `backlog`. Later tasks stay as checklist lines in the epic until their phase opens. Each brief cites the ADR decisions and spec sections it implements, by number.

**Activate (`tasks/active/`).**

1. Activate only the task the user selects. Never activate the next task on your own.
2. Confirm that the prerequisites are actually done: completed briefs, approved ledger evidence, or accepted backend contracts. Unchecked boxes, existing directories, and open `MARKET-REQ` files do not count.
3. Move the brief from `backlog/` to `active/` (`git mv` once under git). Set the status to `active`, record the branch, add a Session 1 ledger entry, and fix relative links in the brief, the epic, and the README.
4. Emit the startup statement (§5) and wait for approval before you edit code.

**Exit:** the user agrees to the phases and task IDs (usually together with the epic), and approves the startup statement for the activated task.

## 9. Stage 6: Implement

1. Read in the bootstrap order (§5).
2. State one falsifiable hypothesis, implement the smallest slice, and run the focused check right away. Repair that slice before expanding scope.
3. **Verification gates.** Use the gates the project defines once tooling exists (for example `npm run lint`, `npm test`, `npm run build` per app or workspace, and the Zalo Mini App build). Record the exact commands and results. A gate that does not exist yet, or could not run, is recorded as skipped, never as passed. UI work also needs a browser check at phone width, and a Zalo check when the change touches the Mini App.
4. Tick an acceptance criterion only when you have evidence for it.
5. **When the code contradicts the ADR, the spec, or a backend contract:** stop that slice, record the conflict in the ledger, and propose the change. A local conflict goes to §10. A backend conflict becomes a `MARKET-REQ`. Resume only after the user approves.
6. At each checkpoint, append a dated ledger entry (§13A) with commands and results, references consulted, changed files, blockers and decisions, and the next step.

When a task adds a convention that later tasks must follow (a shared package API, a styling rule, a state or caching pattern, an error-handling rule, a test helper), record it as an ADR or in the owning spec, and add a one-line pointer in this file only if it applies to every task.

Conventions that apply to every task:
- Every route, URL path, query parameter, and API request is named in English. Only buyer-facing text is in Vietnamese (user decision 2026-11-23; Storefront SAD §4).
- In an e2e spec, never `page.goto` or reload after sign-in: a full page load drops the in-memory session. Sign in again, or navigate in-app (E02-T40, host run 2026-12-04).
- Use `{ exact: true }` in a text locator when its label is a prefix of another visible label (`Tài khoản` also matches `Tài khoản của tôi`) (E12-T02, host run 2026-12-04).
- Status badge text uses `--color-primary-strong`, never `--color-primary` (axe color-contrast) (E12-T03, host run 2026-12-04).
- A new label that names an item (aria-label) keeps the item's visible text first, then the name (axe label-content-name-mismatch) (E12-T03, host run 2026-12-04).

## 10. Stage 7: Record Decisions (`adr/`) for Later Lookup

An ADR is how a later session finds out why the code is the way it is, without re-reading the input or the ledgers.

1. **When to write one:** a new or changed app or package boundary, dependency direction between apps and packages, state or caching strategy, authentication or session handling, a platform-specific behavior (web versus Zalo), a new framework or library, a styling or design-system rule, reliance on a backend contract, a policy default, or a departure from the roadmap. A purely local implementation choice belongs in the ledger.
2. **Editing rules:**
   - A `PROPOSED` ADR may be edited in place until it is approved.
   - An `APPROVED` ADR is immutable. Write a new ADR that names the superseded record and section and states the replacement. Leave the old body unchanged.
   - Mark the old entry in `INDEX.md` as "superseded in part by ADR-NNN" or "superseded by ADR-NNN".
   - Where an approved ADR's task IDs or links have drifted, add a correction note to `INDEX.md`. Do not edit the ADR.
3. **Make it findable.** Update all of these:
   - `INDEX.md`: catalog entry (file, scope, key decisions, implementation status), the backend contracts it relies on, and the "Last Updated" line.
   - `QUICK-REFERENCE.md`: a one-page row (What / How / Why), plus a line in "Current Input Boundary" when the ADR dispositions an input.
   - The specs it changes, the task briefs it authorizes or invalidates, and §1 of this file when it sets the charter.
4. When a task is done, change the "Implementation Status" in `INDEX.md` for the decisions it delivered.

**Exit:** a reader starting from `INDEX.md` reaches the current decision in one hop, and no live link points to a superseded rule without saying so.

## 11. Commits

Commit only when the user asks, or when an approved task's workflow says to: after closing a task, propose its commit and wait for the user's yes (§12 step 4). Use Conventional Commits: `type(scope): summary (E##-T##)`. Never push to a remote unless the user explicitly asks for that push.

## 12. Stage 8: Review and Close

1. **Task:** set the status to `ready for review`. Wait for explicit user approval, then set it to `approved`, move the brief to `tasks/completed/`, tick the epic checkbox, and fix the links. Passing tests do not count as approval.
2. **Epic:** when every task is approved, move the epic to `tasks/completed/` and update its link in `tasks/README.md`. Do not archive an epic with open or blocked tasks.
3. **Input removal:** remove `input/<file>` only when all of the following hold:
   - (a) its spec, ADR, and implementation plan (epic or plan with task IDs) exist and are approved. A rejection needs only its ADR.
   - (b) the processing summary records the mapping.
   - (c) the user confirms the removal.

   Commit the input before removing it, so `git show <commit>:.rules/input/<file>` still reads it, and record the removal in the summary's "Input file status". If the repository is not yet under git, keep the input until it is committed. Deferred proposals stay in `input/`.
4. **Commit the completed task.** Once the task is closed (step 1), propose one commit that holds the task's code and its closure records: the brief in `tasks/completed/` with the status `approved`, the ticked epic and plan lines, and the updated ADR, index, and spec statuses. Give the Conventional Commits message (§11) and ask the user. Commit only on a yes, check that the working tree is clean afterwards, and never push.
5. Reassess the roadmap: compare what you learned with downstream tasks and open backend requests. Propose changes; apply only routine in-scope corrections yourself.
6. **Offer the next step.** List the open tasks with their blocker status, then give the user two options:
   - **Continue here:** name the task to start next; activate it only when the user selects it (§8).
   - **Fresh session:** a ready-to-paste "Start a new task" (or "Resume a task") kick-off prompt from §5, filled in with the task ID, its brief or epic path, and anything the next session must know (open requests, uncommitted work, history that must be cleaned before a push).

   Recommend the fresh session when this one is long: for example, after two or more tasks, or once earlier context has been summarized.

## 13. Templates

### A. Task Brief

Location: `tasks/backlog/E##-T##-<slug>.md` or `tasks/active/E##-T##-<slug>.md`. Replace placeholders with verified values; do not leave template pointers as working links.

```markdown
# <E##-T##> <Task Title>

## Metadata
- **Owner:** <verified engineer or not assigned> and <agent name>
- **Branch:** <verified branch or none>
- **Parent Epic:** <tasks/NN-<epic>.md>; master index `tasks/README.md`
- **Specs & ADRs:** <spec sections and ADR decisions by number>
- **Backend Contracts:** <backend ADR/SAD paths, or open MARKET-REQ files>
- **Prerequisites:** <task IDs or contracts with verified status>
- **Status:** <backlog | active | blocked | ready for review | approved>

## Objective
<Exact deliverable, owning app or package, and explicit exclusions.>

## Acceptance Criteria
- [ ] <Observable behavior and its focused check>
- [ ] <Error, empty, offline, and access-denied states where applicable>
- [ ] <Platform coverage: web, Zalo Mini App, phone width>
- [ ] <Required lint, test, and build gates>
- [ ] <No secrets or unmasked personal data in code, bundles, logs, or storage>

## Implementation Steps
- [ ] <Read the cited contract and the nearest owning code and test>
- [ ] <State a local hypothesis and a discriminating check>
- [ ] <Implement the smallest slice and run focused validation>
- [ ] <Run the required gates and update contracts and progress>

## Session Notes & Progress Ledger
### YYYY-MM-DD (Session N)
- **Verified:** <exact commands, environment, and results; skipped or blocked gates>
- **References Consulted:** <specs, ADRs, backend docs, source and test evidence>
- **Changes:** <files and contracts>
- **Blockers/Decisions:** <issues, MARKET-REQ files, approvals needed>
- **Next:** <exact next operation or user review>
```

### B. Plan

Location: `plans/<slug>-plan.md`. Link it from the owning epic; it is not a competing roadmap.

```markdown
# Plan: <Initiative Name>

## 1. Scope & References
- **Owner:** <verified engineer or not assigned> and <agent name>
- **Parent Roadmap/Epic:** <tasks/README.md and epic paths>
- **Objective:** <macro deliverable>
- **Boundaries:** <owning apps and packages, exclusions, approved scope>
- **Specs:** <spec paths>
- **ADRs:** <approved records or none>
- **Backend Dependencies:** <accepted backend contracts and open MARKET-REQ files>

## 2. Dependency Graph & Critical Path
- <required contracts and task IDs, with entry criteria>
- <hard verification gates and allowed parallel work>

## 3. Work Breakdown Structure
### Current Phase: <Name>
- [ ] <task ID>: <deliverable and spec pointer>

## 4. Phase Verification Gates
- **Entry Criteria:** <verified prerequisites>
- **Exit Criteria:** <behavioral, regression, platform, and performance gates>

## 5. Decisions & Progress
- <dated evidence, blockers, approved adjustments, and next action>
```

### C. Processing Summary

```markdown
# <Name> Input Processing Summary

**Source:** `.rules/input/<file>` ("<proposal title>").
**Processed:** YYYY-MM-DD, per RULES §6–§8.
**Decision:** <user's choices and answers to open questions>
**Outputs:**
- [ADR-NNN](../adr/NNN-<slug>.md) (<status>);
- the [<Area> SAD](02-N_SAD_<Area>.md) (<status>);
- the [implementation plan](../plans/<slug>-plan.md) (<status>);
- [Epic NN](../tasks/NN-<slug>.md) (<status>), E##-T01..T##;
- backend requests: <MARKET-REQ files and their backend outcome, or none>.

**Input file status:** <kept in `.rules/input/` — waiting for …> | <removed YYYY-MM-DD after …; readable at `git show <commit>:.rules/input/<file>`>

## Mapping

| Proposal section | Disposition | Where |
|---|---|---|
| §n <topic> | **Adopted / Changed / Deferred / Rejected.** <reason> | ADR-NNN Dn; SAD §n; E##-T##; MARKET-REQ-… |

## Facts Checked Against the Sources (YYYY-MM-DD)

- <claim → what this repository or the backend docs actually show>
```

## 14. Pipeline Self-Check

Run this check before you end a processing or closing session:

- [ ] Each remaining `input/` file is either unprocessed or has a summary whose "Input file status" says why it stays.
- [ ] Each processing summary links its ADR, spec, plan, and epic, and each of those exists.
- [ ] Each ADR is in `INDEX.md` and `QUICK-REFERENCE.md` with its current status. Each superseded record is marked as superseded.
- [ ] Each epic is listed in `tasks/README.md`. Each backlog or active brief names a parent epic that exists and cites ADR decisions by number.
- [ ] Each `MARKET-REQ` we wrote is listed in a task brief or `tasks/README.md`, with its backend outcome once known.
- [ ] `tasks/active/` has at most one brief per engineer and branch, and every brief in it has the status `active` or `blocked`.
- [ ] No brief in `tasks/completed/` lacks the status `approved`. No epic is archived while any of its tasks is open.
- [ ] Nothing under `.rules/backend-api/` changed except new files in `backend-api/input/`.
- [ ] No secret appears in a changed file. Local Markdown links in the changed files resolve, and `git diff --check` passes once under git.
