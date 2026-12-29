import { formatFecha } from "@/lib/fechas";
import { descripcionPlan, plata, porcentaje, tasaMostrada, textoVencimiento } from "@/lib/format";
import type { ResumenPrestamo } from "@/lib/calc";
import type { Modalidad, Pago, Prestamo } from "@/lib/types";
import { frecuenciaDe, textoCuotas } from "@/lib/periodos";

/** Los valores con los que se completa una plantilla. */
export type Variables = Record<string, string>;

/**
 * Las etiquetas que se pueden usar en las plantillas.
 *
 * El orden es el que se muestra en la pantalla de ajustes, así que van primero
 * las que se usan siempre.
 */
export const ETIQUETAS: { clave: string; descripcion: string }[] = [
  { clave: "cliente", descripcion: "Nombre del cliente" },
  { clave: "forma_pago", descripcion: "«16 cuotas semanales de $27.900» / «$60.000 por mes»" },
  { clave: "saldo", descripcion: "Lo que le queda por pagar" },
  { clave: "cuotas_restantes", descripcion: "Cuántas cuotas le faltan" },
  { clave: "cuotas_atrasadas", descripcion: "Cuántas cuotas se le pasaron" },
  { clave: "monto_atrasado", descripcion: "Lo que suman las cuotas atrasadas" },
  { clave: "pago", descripcion: "El importe del pago (solo en el comprobante)" },
  { clave: "total", descripcion: "Igual que el saldo. Ojo: es tu número interno" },
  { clave: "vence", descripcion: "Fecha de vencimiento" },
  { clave: "dias", descripcion: "«faltan 19 días» / «vencido hace 3 días»" },
  { clave: "prestado", descripcion: "Monto que le prestaste" },
  { clave: "capital", descripcion: "Capital que sigue debiendo hoy" },
  { clave: "interes", descripcion: "Interés. Ojo: es tu número interno" },
  { clave: "tasa", descripcion: "La tasa. Ojo: es tu número interno" },
  { clave: "plan", descripcion: "«30% mensual» o «3 cuotas de $85.370». Muestra la tasa" },
  { clave: "cuota", descripcion: "Monto de cada cuota" },
  { clave: "cuotas", descripcion: "Cantidad de cuotas" },
  { clave: "cuotas_pagadas", descripcion: "Cuántas cuotas ya pagó" },
  { clave: "inicio", descripcion: "Fecha en que arrancó el préstamo" },
  { clave: "fecha", descripcion: "La fecha de hoy" },
  { clave: "observacion", descripcion: "La observación del préstamo" },
];

export type TipoMensaje = "estado_cuenta" | "prestamo_nuevo" | "comprobante";

export const TIPOS: { tipo: TipoMensaje; titulo: string; ayuda: string }[] = [
  {
    tipo: "prestamo_nuevo",
    titulo: "Préstamo nuevo",
    ayuda: "El aviso que sale cuando le cargás un préstamo recién hecho.",
  },
  {
    tipo: "estado_cuenta",
    titulo: "Estado de cuenta",
    ayuda: "El que le mandás para recordarle cuánto debe y cuándo vence.",
  },
  {
    tipo: "comprobante",
    titulo: "Comprobante de pago",
    ayuda: "El recibo que le mandás cuando te paga.",
  },
];

export const MODALIDADES: { modalidad: Modalidad; titulo: string }[] = [
  { modalidad: "semanal", titulo: "Plan semanal" },
  { modalidad: "mensual", titulo: "Interés mensual" },
  { modalidad: "cuotas", titulo: "Cuotas mensuales" },
  { modalidad: "personalizado", titulo: "Plan personalizado" },
];

/**
 * El texto de fábrica de cada mensaje, para cada modalidad.
 *
 * Cambian porque lo que el cliente necesita saber cambia: en un préstamo con
 * interés mensual el número que importa es cuánto devuelve; en un plan, cuántas
 * cuotas le quedan y de cuánto. La tasa no aparece en ninguno.
 */
