import {
  bestEstimated1Rm,
  computeExerciseImprovement,
  totalVolumeLoadKg,
  type ExerciseImprovement,
  type ImprovementSignal,
} from "./improvement";
import { isStrengthSetLog, toStrengthSetLog, type SetLog } from "./set-log-view";

export type SessionRecapExercise = {
  exerciseNameEs: string;
  isUnilateral?: boolean;
  prescriptionType: "strength" | "duration";
  loggedSets: SetLog[];
};

export type SessionRecapSession = {
  startedAt: Date | null;
  completedAt: Date | null;
};

export type PersonalRecordKind = "volume_load" | "estimated_1rm";

export type PersonalRecord = {
  exerciseNameEs: string;
  kind: PersonalRecordKind;
  valueKg: number;
};

export type SessionHighlight = {
  exerciseNameEs: string;
  signal: ImprovementSignal;
  previous: number;
  current: number;
};

export type SessionRecap = {
  highlights: SessionHighlight[];
  durationMinutes: number | null;
  completedSetCount: number;
  totalVolumeLoadKg: number;
  /** Exercises in this session with a prior completed instance to compare
   *  against — the honest denominator. An exercise trained for the first
   *  time has nothing to be "improved" relative to, so it's excluded rather
   *  than silently counted as not-improved. */
  comparableCount: number;
  improvedCount: number;
  personalRecords: PersonalRecord[];
};

/**
 * Whether this session beat every prior completed instance of each exercise
 * — not just the last one, the way the improvement signals above do. An
 * exercise with no prior instance at all is excluded rather than counted as
 * a record: there's nothing yet to have beaten.
 *
 * Two independent checks per exercise, not mutually exclusive — a session
 * can set a volume record, a 1RM record, both, or neither. Duration-type
 * exercises have no weight/reps and are skipped.
 */
export function findPersonalRecords(
  exercises: SessionRecapExercise[],
  priorInstancesByName: ReadonlyMap<string, SetLog[][]>,
): PersonalRecord[] {
  const records: PersonalRecord[] = [];

  for (const exercise of exercises) {
    if (exercise.prescriptionType !== "strength" || exercise.loggedSets.length === 0) {
      continue;
    }
    const priorInstances = priorInstancesByName.get(exercise.exerciseNameEs);
    if (!priorInstances || priorInstances.length === 0) {
      continue;
    }

    if (
      !exercise.loggedSets.every(isStrengthSetLog) ||
      !priorInstances.every((sets) => sets.every(isStrengthSetLog))
    ) {
      continue;
    }

    const currentSets = exercise.loggedSets.map(toStrengthSetLog);
    const currentVolumeLoadKg = totalVolumeLoadKg(currentSets);
    const currentBest1Rm = bestEstimated1Rm(currentSets);

    const priorBestVolumeLoadKg = Math.max(
      ...priorInstances.map((sets) => totalVolumeLoadKg(sets.map(toStrengthSetLog))),
    );
    const priorBest1RmKg = Math.max(
      0,
      ...priorInstances.map((sets) => bestEstimated1Rm(sets.map(toStrengthSetLog))?.oneRmKg ?? 0),
    );

    if (currentVolumeLoadKg > priorBestVolumeLoadKg) {
      records.push({ exerciseNameEs: exercise.exerciseNameEs, kind: "volume_load", valueKg: currentVolumeLoadKg });
    }
    if (currentBest1Rm && currentBest1Rm.oneRmKg > priorBest1RmKg) {
      records.push({ exerciseNameEs: exercise.exerciseNameEs, kind: "estimated_1rm", valueKg: currentBest1Rm.oneRmKg });
    }
  }

  return records;
}

function selectHighlight(exerciseNameEs: string, result: ExerciseImprovement): SessionHighlight | null {
  const metrics: Record<ImprovementSignal, [number | null, number | null]> = {
    pain: [result.previousMaxPain, result.latestMaxPain],
    reps_at_load: [result.previousAvgReps, result.latestAvgReps],
    load_at_reps: [result.previousAvgWeightKg, result.latestAvgWeightKg],
    asymmetry_performance: [result.previousAsymmetryGapKg, result.latestAsymmetryGapKg],
    estimated_1rm: [result.previousEstimated1RmKg, result.latestEstimated1RmKg],
    volume_load: [result.previousVolumeLoadKg, result.latestVolumeLoadKg],
  };
  for (const signal of Object.keys(metrics) as ImprovementSignal[]) {
    const [previous, current] = metrics[signal];
    if (result.signals.includes(signal) && previous !== null && current !== null) {
      return { exerciseNameEs, signal, previous, current };
    }
  }
  return null;
}

function compareWithPrevious(
  exercises: SessionRecapExercise[],
  history: ReadonlyMap<string, SetLog[][]>,
) {
  let comparableCount = 0;
  const highlights: SessionHighlight[] = [];
  for (const exercise of exercises) {
    const previous = history.get(exercise.exerciseNameEs)?.[0];
    const current = exercise.loggedSets;
    if (exercise.prescriptionType !== "strength" || !current.length || !previous?.length) continue;
    if (!current.every(isStrengthSetLog) || !previous.every(isStrengthSetLog)) continue;
    comparableCount++;
    const result = computeExerciseImprovement(current, previous, exercise.isUnilateral ?? false);
    const highlight = selectHighlight(exercise.exerciseNameEs, result);
    if (highlight) highlights.push(highlight);
  }
  return { comparableCount, highlights };
}

export function buildSessionRecap(
  exercises: SessionRecapExercise[],
  session: SessionRecapSession,
  priorInstancesByName: ReadonlyMap<string, SetLog[][]> = new Map(),
): SessionRecap {
  const { comparableCount, highlights } = compareWithPrevious(exercises, priorInstancesByName);
  const strengthSets = exercises
    .filter((exercise) => exercise.prescriptionType === "strength" && exercise.loggedSets.every(isStrengthSetLog))
    .flatMap((exercise) => exercise.loggedSets.map(toStrengthSetLog));

  return {
    durationMinutes:
      session.startedAt && session.completedAt
        ? Math.round((session.completedAt.getTime() - session.startedAt.getTime()) / 60000)
        : null,
    completedSetCount: exercises.reduce((total, exercise) => total + exercise.loggedSets.length, 0),
    totalVolumeLoadKg: totalVolumeLoadKg(strengthSets),
    comparableCount,
    highlights,
    improvedCount: highlights.length,
    personalRecords: findPersonalRecords(exercises, priorInstancesByName),
  };
}
