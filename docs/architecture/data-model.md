# Data Model

Describes the tables actually defined in `src/db/schema.ts` as of 2026-07-31. Where a table or field exists in the database but isn't read/written by any current application code, that's called out explicitly rather than omitted — this doc previously drifted for months into describing an earlier conceptual design instead of what was actually built, which is exactly the failure mode to avoid this time. If you change `schema.ts`, update the matching section here in the same change.

## User

Represents one authenticated person. Owned by Better Auth, not hand-rolled.

Fields:
- `id`, `name`, `email`, `emailVerified`, `image`
- `defaultLocale` — `es` or `en`, defaults `es`
- `units` — `metric` only today
- `createdAt`, `updatedAt`

Auth note:
- Better Auth owns `user`, `session`, `account`, and `verification`. External provider identity lives in `account.providerId`/`account.accountId`.

Relationships:
- has one `AthleteProfile` in practice (not DB-enforced, but every code path assumes at most one).

## AthleteProfile

Fields: `id`, `userId`, `name`, `sex`, `birthYear`, `trainingAgeYears`, `recentTrainingFrequencyDaysPerWeek`, `targetTrainingDaysPerWeek` (default 5), `targetSessionDurationMinutes` (default 60), `primaryGoal` (always `"hypertrophy"` today — the form only allows that one literal), `secondaryGoals` (jsonb array, default `["mobility", "fat_loss"]`), `experienceLevel` (always `"intermediate"` — the enum has no other value defined), `progressionAggressiveness`, `preferredLocale`, `timezone` (default `America/Costa_Rica`), `gymContext`, `notes`, `createdAt`, `updatedAt`.

**Known gap, confirmed 2026-07-31**: every field here except the row's mere existence is currently write-only — none of it is read by plan generation (there is none — see below), the plan builder, or progression logic. `hasProfile` (does a row exist at all) is the only thing any other code path checks. This reads like the intended context payload for an AI plan-generation feature that was never wired in (`src/ai/provider.ts` exists but has zero imports anywhere in the app). Left as-is deliberately — the user chose to keep the fields in case that feature ships later, rather than trim them now.

## Limitation

One row per pain-sensitive area or training constraint, free-text-driven.

Fields: `id`, `athleteProfileId`, `bodyRegion`, `side` (enum: left/right/bilateral/unknown, default unknown), `conditionName`, `severity` (enum: mild/moderate/severe, default moderate), `requiresPainTracking` (default true), `avoidPatterns`, `notes`, `active`, `createdAt`, `updatedAt`.

`/perfil` accepts one limitation per line of free text and persists each line as a row with conservative defaults (`bodyRegion="unknown"`, `side="unknown"`, `severity="moderate"`) — there's no structured per-field editing UI. **Same known-gap status as AthleteProfile**: captured and re-displayed on the same form, not read anywhere else (not by the plan builder, not by `exercisePrescription.painSensitive`, which is set independently per exercise).

## MusclePriority

Fields: `id`, `athleteProfileId`, `muscleGroup`, `priorityLevel` (enum: normal/high/very_high, default high), `sideFocus` (enum: right/left/bilateral/none, default none), `notes`, `createdAt`, `updatedAt`.

Same free-text-per-line pattern and same known-gap status as `Limitation` — captured via `/perfil`, never read elsewhere.

## BodyMeasurement

Fields: `id`, `athleteProfileId`, `measuredAt` (defaults to save time), `bodyWeightKg`, `waistCm`, `rightThighCm`, `leftThighCm`, `rightCalfCm`, `leftCalfCm`, `rightArmCm`, `leftArmCm`, `notes`. All numeric fields nullable — a save just needs at least one populated value.

