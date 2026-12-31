import { describe, expect, it } from "vitest";
import { stepStack, type PinStack } from "@/training/pin-stack";
import { parseStack, readStack, savedStack, stackColumns } from "@/training/pin-stack-schema";
import { resolveLoadTarget } from "./load-target";

const stack: PinStack = { increment: { value: 5, unit: "kg" }, addOn: null };
const machine = { loadMechanism: "machine", isCompound: true, stack } as const;
const increase = { action: "increase", riskFlag: "none", reasonEs: "Sube" } as const;

describe("pin stack targets", () => {
  it("never rounds an increase up to the next pin", () => {
    expect(resolveLoadTarget("50.00", increase, machine)).toMatchObject({ weightKg: "50.00", repsFirst: true });
    expect(resolveLoadTarget("100.00", increase, machine)?.weightKg).toBe("105.00");
    expect(resolveLoadTarget("50.00", increase, { ...machine, stack: null })?.weightKg).toBe("52.50");
  });

  it("uses a single add-on and respects holds and isolation work", () => {
    const setup = { ...machine, stack: { ...stack, addOn: { value: 2.5, unit: "kg" as const } } };
    expect(resolveLoadTarget("50.00", increase, setup)?.weightKg).toBe("52.50");
    expect(resolveLoadTarget("52.50", increase, setup)?.weightKg).toBe("55.00");
    expect(resolveLoadTarget("50.00", { ...increase, action: "hold", riskFlag: "load" }, setup)?.weightKg).toBe("50.00");
    expect(resolveLoadTarget("50.00", increase, { ...setup, isCompound: false })?.repsFirst).toBe(true);
    expect(resolveLoadTarget("51.00", increase, setup)?.weightKg).toBeNull();
  });

  it("reduces to a lower pin and leaves the field empty for stops or no lower pin", () => {
    const reduce = { ...increase, action: "reduce_or_modify" as const };
    expect(resolveLoadTarget("50.00", reduce, machine)?.weightKg).toBe("45.00");
    expect(resolveLoadTarget("5.00", reduce, machine)?.weightKg).toBeNull();
    expect(resolveLoadTarget("50.00", { ...reduce, stop: true }, machine)?.weightKg).toBeNull();
  });

  it("rounds the total once when stepping in pounds", () => {
    const pounds: PinStack = { increment: { value: 10, unit: "lb" }, addOn: { value: 5, unit: "lb" } };
    expect(stepStack(pounds, 45.36, 1)?.kg).toBe(47.63);
    expect(stepStack(pounds, 47.63, -1)?.kg).toBe(45.36);
    expect(stepStack(stack, 5, -1)).toBeUndefined();
    expect(stepStack(stack, "", 1)?.kg).toBe(5);
  });

  it.each(["other", "plate_loaded"] as const)("keeps saved pins inactive for %s", loadingModel => {
    const setup = { ...stackColumns(stack), loadingModel };
    expect(readStack(setup)).toBeNull();
    expect(savedStack(setup)).toEqual(stack);
  });

  it("validates units and add-ons and clears all stack fields", () => {
    const form = new FormData();
    form.set("incrementValue", "5");
    form.set("incrementUnit", "kg");
    form.set("addOnUnit", "kg");
    form.set("addOnValue", "5");
    expect(parseStack(form).success).toBe(false);
    form.set("addOnValue", "2,5");
    const parsed = parseStack(form);
    expect(parsed.data?.addOn?.value).toBe(2.5);
    expect(readStack(stackColumns(parsed.data!))).toEqual(parsed.data);
    expect(Object.values(stackColumns(null)).every(value => value === null)).toBe(true);
    form.set("incrementUnit", "oz");
    expect(parseStack(form).success).toBe(false);
  });
});
