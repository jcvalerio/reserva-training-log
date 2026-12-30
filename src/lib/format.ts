// Rounds to maxDecimals and trims trailing zeros, so a whole-number value
// reads as 40 instead of 40.00 while a genuinely fractional value (e.g. a
// 42.5kg plate load) still keeps its meaningful decimals. Shared by formatKg
// (display text) and by input defaultValues, which need the bare number.
export function roundKgValue(value: number | string, maxDecimals: number): number {
  const numeric = typeof value === "string" ? Number(value) : value;
  return Number(numeric.toFixed(maxDecimals));
}

// maxDecimals varies by context (0 for volume, 1 for averages/1RM/measurements,
// 2 for a single logged set) — those precision choices are intentional, this
// only fixes the trailing-zero display bug.
export function formatKg(value: number | string, maxDecimals: number): string {
  return `${roundKgValue(value, maxDecimals)}kg`;
}

// Shared by every /progreso chart axis/tooltip and formatDate's non-null
// branch — one date format across the whole page instead of near-duplicates.
export function formatShortDateEs(date: Date): string {
  return new Intl.DateTimeFormat("es-CR", { day: "2-digit", month: "short" }).format(date);
}

export function formatRestTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
