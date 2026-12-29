/**
 * Fechas como texto "YYYY-MM-DD", sin horas ni zona horaria.
 *
 * Un prestamo que arranca el 7/8 arranca el 7/8 en cualquier lado. Si se
 * guardaran como Date, Argentina (UTC-3) mostraria el dia anterior, porque
 * `new Date("2026-08-07")` se interpreta como medianoche UTC.
 */

const ZONA = "America/Argentina/Buenos_Aires";

/**
 * Fecha de hoy en Argentina, como "YYYY-MM-DD".
 *
 * La zona va escrita y no se toma del reloj de la maquina porque casi todo se
 * calcula en el servidor, que corre en UTC: desde las 21 ya era "manana", y lo
 * que vencia hoy figuraba vencido tres horas antes de tiempo.
 */
export function hoyISO(ahora: Date = new Date()): string {
  const partesDe = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ahora);
  const parte = (tipo: string) => partesDe.find((p) => p.type === tipo)?.value ?? "";
  return `${parte("year")}-${parte("month")}-${parte("day")}`;
}

/** Es una fecha "YYYY-MM-DD" que existe en el calendario. */
export function esFecha(texto: string | null | undefined): texto is string {
  if (!texto || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  return sumarDias(texto, 0) === texto;
}

function partes(iso: string): [number, number, number] {
  const [a, m, d] = iso.split("-").map(Number);
  return [a, m, d];
}

/**
 * Suma meses calendario. Si el dia no existe en el mes destino, cae en el
 * ultimo dia de ese mes: 31/1 + 1 mes = 28/2 (o 29/2 en bisiesto).
 *
 * `diaFijo` es el dia que se pacto. Sin el, un prestamo del 31 que paso por
 * febrero se quedaba en el 28 para siempre; con el, en marzo vuelve al 31.
 */
export function sumarMeses(iso: string, meses: number, diaFijo?: number): string {
  const [anio, mes, dia] = partes(iso);
  const total = (anio * 12 + (mes - 1)) + meses;
  const anioDestino = Math.floor(total / 12);
  const mesDestino = (total % 12) + 1;
  const ultimoDia = new Date(Date.UTC(anioDestino, mesDestino, 0)).getUTCDate();
  const diaDestino = Math.min(diaFijo ?? dia, ultimoDia);
  return [
    String(anioDestino).padStart(4, "0"),
    String(mesDestino).padStart(2, "0"),
    String(diaDestino).padStart(2, "0"),
  ].join("-");
}

/** El dia del mes: "2026-08-31" -> 31. */
export function diaDe(iso: string): number {
  return partes(iso)[2];
}

/** Suma dias corridos. */
export function sumarDias(iso: string, dias: number): string {
  const [anio, mes, dia] = partes(iso);
  const destino = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return destino.toISOString().slice(0, 10);
}

/** Suma semanas. A diferencia de los meses, una semana son siempre 7 dias. */
export function sumarSemanas(iso: string, semanas: number): string {
  return sumarDias(iso, semanas * 7);
}

/** Dias de `desde` a `hasta`. Negativo si `hasta` ya paso. */
export function diasEntre(desde: string, hasta: string): number {
  const [a1, m1, d1] = partes(desde);
  const [a2, m2, d2] = partes(hasta);
  const ms = Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1);
  return Math.round(ms / 86_400_000);
}

/** "2026-08-07" -> "07/08/2026" */
export function formatFecha(iso: string): string {
  const [anio, mes, dia] = partes(iso);
  return `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${anio}`;
}

/** "2026-08-07" -> "7/8", como en la planilla. */
export function formatFechaCorta(iso: string): string {
  const [, mes, dia] = partes(iso);
  return `${dia}/${mes}`;
}

// Abreviados: van dentro de un desplegable angosto en el celular, y
// "Septiembre 2026" no entra.
const MESES = [
  "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

/** "2026-09-04" -> "2026-09", para agrupar por mes. */
export function mesDe(iso: string): string {
  return iso.slice(0, 7);
}

/** "2026-09" -> "Sep 2026" */
export function nombreMes(mes: string): string {
  const [anio, numero] = mes.split("-").map(Number);
  return `${MESES[numero - 1]} ${anio}`;
}
