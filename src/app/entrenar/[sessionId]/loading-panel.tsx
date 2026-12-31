import { useActionState, useId, useState } from "react";
import type { ExerciseWithLoggedSets } from "@/workouts/workout-repository";
import { formatKg } from "@/lib/format";
import { formatPlateCounts } from "@/training/plate-math";
import { PlateBuildSection } from "./plate-panel";
import { formatWeight, type PlateDenomination } from "@/training/units";
import type { SetLoadingModelActionState } from "../actions";
import type { SetLoadingModelAction, SetPlateBuildAction } from "./plate-actions";

function StackField({ name, label, value }: {
  name: "increment" | "addOn";
  label: string;
  value?: PlateDenomination | null;
}) {
  const id = useId();
  const [amount, setAmount] = useState(value?.value.toString() ?? "");
  const [unit, setUnit] = useState<string>(value?.unit ?? "kg");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-x-2 gap-y-1">
      <label className="col-span-2 text-xs text-zinc-300" htmlFor={id}>{label}</label>
      <input id={id} name={`${name}Value`} type="number" inputMode="decimal" required={name === "increment"}
        min="0.01" step="0.01" max="9999.99" placeholder={name === "increment" ? "5" : "2.5"}
        value={amount} onChange={event => setAmount(event.target.value)} className="input min-w-0" />
      <select name={`${name}Unit`} aria-label={`Unidad · ${label}`} className="input" value={unit} onChange={event => setUnit(event.target.value)}>
        <option value="kg">kg</option>
        <option value="lb">lb</option>
      </select>
    </div>
  );
}

type SetupActions = {
  sessionId: string;
  action: SetLoadingModelAction;
  plateAction: SetPlateBuildAction;
};

const modes = { stack: "Torre con pin", plate_loaded: "Discos", other: "Peso manual" };
type Mode = keyof typeof modes;

function supportsStack(exercise: ExerciseWithLoggedSets) {
  return exercise.loadingModel === "stack" || exercise.loadMechanism === "machine" || exercise.loadMechanism === null;
}

function supportsLoadingSetup(exercise: ExerciseWithLoggedSets) {
  if (exercise.prescriptionType !== "strength") return false;
  const model = exercise.loadingModel;
  if (model && !(model in modes)) return false;
  return supportsStack(exercise) || model === "plate_loaded" || exercise.hasPlateInventory;
}

export function LoadingPanels({ exercises, currentId, ...actions }: SetupActions & {
  exercises: ExerciseWithLoggedSets[];
  currentId: string;
}) {
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  return exercises.filter(exercise =>
    (exercise.id === currentId || opened.has(exercise.id)) && supportsLoadingSetup(exercise)
  ).map(exercise => (
    <div key={exercise.id} hidden={exercise.id !== currentId}>
      <LoadingPanel {...actions} exercise={exercise}
        onOpen={() => setOpened(previous => previous.has(exercise.id) ? previous : new Set(previous).add(exercise.id))} />
    </div>
  ));
}

