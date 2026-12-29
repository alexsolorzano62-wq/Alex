"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import ListaMovimientos from "@/components/ListaMovimientos";
import { claseInput } from "@/components/CampoTexto";
import { plata } from "@/lib/format";
import type { Movimiento } from "@/lib/historial";

const TODOS = "todos";

const QUE: { valor: string; texto: string; pasa: (m: Movimiento) => boolean }[] = [
  { valor: TODOS, texto: "Todo", pasa: () => true },
  { valor: "prestamos", texto: "Lo que presté", pasa: (m) => m.salio > 0 },
  { valor: "cobros", texto: "Lo que cobré", pasa: (m) => m.entro > 0 },
  { valor: "sinpagar", texto: "Meses sin pagar", pasa: (m) => m.sumado > 0 },
];

/** Todo lo que pasó con todos los préstamos, filtrable por persona. */
export default function HistorialPrestamos({ movimientos }: { movimientos: Movimiento[] }) {
  const [cliente, setCliente] = useState(TODOS);
  const [que, setQue] = useState(TODOS);

  const clientes = useMemo(() => {
    const porId = new Map(movimientos.map((m) => [m.clienteId, m.cliente]));
    return [...porId].sort((a, b) => a[1].localeCompare(b[1]));
  }, [movimientos]);

  const visibles = useMemo(() => {
    const pasa = QUE.find((opcion) => opcion.valor === que)?.pasa ?? (() => true);
    return movimientos.filter(
      (m) => (cliente === TODOS || m.clienteId === cliente) && pasa(m)
    );
  }, [movimientos, cliente, que]);

  const total = visibles.reduce(
    (acc, m) => ({
      salio: acc.salio + m.salio,
      entro: acc.entro + m.entro,
      ganancia: acc.ganancia + m.ganancia,
      perdido: acc.perdido + m.perdido,
    }),
    { salio: 0, entro: 0, ganancia: 0, perdido: 0 }
  );

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Cliente
          </span>
          <select
            value={cliente}
            onChange={(e) => setCliente(e.target.value)}
            className={claseInput}
          >
            <option value={TODOS}>Todos</option>
            {clientes.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
            Mostrar
          </span>
          <select value={que} onChange={(e) => setQue(e.target.value)} className={claseInput}>
            {QUE.map((opcion) => (
              <option key={opcion.valor} value={opcion.valor}>
                {opcion.texto}
              </option>
            ))}
          </select>
        </label>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
        <div>
          <dt className="text-xs text-slate-600 dark:text-slate-400">Prestaste</dt>
          <dd className="tabular text-sm font-bold">{plata(total.salio)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600 dark:text-slate-400">Cobraste</dt>
          <dd className="tabular text-sm font-bold">{plata(total.entro)}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-600 dark:text-slate-400">Ganaste</dt>
          <dd className="tabular text-sm font-bold text-emerald-700 dark:text-emerald-400">
            {plata(total.ganancia)}
          </dd>
        </div>
        {total.perdido > 0 && (
          <div className="col-span-3 border-t border-slate-100 pt-2 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <dt className="inline">En préstamos cerrados por menos no volvieron </dt>
            <dd className="tabular inline">
              <span className="font-semibold text-red-600 dark:text-red-400">
                {plata(total.perdido)}
              </span>
              . Resultado:{" "}
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {plata(total.ganancia - total.perdido)}
              </span>
              .
            </dd>
          </div>
        )}
      </dl>

      {cliente !== TODOS && (
        <Link
          href={`/clientes/${cliente}`}
          className="mt-3 inline-block text-sm font-medium text-brand-700 dark:text-brand-300"
        >
          Ver la cuenta completa de {clientes.find(([id]) => id === cliente)?.[1]} →
        </Link>
      )}

      <div className="mt-4">
        {/* La clave hace que al cambiar el filtro se vuelva a abrir el primer mes. */}
        <ListaMovimientos key={`${cliente}-${que}`} movimientos={visibles} conCliente />
      </div>
    </>
  );
}
