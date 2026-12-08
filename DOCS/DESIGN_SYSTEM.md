# Sistema de Diseño Visual — MiLibreta

El objetivo estético de **MiLibreta** es proyectar **calma, orden y rapidez**: una interfaz uniforme, limpia, con bordes suaves y superficies semitransparentes (Glassmorphism ligero) que mantenga máxima legibilidad incluso bajo luz fuerte en un negocio.

---

## 1. Paleta Estricta de 4 Colores

No se deben introducir colores adicionales fuera de esta tabla y sus dos neutros de texto.

| Rol | Nombre | Código Hex | Uso Exclusivo |
| :--- | :--- | :--- | :--- |
| **Color 1: Fondo base** | Gris Hielo | `#F2F5F9` (degradado suave hacia `#E2E8F0`) | Fondo general de todas las pantallas |
| **Color 2: Acento principal** | Azul Pizarra | `#2563EB` | Botones primarios, barra activa, foco e íconos principales |
| **Color 3: Deuda / Cargo** | Coral Suave | `#E11D48` | Saldos pendientes, botón `+ Deuda` y etiquetas de cargo |
| **Color 4: Abono / Al día** | Verde Esmeralda | `#059669` | Abonos registrados, botón `+ Abono` y cuentas en `$0` |

**Neutros de lectura y soporte de contraste (definidos en `src/theme/tokens.ts`):**
* Texto principal: `#1E293B` (alto contraste sobre vidrio claro).
* Texto secundario / fechas / etiquetas: `#64748B`.
* Blanco puro de contraste: `#FFFFFF` (texto/íconos sobre botones sólidos y base de superficies glass).
* **Tintes derivados:** Se permiten variantes translúcidas (`10%–14%` de opacidad) derivadas estrictamente de los 4 colores principales para fondos suaves de badges, chips y pills (centralizadas en `tokens.ts`). El botón de **WhatsApp** se mantiene dentro de la paleta cerrada (acento Verde Esmeralda `#059669` o superficie glass con ícono Esmeralda), sin introducir hexadecimales externos.

---

## 2. Uniformidad, Bordes y Superficies Semitransparentes

* **Superficie Glass (Tarjetas):**
  * Fondo translúcido: `rgba(255, 255, 255, 0.72)` en iOS con desenfoque ligero (`intensity: 24`).
  * En Android (especialmente dentro de listas desplazables): `rgba(255, 255, 255, 0.84)` para preservar 60 FPS sin parpadeos.
  * Borde uniforme: `1px` en `rgba(255, 255, 255, 0.92)`.
  * Sombra muy suave y difusa (`rgba(15, 23, 42, 0.08)`), nunca sombras negras duras.
* **Radios de borde uniformes:**
  * Tarjetas principales y modales: `20px`.
  * Botones, campos de texto y selectores: `14px`.
  * Miniaturas de fotos de evidencia: `10px`.
  * Chips de filtro, etiquetas rápidas y badges: `999px` (píldora).
* **Espaciado base:** Escala fija de `6px`, `12px`, `16px` y `24px`. Margen lateral uniforme de `16px` en todas las pantallas.
* **Jerarquía tipográfica:** Números de saldo con dígitos tabulares (`tabular-nums`) para que las cifras se alineen limpiamente en listas.

---

## 3. Plano Visual de Pantallas

### Pantalla 1: Inicio (`Home`)
1. **Barra superior:** Nombre **MiLibreta**, píldora discreta de estado (`Local` / `Sincronizado` / `Pendiente`) e ícono de **Ajustes**.
2. **Tarjeta Glass de Balance Global:**
   * Título pequeño: *"Total por cobrar"* / *"Total receivable"*.
   * Cifra total en tamaño destacado (`32px`, negrita), sumando exclusivamente saldos pendientes positivos (`> 0`).
   * Subtítulo discreto: número de deudores con saldo pendiente.
