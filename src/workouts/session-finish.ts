import { totalVolumeLoadKg } from "./improvement";
import type { SetLog, StrengthSetLog } from "./workout-repository";

export type FinishExerciseInput = {
  id: string;
  exerciseNameEs: string;
  prescriptionType: "strength" | "duration";
  isUnilateral: boolean;
  targetSets: number;
  loggedSets: SetLog[];
};

/**
 * Deliberately carries the raw counts rather than a formatted string. Spanish
 * copy lives in the view; this module answers "how far did this exercise get",
 * which is what a test can meaningfully pin.
 */
export type UnfinishedExercise = {
  id: string;
  exerciseNameEs: string;
  targetSets: number;
} & ({ isUnilateral: false; loggedCount: number } | { isUnilateral: true; leftCount: number; rightCount: number });

export type FinishSummary = {
  exerciseCount: number;
  completedCount: number;
  /** In plan order, so tapping one lands you where you'd expect in the runner. */
  unfinished: UnfinishedExercise[];
  loggedSetCount: number;
  totalVolumeLoadKg: number;
  elapsedMinutes: number | null;
};

type ExerciseTarget = Pick<FinishExerciseInput, "isUnilateral" | "targetSets" | "loggedSets">;

export function loggedSetCounts({ isUnilateral, loggedSets }: ExerciseTarget) {
  if (!isUnilateral) return { isUnilateral: false as const, loggedCount: loggedSets.length };
  return {
    isUnilateral: true as const,
    leftCount: loggedSets.filter(set => set.side === "left").length,
    rightCount: loggedSets.filter(set => set.side === "right").length,
  };
}

function exerciseProgress(exercise: ExerciseTarget) {
  const counts = loggedSetCounts(exercise);
  const target = exercise.targetSets;
  if (!counts.isUnilateral) return { done: Math.min(counts.loggedCount, target), total: target };
  return {
    done: Math.min(counts.leftCount, target) + Math.min(counts.rightCount, target),
    total: target * 2,
  };
}

export function nextUnfinishedIndex(exercises: ExerciseTarget[], current: number) {
  for (let offset = 1; offset < exercises.length; offset++) {
    const index = (current + offset) % exercises.length;
    if (!isExerciseComplete(exercises[index])) return index;
  }
  return null;
}

export function plannedSetProgress(exercises: ExerciseTarget[]) {
  let done = 0;
  let total = 0;
  for (const exercise of exercises) {
    const progress = exerciseProgress(exercise);
    done += progress.done;
    total += progress.total;
  }
  return { done, total };
}

// The runner, progress rail and finish screen must agree on completion.
export function isExerciseComplete(exercise: ExerciseTarget): boolean {
  const { done, total } = exerciseProgress(exercise);
  return done === total;
}

/**
 * What the finish screen states before you commit to ending the session.
 *
 * Deliberately NOT buildSessionRecap. That one needs two extra history
 * queries (getRecentExerciseInstancesByName, getPriorStrengthInstancesForNames)
 * to say how many exercises improved and whether anything was a record —
 * which are results, and belong to the completed summary that already renders
 * them. Pulling them forward would both duplicate the queries and spend the
 * ending's payoff before the ending. Every number here is a plain count or sum
 * of what is already loaded to run the session.
 *
 * `now` is a parameter rather than read inside, so the elapsed time is
 * testable and the function stays pure.
 */
export function buildFinishSummary(
  exercises: FinishExerciseInput[],
  startedAt: Date | null,
  now: Date,
): FinishSummary {
  const unfinished = exercises
    .filter((exercise) => !isExerciseComplete(exercise))
    .map((exercise): UnfinishedExercise => ({
      id: exercise.id,
      exerciseNameEs: exercise.exerciseNameEs,
      targetSets: exercise.targetSets,
      ...loggedSetCounts(exercise),
    }));

  // Sets missing weight or reps are skipped rather than read as zero. Mid
  // session this is reachable in a way the completed recap never is — a
  // duration set carries no weight at all — and counting it as 0kg would
  // quietly understate the volume rather than omit it.
  const strengthSets = exercises
    .filter((exercise) => exercise.prescriptionType === "strength")
    .flatMap((exercise) => exercise.loggedSets)
    .filter((set): set is StrengthSetLog => set.actualWeightKg !== null && set.actualReps !== null);

  return {
    exerciseCount: exercises.length,
    completedCount: exercises.filter((exercise) => isExerciseComplete(exercise)).length,
    unfinished,
    loggedSetCount: exercises.reduce((total, exercise) => total + exercise.loggedSets.length, 0),
    totalVolumeLoadKg: totalVolumeLoadKg(strengthSets),
    elapsedMinutes: startedAt ? Math.max(0, Math.round((now.getTime() - startedAt.getTime()) / 60000)) : null,
  };
}
