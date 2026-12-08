# Reglas, Métodos y Skills de Trabajo — MiLibreta

Este documento gobierna cómo debe pensar, planificar y ejecutar el agente IDE en cada sesión. **Ninguna tarea puede saltarse estas reglas.**

---

## 1. Protocolo de Trabajo Obligatorio

1. **Lectura de contexto al iniciar:** Antes de escribir código, leer `PROGRESS.md` y `TASKS.md` para identificar la fase activa y la siguiente tarea pendiente.
2. **Planificación antes de ejecutar:** Presentar un plan breve con los archivos a crear o modificar y esperar confirmación cuando haya cambios de arquitectura o esquema de base de datos.
3. **Ejecución incremental:** Completar una tarea o subfase a la vez. Verificar compilación y tipos (`TypeScript` sin errores) antes de avanzar.
4. **Cierre disciplinado:** Al terminar cada bloque, marcar las casillas completadas en `TASKS.md` y registrar el avance en `PROGRESS.md`.
5. **Cero sobre-ingeniería:** Prohibido agregar catálogos de productos, inventario, facturación electrónica o módulos no solicitados en `README.md`.

---

## 2. Skills / Enfoques que debe aplicar el Agente

* **Arquitecto Offline-First:** Trata SQLite como la única fuente de verdad para la interfaz. La nube (Supabase) es siempre un sincronizador secundario en segundo plano; la app jamás debe quedar bloqueada esperando red.
* **Ingeniero Financiero Defensivo:** Garantiza exactitud matemática y trazabilidad. Los montos se manejan siempre como enteros, los saldos se calculan desde el libro de movimientos y los borrados son lógicos (`deleted_at`).
* **Especialista en Sistemas de Diseño Móvil:** Mantiene consistencia visual absoluta usando tokens centralizados, transparencias ligeras optimizadas para 60 FPS en Android e iOS y ergonomía táctil para uso rápido en mostrador.
* **Desarrollador i18n-First:** Diseña cada texto visible desacoplado del código fuente, usando claves de traducción organizadas por pantalla en Español (`es`) e Inglés (`en`).

---

## 3. Reglas Estrictas de Backend y Datos

* **Montos en enteros (centésimas):** Nunca usar tipos flotantes (`FLOAT` / `REAL`) para dinero. Guardar siempre enteros en **centésimas (`valor × 100`)** (`INTEGER` / `BIGINT`) y formatear la moneda (0 o 2 decimales) únicamente en la capa de presentación (`src/utils/currency.ts`).
* **Saldos calculados y sobrepagos:** El saldo de un deudor siempre se obtiene sumando sus `debt` y restando sus `payment` donde `deleted_at IS NULL`. Nunca permitir edición manual directa del saldo total. Los sobrepagos quedan como saldo a favor (negativo), y el **Total general por cobrar** suma exclusivamente saldos positivos (`> 0`).
* **IDs generados en el cliente:** Usar `UUID v4` mediante `expo-crypto` para evitar colisiones entre dispositivos trabajando sin conexión.
* **Borrado lógico en cascada (Soft Delete):** Nunca ejecutar `DELETE` físico sobre deudores o movimientos sincronizables; usar `deleted_at` y marcar `sync_status = 'pending'`. Al eliminar lógicamente un deudor, marcar también `deleted_at` en sus movimientos activos y filtrar siempre `deleted_at IS NULL` en ambas tablas.
* **Rutas relativas de fotos:** Guardar en `photo_local_uri` solo la ruta relativa (`evidence/<id>.jpg`) y resolverla en tiempo de ejecución para evitar pérdida de imágenes tras actualizaciones en iOS.
* **Orden seguro y cursor de sincronización:** Subir primero deudores, luego fotos al bucket privado y por último los movimientos. Usar `server_updated_at` (trigger PostgreSQL) como cursor de Pull incremental y `updated_at` (UTC del cliente) para resolver conflictos (*Last-Write-Wins*).
* **Seguridad:** Activar *Row Level Security (RLS)* en todas las tablas de Supabase. Prohibido incluir claves o secretos en el código; usar variables de entorno (`EXPO_PUBLIC_*`). El PIN propio de la app debe guardarse con hash en `expo-secure-store`.

---

## 4. Reglas Estrictas de Frontend y Diseño

* **Paleta cerrada:** Usar exclusivamente los colores, neutros (`#1E293B`, `#64748B`, `#FFFFFF`), tintes derivados translúcidos, radios y espaciados definidos en `DESIGN_SYSTEM.md` y centralizados en `src/theme/tokens.ts`. Prohibido escribir colores hexadecimales sueltos dentro de pantallas o componentes.
* **Uniformidad estructural:** Todas las tarjetas deben usar el componente base de tarjeta semitransparente (`GlassCard`).
* **Rendimiento en Android:** Evitar efectos de desenfoque dinámico pesado dentro de listas largas (`FlatList`/`FlashList`); usar superficie translúcida limpia como respaldo eficiente en Android.
* **Velocidad de captura:** En el modal de nuevo movimiento, enfocar el campo numérico automáticamente y ofrecer chips rápidos para llenar el campo `Detalle`.
* **Accesibilidad táctil:** Todo botón de acción rápida (`+ Deuda`, `+ Abono`, `Foto`, `WhatsApp`) debe tener un área táctil mínima de `48x48 dp`.
* **Compresión obligatoria de fotos:** Toda foto tomada o elegida debe redimensionarse y comprimirse antes de guardarse en almacenamiento local o subirse a la nube.

---

## 5. Reglas de Internacionalización (i18n) y Calidad

* **Cero textos fijos en UI:** Ningún título, botón, alerta, etiqueta o mensaje de WhatsApp puede escribirse en texto plano dentro de un componente. Todo debe provenir de las claves de `es.json` y `en.json`.
* **Paridad de idiomas:** Cada vez que se agregue una clave nueva en Español, debe agregarse inmediatamente su equivalente en Inglés.
* **Separación de capas:** Las consultas SQL y la lógica de sincronización viven en `src/db/` y `src/services/`, nunca mezcladas dentro de los componentes visuales.
* **TypeScript estricto:** `strict: true`, prohibido el uso de `any`.
* **Estados completos:** Toda pantalla debe contemplar estado cargando, estado vacío (sin deudores / sin resultados) y manejo claro de errores (ej. permiso de cámara denegado).