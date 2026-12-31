import { formatWeight, roundKg, toKg, type PlateDenomination } from "./units";

export type PinStack = {
  increment: PlateDenomination;
  addOn: PlateDenomination | null;
};

export type StackLoad = { kg: number; pin: number; withAddOn: boolean };

export function stackLabel(stack: PinStack, load: StackLoad): string {
  const pin = formatWeight(load.pin, stack.increment.unit);
  return load.withAddOn && stack.addOn
    ? `${pin} + ${formatWeight(stack.addOn.value, stack.addOn.unit)}`
    : pin;
}

export function validStack(stack: PinStack): boolean {
  const step = toKg(stack.increment.value, stack.increment.unit);
  const extra = stack.addOn ? toKg(stack.addOn.value, stack.addOn.unit) : null;
  return step >= 0.5 && step <= 999 && (extra === null || (extra >= 0.01 && step - extra >= 0.01));
}

function nearbyLoads(stack: PinStack, kg: number): StackLoad[] {
  const step = toKg(stack.increment.value, stack.increment.unit);
  const extras = stack.addOn ? [0, toKg(stack.addOn.value, stack.addOn.unit)] : [0];
  const loads: StackLoad[] = [];
  for (const extra of extras) {
    const closest = Math.max(1, Math.round((kg - extra) / step));
    for (const count of [closest - 1, closest, closest + 1]) {
      const mass = roundKg(count * step + extra);
      if (count < 1 || mass < 0.5 || mass > 999) continue;
      loads.push({ kg: mass, pin: count * stack.increment.value, withAddOn: extra > 0 });
    }
  }
  return loads.sort((a, b) => a.kg - b.kg);
}

export function stackLoadAt(stack: PinStack, kg: number) {
  return nearbyLoads(stack, kg).find(load => load.kg === kg);
}

export function stepStack(stack: PinStack, weight: number | "", direction: 1 | -1) {
  const kg = weight === "" ? 0 : weight;
  const loads = nearbyLoads(stack, kg);
  return direction === 1 ? loads.find(load => load.kg > kg) : loads.reverse().find(load => load.kg < kg);
}

export function stackLoadAtMost(stack: PinStack, ceilingKg: number) {
  return nearbyLoads(stack, ceilingKg).reverse().find(load => load.kg <= ceilingKg);
}
