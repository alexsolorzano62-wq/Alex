import { numerarCuotas, pesos, repartirCobros } from "@/lib/calc";
import { mesDe } from "@/lib/fechas";
import type { PrestamoResuelto } from "@/lib/agregados";
import type { Pago, PagoConDetalle, PrestamoConCliente, TipoPago } from "@/lib/types";

/** Cómo se llama cada cobro cuando no es una cuota numerada. */
export const NOMBRE_TIPO: Record<TipoPago, string> = {
  interes: "Interés del mes",
  capital: "Entrega a cuenta",
  cuota: "Cuota",
  total: "Saldó todo",
};

// ------------------------------------------------------------- movimientos

export type Movimiento = {
  id: string;
  fecha: string;
  tipo: "prestamo" | "capitalizacion" | TipoPago;
  titulo: string;
  nota: string | null;
  prestamoId: string;
  clienteId: string;
  cliente: string;
  /** Plata que salió de tu bolsillo. */
  salio: number;
  /** Plata que entró. De eso, `capital` tapa lo prestado y `ganancia` es tuya. */
  entro: number;
  capital: number;
  ganancia: number;
  /** Interés que se sumó a la deuda: no movió plata, pero cambia lo que debe. */
  sumado: number;
  /** Lo que no volvió, en el cobro con el que se cerró por menos de lo prestado. */
  perdido: number;
};

/**
 * Todo lo que pasó, en una sola línea de tiempo, del más nuevo al más viejo.
 *
 * Sale de los préstamos y sus cobros, no de un registro aparte: así el
 * historial no puede contar algo distinto de lo que muestran las fichas.
 */
export function movimientosDe(prestamos: PrestamoConCliente[]): Movimiento[] {
  const todos: (Movimiento & { orden: string })[] = [];

  for (const prestamo of prestamos) {
    const pagos = prestamo.pagos ?? [];
    const numeros = numerarCuotas(pagos);
    const reparto = repartirCobros(prestamo, pagos);

    const comun = {
      prestamoId: prestamo.id,
      clienteId: prestamo.cliente_id,
      cliente: prestamo.cliente?.nombre ?? "Sin nombre",
      nota: null,
      salio: 0,
      entro: 0,
      capital: 0,
      ganancia: 0,
      sumado: 0,
      perdido: 0,
    };

    // La pérdida se conoce recién el día que se cierra, así que va en ese cobro.
    const cierre = ultimoCobro(prestamo);
    const noVolvio =
      prestamo.capital_inicial - pagos.reduce((acc, pago) => acc + pesos(pago.monto), 0);

    // El `orden` desempata lo que cae el mismo día: primero se presta, después
    // se cobra, y los cobros van en el orden en que se cargaron.
    todos.push({
      ...comun,
      id: `prestamo-${prestamo.id}`,
      fecha: prestamo.fecha_inicio,
      orden: "0",
      tipo: "prestamo",
      titulo: "Le prestaste",
      nota: prestamo.observacion,
      salio: pesos(prestamo.capital_inicial),
    });

    (prestamo.capitalizaciones ?? []).forEach(({ fecha, interes }, i) => {
      todos.push({
        ...comun,
        id: `capitalizacion-${prestamo.id}-${i}`,
        fecha,
        orden: `1-${i}`,
        tipo: "capitalizacion",
        titulo: "No pagó: el interés se sumó al capital",
        sumado: pesos(interes),
      });
    });

    for (const pago of pagos) {
      const numero = numeros.get(pago.id);
      const parte = reparto.get(pago.id) ?? { capital: 0, ganancia: 0 };
      todos.push({
        ...comun,
        id: pago.id,
        fecha: pago.fecha,
        orden: `2-${pago.created_at}`,
        tipo: pago.tipo,
        titulo: numero
          ? nombreCuota(numero, prestamo.cuotas_total)
          : (NOMBRE_TIPO[pago.tipo] ?? pago.tipo),
        nota: pago.nota,
        entro: pesos(pago.monto),
        capital: parte.capital,
        ganancia: parte.ganancia,
        perdido: pago === cierre ? Math.max(0, pesos(noVolvio)) : 0,
      });
    }
  }

  return todos
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.orden.localeCompare(a.orden))
    .map(({ orden: _orden, ...movimiento }) => movimiento);
}

/**
 * «Cuota 3 de 16».
 *
 * Si en la última pagó menos, los cobros que siguen no son la «cuota 17 de 16»:
 * son el resto de esa.
 */
export function nombreCuota(numero: number, total: number | null): string {
  if (!total) return `Cuota ${numero}`;
  return numero > total ? "Resto del plan" : `Cuota ${numero} de ${total}`;
}

export type MesHistorial = {
  /** "2026-09" */
  mes: string;
  prestado: number;
  cobrado: number;
  ganancia: number;
  perdido: number;
  movimientos: Movimiento[];
};

