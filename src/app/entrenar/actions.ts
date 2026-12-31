"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireCurrentUser } from "@/lib/auth-server";
import {
  getExerciseSetupsForNames,
  getOrCreateDefaultGym,
  resolvePlateInventory,
  saveExerciseSetup,
} from "@/training/gym-repository";
import { normalizeExerciseName } from "@/training/muscle-taxonomy";
import { parseStack } from "@/training/pin-stack-schema";
import { parsePlateBuild } from "@/training/plate-build";
import { loadingModels, type LoadingModel } from "@/training/plate-math";
import {
  createSubstituteExercise,
  getActivePlanForProfile,
  updateExercisePrescriptionTargetSets,
} from "@/plans/plan-repository";
import { getAthleteProfileForUser } from "@/profile/profile-repository";
import {
  normalizeSubstituteName,
  substitutionReasonLabelsEs,
  substitutionReasons,
} from "@/workouts/exercise-substitution";
import { parseSessionCompletionFormData } from "@/workouts/session-completion-schema";
import { parseExercisePainAnswer, parseSetLogFormData } from "@/workouts/set-log-schema";
import {
  completeWorkoutSession,
  deleteSetForSession,
  getWorkoutSessionForProfile,
  findSessionExerciseByName,
  hasOtherActiveSessionForTemplate,
  markExerciseChosenForSession,
  reassignExerciseLog,
  recordExercisePain,
  reopenWorkoutSession,
  saveSetForSession,
  startOrResumeWorkoutSession,
  updateSetForSession,
} from "@/workouts/workout-repository";

export async function startOrResumeSessionAction(formData: FormData) {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    redirect("/perfil");
  }

  const planSessionTemplateId = formData.get("planSessionTemplateId");
  if (typeof planSessionTemplateId !== "string" || !planSessionTemplateId) {
    redirect("/entrenar");
  }

  const activePlan = await getActivePlanForProfile(profile.id);
  const belongsToActivePlan = activePlan?.sessions.some((session) => session.template.id === planSessionTemplateId);

  if (!activePlan || !belongsToActivePlan) {
    redirect("/entrenar");
  }

  const session = await startOrResumeWorkoutSession(profile.id, activePlan.plan.id, planSessionTemplateId);

  revalidatePath("/entrenar");
  redirect(`/entrenar/${session.id}`);
}

export type SaveSetActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  // No painScore: pain is asked once per exercise, not once per set, so the
  // answer and the high-pain warning it drives belong to
  // RecordExercisePainActionState. See invariant 10 in data-model.md.
  | { status: "saved"; exercisePrescriptionId: string; setNumber: number; setId?: string };

export type RecordExercisePainActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "saved"; exercisePrescriptionId: string; painScore: number };

export async function saveSetAction(
  _previousState: SaveSetActionState,
  formData: FormData,
): Promise<SaveSetActionState> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { status: "error", message: "No se encontró tu perfil." };
  }

  const workoutSessionId = formData.get("workoutSessionId");
  const exercisePrescriptionId = formData.get("exercisePrescriptionId");

  if (typeof workoutSessionId !== "string" || typeof exercisePrescriptionId !== "string") {
    return { status: "error", message: "Falta información de la sesión o el ejercicio." };
  }

  const session = await getWorkoutSessionForProfile(workoutSessionId, profile.id);
  if (!session || session.status !== "active") {
    return { status: "error", message: "Esta sesión no está disponible para registrar series." };
  }

  let input;
  try {
    input = parseSetLogFormData(formData);
  } catch {
    return { status: "error", message: "Revisa los datos del set: hay valores fuera de rango." };
  }

  const requestId = z.uuidv4().nullish().safeParse(formData.get("requestId"));
  if (!requestId.success) return { status: "error", message: "Recarga la sesión e intenta de nuevo." };

  const { setNumber, setId } = await saveSetForSession({
    requestId: requestId.data ?? undefined,
    workoutSessionId,
    exercisePrescriptionId,
    ...input,
    notes: input.notes ?? null,
    painLocation: input.painLocation ?? null,
  });

  revalidatePath(`/entrenar/${workoutSessionId}`);

  return { status: "saved", exercisePrescriptionId, setNumber, setId };
}

