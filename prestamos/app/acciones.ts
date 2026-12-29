"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { armarPrestamo } from "@/lib/armado";
import {
  aplicarPago,
  capitalizarYAnotar,
  deshacerCapitalizacion,
  pesos,
  quedaCerrado,
  resumen,
  revertirPago,
  tasaImplicita,
} from "@/lib/calc";
import { esFecha, hoyISO } from "@/lib/fechas";
import { nombreCoincide, parsearPesos, parsearTasa } from "@/lib/parseo";
import { primerVencimientoPara, vencimientoEsperado } from "@/lib/revision";
import type { TipoPago } from "@/lib/types";

export type Resultado = { error: string } | undefined;

async function sesion() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, ownerId: user.id };
}

/**
 * La base todavía no tiene lo que agrega la migración 0008.
 *
 * La app se publica sola y la migración se corre a mano, así que hay un rato en
 * el que las dos no coinciden. En ese rato todo lo de siempre tiene que seguir
 * andando, y lo nuevo tiene que decir qué falta en vez de fallar raro.
 */
const FALTA_MIGRACION =
  "Para esto falta actualizar la base: corré 0008_planes_e_historial.sql en Supabase y probá de nuevo.";

function faltaColumna(error: { code?: string } | null): boolean {
  return error?.code === "PGRST204" || error?.code === "42703";
}

function refrescar() {
  revalidatePath("/", "layout");
}

// ------------------------------------------------------------------ clientes

export async function crearCliente(
  _previo: Resultado,
  datos: FormData
): Promise<Resultado> {
  const nombre = String(datos.get("nombre") ?? "").trim();
  if (!nombre) return { error: "Poné el nombre del cliente." };

  const { supabase, ownerId } = await sesion();
  const { error } = await supabase.from("clientes").insert({
    owner_id: ownerId,
    nombre,
    telefono: String(datos.get("telefono") ?? "").trim() || null,
    notas: String(datos.get("notas") ?? "").trim() || null,
  });

  if (error) return { error: `No se pudo guardar: ${error.message}` };

  refrescar();
  redirect("/clientes");
}

export async function editarCliente(
  _previo: Resultado,
  datos: FormData
): Promise<Resultado> {
  const id = String(datos.get("id") ?? "");
  const nombre = String(datos.get("nombre") ?? "").trim();
  if (!nombre) return { error: "Poné el nombre del cliente." };

  const { supabase } = await sesion();
  const { error } = await supabase
    .from("clientes")
    .update({
      nombre,
      telefono: String(datos.get("telefono") ?? "").trim() || null,
      notas: String(datos.get("notas") ?? "").trim() || null,
    })
    .eq("id", id);

  if (error) return { error: `No se pudo guardar: ${error.message}` };

  refrescar();
  redirect(`/clientes/${id}`);
}

/**
 * Borra un cliente y, con él, todos sus préstamos y pagos.
 *
 * Pide escribir el nombre a mano. La confirmación va acá y no en un cartel del
 * navegador a propósito: un cartel se puede saltear con un toque apurado, y
 * esto no se puede deshacer.
 */
export async function borrarCliente(
  _previo: Resultado,
  datos: FormData
): Promise<Resultado> {
  const id = String(datos.get("id") ?? "");
  const escrito = String(datos.get("confirmacion") ?? "").trim();

  const { supabase } = await sesion();

  const { data: cliente } = await supabase
    .from("clientes")
    .select("nombre")
    .eq("id", id)
    .maybeSingle();
  if (!cliente) return { error: "No se encontró el cliente." };

  if (!nombreCoincide(escrito, cliente.nombre)) {
    return {
      error: `Para borrarlo, escribí su nombre tal cual: ${cliente.nombre}`,
    };
  }

  const { error } = await supabase.from("clientes").delete().eq("id", id);
  if (error) return { error: `No se pudo borrar: ${error.message}` };

  refrescar();
  redirect("/clientes");
}

// ----------------------------------------------------------------- préstamos

