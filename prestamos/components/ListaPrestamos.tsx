"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import EstadoBadge from "@/components/EstadoBadge";
import FilaPrestamo from "@/components/FilaPrestamo";
import { formatFecha, formatFechaCorta } from "@/lib/fechas";
import { descripcionPlan, plata, porcentaje, tasaMostrada } from "@/lib/format";
import { cuentaDe, fechaDeCierre } from "@/lib/historial";
import type { PrestamoResuelto } from "@/lib/agregados";

type Filtro = "vigentes" | "vencidos" | "cerrados" | "todos";

const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: "vigentes", texto: "Vigentes" },
  { valor: "vencidos", texto: "Vencidos" },
  { valor: "cerrados", texto: "Terminados" },
  { valor: "todos", texto: "Todos" },
];

export default function ListaPrestamos({ items }: { items: PrestamoResuelto[] }) {
  const [filtro, setFiltro] = useState<Filtro>("vigentes");
  const [busqueda, setBusqueda] = useState("");

  const visibles = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return items.filter(({ prestamo, datos }) => {
      const pasaFiltro =
        filtro === "todos"
          ? true
          : filtro === "vigentes"
            ? prestamo.estado === "vigente"
            : filtro === "vencidos"
              ? prestamo.estado === "vigente" && datos.vencido
              : prestamo.estado !== "vigente";

      if (!pasaFiltro) return false;
      if (!texto) return true;

      return (
        (prestamo.cliente?.nombre ?? "").toLowerCase().includes(texto) ||
        (prestamo.observacion ?? "").toLowerCase().includes(texto)
      );
    });
  }, [items, filtro, busqueda]);

  // Los vigentes se leen por lo que falta; los terminados, por cómo salieron.
  // Con todos juntos también: sumar «lo que falta» de uno cerrado no dice nada.
  const porResultado = filtro === "cerrados" || filtro === "todos";
  const cuenta = cuentaDe(visibles);
  const enLaCalle = visibles.reduce(
    (acc, { prestamo, datos }) => acc + (prestamo.estado === "vigente" ? datos.capital : 0),
    0
  );
  const interes = visibles.reduce((acc, { datos }) => acc + datos.interesPendiente, 0);

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {FILTROS.map((opcion) => (
          <button
            key={opcion.valor}
            type="button"
            onClick={() => setFiltro(opcion.valor)}
            aria-pressed={filtro === opcion.valor}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium ${
              filtro === opcion.valor
                ? "bg-brand-600 text-white"
                : "border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400"
            }`}
          >
            {opcion.texto}
          </button>
        ))}
      </div>

      <input
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
        placeholder="Buscar por cliente..."
        className="mt-3 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
      />

      {visibles.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-10 text-center text-sm text-slate-600 dark:text-slate-400">
          No hay préstamos para mostrar.
        </p>
      ) : (
        <>
          {/* En el celular, una tarjeta por préstamo. */}
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 md:hidden">
            {visibles.map((item) => (
              <FilaPrestamo key={item.prestamo.id} {...item} />
            ))}
          </div>

          {/* En pantalla grande, la planilla de siempre. */}
          <div className="mt-4 hidden overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 md:block">
            {porResultado ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className={claseTitulos}>
                    <th className="px-3 py-2 font-semibold">Nombre</th>
                    <th className="px-3 py-2 text-right font-semibold">Prestaste</th>
                    <th className="px-3 py-2 text-right font-semibold">Te pagó</th>
                    <th className="px-3 py-2 text-right font-semibold">Resultado</th>
                    <th className="px-3 py-2 text-right font-semibold">Debe hoy</th>
                    <th className="px-3 py-2 font-semibold">Inicio</th>
                    <th className="px-3 py-2 font-semibold">Terminó</th>
                    <th className="px-3 py-2 font-semibold">Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibles.map(({ prestamo, datos }) => {
                    const cierre = fechaDeCierre(prestamo);
                    const perdido = prestamo.estado !== "vigente" ? datos.faltaRecuperar : 0;

                    return (
                      <tr key={prestamo.id} className="hover:bg-slate-50 dark:hover:bg-slate-800">
                        <td className="px-3 py-2">
                          <Nombre prestamo={prestamo} datos={datos} />
                        </td>
                        <td className="tabular px-3 py-2 text-right">
                          {plata(prestamo.capital_inicial)}
                        </td>
                        <td className="tabular px-3 py-2 text-right">{plata(datos.cobrado)}</td>
                        <td
                          className={`tabular px-3 py-2 text-right font-semibold ${
                            perdido > 0
                              ? "text-red-600 dark:text-red-400"
                              : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          {plata(perdido > 0 ? -perdido : datos.ganancia)}
                        </td>
                        <td className="tabular px-3 py-2 text-right text-slate-600 dark:text-slate-400">
                          {plata(datos.aDevolver)}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                          {formatFecha(prestamo.fecha_inicio)}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                          {cierre ? formatFecha(cierre) : "—"}
                        </td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                          {descripcionPlan(prestamo, datos)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className={claseTotales}>
                    <td className="px-3 py-2">Totales</td>
                    <td className="tabular px-3 py-2 text-right">{plata(cuenta.prestado)}</td>
                    <td className="tabular px-3 py-2 text-right">{plata(cuenta.cobrado)}</td>
                    <td className="tabular px-3 py-2 text-right">
                      {plata(cuenta.resultado)}
                    </td>
                    <td className="tabular px-3 py-2 text-right">{plata(cuenta.porCobrar)}</td>
                    <td colSpan={3} />
                  </tr>
                </tfoot>
              </table>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className={claseTitulos}>
                    <th className="px-3 py-2 font-semibold">Nombre</th>
                    <th className="px-3 py-2 text-right font-semibold">Prestaste</th>
                    <th className="px-3 py-2 font-semibold">Inicio</th>
                    <th className="px-3 py-2 text-right font-semibold">Tasa</th>
                    <th className="px-3 py-2 text-right font-semibold">En la calle</th>
                    <th className="px-3 py-2 text-right font-semibold">Interés por cobrar</th>
                    <th className="px-3 py-2 text-right font-semibold">A devolver</th>
                    <th className="px-3 py-2 font-semibold">Vence</th>
                    <th className="px-3 py-2 font-semibold">Plan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibles.map(({ prestamo, datos }) => (
                    <tr key={prestamo.id} className="hover:bg-slate-50 dark:hover:bg-slate-800">
                      <td className="px-3 py-2">
                        <Nombre prestamo={prestamo} datos={datos} />
                      </td>
                      <td className="tabular px-3 py-2 text-right text-slate-600 dark:text-slate-400">
                        {plata(prestamo.capital_inicial)}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                        {formatFechaCorta(prestamo.fecha_inicio)}
                      </td>
                      <td className="tabular px-3 py-2 text-right">
                        {porcentaje(tasaMostrada(prestamo))}
                      </td>
                      <td className="tabular px-3 py-2 text-right">{plata(datos.capital)}</td>
                      <td className="tabular px-3 py-2 text-right">
                        {plata(datos.interesPendiente)}
                      </td>
                      <td className="tabular px-3 py-2 text-right font-semibold">
                        {plata(datos.aDevolver)}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                        {formatFecha(prestamo.fecha_vencimiento)}
                      </td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                        {descripcionPlan(prestamo, datos)}
                        {prestamo.observacion && (
                          <span className="block text-xs">{prestamo.observacion}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className={claseTotales}>
                    <td className="px-3 py-2">Totales</td>
                    <td className="tabular px-3 py-2 text-right">{plata(cuenta.prestado)}</td>
                    <td colSpan={2} />
                    <td className="tabular px-3 py-2 text-right">{plata(enLaCalle)}</td>
                    <td className="tabular px-3 py-2 text-right">{plata(interes)}</td>
                    <td className="tabular px-3 py-2 text-right">{plata(cuenta.porCobrar)}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            )}
          </div>

          {/* En el celular los totales van aparte, porque no hay tabla. */}
          <dl className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 md:hidden">
            {(porResultado
              ? [
                  ["Prestaste", cuenta.prestado],
                  ["Te pagaron", cuenta.cobrado],
                  ["Resultado", cuenta.resultado],
                ]
              : [
                  ["En la calle", enLaCalle],
                  ["Interés", interes],
                  ["A devolver", cuenta.porCobrar],
                ]
            ).map(([etiqueta, monto]) => (
              <div key={etiqueta}>
                <dt className="text-xs text-slate-600 dark:text-slate-400">{etiqueta}</dt>
                <dd className="tabular text-sm font-bold">{plata(Number(monto))}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </>
  );
}

const claseTitulos =
  "border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-left text-xs text-slate-600 dark:text-slate-400";
const claseTotales =
  "border-t-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold";

function Nombre({ prestamo, datos }: PrestamoResuelto) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <Link
        href={`/prestamos/${prestamo.id}`}
        className="font-medium text-slate-900 dark:text-slate-100 hover:text-brand-600"
      >
        {prestamo.cliente?.nombre}
      </Link>
      <EstadoBadge estado={datos.estadoVisual} />
    </span>
  );
}
