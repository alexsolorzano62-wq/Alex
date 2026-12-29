import { calcularPlan, pesos, tasaImplicita } from "@/lib/calc";
import { esFecha, sumarMeses } from "@/lib/fechas";
import { parsearPesos, parsearTasa } from "@/lib/parseo";
import {
  datosFrecuencia,
  esFrecuencia,
  frecuenciaCadaDias,
  MAX_DIAS,
  siguienteVencimiento,
} from "@/lib/periodos";
import type { Frecuencia, Modalidad, Prestamo } from "@/lib/types";

/** Cómo se le pone precio a un plan personalizado. */
export type Precio = "mes" | "plan" | "total" | "cuota";

export const PRECIOS: { valor: Precio; titulo: string; detalle: string }[] = [
  { valor: "mes", titulo: "% por mes", detalle: "La tasa se cobra por cada mes que dura el plan" },
  { valor: "plan", titulo: "% del plan", detalle: "La tasa se cobra una sola vez, dure lo que dure" },
  { valor: "total", titulo: "Total cerrado", detalle: "Ponés cuánto devuelve y la cuota sale sola" },
  { valor: "cuota", titulo: "Cuota fija", detalle: "Ponés cuánto paga cada vez y el total sale solo" },
];

/** A cuánto se puede redondear la cuota. */
export const REDONDEOS = [1, 10, 100, 500, 1000];

/** Más que esto no es un plan: es un error de tipeo. */
export const MAX_CUOTAS = 500;

/** Lo que entra en la columna `tasa_mensual`: tres dígitos y tres decimales. */
const MAX_TASA = 999.999;
const tasaDeColumna = (tasa: number) => Math.round(tasa * 1000) / 1000;

const MODALIDADES: Modalidad[] = ["mensual", "cuotas", "semanal", "personalizado"];

/** Las columnas de `prestamos` que salen del formulario. */
export type FilaNueva = Pick<
  Prestamo,
  | "modalidad"
  | "capital_inicial"
  | "capital_actual"
  | "tasa_mensual"
  | "fecha_inicio"
  | "fecha_vencimiento"
  | "cuotas_total"
  | "frecuencia"
  | "cuota_monto"
  | "total_a_devolver"
> & { primer_vencimiento: string | null };

export type Armado =
  | { error: string; fila?: undefined }
  | {
      error?: undefined;
      fila: FilaNueva;
      /** Lo que gana si paga todo: el interés del mes, o el del plan. */
      interes: number;
      /** Interés más capital. */
      total: number;
      /** El vencimiento se eligió a mano. */
      fechaPactada: boolean;
    };

/** Un número entero escrito a mano: «12», pero no «12,5» ni «doce». */
function entero(texto: string | null | undefined): number | null {
  const limpio = (texto ?? "").trim();
  return /^\d{1,6}$/.test(limpio) ? Number(limpio) : null;
}

/** La frecuencia que quedó elegida, o null si falta poner cada cuántos días. */
function leerFrecuencia(campo: Lector): Frecuencia | null {
  const elegida = campo("frecuencia") || "mensual";
  if (elegida === "dias") {
    const dias = entero(campo("cada_dias"));
    return dias && dias <= MAX_DIAS ? frecuenciaCadaDias(dias) : null;
  }
  return esFrecuencia(elegida) ? elegida : null;
}

/** De dónde se leen los campos: el estado de la pantalla o el FormData. */
export type Lector = (campo: string) => string | null | undefined;

/**
 * Convierte lo que se cargó en el formulario en el préstamo que se guarda.
 *
 * Lo usan los dos lados: la pantalla, para mostrar cómo queda mientras se
 * escribe, y el servidor, para guardarlo. Es a propósito el mismo código: lo que
 * se ve antes de tocar «Guardar» es exactamente lo que se guarda.
 */