export async function crearPrestamo(
  _previo: Resultado,
  datos: FormData
): Promise<Resultado> {
  const clienteId = String(datos.get("cliente_id") ?? "");
  if (!clienteId) return { error: "Elegí a qué cliente le prestás." };

  // El mismo armado que usó la pantalla para mostrar «Así queda».
  const armado = armarPrestamo((campo) => {
    const valor = datos.get(campo);
    return typeof valor === "string" ? valor : null;
  });
  if (armado.error !== undefined) return { error: armado.error };

  const { supabase, ownerId } = await sesion();
  const { primer_vencimiento, ...fila } = armado.fila;
  const base = {
    owner_id: ownerId,
    cliente_id: clienteId,
    ...fila,
    observacion: String(datos.get("observacion") ?? "").trim() || null,
  };
  const insertar = (valores: Record<string, unknown>) =>
    supabase.from("prestamos").insert(valores).select("id").single();

  let { data, error } = await insertar(
    primer_vencimiento ? { ...base, primer_vencimiento } : base
  );

  if (faltaColumna(error)) {
    // Un plazo de varios meses ya se podía cargar antes de la 0008: se guarda
    // igual, sin la anotación. Una fecha elegida a mano, en cambio, sin anotarla
    // quedaría marcada como un error en la revisión de vencimientos.
    if (armado.fechaPactada) return { error: FALTA_MIGRACION };
    ({ data, error } = await insertar(base));
  }

  if (error?.code === "23514" && fila.frecuencia?.startsWith("cada-")) {
    return { error: FALTA_MIGRACION };
  }
  if (error || !data) return { error: `No se pudo guardar: ${error?.message ?? ""}` };

  refrescar();
  redirect(`/prestamos/${data.id}?nuevo=1`);
}

/**
 * Corrige un préstamo ya cargado sin tocar sus cobros.
 *
 * Se editan los números y las fechas, no la modalidad: cambiarla con cobros
 * registrados dejaría un historial que no se corresponde con el plan. El
 * vencimiento se edita a mano en vez de recalcularse, porque en los préstamos
 * con interés mensual ya se corrió con cada renovación.
 */
export async function editarPrestamo(
  _previo: Resultado,
  datos: FormData
): Promise<Resultado> {
  const id = String(datos.get("id") ?? "");
  const capital = parsearPesos(String(datos.get("capital")));
  if (capital == null || capital <= 0) return { error: "Poné el monto prestado." };

  const { supabase } = await sesion();

  const { data: previo } = await supabase
    .from("prestamos")
    .select("*, pagos (*)")
    .eq("id", id)
    .maybeSingle();
  if (!previo) return { error: "No se encontró el préstamo." };

  const tasa = parsearTasa(String(datos.get("tasa"))) ?? 0;
  const cuotas = Number(datos.get("cuotas") ?? 0) || null;
  const cuotaMonto = parsearPesos(String(datos.get("cuota_monto")));
  const esPlan = previo.modalidad !== "mensual";

  if (esPlan && (!cuotas || !cuotaMonto || cuotaMonto <= 0)) {
    return { error: "Poné la cantidad de cuotas y cuánto es cada una." };
  }

  // Con un total pactado que no divide justo (130.000 en 3), cuota por cantidad
  // da un peso de menos. Si no se tocó el plan, el total tampoco se toca: antes,
  // corregir una observación le cambiaba la deuda.
  const mismoPlan =
    cuotas === previo.cuotas_total && pesos(cuotaMonto ?? 0) === pesos(previo.cuota_monto ?? 0);
  const total = !esPlan
    ? null
    : mismoPlan && previo.total_a_devolver
      ? pesos(previo.total_a_devolver)
      : pesos(pesos(cuotaMonto ?? 0) * (cuotas ?? 1));
  const cambioLaPlata = !mismoPlan || pesos(capital) !== pesos(previo.capital_inicial);
  if (cambioLaPlata && total != null && total < pesos(capital)) {
    return { error: "Con esas cuotas te devuelve menos de lo que prestaste. Revisá los números." };
  }

  const inicio = String(datos.get("fecha_inicio") || previo.fecha_inicio);
  const vencimiento = String(datos.get("fecha_vencimiento") || previo.fecha_vencimiento);
  if (!esFecha(inicio) || !esFecha(vencimiento)) return { error: "Revisá las fechas." };

  // El capital que sigue debiendo se mueve lo mismo que el prestado, así no se
  // pierden las entregas a cuenta que ya estaban registradas.
  const diferencia = pesos(capital) - pesos(previo.capital_inicial);
  const vigente = previo.estado === "vigente";
  const capitalActual = vigente
    ? Math.max(0, pesos(previo.capital_actual + diferencia))
    : previo.capital_actual;

  // Si con el plan corregido lo que ya pagó alcanza, está terminado: dejarlo
  // abierto lo mostraría vencido debiendo cero.
  const terminado =
    vigente &&
    quedaCerrado({ modalidad: previo.modalidad, total_a_devolver: total }, previo.pagos ?? []);

  const cambios = {
    capital_inicial: pesos(capital),
    capital_actual: terminado ? 0 : capitalActual,
    ...(terminado ? { estado: "pagado" as const } : {}),
    tasa_mensual: total != null ? Math.min(999.999, tasaImplicita(capital, total)) : tasa,
    fecha_inicio: inicio,
    fecha_vencimiento: vencimiento,
    cuotas_total: esPlan ? cuotas : null,
    cuota_monto: esPlan ? pesos(cuotaMonto ?? 0) : null,
    total_a_devolver: total,
    observacion: String(datos.get("observacion") ?? "").trim() || null,
  };
  const guardar = (valores: Record<string, unknown>) =>
    supabase.from("prestamos").update(valores).eq("id", id);

  // Mover el vencimiento a mano es una decisión: el calendario se acomoda a esa
  // fecha, y la revisión de Ajustes no la vuelve a marcar como corrida.
  let { error } = await guardar(
    vencimiento !== previo.fecha_vencimiento
      ? {
          ...cambios,
          primer_vencimiento: primerVencimientoPara({ ...previo, ...cambios }, vencimiento),
        }
      : cambios
  );
  if (faltaColumna(error)) ({ error } = await guardar(cambios));

  if (error) return { error: `No se pudo guardar: ${error.message}` };

  refrescar();
  redirect(`/prestamos/${id}`);
}

