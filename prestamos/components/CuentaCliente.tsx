import { formatFecha } from "@/lib/fechas";
import { plata, porcentaje } from "@/lib/format";
import type { Cuenta } from "@/lib/historial";

/**
 * Cuánto se le prestó a alguien y cuánto dejó esa plata, desde el primer día.
 *
 * Cuenta también los préstamos terminados: es la historia completa, no la foto
 * de hoy.
 */
export default function CuentaCliente({ cuenta }: { cuenta: Cuenta }) {
  const conPerdida = cuenta.perdido > 0;
  const enContra = cuenta.resultado < 0;

  return (
    <section className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Le prestaste en total
          </p>
          <p className="tabular mt-0.5 text-xl font-bold text-slate-900 dark:text-slate-100 sm:text-2xl">
            {plata(cuenta.prestado)}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            en {cuenta.prestamos} préstamo{cuenta.prestamos === 1 ? "" : "s"}
            {cuenta.desde && <>, desde el {formatFecha(cuenta.desde)}</>}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            {enContra ? "Perdiste con esa plata" : "Le ganaste a esa plata"}
          </p>
          <p
            className={`tabular mt-0.5 text-xl font-bold sm:text-2xl ${
              enContra
                ? "text-red-600 dark:text-red-400"
                : "text-emerald-700 dark:text-emerald-400"
            }`}
          >
            {plata(Math.abs(cuenta.resultado))}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {cuenta.resultado === 0 && cuenta.vigentes > 0
              ? "todavía estás recuperando lo que le prestaste"
              : `${porcentaje(Math.abs(cuenta.rendimiento))} de lo prestado`}
          </p>
        </div>
      </div>

      <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
        <Renglon etiqueta="Te pagó hasta hoy" valor={plata(cuenta.cobrado)} />
        <Renglon etiqueta="de eso, capital recuperado" valor={plata(cuenta.recuperado)} sangria />
        <Renglon etiqueta="de eso, ganancia" valor={plata(cuenta.ganancia)} sangria />

        {cuenta.vigentes > 0 && (
          <>
            <Renglon etiqueta="Te falta recuperar" valor={plata(cuenta.faltaRecuperar)} />
            <Renglon etiqueta="Te debe hoy, con interés" valor={plata(cuenta.porCobrar)} />
          </>
        )}
        {conPerdida && (
          <Renglon
            etiqueta="No volvió de préstamos cerrados"
            valor={plata(-cuenta.perdido)}
            alerta
          />
        )}
        {cuenta.vigentes > 0 && (
          <div className="flex items-baseline justify-between gap-3 border-t border-slate-100 pt-2 dark:border-slate-800">
            <dt className="font-semibold text-slate-800 dark:text-slate-200">
              Si paga todo, te deja
            </dt>
            <dd
              className={`tabular text-base font-bold ${
                cuenta.gananciaAlTerminar < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-emerald-700 dark:text-emerald-400"
              }`}
            >
              {plata(cuenta.gananciaAlTerminar)}
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function Renglon({
  etiqueta,
  valor,
  sangria = false,
  alerta = false,
}: {
  etiqueta: string;
  valor: string;
  sangria?: boolean;
  alerta?: boolean;
}) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${sangria ? "pl-3 text-xs" : ""}`}>
      <dt className="text-slate-600 dark:text-slate-400">{etiqueta}</dt>
      <dd
        className={`tabular whitespace-nowrap font-medium ${alerta ? "text-red-600 dark:text-red-400" : ""}`}
      >
        {valor}
      </dd>
    </div>
  );
}
