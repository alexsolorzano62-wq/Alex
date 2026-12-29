import Link from "next/link";
import EstadoBadge from "@/components/EstadoBadge";
import { formatFecha } from "@/lib/fechas";
import { descripcionPlan, plata, textoVencimiento } from "@/lib/format";
import { fechaDeCierre } from "@/lib/historial";
import type { PrestamoResuelto } from "@/lib/agregados";

/**
 * Un préstamo listado, pensado para leerse de un vistazo en el celular.
 *
 * Uno vigente dice qué falta; uno terminado, cómo salió.
 */
export default function FilaPrestamo({
  prestamo,
  datos,
  conPlan = false,
}: PrestamoResuelto & {
  /** Titula con el plan y no con el nombre: en la ficha del cliente ya se sabe quién es. */
  conPlan?: boolean;
}) {
  const cerrado = prestamo.estado !== "vigente";
  const cierre = fechaDeCierre(prestamo);

  return (
    <Link
      href={`/prestamos/${prestamo.id}`}
      className="flex items-center justify-between gap-3 px-4 py-3 active:bg-slate-50 dark:active:bg-slate-800"
    >
      <div className="min-w-0">
        <p
          className={`text-sm font-semibold text-slate-900 dark:text-slate-100 ${conPlan ? "" : "truncate"}`}
        >
          {conPlan
            ? `${plata(prestamo.capital_inicial)} · ${descripcionPlan(prestamo, datos)}`
            : prestamo.cliente?.nombre}
        </p>
        {cerrado ? (
          <>
            <p className="tabular text-xs text-slate-600 dark:text-slate-400">
              {conPlan
                ? `te pagó ${plata(datos.cobrado)}`
                : `${plata(prestamo.capital_inicial)} → ${plata(datos.cobrado)}`}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {formatFecha(prestamo.fecha_inicio)}
              {cierre && ` al ${formatFecha(cierre)}`}
            </p>
          </>
        ) : (
          <>
            <p className="tabular text-xs text-slate-600 dark:text-slate-400">
              {plata(datos.capital)} en la calle · vence{" "}
              {formatFecha(prestamo.fecha_vencimiento)}
            </p>
            <p
              className={`text-xs ${
                datos.vencido
                  ? "font-semibold text-red-600 dark:text-red-400"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              {datos.cuotasAtrasadas > 0
                ? `debe ${datos.cuotasAtrasadas} cuota${datos.cuotasAtrasadas === 1 ? "" : "s"} · ${plata(datos.montoAtrasado)}`
                : textoVencimiento(datos.diasParaVencer)}
            </p>
          </>
        )}
      </div>
      {datos.avance != null && !cerrado && (
        <div className="hidden w-20 shrink-0 sm:block">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-brand-500"
              style={{ width: `${Math.max(datos.avance, 2)}%` }}
            />
          </div>
          <p className="tabular mt-1 text-right text-[11px] text-slate-600 dark:text-slate-400">
            {datos.avance}%
          </p>
        </div>
      )}
      <div className="shrink-0 text-right">
        {cerrado ? (
          <p
            className={`tabular text-sm font-bold ${
              datos.faltaRecuperar > 0
                ? "text-red-600 dark:text-red-400"
                : "text-emerald-700 dark:text-emerald-400"
            }`}
          >
            <span className="font-normal text-slate-600 dark:text-slate-400">
              {datos.faltaRecuperar > 0 ? "perdiste " : "ganaste "}
            </span>
            {plata(datos.faltaRecuperar > 0 ? datos.faltaRecuperar : datos.ganancia)}
          </p>
        ) : (
          <p className="tabular text-sm font-bold text-slate-900 dark:text-slate-100">
            {plata(datos.aDevolver)}
          </p>
        )}
        <EstadoBadge estado={datos.estadoVisual} className="mt-1" />
      </div>
    </Link>
  );
}
