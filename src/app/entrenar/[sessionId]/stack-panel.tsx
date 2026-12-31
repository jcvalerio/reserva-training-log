import { useActionState, useState } from "react";
import type { PinStack } from "@/training/pin-stack";
import { formatWeight, type PlateDenomination } from "@/training/units";
import type { SetLoadingModelActionState } from "../actions";
import type { SetLoadingModelAction } from "./plate-actions";

function StackField({ name, label, value }: {
  name: "increment" | "addOn";
  label: string;
  value?: PlateDenomination | null;
}) {
  const [amount, setAmount] = useState(value?.value.toString() ?? "");
  const [unit, setUnit] = useState<string>(value?.unit ?? "kg");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-x-2 gap-y-1">
      <label className="col-span-2 text-xs text-zinc-300" htmlFor={name}>{label}</label>
      <input id={name} name={`${name}Value`} type="number" inputMode="decimal" required={name === "increment"}
        min="0.01" step="0.01" max="9999.99" placeholder={name === "increment" ? "5" : "2.5"}
        value={amount} onChange={event => setAmount(event.target.value)} className="input min-w-0" />
      <select name={`${name}Unit`} aria-label={`Unidad · ${label}`} className="input" value={unit} onChange={event => setUnit(event.target.value)}>
        <option value="kg">kg</option>
        <option value="lb">lb</option>
      </select>
    </div>
  );
}

export function StackPanel({ stack, exerciseName, sessionId, action }: {
  stack?: PinStack | null;
  exerciseName: string;
  sessionId: string;
  action: SetLoadingModelAction;
}) {
  const [state, submit, pending] = useActionState(action, { status: "idle" } as SetLoadingModelActionState);
  const [changed, setChanged] = useState(false);
  return (
    <details className="rounded-2xl bg-zinc-900 px-4 ring-1 ring-zinc-800 open:pb-4">
      <summary className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-2 text-xs font-semibold text-sky-300">
        {stack ? "Torre con pin" : "Configurar torre con pin"}
        {stack && (
          <span className="text-zinc-200">
            {formatWeight(stack.increment.value, stack.increment.unit)} por salto
            {stack.addOn && ` · +${formatWeight(stack.addOn.value, stack.addOn.unit)}`}
          </span>
        )}
      </summary>
      <form action={submit} onChange={() => setChanged(true)} onSubmit={() => setChanged(false)} key={JSON.stringify(stack)} className="grid gap-3">
        <input type="hidden" name="workoutSessionId" value={sessionId} />
        <input type="hidden" name="exerciseNameEs" value={exerciseName} />
        <p className="text-xs text-zinc-400">
          Solo para torres con saltos iguales, por ejemplo 5, 10, 15 kg. Usa las unidades impresas en la máquina.
          El registro sigue en kg.
        </p>
        <StackField name="increment" label="Salto entre posiciones" value={stack?.increment} />
        <StackField name="addOn" label="Pesa adicional (opcional)" value={stack?.addOn} />
        {!changed && state.status === "error" && <p role="alert" className="text-xs text-amber-200">{state.message}</p>}
        {!changed && state.status === "saved" && <p role="status" className="text-xs text-emerald-300">Configuración guardada.</p>}
        <div className="flex gap-2">
          <button name="loadingModel" value="stack" disabled={pending} type="submit"
            className="min-h-12 flex-1 rounded-xl bg-emerald-300 px-2 text-sm font-semibold text-zinc-950">
            {pending ? "Guardando…" : "Guardar torre"}
          </button>
          {stack && <button name="loadingModel" value="clear_stack" disabled={pending} type="submit" formNoValidate
            className="min-h-12 rounded-xl px-3 text-xs font-semibold text-zinc-300">Quitar torre</button>}
        </div>
      </form>
    </details>
  );
}