/**
 * The one pain question, answered once per exercise.
 *
 * Mirrors saveSetAction's guards rather than sharing them: this writes to a
 * set on an active session, so it carries the same `status === "active"`
 * requirement and the same profile ownership check, and the repository
 * re-checks ownership against the database regardless of what was posted.
 */
export async function recordExercisePainAction(
  _previousState: RecordExercisePainActionState,
  formData: FormData,
): Promise<RecordExercisePainActionState> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { status: "error", message: "No se encontró tu perfil." };
  }

  const workoutSessionId = formData.get("workoutSessionId");
  const exercisePrescriptionId = formData.get("exercisePrescriptionId");

  if (typeof workoutSessionId !== "string" || typeof exercisePrescriptionId !== "string") {
    return { status: "error", message: "Falta información de la sesión o el ejercicio." };
  }

  const session = await getWorkoutSessionForProfile(workoutSessionId, profile.id);
  if (!session || session.status !== "active") {
    return { status: "error", message: "Esta sesión no está disponible para registrar dolor." };
  }

  let answer;
  try {
    answer = parseExercisePainAnswer(formData);
  } catch {
    return { status: "error", message: "Revisa la respuesta de dolor: hay valores fuera de rango." };
  }

  const recorded = await recordExercisePain(profile.id, workoutSessionId, exercisePrescriptionId, answer);

  if (!recorded) {
    return { status: "error", message: "No se pudo guardar el dolor de este ejercicio." };
  }

  revalidatePath(`/entrenar/${workoutSessionId}`);

  return { status: "saved", exercisePrescriptionId, painScore: answer.painScore };
}

/**
 * Logging a set onto a session that is already finished.
 *
 * Deliberately NOT a relaxation of `saveSetAction`'s `status === "active"`
 * guard. That guard earns its keep: a phone left open on a session that was
 * completed elsewhere must not silently append sets to it. This is the
 * opposite situation — an athlete looking at a finished session and correcting
 * it on purpose, usually after a swap left an exercise with nothing logged.
 *
 * So the precondition is mirrored rather than removed: this refuses an ACTIVE
 * session, which has its own logging form. Each action guards its own case and
 * neither can stand in for the other.
 */
export async function addSetToCompletedSessionAction(
  _previousState: SaveSetActionState,
  formData: FormData,
): Promise<SaveSetActionState> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { status: "error", message: "No se encontró tu perfil." };
  }

  const workoutSessionId = formData.get("workoutSessionId");
  const exercisePrescriptionId = formData.get("exercisePrescriptionId");

  if (typeof workoutSessionId !== "string" || typeof exercisePrescriptionId !== "string") {
    return { status: "error", message: "Falta información de la sesión o el ejercicio." };
  }

  const session = await getWorkoutSessionForProfile(workoutSessionId, profile.id);
  if (!session || session.status !== "completed") {
    return { status: "error", message: "Esta sesión no está terminada, registrá la serie desde el entrenamiento." };
  }

  let input;
  try {
    input = parseSetLogFormData(formData);
  } catch {
    return { status: "error", message: "Revisa los datos del set: hay valores fuera de rango." };
  }

  const { setNumber } = await saveSetForSession({
    workoutSessionId,
    exercisePrescriptionId,
    ...input,
    notes: input.notes ?? null,
    painLocation: input.painLocation ?? null,
  });

  // The set keeps the SESSION's week in every report — /progreso buckets by
  // workoutSession.completedAt, not setLog.completedAt — so a set added weeks
  // later still lands where it was trained. /progreso is revalidated because
  // adding a set changes volume and consistency for that week.
  revalidatePath(`/entrenar/${workoutSessionId}`);
  revalidatePath("/progreso");

  return { status: "saved", exercisePrescriptionId, setNumber };
}

export type EditSetActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "updated"; setLogId: string }
  | { status: "deleted"; setLogId: string };

/**
 * Unlike saveSetAction, correcting or removing a set is allowed on a
 * *completed* session too, not just an active one: a mislogged weight or a
 * set logged against the wrong exercise is usually noticed after finishing,
 * and every progression read (suggestProgression, the /progreso series)
 * derives from set_log live rather than from a snapshot taken at completion
 * — so a later correction simply makes the next suggestion right.
 */
