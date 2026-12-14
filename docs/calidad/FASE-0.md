# Testeo total de PlatóLive · Fase 0: reconocimiento e inventario

Versión revisada: **3.16.0** (commit `9a9ca3b`). Fecha: 14-12-2026.

Todo lo que se afirma aquí tiene detrás un fichero y una línea, una medición o una salida de prueba. Lo que no he podido comprobar va marcado como **SUPUESTO**.

> **Alcance.** El Motor de Concursos (manifiestos, registro por carpetas, C4/C5/C7/C8) y los módulos M1–M7 (escaleta, presets, multioperador, OSC y controles externos, as-run, plugins, salud y modo seguro) **todavía no existen**. Las fases del prompt que los evalúan quedan como «no aplica»: la batería de pruebas tendrá su hueco preparado y se rellenará al construirlos. Tampoco hay OSC ni plugins. MIDI y Stream Deck sí existen (ver mapa).

---

## 1. Mapa del sistema

```mermaid
flowchart LR
  subgraph PC["Ordenador del programa (un solo proceso Node 22)"]
    IDX["server/index.js<br/>HTTP + WebSocket /ws<br/>escucha en 127.0.0.1 (red local opcional)"]
    MOT["server/motor.js · Partida<br/>estado autoritativo, deshacer (200), temporizadores"]
    MODS["server/modulos.js + modulos34.js<br/>43 concursos: init · acciones · aplicar · retomar · alAcabarTiempo"]
    PUB["server/publico.js<br/>vista pública (filtro de respuestas)"]
    PLAN["server/planificador.js<br/>eventos a tiempo de frame"]
    MEZ["server/mezclador/index.js<br/>latencia medida (EWMA)"]
    VMIXJ["server/vmix.js"]
    OBSJ["server/obs.js<br/>WebSocket v5, backoff 1→30 s"]
    ALM["server/almacen.js<br/>escritura atómica + fsync"]
    CHAT["chat.js · twitchapi.js · comunidad.js · chatjuego.js"]
    IA["ia.js"]
    TUN["tunel.js (cloudflared)"]
    LIC["licencia.js"]
    IDX --> MOT --> MODS
    IDX --> PUB
    MOT --> PLAN
    IDX --> MEZ --> VMIXJ & OBSJ
    IDX --> ALM
    IDX --> CHAT & IA & TUN & LIC
  end
  subgraph DISCO["Datos (PLATOLIVE_DATOS)"]
    F1["proyectos/&lt;id&gt;/proyecto.json"]
    F2["proyectos/&lt;id&gt;/partidas/&lt;episodio&gt;.json<br/>(estado + 60 pasos de deshacer, en cada acción)"]
    F3["proyectos/&lt;id&gt;/copias/*.json"]
    F4["proyectos/&lt;id&gt;/recursos/*"]
    F5["ajustes.json · registro · programa · comunidad · galería propia"]
  end
  ALM --> F1 & F2 & F3 & F4 & F5
  subgraph VISTAS["Navegadores"]
    CTL["Control: web/app.js (+app34)<br/>rol control"]
    SAL["Salida 1920×1080: web/salida.js + salida34.js<br/>rol salida · preview"]
    REC["Recinto: web/recinto.js"]
    PRE["Presentador: web/presentador.js"]
    PUL["Pulsador (móvil): web/pulsador.js"]
    VOT["Votante (móvil): web/votar.js"]
    TED["Editor de transiciones: transicion-editor.js<br/>+ iframe de salida ?transicion=1"]
    DEMO["Prueba del editor: rol demo (sandbox)"]
  end
  CTL <-- "completo · estado (todo) · sugerencias · accion · ping/pong" --> IDX
  PRE <-- "completo · estado (todo)" --> IDX
  SAL <-- "completo · estado PÚBLICOS (+items al revelar) · info" --> IDX
  REC <-- "completo · estado PÚBLICOS" --> IDX
  PUL <-- "mini · pulsar · elegir" --> IDX
  VOT <-- "mini · votar · voto" --> IDX
  DEMO <-- "completo/estado públicos; controles=1: todo" --> IDX
  TED --- SAL
  VMIX["vMix<br/>Browser Input + API HTTP"] <-- "/api/?Function=…" --> VMIXJ
  VMIX -. "carga" .-> SAL
  OBS["OBS (obs-websocket v5)"] <--> OBSJ
  SD["Stream Deck / Companion / atajos de vMix"] -- "GET /atajo/…" --> IDX
  MIDI["Controladora MIDI (Web MIDI en el control)"] --> CTL
  TW["Twitch / YouTube / Kick"] <--> CHAT
  CF["Cloudflare (túnel opcional)"] <--> TUN
```

