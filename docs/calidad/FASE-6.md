# Testeo total de PlatóLive · Fase 6: UI y UX

Versión: **3.16.1** con los cambios de las Fases 3–5 (solo pruebas y filtro). Fecha: 14-12-2026.

**Herramientas nuevas:**

| Fichero | Qué hace |
|---|---|
| `tests/ux/auditoria.js` | Para las pantallas de la app (3 tamaños), las de móvil (4 tamaños), el recinto y la salida mide: objetivos de clic, contraste WCAG contra el fondo real, desbordes, recorrido con Tab, foco visible y `prefers-reduced-motion`. Guarda capturas |
| `tests/ux/salida-grafica.js` | Por concurso, en la salida: zona segura, tamaño de letra, textos de 479 caracteres, colores fijos y destello al cargar |
| `tests/e2e/tareas.test.js` | Las 10 tareas del operador, con clics, teclas y tiempo |
| `tests/e2e/capa-transparente.test.js` | Transparencia de `/salida/capa` |
| `tests/utilidades/tarea.js` | Hace clic en lo que se ve por su texto, cuenta clics, teclas y diálogos, y mide la respuesta de la interfaz |

**Resultados** en `tests/ux/resultados/`:
- `auditoria-2026-12-14-18-40.md`
- `salida-43-concursos-2026-12-14.txt` (los 43 concursos) y `salida-2026-12-14-19-01.md` (detalle de 4, con la carga y los colores)
- `tareas.json`

**Dos cosas que conviene saber:**
- La «pantalla de salud» que pide el prompt **no existe**. Lo más parecido es el panel «Comprobaciones» del Directo → PL-047.
- Las pantallas `#contenido` y `#concursos` son la misma: el editor de contenido es la pestaña «Preguntas y jugadores» de cada concurso.

**Resumen:**
- Lo mejor:
  - el Directo es rápido (casi todas las tareas en 1–4 clics y con atajos);
  - el foco del teclado se ve en todas partes;
  - no hay barras de desplazamiento horizontal en ningún tamaño;
  - las vistas de móvil son claras;
  - la salida carga sin destello.
- Lo peor:
  - **la salida «transparente» no es transparente** (PL-038, S2);
  - **cambiar el nombre de un concursante no llega a la pantalla** hasta recargar el concurso (PL-039, S2);
  - los **textos largos se salen de la pantalla** en la mitad de los concursos;
  - los **botones del Directo son pequeños** (34 px, frente a los 64 px del objetivo);
  - los botones azules no llegan al contraste mínimo.

## 6.1 Heurísticas por pantalla (1 = mal, 5 = muy bien)

| Pantalla | Estado visible | Prevención de errores | Velocidad | Legibilidad bajo presión | Consistencia | Feedback | Recuperación |
|---|---|---|---|---|---|---|---|
| Panel de operador (Directo) | **4** | **4** | **5** | **2** | **4** | **4** | **3** |
| Salida | 4 | — | — | **3** | 4 | 5 | 4 |
| Editor de transiciones | 3 | 4 | 3 | 2 | 3 | 2 | 3 |
| Editor de contenido (Concursos) | 4 | 3 | 4 | 3 | 4 | 4 | 3 |
| Escaleta (Programas) | 4 | 3 | **2** | 3 | 4 | 4 | 3 |
| Vista de presentador | 4 | — | — | 4 | 4 | 4 | 3 |
| Vista de concursante (pulsador y votar) | 5 | 4 | 5 | 5 | 4 | 4 | 4 |
| Configuración (Salidas y mezclador, Tema) | 3 | 4 | 4 | 3 | 4 | 4 | 3 |
| Pantalla de salud | — (no existe) | | | | | | **2** |

