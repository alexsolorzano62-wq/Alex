-- Planes más personalizables e historial completo.
--
-- 1. La frecuencia acepta cualquier cantidad de días: 'cada-1' es todos los
--    días, 'cada-10' es cada diez.
-- 2. El primer vencimiento se puede pactar en cualquier fecha. Queda guardado
--    para poder comprobar después que el calendario cierra con los cobros.
-- 3. Cuando un mes no paga y el interés se suma al capital, queda anotado
--    cuándo y cuánto. Antes el capital subía sin dejar rastro.
--
-- No toca ningún préstamo cargado: solo agrega.

alter table public.prestamos
  add column if not exists primer_vencimiento date,
  add column if not exists capitalizaciones jsonb not null default '[]'::jsonb;

alter table public.prestamos
  drop constraint if exists prestamos_frecuencia_check;

alter table public.prestamos
  add constraint prestamos_frecuencia_check
    check (
      frecuencia is null
      or frecuencia in ('semanal', 'quincenal', 'mensual')
      or frecuencia ~ '^cada-[1-9][0-9]{0,2}$'
    );

-- Le avisa a la API que hay columnas nuevas, para no tener que esperar.
notify pgrst, 'reload schema';
