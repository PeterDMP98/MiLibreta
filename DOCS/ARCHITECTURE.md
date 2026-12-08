# Arquitectura y Estructura del Proyecto — MiLibreta

---

## 1. Estructura de Carpetas

```text
MiLibreta/
├── DOCS/                         # Documentación maestra del proyecto
│   ├── README.md
│   ├── AI_RULES.md
│   ├── ARCHITECTURE.md
│   ├── DESIGN_SYSTEM.md
│   ├── TASKS.md
│   └── PROGRESS.md
├── src/
│   ├── app/                      # Pantallas y rutas (Expo Router)
│   │   ├── _layout.tsx           # Arranque: SQLite, i18n, fondo base y navegación
│   │   ├── index.tsx             # Pantalla 1: Inicio (Balance, Buscador, Lista)
│   │   ├── settings.tsx          # Ajustes: Idioma, Moneda, País WhatsApp, Sync, PIN
│   │   ├── debtor/
│   │   │   ├── [id].tsx          # Pantalla 2: Perfil del Deudor e historial
│   │   │   └── form.tsx          # Modal: Crear / Editar deudor
│   │   └── modal/
│   │       └── transaction.tsx   # Pantalla 3: Modal rápido Deuda/Abono + Foto (Crear/Editar)
│   ├── components/               # Componentes UI reutilizables y uniformes
│   │   ├── GlassCard.tsx
│   │   ├── AmountDisplay.tsx
│   │   ├── QuickDetailChips.tsx
│   │   ├── PhotoEvidencePicker.tsx
│   │   ├── PhotoViewerModal.tsx
│   │   ├── PinPromptModal.tsx
│   │   └── SyncStatusBadge.tsx
│   ├── db/                       # Capa de datos local (SQLite)
│   │   ├── sqlite.ts             # Conexión y migraciones iniciales
│   │   ├── debtorRepo.ts         # CRUD de deudores y cálculo de saldos
│   │   └── transactionRepo.ts    # CRUD de movimientos y filtros
│   ├── services/                 # Lógica externa e infraestructura
│   │   ├── supabase.ts           # Cliente Supabase y autenticación
│   │   ├── syncEngine.ts         # Motor Push/Pull offline-first
│   │   ├── photoService.ts       # Captura, compresión y almacenamiento local/nube
│   │   ├── securityService.ts    # Validación de PIN propio (hash) y biometría
│   │   └── whatsappService.ts    # Generación de resumen de cobro traducido
│   ├── i18n/                     # Internacionalización extensible
│   │   ├── index.ts              # Configuración i18next + detección de idioma
│   │   └── locales/
│   │       ├── es.json           # Español (idioma base)
│   │       └── en.json           # Inglés
│   ├── store/
│   │   └── useAppStore.ts        # Estado global (filtros, modo sync, idioma, moneda)
│   ├── theme/
│   │   └── tokens.ts             # Colores, tintes derivados, radios, espaciados y tipografía
│   ├── types/
│   │   └── models.ts             # Contratos TypeScript del dominio
│   └── utils/
│       └── currency.ts           # Conversión centésimas ↔ texto y formato por moneda
```

---

## 2. Modelo de Datos (SQLite Local y Supabase Nube)

### Tabla `debtors` (Deudores)
| Campo | Tipo Local / Nube | Descripción |
| :--- | :--- | :--- |
| `id` | `TEXT` / `UUID` (PK) | Generado en cliente (`UUID v4` vía `expo-crypto`) |
| `business_id` | `TEXT` / `UUID` (FK) | Identificador del negocio (nulo en modo solo local) |
| `name` | `TEXT` (Requerido) | Nombre completo del deudor |
| `nickname` | `TEXT` (Opcional) | Apodo o referencia rápida (ej. "Vecino esquina") |
| `phone` | `TEXT` (Opcional) | Número para búsqueda y envío por WhatsApp |
| `notes` | `TEXT` (Opcional) | Observaciones generales del cliente |
| `created_at` | `TEXT` / `TIMESTAMPTZ` | Fecha de creación en formato ISO UTC |
| `updated_at` | `TEXT` / `TIMESTAMPTZ` | Última modificación del cliente en ISO UTC (clave LWW) |
| `server_updated_at` | `TIMESTAMPTZ` (Solo nube) | Marca temporal asignada por trigger PostgreSQL (cursor de Pull) |
| `deleted_at` | `TEXT` / `TIMESTAMPTZ` | Borrado lógico; nulo si está activo |
| `sync_status` | `TEXT` (Solo local) | `'pending'`, `'synced'` o `'error'` |

### Tabla `transactions` (Movimientos: Deudas y Abonos)
| Campo | Tipo Local / Nube | Descripción |
| :--- | :--- | :--- |
| `id` | `TEXT` / `UUID` (PK) | Generado en cliente (`UUID v4` vía `expo-crypto`) |
| `debtor_id` | `TEXT` / `UUID` (FK) | Referencia al deudor |
| `business_id` | `TEXT` / `UUID` (FK) | Identificador del negocio |
| `type` | `TEXT` | `'debt'` (deuda/cargo) o `'payment'` (abono) |
| `amount` | `INTEGER` / `BIGINT` | Monto positivo entero en **centésimas (`valor × 100`)**, sin flotantes |
| `detail` | `TEXT` (Requerido) | Campo libre: producto, préstamo, descuadre, etc. |
| `photo_local_uri` | `TEXT` (Solo local) | Ruta **relativa** interna (ej. `evidence/<id>.jpg`), resuelta en runtime |
| `photo_remote_path` | `TEXT` | Ruta del archivo en Supabase Storage |
| `occurred_at` | `TEXT` / `TIMESTAMPTZ` | Fecha y hora real del movimiento (editable, por defecto actual) |
| `created_at` | `TEXT` / `TIMESTAMPTZ` | Fecha de registro en ISO UTC |
| `updated_at` | `TEXT` / `TIMESTAMPTZ` | Última modificación del cliente en ISO UTC (clave LWW) |
| `server_updated_at` | `TIMESTAMPTZ` (Solo nube) | Marca temporal asignada por trigger PostgreSQL (cursor de Pull) |
| `deleted_at` | `TEXT` / `TIMESTAMPTZ` | Borrado lógico |
| `sync_status` | `TEXT` (Solo local) | `'pending'`, `'synced'` o `'error'` |

