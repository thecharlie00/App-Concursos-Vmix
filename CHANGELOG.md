# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones: [SemVer](https://semver.org/lang/es/).
Las notas para usuarios (en lenguaje llano) están en `NOVEDADES.md`.

## [3.16.1] - 2026-12-14

### Corregido
- **PL-016 (S1):** si se cargaba otro episodio menos de 0,4 s después de enseñar u ocultar el marcador (o de cambiar entre dividido y completo), la salida se quedaba en «Ningún episodio en directo» hasta recargarla.
  - La reconstrucción pendiente se cancela cuando llega un `completo`, un `_deshacer` o una reconstrucción por error (`genCambio` en `web/salida.js`).
  - `aplicar` ignora un estado nulo.

### Seguridad
- **PL-007 (S1):** el PIN ya no se puede adivinar probando.
  - Cinco fallos seguidos desde una IP la bloquean 30 s; cada bloqueo dobla la espera, hasta 15 min. Mientras dura, la respuesta es 429.
  - Las comparaciones son en tiempo constante (`timingSafeEqual`).
  - La cookie `estudio_pin` guarda una firma HMAC (HttpOnly) en vez del PIN. Las cookies antiguas siguen valiendo.
- Aviso fijo en el Directo cuando la red local está activada sin PIN.

### Pruebas
- Las pruebas se mueven a `tests/` y hay un comando único: `node tests/ejecutar.js --rapido|--completo|--soak`.
- Utilidades nuevas: reloj simulado (la Partida acepta `reloj`), vMix y OBS falsos, servidor y clientes WebSocket nativos, Chrome por CDP, datos de prueba e inventario de acciones.
- Pruebas nuevas: seguridad, validación del motor, inyección de HTML en las 43 salidas, cambio de escena y aviso de red. Las de hallazgos abiertos van como `todo`.
- Medición de base de rendimiento: `tests/rendimiento/base.js`.

## [3.16.0] - 2026-12-13

### Seguridad
- **Filtro de respuestas por papel** (`server/publico.js`). Solo `control` y `presentador` reciben el contenido completo del episodio. Las salidas, el recinto, la vista previa, la prueba del editor y cualquier papel desconocido reciben la vista pública `vistaPublica(modulo, filas, estado, reglas) → { items, mod, reglas, ev }`: sin ninguna solución que aún no se haya revelado y con `acciones: []`.
  - Campos que se quitan hasta revelarse (respuesta, opción correcta, explicación, valor, fecha, coordenadas, nombres…).
  - Textos que se descubren letra a letra (panel, ahorcado, palabra que falta) con las letras no dichas cambiadas por `•`.
  - Secretos de orden: «Antes o después» y «Ordena» mandan las filas en el orden del tablero; la posición real llega al revelar (`pos`) o al enseñar la solución (`mod.sol`). Los índices de los eventos se traducen (`eventosPublicos`).
  - Secretos de estado: parejas (`orden` −1 en las cartas cerradas, sin semilla), cajas (`reparto` −1 sin abrir), bomba (sin `finEn`), hundir la flota (sin `reglas.semilla`; `mod.tablero` con tamaños, hundidos y, al final, las celdas), conexiones (palabras ya en el orden del tablero, sin su número, y solo los grupos resueltos).
  - Si el filtro de un concurso falla, a la pantalla no va ninguna fila (antes vacío que una respuesta).
- Las filas reveladas viajan con el estado (`m.items`) solo cuando cambian.
- El contexto público lleva `publico: true` y `recursos` sin el nombre original de los archivos (puede ser la respuesta).
- El mensaje `fuente` (filas que llegan de una hoja) ya solo va al control.
- `PLATOLIVE_SIN_FILTRO=1` desactiva el filtro. Es solo para las pruebas que comparan la pantalla con y sin filtro.

### Cambiado
- **Solo sugerir.** El programa nunca da por buena una respuesta él solo. Un mensaje del chat que coincide con una respuesta en juego queda como sugerencia y solo la ve el operador.
  - Rutas `GET /api/chat/sugerencias` y `POST /api/chat/sugerencia` (`confirmar` | `descartar`; `id: "*"` descarta todas). Mensaje `{ t: 'sugerencias' }` solo para el control.
  - Al confirmar se vuelve a comprobar que la respuesta sigue en juego y entonces resuelve, suma al ranking y la anuncia como antes.
  - Las sugerencias se borran al cargar otro episodio.
  - Las pantallas ya no marcan ningún mensaje del chat como acierto.
- Prueba del editor: la vista previa recibe la vista pública. La conexión de los botones (`controles=1`, autorizada) recibe todo.
- Renderers adaptados a la vista pública: paneles, letras, ahorcado, palabra que falta, cadena (`empieza`), 100 personas, lista oculta, pistas, tablero, foto que se revela, parejas, ordena, conexiones y hundir la flota. Los textos que llegan al revelar se escriben en lo ya dibujado, sin reconstruir.

### Pruebas
- `test/unit/publico.test.js`:
  - ningún concurso deja ver una solución al empezar;
  - casos de orden y de estado;
  - lo revelado sí llega;
  - paseo al azar de 300 acciones por concurso, comprobando que el filtro nunca falla.