export async function borrarPrestamo(datos: FormData) {
  const id = String(datos.get("id") ?? "");
  const { supabase } = await sesion();
  await supabase.from("prestamos").delete().eq("id", id);
  refrescar();
  redirect("/prestamos");
}

/**
 * No pagó el interés del mes: ese interés pasa a formar parte del capital y
 * arranca otro período. Desde acá en más el interés se calcula sobre el
 * capital nuevo, más grande.
 */
export async function capitalizarPrestamo(datos: FormData) {
  const id = String(datos.get("id") ?? "");
  const { supabase } = await sesion();

  const { data: prestamo } = await supabase
    .from("prestamos")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!prestamo || prestamo.estado !== "vigente") return;

  const { capitalizaciones, ...cambios } = capitalizarYAnotar(prestamo, hoyISO());
  const guardar = (valores: Record<string, unknown>) =>
    supabase.from("prestamos").update(valores).eq("id", id);

  const { error } = await guardar({ ...cambios, capitalizaciones });
  // Sin la migración 0008 se suma igual, como siempre; lo que falta es la anotación.
  if (faltaColumna(error)) await guardar(cambios);
  refrescar();
}

/** Deshace el último «no pagó este mes», si se tocó por error. */
export async function deshacerCapitalizar(datos: FormData) {
  const id = String(datos.get("id") ?? "");
  const { supabase } = await sesion();

  const { data: prestamo } = await supabase
    .from("prestamos")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!prestamo) return;

  const cambios = deshacerCapitalizacion(prestamo);
  if (cambios) await supabase.from("prestamos").update(cambios).eq("id", id);
  refrescar();
}

// --------------------------------------------------------------------- pagos

export async function registrarPago(
  _previo: Resultado,
  datos: FormData
): Promise<Resultado> {
  const prestamoId = String(datos.get("prestamo_id") ?? "");
  const tipo = String(datos.get("tipo") ?? "") as TipoPago;
  const fecha = String(datos.get("fecha") || hoyISO());
  if (!esFecha(fecha)) return { error: "Revisá la fecha del pago." };
  const nota = String(datos.get("nota") ?? "").trim() || null;

  const { supabase, ownerId } = await sesion();

  const { data: prestamo } = await supabase
    .from("prestamos")
    .select("*, pagos (*)")
    .eq("id", prestamoId)
    .maybeSingle();
  if (!prestamo) return { error: "No se encontró el préstamo." };

  const datosPrestamo = resumen(prestamo, prestamo.pagos ?? [], hoyISO());

  // Cada tipo de cobro tiene un monto natural; el formulario solo lo pisa
  // cuando el cliente entregó otra cosa.
  const montoSugerido: Record<TipoPago, number> = {
    interes: datosPrestamo.interes,
    capital: 0,
    cuota: datosPrestamo.proximoCobro,
    total: datosPrestamo.aDevolver,
  };
  const monto = parsearPesos(String(datos.get("monto"))) ?? montoSugerido[tipo];

  if (!monto || pesos(monto) <= 0) return { error: "Poné cuánto te pagó." };
  if (prestamo.estado !== "vigente") {
    return { error: "Este préstamo ya está cerrado: no se le puede cargar otro cobro." };
  }

  const { error } = await supabase.from("pagos").insert({
    owner_id: ownerId,
    prestamo_id: prestamoId,
    fecha,
    monto: pesos(monto),
    tipo,
    nota,
  });
  if (error) return { error: `No se pudo guardar el pago: ${error.message}` };

  const cambios = aplicarPago(
    prestamo,
    { tipo, monto: pesos(monto) },
    prestamo.pagos ?? []
  );

  if (Object.keys(cambios).length > 0) {
    const { error: fallo } = await supabase
      .from("prestamos")
      .update(cambios)
      .eq("id", prestamoId);
    if (fallo) {
      refrescar();
      return {
        error: `El cobro se guardó, pero el préstamo no se actualizó (${fallo.message}). Borrá el cobro y cargalo de nuevo.`,
      };
    }
  }

  refrescar();
  return undefined;
}