**Por qué cada nota del Directo:**
- **Estado visible: 4.** Arriba se ven «EN DIRECTO», el concurso, cuántas salidas hay conectadas, la conexión con el servidor, si está guardado y la hora. La copia de la salida está siempre a la vista. La escaleta marca «Siguiente». Le falta el estado de vMix u OBS en la barra de arriba: solo aparece en Comprobaciones, que tres de los cuatro diseños de «Vista» ocultan.
- **Prevención de errores: 4.**
  - A favor: Deshacer (botón y Ctrl+Z), «Bloquear» (probado: con el bloqueo, «+50» no hace nada) y la confirmación al reiniciar.
  - En contra: no hay rehacer (PL-019), los atajos se saltan los botones apagados (PL-017) y «✕ Quitar del programa» no pide confirmación.
- **Velocidad: 5.** Pasar de concurso es una tecla (Av Pág). Corregir unos puntos mal dados, 3 clics (+50, Deshacer, +50). La búsqueda de acciones está en Ctrl+K y el botón de la siguiente acción, en azul.
- **Legibilidad: 2.**
  - **Los 13 botones de juego miden 34 px** de alto, para un objetivo de 64.
  - El 99 % de los objetivos de la app miden menos de 44 px: es una interfaz de escritorio de densidad normal.
  - Los botones azules tienen 3,2:1 de contraste y la etiqueta «Av Pág», 3,16:1.
  - A 1366×768 el marcador queda por debajo del pliegue.
- **Consistencia: 4.** La misma botonera, los mismos colores (correcta en verde, siguiente en azul) y los mismos atajos en los 43 concursos (Fase 3). Un detalle: el lápiz «✎» del marcador cambia los **puntos**, no el nombre, aunque parezca lo contrario (en la tarea 3 me equivoqué así).
- **Feedback: 4.** Del clic al primer cambio en pantalla, 15–76 ms de mediana en todas las tareas (máximo 138 ms al bloquear). La interfaz espera al servidor, pero en la red local tarda 2 ms.
- **Recuperación: 3.**
  - A favor: el aviso de red sin PIN, la reconexión sola y un reinicio del servidor que no deja nada a medias (Fase 4).
  - En contra: no hay pantalla de salud, y los diálogos `prompt()` y `confirm()` del navegador congelan el panel mientras están abiertos (PL-043).

**Las demás pantallas**, en breve:
- **Salida:** feedback de 2 ms de la acción a la pantalla; se recupera bien. Legibilidad 3, por los textos largos (PL-040) y las letras pequeñas (PL-045).
- **Editor de transiciones:** las notas salen de la Fase 4 (PL-030 a PL-034).
- **Escaleta:** solo se ordena con ▲▼, así que llevar el concurso 43 al primer puesto son 42 clics (PL-044).
- **Presentador:** letra grande y clara, y avisa de «aún no está en pantalla». No enseña si está conectado; el pulsador sí. Su etiqueta «DIRECTO» tiene 2,73:1 de contraste.
- **Configuración:** explica bien qué poner en vMix y OBS. «Probar» comprueba la conexión, pero el resultado no se queda a la vista en el Directo.

## 6.2 Tareas (recorridas en Chrome con ratón y teclado de verdad)

El tiempo KLM es una estimación (clic: 1,1 s; tecla: 0,28 s; pensar antes de cada clic: 1,35 s). La respuesta es del clic al primer cambio del DOM.

| # | Tarea | Clics | Teclas | Pantallas | KLM | Respuesta p50 / máx. | Resultado |
|---|---|---|---|---|---|---|---|
| 1 | Montar un programa nuevo con dos concursos de la galería | 9 | 0 | 3 | 22 s | 25 / 76 ms | ✓ «Programa 1» con los 2 |
| 2 | Corregir unos puntos dados al jugador equivocado | 3 | 0 | 1 | 7 s | 44 / 48 ms | ✓ (+50 mal, Deshacer, +50 bien) |
| 3 | Cambiar el nombre de un concursante en una pausa | 3 | 8 | 1 | 10 s | 35 ms | ✗ **se guarda en el proyecto pero no llega a la pantalla** → PL-039 |
| 4 | Recuperar la salida tras cerrar sin querer su pestaña | 1 | 0 | 1 | 3 s | 29 ms | ✓ de vuelta en 153 ms, en el mismo punto |
| 5 | Crear un stinger con corte de vMix desde cero | 4 + elegir tipo | 0 | 1 | 10 s | 33 / 50 ms | ✓ (sin aviso de si la capa tapa en el corte: PL-029) |
| 6 | Pasar al siguiente concurso del programa | 0 | 1 (Av Pág) | 0 | 0,3 s | — | ✓ |
| 7 | Pantalla dividida y vuelta | 2 | 0 | 1 | 5 s | 63 ms | ✓ |
| 8 | Votación del público con las opciones de la pregunta, y cerrarla | 3 | 0 | 1 | 7 s | 39 ms | ✓ |
| 9 | Bloquear los controles en una pausa y desbloquear | 3 | 0 | 1 | 7 s | 15 / 138 ms | ✓ con el bloqueo, «+50» no hace nada |
| 10 | Empezar un concurso desde cero (reiniciar y primera pregunta con opciones) | 4 (uno es el `confirm()` del navegador) | 0 | 1 | 10 s | 32 / 42 ms | ✓ |