/** Los movimientos agrupados por mes, del más nuevo al más viejo. */
export function historialPorMes(movimientos: Movimiento[]): MesHistorial[] {
  const meses = new Map<string, MesHistorial>();

  for (const movimiento of movimientos) {
    const clave = mesDe(movimiento.fecha);
    const mes = meses.get(clave) ?? {
      mes: clave,
      prestado: 0,
      cobrado: 0,
      ganancia: 0,
      perdido: 0,
      movimientos: [],
    };
    mes.prestado = pesos(mes.prestado + movimiento.salio);
    mes.cobrado = pesos(mes.cobrado + movimiento.entro);
    mes.ganancia = pesos(mes.ganancia + movimiento.ganancia);
    mes.perdido = pesos(mes.perdido + movimiento.perdido);
    mes.movimientos.push(movimiento);
    meses.set(clave, mes);
  }

  return [...meses.values()].sort((a, b) => b.mes.localeCompare(a.mes));
}

// ----------------------------------------------------------------- cuentas

/** El cobro con el que se terminó. Null si sigue abierto. */
function ultimoCobro(prestamo: PrestamoConCliente): Pago | null {
  if (prestamo.estado === "vigente") return null;
  return (prestamo.pagos ?? []).reduce<Pago | null>((ultimo, pago) => {
    if (!ultimo) return pago;
    const orden =
      pago.fecha.localeCompare(ultimo.fecha) ||
      pago.created_at.localeCompare(ultimo.created_at);
    return orden > 0 ? pago : ultimo;
  }, null);
}

/** El día en que se terminó: el del último cobro. Null si sigue abierto. */
export function fechaDeCierre(prestamo: PrestamoConCliente): string | null {
  return ultimoCobro(prestamo)?.fecha ?? null;
}

/** Qué pasó con la plata de uno o varios préstamos, desde el primer día. */
export type Cuenta = {
  prestamos: number;
  vigentes: number;
  cerrados: number;
  /** Todo lo que saliste a prestar, también en los que ya terminaron. */
  prestado: number;
  /** Todo lo que entró. Siempre `recuperado + ganancia`. */
  cobrado: number;
  recuperado: number;
  ganancia: number;
  /** De lo prestado, lo que todavía falta que vuelva de los vigentes. */
  faltaRecuperar: number;
  /** Lo que no volvió de préstamos que se cerraron por menos de lo prestado. */
  perdido: number;
  /** Lo que dejó esa plata hasta hoy: la ganancia menos lo que se perdió. */
  resultado: number;
  /** Lo que falta cobrar de los vigentes, con su interés. */
  porCobrar: number;
  /** Lo que te deja en total si paga todo lo que debe hoy. */
  gananciaAlTerminar: number;
  /** El resultado de hoy sobre lo prestado, en porcentaje. */
  rendimiento: number;
  /** La fecha del primer préstamo. */
  desde: string | null;
};

/**
 * La cuenta completa de un cliente, de un préstamo o de toda la cartera.
 *
 * Usa la misma regla que el resto de la app: lo que entra tapa primero lo que
 * pusiste, y recién lo que sobra es ganancia. Por eso cierra siempre:
 * prestado = recuperado + falta recuperar + perdido.
 */
export function cuentaDe(resueltos: PrestamoResuelto[]): Cuenta {
  const cuenta: Cuenta = {
    prestamos: resueltos.length,
    vigentes: 0,
    cerrados: 0,
    prestado: 0,
    cobrado: 0,
    recuperado: 0,
    ganancia: 0,
    faltaRecuperar: 0,
    perdido: 0,
    resultado: 0,
    porCobrar: 0,
    gananciaAlTerminar: 0,
    rendimiento: 0,
    desde: null,
  };

  for (const { prestamo, datos } of resueltos) {
    cuenta.prestado += pesos(prestamo.capital_inicial);
    cuenta.cobrado += datos.cobrado;
    cuenta.recuperado += datos.capitalRecuperado;
    cuenta.ganancia += datos.ganancia;

    if (prestamo.estado === "vigente") {
      cuenta.vigentes++;
      cuenta.faltaRecuperar += datos.faltaRecuperar;
      cuenta.porCobrar += datos.aDevolver;
    } else {
      cuenta.cerrados++;
      cuenta.perdido += datos.faltaRecuperar;
    }

    if (!cuenta.desde || prestamo.fecha_inicio < cuenta.desde) {
      cuenta.desde = prestamo.fecha_inicio;
    }
  }

  cuenta.resultado = cuenta.ganancia - cuenta.perdido;
  cuenta.gananciaAlTerminar = cuenta.cobrado + cuenta.porCobrar - cuenta.prestado;
  cuenta.rendimiento =
    cuenta.prestado > 0 ? (cuenta.resultado / cuenta.prestado) * 100 : 0;

  return cuenta;
}

/**
 * Los cobros de todos los préstamos, del más nuevo al más viejo.
 *
 * Se arman desde los préstamos y no con una consulta suelta a `pagos`: esa trae
 * mil filas como mucho y a partir de ahí se comería los más viejos sin avisar.
 */
export function cobrosDe(prestamos: PrestamoConCliente[]): PagoConDetalle[] {
  return prestamos
    .flatMap((prestamo) =>
      (prestamo.pagos ?? []).map((pago) => ({
        ...pago,
        prestamo: {
          id: prestamo.id,
          modalidad: prestamo.modalidad,
          cuotas_total: prestamo.cuotas_total,
          cliente: prestamo.cliente
            ? { id: prestamo.cliente.id, nombre: prestamo.cliente.nombre }
            : null,
        },
      }))
    )
    .sort(
      (a, b) => b.fecha.localeCompare(a.fecha) || b.created_at.localeCompare(a.created_at)
    );
}
