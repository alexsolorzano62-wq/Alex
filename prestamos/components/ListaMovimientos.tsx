import Link from "next/link";
import { formatFecha, nombreMes } from "@/lib/fechas";
import { plata } from "@/lib/format";
import { historialPorMes, type Movimiento } from "@/lib/historial";

/**
 * La línea de tiempo de lo que salió y lo que entró, agrupada por mes.
 *
 * El signo y la palabra dicen lo mismo que el color, para que se entienda igual
 * sin distinguirlos.
 */
export default function ListaMovimientos({
  movimientos,
  conCliente = false,
}: {
  movimientos: Movimiento[];
  /** Muestra de quién es cada uno. En la ficha de un cliente no hace falta. */
  conCliente?: boolean;
}) {
  const meses = historialPorMes(movimientos);

  if (meses.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-8 text-center text-sm text-slate-600 dark:text-slate-400">
        Todavía no hay movimientos.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {meses.map((mes, i) => (
        <details
          key={mes.mes}
          open={i === 0}
          className="group overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <summary className="cursor-pointer list-none px-4 py-3 [&::-webkit-details-marker]:hidden">
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {nombreMes(mes.mes)}
              </span>
              <span className="flex items-baseline gap-2 text-xs text-slate-600 dark:text-slate-400">
                {mes.movimientos.length} movimiento{mes.movimientos.length === 1 ? "" : "s"}
                <span
                  aria-hidden="true"
                  className="text-sm transition-transform group-open:rotate-90"
                >
                  ›
                </span>
              </span>
            </span>
            <span className="tabular mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
              <span>prestaste {plata(mes.prestado)}</span>
              <span>cobraste {plata(mes.cobrado)}</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                ganaste {plata(mes.ganancia)}
              </span>
              {mes.perdido > 0 && (
                <span className="font-semibold text-red-600 dark:text-red-400">
                  no volvieron {plata(mes.perdido)}
                </span>
              )}
            </span>
          </summary>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
            {mes.movimientos.map((movimiento) => (
              <li key={movimiento.id}>
                <Link
                  href={`/prestamos/${movimiento.prestamoId}`}
                  className="flex items-start justify-between gap-3 px-4 py-2.5 active:bg-slate-50 dark:active:bg-slate-800"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {conCliente ? movimiento.cliente : movimiento.titulo}
                    </span>
                    <span className="block text-xs text-slate-600 dark:text-slate-400">
                      {formatFecha(movimiento.fecha)}
                      {conCliente && ` · ${movimiento.titulo}`}
                    </span>
                    {movimiento.nota && (
                      <span className="block truncate text-xs text-slate-600 dark:text-slate-400">
                        {movimiento.nota}
                      </span>
                    )}
                  </span>
                  <Monto movimiento={movimiento} />
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

function Monto({ movimiento }: { movimiento: Movimiento }) {
  if (movimiento.sumado > 0) {
    return (
      <span className="shrink-0 text-right">
        <span className="tabular block text-sm font-bold text-amber-800 dark:text-amber-300">
          {plata(movimiento.sumado)}
        </span>
        <span className="block text-xs text-slate-600 dark:text-slate-400">a la deuda</span>
      </span>
    );
  }

  if (movimiento.salio > 0) {
    return (
      <span className="shrink-0 text-right">
        <span className="tabular block text-sm font-bold text-slate-900 dark:text-slate-100">
          −{plata(movimiento.salio)}
        </span>
        <span className="block text-xs text-slate-600 dark:text-slate-400">salió</span>
      </span>
    );
  }

  return (
    <span className="shrink-0 text-right">
      <span className="tabular block text-sm font-bold text-emerald-700 dark:text-emerald-400">
        +{plata(movimiento.entro)}
      </span>
      <span className="tabular block text-xs text-slate-600 dark:text-slate-400">
        {movimiento.ganancia > 0 ? `ganaste ${plata(movimiento.ganancia)}` : "recuperás capital"}
      </span>
      {movimiento.perdido > 0 && (
        <span className="tabular block text-xs font-semibold text-red-600 dark:text-red-400">
          no volvieron {plata(movimiento.perdido)}
        </span>
      )}
    </span>
  );
}
