# Préstamos — seguimiento de clientes

App privada para llevar tus préstamos personales: quién te debe, cuánto, cuándo
vence y cuánto ganaste. Se usa desde el celular (se instala como app) y desde la
computadora, con los mismos datos.

Es **solo tuya**: no hay registro público y los clientes no entran acá. Vos cargás
todo y, si querés, les mandás el estado de cuenta por WhatsApp.

## Qué hace

- **La cobranza del día en la pantalla de inicio**: a quién le cobrás hoy, cuánto,
  con el botón de WhatsApp al lado y uno para registrar el cobro sin entrar al
  préstamo. Debajo, lo que vence esta semana.
- **Totales** de lo que tenés en la calle, lo que vas a cobrar, el interés pendiente
  y la ganancia ya cobrada.
- **Cuotas atrasadas**: no solo «vencido hace 21 días», sino «debe 3 cuotas, $83.700».
- **Avance de cada préstamo**: cuántas cuotas lleva pagas y qué porcentaje es, y si ya
  recuperaste lo que prestaste. Son dos cosas distintas: se puede ir por la mitad de
  las cuotas y tener el capital de vuelta, o al revés.
- **Resumen**: un gráfico de cómo vienen creciendo lo prestado y la ganancia, el
  detalle de cada mes, cuánto prestaste y ganaste este mes, y qué vence el que viene.
- **Corregir un préstamo** sin perder los cobros ya registrados.
- **Respaldo**: una copia de la base se guarda sola todas las noches en la rama
  `respaldos` del repositorio, y desde *Ajustes* podés bajarte los datos en CSV.
- **Avisos** de lo vencido y lo que vence en los próximos 7 días.
- **Clientes** con teléfono y notas, y la **cuenta completa de cada uno**: cuánto le
  prestaste en total, cuánto te pagó, cuánto le ganaste a esa plata, cuánto falta
  recuperar y cuánto te deja si paga todo. Cuenta también los préstamos terminados.
- **Historial**: en *Préstamos → Historial*, todo lo que salió y lo que entró, mes por
  mes, filtrable por cliente. También queda anotado cada mes que no pagó y se sumó a
  la deuda, y se puede deshacer.
- **Préstamos** en cuatro modalidades:
  - *Interés mensual*: paga el interés y renueva mes a mes (lo de siempre).
  - *Plan semanal*: cuotas semanales según tu lista de precios (`lib/planes.ts`),
    en 8, 10, 12, 16 o 20 semanas. Si el monto no está en la lista, la cuota se
    calcula en proporción entre los dos escalones vecinos y podés pisarla a mano.
  - *Cuotas mensuales*: plan cerrado en N cuotas fijas. Podés pactar el total a
    mano y la tasa se calcula sola.
  - *Plan personalizado*: elegís cuántas cuotas, cada cuánto paga (todos los días,
    semanal, quincenal, mensual o cada los días que quieras), qué día vence la
    primera y a cuánto se redondea la cuota. El precio lo ponés como te quede cómodo:
    % por mes, % del plan entero, total cerrado o cuota fija. Antes de guardar ves
    el cronograma completo, con la fecha y el monto de cada cuota.
- **Simulador**: ponés un monto y ves cuánto paga en cada plan, sin guardar nada.
  Si cierran, lo convertís en préstamo de un toque, o le mandás las opciones por
  WhatsApp.
- **Cobros** con un toque: "cobré el interés" renueva el mes, "entrega a cuenta"
  baja el capital, "saldó todo" cierra el préstamo.
- **Si no pagó**, el interés del mes se suma al capital y desde ahí en más el
  interés se calcula sobre ese capital más grande.
- **WhatsApp**: manda el estado de cuenta o el aviso de préstamo nuevo, con el
  texto ya escrito. Si el cliente tiene teléfono cargado, abre su chat directo;
  si no, te deja elegir el contacto o copiar el texto.
- **Apariencia**: tema claro u oscuro y diez tipografías para elegir, en *Ajustes*.
  La elección se guarda en la base, así que viaja con el usuario a cualquier
  teléfono, y el tema lo decide el servidor para que la pantalla no parpadee al
  cargar.
