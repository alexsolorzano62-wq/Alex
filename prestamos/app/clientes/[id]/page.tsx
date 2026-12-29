import Link from "next/link";
import { notFound } from "next/navigation";
import Encabezado from "@/components/Encabezado";
import FilaPrestamo from "@/components/FilaPrestamo";
import BotonesWhatsApp from "@/components/BotonesWhatsApp";
import BorrarCliente from "@/components/BorrarCliente";
import CuentaCliente from "@/components/CuentaCliente";
import ListaMovimientos from "@/components/ListaMovimientos";
import { traerCliente, traerPlantillas, traerPrestamosDeCliente } from "@/lib/datos";
import { resolver } from "@/lib/agregados";
import { hoyISO, formatFecha } from "@/lib/fechas";
import { cuentaDe, movimientosDe } from "@/lib/historial";
import { linkWhatsApp, mensajeDe } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

export default async function ClientePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [cliente, prestamos, plantillas] = await Promise.all([
    traerCliente(id),
    traerPrestamosDeCliente(id),
    traerPlantillas(),
  ]);
  if (!cliente) notFound();

  const hoy = hoyISO();
  const resueltos = resolver(prestamos, hoy);
  const vigentes = resueltos.filter(({ prestamo }) => prestamo.estado === "vigente");
  // Los terminados, del más nuevo al más viejo: es un historial.
  const terminados = resueltos
    .filter(({ prestamo }) => prestamo.estado !== "vigente")
    .sort((a, b) => b.prestamo.fecha_inicio.localeCompare(a.prestamo.fecha_inicio));

  const cuenta = cuentaDe(resueltos);
  const movimientos = movimientosDe(prestamos);

  // Con un solo préstamo vigente se puede mandar su estado de cuenta directo.
  const unico = vigentes.length === 1 ? vigentes[0] : null;
  const mensaje = unico
    ? mensajeDe("estado_cuenta", unico.prestamo, unico.datos, cliente.nombre, hoy, {
        plantillas,
      })
    : null;

  return (
    <>
      <Encabezado subtitulo={cliente.nombre} />

      <main className="mx-auto max-w-lg px-4 pb-16 pt-4">
        <Link href="/clientes" className="text-sm text-slate-600 dark:text-slate-400">
          ← Volver
        </Link>

        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold">{cliente.nombre}</h1>
            {cliente.telefono && (
              <p className="text-sm text-slate-600 dark:text-slate-400">{cliente.telefono}</p>
            )}
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Cliente desde {formatFecha(cliente.created_at.slice(0, 10))}
            </p>
          </div>
          <Link
            href={`/clientes/${cliente.id}/editar`}
            className="shrink-0 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            Editar
          </Link>
        </div>

        {cliente.notas && (
          <p className="mt-3 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-2 text-sm text-slate-600 dark:text-slate-400">
            {cliente.notas}
          </p>
        )}

        {resueltos.length > 0 && <CuentaCliente cuenta={cuenta} />}

        {mensaje && (
          <section className="mt-5">
            <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">Estado de cuenta</h2>
            <BotonesWhatsApp
              mensaje={mensaje}
              link={linkWhatsApp(cliente.telefono, mensaje)}
              etiqueta={cliente.telefono ? "Enviar por WhatsApp" : "Elegir contacto"}
            />
          </section>
        )}

        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Préstamos vigentes
            </h2>
            <Link
              href={`/prestamos/nuevo?cliente=${cliente.id}`}
              className="text-xs font-medium text-brand-600 dark:text-brand-400"
            >
              + Nuevo préstamo
            </Link>
          </div>
          {vigentes.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-8 text-center text-sm text-slate-600 dark:text-slate-400">
              {resueltos.length === 0
                ? "Este cliente todavía no tiene préstamos."
                : "No tiene nada pendiente."}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {vigentes.map((item) => (
                <FilaPrestamo key={item.prestamo.id} {...item} conPlan />
              ))}
            </div>
          )}
        </section>

        {terminados.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              Préstamos terminados
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              {terminados.map((item) => (
                <FilaPrestamo key={item.prestamo.id} {...item} conPlan />
              ))}
            </div>
          </section>
        )}

        {movimientos.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              Historial
            </h2>
            <ListaMovimientos movimientos={movimientos} />
          </section>
        )}

        <BorrarCliente
          id={cliente.id}
          nombre={cliente.nombre}
          prestamos={resueltos.length}
          cobrado={cuenta.cobrado}
        />
      </main>
    </>
  );
}
