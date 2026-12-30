"use client";

import { useEffect, useState } from "react";
import { z } from "zod";

import type { ExerciseWithLoggedSets, WorkoutSession } from "@/workouts/workout-repository";

const numericInput = z.union([z.number(), z.literal("")]);
const draftSchema = z.object({
  anchor: z.string(),
  requestId: z.uuidv4().optional(),
  weight: numericInput.optional(),
  reps: numericInput.optional(),
  rir: z.number().int().min(0).max(4).optional(),
  side: z.enum(["left", "right"]).optional(),
  notes: z.string().optional(),
  duration: z.object({ value: numericInput, unit: z.enum(["minutes", "seconds"]) }).optional(),
});

const snapshotSchema = z.object({
  current: z.string().optional(),
  drafts: z.record(z.string(), draftSchema),
});

type Snapshot = z.infer<typeof snapshotSchema>;
export type SetDraft = z.infer<typeof draftSchema>;
export type EditDraft = (changes: Partial<Omit<SetDraft, "anchor">>) => void;

function setAnchor(exercise: ExerciseWithLoggedSets) {
  return JSON.stringify([
    exercise.prescriptionType, exercise.isUnilateral, exercise.targetSets,
    exercise.loggedSets.map(set => [set.id, set.side]),
  ]);
}

function activeDrafts(snapshot: Snapshot, exercises: ExerciseWithLoggedSets[]) {
  const drafts: Snapshot["drafts"] = {};
  for (const exercise of exercises) {
    const draft = snapshot.drafts[exercise.id];
    if (draft?.anchor === setAnchor(exercise)) drafts[exercise.id] = draft;
  }
  return drafts;
}

function readSnapshot(key: string): Snapshot {
  try {
    return snapshotSchema.parse(JSON.parse(sessionStorage.getItem(key) ?? "{}"));
  } catch {
    return { drafts: {} };
  }
}

function writeSnapshot(key: string, snapshot: Snapshot | null) {
  try {
    if (snapshot) sessionStorage.setItem(key, JSON.stringify(snapshot));
    else sessionStorage.removeItem(key);
  } catch {
    // Safari may deny storage. Logging still works in memory.
  }
}

export function ClearCompletedSession({ sessionId }: { sessionId: string }) {
  useEffect(() => {
    writeSnapshot(`reserva:drafts:${sessionId}`, null);
    writeSnapshot(`reserva:rest:${sessionId}`, null);
  }, [sessionId]);
  return null;
}

export function useSetDrafts(
  session: WorkoutSession,
  exercises: ExerciseWithLoggedSets[],
  exerciseIndex: number,
  initialExerciseId: string | null,
  setExerciseIndex: (index: number) => void,
) {
  const key = `reserva:drafts:${session.id}`;
  const active = session.status === "active";
  const exercise = exercises[exerciseIndex];
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const draft = exercise ? snapshot?.drafts[exercise.id] : undefined;
  const [previousExercises, setPreviousExercises] = useState(exercises);
  if (exercises !== previousExercises) {
    setPreviousExercises(exercises);
    if (snapshot) setSnapshot({ drafts: activeDrafts(snapshot, exercises) });
  }

  useEffect(() => {
    function restore() {
      const saved = readSnapshot(key);
      const index = exercises.findIndex(item => item.id === saved.current);
      if (!initialExerciseId && index >= 0) setExerciseIndex(index);
      setSnapshot({ drafts: activeDrafts(saved, exercises) });
    }
    if (!active) writeSnapshot(key, null);
    else if (!snapshot) restore();
    else writeSnapshot(key, { current: exercise?.id, drafts: snapshot.drafts });
  }, [active, key, exercises, exercise, snapshot, initialExerciseId, setExerciseIndex]);

  const edit: EditDraft = changes => {
    const anchor = setAnchor(exercise);
    setSnapshot(previous => {
      const current = previous?.drafts[exercise.id];
      const fields = current?.anchor === anchor ? current : { anchor };
      return { drafts: { ...previous?.drafts, [exercise.id]: { ...fields, ...changes } } };
    });
  };

  function clear(exerciseId: string, requestId: string | undefined) {
    setSnapshot(previous => {
      if (!previous || previous.drafts[exerciseId]?.requestId !== requestId) return previous;
      const drafts = { ...previous.drafts };
      delete drafts[exerciseId];
      return { drafts };
    });
  }

  return { draft, edit, clear, draftIds: Object.keys(snapshot?.drafts ?? {}) };
}