- `test/filtro316.test.js` (servidor real): qué recibe por WebSocket cada papel.
- `test/streamer37.test.js` cubre el flujo de sugerencias (confirmar, descartar y una sugerencia caducada).
- Comparación de capturas con y sin filtro, con las mismas acciones en dos copias del programa, para los 42 concursos.

## [3.15.0] - 2026-12-13

### Añadido
- `server/planificador.js`: planificador de tareas a hora absoluta del servidor. Recalcula el temporizador en cada vuelta para corregir la deriva y nunca usa un `setTimeout` largo. Reloj inyectable para las pruebas.
- `server/mezclador/index.js`: interfaz común de mezcladores con `conectar`, `enviar`, `estado` y `medirLatencia`. vMix va por HTTP con 500 ms y sin reintentos dentro de una transición; OBS por obs-websocket 5. La latencia se mide cada 10 s y se guarda como media móvil. Rutas `GET /api/mezcladores`, `POST /api/mezcladores/medir` y `POST /api/mezcladores/probar`.
- `TransicionDef` schema 1 (`web/transicion-esquema.js`, compartido entre servidor y navegador):
  - campos nuevos: `schema`, `fps`, `puntoDeCorteMs`, `marcadores[]`, `etiquetas[]`, `alAbortar` (`saltarAlFinal` | `revertir` | `congelar`), `creadoEn` y `actualizadoEn`;
  - en las pistas, `bloqueada` y `silenciada`;
  - en los eventos de mezclador, `compensarLatencia`;
  - en los eventos de audio, `fadeInMs`, `fadeOutMs` y `pan`;
  - IDs con prefijo por tipo (`tr_`, `p_`, `k_`, `e_`, `a_`, `m_`).
- Funciones puras: `validarTransicion(def) → { ok, errores, avisos }` y `migrarTransicion(def)`. También el compilador (`compilar`, `muestrasTransform`, `fotogramas`) y las curvas (`evaluarEasing`, `valorEn`, `cuantizar`).
- Propiedades `escalaX`, `escalaY` y `colorTexto`.
- Motor (`Partida`):
  - preroll configurable (`ajustes.transiciones.prerollMs`, por defecto 120 ms) y `estado.transicion.finEn`;
  - cortes del mezclador programados en `inicio + tiempoMs − latencia`;
  - `retomarTransicion()` tras reiniciar el servidor;
  - política `alAbortar` en el estado.
- Runtime de salida:
  - compilado memorizado por `id + actualizadoEn` y un único `transform` en orden translate → rotate → scale;
  - corrección de deriva de un fotograma;
  - audio programado en el reloj de Web Audio, con `GainNode` (rampas) y `StereoPannerNode`;
  - `commitStyles()` y `cancel()` al acabar; los estilos originales se restauran al limpiar;
  - las salidas informan de sus fps y del estado del audio cada 5 s, dentro del mensaje `info`.
- `EC.Sonidos().programar()`, `relojAudio()`, `estadoAudio()` y `listo()`.
- Editor:
  - disposición vista previa + inspector + línea de tiempo;
  - deshacer y rehacer (100 pasos);
  - selección múltiple, copiar y pegar, mover en bloque, escalar tiempo con Alt;
  - imán a fotograma, marcadores, corte y fotogramas;
  - editor de curvas bézier, forma de onda con `OfflineAudioContext`;
  - marcadores y punto de corte arrastrables, pistas bloqueadas y silenciadas;
  - atajos de teclado;
  - mensaje `preview` (alias de `def`) y aviso de cortes en la vista previa con «Probar en mezclador».
- Pruebas `node:test` en `test/unit/`: validación, migración, curvas, compilador, planificador con reloj simulado, escritura atómica con `kill -9` y migración de proyectos de la 3.13 y la 3.14.
- `test/reinicio315.test.js`: servidor propio. Comprueba el preroll, la latencia medida y compensada, `alAbortar`, el reinicio con `kill -9` a mitad de una transición y el funcionamiento sin vMix.

### Cambiado
- La duración máxima de una transición pasa de 60 s a 30 s.
- Los tiempos se cuantizan al fotograma al guardar.
- Un selector CSS no válido se descarta en vez de limpiarse.
- `escribirJSON` hace `fsync` antes del `rename` en los archivos no compactos (proyecto y ajustes).
- OBS reconecta con espera exponencial (de 1 s a 30 s).
- `vmix.funcion` admite un tiempo límite y añade `vmix.medir`.

### Arreglado
- Una transición cortada deja cada elemento con su estilo original; ya no se acumulan animaciones.

## [3.14.0] - 2026-12-12
### Añadido
- Transiciones con línea de tiempo: esquema, motor, salidas sincronizadas, editor, entrada y salida por concurso, reglas que lanzan transiciones, panel en el Directo y atajos.

## Migrar desde la 3.13 o la 3.14
- **No hay que hacer nada.** Al abrir un proyecto:
  - si viene de la 3.13, recibe una lista de transiciones vacía;
  - si viene de la 3.14, sus transiciones se pasan al formato nuevo (`migrarTransicion`) sin perder nada. Los tiempos se ajustan al fotograma (50 fps), y un `fadeMs` antiguo pasa a ser `fadeInMs`.
- **Atención:** una transición de más de 30 s se recorta a 30 s.
- **Para volver a una versión anterior,** usa una copia de seguridad: Inicio → Copias de seguridad. La 3.14 lee el formato nuevo, pero ignora los campos que no conoce.