export const PLANTILLAS_POR_DEFECTO: Record<TipoMensaje, Record<Modalidad, string>> = {
  prestamo_nuevo: {
    mensual: `Hola {cliente} 👋
Prestamo confirmado ✅:

Importe: {prestado}
*A devolver: {total}*
Fecha de vencimiento: {vence}`,
    semanal: `Hola {cliente} 👋
Prestamo confirmado ✅:

Importe: {prestado}
*A devolver: {cuotas} cuotas semanales de {cuota}*
Primer vencimiento: {vence}`,
    cuotas: `Hola {cliente} 👋
Prestamo confirmado ✅:

Importe: {prestado}
*A devolver: {cuotas} cuotas de {cuota}*
Primer vencimiento: {vence}`,
    personalizado: `Hola {cliente} 👋
Prestamo confirmado ✅:

Importe: {prestado}
*A devolver: {cuotas} cuotas de {cuota}*
Primer vencimiento: {vence}`,
  },

  estado_cuenta: {
    mensual: `Hola {cliente} 👋
Tu estado de cuenta al {fecha}:

Monto: {prestado}
*A devolver: {total}*
Próximo vencimiento: {vence} ({dias})`,
    semanal: `Hola {cliente} 👋
Tu estado de cuenta al {fecha}:

Monto: {prestado}
*Te quedan {cuotas_restantes} cuotas de {cuota}*
Próximo vencimiento: {vence} ({dias})`,
    cuotas: `Hola {cliente} 👋
Tu estado de cuenta al {fecha}:

Monto: {prestado}
*Te quedan {cuotas_restantes} cuotas de {cuota}*
Próximo vencimiento: {vence} ({dias})`,
    personalizado: `Hola {cliente} 👋
Tu estado de cuenta al {fecha}:

Monto: {prestado}
*Te quedan {cuotas_restantes} cuotas de {cuota}*
Próximo vencimiento: {vence} ({dias})`,
  },

  comprobante: {
    mensual: `Hola {cliente} 👋
Recibimos tu pago ✅

Importe abonado: {pago}
Fecha: {fecha}
*Saldo: {saldo}*
Próximo vencimiento: {vence}`,
    semanal: `Hola {cliente} 👋
Recibimos tu pago ✅

Importe abonado: {pago}
Fecha: {fecha}
Te quedan {cuotas_restantes} cuotas de {cuota}
*Saldo: {saldo}*
Próximo vencimiento: {vence}`,
    cuotas: `Hola {cliente} 👋
Recibimos tu pago ✅

Importe abonado: {pago}
Fecha: {fecha}
Te quedan {cuotas_restantes} cuotas de {cuota}
*Saldo: {saldo}*
Próximo vencimiento: {vence}`,
    personalizado: `Hola {cliente} 👋
Recibimos tu pago ✅

Importe abonado: {pago}
Fecha: {fecha}
Te quedan {cuotas_restantes} cuotas de {cuota}
*Saldo: {saldo}*
Próximo vencimiento: {vence}`,
  },
};

/** Lo que se guarda: solo los textos que el usuario cambió. */
export type PlantillasGuardadas = Partial<
  Record<TipoMensaje, Partial<Record<Modalidad, string>>>
>;

/**
 * El texto que corresponde usar: el guardado si existe y no está vacío, si no
 * el de fábrica. Así un mensaje nunca sale en blanco.
 */
export function plantillaDe(
  guardadas: PlantillasGuardadas | null | undefined,
  tipo: TipoMensaje,
  modalidad: Modalidad
): string {
  return guardadas?.[tipo]?.[modalidad]?.trim() || PLANTILLAS_POR_DEFECTO[tipo][modalidad];
}

export function aplicarPlantilla(plantilla: string, variables: Variables): string {
  // Un renglón con una etiqueta sin dato se va entero: en un préstamo con
  // interés mensual no hay cuotas, y "Abonadas: 0 de " no se le manda a nadie.
  const utiles = plantilla.split("\n").filter((linea) => {
    const etiquetas = [...linea.matchAll(/\{(\w+)\}/g)].map((coincidencia) => coincidencia[1]);
    return !etiquetas.some((clave) => clave in variables && variables[clave] === "");
  });

  const texto = utiles
    .join("\n")
    .replace(/\{(\w+)\}/g, (original, clave: string) =>
      clave in variables ? variables[clave] : original
    );

  // Si al sacar renglones quedaron huecos dobles, se juntan en uno.
  return texto
    .split("\n")
    .filter((linea, i, lineas) => linea.trim() !== "" || lineas[i - 1]?.trim() !== "")
    .join("\n")
    .trim();
}