**Canales WebSocket** (`server/index.js`):
- `completo`, `estado`, `mini`, `chat`, `sugerencias`, `fuente`, `aviso`, `voto`, `pong`, `conexiones` y `mezcladores`, del servidor a los clientes.
- `accion`, `pulsar`, `elegir`, `votar`, `ping`, `info` y `demoReiniciar`, de los clientes al servidor (líneas 409–417).

Hay un latido con `ping()` nativo de ws que termina las conexiones zombis (línea 420).

**Endpoints HTTP**: 60 rutas `/api/…` más los prefijos `/atajo/`, `/recursos/`, `/salida`, `/web/` y `/api/proyectos/`. Lista completa: `grep -o "ruta === '[^']*'" server/index.js`.

---

## 2. Inventario de funciones (matriz de cobertura)

Se genera del código; no se escribe a mano:
- `node tests/utilidades/inventario.js` produce `tests/INVENTARIO.md` (legible) y `tests/fixtures/inventario.json` (lo leerá la batería).
- `node tests/utilidades/inventario.js --comprobar` falla si aparece una acción que no está en el inventario. Así, ninguna acción nueva queda sin pruebas sin que se note.

**Resultado:**
- **32 acciones del motor** (marcador, crono, pulsador, votación, transición, rótulos, piezas…), con sus sub-acciones.
- **43 concursos con 296 acciones propias**.

Para cada acción, la tabla dice:
- si sale como botón, si está en el código y si lleva datos;
- qué claves del estado cambió al ejecutarla en una exploración con semilla fija (3 × 500 pasos por concurso).

Hay **24 acciones que la exploración no alcanzó**. Son el primer hueco a cubrir en la Fase 2:
- `rosco.empezar`;
- `fallo` en revelado, pistas, zoom, silueta y logo;
- `anterior`, `siguiente`, `ir` y `comprobar` en ordena; `anterior`, `siguiente` y `comprobar` en conexiones; `anterior` y `siguiente` en mezcla y diferencias;
- `escalera.devolverComodin`;
- `aviso`, `pareja` y `tiempo` en duelo;
- `cajas.cambiar`;
- `boom` y `nueva` en bomba.

**Quién puede lanzarlas** (leído de `server/index.js`):

| Canal | Quién | Línea |
|---|---|---|
| WS `accion` | **cualquier papel** con la conexión autorizada. El papel no se comprueba | 414–415 |
| WS `accion` (papel demo) | cualquiera, sin PIN; solo sobre su prueba aislada | 415 |
| `POST /api/directo/accion` | conexión autorizada | 959 |
| `GET /atajo/…` | conexión autorizada (PIN en `?pin=` o cookie) | 877 |
| WS `pulsar` | papel pulsador con jugador asignado; sin PIN | 409 |
| WS `elegir` | papel pulsador autorizado | 410 |
| WS `votar` | papel votante; sin PIN | 411 |
| interno | temporizadores (`alAcabarTiempo`, crono, transiciones) | motor.js |

«Autorizado» significa (`autorizado()`, línea 377):
- siempre, desde el propio ordenador;
- en red local **sin PIN**, todo el mundo;
- con PIN, quien lo envíe por cookie, `?pin=` o cabecera `x-pin`.