En la tarea 3 el camino «natural», el lápiz del marcador, abre un `prompt()` que pide **puntos** («Puntos de Jugador 1»). Escribir un nombre ahí no hace nada (lo descarta `isNaN`). El nombre se cambia en Concursos → Preguntas y jugadores. El proyecto se guarda bien, pero `aplicarAPartida` no actualiza `partida.jugadores`, así que la salida sigue con el nombre viejo hasta que se vuelve a cargar el concurso, y eso lo reinicia.

## 6.3 Salida gráfica (43 concursos, a 1920×1080)

| Comprobación | Resultado |
|---|---|
| **Fondo transparente** (`/salida/capa`, con el fondo por defecto del navegador transparente, como en vMix y OBS) | ✗ **0 % de píxeles transparentes**: `html { background: #000 }` en `salida.css:2` y en el `<style>` de `salida.html`. Solo `body.transp` es transparente. Con el `html` transparente salen el 82 % → **PL-038 (S2)** |
| Destello blanco al cargar o recargar (cada fotograma del screencast) | ✓ Ninguno: 0 % de píxeles blancos en `/salida/principal` y en `/salida/capa` |
| **Zona segura de títulos (90 %)** con contenido normal | ✗ En los 43: el letrero de arriba, el marcador de abajo y los rótulos de fondo («HOTEL», «BAR») se salen. Cajas, 20 elementos; riesgo, 11 → PL-045 |
| Letra para TV (≥ 24 px) | ⚠ Nombres del marcador a 22–23 px y «Pregunta 1 de 2» a 22 px. Las coordenadas de Hundir la flota, a 16 px (49 textos). «Cuanto más rara», 5 textos de < 20 px → PL-045 |
| **Textos largos** (479 caracteres en cada campo; el editor no pone límite) y nombres de 20 | ✗ **En 21 de 43 concursos algún texto se sale de la pantalla o queda recortado.** Ejemplo, preguntas: la pregunta se sale por arriba, las opciones tapan el letrero y llegan al borde inferior, y el marcador tapa la opción C (captura `largo-preguntas.jpg`). También respuestas, ahorcado, hueco, público, pistas, cifra, más o menos, escalera, intruso y apuesta → PL-040 |
| Nombres de 20 caracteres en el marcador | ✓ Caben (en mayúsculas, a 22 px) |
| Colores fijos en el código de la salida | ⚠ 128 fuera de las variables del tema: 109 en `salida.css`, 15 en `salida.js` y 4 en `salida34.js`. Casi todos son decorado (bombillas, ciudad, neón, confeti y los colores de la ruleta). El color del tema no los cambia → PL-046 |

## 6.4 Accesibilidad