export function armarPrestamo(campo: Lector): Armado {
  const modalidad = MODALIDADES.find((valor) => valor === campo("modalidad"));
  if (!modalidad) return { error: "Elegí cómo lo devuelve." };

  const capital = pesos(parsearPesos(campo("capital")) ?? 0);
  if (capital <= 0) return { error: "Poné el monto prestado." };

  const inicio = campo("fecha_inicio");
  if (!esFecha(inicio)) return { error: "Poné la fecha de inicio." };

  const escrita = parsearTasa(campo("tasa"));
  // Se calcula con la tasa ya redondeada como la guarda la base, para que lo que
  // se ve acá no difiera en un peso de lo que se lee después.
  const tasa = escrita == null ? null : tasaDeColumna(escrita);
  const tasaValida = tasa != null && tasa >= 0;
  if (tasaValida && tasa > MAX_TASA) return { error: "Esa tasa es demasiado alta: revisala." };

  // --- El interés mensual no tiene cuotas: se resuelve aparte.
  if (modalidad === "mensual") {
    if (!tasaValida) return { error: "Poné la tasa mensual." };

    const plan = calcularPlan({ modalidad, capital, tasa });
    return cerrar(campo, inicio, "mensual", plan, {
      modalidad,
      capital_inicial: capital,
      capital_actual: capital,
      tasa_mensual: tasa,
      cuotas_total: null,
      frecuencia: null,
      cuota_monto: null,
      total_a_devolver: null,
    });
  }

  // --- Los planes: cuántas cuotas y cada cuánto.
  // Cada modalidad tiene su campo: compartir uno haría que las 16 semanas de un
  // plan se conviertan en 16 meses al cambiar de idea.
  const cantidad = entero(
    modalidad === "cuotas"
      ? campo("cuotas")
      : modalidad === "personalizado"
        ? campo("cantidad")
        : campo("semanas") === "otro"
          ? campo("semanas_otro")
          : campo("semanas")
  );
  if (!cantidad) {
    return {
      error:
        modalidad === "semanal"
          ? "Poné en cuántas semanas lo devuelve."
          : "Poné en cuántas cuotas lo devuelve.",
    };
  }
  if (cantidad > MAX_CUOTAS) {
    return { error: `Son demasiadas cuotas: el máximo es ${MAX_CUOTAS}.` };
  }

  const frecuencia =
    modalidad === "semanal"
      ? "semanal"
      : modalidad === "cuotas"
        ? "mensual"
        : leerFrecuencia(campo);
  if (!frecuencia) return { error: `Poné cada cuántos días paga, de 1 a ${MAX_DIAS}.` };

  // --- El precio. Cada forma mira solo su campo: si quedó algo escrito en otro
  // de antes de cambiar de idea, no tiene que colarse en la cuenta.
  const cuotaManual = parsearPesos(campo("cuota_manual"));
  const totalManual = parsearPesos(campo("total_manual"));
  let plan: ReturnType<typeof calcularPlan>;

  if (modalidad === "semanal") {
    plan = calcularPlan({ modalidad, capital, tasa: 0, cuotas: cantidad, cuotaManual });
    if (!plan.cuotaMonto) return { error: "Poné de cuánto es la cuota semanal." };
  } else if (modalidad === "cuotas") {
    if (!totalManual && !tasaValida) return { error: "Poné la tasa o el total a devolver." };
    plan = calcularPlan({ modalidad, capital, tasa: tasa ?? 0, cuotas: cantidad, totalManual });
  } else {
    const precio = PRECIOS.find(({ valor }) => valor === campo("precio"))?.valor ?? "mes";
    const base = { modalidad, capital, frecuencia, cuotas: cantidad };

    if (precio === "total") {
      if (!totalManual) return { error: "Poné el total que devuelve." };
      plan = calcularPlan({ ...base, tasa: 0, totalManual });
    } else if (precio === "cuota") {
      if (!cuotaManual) return { error: "Poné de cuánto es cada cuota." };
      plan = calcularPlan({ ...base, tasa: 0, cuotaManual });
    } else {
      if (!tasaValida) return { error: "Poné la tasa." };
      const redondeo = REDONDEOS.find((valor) => String(valor) === campo("redondeo")) ?? 100;
      plan = calcularPlan({ ...base, tasa, tasaPor: precio, redondeo });
    }
  }

  // Casi siempre es un cero de menos. Prestar a pérdida no es un plan.
  if (plan.total < capital) {
    return {
      error: `Así te devuelve $${plan.total.toLocaleString("es-AR")}, menos de los $${capital.toLocaleString("es-AR")} que prestás. Revisá los números.`,
    };
  }

  return cerrar(campo, inicio, frecuencia, plan, {
    modalidad,
    capital_inicial: capital,
    capital_actual: capital,
    tasa_mensual: Math.min(MAX_TASA, tasaDeColumna(tasaImplicita(capital, plan.total))),
    cuotas_total: cantidad,
    frecuencia,
    cuota_monto: plan.cuotaMonto,
    total_a_devolver: plan.total,
  });
}

/**
 * El primer vencimiento si no se pacta otro: un período después del inicio, o
 * el plazo elegido en el interés mensual. Null mientras falten datos.
 */
export function vencimientoDeSiempre(campo: Lector): string | null {
  const inicio = campo("fecha_inicio");
  if (!esFecha(inicio)) return null;

  switch (campo("modalidad")) {
    case "mensual":
      return sumarMeses(inicio, Math.max(1, entero(campo("plazo_meses")) ?? 1));
    case "semanal":
      return siguienteVencimiento(inicio, "semanal");
    case "cuotas":
      return siguienteVencimiento(inicio, "mensual");
    default: {
      const frecuencia = leerFrecuencia(campo);
      return frecuencia ? siguienteVencimiento(inicio, frecuencia) : null;
    }
  }
}

/** Le pone las fechas, que se resuelven igual en todas las modalidades. */
function cerrar(
  campo: Lector,
  inicio: string,
  frecuencia: Frecuencia,
  plan: { interes: number; total: number },
  resto: Omit<FilaNueva, "fecha_inicio" | "fecha_vencimiento" | "primer_vencimiento">
): Armado {
  const escrito = campo("primer_vencimiento");
  if (escrito && !esFecha(escrito)) return { error: "Revisá la fecha del primer vencimiento." };

  const deSiempre = vencimientoDeSiempre(campo) ?? siguienteVencimiento(inicio, frecuencia);
  const vencimiento = escrito || deSiempre;
  if (vencimiento < inicio) {
    return { error: "El primer vencimiento no puede ser antes de la fecha de inicio." };
  }

  return {
    interes: plan.interes,
    total: plan.total,
    fechaPactada: vencimiento !== deSiempre,
    fila: {
      ...resto,
      fecha_inicio: inicio,
      fecha_vencimiento: vencimiento,
      // Solo se anota cuando no es lo de siempre: lo de siempre se deduce.
      primer_vencimiento:
        vencimiento === siguienteVencimiento(inicio, frecuencia) ? null : vencimiento,
    },
  };
}

/** Cuántos meses de interés son: seis cuotas semanales son un mes y medio. */
export function mesesDelPlan(cantidad: number, frecuencia: Frecuencia): number {
  return cantidad / datosFrecuencia(frecuencia).porMes;
}