3. **Buscador instantáneo:** Campo semitransparente con ícono de lupa y botón para limpiar.
4. **Filtros tipo píldora:** `Todos` | `Con deuda` | `Al día`.
5. **Lista de deudores:** Tarjetas uniformes con nombre + apodo a la izquierda, fecha del último movimiento debajo, y saldo actual destacado a la derecha (Coral si debe, Esmeralda si está en `$0` o con etiqueta discreta *"A favor"* si tiene sobrepago).
6. **Botón flotante (`+`):** En esquina inferior derecha (Azul Pizarra), despliega dos accesos directos: *Nuevo movimiento* y *Nuevo deudor*.

### Pantalla 2: Perfil del Deudor (`Debtor Detail`)
1. **Encabezado y acciones de perfil:** Botón volver y menú discreto (`⋯` / editar) para editar o eliminar lógicamente al deudor (con confirmación extra si tiene saldo pendiente `> 0` y protección por PIN/huella si está activa).
2. **Tarjeta Glass de Resumen:** Nombre, apodo, teléfono y saldo actual grande (con indicador *"A favor"* en Esmeralda si el saldo es negativo).
3. **Fila de acciones rápidas (3 botones uniformes):**
   * **+ Deuda** (acento Coral).
   * **+ Abono** (acento Esmeralda).
   * **WhatsApp** (dentro de la paleta cerrada, envío de resumen de cuenta).
4. **Historial de movimientos:** Lista cronológica inversa. Cada tarjeta muestra:
   * Indicador de tipo (`Deuda` o `Abono`) y monto a la derecha.
   * Texto completo del campo **Detalle**.
   * Fecha/hora discreta (`occurred_at`).
   * Si tiene evidencia: miniatura cuadrada (`48x48`) a la derecha que abre el visor en pantalla completa al tocarla.
   * Al tocar una tarjeta de movimiento se abre una hoja de acciones para **Editar** o **Eliminar** (protegida por PIN/huella si está activa).

### Pantalla 3: Modal de Nuevo / Editar Movimiento (`Quick Transaction`)
1. **Selector de deudor (condicional):** Si se abre desde el `+` de Inicio sin deudor previo, muestra arriba un selector rápido con búsqueda de deudor. Si se abre desde el Perfil del Deudor (o en modo edición), muestra el deudor preseleccionado.
2. **Selector superior:** Pestaña suave entre **Deuda** y **Abono** (adapta el color del botón principal).
3. **Monto:** Entrada numérica grande y centrada (con soporte de decimales según la moneda configurada), teclado abierto automáticamente.
4. **Chips rápidos de detalle:** `Préstamo` | `Mercancía` | `Descuadre` | `Otro` (traducidos según idioma).
5. **Campo `Detalle`:** Texto libre claro y rápido (ej. *"2 bultos de cemento"*).
6. **Fecha del movimiento (`occurred_at`):** Píldora discreta con valor por defecto *"Hoy"*, tocable para elegir una fecha anterior si se registra algo pasado.
7. **Botón de Evidencia Fotográfica:** Botón destacado con ícono de cámara para tomar foto al instante (con opción secundaria de galería). Al capturar, muestra miniatura con opción de eliminar o repetir.
8. **Botón Guardar:** Ancho completo, confirmación instantánea y cierre automático.

### Pantalla 4: Ajustes (`Settings`)
* **Idioma:** Selector directo `Español` / `English`.
* **Moneda:** Símbolo y formato local (ej. `COP $` sin decimales, `USD $` con 2 decimales), con nota clara de que solo ajusta el formato visual sin convertir montos históricos.
* **WhatsApp:** Código de país por defecto (ej. `+57`) para teléfonos locales sin indicativo.
* **Almacenamiento:** Interruptor `Modo Local` vs `Sincronización en la Nube` (con inicio de sesión y botón *Sincronizar ahora*).
* **Seguridad:** Configurar/cambiar **PIN propio de la app** y activar/desactivar desbloqueo biométrico para editar o eliminar registros.