**Qué vista refleja cada cosa:**
- Toda acción cambia `estado`, que reciben el control y el presentador completo, y las salidas, el recinto y la vista previa filtrado por `publico.js`.
- El móvil solo recibe `mini`: jugadores, pulsador, votación, marcador visible y desempate.
- Cada concurso tiene su dibujo en `RENDER[modulo]` (`web/salida.js`, `web/salida34.js`).

---

## 3. Inventario de riesgos (los 15 primeros, por impacto × probabilidad)

| # | Riesgo en directo | Evidencia | Impacto | Prob. |
|---|---|---|---|---|
| 1 | **Sin PIN, la red local manda.** Con la red local activada y sin PIN, cualquier equipo de la red está autorizado. Puede abrir el control, y cualquier conexión que no sea de móvil (salida, recinto, presentador) puede mandar `accion`, porque el servidor no mira el papel. *Corregido tras probarlo:* el pulsador y el votante sí están bloqueados (index.js:413, `if (esMovil(ws)) return`) | index.js:378–380, 413–415; tests/integracion/seguridad.test.js | Muy alto | Media |
| 2 | **Mensajes gigantes.** El WebSocket acepta mensajes de hasta 100 MiB (valor por defecto de ws 8.23.1, sin `maxPayload`), y cualquier cliente puede enviarlos, autorizado o no. Los cuerpos HTTP aceptan JSON de 50 MB y la importación 300 MB. Un mensaje así bloquea el hilo único mientras se parsea | index.js:385, 107, 939; ws/lib/websocket-server.js:76 | Alto | Baja |
| 3 | **HTML con texto del público.** Hay 108 usos de `innerHTML` en salida.js, 35 en salida34.js y 134 en app.js. El chat de Twitch, YouTube y Kick y los nombres de jugadores acaban en pantalla: un `esc()` olvidado es inyección de HTML en emisión | `grep innerHTML web/*.js` | Muy alto | Baja–media (por auditar en Fase 1) |
| 4 | **Dibujos que guardan texto al construirse.** Ayer aparecieron cinco (paneles, letras, ahorcado, respuestas, lista, más tablero, foto que se revela y pistas). Hay más vistas que pueden quedarse con datos viejos, y el código de navegador no tiene ninguna prueba automática en `npm test` | 3.16, comparación de capturas | Alto | Media |
| 5 | **Dos operadores se pisan.** `PUT /api/proyecto` guarda el proyecto entero que manda el navegador, sin versión ni bloqueo: gana el último | index.js:924–930 | Alto | Media (con dos puestos) |
| 6 | **Escritura en disco en cada acción.** Cada acción escribe el estado más 60 pasos de deshacer de forma síncrona en el hilo principal. Con estados grandes, eso son milisegundos de bloqueo por pulsación. No está medido | motor.js:112 | Medio | Alta |
| 7 | **Errores silenciosos.** Una acción que lanza una excepción se descarta y se registra solo en la consola; el operador no ve nada. Lo mismo pasa con las excepciones globales | motor.js:121; index.js:1131–1132 | Medio | Media |
| 8 | **El PIN viaja en la URL** (`?pin=`) de los atajos de Stream Deck y vMix, se compara con `===` y aparece en registros de proxies y en el historial | index.js:380, 877 | Medio | Media |
| 9 | **Pruebas sin control, sin límite.** Cada conexión demo crea su propia Partida con temporizadores; se libera al cerrar, pero nada limita cuántas hay. Abrir muchas conexiones demo gasta memoria y CPU | index.js:137, 160, 395 | Medio | Baja |
| 10 | **Temporizadores al cambiar de episodio o de proyecto**: crono, `alAcabarTiempo`, `conTransicionSalida` y registro. Hay `cancelarTimers`, pero no hay una prueba que cambie de episodio con todos activos | motor.js:33; index.js | Medio | Media |
| 11 | **Proyectos antiguos.** La migración solo tiene pruebas para 3.13 y 3.14; no hay fixtures de 3.0–3.12 | tests/unit/almacen.test.js | Alto | Baja |
| 12 | **Coste por emisión con muchas pantallas.** Cada emisión pública clona y serializa las filas del episodio (`vistaPublica` + `JSON.stringify`). No está medido con episodios grandes ni con 20 clientes | publico.js; index.js `mensajePublico` | Medio | Media |
| 13 | **Audio bloqueado en el Browser Input** (autoplay). Desde 3.15 hay un aviso en el Directo, pero no hay prueba de qué pasa si la salida se recarga en mitad del directo | comun.js `estadoAudio` | Medio | Media |
| 14 | **Disco lleno o sin permisos al guardar.** La escritura atómica existe, pero no hay prueba de qué ve el operador | almacen.js:42 | Alto | Baja |
| 15 | **Mantenimiento.** Muchas funciones están escritas en una sola línea de más de 300 caracteres (por ejemplo, la mayoría de las rutas de index.js), lo que dificulta revisar cambios y esconde errores. Además, la cobertura por líneas sale inflada (ver §4) | index.js, modulos*.js | Medio | Alta |

