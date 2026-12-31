import { stackLoadAt, stackLoadAtMost, type PinStack } from "@/training/pin-stack";
import type { ProgressionSuggestion } from "@/training/progression";
import { roundKg } from "@/training/units";
import { increaseBandFor, isRepsFirstIncrease, REDUCE_RATIO, suggestNextWeightKg, type LoadMechanism } from "./progression-view";

type Equipment = {
  loadMechanism: LoadMechanism | null;
  isCompound: boolean | null;
  stack?: PinStack | null;
};

type LoadTarget = {
  weightKg: string | null;
  repsFirst: boolean;
  reason: string;
};

export function resolveLoadTarget(
  lastWeight: string | null | undefined,
  suggestion: ProgressionSuggestion | null,
  { loadMechanism, isCompound, stack }: Equipment,
): LoadTarget | null {
  if (!suggestion || !lastWeight) return null;
  const { action, reasonEs } = suggestion;
  const repsFirst = isRepsFirstIncrease(action, loadMechanism, isCompound);
  const reason = repsFirst ? "Mantén el peso y suma una repetición antes de subir la carga." : reasonEs;
  if (!stack) {
    return { weightKg: suggestNextWeightKg(lastWeight, action, loadMechanism, isCompound), repsFirst, reason };
  }

  const previous = Number(lastWeight);
  if (suggestion.stop) return { weightKg: null, repsFirst: false, reason };
  if (action === "reduce_or_modify") {
    const lower = stackLoadAtMost(stack, roundKg(previous * (1 - REDUCE_RATIO)));
    return { weightKg: lower?.kg.toFixed(2) ?? null, repsFirst: false, reason };
  }
  if (!stackLoadAt(stack, previous)) {
    return { weightKg: null, repsFirst: false, reason: (action === "hold" ? reasonEs + " " : "") + "El peso anterior no coincide con la torre. Revisa el pin." };
  }
  if (action === "hold" || repsFirst) return { weightKg: lastWeight, repsFirst, reason };

  const ceiling = roundKg(previous * (1 + increaseBandFor(loadMechanism, isCompound).low));
  const next = stackLoadAtMost(stack, ceiling);
  if (next && next.kg > previous) return { weightKg: next.kg.toFixed(2), repsFirst: false, reason };
  return {
    weightKg: lastWeight,
    repsFirst: true,
    reason: "El siguiente salto de la torre supera la subida prevista. Mantén el peso y añade una repetición.",
  };
}
