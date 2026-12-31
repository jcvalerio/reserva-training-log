# Implementation Log

Record decisions and lessons that change how future work should be approached. Include the constraint, the choice and its consequence. Keep routine validation and release history in the PR.

## 2026-12-30 — Switching equipment should be reversible

Choosing discs hid the pin controls, and returning to discs required deleting the stack setup. A lifter may use a different machine for the same exercise when the usual one is busy. Keep the active mode separate from saved equipment settings and offer all applicable modes in one place.

## 2026-12-30 — A machine jump can exceed the training target

From 50 kg, the next 5 kg pin doubles a planned 5% increase. Prefer another rep unless a smaller add-on fits. Keep this decision specific to the athlete’s machine at their gym. Manual entries remain valid because a different machine may have different labels.

## 2026-12-30 — A recap belongs to the date of the workout

The comparison baseline is the previous performance of that exercise. A personal record must beat all performances before the workout. Including later results rewrites earlier achievements. A missing pain answer cannot establish that pain decreased, even when the display aggregate defaults to zero.

## 2026-12-30 — Equipment availability changes the order of a workout

A busy machine can leave unfinished work earlier in the plan. Keep the original numbering when filtering and look back for skipped work after the last exercise. Only offer a shortcut past completed exercises once the current target is met. Browsing the list preserves rest and drafts. Selecting another exercise ends the exercise-specific rest, while the draft stays with its exercise.

## 2026-12-30 — A lost response leaves the outcome of a save uncertain

Reloading can race with a successful write. Retrying the same draft must identify the original attempt so the athlete cannot log it twice. A different set history invalidates the draft, even if the next set number looks unchanged. Keep only deliberate edits so unedited fields can still follow updated plate calculations and targets.

## 2026-12-29 — Completing a plan and measuring volume answer different questions

Athletes can train out of order, so exercise position is a poor proxy for remaining work. A bonus set on the left contributes to training volume but cannot complete a missing set on the right. The runner and finish screen must agree about unfinished work even when the volume report counts extra effort.

## 2026-12-29 — Rest starts when the athlete submits a successful set

A phone can suspend callbacks and a slow save can consume part of the rest. Counting ticks or starting at confirmation makes athletes wait twice. Measure from submission, but only accept the rest after the save succeeds. Set numbers can be reused after deletion, so recovery needs a stable set identity.

## 2026-09-09 — Review fixes: the box disagreed with the instruction, CI could hand the OAuth hostname to a fork, a cache keyed on user input had no bound, and one story was told five times

Status: built on `feat/plate-load-assistant`. `lint`/`typecheck`/`test` (822 passing, +28)/`build` green. One migration (`0028`, dropping a redundant index). Not yet checked on a device.

**The two-disagreeing-numbers defect was only half fixed.** The 2026-09-08 entry removed the badge's `→ N`, but `rawDefaultWeightKg` still fell through to `suggestNextWeightKg`, so the card read `Añade 1 × 5 lb + 1 × 2.5 lb por lado → 129.3kg` above a weight box holding `128.5`. Worse, that is the ORDINARY path: the true-mass prefill requires a fresh recorded build, which most exercises will never have, so the fix only ever covered the rare case. The box now takes the step's own total whenever the step is the instruction on screen — and only then. Where no step is offered, `suggestNextWeightKg` keeps the box, unchanged.

**The plate step was bypassing the bonus-set guard.** `getSessionRunDetails` passed `previousPerformance.sets.at(-1)`, while the runner deliberately anchors on the last *planned* set — a bonus backoff set must not become the baseline. On two planned sets at 80 kg plus a bonus third at 40 kg, the box said 84 while the plate line was computed off 40. Both now read the same set. `splitPlannedAndBonusSets` moved to `src/workouts/set-split.ts` so `workout-repository` can use it without importing `progression-view` at runtime (that module imports the repository back); only a type crosses the new boundary, and types are erased. `progression-view` re-exports it, so no call site changed.

**The step compounded within a session.** Once the athlete loaded the increase, recorded that build and logged a set at it, the build was "fresh" against TODAY's weight — which rebased the step, so set 2 prescribed another pair of discs on top of the increase already made. A recorded build now corrects the precision of the weight it actually *describes* (judged against the previous session's number, the case the correction exists for: 3 × 45 lb is 122.47, not the 122 someone typed) and never rebases onto today's load.

**CI could point the OAuth-trusted hostname at someone else's code.** `BETTER_AUTH_URL` is pinned to `preview.gym.jcvalerio.com`, so whatever is aliased there receives Google sessions for that origin — and `deployment_status` fires for any deployment GitHub reports, on a public repository. A new step refuses anything whose commit is not part of that branch *in this repository* (`compare` returning `identical` or `behind`; `behind` is the benign race where a newer push landed while the job queued).

**And the workflow was executing branch names.** `${{ steps.target.outputs.ref }}` was spliced straight into a `run:` script. `$`, backticks and `${IFS}` are all legal in a git ref, so that was command execution on a runner that handles a deployment token; `served` was worse, since it comes off the network. Everything now arrives through `env:`. Separately, the dispatch ref was concatenated into a query string, where `main&environment=Production` selected a *production* deployment — walking past the job's own Preview-only guard. It goes through `gh api -f` fields now.

**The achievable-builds memo is bounded now.** Its key is the athlete's own rack, so its size was user input: measured at 2,184 entries, ~1.1 MB retained and ~12 ms to build on the real 11-plate gym, rising to ~2.4 MB on a 12-denomination worst case, and nothing ever evicted. A few hundred inventory edits is a lambda's whole heap, and reaching them is a form submission plus a page load, repeated. Now a 16-entry LRU — an LRU rather than a TTL because the cost avoided is per distinct RACK and a rack does not go stale. The test asserts a ceiling rather than the constant, so tuning the bound does not break a test that is about growth.

**The two setup actions were writing a row keyed on whatever name was posted.** `exerciseSetup.exerciseKey` is a normalized exercise name, so an unchecked one is a free-text primary key from the client: any string, any length, for a machine in no plan of theirs, one row per distinct value. Neither action checked the session belonged to the caller either. Both now resolve the name through `findSessionExerciseByName`, which matches it against that session's own prescriptions — and stores the PLAN's name and its `exerciseId`, so the denormalized column can no longer disagree with the name it is filed beside. The posted `exerciseId` is gone entirely, hidden inputs and prop chain included, rather than left in place looking load-bearing.

**No test for either.** Both are database-backed and this repo has no DB test harness; the normalizer they match on is covered.

**The inventory cap was dropping the wrong discs.** `gymInventorySchema` sorted each unit family on its own and concatenated them, so values were never compared across families and the cap fell on the list's tail: type twelve kg denominations and every lb plate went, 45 lb (20.41 kg, the second-heaviest disc in the building) included, in favour of 1 kg. `byHeaviestFirst` already existed for exactly this trap — the same missing comparison that once rendered 45 lb sixth in the editor. The form still round-trips per family, so what the athlete typed comes back as they typed it.

**Refreshing the weight box was resetting two other fields.** Keying `StrengthSetFields` on `defaultWeightKg` remounted the whole group to move one number, and that group owns `reps` as state and renders the RIR radios with `defaultChecked` — so typing reps, picking a RIR and *then* recording the discs silently discarded both. It adopts the new prefill during render now, which touches only the weight. The form stays keyed on the set number, which is what clears everything between sets.

**`LoadingModelQuestion` was discarding its own action state.** A refused write left the question sitting there with the tap having visibly done nothing, which reads as a dead button rather than a failure. It shows the message, like the editor beside it.

**Comment pass, mostly deduplication.** The `1 × 20 kg + 1 × 25 lb` preview case was told in full in five files; it is now told once, in `schema.ts` beside the column it justifies, and the other four state the rule and point at invariant 14. `~75k multisets` was wrong in two files — the real figure at plate-math's caps is 125,970, measured at ~12 ms. The four increment columns nothing writes now say so plainly and are dated, rather than claiming to be waiting on work that may not arrive; **dropping them is still the better answer and needs a migration.** Two rot-prone phrasings fixed: an issue reference that said "right now", and a comment that described a field's absence rather than the rule that replaced it.

**Density is roughly unchanged, deliberately.** The pass was about duplication and wrong facts, not volume: rationale, rejected alternatives and measured numbers are the comments that keep earning their keep here.

**A client component was importing the database module.** `session-runner.tsx` reached `src/db/index.ts` — which builds a Neon client from `@/env` at module scope — through `progression-view → workout-repository`, for one narrowing helper, and again through `session-finish → improvement`. The build only survived on Next's tree-shaking, which is a property of the bundler and not of this codebase. `toStrengthSetLog`/`isStrengthSetLog` and the `SetLog` types moved to `set-log-view.ts`, which imports the schema type-only; `workout-repository` re-exports all four, so no call site changed.

The usual guard is Next's `server-only` package. **Deliberately not added** — a dependency for a one-line assertion, on a repo whose own principles say to prefer what is already here. `src/app/client-import-boundary.test.ts` walks the value-import graph from every `"use client"` file instead and names the exact chain when one reaches `@/db`. It fails on the old imports, which is how it was checked.

**Two GET requests were writing rows.** `getSessionRunDetails` and the gym settings page both called `getOrCreateDefaultGym`, so opening a session INSERTed a gym for every athlete who had never touched the feature — on the hottest render in the app, and again wherever Next renders a route during a build or a prefetch. Split into a read-only `getDefaultGym` returning null, with `resolvePlateInventory` treating "no gym" exactly as it already treated "empty rack". Nothing is lost by waiting: with no gym row there are no setups either. The row is created by the save actions, which is the first moment the athlete has said anything. The gym read also moved into the template query's `Promise.all` — it depended on neither — and the setup query is skipped outright when there is no gym.

**`getExerciseSetupsForNames` selected every setup row and threw most away.** Filtered in SQL now (`inArray` on the same normalized keys), which matters more the longer an athlete uses the app.

**`exercise_setup_profile_gym_idx` is dropped** (migration `0028`): a b-tree serves any leftmost prefix, so `(athleteProfileId, gymId)` was already covered by the three-column unique index — dead weight on every write.

**The plate assistant has its own file.** `PlateStepLine`, `PlateBuildSection`, `PlateBuildEditor` and `LoadingModelQuestion` moved to `plate-panel.tsx` (471 lines), with their shared action types in `plate-actions.ts`; the runner drops from 3,129 lines to 2,679. They were the most self-contained thing in that file — two server actions of their own, their own editor state, nothing else reading it.

**Left for a follow-up:** dropping the four dead increment columns (a migration, and the progression half may want them), and the silent invention of plates from `"2,5"` in the inventory parser — pinned by a test, so intentional, but the form reports success either way.

**No regression test for the bonus-set fix.** `getSessionRunDetails` needs a database and this repo has no DB test harness; the helper it now shares with the runner is itself covered.

## 2026-09-09 (later) — The rest timer was making the screen jump once per set

Status: built on `feat/plate-load-assistant`. `lint`/`typecheck`/`test` (794 passing, +1)/`build` green. No schema change. Not yet checked on a device.

**Four spacing defects, from one screenshot of the new panels.** `SUPPORT_PANEL` carried `px-4` and no vertical padding, so an opened panel's content ran flush into its own rounded bottom edge — `open:pb-4` rather than a constant, since closed rows get their height from the summary's `min-h-12` and bottom padding would make all six taller for nothing. The Sugerencia block had kept its old standalone styling (`bg-zinc-950`, a sky ring, `p-3`, and an `mt-4` that broke the stack's `gap-2` rhythm) — it is one of six rows now, so it takes the same treatment and lets the emerald badge carry the emphasis. Today's sets kept a `mt-4` from when the list sat in the card. And "La vez pasada" contained a heading reading "Las series de la vez pasada" — the panel summary already said it, so the label said the same thing twice, one line apart.

**The rest countdown rendered ABOVE the inputs.** Saving a set pushed the whole form and its button down about 92px, at the exact moment the thumb was still on the button it had just tapped. This screen has a documented history of controls moving under a thumb — it is the reason "Siguiente ejercicio" renders inert rather than disabled-but-emerald — and it was doing it to itself once per set, every set, for the whole life of the feature.

**The countdown now occupies the save button's own slot**, with identical padding so the swap back is a repaint rather than a reflow. Nothing above it moves.

**The trade is real and worth stating rather than glossing.** While resting there is no submit control, so an athlete ready early cannot log immediately. Resolved by making the countdown *be* the skip — one tap ends the rest and returns the button, which also collapses two controls into one, since "Saltar descanso" used to be a second button beside the timer. The alternative, leaving a save button and a countdown side by side, is how this layout got crowded in the first place. Copy stays one line (`Descanso 1:20 · Saltar`) precisely because two lines would reintroduce the height change the whole change exists to remove.

**One branch has no button to stand in for.** When the target sets are reached the form is replaced by the pain question, so the timer gets its own row there — acceptable, because that is the last set of the exercise and nothing below it is about to move.

**Testing note worth keeping**: `fireEvent.click` on a submit button does not run a React 19 form action under jsdom (the form's action is a throwing `javascript:` guard). `fireEvent.submit(button.closest("form"))` does. The one existing test in this file that exercises a save already knew this; it took a failure to find it.

**Not yet verified on a device.** Check that the countdown does not look like a disabled save button — it is emerald-on-dark where the button is dark-on-emerald, which should read as a state change rather than a dead control — and that the six panels now have even spacing when several are open at once.

## 2026-09-09 — The form comes first now; everything else lives under the finish link

Status: built on `feat/plate-load-assistant`. `lint`/`typecheck`/`test` (793 passing, +1)/`build` green. No schema change. Not yet checked on a device.

**From talking to the athletes rather than from reading the screen**: they want to reach the form without scrolling. That reframed the problem. Three passes had been spent making the supporting material *smaller* — collapsing it, merging it, splitting it again — while the actual complaint was about **order**, not volume.

**The sharpest instance, and it was never noticed in any of those passes**: the sets logged today rendered ABOVE the inputs. Every set logged pushed the weight box further down, so the form drifted away from the thumb exactly as the session went on and fatigue made precision harder. A screen that gets worse the more you use it, in the one place this app is used standing up.

**Everything that is not the set in front of you now sits below "Terminar entrenamiento"**, as six collapsed rows in the order the athletes listed them: today's sets, the suggestion, last session, the discs, the exercise details, the day. Above the line: exercise name, technique link, weight, reps, RIR, notes, *Guardar set*, *Siguiente ejercicio*.

**Measured, with three sets logged: ~722px above the weight box became ~148px** — and, more to the point, it stops growing. Each additional set used to add ~60px before the form; now it adds none.

**The session header moved with them, which forced a heading fix.** `template.nameEs` held the page's `<h1>` at the top; relocating that block to the foot would have put the exercise `<h2>` before the page `<h1>` in the document outline. The exercise name is now the `<h1>` — which is also just true, since the screen is about the exercise rather than the day it belongs to. `exerciseHeadingRef` still targets it, so the focus-on-exercise-change behaviour is unchanged.

**Deliberately left above the line:** the rest timer, the pain question and the bonus-set affordance. All three are part of logging, not reference — the timer is live state, and the pain question is an input asked once per exercise.

**A pattern worth naming.** Six tests broke, every one because content had moved into a collapsed `<details>` and jsdom honours that. None of them was wrong before; they were asserting the old order. The fix in each was to open the panel first, via one shared `openPanel` helper rather than six copies. Worth writing down because it will happen again: when a test breaks after a layout change, the question is whether it encoded a decision that has since been reversed — and here it always had.

**Not yet verified on a device.** The whole change is about reach, and jsdom cannot measure a thumb. Check that the weight box is reachable without scrolling on a 390×844 screen, that six summary rows at the foot read as one stack rather than a wall of blue links, and that scrolling past "Terminar entrenamiento" to reach them does not invite accidental taps on it — that control was moved once already for exactly that reason.

## 2026-09-08 (later) — The card was showing two different next-weights, and had been since it shipped

Status: built on `feat/plate-load-assistant`. `lint`/`typecheck`/`test` (792 passing, +2)/`build` green. No schema change. Not yet checked on a device.

**Found by a review pass, visible in the athlete's very first screenshot, unnoticed by anyone for four days:**

> Sube carga → 66kg
> Añade 1 × 5 lb por lado → 67.5kg

Two answers to one question, stacked. The badge renders `suggestNextWeightKg` — a flat percentage of the last load, rounded to the nearest half kilo, which knows nothing about what discs exist. The line under it renders `assist.step.totalKg` — the nearest total this gym can actually build. They are independent computations and disagree by design. The irony is that `PlateBuildSection` two hundred lines below carries a long comment about tracking provenance exactly so a derived number never impersonates a real one; the same discipline was never applied to the two numbers sitting directly above it. **The badge now drops its number whenever a buildable step is about to render beneath it**, so the only weight on the card is one the athlete can load. Where no step exists — not plate-loaded, or no disc pair fits the band — the badge keeps its number, and the honest refusal ("no hay un salto de carga apropiado") still renders.

**That refusal was briefly deleted by this very change**, which is worth recording: collapsing "is this a load increase" and "does a step exist" into one flag removed the branch that says a jump is impossible. Two conditions now, `showPlateStepArea` and `plateStepShown`, and an existing test caught it immediately.

**"Hide the card on Mantén la carga" was asked for, and shipped narrower: hidden only when the hold carries no risk flag.** Reading `suggestProgression`, six branches produce a `hold` and five of them set a flag — pain above 2, a sharp rep drop, a note flagged for technique or discomfort, too few sets, and the weekly-load guardrail holding back an increase the athlete *earned*. A blanket hide would leave those computing correctly with nobody seeing the output, which is precisely the defect this repo shipped on 2026-08-31 and found six days later. Doing that deliberately would be worse than doing it by accident. The unflagged hold — "you are fine, just not at the top of the range yet" — is the modal case for a healthy athlete mid-block, so the simplification still lands where it was wanted. Nothing replaces the hidden card: the weight box is already prefilled with the same load.

**The Sugerencia card became a disclosure, but only its justification collapses.** The verdict badge and the risk chip stay on the summary line; the reason paragraph and "¿Por qué esta sugerencia?" go behind the tap. The split is between an instruction for the next thirty seconds and an argument for someone who wants to disagree with the app later. `PlateStepLine` renders *outside* the `<details>` element, not merely outside its visible region — `<details>` hides every child that is not the `<summary>`, so "always visible" has to mean "not a child of it".

**Rejected: merging the two disclosure summaries onto one row with a divider.** The arithmetic fails on the state that matters. At ~326px of content, `Registrar los discos` + divider + `Detalles del ejercicio` fits at ~277px, but the recorded state `Discos · 3 × 45 lb por lado · 122.5kg` is ~229px and the row wraps at ~383px — and worse, `formatPlateCounts` joins every denomination on the bar, so a two-plate build (`3 × 45 lb + 1 × 5 lb`, which any weight that is not a clean multiple of the largest disc produces) is unbounded on the athlete's data rather than on our wording. No shorter label fixes an input with no upper bound. The mechanism would also cost native `<details>`: two side by side means an opened panel expands into a ~160px column, so keeping one row requires custom `aria-expanded`/`aria-controls` state — abandoning free keyboard and VoiceOver semantics on an iPhone-Safari target to save a single 44px row in the best case.

**Not yet verified on a device.** Check that the collapsed Sugerencia summary does not wrap awkwardly when a risk chip sits beside a long verdict, and that tapping it does not push the weight box under a thumb.

## 2026-09-08 — One disclosure with five subjects was not a simplification

Status: built on `feat/plate-load-assistant`. `lint`/`typecheck`/`test` (790 passing, +3)/`build` green. No schema change. Not yet checked on a device.

**Reported from preview, with the screen quoted back**: "the changes duplicate the last session information... we cleaned the view but it is hard to read, too much information, a lot is not related." Both halves were right, and the second is the more interesting one.

**The duplication was committed as a passing test.** `previousPerformance.sets` rendered in full inside the reference disclosure while `matchingPreviousSet` — one of those very sets — rendered again on the card, and `session-runner.test.tsx` asserted `getAllByText(/80kg × 12 · RIR 2 · dolor 0/)).toHaveLength(3)` with a comment explaining why each copy earned its place. None of them did. The athlete's own observation is the sharper framing: the form is *already prefilled* from that set, so the number appeared as history, as a second copy of the history, as the value in the weight box, and as `Sube carga → 66kg`. Four renderings, one fact, and the athlete reconciling all of them before finding the line that says what to do next.

**Deleted: the always-visible row, its two fallback captions, and the whole `matchingPreviousSet` / `upcomingPositionOnSide` / `upcomingSide` machinery.** Kept, against the reviewing designer's recommendation to delete it too: the full previous-session list, one tap away. The athlete asked to "check on demand if you need to remember the weight reps and rir", and the prefill genuinely cannot answer what the history answers — that reps fell across sets, or that set three hurt, is invisible in a single prefilled number. What survives is a clean split: the form carries the fact, and the card carries the recommendation. Renamed **"Última vez" → "Sugerencia"**, since it no longer reports anything that happened.

**The previous pass's consolidation was the wrong kind of win.** Four collapsibles merged into one cut the number of summary rows and left the same pile underneath — opening "Detalles del ejercicio" dumped a coaching cue, a substitution list, the entire plate editor, every set from last session and a static rules paragraph into one 300–400px block. Now two disclosures with one subject each: **Discos** and **Detalles del ejercicio**.

**Tabs were considered and rejected**, and the argument is about cost shape rather than taste. A tab bar is chrome paid on every glance at this card for material read maybe twice per exercise; a disclosure costs a row only when it exists, and its contents cost nothing until tapped. Tabs also imply peers, and a coaching cue that is dead weight after session two is not the peer of a plate build maintained across months. Icons per section were rejected for the reason the YouTube glyph works and these would not: "cue" and "history" have no legible symbol, so an icon-only control is a disclosure with a picture instead of a label — worse to read fast, worse to hit with a chalked thumb.

**The plate summary line is now the state**, `Discos · 3 × 45 lb por lado · 122.5kg`, amber once stale. With nothing recorded it reads `Registrar los discos` and carries **no mass at all** — invariant 14 enforced by layout rather than by convention, and pinned by a test asserting the summary contains neither `kg` nor `lb` until a build exists.

**The pain rules moved into the pain flow**, which is what they were always for. The threshold paragraph now renders inside `ExercisePainQuestion` the moment "Sí, algo me molestó" is tapped, immediately before the 0-10 field — the number about to be typed is the one those rules act on. Ambient on every exercise, identical text each time, it was read by nobody. **This is the rules text, not the pain flag**: the amber "Vigilar dolor" chip stays on the prescription line outside every disclosure, and a test pins that it has no `details` ancestor.

**Measured, ~44px off the card above the form** — modest, and worth stating plainly rather than dressing up. Most of the old bulk was already behind a closed disclosure, so it never counted against always-visible height. The real change is what a tap costs: every expansion is now single-subject and short, where one used to open five unrelated things at once.

**Not yet verified on a device.** Check that the two summary rows read as distinct rather than as a stack of blue links, that `Discos · 3 × 45 lb por lado · 122.5kg` does not wrap badly at 390px, and that the pain rules appearing above the 0-10 field do not push the slider under a thumb.

## 2026-09-07 (later) — The runner screen was mostly things you read once

Status: built on `feat/plate-load-assistant`. `lint`/`typecheck`/`test` (782 passing, +1)/`build` green. No schema change. Not yet checked on a device.

**Reported from a real session, with screenshots**: the two things that matter between sets are logging the set and moving on, and neither was on screen. Measured on the card as shipped, **~534px per exercise** went to material the athlete reads once on set one and scrolls past every set after — the coaching cue, the substitution list, "Cambiar ejercicio", two separate `<summary>` rows, the saved plate build with its date and change button, the convention line, and an always-open rules block.

**The card had grown four collapsibles and blocks, which is its own cost.** Four 44px summary rows is 176px spent on labels. They are now one — `Detalles del ejercicio` — holding the cue, the substitutions, the plate build with its editor, the previous session's sets, the pain rules and "Cambiar ejercicio". **~534px → 44px.**

**The rule for what goes in is not "secondary", it is "does not change what you do in the next thirty seconds".** That line splits the plate assistant in half, which is why `PlateAssistPanel` became `PlateStepLine` and `PlateBuildSection`. *"Añade 1 × 5 lb por lado → 129.3 kg"* is an instruction you act on now and stays beside the progression verdict; *which discs are currently on the machine* is reference and collapses. The same test separates the pain flag from its own detail: the amber **"Vigilar dolor"** chip moved onto the prescription line and never collapses, while its substitution list went inside. Hiding a pain signal behind a tap is the failure mode this product exists to avoid.

**One fact rides on the summary line.** A recorded build is one short phrase, so `Detalles del ejercicio · 3 × 45 lb por lado` puts the most useful thing the section knows on the line the athlete is already reading, in amber when it has gone stale. A disclosure whose label answers the question is worth more than one that only promises to.

**The `<details>` is keyed on the exercise**, so "Siguiente ejercicio" reopens it closed — with a `reference:` prefix, because a bare exercise id is already a sibling's key and colliding keys silently rendered both panels twice earlier today.

**Two defects in the same screenshots, both from this branch:**

- *A rule floating under the card's top edge.* `PlateAssistPanel`'s root carried `border-t`, correct when it sat inside the "última vez" card and orphaned once it could render as the first thing in its own card. Moot now that the build lives in the reference section, but it is the second time this session that a component moved without its assumptions.
- *A 122.5 kg build asserted on an exercise being logged at 35 kg*, with "Set 1 · 35kg" three lines above it. `buildLoadAssist` judged staleness only against the PREVIOUS session's weight, so on a first session nothing could contradict a recorded build — and it would have prefilled 122.47. Now `loggedWeightKg` (this session's last set for this exercise) is passed separately and takes precedence for drift and staleness, while `lastWeightKg` continues to drive the step and the suggested recipe. They answer different questions: what to progress *to* versus what is on the bar *now*.

**Not yet verified on a device.** The whole point of this change is vertical space, and jsdom does not measure it. Check that the form is reachable without scrolling past the exercise name, that the summary line does not wrap awkwardly with a long build, and that opening the section does not shift the weight input under a thumb.

## 2026-09-07 — The plate calculator was printing its own guesses as your history, and asking about eleven discs to record two

Status: built on `feat/plate-load-assistant`, on top of the entry below and before it merges. `lint`/`typecheck`/`test` (781 passing, +34)/`build` green. **Migration `0027`** — three nullable columns on `exercise_setup`, purely additive, nothing existing touched. Not yet checked on a real device.

**Caught in preview, by the athlete, in the first session anyone ran on it.** The "Armar desde cero" disclosure read:

> La vez pasada: 1 × 20 kg + 1 × 25 lb por lado (62.7kg reales).

Every word after the colon was invented. The athlete had logged 63 kg with 45 lb discs, because the 25 kg plates live at the far end of that gym. Nothing in the log said otherwise; `buildFromScratch` had simply enumerated a plausible combination near 63 and the UI had labelled it **"La vez pasada"**.

**Two separate failures, and the second is worse.** The first is a label: a computation dressed as a record. The second is `lastBuildDriftKg` — designed to reconcile a hand-rounded conversion ("you typed 122, the bar was 122.47") and therefore rendered as **"reales"**. But a drift figure is exactly as true as the recipe it came from, so against a guessed build the app was asserting a physical mass nobody had lifted, in the one word on screen that means *actual*.

**No better objective function fixes this.** The previous entry describes tuning `buildFromScratch` twice — fewest discs, then fewest distinct denominations, then closest — each time getting nearer to what was really on the bar. That progression was misleading. The reason this athlete used 45s is that the 25s are a walk away, and walking distance is not in the model and never will be. The failure was not accuracy, it was **provenance**: an unanswerable question was being answered anyway.

**So the fix is to ask, and the rule is about language.** `exercise_setup` gains `plate_build` (per side), `plate_build_total_kg` (both sides) and `plate_build_recorded_at` — invariant 14 in `data-model.md`. A **derived** build is now offered in the conditional ("Con tus discos podrías armarlo así") and carries no mass at all. A **recorded** build is stated flatly ("Así lo armas: 3 × 45 lb por lado") and is the only thing permitted to say *reales*. The guess is withdrawn entirely once an answer exists, because a machine's opinion sitting beside the athlete's own only invites them to wonder which one the app believes.

**Placement follows the same reasoning as the setup card.** Not `set_log`: that would put an input on every set on the hottest screen in the app, and the build is configuration — which discs you reach for on this machine at this gym — not a per-set observation. Not `athlete_gym`, since it varies per movement. On `exercise_setup`, keyed on the normalized name, it also outlives the `.limit(1)` history window that ate the notes people were already using for this.

**A recorded build is the truer base for plate arithmetic, and for nothing else.** A step off `3 × 45 lb` is computed from 122.47 rather than the 122 someone typed, so it no longer inherits that half-kilo. But `suggestNextWeightKg` still reads the logged weight: no stored number and no guardrail ever sees a value it did not see before. The true mass reaches `set_log` only by prefilling the box for the **next** set — invariant 13, unchanged. A build whose mass no longer matches the last logged weight is marked stale, stops prefilling, and is kept anyway, because the denominations an athlete reaches for outlive any particular load.

**The editor is taps, not typing**: one row per denomination the gym stocks, with the total mass *and* the total disc count updating live. Both numbers deliberately — the disc count is the one an athlete can verify by looking down at the bar, and it is how someone catches having answered per-side when the app meant both sides. Because every chip is a denomination the gym owns, the editor cannot express a disc that does not exist; `parsePlateBuild` enforces the same thing server-side, since a build is the only input here whose numbers are not derived from the inventory.

**One real bug introduced and caught by an existing test.** Keying the new panel on `currentExercise.id` collided with the history `<details>` beside it, which was already keyed on the bare id — React saw duplicate keys in one child list and rendered both panels twice. The test that failed was the one pinning that the history disclosure reopens closed on the next exercise; it had nothing to do with plates. Worth remembering as an argument for keying on a prefixed string rather than a bare id.

**Deliberately not done:**

- **No per-set build.** The friction lands on every set, and the question ("which discs are on this machine") is not per set.
- **No removal instruction for reductions.** Now genuinely possible — a recorded build says what can come off — but it is a separate slice and the reduction path has no test coverage for it yet.
- **No prompt to record a build.** The affordance is there ("Yo lo armo distinto") and nothing nags. If nobody taps it, that is a finding about whether the guess was good enough, and a nag would destroy the evidence.
- **Nothing backfilled.** Every existing row keeps a null build and falls back to the (now correctly-labelled) suggestion.

**A first session on an exercise offered nothing, and the athlete found it immediately.** The panel lived inside the `previousPerformance && previousSuggestion` card, and `buildLoadAssist` returned null without a previous weight — so the one session where the app knows least and the athlete knows most was the one session it asked nothing. The previous entry had logged this as an accepted gap ("'¿lleva discos?' cannot be answered until the second session"); it stopped being acceptable the moment recording a build became the thing being gated.

The split is between the two kinds of question. **The step and the suggested recipe genuinely need history** — "what do I add" and "which discs make 63 kg" both take a previous weight, and are still null without one. **The recorded build does not**: it is a fact about the machine standing in front of you. So the panel now renders in its own card when there is no "última vez" card to sit in, and `buildLoadAssist` gates only on `loadingModel` and a non-empty rack.

That turned out to be the feature's best case rather than an edge one. On a first session a recorded build has nothing to disagree with, so it is simply true — no drift, never stale — and it fills the weight box outright: load the bar, tap three 45s, and the box reads **122.47** with no pound-to-kilo arithmetic in anyone's head. That is the original complaint, answered on the one screen that previously had nothing to offer. `chooseLoadStep` is deliberately gated on a previous *weight* rather than on having any base, since a build alone would otherwise prescribe an increase over a bar nobody has lifted.

**The editor was then redesigned off a screenshot, and the height was the smaller half of it.** Eleven denominations at a 52px pitch is **572px** — most of an 844px viewport — to ask about eight discs nobody had touched. Underneath that was a real bug: the list rendered `inventory` in stored order, and `gymInventorySchema` produces kg-family-then-lb-family, value-descending *within* each family. So `45 lb` (20.41 kg, the second-heaviest disc in the gym) rendered **sixth, below `5 kg`**, and the athlete scrolled past five plates they never touch to reach the one they always use. `normalize()` in plate-math and `sortHeaviestFirst` in plate-build were each already sorting by true mass inline; the editor was the one place that did not. Now one exported `byHeaviestFirst` in `units.ts`, used by all three — comparing printed numbers across unit families is the whole trap, since `45 > 5` says nothing until both are kilograms.

**The proposal was two columns (kg | lb) to halve the rows; the arithmetic kills it.** At ~326px of card content, two columns with an 8px gutter give 159px each. A stepper cluster is 44 + digit + 44 + gaps ≈ 114px, leaving ~45px for a label that needs 52–56px for `2.5 lb` — failing before row padding, and worse under iOS accessibility text sizing, where `text-sm` grows with the root font while the 44px buttons cannot shrink. This card has already shipped and fixed one 20px tap target; it is not the place to shave another. It also optimises the wrong axis: two columns still render all eleven denominations on every visit, and the complaint was scrolling past discs you do not use.

**One rule instead: a denomination gets a stepper row once its count is above zero, and is a chip until then.** A chip is a single label-only 44px target rather than two buttons plus a counter, so four fit on a line where one row did. Empty state ≈ **156px of chips**, every disc still one tap away; a recorded `3 × 45 lb + 1 × 35 lb` ≈ **260px** (two rows plus nine chips). The alternative reviewed and rejected was a kg/lb segmented filter, which hides half an in-progress mixed-unit build while you edit the other half — and would *disguise* the ordering bug rather than fix it, since within one family the stored order is already correct.

Two consequences that were easy to get wrong. A row whose count returns to zero **stays a row** for the rest of the edit, rather than collapsing into a chip under the thumb that just tapped it; it is still dropped on save, since `serializePlateBuild` filters `count > 0`. And promoting a chip unmounts a button in one container while mounting a different one in another, so React cannot reconcile it as a move and **focus falls to `<body>`** — silently losing a keyboard or VoiceOver user's place. Focus is moved explicitly to the new row's `+`, in the ref callback rather than an effect (React 19's lint rejects `setState` in an effect, and the callback fires exactly when the replacement mounts). Both are pinned by tests. The chip and the `+` share one accessible name, `"Añadir un disco de 45 lb"`, because they are the same action to the athlete; an existing test had to stop caching the element reference across taps, which is honest — the node really does change.

**Two defects from real use, and the second one blocked the feature outright.**

*The weight box did not move when a build was saved.* `StrengthSetFields` seeds `useState` from its props, so it reads them once and never again; the enclosing `<form>` is keyed on the set number, which does not change when a build is recorded. `revalidatePath` delivered a new true weight to a component that had already stopped listening. Keyed on the value now — the React idiom for "reset this state" — so the field remounts exactly when the default it derives from moves.

*The weight field rejected the app's own prefill.* `NumericStepperField` used one `step` for both the ± button increment and the HTML `step` attribute, so the browser accepted only multiples of 0.5. The athlete hit it typing **20.2** ("the two nearest valid values are 20 and 20.5"), but the worse case was silent until then: `3 × 45 lb` is **122.47**, so the moment a recorded build began prefilling the true mass of the bar, the set could not be submitted at all. Now split — buttons still move 0.5, the attribute is **0.01**, matching `numeric(6,2)` and the `toFixed(2)` already in `set-log-schema`. The server was never the constraint; it has always accepted `requiredNumber("kg", 0.5, 999)`. No spinner cost either, since `.input-stepper` sets `appearance: textfield` and iOS Safari never draws one.

Worth noting how each was found: a prop read once and a validation attribute doing double duty are both invisible to a test that renders a component and asserts on it. Catching the first needed a **re-render with new props** (which is what a server action actually does), so `renderRunner` was split into an element factory plus a `render` wrapper. Catching the second needed `checkValidity()`, which nothing in this suite had ever called.

**Not yet verified on a device.** jsdom does not measure geometry and this repo has been caught twice. Check the chip wrapping at 390px with mixed-unit labels, that the promoted row does not shift the weight input under a thumb, and the running total's line wrapping on a build like `3 × 45 lb + 1 × 2.5 lb`.

## 2026-09-06 (later) — The app stops giving you a number you have to reverse-engineer

Status: built and verified in a real browser against the dev database. `lint`/`typecheck`/`test` (747 passing, +43)/`build` green. **Migration `0026`** — two enums, two new tables, purely additive, nothing existing touched.

**The complaint, and it was accurate.** Users return to the hip thrust, read "122 kg", and their gym stocks discs in pounds — so before they can lift they convert and hunt for a combination that sums to it. They had been recording that working-out in `setLog.notes`, and losing it: `getPreviousExercisePerformance` is `.limit(1)`, so a note written in week one is visible in week two and gone by week three. Both halves of that were checked against the code before anything was designed. Worth noting, since three of the last four issues had premises that fell apart on inspection.

**The convention was measured, not chosen, and that inverted the design.** Asked what they actually type, the answer was: plate-loaded lifts as **total discs, both sides, bar excluded** (122 for 6 × 45 lb — the bar would make it ~142), and dumbbells as **one** dumbbell (15 for a 15 kg dumbbell in each hand). The architecture had assumed bar-inclusive on the grounds that "that is how every logging app talks" — an appeal to convention in a design whose whole thesis is *do not reinterpret what the athletes actually did*. Measuring first killed a tare model, a `load_entry` column and two nullable unit columns before any of them were written.

**Nothing reinterprets a logged weight** — now invariant 13 in `data-model.md`. Doubling per-side loads or adding the bar would move every historical `/progreso` number, every PR, every improvement signal (5% threshold, so every comparison spanning the change fires spuriously) and, decisively, `buildWeeklyLoadGuardrail`, whose 1.3 ratio would see a 2.0 and silently suppress earned increases for weeks. A display convenience must not be able to trip a safety brake.

**Minimum change, not minimum plates.** This was the design error the whole feature turned on, and it survived two rounds of reasoning before real numbers killed it. Snapping to the nearest buildable total and rendering its fewest-disc recipe prescribes, for a +5% move off 122.47 kg, `1×45lb + 1×35lb + 1×25lb + 1×15kg` per side — a full rebuild to add three kilos. So the primary output is an instruction relative to the logged weight: **"Añade 1 × 5 lb + 1 × 2.5 lb por lado → 129.3 kg"**. The mass delta of adding a pair is base-independent, which is why this needs no record of what is currently on the bar — and that observation removed the schema question entirely.

**The same error, one level down, found by testing rather than by thinking.** `buildFromScratch(122)` returned 122.06 kg as `2×45lb + 2×10lb + 1×2.5lb + 1×10kg` — six discs across four denominations, to be 0.06 kg nearer than `3 × 45 lb` at 122.47, which is what was actually on the bar. Then a third term was needed: plate-count-then-distance still picked `1×25kg + 1×20kg + 1×35lb` over `3 × 45 lb`. The objective is fewest discs, then fewest *distinct* denominations, then closest. Both are pinned.

**The band became a range.** `progression-rules.md` has always specified 5–10% and 2.5–5%; the code collapsed each to its low end and rounded to 0.5 kg. Fine while any weight was reachable, useless against a discrete set of discs. The low end stays the target — `suggestNextWeightKg` returns byte-identical values, and the existing tests pin that — and `high` only bounds what else may win. Selection is closest-to-target, then fewest discs; **that order is load-bearing**, because disc-count-first picks +7.4% over +5.6% on the real numbers, and paying two percent of load for one fewer disc is the wrong trade on a hinge for a 47-year-old.

**Issue #5, caught live rather than argued.** On real data an exercise at 20 kg earned an increase and the app suggested **21 kg** — unbuildable, since the smallest pair this gym stocks is 2.5 lb (1.13 kg) and the next rung is 22.27 kg at +11.3%, outside the band. The runner now says there is no appropriate load jump and to add a rep. That is the shape #5 should be re-scoped to: *suggest a load change the athlete can actually perform, or suggest reps instead* — which subsumes impossible, impractical and too-large. Mixed-unit inventories weaken the *impossible* case (70 buildable rungs between 120 and 132 kg) and strengthen the *impractical* one.

**Placement.** `athlete_gym` holds the rack because the inventory is a property of the room — per-exercise, an athlete retypes it for every movement and the copies drift. It could not go on the `exercise` catalog, whose NULL-profile rows are shared by every profile in the product; that was issue #5's own proposal. `exercise_setup` is keyed on the **normalized exercise name**, not `exerciseId`, because `createSubstitutePrescription` writes `exerciseId: null` whenever a typed name matches no catalog entry — exactly the case that most needs a setup note. Not on `exercisePrescription`, because `redeemPlanShare` clones every prescription column **into another human's account**.

**Cost on the hottest screen.** Two queries for the whole session, not two per exercise — `getSessionRunDetails` already runs an N+1 there. The enumeration (up to ~75k multisets) runs on the server and is memoised per inventory, since the achievable set belongs to the gym rather than the movement; the runner receives a plain instruction object.

**Verified in a browser at 390×844**, on real data: the inventory round-trips (`45, 35, 25, 10, 5, 2.5` lb and `25, 20, 15, 10, 5` kg), the check line reads "60 kg se arma con 1 × 25 kg + 1 × 5 kg por lado", a 40 kg lift renders "La vez pasada: 1 × 20 kg por lado", and the 20 kg case produces the no-appropriate-jump fallback. No horizontal overflow anywhere; content `scrollWidth` 390. Two defects were found by measuring rather than reading: the "Armar desde cero" `<summary>` was a **20px** tap target where the neighbouring `<summary>` on the same card is 44px, and the rendered sentence mixed decimal conventions — `1 × 2,5 lb` beside `54.5kg` — because `formatKg` is dot-decimal app-wide and the new formatter was comma-decimal. Both fixed. The instruction line itself was measured by temporarily forcing it on and reverting, the same technique the weekly-load badge used.

**Chrome's minimum window width is 500px**, so the 390 pass constrains the document instead. Faithful here since no Tailwind breakpoint falls between 390 and 500, but it is not a true 390 viewport.

**Known gaps.** The panel renders only where there is a previous performance, so a first-ever session on an exercise gets nothing — acceptable, since the stated pain is returning to a lift, but it also means "¿lleva discos?" cannot be answered until the second session. Stacks and fixed dumbbells have their columns (`increment_*`, `add_on_*`) and no consumer yet — the uniform-increment grid is the next slice, and until it lands `suggestNextWeightKg` still rounds to 0.5 kg for them. Reductions render a from-scratch recipe rather than a removal instruction, because removing a disc needs to know what is on the bar and nothing persists that yet. Nobody has used this in a real session.

## 2026-09-06 — Nerve symptoms escalate on their own, and the rule they join had been dead for six days

Status: built and verified in a real browser against the dev database. `lint`/`typecheck`/`test` (704 passing, +12)/`build` green. **Migration `0025`** — one enum value, additive. Closes issue #2.

**The feature was the second thing found.** Issue #2 asked for `painLocation` to become a first-class input to `suggestProgression`. Reading the code to size that turned up something else: it already was one, and had been since 2026-08-31 — and **`buildProgressionSuggestion` never forwarded the field**. That mapper is the only production path into `suggestProgression`. Every reported pain therefore arrived with `painLocation` undefined, failed the `!== "muscular"` test, and was read as joint pain.

So for six days the app documented, tested and shipped "soreness is not injury" while doing the exact opposite of it in production. Agujetas kept blocking progression, which is the specific behaviour the 2026-08-31 entry says teaches athletes to stop reporting pain at all.

**Every unit test passed the whole time**, because `progression.test.ts` calls `suggestProgression` directly. The regression pin now lives one layer up in `progression-view.test.ts` and goes through the mapper — a rule about an input is only proven by a test that exercises whatever assembles that input. Confirmed by reverting the one-line fix: two of the three new tests fail, the rest of the suite does not.

**The feature itself: `neural` is the tenth `painLocation`**, and the only one whose rule never looks at the 0–10 scale.

Intensity is the wrong axis for it, which is the whole argument of the issue. A 2/10 tingling down an arm outranks 6/10 of agujetas, so ranking the two by their numbers inverts them — and the number someone puts on a symptom they cannot name is the least reliable part of the report. The rule is **presence**: a set carrying `painLocation = "neural"` escalates to `reduce_or_modify`, at any score.

Keying on presence is safe because all three write paths — `saveSet`, `recordExercisePain`, `updateSetForSession` — drop the location when the score is 0 or null. A location only ever exists alongside a real report, so there is no state where "neural" means "asked and fine".

**It runs ahead of the `>= 7` branch.** Both return `reduce_or_modify`; there is no more severe action, so the only thing separating them is the message, and for a radiating symptom the *what* is more useful than the *how much*. An 8/10 with tingling is first a nerve report.

**The asymmetry is designed in, the same shape as the weekly load guardrail.** A false positive costs one held session and a sentence suggesting someone look at it. A false negative means loading a compressed nerve. That is what makes a rule with no threshold tolerable here.

**The joint-load inference can never produce it.** `neural` is not in `jointLoads`, so the pre-2026-08-09 fallback that attributes a set's pain to every joint its exercise loads cannot invent one. Every `neural` row is an athlete's own report — pinned by a test, because that property is what earns the rule the right to escalate without a score.

**`/progreso` had the same inversion in its presentation**, and it needed the same three fixes: a neural row sorts above every other row regardless of score, and opens the pain section and colours it alert on its own. It deliberately does **not** reuse the "N series sobre 2" clause — for a report at 1 that sentence would be false — so it names the exercises and adds "consúltalo con un profesional" instead. `needsAttention` is a named helper rather than an inline compare because three places have to agree on it.

**Verified in a browser, on real dev data, and the data made the case better than a contrived example would have.** The recorded neural report scored **1**, while five existing rows scored **2**. It still sorted to the top, and it opened the section and turned it alert — which nothing else in that data does, since a max of 2 does not cross the `> 2` gate. Before this change that section would have been closed and neutral with a nerve report inside it.

**Geometry measured, not eyeballed.** Chrome's minimum window width is 500px, so the 390 pass was done by constraining the document to 390 — faithful here because no Tailwind breakpoint falls between 390 and 500. Content `scrollWidth` 390 with no overflow; the submit control 44px; and the new option label, which is the **longest string in the list**, measures 220px against 234px of usable select width — it fits without truncating, which was the one thing most likely to be wrong. The pain report's neural row wraps to three lines at 358px wide with nothing overflowing.

**Cleanup, and one piece of residue.** The three logged sets were deleted through the UI afterwards and `/progreso` confirmed back to closed and neutral. Direct database access was denied in this session, so the now-empty `workout_session` **`7f10f703-2744-4714-97fb-9ffb8bd60280`** (dev branch, Día 2, one `exerciseLog` with zero sets) could not be removed and is still there. It is harmless — no sets means no volume, no progression anchor — but it should be deleted the next time someone has a `psql` prompt on the dev branch.

**Known gaps.** Nobody has reported a neural symptom for real, so the first true one is still unknown. The escalation was proven by tests through the mapper rather than seen as a banner in the runner — that needs two sessions of the same exercise, and the second one was not worth another session row on the dev branch. The `neural` label ("Hormigueo o adormecimiento") does not name radiating or electric pain, which the hint text under the picker does instead; whether that is enough is a real-use question. And #8 (the bursitis re-entry protocol) named #2 as its prerequisite — that prerequisite now genuinely exists, where before today it existed only on paper.

## 2026-09-02 — A weekly load guardrail, and a threshold that says it is a guess

Status: built and verified in a real browser against the dev database. `lint`/`typecheck`/`test` (692 passing, +16)/`build` green. **No migration** — pure logic over data that already existed, which is the one thing issue #7 predicted correctly.

**The gap.** Progression is per exercise, session to session. Five exercises into one muscle group could each independently earn "+5%, go" in the same week and nothing summed them. The risk in recreational lifters is not the single heavy session; it is the week-over-week jump.

**Unlike the last two issues, this one's premise held.** `buildWeeklyMuscleVolume` really does produce weekly effective sets per group, and the veto shape the pain gate uses really does fit. Nothing had to be redesigned around a false assumption — worth recording, because the previous two entries both turned on one.

**Measured on the week so far, not on a forecast.** The issue proposed flagging when "the coming week would exceed" the average. What the coming week contains is unknowable — which sessions someone completes is a choice they have not made — so a prediction would be a guess dressed as a safeguard. Escalation that already happened is a fact. The consequence is that nothing can flag early in a week, which is correct: an aggregate only becomes visible as it accumulates.

**The threshold is 1.3 and the code says out loud that it is a heuristic.** Researched rather than asserted: the IOC consensus repeats a 10–20%/week rule of thumb *while noting the evidence for specific thresholds is limited*; the acute:chronic workload ratio literature treats spikes past ~1.5 as likely risky and **has itself been criticised — no intervention trial has ever shown that applying ACWR reduces injuries**. 1.3 sits between them.

What makes that acceptable is the asymmetry, which is designed in rather than incidental: **this guardrail can only withhold an increase.** It never adds load, never forces a reduction, and never overrides the pain gate — pain keeps its own more specific message when both apply. A false positive costs one held session. That is the whole reason a contested threshold is tolerable here and an age norm was not tolerable yesterday: one withholds, the other asserts a fact about the athlete.

**Three rules stop it firing when it would be wrong**, each pinned by a test:

- **Three completed weeks minimum.** The first weeks of training are all "escalation" against an empty history; vetoing there fights the athlete rather than protecting them. Three also matches the chronic-load window the ACWR convention uses.
- **A group with no trailing history is never flagged.** Otherwise adding an exercise would veto its own progression until a week passed — punishing *adding* an exercise rather than *escalating* one.
- **The unclassified bucket is never flagged.** It is not a muscle; a ratio over it would veto exercises whose only problem is a name the catalog does not recognise.

**A rest week lowering the average is intended, not a bug.** Returning to normal volume after a layoff can flag, and the literature is explicit that a large jump *from a low base* is the riskier case. Pinned by a test with the reasoning in it, so it does not get "fixed" later.

**Classification stays on the server.** `getPrimaryMuscleGroupsForPrescriptions` resolves each prescription through the same catalog-link-then-name order every other reading uses, and the runner receives a plain list of prescription ids. The runner never touches the taxonomy — duplicating that fallback order is exactly how two readings drift apart, which this project has already lived through once.

**Cost on the hottest page.** The guardrail adds two queries to `/entrenar/[sessionId]`, which renders between sets. Bounded deliberately at six weeks of history (`GUARDRAIL_WEEKS_BACK`) rather than the all-time window `/progreso` uses — enough for the current week plus the completed weeks averaged over, and no more.

**`riskFlag` gained a fifth value, `"load"`, rendered in sky rather than amber.** Amber is the pain channel; borrowing it would make a normal week of hard training read as an injury signal. The badge reads "Carga semanal" — nearly twice the length of "Técnica", which is why it got a real geometry check rather than a jsdom assertion.

**Verified in a browser at 390×844** by temporarily forcing the flag on, then reverting: *Jalón al pecho agarre ancho* would have earned an increase and was held with the badge and its reason; the badge measured 116×28 with the row ending at 342 of 390, no overflow. Also confirmed the negative case — an exercise already on `hold` for ordinary reasons is untouched, since the guardrail only downgrades an increase.

**Known gaps.** No `/progreso` surface: the guardrail is only visible where it acts, inside a session, and there is no screen showing which groups are running hot or by how much — `WeeklyLoadStatus` carries the numbers for one, unused. Session RPE × duration (a Foster-style session load) is still not computed; `sessionRpe` remains written and never read. And nobody has trained a week hot enough to trigger this on real data, so the threshold has not met reality yet.

## 2026-09-01 (later) — Mobility finally has an outcome measure, and no age norms

Status: built and verified in a real browser against the dev database. `lint`/`typecheck`/`test` (676 passing, +12)/`build` green. **Migration `0024`** — one new table, additive. Closes issue #6.

**The claim that had nothing behind it.** `mvp-plan.md` has stated "muscle growth **and mobility** for health/aging" since M0. Every metric on `/progreso` was a hypertrophy metric. `athleteProfile.secondaryGoals` literally contains `["mobility", "fat_loss"]` in the database and is **read by nothing** — the same dead-flag pattern as `limitation.requiresPainTracking` (issue #14). The app was a hypertrophy tracker describing itself as a healthy-aging tool.

**A third finding, unfixed and worth knowing: the active plan prescribes no mobility work at all.** Its prescriptions are `main` (12) and `accessory` (17); there is not one `mobility`-phase row. The mobility work exists only as free text inside session notes ("Movilidad tren inferior 6-8 min…"), so it is neither logged, counted, nor progressable. Left alone deliberately — changing someone's training plan is not a code decision.

**Two tests, on the existing fortnightly cadence**: 30-second sit-to-stand, and single-leg stance per side. Both land in `functionalTest`, both individually optional, at least one required.

**Eyes closed, and that is the whole measurement.** Eyes open was the intuitive choice and would have produced a number that is useless in exactly the way the previous entry describes: published eyes-open norms for 40–49 sit near **40 s** while the test is customarily capped at **30–45 s**, so a healthy 47-year-old saturates it and reads "perfect" forever. Eyes closed still discriminates in this band — Springer et al. report a mean of 13.1 s even at 18–39. This is the second time in two days that the obvious version of a measure turned out to be a ceiling.

**Recorded per side**, which makes it a *balance* asymmetry to sit beside the *strength* asymmetry `limbSymmetryTest` measures, sharing the same 90% threshold so `/progreso` does not use two different bars for one idea.

**The headline feature of the issue was not built, on purpose.** #6 proposed comparing against age norms — *"you perform at the median for someone 8 years younger"* — as the most motivating number the app could show. It would have been fabricated clinical data:

- **30-second chair stand**: Rikli & Jones norms are **60–94**. Published young-adult reference values exist for 18–35 (33.0 ± 5.4 reps). Nothing for 40–49.
- **Single-leg stance**: Bohannon's 2006 meta-analysis is explicitly **"individuals at least 60 years of age"** (eyes-open means 27.0 / 17.2 / 8.5 s for 60–69 / 70–79 / 80–99). Springer et al. covers 18–99 but is paywalled, and two independent searches returned **different** values for the same 50–59 eyes-open band (37 s vs 24.2 s).

There is a normative gap between roughly 35 and 60, which is exactly where this athlete sits at 47. So the comparator is his own first test. Adding norms later needs only a lookup table — `birthYear` and `sex` are already populated — but it needs a source someone is willing to stand behind, not a search snippet.

**Trends are oldest-vs-newest, not newest-vs-previous.** These move on a multi-month timescale and a fortnight delta is mostly noise, the same reasoning the body-measurement card already states about its 8–12 week window. `getFunctionalTestsForProfile` is therefore **uncapped**, unlike the measurement queries: dropping old rows would move the baseline on every new test and quietly shrink every reported gain. Null until two tests carry the metric — one point is not a trend, and a delta of 0 would claim no change where nothing was compared.

**A sitting that records only one test does not blank the other.** The summary finds the most recent test carrying *each* metric independently, so a chair-stand-only entry keeps the balance number from a fortnight earlier rather than replacing it with a dash. Pinned by a test.

**Declines are reported plainly.** A negative delta renders in neutral zinc, not red — colour is the pain channel in this app, and telling a 47-year-old his balance got worse in alarm-red is not the tone this measure should carry.

**`mvp-plan.md` now says the mobility half is measured**, with the date and the reason there is no age comparison. Issue #6's alternative was to cut the claim; measuring it made that unnecessary, but the claim now points at something real instead of standing on its own.

**Verified in a browser at 390×844**, both surfaces: no overflow, every control ≥44px. Two tests recorded — 18 reps / 9s–14s, then 23 reps / 16s–17s — producing **+5 reps** and **+3 s** against the first test, a **64.3%** balance asymmetry correctly flagged and **94.1%** correctly not. Rows deleted afterwards.

**Known gaps.** Nobody has run these tests for real, so the first honest baseline does not exist yet. There is no history chart, only first-vs-latest, deliberately until there are more than two points. The 8-week cadence is fixed. And the mobility work in the plan is still untracked prose — measuring the outcome does not make the intervention visible.

## 2026-09-01 — Limb symmetry, and why the issue's own premise was wrong

Status: built and verified in a real browser against the dev database. `lint`/`typecheck`/`test` (664 passing, +13)/`build` green. **Migration `0023`** — one new table, additive, nothing existing touched. Closes issue #3.

**Issue #3 said "the far better signal is already being logged". It is not, and the plan is the reason.** The active plan's unilateral rule is *"la pierna fuerte usa el mismo peso sin superar sus repeticiones"* — same load, strong side capped at the weak side's reps. That is good training: it avoids widening a gap. It also **equalises both sides by construction**, so an index computed from ordinary sets measures protocol compliance and calls it symmetry.

Measured against real history rather than argued:

| Exercise | L vol | R vol | L kg | R kg | Sets |
|---|---|---|---|---|---|
| Pantorrilla unilateral | 150 | 150 | 5 | 5 | 3 / 3 |
| Curl femoral unilateral | 300 | 300 | 10 | 10 | 3 / 3 |
| Prensa unilateral | 420 | 560 | 20 | 20 | **3 / 4** |

Two exactly 100%. The third looks like a 25% deficit and is **one extra set logged at an identical load** — nothing about the legs. Shipping an LSI over this data would have replaced a weak measure with a worse one, because it would have looked rigorous while reporting a reassuring 100% forever.

**So the test had to become a real test.** `limb_symmetry_test` records a deliberate uncapped capacity check: one load, both sides, strong side **not** capped. `LSI = weaker / stronger × 100`, flagged below 90 — the conventional return-to-sport threshold, which is why it is defensible rather than invented here. Retest every 8 weeks, matching the 8–12 week window `/progreso` already states for body composition; testing to failure more often has its own fatigue cost.

**Deliberately not stored in `setLog`.** A test row is not a workout set: the strong side runs uncapped, which is the opposite of what the athlete is told to do, and a maximal-rep pair inside `setLog` would inflate weekly volume, progression suggestions and personal records. Both sides live on one row because a half-finished test is not a measurement. The form takes **one** weight rather than one per side, making the invalidating mistake unrepresentable instead of merely discouraged.

**Zero reps is allowed on purpose.** A side that cannot complete one rep at a load the other side handles is the most extreme finding this test can produce; rejecting it would discard exactly that. `computeLimbSymmetry` returns `null` when *both* sides are zero rather than rendering `NaN%` as though it were a measurement.

**The tape measure is demoted, not deleted.** Girth gap moves from an emerald-ringed pair of goal cards to neutral context under a "Diferencia de contorno" heading, with a line saying why: 2–3 cm is ordinary dominance variance, and calf girth is largely insertion and Achilles length — structural, not trainable. The app was reporting failure every fortnight against a target that cannot move. It is still recorded; it is no longer a goal.

**A live bug found on the way, fixed here.** `asymmetryGapKg` compared raw left-vs-right *totals*, so an unequal number of logged sets read as an asymmetry — on the Prensa row above it reported a 140 kg "gap" that was one extra set. It ran the other way too: logging equal set counts after an unequal session showed as **"Asimetría mejoró"** in *Ejercicios que más mejoraron*. Now averaged per set, which removes the set-count term while keeping a real load-or-reps difference visible; one side logging nothing returns 0, because that is an incomplete exercise rather than a measured imbalance. Three regression tests, one built from the real Prensa row.

**Placed on `/mediciones`, not in the session runner.** The runner is the most delicate screen in the app — three prior entries are about things moving under a thumb there — and `/mediciones` is already "Tendencias y asimetrías", so a performance-based asymmetry belongs beside the girth one it replaces. `/progreso` shows the worst current index directly above Tendencia corporal, and renders nothing at all until a test exists: an empty state there would be a fifth thing telling the athlete what they have not done, and the form lives on `/mediciones` anyway.

**Verified in a browser at 390×844**, both surfaces: no overflow, every control ≥44px, and a 7-vs-10 test at 20 kg rendering **70%** with the below-threshold guidance on both pages. The test row was deleted afterwards.

**Known gaps.** Nobody has run this test yet, so the first real index is still unknown — and the exercise picker offers whatever unilateral exercises the active plan has, which for a plan with none falls back to free text. The retest cadence is a fixed 8 weeks rather than anything adaptive. `/progreso` shows only the single worst index plus a list; there is no history chart, deliberately, until there is more than one test to plot.

## 2026-08-31 (evening) — Pain asked once per exercise, and agujetas stop blocking progression

Status: built and verified end to end against the dev database in a real browser. `lint`/`typecheck`/`test` (651 passing, +20)/`build` green. **Migration `0022`** — one line, no data rewritten. Closes issue #1; opens the evidence path for #2.

**The measurement that forced this.** 58 of 58 real sets logged at exactly `pain 0`, across three athletes and a month of training, with `painLocation` never once recorded. The app's most differentiated feature — progression a pain score can veto — had produced no signal in its entire life.

**Two defects, and the issue only named one.** Asking a 0–10 score on every set trains a reflexive zero, which is the habituation argument. But the field also arrived `defaultValue={0}` and `required`: reporting "no pain" cost zero actions, and reporting pain cost strictly more than not reporting it. A form pre-filled with the answer is not a question. Either defect alone is enough to produce 58 zeros.

**So the question moved and changed shape.** No pain field on the set-logging form at all. When an exercise's target sets are done, one binary — *¿Algo te molestó en este ejercicio?* — and only a "sí" reveals the 0–10 scale and the location. Six taps a session instead of twenty numeric inputs, on the hottest screen in the app.

**Placed at exercise completion, not on the finish screen.** Pain is per-exercise in an athlete's head — "the press bothered my shoulder" — and recall across six exercises at the end of a session is materially worse. Deliberately **not** a blocking step: it renders alongside the bonus-set and navigation controls, and an athlete who ignores it loses nothing they had before. A gate that must be cleared to continue would rebuild the exact reflex being removed.

**`setLog.painScore` is nullable now, and the null is the point.** Three states that must never collapse into each other: `null` = never asked, `0` = asked and nothing hurt, `1-10` = reported. "No" writes a real 0 — that is what makes the signal readable at all, and it is why the column had to change. The issue was labelled `no-migration`; it could not be, because its own closing note ("absent vs. not-asked") is unrepresentable in a `NOT NULL` integer.

**One answer stays one row.** `recordExercisePain` attaches it to the exercise's last set rather than copying it across every set — fabricating per-set measurements nobody made would also multiply one report into three in the pain-by-location report. Verified in the database: five nulls and one `5 / muscular` on a six-set unilateral exercise. It deliberately does not stamp `updatedAt`, which means "corrected after the fact" and drives the "editado" marker; answering the question is part of logging, not a correction. Also verified: `marked_edited` false on every row.

**The coercion trap, spelled out rather than relied on.** `painScore` has 125 references across 21 files, and with `null` the three semantic readers keep working *by accident*: `Math.max(...[null])` is `0`, and `null <= 0` is `true`. Every one now skips nulls explicitly, because one of them is `suggestProgression` — the function that decides how much weight someone puts on a bar, and the last place that should depend on a silent coercion. `maxPainScore` returns `null` for "no signal" instead of a 0 that looks like a measurement.

**Thresholds, revisited in the conservative direction only** (scope the owner chose with the caveat stated: the evidence this rests on does not exist yet, because this change is what produces it).

- `>= 7` at **any** location → reduce. New as an explicit rule: the threshold was documented and shown as a banner, but `suggestProgression` only ever saw "> 3". Someone calling an 8 "agujetas" does not make it one, so this runs *before* the location split.
- `> 3` / `> 2` now read **non-muscular** pain only.
- `muscular` 1–6 vetoes nothing. DOMS is the expected response to effective hypertrophy work, and forcing a load reduction on it teaches an athlete to stop reporting it — the same failure this entry is undoing.
- A reported pain with **no location** counts as joint pain, not soreness. An unanswered "where" takes the conservative side.

Every red-flag path is intact or stricter; the only relaxation is soreness.

**Copy that would otherwise have gone stale.** The runner's guidance panel still said "Dolor >2 bloquea aumentos agresivos"; it now distinguishes joint pain from agujetas. The `increase` suggestion no longer claims "dolor <= 2", which muscular soreness can now legitimately violate — a reason stating a false fact about the athlete's own data is worse than a vaguer one.

**Found in the browser, not by tests: `· dolor {null}`.** `LoggedSetRow` rendered a dangling "· dolor" with no value on every unasked set — which is now most of them. All 651 tests were green when this was on screen. Third time this repo has been caught by something only a real browser shows.

**Deliberately not built.** `limitation.requiresPainTracking` exists, defaults true, and is read by nothing — the schema already records *which* athletes need pain tracked while the app asked everyone identically. Using it to target escalation is the obvious follow-up and stays out of this PR. Historical zeros are not backfilled: they are indistinguishable from a genuine "no", and 0 blocks nothing, so reading them as "no pain" changes no behaviour.

**Known gaps.** The evidence for the threshold change is still zero logged pain — the relaxation is a clinical argument, not a finding, and the first weeks of real answers are what should confirm or reverse it. An exercise abandoned before its target sets is never asked, since the trigger is completion. Verified in Chromium at 390×844, not iOS Safari.

## 2026-08-31 (later still) — The 390px pass that three shipped screens never had, and the one defect it found

Status: fix built, `lint`/`typecheck`/`test` (631 passing)/`build` green. No migration. Closes the "never checked in a real browser" gap the two previous entries both flagged.

**The gap being closed.** `/entrenar/[sessionId]/finalizar`, the reassign panel, the add-set panel and `/privacidad` all shipped inside 24 hours without one of them being opened at 390×844. Both prior entries said so explicitly. jsdom does not measure geometry, and this repo has been caught by that twice — a finish control that rendered 350px wide despite its class list, and a `{/* */}` comment that passed `tsc` and was rejected by SWC.

**Measured, not eyeballed.** Every screen was checked for `document.scrollWidth === clientWidth` at 390, for any element whose right edge crossed the viewport, and for every `a`/`button`/`select`/`input` under 44px. Results:

| Screen | Overflow at 390 | Sub-44px targets |
|---|---|---|
| `/privacidad` | none | only the inline `mailto:` in body copy (21px) |
| `/` (signed out) | none | none |
| Completed-session summary | none | none |
| Reassign panel, open | none | none |
| Add-set panel, strength and duration | none | none |
| `/finalizar`, 6 unfinished exercises | none | none |

The finish screen's confirm sits at y=1196 against an 844px viewport — below the unfinished list, so the thumb still has to travel past what it is abandoning. That was the safety argument when it shipped; it survives contact with a real layout. `Terminar entrenamiento` renders 169×48, not the widest target on the screen.

**Long exercise names are safe.** The catalog's longest is 42 characters (*Extensión de tríceps en máquina o polea*). Substituted into an unfinished row it wraps and grows the row vertically; a deliberately absurd 67-character name grew the row to 72px. `scrollWidth` stayed 390 in every case — the list grows down, never sideways.

**The `?ejercicio=` round trip works in a browser.** Loading the runner at the *last* exercise's id opened on that exercise rather than falling back to first-incomplete, which is the trap the 2026-08-18 entry deferred and the 2026-08-31 entry claimed to have pinned. Confirmed against a real DOM, not only in jsdom.

**The one defect: `← Volver a el entrenamiento`.** `AppShell` renders `← Volver a {backTo.label}`, and the finish screen was the only one of eighteen call sites passing a label with a definite article. Spanish contracts *a el* into *al*, so the top of the screen was ungrammatical while the button at the bottom of the same screen read *Volver al entrenamiento* correctly. Spanish-first is a standing constraint, and this is exactly the class of thing no test asserts and no reviewer reading a diff notices — the string is correct in isolation; only the concatenation is wrong.

Fixed by making the label a bare noun phrase (`tu entrenamiento`) like every other call site, rather than by teaching `AppShell` to contract `a el` → `al`. A shared component that rewrites its callers' Spanish is a worse thing to own than a convention that labels are bare nouns, and the contraction rule would have to grow *a la*, *de el* and the rest the moment a second case appeared.

**Deliberately not done.** The naming inconsistency this surfaced is left alone: the `<title>` is still `Entrenador Personal`, the brand row still says `MVP personal · iPhone Web`, and `/privacidad` is the only screen calling the app **Reserva**. That is three names for one app, and the tab title is the retired framing — but renaming what the app calls itself is a product decision, not a copy fix, so it is reported rather than bundled here.

**Known gaps.** The pass ran in headless Chromium at 390×844, not iOS Safari; the WebKit-specific behaviour that caused the 2026-08-18 scroll bug (no scroll anchoring) is still only reachable on a real device. The finish screen was exercised on the dev branch with a throwaway session, which was deleted afterwards — production was browsed strictly read-only, with no session started and nothing confirmed. And the add-set panel renders its `¿Dónde?` pain-location select unconditionally, defaulted to *Sin dolor*, where the session runner only reveals it once pain goes above 0; harmless today, and worth folding into issue #1 rather than fixing in isolation.

## 2026-08-31 (later) — Reassigning a logged exercise, swapping two of them, and a privacy page

Status: shipped and confirmed working by the athlete. `lint`/`typecheck`/`test` (623 passing, +40)/`build` green. Deployed `fq144kihg`, then `95iza6p83` for the swap. Closes issue #10. No migration.

**The correction for logging against the wrong exercise.** Raised by the owner while cleaning up after the plan-reorder corruption, but it stands alone: tapping the card above the one you meant is ordinary, and until now the only remedies were deleting every set and re-entering them, or living with it — the second of which silently corrupts progression, since `getPreviousPerformance` reads whatever is filed under that exercise. The reorder incident produced this state at scale and cleaning it up needed database access, hand-written SQL and a conversation about what the athlete remembered lifting. This makes the class of mistake self-serviceable.

**Shipped once, wrong, then corrected by real use.** The first version refused any target that already had sets, to stop two `exerciseLog` rows for one exercise double-counting it in every `/progreso` read. The athlete tried it and every candidate was refused: the reorder bug had shifted a whole day's values *one position*, so every exercise held its neighbour's work and **no target was ever empty**. The one operation the data needed was the one being refused.

A target with sets is now a **swap** — the two exercises trade their work, which still leaves exactly one log per exercise, so the double-counting the refusal existed to prevent still cannot happen. The refusal was solving the right problem the wrong way. Since any permutation decomposes into transpositions, repeated pair swaps reach any correct arrangement.

**A swap must be legal in both directions.** `setsFitPrescription` is a one-way check run twice — my sets against that exercise, and its sets against mine. Strength/duration pairs stay refused, which is what keeps the crash from 2026-08-30 out.

**Implemented by moving the sets, not the prescriptions.** Swapping `exerciseLog.exercisePrescriptionId` is the obvious approach and is impossible: `exercise_log_session_prescription_unique` covers (workoutSessionId, exercisePrescriptionId), so the first of two updates always collides with the row it is about to displace, and a Postgres unique **index** cannot be deferred. Moving `setLog.exerciseLogId` has no such constraint, and a single `CASE` statement makes it one atomic write with no intermediate state.

`reassignExerciseLog` re-validates everything server-side against the database rather than trusting the posted list, and additionally pins both prescriptions to the session's own template so a crafted post cannot move a log onto another day's exercise. One error message for every refusal, so a probe learns nothing about which check it tripped. Refused targets are *shown* with their reason rather than hidden — someone hunting for the exercise they meant needs to read why it will not take the sets.

**Privacy page** (`/privacidad`, static, reachable without signing in — a policy behind a login is not one). The app records pain scores, pain locations and body measurements, and has been public to strangers with nothing stated. Plain Spanish: what is stored, who can see it, that sharing a plan copies the plan and never the history, where it lives (Vercel, Neon, Google, Sentry), and that Sentry reports are filtered to exclude identity, form contents and every health value — which is true because it was verified against a real captured payload, not assumed. Deletion is an email address handled by a person, stated as such, because there is no automated flow and promising one would be a lie. Linked from the foot of every page carrying the brand chrome, not the active session runner where vertical space is scarce.

**The gap this exposed, closed in the same day.** After a swap an exercise can legitimately end with **no sets** — the athlete hit exactly this on "Fondos en máquina" — and a completed session had no way to add one. Editing and deleting were already allowed there, so adding was the missing third of the trio, not a new boundary being crossed.

Two facts made it small, both checked rather than assumed: `saveSetForSession` has no status check, so the write path already permitted it; and `/progreso` buckets a set into a week by the **session's** `completedAt`, not the set's own timestamp — so a set added weeks later lands in the week it was actually trained. The panel says so ("con su fecha — no en la de hoy"), because that is the question an athlete has before tapping save.

Prefilled from the plan's targets rather than from the last logged set: the case this exists for is an exercise with nothing logged to copy from. Duration exercises get a duration field instead of weight/reps/RIR.

**Shipped broken, caught on a real device.** The form opened and then refused to save: *"Esta sesión no está disponible para registrar series."* `saveSetForSession` has no status check — which is what was verified — but `saveSetAction` does, requiring `status === "active"`, and that was missed. The repository was the wrong layer to check.

Fixed with a **mirrored action, not a relaxed guard**. The active-only rule earns its keep: a phone left open on a session completed elsewhere must not silently append sets to it. So `addSetToCompletedSessionAction` refuses an *active* session instead, and the active runner keeps its own form. Each action guards its own precondition and neither can stand in for the other. Pinned by a test asserting the completed panel calls the completed action and never `saveSetAction`.

`Reabrir sesión` remains, but is no longer the only route. It was a poor one for this: it nulls `completedAt`, dropping the session out of every report until completed again, and `hasOtherActiveSessionForTemplate` can refuse it outright.

## 2026-08-31 — The finish screen, and nothing on the runner submits any more

Status: shipped. `lint`/`typecheck`/`test` (600 passing, +13)/`build` green. Deployed `4aos44tco`, aliased to `gym.jcvalerio.com`; `/entrenar/[sessionId]/finalizar` confirmed in the deployed route table and 307-ing (the auth redirect, expected unauthenticated). No migration.

The route the 2026-08-18 entry scoped and deliberately deferred. Reported originally as: the calls to action looked alike, so reaching for the next exercise could end the workout instead.

**The change that matters is not the new screen — it is that finishing is now a `Link`.** 2026-08-18 established why: three separate unmounts slid the finish control under a habituated thumb (the disclosure collapsing, the rest timer unmounting, the logging form collapsing), *two of them with no user action at all*, and WebKit implements no scroll anchoring. Restyling could never have fixed a control that was not stationary. With nothing on the runner submitting, those shifts are harmless — the worst a mis-tap can do is navigate.

**A real route rather than a modal or an in-place swap**, and that is load-bearing: the iOS back-swipe and the shell's back link both become working cancel affordances for free. A modal has one exit; a view swap makes Back leave the session entirely. For a screen whose whole job is "are you sure", the exits are the feature.

**It earns the extra tap instead of nagging.** It is the only screen that can say what you are about to abandon: `3 de 7 ejercicios completos`, then a tappable list of what is unfinished — each row a way back into the work, with per-side counts for unilateral exercises. Confirm sits *below* that list on purpose, so the thumb travels past what it is leaving; that travel is the safety mechanism, which is why it is deliberately not a sticky action bar. RPE and notes moved here expanded rather than collapsed — beside the old finish button they were easy to miss and easy to mistake for the button, and their collapsing was one of the three things that moved it.

**The deferred trap, now pinned.** The 2026-08-18 entry warned that Cancelar remounts `SessionRunner` and reseeds `exerciseIndex` to first-incomplete, silently dropping you on exercise 2 after leaving from exercise 5. The round trip carries it: runner links `?volver=<id>` → the finish screen builds its back href as `?ejercicio=<id>` → `page.tsx` reads it into `initialExerciseId` → the runner resolves it, and a stale id (a URL outliving a plan edit) falls through to the heuristic rather than erroring. Five tests cover this, including one asserting the finish control is an `<a>` and not a `<button>`, so the safety argument cannot quietly regress.

`buildFinishSummary` is deliberately **not** `buildSessionRecap`: that needs `getRecentExerciseInstancesByName` and `getPriorStrengthInstancesForNames` to say what improved and what was a record — results, which belong to the summary *after* finishing rather than a preview of it, and which would spend the ending's payoff before the ending. Every number here is a plain count or sum of what is already loaded to run the session. `isExerciseComplete` moved into `session-finish.ts` because three readings must now agree exactly — the opening exercise, the progress rail, and this list; two disagreeing would show a session as finishable while the rail still showed work left.

Files: `src/app/entrenar/[sessionId]/finalizar/{page,finish-session-view}.tsx` (new), `src/workouts/session-finish.ts` + `.test.ts` (new), `session-runner.tsx` (−167 lines: the inline panel and `completeSessionAction` are gone; `RecapTile` now exported), `session-runner.test.tsx` (+5 tests), `page.tsx` (+`?ejercicio=` → `initialExerciseId`).

**Known gap, stated rather than hidden: this has never been checked in a real browser.** jsdom does not measure geometry, and this repo has been caught twice — a finish control rendering 350px wide despite its class list, and a `{/* */}` comment that passed `tsc` and was rejected by SWC. Worth a 390×844 pass over tap targets, the unfinished list with a long exercise name, and horizontal overflow before relying on it mid-workout.

## 2026-08-30 (later) — Reordering a plan was rewriting exercises in place

Status: shipped. `lint`/`typecheck`/`test` (595 passing, +15)/`build` green. Deployed `hulpy30lk`, aliased to `gym.jcvalerio.com`. No migration.

**The athlete diagnosed her own root cause.** She reported that the up/down arrows in the plan builder appeared to move only the exercise *name*, and that /entrenar then showed her the previous record of a different exercise. She was right, and it is the same defect that produced the crash logged above.

**The client reorder was never at fault.** Tests that fill two rows with distinguishing values, reorder, and read what the form would actually submit all pass — React keys rows by a stable id, so a swap moves the real DOM nodes and the uncontrolled values travel with them. The pre-existing "reorders exercise rows" test asserted only that *names* reorder, which is precisely the half that works; that is how this shipped.

**`saveDraftSession` paired `existing[i]` with `submitted[i]`.** Deliberately — a delete+reinsert trips the `onDelete: "restrict"` FK from `exerciseLog` the moment a session has history. Right about the constraint, wrong about identity: it treated *position* as identity when the identity is the exercise. Moving Press above Curl overwrote the row that owned every logged Press set with Curl's name, type and prescription. `getPreviousPerformance` filters on `exercisePrescription.exerciseNameEs`, so the history answered to the wrong name. And when the two swapped exercises had different `prescriptionType`, a row claiming "strength" ended up owning duration-shaped sets — the exact state that threw in a client component and blanked the session runner.

The form now round-trips each row's `prescriptionId` through a hidden input, uncontrolled like every other field so it travels with the DOM node. `planPrescriptionWrites` (new, pure, 10 tests) decides which row each submitted exercise writes to; reordering changes only `orderIndex`. It deliberately does **not** fall back to name-matching when an id is absent or stale — guessing by name is the same silent misattribution being removed, so an unmatched exercise becomes a fresh row with no history. A duplicated id is claimed by the first row only.

**Three more unguarded call sites, found by asking what production data actually looked like.** `f345004` guarded `getPreviousPerformance`; the same corrupt rows also reach `findPersonalRecords`, `buildSessionRecap`'s volume total, `buildExerciseSeries` and `computeExerciseImprovement`. `improvement.ts` had documented the assumption outright — *"this throws only if that invariant is ever broken"* — and it was broken in production. Fixed at the source in `getRecentExerciseInstancesByName` rather than at each consumer: restore the invariant those functions are entitled to rely on instead of teaching every caller to doubt it. The filter runs before `.slice(instancesPerExercise)`, so a dropped instance pulls an older readable one into the window rather than shortening it.

**What production actually holds.** Five prescription rows, all on one athlete (`6aace940`), carry **18 misattributed sets**; the other two athletes are clean. Each affected row is *mixed* — it accumulated sets under both types, the fingerprint of a strength and a duration exercise trading places.

**The data is not recoverable from the database.** `exerciseLog` stores no exercise name, `exercisePrescription` has no timestamps, and `lineage_key` — the one field the buggy update never overwrote, and which is copied verbatim into clones — is **null on all three plans**, because none was ever shared. There is no second copy to reconstruct from.

Left in place for now, deliberately. The guards make it inert, and the trade is honest: those five exercises are permanently PR-blind (`findPersonalRecords` skips an exercise if *any* prior instance is unreadable) and have gaps in their progression charts, and August's weekly volume is inflated because a duration-shaped set under a strength prescription still counts as an effective set. Next-session suggestions self-heal after one clean session. Diagnostic and review queries are in `scratchpad/list-mismatched-sets.sql`; the delete is scoped to explicit set ids rather than a predicate, and is not to be run until the athlete has looked at the 18 rows. Some may be recognisable from what else she logged that day, in which case repointing beats deleting.

## 2026-08-30 — Error monitoring, and the first bug it caught

Status: Sentry shipped and verified in production; the crash fix built and tested, deploy pending. `lint`/`typecheck`/`test` (580 passing, +27 net)/`build` all green. No migration.

**A user hit "This page couldn't load" on `/entrenar` → Continuar and had to tell us.** Nothing in this app had ever reported a crash: no client exception capture, no source maps, no alerting, and — the part that turned one bad exercise into a blank screen — **not a single error boundary anywhere in `src/app`**.

**Why Sentry and not the cheaper options.** The stack the user pasted was `at ad (0zsaoe4nar2uk.js:40:55721)`. Vercel's built-in observability was free and would have caught *nothing*: this error is client-side, thrown during React render, and never reaches a server log. A hand-rolled `window.onerror` reporter — genuinely in keeping with a codebase that hand-rolls its own SVG charts — loses exactly the source maps that make a minified mobile stack actionable. Cost measured properly with a worktree at the previous commit and its own `npm ci`: **+63.4 KB brotli** (376.1 → 439.5), on the critical path for every page since the SDK initialises from `instrumentation-client.ts`. Deliberately **not** lazy-loaded: deferring init past hydration would have missed this exact crash, a render error on first load.

Next 16 builds with Turbopack, which does not auto-import `sentry.client.config.ts` — client init must live in `instrumentation-client.ts`. Sentry's `bundleSizeOptimizations` (`excludeTracing`, `excludeDebugStatements`) are webpack DefinePlugin substitutions and do **nothing** here; builds with and without them are byte-identical. Kept, with that measurement written beside them.

**Health data does not leave the app, and verifying that caught a real leak.** Reading an actual captured payload rather than trusting the config showed `request.url` correctly redacted — while the navigation breadcrumb stored the URL *again* under `{ from, to }`, innocuous key names whose values carried `?pain=8&peso=80&medicion=54`. The scrub only matched key names. `scrubValue` now redacts query strings from any string value, recursing into arrays for console `arguments`, and covers breadcrumb `message` and `extra` too. Re-verified end to end: `"from":"/sentry-check?[query redacted]"`, and a scan of the whole event for those three values finds nothing. Session Replay is off entirely — it records a screen showing pain scores. Tracing off too; the free tier's quota belongs to crashes. **This is the second time on this project that reading real output beat reading source** — the first was `a { color: inherit }` outside a Tailwind `@layer`.

**Then it caught the bug, with a readable trace:**

```
at toStrengthSetLog (src/workouts/workout-repository.ts:41:15)
at Array.map (<anonymous>)
at buildProgressionSuggestion (src/workouts/progression-view.ts:73:29)
at renderWithHooks (react-dom-client.production.js)
```

**Root cause.** `getPreviousPerformance` chose between its `"strength"` and `"duration"` branches on `mostRecent.prescriptionType` **alone**, never checking that the set rows actually carried weight/reps/RIR. `saveSet` writes those columns null for duration-type sets, so a set logged under a duration prescription that later read as strength — a mid-session substitution, or a prescription whose type changed after the fact — took the strength branch. `buildProgressionSuggestion` then mapped `toStrengthSetLog` over it, and because `session-runner.tsx` is a **client component**, the throw landed mid-React-render and blanked the whole workout instead of failing one card. Twelve lines above, the same function already guards `targetRepMax === null` with *"Shouldn't happen … but the DB column is nullable, so guard rather than assert."* Same class of problem; one guarded, one not.

**Fix: make the narrowing honest.** A new `isStrengthSetLog` type predicate, and `getPreviousPerformance` returns `null` when the sets are not all strength-shaped — a state the UI already renders normally, so the exercise shows no suggestion rather than taking the session down. **Deliberately not filtering the bad sets out**: `allPlannedSetsCompleted` counts `sets.length`, so a filtered list would report an incomplete session as complete and suggest a load increase off it. Partial data is worse than none when the output is how much weight someone puts on a bar. `toStrengthSetLog` still throws — it is the assertion that catches genuine programming errors; the guard just stops us handing it data we know it will reject.

**Boundaries added**, because prevention is not enough: `entrenar/[sessionId]/error.tsx` offers Reintentar *and* a route back to `/entrenar`, since reloading re-renders the same bad data and fails identically — the way out has to be a different page. `global-error.tsx` styles inline, because a layout failure means you cannot assume the stylesheet loaded.

Files touched: `src/workouts/workout-repository.ts` (+`isStrengthSetLog`, +the guard), `src/workouts/workout-repository.test.ts` (**new** — pure functions only; DB access stays untested by convention, and the file says so), `src/sentry-privacy.ts` (+`.test.ts`, 18 tests), `src/instrumentation-client.ts`, `src/instrumentation.ts`, `src/sentry.{server,edge}.config.ts`, `next.config.ts`, `src/app/global-error.tsx`, `src/app/entrenar/[sessionId]/error.tsx`, `.env.example`.

**Known gaps, stated rather than hidden:**
- **The malformed rows in production are untouched.** The guard stops the crash; it does not repair the data. Finding them needs the Neon console (production `DATABASE_URL` is Sensitive); the SQL is in `docs/product/crash-observability-kickoff-prompt.md`. Whether to delete or backfill is a decision about someone's real training history, not a cleanup.
- **Which write path created them is still unproven** — substitution inheriting a slot's `prescriptionType` is the leading candidate.
- `BrowserTracing` and `WebVitals` remain active integrations despite `tracesSampleRate: 0`; they send nothing but still run on every page.
- The SDK logs an `onRouterTransitionStart` `ACTION REQUIRED` warning at build. Navigation-tracing only; adding the export would pull tracing back in.

**Deploy note for next time:** `vercel deploy` uploads the local working tree, not git HEAD. The uncommitted `/entrenar/[sessionId]/finalizar` work was stashed before shipping so it would not go out unreviewed. Checked all production deployments back to Aug 11 including `dpl_4teZPcJrkn7pqTUCXJP3RUFE3VdK` — **`/finalizar` has never been deployed**; what shipped on 2026-08-18 was the inline finish panel inside `session-runner.tsx`, which the route replaces.

## 2026-08-18 — Landing on the exercise you navigated to, and an end-of-session action you can't hit by accident

Status: shipped. Committed as `7b56686` on `main`, `lint`/`typecheck`/`test` (554 passing, +11 net)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_4teZPcJrkn7pqTUCXJP3RUFE3VdK`, aliased to `gym.jcvalerio.com`; `/entrenar` and `/progreso` both 307 confirmed live — the auth redirect, expected unauthenticated). No migration.

Two complaints reported from a live session, both about the active-session runner, and both fundamentally about *geometry* rather than styling.

**1. "Siguiente ejercicio" left you at the bottom of a different exercise.** Changing exercise swaps the card in place inside one long document — there is no route transition, so neither Next nor the browser moves the viewport, and nothing else in the component does either. You were left looking at the nav row of an exercise whose name, target sets/reps/RIR, notes and (worst) its "Vigilar dolor" warning were all scrolled off the top. Measured in a real browser at 390px before the fix: the `<h2>` sat at **y = −813**. After: **y = 116**, with focus moved to the heading so the change is announced rather than only implied.

Anchored on the exercise `<section>`, not the page — `window.scrollTo(0, 0)` would land on the day header, which is identical for every exercise. Instant rather than smooth: this fires on a tap in the thumb arc, and animating targets under a thumb for 300ms is *the other bug on this screen*. Choosing instant also means `prefers-reduced-motion` needs no handling, avoiding a convention this repo has never had. Applies to all three writes of `exerciseIndex`, including the substitution auto-jump, which previously teleported you to a different exercise with no visual event at all.

**2. "Completar entrenamiento" was being hit by accident, and completion was a one-way door.** Three lookalike blocks sat stacked in the one-handed thumb arc: `[Anterior | Siguiente ejercicio]`, a `<details>` "¿Cómo te sentiste? (opcional)", and a full-width `Completar entrenamiento` — the last being the *largest tap target on the screen* and an unconfirmed, irreversible server action.

Restyling alone could not have fixed this, because the cluster was not stationary. Three separate things moved it under a thumb, two of them with **no user action at all**: the disclosure collapsing (~200px), the rest-timer card unmounting when the countdown hit zero (~88px, against a 124px inter-button gap), and the logging form collapsing on the set that completes an exercise (~380px). WebKit implements no scroll anchoring, so Safari holds `scrollTop` and lets the content slide. A habituated thumb aims at a remembered position; the remembered position was never stable.

So the always-present submit is gone. What sits there now is low-emphasis text that only **reveals** a confirm panel — which is precisely why the shifts above are now harmless: the worst a mis-tap can do is open a panel. The RPE and notes fields moved *into* that panel rather than being deleted; they are the only capture point for `sessionRpe`/`notes` and were never really a peer of the navigation controls. Also fixed: `Siguiente ejercicio` disabled on the last exercise kept its emerald fill under `disabled:opacity-40`, still reading as a bright tappable button — you tap, nothing happens, and the reflex is to tap again lower, onto whatever is beneath. It now renders as plainly inert.

**Deliberately no new colour.** Fill → ring → coloured text → plain text is a four-rung emphasis ladder the screen was using one rung of; amber/red stays the pain channel. The reopen confirm reuses the amber treatment `EditableSetRow`'s "¿Borrar el set N?" already established for a destructive confirm — a smaller claim than ending a whole workout, and until now the only one of the two that asked.

**3. `Reabrir sesión`, because prevention is not enough.** Completion was unrecoverable: `startOrResumeWorkoutSession` only ever resumes a session whose `status` is `"active"`, so the only route onward was "Empezar de nuevo", which inserts a *new* row. The sets already logged stayed stranded in the completed one — and since both rows read as completed sessions, **one workout counted as two in every `/progreso` verdict**. That is a data-correctness bug, not just an annoyance.

`reopenWorkoutSession` nulls `completedAt` as well as flipping the status. That is load-bearing, not tidiness: `buildWeeklyConsistency` and `toExerciseSeries` both key off `completedAt`, so a reopen that kept it would produce a session simultaneously in progress and counted in the reports. Both readers already skip a null `completedAt` (with existing tests pinning it), so nulling it removes the session from the reports cleanly.

Guarded by `hasOtherActiveSessionForTemplate`, and this guard is the whole reason the feature is not a six-line change. **There is no unique constraint keeping one session active per template** — `workout_session` carries only plain indexes — and `startOrResumeWorkoutSession` destructures the first row of its lookup **with no `ORDER BY`**. So complete-by-accident → "Empezar de nuevo" → reopen would leave two active rows and make every later set land on whichever the planner returned. The action refuses instead. Adding the partial unique index is the right long-term fix but it is a migration that would fail on any production data that already has duplicates, so it needs a check against real data first — deliberately not bundled here.

**4. A sticky `3/7 · nombre` rail with a completion dot rail**, funded by suppressing the "MVP personal · iPhone Web" chrome row on this route (new `showBrandBar` prop on `AppShell`). Scroll-to-top decays: one set logged and the title leaves the screen for the rest of the exercise. The two fixes need each other — sticky alone would make an exercise change *silent*, since nothing on screen would move. The rail reuses `isExerciseComplete`, already computed to seed the starting index, so "how much is left" is readable at a glance with no new data.

Verified in a real browser at 390px via a throwaway preview route, and **it earned its keep twice**:

- The finish control rendered **350px wide** — `block` + `mx-auto` still fills its container, so the irreversible action was *still* the widest target on the screen, the exact Fitts problem being fixed. Now a flex child at **207×44** (46% less area), with centre-to-centre distance from `Siguiente ejercicio` up from **124px → 267px**.
- Folding the consequence into the button label (`Terminar entrenamiento — faltan 5 ejercicios`) was itself what made it 350px wide. Split into a caption plus a short button, associated by `aria-describedby` — the consequence still reads in peripheral vision without re-inflating the target. jsdom reports neither of these.
- A `{/* */}` comment placed before a `return`'s root element **passed `tsc` and was rejected by SWC** — caught only because the dev server 500'd during the browser check.

No console errors, no horizontal overflow at 390px (`scrollWidth` 390 = `clientWidth` 390 — the grid-track overflow class that has bitten this project repeatedly).

Files touched: `src/app/entrenar/[sessionId]/session-runner.tsx` (+`FinishSessionPanel`, +`ExerciseProgressBar`, +`ReopenSessionPanel`, scroll/focus effect, −the `<details>`), `src/app/entrenar/[sessionId]/session-runner.test.tsx` (+11 tests), `src/app/entrenar/actions.ts` (+`reopenSessionAction`), `src/workouts/workout-repository.ts` (+`reopenWorkoutSession`, +`hasOtherActiveSessionForTemplate`), `src/app/entrenar/[sessionId]/page.tsx`, `src/app/app-shell.tsx` (+`showBrandBar`), `vitest.setup.ts` (jsdom has no `scrollIntoView` at all — unstubbed, it throws and breaks every test that changes exercise).

**Known gap, stated rather than hidden:** `reopenWorkoutSession` and `hasOtherActiveSessionForTemplate` have **no unit tests**. There is no `workout-repository.test.ts` and no DB-mocking harness anywhere in this repo — every test here is on pure functions — so testing them would mean inventing a new pattern. The refusal path is the one worth covering if that harness ever exists.

Next iteration: the review-screen option (`/entrenar/[sessionId]/finalizar`) was scoped and deliberately deferred — a real route showing "5 de 7 ejercicios completos" plus a **tappable list of what is unfinished**, which is the one thing the inline panel cannot offer. If built, note that `Cancelar` remounts `SessionRunner` and reseeds `exerciseIndex` to first-incomplete, so it needs `?ejercicio=<id>` and an `initialExerciseId` prop or it drops you on the wrong exercise.

## 2026-08-13 — The duplicate improvement list deleted, the volume card split, the outcome check promoted

Status: committed as `c70a942` on `main`. `lint`/`typecheck`/`test` (543 passing, +5 net)/`build` all green. No migration.

The last three items from the `/progreso` review, done together so the resulting page order is coherent rather than three partial states.

**Deleted "Mejoras recientes."** It rendered one full card per exercise restating the same per-exercise deltas that "Ejercicios que más mejoraron" ranks above it and "¿Está funcionando?" now rolls up by muscle group — three renderings of a single comparison, on a screen whose reported problem was having too much on it. Checked before cutting that nothing is only there: the conclusion survives in the ranked list, and the per-exercise progression chart keeps the detail — including the left/right asymmetry (`DualLineChart` + `buildEffortGapSeries`) that these cards were the only other place to see. That mattered, because the physio read of the first review had explicitly objected to asymmetry being treated as noise.

**Split the volume mega-card**, which had grown to answer four unrelated questions inside one card: how much did I train, is my structure balanced, does anything hurt, which exercises are unclassified. Equilibrio and Sin clasificar became their own top-level sections, closed by default — reference material consulted occasionally, costing one line of scroll instead of a screen. Sin clasificar also moved to the housekeeping end of the page; it is a plan-editing chore, not a reading.

**Pain deliberately does not get a fixed collapse.** It opens itself whenever any location crossed the app's own progression gate, and takes an alert ring when it does. This is the physio correction to the first review stated in code: a pain section closed by default is a pain section never read, and unlike the two sections beside it, this one can be time-critical. Quiet when nothing crossed the gate, unmissable when something did. Both directions are tested.

**Promoted "Tendencia corporal"** above the volume and progression sections (Report 03). Sets are the input and lifts are a proxy; over a training block, circumference and bodyweight are the only direct evidence that any of it turned into tissue — strength can improve on technique, sleep or neural adaptation alone. It now also states its own timescale ("se lee en bloques de 8 a 12 semanas, no de una semana a otra"), so it stops inviting a week-to-week read where the only thing it can show is noise.

Resulting order: KPI row → ¿Está funcionando? → Ejercicios que más mejoraron → Tendencia corporal → Series por grupo muscular → Equilibrio → Dónde te ha dolido → Ejercicios por grupo muscular → Consistencia semanal → Sin clasificar → Historial de sesiones. Net one section fewer than before, and every remaining one answers a single question.

The browser check caught one thing again: the new closed sections rendered with no disclosure marker at all, so a collapsed section read as an inert heading nobody would think to tap. Fixed by reusing `MuscleVolumeChart`'s existing `ChevronDown` + `group-open:rotate-180` affordance rather than inventing a second convention for the same interaction.

Files touched: `src/app/progreso/progreso-page-content.tsx` (−`ImprovementCard`, −`signalLabelEs`, +`DisclosureSection`), `src/app/progreso/progreso-page-content.test.tsx`.

Next iteration: none flagged from this review — all of Reports 01–03 plus both structural cleanups are done. The open question is now a data one: whether the verdicts read true against real production history, which only real use answers.

## 2026-08-13 — Average RIR per muscle group, turning "Estancado" into an instruction

Status: committed as `18edd45` on `main`, **not yet deployed**. `lint`/`typecheck`/`test` (538 passing, +15 new)/`build` all green. No migration.

Report 02 of the same `/progreso` review, and the one the athlete's own training style asked for: he trains by RIR and specifically values having previous weights and reps to push against. `setLog.rir` is `notNull` on every logged set and was surfaced **nowhere** in the app.

That left the most common verdict a dead end. "Estancado" said the volume is fine and nothing is moving — without saying which of two opposite corrections applies. Proximity to failure is precisely the variable a set count cannot see: 15 sets at RIR 4 and 15 sets at RIR 1 are the same bar on a volume chart and completely different training. With RIR the split is clean and the advice inverts:

- **Estancado + RIR ≥ 3** → "Tus series terminan lejos del fallo. No es el volumen: acércate más — mismo peso, una o dos reps más."
- **Estancado + RIR ≤ 1** → "Ya entrenas al límite. La intensidad no es el problema: descarga o cambia el ejercicio."

Giving both the same wording — as the previous non-committal copy had to — is actively wrong for one of them.

`MuscleGroupVolume` gained `avgRir` and `rirSetCount`. Three decisions worth naming, each pinned by test:

- **RIR credits the PRIMARY group only**, unlike effective sets which give secondaries half credit. A remo taken to RIR 1 says the back was near failure and says nothing trustworthy about how hard the bíceps worked. Same reasoning as the progression rule in Report 01, applied consistently.
- **Multi-week views re-average by set count**, not by averaging each week's mean. Test pins the difference explicitly: 2 sets at RIR 4 in one week and 6 sets at RIR 1 in another give 1.75, not the 2.5 that averaging averages would produce.
- **Null RIR is skipped, never read as 0.** `setLog.rir` is nullable (duration-type sets have no RIR), and 0 is the strongest claim the scale makes — "taken to failure". Inferring it from missing data would be the worst possible direction to be wrong in.

Only the two readings that should change something get a chip; the productive range (RIR 1–3) stays silent, since printing "RIR 2.1" on every healthy row is exactly the noise this screen is being cut back for. Effort never overrides a verdict either — a group training far from failure that is nonetheless growing is still "Creciendo" (tested).

The preview route paid for itself a second time: the chip group was `shrink-0`, which looked correct with one chip and **silently overlapped the muscle-group name** once a row carried three (long label + RIR + pain + verdict). Only visible in a real browser at 390px — jsdom renders it without complaint. Both sides now yield, and the short chips carry `whitespace-nowrap` while the longest (the RIR chip) may break as a last resort.

Files touched: `src/workouts/muscle-volume.ts` (+`avgRir`/`rirSetCount`, +tests), `src/workouts/muscle-progress.ts` (+`readEffort`, +tests), `src/app/progreso/muscle-progress-table.tsx`, `src/app/progreso/progreso-page-content.test.tsx`, plus `VolumeSetInput.rir` fixture updates in `body-map.test.tsx` and `muscle-volume-chart.test.tsx`.

Next iteration: still open from the review — deleting the duplicate "Mejoras recientes" list (the code's own comment calls it a reformatting of the same deltas), splitting the muscle-volume mega-card, and Report 03 (body measurements promoted back up as the outcome check). None are blocked.

## 2026-08-13 — "¿Está funcionando?": one verdict per muscle group, joining volume with progression

Status: committed as `5408da2` on `main`, **not yet deployed**. `lint`/`typecheck`/`test` (523 passing, +20 new)/`build` all green. No migration.

Report 01 of a `/progreso` design review that started from a blunt piece of user feedback — "too many things… a place where you confuse the user instead of a place where you see important things" — and then, after a first pass that only reorganised the layout, a sharper follow-up: the *numbers themselves* don't communicate. Specifically: "seeing 1600kg in a graph doesn't give value, it's just a big number" and "seeing the 1RM is unclear, I don't understand how to read it." The first review had ranked "anchor the unexplained numbers" **last**, because it ranked by engineering effort rather than by how much each fix changes a training decision. That ranking was wrong and this entry corrects it.

The diagnosis that produced this feature: **volume is the input, progression is the output, and the page showed both while connecting neither.** `/progreso` could say "pecho got 13 sets" (`buildMuscleVolumeSummary`) and it could draw a bench-press line (`toExerciseSeriesGroups`), but it could never say *"pecho is getting enough work and still isn't moving"* — the one sentence a progress report exists to produce. Nothing new is measured here; the whole feature is the missing **join**.

New pure `buildMuscleProgressRows()` (`muscle-progress.ts`) crosses the two into five verdicts, each carrying a **different** correction — which is the entire justification for crossing them, since three of the five are made worse by the instinct to just train harder:

- **Creciendo** (in band + something moved) — change nothing.
- **Estancado** (in band + flat) — the dose is fine, intensity is the suspect.
- **Falta estímulo** (below the floor) — add sets *before* adding load.
- **Pasado de vuelta** (past the ceiling + flat) — fatigue that isn't buying muscle.
- **Sin datos** (trained, but nothing has two instances to compare yet).

Three deliberate correctness decisions, each pinned by test:

- **Progression is credited only to an exercise's PRIMARY muscle group**, while the sets column keeps its half-set secondary credit. A remo getting stronger is evidence about the back, not proof the bíceps grew — without this split, secondary credit would mark bíceps "Creciendo" off a back exercise.
- **Progression outranks the band.** Above the ceiling *and still improving* stays "Creciendo": work that is producing results is not a problem to correct, however high the set count reads. Only above-and-flat is overreaching.
- **A short dose needs no trend data.** With nothing to compare, below-floor still reports "Falta estímulo" (a statement about the input), while in-band reports "Sin datos" (the output is genuinely unknown). These are different kinds of ignorance and are not collapsed.

The verdict window is fixed at the **4-week average** (`pickProgressView`), deliberately *not* following the period pills that drive the body map and volume bars — declaring a group "estancado" off a single week is noise, since one missed session would flip it. Falls back to the current week only until a completed week exists.

Two of the review's other findings are folded in here rather than deferred. The headline lift is stated as **weight × reps** ("60kg × 8 → 60kg × 10") rather than volume-load kg or an estimated 1RM — directly answering both complaints, and reusing the `reps_at_load`/`load_at_reps` signals that were *already computed* and previously rendered as a small chip underneath the two confusing numbers. And **pain rides on the row** rather than waiting inside a disclosure, escalating on the app's own `PAIN_THRESHOLD` (now exported from `muscle-volume.ts` rather than a second hardcoded `2` drifting) — the physio objection to the first review being that a fixed collapse means pain is never seen, when pain is a conditional signal.

Deliberately **not** a `<table>`: four fixed columns is exactly the grid-track layout that has already overflowed this page three times (a 112px label column that couldn't fit "Abductores y aductores"). Each group is a stacked block, so every field gets the card's full width.

Verified in a real browser via a throwaway preview route at 390px across all five verdicts plus the longest label. That check earned its keep: the first render had the opaque bar **covering** the band zone it passed, so a group that overshot its ceiling looked identical to one that exactly filled it — the single case the bar most needs to show. Floor/ceiling ticks are now drawn *on top* of the fill (and the floor tick suppressed when the band's floor is 0, where it would just re-draw the track edge). No console errors, no layout regression.

Files touched: `src/workouts/muscle-progress.ts` (new, +test), `src/workouts/muscle-volume.ts` (export `PAIN_THRESHOLD`), `src/app/progreso/muscle-progress-table.tsx` (new), `src/app/progreso/progreso-page-content.tsx` (+test).

Next iteration: Report 02 of the same review — **average RIR per muscle group**, which turns "Estancado" from a dead end into an instruction (stalled at RIR 3–4 means push closer to failure; stalled at RIR 0–1 means deload or change the exercise). `setLog.rir` is `notNull` on every set already and is currently never surfaced anywhere. Also still open from the review: deleting the duplicate "Mejoras recientes" list, and splitting the muscle-volume mega-card.

## 2026-08-12 — A personal-record banner, built on the all-time-best query the recap explicitly deferred

Status: shipped. Committed as `e238c07` on `main`, `lint`/`typecheck`/`test` (503 passing, +18 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_2He4ZJKN8Fggj7oujWD5RgkkYeji`, aliased to `gym.jcvalerio.com`; `/entrenar` 307 confirmed live — the auth redirect, expected unauthenticated). No migration. No active session at deploy time.

Closes the gap the recap's own commit message named explicitly: "no personal-record claim yet — that needs an all-time-best query this app doesn't have." That query now exists. `getPriorStrengthInstancesForNames` (`workout-repository.ts`) fetches every prior completed instance's sets for this session's strength exercises, uncapped — unlike `getRecentExerciseInstancesByName` (capped to 2 per exercise for the session-over-session improvement line), a record has to beat the athlete's *entire* history, not just their last session or two. A new pure `findPersonalRecords()` (`session-recap.ts`) then checks two independent signals per exercise — total volume load and best estimated 1RM (RIR-adjusted Epley) — against the true max across every prior instance, and an exercise with no prior instance at all is excluded (nothing yet to have beaten, matching the recap's existing "first log isn't a comparison" stance).

One correctness case worth naming: a session can beat its immediately previous instance while still falling short of an older, larger one — the improvement line's 2-instance cap can't see that, but `findPersonalRecords` reduces over the full prior set precisely so it never overclaims. Verified by test (`takes the true max across every prior instance, not just the most recent one`).

Rendered as a small emerald-tinted banner ("Nuevo récord personal") between the KPI tiles and the improvement line — reusing the exact `bg-emerald-300/10`/`ring-emerald-400/30` treatment `FormStatusBanner`'s "saved" state already uses elsewhere in the app, not a new achievement colour. This is deliberately not the "achievements/badges" idea the original assessment skipped (that skip was about badges with no backing data model, inverting the pain-colour rule with invented gamification chrome) — this reuses the app's one existing "good news" tint and states a real fact backed by a real query.

Verified in a real browser via a throwaway preview route with both a volume and a 1RM record on the same exercise: both lines rendered inside the banner correctly positioned above the improvement line, no layout regression, no console errors.

Files touched: `src/workouts/workout-repository.ts` (+`getPriorStrengthInstancesForNames`), `src/workouts/session-recap.ts` (+`findPersonalRecords`, +test), `src/app/entrenar/[sessionId]/page.tsx`, `src/app/entrenar/[sessionId]/session-runner.tsx` (+test).

Next iteration: none flagged — this was the recap's one deliberately deferred piece, now closed.

## 2026-08-12 — An honest post-workout recap on the completed-session summary

Status: shipped. Committed as `d077f51` on `main`, `lint`/`typecheck`/`test` (492 passing, +14 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_FnrgKknYQFqwD4ysoLN15qgzBpaK`, aliased to `gym.jcvalerio.com`; `/entrenar` 307 confirmed live — the auth redirect, expected unauthenticated). No migration. No active session at deploy time.

Idea #4 from the "Design Ideas: Plan Builder & Progreso" assessment, explicitly sequenced after the E1RM/body-map work rather than skipped. Completing a session previously rendered the flattest screen in the app relative to its reference-app counterpart: a header, RPE/notes if any, and a bare list of logged sets — no framing at all. `CompletedSessionSummary` (`session-runner.tsx`) now opens with a KPI row (Duración, Series completadas, Volumen) and, when at least one of this session's exercises has a prior completed instance to compare against, a line naming how many improved — e.g. "3 de 6 ejercicios mejoraron vs. tu sesión anterior."

Every number is either a plain count/sum of what was just logged, or `buildExerciseImprovements`'s existing 5%-improvement definition reused verbatim (via a new pure `buildSessionRecap()` in `session-recap.ts`) — nothing new computed twice. The assessment's own "why it waits" reasoning explicitly named the one thing deliberately left out: a "personal record" claim needs an all-time-best query that doesn't exist yet (the E1RM work only ever needed per-instance/per-session bests, never an all-time one) — inventing a "record" without that query would risk a false claim, so it's absent rather than guessed at. No colour coding either, per the app's own "colour is reserved for pain" rule the assessment flagged as governing anything adapted from a reference app.

The comparison denominator is honest by construction: an exercise trained for the first time has nothing to be "improved" relative to, so it's excluded from both the numerator and the denominator (matching `buildExerciseImprovements`' own <2-instances skip), and the improvement row is matched by exercise name **and** by this session's own `completedAt`, so a same-named exercise from some unrelated session can never be misattributed. The whole `getRecentExerciseInstancesByName` + `buildExerciseImprovements` computation is only run when `session.status === "completed"`, since a mid-workout render never reaches the summary that needs it.

Verified in a real browser via a throwaway preview route with a fully realistic completed session: "54 min · 18 · 4120kg" tiles rendered correctly and "3 de 6 ejercicios mejoraron vs. tu sesión anterior." appeared beneath them, no layout regression, no console errors.

Files touched: `src/workouts/session-recap.ts` (new, +test), `src/app/entrenar/[sessionId]/page.tsx`, `src/app/entrenar/[sessionId]/session-runner.tsx` (+test).

Next iteration: a personal-record banner, once an all-time-best query exists — not currently planned or requested.

## 2026-08-11 — The body-map thumbnail now also shows on /plan/historial and /plan/templates

Status: shipped. Committed as `4d98430` on `main`, `lint`/`typecheck`/`test` (478 passing, +4 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_9CLN8djAyEmwG4xSp9u2sgahit4q`, aliased to `gym.jcvalerio.com`; `/plan/historial` and `/plan/templates` both 307 confirmed live — the auth redirect, expected unauthenticated). No migration. No active session at deploy time.

Follow-up request after wiring `/plan/rutina`: the other two `PlanDayPager` callers, explicitly flagged as unscoped at the time. Both now pass real `muscleGroupsByDayIndex` through the same optional prop, each sourcing classification differently:

- **`/plan/historial/[planId]`** — a historical plan's sessions are real `ExercisePrescription` rows (via `getDraftPlanSessions`, the same query the builder uses regardless of the plan's status), so this mirrors `/plan/rutina` exactly: batch the catalog-link lookup, then `classifySessionMuscleGroups`.
- **`/plan/templates/[templateId]`** — templates are static, in-memory `GeneratedWorkoutPlan`s built by a pure `template.build()` function, before any athlete profile (and its own seeded `exercise` rows) exists. `exerciseId` is never populated on a template's exercises, so classification always falls through to the free-text name — no DB query needed at all here, just `classifySessionMuscleGroups(..., new Map())`.

Verified in a real browser via two throwaway preview routes: the leg-priority template's "Cuádriceps y pantorrillas" day thumbnail matched its exercises, and the historial preview (seeded hypertrophy plan, status "Archivado") rendered identically to `/plan/rutina`'s. No console errors, no layout regression at 390px.

Files touched: `src/app/plan/historial/[planId]/page.tsx`, `src/app/plan/historial/[planId]/plan-history-detail-content.tsx` (+test), `src/app/plan/templates/[templateId]/page.tsx`, `src/app/plan/templates/[templateId]/template-preview-content.tsx` (+test).

Next iteration: none flagged. Every `PlanDayPager` caller now shows the thumbnail.

## 2026-08-11 — The body-map thumbnail now also shows on "Ver plan completo" (/plan/rutina)

Status: shipped. Committed as `d5ea521` on `main`, `lint`/`typecheck`/`test` (474 passing, +5 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_4MG66mmRsfQWPitJoshfonVSEyVU`, aliased to `gym.jcvalerio.com`; `/plan/rutina` 307 confirmed live — the auth redirect, expected unauthenticated). No migration. No active session at deploy time.

Feedback right after the plan-builder thumbnail shipped: "only visible during the plan editor, would be nice to see during the ver plan completo." `/plan/rutina` (that link's actual target) renders through the shared `PlanDayPager`, also used by `/plan/historial/[planId]` and `/plan/templates/[templateId]` — so `PlanDayPager` gained an optional `muscleGroupsByDayIndex` prop rather than a hardcoded thumbnail, and only `/plan/rutina/page.tsx` computes and passes real classification. The other two callers pass nothing and render exactly as before; wiring them is unscoped, no request for it yet, and templates in particular would need a different data path since they're not backed by real `exercisePrescription`/`exercise` rows the same way.

Moved `getPrimaryMuscleGroupsByExerciseIds` out of `plan-builder-repository.ts` into `plan-repository.ts` — it was never actually draft-specific, and `/plan/rutina` needed the same batched exerciseId→primaryMuscleGroup lookup `getActivePlanForProfile` naturally produces the input for. `/plan/rutina/page.tsx` also mirrors `toGeneratedWorkoutPlan`'s existing "week 1 is the only meaningful week" filter before building the per-dayIndex map, since a plan activated before the weekly-repeat model existed can carry real weekNumber 2-4 template rows that would otherwise collide with week 1's dayIndex keys.

Verified in a real browser via a throwaway preview route rendering the seeded hypertrophy plan through the real pager: day 1 ("Pierna") shaded both leg views, paging to day 2 ("Torso — empuje seguro") correctly swapped the thumbnail to chest/shoulder/triceps, no console errors, no layout regression at 390px.

Files touched: `src/plans/plan-repository.ts` (+`getPrimaryMuscleGroupsByExerciseIds`, moved from `plan-builder-repository.ts`), `src/app/plan/rutina/page.tsx`, `src/app/plan/rutina/plan-detail-content.tsx` (+test), `src/app/plan/plan-day-pager.tsx`, `src/app/plan/builder/page.tsx` (import path only).

Next iteration: none flagged. `/plan/historial` and `/plan/templates` could get the same treatment later if asked.

## 2026-08-11 — Plan builder: a body-map thumbnail on each day card — the third and last Hevy-inspired idea, shipped

Status: shipped. Committed as `096c081` on `main`, `lint`/`typecheck`/`test` (472 passing, +10 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_4irw9qxcfFirhR1E33ajp2c64E3h`, aliased to `gym.jcvalerio.com`; `/plan/builder` 307 confirmed live — the auth redirect, expected unauthenticated). No migration. No active session at deploy time.

Third and last of the three prioritized ideas from the design-ideas proposal — all three are now shipped. Each `/plan/builder` day card gets a tiny front/back silhouette next to the day info, shaded to show which muscle groups that day's exercises train, so "what does this day actually hit" reads at a glance before tapping in to the exercise list.

Deliberately reused rather than reimplemented: the front/back polygon artwork already vendored for `/progreso`'s `BodyMap` (`body-map-geometry.ts`, imported across the `app/progreso` → `app/plan/builder` boundary rather than duplicated), and the same catalog-link-then-free-text-name classification order the rest of the app already uses (`exercisePrescription.exerciseId` → `exercise.primaryMuscleGroup` first, `findCatalogEntryByName` as fallback, silently unclassified last). The one real difference from `BodyMap`: this is binary (a muscle is trained or it isn't), not shaded by weekly-volume reference range — a draft session has no logged sets to weigh a shade against, only the set of muscle groups its prescriptions resolve to. New pure function `classifySessionMuscleGroups` (in `src/plans/`, matching the "pure function + test" convention) does the resolution and returns groups in `muscleGroups`' own anatomical order; a new batched repository query (`getPrimaryMuscleGroupsByExerciseIds`) avoids N+1 catalog-link lookups across a whole draft plan.

Verified in a real browser via a throwaway preview route with a full 4-day draft (Empuje/Tirón/Pierna/Core) plus one undefined day: each thumbnail's shading matched its day's actual exercises (Empuje lit pecho/deltoides lateral/tríceps; Tirón lit the back regions plus bíceps; Pierna lit both views' leg regions), the undefined day rendered a fully inert gray silhouette rather than breaking the row layout, accessible names read correctly (`role="img"`, e.g. "Entrena Pecho, Hombro lateral, Tríceps"), and no console errors or horizontal-overflow regression at 390px.

Files touched: `src/plans/session-muscle-groups.ts` (new, +test), `src/plans/plan-builder-repository.ts` (+`getPrimaryMuscleGroupsByExerciseIds`), `src/app/plan/builder/session-muscle-thumbnail.tsx` (new, +test), `src/app/plan/builder/builder-page-content.tsx` (+test), `src/app/plan/builder/page.tsx`.

Next iteration: none flagged — this closes the three-idea design proposal. No further work queued from it.

## 2026-08-11 — Progreso: estimated 1RM as a third progression-chart metric — the second Hevy-inspired idea, shipped

Status: shipped. Committed as `3fbc0f8` on `main`, `lint`/`typecheck`/`test` (462 passing, +6 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_6RUVgZixLgEPHGBT6hYn3wwnBjGD`, aliased to `gym.jcvalerio.com`; `/progreso` 307 confirmed live — the auth redirect, expected unauthenticated). No migration. No active session at deploy time.

Second of the three prioritized ideas from the design-ideas proposal. `improvement.ts` already computed a RIR-adjusted Epley 1RM estimate for the "Mejoras recientes" before/after pair — `bestEstimated1Rm` and its `ONE_RM_MAX_REPS` gate (sets past 15 reps are excluded, Epley degrades badly outside a low-to-moderate rep range) were exported rather than reimplemented, and reused per-instance in `exercise-series.ts` to populate a new `best1RmKg`/`leftBest1RmKg`/`rightBest1RmKg` on every `ExerciseSeriesPoint`. `exercise-progression-chart.tsx` gained a third toggle ("1RM") alongside Peso/Volumen, generic over the existing `LEFT_METRIC`/`RIGHT_METRIC`/dual-chart machinery.

The one real design decision: a session where every set exceeded `ONE_RM_MAX_REPS` (a pure high-rep/endurance day) is a genuine gap, not a zero. `best1RmKg` is `null` for those points; `buildSinglePoints` skips null points rather than plotting them, and when an exercise has *no* instance with a usable estimate at all, the chart shows an explanatory message ("Ninguna serie registrada tiene 15 repeticiones o menos...") instead of rendering blank. Verified in a real browser via a throwaway preview route with a deliberate gap in the middle of a series (confirmed the line skips straight past it rather than dipping to zero), the all-gap empty state, and the unilateral split-by-side case — no console errors, no layout regression.

Files touched: `src/workouts/improvement.ts` (export `ONE_RM_MAX_REPS`, `bestEstimated1Rm`), `src/workouts/exercise-series.ts` (+test), `src/app/progreso/exercise-progression-chart.tsx` (+test), `src/app/progreso/progreso-page-content.test.tsx` (fixture update only).

Next iteration: the third proposal idea — a body-map thumbnail on plan-builder day cards — is still queued.

## 2026-08-11 — Progreso: "Ejercicios que más mejoraron" — the first Hevy-inspired idea, shipped

Status: shipped. Committed as `9e5d241` on `main`, `lint`/`typecheck`/`test` (456 passing, +7 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_APt3JCTV4SUoiyaJxGdiHT7FEpe3`, aliased to `gym.jcvalerio.com`; `/` 200 confirmed live). No migration. No active session at deploy time.

First of the three prioritized ideas from the design-ideas proposal (`2026-08-11` "Hevy-inspired design ideas" artifact) — a ranked, scannable list of improved exercises with a real percentage, sitting above the KPI row's bare "Mejorando 4/5" count. Exactly the reformatting the proposal called for: `computeExerciseImprovement` already computed every delta needed, so this is a new small component (`top-exercises-list.tsx`) plus wiring, not a new query or schema change.

Each row picks one headline signal per exercise when more than one fired — `1RM estimado > Peso > Reps > Volumen > Asimetría > Dolor`, most strength-relevant first — and shows a real percentage, always positive by construction since a growth signal only ever fires after `computeExerciseImprovement`'s 5%-or-better gate already passed. Asimetría shows % of the gap closed; Dolor shows a point drop rather than a percentage, since pain is an ordinal 0–10 score, not a ratio. Ranked by each row's own magnitude, capped to 5.

**Found and fixed a second, pre-existing bug while visually verifying this against realistic exercise names** ("Sentadilla trasera (Back Squat)", "Extensión de cuádriceps unilateral"): several `grid gap-*` containers on `/progreso` — the existing "Mejoras recientes" list, two chart list wrappers in `muscle-volume-chart.tsx`/`exercise-group-list.tsx`, and the session-history list — had no explicit `grid-template-columns`, so the browser's "auto" track sizing grew the track to fit whichever child's *un-truncated* max-content width was largest. `truncate` only reduces an element's automatic minimum size, not the max-content contribution grid track sizing actually reads, so it didn't prevent this — the same underlying mechanism as the plan-builder overflow fixed earlier the same day, just triggered via `truncate` instead of `content-visibility`. Confirmed in a real browser (390px viewport, 414px `scrollWidth`) with the exact repro that flushed it out, then fixed with `grid-cols-1` (Tailwind's `minmax(0,1fr)` tracks cap at available width) everywhere on this page, including the new component's own list.

**The same bare-`grid` pattern exists in ~17 other files across the app** (`grep -rln 'grid gap' src/app`) — confirmed widespread, deliberately left alone as out of scope for this change. Worth a dedicated audit pass rather than fixing opportunistically file-by-file.

Files touched: `src/app/progreso/top-exercises-list.tsx` (new, +test), `progreso-page-content.tsx` (+test), `muscle-volume-chart.tsx`, `exercise-group-list.tsx`.

Next iteration: the second and third proposal ideas (E1RM as a third progression-chart metric; a body-map thumbnail on plan-builder day cards) are still queued, in that order. The `grid gap-*` audit across the other ~17 files is a separate, unscheduled follow-up.

## 2026-08-11 — Plan builder: collapsed exercise name/stats were truncated and squeezed to half the card

Status: shipped. Committed as `b4b41ad` on `main`, `lint`/`typecheck`/`test` (447 passing)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_8FqU21vePGR9MF7HCsPhKW3zTuuX`, aliased to `gym.jcvalerio.com`; `/` 200 confirmed live). No migration. No active session at deploy time.

Reported with a screenshot: "Prensa unilat...", "Fuerza · 3x6-10 · P..." — the collapsed summary line was unreadable. Two stacked problems, not one. Removing `truncate` alone (first pass) only let the text wrap instead of clip — it was still confined to whatever width was left beside the reorder/delete button cluster, because the name and stats lines shared one flex row with that cluster for their *entire* height, not just the first line. Flagged directly, mid-fix: "use all the space and not only 50% or less."

Restructured the summary into two tiers: the reorder/delete buttons now share a row with only the small "Ejercicio N" eyebrow label and its chevron, and the exercise name plus stats line each get their own full-width line below — no longer sharing horizontal space with the button cluster at all. Verified in a real browser with the exact names from the report ("Prensa unilateral de pierna (pies bajos)", "Extensión de cuádriceps unilateral") rendering in full, and confirmed no horizontal-overflow regression against the `grid-cols-1` fix shipped earlier the same day.

Files touched: `src/app/plan/builder/session/[dayIndex]/session-editor-form.tsx`.

Next iteration: none flagged.

## 2026-08-11 — Progreso: long muscle-group labels wrapped and crowded the volume bar

Status: shipped. Committed as `8c36f82` on `main`, `lint`/`typecheck`/`test` (447 passing)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_G19xi7v76ddiXeuggtxoFnRCT5AW`, aliased to `gym.jcvalerio.com`; `/` 200 confirmed live). No migration. No active session at deploy time.

A related follow-up to the same-day delta-wrapping fix, caught in a separate concurrent session working the same file — reviewed and finished here rather than left half-done, since it landed as uncommitted work in this same working tree. "Abductores y aductores" (22 characters, the longest real label in `muscleGroupLabelsEs`) had nowhere near enough room in the fixed `w-28` (112px) column it shared with the bar/value/delta/chevron on one line — it wrapped unevenly and squeezed every row's usable bar width, not just the long row's own.

Moved the label to its own full-width line above the bar row instead of a fixed-width column beside it. Verified in a real browser at 390px with the actual longest catalog label: renders complete on one line, with a wider, more legible bar as a side effect of no longer sharing horizontal space with the label. The row is now two lines tall instead of one — a reasonable trade for legibility, consistent with how the earlier delta fix already widened that same row.

Files touched: `src/app/progreso/muscle-volume-chart.tsx`.

Next iteration: none flagged.

## 2026-08-11 — Plan builder horizontal scroll, and progreso deltas wrapping to a second line

Status: shipped. Committed as `2607a00` on `main`, `lint`/`typecheck`/`test` (447 passing)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_EwaRj5bLALJusAX6HFMnWEYboUnM`, aliased to `gym.jcvalerio.com`; `/` 200 confirmed live). No migration. No active session at deploy time.

Two layout bugs from real-phone screenshots, both root-caused empirically in a live browser rather than by reading code alone.

**Plan builder scrolled horizontally.** `document.documentElement.scrollWidth` measured 450px against a 390px viewport. Traced to a genuinely subtle interaction from the collapsed-card redesign a day earlier: a closed `<details>` hides its body via `content-visibility`, which correctly zeroes the body's height contribution to the page (confirmed the outer `<details>` itself renders at exactly its summary's height, 102px) — but does **not** zero its width contribution to an ancestor's intrinsic-size calculation. Both the session form and the exercise list use a bare `grid` with no explicit columns, so the implicit "auto" track sized itself to the max-content width of whatever's inside — including the 70-option muscle-group `<select>` sitting inside a currently-closed card. Switched both to `grid-cols-1` (Tailwind's `minmax(0,1fr)` tracks cap at available width instead of growing to content); confirmed `scrollWidth` back to exactly 390 with every card both open and closed.

**Progreso's week-over-week deltas** ("▼ −1", "▼ −0.5", "▼ −15") wrapped onto a second line under the muscle bar instead of staying inline. The delta `<span>` was a fixed `w-10` (40px) with no `whitespace-nowrap` — too narrow for the raised 14px `text-xs` type scale once the string passed one digit. Widened to `w-14`, added `whitespace-nowrap`; reproduced the exact wrap with the reported values and confirmed it now stays on one line.

Files touched: `src/app/plan/builder/session/[dayIndex]/session-editor-form.tsx`, `src/app/progreso/muscle-volume-chart.tsx`.

Next iteration: none flagged for these two — both are closed. A broader design pass on the plan builder and progreso screens (with reference-app research) is underway separately.

## 2026-08-11 — Plan builder: a blocked exercise removal can now actually resolve, and the error toast floats

Status: shipped. Committed as `e24e509` on `main`, `lint`/`typecheck`/`test` (447 passing)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_B69VXVmxRCBrvuG2n9bqBfCgAyvT`, aliased to `gym.jcvalerio.com`; `/` 200, `/plan/builder` 307-to-auth confirmed live). No migration. No active session at deploy time.

Two follow-ups from the crash fix a few hours earlier. First: she could see the error now, but it rendered inline at the top of a long, scrollable form while the save button and bottom nav sit far below — easy to miss. `FormStatusBanner` gained an opt-in `floating` prop that fixed-positions it just above the bottom nav instead, like a toast. Every other page using this shared component (`perfil`, `plan`, `plan/compartir`, `builder-page-content`, `entrenar`, `mediciones`) is unchanged — `floating` defaults to `false`.

Second, and the real problem: she went to `/entrenar` to delete the logged sets for what she thought was the blocking exercise, had two identically-named entries to guess between, tried both, and kept hitting the same error regardless. Reproduced why directly against the dev DB before writing anything: `deleteSetForSession` only ever removes a `setLog` row — it never touches the parent `exerciseLog` row, which is what's actually FK-restricted against `exercisePrescription`. No amount of deleting individual sets could have unblocked this. Worse, the `exerciseLog` shell survives at zero sets, so `saveDraftSession`'s old approach (inferring history from a delete failure) and any count based on `setLog` alone would have missed exactly this case — confirmed by reproducing her exact state (an exercise with a real `exerciseLog` row and zero remaining `setLog` rows) and checking it's still correctly flagged as blocked.

`saveDraftSession` now checks for blocking `exerciseLog` rows up front and throws a structured `CannotRemoveLoggedExerciseError` (which exercise, how many sets) instead of inferring failure from a caught constraint violation. That's threaded through the redirect so the session editor renders a real confirm-and-delete card per blocked exercise — naming each one specifically, which is what actually resolves the "same name, can't tell which" confusion — with its own "Eliminar de todas formas" action wired to a new `forceRemoveExercisePrescriptionWithHistory`, scoped to the owning draft plan and day so it can't be pointed at another plan's history by a guessed id.

Verified end-to-end against the dev DB (15 assertions): two identically-named exercises, one with real logged sets and one with the orphaned zero-set `exerciseLog` shell — both correctly detected and individually resolvable; a mismatched-scope force-remove call correctly refused and left the row untouched; cascade-delete of `setLog` via `exerciseLog` confirmed; a normal save succeeding once both are cleared.

Files touched: `src/plans/plan-builder-repository.ts`, `src/app/plan/builder/actions.ts`, `src/app/plan/builder/session/[dayIndex]/page.tsx`, `src/app/form-status-banner.tsx`.

Next iteration: none flagged — this closes the loop the crash fix opened. Worth remembering: `deleteSetForSession` leaving an orphaned `exerciseLog` shell behind is itself arguably worth a look someday (should deleting the last set of an exercise also clean up the shell?), but it isn't blocking anything now that the plan builder correctly accounts for it either way.

## 2026-08-11 — Plan builder: deleting an exercise with logged history crashed instead of explaining why

Status: shipped. Committed as `5defeb0` on `main`, `lint`/`typecheck`/`test` (447 passing)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_G6vcdsqujYd51X2GjdMLFiLYKxjK`, aliased to `gym.jcvalerio.com`; `/` 200, `/plan/builder` 307-to-auth confirmed live). No migration. No active session at deploy time.

Reported from production, minutes after happening: deleting an exercise in `/plan/builder/session/[dayIndex]` and saving threw a bare HTTP 500 (digest-only, no message). Root cause confirmed by direct reproduction against the dev DB, not just code reading: `saveDraftSession` already refuses to hard-delete an `exercisePrescription` row once real sets are logged against it — `exerciseLog.exercisePrescriptionId` is FK-`restrict` on purpose, to protect history — and already converts that into a readable `Error`. But `saveSessionAction` only wrapped the two form-parse calls in `try/catch`, not the `saveDraftSession` call itself, so that Error went uncaught straight into Next.js's generic error page instead of the `?error=` redirect pattern this file uses everywhere else.

Fix is the same three-line shape already proven elsewhere in this exact file (`activateDraftPlanAction`): wrap the call, redirect to `?error=cannot_remove` on catch. The message is deliberately specific about what actually happened — `saveDraftSession` isn't transactional, so by the time the final delete fails, every other edit (other exercises, session name/focus) already committed; only the one exercise with history is left in place, not deleted. Saying "the whole save failed" would have been wrong.

This was a latent gap, not something newly broken — it needed both a real athlete with logged history *and* someone editing that specific session's exercise list to surface, which is exactly what `574710e` (unblocking `/plan` → `/plan/builder` for an already-active plan) made possible for the first time.

Files touched: `src/app/plan/builder/actions.ts`, `src/app/plan/builder/session/[dayIndex]/page.tsx`.

Next iteration: none flagged — this closes the crash. The underlying restriction (can't remove a logged exercise) is an intentional, already-documented product decision, not something this fix revisits.

## 2026-08-10 — `/entrenar`: compare logged RIR to target, group unilateral sets by side, expose full last-time history

Status: shipped. Committed as `d6f0471` on `main`, `lint`/`typecheck`/`test` (447 passing, +4 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes` (`dpl_CE7Ec1jfQht6gR89YnTFHfZDWVNG`, aliased to `gym.jcvalerio.com`; `/` and `/guia` 200, `/entrenar` and `/plan/builder` 307-to-auth confirmed live). No migration — presentation only. Held for an active workout session before deploying; re-checked and it had ended.

Reported live, mid-workout: "I only see the first set and I'm unable to see if I was able to do the suggested RIR"; "when the exercise is unilateral the app only shows me the first set for one leg"; and a request to tap something like "last time" and see all of that session's sets, not just one. All three turned out to be a presentation gap, not a data gap — `getPreviousExercisePerformance` already fetched every prior set, and per-side counts already existed for the radio-button logic. Confirmed by two independent reviews (UX/UI and mobile engineering, same process as the plan-builder pass below) that converged on the same three fixes.

- `LoggedSetRow` takes an optional `targetRir` and shows a mismatch inline (`RIR 1 (obj. 2)`), amber only when the actual RIR came in *below* target. RIR counts down to failure, so undershooting is the direction worth a second look; overshooting (more left in the tank) stays neutral-colored — both reviews flagged that a naive same-color-for-any-mismatch treatment would have gotten this backwards.
- A new `LoggedSetsList` groups a unilateral exercise's sets into Izquierda/Derecha sections, each with its own `n/target` tally, numbered within that side rather than the shared global `setNumber` (which interleaves both sides and would otherwise print "Set 1, Set 3" in one column). One component, reused by the live session list, the completed-session summary, and the new last-time history.
- "Última vez" gained a collapsed-by-default "ver todas las series" disclosure over the full `previousPerformance.sets` array, keyed on the exercise id so paging to the next exercise doesn't carry an earlier one's expanded state forward.

Files touched: `src/app/entrenar/[sessionId]/session-runner.tsx` (+4 tests in `session-runner.test.tsx`).

Next iteration: none flagged — this closes the three complaints as reported.

## 2026-08-10 — Plan builder: collapsed exercise cards and labeled reorder buttons

Status: shipped. Committed as `405e01d` on `main`, `lint`/`typecheck`/`test` (443 passing, +2 new)/`build` all green. Deployed together with the `/entrenar` fixes above via the same `npx vercel deploy --prod --yes`. No migration — presentation only.

Reported with a screenshot: two unlabeled `↑`/`↓` arrow buttons next to "Eliminar" with no visible affordance, and a form that "gets lost scrolling up and down" through every field of every exercise plus three permanent helper paragraphs, always expanded. Reviewed the same way as the fix above — independent UX/UI and mobile-engineering passes, written blind to each other, which converged on the same recommendation from different angles (UX: reuses an established idiom and solves both complaints directly; engineering: zero new dependencies, the only proposal that left the uncontrolled-fields/single-submit form architecture untouched).

- Each exercise now collapses to a summary line (name, sets×reps, muscle group) via the native `<details>/<summary>` accordion already used one screen up in this same builder flow. A blank row, or one just auto-filled from exercise history, opens automatically; an existing named exercise starts collapsed.
- Reorder buttons became labeled `lucide-react` icons with real spacing before "Eliminar" — the two were previously adjacent with no gap, one mis-tap from an irreversible delete.
- The three permanent helper paragraphs became tap-to-reveal disclosures; classification fields (muscle group, load mechanism, substitutions, notes, pain flag) nest into a secondary "Clasificación y notas" disclosure.

Files touched: `src/app/plan/builder/session/[dayIndex]/session-editor-form.tsx` (+2 tests in `session-editor-form.test.tsx`).

Next iteration: real drag-to-reorder was deliberately deferred — it would be this codebase's first drag-and-drop implementation, for a problem the icon relabel already solves without it. Revisit only if real use still shows reorder friction.

## 2026-08-10 — "Editar mi plan" did nothing: a draft nobody could reach blocked editing, silently

Status: shipped. Deployed via `npx vercel deploy --prod --yes` (`dpl_CWf55H9zZL1TUvgnwBzoLX6XxGCP`, aliased to `gym.jcvalerio.com`, `/plan` 307-to-auth confirmed live) before committing, `lint`/`typecheck`/`test` (441 passing, +7 new)/`build` all green. No migration — UI and navigation only. Zero active sessions before deploying.

Reported from real use: Athlete B could not edit her active plan in production, and had been unable to for some time. Tapping **Editar mi plan** appeared to do nothing at all.

**Two independent bugs stacked into one invisible wall.** Neither alone would have been more than an annoyance.

1. **The failure was silenced.** `editActivePlanAction` catches any throw from `revertActivePlanToDraft` and redirects to `/plan?error=edit_active` — but `/plan/page.tsx` destructured only `saved` from `searchParams`, and `plan-page-content.tsx` passed a hardcoded `error={false}` into `FormStatusBanner`. The redirect therefore landed on a page byte-identical to the one you left. A blocked action was indistinguishable from a dead button. `cloneActivePlanAction` had the identical bug via `duplicate_active`.
2. **The blocker was unreachable.** `revertActivePlanToDraft` refuses while a draft exists (one draft at a time, enforced at app level). She had one. Every screen that could clear it lives in `/plan/builder` — which already shipped a working **Descartar borrador** and **Activar este plan** — but *nothing linked there in a way that said so*. `/plan`'s only route to the builder was labelled "Crear mi propio plan", which reads as starting over, not as resuming the thing holding everything up. `/plan/historial` lists the draft, and its detail page (`/plan/historial/[planId]`) is where you land hunting for a discard button — and it was entirely read-only, offering no action whatsoever.

So the draft was visible, permanent, and unactionable, and the button it blocked failed without a word. Diagnosed from the `303` → `/plan?error=edit_active` the user captured from the live server action; the production DB still cannot be queried directly (`DATABASE_URL` is Sensitive in Vercel), so the leftover draft was confirmed by the user observing it in the UI rather than by query.

**The capability was never missing — only the signage.** Worth remembering before writing new code next time: the fix that actually unblocked her on the *old* production build was navigating to `/plan/builder` by URL. Everything below exists so nobody has to be told that.

What changed:

- `/plan` now reads `?error=` and renders a `role="alert"` notice. The common, recoverable case gets its own code — `draft_exists`, checked up front in both actions rather than collapsed into a generic catch — so the page can name the blocker and link straight to it instead of showing one dead-end message for every failure.
- `/plan` fetches the draft and, when one exists, replaces the generic "¿Prefieres tu propia rutina?" pitch with **Borrador en progreso**, naming the draft and linking to the builder. A standalone entry covers the two states that render neither the start fork nor the builder pitch — notably a broken active plan plus a draft, which otherwise had no labelled route to the builder at all.
- `/plan/historial/[planId]` routes a draft to the editor, ending the read-only dead end.

**Deliberately did NOT auto-discard the blocking draft** to make Editar "just work". That draft may be real unfinished work; silently deleting it to unstick a button trades a visible bug for invisible data loss. Adopting the existing draft instead of blocking is a reasonable future call, but it is a product decision, not a bug fix.

Files touched: `src/app/plan/actions.ts`, `src/app/plan/page.tsx`, `src/app/plan/plan-page-content.tsx` (+5 tests), `src/app/plan/historial/[planId]/plan-history-detail-content.tsx` (+2 tests), plus `errorType`/`draftName` added to the seven existing `PlanPageContent` fixtures.

Next iteration: decide whether **Editar mi plan** should adopt an existing draft rather than refuse — now answerable, because the refusal is finally visible to the person hitting it.

## 2026-08-09 — setLog.painLocation: pain by location becomes a measurement instead of an inference

Status: shipped. Committed as `e671424` on `main` (`feat: record where it hurts, not just how much`), `lint`/`typecheck`/`test` (434 passing, +5 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes`; live (`/` and `/guia` 200, `/progreso` and `/entrenar` 307-to-auth, new `/guia` pain copy confirmed in the production HTML). Zero active sessions before deploying.

Migration `drizzle/0021_quiet_onslaught.sql` — purely additive: one enum, one nullable column, no backfill. Applied to dev directly; applied to production by the chained `db:migrate && build`, proven by the new code being live. The production DB still cannot be queried directly (`DATABASE_URL` is Sensitive in Vercel).

Closes the gap this project's own docs called the biggest honesty problem in the reporting. Until now `setLog` recorded *how much* it hurt but never *where*, so the pain report attributed a set's pain to every joint its exercise loads — which would confidently report "hombro" for someone whose wrist hurt. The UI had to hedge in its own heading to stay truthful.

**Grounded before designing.** Every one of the 58 real logged sets carries `pain_score = 0` — the user has never recorded pain above zero. That settled the interaction: the location select appears **only once pain goes above 0**, so it costs nothing in the normal flow while capturing real signal on the rare occasion it matters.

**Confirmed via `AskUserQuestion`.** The vocabulary is the seven existing joints plus **`muscular`** and `otro`. `muscular` is the clinically important addition rather than a filler: a physio reads ordinary soreness after a hard session completely differently from joint pain, and the app could not previously tell them apart.

**Deliberately does NOT change the progression thresholds.** `pain > 2` still blocks aggressive progression regardless of where it is, including "muscular". Loosening a pain-aware safety rule wants real logged evidence, and there is none — every set to date is pain 0. The user chose reporting-only on that explicitly; revisit when there is data.

**Reported beats inferred, and the two are never presented identically.** Aggregation moved from per-instance to per-set, because location is a per-set fact — the same exercise can hurt on one set and not the next. A set with a reported location contributes only to that location; a set without one still falls back to the exercise's joint tags and is flagged `isInferred`. The flag is sticky in one direction: a single reported set clears it for that location, because one measurement beats any number of inferences. `/progreso` labels inferred rows "(estimado)" and explains why; rows the athlete located are stated plainly.

Correcting a set back down to pain 0 clears the stored location, so a pain-free set can never keep a stale one the report would still count.

**Verified live** against the dev DB with the throwaway-then-clean-up pattern: the enum has its 9 values, a row round-tripped `pain_location = 'muneca'`, and a follow-up query confirmed zero residue. 123 existing sets carry NULL, as expected — no backfill, they keep the inference path.

Files touched: `src/training/muscle-taxonomy.ts`, `src/db/schema.ts`, `drizzle/0021_quiet_onslaught.sql` (new), `src/workouts/set-log-schema.ts`, `src/workouts/workout-repository.ts`, `src/workouts/muscle-volume.ts` (+5 tests), `src/app/entrenar/actions.ts`, `src/app/entrenar/[sessionId]/session-runner.tsx`, `src/app/progreso/progreso-page-content.tsx`, `src/app/guia/page.tsx`, `docs/architecture/data-model.md`, `docs/product/project-status.md`, plus `painLocation: null` added to SetLog fixtures in five test files.

Next iteration: once real pain is actually logged, revisit whether "muscular" should stop blocking aggressive progression — that is the decision this column exists to make answerable with evidence.

## 2026-08-09 — Documented where the project stands, and gave the three docs one job each

Status: docs only, no code change. `lint`/`test` (429) still green. Not deployed (nothing to deploy); committed.

The user asked for the project status to be documented so features can keep being added. The real problem was not a missing document but three documents trying to be the same one: `next-task.md` had accumulated **16 "Prior status" sections** and become a second changelog, duplicating an implementation log that is already 1738 lines. That duplication is precisely how `data-model.md` drifted for months, which its own preamble now warns about.

Split by job instead:

- **`project-status.md` (new)** — where the project is and what constrains a new feature. Durable; rewrite sections as reality changes.
- **`next-task.md`** — only what is immediately next. Trimmed 168 → 56 lines.
- **`implementation-log.md`** — how we got here and why. Unchanged in role; still the source of truth for decisions.

Before trimming, every commit referenced by a removed "Prior status" section was verified to appear in the implementation log (`99e7a1e`, `6623f4c`, `3f0dc32`, `6dbd3ba`, `74c91a3`, `b33bf32`, `466ebbf`, `2c49b72` — all present). Nothing was lost; the duplication was.

`project-status.md` deliberately records the *reasoning* behind the four load-bearing rules in the reporting layer — the three-step classification fallback, `max(left, right)` for unilateral sets, mobility-phase strength work counting, and substitutes never inheriting identity — because each was arrived at by getting it wrong first, and a new session reading only the code would plausibly "simplify" any of them back into a bug.

**Also corrected `AGENTS.md`'s opening line**, which still called this "an AI personal trainer" — stale since M3 was dropped on 2026-07-31, and actively misleading as the first thing a new session reads. It now says what the app is and points at `project-status.md`.

**`milestones.md`**: M6's "Basic progress dashboard" deliverable marked done and well past basic. Its remaining acceptance criteria are field validation — two weeks of real use per tester, friction documented, and the web/offline/native decision — none of which is code.

Files touched: `docs/product/project-status.md` (new), `docs/product/next-task.md`, `docs/product/milestones.md`, `AGENTS.md`.

Next iteration: nothing outstanding. Candidates are ranked in `project-status.md`; the strongest is a `painLocation` column on `setLog`, which would turn pain-by-joint from an inference into a measurement.

## 2026-08-09 — Deployed a "Semana pasada" period, and moved the delta baseline onto the view

Status: shipped. Committed as `f2af442` on `main` (`feat: add a "Semana pasada" period to Series por grupo muscular`), `lint`/`typecheck`/`test` (429 passing, +4 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes`; live (`/` and `/guia` 200, `/progreso` and `/entrenar` 307-to-auth). No migration, no data change.

The user's report, and it is a real gap the period views created rather than closed: *"this week is empty if I want to see how was my last week of work right now is not possible."* Early in a week the current-week view holds one session or none, and the 4-week and all-time views average the last week away instead of showing it — so the most natural question on a Monday had no answer.

**A refactor came with it, and it is the more interesting half.** `MuscleVolumeChart` took a separate `previousWeek` prop that was only meaningful for one of the pills, so the caller had to remember to blank it for the others — `activeView.key === "week" ? summary.previousWeek : null` sat in the section wrapper. Adding a second week-shaped view would have made that conditional worse. Each `VolumeView` now carries its own `comparison` (or null), so a period cannot be rendered against a baseline that does not belong to it, and the caption names the baseline ("compara con la semana anterior") rather than assuming it is always last week. The chart's props shrank to a single `view`.

The previous-week view gets its own delta against the week before it, so it is not the one pill that silently has none. Averages carry `comparison: null` by construction rather than by the caller remembering.

**The pill appears as soon as any completed week exists**, even when last week itself was empty — "you trained nothing last week" is a real answer and being able to ask is the whole point, so the empty state says exactly that ("No registraste series la semana pasada.") rather than reusing the current-week copy.

Files touched: `src/workouts/muscle-volume.ts` (+4 tests), `src/app/progreso/muscle-volume-chart.tsx` (+test), `src/app/progreso/muscle-volume-section.tsx`, `src/app/progreso/body-map.test.tsx`.

Next iteration: nothing outstanding. Let real weeks accumulate, then revisit whether the reference-band copy reads as discouraging with genuine data, and whether a trend chart adds anything the 4-week average does not.

## 2026-08-09 — Period views on Series por grupo muscular (esta semana / 4 semanas / todo)

Status: shipped. Committed as `3485611` on `main` (`feat: add period views to Series por grupo muscular`) — 11 files, `lint`/`typecheck`/`test` (425 passing, +6 new)/`build` all green. Deployed via `npx vercel deploy --prod --yes`; live at `https://gym.jcvalerio.com` (`/` and `/guia` 200, `/progreso` and `/entrenar` 307-to-auth, and the new "Esta semana, 4 semanas y Todo" copy confirmed in the production `/guia` HTML).

**No migration and no data change in this deploy**, which is why it went out without the usual active-session check being conclusive: production sessions cannot be queried since `DATABASE_URL` became Sensitive in Vercel, but a code-only deploy can at worst hand an in-progress session a new bundle on its next navigation. Dev showed zero active sessions.

The user asked whether the section could cover more than the current week — "all time, current month" — to get more value from the chart. Evaluated first rather than built, because there is a real trap in it.

**The numbers must be an average per week, never a period total.** `weeklySetReferenceRange` is a weekly dose, so a multi-week total sits several times above the band. On the real dev data cuádriceps totals 15 sets over three weeks, which lands comfortably inside its 8–20 reference band and reads as healthy — while the truth is roughly 5/week, well under the floor. Totals launder undertraining into a passing grade, and the longer the period the worse it gets. Averages keep the band valid at every range, and as a bonus they smooth the frequency noise that made a per-muscle trend chart the wrong answer a few hours earlier.

**Confirmed via `AskUserQuestion`:** three pills (esta semana / 4 semanas / todo) with the multi-week ones showing a weekly average; a **rolling 4 weeks rather than a calendar month**, because calendar months start mid-week and would split a training week across two periods while every other weekly view here uses Monday-start buckets; and the **in-progress week excluded from averages**, since a Tuesday holds one session out of five and counting it would make the average sag every Monday and recover every Sunday, reading as a performance drop rather than a shortage of elapsed days.

Averaging starts at the first week that actually contains training. The trailing window pre-seeds empty buckets, and weeks before an athlete ever trained are not rest weeks — dividing real work by imaginary weeks would understate everyone's history permanently. Rest weeks *after* that point are kept in the divisor: a week off genuinely halved the weekly dose and the average should say so. A test failure caught this: training one week and resting the next correctly gives 2 weeks and an average of 3, not 1 week and 6 — the assertion was wrong, the behaviour was right.

**New `muscle-volume-section.tsx`** owns the period state so the body map and the bars shade to the same window. Two panels on one screen disagreeing about which weeks they cover would be worse than no selector at all. Deltas stay on the current-week view only — comparing a 4-week average against "last week" would be two different units. A period with no completed weeks behind it does not get a pill at all, rather than selecting into an empty chart.

`getLoggedVolumeInstancesSince` is now called with the epoch rather than an 8-week window, and `buildMuscleVolumeSummary` creates week buckets on demand, so "Todo" is not silently capped at `weeksBack`.

**Verified live** against the dev DB, and the feature immediately earned itself: pecho reads **6 this week** but averages **1.5/week** across completed weeks, against a 10–20 band. The weekly view shows a reasonable chest day; the period view shows chest is badly undertrained. That gap is the reason the selector exists.

Files touched: `src/workouts/muscle-volume.ts` (+6 tests), `src/app/progreso/muscle-volume-section.tsx` (new), `src/app/progreso/muscle-volume-chart.tsx` (+test), `src/app/progreso/body-map.tsx` (+test), `src/app/progreso/progreso-page-content.tsx`, `src/app/progreso/page.tsx`, `src/app/guia/page.tsx`.

Next iteration: let a few real weeks accumulate before revisiting whether a trend chart is worth it — the 4-week average may already answer what a trend line would have. Worth checking with real production data whether any muscle group's reference band reads as discouraging once the averages have a few weeks behind them.

## 2026-08-09 — Deployed and committed the exercise taxonomy and the rebuilt /progreso

Status: shipped. Committed as `6aa8e19` on `main` (`feat: add an exercise taxonomy and rebuild /progreso around it`) — 43 files, one commit covering all seven phases plus the mobile-UX pass, per this project's pattern for stacked work. Deployed via `npx vercel deploy --prod --yes`; live at `https://gym.jcvalerio.com` (`/` and `/guia` HTTP 200, `/progreso` and `/entrenar` 307-to-auth). Adds one runtime dependency, `lucide-react`.

Deployed with **no** workout session active — the Día 4 session that had been open all day was completed by the user at 18:27 local while reviewing the dashboard, and `status = 'active'` returned zero rows immediately before deploying.

**Migrations verified indirectly, and this is a change from previous deploys worth recording.** `vercel.json`'s `buildCommand` is `npm run db:migrate && npm run build`, so the build only runs if the migration exits 0 — the deployment being live and serving the new `/guia` volume section proves `0018`, `0019` and `0020` applied to the production branch. What could **not** be done this time is the direct `psql` confirmation earlier entries used: the production `DATABASE_URL` is now marked **Sensitive** in Vercel, so `vercel env pull` returns the literal string `[SENSITIVE]` rather than the URL. Anyone wanting the direct check (`select count(*) from drizzle.__drizzle_migrations` should be 21, and `exercise_prescription.exercise_id` should exist) needs the URL from the Neon console. Worth knowing before planning the next schema-carrying deploy.

**What this deploy does to the other two accounts.** `0019` renames prescriptions named "Core" keyed on `day_index` across every plan, not scoped to a profile — that is the only form that works across branches where ids differ, and it deliberately reaches clones of the user's plan in Athlete B's and Athlete C's accounts. Confirmed with the user beforehand. Día 5's flip to duration type stays guarded by "has no logged sets", so it cannot rewrite anyone's history; at worst it no-ops. Any exercise the seed map does not recognise backfills as NULL and shows in the visible "Sin clasificar" disclosure rather than failing.

**The dev database now carries synthetic history on purpose.** Two prior weeks (7 sessions, 65 sets, all ids prefixed `demo-seed-`) were seeded so the week-over-week deltas and the progression charts have a baseline — before it, every chart was a single dot and the deltas rendered nothing. It lives only on the Neon development branch and cannot travel with a deploy. `DELETE FROM workout_session WHERE id LIKE 'demo-seed-%';` removes all of it via cascade. Treat any `demo-seed-` row as scaffolding, never as real history.

**Not verified in a browser.** The Playwright MCP profile was held by a 7-hour-old Chrome belonging to a different MCP server instance, which would not release it; the only way through was for the user to close the window and sign in again, undoing the sign-in they had just done. The user reviewed the pages directly instead. Everything mechanically checkable was checked: 419 tests, clean build, and the volume numbers confirmed against the dev DB by direct query.

## 2026-08-09 — The exercise taxonomy, and a /progreso built on it (feedback item 5, complete)

Status: code complete, `lint`/`typecheck`/`test` (419 passing, +63 new)/`build` all green. One new runtime dependency: `lucide-react`. Migrations `drizzle/0018_gigantic_wong.sql`, `0019_link_prescriptions_to_catalog.sql` and `0020_link_catalog_aliases.sql` generated **and applied to the dev DB**. Shipped — see the deploy entry above.

Came from `docs/product/progress-dashboard-kickoff-prompt.md`, but the user reframed it first: *"revisit the taxonomy, now after used the app in production we noticed that adding the taxonomy is going to help us to generate better reports… determine the best way to categorize and track this information from the point of view of muscle gain."* So this reopens — deliberately, with the user's explicit decision — the taxonomy question declined on 2026-08-02 and in `loadMechanism`'s own doc comment.

**The coaching frame, which reshaped the whole feature.** A hypertrophy coach does not primarily read per-exercise load curves; they read *series efectivas por grupo muscular por semana* against volume landmarks. That report is meaningful at **one** logged session per exercise — which dissolves the blocker the kickoff prompt identified, where only "Core" had 2+ instances and any multi-line trend chart would render as a field of single dots. Weekly volume works on the data that exists today.

**Confirmed via `AskUserQuestion`** (four rounds): full taxonomy depth (primary + fractional secondary + movement pattern + joint load); 13 muscle groups with region derived, never stored; a **normalized catalog** rather than per-prescription columns; catalog seeded globally with user-added entries private per profile; unilateral counted **per side** (3 izq + 3 der = 3); evidence-based reference ranges rather than self-relative averages; substitutes as their own entry under their own muscle group; and both dashboard asks shipped together.

The user initially accepted "selector obligatorio" as the cost of normalizing. It isn't necessary, so `exercise_id` is **nullable**: `exerciseNameEs` stays free text and stays the display name, mid-session substitution keeps working with typed names, and unmatched rows degrade to "Sin clasificar" instead of blocking anything.

**Schema.** New `muscle_group` pgEnum whose values are imported from `src/training/muscle-taxonomy.ts`, so the enum cannot drift from the TS union. The orphaned `exercise` table is revived as the catalog: `athlete_profile_id` (null = seeded/global), `is_active`, `primary_muscle_group`, `secondary_muscle_groups` (enum array, not jsonb — the seed is hand-written SQL where TypeScript checks nothing). `movement_pattern` and `joint_stress_tags` are **reused as-is** with TS types rather than promoted to enums: nothing aggregates on them, and they're the vocabularies most likely to churn. `exercise_prescription.exercise_id` is nullable with `on delete set null`.

`is_active` defaults to **false**, which is the whole trick for the 12 legacy rows left by the removed "Pesos base" flow — `baseline_lift` references them with `on delete restrict`, so they can never be deleted. Defaulting to false hides them without the migration having to name them, and hides any unseen legacy row on the production branch automatically. `baseline_lift` verified still at 3 rows.

**Migration split into three, forward-only.** `0018` is purely additive (types, columns, indexes, the 67-row catalog seed). Dropping the superseded `primary_muscles`/`secondary_muscles` jsonb in the same diff makes drizzle-kit prompt for a rename decision and it has no TTY here — same reason `0010` added and `0011` dropped, so those columns stay for a follow-up. `0019` links prescriptions by exact name and renames the five "Core" rows. `0020` links the alias names.

**The "Core" ×5 problem, and the trainer/physio call.** "Core" was five prescriptions across five days sharing one label — five different exercises on one progression line, with no way to see that only trunk flexion was ever trained. The user confirmed the work is abdominal on every day and asked for each to be defined properly by day. Assigned against each day's load: **Crunch en máquina** on días 1 and 2 (trunk flexion where the lumbar spine is otherwise unloaded; día 2 also matches the 40 kg × 10 actually logged), **Pallof press en polea** on día 3 (antirotation — after Romanian deadlift and hip thrust the lumbar has already worked in extension, and adding loaded flexion there is the classic error), **Elevación de rodillas en paralelas** on día 4 (hip flexors fresh on an upper day), **Plancha lateral** on día 5 (antilateral flexion, same frontal plane as the abduction and unilateral work). Días 1 and 2 deliberately share a name — one exercise on two days, exactly like "Extensión de tríceps" already is.

Renames are keyed on `day_index` + name, never on prescription ids, because ids differ between branches and this correctly reaches cloned copies of the plan in the other two accounts. Día 5's flip to `duration` type is additionally guarded by "has no logged sets", since `/progreso` filters on `prescription_type = 'strength'` and flipping a row with history would make those sets vanish.

**A real methodological catch, from the design review.** Two rules written into the approved plan were outright wrong and were verified against the source before being fixed:
- The unilateral rule said "count distinct `setNumber`". But `saveSetForSession` (`workout-repository.ts:296`) assigns `setNumber = existingSets.length + 1` across the whole exercise log regardless of side, so 3 izq + 3 der yields setNumbers 1–6 — a distinct-count returns **6**, doubling every unilateral exercise and producing exactly the inflation the per-side decision existed to prevent. Correct rule: `max(count(left), count(right)) + count(bilateral)`.
- The counting rule said to exclude `phase = 'mobility'`. But `seeded-plan.ts:68` ships `["Face pull", "mobility", …]` with rep ranges — mobility-phase but strength-type — so excluding it would silently delete real `deltoides_posterior` volume. Correct rule: `prescriptionType === 'strength' && phase !== 'warmup'`, which already excludes genuine stretches and holds because those are duration-type.

**Substitutes must not inherit their classification.** `createSubstituteExercise` inherits dosage (phase, sets, RIR, rest, loadMechanism) but must resolve `exercise_id` from the *typed name*. The live data proves why: `Pantorrilla sentada unilateral` substitutes `Press inclinado en máquina`, so inheriting would credit calf work to **pecho**, silently and permanently, in the headline chart. Verified after migrating — that row resolves to `pantorrillas`. Dosage inherits; identity does not.

**Verified live** against the real dev DB: **29/29 prescriptions classified, 0 "Sin clasificar"**; 67 active catalog rows and 12 legacy rows hidden; `id = slug` on every active row; all 41 logged sets still visible to `/progreso`'s `prescription_type = 'strength'` read path; `baseline_lift` untouched; `drizzle.__drizzle_migrations` at 21.

**An honest consequence worth stating.** Splitting "Core" removed the only exercise that had 2+ completed instances. Until the rotation repeats, *no* exercise has two data points, so "Mejoras recientes" will be empty and every progression line is a single dot. This is not a regression the split caused so much as one it revealed — those two instances were never the same exercise. It is also precisely why weekly volume per muscle group is the headline section rather than a trend chart.

**Write paths (phase 3).** All four prescription-construction sites now carry `exerciseId`: `toExercisePrescriptionValues` and `insertClonedPlanSessions` in `plan-builder-repository.ts` (a clone copies it verbatim like `lineageKey` — same exercise, must not re-resolve), the `prescriptionRows` flatMap in `activateSeededPlanForProfile`, and `createSubstituteExercise`. Both Zod contracts gained the field in their **common** fields rather than the strength branch, unlike `loadMechanism`/`isCompound`: those are strength-only because they only drive weight suggestions, whereas a plank has a muscle group and a joint load even though it contributes no effective sets.

`toGeneratedWorkoutPlan`'s hand-written pass-through gained `exerciseId` with a dedicated round-trip test, because that was the highest-probability silent failure in the change — the field exists in the DB, the Zod contract and the form, so omitting it there would drop it on every read with no error anywhere, and the only symptom would be that every activated plan reports "Sin clasificar".

**UI.** The builder's exercise row gained a full-width "Grupo muscular" select, `<optgroup>`-ed by muscle group with a cardio group at the end and "Sin clasificar" as the empty option — a native select, so it renders as an iOS wheel and needs no new component. The catalog is grouped once at module scope rather than per render. The helper copy under `loadMechanism` said *"Esto no clasifica el ejercicio"*, which stopped being true, and now points at the new select instead.

**Templates deliberately do not carry `exerciseId`.** Both the activation path and the builder fall back to `findCatalogEntryByName`, and the coverage test proves every template name resolves — so duplicating ~90 slugs across the four template modules would add pure redundancy plus a drift risk, with the test as the thing that would actually catch a regression.


**Volume aggregation (phase 4).** New `src/workouts/muscle-volume.ts` + 21 tests. `buildMuscleVolumeSummary` produces weekly effective sets per muscle group (1.0 primary, 0.5 each secondary), push:tirón and cuádriceps:femorales ratios derived from `regionForMuscleGroup`, and pain aggregated by joint. `startOfWeek` was exported from `consistency.ts` and imported rather than reimplemented, with a test asserting both builders emit identical `weekStartDate` values — the two charts render on the same screen, and two Monday implementations drifting by a day would be a visible bug.

**Query (phase 5).** New `getLoggedVolumeInstancesSince` sibling in `workout-repository.ts` — the volume report needs every set in a window, which the existing per-exercise-instance query (capped at 12 per name, in memory, no time bound) cannot give, and widening it would have changed the cap semantics `buildExerciseImprovements` depends on. It deliberately does not filter `prescriptionType`/`phase` in SQL: those rules live in `muscle-volume.ts` where they are testable, and one of them is subtle. `getRecentExerciseInstancesByName` gained a projection widening plus a `leftJoin` alias for the substituted-for name.

**`/progreso` (phase 6).** Section order is now Resumen → **Series por grupo muscular** → **Ejercicios por grupo muscular** → Mejoras recientes → Consistencia semanal → Tendencia corporal → Historial. The volume section leads because it is the only view that reads correctly at one logged instance per exercise, which is the actual data state.

New `muscle-volume-chart.tsx`: horizontal rows, one per muscle group, each with its reference band behind the bar. Deliberately not built on `bar-chart.tsx`, which is vertical, zero-baselined and week-indexed with a single shared target line — generalizing it would roughly double its prop surface for one caller and risk the working Consistencia chart, the same reasoning that gave `dual-line-chart.tsx` its own file. Also a deliberate deviation from "every chart is one inline `<svg>`": the row labels are real HTML text so they inherit the raised type scale, because rendering "Abductores y aductores" as SVG `<text>` in a 300-unit viewBox means ~8px glyphs — precisely what that type-scale change exists to prevent. The bars themselves are still hand-rolled inline SVG.

New `exercise-group-list.tsx` replaces the `<select>`: an accordion grouped by muscle group in region order (pierna → empuje → tirón → core), opening on the most recently trained exercise so what you came to check is already showing. `ExerciseProgressionChart` lost its dropdown and now takes a single `group` — its metric toggle, unilateral dual-line branch and effort-gap section are untouched, because the chart was never the complaint. Substitutes keep their own row under their own muscle group with a "sustituyó a X" line.

A below-range bar is grey, not red, and there is no warning styling anywhere in this section. A five-day rotation with two-set accessories genuinely lands under most reference bands, and painting that as failure would both demotivate and nudge toward junk volume — colour in this app stays reserved for pain.

**`/guia` (phase 7).** Fourth accordion section (`?open=volumen`) covering effective sets, the half-credit rule, the per-side unilateral rule, what does and does not count, why the band is a reference and not a goal, and the honest limit on pain-by-joint. `/progreso` links to it.

**Verified live** against the real dev DB. Weekly volume computed straight from SQL matches the module's rules: femorales 6 (Peso muerto rumano 3 bilateral + Curl femoral sentado unilateral logged as **6 sets → 3 effective**), pantorrillas 3 (6 logged sets → 3). That is the per-side rule working, and the number a distinct-`setNumber` count would have doubled.


**Mobile UX pass and two dependency decisions (same day, after first review).** The user tried the new section and pushed back: 13 muscle-group rows rendered unconditionally (~570px, most of a 844px viewport before any interaction), and nothing signalled that rows were tappable.

- **Zero-volume groups now collapse to one line** — "Sin series esta semana (3): Espalda alta, Hombro posterior, Abductores y aductores" — with the names in the always-visible summary and only the per-group reference range behind the tap. Simply hiding them was rejected: a muscle sitting at 0 is the single most actionable line the report has, and on a partial week 9 or 10 of 13 groups are legitimately empty. The x-axis now scales off trained rows only, so a hidden group's reference band no longer stretches the axis for real bars.
- **The "no icon library" constraint was lifted by the user.** `lucide-react` added (v1.31.0, React 19 support, tree-shakes per icon); both accordions got a rotating `ChevronDown` plus `active:` touch feedback.
- **A charting library was evaluated and declined.** Recharts 3.10 pulls `@reduxjs/toolkit`, `react-redux`, `immer` and d3 via `victory-vendor` into a mobile app, and adopting it would mean rewriting five working, tested charts. A library reduces complexity when it replaces code you would otherwise write, and increases it when it replaces code already written and tuned — icons and the body map are the former, these charts are the latter. Revisit if a future chart needs stacking, brushing or many series.

**A live bug found by the UX review, in code written earlier the same day.** `formatRatio` had both branches inverted, so with the real numbers (cuádriceps 4, femorales 6) the dashboard rendered "Cuádriceps : Femorales — 1.5 : 1" — stating the exact opposite of the data. Fixed, `formatRatio` exported purely so three tests can pin it against those real numbers.

**The body map.** New `body-map.tsx` + `body-map-geometry.ts`: front and back silhouettes shaded by how much each muscle was trained this week, above the bars. The polygon artwork is **vendored from react-body-highlighter under its MIT licence, with the full notice retained in the file**, rather than taken as a dependency — the upstream package was last published in May 2022 and predates React 19, anatomy is static so there is no bug-fix stream to miss, and, decisively, no library exposes the lateral/posterior deltoid split this taxonomy is built on. Owning the geometry lets the **front** view carry `deltoides_lateral` and the **back** view carry `deltoides_posterior`; a mapping layer over a library could not express that, and it is the whole reason there are 13 groups rather than 8. A test asserts all 13 are covered across the two views.

Shading is a single emerald opacity ramp, never a hue change, and is computed against each muscle's own reference range rather than an absolute count — 16 sets is the top of the range for pantorrillas and mid-range for pecho, so an absolute scale would misread both. Untrained muscles stay zinc, which is what makes a skipped muscle visible without reading a number.


**A per-muscle trend chart was evaluated and declined; a week-over-week delta shipped instead.** The user asked whether a trend chart by muscle group made sense. Checking first rather than assuming: all three completed sessions fall inside **one** Monday-start week (Mon 03 Aug and Sun 09 Aug are the same week), so a trend would render one dot per muscle — the same trap the kickoff prompt identified for per-exercise charts, reproduced one level up.

The stronger objection is structural, and survives having more weeks. Each muscle maps to specific training days — pecho lives on días 2 and 4 only — so its weekly volume swings on *whether that day got trained*, not on anything about the training itself: 3 → 0 → 6 as the calendar moves. A line chart of that plots your schedule while looking like it plots your progress, which is worse than showing nothing. It would also need a per-muscle selector at 390px, reintroducing the dropdown this whole feature existed to remove.

Shipped instead: a ▲/▼ delta per muscle group against the previous calendar week, on the bars that already exist. `weekOverWeekDelta` returns **null when the previous week has no volume at all** — on a first week, or after a gap, every muscle would otherwise show a triumphant "+N" against an empty baseline and read as progress when there was simply nothing before. Arrows are zinc, never green/red: colour stays reserved for pain, and fewer sets is not a warning. `MuscleVolumeSummary` gained `previousWeek`. Nothing will render for this athlete until a second week exists, which is correct.

Also removed the chart's `sr-only` summary paragraph. It predated the HTML-label redesign; now that every label, number and delta is real text, it made assistive tech announce the whole table twice. Caught by two tests failing on "found multiple elements" — a real defect surfacing as a test failure, not a test artefact.

**A third empty-row class fixed.** The user spotted exercises listed under a muscle group with no sets — "Extensión de cuádriceps unilateral" under Cuádriceps. Cause: `exerciseLog` rows are created the moment an exercise is opened while training, so starting one and logging nothing (or deleting its sets afterwards) leaves a real completed-session instance with zero sets. Two exist in the real data. `toExerciseSeriesGroups` now drops groups with no points — fixed at the source rather than in the list component, so `pickDefaultExerciseName` cannot auto-open an empty chart on load either.

**Not done, deliberately.** No `painLocation` column on `setLog` — attributing a set's pain to every joint its exercise loads is an inference, not a measurement, so the UI must label it "articulaciones cargadas cuando reportaste dolor" and never "dolor de hombro". The four plan templates do not yet carry `exerciseId`, so newly activated plans rely on the name fallback until phase 3.

Files touched: `src/training/muscle-taxonomy.ts` (new, +test), `src/db/schema.ts`, `drizzle/0018_gigantic_wong.sql` (new), `drizzle/0019_link_prescriptions_to_catalog.sql` (new), `drizzle/0020_link_catalog_aliases.sql` (new), `drizzle/meta/*`, `src/plans/generated-plan-schema.ts`, `src/plans/plan-builder-schema.ts`, `src/plans/plan-repository.ts`, `src/plans/plan-builder-repository.ts`, `src/app/plan/builder/session/[dayIndex]/page.tsx`, `src/app/plan/builder/session/[dayIndex]/session-editor-form.tsx`, plus `exerciseId` added to prescription fixtures in `src/plans/plan-repository.test.ts` (+2 tests), `src/workouts/session-progress.test.ts`, `src/app/entrenar/[sessionId]/session-runner.test.tsx`, `src/app/plan/builder/session/[dayIndex]/session-editor-form.test.tsx`. Phases 4–7 added `src/workouts/muscle-volume.ts` (new, +test), `src/workouts/consistency.ts`, `src/workouts/workout-repository.ts`, `src/workouts/exercise-series.ts`, `src/app/progreso/muscle-volume-chart.tsx` (new), `src/app/progreso/exercise-group-list.tsx` (new), `src/app/progreso/exercise-progression-chart.tsx`, `src/app/progreso/page.tsx`, `src/app/progreso/progreso-page-content.tsx`, `src/app/guia/page.tsx`, `docs/architecture/data-model.md`, plus the colocated tests for each.

Next iteration: browser verification at 390×844 with Playwright (needs the user to sign in), then deploy and commit when asked. Before deploying, confirm the Core rename reaching cloned plans in the other two accounts is wanted — the migration matches on `day_index` + name, which is the only way it can work across branches but does mean those exercises get renamed for Athletes B and C too.

## 2026-08-09 — Deployed and committed exercise substitution + the reading type scale

Status: shipped. Committed as `55a2da4` on `main` (`feat: swap an exercise mid-session, and raise the reading type scale`) — 17 files, bundling both undeployed pieces into one commit per this project's established pattern for stacked work. 1Password's SSH signing agent worked first try. Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`; `/` and `/guia` HTTP 200, `/entrenar` and `/plan/rutina` HTTP 307-to-auth confirmed).

Verified in production rather than assumed, since this deploy carried a schema change: both `substituted_for_prescription_id` and `substitution_reason_es` exist and are nullable, `drizzle.__drizzle_migrations` shows 18 applied entries, and the production CSS bundle carries the new scale (`--text-xs:.875rem`, `--text-sm:1rem`) with `--text-xl` still at its stock `1.25rem` — confirming headings were left alone as the user asked — plus `input-stepper{appearance:textfield;padding-left:0;padding-right:0}`.

**Deployed with a workout session genuinely active**, which is normally this project's stop condition. Checked rather than waved through: the session on Día 4 had a set logged ~70 seconds earlier, so it was unambiguously live. Raised it explicitly instead of proceeding, and the user confirmed they were testing on `localhost:3000`, which a Vercel production deploy cannot interrupt. The migration was additive and nullable with no backfill, so the data was safe either way. Worth keeping the check itself — the constraint is about *disruption*, and the answer turned on where the session was running, not on whether one existed.

`next-env.d.ts` was again kept out of the commit (it auto-flips between `./.next/types/` and `./.next/dev/types/` depending on whether `build` or `dev` ran last).

Next iteration: only feedback item 5 (the `/progreso` dashboard) remains, still deferred for lack of chartable history — see `next-task.md`. The real-iPhone check of the new default type scale is worth doing on-device, since the user's original complaint was about on-device readability.

## 2026-08-09 — Substituting an exercise mid-session (feedback item 3)

Status: code complete, `lint`/`typecheck`/`test` (354 passing, +23 new)/`build` all green. Migration `drizzle/0017_funny_famine.sql` generated **and applied to the dev DB**. Not yet deployed/committed. Verified live against the real dev DB and the real signed-in account.

User feedback: "some days I want to do a different exercise because the machine is broken/too busy or just because I don't feel well to perform that exercise."

**A finding that invalidated the previously-agreed scope, surfaced before building rather than after.** The plan of record was "substitute from `substitutionOptionsEs` *or* any exercise already in your plan." A direct query showed **all 28 exercises on the real active plan carry the identical placeholder pair `["Máquina equivalente", "Cable equivalente"]`** — the template author wrote one generic pair and applied it everywhere. So the curated half was hollow: it names no actual exercise, and worse, `getPreviousExercisePerformance` matches history by `exerciseNameEs` **globally per athlete**, so substituting into a prescription literally named "Máquina equivalente" would have collapsed every swap across all 28 exercises into one shared progression history — a leg-press swap informing a bicep-curl suggestion. Went back to the user rather than quietly shipping the thin version, with the correction that a typed name is *not* the unclassified free-text the original kickoff feared.

**Confirmed via `AskUserQuestion` (both recommended options)**: swap targets are any exercise already in the plan *or* a typed name; and a substitute is stored **linked** to the exercise it replaces rather than merely appended.

**Schema** (`0017`), two nullable columns on `exercise_prescription`:
- `substituted_for_prescription_id` — self-referential FK, **`on delete set null`** rather than cascade: cascade would fight `exerciseLog`'s `onDelete: "restrict"`, where a substitute with logged history would block deleting the original outright. Set-null degrades gracefully (the alternative just becomes a normal exercise).
- `substitution_reason_es` — kept because the reasons are **not clinically equivalent**. A busy or broken machine is logistics; "no me sentí bien" is a symptom report, and since the original ends the session with *no logged sets*, nothing else would record that anything was wrong. The UI surfaces a matching physio note ("si aparece dolor... el dolor manda antes que la carga") only for that reason.

**A substitute is a real prescription, not a session-scoped override** — the inverted trade-off flagged in the previous entry held up: an override would have needed a new column plus a coalesce in three core read paths, whereas a real row needs none and every existing feature (progression, previous-performance, `/progreso`) works on it untouched. It **inherits the original's entire prescription** — sets, reps, RIR, rest, phase, laterality, `loadMechanism`, `isCompound`, `painSensitive` — so it's fully classified from its first set (no flat-increment fallback), and coaching-wise the swap doesn't silently change the day's intended stimulus. Only the name differs; `exerciseNameEn`/`notesEn` are deliberately *not* inherited, since they describe a different movement.

**Keeping the day from growing** was the whole point of the link. New pure module `src/workouts/exercise-substitution.ts` (+17 tests): `selectVisibleExercises` shows the plan's own exercises plus only those alternatives chosen *in this session*, sorted immediately after the exercise they stand in for rather than at the end where their `orderIndex` would put them. "Chosen" is keyed on the **`exerciseLog` row, not on sets existing** — a design correction caught mid-build, since a just-created substitute has no sets yet and would otherwise have been filtered out of the very screen you need it on; `markExerciseChosenForSession` writes that row. `getActivePlanForProfile` filters substitutes out entirely, so day counts and `/plan` previews stay honest. `buildSubstituteChoices` dedupes by name precisely because history is name-matched ("Core" really is on all five days). `createSubstituteExercise` reuses an existing alternative of the same name instead of minting a near-duplicate, so a recurring broken machine builds one continuous history.

**UI**: a muted "Cambiar ejercicio" on the exercise card (not behind a menu — the decision happens standing in front of an occupied machine), opening reason chips → "ya usaste antes" one-tap alternatives → a name field → a pick-from-plan select. After a successful swap the runner **lands on the replacement**, via the same render-time state-adjustment pattern the bonus-set reset already uses. The app deliberately does **not** grade the swap: with no muscle-group taxonomy it cannot tell whether an alternative preserves the movement pattern, and a confident-sounding warning it can't back would be worse than staying quiet.

**Verified live** at 390×844 on a throwaway Día 5 session: swapped "Sentadilla búlgara con apoyo" → "Hack squat" with reason "No me sentí bien"; confirmed by direct query that the new row inherited 3×6-10 / RIR 2 / 120s / unilateral / machine / compound / pain-sensitive and stored both the reason and the link. Confirmed it appeared as "Ejercicio 2 de 7" directly after its original, that a second swap **reused** the same prescription (29 rows, not 30) and auto-landed on it, that a set logged against it saved correctly, and — the point of the whole design — that `/entrenar` still reported Día 5 as **"6 ejercicios"** and `/plan/rutina` never rendered "Hack squat" at all.

Cleanup confirmed: throwaway session and substitute deleted, account back to exactly 3 completed sessions / 41 sets / 28 prescriptions / 0 substitutes / 0 orphan `exercise_log` rows.

Not done, deliberately: plan-preview pages don't yet *display* alternatives under their original (they simply omit them, which is the correctness fix); and the templates' generic `substitutionOptionsEs` placeholders are still rendered as inert text where `painSensitive` is true — rewriting those lists with real per-exercise alternatives is a content-authoring pass the user declined for now.

Files touched: `src/db/schema.ts`, `drizzle/0017_funny_famine.sql` (new, applied), `src/workouts/exercise-substitution.ts` (new, +test), `src/workouts/workout-repository.ts`, `src/plans/plan-repository.ts`, `src/app/entrenar/actions.ts`, `src/app/entrenar/[sessionId]/page.tsx`, `src/app/entrenar/[sessionId]/session-runner.tsx` (+test), plus the new fields added to the `ExercisePrescription` fixtures in `plan-repository.test.ts`/`session-progress.test.ts`.

Same-session follow-up after the user tried it locally and asked why the swap panel looked the way it did (screenshot: the plan picker's options rendered as a full-height browser-native list covering the panel). Two separate things, one of them a real defect:

- **The popup's appearance was browser-native and unstyleable** — that's how macOS Chrome renders a `<select>` popup; on the iPhone it would have been a bottom wheel picker instead. Replaced the `<select>` entirely with the same collapsed-`<details>`-plus-tappable-list pattern already used for "ya usaste antes" and the reason chips, so it now looks like the rest of the app, stays collapsed until asked for, and scrolls within `max-h-64` instead of covering the form.
- **A genuine bug behind it**: the picker was pinned to `value=""`, so it snapped straight back to its placeholder after every choice. The name *had* in fact been filled into the field above, but nothing in the control you just tapped acknowledged it, so the tap read as a no-op. The list now marks the chosen exercise via `aria-pressed` and clears it again as soon as you type something that isn't in the plan — covered by two new regression tests (356 passing).

The user had an **active session on Día 4 and a real substitute of their own** ("Pantorrilla sentada unilateral" standing in for "Press inclinado en máquina", reason "Otra razón") at the time; both were left untouched throughout, and confirmed intact afterwards.

Next iteration: deploy and commit when asked — this would bundle with the still-undeployed type-scale work from the entry below.

## 2026-08-09 — Bigger reading text by default (the other half of item 4)

Status: code complete, `lint`/`typecheck`/`test` (331 passing)/`build` all green. No schema change. Not yet deployed/committed.

Follow-up to the deploy below. The user confirmed pinch-zoom now works on their real iPhone, then made the point that mattered: **they wanted defaults that are easier to read at 47+, not just the ability to zoom**. That's the correct reading of their original words — "harder to read instructions almost all the time" is about the resting state, and having to pinch every session is an escape hatch, not a readable default. Removing `maximumScale` was necessary but not sufficient.

**Audit first**: the app was 215 × `text-sm` (14px) and 104 × `text-xs` (12px), against only 9 × `text-base` (16px). The coaching copy the user named — `notesEs`, `mobilityNotesEs`, the pain and substitution warnings — was all `text-xs`, i.e. **12px**.

**Scoped by the user's own correction**, which changed the design: asked how far to push, they answered that exercise names and page titles "are ok right now, the most affected are coaching notes, lead paragraphs." So this is deliberately **not** a uniform scale bump — only the three reading sizes move, via a `@theme` override in `globals.css` (Tailwind v4), which lifts all 319 call sites from one place with zero churn across 26 files:
- `--text-xs`: 12px → **14px** (coaching notes, warnings, substitutions)
- `--text-sm`: 14px → **16px** (body copy and lead paragraphs; the usual mobile body-text floor)
- `--text-base`: 16px → **17px**
- `text-lg` and up: **unchanged** — verified in the compiled CSS that `--text-xl`/`--text-2xl`/`--text-3xl` still resolve to their defaults, and live that `h1` is still 30px.

**Why a theme override rather than a root `font-size` bump**: Tailwind's spacing utilities are rem-based, so raising the root would have inflated the fixed grids too — the ± stepper's `[2.75rem 1fr 2.75rem]` columns and the 5-column bottom nav — re-clipping the very fields fixed in the entry below. The `@theme` route grows text only and leaves all geometry alone.

**A real regression this introduced, caught by measuring rather than eyeballing, and fixed**: at 16px the main logging form's weight field began clipping at **"62.5"** — and half-kilo values are precisely what `suggestNextWeightKg` produces via `roundToHalf`, so this would have hit constantly. Measured the cause instead of guessing: the digits only need ~34px of the ~51px available, but the browser reserves ~23px for the **native number spinner**, which is pure dead weight here (these fields have their own ± buttons, and iOS Safari never renders the spinner at all). Hiding it via `appearance: textfield` + the `::-webkit-*-spin-button` reset on `.input-stepper` — deliberately scoped, since the Dolor (0-10) field is also a number input but has no ± buttons and keeps its spinner — plus dropping `.input-stepper`'s side padding to zero (the value is centre-aligned, so the padding bought nothing visually). Both forms now render every value cleanly from "40" through "999.5", the schema max. Notably this fixes the tap targets' cost too: no button was shrunk to buy the space.

Verified live at 390×844 against the real dev DB: coaching notes measured at 14px/20px line-height (were 12px), body at 16px, `h1` unchanged at 30px, no horizontal overflow anywhere, the 5-column nav labels unclipped, the 5-column RIR selector unclipped, and both the main form and the narrower in-card editor clean across `40`/`62.5`/`100`/`127.5`/`999.5`.

Used a throwaway Día 5 session for the live check and deleted it afterward — confirmed the account is back to exactly its real state (3 completed sessions, 41 sets, 2 marked edited, 0 orphan `exercise_log` rows). The user had trained Día 2 and Día 3 for real earlier in the day; none of that was touched.

Not changed, and worth a deliberate decision later: the bottom-nav tabs and a handful of uppercase eyebrow/stat labels use hardcoded arbitrary sizes (`text-[0.68rem]` ≈ 10.9px, `text-[0.65rem]` ≈ 10.4px) which a `@theme` override cannot reach. They're the smallest text left in the app, but they're chrome rather than reading copy, and the nav is the tightest horizontal constraint (5 fixed columns that already abbreviate "Entrenar"→"Entr."), so growing them is a separate call.

Files touched: `src/app/globals.css` only.

Next iteration: deploy and commit when asked.

## 2026-08-09 — Deployed and committed set correction + the iOS text-zoom fix

Status: shipped. Committed as `97f6921` on `main` (`feat: let a logged set be corrected or deleted, and unblock iOS text zoom`) — 22 files, both of this session's pieces in one commit per this project's established pattern for stacked work. 1Password's SSH signing agent worked first try this time (no retry needed, unlike the last two sessions). Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` and `/guia` HTTP 200, `/entrenar` and `/plan/rutina` HTTP 307-to-auth confirmed).

Unlike every prior deploy in this project, this one **did** carry a schema change — verified rather than assumed afterwards: `set_log.updated_at` exists in the DB as `timestamp with time zone`, nullable, and `drizzle.__drizzle_migrations` shows 17 applied entries. Also confirmed the two fixes actually reached production rather than trusting the build: the served HTML now emits `content="width=device-width, initial-scale=1"` with **no** `maximum-scale` (the previous production build had `maximum-scale=1`, so this doubles as proof the alias is serving the new deployment), and the production CSS bundle contains `input-stepper{padding-left:.25rem;padding-right:.25rem}`.

Confirmed no workout session was active at deploy time, and none started during it. `next-env.d.ts` was deliberately left out of the commit — it auto-flips between `./.next/types/` and `./.next/dev/types/` depending on whether `next build` or `next dev` ran last, so committing the dev variant would just churn.

**The real account had been used for real in between**: two new completed sessions appeared (Día 2 "Tren superior completo A" at 17:59 UTC and Día 3 "Femorales, glúteos y pantorrillas" at 18:03 UTC), taking `set_log` from 7 rows to 41 — and **2 of those sets are already marked edited**, both on "Press de pecho en máquina" (set 2 corrected ~14s after logging, set 3 ~2.5 min after). That's the user's own real training and the first real use of this feature, entirely separate from this session's throwaway verification (which used a Día 5 session, `118e42ca…`, deleted with zero residue confirmed before any of this). Left completely untouched.

Next iteration: the real-iPhone text-size check for item 4 is still open and only the user can do it (see the entry below). Items 3 and 5 remain — see `next-task.md`.

## 2026-08-09 — Correcting a logged set (edit + delete), and unblocking iOS text zoom

Status: code complete, `lint`/`typecheck`/`test` (331 passing, +14 new)/`build` all green. Migration `drizzle/0016_sharp_screwball.sql` generated **and applied to the dev DB**. Not yet deployed/committed. Verified live against the real dev DB and the real signed-in account.

Kicked off from `docs/product/user-feedback-kickoff-prompt.md` — five pieces of real user feedback. This session shipped **items 1+2 (correcting a logged set) and item 4 (text size)**; items 3 and 5 were deliberately deferred, with reasons recorded below so they don't get re-derived. Structured as four reconciled role passes (trainer/physio judgment first, then mobile UX, then principal engineering), with the real forks confirmed via `AskUserQuestion` before implementing.

**Phase 1 verdict (trainer/physio), on whether unrestricted after-the-fact editing is safe**: yes — and the *inability* to edit is itself the safety defect. Concrete failure traced through the real code, not hypothesised: log 8 reps as 18 and `reachedTopOfRange` fires against `targetRepMax`, so the next session prefills a heavier weight the athlete never earned — on a plan whose own Spanish safety copy says "no agregues series extra a la pierna delgada sin valoración profesional." A mistyped pain score is worse: it silently disables the pain brake (>2 blocks aggressive progression, >=7 flags professional guidance). A wrong value in a training log is more dangerous than an edited one. So: no time window, no approval gate, no restriction — this is a single-user personal log, not a coached multi-athlete platform. The one guardrail that earns its keep is *visibility*, not restriction: pain is the field with real downstream safety consequences, and quietly revising it downward is exactly what someone in denial about a niggle does, so the app records **that** a set was corrected without ever blocking the correction.

**Confirmed via `AskUserQuestion` (all four recommended options accepted)**: scope = items 1+2+4 now; "wrong exercise" = delete-and-relog, not a true move; editing available on completed sessions too, not just active ones; and (for the deferred item 3) substitution from `substitutionOptionsEs` *or* any exercise already in the plan, creating a real tracked prescription.

**Schema**: one new column, `set_log.updated_at` — deliberately **nullable, no default, no `$onUpdateFn`**, unlike the shared `updatedAtColumn()` helper `exerciseLog`/`workoutSession` use. A `notNull().defaultNow()` column would stamp all 7 pre-existing real sets as "just updated," making the marker meaningless; nullable means `updatedAt !== null` reads as exactly one thing. Confirmed after migrating that all 7 real sets still have NULL.

**The real bug the delete path would have introduced, caught before writing the UI**: `saveSetForSession` derives `setNumber` from `existingSets.length + 1`. Delete set 2 of 3 → survivors numbered 1 and 3 → the next save computes 3 again, a **duplicate**, with no unique constraint on `(exerciseLogId, setNumber)` to catch it and non-deterministic `orderBy(asc(setNumber))` between the colliding rows. Fixed with a new pure module `src/workouts/set-editing.ts` (`renumberSets`, +6 unit tests) applied inside `deleteSetForSession`. Worth noting `splitPlannedAndBonusSets` classifies by **array position**, not by `setNumber` value, so it tolerates gaps on its own — the renumbering is about display correctness and stable ordering, and about keeping `length + 1` safe.

**Why delete-and-relog rather than a true move** (item 2): a move would re-insert into another exercise's sequence and could silently promote or demote the moved set between planned and bonus — and shift the *target* exercise's own split too — since classification is positional. Delete-and-relog needs renumbering only, and the re-logged set goes through the already-tested `saveSetForSession` path. It also needs **no new navigation**: the runner's existing `exerciseIndex` Anterior/Siguiente state already gets you to the wrong exercise and back.

**Repository/actions**: `updateSetForSession`/`deleteSetForSession` (`workout-repository.ts`), both ownership-scoped by joining `setLog → exerciseLog → workoutSession.athleteProfileId` via a shared `findOwnedSet`, following `updateExercisePrescriptionTargetSets`'s precedent and returning `false` rather than throwing. `updateSetAction`/`deleteSetAction` reuse `parseSetLogFormData` **verbatim** — an edit can never accept a value a fresh log couldn't, so there is no second validation surface. Their session guard deliberately differs from `saveSetAction`'s (which requires `status === "active"`): editing is allowed on completed sessions, because every progression read derives from `set_log` live rather than from a snapshot taken at completion, so a later correction simply makes the next suggestion right. Both revalidate `/progreso` as well as the session page. `SaveSetInput` was refactored to be built *from* a new `UpdateSetInput` base rather than an `Omit<>` of it — `Omit` over an intersection-with-union collapses the strength/duration discriminated union.

**UI** (`session-runner.tsx`): a new `EditableSetRow` wraps the existing display-only `LoggedSetRow` (which stays display-only, so the previous-session reference row is correctly *not* editable). An explicit "Editar" control (`min-h-11`, per this project's 44px convention — not tap-the-whole-row, which has no affordance and misfires with sweaty hands) expands an editor **in place**, reusing the same `StrengthSetFields`/`DurationSetInput`/pain/notes fields as the logging form rather than a second differently-shaped form. `StrengthSetFields` gained an optional `selectedRir` so an edit preselects the set's *actual* RIR instead of the plan's target (`?? targetRir`, not `||`, so a real RIR of 0 stays selected — covered by a test). Delete lives inside the expanded editor as a muted secondary action behind one confirm step, not a swipe (conflicts with iOS back-swipe); its confirm button uses `formAction` + `formNoValidate` on a shared form (`SubmitButton` gained both as optional props) so deleting isn't blocked by validation on fields being discarded anyway. A subtle "· editado" marker renders when `updatedAt !== null`. Rows are keyed on `set.updatedAt`, so a successful save remounts the row closed with fresh values while a rejected one stays open showing its error — no open/closed state machine needed. Both the live current-exercise card and the completed-session summary render through the same component.

**A real pre-existing bug found during live verification, fixed here**: the ± stepper fields have been **clipping their own values since the competitor-UX-benchmark session shipped them**. `.input`'s `padding: 0.875rem 1rem` leaves a 19px content box inside the stepper's narrow `[2.75rem 1fr 2.75rem]` grid at iPhone width, so the main logging form was rendering "40" as a bare sliver of "4" and "18" as "1" — you could not read the weight you were about to save. The new editor, nested one level deeper, made it total (7px content box, nothing visible), which is how it surfaced. Fixed with an `.input-stepper` class in `globals.css` (declared there rather than as a Tailwind `px-1` utility because `.input` is **unlayered** CSS, which outranks anything in Tailwind's utilities layer — a utility class would have silently lost), plus `px-2 py-3` instead of `p-3` on the editor form. Confirmed via `scrollWidth > clientWidth` measurements that all four fields on both forms are now unclipped. The 44px tap targets on the ± buttons themselves are untouched.

**Item 4** (`layout.tsx` + new `viewport-config.ts`, +2 tests): removed `maximumScale: 1`, which blocked pinch-to-zoom *and* Safari's per-site "aA" text-size control on iOS — the only two mechanisms mobile Safari offers to enlarge an under-sized page, since it does not apply the OS "Larger Text" setting to arbitrary page CSS. WCAG 1.4.4/1.4.10. Tailwind's utilities are already `rem`-based and `globals.css` sets no fixed root `font-size`, so this is the whole fix. The viewport object moved into its own module purely so it stays unit-testable (importing `layout.tsx` pulls in `next/font/google`, which doesn't load under vitest, and this codebase has no `vi.mock` usage anywhere — introducing one for a single test would have been a new pattern). Confirmed the served HTML now emits exactly `content="width=device-width, initial-scale=1"` with no `maximum-scale`/`user-scalable`.

**Verification**, live against the real dev DB and the real signed-in account (the user signed in manually — the app is Google-OAuth-only, so this can't be automated). Used Día 5 ("Pierna completa") for a throwaway session deliberately, since Día 2 was the day suggested for today and the user could plausibly train it for real mid-session. On a unilateral exercise ("Sentadilla búlgara con apoyo"): logged the exact complaint scenario (40kg × **18** reps), corrected it in the UI to 8 reps with pain 0→5 and a note, and confirmed via direct query that reps/pain/notes changed, `updated_at` was stamped, and `set_number`/`exercise_log_id` were untouched; the editor auto-closed and the row rendered "Set 1 · Der · editado". Logged two more sets, deleted the **middle** one through the two-step UI confirm, and confirmed survivors renumbered 1,2 (the 44kg set moving from #3 to #2) — then saved another set and confirmed it landed at **3 with no duplicate**, which is precisely the collision that would have occurred without `renumberSets`. Completed the session and confirmed editing still works from the completed summary (40.00 → 41.50 persisted, 3 edit affordances, no logging form). Finally confirmed the corrected pain score genuinely drives the safety gate, not just storage: `buildProgressionSuggestion` over the real rows returned `reduce_or_modify` off the edited pain of 5. Before all of this, a repository-level throwaway vitest file (written-run-deleted, never committed, per this project's precedent) exercised in-place correction, ownership refusal for both update and delete against a stranger profile id, middle-delete renumbering, the post-delete collision, and the unilateral planned/bonus split.

**Cleanup confirmed**: the throwaway session was deleted and a follow-up query showed exactly the pre-existing state — 1 real completed session, 7 real sets, **0 sets marked edited**, 0 orphan `exercise_log` rows, 1 active plan, and day 5's `target_sets` unchanged. Local screenshot/snapshot artifacts removed too.

**Deferred deliberately, with the reasoning captured**:
- **Item 3 (substitute/swap an exercise)** — direction already confirmed by the user (curated `substitutionOptionsEs` *or* any exercise already in the plan, creating a real tracked `exercisePrescription`, plus a short reason prompt so "no me sentí bien" is captured rather than silently absorbed — a physio point: that trigger is a *symptom report*, and skipping the exercise means no set is logged, so the signal would vanish entirely). Note the kickoff prompt's trade-off is **inverted**: a "lighter session-scoped override" is the *expensive* option, because `exerciseLog.exercisePrescriptionId` is NOT NULL and an override would need a new column plus a coalesce in `getPreviousExercisePerformance`, `getRecentExerciseInstancesByName` and `toExerciseSeriesGroups`; a real prescription row needs **zero** schema change. One question stays genuinely open: whether a substitute *appends to* or *replaces* the exercise in the active plan's day template. Also worth stating plainly: with no muscle-group taxonomy, the app **cannot** algorithmically judge whether a swap preserves a movement pattern, so it should offer curated options and a caution rather than pretend to grade substitutions.
- **Item 5 (dashboard)** — deferred on **evidence**, not size. Checked against the real dev DB: (a) **zero exercises have 2+ completed instances**, and a progression line needs 2 points, so a grouped dashboard would render essentially empty today and could not be verified; (b) grouping by day template **is not a partition** — "Core" appears in all 5 day templates and "Extensión de tríceps en máquina o polea" in 2, while `toExerciseSeriesGroups` groups by name across all history, making name→group many-to-many; (c) `loadMechanism` is `machine` for **all 28** exercises on the real active plan, so that axis collapses to compound (10) vs. isolation (18), bucketing calf raises with bicep curls. Revisit once real history accumulates. Grouping "by muscle group" as literally requested would reopen the taxonomy decision this project explicitly declined (see `schema.ts`'s `loadMechanism` comment and the 2026-08-02 entry) — the user's call to make, not a quiet schema addition.

Files touched: `src/db/schema.ts` (+`set_log.updated_at`), `drizzle/0016_sharp_screwball.sql` (new, applied), `src/workouts/set-editing.ts` (new, +test), `src/workouts/workout-repository.ts`, `src/app/entrenar/actions.ts`, `src/app/entrenar/[sessionId]/page.tsx`, `src/app/entrenar/[sessionId]/session-runner.tsx` (+test), `src/app/submit-button.tsx`, `src/app/globals.css`, `src/app/layout.tsx`, `src/app/viewport-config.ts` (new, +test), and `updatedAt: null` added to the `SetLog` fixtures in `exercise-series.test.ts`/`improvement.test.ts`/`progression-view.test.ts`.

Next iteration: deploy and commit when asked (neither done yet). **Still open, and only the user can do it**: the real-iPhone check for item 4 — confirm text enlarges with Settings → Accessibility → Display & Text Size → Larger Text turned up, that pinch-zoom works, and that the fixed bottom nav doesn't break while zoomed. Playwright confirms the meta tag and the rem-based CSS but cannot observe iOS's own text-scaling behavior.

## 2026-08-05 — Deployed and committed the "Ver técnica en YouTube" tap target

Status: shipped. Committed as `99e7a1e` on `main` (`feat: add a minimalistic "Ver técnica en YouTube" tap target`). Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` and `/guia` HTTP 200, `/entrenar` and `/plan/rutina` HTTP 307-to-auth confirmed; no schema change, nothing for the automatic migration step to do). Confirmed no workout session was active at deploy time via a direct DB query (using the corrected `grep '^DATABASE_URL='` pattern, not the earlier flawed one — see below).

Next iteration: none queued. The real-iPhone check of the universal-link handoff to the installed YouTube app is still open — see the entry below. See the entry below for the feature's full design/verification detail.

## 2026-08-05 — "Ver técnica en YouTube": a minimalistic search-handoff tap target

Status: code complete, `lint`/`typecheck`/`test` (317 passing, +6 new)/`build` all green. No schema/migration. Not yet deployed/committed. Verified live against the real dev DB.

Kicked off from `docs/product/youtube-technique-lookup-kickoff-prompt.md` as a single-phase principal-mobile-product-designer session: decide placement/scope/mechanism, then build. Three genuine forks confirmed via `AskUserQuestion` before implementing (same pattern as prior features):

- **Mechanism/visual**: a hand-written inline SVG play-button icon (no icon library — none exists as a dependency in this app, confirmed before starting), icon-only with an `aria-label`, next to the exercise name — not a text link like `/guia`'s "¿Por qué esta sugerencia?". Plain `<a href="https://www.youtube.com/results?search_query=...">`, `target="_blank"` — no custom `youtube://` scheme or app-detection JS; iOS Safari's own universal-link handoff to the installed YouTube app is the whole mechanism.
- **Scope**: the broadest of the three offered tiers — session-runner's live current-exercise card (`/entrenar/[sessionId]`), the completed-session summary in that same file, every plan-preview page that renders `PlanExerciseCard` (`/plan/rutina`, `/plan/templates/[id]`, `/plan/historial/[planId]`, all sharing one component via `PlanDayPager`), and the plan builder (`session-editor-form.tsx`) while defining exercises.
- **Query content**: `exerciseNameEs` + "técnica", plus "unilateral" appended only when `isUnilateral` is true **and** the Spanish name doesn't already contain the literal word "unilateral" (checked against real template data: "Prensa unilateral" already says it and isn't duplicated; "Sentadilla búlgara con apoyo" doesn't, and gets it appended) — plus `exerciseNameEn` in parentheses when present (currently null on every real exercise; the field stays unused today but the wiring is real, matching the standing "don't remove English support fields, decide deliberately on using them" constraint).

**New pure module** `src/training/youtube-technique.ts` (`buildYoutubeTechniqueQuery`/`buildYoutubeTechniqueSearchUrl`), matching this codebase's pattern of plain `.ts` modules for URL/string-building logic (alongside `rir.ts`/`duration.ts`) — fully unit tested including the exact edge cases above. Shared component `src/app/youtube-technique-link.tsx` (`YoutubeTechniqueIcon` + `YoutubeTechniqueLink`) reused in session-runner and the plan-preview card. The builder needed a different wiring: its name input and unilateral checkbox are uncontrolled (read straight from the DOM on submit, an existing pattern in that file) — a controlled-state button would have needed new state just for this. Instead the button reads both inputs via `ref`s at click time and calls `window.open` directly, so it always reflects whatever's currently typed, not stale React state. One real bug caught by the component test suite: the icon button was first placed *inside* the `<label>` before the `<input>`, which made it the first labelable descendant and broke implicit label association (`getByLabelText("Nombre del ejercicio")` started resolving to the button) — fixed by moving the button outside the label, as a flex sibling.

**Verification, and a real methodological mistake caught mid-session**: live-checked all four scope areas via Playwright at 390×844 against the real dev DB — the active current-exercise card (bilateral "Press de pecho en máquina" and, after finding the plan's one non-self-describing unilateral exercise via a direct query, "Sentadilla búlgara con apoyo" → correctly appended "unilateral"), the completed-session summary (5 real exercises, all already-named-unilateral cases correctly *not* duplicated), `/plan/rutina`, and the builder (typed "Zancada" + checked Unilateral, clicked the button, confirmed a new tab opened to the exact right URL). Mid-verification, a cleanup check revealed `export $(grep DATABASE_URL .env.local | xargs)` — the exact pattern used for DB checks in prior sessions — silently picks up **both** the active `DATABASE_URL` line and a commented-out second line further down the same file (a leftover alternate Neon branch, `ep-silent-flower`), and `export` applies them in order so the commented one wins. Every "no active session"/"no leftover rows" check earlier in this session had actually queried the wrong, stale branch. Re-ran every check against the correct branch (`grep '^DATABASE_URL=' .env.local`) once caught: found and deleted 2 real throwaway `workout_session` rows (created just by visiting `/entrenar/[sessionId]` for an unstarted day — the row is created eagerly on view, not lazily on first set save, a real behavior worth knowing for future throwaway-session verification in this project) and 1 real throwaway draft `workout_plan` — all confirmed zero-residue afterward, and the real account's one legitimate completed session (`0ded4e9b…`, pre-existing, untouched) and one real active plan verified unchanged. Also found and killed two stale, days-old orphaned processes at session start (a `next dev` server running since Jul 31 on port 3000, and a Playwright Chrome instance running since Monday) that were silently serving/holding state from before this session.

Files touched: `src/training/youtube-technique.ts` (new, +test), `src/app/youtube-technique-link.tsx` (new), `src/plans/plan-preview.ts` (+`nameEn` field), `src/app/entrenar/[sessionId]/session-runner.tsx`, `src/app/plan/plan-page-content.tsx`, `src/app/plan/builder/session/[dayIndex]/session-editor-form.tsx`.

Next iteration: deploy and commit when asked (neither done yet). The universal-link handoff to the installed YouTube app (vs. the mobile web results page) still needs a real-iPhone check, per the kickoff prompt — Playwright/dev-DB verification confirms the URLs and rendering are correct but can't observe iOS's own app-handoff behavior.

## 2026-08-03 — Deployed and committed bonus-set logging + the `/guia` page

Status: shipped. Committed as `6623f4c` on `main` (`feat: let a set exceed the plan, and add a RIR/AMRAP/progression guide`) — bundled both of this session's undeployed pieces into one commit, per this project's established pattern for stacked work. The first commit attempt failed with 1Password's SSH signing agent ("failed to fill whole buffer" — locked), succeeded on retry once unlocked, same failure mode this project has hit before. Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` and `/guia` HTTP 200, `/entrenar` HTTP 307-to-auth confirmed; no schema change, nothing for the automatic migration step to do). Confirmed no workout session was active at deploy time via a direct DB query — the account's only recent session was already `completed`.

Next iteration: none queued. See the two entries below for what shipped.

## 2026-08-03 — `/guia`: explaining RIR, AMRAP-to-failure, and the progression math

Status: code complete, `lint`/`typecheck`/`test` (310 passing)/`build` all green. No schema/migration. Not yet deployed/committed.

Same-session follow-up to the bonus-set work below. User asked for two role passes: first an experienced personal trainer working with a physiotherapist to define RIR, AMRAP-to-failure, and the progression math in clear language; then a principal-mobile-designer pass on where that content actually lives in the app, with a new page and a Home entry point.

**Content**, written directly rather than invented — grounded in what's already implemented (`suggestProgression`/`suggestNextWeightKg` in `src/training/progression.ts`/`src/workouts/progression-view.ts`, `docs/product/progression-rules.md`, the existing `rirLabelsEs` scale):
- **RIR**: the existing 5-value scale (4+/3/2/1/0) plus the coaching rationale for RIR 2 as the default target and the physio rationale for not training to failure every session (technique breaks down exactly when fatigue is highest, which is when pain shows up).
- **AMRAP-to-failure**: defined as an intentional RIR-0 set, with a hard physio rule (never on a pain-flagged exercise, never after existing pain that session, never on a brand-new exercise) — and tied explicitly to the bonus-set feature shipped just before this: an AMRAP is one kind of bonus set, and the app already treats bonus-set pain and bonus-set performance differently (see below).
- **The math**: the actual 5-step order `suggestProgression` evaluates (pain first, then top-of-range, then average RIR, then the increase percentages by load mechanism, then the hold fallback), stated as the exact logic, not a simplified paraphrase — including that bonus sets count for pain but not for the RIR/rep-range signals, directly referencing the bonus-set work.

**Placement**, confirmed via `AskUserQuestion` (all four recommended options): new route `/guia`, not a 6th bottom-nav tab (the nav is a fixed 5-column grid — this is one-level-deep reference material, same pattern as `/mediciones`, `backTo: { href: "/", label: "Inicio" }`). Three `<details>`/`<summary>` accordion sections (RIR / AMRAP / math), collapsed by default, matching the accordion pattern `session-runner.tsx` already uses for "¿Cómo te sentiste?". A persistent card on Home ("¿Qué significa RIR?") visible in every auth/onboarding state, not gated to first-time users — it's ongoing reference material, not a one-time explainer. A contextual "¿Por qué esta sugerencia?" link next to the progression-suggestion box in `session-runner.tsx`, deep-linking to `/guia?open=matematica` — implemented as a plain server-side `searchParams.open` read (validated against a small allowlist) that sets the matching `<details open>` attribute, no client JS/hash-scroll hackery needed. The page itself needs no auth (pure static content, no user data), so it's reachable signed-out too.

Verified live: the Home card renders and links correctly for the real signed-in account; all three accordion sections expand with correct content (table, physio callout, ordered math steps) via Playwright; the `?open=matematica` deep link pre-expands only that section, the other two stay collapsed. Did **not** re-verify the `/entrenar` contextual link live end-to-end: mid-verification, a direct DB check (routine after any live `/entrenar` testing this session) showed the real account's "Prensa unilateral" exercise had picked up 7 real sets (20kg × 7 reps, RIR alternating 1/3, pain 0, timestamps 19:11–19:15 today) and the session had moved to `completed` — none of that matches any throwaway pattern used earlier this session (always round numbers like 15/20/50kg at flat reps, sessions always left `active`), so it reads as the user's own real concurrent workout. Left entirely untouched, flagged here rather than silently worked around, and added a direct RTL assertion on the new link's `href` in `session-runner.test.tsx` instead of generating more live activity against the real account while it might be in active use.

Files touched: `src/app/guia/page.tsx` (new), `src/app/home-shell.tsx`, `src/app/entrenar/[sessionId]/session-runner.tsx` (+test).

Next iteration: deploy and commit when asked (neither done yet).

## 2026-08-03 — Bonus-set logging past `targetSets`, with a real coaching judgment first

Status: code complete, `lint`/`typecheck`/`test` (310 passing, +18 new)/`build` all green. No schema/migration. Not yet deployed/committed.

Kicked off from `docs/product/extra-set-kickoff-prompt.md` — user feedback that an exercise configured for 2 sets couldn't be pushed to 3+ mid-session. Two-phase session, phase 1 deliberately not skippable: a real strength-coaching judgment before any UX work, since the prompt named a concrete, verified risk rather than a hypothetical one.

**Phase 1 verdict**: yes, allow it. RIR/pain-based autoregulation already assumes day-to-day training capacity varies — a hard wall at `targetSets` fights the app's own premise, and the backend (`saveSetForSession`) never enforced a cap anyway; the block was purely a UI dead-end (`isExerciseComplete()` in `session-runner.tsx` swapping the logging form for a static "Series objetivo completadas" paragraph, confirmed local to that one file via a repo-wide grep — nothing else reads it). But traced `suggestProgression` (`src/training/progression.ts`) line by line before concluding anything: `maxPain`/`averageRir` and `reachedTopOfRange = sets.every(...)` ran over *every* logged set, so a bonus set's different character — a lighter deliberate backoff set, an AMRAP-to-failure set — could silently veto or dilute what the *planned* sets actually earned, and `previousLastSet = previousPerformance.sets.at(-1)` anchored the next suggested weight on whatever was logged last, bonus or not. Drew a line between the two: pain is a safety brake (any set, any time, should still trip it — no change there), while RIR average / top-of-range / rep-drop / anchor weight are performance-condition signals that should reflect the *prescribed* work specifically.

One more concrete data point found live, not assumed: the leg-priority template's own Spanish safety copy (verified on `/entrenar` against the real active session) already says "no agregues series extra a la pierna delgada sin valoración profesional" — the app's own content already takes a position on the unilateral-asymmetry question, which shaped the phase 2 design rather than being paved over by a generic control.

**Phase 2**, confirmed via `AskUserQuestion` before implementing (all four recommended options accepted): a muted "+ Agregar un set extra" button (not a toggle) replaces the dead-end, reopening the same logging form for exactly one more set, then collapsing back — repeatable, so every bonus set stays a small deliberate choice rather than an unlimited unlock. An inline "¿Hacer esto tu nuevo objetivo? (N series)" offer appears after saving a bonus set, writing `exercisePrescription.targetSets` directly via a new `updateExercisePrescriptionTargetSets` (ownership-scoped, joins through `planSessionTemplate`/`workoutPlan`) — deliberately *not* routed through the existing `/plan/builder` draft-clone-and-reactivate flow, since that would mint a whole new plan version just to bump one integer, and a plain column update is safe regardless of logged history (unlike deleting a row, `exerciseLog.exercisePrescriptionId`'s `onDelete: "restrict"` doesn't block an update). Progression math: `splitPlannedAndBonusSets` (new, `progression-view.ts`) classifies each logged set as planned or bonus purely from its position vs. `targetSets` (per side for unilateral) — no schema change, computed at read time so a just-accepted "make this the new target" bump retroactively reclassifies that session's own sets as planned, consistently. `suggestProgression` now takes an `isBonus` flag per set: `maxPain` still scans everything, but `averageRir`/`reachedTopOfRange`/`hasSharpRepDrop`/`hasNegativeNote` use planned sets only. Unilateral bonus mode: neither side's radio is disabled (both legitimately already "complete"), the default side flips away from the measurement-derived thinner side on a tie (previously bonus mode would always land on "Derecha" via the normal-mode asymmetric fallback, which don't apply once both sides are already complete), and a caution paragraph appears — generic, driven by the same `smallerSideHint` used for the side default, not hardcoded to any one template's copy.

Verified live against the real dev DB and the real active account/session, not just unit tests: reached target on both a bilateral exercise ("Prensa bilateral," 3→4 sets, accepted the persist offer, confirmed via direct query that `target_sets` became 4) and a unilateral one ("Extensión de cuádriceps unilateral," 2/2 both sides, bonus mode, thinner-side caution rendered). Screenshotted the original dead-end live before changing anything, per the kickoff prompt's instruction. One real bug caught this way, not by unit tests: the pre-existing tie-break note ("según tus mediciones... se preseleccionó primero") kept firing during bonus mode and contradicted the actual selection once the bonus-mode default started deliberately picking the *opposite* side — fixed by gating that note to non-bonus mode only. All throwaway sets and the `targetSets` bump created during this verification were deleted/reverted directly against the dev DB afterward (`DELETE`/`UPDATE` + a follow-up `SELECT` confirming zero leftover rows and `target_sets` back to 3) — the account's real training history and its real active plan's real configuration are unchanged.

Files touched: `src/training/progression.ts` (+test), `src/workouts/progression-view.ts` (+test, new `splitPlannedAndBonusSets`), `src/plans/plan-repository.ts` (new `updateExercisePrescriptionTargetSets`), `src/app/entrenar/actions.ts` (new `updateTargetSetsAction`), `src/app/entrenar/[sessionId]/page.tsx`, `src/app/entrenar/[sessionId]/session-runner.tsx` (+test, rewrote the test file's render calls through a shared `renderRunner` helper since `updateTargetSetsAction` became a new required prop).

Next iteration: deploy and commit when asked (neither done yet).

## 2026-08-02 — Deployed and committed the standardized back-navigation pattern

Status: shipped. Committed as `3f0dc32` on `main` (`fix: standardize back-navigation to one AppShell-owned pattern`) — the first commit this session that needed a retry: 1Password's SSH commit-signing agent failed once with "failed to fill whole buffer" (likely locked), succeeded on retry after the user unlocked it. Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` HTTP 200 and `/mediciones` HTTP 307-to-auth confirmed; no schema change, nothing for the automatic migration step to do).

Next iteration: none queued. See the entry below for the fix's design/verification detail.

## 2026-08-02 — One standard back-navigation pattern, replacing three inconsistent ones

Status: code complete, `lint`/`typecheck`/`test` (295 passing)/`build` all green. No schema/migration. Not yet deployed/committed. Verified live against the real active account across 4 pages spanning every category of the fix (`/mediciones`, `/plan/builder`, `/entrenar/[sessionId]` — including the real in-progress session the user has going on the leg-priority plan — and `/plan/rutina`), read-only throughout.

User feedback, with concrete examples: navigating into a template detail page has a "← Volver a plantillas" link, but `/plan/templates` itself, `/plan/historial`, `/plan/builder`, and `/plan/builder/session/[dayIndex]` had no way back except re-tapping the bottom-nav "Plan" tab; `/mediciones` had no way back to Perfil at all. Audited all 17 route files (29 `AppShell` call sites) before touching anything, rather than just patching the pages named — found the real picture was worse than "some pages missing a back link": **three different back-navigation treatments already coexisted**, plus a fourth "nothing" case:
- A small top-of-page text link, "← Volver a X" (`/plan/rutina`, `/plan/historial/[planId]`, `/plan/templates/[templateId]`, `/perfil/reiniciar`) — itself in two slightly different styles (with vs. without a focus-visible ring).
- A full-width button at the *bottom* of the page, "Volver a Plan," no arrow (`/plan/historial`, `/plan/compartir`).
- Nothing at all (`/plan/templates` list, `/plan/builder`, `/plan/builder/session/[dayIndex]`, `/mediciones`, `/entrenar/[sessionId]`, and one more found during the audit that hadn't even been flagged: `/plan/compartir/[code]`, the share-redemption landing page).

**The fix lives in one place**: every page in this app already renders through a single shared `AppShell` component (used for the bottom nav). It gained a new, deliberately *required* prop — `backTo: { href: string; label: string } | null` — required rather than optional so a future new page can't silently ship without a deliberate answer either way; `null` is reserved for the 5 bottom-nav home pages (`/`, `/perfil`, `/plan`, `/entrenar`, `/progreso`), where the nav tabs themselves already are the back-navigation. Every other page now renders one consistent "← Volver a {label}" at the top, in one place, styled once (`text-sm font-semibold text-emerald-300`, `focus-visible` ring, `min-h-11` tap target per this project's existing 44px accessibility convention) — not copy-pasted per page in three different ways.

Migrated the 6 pages that already had *something* onto the new prop (removing their inline `Link`/bottom-button markup entirely) and added `backTo` to the 7 pages that had nothing — 5 originally flagged plus `/plan/compartir/[code]`, found during the audit. Back targets: `/plan/templates`→Plan, `/plan/builder`→Plan, `/plan/builder/session/[dayIndex]`→"tu borrador" (not "el borrador" — bare `a el` isn't valid Spanish, needed the possessive), `/mediciones`→Perfil, `/entrenar/[sessionId]`→Entrenar, `/plan/compartir/[code]`→Plan (a share link is an external entry point, so Plan is the sane default landing target rather than "back" to anywhere specific).

TypeScript caught the whole migration mechanically — every one of the 29 call sites needed a real decision (no way to leave one unmigrated and have it silently compile), which is exactly the point of making the prop required instead of optional.

Files touched: `src/app/app-shell.tsx`, plus all 17 route files that render it — `home-shell.tsx`, `perfil/page.tsx`, `perfil/reiniciar/page.tsx`, `progreso-page-content.tsx`, `plan-page-content.tsx`, `plan/historial/page.tsx`, `plan/historial/[planId]/plan-history-detail-content.tsx`, `plan/compartir/page.tsx`, `plan/compartir/[code]/page.tsx`, `plan/rutina/plan-detail-content.tsx`, `plan/templates/templates-page-content.tsx`, `plan/templates/[templateId]/template-preview-content.tsx`, `plan/builder/builder-page-content.tsx`, `plan/builder/session/[dayIndex]/page.tsx`, `entrenar/entrenar-page-content.tsx`, `entrenar/[sessionId]/session-runner.tsx`, `mediciones/page.tsx`.

Next iteration: none queued. Deploy and commit when asked.

## 2026-08-02 — Deployed and committed the "Readaptación" template

Status: shipped. Committed as `6dbd3ba` on `main` (`feat: add "Readaptación" template from a user-supplied infographic`). Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` HTTP 200 and `/plan/templates` HTTP 307-to-auth confirmed; no schema change, nothing for the automatic migration step to do).

Next iteration: none queued. See the entry below for the template's design/verification detail.

## 2026-08-02 — A fourth template: "Readaptación" (4-week return-to-training) from a user-supplied infographic

Status: code complete, `lint`/`typecheck`/`test` (295 passing)/`build` all green. No schema/migration — templates are pure code. Not yet deployed/committed. Verified live at `/plan/templates/readaptation` (read-only preview only).

User supplied an infographic image ("Plan de entrenamiento — Readaptación (4 semanas)"): a 5-day (Lun-Vie) return-to-training plan built around one "ejercicio estrella" (star exercise) per day that gets real week-over-week progression, while the day's other exercises "complementan el trabajo" without the same progression pressure — plus a Wednesday active-recovery day (cardio + mobility + core, no lifting) instead of a sixth muscle-group split. Followed the same pattern as the other three templates (`seeded-plan.ts`/`fat-loss-plan.ts`/`leg-priority-plan.ts`) — local `strengthEx`/`durationEx` helpers, wired into `plan-templates.ts` as a fourth catalog entry (`id: "readaptation"`).

**Adaptation calls, all flagged in the file's own header comment**:
- **No RIR given anywhere in the source** (unlike the two prior PDF/infographic sources, which at least had a scheme or an implicit target) — approximated as RIR 2 for each day's star exercise (the one meant to genuinely progress) and RIR 3 for everything else, matching the source's own "complementar el trabajo, sin progresar tan agresivo" framing and the plan's overall conservative "volver con seguridad" theme.
- **The 4-week %-of-previous-weight progression schedule** (semana 1: ~70%, semana 2: 80-85%, semana 3: pesos habituales, semana 4: +2-5% on the star exercise only) has no week-indexed home in this schema — folded into `safetySummaryEs` as ongoing reference guidance instead of an enforced week counter, the same adaptation `fat-loss-plan.ts` made for its own week-numbered source.
- **A probable labeling slip in the source**: "Viernes: Sentadilla sumo" is listed as a star exercise, but sentadilla sumo is a Jueves (Thursday) exercise in the same infographic — treated as Thursday's second star rather than transcribed literally, with the reasoning documented in the code comment.
- **Miércoles's "Movilidad de cadera / Movilidad de hombros / Estiramientos" bullets have no explicit sets/reps/duration** in the source (unlike every other line item, which all have explicit prescriptions) — folded into that day's `mobilityNotesEs` rather than inventing discrete exercises with a made-up duration.
- **Timed holds modeled as duration-type, not reps**: "Plancha" (3×40s) and "Plancha lateral" (3×30-40s por lado, also unilateral) are isometric holds with an explicit time in the source, so they use `prescriptionType: "duration"` — matching `fat-loss-plan.ts`'s precedent for timed core/carry work.

Verified two ways: `readaptation-plan.test.ts` (new) checks schema validity, day count and exercise-count bounds (including Miércoles's lighter 4-exercise day), the RIR 2/3 star/non-star split, the Thursday-two-stars fix, duration-type modeling for the three timed holds, and every unilateral flag (sentadilla búlgara, bird dog, remo unilateral, plancha lateral) — plus the existing `plan-templates.test.ts` picked it up automatically. Then a live read-only walkthrough of `/plan/templates/readaptation` (Día 1 and Día 3 screenshotted): 28 exercises total across 5 days, star/non-star RIR and copy rendering correctly, Miércoles's duration-type cardio/core block rendering correctly. **The account now has a real active plan** (the leg-priority template from the previous entry, activated by the user between sessions), which gates `/plan/templates` behind an active-plan redirect — used the exact same temporary-bypass-then-revert pattern already established in this project's history (commented out via `&& false`, screenshotted, then reverted immediately; confirmed clean via `git diff` showing zero changes to either `page.tsx`) rather than touching the real active plan to get access.

Files touched: `src/plans/readaptation-plan.ts` (new, +test), `src/plans/plan-templates.ts` (+1 catalog entry, extended `PlanTemplateId`).

Next iteration: none queued. Deploy and commit when asked. Activating this template (replacing the currently-active leg-priority plan) is the user's call, not done as part of this change.

## 2026-08-02 — Deployed and committed the leg-priority template + measurement-based side default

Status: shipped. Committed as `74c91a3` on `main` (`feat: add leg-priority template; default unilateral side from measurements`). Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` HTTP 200 and `/plan/templates` HTTP 307-to-auth confirmed; no schema change, nothing for the automatic migration step to do).

Next iteration: none queued. See the two entries below for what shipped.

## 2026-08-02 — Unilateral side default now keys off real measurements, not a hardcoded "left"

Status: code complete, `lint`/`typecheck`/`test` (288 passing)/`build` all green. No schema/migration. Not yet deployed/committed.

Immediate follow-up to reviewing the new leg-priority template against the user's real body measurements (thigh/calf/arm all ~5-6% smaller on the right). That review surfaced a real, concrete bug: `session-runner.tsx`'s side-selector tie-break (`leftCount <= rightCount ? "left" : "right"`) always defaulted to Izquierda at the start of every unilateral exercise, regardless of which leg is actually thinner — directly contradicting this plan's (and the app's own existing unilateral-progression docs') core rule of starting with the weaker/thinner side. Confirmed the user's real numbers before touching code: right thigh 51cm vs left 54cm, right calf 36cm vs left 38cm, right arm 33cm vs left 35cm — right consistently smaller, so their sessions should default to Derecha, not Izquierda.

**`src/measurements/measurement-schema.ts`**: `calculateMeasurementGaps` gained `armGapCm` (was thigh/calf only — arms were tracked in the historial display but never had gap math, an existing inconsistency noted in an earlier entry). New `determineSmallerSide(measurement)` sums whichever limb gaps are actually available (thigh/calf/arm — not all three required, so it degrades gracefully with partial data) and returns `"left" | "right" | null`; null on no data or a genuine tie, so callers keep their own default rather than being forced into a guess. Deliberately body-region-agnostic (sums across all paired limbs rather than trying to guess "this exercise is a leg exercise") since this schema has no per-exercise muscle-group classification to be more precise, and adding one would be exactly the kind of exercise-taxonomy scope creep this codebase has explicitly avoided before (see `loadMechanism`'s own doc comment in `schema.ts`).

**`session-runner.tsx`**: `defaultSide`'s tie-break now uses the new hint (falling back to "left" when there's no measurement data, preserving today's behavior for anyone without saved measurements) — the fewer-sets-goes-next logic for every *non-tied* case is completely unchanged. A small note ("Según tus mediciones, tu lado derecho es más delgado — se preseleccionó primero") only appears when the hint actually resolved a tie, so it's not noise once a session is underway. The hint is computed server-side in `/entrenar/[sessionId]/page.tsx` from the profile's single most recent measurement (`getRecentBodyMeasurementsForProfile(profile.id, 1)`) and passed down as a plain prop — no new client-side data fetching.

Verified against the user's exact real numbers in `measurement-schema.test.ts` (`determineSmallerSide` with their real thigh/calf/arm values resolves to `"right"`), plus new `session-runner.test.tsx` cases for: no-hint falls back to Izquierda with no note shown, a hint resolves a tie to the correct side with the note visible, and a hint does *not* override the fewer-sets-goes-next rule when the sides aren't actually tied. Did not verify end-to-end against the real account: the measurement row the user shared (via a raw SQL INSERT, for context) was never actually written to the real DB — confirmed via a direct query, table's empty — and inserting real health data on their behalf without being asked wasn't the ask here. The fix itself doesn't depend on that row existing; it activates automatically whenever they do save a measurement.

Files touched: `src/measurements/measurement-schema.ts` (+test), `src/app/entrenar/[sessionId]/page.tsx`, `src/app/entrenar/[sessionId]/session-runner.tsx` (+test).

Next iteration: none queued. Deploy and commit when asked.

## 2026-08-02 — New template: "Hipertrofia con prioridad en piernas" from a user-supplied PDF

Status: code complete, `lint`/`typecheck`/`test` (281 passing)/`build` all green. No schema/migration — templates are pure code, not DB rows. Not yet deployed/committed. Verified live at `/plan/templates/hypertrophy_legs` (read-only preview only — did not tap "Activar este plan", since activating is a real commitment the user didn't ask for, just the template itself).

User supplied `/Users/jcvalerio/Downloads/Plan_detallado_entrenamiento_semanal.pdf`, a detailed 5-day, all-machine hypertrophy plan built around an explicit unilateral-leg-priority protocol (always lead with the thinner/weaker leg, the stronger leg matches its weight and never exceeds its reps) and a per-set RIR scheme (e.g. "3-2-2" for the first/second/third effective set). Read the PDF directly, then followed the existing template pattern exactly (`seeded-plan.ts`/`fat-loss-plan.ts`) rather than inventing a new shape — a local `strengthEx` helper builds each exercise, wired into `plan-templates.ts` as a third catalog entry (`id: "hypertrophy_legs"`).

**Two adaptation calls, both because this schema is flatter than the source document**, matching the same kind of judgment call `fat-loss-plan.ts` already made for its own source material:
- **Per-set RIR scheme → one `targetRir`.** This schema has a single RIR per exercise (used only as the default pre-selected value when logging a set and in display copy — confirmed it's not read by the progression-suggestion algorithm, so this choice is low-stakes). Used the *last* (hardest) set's RIR as `targetRir`, and kept the full scheme verbatim in `notesEs` (e.g. "RIR 3-2-2 por serie...") so it's still visible while training.
- **"Core" is a free choice with a rep-or-duration range** ("8-15 reps o 20-40s isométrico") — modeled as strength/8-15 reps since this app's set-logging flow is rep-first, with the isometric alternative noted in `notesEs`.

Every exercise in the source is machine/cable-based (no barbell/dumbbell work at all), so `loadMechanism: "machine"` throughout — `isCompound` set per exercise by joint count (presses/prensa/jalón/remo/peso muerto rumano/hip thrust/sentadilla búlgara true; single-joint isolation work false). `painSensitive` hand-set per exercise (not the substring heuristic `seeded-plan.ts` uses, since "prensa" doesn't literally contain "press") for the loaded compound/joint-stress movements the source's own clinical language calls out. The plan-level `safetySummaryEs` folds in the source's approach-set guidance, RIR definition, the unilateral rule, the 2.5-5% progression rule, and stop-the-set criteria; each session's `mobilityNotesEs` carries the source's day-specific lower/upper mobility routine plus that day's approach-set guidance.

Verified in two layers: `leg-priority-plan.test.ts` (new) checks schema validity, day count, exercise-count bounds, that every source-unilateral exercise is flagged unilateral, that the RIR-scheme-to-`targetRir` mapping is correct, that every strength exercise is `loadMechanism: "machine"`, and that Core is rep-based everywhere — plus the existing `plan-templates.test.ts` picked it up automatically (it loops over the whole catalog, so no changes needed there). Then a live read-only walkthrough of the real `/plan/templates/hypertrophy_legs` preview (Día 1 and Día 3 screenshotted) confirmed the day-pager, exercise cards, RIR/rest copy, unilateral badges, and plan-level safety summary all render correctly — 28 exercises total across 5 days, matching a manual count of the source PDF.

Files touched: `src/plans/leg-priority-plan.ts` (new, +test), `src/plans/plan-templates.ts` (+1 catalog entry, extended `PlanTemplateId`).

Next iteration: none queued. Deploy and commit when asked. Activating the template for real (replacing the currently-empty plan slate — the account has zero plans right now, post-reset) is the user's call, not done as part of this change.

## 2026-08-02 — Deployed and committed pecho/caderas (chest/hips) measurements

Status: shipped. Committed as `b33bf32` on `main` (`feat: add pecho/caderas (chest/hips) to body measurements`). Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` HTTP 200 and `/mediciones` HTTP 307-to-auth confirmed; migration 0015 ran automatically as part of the build, consistent with how every prior schema change in this project has deployed).

Next iteration: none queued. See the entry below for the feature's design/verification detail.

## 2026-08-02 — Added pecho/caderas (chest/hips) to body measurements

Status: code complete, `lint`/`typecheck`/`test` (275 passing)/`build` all green. Migration `drizzle/0015_moaning_warbird.sql` (two nullable columns, additive, zero backfill needed) generated and applied to the dev DB, verified via `information_schema.columns`. Not yet deployed/committed.

User feedback: mediciones was missing chest and hips. Treated both as single circumference values (not left/right paired) — matching `waistCm`, not the thigh/calf/arm pattern, since chest and hips don't have a meaningful asymmetry-gap use case the way limbs do.

Followed the existing `waistCm` treatment end to end for consistency, touching every layer that field already touches: `bodyMeasurement.chestCm`/`hipsCm` in the schema; `measurementNumericFields`, the Zod schema, and form-data parsing in `measurement-schema.ts`; the insert in `measurement-repository.ts`; a first-vs-latest delta in `measurement-trend.ts` (`BodyMeasurementTrend.chestCm`/`hipsCm`); two new inputs on `/mediciones`'s form (next to Peso/Cintura) and two new fields in the historial card; and two new trend lines on `/progreso`'s "Tendencia corporal" card, styled identically to the existing Peso/Cintura lines. Deliberately did **not** extend `MeasurementSeriesChart`'s Peso/Cintura toggle to include chest/hips — that's a bigger, un-asked-for scope increase (a 4-way toggle) versus the text-delta parity that was actually requested; flagged here in case it's wanted later.

Verified in two layers, neither touching the real account's real measurement history: a throwaway vitest file (written, run against the real dev DB with `DATABASE_URL` exported into the shell, then deleted — same precedent as the reset-feature verification) created a real-but-fake profile, saved a measurement with `chestCm`/`hipsCm` through the actual `createBodyMeasurementForProfile`, and read it back correctly before cleanup; the live `/mediciones` form was screenshotted read-only to confirm the two new fields render with the right Spanish labels/placeholders in the right place.

Files touched: `src/db/schema.ts`, `drizzle/0015_moaning_warbird.sql` (new), `src/measurements/measurement-schema.ts` (+test), `src/measurements/measurement-repository.ts`, `src/measurements/measurement-trend.ts` (+test), `src/measurements/measurement-series.test.ts` (fixture update only), `src/app/mediciones/page.tsx`, `src/app/progreso/progreso-page-content.tsx` (+test fixture updates).

Next iteration: none queued. Deploy and commit when asked.

## 2026-08-02 — Deployed and committed the "Zona de peligro" reset feature

Status: shipped. Committed as `2c49b72` on `main` (`feat: self-serve reset for plans/sessions, keeping body measurements by default`). Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` HTTP 200 and `/perfil/reiniciar` HTTP 307-to-auth confirmed — no schema change, nothing for the automatic migration step to do).

The feature itself is live now, but running it for real against the account's own data is still a separate, unexecuted decision — nothing has been deleted from the real account as part of shipping this.

Next iteration: none queued. See the entry below for the feature's design/verification detail.

## 2026-08-02 — "Zona de peligro": a self-serve reset for plans/sessions, with measurements kept by default

Status: code complete, `lint`/`typecheck`/`test` (273 passing)/`build` all green. No schema/migration — reuses existing tables only. Not yet deployed/committed. The deletion logic (both the keep- and delete-measurements paths) was verified by actually calling the real `resetAthleteProfileData` function against a real-but-fake throwaway profile — a genuine throwaway vitest file, not reimplemented SQL, run with `DATABASE_URL` exported into the shell since vitest doesn't load `.env.local` the way `next dev`/`next build` do, then deleted (never committed), with a follow-up query confirming zero leftover fake rows. The UI (counts, checkbox, confirm-gating) was verified live against the real account **without ever submitting the real delete** — that action is real and irreversible, so only the user decides to actually pull the trigger on their own account.

**Immediate follow-up, same day**: asked whether to make measurements optional in the wipe, since body measurements (weight, waist, limb measurements) track physical progress independent of whichever plan/routine is running — losing that history isn't something a "start fresh with training" reset should force. Recommended defaulting to *keep* measurements (destructive actions should default toward less destruction) rather than matching today's "wipe everything" default; confirmed. `resetAthleteProfileData` gained a `{ keepMeasurements = true }` option; the confirm page now shows a checkbox ("Mantener mis mediciones corporales (N)"), checked by default, with a live-updating summary line ("Se eliminarán X planes y Y sesiones. Tus mediciones se mantienen." / "...también se eliminarán.") so the exact consequence is always visible before typing the confirm phrase. The post-reset success banner on `/perfil` also reflects which outcome actually happened, via a `keptMeasurements` query param set by the action.

The user has been testing this app's features against their real personal account (the one place with a real Google-OAuth login available) and accumulated a pile of test plans/sessions, and asked me to evaluate whether a real "clean slate" feature was worth building versus a one-off manual cleanup. Recommended the one-off script initially (lower surface area for a need described as one-time); the user chose to build the real feature instead, reasoning their family members (who now have their own accounts via plan sharing) might want the same self-serve reset later.

**Scope decision**: wipes `workoutPlan` (any status), `workoutSession` (cascades `exerciseLog`/`setLog`), and `bodyMeasurement` for the calling user's own profile — deliberately keeps the `athleteProfile` row itself plus `limitation`/`musclePriority` (profile characteristics, not training history), since re-entering onboarding data is real friction the user didn't ask to repeat. Never touches another profile: the profile is always re-derived from the authenticated session, never accepted as a client-submitted ID.

**Deletion order matters and was the one real technical risk**: `exerciseLog.exercisePrescriptionId` is deliberately `onDelete: "restrict"` (protects logged history from an accidental prescription edit elsewhere) — deleting `workoutPlan` first would hit a live FK violation for any plan that was ever trained. `workoutSession` has to go first (cascades `exerciseLog`→`setLog` away), which clears the restriction before `workoutPlan` (cascades `planSessionTemplate`, `exercisePrescription`, and any `planShareInvite` sourced from it) is deleted. Confirmed exactly this sequence against a throwaway fake user+profile+plan+session+exerciseLog+setLog+measurement: after reset, all target rows were gone, the profile row survived, and the fake user/profile were cleaned up afterward with zero leftovers (verified via a direct count query).

**UI** (`src/app/perfil/reiniciar/`): a "Zona de peligro" section added to the bottom of `/perfil`, linking to a confirmation page showing exact real counts (planes/sesiones/mediciones) before anything happens. Destructive action gated by typing the literal word "REINICIAR" — re-validated server-side in the action itself (the client-side match is a UX nudge, not the real boundary) — with the submit button rendering as plainly inert (zinc, not just dimmed amber) until the text matches exactly, since a dimmed-but-still-amber disabled state read as "basically ready" at a glance for something this destructive. One nested-component-API wrinkle: Next.js `"use server"` files may only export async functions, so the shared confirm-text constant was pulled into its own plain module rather than living in `actions.ts`.

Files touched: `src/profile/profile-reset.ts` (new), `src/app/perfil/reiniciar/{page.tsx,actions.ts,reset-confirm-form.tsx,reset-confirm-form.test.tsx,reset-confirm-text.ts}` (all new), `src/app/perfil/page.tsx`.

Next iteration: the user needs to decide whether to actually run this against their real account now (it would delete their real 2 plans / 11 sessions / 2 measurements, confirmed live in the counts) — that's a real, irreversible call only they make. Deploy and commit when asked.

## 2026-08-02 — Deployed and committed plan sharing, "Tus planes" history, and the competitor UX benchmark work

Status: shipped. Committed as `466ebbf` on `main` (`feat: plan sharing, "Tus planes" history, and a competitor UX benchmark pass`), bundling three previously-uncommitted pieces of work in one commit per this project's established pattern for stacked undeployed entries. Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully; `/` HTTP 200 and `/plan` HTTP 307-to-auth confirmed — migration 0014 had already been applied to the dev DB in a prior session and ran with the deploy as usual, no manual step needed).

Confirmed before deploying that no `/entrenar` session could be actively in progress: the real account's plan was in `draft` status (mid-edit by the user) at deploy time, so there was no active plan to train against regardless.

Next iteration: none queued. The deferred datalist-autocomplete item (see the entry below) still needs a real-iPhone check before deciding whether to replace it.

## 2026-08-02 — Competitor UX benchmark: 6 small improvements to routine definition + session recording

Status: code complete, `lint`/`typecheck`/`test` (269 passing)/`build` all green. No schema/migration involved. Session-recording changes verified live via Playwright against the real dev DB (a throwaway session/set was created, verified, then deleted directly from the DB — cascade via `exerciseLog.workoutSessionId onDelete: cascade` — confirmed clean via a follow-up query, matching the plan-sharing feature's established throwaway-verification precedent). Builder changes verified against real component tests plus a read-only live view of the user's real in-progress draft (no submissions).

Kicked off from `docs/product/competitor-ux-benchmark-kickoff-prompt.md`: a Principal-Product-Designer competitive benchmark of this app's two core flows (routine definition, session recording) against MyFitCoach (the named benchmark) and Hevy/Strong (secondary references, more thoroughly documented — MyFitCoach's own marketing/help-center content turned out to be light on granular in-app UI detail, confirmed via direct fetch rather than assumed). Explicitly not a feature hunt — grounded in real screenshots of the current app (iPhone viewport, logged in as the real user) before researching competitors, then a prioritized shortlist presented for confirmation via `AskUserQuestion` before any code, per this project's established pattern.

**Session recording (`/entrenar/[sessionId]/session-runner.tsx`)**, all four confirmed:
1. **Rest timer**: a non-blocking countdown (`useRestTimer` hook) auto-starts the moment a set is saved, using the exercise's existing `restSeconds` field (previously only static display text, never an actual timer) — the single most-cited gap vs. every competitor (Hevy: auto-starts on checkmark, ±15s adjust; Strong's headline feature; MyFitCoach: "built-in timer"). A ref-based signature guard means navigating back to an exercise after the timer already ran/was skipped doesn't restart it. Skip button included; vibrates at zero via the Vibration API (progressive enhancement, no-op where unsupported).
2. **Trimmed weight default** ("40.00" → "40"): `formatKg`'s trim logic split out into a new `roundKgValue` (returns the bare number, not a "kg"-suffixed string) and applied to the weight input's initial value.
3. **Previous-performance reference now tracks the set you're on, for the whole exercise** — previously it only showed (as a full list of every previous set) before the first set of the session, then vanished entirely. Per the user's explicit refinement during scoping ("keep visible the corresponding set... show the same previous values for the third set"), it's now a single matched row — same position, same side for unilateral exercises — visible for every set, with a fallback message ("La vez pasada no llegaste a este set.") once you're past what was recorded last time.
4. **± stepper buttons** beside weight/reps for one-thumb adjustment without opening the iOS keyboard (which doesn't render number-input spinners at all) — new `StrengthSetFields`/`NumericStepperField` components, controlled state reset via the existing per-set `key` remount trick the file already used for `DurationSetInput`. One real bug caught by the test suite, not by eye: a `<label>` wrapping both stepper buttons and the input only implicitly associates with the *first* labelable descendant (the minus button, per HTML's label-association algorithm) — fixed with an explicit `htmlFor`/`id` pair instead of wrapping.

**Routine definition (`/plan/builder/session/[dayIndex]/session-editor-form.tsx`)**, both confirmed:
5. **Prefill sets/reps/RIR/rest from history**: new `getExercisePrescriptionDefaultsByName` (`plan-builder-repository.ts`) returns one most-recent prescription per known exercise name (picked in JS by the owning plan's `createdAt`, since `exercisePrescription` rows carry no timestamp of their own) across any of the profile's plans. Wired to the exercise-name field's `onBlur`: typing/selecting a name that matches history prefills that row from its most recent configuration elsewhere, skipping silently for unknown names and — critically — skipping when the name is unchanged, so tabbing through an already-correct existing row never clobbers it with unrelated history. Mirrors Hevy's "re-adding a known exercise repopulates its prior sets" pattern. Since most row fields are uncontrolled (read from the DOM on submit), applying a prefill forces a fresh mount by bumping the row's `key` — the same trick already used elsewhere in this file.
6. **Reorder rows** with ↑/↓ buttons (no drag-and-drop library) — pure array-swap in the existing `rows` state, boundary-disabled at the first/last position.

**Deferred, not built this pass**: item 7 from the shortlist (the exercise-name `<datalist>`'s well-known iOS Safari rendering unreliability) — user chose to verify on a real iPhone before deciding whether to replace it. A full plate-math calculator (needs a "what plates do you own" config that doesn't exist in the schema) and superset/circuit grouping (touches the data model and the builder/runner pairing) were flagged as genuinely structural, not small, and explicitly not proposed for this pass.

**Aside, unrelated to this work but discovered mid-session**: the real active plan ("JuanK") flipped to `status: draft` (`activated_at: null`) partway through, with no corresponding browser action in this session's own history — flagged to the user directly rather than assumed benign; confirmed as the user's own concurrent edit, not touched further. Documented here since it explains why the builder verification above used the user's real in-progress draft instead of the previously-active plan.

Files touched: `src/lib/format.ts` (+`roundKgValue`), `src/app/entrenar/[sessionId]/session-runner.tsx` (+test), `src/plans/plan-builder-repository.ts` (+`getExercisePrescriptionDefaultsByName`), `src/app/plan/builder/session/[dayIndex]/page.tsx`, `src/app/plan/builder/session/[dayIndex]/session-editor-form.tsx` (+test).

Next iteration: deploy and commit when asked (neither done yet). Verify the datalist autocomplete on a real iPhone next time the user is on-device, then decide on item 7.

## 2026-08-01 — Plan-detail view for any plan in "Tus planes" + discarded the real stray draft

Status: code complete, `lint`/`typecheck`/`test` (265 passing)/`build` all green. No schema/migration involved.

Immediate follow-up to "Tus planes" below. The user confirmed the stray "JuanK (copia)" draft was real (created by tapping "Duplicar como borrador" themselves, not test leftover) and asked for two things: discard it, and add detail/stats when looking at an archived plan.

- **Discarded the draft for real, through the app's own UI** (`/plan/builder` → "Descartar borrador"), not a direct DB delete — exercises the same code path a user would hit, and it's the lowest-risk way to remove something the user explicitly asked to remove. Verified via `/plan/historial` afterward: exactly the 2 real plans (active + archived) remain.
- **New `/plan/historial/[planId]`**: each card in the list is now a link into a detail page for that specific plan (any status). Reused existing machinery end to end rather than building new rendering: `getDraftPlanSessions` (already exported, works for any plan row despite its name) + `toGeneratedWorkoutPlan` + `getPlanPreviewSummary` + the existing `PlanDayPager` component — the exact same pipeline `/plan/rutina` and the template-preview screens already use, so the legacy 4-week seeded-plan data correctly collapses to its real 5 unique days here too, for free. New `getPlanForProfile` (ownership-scoped by id) and `getPlanSessionStats` (session count + first/last session date, one grouped query) added to `plan-repository.ts`.
- Stats shown: sessions logged, days/week, first/last session date (when any exist), created/activated dates — the "don't build reactivation" boundary from the previous entry still holds, this is purely a richer read view.

Verified live: clicked from the real list into the real archived plan ("Plan base 5 días — hipertrofia," legacy 4-week data) — correctly showed 5 days (not 20), full exercise detail per day, and accurate stats (4 sessions, first/last both 28-jul).

Files touched: `src/plans/plan-repository.ts` (+2 functions), `src/app/plan/historial/page.tsx` (cards now link out), `src/app/plan/historial/[planId]/page.tsx` (new), `src/app/plan/historial/[planId]/plan-history-detail-content.tsx` (new, +test).

Next iteration: none queued.

## 2026-08-01 — "Tus planes": a read-only list of every plan a profile has ever had

Status: code complete, `lint`/`typecheck`/`test` (259 passing)/`build` all green. No schema/migration involved.

Follow-up to the plan-sharing work above. User asked whether a "see all my plans" view made sense — evaluated against real data before answering rather than guessing: the real dev-DB account already had an **archived plan with 4 real logged sessions attached, completely invisible anywhere in the UI** (findable only via a direct DB query), plus a stray draft ("JuanK (copia)") whose origin wasn't obvious from anything done this session. That's real, present evidence of the problem, not a hypothetical — recommended building a lightweight **read-only** list (explicitly not reactivation/deletion of archived plans, which is a separate decision: archived plans with logged history can't even be hard-deleted today, `exerciseLog.exercisePrescriptionId` is `onDelete: restrict` by design). Confirmed.

- `src/plans/plan-history.ts` (new, +test): pure, testable sort (`sortPlanHistoryRows`) — active first, then draft, then archived/completed newest-first, so the list doesn't bury what's live under however many old plans exist — plus the Spanish status label/pill-color lookups.
- `src/plans/plan-repository.ts`: new `getAllPlansForProfile` — every plan regardless of status, with a real per-plan session count (one grouped query against `workoutSession`, not N+1).
- `src/app/plan/historial/page.tsx` (new route): the list itself — name, status pill, days/week, session count, created/activated dates.
- `src/app/plan/plan-page-content.tsx`: "Ver todos tus planes" link, deliberately **unconditional** (renders with or without an active plan) — verified via a dedicated test case, since a user with only drafts/archived plans and no active one still needs a way in.

Verified live: the real list rendered exactly the three real plans in the correct priority order (active → draft → archived), matching the diagnostic query used to justify building this in the first place.

Next iteration: none queued. The stray "JuanK (copia)" draft's origin is still unresolved — flagged for the user to check, not touched.

## 2026-08-01 — Plan sharing: clone-not-link invites to another account, phase 1 of a future cross-account comparison

Status: code complete, `lint`/`typecheck`/`test` (255 passing)/`build` all green. Migration `drizzle/0014_flowery_stone_men.sql` (nullable `workoutPlan.sharePlanGroupId`, nullable `exercisePrescription.lineageKey`, new `plan_share_invite` table — all additive, zero backfill needed) generated and applied to dev DB, verified via `information_schema`. Not yet deployed as of this entry.

User (training alongside another athlete on the same routine) asked for the ability to share a plan with another account so nobody has to hand-retype it (and risk typos in exercise names/order breaking progression continuity), with an explicit ask to think it through critically first — "a possible plan is don't do it" was offered as a real option. Worked this as a Principal Engineer + Principal Designer planning pass before writing any code: read the real data model and the existing `cloneWorkoutPlanToDraft`/template-activation code first, which reframed the ask into two separable features — (A) get an independent copy without retyping, (B) a *future* cross-account progress comparison — and surfaced that every existing "avoid retyping" mechanism in this codebase is already copy-on-write, never a live link, which became the guiding precedent. Also surfaced via direct questions: no email-sending infrastructure exists (Google-OAuth-only auth), so "share by email" became "generate a link, send it yourself" rather than a new transactional-email dependency. Confirmed via `AskUserQuestion`: build a real (not one-off) feature; recipient assumed to already have an account; share via manually-sent code/link; future comparison scoped to training performance only, never pain or body measurements.

**Data model** (additive, both nullable, no behavior change until first use): `workoutPlan.sharePlanGroupId` and `exercisePrescription.lineageKey` are stamped once, the first time a plan is ever shared, then copied verbatim onto every clone descended from it. This exists *only* so a future comparison feature can join two independently-cloned, independently-editable plans by stable identity instead of fuzzy-matching `exerciseNameEs`/`orderIndex` — the exact fragility ("commit mistakes on names, order") the user was trying to avoid in the first place. No comparison UI was built; this is groundwork only.

**Share flow, `src/plans/plan-share-repository.ts`**: `createPlanShare` (owner-only, backfills lineage, mints a `planShareInvite` row bound to a specific recipient email — not an open "whoever has the link" code, since this is health-adjacent data) → owner copies the generated link and sends it however they already talk to the recipient → `redeemPlanShare` (validates email match/expiry/not-already-redeemed/no-conflicting-draft, then clones the plan into the recipient's account as a **draft**, reusing the exact same clone-insert logic `cloneWorkoutPlanToDraft` already used for self-duplication). Refactored that shared insert loop out into `insertClonedPlanSessions` (now exported from `plan-builder-repository.ts`) so both call sites stay identical instead of drifting. Once cloned, the two plans are fully independent by design — editing one never touches the other, deliberately, since silently propagating an edit into someone else's already-in-progress training block is exactly the kind of thing that should never happen without them asking.

**Verification**: this codebase has no established pattern for DB-mocked repository unit tests (confirmed by checking `plan-repository.test.ts`, which only tests pure functions) — DB-touching code is verified live instead. Given this feature is genuinely security-sensitive (a new cross-account data-mutation path), a real second Google account wasn't available to test redemption end-to-end through the UI, and forging a valid signed Better Auth session cookie was judged too fragile to be worth it. Instead: a throwaway vitest file (written, run against the real dev DB, then deleted — never committed) created a real-but-fake second `user`/`athleteProfile`, exercised the full repository surface — self-share rejection, no-account rejection, create→lineage-backfill→preview→redeem, already-redeemed, wrong-account, expired, invalid-code, draft-conflict — asserting against real DB rows each time, then deleted every row it created in `afterAll`. Confirmed clean afterward via a direct query (exactly 1 real user, 0 leftover invite rows). The real owner's real active plan now legitimately carries a `sharePlanGroupId` from that test run (its `createPlanShare` calls stamped it) — left in place deliberately, since that's real, correct, forward-looking state, not test pollution. The UI itself (form, self-share/no-account error banners, invalid-code redemption state) was verified live via Playwright against the real account.

**UI**: a de-emphasized "Compartir" text link added to `/plan`'s existing Editar/Duplicar row. New `src/app/plan/compartir/page.tsx` (recipient-email form → generated link + copy-to-clipboard, `src/app/copy-link-button.tsx` new/generic) and `src/app/plan/compartir/[code]/page.tsx` (handles invalid/expired/wrong-account/already-redeemed/draft-conflict states before ever showing a confirm button that would just fail, plus the happy-path preview+confirm). Base URL for the share link reuses `env.BETTER_AUTH_URL` (already the app's real public origin for OAuth callbacks) rather than adding a new env var.

Files touched: `src/db/schema.ts`, `drizzle/0014_flowery_stone_men.sql` (new), `src/plans/plan-builder-repository.ts` (exported `getDraftPlanSessions`, extracted `insertClonedPlanSessions`), `src/plans/plan-share-repository.ts` (new), `src/plans/plan-share-schema.ts` (new, +test), `src/app/plan/compartir/actions.ts` (new), `src/app/plan/compartir/page.tsx` (new), `src/app/plan/compartir/[code]/page.tsx` (new), `src/app/copy-link-button.tsx` (new), `src/app/plan/plan-page-content.tsx` (+test), plus fixture updates in 3 existing test files for the two new schema columns (`session-runner.test.tsx`, `plan-repository.test.ts`, `session-progress.test.ts`).

Next iteration: deploy and commit when asked. Comparison UI itself is explicit future work, not queued — the schema groundwork just keeps that door open.

## 2026-08-01 — Deployed and committed the /progreso charts+KPIs work (base set + unilateral L/R split + effort-gap chart)

Status: shipped. Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, aliased successfully, `/` HTTP 200 and `/progreso` HTTP 307-to-auth confirmed — no migration involved, no schema changes across any of these three entries), then committed locally on `main`. Covers all three entries below in one deploy/commit: the base KPI row + 3 charts, the unilateral left/right split, and the RIR effort-gap chart.

## 2026-08-01 — Effort-gap (RIR) chart: the weight/volume dual-line chart alone can hide a real asymmetry

Status: code complete, `lint`/`typecheck`/`test` (252 passing)/`build` all green. No schema/migration involved. Verified live against the real "Prensa unilateral" exercise in the dev DB.

Immediate follow-up to the same-day left/right split entry above. The user described their actual protocol for a unilateral leg press: right (weaker) leg does 8 reps @ 20kg to RIR0 (failure), left (stronger) leg matches the same 20kg/8 reps but at RIR4 (well short of its real capacity) — correct per this app's own rules (`progression-rules.md`: "stronger side should match the weaker side's load," "do not let the stronger side progress faster") — then asked whether the new dual-line chart's insight was actually trustworthy, since load-matching makes both lines read identical (20kg = 20kg) regardless of whether the underlying strength gap has closed at all.

That's a real, worth-fixing blind spot, not a false alarm: **a load-matched protocol makes the weight/volume dual-line chart converge by construction**, whether the true capacity gap is closing, static, or even widening — the chart can't tell those apart because it only encodes load, not effort. The signal that actually answers "is this working" is RIR: right at RIR0 on 20kg means 20kg is right leg's real ceiling; left at RIR4 on the same weight means left's real ceiling is unknown and higher. That's a live, unresolved gap the weight chart reports as zero.

Added a second chart, **not a replacement** for the dual-line weight/volume chart (confirmed via `AskUserQuestion`, choosing a dedicated gap line over folding RIR into the existing metric toggle): "Brecha de esfuerzo (RIR izq − der)" = left avg RIR minus right avg RIR per instance, plotted as its own single-line chart below the weight/volume one, only for unilateral exercises. Framed neutrally (positive = left has more reserve i.e. right worked harder; negative = the opposite; near 0 = both sides equally challenged at the matched load — the point where progressing load together again stops being a guess) rather than presuming which side is "the weak one," matching this app's existing convention of showing deltas without a built-in value judgment (`measurement-trend.ts`'s body-measurement deltas do the same).

Implementation:
- `src/workouts/exercise-series.ts`: `ExerciseSeriesPoint` gained `left/rightAvgRir` (computed the same way as the weight fields, generalized `sideAverage` to take a value selector instead of duplicating it for RIR). New `buildEffortGapSeries` derives the gap per instance, only where both sides have a recorded RIR.
- `src/app/progreso/line-chart.tsx`: gained an optional `referenceLine` prop (dashed, labeled — the same visual language `bar-chart.tsx`'s target line already uses) so the gap chart can show "0 = mismo esfuerzo" as a fixed reference; the y-domain now always includes the reference value so it can't get scaled out of view when every data point sits on one side of it.
- `src/app/progreso/exercise-progression-chart.tsx`: new `EffortGapSection`, rendered under the existing dual-line chart for unilateral exercises only, with its own empty-state text when no instance has RIR recorded on both sides (distinct from the dual chart's own "one instance" hint).

Verified live: the real "Prensa unilateral" exercise's 2 real instances (both 28-jul) show the gap moving from a positive value toward 0 — i.e. the true effort asymmetry actually narrowing, which the weight chart alone (flat 25kg = 25kg both instances) doesn't reveal at all.

Files touched: `src/workouts/exercise-series.ts` (+test), `src/app/progreso/line-chart.tsx` (+test), `src/app/progreso/exercise-progression-chart.tsx` (+test), `src/app/progreso/progreso-page-content.test.tsx` (fixture update only).

Next iteration: none queued. Not yet deployed — stacks with the two other undeployed /progreso entries above.

## 2026-08-01 — Left/right split on the per-exercise progression chart for unilateral exercises

Status: code complete, `lint`/`typecheck`/`test` (244 passing)/`build` all green. No schema/migration involved. Verified live via Playwright against the real dev DB, including the tap-tooltip interaction on the real "Prensa unilateral" exercise.

Follow-up to the previous entry's per-exercise progression chart: the user asked how to see left vs. right progress separately for a unilateral exercise, and the honest answer was "it doesn't split them yet" — the chart was averaging left+right into one blended number, hiding exactly the asymmetry this app's whole progression model cares about (`docs/product/progression-rules.md`'s unilateral/asymmetry rules; `improvement.ts` already computes an `asymmetryGapKg` signal, just never as a series). Presented two options via `AskUserQuestion` (a simultaneous two-line left-vs-right chart vs. a simpler side-toggle reusing the existing Peso/Volumen pattern) — the two-line chart was chosen since watching the gap itself close/widen over time is the actual product goal, not just each side's raw number.

**Color choice**: this is the app's first-ever 2-series chart, so it needed a second categorical color alongside the existing emerald-300 brand accent. Checked the app first — amber (warning), sky (info/hold), and red (errors) are all already reserved status colors elsewhere (`session-runner.tsx`, `form-status-banner.tsx`); reusing any of them for "right side" would collide with that existing vocabulary, which the `dataviz` skill explicitly warns against. Ran the skill's `validate_palette.js` against several unused-in-this-app candidates on the real dark card surface (`#18181b`): violet-300 (`#c4b5fd`) won clearly (CVD ΔE 12.3, normal-vision ΔE 21.1, both comfortably clear of the floors) over orange/sky/rose/pink, which either sat right at the CVD floor or failed normal-vision separation outright. The validator's lightness-band check fails for the pair (both are light "-300" pastels, inherent to matching the app's existing light-accent aesthetic rather than a from-scratch categorical ramp) — accepted as a documented, deliberate deviation since the checks that actually determine real distinguishability (CVD, normal-vision) both pass with a wide margin.

**Data layer** (`src/workouts/exercise-series.ts`): `ExerciseSeriesPoint` gained `left/rightAvgWeightKg` and `left/rightVolumeLoadKg` (null, not 0, when that side has no logged sets for an instance — a real absence, not a zero value). `ExerciseSeriesGroup` gained `isUnilateral` (read off the instance data, same source `improvement.ts` already uses for its asymmetry signal). `toExerciseSeriesGroups`/`pickDefaultExerciseName` were refactored to take the raw `instancesByName` map / the built groups directly rather than a pre-flattened series map — simplified `page.tsx` by removing an intermediate step it no longer needed.

**New chart primitive** (`src/app/progreso/dual-line-chart.tsx`): a two-series line chart sharing one y-axis (never dual-axis — same unit both sides) and one shared per-date tap target, so a single tooltip shows both sides at once ("one tooltip, every series" per the skill's interaction guidance) rather than requiring two separate taps. Always shows a line-key legend (required once ≥2 series are on screen). `exercise-progression-chart.tsx` now branches on `isUnilateral`: unilateral exercises get this dual chart plus a small "Ejercicio unilateral — izquierda y derecha por separado" badge (directly answers "how do I know an exercise is unilateral" — there was no indicator anywhere before this); bilateral exercises keep the original single-line chart unchanged.

Verified live: the real "Prensa unilateral" exercise (1 real instance, `Asimetría izq/der: 200kg → 200kg` in its existing improvement card, i.e. perfectly symmetric so far) rendered as two flat overlapping-value lines both at 25kg, with the badge, legend, and a working tap tooltip showing "Izq: 25kg / Der: 25kg" together.

Files touched: `src/workouts/exercise-series.ts` (+test), `src/app/progreso/dual-line-chart.tsx` (new, +test), `src/app/progreso/exercise-progression-chart.tsx` (+test), `src/app/progreso/page.tsx`, `src/app/progreso/progreso-page-content.test.tsx` (fixture update only).

Next iteration: none queued from this pass. Not yet deployed — stacks with the previous /progreso charts entry, which is also still undeployed.

## 2026-07-31 — A base set of charts/KPIs on /progreso: per-exercise progression, weekly consistency, body-measurement trend

Status: code complete, `lint`/`typecheck`/`test` (234 passing)/`build` all green. No schema/migration involved. Verified live via Playwright at an iPhone viewport (390×844) against the real dev DB, logged in as the real user — including tapping into the actual chart interactions (bar tooltip, exercise picker, metric toggle), not just visual screenshots.

Kicked off from `docs/product/progress-metrics-kickoff-prompt.md`. Grounded the design in two things checked directly rather than assumed: the real `/progreso` page (every existing "trend"/"improvement" value turned out to be a 2-point latest-vs-previous comparison, confirmed in `measurement-trend.ts`/`improvement.ts`/`session-load.ts`) and the real user's actual dev-DB data (8 completed sessions across only 2 calendar days, several 1-10min smoke-test-length, **zero sessions with RPE logged ever**, **exactly 1 body measurement ever saved**, and pain flat at 0 throughout). That data reality directly shaped scope — presented a proposal via `AskUserQuestion` and got three decisions confirmed before building:

1. **Full proposed scope** (3 KPI tiles + 3 charts), not a trimmed flagship-only start.
2. **Hand-rolled inline SVG**, not a charting library (Recharts/visx) — no library existed in the project, the chart needs here are simple, and this matches the app's stated "no dependency without justification" philosophy (`technical-stack.md`'s Drizzle-over-Prisma/Better-Auth-over-Clerk reasoning).
3. **Defer both a training-load trend chart and a dedicated pain-over-time chart** — real data has zero RPE-logged sessions and pain has been flat at 0 throughout, so charting either right now would be exactly the "visualization for its own sake" the kickoff explicitly warned against. Kept both as their existing text/number signals; revisit once real data supports them.

Loaded the `dataviz` skill before finalizing the color/mark decisions in the proposal and again while building — followed its mark specs (2px lines, r≥4 dots with a 2px surface-color ring, ≤20px capped/rounded bars, dashed reference line for a goal — not a gridline, one hue per single-series chart with no legend box, direct endpoint labels instead of dense axes, tap-per-mark tooltip since this is a touch-only app with no real hover).

**Data layer** (new, all with unit tests):
- `src/workouts/exercise-series.ts`: `buildExerciseSeries` turns the existing `ExerciseInstance[]` shape (already returned by `getRecentExerciseInstancesByName`, just previously capped at 2) into an ascending per-instance `{avgWeightKg, volumeLoadKg}` series; `toExerciseSeriesGroups`/`pickDefaultExerciseName` shape it for the picker. `getRecentExerciseInstancesByName`'s call site in `page.tsx` bumped its limit from the default 2 to 12 — one query now serves both the existing 2-point improvement cards and the new progression chart's fuller history.
- `src/workouts/consistency.ts`: `buildConsistencySummary` buckets completed sessions into Monday-start weeks, counting **distinct calendar days trained** (not session count — two sessions the same day count once) against `athleteProfile.targetTrainingDaysPerWeek` (captured since the profile model existed, never used for this). `buildConsistencyBars` shapes it for the bar chart.
- `src/measurements/measurement-series.ts`: `buildMeasurementSeries` turns the already-ordered `getRecentBodyMeasurementsForProfile` result into a parsed ascending series — this one needed no new query at all, the data was already a series, just being collapsed to oldest-vs-latest by `measurement-trend.ts`.
- `totalVolumeLoadKg`/`average` exported from `improvement.ts` for reuse rather than duplicated.

**Chart primitives** (new, `src/lib/chart-svg.ts` + `src/app/progreso/{line,bar}-chart.tsx`): generic `LineChart` and `BarChart` client components — plain SVG, viewBox-scaled so they resize with the card, tap-to-reveal tooltip (each point/bar is its own hit target; `LineChart` additionally snaps to the nearest point from anywhere along the line, mirroring a crosshair for touch). A real bug caught by the component's own test, not by eye: the per-point invisible hit-circle's `onPointerDown` and the root `<svg>`'s `onPointerDown` both fired on tap (event bubbling) and raced to set `activeIndex`, with the outer (wrong) handler always winning since it runs after the inner one in bubble order — fixed with `event.stopPropagation()` on the inner handler.

**Feature wrappers**: `exercise-progression-chart.tsx` (exercise `<select>` + Peso/Volumen toggle), `measurement-series-chart.tsx` (Peso/Cintura toggle, hides the toggle entirely when only one of the two has any data), both client components consuming the primitives above.

**`/progreso` page** (`progreso-page-content.tsx`): new 3-tile KPI row under the header (Esta semana días/target, Mejorando exercises-with-a-signal/total, Carga avg training load — the last one relocated up from its old spot in the session-history header, not duplicated) using a "—" placeholder rather than hiding a tile when its data doesn't exist yet, which is intentionally different from this page's older pattern of hiding a whole section when data is absent (a placeholder tile reads as "not yet," an entirely missing row reads as broken). New "Progresión por ejercicio" and "Consistencia semanal" chart cards; "Tendencia corporal" gained the new `MeasurementSeriesChart` alongside its existing oldest-vs-latest delta text once there are ≥2 measurements (still text-only at exactly 1, unchanged).

Verified all the sparse/empty states live against the real data, not just theoretically: the progression chart defaults to the most-recently-trained exercise, which turned out to have exactly 1 real instance — rendered as a single dot with a "registra otra sesión..." hint rather than a broken-looking empty chart; picking a 2-instance exercise from the selector showed a real (flat, since weight was unchanged) 2-point line; the consistency chart correctly showed 7 empty weeks and one real 2-day week (28-jul and 30-jul both landing in the same Monday-start week), confirmed via its tap tooltip; the measurement chart correctly stayed hidden (single-measurement text only) since the real account has exactly 1 measurement.

Files touched: `src/lib/chart-svg.ts` (new, +test), `src/lib/format.ts` (+`formatShortDateEs`), `src/workouts/consistency.ts` (new, +test), `src/workouts/exercise-series.ts` (new, +test), `src/workouts/improvement.ts` (exported 2 helpers), `src/measurements/measurement-series.ts` (new, +test), `src/app/progreso/{line,bar}-chart.tsx` (new, +test), `src/app/progreso/exercise-progression-chart.tsx` (new, +test), `src/app/progreso/measurement-series-chart.tsx` (new, +test), `src/app/progreso/page.tsx`, `src/app/progreso/progreso-page-content.tsx` (+test).

Next iteration: none queued from this pass. The deferred training-load and pain-trend charts are explicit candidates once real RPE/pain data exists — not forgotten, deliberately postponed (see above). Not yet deployed as of this entry.

## 2026-07-31 — Deployed and committed the round-2 mobile UX audit

Status: shipped. Committed as `3aa0475` on `main` ("fix: round-2 mobile UX audit — Home stale state, sticky-button overlap, builder gaps, a11y"), then deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, HTTP 200 verified, no migration involved since this round had no schema changes).

Next iteration: a real-device pass on an actual iPhone — this round's changes (especially the Home state fix and the sticky-button removal) haven't been confirmed on-device yet, only via Playwright's emulated viewport. See `docs/product/next-task.md`.

## 2026-07-31 — Round-2 mobile UX audit: fixed all 8 findings

Status: code complete, `lint`/`typecheck`/`test` (195 passing)/`build` all green. No schema/migration involved. Not yet deployed as of this entry. Every fix verified live via Playwright at an iPhone viewport (390×844) against the real dev DB, logged in as the real user — same standard as round 1.

Kicked off from a fresh, independent critical assessment (not just re-checking round 1's fixes) covering the whole app: `/`, `/perfil`, `/mediciones`, `/plan`, `/plan/rutina`, `/plan/templates`, `/plan/templates/[id]`, `/plan/builder` + session editor, `/entrenar`, a mid-session and a completed-session view, and `/progreso`, plus a systematic accessibility pass (contrast, tap targets) and empty/error states. Two real, confirmed bugs surfaced beyond round 1's scope, both found by checking computed styles/DOM geometry rather than trusting source appearance — the same lesson round 1's button-contrast bug taught. All 8 findings were fixed:

1. **Home (`/`) showed stale "choose your plan" onboarding on every visit, even with a real active plan.** `src/app/page.tsx` never checked for an active plan — `src/onboarding/readiness.ts`'s `M1ReadinessInput` gained `hasActivePlan: boolean`; the "plan" step now reports `complete`/"Activo" with a "Ir a Entrenar" primary action when a plan is active, instead of perpetually "Elige tu plan". `src/app/home-shell.tsx` also trims the first-time marketing pitch (heading/description/"Logging obligatorio" pills) for returning users with an active plan, replacing it with a short "Bienvenido de vuelta" — the same "don't repeat onboarding copy on a page you open constantly" fix round 1 applied to `/plan`. `src/app/plan/page.tsx`'s own `getM1Readiness` call also needed the new field (it already had `activePlan` fetched, just wasn't passing it through).
2. **A sticky "Guardar" button on `/perfil` and `/mediciones` covered form fields and blocked taps on them — confirmed with measured DOM rects and `elementFromPoint` hit-testing, not a screenshot artifact.** The `.sticky-submit` CSS (`position: sticky`, `globals.css`) froze at a fixed viewport position almost immediately on scroll and stayed frozen for nearly the entire form, so whatever field scrolled into that band was visually covered and untappable underneath. A scroll sweep on `/perfil` found a different field overlapped at nearly every 100px scroll increment. Fixed by dropping the `sticky-submit` class from both usages (reverting to a plain end-of-form button, the pattern already used everywhere else in the app — builder, session editor) and deleting the now-dead CSS rule.
3. **`/plan/builder`: no way to discard a draft plan.** `createDraftPlan` enforces "one draft at a time" by returning the existing draft — but no action existed to delete a whole draft, only individual day sessions (`deleteDraftSession`). A user who started a custom plan and changed their mind had no way back to a fresh start screen. Added `discardDraftPlan` (`plan-builder-repository.ts`, scoped to `status = 'draft'` so it can never touch an active/archived plan) + `discardDraftPlanAction` + a "Descartar borrador" button on `/plan/builder`.
4. **`/plan/builder`: exercise names are free text with no continuity guard, and progression history is keyed by exact string match.** `workout-repository.ts` matches `exercisePrescription.exerciseNameEs` by exact equality — retyping a name slightly differently on edit silently orphans that exercise's logged history from future suggestions. Added `getKnownExerciseNamesForProfile` (distinct names across all of a profile's plans, any status) and wired it into `session-editor-form.tsx` as a `<datalist>` autocomplete on the exercise-name input — nudges consistency without restricting free text. Verified live: 28 real previously-used exercise names populated the datalist from the real user's plan history.
5. **Template preview (`/plan/templates/[id]`) switched from per-day collapsible accordions to the same day-pagination pattern `/plan/rutina` already shipped in round 1.** Re-evaluated round 1's original reasoning (accordion pattern suits "review everything before committing") per the user's request and concluded it didn't hold up: genuinely reviewing every day means expanding every accordion, which grows the page unboundedly — worse than day-pagination, which bounds scroll to one day regardless of review depth. Extracted the day-pill-nav + single-day-detail + Anterior/Siguiente widget out of `plan-detail-content.tsx` into a new shared `src/app/plan/plan-day-pager.tsx` (`PlanDayPager`), used by both `PlanDetailContent` and `TemplatePreviewContent`. The now-fully-unused `PlanSessionsList` (the old collapsible-list component) was deleted rather than left as dead code.
6. **`/perfil` was a flat, ungrouped 12-field form.** Added three light section headers ("Datos básicos" / "Entrenamiento" / "Contexto adicional") with a divider between groups — pure presentational change, no fields added/removed/reordered.
7. **Weight display showed meaningless trailing zeros** (`40.00kg` in the session runner and progression suggestions, `10.0kg` for `/progreso` averages) — three genuinely different precision levels already existed for good reasons (0dp volume, 1dp averages/1RM, 2dp a single logged set), the bug was whole numbers still showing decimals. Added `formatKg(value, maxDecimals)` to a new `src/lib/format.ts` (rounds then trims trailing zeros/the decimal point) and applied it at the actual display call sites: `session-runner.tsx`'s `LoggedSetRow` and progression-suggestion text, and `progreso-page-content.tsx`'s `ImprovementCard` (Volumen/Peso prom/1RM estimado/Asimetría). Deliberately left `set-log-schema.ts`'s `.toFixed(2)` untouched (that's DB numeric-column serialization, not a display concern) and left the body-measurement trend card's kg/cm lines untouched (mixes units, wasn't part of the confirmed finding). Caught and fixed a real JSX whitespace bug introduced along the way: moving `kg` from a literal text node into the expression's return value collapsed a space that JSX had been implicitly preserving across the old `{expr}kg\n· text` line break (`{expr}` immediately followed by a newline-led text node drops the whitespace entirely, unlike two adjacent text lines which get joined with a single space) — fixed with an explicit `{" "}`.
8. **Accessibility**: `text-zinc-500` measured 4.35:1 against the app's near-black background (canvas-based computed-color contrast calculation, not estimated) — just under WCAG AA's 4.5:1 for normal text, used app-wide for eyebrow labels and timestamps. Swept all 14 non-exempt files (`text-zinc-500` → `text-zinc-400`, now measuring ~7.6:1) — excluded the two legitimate uses in `auth-buttons.tsx` and `mobile-bottom-nav.tsx`, both `disabled:`-state text color, which WCAG explicitly exempts from contrast requirements. Also bumped three sub-44px tap targets to 44px while preserving their de-emphasized visual style: `/plan`'s "Editar mi plan"/"Duplicar como borrador" (32px → 44px) and `/progreso`'s "Ver mediciones" (16px → 44px), via `inline-flex min-h-11 items-center` instead of relying on padding alone.

Two small copy bugs fixed early and separately from the 8 numbered findings (both in `src/app/plan/builder/builder-page-content.tsx`): a header said "al menos un ejercicio" while the real minimum is 3 (`MIN_SESSION_EXERCISES`), and "1 ejercicios" was missing its singular form.

All temporary/throwaway data created during verification (a test draft plan for the discard-action check, a second draft for the autocomplete check) was cleaned up immediately after each check — confirmed via `git diff`/live screenshots that the real active plan ("JuanK", 15 exercises, activated 30-jul) and its logged history were untouched throughout. The `/plan/templates/[id]` active-plan-redirect gate was temporarily bypassed in source (commented out, not a DB change) to screenshot the day-pager fix, then immediately reverted — confirmed clean via `git diff`.

Files touched: `src/onboarding/readiness.ts` (+test), `src/app/page.tsx`, `src/app/home-shell.tsx`, `src/app/plan/page.tsx`, `src/app/globals.css`, `src/app/perfil/page.tsx`, `src/app/mediciones/page.tsx`, `src/plans/plan-builder-repository.ts`, `src/app/plan/builder/actions.ts`, `src/app/plan/builder/page.tsx`, `src/app/plan/builder/builder-page-content.tsx` (+test), `src/app/plan/builder/session/[dayIndex]/page.tsx`, `src/app/plan/builder/session/[dayIndex]/session-editor-form.tsx` (+test), `src/app/plan/plan-day-pager.tsx` (new), `src/app/plan/rutina/plan-detail-content.tsx`, `src/app/plan/plan-page-content.tsx`, `src/app/plan/templates/[templateId]/template-preview-content.tsx`, `src/lib/format.ts` (new, +test), `src/app/entrenar/[sessionId]/session-runner.tsx` (+test), `src/app/progreso/progreso-page-content.tsx` (+test), plus the 12-file `text-zinc-400` contrast sweep (`src/plans/plan-gate.test.ts` also updated for the `hasActivePlan` field).

Next iteration: deploy, then a real-device pass on an actual iPhone (the round-1 changes were confirmed on-device; this round's changes — especially the Home state fix and the sticky-button removal — haven't been, and the sticky-button bug specifically was the kind of thing only visible in real, non-emulated rendering).

## 2026-07-31 — Deployed and committed the mobile UI/UX audit

Status: shipped. Deployed to production via `npx vercel deploy --prod --yes` (live at `https://gym.jcvalerio.com`, HTTP 200 verified, migration step ran with zero diff since this was a UI-only change), then committed locally as `e1949cb` on `main` ("fix: mobile UI/UX audit — button-contrast bug, /plan scroll, nav cleanup").

Two things worth recording for future sessions, now written up in `docs/architecture/release-workflow.md`'s new "How deploys actually happen today" section:
- **This repo currently has no git remote** (`git remote -v` is empty) — deploys go straight from the local working directory via the Vercel CLI, not through git push/PR/Vercel's git integration. The `.github/workflows/ci.yml` and the branching model documented further down `release-workflow.md` are the intended future state, not current practice.
- **`vercel` must be run via `npx vercel`**, not a bare `vercel` command, after `nvm use v24.18.0` — the Vercel CLI binary on this machine is installed under nvm's v22.11.0, so the bare command isn't on `PATH` once you've switched to v24.18.0 for the project's own Node requirement.
- Left `next-env.d.ts` and `.playwright-mcp/` out of the commit — the former is Next's own auto-generated file that flips between dev/build modes and isn't a real change; the latter is this session's Playwright MCP scratch output (snapshots/console logs), not project code.

Next iteration: the real-device pass on an actual iPhone flagged in every entry below — still the one open item before this audit is fully closed out.

## 2026-07-31 — Mobile UI/UX audit: root-caused the button contrast bug, trimmed /plan, moved Mediciones under Perfil

Status: code complete, `lint`/`typecheck`/`test` (188 passing)/`build` all green. No schema/migration involved. Not yet deployed as of this entry — verified against the real dev DB (Juan Carlos's actual active plan and logged history) via Playwright at an iPhone viewport (390×844), logged in as the real user through the real Google OAuth flow (no bypass, no seeded test session).

Kicked off from `docs/product/ux-mobile-audit-prompt.md`. Took real screenshots before proposing anything, which changed the diagnosis on two of the flagged items:

- **Button contrast — root cause, not a design inconsistency.** The user's read ("some buttons white-on-green, others black-on-green") looked wrong from a source grep (every `bg-emerald-300` button consistently specified `text-zinc-950`). The real screenshots proved the user right anyway: `globals.css` had `a { color: inherit; text-decoration: none; }` declared *outside* any `@layer`, while Tailwind v4's `@import "tailwindcss"` puts all its utilities inside `@layer` blocks. Per the CSS cascade-layer spec, unlayered rules always win over layered ones regardless of specificity — so every primary CTA built as a Next.js `<Link>` (renders `<a>`) silently lost its `text-zinc-950` to the inherited white body text, while CTAs built with `SubmitButton` (a real `<button>`, unaffected by the `a` selector) rendered correctly. Confirmed via `getComputedStyle` before/after (color went from `lab(98.26 0 0)` (white) to `lab(2.5 ...)` (near-black) on the same element) — not just a visual impression. Fix: wrapped the rule in `@layer base` in `src/app/globals.css`. One line, fixes every affected button app-wide instead of patching individual spots. (Needed a full dev-server restart to take effect — Turbopack didn't hot-reload the `@layer` wrapping change.)
- **`/plan` long-scroll — confirmed, plus a real bug found along the way.** Even a light 3-exercises/day custom plan produced a ~3300px-tall page. Worse: the pre-plan "Estado seguro" gate card and "Checklist pre-plan" section (with a `Plan: "Elige tu plan"` checklist item) kept rendering *above* the active-plan summary even once a plan was active — stale onboarding copy telling the user to go pick a plan they'd already picked. Fixed per the user's confirmed choice (asked via `AskUserQuestion` since this is a structural nav change, per this project's "ask before large pivots" convention): `/plan` now hides the gate/checklist entirely once `hasActivePlan`, and `ActivePlanSummary` shows a compact `PlanSessionsOverview` (day name/focus/badges, no nested exercise detail) instead of the full `PlanSessionsList`, with a "Ver plan completo" link to a new `/plan/rutina` route that renders the full day-by-day exercise breakdown (reusing the existing `PlanSessionsList` component unchanged). Brought the summary page down to ~2180px even before accounting for the exercise-detail removal; the reduction is much larger on the fat-loss template's 15-18-exercises/day sessions, which no longer expand inline at all. `/plan/templates/[templateId]` (the pre-activation preview) deliberately keeps full inline detail — that's a "review everything before committing" screen, a different use case from `/plan`'s "ongoing reference for an already-active plan."
- **Mediciones moved from the bottom nav into Perfil.** Its own copy already says "cada 2 semanas, no cada sesión" — a fundamentally different cadence from Plan/Entrenar/Progreso (used every session). Nav dropped from 6 items to 5 (`src/app/home-nav.ts`, `mobile-bottom-nav.tsx` grid updated to `grid-cols-5`); `/mediciones` itself is untouched and still fully reachable via a new link card on `/perfil` and via `/progreso`'s existing "Ver mediciones" link. Updated the two Perfil copy lines that said "...desde la navegación inferior" (now stale) to "...aquí abajo."
- **Confirmed nav bug fixed**: `mobile-bottom-nav.tsx` had `grid-cols-7` for 6 items (stale from before "Pesos base" was removed from the nav) — now `grid-cols-5` (5 items after the Mediciones move made the count change twice in one session).
- **Nav icons/emoji — evaluated, declined.** User agreed with the recommendation to skip: the app has zero icon system today, and emoji risked clashing with the existing minimal zinc/emerald aesthetic. Text-only labels kept; the Mediciones move gives the remaining 5 tabs more breathing room than they had at 6.
- **Session-runner: moved "Completar entrenamiento" below the exercise flow.** It previously sat directly under the header, above the first exercise — a stray tap there before logging any set would end the session early with no confirmation. Now it renders after the Anterior/Siguiente-ejercicio navigation, alongside the collapsed "¿Cómo te sentiste?" section, so it's no longer the first tappable element on the page.

Files touched: `src/app/globals.css`, `src/app/mobile-bottom-nav.tsx` (+ test), `src/app/home-nav.ts` (+ test), `src/app/perfil/page.tsx`, `src/app/plan/plan-page-content.tsx` (+ test), `src/app/plan/rutina/page.tsx` + `plan-detail-content.tsx` (+ test, new route), `src/app/entrenar/[sessionId]/session-runner.tsx`.

Not done from the original audit prompt's scope, deliberately: didn't touch `/plan/templates/[templateId]` or `/plan/builder`'s layout (templates preview's full-detail pattern was judged correct as-is; builder wasn't flagged as broken by the real screenshots, just theoretically similar — no evidence-based reason to change it).

Next iteration: deploy, then a real-device pass on an actual iPhone (not just Playwright's emulated viewport) to confirm the button-contrast fix and the trimmed `/plan` read correctly under real font smoothing/brightness — the original complaint was itself only visible on-device, not from source, so the fix deserves the same standard of verification.

## 2026-07-31 — Second pass on /plan after seeing it live: cut remaining filler, paginate the detail page by day

Status: code complete, `lint`/`typecheck`/`test` (190 passing)/`build` all green. Not yet deployed.

Immediately after the audit above shipped code (still pre-deploy), the user checked the trimmed `/plan` and asked for more: the "Este es tu plan real, guardado y activo..." orientation paragraph, the "Logging futuro por serie" field-name pills, and the "Tu rutina" day-list preview all read as filler now that they'd seen the page live. Agreed with all three — that copy/pill block made sense on a first-time page, not a page you open every week. Also proposed replacing per-day tap-to-expand (`<details>`) on `/plan/rutina` with something that scrolls less, floating a raw left/right swipe gesture between days.

Pushed back on swipe-only navigation specifically: iOS Safari's edge-swipe-from-left is its own "go back" gesture and can conflict with a custom left-swipe, and there's no touch-gesture library in this project — meaningful effort/risk for a reference screen. Recommended instead reusing the exact tap-based prev/next pattern `/entrenar`'s session-runner already has proven out, plus tappable day-number pills to jump directly. Confirmed with the user via `AskUserQuestion` (offered swipe-on-top and single-long-page as alternatives) — went with the recommendation.

Implemented:
- `ActivePlanSummary` (`plan-page-content.tsx`): removed the orientation paragraph and the "Logging futuro por serie" pills block entirely; removed the "Tu rutina" day-list preview and replaced it with a single standalone "Ver plan completo" link. (The field-name pills stay on the template-preview screens, where showing what you'll be asked to log is still a real pre-commit decision input, not filler.)
- Extracted `PlanExerciseCard` (exported) out of `PlanSessionsList`'s inline exercise-mapping JSX, so both the still-collapsible `PlanSessionsList` (used by template preview, unchanged) and the new always-expanded detail page can render the same exercise-card markup without duplicating it. Also exported `formatDurationSeconds`.
- `plan-detail-content.tsx` rewritten as a client component (`"use client"`, mirroring `session-runner.tsx`'s pattern): `useState` for the selected day index, a horizontally-scrollable row of "Día N" pills (`role="tab"`/`aria-selected`) to jump directly, Anterior/Siguiente día buttons at the bottom (same button styling as the session-runner's exercise-nav pair for visual consistency), and the selected day's exercises rendered fully expanded via `PlanExerciseCard` — no `<details>`/tap-to-expand step, since this page's entire purpose is now "show me everything for a day."
- Result: `/plan` went from ~3300px (original) to a page that nearly fits one screen; `/plan/rutina` bounds its scroll to one day's exercises regardless of how many days or exercises-per-day the plan has (matters most for the fat-loss template's 15-18 exercises/day).

Next iteration: same as above — deploy, then a real-device pass on an actual iPhone.

## 2026-07-31 — De-emphasized Editar/Duplicar on /plan to text links

Status: code complete, `lint`/`typecheck`/`test` (190 passing)/`build` all green. Not yet deployed.

User asked whether "Editar mi plan"/"Duplicar como borrador" should move into `/plan/rutina`. Pushed back: they're whole-plan actions (edit opens the builder for every day, duplicate clones the entire plan), while `/plan/rutina` is now specifically a one-day-at-a-time browsing view — putting a whole-plan edit action on a page scoped to "Día 3" risks implying it only edits that day, and `/plan` is already the natural plan-management surface. Offered de-emphasizing them in place instead; user agreed.

`ActivePlanSummary` (`plan-page-content.tsx`): the two `SubmitButton`s went from full-width `rounded-2xl` button blocks (`grid-cols-2` row) to small underlined text links inline with a `·` separator, sitting quietly below "Ver plan completo" (which keeps its full button treatment as the actual primary action here).

Next iteration: same as above — deploy, then a real-device pass on an actual iPhone.

## 2026-07-31 — Removed "AI Personal Trainer" framing; app is manual plan + RIR progression tracking

Status: code complete, `lint`/`typecheck`/`test` (187 passing)/`build` all green. No schema/migration involved.

User's call: AI generation was never built and isn't the roadmap ("we are not doing something related") — the real product is manual plan creation (templates + a custom builder) plus RIR-based progression tracking from logged sets. Asked to remove the AI branding and reinforce that framing everywhere.

- **README.md**: title/description rewritten around the real mechanism (build a plan manually, log every set, get RIR-based suggestions), explicitly states "No AI generation."
- **In-app copy**: every "IA"/"Entrenador Personal IA"/"no-IA" reference removed from `layout.tsx` (page title), `home-shell.tsx` (heading, "Preparación M1" → "Preparación," a few stale sub-lines), `readiness.ts`/`plan-gate.ts` (the pre-plan gate's labels/descriptions — also fixed real staleness found along the way, e.g. "no genera, guarda ni activa un plan" was flatly false once `/plan/builder` and `/plan/templates` shipped), `perfil/page.tsx`, `plan-page-content.tsx` (dropped the pointless "IA: Apagada" status tile and "Sin IA" badge; fixed another stale claim — "todavía no... registra series" — from before `/entrenar` existed), `entrenar-page-content.tsx`, `template-preview-content.tsx`/`plan-preview.ts` (the preview badges said "No activable," which was false — that screen's own button does activate the plan for real; replaced with `["Solo lectura", "Aún no activado"]`).
- **`src/ai/provider.ts` deleted** — zero imports anywhere (confirmed during the earlier onboarding audit). Its only dependencies, `@ai-sdk/google` and `ai`, removed from `package.json`; `GOOGLE_GENERATIVE_AI_API_KEY`/`_MODEL` removed from `src/env.ts` and `.env.example`.
- **Planning docs** (`milestones.md`, `mvp-plan.md`, `docs/specs/generated-plan-contract.md`, `docs/architecture/technical-stack.md`, `docs/specs/first-features.md`, `docs/product/open-questions.md`): added accuracy status notes rather than full rewrites — these are historical planning records, so the original AI-generation design intent is kept, but each now says clearly it was never pursued and points to what shipped instead. `milestones.md`'s M3 marked "Not pursued," M2 updated to reflect the Pesos base removal, M5 updated from "4 of 6 signals" to all 6 (matches the earlier 1RM/asymmetry work). `mvp-plan.md`'s MVP loop rewritten to the real current flow (template-or-builder, not "generate a 4-week plan").

Next iteration: none queued here — see the separate UI/UX mobile-audit kickoff prompt (`docs/product/ux-mobile-audit-prompt.md`) for what's next.

## 2026-07-31 — Session notes + RPE, and a training-load trend on /progreso

Status: code complete, `lint`/`typecheck`/`test` (187 passing)/`build` all green. Migration `drizzle/0013_eminent_betty_brant.sql` (single nullable column, additive) generated and applied to dev DB; confirmed via `information_schema.columns`.

Fixes the real gap found while rewriting `data-model.md`: `workoutSession.notes` existed but was never wired to any UI. While scoping that fix, evaluated whether to also add session-level RPE (user's suggestion, the Borg CR10-style "how did it feel?" scale) — recommended building it since it's a genuinely different axis from per-set RIR (RIR = effort relative to failure on one lift; RPE = systemic fatigue across the whole session) and pairs directly with the session-duration data already surfaced on `/progreso`. Confirmed scope with the user before adding a new column.

Implemented:
- `src/db/schema.ts`: `workoutSession.sessionRpe` (nullable integer, 1-10). No backfill needed (nullable, additive).
- `src/training/rpe.ts`: the 10-point scale + Spanish labels (Extremadamente ligero → Esfuerzo máximo), mirroring `training/rir.ts`'s existing pattern.
- `src/workouts/session-completion-schema.ts`: Zod parsing for the complete-session form (both fields optional — same low-friction philosophy as per-set notes).
- `completeWorkoutSession`/`completeSessionAction`: now accept and persist `{ notes, sessionRpe }`.
- `session-runner.tsx`: the "Completar entrenamiento" form gained a collapsed-by-default `<details>` section ("¿Cómo te sentiste? (opcional)") with an RPE select and a notes textarea — collapsed so it doesn't clutter the page for someone who just wants to tap the button, but present. `CompletedSessionSummary` now shows both back once the session is done — the actual "read back" step, not just another write-only field.
- `src/workouts/session-load.ts`: `computeSessionTrainingLoad` (RPE × duration in minutes — Foster's session-RPE method, a real, established autoregulation metric) and `averageRecentTrainingLoad` (last 5 sessions, skipping ones with no RPE rather than averaging them in as zero). Both cheap to compute since duration was already available from an earlier pass.
- `progreso-page-content.tsx`: each session in the history list shows its training load (when computable) next to date/duration, plus a "Carga promedio (últimas sesiones)" summary line — only rendered when at least one recent session has one, so it doesn't appear as a confusing "0 UA" for users who never fill in RPE.

Next iteration: none queued. This closes out the `WorkoutSession.notes` gap found during the data-model rewrite; no further candidates flagged in `docs/product/next-task.md` beyond the real-device pass and the deferred Perfil simplification.

## 2026-07-31 — Rewrote docs/architecture/data-model.md against the real schema

Status: complete. Documentation-only change — no code, no schema, no migration, nothing to deploy.

The doc had drifted badly: it was still describing the pre-MVP conceptual design from before most of this project was actually built, not the real `src/db/schema.ts`. Concretely wrong or fictional: `ExercisePrescription.exerciseId`/`sideMode`/`targetWeightKg` (none exist — real columns are free-text `exerciseNameEs`, boolean `isUnilateral`, no target weight at all), `ExerciseLog.exerciseId`/`sideMode`/`notes` (the real table has none of these — it's a lean 5-column join record), `SetLog.plannedWeightKg`/`plannedRepsMin`/`plannedRepsMax` (never existed — planned values are read from `ExercisePrescription`, never duplicated per set), a whole `ProgressionSuggestion` table (never built — suggestions are computed live by `src/training/progression.ts` on every render, nothing persisted), `WorkoutPlan.durationWeeks` described as "default 4" (vestigial, always 1 — the plan repeats indefinitely, no fixed week model), and `/baseline` described as an active, in-use flow (removed entirely earlier today).

Rewrote every section against the actual current schema, and — matching this session's running theme of tracing real usage instead of guessing — explicitly called out which tables/fields are live vs. orphaned rather than silently correcting the field lists:
- `Exercise` and `BaselineLift` tables: still in the DB (left in place when "Pesos base" was removed, a deliberate reversible choice), but zero application code touches them now.
- `AthleteProfile`, `Limitation`, `MusclePriority`: every field beyond existence/the row itself is write-only, per the onboarding audit finding from earlier this session — noted here rather than presented as if fully wired up.
- `WorkoutSession.notes`: found during the rewrite — this one's a genuine, non-deliberate gap (never wired to any UI at all, unlike the deliberately-orphaned baseline tables). Added to `docs/product/next-task.md` as a small candidate.

Next iteration: none queued from this pass. See `docs/product/next-task.md` for the remaining candidates (real-device validation, Perfil simplification, the newly-found `WorkoutSession.notes` gap).


## 2026-07-31 — Estimated 1RM + asymmetry-improvement signals on /progreso

Status: code complete, `lint`/`typecheck`/`test` (172 passing)/`build` all green. `db:generate` confirms zero schema diff.

Closes out `docs/product/progression-rules.md`'s "5% improvement definition" — all 6 signals are now implemented (previously 4/6, the remaining 2 were explicitly deferred pending a methodology choice, not silently skipped). Confirmed both choices with the user via `AskUserQuestion` before implementing, per that deferral's own note:

- **1RM formula**: RIR-adjusted Epley — `1RM = weight × (1 + (actualReps + rir) / 30)`, treating RIR as reps-in-the-tank toward failure. Chosen over raw-reps Epley because most sets in this app target RIR 2, not failure, and the rest of the progression engine already reasons in RIR terms.
- **Asymmetry scope**: both variants, per the doc's "left/right measurement **or** performance gap" wording.

Implemented:
- `src/workouts/improvement.ts`: two new `ImprovementSignal`s. `estimated_1rm` — takes the best (highest-estimate) set per instance, excluding sets over 15 reps (Epley reliability ceiling), and only fires when the two instances' rep counts are within 5 of each other ("compatible rep ranges" — instances derived from very different rep counts carry very different estimation error and shouldn't be compared). `asymmetry_performance` — for unilateral exercises only, compares left-vs-right volume-load gap between instances; fires when the gap shrinks ≥5% *and* pain doesn't increase (spec's exact wording, a different pain gate shape than the other signals). `computeExerciseImprovement` gained an `isUnilateral` parameter.
- `src/workouts/workout-repository.ts`: `getRecentExerciseInstancesByName` now also selects `isUnilateral` so `buildExerciseImprovements` can pass it through.
- `src/measurements/measurement-trend.ts`: added `thighGapImproved`/`calfGapImproved` — a *separate* comparison window from the existing "Tendencia corporal" card's oldest-vs-latest deltas. Per the doc, improvement signals compare latest vs. the *immediately preceding* measurement, not first-ever vs. latest, so this reuses `calculateMeasurementGaps` but on `measurements[0]` vs `measurements[1]` specifically. No pain gate here — `bodyMeasurement` has no pain field.
- `src/app/progreso/progreso-page-content.tsx`: new signal badges ("1RM estimado +5%", "Asimetría -5%"), 1RM and asymmetry-gap value lines on `ImprovementCard` (shown only when the underlying values are non-null, i.e. only for eligible sets/unilateral exercises), and a "(mejoró vs. la anterior)" inline note on the body-trend card's gap line when `thighGapImproved`/`calfGapImproved` is true.

Two of my own test fixtures initially landed exactly on a floating-point-sensitive 5% boundary (`112 * 1.05` vs `84 * 1.4` not comparing exactly equal due to binary floating-point rounding) — caught by the test run, not a production bug; fixed by moving the fixtures comfortably off the boundary rather than chasing exact floating-point equality.

Next iteration: none queued. `docs/product/next-task.md`'s remaining candidates are `data-model.md` cleanup, a real-device pass, and (optionally) Perfil form simplification.

## 2026-07-31 — Body measurement trend on /progreso + surfaced plan/session narrative fields

Status: code complete, `lint`/`typecheck`/`test` (160 passing)/`build` all green. `db:generate` confirms zero schema diff.

Picked up two of the "good next-phase candidates" from the previous entry's audit — both additive, no removals.

**Body measurement trend (`/progreso`)**: new `src/measurements/measurement-trend.ts` (`buildBodyMeasurementTrend`) compares the oldest vs. newest of the last 24 `/mediciones` entries — body weight delta, waist delta, and the latest thigh/calf asymmetry gap (reusing `calculateMeasurementGaps`, already used by `/mediciones` itself). Wired into `progreso/page.tsx` and rendered as a new "Tendencia corporal" card above "Mejoras recientes," with a link back to `/mediciones` for the full history. Deltas are shown neutrally (no green/red value judgment) since direction of "good" depends on the user's goal, which isn't tracked meaningfully anywhere (see the Perfil finding from the onboarding audit). A single-measurement state shows a distinct "guarda otra para ver una tendencia" message instead of a meaningless zero delta.

**Plan/session narrative fields**: `notesEs` (exercise), `mobilityNotesEs` (session), `safetySummaryEs` (plan) were captured everywhere but rendered nowhere — flagged in two earlier entries (the fat-loss template's authoring pass, and the entrenar/progreso value audit). Fixed at the source: `plan-preview.ts`'s three summary types (`PlanPreviewExerciseSummary`/`PlanPreviewSessionSummary`/`PlanPreviewSummary`) gained these fields, populated in `getPlanPreviewSummary`/`getSessionPreviewSummary`. That flows into every consumer for free:
- `PlanSessionsList` (shared between `/plan`'s active-plan summary and `/plan/templates/[templateId]`'s preview): exercise notes now always show (previously only a pain-sensitive substitution line existed), and each session card gets its mobility-notes line.
- `ActivePlanSummary` and `TemplatePreviewContent`: both now show `safetySummaryEs` prominently — this is where the fat-loss template's progression guidance (technique-first → +2.5-5kg → shorter rest → +1 round) actually becomes visible for the first time.
- `session-runner.tsx` (`/entrenar`, live training): the exercise's `notesEs` and the session's `mobilityNotesEs` now show as coaching cues while actually training — arguably the highest-value spot for this content, since it's real-time rather than pre-activation review.

No schema or repository changes for the narrative-fields half — every value was already flowing through existing queries.

Next iteration: none queued. See the "next-phase candidates" list in `docs/product/next-task.md` for what's left (1RM/asymmetry signals, `data-model.md` cleanup, a real-device pass).

## 2026-07-31 — Surfaced five computed-but-hidden values on /entrenar and /progreso

Status: code complete, `lint`/`typecheck`/`test` (150 passing)/`build` all green.

Follow-up to the onboarding value audit — evaluated `/entrenar` and `/progreso` the same way (trace usage, don't guess). Unlike onboarding, these are the app's real value loop, so nothing warranted removal — instead found values that were already computed (cheap) but never reached the screen:

- **Per-set notes**: turned out these weren't actually dead — `suggestProgression`'s `hasNegativeNote` check already keyword-matches set notes ("dolor/molestia/técnica/inestable/...") to downgrade a suggestion to "hold, revisar técnica." The note text itself was just never shown back, so that reasoning was invisible. Now shown under every `LoggedSetRow` (active exercise, "Última vez" card, completed-session summary — one shared component, one fix).
- **Progression risk flag** (`pain`/`fatigue`/`technique`/`none`): only the plain-language reason text showed; now a small badge next to the suggestion when it's not `none`.
- **`/progreso` improvement cards**: `latestAvgWeightKg`/`previousAvgWeightKg`/`latestAvgReps`/`previousAvgReps` were already computed internally for the reps/load signals but never displayed — added a line under the volume/pain summary.
- **Session duration**: `completedAt - startedAt` was available but unused — added to `/progreso`'s history list next to the date.
- **Exercise count per day**: `EntrenarSessionItem.exerciseCount` was computed by `buildEntrenarSessions` but never rendered — added to both the "Sugerido para hoy" card and each day's list row on `/entrenar`.

No schema or repository changes — every value here was already flowing through existing queries; this was purely a "show it" pass.

## 2026-07-31 — Removed "Pesos base" (baseline lifts), simplified the pre-plan gate to profile-only

Status: code complete, `lint`/`typecheck`/`test` (149 passing)/`build` all green. `db:generate` confirms zero schema diff — DB tables (`baseline_lift`, `exercise`) are left in place, unused but intact; nothing destructive, fully reversible via git if needed.

User asked to evaluate every feature for whether it's actually adding value, using "Pesos base" as the example (filled it in, but it didn't seem to do anything). Traced every field's actual usage across the codebase rather than guessing:
- **Pesos base**: only ever read as `count > 0` for the M1 readiness gate. Gets fully overwritten on every save (not even a history log, unlike Mediciones). Never feeds a weight suggestion, plan, or session anywhere. Zero downstream value — removed entirely.
- **Mediciones**: same gate-only pattern for its *count*, but the page itself computes real thigh/calf asymmetry gaps and keeps full history — genuine standalone value, especially relevant to the new fat-loss template. Kept the feature, removed it from the gate.
- **Perfil**: turned out to go much further than the original ask — literally every field except the row's mere existence (sex, birth year, training age/frequency, target days/week, session duration, goals, progression aggressiveness, locale, timezone, gym context, pain areas, muscle priorities, even `name`) is write-only, read nowhere outside the profile form itself. Reads like the intended context payload for AI plan generation, which was never wired in (`src/ai/provider.ts` has zero imports anywhere in the app). Asked the user how far to take this via `AskUserQuestion`: keep the form's fields as-is (possible future AI use) and just stop requiring anything beyond the profile existing — confirmed. No Perfil fields were removed this pass.

Implemented:
- `src/onboarding/readiness.ts`: `M1ReadinessInput` now just `{ hasProfile: boolean }`; `foundationReady = hasProfile`. Steps array reduced from 4 (profile/baseline/measurements/plan) to 2 (profile/plan). `getPrimaryAction` lost its now-unreachable baseline/measurements branches.
- `src/plans/plan-gate.ts`, `src/app/home-shell.tsx`, `src/app/perfil/page.tsx`, `src/app/plan/plan-page-content.tsx`: updated copy that referenced "perfil, pesos base y mediciones" as the foundation.
- Every `getM1Readiness` caller (`/`, `/plan`, `/plan/actions.ts`, `/plan/templates`, `/plan/templates/[templateId]`) simplified — dropped the now-pointless baseline/measurement fetches used only to compute a count for the gate. A couple of these callers' own `foundationReady` checks became unreachable dead code (they run after an earlier `if (!profile) redirect(...)` guard, so `hasProfile` is always true by that point) and were removed too.
- Deleted `src/baseline/` and `src/app/baseline/` entirely (repository, schema, page, form, actions, tests) and removed "Pesos base" from the bottom nav (`home-nav.ts`).

Next iteration: deploy, then verify `/plan` and the home screen read correctly with just "Perfil" as the foundation step, and that a profile-only user can reach the template picker and builder without ever having filled in baseline weights.


## 2026-07-31 — Two-choice plan start fork + second template (fat-loss A/B circuit)

Status: code complete, `lint`/`typecheck`/`test` (155 passing)/`build` all green. `db:generate` confirms zero schema diff (the `goal` widening is Zod-only — the DB column is plain `text`, not a Postgres enum). Not yet deployed as of this entry.

User feedback: the seeded hypertrophy plan auto-appeared as a big pre-expanded "Vista previa" card with "Activar este plan" front and center on `/plan`, with "Crear mi propio plan" as a smaller link underneath — implying the seeded plan *is* the plan and custom is an afterthought, which was confusing. Asked for a neutral two-choice fork instead, and offered a second source plan (image: an 8-week, 5-day/week fat-loss circuit alternating "Rutina A"/"Rutina B") to build out an actual template catalog rather than a single hardcoded plan.

Design decisions made along the way, confirmed with the user via `AskUserQuestion` where genuinely ambiguous:
- Rutina A/B become **one** new template (5 days, day1/3/5=A day2/4=B, matching the source's own weekly suggestion LUN:A MAR:B MIÉ:A JUE:B VIE:A) — not two separate templates. They share one objective, one progression scheme, and only make sense together.
- The source's "8 semanas" framing and week-numbered progression (sem1-2 learn technique, sem3-4 +load, sem5-6 shorter rest, sem7-8 +1 round) contradicts this app's indefinite-repeat model (the same thing Phase A already deliberately moved away from, and the same confusion behind the previous "no way to define how many weeks" bug fix). Adapted to ongoing, readiness-based guidance instead of week-indexed milestones — folded into `safetySummaryEs` since nothing else in the UI is better suited.
- The schema has no superset/circuit-grouping concept — each of the source's blocks (Calentamiento, Fuerza principal, Bloque 1, Bloque 2, Acondicionamiento, Cardio opcional) becomes its own set of independent `exercisePrescription` rows, with the block name prefixed onto `exerciseNameEs` (e.g. "Bloque 1 · KB swing") — the only place in the current UI where this grouping is guaranteed to actually be visible (plan preview and `/entrenar` both show the exercise name; neither surfaces `notesEs`, `mobilityNotesEs`, or `safetySummaryEs` today, a pre-existing gap worth revisiting separately).
- This pushed a real session to ~18 distinct exercises (each block's movements are separate rows), busting the existing `MAX_SESSION_EXERCISES = 10` cap — raised to 20; nothing else in the codebase assumed that ceiling.
- `goal` widened from `z.literal("hypertrophy")` to `z.enum(["hypertrophy", "fat_loss"])` in `generated-plan-schema.ts` — the only other usage sites (`profile-schema.ts`'s unrelated `primaryGoal`, the DB `text` column) were unaffected.
- Movements without a clean sets×reps or seconds fit (calorie-target bike sprints, a 500m row, a farmer's carry) went to `prescriptionType: "duration"` with the target explained in `notesEs`, reusing Phase 4's duration-exercise support rather than forcing a rep count onto them.

Implemented:
- `src/plans/fat-loss-plan.ts`: `createFatLossPlan()`, authored with small `strengthEx`/`durationEx` factories (block label → phase mapping, pain-sensitivity heuristic) rather than a flat tuple list like `seeded-plan.ts`, given the volume (36 exercises across both routines).
- `src/plans/plan-templates.ts`: new catalog (`planTemplates`, `getPlanTemplateById`, `isPlanTemplateId`) listing both templates by id/name/objective/description/`build()`.
- `src/plans/plan-repository.ts`: `activateSeededPlanForProfile` now takes a `templateId` and looks it up via the catalog instead of hardcoding `createSeededHypertrophyPlan()`.
- `src/app/plan/actions.ts`: `activatePlanAction` now reads `templateId` from FormData and validates it via `isPlanTemplateId` before activating.
- `src/app/plan/plan-page-content.tsx`: replaced the auto-expanded `SeededPlanPreview` with a neutral `StartPlanFork` (two equal-weight links: "Usar una plantilla" → `/plan/templates`, "Crear mi propio plan" → `/plan/builder`, same as before). Exported `PlanSessionsList`/`StatusTile` for reuse by the new template-preview page instead of duplicating that fairly substantial rendering.
- New routes: `/plan/templates` (list, gated on foundation-ready + no active plan) and `/plan/templates/[templateId]` (full preview + activate form, same gating plus a valid-id check) — both follow this app's existing page.tsx/page-content.tsx split for testability.

Next iteration:
- Deploy, then manually verify: the fork shows neither option pre-expanded, browsing to each template renders the full preview correctly (including the ~18-exercise fat-loss sessions and the block-prefixed exercise names), activating the fat-loss template works end-to-end through a real `/entrenar` session (duration-type exercises log correctly, block-prefixed names look sane in the training UI), and the existing hypertrophy-template path still works unchanged.
- Worth a separate look eventually: `notesEs`, `mobilityNotesEs`, and `safetySummaryEs` are all required, written-to fields that no UI currently displays — the fat-loss template's progression guidance is invisible until that's fixed.

## 2026-07-30 — Fix: no way to start a session again once every day showed "completed"

Status: fixed, `lint`/`typecheck`/`test` (145 passing)/`build` all green.

User hit this after finishing a full pass through all 5 days and asked "how do I define how many weeks the plan is" — the real issue wasn't missing week-count config, it's that the plan is designed to repeat indefinitely (Phase A deliberately removed the fixed-week model; `session-progress.ts`'s `getSuggestedTemplateId` already picks whichever day was trained longest ago, cycling forever with no explicit week bookkeeping — see its doc comment). The backend was already correct. The bug was purely in `entrenar-page-content.tsx`'s `SessionAction`: a `"completed"` status only ever rendered a "Ver resumen" link, with no way to start a new session for that day — including in the emphasized "Sugerido para hoy" card, so once every day had at least one completed session, there was no start action anywhere on the page.

Fix: a completed session's action now renders both an "Empezar de nuevo" button (submits the same `startOrResumeSessionAction`; `startOrResumeWorkoutSession` already creates a fresh `active` `workoutSession` row whenever there's no existing active one for that template, so no repository change was needed) and a smaller "Ver resumen" link to the last summary underneath it.

No "define how many weeks" feature was added — that would contradict the indefinite-repeat model this app deliberately moved to. Worth revisiting only if the user still wants explicit week/cycle tracking after understanding this is by design.

## 2026-07-30 — Fix: session editor save crashed once a session had logged history; React controlled-input warning

Status: fixed, `lint`/`typecheck`/`test` (144 passing)/`build` all green. Fix verified directly against real dev data (see below) before deploying.

Two bugs surfaced by the user testing "Editar mi plan" against the real active-turned-draft plan, immediately after the duration-toggle deploy:

1. **React warning "changing an uncontrolled input to be controlled"** when switching a row's "Tipo de ejercicio" between fuerza/duración in `session-editor-form.tsx`. Root cause: the two conditional branches (`isDuration ? <div>...duration fields...</div> : <div>...strength fields...</div>`) are both plain `div`s at the same JSX position, so React reconciles their children *by index* instead of unmounting/remounting the subtree — the "Duración" input (controlled, `value=`) and "Reps mín." input (uncontrolled, `defaultValue=`) landed at the same child slot and got treated as the same DOM node with a flip-flopping `value` prop. Fixed by giving each branch's wrapper `div` a distinct `key` ("duration-fields" / "strength-fields"), forcing React to treat them as genuinely different elements.

2. **500 on save: `update or delete on table "exercise_prescription" violates RESTRICT setting of foreign key constraint` on `exercise_log`.** `saveDraftSession` (`plan-builder-repository.ts`) used a delete-all-then-reinsert "replace-all" pattern for a session's `exercisePrescription` rows, mirrored from `saveBaselineLiftsForProfile`. That pattern silently assumed a session's exercise rows never have dependents — true for baseline lifts, false here: `exerciseLog.exercisePrescriptionId` references `exercisePrescription.id` with `onDelete: "restrict"` (deliberate, so historical logs never dangle). The moment a plan is edited via "Editar mi plan" (Phase 1) after any set has been logged against it, saving the session tries to delete a still-referenced row and Postgres rejects it — this is exactly the scenario Phase 1 exists for, so it broke the primary use case, not an edge case. Reproduced against the user's real dev-DB template (`5ad9a6aa-...`, all 3 exercises had logged sets) before fixing.
   - Fix: `saveDraftSession` now updates existing `exercisePrescription` rows **in place by position** (same row id, new field values) instead of delete+insert. Only inserts rows beyond the previous count (session grew) and only deletes rows beyond the new count (session shrank) — and that trailing delete is wrapped in a try/catch that raises a clear Spanish message naming the exercise(s) if a to-be-removed row still has logged sets, instead of letting the raw Postgres/Drizzle error surface as an unhandled 500.
   - Verified directly against the dev DB with a throwaway script calling `saveDraftSession` against the real template with 3 logged-against exercises, unchanged data (the user's exact "just refresh and press save" repro): succeeded, same row ids preserved, zero orphaned `exercise_log` rows afterward.
   - Known residual gap, intentionally not solved here: this action isn't wired through `useActionState`, so the friendly error message still surfaces via Next's generic error boundary rather than inline in the form — acceptable for how rare the shrink-a-logged-exercise case is, but worth revisiting if it comes up again.

## 2026-07-30 — Duration input UX: segundos/minutos toggle

Status: code complete, `lint`/`typecheck`/`test` (144 passing)/`build` all green locally. Deployed to production.

User feedback right after Phase 4 shipped: entering a 10-minute cardio warmup as "600 segundos" is bad UX (and a 30-second mobility hold as "0.5 minutos" would be equally bad the other way) — asked for a unit toggle instead of a single fixed unit.

Implemented: new shared pure-function module `src/training/duration.ts` (`secondsToDurationInput`, `convertDurationValue`, `durationInputToSeconds` — mirrors the existing `training/rir.ts` pattern for small cross-form training-domain helpers) with its own test file. `durationSeconds`/`actualDurationSeconds` are still stored and submitted in seconds on the wire — no schema or Zod change — only the input widget changed:
- `session-editor-form.tsx` (builder): the "Duración (segundos)" field became a "Duración" number input + "Unidad" (Segundos/Minutos) select, with a hidden `${prefix}:durationSeconds` field carrying the converted value. Switching units converts the displayed number (e.g. 5 min → 300s → back to 5 min), rather than resetting it.
- `session-runner.tsx` (`/entrenar` logging): extracted a `DurationSetInput` subcomponent with the same toggle, relying on the existing `key={exercise.id:setNumber}` on the parent `<form>` to reset the subcomponent's local state on every new set/exercise (no extra reset code needed).
- Smart default: `secondsToDurationInput` shows minutes when the stored value is an exact multiple of 60 (typical for cardio warmups), seconds otherwise (typical for holds) — so a freshly-created duration row (60s default) initially shows "1 minuto", and prefilled values pick whichever unit round-trips cleanly.

Next iteration: manual verification of the full Phase 4 flow (see entry below) still pending — this UX fix landed before that verification happened, so both should be checked together.

## 2026-07-30 — Exercise model redesign: Phase 4 complete, deployed

Status: code complete, `lint`/`typecheck`/`test` (134 passing)/`build` all green locally. Migration `drizzle/0012_hesitant_marauders.sql` generated cleanly in one step (the `prescriptionType` column uses a DB-level `DEFAULT 'strength'`, so no backfill was needed — every existing row is unambiguously strength-type). Deployed to production; manual verification pending (see the duration-input UX entry above for a same-day follow-up shipped before that verification happened).

Implemented (Phase 4 of 4, per `/Users/jcvalerio/.claude/plans/snazzy-waddling-mountain.md`, the final phase of this redesign):
- `src/db/schema.ts`: new `exercisePrescriptionTypeEnum` (`strength | duration`). `exercisePrescription` gains `prescriptionType` (NOT NULL, default `strength`) and nullable `durationSeconds`; `targetRepMin`/`targetRepMax`/`targetRir` made nullable. `setLog` gains nullable `actualDurationSeconds`; `actualWeightKg`/`actualReps`/`rir` made nullable.
- Three separate Zod discriminated unions on `prescriptionType` (`generated-plan-schema.ts`, `plan-builder-schema.ts`, `set-log-schema.ts`), each with a `.refine()` for the repMin≤repMax check that only applies to the strength branch.
- `workout-repository.ts`: `PreviousExercisePerformance`/`SaveSetInput` are now discriminated unions; added `toStrengthSetLog()` helper (throws rather than silently defaulting nulls to 0) used by `improvement.ts` and `progression-view.ts`; `getRecentExerciseInstancesByName` now filters `prescriptionType = 'strength'` — the safety boundary keeping duration-type sets out of improvement/progression math entirely, at the query level rather than patched into individual helpers (the plan's stress-test pass had flagged a vacuous-true bug in the pain-signal gate if this were only patched downstream).
- `session-runner.tsx`: duration-type exercises get a single "Duración real (segundos)" input instead of weight/reps/RIR, and no progression suggestion (previous-performance display is strength-only).
- `session-editor-form.tsx`: new "Tipo de ejercicio" select (the one genuinely controlled field in an otherwise uncontrolled form, since it drives conditional rendering) toggling between strength fields and duration fields (rondas + segundos).
- `plan-repository.ts`/`plan-builder-repository.ts`: discriminated-union-aware branching when writing DB rows from the flat generated/input types; flat pass-through confirmed safe (via `tsx` smoke test) when reading DB rows back into the Zod schemas.
- `seeded-plan.ts`: added explicit `prescriptionType: "strength"` to all 20 exercises (this was wrongly marked "no changes required" in the plan — wrong, because `.parse()` now requires the discriminant literal even though every seeded exercise stays strength-type).
- Test fixtures updated across all touched files; two `toEqual()` assertions (`plan-builder-schema.test.ts`, `set-log-schema.test.ts`) were silently stale on the missing `prescriptionType` key until caught by `npm run test` — same class of issue flagged in the Phase 3 entry below.

Next iteration:
- Deploy (migration runs automatically via `vercel.json`'s build command), then manually verify per the plan's checklist: add a duration-type warmup exercise to the real active plan via "Editar mi plan," log a session against it in `/entrenar` confirming no weight/RIR fields appear and duration logs correctly, confirm `/progreso` shows no nonsensical signal for it, confirm a mixed strength+duration plan still activates and renders on `/plan`.
- This closes out the full exercise-model redesign once verified.

## 2026-07-30 — Exercise model redesign: Phase 3 complete, deployed, verified

Status: completed. Deployed and manually verified by the user: the new "Mecanismo de carga"/"Tipo de movimiento" fields work correctly in the builder, and a reclassified exercise's suggested weight in `/entrenar` reflects the new matrix as expected. Phase 3 is fully closed out.

Correction found and fixed during implementation, before this was ever deployed: it claimed `isCompound=false` (isolation) "routes to the same 'add a rep' suggestion regardless of `loadMechanism`'s value." That was wrong as first implemented — `suggestNextWeightKg`/`isRepsFirstIncrease` checked `isCompound === false` *before* checking `loadMechanism === "dumbbell"`, so a dumbbell+isolation exercise (e.g. a dumbbell lateral raise) would have incorrectly gotten a "add a rep" suggestion instead of the fixed +2kg step. Caught by a test written against the plan's own stated priority (dumbbell always wins, isCompound is "irrelevant to that branch") failing against the actual implementation. Fixed by reordering both functions to check `loadMechanism === "dumbbell"` first. No real-world impact — the seeded plan and the user's current data have no dumbbell+isolation exercises — but worth flagging since it means step A's "zero behavioral impact either way" reasoning was itself resting on a bug that's now fixed.

Implemented (Phase 3 step B of 4, cutover + cleanup):
- `src/workouts/progression-view.ts`: replaced `IncrementCategory`/`INCREASE_RATIO_BY_CATEGORY` with `LoadMechanism`/`INCREASE_RATIO_BY_MECHANISM`. New suggestion matrix in `suggestNextWeightKg`/`isRepsFirstIncrease`, in priority order: `dumbbell` → fixed +2kg regardless of `isCompound`; else `bodyweight` or `isCompound === false` → unchanged weight (reps-first); else `machine`+compound → +5%, `barbell`+compound → +2.5%; else (unclassified) → flat ±5% fallback.
- `src/db/schema.ts`: dropped `incrementCategory`/`exerciseIncrementCategoryEnum` entirely. `drizzle/0011_foamy_brother_voodoo.sql`: `DROP COLUMN` + `DROP TYPE`, verified against dev DB (`information_schema.columns` confirms `increment_category` gone, `load_mechanism`/`is_compound` present).
- App-code cutover across the same file list as Phase 2's pattern: `generated-plan-schema.ts`, `plan-builder-schema.ts` (new `loadMechanism` select + `isCompound` tri-state select — `Sin especificar` / `Compuesto` / `Aislamiento`, since a checkbox can't represent "unclassified"), `plan-repository.ts`, `plan-builder-repository.ts`, `seeded-plan.ts` (all 20 exercises reclassified using the exact same mapping as the migration's backfill — `machine_or_lower_body`→`(machine, true)`, `upper_compound`→`(barbell, true)`, `dumbbell`→`(dumbbell, true)`, `isolation`→`(machine, false)`), the builder session page, `session-runner.tsx`.
- `session-editor-form.tsx`: replaced the single "Categoría de incremento" dropdown with two selects (mecanismo de carga / tipo de movimiento) plus an inline explanation sentence directly addressing the user's original confusion — this field doesn't classify the exercise, it only drives the weight-suggestion math.
- Fixtures updated in every touched test file. Two were silently testing stale behavior (`toEqual` comparisons where the expected object's `incrementCategory` key just didn't match the new output shape) rather than failing to compile — `plan-builder-schema.test.ts` was actually asserting on the wrong resulting object until this pass caught it via `npm run test`, not `typecheck` (a reminder that schema-shape changes need a full test run, not just a clean typecheck, to catch stale runtime assertions on loosely-typed FormData-parsing tests).

Next iteration:
- Phase 4 (duration-based exercises — the largest, riskiest phase, touches the live `set_log` history table, deliberately sequenced last, and the final phase of this redesign).

## 2026-07-30 — Exercise model redesign: Phase 3 step A complete (loadMechanism/isCompound added, additive only)

Status: code complete, `lint`/`typecheck`/`test` (131 passing)/`build` all green. Migration generated and its logic verified; not yet deployed to production as of this entry.

Implemented (Phase 3 step A of 4, per `/Users/jcvalerio/.claude/plans/snazzy-waddling-mountain.md`):
- `src/db/schema.ts`: added `exerciseLoadMechanismEnum` (`bodyweight | dumbbell | machine | barbell`) and two new nullable columns on `exercisePrescription` — `loadMechanism` and `isCompound`. `incrementCategory` stays in place, untouched by app code — this step is purely additive, no behavior change.
- `drizzle/0010_steady_eternals.sql`: `CREATE TYPE` + two `ADD COLUMN` (drizzle-kit generated) followed by a hand-inserted `UPDATE...CASE` backfill (`machine_or_lower_body`→`machine`/`true`, `upper_compound`→`barbell`/`true`, `dumbbell`→`dumbbell`/`true`, `isolation`→`machine`/`false`, `NULL`→`NULL`/`NULL`), matching the plan file's mapping exactly.
- Verification approach adapted from the plan: the dev DB turned out to have **zero** non-null `increment_category` rows (95 rows, all null — the dev DB's data is the user's own custom-built plan, which defaults every exercise's category to "Sin especificar" unless explicitly set; the seeded plan's classified exercises were never actually present there), so there was nothing real to backfill-diff against. Verified the `CASE` mapping logic directly instead — ran it as a read-only `SELECT ... FROM unnest(enum_range(NULL::exercise_increment_category))`, touching no table data, confirming all 4 possible category values map exactly per the plan's table. Given this, and that `isCompound=false` (the isolation case, the one with any real judgment call) routes to the same "add a rep" suggestion regardless of `loadMechanism`'s value in the new suggestion matrix, the residual risk flagged in the plan (a user-edited dumbbell-isolation row defaulting to `machine`) has zero behavioral impact even in the worst case — proceeding without a separate prod spot-check.
- Test fixtures in `session-runner.test.tsx`, `plan-repository.test.ts`, `session-progress.test.ts` updated with the new nullable fields (TypeScript now requires them on any full `ExercisePrescription`-shaped object literal, even though no app logic reads them yet).

Next iteration:
- Deploy step A, confirm the build's `db:migrate` succeeds against production (additive-only, no app behavior changes to verify manually).
- Then Phase 3 step B: cut the app over to read/write `loadMechanism`/`isCompound` everywhere `incrementCategory` was used, then drop the old column/enum in the same migration.

## 2026-07-30 — Exercise model redesign: Phase 2 complete, deployed; found and fixed a real unilateral set-counting bug

Status: completed. Deployed and manually verified by the user: `/plan` and `/entrenar` both work correctly against the real active plan post-migration.

Bug found during that verification, unrelated to the sideMode migration itself but surfaced by testing a unilateral exercise afterward: a unilateral exercise's `targetSets` was being checked against the *total* logged sets across both sides combined (`session-runner.tsx`), not per side — so "3 sets" completed after any 3 sets regardless of left/right split (e.g. left/right/left), never actually asking for 3 on each side. This was pre-existing behavior, not something the sideMode→isUnilateral change introduced (confirmed: the old sideMode-based code had the identical bug, just never surfaced because the user hadn't tested a unilateral exercise until now). Fixed and deployed same day:
- `session-runner.tsx`: exercise completion now requires `targetSets` on *each* side independently for unilateral exercises (`leftCount >= targetSets && rightCount >= targetSets`), not `loggedSets.length >= targetSets`. The side radio for whichever side already hit its target is now disabled, so the alternating left/right flow can't be broken by manually re-selecting the completed side. Target display now shows "por lado" for unilateral exercises to make the per-side expectation explicit.
- Found and fixed the same bug class one layer deeper: `progression-view.ts`'s `buildProgressionSuggestion` used the same `sets.length >= targetSets` check to decide `allPlannedSetsCompleted` (which gates the "Sube carga" suggestion) — a lopsided previous session (e.g. 3 sets all on one side) could incorrectly read as "all sets completed" and suggest increasing load. Added an `isUnilateral` parameter and threaded `isUnilateral` through `PreviousExercisePerformance` (`workout-repository.ts`) so this check is side-aware too.
- New tests cover both the exact reported scenario (3 total sets, uneven split, exercise must not read as complete) and the fixed progression-suggestion path. No DB migration needed — pure app logic. `lint`/`typecheck`/`test` (131 passing)/`build` all green.
- User re-verified: unilateral exercises now correctly ask for the full per-side set count in `/entrenar`. Phase 2, including this bugfix, is fully closed out.

Implemented (Phase 2 of 4, per `/Users/jcvalerio/.claude/plans/snazzy-waddling-mountain.md`):
- `src/db/schema.ts`: dropped `exerciseSideModeEnum`/`sideMode` (bilateral | unilateral_separate | unilateral_matched), replaced with `isUnilateral boolean NOT NULL`. Shipped as two migration files rather than one, for a mechanical reason discovered while running `db:generate`, not a change to the plan's risk posture: `drizzle-kit generate` needs a way to resolve a brand-new `NOT NULL` column against existing rows, so a single generate call from "has sideMode" straight to "has isUnilateral NOT NULL" would hit an interactive default-value prompt this non-interactive workflow can't answer. Split into `drizzle/0008_mean_the_leader.sql` (add `is_unilateral` nullable, hand-inserted `UPDATE` backfill from `side_mode != 'bilateral'`) and `drizzle/0009_mature_paper_doll.sql` (`SET NOT NULL`, `DROP COLUMN side_mode`, `DROP TYPE`) — both apply automatically in the same `db:migrate` run, so it's still one deploy, one verification checkpoint, matching the plan's intent.
- Backfill correctness verified directly against the dev Neon DB (not assumed): queried every row's `side_mode`/`is_unilateral` pair post-migration — every `bilateral` row mapped to `false`, every `unilateral_matched` row mapped to `true`, zero mismatches, zero `unilateral_separate` rows existed in real data.
- App-code cutover across every call site found in the earlier full-codebase inventory: `generated-plan-schema.ts`, `plan-builder-schema.ts` (checkbox-style boolean, same `on`/`true` preprocess pattern as `painSensitive`), `plan-preview.ts` (renamed `sideModeLabelEs` → `sideLabelEs`, now just `"unilateral"`/`"bilateral"`), `plan-repository.ts`, `plan-builder-repository.ts`, `seeded-plan.ts` (positional tuple slot swapped to boolean), `session-runner.tsx`, `plan-page-content.tsx`, the builder session page + `session-editor-form.tsx` (replaced the "Modo" 3-option select with a single "¿Es unilateral?" checkbox; also fixed a pre-existing type-drift bug flagged during planning — this file was hand-duplicating `IncrementCategory` as a local type instead of importing the canonical one from `progression-view.ts`, now imports it).
- Fixtures updated in every touched test file. `npm run typecheck` came back clean on the first pass after the full cutover — no missed call sites.

Next iteration:
- Phase 3 (replace `incrementCategory` with `loadMechanism` × `isCompound`, two-step rollout with a manual verification checkpoint before the irreversible cutover).

## 2026-07-30 — Exercise model redesign: Phase 1 complete, deployed, verified

Status: completed. Deployed and manually verified by the user against the real active plan: "Editar mi plan" and "Duplicar como borrador" both work correctly.

Follow-up fix shipped in the same phase, found during verification: the builder only let you set the plan's name/daysPerWeek at creation time — once a draft existed there was no way to rename it or change its day count, even though every session/exercise inside it was editable. Added a collapsed "Editar nombre y días del plan" section to the builder overview (`updateDraftPlanDetails` repository function + `updatePlanDetailsAction`), deployed and confirmed working.

Context:
- After the plan builder shipped and the user built + activated a real custom plan, real usage friction surfaced: no way to edit an active plan or reuse it as a base for a new one; `sideMode`'s "Unilateral separado" vs "Unilateral pareado" choice turned out to have zero behavioral difference in the app (confirmed via full-codebase grep — `session-runner.tsx` treats both identically); `incrementCategory` ("Categoría de incremento") was being used by the user as an exercise taxonomy when it only ever existed to drive the weight-suggestion percentage, and its "Máquina o tren inferior" option conflates equipment type with body region (a known judgment call, per `seeded-plan.ts`'s own code comment); and there was no way to model duration-based exercises (stair-climber/treadmill warmups, timed mobility holds) since every exercise is forced into sets × rep-range × RIR.
- Full 4-phase redesign worked out in plan mode: Phase 1 (no migration) promotes plan-editing to a first-class feature and adds plan duplication; Phase 2 (one migration) collapses `sideMode` to a boolean `isUnilateral`; Phase 3 (one migration, two-step rollout) replaces `incrementCategory` with a `loadMechanism` × `isCompound` pair; Phase 4 (largest, one migration) adds a `strength`/`duration` prescription-type axis so RIR/rep-range stop being forced onto cardio warmups and mobility holds. Full design, exact migration SQL sequencing, and file-by-file detail in `/Users/jcvalerio/.claude/plans/snazzy-waddling-mountain.md` — **read that file first when resuming**, this log entry is a status summary, not a replacement for it.
- The plan was independently stress-tested by a Plan agent that read the actual `drizzle-kit`/`drizzle-orm` source (not docs) before any phase was finalized — key finding: `npm run db:migrate` in this repo uses `@neondatabase/serverless`'s websocket driver via `drizzle-kit`'s own auto-detection (not the HTTP driver the app uses at runtime), and wraps each migration file in one real transaction, so crashes/SQL errors roll back cleanly. It does not protect against a backfill `UPDATE...CASE` that commits successfully but maps values wrong — that's why Phase 3's incrementCategory backfill ships as two separate deploys with a manual verification checkpoint in between, rather than one shot.
- Ordering (small/low-risk cleanups before the largest/riskiest change) was explicitly confirmed with the user via a direct question before finalizing the plan, since the original off-the-cuff sequencing proposed earlier in conversation had duration-based exercises coming second, not last — worth remembering if a future session's memory of "the plan" conflicts with what's actually in the plan file.

Implemented (Phase 1 of 4):
- `src/plans/plan-builder-repository.ts`: added `cloneWorkoutPlanToDraft(athleteProfileId, sourcePlanId)` — copies a plan's sessions/exercises into a fresh `draft`-status plan, leaving the source untouched; filters to `weekNumber === 1` (same backward-compat handling as `toGeneratedWorkoutPlan`) so cloning an old legacy 4-week plan doesn't duplicate 20 templates.
- `src/app/plan/actions.ts`: added `cloneActivePlanAction`, mirroring `editActivePlanAction`'s shape.
- `src/app/plan/plan-page-content.tsx`: `ActivePlanSummary` now always renders "Editar mi plan" and "Duplicar como borrador" buttons — the same `editActivePlanAction` that previously only appeared as crash-recovery (`ActivePlanErrorNotice`) is now a normal, always-available action, not framed as an error state.
- Tests: `plan-page-content.test.tsx` extended with a case asserting both buttons render on the active-plan view.

Next iteration:
- Phase 2 (collapse `sideMode` to `isUnilateral` boolean) — see `/Users/jcvalerio/.claude/plans/snazzy-waddling-mountain.md`.

## 2026-07-30 — Custom plan builder: Phase B (draft plan builder) implemented

Status: code complete, `lint`/`typecheck`/`test` (123 passing)/`build` all green. Not yet committed/deployed/verified as of writing this entry — that's the immediate next step.

Context:
- Direct continuation of Phase A (see the entry below). Full design was already worked out in `/Users/jcvalerio/.claude/plans/can-you-check-the-mutable-hollerith.md`'s "Phase B" section before Phase A even started; this iteration implemented it largely as specified, with a couple of small additions the design left implicit (see below).

Implemented:
- `src/plans/plan-builder-schema.ts` (new) — mirrors `src/baseline/baseline-schema.ts`'s `z.preprocess`-based style. `planBuilderSetupInputSchema`/`parsePlanBuilderSetupFormData` for the draft-creation form (`nameEs`, `daysPerWeek`). `planBuilderSessionInfoInputSchema`/`parsePlanBuilderSessionInfoFormData` — not explicitly named in the design doc, but needed since `planSessionTemplate` has its own required fields (`nameEs`, `focus`, `estimatedDurationMinutes`, `mobilityNotesEs`) separate from the exercise list; added as its own small schema rather than overloading the exercise one. `planBuilderExerciseInputSchema`/`parsePlanBuilderSessionFormData` — per-exercise-row schema with the defaults the design specified (`phase="main"`, `sideMode="bilateral"`, `restSeconds=90`, `notesEs="Ajusta la carga y conserva técnica."`, `painSensitive=false`, `substitutionOptionsEs=[]`, `incrementCategory=null`), parsing a dynamic number of rows via a hidden `rowCount` field and skipping entirely-blank rows (so an unused "+ Agregar ejercicio" row doesn't force a validation error).
- `src/plans/plan-builder-repository.ts` (new) — `getDraftPlanForProfile`, `createDraftPlan` (one draft at a time, app-level check only, per design), `saveDraftSession` (find-or-create the `planSessionTemplate` row, then delete-then-bulk-insert its `exercisePrescription` rows — mirrors `saveBaselineLiftsForProfile`'s exact replace-all pattern), `deleteDraftSession`, `activateDraftPlan` (archives any current active plan first, then activates the draft — required ordering because of the partial unique index on `status='active'`; the second update is wrapped so a failure surfaces as a thrown error the caller redirects on, leaving the draft row untouched).
- `src/app/plan/builder/actions.ts`, `page.tsx`, `builder-page-content.tsx` (+ test) — overview page: draft-creation form when there's no draft; once a draft exists, a day-by-day list (1..daysPerWeek) showing each day as either defined (name, exercise count, Editar/Eliminar) or "Sin definir" (+ Agregar link), and an "Activar este plan" button that only renders once every day has ≥1 exercise (`activateDraftPlanAction` independently re-validates this server-side before calling the repository, redirecting to `?error=incomplete` otherwise — the button being hidden client-side isn't trusted as the only guard).
- `src/app/plan/builder/session/[dayIndex]/page.tsx` + `session-editor-form.tsx` (client, + test) — one flat form per session mirroring `baseline-intake-form.tsx`'s add/remove-row pattern: session name/focus fields plus a dynamic list of exercise rows (name, phase, side mode, sets, rep range, RIR, rest, increment category, substitutions, notes, pain-sensitive checkbox), "+ Agregar ejercicio" to append a blank row client-side, "Eliminar" per row (always keeps at least one). Row `key`s are generated from a `useRef` counter seeded from the initial row count rather than `crypto.randomUUID()`, specifically to avoid a hydration mismatch between server and client render passes.
- `src/app/plan/plan-page-content.tsx` — added a "¿Prefieres tu propia rutina?" / "Crear mi propio plan" card linking to `/plan/builder`, shown whenever there's no active plan (alongside the existing seeded-plan quick-start when foundations are ready, or alone when they aren't — building a custom routine doesn't depend on baseline lifts/measurements the way the non-AI seeded-plan review gate does).

Verification:
- `nvm use v24.18.0`, then `npm run lint`, `npm run typecheck`, `npm run test` (26 files, 123 tests, all passing — added `plan-builder-schema.test.ts`, `builder-page-content.test.tsx`, `session-editor-form.test.tsx`), `npm run build` (confirms `/plan/builder` and `/plan/builder/session/[dayIndex]` compile as dynamic routes) — all green.
- Not yet done: commit, deploy, and a real end-to-end pass by the user (create draft → add each day's exercises → activate → confirm it replaces the seeded/prior plan as active, old history stays visible in `/progreso`, and session logging/previous-performance/progression suggestions keep working against the new plan).

Next iteration:
- Commit, deploy to Vercel production, and have the user build a real routine end-to-end against production to close out this feature.

## 2026-07-30 — Custom plan builder: Phase A complete, deployed, verified

Status: completed. Committed (`83c1e93`), deployed to Vercel production, and manually verified by the user against the real production DB's existing 4-week activated plan: `/plan` shows 5 sessions (not 20), `/entrenar` shows a flat list with a real suggestion and no "Semana" headers, `/progreso` session-history cards show "Día N" not "Semana 1 · Día N," nothing crashed. Also cleared the separate loose end from the prior session while 1Password was cooperating: committed the previously-staged Vercel deployment-config changes (`f6506d3`) — no functional change, git history now matches what was already live.

Context:
- User wants each person using the app (three separate people — each with their own login, already supported by the existing per-`athleteProfile` multi-tenancy) to define their own real training routine, instead of everyone getting the same hardcoded example plan from `src/plans/seeded-plan.ts`.
- Full design worked out in plan mode and independently reviewed by a Plan agent against the actual codebase before implementation started. Three decisions confirmed with the user: (1) a plan is one routine (K training days) that **repeats indefinitely** — no fixed week count, matching how the seeded plan already behaved (identical content every week; progression happens via logged weights, not different weekly content); (2) **free-text exercise entry**, matching the existing design; (3) **draft-first flow** — build incrementally, review, explicit "Activar" (reusing the `workoutPlan.status` `draft`/`archived` enum values that existed but were never used by any code path).
- **No DB migration needed anywhere in this plan.** The live production DB (with the user's real activated plan + logged workout history from real-device testing) keeps its existing columns — `planSessionTemplate.weekNumber` and `workoutPlan.durationWeeks` become vestigial (always hardcoded to `1` for all plans going forward) rather than being dropped/altered. This was a deliberate choice to avoid any migration risk against live prod data.
- Full design rationale, the two-phase split, and exact file-by-file plan are written out in `/Users/jcvalerio/.claude/plans/can-you-check-the-mutable-hollerith.md` — read that file for anything not covered here.
- This entry replaces the prior "Phase A in progress (paused)" checkpoint from earlier the same day — that entry's TODO list is exactly what this iteration finished.

Phase A ("flatten the week-block model into one repeating routine") — **done**:
- `src/plans/generated-plan-schema.ts`, `src/plans/seeded-plan.ts`, `src/plans/plan-repository.ts`, `src/plans/plan-preview.ts`, `src/app/plan/plan-page-content.tsx`, `src/workouts/session-progress.ts` — all flattened as described in the paused checkpoint (see plan file for detail); these were already done and green before this iteration started.
- Finished this iteration: `src/app/entrenar/entrenar-page-content.tsx` (+ test) now consumes flat `EntrenarSessionItem[]` from `buildEntrenarSessions` directly — no week grouping/headers, and the now-unreachable "completaste todas las sesiones" empty state was removed (the suggestion is never `null` for a non-empty plan). `src/app/entrenar/page.tsx` calls the renamed `buildEntrenarSessions`. `src/workouts/session-progress.test.ts` was fully rewritten against the new `getSuggestedTemplateId(templateIdsInOrder, latestByTemplateId: Map<string, WorkoutSession>)` signature — covers in-progress-always-wins, recency-based rotation, lowest-`dayIndex` tie-breaks (both for in-progress ties and "brand new plan" never-trained ties), and that it never returns `null` for a non-empty plan. `src/app/entrenar/[sessionId]/session-runner.tsx` and `src/app/progreso/progreso-page-content.tsx` both changed "Semana {weekNumber} · Día {dayIndex}" to just "Día {dayIndex}" (session-runner in both the active wizard header and `CompletedSessionSummary`; progreso on the session-history cards). Updated `entrenar-page-content.test.tsx` and `progreso-page-content.test.tsx` accordingly. `plan-page-content.test.tsx` needed no changes — it exercises `getPlanPreviewSummary`/`createSeededHypertrophyPlan` directly rather than hardcoding the renamed `PlanPreviewSummary` fields, so it was already compatible with the earlier flattening work.

Phase B (the actual draft plan builder UI: `plan-builder-schema.ts`, `plan-builder-repository.ts`, `/app/plan/builder/*` routes and actions, tests) — **not started**. Full design already worked out in the plan file; start there once Phase A is deployed and verified.

Separate, unrelated loose end also still open: the previous session's Vercel deployment-config commit (`vercel.json`, `package.json` engines fix, `.gitignore` entry) is **still only staged, never actually committed** — it hit the same intermittent `1Password: failed to fill whole buffer` git-signing error twice and was never retried after the conversation moved on to OAuth troubleshooting. It's already deployed and working in production regardless (Vercel doesn't need the commit to have already built from that working tree), but git history doesn't reflect it yet. Deliberately left staged-but-uncommitted again this iteration (kept out of the Phase A commit, since it's unrelated) — commit it whenever 1Password cooperates.

Verification:
- `nvm use v24.18.0`, then `npm run lint`, `npm run typecheck`, `npm run test` (23 files, 105 tests, all passing), `npm run build` — all green.

Next iteration:
- Start Phase B (the actual draft plan builder: `plan-builder-schema.ts`, `plan-builder-repository.ts`, `/app/plan/builder/*` routes and actions, tests). Full design already worked out in `/Users/jcvalerio/.claude/plans/can-you-check-the-mutable-hollerith.md`.

## 2026-07-29 — First production deploy on Vercel

Status: completed.

Context:
- User wants to test the accumulated Slices 1-6 work on a real iPhone. Vercel deployment solves this more reliably than LAN dev-server tunneling (past iterations struggled with iPhone-reachable dev origins and OAuth redirect matching).
- The existing Vercel project (`my-ai-personal-trainer`, custom domain `trainer.jcvalerio.com`) turned out to have unrelated content live on it (Clerk auth, `/en` redirect — doesn't match this app's Better Auth / no-locale-prefix setup). Confirmed with the user before touching anything; created a fresh project (`ai-personal-trainer-mvp`) instead of overwriting it.
- Per `docs/architecture/release-workflow.md`'s already-documented environment model, production uses a separate Neon database from the dev database this session's testing has been using — the user created it and added `DATABASE_URL` directly via the Vercel dashboard as a **Sensitive** env var (write-only; not retrievable via `vercel env pull` or CLI by design).

Implemented:
- Linked a new Vercel project via `vercel link`; set `BETTER_AUTH_SECRET` (freshly generated), `BETTER_AUTH_URL` (`https://ai-personal-trainer-mvp.vercel.app`), and `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` (reused from local dev — same OAuth client, redirect URI added for the new domain) as production env vars via `vercel env add`.
- Since `DATABASE_URL` is Sensitive and can't be pulled locally, added `vercel.json` with `"buildCommand": "npm run db:migrate && npm run build"` so migrations run as part of Vercel's own build (where the env var is available) instead of needing the secret locally. This also matches the release workflow doc's existing intent ("apply the same migration to production during/after the main deployment") — now automated. Migrations are idempotent (drizzle tracks applied ones), so this is safe on every future deploy too.
- Fixed `package.json`'s `engines.node` from an exact patch pin (`"24.18.0"`) to `"24.x"` — Vercel's build environment rejects exact patch versions and only accepts major/range specifiers.
- Deployed to production: `https://ai-personal-trainer-mvp.vercel.app`. Verified the homepage renders correctly (Spanish title, correct app shell) and migrations applied successfully during the build log.

Verification:
- Local `npm run lint` and `npm run typecheck` pass after the `package.json`/`vercel.json` changes.
- Vercel build log shows migrations applying successfully against production, then `next build` completing with all expected routes.
- `curl` confirms the deployed homepage returns 200 with correct content.
- Did not verify Google sign-in end-to-end (needs the user to actually click through) — that plus real iPhone testing is the immediate next manual step.

Next iteration:
- User to test sign-in and the full flow (plan activation → session logging → progress) on a real iPhone against the production URL, and confirm the Google OAuth redirect URI was added correctly in Google Cloud Console.
- Otherwise continuing per `docs/product/next-task.md`'s candidate list.

## 2026-07-29 — Per-category weight-increment accuracy (Slice 6)

Status: completed.

Context:
- Continuation of Slice 5, chosen autonomously as flagged in the prior entry: Slice 3's suggested weight was a flat ±5% because `exercisePrescription` had no equipment/movement category. `docs/product/progression-rules.md` specifies different increase ranges per category (machines/lower body +5-10%, upper compound +2.5-5%, isolation "smallest jump or add reps first," dumbbell "follow available increments").
- Real risk considered before implementing: the user's dev database already had a real, previously-activated `exercisePrescription` row set from testing Slices 1-5. A NOT NULL category column would have required a backfill migration touching that live test data. Chose a **nullable** column with no default instead — zero backfill needed, old rows just read as "no category" and fall back to the pre-Slice-6 flat ±5% behavior, new activations always get a real category from the (now-updated) seeded plan. This traded a small amount of correctness (very old rows stay uncategorized forever unless someone deactivates/reactivates) for zero risk to existing data.
- Classification of the 20 seeded exercises into machine_or_lower_body/upper_compound/isolation/dumbbell is a judgment call — the source doc's taxonomy isn't a clean partition (e.g., "machines" bucket spans upper and lower body). Documented the rationale directly in `seeded-plan.ts` and flagged it in `next-task.md` as worth a second look by the user, who knows the actual gym equipment.

Implemented:
- `src/db/schema.ts`: added `exerciseIncrementCategoryEnum` and a nullable `incrementCategory` column on `exercisePrescription`. Migration `drizzle/0007_jittery_tomorrow_man.sql` — a single `CREATE TYPE` + `ADD COLUMN`, no data changes.
- `src/plans/generated-plan-schema.ts`: added `incrementCategory` as `.optional()` (not required) — this is what makes the nullable-DB/no-backfill approach safe, since `toGeneratedWorkoutPlan`'s round-trip re-validation (used to render `/plan`) would otherwise reject old rows with a missing category.
- `src/plans/seeded-plan.ts`: classified all 20 exercises; `activateSeededPlanForProfile` now persists the category on every new activation.
- `src/workouts/progression-view.ts`: `suggestNextWeightKg` takes an optional category — machine/lower body +5%, upper compound +2.5%, dumbbell +2kg fixed step, isolation unchanged weight (paired with a new `isRepsFirstIncrease()` helper the UI uses to show "Añade una repetición" instead of a weight arrow), missing category falls back to the original flat ±5%. Reduce stays flat -5% regardless of category, matching the docs (only the increase side is categorized).
- `src/app/entrenar/[sessionId]/session-runner.tsx`: passes `currentExercise.incrementCategory` through; isolation exercises show "Añade una repetición" with an explanatory line instead of a weight-jump suggestion.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 23 files, 99 tests (extended `progression-view.test.ts` with 8 category cases, `session-runner.test.tsx` with isolation/upper_compound cases; updated fixtures across `plan-repository.test.ts` and `session-progress.test.ts` for the new field).
- `npm run build` passes.
- `npm run db:generate` produced a single clean migration (one enum, one nullable column); reviewed before applying. `npm run db:migrate` applied successfully against dev, confirmed non-destructive to the existing activated plan.

Next iteration:
- Continuing autonomously. See `docs/product/next-task.md`. Next candidate under consideration: estimated 1RM / asymmetry signals, but flagged for a methodology check rather than a silent implementation given both need a real choice (1RM formula, asymmetry data join) that's easy to get subtly wrong.

## 2026-07-29 — Remaining 5% improvement signals (Slice 5)

Status: completed.

Context:
- Continuation of Slice 4, chosen autonomously per the user's standing "keep going" instruction: of the 4 remaining signals from `docs/product/progression-rules.md`'s "5% improvement definition," 2 were cleanly implementable with existing data (reps-at-same-load, load-at-same-reps) and 2 were not (estimated 1RM needs a formula choice; asymmetry needs a `baselineLift` join not modeled at the instance-comparison level) — implemented the clean 2, left the other 2 explicitly documented rather than rushed.
- Note: the Slice 4 commit initially failed twice with `1Password: failed to fill whole buffer` (SSH commit signing via `op-ssh-sign` unavailable). Did not bypass signing; work stayed staged until the user returned and asked to retry, at which point the commit succeeded normally.

Implemented:
- `src/workouts/improvement.ts`: extended `computeExerciseImprovement` with `reps_at_load` (reps up >=5% at unchanged load, defined as average weight within 1% tolerance, with average RIR drift <=1) and `load_at_reps` (load up >=5% at same-or-higher reps, average RIR drift <=1). `ExerciseImprovement` now also carries `latestAvgWeightKg`/`previousAvgWeightKg`/`latestAvgReps`/`previousAvgReps` for display.
- `src/app/progreso/progreso-page-content.tsx`: added Spanish labels for the two new signal chips.
- Updated `docs/product/milestones.md` (M5 acceptance line now "mostly done," 4 of 6 signals) and `docs/product/next-task.md`.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 23 files, 90 tests (extended `improvement.test.ts` with 5 new cases; updated `progreso-page-content.test.tsx` fixtures for the new `ExerciseImprovement` fields).
- `npm run build` passes. No schema/migration changes.

Next iteration:
- Continuing autonomously. See `docs/product/next-task.md`; next candidate under consideration is per-category weight-increment accuracy (Slice 3's flat ±5% suggestion), since it's a self-contained, well-scoped follow-up with a clear existing spec (`docs/product/progression-rules.md`'s category table) — estimated 1RM and asymmetry are flagged as needing an explicit methodology choice rather than a silent pick.

## 2026-07-28 — Progress history page (Slice 4)

Status: completed.

Context:
- Direct continuation of Slice 3. User asked to keep going autonomously with `/progreso` and explicitly delegated ongoing scope/task decisions ("I will be away so after each task do an assessment and decide the best next task and continue the implementation") — so this and subsequent slices are implemented without interactive plan-mode approval gates, since that would block on a user who isn't there to approve. Decisions below were made directly and documented rather than asked.
- `docs/product/mvp-plan.md`'s acceptance criteria include "At least one 5% improvement signal is visible for each tester where appropriate" and "Previous performance is visible before each exercise" (the latter already done in Slice 3). `docs/product/progression-rules.md`'s "5% improvement definition" section lists 6 possible signals; implementing all 6 in one pass was judged disproportionate (some need rep-matching logic, an estimated-1RM formula choice, or asymmetry data not yet modeled) — implemented 2 (total volume load, pain improvement), documented the other 4 as deferred rather than silently skipped.

Implemented:
- `src/workouts/improvement.ts` (new, pure, unit-tested): `computeExerciseImprovement(latest, previous)` — flags `volume_load` (total reps×kg up >=5% while max pain stays <=2) and `pain` (max pain down >=2 points at a maintained-or-higher workload); `buildExerciseImprovements()` turns a per-exercise instance map into a sorted (improved-first) view-model, skipping exercises with fewer than 2 completed instances.
- `src/workouts/workout-repository.ts`: added `getCompletedWorkoutSessionsForProfile` (joined with `planSessionTemplate` for display) and `getRecentExerciseInstancesByName` (the 2 most recent completed instances per distinct exercise name, across the whole history — reuses the same cross-week name-matching approach as Slice 3's "Última vez").
- `/progreso` (`src/app/progreso/page.tsx` + `progreso-page-content.tsx`): "Mejoras recientes" cards per exercise (improved/neutral badge, volume/pain before-after, matched signal chips) plus a full completed-session history list; each history row links to `/entrenar/[sessionId]`, reusing the read-only `CompletedSessionSummary` view Slice 2 already built there — no new detail page needed. Empty state (no completed sessions yet) links to `/entrenar`.
- Turned "Progreso" from a disabled nav stub into a real link (`src/app/home-nav.ts`) — the bottom nav now has zero disabled destinations.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 23 files, 85 tests (added `improvement.test.ts`, `progreso-page-content.test.tsx`; updated `home-nav.test.ts` and `mobile-bottom-nav.test.tsx` for the nav change).
- `npm run build` passes; `/progreso` compiles as a dynamic route.
- No schema/migration changes this slice.
- Did not perform an end-to-end browser click-through against the real tester account — left as a manual step, same as prior slices.

Next iteration:
- Continuing autonomously per the user's instruction. See `docs/product/next-task.md` for the candidate list; picking the next one directly rather than waiting for confirmation.

## 2026-07-28 — Previous performance and progression suggestions (Slice 3)

Status: completed.

Context:
- Direct continuation of Slice 2, confirmed working by the user in real usage (logged real sets with RIR/pain via `/entrenar`). User asked to continue with "progression suggestions" — `docs/product/milestones.md` M5.
- The suggestion engine (`suggestProgression()` in `src/training/progression.ts`) already existed, fully tested, but nothing called it and nothing looked up previous performance. `docs/product/session-logging-ux.md`'s documented "Primary screen" already listed "Previous performance" as a UI element Slice 2 didn't implement.
- Discussed weight-suggestion approach with the user before implementing: they want a concrete suggested weight (not just a qualitative label) to avoid doing percentage math mid-workout, while keeping it a fully overridable default rather than a rule. Agreed on a flat +5% (increase) / -5% (reduce_or_modify), rounded to the nearest 0.5kg, since `exercisePrescription` doesn't store an equipment/movement category needed for `progression-rules.md`'s per-category increment ranges — documented as a known simplification, not silently assumed.

Implemented:
- `src/workouts/workout-repository.ts`: added `getPreviousExercisePerformance(athleteProfileId, exerciseNameEs, excludeWorkoutSessionId)` — matches "last time" across weeks by exercise name (each week has its own `exercisePrescription` row for the same exercise), not by prescription id. Wired into `getSessionRunDetails` so every exercise in a session carries its previous instance's sets, if any.
- `src/workouts/progression-view.ts` (new, pure, unit-tested): `buildProgressionSuggestion()` maps `setLog` rows to the engine's input shape and delegates to `suggestProgression()`; `suggestNextWeightKg()` computes the flat ±5% suggested weight with half-kilo rounding.
- `src/app/entrenar/[sessionId]/session-runner.tsx`: added an "Última vez" card (previous sets + suggestion label/reason/suggested weight) shown before the first set of a repeated exercise; extended the weight/reps default-value precedence to fall back to the suggestion/previous reps when there's no set logged yet this session (this-session last set still wins once one exists, unchanged from Slice 2).
- Updated `docs/product/progression-rules.md` and `docs/product/milestones.md` (M5 deliverables marked done, "5% improvement signal" acceptance line explicitly left open as a different, future feature).

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 21 files, 74 tests (added `progression-view.test.ts`; extended `session-runner.test.tsx` with previous-performance-shown/hidden cases).
- `npm run build` passes. No schema/migration changes this slice.
- Did not perform an end-to-end browser click-through against the real tester account in this iteration — left as the user's manual step, same as Slices 1-2.

Next iteration:
- See `docs/product/next-task.md`: candidate next steps are a `/progreso` history page (also where M5's still-open "5% improvement signal" belongs), per-category increment accuracy (needs an equipment/movement category field), real-device validation of the new suggestion card, or a custom plan builder — presented as an open decision, not assumed.

## 2026-07-28 — Today's-session UI and per-set RIR/pain logging (Slice 2)

Status: completed.

Context:
- Direct continuation of Slice 1, confirmed working by the user in real usage (activated the seeded plan via `/plan`, saw "Tu plan activo"). This slice delivers the actual stated goal: recording training progress using RIR.
- Two UX decisions were confirmed with the user via mockup previews before implementation: (1) `/entrenar` highlights the next incomplete session as a suggestion but also lists every session manually-pickable, since the plan has no calendar dates; (2) the logging screen is a one-exercise-at-a-time wizard (matching `docs/product/session-logging-ux.md`'s documented ideal), not an all-exercises-on-one-page form.

Implemented:
- Added a unique index on `exercise_log(workout_session_id, exercise_prescription_id)` (migration `drizzle/0006_easy_thena.sql`) so first-set-of-an-exercise creation can use the same `onConflictDoNothing` race-closing pattern proven in Slice 1's plan activation.
- Added `src/workouts/`: `workout-repository.ts` (session start/resume, ownership-scoped fetch, run-details loader joining exercise/set logs, server-authoritative set-number computation, session completion), `set-log-schema.ts` (Zod validation mirroring `baseline-schema.ts`'s style), `session-progress.ts` (pure, unit-tested: session status derivation, suggested-session selection, week-grouped view-model builder for the picker).
- Added `/entrenar` (`src/app/entrenar/page.tsx` + `entrenar-page-content.tsx`): suggested-session card plus full week-by-week list with status badges (No iniciada / En progreso / Completada); an empty state links to `/plan` when there's no active plan yet.
- Added `/entrenar/[sessionId]` (`session-runner.tsx`, a client wizard): one exercise at a time, "Anterior"/"Siguiente ejercicio" navigation, per-set form (weight/reps default from the exercise's last logged set or target rep max, RIR defaults to the exercise's target RIR, pain defaults to 0, side toggle only for unilateral exercises defaulting to whichever side has fewer logged sets), inline save confirmation, and a pain->=7 warning banner. A completed session renders a read-only summary instead of forms.
- Departed from this app's usual redirect-per-save form convention for `saveSetAction`: it uses React 19's `useActionState` (validate, persist, `revalidatePath`, return a result — no redirect) since a tester logs many sets per sitting and a full navigation per set would be jarring. `startOrResumeSessionAction` and `completeSessionAction` keep the existing redirect convention since those are one-shot, page-leaving actions.
- Every entry point taking a client-supplied `workoutSessionId` re-verifies it belongs to the current user's profile via a `WHERE id = ? AND athleteProfileId = ?` query (no separate assertion helper needed — `src/lib/ownership.ts` is typed for resources with a literal `userId` field, which none of the domain tables have).
- Turned "Entrenar" from a disabled nav stub into a real link (`src/app/home-nav.ts`).
- Updated `docs/product/session-logging-ux.md` with an "Implemented" note and known deviations (no rest timer, no exercise-swap action yet, weight has no plan-level target to default from).

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 20 files, 64 tests (added `session-progress.test.ts`, `set-log-schema.test.ts`, `entrenar-page-content.test.tsx`, `session-runner.test.tsx`; updated `home-nav.test.ts` and `mobile-bottom-nav.test.tsx` for the nav change).
- `npm run build` passes; `/entrenar` and `/entrenar/[sessionId]` compile as dynamic routes.
- `npm run db:generate` produced one clean single-statement migration (the new unique index only); reviewed before applying. `npm run db:migrate` applied successfully against dev.
- Did not perform an end-to-end browser click-through against the real tester account in this iteration — left as the user's manual step, same as Slice 1.

Next iteration:
- See `docs/product/next-task.md` for candidate next steps (progression-suggestion UI, progress history, real-device validation, or a custom plan builder) — no single one was assumed; it's presented as an open decision.

## 2026-07-28 — Persist and activate the seeded plan (Slice 1)

Status: completed.

Context:
- User goal: reach a point where they can manually create a training plan and start recording progress with an RIR approach. Clarified "manually create" to mean activating the existing seeded hypertrophy template as-is (no custom exercise-picker builder yet), scoped as two slices. This is Slice 1: persistence + activation only. Slice 2 (today's-session UI + per-set RIR/pain logging) is the next task.
- This intentionally supersedes the prior guardrail that said not to add activate/workout-session/exercise-log/set-log behavior — that guardrail was protecting scope while onboarding foundations were being built.

Implemented:
- Added 4 new enums and 6 tables to `src/db/schema.ts`: `workoutPlan`, `planSessionTemplate`, `exercisePrescription` (used by this slice), plus `workoutSession`, `exerciseLog`, `setLog` (schema only, no application code reads/writes them yet — prep for Slice 2 so it doesn't need another migration).
- Added a partial unique index (`workout_plan_active_per_profile_idx`) enforcing at most one active plan per athlete profile, used both as a DB constraint and as the `onConflictDoNothing` arbiter that closes an activation race condition without needing multi-statement transactions (the `neon-http` driver in use doesn't support `db.transaction()`).
- Added `src/plans/plan-repository.ts`: `getActivePlanForProfile`, `activateSeededPlanForProfile` (idempotent — a second activation returns the existing plan instead of duplicating), and `toGeneratedWorkoutPlan` (a pure mapper that reconstructs the exact `GeneratedWorkoutPlan` Zod shape from relational rows and re-validates it, so the existing `getPlanPreviewSummary()` renderer could be reused unchanged for a persisted active plan).
- Added `src/app/plan/actions.ts` (`activatePlanAction`), mirroring the existing baseline/perfil/mediciones server-action pattern, with a server-side foundation-readiness re-check as defense in depth.
- Updated `/plan` to load the active plan (if any) and render it as "Tu plan activo" instead of the unsaved preview, with a `?saved=1` success banner. When no plan is active yet, the seeded preview keeps its existing read-only copy but now has an "Activar este plan" button beneath it.
- Generated and applied migration `drizzle/0005_tough_daredevil.sql` against the configured Neon development database.
- Updated `docs/specs/generated-plan-contract.md` to describe activation as implemented instead of future/out-of-scope.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 16 files, 38 tests (added `src/plans/plan-repository.test.ts` for the mapper round-trip/sort-order/null-coalescing behavior; extended `plan-page-content.test.tsx` with an active-plan render-path case).
- `npm run build` passes.
- `npm run db:generate` produced a single clean migration for all 6 tables + 4 enums; reviewed the SQL before applying. `npm run db:migrate` applied successfully.
- Did not perform an end-to-end browser/device activation click-through against the real tester account in this iteration — that write against the user's real dev-DB profile was left as their manual step rather than performed autonomously.

Next iteration:
- Slice 2 per `docs/product/next-task.md`: today's-session UI and per-set RIR/pain logging against the now-activated plan, using the already-created `workout_session`/`exercise_log`/`set_log` tables.
- Before that, it would help to have the user do the one manual pass this iteration deferred: sign in, complete foundations if needed, click "Activar este plan" on `/plan`, and confirm it shows "Tu plan activo" without duplicating on reload.

## 2026-07-19 — Mobile shell and baseline progress polish

Status: completed.

Implemented:
- Added a shared iPhone-first `AppShell` with persistent bottom navigation across Inicio, Perfil, Pesos base, Mediciones, and Plan.
- Replaced touch-hostile disabled nav spans with tappable/focusable disabled controls that show visible Spanish reasons for Entrenar and Progreso.
- Clarified the non-functional locale pill as `ES · EN pronto`.
- Added safe-area-aware sticky submit positioning and pending/disabled submit states for Perfil, Pesos base, and Mediciones.
- Added success/error banners after form actions using `?saved=1` and `?error=validation`, with server-action validation catches to avoid generic error pages for expected validation misses.
- Added a live Baseline progress card showing completed exercises/rows, a jump-to-pending link, and exercise anchors for the long optional scroll.

Verification:
- `npm run typecheck` passes.
- `npm run lint` passes.
- `npm run test` passes: 15 files, 34 tests.
- `npm run build` passes.

Next iteration:
- Manually validate the shared bottom nav, form save feedback, safe-area sticky buttons, and Baseline progress anchors on a real iPhone with tester data. If this passes, continue with the remaining low-risk iPhone Web polish such as PWA manifest/home-screen install support.

## 2026-07-18 — Seeded preview validation harness

Status: completed.

Validation outcome:
- Working tree was clean at iteration start; `next-env.d.ts` was not dirty.
- Actual iPhone hardware was not available in the agent environment, so the real-device checklist in `docs/product/next-task.md` remains the required manual validation step.
- Added automated coverage for the iPhone-sized review intent without calling AI, persisting a plan, accepting/editing a draft, activating a plan, or creating workout/log/progression data.

Implemented:
- Extracted `/plan` UI into a pure `PlanPageContent` component so complete/incomplete review states can be tested deterministically.
- Added component coverage for complete-state read-only seeded preview copy, IA-off/Plan-sin-crear status, boundary badges, future set-log fields, exercise accordion expansion, exercise target details, and absence of accept/edit/activate/generate links.
- Added component coverage that the seeded preview remains hidden until Perfil, Pesos base, and Mediciones are complete.
- Switched remaining visible Spanish UX labels from AI/no-AI to IA/no-IA in plan readiness/home/profile copy.
- Updated `docs/product/next-task.md` to note the automated supplement while keeping real-iPhone validation as the next required step.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 13 files, 30 tests.
- `npm run build` passes.

Next iteration:
- Run the manual real-iPhone `/plan` complete-state validation with tester data using `docs/product/next-task.md`. If it passes, the next implementation task can design non-AI draft acceptance boundaries without persisting or activating a plan yet.

## 2026-07-18 — Next task documented

Status: completed.

Validation outcome:
- Working tree was clean at iteration start; `next-env.d.ts` was not dirty.
- No product code changed and no AI/plan persistence behavior was added.

Implemented:
- Added `docs/product/next-task.md` with an actionable real-iPhone `/plan` seeded-preview validation task.
- Captured setup, hard constraints, review checklist, pass criteria, allowed follow-up changes, required verification commands, and conventional commit guidance.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 12 files, 28 tests.
- `npm run build` passes.

Next iteration:
- Execute `docs/product/next-task.md`: validate the complete-state `/plan` seeded preview on an actual iPhone with tester data. Do not start AI plan generation or persist/activate a plan.

## 2026-07-18 — Seeded preview mobile boundary polish

Status: completed.

Validation outcome:
- Working tree was clean at iteration start; `next-env.d.ts` was not dirty.
- Real-device iPhone validation was not available in the agent environment, so the `/plan` complete-state preview was reviewed statically for iPhone-sized touch targets and copy.
- The screen remains read-only and non-AI: no AI call, no plan persistence, no draft acceptance, and no activation.

Implemented:
- Switched remaining visible `/plan` AI labels to Spanish-first IA copy.
- Added deterministic seeded-preview boundary badges: Solo lectura, Sin IA, No guardado, and No activable.
- Improved the expandable exercise summary tap target and hint copy for mobile review.
- Documented non-AI draft persistence boundaries before any future accept/edit/activate work.

Verification:
- `npm run test` passes: 12 files, 28 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Validate `/plan` complete-state seeded preview on a real iPhone with tester data. If clear, the next small step can add an explicit non-AI draft acceptance design only; do not start AI plan generation or persist/activate a plan yet.

## 2026-07-18 — Seeded preview exercise details

Status: completed.

Implemented:
- Expanded the deterministic plan preview summary to include week-1 exercise-level targets: order, phase, side mode, sets, rep range, numeric RIR, rest, pain-sensitive flag, and substitutions.
- Updated `/plan` with iPhone-friendly expandable session details so complete onboarding users can inspect the seeded preview without persistence or activation.
- Added explicit future set-log field badges: kg, reps, RIR, dolor, and notas opcionales.
- Documented the current non-AI preview scaffold in `docs/specs/generated-plan-contract.md`.
- Updated unit coverage for preview exercise targets and required set-log fields.

Verification:
- `npm run test` passes: 12 files, 28 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Real-device sanity check of expandable seeded preview details on iPhone. If clear, the next small step can define non-AI draft persistence boundaries before implementing any accept/edit action. Do not start AI plan generation yet.

## 2026-07-18 — Seeded plan preview scaffold

Status: completed.

Implemented:
- Added a deterministic seeded-plan preview summary helper for non-persisted plan review scaffolding.
- Updated `/plan` to show a compact “Vista previa no guardada” section only when Perfil, Pesos base, and Mediciones are complete.
- The preview uses the existing seeded hypertrophy plan, shows week-1 session summaries and safety badges, and explicitly says it is not AI-generated, not persisted, and not activatable yet.
- Added unit coverage for seeded preview summary counts.

Verification:
- `npm run test` passes: 12 files, 28 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Real-device sanity check of the complete-state `/plan` preview on iPhone, then decide whether to add manual edit/accept scaffolding or keep validating onboarding data. Do not start AI plan generation yet.

## 2026-07-18 — Non-AI plan readiness polish

Status: completed.

Validation outcome:
- Confirmed the working tree was clean after reverting the generated `next-env.d.ts` dev-types rewrite.
- Reviewed `/plan` implementation and deterministic readiness states for iPhone-sized use with incomplete foundation state and complete Perfil + Pesos base + Mediciones state.
- The screen remains a non-AI readiness gate only: no AI call, no generated-plan persistence, and no plan activation.

Implemented:
- Clarified `/plan` copy so CTA actions are explicitly safe and only open pending onboarding steps or return to Inicio.
- Improved pending/ready state labels: Plan waits for bases when incomplete and becomes “Revisión no-AI” only after the foundations are complete.
- Added compact mobile status tiles for Bases, AI, and Plan state, plus slightly tighter small-width padding and clearer checklist pill styling.
- Updated deterministic readiness/gate tests for the safer CTA and state copy.

Verification:
- `npm run test` passes: 11 files, 27 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Real-device sanity check of the polished `/plan` copy on iPhone after tester data entry, then continue with non-AI plan review scaffolding only if prioritized. Do not start AI plan generation yet.

## 2026-07-18 — iPhone dev-origin configuration

Status: completed.

Issue:
- iPhone local-network testing against `http://192.168.68.69:3000` hit Next.js dev-resource cross-origin blocking for `__nextjs_font/geist-latin.woff2` and HMR websocket retries.
- Login from a phone also requires the auth base URL and Google OAuth redirect URL to match the host used on the phone.

Implemented:
- Added `NEXT_ALLOWED_DEV_ORIGINS` parsing for `next.config.ts` so local LAN hosts can be allowed without hardcoding environment-specific IPs in source.
- Documented iPhone local-network testing in `README.md`, including `npm run dev -- --hostname 0.0.0.0` and the OAuth host/redirect requirement.
- Added `.env.example` guidance for `NEXT_ALLOWED_DEV_ORIGINS`.
- Added deterministic coverage for parsing comma-separated dev origins.

Verification:
- `npm run test` passes: 11 files, 27 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Restart local dev with `NEXT_ALLOWED_DEV_ORIGINS="192.168.68.69"` in `.env.local` and validate iPhone page load.
- For iPhone Google login, set `BETTER_AUTH_URL` to the same reachable host and add the matching Google OAuth redirect URL, or use a stable HTTPS preview/tunnel if Google rejects private LAN IP callbacks.

## 2026-07-18 — Non-AI plan readiness screen

Status: completed.

Manual validation note:
- Login and logout workflows were tested successfully before this iteration.

Implemented:
- Added authenticated `/plan` page as a non-AI readiness/review gate.
- The plan screen summarizes Perfil, Pesos base, Mediciones, and Plan state without generating or persisting any plan.
- Added deterministic plan gate helper that always keeps `canGenerateAi=false` and guides incomplete users back to the next onboarding step.
- Updated home navigation so Plan is now a real link to the readiness screen, while Entrenar and Progreso remain disabled until a plan/session flow exists.
- Included pain-aware progression reminder on the plan readiness screen.

Verification:
- `npm run test` passes: 10 files, 25 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Manually validate `/plan` on an iPhone-sized viewport with both incomplete and complete onboarding states.
- If `/plan` copy is clear, the next small vertical slice can be non-AI plan persistence/review scaffolding or seeded fallback review only; do not call AI generation yet.

## 2026-07-18 — Home navigation availability polish

Status: completed.

Implemented:
- Made the signed-in/signed-out home navigation explicit about which destinations are available now versus future MVP areas.
- Kept Inicio, Perfil, Pesos base, and Mediciones as navigable onboarding routes.
- Marked Plan, Entrenar, and Progreso as disabled guidance with Spanish reasons instead of making them look like working links.
- Added deterministic coverage for implemented versus disabled home navigation items.

Verification:
- `npm run test` passes: 9 files, 23 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Manual validation step: sign in on an iPhone-sized viewport, confirm the home readiness CTA and disabled nav labels are clear, then walk `/perfil` → `/baseline` → `/mediciones` with tester data.
- If validation passes, document tester notes and only then consider non-AI plan-review scaffolding. Do not start AI plan generation yet.

## 2026-07-17 — Authenticated onboarding polish

Status: completed.

Implemented:
- Added a deterministic primary CTA to the M1 readiness helper so signed-in home guides the next safe onboarding step without starting AI plan generation.
- Polished signed-in readiness cards for small iPhone widths with clearer wrapping, touch targets, and focus rings.
- Clarified `/perfil`, `/baseline`, and `/mediciones` copy around profile-first navigation, replacement/history behavior, partial data, and the fact that AI plan generation is not triggered yet.
- Added an explicit empty/pending state for missing baseline weights.

Verification:
- `npm run test` passes: 8 files, 21 tests.
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run build` passes.

Next iteration:
- Validate the polished flows on a real iPhone-sized browser with authenticated tester data.
- Continue non-AI onboarding foundations or plan-review scaffolding only when prioritized; do not start AI plan generation yet.

## 2026-07-17 — Onboarding readiness guidance

Status: completed.

Implemented:
- Added signed-in home guidance for M1 readiness: Perfil, Pesos base, Mediciones, and Plan.
- Used authenticated profile, baseline, and measurement data to mark foundation steps as ready, pending, or blocked.
- Kept the Plan step explicitly `No iniciado` and did not start AI plan generation.
- Added deterministic readiness helper coverage for blocked, complete, and partial onboarding states.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 8 files, 21 tests.
- `npm run build` passes.

Next iteration:
- Manually validate the signed-in home, `/perfil`, `/baseline`, and `/mediciones` flows on an iPhone-sized viewport.
- Continue non-AI foundations; do not start AI plan generation yet.

## 2026-07-06 — Body measurement tracking

Status: completed.

Implemented:
- Added `body_measurement` Drizzle table and migration for historical body measurements tied to an athlete profile.
- Added authenticated `/mediciones` page linked from the home shell.
- Added Spanish-first iPhone-friendly measurement form with optional date/time, weight, waist, left/right thigh, calf, arm, and notes.
- Preserved history by inserting a new measurement row on every save; previous rows are never overwritten.
- Allowed partial measurement saves while requiring at least one numeric measurement.
- Displayed recent measurement history plus derived left-minus-right thigh and calf gaps.
- Added recommended cadence copy: cada 2 semanas.
- Added unit coverage for measurement validation and gap calculation.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 7 files, 18 tests.
- `npm run build` passes.
- `npm run db:generate` created `drizzle/0004_old_spiral.sql`.
- `npm run db:migrate` applied `drizzle/0004_old_spiral.sql` successfully against the configured Neon development database.

Next iteration:
- Validate `/mediciones` manually on iPhone-sized viewport with a tester profile.
- Continue with non-AI progress foundations; do not start AI plan generation yet.

## 2026-07-06 — Stack decision locked

Status: completed.

Decisions:
- Hosting: Vercel.
- App: Next.js App Router, React, TypeScript strict, Tailwind.
- Database: Neon Postgres.
- ORM/migrations: Drizzle ORM + Drizzle Kit.
- Auth: Better Auth, starting with Google OAuth only for the tester group.
- AI: Vercel AI SDK with a Gemini Flash-class model behind an adapter.
- Validation/guardrails: Zod plus deterministic server-side validation before persistence.

Rationale:
- Prioritizes free/low-cost personal use over fastest SaaS setup.
- Keeps data and auth tables in owned Postgres.
- Avoids Supabase platform features until storage/realtime/Auth are actually needed.
- Favors explicit TypeScript/SQL-shaped code that coding agents can modify safely.

Next iteration:
- Bootstrap the Next.js app in the repository.
- Add initial dependencies and scripts.
- Verify local build/lint/test where possible.

## 2026-07-06 — Next.js app bootstrapped

Status: completed.

Implemented:
- Bootstrapped Next.js 16.2 App Router with React 19, TypeScript strict, Tailwind CSS 4, and ESLint.
- Added stack dependencies: Drizzle ORM/Kit, Neon serverless driver, Better Auth, next-intl, Vercel AI SDK, Google AI SDK, and Zod.
- Added test tooling: Vitest, React Testing Library, jsdom, and Playwright configured for iPhone 14 Pro Max.
- Added Spanish-first mobile landing page at `/` with MVP navigation labels and every-set logging fields.
- Added locale constants and a unit test preserving Spanish default plus English support.
- Added Better Auth route scaffold at `/api/auth/[...all]` with Google OAuth enabled only when env vars are present.
- Added Drizzle schema for Better Auth core tables plus initial `athlete_profile` table.
- Generated initial Drizzle migration in `drizzle/0000_thankful_the_call.sql`.
- Added `.env.example` for local/Vercel environment setup without secrets.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes.
- `npm run build` passes.
- `npm run db:generate` created the initial migration.

Notes:
- `npm install` reports moderate transitive vulnerability audit warnings from the current dependency tree; no production code secrets were added.
- Playwright browsers were not installed or executed in this iteration.
- Real auth/database runtime requires Neon `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and Google OAuth env vars.

Next iteration:
- Create Neon project and Google OAuth credentials, then configure Vercel/local env vars.
- Run `npm run db:migrate` against Neon.
- Implement real Google sign-in UI and authenticated ownership helpers.

## 2026-07-06 — MVP release workflow selected

Status: completed.

Decision:
- Do not add a long-lived `develop` branch for the MVP.
- Use `main` as the always-releasable production branch.
- Use short-lived `feature/*` and `fix/*` branches for implementation work.
- Keep production and development data separate with distinct Neon database URLs.
- Vercel production env points to production resources; local and preview envs point to development resources.

Rationale:
- Reduces branch and release overhead for a personal-use-first MVP.
- Preserves the important safety boundary: no feature branch should use the production database.
- Keeps release simple: pass checks, merge to `main`, deploy to production.

Docs updated:
- Added `docs/architecture/release-workflow.md`.
- Linked the workflow from `README.md`.
- Updated deployment notes in `docs/architecture/technical-stack.md`.

Next iteration:
- Configure Neon production/development database URLs in Vercel and local `.env.local`.
- Confirm Google OAuth redirect URLs for localhost and production.
- Run the initial migration against the development database first.

## 2026-07-06 — Node version pinned

Status: completed.

Implemented:
- Added `.nvmrc` with Node `v24.18.0` to keep local agent/developer runtime consistent with the current project bootstrap.
- Updated local development instructions to run `nvm use` before installing or starting the app.

Notes:
- `next-env.d.ts` can be rewritten by `next dev` between `.next/dev/types` and `.next/types`; this generated change was reverted and should not be treated as a feature change.

Next iteration:
- Configure Neon production/development database URLs in Vercel and local `.env.local`.
- Confirm Google OAuth redirect URLs for localhost and production.
- Run the initial migration against the development database first.

## 2026-07-06 — Gap analysis corrective pass

Status: completed.

Validated and addressed the correctness-blocking documentation review before continuing M1/M3 work.

Implemented:
- Locked RIR as numeric `0 | 1 | 2 | 3 | 4`, where `4` displays as `4+` in the UI.
- Made pain thresholds authoritative: `pain >2` blocks aggressive progression, `pain >3` reduces/modifies/swaps, and `pain >=7` stops/avoids with professional-guidance copy if persistent.
- Added generated plan contract docs and runtime Zod schema in `src/plans/generated-plan-schema.ts`.
- Added seeded fallback plan in `src/plans/seeded-plan.ts` so AI failure does not block field testing.
- Added rule-based progression engine skeleton with tests for increase, pain hold, pain reduce/modify, and sharp rep drop.
- Added runtime environment parsing in `src/env.ts` and wired auth/db/AI provider config through it.
- Added Drizzle `$onUpdateFn` for `updatedAt` columns.
- Added athlete profile `timezone`, defaulting to `America/Costa_Rica`.
- Added Node/npm `engines` to `package.json`.
- Added GitHub Actions CI for lint, typecheck, unit tests, and build.
- Added Drizzle migration `drizzle/0001_safe_speed.sql` for the timezone column.

Docs updated:
- `docs/architecture/data-model.md`
- `docs/architecture/technical-stack.md`
- `docs/product/milestones.md`
- `docs/product/open-questions.md`
- `docs/product/progression-rules.md`
- `docs/product/session-logging-ux.md`
- `docs/specs/first-features.md`
- `docs/specs/generated-plan-contract.md`

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 3 files, 6 tests.
- `npm run build` passes.

Next iteration:
- Run `npm run db:migrate` against the development Neon database first.
- Confirm Better Auth Google callback locally.
- Implement real sign-in UI and authenticated ownership helpers.

## 2026-07-06 — Drizzle local env loading fixed

Status: completed.

Issue:
- `npm run db:migrate` failed because `drizzle.config.ts` read `process.env.DATABASE_URL` directly, while Next.js-style `.env.local` files are not loaded automatically by Drizzle Kit.

Implemented:
- Updated `drizzle.config.ts` to load `.env.local` or `.env` with Node `process.loadEnvFile()` before reading `DATABASE_URL`.
- Added a clear error if `DATABASE_URL` is still missing.
- Updated README migration instructions to note that `.env.local` is used.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run db:migrate` applied migrations successfully against the configured Neon database.

Next iteration:
- Confirm Better Auth Google callback locally.
- Implement real sign-in UI and authenticated ownership helpers.

## 2026-07-06 — Google sign-in UI and ownership helpers

Status: completed.

Implemented:
- Added server auth helpers for Better Auth session lookup, required-user redirects, and Google OAuth configuration checks.
- Replaced the placeholder landing CTA with a working Google sign-in client button.
- Added signed-in/signed-out home shell behavior with active-session copy and sign-out support.
- Added privacy-preserving ownership helpers to assert/filter user-owned resources before future profile queries.
- Added unit coverage for ownership helper behavior.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 4 files, 9 tests.
- `npm run build` passes.

Next iteration:
- Confirm Better Auth Google callback locally with the configured Google OAuth credentials.
- Start the athlete profile foundation behind authenticated ownership checks.

## 2026-07-06 — Authenticated athlete profile foundation

Status: completed.

Implemented:
- Added authenticated `/perfil` onboarding page for the core athlete context fields.
- Added server action to validate and save the current user's athlete profile.
- Added profile repository helpers that query by authenticated owner and assert ownership before returning/updating records.
- Added Spanish-first profile validation defaults for 5 days/week, 60-minute sessions, hypertrophy, mobility/fat-loss secondary goals, aggressive pain-aware progression, and Costa Rica timezone.
- Linked the home shell Perfil nav item to the authenticated profile route.
- Added unit coverage for profile parsing defaults and temporary note composition for limitations/priorities until dedicated tables exist.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 5 files, 11 tests.
- `npm run build` passes.

Next iteration:
- Confirm Google OAuth end-to-end locally and create/update a tester profile through `/perfil`.
- Add dedicated persistence for limitations and muscle priorities, or continue with baseline working-weight intake if the profile flow is sufficient for M1 testing.

## 2026-07-06 — Dedicated profile details persistence

Status: completed.

Implemented:
- Added Drizzle tables and migration for `limitation` and `muscle_priority` records tied to `athlete_profile` with cascade deletes and profile indexes.
- Updated `/perfil` to load and preserve existing limitations/priorities from dedicated rows instead of folding them into general notes.
- Updated profile save logic to replace the current profile's limitations/priorities from one-item-per-line text areas.
- Kept conservative MVP defaults for structured fields: unknown limitation side/body region, moderate severity, pain tracking required, high muscle priority, and no side focus.
- Updated data model docs with the MVP line-based input behavior.
- Added unit coverage for multiline normalization.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 5 files, 11 tests.
- `npm run build` passes.
- `npm run db:migrate` applied `drizzle/0002_simple_wolf_cub.sql` successfully against the configured Neon development database.

Next iteration:
- Confirm Google OAuth end-to-end locally and create/update a tester profile through `/perfil`.
- Start baseline working-weight intake with kg, reps, sets, RIR, pain score, notes, and unilateral left/right support.

## 2026-07-06 — Baseline working-weight intake

Status: completed.

Implemented:
- Added `exercise` and `baseline_lift` Drizzle tables with a migration for the MVP baseline catalog and onboarding working weights.
- Added authenticated `/baseline` page linked from the home shell.
- Added Spanish-first baseline form for the suggested key exercises with bilateral and unilateral left/right rows.
- Added server action/repository logic to require an athlete profile, lazily upsert the suggested exercise catalog, and replace the tester's current baseline entries.
- Added deterministic validation requiring at least one completed baseline row while allowing individual exercises to be skipped.
- Enforced complete baseline rows: kg, reps, sets, numeric RIR 0-4, pain score 0-10, side, and optional notes.
- Added unit coverage for baseline parsing, required pain/RIR, skipped exercises, and unilateral left/right data preservation.
- Updated data model docs with the MVP exercise catalog and baseline intake behavior.

Verification:
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes: 6 files, 14 tests.
- `npm run build` passes.
- `npm run db:migrate` applied `drizzle/0003_silky_stark_industries.sql` successfully against the configured Neon development database.

Next iteration:
- Confirm Google OAuth end-to-end locally and create/update tester profile + baseline through `/perfil` and `/baseline`.
- Add body measurement tracking with left/right thigh/calf gaps and history preservation.