| Comprobación | Resultado |
|---|---|
| Navegación con teclado: ¿se llega a todo? | ⚠ Sí, salvo las ventanas de opciones (PL-031, Fase 4) |
| Foco visible (60 pulsaciones de Tab por pantalla, 12 pantallas) | ✓ En todas. Solo falta en el `iframe` de la vista previa (2 casos) |
| Orden de tabulación | ⚠ Saltos hacia atrás: transiciones 15, resultados 10, tema 9 y ayuda 8. El orden del DOM no sigue la lectura en las rejillas de dos columnas → PL-048 |
| Estados que se indican solo con color | ⚠ La correcta va en verde con ✓, y el turno con ★, bien. Pero en el marcador «Salidas 0» va en rojo, «Conectado» en verde y «Guardado» con un punto de color: el texto ayuda, pero el estado de las salidas («0» en rojo) se lee por el color → dentro de PL-047 |
| **Contraste AA** | ✗ Botón azul principal («Cargar», «Al directo», «Probar», «＋ Usar»…): blanco sobre azul a **3,2:1** en 12–13 px. «EN DIRECTO» a 3,9:1, la etiqueta de atajo «Av Pág» a 3,16:1 y «DIRECTO» del presentador a 2,73:1. Entre 3 y 70 textos por pantalla. El crono de la salida da 2,06:1 según el cálculo, pero tiene brillo y contorno: falso positivo probable → PL-042 |
| `prefers-reduced-motion` en las vistas de control | ⚠ Casi todo se para, salvo 1–2 animaciones infinitas (el punto parpadeante «lt» de «EN DIRECTO» y la luz del Directo) → PL-049 |
| `prefers-reduced-motion` en la salida | ✓ **No** lo respeta (110 animaciones siguen), como debe una salida de emisión |

## 6.5 Responsive

| Vista | Tamaños | Resultado |
|---|---|---|
| App (12 pantallas) | 1366×768, 1920×1080, 2560×1440 | ✓ Ninguna barra horizontal ni texto recortado. A 1366×768 el marcador del Directo y la línea de tiempo de transiciones quedan por debajo del pliegue (PL-032). A 2560×1440 la app no aprovecha el ancho, pero no se rompe |
| Presentador | 360×640, 390×844, 640×360, 844×390 | ✓ En horizontal, la pregunta y la correcta en dos líneas. En vertical, la correcta y las opciones caben en 844 px |
| Pulsador | los 4 | ✓ El botón ocupa casi todo, con «Espera…», el estado de conexión y el nombre |
| Votar | los 4 | ✓ Sin votación abierta, pantalla de espera clara |

---

## Hallazgos nuevos

### [PL-038] La salida «Solo grafismo (fondo transparente)» no es transparente
- Área: salida / integraciones (vMix, OBS)
- Severidad: **S2**. Puesta encima de las cámaras, tapa todo con negro. Se vería en el primer ensayo, pero la función anunciada no funciona.
- **Evidencia:**
  - **Causa:** `web/salida.css:2` y el `<style>` de `web/salida.html`: `html, body { …; background: #000 }`. `body.transp` pone el **body** transparente, pero el `html` sigue negro.
  - **Medida:** con el fondo por defecto del navegador transparente (como el Browser Input de vMix o la fuente de navegador de OBS), 0 % de píxeles transparentes; poniendo `html` transparente desde la consola, 82 %.
  - Prueba: `tests/e2e/capa-transparente.test.js` › «PL-038…» (todo).
- **Arreglo propuesto** (mínimo):
  - `html.transp { background: transparent }` en `salida.css` y en el `<style>` del HTML;
  - poner la clase al `html` además de al `body` (`salida.js:100`);
  - un `<script>` de una línea en el `<head>` que la ponga si la ruta es `/salida/capa`, para que el primer fotograma ya sea transparente.
- Estado: abierto

### [PL-039] Cambiar el nombre de un concursante con el concurso en directo no llega a la pantalla
- Área: directo / motor
- Severidad: **S2**. Un nombre mal escrito se queda en emisión. La única forma de corregirlo es volver a cargar el concurso, y eso lo reinicia.
- **Evidencia:** `server/index.js`, `aplicarAPartida`: sustituye `partida.episodio` pero no `partida.jugadores`, que se copió al crear la partida (`motor.js:29`), y el contexto que reciben las pantallas usa `par.jugadores` (`index.js:133`). En el Directo no hay forma de cambiarlo: el lápiz del marcador cambia los puntos. Prueba: `tests/e2e/tareas.test.js` › tarea 3 (todo).
- **Arreglo propuesto:** en `aplicarAPartida`, si el número de jugadores no cambia, copiar nombre y color de `ep.jugadores` a `partida.jugadores` (conservando puntos y estado) y refrescar. Además, en el marcador del Directo, que un doble clic en el nombre lo edite.
- Estado: abierto