### Tabla `app_settings` (Solo Local)
Almacena pares clave-valor: `sync_enabled`, `last_sync_at`, `language` (`es` | `en`), `currency_code`, `default_country_code` (ej. `57`), `pin_enabled`, `biometrics_enabled`. El hash del PIN propio se guarda exclusivamente en `expo-secure-store`.

### Tabla `businesses` (Solo Nube - Supabase)
Agrupa los datos bajo un `owner_id` (usuario autenticado) para que múltiples celulares que inicien sesión con la **misma cuenta de correo/contraseña** compartan exactamente la misma libreta protegida por **RLS**.

---

## 3. Flujos Críticos de Ingeniería

### Flujo Financiero: Precisión, Sobrepagos y Borrado en Cascada
* **Almacenamiento en centésimas (`× 100`):** Todos los montos se almacenan como enteros multiplicados por `100` (ej. `COP $15.000` → `1500000`; `USD $12.50` → `1250`). Así se soportan monedas con 0 o 2 decimales sin usar punto flotante ni corromper registros al cambiar de moneda. Cambiar la moneda en `Ajustes` únicamente cambia el símbolo y el formato visual (no realiza conversión cambiaria de datos históricos).
* **Saldos y sobrepagos:** El saldo de cada deudor es `SUM(debt) - SUM(payment)` sobre movimientos activos (`deleted_at IS NULL`). Si un abono supera la deuda actual, el resultado negativo representa **saldo a favor** del cliente. El **Total general por cobrar** suma exclusivamente saldos positivos (`> 0`), evitando que el saldo a favor de una persona oculte la deuda de otra.
* **Borrado lógico en cascada:** Al eliminar un deudor (`deleted_at`), se marcan también como `deleted_at` (y `sync_status = 'pending'`) todos sus movimientos activos. Toda consulta financiera filtra `deleted_at IS NULL` en ambas tablas.

### Flujo de Sincronización Dual (Offline-First)
1. **Modo Local activo (`sync_enabled = false`):** Toda operación ocurre exclusivamente en SQLite y almacenamiento local. No se requieren credenciales ni red.
2. **Adopción inicial (Local → Sincronizado):** Al iniciar sesión y activar sincronización en un dispositivo con datos previos locales (`business_id IS NULL`), los deudores y movimientos locales adoptan automáticamente el `business_id` del negocio autenticado y se marcan `sync_status = 'pending'` para respaldarse.
3. **Modo Sincronizado activo (`sync_enabled = true`):**
   * Al crear o editar, se guarda primero en SQLite con `sync_status = 'pending'`.
   * Cuando hay conexión (al guardar, al abrir la app o al deslizar para refrescar), `syncEngine` ejecuta:
     1. **Push Deudores:** `upsert` de `debtors` pendientes.
     2. **Push Evidencias:** Subida de fotos pendientes al bucket privado `evidence-photos` bajo la ruta `{business_id}/{transaction_id}.jpg`.
     3. **Push Movimientos:** `upsert` de `transactions` pendientes con su `photo_remote_path`.
     4. **Pull Incremental seguro:** Descarga de cambios en Supabase usando `server_updated_at > last_sync_at` (columna gestionada por trigger del servidor para evitar pérdida de registros por relojes desfasados o ediciones hechas offline).
     5. **Resolución de conflictos:** *Last-Write-Wins* comparando `updated_at` en UTC del cliente.

### Flujo de Evidencia Fotográfica
1. El usuario toca el botón de cámara (o galería) en el modal de movimiento.
2. La imagen se redimensiona a un máximo de `1080px` de ancho y se comprime a JPEG `70%` (~150–250 KB).
3. Se guarda de forma persistente en `evidence/{transaction_id}.jpg` dentro del directorio interno de la app, almacenando en SQLite únicamente esa **ruta relativa** (evitando rutas rotas tras actualizaciones del contenedor en iOS).
4. En otro dispositivo sincronizado, la imagen se descarga bajo demanda mediante URL firmada y se cachea localmente con la misma ruta relativa.

### Flujo de Seguridad Operativa y WhatsApp
* **Seguridad (PIN propio + Biometría):** El usuario configura un PIN propio de MiLibreta (4–6 dígitos, guardado con hash + salt en `expo-secure-store`) y opcionalmente habilita desbloqueo biométrico (`expo-local-authentication`). Se solicita antes de editar o eliminar deudores y movimientos.
* **WhatsApp:** Si el deudor tiene teléfono sin indicativo de país, se antepone automáticamente `default_country_code` (configurable en `Ajustes`, por defecto `57`). Si no tiene teléfono guardado, se abre WhatsApp con el texto listo (`whatsapp://send?text=...`) para elegir el contacto manualmente.

### Flujo de Internacionalización (i18n)
* Al primer inicio, detecta el idioma del dispositivo: si es inglés usa `en`, en cualquier otro caso usa `es`.
* El usuario puede cambiar entre **Español** e **Inglés** en `Ajustes` con cambio inmediato en toda la app.
* Agregar un tercer idioma en el futuro solo requiere crear un nuevo archivo JSON en `src/i18n/locales/` y registrarlo en `src/i18n/index.ts`.