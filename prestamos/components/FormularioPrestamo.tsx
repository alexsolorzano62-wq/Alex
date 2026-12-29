"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { crearPrestamo } from "@/app/acciones";
import CampoTexto, { claseInput } from "@/components/CampoTexto";
import CronogramaPlan from "@/components/CronogramaPlan";
import { cronogramaDe, resolver } from "@/lib/agregados";
import {
  armarPrestamo,
  mesesDelPlan,
  PRECIOS,
  REDONDEOS,
  vencimientoDeSiempre,
  type Precio,
} from "@/lib/armado";
import { tasaImplicita } from "@/lib/calc";
import { formatFecha, hoyISO } from "@/lib/fechas";
import { plata, porcentaje } from "@/lib/format";
import { parsearPesos } from "@/lib/parseo";
import { FRECUENCIAS, frecuenciaDe, textoCuotas } from "@/lib/periodos";
import { cuotaSemanal, SEMANAS_CON_PLAN } from "@/lib/planes";
import type { Cliente, Modalidad, PrestamoConCliente } from "@/lib/types";

const MODALIDADES: { valor: Modalidad; titulo: string; detalle: string }[] = [
  {
    valor: "mensual",
    titulo: "Interés mensual",
    detalle: "Paga el interés y renueva mes a mes",
  },
  {
    valor: "semanal",
    titulo: "Plan semanal",
    detalle: "Cuotas semanales según tu lista de precios",
  },
  {
    valor: "cuotas",
    titulo: "Cuotas mensuales",
    detalle: "Plan cerrado en N cuotas, con el total que pactes",
  },
  {
    valor: "personalizado",
    titulo: "Plan personalizado",
    detalle: "Elegís cuántas cuotas, cada cuánto, desde cuándo y a qué precio",
  },
];

/** "8, 10, 12, 16 y 20" */
const SEMANAS_EN_LISTA = `${SEMANAS_CON_PLAN.slice(0, -1).join(", ")} y ${SEMANAS_CON_PLAN[SEMANAS_CON_PLAN.length - 1]}`;

/** «1 mes», «1,5 meses», «0,7 meses». */
function textoMeses(meses: number): string {
  const redondeado = Math.round(meses * 10) / 10;
  return `${redondeado.toLocaleString("es-AR")} ${redondeado === 1 ? "mes" : "meses"}`;
}