- **Mensajes a tu manera**: en *Ajustes* (el engranaje del encabezado) escribís vos
  el texto de tres mensajes —préstamo nuevo, estado de cuenta y comprobante de pago—
  **y cada uno tiene su versión para cada modalidad**, porque lo que el cliente
  necesita saber no es lo mismo: en un préstamo con interés mensual el número que
  importa es cuánto devuelve, y en un plan, cuántas cuotas le quedan y de cuánto.
  Son doce textos, con etiquetas como `{cliente}`, `{cuota}` o `{saldo}` que se
  reemplazan solas y vista previa en vivo.
- **Cobros**: una pantalla con todos los pagos registrados, filtrable por mes y por
  cliente, con el total que entró y cuánto de eso fue interés.
- **Comprobante de pago**: cada vez que registrás un cobro podés mandarle el recibo,
  con el saldo, cuántas cuotas le quedan y cuándo vence la próxima.
- Los mensajes al cliente **nunca muestran la tasa**: eso es información tuya. Si una
  etiqueta no aplica (las cuotas en un préstamo con interés mensual), su renglón
  desaparece solo.
- **La planilla de siempre**: en pantalla grande los préstamos se ven como tabla,
  con la fila de totales abajo.

## Stack

- [Next.js](https://nextjs.org/) (App Router, TypeScript) + [Tailwind CSS](https://tailwindcss.com/)
- [Supabase](https://supabase.com/) — base de datos y login
- [Vercel](https://vercel.com/) — hosting (tiene plan gratuito)

## 1. Crear el proyecto en Supabase (gratis)

1. Entrá a [supabase.com](https://supabase.com/) y creá una cuenta.
2. Creá un **New project** (elegí una región cercana, ej. South America).
3. Andá a **Project Settings → API Keys** y copiá:
   - `Project URL` → va en `NEXT_PUBLIC_SUPABASE_URL`
   - `Publishable key` (o `anon public key`) → va en `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Esta app **no** necesita la secret key.

## 2. Crear las tablas

En Supabase, andá a **SQL Editor → New query** y corré, **en este orden**, el
contenido completo de cada archivo de `supabase/migrations/`:

1. `0001_init.sql` — crea `clientes`, `prestamos` y `pagos`, con seguridad a nivel
   de fila: cada fila queda atada a tu usuario y nadie más puede leerla.
2. `0002_plantillas.sql` — guarda los textos de WhatsApp que editás en *Ajustes*.
3. `0003_planes_semanales.sql` — habilita la modalidad de cuotas semanales.
4. `0004_comprobante.sql` — agrega la plantilla del comprobante de pago.
5. `0005_plantillas_por_modalidad.sql` — un texto propio por modalidad.
6. `0006_plan_personalizado.sql` — la modalidad personalizada y su frecuencia.
7. `0007_apariencia.sql` — el tema y la tipografía elegidos.
8. `0008_planes_e_historial.sql` — planes cada cualquier cantidad de días, primer
   vencimiento a elección y el registro de los meses sin pagar. Sin ella la app sigue
   andando, pero esas opciones avisan que falta correrla.

Si agregás más migraciones a futuro, corrélas siempre en orden numérico.

## 3. Crear tu usuario

No hay registro público: te creás la cuenta vos mismo, una sola vez.

En Supabase: **Authentication → Users → Add user → Create new user**. Poné tu
email y una contraseña, y marcá *Auto Confirm User*.

Con ese email y esa contraseña entrás a la app.

## 4. Correrla en tu compu (opcional)

```bash
cd prestamos
npm install
cp .env.local.example .env.local   # y completá las dos variables
npm run dev
```

Abrí http://localhost:3000.

## 5. Publicarla (para usarla desde el celular)

1. Subí el repo a GitHub.
2. En [vercel.com](https://vercel.com/) → **Add New → Project** → importá el repo.
3. **Importante**: en *Root Directory* elegí la carpeta `prestamos`.
4. En **Environment Variables** cargá `NEXT_PUBLIC_SUPABASE_URL` y
   `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
5. **Deploy**. Te queda una dirección tipo `https://algo.vercel.app`.

## 6. Instalarla en el celular

La app es una PWA: se instala desde el navegador, sin pasar por ninguna tienda.

**Android (Chrome)**: entrá a la dirección, tocá los tres puntitos → *Instalar
aplicación* (o *Agregar a pantalla principal*).

**iPhone (Safari)**: entrá a la dirección, tocá el botón de compartir → *Agregar a
inicio*. Tiene que ser **Safari**; desde Chrome en iPhone no se puede instalar.

Queda con su ícono propio y abre en pantalla completa, sin la barra del navegador.
Cuando publicás un cambio en Vercel, la app se actualiza sola.

## Cómo se calculan los números

- **Interés mensual**: `interés = capital × tasa / 100`, y `a devolver = capital +
  interés`. Es lo de la planilla: 200.000 al 30% son 60.000 de interés y 260.000 a
  devolver.
- **Cobrás solo el interés**: el capital queda igual y el vencimiento se corre un
  mes. El préstamo sigue vivo.
- **No paga**: con el botón *No pagó este mes*, esos 60.000 se suman al capital.
  Pasa a deber 260.000 y el mes siguiente el 30% se calcula sobre 260.000
  (o sea 78.000). Interés compuesto.
- **En cuotas**: el total queda fijo desde el día uno y cada cuota lo va bajando.
- **Plan personalizado**: con % por mes, el interés es simple sobre lo que dura el
  plan (`capital × tasa × meses`); con % del plan, se cobra una sola vez. La cuota se
  redondea a lo que elijas y el total sale de ella, así el número que le decís al
  cliente es exacto. Con total cerrado manda el total: si no divide justo, la última
  cuota lleva la diferencia.
- **Qué es ganancia**: lo que entra tapa primero lo que prestaste, y recién lo que
  sobra es ganancia. Por eso siempre cierra: prestado = recuperado + lo que falta
  recuperar + lo que no volvió, y cobrado = recuperado + ganancia.
- **Cuándo se termina un plan**: cuando entró todo el total pactado, o cuando lo
  cerrás con *Saldó todo*. Si en la última cuota paga menos, queda abierto por la
  diferencia.
- **Planes semanales**: la cuota sale de la lista de precios de `lib/planes.ts`.
  Los plazos de 8, 10 y 12 semanas van a 11,5% semanal parejo; los de 16 y 20 son
  montos pactados, con descuento por volumen para los préstamos grandes.
  Para un monto que no está en la lista, la cuota se calcula en proporción entre los
  dos escalones vecinos y se redondea al cien. Para un plazo que no está en la lista,
  la cuota la escribís vos: la app no inventa una tasa que nunca pactaste.
- **Atrasos**: se marcan en rojo con los días de atraso, pero el monto no cambia
  solo. Si querés cobrarle algo extra, lo cargás vos.

Todo eso está en `lib/calc.ts` y hay tests que lo verifican contra la planilla:

```bash
npm test
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta la app en tu compu |
| `npm run build` | Compila para producción |
| `npm run lint` | Revisa el código |
| `npm test` | Verifica los cálculos de préstamos, importes y teléfonos |
| `python3 scripts/generar-iconos.py` | Regenera los íconos (el billete sobre el azul) |

## Respaldo

`.github/workflows/respaldo-prestamos.yml` vuelca la base todas las noches a la
rama `respaldos`. Necesita un secret del repositorio llamado
`SUPABASE_DB_URL_PRESTAMOS`: sacalo de Supabase → **Connect → Session pooler**
(puerto 5432; la conexión directa es solo IPv6 y GitHub no la alcanza).

Para bajar los datos a mano, *Ajustes → Bajar una copia*.

## Estructura

```
prestamos/
├─ app/              Pantallas y acciones del servidor
├─ components/       Piezas de interfaz
├─ lib/
│  ├─ calc.ts        Toda la matemática de los préstamos
│  ├─ armado.ts      Del formulario al préstamo (lo usan la vista previa y el servidor)
│  ├─ historial.ts   La línea de tiempo y la cuenta de cada cliente
│  ├─ revision.ts    Comprueba que cada vencimiento cierre con los cobros
│  ├─ fechas.ts      Fechas sin líos de zona horaria
│  ├─ whatsapp.ts    Armado de los mensajes y del link
│  ├─ plantillas.ts  Plantillas editables y sus etiquetas
│  ├─ planes.ts     Lista de precios de los planes semanales
│  └─ datos.ts       Consultas a Supabase
├─ scripts/          Tests de cálculo y generador de íconos
└─ supabase/         Migraciones SQL
```

## Ideas para más adelante

- Recordatorio automático el día que vence un préstamo.
- Registrar el interés punitorio por día de atraso.
- Exportar a Excel o PDF para tener respaldo.
