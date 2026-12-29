import type { CuotaProgramada } from "@/lib/agregados";
import { formatFecha } from "@/lib/fechas";
import { plata } from "@/lib/format";

/** Las cuotas de un plan, una por una, con su fecha. */
export default function CronogramaPlan({
  cuotas,
  titulo,
}: {
  cuotas: CuotaProgramada[];
  titulo: string;
}) {
  if (cuotas.length === 0) return null;

  return (
    <details className="group overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-300 [&::-webkit-details-marker]:hidden">
        {titulo}
        <span
          aria-hidden="true"
          className="text-slate-600 transition-transform group-open:rotate-90 dark:text-slate-400"
        >
          ›
        </span>
      </summary>
      <ol className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
        {cuotas.map((cuota) => (
          <li
            key={`${cuota.numero}-${cuota.fecha}`}
            className="flex items-baseline justify-between gap-3 px-4 py-2 text-sm"
          >
            <span className="text-slate-600 dark:text-slate-400">
              <span className="tabular inline-block min-w-[1.75rem] font-medium text-slate-800 dark:text-slate-200">
                {cuota.numero}
              </span>{" "}
              {formatFecha(cuota.fecha)}
              {cuota.vencida && (
                <span className="ml-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  atrasada
                </span>
              )}
            </span>
            <span className="tabular font-medium">{plata(cuota.monto)}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