export default function FormularioPrestamo({
  clientes,
  inicial,
}: {
  clientes: Cliente[];
  /** Valores que llegan del simulador o de la ficha de un cliente. */
  inicial?: { cliente?: string; capital?: string; modalidad?: Modalidad; semanas?: string };
}) {
  const [estado, accion, enviando] = useActionState(crearPrestamo, undefined);

  // Un solo estado con los mismos nombres que viajan al servidor: así la vista
  // previa y lo que se guarda leen exactamente lo mismo.
  const [campos, setCampos] = useState<Record<string, string>>(() => {
    // El simulador manda el monto en crudo por la URL; acá se muestra con puntos.
    const capital = parsearPesos(inicial?.capital);
    const semanas = inicial?.semanas ?? String(SEMANAS_CON_PLAN[0]);
    const enLista = SEMANAS_CON_PLAN.some((n) => String(n) === semanas);

    return {
      cliente_id: clientes.some(({ id }) => id === inicial?.cliente)
        ? inicial!.cliente!
        : "",
      modalidad: inicial?.modalidad ?? "mensual",
      capital: capital ? capital.toLocaleString("es-AR") : "",
      tasa: "30",
      fecha_inicio: hoyISO(),
      primer_vencimiento: "",
      plazo_meses: "1",
      cuotas: "3",
      semanas: enLista ? semanas : "otro",
      semanas_otro: enLista ? "" : semanas,
      frecuencia: "semanal",
      cada_dias: "10",
      cantidad: "4",
      precio: "mes",
      redondeo: "100",
      total_manual: "",
      cuota_manual: "",
      observacion: "",
    };
  });

  const poner = (cambios: Record<string, string>) =>
    setCampos((previos) => ({ ...previos, ...cambios }));
  /** Las propiedades de un campo controlado; `extra` borra lo que deja de valer. */
  const campo = (nombre: string, extra: Record<string, string> = {}) => ({
    name: nombre,
    value: campos[nombre],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      poner({ [nombre]: e.target.value, ...extra }),
    className: claseInput,
  });

  const modalidad = campos.modalidad as Modalidad;
  const precio = campos.precio as Precio;
  const capital = parsearPesos(campos.capital) ?? 0;
  const deSiempre = vencimientoDeSiempre((nombre) => campos[nombre]);

  // Lo mismo que va a quedar guardado, calculado mientras escribís.
  const armado = useMemo(() => armarPrestamo((nombre) => campos[nombre]), [campos]);
  const fila = armado.fila;

  // El cronograma sale del mismo código que usa la ficha del préstamo.
  const cronograma = useMemo(() => {
    if (!fila || fila.modalidad === "mensual") return [];
    const vista: PrestamoConCliente = {
      ...fila,
      id: "vista-previa",
      cliente_id: "",
      estado: "vigente",
      observacion: null,
      created_at: "",
      cliente: { id: "", nombre: "", telefono: null },
      pagos: [],
    };
    return cronogramaDe(resolver([vista], fila.fecha_inicio)[0], fila.fecha_inicio);
  }, [fila]);

  if (clientes.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Primero cargá un cliente y después le creás el préstamo.
        </p>
        <Link
          href="/clientes/nuevo"
          className="mt-4 inline-block rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Cargar cliente
        </Link>
      </div>
    );
  }

  const deLista =
    modalidad === "semanal" ? cuotaSemanal(capital, Number(campos.semanas) || 0) : null;
  const ultima = cronograma[cronograma.length - 1];
  const meses =
    fila?.cuotas_total != null ? mesesDelPlan(fila.cuotas_total, frecuenciaDe(fila)) : null;
  const tasaReal =
    armado.fila && fila
      ? fila.modalidad === "mensual"
        ? fila.tasa_mensual
        : tasaImplicita(fila.capital_inicial, armado.total)
      : 0;

  return (
    <form
      action={accion}
      // Mandarlo a mano evita que React vacíe el formulario cuando el servidor
      // devuelve un error: los desplegables volvían a su primera opción y el
      // segundo intento podía guardar otro plan.
      onSubmit={(evento) => {
        evento.preventDefault();
        const datos = new FormData(evento.currentTarget);
        startTransition(() => accion(datos));
      }}
      className="space-y-4"
    >
      <input type="hidden" name="modalidad" value={modalidad} />

      <CampoTexto etiqueta="Cliente">
        <select {...campo("cliente_id")} required>
          <option value="" disabled>
            Elegí el cliente
          </option>
          {clientes.map((cliente) => (
            <option key={cliente.id} value={cliente.id}>
              {cliente.nombre}
            </option>
          ))}
        </select>
      </CampoTexto>

      <div>
        <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
          Cómo lo devuelve
        </span>
        <div className="space-y-2">
          {MODALIDADES.map((opcion) => (
            <button
              key={opcion.valor}
              type="button"
              onClick={() =>
                poner({
                  modalidad: opcion.valor,
                  cuota_manual: "",
                  total_manual: "",
                  primer_vencimiento: "",
                })
              }
              aria-pressed={modalidad === opcion.valor}
              className={`block w-full rounded-xl border px-3 py-2.5 text-left ${
                modalidad === opcion.valor
                  ? "border-brand-500 bg-brand-50 dark:bg-brand-900/40 ring-2 ring-brand-100 dark:ring-brand-900"
                  : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              }`}
            >
              <span className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                {opcion.titulo}
              </span>
              <span className="block text-[11px] text-slate-600 dark:text-slate-400">
                {opcion.detalle}
              </span>
            </button>
          ))}
        </div>
      </div>

      <CampoTexto etiqueta="Monto que prestás">
        <input {...campo("capital")} inputMode="decimal" placeholder="200.000" required />
      </CampoTexto>

      {modalidad === "mensual" && (
        <div className="grid grid-cols-2 gap-3">
          <CampoTexto etiqueta="Tasa mensual %">
            <input {...campo("tasa")} inputMode="decimal" placeholder="30" />
          </CampoTexto>
          <CampoTexto etiqueta="Vence en" ayuda="Después lo vas renovando.">
            <select {...campo("plazo_meses", { primer_vencimiento: "" })}>
              {[1, 2, 3, 4, 5, 6, 9, 12].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? "1 mes" : `${n} meses`}
                </option>
              ))}
            </select>
          </CampoTexto>
        </div>
      )}

      {modalidad === "semanal" && (
        <>
          <CampoTexto etiqueta="Plazo">
            <select {...campo("semanas", { cuota_manual: "" })}>
              {SEMANAS_CON_PLAN.map((n) => (
                <option key={n} value={n}>
                  {n} semanas
                </option>
              ))}
              <option value="otro">Otro plazo</option>
            </select>
          </CampoTexto>

          {campos.semanas === "otro" && (
            <>
              <CampoTexto etiqueta="Cantidad de semanas">
                <input {...campo("semanas_otro")} inputMode="numeric" placeholder="14" />
              </CampoTexto>
              <p className="rounded-xl bg-amber-50 dark:bg-amber-900/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                Tu lista de precios tiene {SEMANAS_EN_LISTA} semanas. Para otro plazo,
                escribí vos la cuota: no invento una tasa que nunca pactaste.
              </p>
            </>
          )}

          <CampoTexto
            etiqueta="Cuota semanal"
            ayuda={
              deLista?.exacto
                ? "Sale de tu lista de precios. Podés pisarla."
                : deLista?.entre
                  ? `Calculada en proporción entre los planes de ${plata(deLista.entre[0])} y ${plata(deLista.entre[1])}. Podés pisarla.`
                  : deLista
                    ? "Calculada en proporción a tu lista. Podés pisarla."
                    : "Escribila vos."
            }
          >
            <input
              {...campo("cuota_manual")}
              inputMode="decimal"
              placeholder={deLista ? deLista.cuota.toLocaleString("es-AR") : "0"}
            />
          </CampoTexto>
        </>
      )}

      {modalidad === "cuotas" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <CampoTexto etiqueta="Cantidad de cuotas">
              <select {...campo("cuotas")}>
                {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "1 cuota" : `${n} cuotas`}
                  </option>
                ))}
              </select>
            </CampoTexto>
            <CampoTexto etiqueta="Tasa del plan %">
              <input {...campo("tasa")} inputMode="decimal" placeholder="30" />
            </CampoTexto>
          </div>

          <CampoTexto
            etiqueta="Total a devolver (opcional)"
            ayuda="Si pactaste un número cerrado, ponelo acá y la tasa se calcula sola."
          >
            <input {...campo("total_manual")} inputMode="decimal" placeholder="256.110" />
          </CampoTexto>
        </>
      )}

      {modalidad === "personalizado" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <CampoTexto etiqueta="Cantidad de cuotas">
              <input {...campo("cantidad")} inputMode="numeric" placeholder="12" required />
            </CampoTexto>
            <CampoTexto etiqueta="Paga cada">
              <select {...campo("frecuencia")}>
                <option value="cada-1">Todos los días</option>
                {FRECUENCIAS.map((opcion) => (
                  <option key={opcion.valor} value={opcion.valor}>
                    {opcion.titulo}
                  </option>
                ))}
                <option value="dias">Otros días</option>
              </select>
            </CampoTexto>
          </div>

          {campos.frecuencia === "dias" && (
            <CampoTexto etiqueta="¿Cada cuántos días?">
              <input {...campo("cada_dias")} inputMode="numeric" placeholder="10" required />
            </CampoTexto>
          )}

          <div>
            <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Cómo le ponés el precio
            </span>
            <input type="hidden" name="precio" value={precio} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRECIOS.map((opcion) => (
                <button
                  key={opcion.valor}
                  type="button"
                  onClick={() => poner({ precio: opcion.valor })}
                  aria-pressed={precio === opcion.valor}
                  className={`rounded-xl border px-3 py-2 text-sm font-semibold ${
                    precio === opcion.valor
                      ? "border-brand-500 bg-brand-50 text-brand-700 ring-2 ring-brand-100 dark:bg-brand-900/40 dark:text-brand-300 dark:ring-brand-900"
                      : "border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {opcion.titulo}
                </button>
              ))}
            </div>
            <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">
              {PRECIOS.find(({ valor }) => valor === precio)?.detalle}.
            </span>
          </div>

          {precio === "total" ? (
            <CampoTexto etiqueta="Total que devuelve">
              <input {...campo("total_manual")} inputMode="decimal" placeholder="260.000" />
            </CampoTexto>
          ) : precio === "cuota" ? (
            <CampoTexto etiqueta="Cuánto paga cada vez">
              <input {...campo("cuota_manual")} inputMode="decimal" placeholder="25.000" />
            </CampoTexto>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <CampoTexto
                etiqueta={precio === "mes" ? "Tasa por mes %" : "Tasa del plan %"}
                ayuda={
                  precio === "mes" && meses != null
                    ? `Se cobran ${textoMeses(meses)} de interés.`
                    : undefined
                }
              >
                <input {...campo("tasa")} inputMode="decimal" placeholder="30" />
              </CampoTexto>
              <CampoTexto etiqueta="Redondear la cuota">
                <select {...campo("redondeo")}>
                  {REDONDEOS.map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "Sin redondear" : `A ${plata(n)}`}
                    </option>
                  ))}
                </select>
              </CampoTexto>
            </div>
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-3">
        <CampoTexto etiqueta="Fecha de inicio">
          <input {...campo("fecha_inicio")} type="date" required />
        </CampoTexto>
        <CampoTexto etiqueta={modalidad === "mensual" ? "Vence el" : "Primera cuota"}>
          <input
            {...campo("primer_vencimiento")}
            type="date"
            value={campos.primer_vencimiento || deSiempre || ""}
          />
        </CampoTexto>
      </div>
      {campos.primer_vencimiento && deSiempre && campos.primer_vencimiento !== deSiempre && (
        <p className="!mt-2 text-xs text-slate-600 dark:text-slate-400">
          Fecha elegida a mano.{" "}
          <button
            type="button"
            onClick={() => poner({ primer_vencimiento: "" })}
            className="font-medium text-brand-700 underline dark:text-brand-300"
          >
            Volver al {formatFecha(deSiempre)}
          </button>
        </p>
      )}

      <CampoTexto etiqueta="Observación (opcional)">
        <input {...campo("observacion")} placeholder="Algo para acordarte" />
      </CampoTexto>

      {fila && armado.error === undefined ? (
        <>
          <div className="rounded-2xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-900/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-300">
              Así queda
            </p>
            <dl className="mt-2 space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600 dark:text-slate-400">Presta</dt>
                <dd className="tabular font-medium">{plata(fila.capital_inicial)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600 dark:text-slate-400">
                  Interés {modalidad === "mensual" ? "del mes" : "del plan"} (
                  {porcentaje(tasaReal)})
                </dt>
                <dd className="tabular font-medium">{plata(armado.interes)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-t border-brand-200 dark:border-brand-800 pt-1.5">
                <dt className="font-semibold text-slate-800 dark:text-slate-200">A devolver</dt>
                <dd className="tabular text-base font-bold text-brand-700 dark:text-brand-300">
                  {plata(armado.total)}
                </dd>
              </div>
              {fila.cuotas_total != null && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400">Cuota</dt>
                  <dd className="tabular text-right font-medium">
                    {textoCuotas(fila.cuotas_total, frecuenciaDe(fila))} de{" "}
                    {plata(fila.cuota_monto ?? 0)}
                    {ultima && ultima.monto !== fila.cuota_monto && (
                      <span className="block text-xs font-normal text-slate-600 dark:text-slate-400">
                        la última, de {plata(ultima.monto)}
                      </span>
                    )}
                  </dd>
                </div>
              )}
              {modalidad === "personalizado" && meses != null && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400">Te rinde</dt>
                  <dd className="tabular font-medium">
                    {porcentaje(tasaReal / meses)} por mes
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-slate-600 dark:text-slate-400">
                  {modalidad === "mensual" ? "Vence" : "Primera cuota"}
                </dt>
                <dd className="font-medium">{formatFecha(fila.fecha_vencimiento)}</dd>
              </div>
              {ultima && cronograma.length > 1 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-slate-600 dark:text-slate-400">Termina</dt>
                  <dd className="font-medium">{formatFecha(ultima.fecha)}</dd>
                </div>
              )}
            </dl>
          </div>

          {cronograma.length > 1 && (
            <CronogramaPlan
              cuotas={cronograma}
              titulo={`Ver las ${cronograma.length} cuotas, una por una`}
            />
          )}
        </>
      ) : (
        capital > 0 && (
          <p className="rounded-xl bg-amber-50 dark:bg-amber-900/30 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
            {armado.error}
          </p>
        )
      )}

      {estado?.error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-900/30 px-3 py-2 text-sm text-red-700 dark:text-red-400"
        >
          {estado.error}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-xl bg-brand-600 px-5 py-3 text-base font-semibold text-white active:bg-brand-700 disabled:opacity-60"
      >
        {enviando ? "Guardando..." : "Guardar préstamo"}
      </button>
    </form>
  );
}
