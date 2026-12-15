# Historial de Avance — MiLibreta

Este archivo mantiene la memoria viva del proyecto. **El agente debe leerlo al comenzar cada sesión y actualizarlo al terminar cada bloque de trabajo.**

---

## Estado Actual del Proyecto

* **Nombre de la app:** MiLibreta
* **Fase actual:** Proyecto completado (Fases 0 a 5 — 27 / 27 tareas)
* **Estado:** Completado y verificado
* **Última actualización:** 2026-12-14
* **Siguiente tarea exacta:** Opcional: recompilar nueva versión de APK (`v1.0.1`) y actualizar el Release en GitHub.

---

## Resumen por Fases

| Fase | Estado | Progreso | Notas |
| :--- | :--- | :--- | :--- |
| Fase 0: Inicialización y Cimientos | Completada | 5 / 5 | Expo SDK 58, TS 6 estricto, Jest OK |
| Fase 1: Base de Datos Local | Completada | 4 / 4 | SQLite + repos + 14 tests pasando |
| Fase 2: Interfaz Principal | Completada | 6 / 6 | Componentes Glass + 5 pantallas core |
| Fase 3: Evidencia y Utilidades | Completada | 4 / 4 | Fotos comprimidas + WhatsApp ES/EN + 20 tests |
| Fase 4: Sincronización Supabase | Completada | 4 / 4 | SQL+RLS, Auth SecureStore, Push/Pull + 23 tests |
| Fase 5: Seguridad y Pulido | Completada | 4 / 4 | PIN + biometría, auditoría i18n, bundle Android OK |

---

## Registro de Sesiones