### [PL-040] Los textos largos se salen de la pantalla o se tapan entre sí en 21 de 43 concursos
- Área: salida / editor de contenido
- Severidad: S3. Con preguntas normales no pasa, pero el editor no pone límite ni avisa, y una pregunta larga de verdad (100–150 caracteres) ya aprieta en algunos.
- **Evidencia:** `tests/ux/salida-grafica.js` con 479 caracteres por campo: textos fuera de la pantalla en preguntas, respuestas, ahorcado, hueco, público, pistas, cifra, más o menos, escalera, intruso, apuesta, revelado, rosco, parejas, ordena, tres en raya, dados, encuesta y Hundir la flota. Captura de preguntas, descrita en 6.3.
- **Arreglo propuesto:**
  1. **En la salida:** ajuste automático del texto (bajar la letra hasta un mínimo legible de 32 px y, por debajo, cortar con «…»).
  2. **En el editor:** un contador por campo, con aviso amarillo al pasar la longitud que cabe en ese concurso (se mide una vez con la misma prueba).
- Estado: abierto (propuesta)

### [PL-041] Los botones de juego del Directo miden 34 px; el objetivo es 64
- Área: UI (Directo)
- Severidad: S3. Bajo presión, el operador acierta peor; con pantalla táctil o tableta, más aún.
- **Evidencia:** auditoría: 13 de 13 botones de los paneles «Concurso» y «Pulsadores» miden menos de 64 px (37×34 px de media), en los tres tamaños de escritorio. El 99 % de los objetivos de la app miden menos de 44 px, que es lo normal en escritorio. En el Directo, donde se juega, es donde importa.
- **Arreglo propuesto:**
  - Un tamaño «grande» en «Vista» que suba la botonera de juego, el marcador y la escaleta a 64 px (el diseño «Tableta» ya existe: que lo use).
  - El botón de la siguiente acción, siempre a 64 px.
- Estado: abierto (propuesta)

### [PL-042] Contraste insuficiente (WCAG AA) en los botones principales y en las etiquetas «EN DIRECTO»
- Área: UI / accesibilidad
- Severidad: S3
- **Evidencia:** blanco sobre el azul primario: 3,2:1 en 12–13 px (hace falta 4,5:1). «EN DIRECTO», 3,9:1. «Av Pág», 3,16:1. «DIRECTO» del presentador, 2,73:1. Son de 3 a 70 textos por pantalla (la tabla completa está en `auditoria-*.md`).
- **Arreglo propuesto:** oscurecer el azul primario y el rojo de «EN DIRECTO» hasta 4,5:1 con texto blanco (o subir esos textos a 14 px en negrita, que cuentan como grandes a partir de 18,66 px, o dejarlos en 3:1 si van a 18,66 px en negrita). Es un cambio de dos variables de color.
- Estado: abierto (propuesta)

### [PL-043] El Directo usa los diálogos del navegador (`prompt`, `confirm`), que congelan el panel mientras están abiertos
- Área: UI (Directo)
- Severidad: S3
- **Evidencia:**
  - El lápiz del marcador abre `prompt('Puntos de …')` (`web/app.js:1390`) y «Reiniciar» abre un `confirm`.
  - Mientras están abiertos, la página del panel no ejecuta nada: ni la copia de la salida, ni los mensajes del servidor, ni el reloj. La salida y el resto de pantallas siguen bien.
  - Además, el lápiz parece «editar» y no se sabe que son los puntos.
- **Arreglo propuesto:** edición en línea (clic en la cifra → campo; Intro guarda y Escape cancela) y la ventana propia de la app para confirmar (`modal`), que ya existe.
- Estado: abierto (propuesta)

