import { Check, ChevronRight, List, X } from "lucide-react";
import { useId, useRef, useState } from "react";

import { formatRestTime } from "@/lib/format";
import { isExerciseComplete, loggedSetCounts, plannedSetProgress } from "@/workouts/session-finish";
import type { ExerciseWithLoggedSets } from "@/workouts/workout-repository";

type NavigatorProps = {
  exercises: ExerciseWithLoggedSets[];
  exerciseIndex: number;
  draftIds: string[];
  restRemaining: number | null;
  disabled: boolean;
  onSelect: (index: number) => void;
};

function setCountLabel(exercise: ExerciseWithLoggedSets) {
  const counts = loggedSetCounts(exercise);
  const target = exercise.targetSets;
  return counts.isUnilateral
    ? `Izq. ${counts.leftCount}/${target} · Der. ${counts.rightCount}/${target}`
    : `${counts.loggedCount}/${target} series`;
}

export function ExerciseNavigator({ exercises, exerciseIndex, draftIds, restRemaining, disabled, onSelect }: NavigatorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [pendingOnly, setPendingOnly] = useState(false);
  const { done, total } = plannedSetProgress(exercises);
  const pending = exercises.filter(exercise => !isExerciseComplete(exercise)).length;
  const current = exercises[exerciseIndex];
  const resting = restRemaining !== null && restRemaining > 0;
  const restLabel = resting ? `Descanso ${formatRestTime(restRemaining)}` : "Descanso cumplido";

  function openList() {
    setPendingOnly(false);
    setOpen(true);
    dialog.current?.showModal();
  }

  function select(index: number) {
    dialog.current?.close();
    onSelect(index);
  }

  return (
    <>
      <div className="sticky top-0 z-10 -mx-5 mt-5 grid gap-1 bg-zinc-950/95 px-5 py-2 text-xs font-semibold text-zinc-400 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-zinc-100">
            <span className="text-zinc-400">{exerciseIndex + 1}/{exercises.length}</span> · {current.exerciseNameEs}
          </p>
          {restRemaining !== null && <span role="timer" className="shrink-0 tabular-nums text-emerald-300">{restLabel}</span>}
        </div>
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={`Ver lista de ejercicios, ${pending} ${pending === 1 ? "pendiente" : "pendientes"}`}
            disabled={disabled}
            className="flex items-center gap-1 text-emerald-300 after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 disabled:opacity-50"
            onClick={openList}
          >
            <List size={16} aria-hidden /> Lista
          </button>
          <span aria-hidden className="flex min-w-0 flex-1 gap-0.5 overflow-hidden rounded-full">
            {exercises.map((exercise, index) => (
              <span key={exercise.id} className={`h-1.5 flex-1 rounded-full ${index === exerciseIndex
                ? "bg-emerald-300"
                : isExerciseComplete(exercise) ? "bg-emerald-300/50" : "bg-zinc-700"}`} />
            ))}
          </span>
          <span className="shrink-0 tabular-nums">{done}/{total} series del plan</span>
        </div>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="fixed inset-x-0 top-auto bottom-0 mx-auto w-full max-w-md rounded-t-3xl bg-zinc-950 text-zinc-100 backdrop:bg-black/70"
      >
        <div className="flex max-h-[85dvh] flex-col pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between px-5 pt-4">
            <h2 id={titleId} className="text-xl font-semibold">Ejercicios de hoy</h2>
            <button type="button" aria-label="Cerrar lista" className="grid size-11 place-items-center rounded-full bg-zinc-800"
              onClick={() => dialog.current?.close()}>
              <X size={20} aria-hidden />
            </button>
          </div>
          <div className="mx-5 my-3 grid grid-cols-2 gap-1 rounded-2xl bg-zinc-900 p-1 text-xs font-semibold">
            {[false, true].map(filter => (
              <button key={String(filter)} type="button" aria-pressed={pendingOnly === filter}
                className="min-h-11 rounded-xl text-zinc-300 aria-pressed:bg-zinc-700 aria-pressed:text-white"
                onClick={() => setPendingOnly(filter)}>
                {filter ? `Pendientes (${pending})` : `Todos (${exercises.length})`}
              </button>
            ))}
          </div>
          <ol key={String(pendingOnly)} className="min-h-0 overflow-y-auto overscroll-contain px-5">
            {open && exercises.map((exercise, index) => {
              const complete = isExerciseComplete(exercise);
              if (pendingOnly && complete) return null;
              const selected = index === exerciseIndex;
              return (
                <li key={exercise.id} className="border-b border-zinc-800 last:border-0">
                  <button type="button" aria-current={selected ? "step" : undefined}
                    onClick={() => select(index)}
                    className="flex min-h-16 w-full items-center gap-3 rounded-xl px-2 py-3 text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-300 aria-[current=step]:bg-emerald-300/10">
                    <span className="w-5 shrink-0 text-center text-xs tabular-nums text-zinc-400">{index + 1}</span>{" "}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold wrap-anywhere">{exercise.exerciseNameEs}</span>{" "}
                      <span className="flex flex-wrap gap-x-2 text-xs text-zinc-400">
                        <span>{setCountLabel(exercise)}</span>{" "}
                        {selected && <span className="text-emerald-300">Actual</span>}{" "}
                        {draftIds.includes(exercise.id) && <span className="text-zinc-100">Borrador</span>}{" "}
                        {exercise.painSensitive && <span className="text-amber-200">Vigilar dolor</span>}
                      </span>
                    </span>
                    {complete ? (
                      <span className="text-emerald-300"><Check size={20} aria-hidden /><span className="sr-only"> Completo</span></span>
                    ) : <ChevronRight className="text-zinc-500" size={18} aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ol>
          {pendingOnly && pending === 0 && <p className="p-5 text-center text-sm">Completaste todos los ejercicios.</p>}
          {resting && <p className="px-5 pt-3 text-xs text-zinc-300">
            {restLabel} · Cambiar de ejercicio termina el descanso.
          </p>}
        </div>
      </dialog>
    </>
  );
}