Fuera del top 15, a vigilar:
- la conexión con vMix tiene un tiempo límite de 500 ms y no reintenta (es intencionado y está probado con vMix apagado en reinicio315);
- la sincronización de reloj de la salida solo usa los pings con RTT ≤ 1,5 × el mejor visto (comun.js:16–17);
- `tunel.js` tiene un 34 % de cobertura.

---

## 4. Estado actual de las pruebas

Desde hoy están en `tests/` (antes `test/`). `npm test` ejecuta exactamente lo mismo que antes y pasa entero.

| Carpeta | Qué hay | Tipo |
|---|---|---|
| `tests/unit/` | almacen, planificador, publico, transiciones: **33 pruebas node:test** | funciones puras, reloj simulado en el planificador |
| `tests/modulos/` | motor, directo, fuzz, formatos31/33/34, rara313, transicion314 | Partida en memoria; scripts con `assert` |
| `tests/integracion/` | `ejecutar.js` arranca un servidor y pasa 11 pruebas (simulador, fuente, programa, companion, galería, plato30, streamer37/38, obs39, mezclador310, transiciones314), más reinicio315 y filtro316 con servidor propio | servidor real + clientes ws; vMix simulado (`vmix-simulado.js`) y OBS falso en obs39 |
| `tests/e2e/py/` | 6 guiones de Playwright en Python (app, salida, salida2, rosco, midi, qa) | **manuales**, fuera de `npm test`; se sustituirán por CDP nativo |
| `tests/rendimiento/` | rendimiento.py (manual) | |
| `tests/caos/`, `tests/fixtures/` | vacíos (fixtures: solo el inventario) | |

En total hay unas **490 aserciones**.

**Cobertura** (`node --test --experimental-test-coverage` sobre todo lo anterior, incluido el servidor arrancado por las pruebas de integración):

| | líneas | ramas | funciones |
|---|---|---|---|
| Código de servidor y compartido | 94,5 % | **78,2 %** | **87,8 %** |
| server/index.js | 80,1 % | 61,4 % | 77,3 % |
| server/almacen.js | 76,3 % | 68,8 % | 67,7 % |
| server/obs.js | 97,0 % | 54,8 % | 82,6 % |
| server/tunel.js | 34,7 % | 57,1 % | 42,9 % |
| server/licencia.js | 85,7 % | 64,3 % | 60,0 % |
| modulos.js / modulos34.js | 100 % | 90,6 / 88,5 % | 97,8 / 95,4 % |
| **Código de navegador** (web/salida*.js, app.js, editor, runtime, comun…: ~5 700 líneas) | **sin medir: 0 pruebas automáticas** | | |

El porcentaje de líneas **está inflado**: V8 cuenta líneas, y muchas funciones caben en una sola. Las cifras honestas son las de ramas y funciones.

