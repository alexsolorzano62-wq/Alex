import { diaDe, sumarDias, sumarMeses } from "@/lib/fechas";
import type { Frecuencia, Modalidad } from "@/lib/types";

type DatosFrecuencia = {
  valor: Frecuencia;
  titulo: string;
  adjetivo: string;
  singular: string;
  /** Cuántas cuotas entran en un mes. */
  porMes: number;
};

export const FRECUENCIAS: DatosFrecuencia[] = [
  { valor: "semanal", titulo: "Semanal", adjetivo: "semanales", singular: "semanal", porMes: 4 },
  { valor: "quincenal", titulo: "Quincenal", adjetivo: "quincenales", singular: "quincenal", porMes: 2 },
  { valor: "mensual", titulo: "Mensual", adjetivo: "mensuales", singular: "mensual", porMes: 1 },
];

/** El tope de «cada N días»: más de un año entre cuotas no es un plan. */
export const MAX_DIAS = 365;

/**
 * La frecuencia de «cada N días».
 *
 * Siete días es una semana y quince una quincena: se guardan con su nombre para
 * que el mismo plan no figure de dos maneras ni pague intereses distintos.
 */
export function frecuenciaCadaDias(dias: number): Frecuencia {
  if (dias === 7) return "semanal";
  if (dias === 15) return "quincenal";
  return `cada-${dias}`;
}

/** Cada cuántos días corridos cae una cuota. Null si va por mes calendario. */
export function diasDe(frecuencia: Frecuencia): number | null {
  if (frecuencia === "mensual") return null;
  if (frecuencia === "semanal") return 7;
  if (frecuencia === "quincenal") return 15;
  return Number(frecuencia.slice("cada-".length));
}

/** ¿Es una frecuencia que la app sabe manejar? Lo que llega de un formulario no se cree. */
export function esFrecuencia(texto: string | null | undefined): texto is Frecuencia {
  if (!texto) return false;
  if (FRECUENCIAS.some((f) => f.valor === texto)) return true;
  if (!/^cada-[1-9]\d{0,2}$/.test(texto)) return false;
  return Number(texto.slice("cada-".length)) <= MAX_DIAS;
}

export function datosFrecuencia(frecuencia: Frecuencia): DatosFrecuencia {
  const conocida = FRECUENCIAS.find((f) => f.valor === frecuencia);
  if (conocida) return conocida;
  if (!esFrecuencia(frecuencia)) return FRECUENCIAS[2];

  const dias = diasDe(frecuencia)!;
  // El mes se cuenta de 30 días, que es lo que hace que quincenal sean dos.
  const porMes = 30 / dias;
  return dias === 1
    ? { valor: frecuencia, titulo: "Todos los días", adjetivo: "diarias", singular: "diaria", porMes }
    : {
        valor: frecuencia,
        titulo: `Cada ${dias} días`,
        adjetivo: `cada ${dias} días`,
        singular: `cada ${dias} días`,
        porMes,
      };
}

/**
 * La frecuencia de un préstamo.
 *
 * Los planes viejos no la tienen guardada, así que se deduce de la modalidad:
 * los semanales pagan por semana y los de cuotas, por mes.
 */
export function frecuenciaDe(prestamo: {
  modalidad: Modalidad;
  frecuencia?: Frecuencia | null;
}): Frecuencia {
  if (prestamo.frecuencia) return prestamo.frecuencia;
  return prestamo.modalidad === "semanal" ? "semanal" : "mensual";
}

/**
 * Corre una fecha `periodos` vencimientos, para adelante o para atrás.
 *
 * `diaFijo` solo importa por mes: es el día pactado, para que un préstamo del
 * 31 vuelva al 31 después de febrero.
 */
export function correrVencimiento(
  iso: string,
  frecuencia: Frecuencia,
  periodos: number,
  diaFijo?: number
): string {
  const dias = diasDe(frecuencia);
  return dias == null
    ? sumarMeses(iso, periodos, diaFijo)
    : sumarDias(iso, dias * periodos);
}

/** Corre una fecha al vencimiento siguiente. */
export function siguienteVencimiento(
  iso: string,
  frecuencia: Frecuencia,
  diaFijo?: number
): string {
  return correrVencimiento(iso, frecuencia, 1, diaFijo);
}

/** Vuelve una fecha al vencimiento anterior. El inverso exacto del de arriba. */
export function vencimientoAnterior(
  iso: string,
  frecuencia: Frecuencia,
  diaFijo?: number
): string {
  return correrVencimiento(iso, frecuencia, -1, diaFijo);
}

/**
 * El día del mes en que se pactó que paga.
 *
 * Es el del primer vencimiento. Pero si el vencimiento actual cae en otro día
 * —porque se corrigió a mano, o porque quedó en 28 después de un febrero— se
 * respeta el que está: correrle la fecha a un préstamo sin avisar sería peor.
 */
export function diaPactado(prestamo: {
  fecha_inicio: string;
  fecha_vencimiento: string;
  primer_vencimiento?: string | null;
}): number {
  const pactado = diaDe(prestamo.primer_vencimiento ?? prestamo.fecha_inicio);
  const actual = prestamo.fecha_vencimiento;
  return sumarMeses(actual, 0, pactado) === actual ? pactado : diaDe(actual);
}

/** «4 cuotas semanales», «1 cuota mensual», «30 cuotas diarias». */
export function textoCuotas(cantidad: number, frecuencia: Frecuencia): string {
  const { adjetivo, singular } = datosFrecuencia(frecuencia);
  return cantidad === 1 ? `1 cuota ${singular}` : `${cantidad} cuotas ${adjetivo}`;
}
