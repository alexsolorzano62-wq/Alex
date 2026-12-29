import Link from "next/link";

const PESTANAS = [
  { href: "/prestamos", texto: "Préstamos" },
  { href: "/prestamos/historial", texto: "Historial" },
] as const;

/** Las dos vistas de la gestión: cómo está todo hoy, y todo lo que pasó. */
export default function PestanasPrestamos({
  activa,
}: {
  activa: (typeof PESTANAS)[number]["href"];
}) {
  return (
    <nav
      aria-label="Vistas de préstamos"
      className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800"
    >
      {PESTANAS.map(({ href, texto }) => (
        <Link
          key={href}
          href={href}
          aria-current={activa === href ? "page" : undefined}
          className={`rounded-lg px-3 py-2 text-center text-sm font-semibold ${
            activa === href
              ? "bg-white text-brand-700 shadow-sm dark:bg-slate-950 dark:text-brand-300"
              : "text-slate-700 dark:text-slate-300"
          }`}
        >
          {texto}
        </Link>
      ))}
    </nav>
  );
}