### Sesión 0 — Definición y Documentación (2026-12-07)
* **Completado:** Creación de los 6 documentos maestros (`README.md`, `AI_RULES.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `TASKS.md`, `PROGRESS.md`).
* **Decisiones tomadas:**
  * Nombre oficial: **MiLibreta**.
  * Sin catálogo de productos; se usa campo libre `Detalle` + chips rápidos + foto de evidencia comprimida.
  * Operación dual: Modo Local (SQLite) y Modo Sincronizado opcional (Supabase).
  * Multi-idioma desde el inicio: Español (`es`) e Inglés (`en`).
  * Estética uniforme: Glassmorphism ligero con paleta cerrada de 4 colores.
* **Punto exacto para retomar:** Iniciar la **Fase 0** proponiendo el plan de archivos para las tareas `0.1` a `0.5`.

### Sesión 0.1 — Refinamiento Arquitectónico y Actualización de Docs (2026-12-07)
* **Completado:** Revisión integral y actualización de los 6 documentos maestros en `DOCS/`.
* **Decisiones técnicas incorporadas:**
  * Montos almacenados siempre en **centésimas (`valor × 100`)** como enteros para soportar monedas con 0 o 2 decimales (`COP`, `USD`) sin flotantes ni corrupción al cambiar formato.
  * Sobrepagos representados como **saldo a favor** (negativo); el *Total general por cobrar* suma únicamente saldos positivos (`> 0`).
  * Borrado lógico en cascada de movimientos al eliminar un deudor.
  * Rutas relativas (`evidence/<id>.jpg`) en `photo_local_uri` para resiliencia en iOS.
  * Columna `server_updated_at` (trigger PostgreSQL) en Supabase como cursor de Pull incremental + adopción automática de registros locales (`business_id IS NULL`) al activar Sync.
  * Selector de deudor y fecha opcional (`occurred_at`) en el modal de movimiento, flujos de edición/eliminación, código de país por defecto para WhatsApp y PIN propio de la app (hash en `expo-secure-store`) con biometría opcional.
  * Reordenamiento de `TASKS.md` para construir la pantalla base de `Ajustes` en la Fase 2 (`2.6`) y añadir `expo-crypto` para `UUID v4`.
* **Punto exacto para retomar:** Presentar el plan de ejecución de la **Fase 0 (`0.1` a `0.5`)** y comenzar la creación del proyecto Expo en la raíz.

### Sesión 1 — Fase 0: Inicialización y Cimientos (2026-12-07)
* **Tareas completadas (`TASKS.md`):** `0.1`, `0.2`, `0.3`, `0.4`, `0.5`.
* **Archivos creados/modificados:** `package.json`, `app.json`, `tsconfig.json`, `jest.config.js`, `.gitignore`, `assets/`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/theme/tokens.ts`, `src/i18n/index.ts`, `src/i18n/locales/es.json`, `src/i18n/locales/en.json`, `src/i18n/__tests__/locales.test.ts`, `src/types/models.ts`, `src/utils/currency.ts`, `src/utils/__tests__/currency.test.ts`, `src/store/useAppStore.ts`, `DOCS/TASKS.md`, `DOCS/PROGRESS.md`.
* **Decisiones o ajustes técnicos:**
  * Proyecto inicializado con Expo SDK 58 (`react` 19.3.0, `react-native` 0.88.1, `typescript` 6.0.3) y Expo Router en `src/app/`.
  * Configurado `tsconfig.json` para TypeScript 6 (`strict: true`, `noUncheckedIndexedAccess: true`, `types: ["jest"]`, alias `@/*` sin `baseUrl` deprecado).
  * Instalado `@react-native/jest-preset` junto a `jest-expo` para pruebas unitarias compatibles con RN 0.88.
  * Agregadas pruebas iniciales de paridad ES/EN (`locales.test.ts`) y aritmética entera en centésimas (`currency.test.ts`).
* **Validación realizada:** `npm run typecheck` (`0` errores) y `npm test -- --watchAll=false` (`2 suites, 7 tests pasando`).
* **Bloqueos / Pendientes:** Ninguno.
* **Punto exacto para retomar:** Planificar e implementar la **Fase 1 (`1.1` a `1.4`)**: SQLite (`sqlite.ts`), repositorios (`debtorRepo.ts`, `transactionRepo.ts`) y pruebas unitarias de saldos.

### Sesión 2 — Fase 1: Base de Datos Local Offline-First (2026-12-07)
* **Tareas completadas (`TASKS.md`):** `1.1`, `1.2`, `1.3`, `1.4`.
* **Archivos creados/modificados:** `src/db/sqlite.ts`, `src/db/debtorRepo.ts`, `src/db/transactionRepo.ts`, `src/db/__tests__/inMemorySqlite.ts`, `src/db/__tests__/ledger.test.ts`, `src/app/_layout.tsx`, `package.json`, `DOCS/TASKS.md`, `DOCS/PROGRESS.md`.
* **Decisiones o ajustes técnicos:**
  * Esquema SQLite versionado con `PRAGMA user_version`, `PRAGMA foreign_keys = ON` y `WAL`, más 5 índices para búsqueda, historial y sincronización.
  * Pruebas unitarias ejecutadas contra un motor SQLite real en memoria usando `node:sqlite` (`DatabaseSync` nativo de Node 24) inyectado mediante `DatabaseExecutor`, validando consultas SQL reales sin mocks de datos.
  * Conectado el arranque en `src/app/_layout.tsx` para inicializar SQLite, hidratar `app_settings`, contar registros pendientes y manejar errores con reintento.
  * Instalado `expo-asset` requerido por los hooks internos de `expo-sqlite` en Expo SDK 58.
* **Validación realizada:** `npm run typecheck` (`0` errores) y `npm test -- --watchAll=false` (`3 suites, 14 tests pasando`).
* **Bloqueos / Pendientes:** Ninguno.
* **Punto exacto para retomar:** Planificar e implementar la **Fase 2 (`2.1` a `2.6`)**: componentes Glass base y las 4 pantallas core (`Inicio`, `Perfil del Deudor`, `Modal de Deudor`, `Modal de Movimiento` y base de `Ajustes`).

### Sesión 3 — Fase 2: Interfaz Principal y Flujo Core (2026-12-07)
* **Tareas completadas (`TASKS.md`):** `2.1`, `2.2`, `2.3`, `2.4`, `2.5`, `2.6`.
* **Archivos creados/modificados:** `src/utils/date.ts`, `src/components/ScreenBackground.tsx`, `src/components/GlassCard.tsx`, `src/components/AmountDisplay.tsx`, `src/components/SyncStatusBadge.tsx`, `src/components/QuickDetailChips.tsx`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/debtor/form.tsx`, `src/app/debtor/[id].tsx`, `src/app/modal/transaction.tsx`, `src/app/settings.tsx`, `src/i18n/locales/es.json`, `src/i18n/locales/en.json`, `DOCS/TASKS.md`, `DOCS/PROGRESS.md`.
* **Decisiones o ajustes técnicos:**
  * Uniformidad visual garantizada con `GlassCard` (desenfoque ligero `intensity: 24` en iOS, superficie translúcida 60 FPS en Android y `disableBlur` en listas `FlatList`) y `0` hexadecimales sueltos fuera de `tokens.ts`.
  * Modal de movimiento reutilizable para crear y editar, con selector buscable de deudor (al abrir desde Inicio), foco automático en monto, chips rápidos y ajuste compacto de fecha (`occurred_at`).
  * Compatibilidad estricta con React 19 / React Native 0.88 (`ComponentRef<typeof TextInput>`).
* **Validación realizada:** `npm run typecheck` (`0` errores), auditoría de hexadecimales sueltos (`0`), y `npm test -- --watchAll=false` (`3 suites, 14 tests pasando`).
* **Bloqueos / Pendientes:** Ninguno.
* **Punto exacto para retomar:** Planificar e implementar la **Fase 3 (`3.1` a `3.4`)**: evidencia fotográfica comprimida (`photoService.ts`, `PhotoEvidencePicker`, `PhotoViewerModal`) y cobro rápido por WhatsApp (`whatsappService.ts`).

### Sesión 3.1 — Auditoría y Correcciones Pre-Fase 3 (2026-12-07)
* **Completado:** Compilación real del bundle Android (`npx expo export --platform android`, 1.296 módulos Hermes OK) y 4 correcciones preventivas sin alterar el alcance de la Fase 3.
* **Archivos creados/modificados:** `src/utils/text.ts`, `src/db/debtorRepo.ts`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/debtor/[id].tsx`, `src/app/modal/transaction.tsx`, `src/i18n/locales/es.json`, `src/i18n/locales/en.json`, `src/db/__tests__/ledger.test.ts`, `DOCS/PROGRESS.md`.
* **Mejoras aplicadas:**
  * Búsqueda insensible a tildes y eñes (`NFD`) en listado de deudores y selector de movimiento.
  * Inicialización síncrona de `i18next` antes del primer render en `_layout.tsx`.
  * Eliminación de doble consulta SQLite redundante en `Inicio` y `Perfil del Deudor` (unificado en `useFocusEffect`).
  * Aviso reforzado al eliminar un deudor que tenga saldo a favor (`balance < 0`).
* **Validación realizada:** `npm run typecheck` (`0` errores) y `npm test -- --watchAll=false` (`3 suites, 14 tests pasando`).
* **Punto exacto para retomar:** Iniciar la **Fase 3 (`3.1` a `3.4`)**: evidencia fotográfica comprimida y cobro rápido por WhatsApp.

### Sesión 4 — Fase 3: Evidencia Fotográfica y WhatsApp (2026-12-07)
* **Tareas completadas (`TASKS.md`):** `3.1`, `3.2`, `3.3`, `3.4`.
* **Archivos creados/modificados:** `package.json`, `app.json`, `src/services/photoService.ts`, `src/services/whatsappService.ts`, `src/services/__tests__/whatsappService.test.ts`, `src/components/PhotoEvidencePicker.tsx`, `src/components/PhotoViewerModal.tsx`, `src/app/modal/transaction.tsx`, `src/app/debtor/[id].tsx`, `src/i18n/locales/es.json`, `src/i18n/locales/en.json`, `DOCS/TASKS.md`, `DOCS/PROGRESS.md`.
* **Decisiones o ajustes técnicos:**
  * Uso de APIs modernas de Expo SDK 58 (`ImageManipulator.manipulate(...).resize({ width: 1080 }).renderAsync().saveAsync({ compress: 0.7, format: SaveFormat.JPEG })` y `Paths`/`Directory`/`File` de `expo-file-system`).
  * Almacenamiento persistente en `evidence/<uuid>.jpg` guardando únicamente la ruta relativa en SQLite, con limpieza automática de fotos no guardadas si el usuario cancela el modal y reseteo de `photo_remote_path` al cambiar o quitar foto en edición.
  * Resumen de WhatsApp en ES/EN con últimos 5 movimientos, normalización de indicativo de país (`default_country_code`) y soporte sin teléfono guardado (`whatsapp://send?text=...` + fallback web).
* **Validación realizada:** `npm run typecheck` (`0` errores), auditoría de hexadecimales sueltos (`0`), y `npm test -- --watchAll=false` (`4 suites, 20 tests pasando`).
* **Bloqueos / Pendientes:** Ninguno.
* **Punto exacto para retomar:** Planificar e implementar la **Fase 4 (`4.1` a `4.4`)**: script SQL + RLS Supabase, cliente Auth, motor Push/Pull offline-first y controles de almacenamiento en `Ajustes`.

### Sesión 5 — Fase 4: Sincronización Opcional en la Nube (Supabase) (2026-12-08)
* **Tareas completadas (`TASKS.md`):** `4.1`, `4.2`, `4.3`, `4.4`.
* **Archivos creados/modificados:** `supabase/schema.sql`, `.env.example`, `package.json`, `app.json`, `src/services/supabase.ts`, `src/services/syncEngine.ts`, `src/services/__tests__/syncEngine.test.ts`, `src/app/settings.tsx`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/debtor/form.tsx`, `src/app/debtor/[id].tsx`, `src/app/modal/transaction.tsx`, `src/i18n/locales/es.json`, `src/i18n/locales/en.json`, `DOCS/TASKS.md`, `DOCS/PROGRESS.md`.
* **Decisiones o ajustes técnicos:**
  * Adaptador chunked sobre `expo-secure-store` (bloques de 1800 chars) para persistir sesiones JWT de Supabase sin exceder el límite de 2048 bytes en Android/iOS.
  * Script `supabase/schema.sql` con triggers PostgreSQL para `server_updated_at`, políticas RLS estrictas por `owner_id = auth.uid()` y bucket privado `evidence-photos`.
  * Descarga bajo demanda con URL firmada + caché local en `evidence/` para evidencias sincronizadas desde otro dispositivo, más triggers no bloqueantes al iniciar, guardar y refrescar.
* **Validación realizada:** `npm run typecheck` (`0` errores), auditoría de hexadecimales sueltos (`0`), y `npm test -- --watchAll=false` (`5 suites, 23 tests pasando`).
* **Bloqueos / Pendientes:** Ninguno.
* **Punto exacto para retomar:** Planificar e implementar la **Fase 5 (`5.1` a `5.4`)**: PIN propio + biometría (`securityService.ts`, `PinPromptModal`), conexión en Ajustes/edición/borrado, auditoría completa de i18n y verificación final del bundle.

### Sesión 6 — Fase 5: Seguridad, Auditoría de Idiomas y Pulido Final (2026-12-08)
* **Tareas completadas (`TASKS.md`):** `5.1`, `5.2`, `5.3`, `5.4`.
* **Archivos creados/modificados:** `package.json`, `app.json`, `src/services/securityService.ts`, `src/services/__tests__/securityService.test.ts`, `src/components/PinPromptModal.tsx`, `src/app/settings.tsx`, `src/app/debtor/[id].tsx`, `src/i18n/locales/es.json`, `src/i18n/locales/en.json`, `src/i18n/__tests__/locales.test.ts`, `DOCS/TASKS.md`, `DOCS/PROGRESS.md`.
* **Decisiones o ajustes técnicos:**
  * PIN propio de MiLibreta (4–6 dígitos) almacenado como hash `SHA-256` con salt aleatorio en `expo-secure-store` y comparación en tiempo constante; biometría con `disableDeviceFallback: true` para mantener aislado el PIN de la app en dispositivos compartidos.
  * Desactivar o cambiar el PIN desde `Ajustes` exige verificar primero el PIN actual; en `Perfil del Deudor`, editar o eliminar deudores/movimientos solicita PIN/biometría cuando el bloqueo está activo, manteniendo sin fricción el registro de nuevas deudas/abonos.
  * Auditoría automatizada en `locales.test.ts` que recorre todo `src/` y valida que el 100% de las claves `t('...')` existen en `es.json` y `en.json` con paridad exacta.
* **Validación realizada:**
  * `npm run typecheck`: `0` errores.
  * Auditoría de paleta cerrada (`0` hexadecimales sueltos) y textos hardcodeados (`0`).
  * `npm test -- --watchAll=false`: `6 suites, 27 tests pasando`.
  * `npx expo export --platform android`: `1.380` módulos empaquetados en bytecode Hermes (`.hbc`) sin errores.
* **Bloqueos / Pendientes:** Ninguno.
* **Punto exacto para retomar:** Todas las fases (`0` a `5`) completadas. Ejecutar `npx expo start` para probar en Android/iOS y, si se desea modo nube, aplicar `supabase/schema.sql` y configurar `.env` a partir de `.env.example`.

### Sesión 7 — Correcciones de UX y Cámara Propia tras Pruebas en Dispositivo (2026-12-14)
* **Completado:** Aplicación de las 5 mejoras visuales y funcionales detectadas al probar el APK `v1.0.0` en dispositivo Android.
* **Archivos creados/modificados:** `package.json`, `app.json`, `src/utils/currency.ts`, `src/utils/__tests__/currency.test.ts`, `src/components/DatePickerModal.tsx`, `src/components/CameraCaptureModal.tsx`, `src/components/PhotoEvidencePicker.tsx`, `src/components/QuickDetailChips.tsx`, `src/app/modal/transaction.tsx`, `src/app/settings.tsx`, `src/i18n/locales/es.json`, `src/i18n/locales/en.json`, `DOCS/PROGRESS.md`.
* **Mejoras aplicadas:**
  * Selector de fecha reemplazado por calendario visual (`DatePickerModal`) en ES/EN con accesos rápidos *Hoy* / *Ayer* y bloqueo de fechas futuras.
  * Eliminado el selector duplicado de foto en `modal/transaction.tsx`, conservando únicamente el bloque limpio inferior.
  * Formateo en vivo con separadores de miles/decimales (`formatEditableAmountInput`) al escribir y editar montos (`100`, `1.000`, `100.000`, `8.000.000`).
  * Chips rápidos contextuales sin recorte: `Deuda` (*Préstamo, Mercancía, Descuadre, Otro*) y `Abono` (*Efectivo, Transferencia, Abono parcial, Pago total*).
  * Cámara propia integrada (`CameraCaptureModal` con `expo-camera`) con un único botón de captura y flash, sin abrir ni alterar la cámara del sistema.
  * Ajustes pulido: badge `Local` sin recortes, mensaje amigable de Plan Negocio en lugar de nombres técnicos de variables `.env`, y selector compacto modal para *Moneda y formato*.
* **Validación realizada:** `npm run typecheck` (`0` errores), auditoría de paleta cerrada (`0` hex sueltos) y `npm test -- --watchAll=false` (`6 suites, 29 tests pasando`).
* **Punto exacto para retomar:** Subir los cambios a GitHub y compilar/publicar APK `v1.0.1` en GitHub Releases cuando el usuario lo indique.

---

## Plantilla para Nuevas Sesiones (Copiar al cerrar cada bloque)

```markdown
### Sesión X — [Título breve del bloque] (AAAA-MM-DD)
* **Tareas completadas (`TASKS.md`):** [Ej. 0.1, 0.2, 0.3]
* **Archivos creados/modificados:** [Lista breve]
* **Decisiones o ajustes técnicos:** [Cambios relevantes si los hubo]
* **Validación realizada:** [Compilación TS, pruebas unitarias o prueba en dispositivo]
* **Bloqueos / Pendientes:** [Ninguno o detalle]
* **Punto exacto para retomar:** [Siguiente tarea de TASKS.md]
```