import { buscarCapitalizacion, capitalizadoSinAnotar, pesos } from "@/lib/calc";
import { diaDe, mesDe } from "@/lib/fechas";
import { correrVencimiento, diaPactado, frecuenciaDe, siguienteVencimiento } from "@/lib/periodos";
import type { Frecuencia, Modalidad, PrestamoConCliente } from "@/lib/types";

/** Un préstamo cuyo vencimiento guardado no coincide con sus cobros. */
export type Desfase = {
  prestamoId: string;
  cliente: string;
  modalidad: Modalidad;
  frecuencia: Frecuencia;
  /** La fecha que tiene guardada hoy. */
  guardado: string;
  /** La que le corresponde según los cobros registrados. */
  esperado: string;
  /** Cuántos períodos de más tiene. Negativo si le faltan. */
  periodos: number;
  /**
   * La fecha guardada cae justo en un vencimiento del plan. Cuando es `false`
   * no es un corrimiento: es una fecha puesta a mano, que puede estar bien.
   */
  enGrilla: boolean;
  cuotasPagadas: number;
  cuotasTotal: number | null;
  /**
   * En los planes la fecha se deduce con certeza: primer vencimiento, y uno más
   * por cada cuota cobrada. En el interés mensual, si no quedó guardado el
   * primer vencimiento, hay que suponer que el plazo original era de un mes, así
   * que puede dar un falso aviso si lo pactaste a dos o tres.
   */
  seguro: boolean;
};

/**
 * Cuántas veces se le corrió el vencimiento a un préstamo desde que se hizo.
 *
 * Null cuando no se puede saber: un interés mensual con meses sin pagar de
 * antes de que se anotaran, mezclados con entregas a cuenta.
 */
export function periodosCorridos(prestamo: PrestamoConCliente): number | null {
  const pagos = prestamo.pagos ?? [];

  if (prestamo.modalidad !== "mensual") {
    // La última cuota no corre la fecha: ver `aplicarPago`.
    const cuotas = pagos.filter((pago) => pago.tipo === "cuota").length;
    return Math.min(cuotas, Math.max(0, (prestamo.cuotas_total ?? 1) - 1));
  }

  const intereses = pagos.filter((pago) => pago.tipo === "interes").length;
  const anotadas = prestamo.capitalizaciones?.length ?? 0;

  const sinAnotar = capitalizadoSinAnotar(prestamo, pagos);
  if (sinAnotar === 0) return intereses + anotadas;
  if (anotadas > 0 || pagos.some((pago) => pago.tipo === "capital")) return null;

  const deducido = buscarCapitalizacion(
    prestamo.capital_inicial,
    prestamo.tasa_mensual,
    (capital) => pesos(capital - prestamo.capital_inicial) === sinAnotar
  );
  return deducido ? intereses + deducido.meses : null;
}

/**
 * La fecha de vencimiento que le corresponde a un préstamo por sus cobros.
 *
 * Es la cuenta que hace la app cada vez que registra un pago. Repetirla desde
 * cero sirve para detectar los préstamos que quedaron corridos —los que
 * perdieron el paso cuando borrar un cobro no revertía el vencimiento.
 *
 * Null si no se puede deducir con lo que hay guardado.
 */
export function vencimientoEsperado(prestamo: PrestamoConCliente): string | null {
  const periodos = periodosCorridos(prestamo);
  if (periodos == null) return null;

  const frecuencia = frecuenciaDe(prestamo);
  return prestamo.primer_vencimiento
    ? correrVencimiento(prestamo.primer_vencimiento, frecuencia, periodos)
    : correrVencimiento(prestamo.fecha_inicio, frecuencia, periodos + 1);
}

/**
 * El primer vencimiento que hay que guardar para que un préstamo venza en
 * `vencimiento` según los cobros que tiene.
 *
 * Cuando la fecha se corrige a mano es una decisión, no un desfase: el
 * calendario se reacomoda alrededor de ella y la revisión no vuelve a marcarla.
 * Null si es el de siempre, un período después del inicio.
 */