Derived (computed on read, not stored): `thighGapCm = leftThighCm - rightThighCm`, `calfGapCm = leftCalfCm - rightCalfCm` (`src/measurements/measurement-schema.ts`'s `calculateMeasurementGaps`).

- `/mediciones` inserts a new row on every save and never overwrites history; lists recent entries with per-entry gaps.
- `/progreso` shows a body-measurement trend card: oldest-vs-latest deltas for weight/waist (`src/measurements/measurement-trend.ts`'s `buildBodyMeasurementTrend`), plus a *separate* latest-vs-immediately-previous comparison specifically for the asymmetry-improvement signal (`thighGapImproved`/`calfGapImproved` — gap shrank ≥5% since the last measurement). These are two different comparison windows over the same table, not the same number shown twice.

## LimbSymmetryTest

Added 2026-09-01. Fields: `id`, `athleteProfileId`, `testedAt` (defaults to save time), `exerciseNameEs` (free text, matching `exercisePrescription.exerciseNameEs` — deliberately not an FK, so a test outlives the plan it was run under), `testWeightKg`, `leftReps`, `rightReps`, `notes`.

Derived (computed on read, `src/workouts/limb-symmetry.ts`): `indexPercent = min(left, right) / max(left, right) * 100`. Below 90 is flagged — the conventional return-to-sport threshold, so it is defensible rather than invented.

**Why this is not derived from `setLog`, which is the obvious approach and does not work.** The plan's own unilateral rule has the strong side use the same weight *without exceeding the weak side's reps*. That is good training — it avoids widening a gap — but it makes left and right volume equal by construction. Measured against real history: two of three unilateral exercises came out exactly 100% symmetric, and the third's apparent 25% gap was one extra set logged on the right at an identical load. An index over ordinary sets reports protocol compliance while looking like a strength measurement.

**A test row is not a workout set and is deliberately kept out of `setLog`.** The strong side runs uncapped here, which is the opposite of how the athlete is told to train; letting a maximal-rep pair into `setLog` would inflate weekly volume, progression suggestions and personal records. Both sides live on one row because a half-finished test is not a measurement.

- `/mediciones` records a test and shows the current index; `/progreso` shows the worst current index above the body-measurement trend card.
- Tape-measure asymmetry (`thighGapCm`/`calfGapCm`) was demoted to descriptive context in the same change: a 2–3 cm girth difference is ordinary dominance variance, and calf girth is largely set by insertion and Achilles length — structural, not trainable. It is still recorded; it is no longer a goal.

## FunctionalTest

Added 2026-09-01, closing issue #6. Fields: `id`, `athleteProfileId`, `testedAt`, `sitToStandReps` (nullable), `balanceLeftSeconds` / `balanceRightSeconds` (nullable), `notes`. Each metric is individually optional; the Zod layer requires at least one.

Derived (`src/workouts/functional-capacity.ts`): oldest-vs-newest trend per metric, and a balance asymmetry `min/max × 100` sharing the 90% threshold `limbSymmetryTest` uses, so the two asymmetry readings on `/progreso` do not use different bars for the same idea.

**Single-leg stance is recorded eyes CLOSED**, and that is load-bearing rather than a detail. Published eyes-open norms for ages 40–49 sit around 40 s while the test is customarily capped at 30–45 s, so a healthy athlete in this band saturates it and the number reads "perfect" forever — the same ceiling failure that made limb symmetry unmeasurable from ordinary sets. Eyes closed still discriminates: Springer et al. report a mean of 13.1 s even at 18–39.

**No age-norm comparison is stored or shown, deliberately.** Rikli & Jones (chair stand) and Bohannon's meta-analysis (stance) both start at 60, and the sources that do cover 40–59 disagree with each other. A "you perform like someone 8 years younger" line on that basis would be fabricated clinical reference data in an app people use to decide how to train. The athlete's own first test is the comparator until a citable source for this age band is agreed. Adding norms later needs only a lookup table — `athleteProfile.birthYear` and `sex` are already populated.

- `getFunctionalTestsForProfile` is **uncapped and ascending**, unlike the measurement queries: the trend compares oldest against newest, so dropping old rows would move the baseline on every new test and quietly shrink every reported gain.

## Exercise

The exercise catalog: the normalized source of truth for what muscle an exercise trains. **Revived 2026-08-09** (it had been orphaned since 2026-07-31, when the "Pesos base" intake flow it originally backed was removed) to support weekly volume-per-muscle-group reporting on `/progreso`.

Fields: `id` (**equals `slug`** — the seed migration runs independently against the dev and production Neon branches, so rows must come out byte-identical on both; a generated id would diverge), `slug`, `nameEs`, `nameEn`, `athleteProfileId` (nullable FK → `AthleteProfile`, cascade — NULL means a seeded row shared by every profile, set means one athlete's private addition), `isActive` (boolean, **default `false`**), `primaryMuscleGroup` (`muscle_group` enum, nullable), `secondaryMuscleGroups` (`muscle_group[]`, default `{}`), `equipmentType`, `movementPattern` (text, typed `MovementPattern` in TS), `isUnilateralCapable`, `jointStressTags` (jsonb, typed `JointLoad[]`), `defaultRepRangeMin`/`Max`, `notes`, `createdAt`, `updatedAt`. `primaryMuscles`/`secondaryMuscles` (legacy jsonb holding English tokens) are superseded and read by nothing; they survive only because dropping them in the same diff that adds the new columns makes drizzle-kit prompt for a rename decision.

`isActive` defaulting to **false** is load-bearing. 12 legacy rows from the removed flow are still referenced by `BaselineLift` with `onDelete: restrict`, so they can never be deleted; defaulting to false hides them from every picker without the migration having to enumerate their slugs, and hides any unseen legacy row on the production branch automatically. Only rows the seed `INSERT` in `drizzle/0018` explicitly touches become active.

`primaryMuscleGroup` is nullable for two distinct reasons: cardio and conditioning entries genuinely train no group for hypertrophy purposes (a *classified* zero, distinct from "unclassified"), and a `NOT NULL` add-column whose backfill missed one unseen production row would fail mid-`vercel build` and take the whole deploy down.

Body region (empuje/tirón/pierna/core) is **derived** from the primary muscle group by `regionForMuscleGroup` and is deliberately never stored — storing a region beside a muscle group is exactly how `incrementCategory` drifted into meaning two things at once.

The vocabulary, the ~70-entry seed catalog, and the name matcher live in `src/training/muscle-taxonomy.ts`; the pgEnum's values are imported from that module so the two cannot drift.

## BaselineLift

Fields: `id`, `athleteProfileId`, `exerciseId` (FK → `Exercise`, `onDelete: restrict`), `side`, `weightKg`, `reps`, `sets`, `rir`, `painScore`, `painLocation`, `notes`, `recordedAt`.

**Orphaned as of 2026-07-31** — no route, form, or repository code touches this table (`src/baseline/` and `src/app/baseline/` were deleted). Retained rather than dropped. Its `restrict` FK onto `Exercise` is why the 12 legacy catalog rows are deactivated rather than deleted (see `Exercise` above).

## WorkoutPlan

Fields: `id`, `athleteProfileId`, `nameEs`, `nameEn`, `goal` (`"hypertrophy" | "fat_loss"`), `durationWeeks` (vestigial — always `1`; see below), `daysPerWeek`, `sessionDurationMinutes`, `locale`, `safetySummaryEs`, `status` (`draft | active | completed | archived`), `activatedAt`, `createdAt`, `updatedAt`. A partial unique index enforces at most one `status = 'active'` row per profile.

A plan is one routine that repeats indefinitely — there is no fixed week count. `durationWeeks` is a NOT NULL DB column with no real meaning anymore (always `1`); `PlanSessionTemplate.weekNumber` is similarly always `1` for anything created under the current model. This was a deliberate redesign (see implementation log's "exercise model redesign" entries) away from an earlier 4-week-block model; old data from that model can still round-trip (read as week 1 only) but nothing new is created that way.

A plan is populated one of three ways: the custom builder (`/plan/builder`, draft → active), a hardcoded template (`src/plans/plan-templates.ts`'s catalog — currently a hypertrophy 5-day split and a fat-loss A/B circuit, `/plan/templates`), or — not built — AI generation. There is no AI generation path today.

Relationships: has many `PlanSessionTemplate`.

## PlanSessionTemplate

A planned training day inside a plan.

Fields: `id`, `workoutPlanId`, `weekNumber` (vestigial, see above — always `1`), `dayIndex`, `nameEs`, `nameEn`, `focus`, `estimatedDurationMinutes`, `mobilityNotesEs`.

`mobilityNotesEs` is shown to the user in two places: expanded under each session in any plan preview (`/plan`, `/plan/templates/[id]`), and as a coaching cue in the session header while actually training (`/entrenar`).

Relationships: has many `ExercisePrescription`.

## ExercisePrescription

Planned exercise inside a session template. The most redesigned table in the schema — four separate phases replaced its original shape (see implementation log).

Fields: `id`, `planSessionTemplateId`, `orderIndex`, `exerciseNameEs`/`exerciseNameEn` (free text — **not** a foreign key to `Exercise`), `phase` (`warmup | main | accessory | mobility`), `isUnilateral` (boolean — replaced a 3-value `sideMode` enum whose two unilateral variants had zero behavioral difference anywhere in the app), `prescriptionType` (`strength | duration`), `targetSets`, `targetRepMin`/`targetRepMax`/`targetRir` (nullable — only meaningful for `strength`), `durationSeconds` (nullable — only meaningful for `duration`), `restSeconds`, `notesEs`/`notesEn`, `painSensitive`, `substitutionOptionsEs` (jsonb string array), `loadMechanism` (`bodyweight | dumbbell | machine | barbell`, nullable), `isCompound` (nullable boolean), `exerciseId` (nullable FK → `Exercise`, `onDelete: set null`).

`loadMechanism`×`isCompound` replaced an earlier `incrementCategory` enum that conflated equipment type with body region; together they drive the suggested weight-increment percentage in `/entrenar` (`src/workouts/progression-view.ts`). They are **not** the exercise taxonomy — that is `exerciseId`, added 2026-08-09.

`exerciseId` is nullable by design. `exerciseNameEs` remains free text and remains the display name, so the builder and the mid-session substitution flow keep accepting typed names; an unmatched row degrades to "Sin clasificar" in reports rather than blocking anything. `set null` rather than `restrict`, because `restrict` protects logged history on `ExerciseLog` whereas this is only a pointer to a classification — and `restrict` here would recreate exactly the `BaselineLift` problem of catalog rows that can never be cleaned up.

Classification resolves in three steps: `exerciseId` → catalog row, else `findCatalogEntryByName(exerciseNameEs)` in TS (accent/case/block-prefix/alias tolerant), else unclassified. Step two is why the backfill migrations are an optimization rather than a correctness requirement — plans this machine has never seen still classify correctly. `notesEs` is shown as a coaching cue while training, not just in plan previews.

## WorkoutSession

A concrete, performed instance of a `PlanSessionTemplate`.

Fields: `id`, `athleteProfileId`, `workoutPlanId`, `planSessionTemplateId`, `status` (`planned | active | completed | skipped`), `startedAt`, `completedAt`, `notes` (column exists; no application code reads or writes it — a real gap, distinct from the deliberately-orphaned tables above), `createdAt`, `updatedAt`.

`startOrResumeWorkoutSession` reuses an existing `active` row for the same profile+template rather than creating a duplicate; completing a day and starting it again later (the plan repeats indefinitely, so this is the normal flow, not an edge case) creates a fresh row.

Relationships: has many `ExerciseLog`.

## ExerciseLog

One row per exercise actually attempted within a session — created lazily on the first set logged for that exercise, not upfront.

Fields: `id`, `workoutSessionId`, `exercisePrescriptionId` (FK, `onDelete: restrict` — deliberately not `cascade`, so logged history can never disappear just because a prescription row changes; a plan with real history is archived, never hard-deleted), `createdAt`, `updatedAt`. No `notes` field on this table — per-set notes live on `SetLog`, not here.

Relationships: has many `SetLog`.

## SetLog

Every performed set (or duration-based bout).

Fields: `id`, `exerciseLogId`, `setNumber`, `side` (`bilateral | left | right`, default bilateral), `actualWeightKg`/`actualReps`/`rir` (nullable — null for a duration-type set), `actualDurationSeconds` (nullable — null for a strength-type set; exactly one of these two groups is populated, enforced at the Zod layer via a discriminated union on the sibling prescription's `prescriptionType`, not a DB constraint), `painScore` (**nullable since 2026-08-31**, and the null means *not asked* — see note 10), `painLocation` (nullable), `notes`, `completedAt`.

There is no `plannedWeightKg`/`plannedRepsMin`/`plannedRepsMax` on this table — planned targets live on `ExercisePrescription` and are read from there, not duplicated onto every set. `notes` is shown back to the user wherever a set is displayed (mid-workout, "Última vez," the completed-session summary) and also silently feeds `suggestProgression`'s technique/discomfort keyword check (`src/training/progression.ts`).

## AthleteGym

Added 2026-09-06 (migration `0026`). A room the athlete trains in, and what it stocks.

Fields: `id`, `athleteProfileId` (FK → `AthleteProfile`, cascade), `nameEs`, `isDefault`, `displayUnit` (`kg | lb`), `plateInventory` (jsonb `[{ value, unit }]`), `createdAt`, `updatedAt`.

- **The plate inventory belongs to the room, not the exercise.** Every plate-loaded movement in a building draws on the same rack; stored per exercise, an athlete retypes it for each movement and the copies drift until one exercise believes 45 lb discs exist and another does not.
- **It cannot go on the `Exercise` catalog.** A catalog row with `athleteProfileId IS NULL` is shared by every profile in the product, so "entered once per gym" would be entered once for everyone. Issue #5 proposed exactly that placement; this is why it was not taken.
- **A denomination stores the number printed on the disc plus its unit**, never a pre-converted kilogram value — otherwise "45 lb" can never be rendered back, and rendering it back is the entire feature. Conversion is exact (`0.45359237`) and rounds only at the 2 dp edge.
- **No per-denomination counts, deliberately.** Tracking how many of each disc a gym owns makes every answer depend on state nobody maintains, and a calculator that is confidently wrong is worse than none. The enumeration is bounded by constants in `plate-math.ts` instead.
- **Rows are created lazily in application code, never by a migration.** A migration that INSERTs one row per `athlete_profile` can fail mid-`vercel build` and take the deploy down. `getOrCreateDefaultGym` seeds the name from `athleteProfile.gymContext`, which had been written and re-displayed since M0 and read by nothing — this is its first reader.
- `displayUnit` is display only. It never changes what is stored.

## ExerciseSetup

Added 2026-09-06 (migration `0026`). Durable facts about one athlete's use of one exercise at one gym.

Fields: `id`, `athleteProfileId`, `gymId` (FK → `AthleteGym`, cascade), `exerciseKey`, `exerciseId` (nullable FK → `Exercise`, set null), `setupNotesEs`, `loadingModel`, `incrementValue`/`incrementUnit`, `addOnValue`/`addOnUnit`, `plateInventory` (nullable override), `plateBuild`/`plateBuildTotalKg`/`plateBuildRecordedAt`, `createdAt`, `updatedAt`. Unique on `(athleteProfileId, gymId, exerciseKey)` — which is also the lookup index for `(athleteProfileId, gymId)`, since a b-tree serves any leftmost prefix; the separate two-column index was dropped in `0028`.

- **Rows are written only by actions, never by a render.** `getDefaultGym` reads and may return null; `getOrCreateDefaultGym` is for write paths only. A page that creates a row on GET does it during builds and prefetches too, and there is nothing to create until the athlete has actually answered something.

- **`exerciseKey` is the normalized `exerciseNameEs`, not `exerciseId`.** `exerciseId` is nullable and `createSubstitutePrescription` writes null whenever a typed name matches no catalog entry — which is exactly the case that most needs a setup note, since an unfamiliar machine is why you substituted. Keying on the name also means setup and history decay together, since `getPreviousExercisePerformance` matches on the name too. Reuses `normalizeExerciseName`; do not write a second normalizer.
- **Not on `ExercisePrescription`**, for three reasons that each cost real data: `redeemPlanShare` clones every prescription column into another human's account; `createSubstitutePrescription` inherits dosage onto a *different* machine, where a seat height is actively wrong; and the same exercise on three session templates means three copies that drift. (It does survive the ordinary edit→activate cycle — `revertActivePlanToDraft` flips status in place — so that is not the reason.)
- A uniform stack starts at one increment and accepts one optional smaller add-on. Each label keeps its printed unit. The first-pin offset and the maximum pin are unknown. Switching modes preserves the labels, units and plate build. Only the active mode can influence the weight field.
- **`loadingModel` is load-bearing, not descriptive.** It is the only thing separating a selectorized stack from a plate-loaded machine; `exercisePrescription.loadMechanism = "machine"` covers both and nothing else stored can tell them apart. It is never inferred — guessing renders a disc recipe for a pin stack.
- `setupNotesEs` is free text in v1 on purpose. Seat height, pin position and grip width vary per manufacturer, and five labelled numeric fields on a 390px screen at this app's raised type scale is worse than one textarea. Structure what recurs, later.

## Progression suggestions — computed, not persisted

There is no `ProgressionSuggestion` table. A next-session weight/rep suggestion is computed live, on every render, from `SetLog` history — `src/training/progression.ts`'s `suggestProgression()` (the action/risk-flag/reason) composed with `src/workouts/progression-view.ts` (the weight-increment math, keyed on `loadMechanism`/`isCompound`). Nothing about a suggestion is ever written back to the database, and there's no "accepted by user" concept — the user either logs a set matching the suggestion or doesn't. See `docs/product/progression-rules.md` for the actual rules.

## Key invariants

1. Users can only access their own athlete profile and training data (enforced by scoping every query to the authenticated user's `athleteProfileId`, not by a DB-level policy).
2. A strength-type set requires actual weight, reps, and numeric RIR; a duration-type set requires `actualDurationSeconds` instead — never both, never neither (Zod discriminated union, not a DB CHECK constraint).
3. Pain score is required for every set, regardless of prescription type.
4. Unilateral exercises log separate left/right sets; `targetSets` means sets *per side*, not a shared total (a real bug fixed during the exercise-model redesign — see implementation log).
5. Body measurements are append-only; a save never overwrites a previous row.
6. Progression suggestions are computed, not stored, and are always a prefilled default the user can override by logging something different.
7. Classification is per **prescription**, not per exercise name. The same free-text name on two different days may carry different `exerciseId`s; weekly volume resolves per prescription (correct — that is where the sets are), while `/progreso`'s grouped exercise list resolves per name off the most recent instance.
8. A substitute resolves its own `exerciseId` from its own name and never inherits the replaced exercise's. Dosage (phase, sets, reps, RIR, rest, load mechanism) inherits; identity does not — the live data has a calf raise substituting an incline press, and inheriting would credit calf work to pecho.
9. `painLocation` is the reported truth; the joints an exercise loads are only a fallback for sets logged before the column existed (added 2026-08-09). The two must never be presented identically — an inferred location would report "hombro" for a hurting wrist. Since 2026-08-31 it **does** affect the progression thresholds: `muscular` no longer forces a load reduction, while a missing location is treated as joint pain. A tenth value, `neural`, was added 2026-09-06 (migration `0025`) for radiating pain, tingling and numbness; it escalates on presence rather than on the score, and the inference fallback can never produce it, so a `neural` row is always something the athlete reported.
10. `setLog.painScore` has three states and they are not interchangeable: `null` = never asked, `0` = asked and nothing hurt, `1-10` = reported. Pain is asked **once per exercise**, not once per set, so on a normal exercise exactly one set carries a value and the rest are null. The answer is attached to the exercise's last set (`recordExercisePain`), which keeps one answer as one row — copying it across every set would multiply one report into three in the pain-by-location report. Readers must skip nulls **explicitly**: `Math.max(...[null])` is `0` and `null <= 0` is `true`, so a coercion looks correct while turning "not asked" into "no pain", and one of those readers (`suggestProgression`) decides how much weight someone loads. Rows predating the change also hold `0` and are deliberately not backfilled — `0` blocks nothing, so reading them as "no pain" changes no behaviour.
11. Effective sets for a unilateral exercise are `max(left, right) + bilateral`, never a distinct-`setNumber` count: `setNumber` is assigned across the whole exercise log regardless of side, so 3 left + 3 right carries setNumbers 1–6 and a distinct count would double it.
12. At most one `WorkoutPlan` per profile has `status = 'active'` (DB-enforced via a partial unique index); activating a new one archives whichever plan was active, it doesn't delete it.
13. **`setLog.actualWeightKg` is the number the athlete typed, and nothing reinterprets it.** The convention was measured, not chosen (2026-09-06): for a plate-loaded implement it is the total mass of the discs across **both sides, excluding the bar** — a hip thrust with 6 × 45 lb is logged 122, not 142 with the bar and not 61 per side. For a fixed dumbbell it is **one** dumbbell — a hammer curl with 15 kg in each hand is logged 15, not 30. For a stack it is the marked value. `AthleteGym`/`ExerciseSetup` describe how to help the athlete *arrive* at that number; they never transform it on write or reinterpret it on read.

    This one matters more than it looks. Doubling per-side loads, or adding the bar, would move every historical `/progreso` number, every personal record, every improvement signal (which uses a **5% threshold**, so every comparison spanning the change fires spuriously) and — decisively — `buildWeeklyLoadGuardrail`, whose **1.3** ratio would see a 2.0 and silently suppress every earned load increase across that muscle group for weeks. A display convenience must not be able to trip a safety brake. There is deliberately no stored per-exercise override of the convention: a nullable column nobody sets is the `limitation.requiresPainTracking` failure (issue #14, open), so the convention is stated to the athlete **in words** in the runner instead, which is the cheaper detection mechanism.

14. **A plate build is recorded, never derived.** `exerciseSetup.plateBuild` holds the discs the athlete says are on the bar (per side, with `plateBuildTotalKg` across both and `plateBuildRecordedAt` for its age). Everything else in the plate assistant is arithmetic; this is the one fact, and only the athlete can supply it.

    Learned by shipping the opposite, 2026-09-07. The first version answered "armar desde cero" with `buildFromScratch`'s recipe under the heading **"La vez pasada"**, and printed that recipe's mass in parentheses marked **"reales"** — two assertions about the athlete's history from a computation that had never seen a bar. On preview data it claimed `1 × 20 kg + 1 × 25 lb (62.7 kg reales)` for a 63 kg lift the athlete had loaded with 45 lb discs, because the 25 kg plates live at the far end of the gym. Walking distance is not in the model and never will be, so no better objective function fixes this: the rule is that **a derived build is offered in the conditional and claims no mass, and only a recorded build may state one.**

    Consequences to hold: a recorded build is the truer base for the *plate* arithmetic (a step off 3 × 45 lb is computed from 122.47, not from the 122 someone typed), but it never rebases the progression itself — `suggestNextWeightKg` still reads the logged weight, so no stored number and no guardrail ever sees a value it did not see before. It reaches `setLog` only as a **prefill on the next set**, which is invariant 13 above. A build whose mass no longer matches the last logged weight is marked stale and stops prefilling, but is kept: the denominations an athlete reaches for outlive any particular load.
