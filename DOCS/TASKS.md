# Plan de Tareas (Backlog) — MiLibreta

El agente debe ejecutar las tareas en orden estricto, marcando `[x]` únicamente cuando la tarea esté implementada y verificada sin errores.

---

## Fase 0: Inicialización y Cimientos
- [x] **0.1** Crear proyecto Expo en la raíz del repositorio (conservando `DOCS/`) con TypeScript estricto, Expo Router, `expo-crypto` y configuración base de pruebas unitarias.
- [x] **0.2** Configurar estructura de carpetas definida en `ARCHITECTURE.md`.
- [x] **0.3** Crear `src/theme/tokens.ts` con la paleta exacta de 4 colores, neutros (`#FFFFFF` incluido), tintes translúcidos derivados, radios y espaciados de `DESIGN_SYSTEM.md`.
- [x] **0.4** Configurar internacionalización (`i18next` + `expo-localization`) con archivos base `src/i18n/locales/es.json` y `en.json`.
- [x] **0.5** Crear modelos y tipos en `src/types/models.ts`, utilidades de moneda en centésimas (`src/utils/currency.ts`) y store inicial en `src/store/useAppStore.ts`.

## Fase 1: Base de Datos Local (Offline-First)
- [x] **1.1** Implementar `src/db/sqlite.ts` con tablas `debtors`, `transactions`, `app_settings` e índices.
- [x] **1.2** Implementar `src/db/debtorRepo.ts` (crear, editar, soft delete en cascada con movimientos, búsqueda por nombre/apodo/teléfono, listado con saldo calculado y total general por cobrar solo sobre saldos positivos).
- [x] **1.3** Implementar `src/db/transactionRepo.ts` (registrar deuda/abono en centésimas, historial por deudor, editar y soft delete).
- [x] **1.4** Escribir pruebas unitarias para validar cálculo de saldos (deudas, abonos parciales, abono total, sobrepago/saldo a favor, total general positivo y borrados lógicos en cascada).

## Fase 2: Interfaz Principal y Flujo Core
- [x] **2.1** Construir componentes base: `GlassCard`, `AmountDisplay`, `SyncStatusBadge` y fondo degradado uniforme.
- [x] **2.2** Construir Pantalla 1 (`Inicio`): tarjeta de total general, buscador instantáneo, filtros (`Todos` / `Con deuda` / `Al día`), lista de deudores (incluyendo indicador de saldo a favor) y botón flotante `+`.
- [x] **2.3** Construir modal de creación y edición de deudores (`debtor/form.tsx`).
- [x] **2.4** Construir Pantalla 2 (`Perfil del Deudor`): encabezado con edición/eliminación de deudor, saldo actual, botones `+ Deuda` / `+ Abono`, historial cronológico y hoja de acciones (editar/eliminar movimiento).
- [x] **2.5** Construir Pantalla 3 (`Modal de Nuevo / Editar Movimiento`): selector de deudor (cuando se abre desde Inicio), selector Deuda/Abono, monto numérico con foco automático, chips rápidos, campo libre `Detalle` y selector opcional de fecha (`occurred_at`).
- [x] **2.6** Construir pantalla base de `Ajustes` (`settings.tsx`) con selector de idioma (`Español`/`English`), moneda y código de país por defecto para WhatsApp.

## Fase 3: Evidencia Fotográfica y Utilidades de Negocio
- [x] **3.1** Implementar `src/services/photoService.ts` (permisos de cámara/galería, compresión a `1080px` / JPEG `70%` y guardado local persistente con rutas relativas `evidence/<id>.jpg`).
- [x] **3.2** Integrar `PhotoEvidencePicker` en el modal de movimiento.
- [x] **3.3** Integrar miniaturas en el historial del deudor y visor de imagen en pantalla completa (`PhotoViewerModal`).
- [x] **3.4** Implementar `src/services/whatsappService.ts` para generar y abrir el resumen de deuda por WhatsApp en el idioma activo (con código de país por defecto y opción sin teléfono guardado).

## Fase 4: Sincronización Opcional en la Nube (Supabase)
- [x] **4.1** Preparar script SQL de tablas (`server_updated_at` + triggers PostgreSQL), índices, políticas RLS y bucket privado `evidence-photos` para Supabase.
- [x] **4.2** Implementar `src/services/supabase.ts` (cliente + autenticación por correo/contraseña compartida por negocio) usando variables de entorno.
- [x] **4.3** Implementar `src/services/syncEngine.ts` (adopción inicial Local → Sync, Push Deudores → Push Fotos → Push Movimientos → Pull Incremental por `server_updated_at` con resolución Last-Write-Wins por `updated_at`).
- [x] **4.4** Conectar la sección de Almacenamiento (`Modo Local` / `Modo Sincronizado`, inicio de sesión y botón *Sincronizar ahora*) en `Ajustes`.

## Fase 5: Seguridad, Auditoría de Idiomas y Pulido
- [x] **5.1** Implementar `src/services/securityService.ts` y `PinPromptModal` (PIN propio de la app con hash en `expo-secure-store` + desbloqueo biométrico opcional con `expo-local-authentication`).
- [x] **5.2** Conectar la sección de Seguridad en `Ajustes` y proteger edición/eliminación de deudores y movimientos cuando el bloqueo esté activo.
- [x] **5.3** Auditoría completa de i18n: verificar que el 100% de los textos, alertas y mensajes existen en `es.json` y `en.json` sin textos fijos.
- [x] **5.4** Verificar estados vacíos, manejo de errores sin conexión y fluidez visual en Android e iOS.