export function primerVencimientoPara(
  prestamo: PrestamoConCliente,
  vencimiento: string
): string | null {
  const periodos = periodosCorridos(prestamo);
  if (periodos == null) return prestamo.primer_vencimiento ?? null;

  const frecuencia = frecuenciaDe(prestamo);
  const primero = correrVencimiento(vencimiento, frecuencia, -periodos);
  return primero === siguienteVencimiento(prestamo.fecha_inicio, frecuencia)
    ? null
    : primero;
}

/**
 * Cuántos períodos hay de `desde` a `hasta`, y si `hasta` cae justo en uno.
 *
 * La distinción importa: un préstamo que perdió el paso al borrar un cobro
 * queda **exactamente** sobre otro vencimiento del plan. Una fecha que no cae
 * en ninguno se puso a mano, y decirle «adelantado 4 cuotas» sería inventar un
 * número: se la muestra como lo que es.
 */
function periodosEntre(
  desde: string,
  hasta: string,
  frecuencia: Frecuencia,
  dia: number
): { periodos: number; enGrilla: boolean } {
  if (desde === hasta) return { periodos: 0, enGrilla: true };

  const adelante = hasta > desde;
  const [origen, destino] = adelante ? [desde, hasta] : [hasta, desde];

  let fecha = origen;
  for (let pasos = 1; pasos <= 240; pasos++) {
    fecha = siguienteVencimiento(fecha, frecuencia, dia);
    if (fecha === destino) return { periodos: adelante ? pasos : -pasos, enGrilla: true };
    if (fecha > destino) return { periodos: adelante ? pasos : -pasos, enGrilla: false };
  }
  return { periodos: adelante ? 240 : -240, enGrilla: false };
}

/**
 * Las dos fechas son fin del mismo mes.
 *
 * Los préstamos del 29, 30 y 31 que pasaron por un febrero quedaron guardados en
 * el 28. No perdieron ninguna cuota: es el calendario, y no hay nada que revisar.
 */
function mismoFinDeMes(a: string, b: string): boolean {
  return mesDe(a) === mesDe(b) && diaDe(a) >= 28 && diaDe(b) >= 28;
}

/**
 * Los préstamos vigentes cuyo vencimiento no cierra con sus cobros.
 *
 * No los corrige: los muestra. La fecha se puede haber cambiado a mano a
 * propósito —una prórroga, un acuerdo—, así que cada uno se revisa y se decide.
 */
export function revisarVencimientos(prestamos: PrestamoConCliente[]): Desfase[] {
  const desfasados: Desfase[] = [];

  for (const prestamo of prestamos) {
    if (prestamo.estado !== "vigente") continue;

    const esperado = vencimientoEsperado(prestamo);
    if (esperado == null || esperado === prestamo.fecha_vencimiento) continue;

    const frecuencia = frecuenciaDe(prestamo);
    if (frecuencia === "mensual" && mismoFinDeMes(esperado, prestamo.fecha_vencimiento)) {
      continue;
    }

    const distancia = periodosEntre(
      esperado,
      prestamo.fecha_vencimiento,
      frecuencia,
      diaPactado(prestamo)
    );
    desfasados.push({
      prestamoId: prestamo.id,
      cliente: prestamo.cliente?.nombre ?? "Sin nombre",
      modalidad: prestamo.modalidad,
      frecuencia,
      guardado: prestamo.fecha_vencimiento,
      esperado,
      periodos: distancia.periodos,
      enGrilla: distancia.enGrilla,
      cuotasPagadas: (prestamo.pagos ?? []).filter((p) => p.tipo === "cuota").length,
      cuotasTotal: prestamo.cuotas_total,
      seguro: prestamo.modalidad !== "mensual" || prestamo.primer_vencimiento != null,
    });
  }

  return desfasados.sort(
    (a, b) => Math.abs(b.periodos) - Math.abs(a.periodos) || a.cliente.localeCompare(b.cliente)
  );
}
