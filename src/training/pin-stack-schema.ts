import { z } from "zod";

import type { ExerciseSetup } from "@/db/schema";
import { validStack, type PinStack } from "./pin-stack";
import { weightUnits } from "./units";

const label = z.object({
  value: z.string().trim().regex(/^\d{1,4}([.,]\d{1,2})?$/).transform(value => Number(value.replace(",", "."))),
  unit: z.enum(weightUnits),
});

const stackSchema = z.object({ increment: label, addOn: label.nullable() }).refine(validStack);

export function parseStack(form: FormData) {
  const extra = form.get("addOnValue");
  return stackSchema.safeParse({
    increment: { value: form.get("incrementValue"), unit: form.get("incrementUnit") },
    addOn: extra === null || extra === "" ? null : { value: extra, unit: form.get("addOnUnit") },
  });
}

type StoredStack = Pick<ExerciseSetup, "loadingModel" | "incrementValue" | "incrementUnit" | "addOnValue" | "addOnUnit">;

export function readStack(setup?: StoredStack | null): PinStack | null {
  return setup?.loadingModel === "stack" ? savedStack(setup) : null;
}

export function savedStack(setup?: StoredStack | null): PinStack | null {
  if (!setup) return null;
  const parsed = stackSchema.safeParse({
    increment: { value: setup.incrementValue, unit: setup.incrementUnit },
    addOn: setup.addOnValue == null ? null : { value: setup.addOnValue, unit: setup.addOnUnit },
  });
  return parsed.success ? parsed.data : null;
}

export function stackColumns(stack: PinStack | null): StoredStack {
  return {
    loadingModel: stack ? "stack" : null,
    incrementValue: stack?.increment.value.toFixed(2) ?? null,
    incrementUnit: stack?.increment.unit ?? null,
    addOnValue: stack?.addOn?.value.toFixed(2) ?? null,
    addOnUnit: stack?.addOn?.unit ?? null,
  };
}
