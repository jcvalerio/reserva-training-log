# Session Logging UX

## Return to the next set — UX review, 2026-12-29

**Deadline and compact receipt tested on a phone and merged in PR #21.** The owner reported that locking the iPhone or opening another app pauses rest. The sketch below illustrates the intent. The runner keeps the existing target inputs, uses an arrow for the suggested next set and announces completion to screen readers as the save button returns. The follow-up recovery and adjustment checks below are still open on device.

### What the athlete should see

Imagine saving the second of four sets, opening Messages and returning 70 seconds into a 90-second rest. Keep the exercise, next target and last confirmed result together above the existing inputs. Use the existing button footprint.

```text
Press de banca                  3 de 4
Última guardada · 80 kg × 8 · RIR 2
Ahora · 80 kg × 8–10 · RIR 2

[       Descanso 0:20 · Saltar       ]
```

After 105 seconds the same slot reads **Guardar set 3**. A quiet **Descanso cumplido** replaces the timing hint without moving the inputs. No dismissal, urgency colour or automatic save. English equivalents include “Last saved”, “Up next”, “Rest complete” and “Save set 3”. Reuse existing values and replace redundant copy to avoid growing the card.

The key question on return is “Did I already log that?” A confirmed receipt answers it even after the countdown disappears. For unilateral work, label both sides explicitly, e.g. **Guardada · Izquierda 2/3** and **Ahora · Derecha 2/3**. Use the runner's side selection and pain-aware targets. Keep any pain warning visible ahead of the target. At the exercise boundary, show the pain question and next exercise instead of inventing another set. Keep extra sets opt-in.

### First change — make elapsed time reliable

In `session-runner.tsx`, `useRestTimer` subtracts one per timeout. Suspended callbacks lose elapsed time. The skip button also occupies the save slot, so stale time blocks the normal action. Preserve that stable layout and the existing exercise-change reset in the first patch.

1. Capture the submission time per attempt. Activate its deadline only after a successful new set save. This counts network delay and a lock during submission. Discard failed attempts. An edit or rerender must never start a rest.
2. Compute `max(0, ceil((deadlineMs - Date.now()) / 1000))` on each tick, on becoming visible, on focus and on pageshow. Reconcile immediately on success too. Clear callbacks and listeners on skip, expiry, exercise change and unmount. Ignore stale responses. Announce completion once, without reading every second aloud.
### Same-tab recovery and adjustments

The −15 and +15 buttons change only this rest. The middle button skips it. Reducing the rest to zero never saves a set. The prescribed rest stays unchanged.

Store one deadline per session in session storage with the exercise and saved set IDs. On reload, require an active session, unexpired deadline and matching last set on that exercise. Restore even after the final set so the pain prompt stays in context. An explicit link to a different exercise takes priority. Skipping, switching exercise, deleting the saved set or finishing invalidates recovery. If storage is blocked or lost, the in-memory countdown still works while the page lives.

On iPhone, add 15 seconds, reload the same tab, subtract 15 seconds and check that elapsed time was counted throughout. Skip and reload again. Repeat on the last set of an exercise. Closing the tab, moving devices and locked-screen alerts are outside this behavior. The project has no service worker or push subscription flow. Evaluate alert delivery separately before requesting notification permissions.

### Acceptance and field test

- Automate a wall-clock jump without running queued ticks. A 90 s rest shows 20 s at +70 and expires at +90 or later. Repeat resume events, skip then refocus, switch away and back, fail a save and delay confirmation beyond expiry. Verify no duplicate saves or completion signals.
- On the Vercel preview at 390 × 844, repeat with lock and app switching, returning both early and late. Check the final set, a side change and a pain warning. Confirm no scroll is needed to identify the next action and no control jumps under the thumb.
- With the three regular testers, ask “What did you save and what comes next?” after an interruption. Compare against the current runner. Record time to answer correctly, unnecessary skips, and duplicate or wrong-side logs. Aim for a correct answer within two seconds and zero erroneous saves. Do not optimize for shorter rests.
- Record device, iOS version, preview revision, observed results and the decision in the implementation log. Promote only verified behavior to project status.

## Historical implementation notes (Slice 2)

The one-exercise-at-a-time flow described below is implemented at `/entrenar` (session picker, `src/app/entrenar/`) and `/entrenar/[sessionId]` (`src/app/entrenar/[sessionId]/session-runner.tsx`). The following notes describe that early release. See [project status](project-status.md) for current behavior.
- No rest timer yet.
- No exercise swap/modify action yet (substitution options are shown as read-only text on the exercise card).
- "Weight defaults from plan or last set": the plan has no weight target field, so weight only defaults from the exercise's last logged set in the current session, otherwise blank.
- `docs/architecture/data-model.md` was rewritten 2026-07-31 against the real schema (it had drifted into describing the old conceptual field lists like `scheduledDate`/`plannedWeightKg`, which never shipped) — it's now accurate, along with `src/workouts/workout-repository.ts` for the real shape.
- Session-level notes and an RPE (Borg CR10 scale) rating were added 2026-07-31 to the "Completar entrenamiento" flow — not in this doc's original scope, but a natural extension of it.

## UX principle

The gym screen must be faster than a spreadsheet and usable with one hand on iPhone.

## Primary screen: today's workout

Show:
- Session name.
- Estimated duration.
- Rest timer when applicable.
- Progress through exercises/sets.
- Current exercise.
- Previous performance.
- Planned target.
- Set logging controls.
- Exercise swap/modify action for pain or equipment conflicts.
- Sticky bottom action.

## Set logging form

Required fields:
- kg
- reps
- RIR
- pain score

Optional:
- notes

Defaults:
- Weight defaults from plan or last set.
- Reps defaults from target or last set.
- RIR defaults to target RIR 2.
- Pain defaults to 0, except pain-sensitive exercises may force confirmation.

## Control design

- Large numeric controls for kg/reps.
- RIR as big segmented buttons; persist as numeric 0-4, where 4 displays as `4+`.
- Pain as quick 0-10 selector.
- Notes field supports iPhone dictation.
- Main action: `Guardar set` / `Save set`.
- Secondary action: `Siguiente ejercicio` / `Next exercise`.
- Context action: `Cambiar ejercicio` / `Swap exercise`.

## Spanish labels

- Entrenar
- Iniciar sesión
- Guardar set
- Siguiente set
- Siguiente ejercicio
- Completar entrenamiento
- Peso
- Repeticiones
- Reps en reserva
- Dolor
- Notas
- Última vez
- Sugerido para hoy

## Friction constraints

- No dense tables during active workout.
- No required long text.
- No hidden save actions.
- Avoid multi-step modals while training.
- Tap targets should be large enough for tired hands.
- Critical actions should be clear and reversible when possible.

## Pain-aware UX

When pain score is high:
- Ask for optional note.
- Show warning after save.
- Suggest reducing load or changing exercise next time.
- Preserve the pain event for future exercise selection.

Pain score interpretation:
- 0: no pain
- 1-2: acceptable awareness; progression may be allowed if performance supports it
- 3: caution; block aggressive progression
- 4+: warning; hold/reduce/modify next time
- 7+: stop/avoid and seek professional guidance if persistent

## iPhone MVP validation checklist

During real gym use, confirm:
- Can log a default set in under 5 seconds.
- Can edit weight/reps quickly.
- RIR and pain controls are easy to tap.
- Notes via dictation are usable.
- Previous performance is visible without scrolling too much.
- Completing workout is obvious.
