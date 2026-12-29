import Encabezado from "@/components/Encabezado";
import HistorialPrestamos from "@/components/HistorialPrestamos";
import NavInferior from "@/components/NavInferior";
import PestanasPrestamos from "@/components/PestanasPrestamos";
import { traerPrestamos } from "@/lib/datos";
import { movimientosDe } from "@/lib/historial";

export const dynamic = "force-dynamic";
export const metadata = { title: "Historial" };

export default async function HistorialPage() {
  const movimientos = movimientosDe(await traerPrestamos());

  return (
    <>
      <Encabezado subtitulo="Todo lo que pasó" />

      <main className="mx-auto max-w-2xl px-4 pb-28 pt-4">
        <PestanasPrestamos activa="/prestamos/historial" />
        <h1 className="mb-3 text-lg font-bold">Historial</h1>
        <HistorialPrestamos movimientos={movimientos} />
      </main>

      <NavInferior />
    </>
  );
}
