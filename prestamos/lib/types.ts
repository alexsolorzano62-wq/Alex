/** Como se devuelve la plata. */
export type Modalidad =
  /** Interes mensual: paga el interes y renueva otro mes, o salda el capital. */
  | "mensual"
  /** Plan cerrado en N cuotas mensuales fijas. */
  | "cuotas"
  /** Plan cerrado en N cuotas semanales, según la lista de precios. */
  | "semanal"
  /** Plan armado a mano: capital, tasa por mes y cada cuánto paga. */
  | "personalizado";

export type EstadoPrestamo = "vigente" | "pagado" | "cancelado";

export type Tema = "claro" | "oscuro";

/**
 * Cada cuánto paga una cuota.
 *
 * Además de las tres de siempre se puede pactar cualquier cantidad de días:
 * "cada-1" es todos los días, "cada-10" es cada diez. Se guarda así, como texto,
 * en la misma columna.
 */
export type Frecuencia = "semanal" | "quincenal" | "mensual" | `cada-${number}`;

export type TipoPago =
  /** Pago del interes del mes: el capital queda igual y se renueva. */
  | "interes"
  /** Entrega a cuenta del capital. */
  | "capital"
  /** Pago de una cuota de un plan. */
  | "cuota"
  /** Salda todo lo que debia. */
  | "total";

export type Cliente = {
  id: string;
  nombre: string;
  telefono: string | null;
  notas: string | null;
  created_at: string;
};

/** Un mes que no pagó: el interés se sumó al capital. */
export type Capitalizacion = {
  fecha: string;
  /** Lo que se sumó. */
  interes: number;
};

export type Prestamo = {
  id: string;
  cliente_id: string;
  modalidad: Modalidad;
  /** Lo que se presto originalmente. Nunca cambia: sirve de referencia. */
  capital_inicial: number;
  /** Capital que sigue debiendo hoy. Baja con entregas, sube si capitaliza. */
  capital_actual: number;
  /**
   * En "mensual" es la tasa por mes. En los planes no se usa para calcular: lo
   * que manda es `total_a_devolver`, y la tasa se deduce de ahí.
   */
  tasa_mensual: number;
  fecha_inicio: string;
  fecha_vencimiento: string;
  /** Solo en los planes. En "semanal", `cuotas_total` es la cantidad de semanas. */
  cuotas_total: number | null;
  cuota_monto: number | null;
  total_a_devolver: number | null;
  /** Cada cuánto vence una cuota. Null en la modalidad de interés mensual. */
  frecuencia: Frecuencia | null;
  /**
   * El primer vencimiento, solo cuando se pactó una fecha distinta de «un
   * período después del inicio». Falta en las bases sin la migración 0008.
   */
  primer_vencimiento?: string | null;
  /** Los meses que no pagó, del más viejo al más nuevo. También desde la 0008. */
  capitalizaciones?: Capitalizacion[] | null;
  estado: EstadoPrestamo;
  observacion: string | null;
  created_at: string;
};

export type Pago = {
  id: string;
  prestamo_id: string;
  fecha: string;
  monto: number;
  tipo: TipoPago;
  nota: string | null;
  created_at: string;
};

/** Un prestamo con los datos del cliente y los pagos ya resueltos. */
export type PrestamoConCliente = Prestamo & {
  cliente: Pick<Cliente, "id" | "nombre" | "telefono">;
  pagos: Pago[];
};

export type Ajustes = {
  owner_id: string;
  tema: Tema;
  fuente: string;
  /** Textos por tipo de mensaje y modalidad. Ver `lib/plantillas.ts`. */
  plantillas: Record<string, Record<string, string>> | null;
  /** Columnas viejas, de cuando había un solo texto por mensaje. */
  plantilla_estado_cuenta: string | null;
  plantilla_prestamo_nuevo: string | null;
  plantilla_comprobante: string | null;
  actualizado_at: string;
};

/** Un pago con el préstamo y el cliente a los que pertenece. */
export type PagoConDetalle = Pago & {
  prestamo: {
    id: string;
    modalidad: Modalidad;
    cuotas_total: number | null;
    cliente: { id: string; nombre: string } | null;
  } | null;
};