/** Los datos de un préstamo, listos para completar una plantilla. */
export function variablesDePrestamo(
  prestamo: Prestamo,
  datos: ResumenPrestamo,
  nombreCliente: string,
  hoy: string,
  /** El pago recién registrado, para el comprobante. */
  pago?: Pago | null
): Variables {
  const esMensual = prestamo.modalidad === "mensual";
  const tasa = tasaMostrada(prestamo);

  // Con el préstamo saldado no hay cuotas pendientes ni próximo vencimiento: esas
  // etiquetas van vacías y su renglón desaparece, en vez de mandarle al cliente
  // una fecha que ya pasó.
  const cerrado = prestamo.estado !== "vigente";

  // Cómo paga, sin decir la tasa ni el total: eso es información tuya.
  const formaPago = esMensual
    ? `${plata(datos.interes)} por mes`
    : `${textoCuotas(datos.cuotasTotal ?? 0, frecuenciaDe(prestamo))} de ${plata(datos.cuotaMonto ?? 0)}`;

  return {
    cliente: nombreCliente,
    forma_pago: formaPago,
    saldo: plata(datos.aDevolver),
    cuotas_restantes: esMensual || cerrado ? "" : String(datos.cuotasRestantes),
    cuotas_atrasadas: datos.cuotasAtrasadas > 0 ? String(datos.cuotasAtrasadas) : "",
    monto_atrasado: datos.cuotasAtrasadas > 0 ? plata(datos.montoAtrasado) : "",
    pago: pago ? plata(pago.monto) : "",
    total: plata(datos.aDevolver),
    vence: cerrado ? "" : formatFecha(prestamo.fecha_vencimiento),
    dias: cerrado ? "" : textoVencimiento(datos.diasParaVencer),
    prestado: plata(prestamo.capital_inicial),
    capital: plata(datos.capital),
    interes: plata(datos.interes),
    tasa: porcentaje(tasa),
    plan: descripcionPlan(prestamo, datos),
    // Si queda una sola, es por lo que falta y no por el valor de las demás.
    cuota:
      datos.cuotasRestantes === 1
        ? plata(datos.proximoCobro)
        : datos.cuotaMonto
          ? plata(datos.cuotaMonto)
          : "",
    cuotas: datos.cuotasTotal ? String(datos.cuotasTotal) : "",
    // En un préstamo con interés mensual no hay cuotas que contar.
    cuotas_pagadas: esMensual ? "" : String(datos.cuotasPagadas),
    inicio: formatFecha(prestamo.fecha_inicio),
    fecha: pago ? formatFecha(pago.fecha) : formatFecha(hoy),
    observacion: prestamo.observacion ?? "",
  };
}

/**
 * Datos de muestra para la vista previa de /ajustes: uno por modalidad, con los
 * números de la lista de precios y de la planilla.
 */
export const EJEMPLOS: Record<Modalidad, Variables> = {
  semanal: {
    cliente: "Miriam Marquez",
    forma_pago: "16 cuotas semanales de $27.900",
    saldo: "$418.500",
    cuotas_restantes: "15",
    cuotas_atrasadas: "",
    monto_atrasado: "",
    pago: "$27.900",
    total: "$418.500",
    vence: "01/09/2026",
    dias: "faltan 7 días",
    prestado: "$200.000",
    capital: "$200.000",
    interes: "$246.400",
    tasa: "123,2%",
    plan: "16 semanas de $27.900",
    cuota: "$27.900",
    cuotas: "16",
    cuotas_pagadas: "1",
    inicio: "18/08/2026",
    fecha: "25/08/2026",
    observacion: "",
  },
  mensual: {
    cliente: "Willy Marquez",
    forma_pago: "$125.000 por mes",
    saldo: "$625.000",
    // Un préstamo con interés mensual no tiene cuotas: estas etiquetas van
    // vacías y se llevan su renglón entero.
    cuotas_restantes: "",
    cuotas_atrasadas: "",
    monto_atrasado: "",
    pago: "$125.000",
    total: "$625.000",
    vence: "15/09/2026",
    dias: "faltan 28 días",
    prestado: "$500.000",
    capital: "$500.000",
    interes: "$125.000",
    tasa: "25%",
    plan: "25% mensual",
    cuota: "",
    cuotas: "",
    cuotas_pagadas: "",
    inicio: "16/08/2026",
    fecha: "18/08/2026",
    observacion: "",
  },
  cuotas: {
    cliente: "Luciana Aparicio",
    forma_pago: "3 cuotas mensuales de $85.370",
    saldo: "$170.740",
    cuotas_restantes: "2",
    cuotas_atrasadas: "",
    monto_atrasado: "",
    pago: "$85.370",
    total: "$170.740",
    vence: "10/10/2026",
    dias: "faltan 23 días",
    prestado: "$200.000",
    capital: "$200.000",
    interes: "$56.110",
    tasa: "28,06%",
    plan: "3 cuotas de $85.370",
    cuota: "$85.370",
    cuotas: "3",
    cuotas_pagadas: "1",
    inicio: "13/08/2026",
    fecha: "10/09/2026",
    observacion: "",
  },
  personalizado: {
    cliente: "Eva Madre Chueco",
    forma_pago: "12 cuotas semanales de $31.700",
    saldo: "$348.700",
    cuotas_restantes: "11",
    cuotas_atrasadas: "",
    monto_atrasado: "",
    pago: "$31.700",
    total: "$348.700",
    vence: "01/09/2026",
    dias: "faltan 7 días",
    prestado: "$200.000",
    capital: "$200.000",
    interes: "$180.400",
    tasa: "30%",
    plan: "12 cuotas semanales de $31.700",
    cuota: "$31.700",
    cuotas: "12",
    cuotas_pagadas: "1",
    inicio: "18/08/2026",
    fecha: "25/08/2026",
    observacion: "",
  },
};
