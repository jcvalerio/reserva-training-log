import { formatKg } from "@/lib/format";
import type { PersonalRecordKind, SessionHighlight, SessionRecap } from "@/workouts/session-recap";

const recordLabels: Record<PersonalRecordKind, string> = {
  volume_load: "volumen",
  estimated_1rm: "1RM estimado",
};

const metrics: Record<SessionHighlight["signal"], { label: string; unit: string }> = {
  reps_at_load: { label: "Reps promedio con carga similar", unit: " reps" },
  load_at_reps: { label: "Peso promedio", unit: " kg" },
  volume_load: { label: "Volumen", unit: " kg" },
  pain: { label: "Dolor máximo", unit: "/10" },
  estimated_1rm: { label: "1RM estimado", unit: " kg" },
  asymmetry_performance: { label: "Diferencia de volumen entre lados", unit: " kg" },
};

export function RecapTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-zinc-950 px-1 py-3 ring-1 ring-zinc-800">
      <p className="text-xs font-medium text-zinc-400 wrap-anywhere">{label}</p>
      <p className="mt-1 text-sm font-semibold tabular-nums text-zinc-100 wrap-anywhere">{value}</p>
    </div>
  );
}

function Highlight({ highlight }: { highlight: SessionHighlight }) {
  const { exerciseNameEs, signal, previous, current } = highlight;
  const { label, unit } = metrics[signal];
  const digits = previous.toFixed(1) === current.toFixed(1) ? 2 : 1;
  const value = (n: number) => Number(n.toFixed(digits));
  return (
    <li className="grid gap-1 border-t border-zinc-800 py-3 last:pb-0">
      <p className="text-sm font-semibold text-zinc-100 wrap-anywhere">{exerciseNameEs}</p>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-zinc-400">
        <span>{label}</span>
        <span className="whitespace-nowrap tabular-nums">
          {value(previous)}{unit} <span aria-hidden>→</span><span className="sr-only"> a </span>{" "}
          <strong className="text-zinc-100">{value(current)}{unit}</strong>
        </span>
      </div>
    </li>
  );
}

function comparisonTitle(improved: number, comparable: number) {
  if (improved === 0) return "Sin mejoras registradas";
  if (comparable === 1) return "Mejoraste en un ejercicio";
  return `Mejoraste en ${improved} de ${comparable} ejercicios`;
}

export function SessionRecapCard({ recap }: { recap: SessionRecap }) {
  const { personalRecords, comparableCount, improvedCount, highlights } = recap;
  return (
    <section className="mt-5 rounded-3xl bg-zinc-900 p-4 ring-1 ring-zinc-800" aria-label="Resumen de la sesión">
      <div className="grid grid-cols-3 gap-2 text-center">
        <RecapTile label="Duración" value={recap.durationMinutes !== null ? `${recap.durationMinutes} min` : "—"} />
        <RecapTile label="Series" value={String(recap.completedSetCount)} />
        <RecapTile label="Volumen" value={formatKg(recap.totalVolumeLoadKg, 0)} />
      </div>
      {personalRecords.length > 0 && (
        <div className="mt-4 rounded-2xl bg-emerald-300/10 p-3 ring-1 ring-emerald-400/30">
          <h2 className="text-sm font-semibold text-emerald-300">
            {personalRecords.length === 1 ? "Nuevo récord personal" : `${personalRecords.length} récords personales`}
          </h2>
          <ul className="mt-2 grid gap-2 text-xs text-zinc-100">
            {personalRecords.map((record, index) => (
              <li key={index} className="grid grid-cols-[1fr_auto] items-baseline gap-3">
                <span className="wrap-anywhere">{record.exerciseNameEs} · {recordLabels[record.kind]}</span>
                <strong className="tabular-nums">{formatKg(record.valueKg, record.kind === "volume_load" ? 0 : 1)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
      {comparableCount > 0 ? (
        <div className="mt-4">
          <h2 className="text-sm font-semibold text-zinc-100">
            {comparisonTitle(improvedCount, comparableCount)}
          </h2>
          <p className="mt-1 text-xs text-zinc-400">Frente a la última vez que hiciste cada ejercicio.</p>
          {highlights.length > 0 && (
            <ul className="mt-3">
              {highlights.map((highlight, index) => <Highlight key={index} highlight={highlight} />)}
            </ul>
          )}
        </div>
      ) : recap.completedSetCount === 0 ? (
        <p className="mt-4 text-sm text-zinc-300">No registraste series en esta sesión.</p>
      ) : null}
    </section>
  );
}