/**
 * Registra el cobro de siempre —la cuota del plan, o el interés del mes— desde
 * la lista de cobranza, sin abrir el préstamo. El monto lo pone `registrarPago`
 * a partir del plan; acá solo se le dice de qué préstamo se trata.
 */
export async function cobrarRapido(datos: FormData) {
  await registrarPago(undefined, datos);
}

export async function borrarPago(datos: FormData) {
  const id = String(datos.get("id") ?? "");
  const { supabase } = await sesion();

  // Antes de borrarlo hay que saber qué era, porque el préstamo quedó tocado:
  // el vencimiento corrido, el capital bajado o el plan dado por pagado. Borrar
  // la fila sola deja el cronograma desfasado y la proyección da cualquier cosa.
  const { data: pago } = await supabase
    .from("pagos")
    .select("id, prestamo_id, monto, tipo")
    .eq("id", id)
    .maybeSingle();
  if (!pago) return;

  const { data: prestamo } = await supabase
    .from("prestamos")
    .select("*, pagos(*)")
    .eq("id", pago.prestamo_id)
    .maybeSingle();

  const { error } = await supabase.from("pagos").delete().eq("id", id);
  if (error) return;

  if (prestamo) {
    const restantes = (prestamo.pagos ?? []).filter(
      (otro: { id: string }) => otro.id !== id
    );
    const cambios = revertirPago(prestamo, pago, restantes);
    if (Object.keys(cambios).length > 0) {
      await supabase.from("prestamos").update(cambios).eq("id", pago.prestamo_id);
    }
  }

  refrescar();
}

// ---------------------------------------------------------------- plantillas

export async function guardarPlantillas(
  _previo: Resultado,
  datos: FormData
): Promise<Resultado> {
  const { supabase, ownerId } = await sesion();

  // Los campos llegan como "estado_cuenta.semanal". Solo se guarda lo que
  // tiene texto: lo vacío vuelve al texto de fábrica.
  const plantillas: Record<string, Record<string, string>> = {};
  for (const [campo, valor] of datos.entries()) {
    if (!campo.includes(".")) continue;
    const [tipo, modalidad] = campo.split(".");
    const texto = String(valor).trim();
    if (!texto) continue;
    plantillas[tipo] = { ...plantillas[tipo], [modalidad]: texto };
  }

  const { error } = await supabase.from("ajustes").upsert({
    owner_id: ownerId,
    plantillas,
    actualizado_at: new Date().toISOString(),
  });

  if (error) return { error: `No se pudo guardar: ${error.message}` };

  refrescar();
  return undefined;
}

// ----------------------------------------------------------------- revision

/**
 * Pone el vencimiento donde corresponde según los cobros registrados.
 *
 * Los préstamos que se cargaron antes del arreglo de borrar cobros quedaron
 * corridos: cada cobro borrado les dejó el vencimiento un período adelantado.
 * Esto no lo hace solo, se confirma uno por uno desde Ajustes.
 */
export async function corregirVencimiento(datos: FormData) {
  const id = String(datos.get("id") ?? "");
  const { supabase } = await sesion();

  const { data: prestamo } = await supabase
    .from("prestamos")
    .select("*, cliente:clientes (id, nombre, telefono), pagos (*)")
    .eq("id", id)
    .maybeSingle();
  const esperado = prestamo ? vencimientoEsperado(prestamo) : null;
  if (!esperado) return;

  await supabase.from("prestamos").update({ fecha_vencimiento: esperado }).eq("id", id);

  refrescar();
}

// ---------------------------------------------------------------- apariencia

/** Guarda el tema y la tipografía elegidos. */
export async function guardarApariencia(datos: FormData) {
  const { supabase, ownerId } = await sesion();

  await supabase.from("ajustes").upsert({
    owner_id: ownerId,
    tema: String(datos.get("tema") ?? "claro"),
    fuente: String(datos.get("fuente") ?? "sistema"),
    actualizado_at: new Date().toISOString(),
  });

  refrescar();
}

// --------------------------------------------------------------------- salir

export async function cerrarSesion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