async function requireEditableSession(workoutSessionId: unknown): Promise<{ profileId: string } | { error: string }> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { error: "No se encontró tu perfil." };
  }

  if (typeof workoutSessionId !== "string" || !workoutSessionId) {
    return { error: "Falta información de la sesión." };
  }

  const session = await getWorkoutSessionForProfile(workoutSessionId, profile.id);
  if (!session) {
    return { error: "Esta sesión no está disponible." };
  }

  return { profileId: profile.id };
}

export async function updateSetAction(
  _previousState: EditSetActionState,
  formData: FormData,
): Promise<EditSetActionState> {
  const workoutSessionId = formData.get("workoutSessionId");
  const guard = await requireEditableSession(workoutSessionId);
  if ("error" in guard) {
    return { status: "error", message: guard.error };
  }

  const setLogId = formData.get("setLogId");
  if (typeof setLogId !== "string" || !setLogId) {
    return { status: "error", message: "No se encontró la serie que querés corregir." };
  }

  let input;
  try {
    // Same parser the create path uses — an edit must not accept a value a
    // fresh log couldn't.
    input = parseSetLogFormData(formData);
  } catch {
    return { status: "error", message: "Revisa los datos del set: hay valores fuera de rango." };
  }

  const updated = await updateSetForSession(guard.profileId, setLogId, {
    ...input,
    notes: input.notes ?? null,
    painLocation: input.painLocation ?? null,
  });

  if (!updated) {
    return { status: "error", message: "No se pudo actualizar la serie." };
  }

  revalidatePath(`/entrenar/${workoutSessionId as string}`);
  revalidatePath("/progreso");

  return { status: "updated", setLogId };
}

export async function deleteSetAction(
  _previousState: EditSetActionState,
  formData: FormData,
): Promise<EditSetActionState> {
  const workoutSessionId = formData.get("workoutSessionId");
  const guard = await requireEditableSession(workoutSessionId);
  if ("error" in guard) {
    return { status: "error", message: guard.error };
  }

  const setLogId = formData.get("setLogId");
  if (typeof setLogId !== "string" || !setLogId) {
    return { status: "error", message: "No se encontró la serie que querés borrar." };
  }

  const deleted = await deleteSetForSession(guard.profileId, setLogId);
  if (!deleted) {
    return { status: "error", message: "No se pudo borrar la serie." };
  }

  revalidatePath(`/entrenar/${workoutSessionId as string}`);
  revalidatePath("/progreso");

  return { status: "deleted", setLogId };
}

export type SubstituteExerciseActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "substituted"; originalPrescriptionId: string; exerciseNameEs: string };

/**
 * Swaps the current exercise for another one — the busy/broken machine case,
 * or a movement that doesn't feel right today.
 *
 * The reason is stored rather than discarded because the reasons aren't
 * clinically equivalent: equipment problems are logistics, but "no me sentí
 * bien" is a symptom report, and the original ends the session with no logged
 * sets, so nothing else would record that anything was wrong.
 */
export async function substituteExerciseAction(
  _previousState: SubstituteExerciseActionState,
  formData: FormData,
): Promise<SubstituteExerciseActionState> {
  const workoutSessionId = formData.get("workoutSessionId");
  const guard = await requireEditableSession(workoutSessionId);
  if ("error" in guard) {
    return { status: "error", message: guard.error };
  }

  const originalPrescriptionId = formData.get("originalPrescriptionId");
  if (typeof originalPrescriptionId !== "string" || !originalPrescriptionId) {
    return { status: "error", message: "No se encontró el ejercicio que querés cambiar." };
  }

  // Either a name picked from the plan / an existing alternative, or one typed
  // in — both arrive here as plain text and go through the same normaliser.
  const rawName = formData.get("exerciseNameEs");
  const exerciseNameEs = typeof rawName === "string" ? normalizeSubstituteName(rawName) : null;
  if (!exerciseNameEs) {
    return { status: "error", message: "Escribe o elige el nombre del ejercicio que vas a hacer." };
  }

  const rawReason = formData.get("reason");
  const reason = substitutionReasons.find((value) => value === rawReason) ?? null;
  const reasonEs = reason ? substitutionReasonLabelsEs[reason] : null;

  const created = await createSubstituteExercise(guard.profileId, {
    originalPrescriptionId,
    exerciseNameEs,
    reasonEs,
  });

  if (!created) {
    return { status: "error", message: "No se pudo cambiar el ejercicio." };
  }

  // Puts the alternative into this session's running order straight away —
  // it has no sets yet, and it has to be on screen before you can log one.
  await markExerciseChosenForSession(workoutSessionId as string, created.id);

  revalidatePath(`/entrenar/${workoutSessionId as string}`);
  revalidatePath("/plan/rutina");

  return { status: "substituted", originalPrescriptionId, exerciseNameEs };
}