function LoadingPanel({ exercise, sessionId, action, plateAction, onOpen }: SetupActions & {
  exercise: ExerciseWithLoggedSets;
  onOpen: () => void;
}) {
  const { stack, inactiveStack, loadAssist, exerciseNameEs, loadingModel } = exercise;
  const saved = loadAssist?.savedBuild;
  const defaults = stack ?? inactiveStack;
  const active: Mode = loadingModel === "stack" || loadingModel === "plate_loaded" ? loadingModel : "other";
  const [selected, select] = useState<Mode>(active);
  const [edited, setEdited] = useState(false);
  const [feedbackFor, setFeedbackFor] = useState<Mode | null>(null);
  const [state, submit, pending] = useActionState(async (previous: SetLoadingModelActionState, form: FormData) => {
    const result = await action(previous, form);
    setFeedbackFor(selected);
    if (result.status === "saved" && selected === "stack") setEdited(false);
    return result;
  }, { status: "idle" });
  const switching = selected !== active;
  const needsInventory = selected === "plate_loaded" && !exercise.hasPlateInventory && !loadAssist;
  const showStack = selected === "stack";

  return (
    <details className="rounded-2xl bg-zinc-900 px-4 ring-1 ring-zinc-800 open:pb-4">
      <summary onClick={onOpen} className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-2 text-xs font-semibold text-sky-300">
        <span>Configuración de carga</span>
        <span className="text-zinc-200">{modes[active]}</span>
        {stack && <span className="text-zinc-300">
          {formatWeight(stack.increment.value, stack.increment.unit)} por salto
          {stack.addOn && ` · +${formatWeight(stack.addOn.value, stack.addOn.unit)}`}
        </span>}
        {saved && (
          <span className={loadAssist.savedBuildIsStale ? "text-amber-200" : "text-zinc-200"}>
            {formatPlateCounts(saved.perSide)} por lado · {formatKg(String(saved.totalKg), 1)}
          </span>
        )}
        {(switching || (showStack && edited)) && <span className="text-amber-200">Sin guardar</span>}
      </summary>
      <div role="group" aria-label="Tipo de carga" className="mb-3 flex gap-1 rounded-xl bg-zinc-950 p-1">
        {(Object.keys(modes) as Mode[]).filter(mode => mode !== "stack" || supportsStack(exercise)).map(mode => (
          <button key={mode} type="button" disabled={pending} aria-pressed={selected === mode}
            onClick={() => { select(mode); setFeedbackFor(null); }}
            className="min-h-12 flex-1 rounded-lg px-1 text-xs font-semibold text-zinc-300 aria-pressed:bg-sky-200 aria-pressed:text-zinc-950">
            {modes[mode]}
          </button>
        ))}
      </div>
      <form action={submit} className="grid gap-3">
        <input type="hidden" name="workoutSessionId" value={sessionId} />
        <input type="hidden" name="exerciseNameEs" value={exerciseNameEs} />
        <input type="hidden" name="loadingModel" value={selected} />
        <fieldset key={JSON.stringify(defaults)} hidden={!showStack} disabled={!showStack || pending}
          onChange={() => { setEdited(true); setFeedbackFor(null); }} className="min-w-0">
          <div className="grid gap-3">
            <p className="text-xs text-zinc-400">Para saltos iguales, por ejemplo 5, 10, 15 kg. Usa las unidades de la máquina. El registro sigue en kg.</p>
            <StackField name="increment" label="Salto entre posiciones" value={defaults?.increment} />
            <StackField name="addOn" label="Pesa adicional (opcional)" value={defaults?.addOn} />
          </div>
        </fieldset>
        {selected === "other" && <p className="text-xs text-zinc-300">Escribe el peso en kg sin usar la torre ni calcular discos.</p>}
        {needsInventory && <a className="py-3 text-sm text-sky-300 underline" href="/perfil/gimnasio">Configurar discos disponibles en mi gimnasio</a>}
        {switching && !needsInventory && <p className="text-xs text-zinc-300">Al cambiar se conservan los ajustes guardados de los otros modos.</p>}
        {(switching || showStack) && !needsInventory && (
          <button disabled={pending} type="submit" className="min-h-12 rounded-xl bg-emerald-300 px-2 text-sm font-semibold text-zinc-950">
            {pending ? "Guardando…" : showStack ? "Guardar torre" : selected === "other" ? "Usar peso manual" : "Usar discos"}
          </button>
        )}
        {state.status === "error" && feedbackFor === selected && <p role="alert" className="text-xs text-amber-200">{state.message}</p>}
        {state.status === "saved" && feedbackFor === selected && !switching && <p className="text-xs text-emerald-300">Configuración guardada.</p>}
      </form>
      {loadAssist && (
        <div hidden={selected !== "plate_loaded"}>
          <PlateBuildSection assist={loadAssist} exerciseNameEs={exerciseNameEs} sessionId={sessionId} setPlateBuildAction={plateAction} />
        </div>
      )}
    </details>
  );
}