### [PL-044] La escaleta solo se ordena con ▲▼ (llevar el último de 43 al primero son 42 clics)
- Área: UI (Programas y escaleta del Directo)
- Severidad: S3
- **Evidencia:** `web/app.js` no tiene `draggable` en ningún sitio. Cada concurso de la escaleta solo tiene ▲, ▼ y ✕, y «✕» quita el concurso del programa sin confirmar (se puede volver a añadir).
- **Arreglo propuesto:** arrastrar y soltar con puntero (como la línea de tiempo), más «Mover a…» con un número de posición.
- Estado: abierto (propuesta)

### [PL-045] Fuera de la zona segura y letra pequeña para TV en la salida
- Área: salida
- Severidad: S4. En streaming no importa; en una tele con sobrebarrido se cortarían los bordes.
- **Evidencia:** en los 43 concursos, el letrero superior y el marcador inferior se salen del 90 %. Nombres del marcador a 22–23 px, «Pregunta 1 de 2» a 22 px y las coordenadas de Hundir la flota a 16 px.
- **Arreglo propuesto:** una opción del tema «Respetar zona segura» que meta letrero y marcador un 5 % hacia dentro, y un mínimo de 26 px para los textos de la salida.
- Estado: abierto (propuesta)

### [PL-046] 128 colores fijos en el código de la salida
- Área: salida / tema
- Severidad: S4
- **Evidencia:** `salida.css`, 109 (71 líneas); `salida.js`, 15; `salida34.js`, 4. Son las bombillas, la ciudad, el neón, el confeti y los colores de la ruleta. Con otro tema, esas partes no cambian.
- **Arreglo propuesto:** que salgan de las variables del tema (`--oro`, `--neon`, `--placa`…) o de variables nuevas del decorado.
- Estado: abierto (propuesta)

### [PL-047] No hay pantalla de salud; el estado del mezclador no está en la barra superior
- Área: UI (Directo) / recuperación
- Severidad: S3
- **Evidencia:** no existe ninguna vista de salud. El panel «Comprobaciones» del Directo lo ocultan tres de los cuatro diseños de «Vista» (`realiza`, `grafismo`, `tablet`: `web/app.js:1330`). En la barra de arriba están las salidas, la conexión y el guardado, pero no vMix ni OBS. «Salidas 0» se indica sobre todo con el color rojo.
- **Arreglo propuesto:** una «chapa» por sistema en la barra superior (vMix/OBS, salidas, móviles, red), con icono y texto además del color, que abra una ventana con el detalle y qué hacer. No es una función nueva: es Comprobaciones, siempre a la vista.
- Estado: abierto (propuesta)

### [PL-048] El orden de tabulación salta hacia atrás en las pantallas de dos columnas
- Área: accesibilidad
- Severidad: S4
- **Evidencia:** en 60 pulsaciones de Tab, saltos hacia arriba: transiciones 15, resultados 10, tema 9 y ayuda 8.
- **Arreglo propuesto:** que el orden del DOM siga el de lectura (columna a columna), o `grid-template-areas` sin reordenar visualmente.
- Estado: abierto (propuesta)

### [PL-049] `prefers-reduced-motion` no para el parpadeo de «EN DIRECTO» ni la luz del Directo
- Área: accesibilidad
- Severidad: S4
- **Evidencia:** con `reduce`, en Inicio y en Directo siguen 1–2 animaciones infinitas (`lt`).
- **Arreglo propuesto:** `@media (prefers-reduced-motion: reduce) { .lt, .luz { animation: none } }` en `app.css`, solo en las vistas de control.
- Estado: abierto (propuesta)

## Resumen de hallazgos abiertos tras la Fase 6

| Severidad | Abiertos |
|---|---|
| S2 | PL-001, PL-002, PL-004, PL-005, PL-008, PL-017, PL-018, **PL-038, PL-039** |
| S3 | PL-009, PL-010 (propuesto S2), PL-011 (dudoso), PL-012, PL-019, PL-021…PL-025, PL-027, PL-029…PL-034, **PL-040…PL-044, PL-047** |
| S4 | PL-006, PL-013, PL-014, PL-015 (no se arregla), PL-020, PL-026, PL-028, PL-035…PL-037, **PL-045, PL-046, PL-048, PL-049** |