export type ReassignExerciseActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "reassigned"; movedSetCount: number; mode: "move" | "swap"; swappedSetCount: number };

/**
 * Moves a logged exercise's sets onto a different exercise in the same session.
 *
 * The correction for an ordinary mistake: logging against the card above the
 * one you meant. Before this, the only remedies were deleting every set and
 * re-entering them, or living with it — and living with it silently corrupts
 * progression, since `getPreviousPerformance` reads whatever is filed under
 * that exercise.
 *
 * Allowed on a completed session as well as an active one, deliberately: the
 * mistake is usually noticed afterwards, reading the summary. That matches the
 * precedent this screen already sets, where sets stay editable after
 * completion because history is read live rather than snapshotted.
 */
export async function reassignExerciseAction(
  _previousState: ReassignExerciseActionState,
  formData: FormData,
): Promise<ReassignExerciseActionState> {
  const workoutSessionId = formData.get("workoutSessionId");
  const guard = await requireEditableSession(workoutSessionId);
  if ("error" in guard) {
    return { status: "error", message: guard.error };
  }

  const sourcePrescriptionId = formData.get("sourcePrescriptionId");
  const targetPrescriptionId = formData.get("targetPrescriptionId");

  if (typeof sourcePrescriptionId !== "string" || !sourcePrescriptionId) {
    return { status: "error", message: "No se encontró el ejercicio que querés mover." };
  }
  if (typeof targetPrescriptionId !== "string" || !targetPrescriptionId) {
    return { status: "error", message: "Elegí el ejercicio al que querés mover estas series." };
  }

  const moved = await reassignExerciseLog(
    guard.profileId,
    workoutSessionId as string,
    sourcePrescriptionId,
    targetPrescriptionId,
  );

  if (!moved) {
    // Deliberately one message for every refusal. The repository re-checks
    // ownership, template membership, set shape and whether the target is
    // already used; distinguishing them here would tell a crafted request
    // which of those it tripped.
    return { status: "error", message: "No se pudieron mover estas series a ese ejercicio." };
  }

  revalidatePath(`/entrenar/${workoutSessionId as string}`);
  revalidatePath("/progreso");

  return {
    status: "reassigned",
    movedSetCount: moved.movedSetCount,
    mode: moved.mode,
    swappedSetCount: moved.swappedSetCount,
  };
}

export type UpdateTargetSetsActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "updated"; exercisePrescriptionId: string; targetSets: number };

const MAX_TARGET_SETS = 6;

export async function updateTargetSetsAction(
  _previousState: UpdateTargetSetsActionState,
  formData: FormData,
): Promise<UpdateTargetSetsActionState> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { status: "error", message: "No se encontró tu perfil." };
  }

  const exercisePrescriptionId = formData.get("exercisePrescriptionId");
  const workoutSessionId = formData.get("workoutSessionId");
  const targetSets = Number(formData.get("targetSets"));

  if (
    typeof exercisePrescriptionId !== "string" ||
    typeof workoutSessionId !== "string" ||
    !Number.isInteger(targetSets) ||
    targetSets < 1 ||
    targetSets > MAX_TARGET_SETS
  ) {
    return { status: "error", message: "No se pudo actualizar el objetivo del ejercicio." };
  }

  const updated = await updateExercisePrescriptionTargetSets(profile.id, exercisePrescriptionId, targetSets);
  if (!updated) {
    return { status: "error", message: "No se pudo actualizar el objetivo del ejercicio." };
  }

  revalidatePath(`/entrenar/${workoutSessionId}`);

  return { status: "updated", exercisePrescriptionId, targetSets };
}

