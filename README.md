# MiLibreta

**La libreta digital inteligente para controlar fiados, préstamos y cuentas por cobrar sin perder un solo peso.**

**MiLibreta** es una aplicación móvil multiplataforma (**Android e iOS**) diseñada para negocios, tiendas de barrio, talleres, emprendedores y personas que hoy anotan deudas en cuadernos de papel o notas sueltas del celular. Funciona **100% sin internet (Offline-First)** y ofrece **sincronización opcional en la nube** para consultar y actualizar la misma libreta desde varios dispositivos al mismo tiempo.

---

## Descargar APK para Android

Puedes descargar e instalar **MiLibreta** directamente en tu celular Android desde **GitHub Releases** (Android 7.0+ / API 24+, compatible con dispositivos ARM 64-bit y 32-bit):

* **Descarga directa (APK v1.0.0):** [Descargar MiLibreta-v1.0.0.apk](https://github.com/PeterDMP98/MiLibreta/releases/latest/download/MiLibreta-v1.0.0.apk)
* **Todas las versiones y notas de lanzamiento:** [Ver GitHub Releases](https://github.com/PeterDMP98/MiLibreta/releases/latest)

### Cómo instalarla en tu celular
1. Toca el enlace **Descargar MiLibreta-v1.0.0.apk** desde el navegador de tu teléfono Android.
2. Abre el archivo descargado; si Android lo solicita, activa el permiso **Instalar apps desconocidas** para tu navegador.
3. Confirma **Instalar** y empieza a usarla al instante en **Modo Local** (sin crear cuenta ni requerir internet).

---

## Objetivo del Proyecto

Eliminar las pérdidas de dinero, olvidos y discusiones por cuentas mal anotadas en pequeños comercios y préstamos personales, reemplazando el cuaderno físico por una herramienta **tan rápida como anotar en papel**, pero con:

* Cálculo automático e inalterable de saldos.
* Evidencia fotográfica inmediata en cada movimiento.
* Cobro claro y respetuoso por WhatsApp en un solo toque.
* Respaldo opcional en la nube para nunca perder la cartera si se daña o pierde el celular.

---

## ¿Qué Hace Diferente a MiLibreta?

* **Cero fricción (sin catálogos complejos):** No obliga a crear inventarios ni listas eternas de productos. Cada deuda o abono se registra en segundos con un monto, chips rápidos tocables (*Préstamo*, *Mercancía*, *Descuadre*, *Otro*) y un campo libre **Detalle**.
* **Evidencia fotográfica integrada:** Botón de cámara en cada registro para fotografiar mercancía, vales, facturas o comprobantes. Las fotos se comprimen automáticamente (`1080px` / JPEG `70%`) para ocupar mínimo espacio.
* **Control financiero exacto:**
  * **Total general por cobrar** visible al instante (sumando únicamente saldos pendientes positivos).
  * Historial cronológico completo por persona, con soporte para abonos parciales, pagos totales y **saldo a favor** por sobrepagos.
  * Buscador instantáneo por nombre, apodo o teléfono (insensible a tildes) y filtros (*Todos*, *Con deuda*, *Al día*).
* **Cobro rápido por WhatsApp:** Genera automáticamente un resumen limpio con el saldo actual y los últimos movimientos en el idioma activo, listo para enviar al cliente (con soporte de indicativo de país o selección manual de contacto).
* **Arquitectura Offline-First real:** Todos los datos viven primero en SQLite local. El negocio nunca se detiene si se cae el internet.
* **Seguridad para celulares compartidos:** Bloqueo opcional con **PIN propio de MiLibreta** (hash `SHA-256` con salt en almacenamiento seguro) y biometría opcional para proteger ediciones y borrados, manteniendo rápido el registro diario en mostrador.
* **Multi-idioma desde el día 1:** Disponible en **Español (`es`)** e **Inglés (`en`)**, lista para escalar a más idiomas.
* **Diseño sereno y legible:** Interfaz Glassmorphism ligera con paleta cerrada de 4 colores de alto contraste, optimizada para fluidez a 60 FPS en Android e iOS incluso bajo luz fuerte.

---

## Propuesta Comercial — ¿Cómo se Vende MiLibreta?

### Público Objetivo
* Tiendas de barrio, minimercados, panaderías, ferreterías y almacenes que manejan cuentas fiadas.
* Talleres, servicios técnicos y distribuidores locales con entregas a crédito.
* Prestamistas y finanzas personales que necesitan trazabilidad clara con respaldo visual.

### Argumentos Clave de Venta (Pitch)
1. **"Recupera lo que hoy se pierde en el cuaderno":** Un solo cobro recuperado o un descuadre evitado paga la aplicación por meses.
2. **"Sin discusiones con el cliente":** Cada deuda tiene fecha, detalle y foto de evidencia, además de un estado de cuenta claro por WhatsApp.
3. **"Controla el mostrador desde tu propio celular":** En modo sincronizado, el empleado anota en el teléfono del negocio y el dueño revisa saldos y abonos en tiempo real desde su celular personal, protegiendo ediciones y borrados con su PIN propio.
4. **"Funciona aunque no haya señal":** A diferencia de apps 100% web, MiLibreta nunca se bloquea esperando internet.

### Modelo de Monetización Sugerido (Freemium)
| Plan | Qué Incluye | Ideal Para |
| :--- | :--- | :--- |
| **Plan Local (Gratis)** | Gestión ilimitada de deudores y movimientos 100% offline, evidencia fotográfica local, cobro por WhatsApp, PIN de seguridad y multi-idioma. | Adopción rápida, pruebas sin fricción y uso en un solo celular. |
| **Plan Negocio / Pro (Suscripción mensual o anual)** | Todo lo del Plan Local + **respaldo automático en la nube**, **sincronización multi-dispositivo** (mostrador + dueño) y respaldo privado de fotos de evidencia. | Comercios activos que quieren proteger su cartera ante pérdida/robo del teléfono y trabajar con varios dispositivos. |

---

## Arquitectura y Stack Tecnológico

| Capa | Tecnología | Propósito |
| :--- | :--- | :--- |
| **App Móvil** | React Native + Expo SDK 58 + TypeScript estricto | Base única para Android e iOS |
| **Navegación** | Expo Router (`src/app/`) | Rutas tipadas y modales nativos |
| **Base de Datos Local** | `expo-sqlite` + `expo-crypto` | Persistencia relacional offline, montos en enteros (centésimas) y `UUID v4` |
| **Nube (Opcional)** | Supabase (PostgreSQL + Auth + Storage + RLS) | Sincronización incremental Push/Pull (*Last-Write-Wins*) y fotos privadas |
| **Evidencia Fotográfica** | `expo-image-picker` + `expo-image-manipulator` + `expo-file-system` | Captura rápida, compresión y rutas relativas resilientes |
| **Interfaz Visual** | `expo-blur` + `expo-linear-gradient` + `StyleSheet` | Sistema de diseño uniforme con tokens centralizados |
| **Internacionalización** | `i18next` + `react-i18next` + `expo-localization` | Español e Inglés con paridad verificada por pruebas |
| **Estado y Seguridad** | Zustand + `expo-secure-store` + `expo-local-authentication` | Estado reactivo, PIN propio con hash `SHA-256` y biometría |

---

## Inicio Rápido para Desarrolladores

### 1. Instalación y ejecución en Modo Local
```bash
npm install
npx expo start
```
Escanea el código QR con **Expo Go** en Android o iOS. En Modo Local no se requiere ninguna credencial externa.

### 2. Activar Sincronización en la Nube (Opcional — Supabase)
1. Crea un proyecto en [Supabase](https://supabase.com) y ejecuta el script SQL [`supabase/schema.sql`](./supabase/schema.sql) en el **SQL Editor** (crea tablas, triggers `server_updated_at`, políticas RLS y el bucket privado `evidence-photos`).
2. Copia [`.env.example`](./.env.example) a `.env` y completa tus credenciales públicas:
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://tu-proyecto.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=tu-anon-key
   ```
3. Reinicia Metro (`npx expo start -c`) y activa **Sincronización en la Nube** desde la pantalla de **Ajustes**.

### 3. Validación y Pruebas
```bash
npm run typecheck
npm test -- --watchAll=false
```

---

## Documentación Interna del Proyecto

Toda la documentación de arquitectura, diseño visual, reglas de ingeniería y registro de avance se encuentra en [`DOCS/`](./DOCS):

* [`DOCS/ARCHITECTURE.md`](./DOCS/ARCHITECTURE.md) — Estructura de carpetas, modelo de datos y flujos críticos.
* [`DOCS/DESIGN_SYSTEM.md`](./DOCS/DESIGN_SYSTEM.md) — Paleta cerrada de 4 colores, superficies Glass y plano de pantallas.
* [`DOCS/TASKS.md`](./DOCS/TASKS.md) y [`DOCS/PROGRESS.md`](./DOCS/PROGRESS.md) — Backlog completo por fases e historial de desarrollo.
