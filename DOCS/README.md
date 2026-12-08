# MiLibreta

**MiLibreta** es una aplicación móvil multiplataforma (**Android e iOS**) diseñada para gestionar deudores de forma rápida y clara: préstamos de dinero, mercancía fiada de un almacén, descuadres o cualquier cuenta por cobrar.

Está construida bajo una arquitectura **Offline-First** (funciona 100% local sin internet) con **sincronización opcional en la nube** para consultar y actualizar saldos desde varios dispositivos (por ejemplo, un celular en el negocio y otro personal).

---

## Alcance Funcional

* **Gestión de deudores:** Registro ágil con nombre, apodo/referencia, teléfono y notas.
* **Movimientos sin catálogo de productos:** No existe base de datos de inventario. Cada deuda o abono usa un campo libre llamado **Detalle** (ej. *"Préstamo efectivo"*, *"2 sacos de arroz"*, *"Descuadre turno tarde"*), apoyado por etiquetas rápidas tocables.
* **Evidencia fotográfica rápida:** Botón de cámara integrado en cada movimiento para fotografiar el objeto, factura o comprobante con compresión automática.
* **Control financiero inmediato:**
  * Saldo total individual por persona (incluyendo soporte de **saldo a favor** por sobrepagos) e historial cronológico de deudas y abonos con edición/eliminación.
  * **Total general por cobrar** (suma exclusiva de saldos positivos pendientes).
  * Buscador instantáneo por nombre, apodo o teléfono y filtros (*Todos*, *Con deuda*, *Al día*).
* **Cobro rápido por WhatsApp:** Generación de mensaje estructurado con el saldo actual y los últimos movimientos en el idioma activo, con soporte de código de país por defecto y selección manual de contacto si el deudor no tiene teléfono guardado.
* **Almacenamiento dual:**
  * **Modo Local:** Datos y fotos guardados solo en el dispositivo.
  * **Modo Sincronizado:** Respaldo y sincronización automática multi-dispositivo mediante una cuenta compartida del negocio.
* **Seguridad operativa:** Bloqueo opcional con **PIN propio de la app** (y desbloqueo rápido biométrico opcional) para editar o eliminar registros, pensado incluso para celulares compartidos en mostrador.
* **Multi-idioma (i18n):** Lanzamiento inicial en **Español (`es`)** e **Inglés (`en`)**, con arquitectura escalable para añadir nuevos idiomas sin modificar pantallas.

---

## Stack Tecnológico

| Capa | Tecnología | Propósito |
| :--- | :--- | :--- |
| **Framework Móvil** | React Native + Expo + TypeScript | Un solo código base para Android e iOS |
| **Navegación** | Expo Router | Rutas limpias y modales nativos |
| **Base de Datos Local** | `expo-sqlite` + `expo-crypto` | Persistencia relacional 100% offline e IDs `UUID v4` nativos |
| **Nube y Sincronización** | Supabase (PostgreSQL + Auth + Storage) | Sincronización multi-dispositivo y respaldo de fotos |
| **Cámara y Fotos** | `expo-image-picker` + `expo-image-manipulator` + `expo-file-system` | Captura rápida y compresión ligera |
| **Interfaz Visual** | `expo-blur` + `expo-linear-gradient` + `StyleSheet` | Estilo Glassmorphism ligero y uniforme |
| **Internacionalización** | `i18next` + `react-i18next` + `expo-localization` | Soporte nativo para Español e Inglés extensible |
| **Estado Global** | Zustand | Filtros, idioma, sesión y estado de sincronización |
| **Seguridad Local** | `expo-local-authentication` + `expo-secure-store` | Protección biométrica / PIN |

---

## Mapa de Documentación del Proyecto

| Archivo | Contenido |
| :--- | :--- |
| `README.md` | Visión general, alcance funcional y stack tecnológico |
| `AI_RULES.md` | Reglas obligatorias, metodología, skills y buenas prácticas para el agente IDE |
| `ARCHITECTURE.md` | Estructura de carpetas, modelo de datos, flujo de sincronización, fotos e i18n |
| `DESIGN_SYSTEM.md` | Paleta de 4 colores, estilo semitransparente, uniformidad y plano de pantallas |
| `TASKS.md` | Backlog ordenado por fases con casillas de verificación |
| `PROGRESS.md` | Historial de sesiones y punto exacto de reanudación |