export async function completeSessionAction(formData: FormData) {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    redirect("/perfil");
  }

  const workoutSessionId = formData.get("workoutSessionId");
  if (typeof workoutSessionId !== "string" || !workoutSessionId) {
    redirect("/entrenar");
  }

  const session = await getWorkoutSessionForProfile(workoutSessionId, profile.id);
  if (!session || (session.status !== "active" && session.status !== "completed")) redirect("/entrenar");

  const recapPath = `/entrenar/${encodeURIComponent(session.id)}`;
  if (session.status === "active") {
    let input;
    try {
      input = parseSessionCompletionFormData(formData);
    } catch {
      input = { notes: undefined, sessionRpe: undefined };
    }
    await completeWorkoutSession(session.id, {
      notes: input.notes ?? null,
      sessionRpe: input.sessionRpe ?? null,
    });
    revalidatePath(recapPath);
    revalidatePath("/entrenar");
    revalidatePath("/progreso");
  }
  redirect(recapPath);
}

export type ReopenSessionActionState = { status: "idle" } | { status: "error"; message: string };

/**
 * The way back from an accidental "Terminar entrenamiento". Without it the only
 * route onward is "Empezar de nuevo", which creates a second, empty session and
 * leaves the sets already logged stranded in the completed one — one workout
 * counted as two in every report.
 */
export async function reopenSessionAction(
  _previousState: ReopenSessionActionState,
  formData: FormData,
): Promise<ReopenSessionActionState> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { status: "error", message: "No se encontró tu perfil." };
  }

  const workoutSessionId = formData.get("workoutSessionId");
  if (typeof workoutSessionId !== "string" || !workoutSessionId) {
    return { status: "error", message: "Falta información de la sesión." };
  }

  const session = await getWorkoutSessionForProfile(workoutSessionId, profile.id);
  if (!session) {
    return { status: "error", message: "No se encontró la sesión que querés reabrir." };
  }

  if (session.status !== "completed") {
    return { status: "error", message: "Esta sesión no está completada." };
  }

  // Two active sessions for one template would make every later set land on
  // whichever row the lookup happens to return first. See
  // hasOtherActiveSessionForTemplate for why this refuses rather than merges.
  const hasOtherActive = await hasOtherActiveSessionForTemplate(
    profile.id,
    session.planSessionTemplateId,
    session.id,
  );
  if (hasOtherActive) {
    return {
      status: "error",
      message: "Ya empezaste esta sesión de nuevo. Termina o borra esa antes de reabrir ésta.",
    };
  }

  await reopenWorkoutSession(session.id);

  revalidatePath("/entrenar");
  revalidatePath("/progreso");
  revalidatePath(`/entrenar/${session.id}`);
  redirect(`/entrenar/${session.id}`);
}


export type SetLoadingModelActionState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string };

/**
 * The one-tap "¿lleva discos?" from inside a session.
 *
 * It exists here rather than only on a settings screen because the moment you
 * discover the app does not know how a machine loads is the moment you are
 * standing in front of it. Sending someone to /perfil mid-session to answer a
 * yes/no question is how a feature goes unused.
 *
 * A "no" is recorded as a real answer ("other"), not left null — otherwise the
 * question reappears every session and becomes noise. Same reasoning as
 * storing a real 0 for "no pain".
 */
