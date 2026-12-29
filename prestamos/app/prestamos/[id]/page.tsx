import Link from "next/link";
import { notFound } from "next/navigation";
import Encabezado from "@/components/Encabezado";
import EstadoBadge from "@/components/EstadoBadge";
import AvancePrestamo from "@/components/AvancePrestamo";
import FormularioPago from "@/components/FormularioPago";
import BotonesWhatsApp from "@/components/BotonesWhatsApp";
import BotonConfirmar from "@/components/BotonConfirmar";
import CronogramaPlan from "@/components/CronogramaPlan";
import {
  borrarPago,
  borrarPrestamo,
  capitalizarPrestamo,
  deshacerCapitalizar,
} from "@/app/acciones";
import { cronogramaDe } from "@/lib/agregados";
import { traerPlantillas, traerPrestamo } from "@/lib/datos";
import { capitalizadoSinAnotar, resumen } from "@/lib/calc";
import { formatFecha, hoyISO } from "@/lib/fechas";
import { descripcionPlan, plata, textoVencimiento } from "@/lib/format";
import { fechaDeCierre, movimientosDe } from "@/lib/historial";
import { linkWhatsApp, mensajeDe } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export default async function PrestamoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nuevo?: string }>;
}) {
  const { id } = await params;
  const { nuevo } = await searchParams;

  const [prestamo, plantillas] = await Promise.all([
    traerPrestamo(id),
    traerPlantillas(),
  ]);
  if (!prestamo) notFound();

  const hoy = hoyISO();
  const datos = resumen(prestamo, prestamo.pagos, hoy);
  const nombre = prestamo.cliente?.nombre ?? "Cliente";
  const telefono = prestamo.cliente?.telefono ?? null;

  // Recién creado se ofrece el mensaje de alta; después, el estado de cuenta.
  const esNuevo = nuevo === "1";
  const mensaje = mensajeDe(
    esNuevo ? "prestamo_nuevo" : "estado_cuenta",
    prestamo,
    datos,
    nombre,
    hoy,
    { plantillas }
  );

  const esMensual = prestamo.modalidad === "mensual";
  const vigente = prestamo.estado === "vigente";
  const cierre = fechaDeCierre(prestamo);
  const pendientes = esMensual ? [] : cronogramaDe({ prestamo, datos }, hoy);

  // Lo que se le sumó a la deuda por meses sin pagar, y lo que ya entregó.
  const sumado =
    (prestamo.capitalizaciones ?? []).reduce((acc, { interes }) => acc + interes, 0) +
    capitalizadoSinAnotar(prestamo, prestamo.pagos);
  const entregado = prestamo.pagos
    .filter((pago) => pago.tipo === "capital")
    .reduce((acc, pago) => acc + pago.monto, 0);

  const movimientos = movimientosDe([prestamo]);
  // Solo se puede deshacer el último mes sin pagar: ver `deshacerCapitalizacion`.
  const ultimaSuma = movimientos.find((m) => m.tipo === "capitalizacion")?.id;

  // Los cobros vienen del más nuevo al más viejo, así que el último es el
  // primero de la lista.
  const ultimoPago = prestamo.pagos[0] ?? null;
  const comprobante = ultimoPago
    ? mensajeDe("comprobante", prestamo, datos, nombre, hoy, {
        pago: ultimoPago,
        plantillas,
      })
    : null;

  return (
    <>
      <Encabezado subtitulo={nombre} />

      <main className="mx-auto max-w-lg px-4 pb-16 pt-4">
        <Link href="/prestamos" className="text-sm text-slate-600 dark:text-slate-400">
          ← Volver
        </Link>

        {esNuevo && (
          <p className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 px-3 py-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            ✓ Préstamo guardado. Podés avisarle al cliente acá abajo.
          </p>
        )}

        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{nombre}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {descripcionPlan(prestamo, datos)}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <EstadoBadge estado={datos.estadoVisual} />
            <Link
              href={`/prestamos/${prestamo.id}/editar`}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-600 dark:text-slate-400"
            >
              Corregir
            </Link>
          </div>
        </div>

        {datos.cuotasAtrasadas > 0 && (
          <p className="mt-4 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-3 py-2.5 text-sm font-semibold text-red-800 dark:text-red-300">
            Debe {datos.cuotasAtrasadas} cuota
            {datos.cuotasAtrasadas === 1 ? "" : "s"} atrasada
            {datos.cuotasAtrasadas === 1 ? "" : "s"}: {plata(datos.montoAtrasado)}
          </p>
        )}

        {vigente && <AvancePrestamo datos={datos} cuotasTotal={prestamo.cuotas_total} />}

        <section className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <dl className="space-y-2 text-sm">
            <Renglon etiqueta="Prestaste" valor={plata(prestamo.capital_inicial)} />

            {!vigente ? (
              <>
                <Renglon etiqueta="Te pagó" valor={plata(datos.cobrado)} />
                <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-2">
                  <dt className="font-semibold text-slate-800 dark:text-slate-200">
                    {datos.faltaRecuperar > 0 ? "No recuperaste" : "Ganaste"}
                  </dt>
                  <dd
                    className={`tabular text-lg font-bold ${
                      datos.faltaRecuperar > 0
                        ? "text-red-600 dark:text-red-400"
                        : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {plata(datos.faltaRecuperar > 0 ? datos.faltaRecuperar : datos.ganancia)}
                  </dd>
                </div>
              </>
            ) : (
              <>
                {esMensual ? (
                  <>
                    {sumado > 0 && (
                      <Renglon
                        etiqueta="Interés sumado por meses sin pagar"
                        valor={`+${plata(sumado)}`}
                      />
                    )}
                    {entregado > 0 && (
                      <Renglon etiqueta="Entregó a cuenta" valor={`−${plata(entregado)}`} />
                    )}
                    {(sumado > 0 || entregado > 0) && (
                      <Renglon etiqueta="Capital hoy" valor={plata(datos.capital)} />
                    )}
                    <Renglon etiqueta="Interés del mes" valor={plata(datos.interes)} />
                  </>
                ) : (
                  <>
                    <Renglon etiqueta="Interés del plan" valor={plata(datos.interes)} />
                    {datos.cobrado > 0 && (
                      <Renglon etiqueta="Ya te pagó" valor={`−${plata(datos.cobrado)}`} />
                    )}
                  </>
                )}
                <div className="flex justify-between border-t border-slate-200 dark:border-slate-800 pt-2">
                  <dt className="font-semibold text-slate-800 dark:text-slate-200">
                    A devolver
                  </dt>
                  <dd className="tabular text-lg font-bold text-brand-700 dark:text-brand-300">
                    {plata(datos.aDevolver)}
                  </dd>
                </div>
              </>
            )}

            <Renglon etiqueta="Inicio" valor={formatFecha(prestamo.fecha_inicio)} />
            {vigente ? (
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Vence</dt>
                <dd
                  className={datos.vencido ? "font-semibold text-red-600 dark:text-red-400" : undefined}
                >
                  {formatFecha(prestamo.fecha_vencimiento)}
                  <span className="ml-1 text-xs text-slate-600 dark:text-slate-400">
                    ({textoVencimiento(datos.diasParaVencer)})
                  </span>
                </dd>
              </div>
            ) : (
              cierre && <Renglon etiqueta="Terminó" valor={formatFecha(cierre)} />
            )}
            {prestamo.observacion && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 text-slate-600 dark:text-slate-400">
                {prestamo.observacion}
              </div>
            )}
          </dl>
        </section>

        {pendientes.length > 0 && (
          <div className="mt-4">
            <CronogramaPlan
              cuotas={pendientes}
              titulo={
                pendientes.length === 1
                  ? "La cuota que le falta"
                  : `Las ${pendientes.length} cuotas que le faltan`
              }
            />
          </div>
        )}

        <section className="mt-5">
          <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            {esNuevo ? "Avisarle del préstamo" : "Mandarle el estado de cuenta"}
          </h2>
          <BotonesWhatsApp
            mensaje={mensaje}
            link={linkWhatsApp(telefono, mensaje)}
            etiqueta={telefono ? "Enviar por WhatsApp" : "Elegir contacto"}
          />
          {!telefono && (
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              Este cliente no tiene WhatsApp cargado.{" "}
              <Link
                href={`/clientes/${prestamo.cliente_id}/editar`}
                className="underline"
              >
                Agregarlo
              </Link>
            </p>
          )}
        </section>

        {vigente && (
          <section className="mt-6">
            <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">Registrar un cobro</h2>
            <FormularioPago prestamo={prestamo} datos={datos} />

            {esMensual && (
              <form action={capitalizarPrestamo} className="mt-3">
                <input type="hidden" name="id" value={prestamo.id} />
                <BotonConfirmar
                  pregunta={`¿Sumar ${plata(datos.interes)} de interés al capital? Va a pasar a deber ${plata(datos.capital + datos.interes)}.`}
                  className="w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/30 px-4 py-3 text-left active:bg-amber-100 dark:active:bg-amber-900/50"
                >
                  <span className="block text-sm font-semibold text-amber-900 dark:text-amber-200">
                    No pagó este mes
                  </span>
                  <span className="block text-xs text-amber-700 dark:text-amber-400">
                    El interés de {plata(datos.interes)} se suma al capital: pasa a
                    deber {plata(datos.capital + datos.interes)} y corre otro mes
                  </span>
                </BotonConfirmar>
              </form>
            )}
          </section>
        )}

        {comprobante && (
          <section className="mt-6">
            <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              Comprobante del último cobro
            </h2>
            <BotonesWhatsApp
              mensaje={comprobante}
              link={linkWhatsApp(telefono, comprobante)}
              etiqueta={telefono ? "Mandar comprobante" : "Elegir contacto"}
            />
          </section>
        )}

        <section className="mt-6">
          <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            Historial
            {datos.cobrado > 0 && (
              <span className="ml-2 font-normal text-slate-600 dark:text-slate-400">
                cobrado {plata(datos.cobrado)}
              </span>
            )}
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {movimientos.map((movimiento) => (
              <li
                key={movimiento.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {movimiento.titulo}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {formatFecha(movimiento.fecha)}
                    {movimiento.entro > 0 && movimiento.nota ? ` · ${movimiento.nota}` : ""}
                    {movimiento.ganancia > 0 && ` · ganaste ${plata(movimiento.ganancia)}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {movimiento.entro > 0 ? (
                    <>
                      <span className="tabular text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        {plata(movimiento.entro)}
                      </span>
                      <form action={borrarPago}>
                        <input type="hidden" name="id" value={movimiento.id} />
                        <BotonConfirmar
                          pregunta={`¿Borrar «${movimiento.titulo}» de ${plata(movimiento.entro)} del ${formatFecha(movimiento.fecha)}? El préstamo vuelve a como estaba antes.`}
                          className={claseBotonChico}
                        >
                          Borrar
                        </BotonConfirmar>
                      </form>
                    </>
                  ) : movimiento.sumado > 0 ? (
                    <>
                      <span className="tabular text-sm font-bold text-amber-800 dark:text-amber-300">
                        +{plata(movimiento.sumado)}
                      </span>
                      {vigente && movimiento.id === ultimaSuma && (
                        <form action={deshacerCapitalizar}>
                          <input type="hidden" name="id" value={prestamo.id} />
                          <BotonConfirmar
                            pregunta={`¿Deshacer? Se le sacan ${plata(movimiento.sumado)} de la deuda y el vencimiento vuelve un mes atrás.`}
                            className={claseBotonChico}
                          >
                            Deshacer
                          </BotonConfirmar>
                        </form>
                      )}
                    </>
                  ) : (
                    <span className="tabular text-sm font-bold text-slate-900 dark:text-slate-100">
                      −{plata(movimiento.salio)}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <details className="mt-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-600 dark:text-slate-400">
            Borrar este préstamo
          </summary>
          <form action={borrarPrestamo} className="border-t border-slate-100 dark:border-slate-800 px-4 py-4">
            <input type="hidden" name="id" value={prestamo.id} />
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Se borra el préstamo de {nombre}
              {prestamo.pagos.length > 0 && (
                <>
                  {" "}
                  y sus {prestamo.pagos.length} cobro
                  {prestamo.pagos.length === 1 ? "" : "s"} por{" "}
                  <strong>{plata(datos.cobrado)}</strong>
                </>
              )}
              . No se puede deshacer.
            </p>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              Si lo que querés es corregir un cobro mal cargado, borralo desde el
              historial de acá arriba y el préstamo se acomoda solo.
            </p>
            <BotonConfirmar
              pregunta={`¿Borrar el préstamo de ${nombre} y sus ${prestamo.pagos.length} cobro(s)? No se puede deshacer.`}
              className="mt-3 w-full rounded-xl border border-red-300 dark:border-red-800 px-4 py-2.5 text-sm font-semibold text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-900/30"
            >
              Borrar definitivamente
            </BotonConfirmar>
          </form>
        </details>
      </main>
    </>
  );
}

const claseBotonChico =
  "rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 active:bg-slate-100 dark:active:bg-slate-800";

function Renglon({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-600 dark:text-slate-400">{etiqueta}</dt>
      <dd className="tabular font-medium">{valor}</dd>
    </div>
  );
}
