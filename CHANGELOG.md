# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versiones: [SemVer](https://semver.org/lang/es/).
Las notas para usuarios (en lenguaje llano) están en `NOVEDADES.md`.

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