export async function setExerciseLoadingModelAction(
  _previousState: SetLoadingModelActionState,
  formData: FormData,
): Promise<SetLoadingModelActionState> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { status: "error", message: "No se encontró tu perfil." };
  }

  const exerciseNameEs = formData.get("exerciseNameEs");
  const workoutSessionId = formData.get("workoutSessionId");
  const rawModel = formData.get("loadingModel");

  if (
    typeof exerciseNameEs !== "string" ||
    typeof workoutSessionId !== "string" ||
    typeof rawModel !== "string" ||
    (rawModel !== "clear_stack" && !(loadingModels as readonly string[]).includes(rawModel))
  ) {
    return { status: "error", message: "No se pudo guardar cómo carga este ejercicio." };
  }

  // Resolved against the session's own exercises, which is also this action's
  // ownership check — it had none, and wrote a row keyed on whatever name was
  // posted. The plan's name and its exerciseId are what get stored.
  const exercise = await findSessionExerciseByName(profile.id, workoutSessionId, exerciseNameEs);
  if (!exercise) {
    return { status: "error", message: "No se pudo guardar cómo carga este ejercicio." };
  }

  const stack = rawModel === "stack" ? parseStack(formData) : null;
  if (stack && !stack.success) {
    return { status: "error", message: "Revisa el salto de la torre. La pesa adicional debe ser menor que el salto." };
  }

  const gym = await getOrCreateDefaultGym(profile.id);
  const setup = stack || rawModel === "clear_stack"
    ? { stack: stack?.data ?? null }
    : { loadingModel: rawModel as LoadingModel };
  await saveExerciseSetup(profile.id, gym.id, exercise.exerciseNameEs, exercise.exerciseId, setup);
  revalidatePath(`/entrenar/${workoutSessionId}`);

  return { status: "saved" };
}


/** `saved` is distinct from `idle` on purpose: the editor closes itself on a
 *  confirmed write, and with one shared "idle" it could not tell a completed
 *  save from the state it started in. */
export type SetPlateBuildActionState =
  | { status: "idle" }
  | { status: "saved" }
  | { status: "error"; message: string };

/**
 * Record which discs are actually on the bar.
 *
 * The one fact in this feature. Everything else is arithmetic, and arithmetic
 * cannot recover which discs someone actually picked up — invariant 14 in
 * docs/architecture/data-model.md. So: ask, and believe the answer.
 *
 * Written to exercise_setup rather than set_log: a build is configuration
 * (which discs this athlete reaches for on this machine at this gym), it must
 * outlive the `.limit(1)` history window that ate the notes people were using
 * for this, and putting it on set_log would add an input to every set on the
 * hottest screen in the app.
 */
export async function setExercisePlateBuildAction(
  _previousState: SetPlateBuildActionState,
  formData: FormData,
): Promise<SetPlateBuildActionState> {
  const user = await requireCurrentUser();
  const profile = await getAthleteProfileForUser(user.id);

  if (!profile) {
    return { status: "error", message: "No se encontró tu perfil." };
  }

  const exerciseNameEs = formData.get("exerciseNameEs");
  const workoutSessionId = formData.get("workoutSessionId");
  const rawBuild = formData.get("plateBuild");

  if (typeof exerciseNameEs !== "string" || typeof workoutSessionId !== "string" || typeof rawBuild !== "string") {
    return { status: "error", message: "No se pudieron guardar los discos." };
  }

  // Same resolution as setExerciseLoadingModelAction, and for the same reason:
  // the name is the row's key, so it has to be a name from this athlete's own
  // session rather than a string off the wire.
  const exercise = await findSessionExerciseByName(profile.id, workoutSessionId, exerciseNameEs);
  if (!exercise) {
    return { status: "error", message: "No se pudieron guardar los discos." };
  }

  const gym = await getOrCreateDefaultGym(profile.id);
  const setups = await getExerciseSetupsForNames(profile.id, gym.id, [exercise.exerciseNameEs]);
  const setup = setups.get(normalizeExerciseName(exercise.exerciseNameEs));
  // Validated against THIS exercise's rack, not the raw string. A build is the
  // only input in this feature whose numbers do not come from the inventory,
  // so an unchecked one would let a disc that does not exist into every recipe
  // and prefilled weight downstream.
  const plateBuild = parsePlateBuild(rawBuild, resolvePlateInventory(gym, setup));

  if (plateBuild === null) {
    return { status: "error", message: "Esos discos no coinciden con los de tu gimnasio." };
  }

  await saveExerciseSetup(
    profile.id,
    gym.id,
    exercise.exerciseNameEs,
    exercise.exerciseId,
    {
      plateBuild,
      // Recording a build IS the answer to "¿lleva discos?" — nobody lists
      // plates for a pin stack. Saves the athlete a second question, and
      // matters because the panel is invisible until loadingModel is set.
      ...(setup?.loadingModel ? {} : { loadingModel: "plate_loaded" as LoadingModel }),
    },
  );

  revalidatePath(`/entrenar/${workoutSessionId}`);

  return { status: "saved" };
}