**Lo que no está cubierto:**
- el navegador entero (dibujos, editor, panel);
- los permisos por papel (solo se prueba el PIN);
- los límites de tamaño;
- el disco lleno;
- los proyectos antiguos anteriores a 3.13;
- el rendimiento, con métricas;
- la memoria a largo plazo;
- la concurrencia de dos operadores;
- deshacer y rehacer por cada acción;
- `retomar` por cada acción;
- reloj simulado en las pruebas de módulos: casi todas usan esperas reales.

---

## 5. SUPUESTOS y lo que necesito

**SUPUESTOS:**
- S1. vMix carga la salida en un Browser Input con Chromium (CEF). No lo he podido comprobar: no tengo vMix ni Windows.
- ~~S2~~ Comprobado: el orden de los pulsadores lo decide la hora que manda el móvil (`acc.t`), dentro de una ventana de 150 ms, siempre que no se desvíe más de 1,5 s de la del servidor (motor.js:371–377). Es justo con móviles honestos, pero un pulsador manipulado puede mandar una hora 1,4 s anterior y ganar cualquier empate. Pasa a la Fase 1 como hallazgo.
- S3. `/atajo/` es el único punto de entrada de Stream Deck y Companion (companion/main.js lo usa). Si hay perfiles de Stream Deck que llamen a otras rutas, necesito verlos.

**Lo que necesito:**
1. ~~El resto del prompt~~: recibido (`Prompt_PlatoLive_Testeo_Total.md`). Adopto su formato de hallazgos (`PL-###`, severidades S1–S4).
2. **Proyectos reales antiguos** (de cualquier versión 3.x) para los fixtures de compatibilidad. Si no tienes, los genero desde el historial de git de cada versión.
3. Lo que no puedo ejecutar aquí (vMix real, Windows, dos máquinas físicas, las 4 horas de prueba de resistencia en un PC de realización) te lo daré como guion listo para ejecutar, con el resultado esperado.

---

## 6. Alcance por fase (con el prompt completo)

| Fase | Aplica a la 3.16 | Notas con evidencia |
|---|---|---|
| 1 Auditoría | Sí, toda | Plugins y `_comun/` no existen: «no aplica» |
| 2 Pruebas funcionales | Sí | La matriz es `tests/fixtures/inventario.json`. El reloj simulado se inyecta por `ahora` (el planificador ya lo admite; la Partida usa `Date.now()` directamente en motor.js:350 y otros sitios, y habrá que hacerlo inyectable sin cambiar el comportamiento) |
| 3 Concursos | Los 43 existentes y «¿En qué orden pasó?» (paneles) | El Motor de Concursos y C4/C5/C7/C8 aún no existen. No hay manifiestos: los «parámetros» son las `reglas` de cada plantilla |
| 4 Transiciones | Sí | Ya hay parte (reinicio315, transiciones.test). Falta el p99 de 500 ejecuciones, la deriva con carga y el editor por CDP |
| 5 Rendimiento | Sí | Sin medición de base todavía; es el paso 2 del orden de trabajo |
| 6 UI/UX | Panel, salida, editor de transiciones, editor de contenido, presentador, pulsador y votante | La escaleta y la pantalla de salud no existen (M1 y M7) |
| 7 Caos | Sí, salvo plugins y modo seguro (no existen) | kill -9 ya probado en reinicio315 |
| 8 Integraciones | WebSocket, HTTP, `/atajo/`, MIDI, QR de pulsadores | gzip, ETag y 304 existen (index.js:80–92). MIDI tiene «aprender» y se guarda en `proyecto.ajustes.midi` (app.js:1025–1030). OSC y el Data Source de vMix no existen. Los enlaces de pulsador llevan una clave HMAC por proyecto y jugador (index.js:373, 401): no caduca, se compara con `===` y varios móviles pueden usar el mismo enlace |
| 9 Persistencia | Sí | Escritura atómica con fsync (almacen.js:42). Copias: las 40 últimas más una diaria (almacen.js:82–87), restauración por `/api/copias/restaurar` |

Entregables 2 a 7 sin cambios respecto al prompt. El comando único será `node tests/ejecutar.js [--rapido|--completo|--soak]`, y `npm test` llamará a `--completo`.
