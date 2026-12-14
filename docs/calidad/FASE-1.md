# Testeo total de PlatóLive · Fase 1: auditoría de código

Versión revisada: **3.16.0** (más las utilidades de prueba de este ciclo). Fecha: 14-12-2026.

**Método:**
1. Lectura del código de `server/` y `web/`.
2. Búsquedas sistemáticas (`grep`) de sumideros HTML, `catch` vacíos, relojes, límites y duplicados.
3. Pruebas que intentan provocar cada problema contra el **programa real**. Cada hallazgo apunta a una prueba que lo reproduce.

**Pruebas de esta fase:**
- **Hallazgos abiertos:** las pruebas que los reproducen están marcadas `todo`. Hoy fallan a propósito sin romper `npm test`. Al arreglar cada hallazgo se quita el `todo` y queda como prueba de regresión.
- **Comprobaciones de seguridad que ya pasan:** también quedan en la batería como regresión, sin `todo`.

Las cuatro pruebas nuevas:
- `tests/integracion/seguridad.test.js`: permisos, tamaños, PIN, pulsador y rutas.
- `tests/modulos/validacion.test.js`: entradas del motor.
- `tests/e2e/inyeccion.test.js`: HTML en las 43 salidas, el control y el presentador.
- `tests/e2e/cambio-de-escena.test.js`: la carrera de PL-016.

## Resumen

| ID | Título | Sev. | Prob. | Estado |
|---|---|---|---|---|
| PL-016 | Cargar un episodio justo después de enseñar u ocultar el marcador deja la salida en «Ningún episodio en directo» | **S1** | media | **arreglado (3.16.1)** |
| PL-007 | El PIN de 4 cifras se adivina desde la red en ~1 s | **S1** | media | **arreglado (3.16.1)** |
| PL-001 | Sin PIN, cualquier conexión que no sea de móvil manda acciones; el papel no se comprueba | **S2** | media | abierto |
| PL-002 | Mensajes WebSocket de hasta 100 MiB, de cualquiera | **S2** | baja | abierto |
| PL-004 | Subir un vídeo de 300 MB congela el servidor 0,7 s y ocupa 600 MB de memoria | **S2** | media | abierto |
| PL-005 | Un pulsador manipulado gana cualquier empate mandando una hora falsa | **S2** | baja | abierto |
| PL-008 | El motor acepta turno 99/NaN, puntos infinitos y crono negativo | **S2** | baja | abierto |
| PL-009 | Errores tragados: el operador no se entera si un concurso falla al acabar el tiempo o si se descarta una acción | **S3** | baja | abierto |
| PL-010 | Guardar el proyecto: gana el último, sin aviso (dos puestos) | S3 | media | abierto |
| PL-011 | La salida va a ~32 fps en reposo en Chrome sin GPU (110 animaciones infinitas) | S3 *(dudoso)* | ? | abierto, por confirmar en PC real |
| PL-012 | Enlaces de pulsador: no caducan, no se pueden revocar y valen en varios móviles a la vez | S3 | baja | abierto |
| PL-006 | Una ruta con byte nulo da 500 y enseña el error interno | S4 | baja | abierto |
| PL-013 | Duplicados: `esc` ×3, `clone` ×3; 541 líneas de más de 300 caracteres | S4 | — | abierto |
| PL-014 | 82 `catch` vacíos sin comentario de por qué | S4 | — | abierto |
| PL-015 | Nombres mezclados en los dibujos (`build`/`apply`, `Z`, `reg`) frente al resto en español | S4 | — | abierto |

**Comprobado y correcto (queda como prueba de regresión):**
- **Inyección de HTML:**
  - En los 43 concursos, cada texto del contenido, los títulos, los nombres de jugador, el nombre del proyecto y el chat llevan un `<img onerror>` único. Se juega cada concurso en la salida, el control y el presentador, y se recorren las 11 páginas del control y el editor de cada concurso.
  - Resultado: **cero ejecuciones y cero elementos inyectados**. La carga llega a la pantalla como texto en ≥ 30 concursos.
  - Control de la propia prueba: una inyección hecha a propósito sí se detecta.
  - En la búsqueda estática sobre las 666 interpolaciones sin `esc()` filtré las que llevan campos de usuario y las revisé una a una: ninguna llega sin escapar al HTML.
- **Rutas con `../`** (también codificadas como `%2f` y `%2e%2e`) en `/recursos/`, `/web/`, `/salida/`, galería y recursos: todas 404. Los nombres de archivo subidos pasan por `path.basename` (almacen.js:126).
- **Pulsador y votante** no pueden mandar `accion`, ni siquiera sin PIN: index.js:413 corta con `if (esMovil(ws)) return`. Esto **corrige** el riesgo 1 de la Fase 0, que lo daba por posible.
- **1000 mensajes/s de un cliente** no retrasan al resto: p95 < 50 ms.
- **Relojes:** la salida usa la hora del servidor (`CON.ahora()`, salida.js:1444) y los concursos reciben `ctx.ahora`.
- **Contrato de módulos:** los 43 tienen `init`, `acciones` y `aplicar`. Los que tienen temporizadores propios tienen `retomar` (duelo, bomba) o `alAcabarTiempo` (rara).
- **Mensajes de consola:** los 16 `console.log` son los mensajes de arranque, que se ven en la ventana. No hay ningún TODO ni FIXME.

---

### [PL-016] Cargar un episodio justo después de enseñar u ocultar el marcador deja la salida en «Ningún episodio en directo»
- Área: código (salida) / resiliencia
- Severidad: **S1**: en emisión sale el texto «Ningún episodio en directo. Abre la app y carga un episodio.» sobre el fondo, y **no se arregla con la siguiente acción**; solo con otro episodio o recargando la salida.
- Probabilidad en directo: media. Basta con enseñar el marcador y, en menos de 0,4 s, pasar al siguiente concurso; lo mismo con «dividido/completo».
- **Evidencia:**
  - Salió sola en la prueba de inyección: `TypeError: Cannot read properties of null (reading 'diseno') at aplicar (web/salida.js:1528)`.
  - Reproducción determinista en `tests/e2e/cambio-de-escena.test.js`. Captura a los 2 s: fondo con «Proyecto de ejemplo · Ningún episodio en directo…» con el rosco cargado. Tras otra acción sigue igual.
- **Pasos:**
  1. Cargar `ep_preguntas` y abrir la salida.
  2. `{ m: 'marcador', v: true }`.
  3. 100 ms después, cargar `ep_rosco`.
- Esperado: la salida pasa al rosco. Obtenido: error y pantalla de «sin episodio» fija.
- **Causa raíz** (`web/salida.js:1530–1535` y `1573`):
  1. Al cambiar el diseño, `aplicar` guarda el estado en `pend` y programa la reconstrucción a 380 ms.
  2. Si mientras tanto llega un `completo`, este pone `pend = null` y reconstruye.
  3. Pero la reconstrucción programada sigue en pie: a los 380 ms hace `ST = null; construir(); aplicar(null)`. `construir()` sin estado dibuja la pantalla de «sin episodio» y `aplicar(null)` lanza el error antes de arreglarlo.
- **Arreglo propuesto** (web/salida.js, dentro de `aplicar`):
```js
else { const gen = ++genCambio; pend = st; world.classList.add('fuera'); tocar('escena', { baja: true });
  fx(() => { if (gen !== genCambio || !pend) return; // otro `completo` ya reconstruyó: no pisarlo
    const nx = pend; pend = null; ST = nx; const lp = lastP; construir(); aplicar(nx, []); lastP = lp; world.classList.add('entr'); fx(() => world.classList.remove('entr'), 2600); }, 380);
  return; }
// y en el manejador de `completo` (línea 1573): `genCambio++; world.classList.remove('fuera');` antes de reconstruir
```
  con `let genCambio = 0;` junto a `pend`.
- Test de regresión: `tests/e2e/cambio-de-escena.test.js`. Prueba 8 casos: marcador y diseño, con el episodio llegando a los 30, 100, 250 y 360 ms. **Antes:** falla a los 30 ms («Ningún episodio en directo»). **Después:** pasa los 8 sin errores en la consola de la salida.
- Estado: **arreglado en 3.16.1**, como se proponía. Además, `aplicar` ignora un estado nulo y la reconstrucción tras un `_deshacer` o tras un error de dibujo también cancela la animación pendiente.

### [PL-007] El PIN de 4 cifras se adivina desde la red en ~1 s
- Área: seguridad
- Severidad: **S1** (cualquiera en la red toma el control del programa en emisión)
- Probabilidad en directo: media (un móvil de concursante o del público conectado a la wifi del plató)
- **Evidencia:**
  - Medición: con el PIN `4821` y la red local activada, 10 000 intentos en paralelo desde la IP de red lo encuentran en **1 067 ms** (script en la prueba PL-007).
  - `index.js:884–887`: `/api/pin` no limita intentos y compara con `===`. Si acierta, guarda el **PIN en claro** como cookie (`estudio_pin=<pin>`, un año).
  - `index.js:380`: `autorizado()` acepta el PIN en `?pin=` (los atajos lo dejan en la URL, ver riesgo 8 de la Fase 0) o en la cabecera `x-pin`, también con `===`.
- **Pasos para reproducir:**
  1. `PLATOLIVE_RED=1 node server/index.js`.
  2. En Ajustes, poner el PIN `4821`.
  3. Desde otra IP de la red, `POST /api/pin` con los valores 0000–9999.
- Esperado: tras unos pocos fallos seguidos, esa IP queda bloqueada un tiempo (429). Obtenido: acierta en ~1 s.
- Causa raíz: ni límite de intentos ni comparación en tiempo constante; la cookie lleva el propio secreto.
- **Arreglo propuesto** (server/index.js; no cambia el formato del proyecto):
```js
// Intentos de PIN por IP: 5 fallos seguidos → 30 s bloqueada; cada bloqueo nuevo dobla la espera (máx. 15 min)
const INTENTOS = new Map(); // ip → { fallos, hasta, castigo }
function pinBloqueado(ip) { const x = INTENTOS.get(ip); return !!(x && x.hasta > Date.now()); }
function pinFallo(ip) { const x = INTENTOS.get(ip) || { fallos: 0, hasta: 0, castigo: 30e3 }; if (++x.fallos >= 5) { x.hasta = Date.now() + x.castigo; x.castigo = Math.min(x.castigo * 2, 15 * 60e3); x.fallos = 0; } INTENTOS.set(ip, x); }
const igual = (a, b) => { const A = Buffer.from(String(a)), B = Buffer.from(String(b)); return A.length === B.length && crypto.timingSafeEqual(A, B); };
// La cookie no lleva el PIN: lleva una firma que cambia si cambia el PIN
const fichaPin = pin => crypto.createHmac('sha256', secreto()).update('pin:' + pin).digest('base64url');
function autorizado(req, u) {
  const pin = pinActual(); if (esLocal(req)) return true;
  if (!pin) return !viaTunel(req);
  return igual(cookies(req).estudio_pin || '', fichaPin(pin)) || igual((u && u.searchParams.get('pin')) || '', pin) || igual(req.headers['x-pin'] || '', pin);
}
// /api/pin
if (ruta === '/api/pin' && M === 'POST') {
  const ip = req.socket.remoteAddress || ''; if (!esLocal(req) && pinBloqueado(ip)) return json(res, 429, { error: 'Demasiados intentos. Espera un poco y vuelve a probar.' });
  const b = await leerJSON(req), pin = pinActual();
  if (!pin || igual(String(b.pin || '').trim(), pin)) { INTENTOS.delete(ip); res.setHeader('Set-Cookie', `estudio_pin=${fichaPin(pin)}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly`); return json(res, 200, { ok: true }); }
  pinFallo(ip); return json(res, 403, { error: 'PIN incorrecto' });
}
```
  Los atajos con `?pin=` necesitan el mismo límite (el bloqueo por IP también se aplica en `autorizado` para las peticiones con `pin` incorrecto).
  **Propuesta que tienes que decidir tú**, porque cambia lo que ve el operador: pedir un PIN de 6 cifras o más al activar la red local. Con el bloqueo, un PIN de 4 cifras ya aguanta muchas horas, pero 6 dan margen.
- Test de regresión: `tests/integracion/seguridad.test.js` › «PL-007 · el PIN no se puede adivinar…» y «…la cookie ya no lleva el PIN…».
- **Antes:** 10 000 intentos desde la red encuentran el PIN en 1 067 ms. **Después:** al quinto fallo seguido la IP recibe 429 durante 30 s, y ni el PIN bueno entra mientras dura. Cada bloqueo dobla la espera, hasta 15 min. Recorrer los 10 000 PIN de 4 cifras pasa a llevar del orden de semanas; es un cálculo a partir de estos parámetros, no una medición.
- Estado: **arreglado en 3.16.1**, como se proponía, con dos diferencias:
  - las cookies antiguas (con el PIN tal cual) siguen valiendo, para no echar a nadie al actualizar, y la siguiente entrada las cambia por la firma;
  - una cookie caducada (de un PIN que ya cambió) no cuenta como intento fallido, para no bloquear una tablet que simplemente tiene un PIN viejo.

  Tal como elegiste, el Directo enseña un aviso fijo cuando la red local está abierta sin PIN (`tests/e2e/aviso-red.test.js`). La propuesta de PIN de 6 cifras queda sin hacer.

### [PL-001] Sin PIN, cualquier conexión que no sea de móvil manda acciones; el papel no se comprueba
- Área: seguridad
- Severidad: **S2**
- Probabilidad: media (en red local sin PIN, que es lo que hay por defecto al activar la red)
- **Evidencia:**
  - `index.js:414–415`: `accion` solo exige `ws.autorizado`. En red local sin PIN, `autorizado()` es `true` para todos (`index.js:379`).
  - Prueba: desde la IP de red, conexiones con papel `salida`, `recinto`, `presentador` y uno inventado sumaron **14 puntos** (`seguridad.test.js`, PL-001).
- **Pasos:**
  1. Arrancar con `PLATOLIVE_RED=1` y sin PIN.
  2. Desde la red: `ws://IP:8770/ws?rol=salida`.
  3. Enviar `{ "t": "accion", "a": { "m": "puntos", "j": 0, "delta": 7 } }`.
- Esperado: rechazado; ninguna pantalla pública manda nada. Obtenido: se aplica.
- Causa raíz: el permiso depende solo del PIN, no del papel de la conexión.
- **Arreglo propuesto** (index.js:414):
```js
// Solo el control (y la prueba aislada del editor) mandan acciones. Las pantallas públicas y el presentador solo miran.
const PUEDE_ACTUAR = new Set(['control']);
if (m.t === 'accion' && ws.rol !== 'demo' && (!ws.autorizado || !PUEDE_ACTUAR.has(ws.rol))) { ws.send(JSON.stringify({ t: 'aviso', nivel: 'error', texto: ws.autorizado ? 'Esta pantalla no puede controlar el programa' : 'Este equipo necesita el PIN para controlar' })); return; }
```
  Esto no basta si no hay PIN: cualquiera puede abrir `/control` y entrar como control. **Propuesta que tienes que decidir tú:** al activar la red local sin PIN, mostrar un aviso fijo en el Directo («Sin PIN: cualquier móvil de esta wifi puede controlar el programa») o crear un PIN automáticamente.
- Test de regresión: `seguridad.test.js` › «PL-001 · …una conexión de salida o recinto…»
- Estado: abierto

### [PL-002] Mensajes WebSocket de hasta 100 MiB, de cualquiera
- Área: seguridad / resiliencia
- Severidad: **S2**
- Probabilidad: baja
- **Evidencia:**
  - `index.js:385`: `new WebSocketServer({ server, path: '/ws' })` sin `maxPayload`, así que vale el valor por defecto de ws 8.23.1, 100 MiB (`node_modules/ws/lib/websocket-server.js:76`).
  - El mensaje se parsea antes de mirar permisos (`index.js:408`).
  - Prueba: un mensaje de 8 MiB de una salida no provoca el cierre (`seguridad.test.js`, PL-002).
- Esperado: cierre con 1009 (mensaje demasiado grande). Obtenido: se acepta y se parsea en el hilo principal.
- **Arreglo propuesto:** `new WebSocketServer({ server: servidor, path: '/ws', maxPayload: 1024 * 1024 })`. El mensaje más grande que manda una página del programa es una `accion` o un `info`, de pocos KB (web/app.js:1159, salida.js:1593).
- Test: `seguridad.test.js` › «PL-002…»
- Estado: abierto

### [PL-004] Subir un vídeo de 300 MB congela el servidor 0,7 s y ocupa 600 MB de memoria
- Área: rendimiento / resiliencia
- Severidad: **S2**: si se sube un recurso con el programa en el aire, todas las salidas se quedan quietas ese tiempo.
- Probabilidad: media (subir un vídeo de última hora es habitual)
- **Evidencia** (medido con `tests/rendimiento/subida.js`): subida de 300 MB → RSS de 54 a **659 MB**; `/api/info` tarda hasta **701 ms** durante la subida.
  - `index.js:935`: `leerCuerpo(req)` sin límite propio; el valor por defecto es **1 GiB** (`index.js:104`). Junta todo en memoria y hace `Buffer.concat`.
  - `almacen.js:130`: `fs.writeFileSync` del archivo entero, en el hilo principal.
- Esperado: memoria constante y el resto del programa sin pausas. Obtenido: lo de arriba.
- **Arreglo propuesto:** escribir el cuerpo directamente a un archivo temporal junto a `recursos/` con `fs.createWriteStream` y `stream.pipeline` (límite de 4 GB, cortando si se pasa), y renombrarlo al final (atómico). `almacen.añadirRecurso` recibe la ruta del temporal en vez del `Buffer`. La medición antes y después irá con el arreglo.
- Test: `tests/rendimiento/subida.js` (medición) y, con el arreglo, una prueba de integración que compruebe RSS < 150 MB y `/api/info` < 50 ms durante una subida de 300 MB.
- Estado: abierto

### [PL-005] Un pulsador manipulado gana cualquier empate mandando una hora falsa
- Área: concurso (pulsadores) / seguridad
- Severidad: **S2** (en un concurso con premio, un resultado injusto en emisión)
- Probabilidad: baja (hay que modificar la página o mandar mensajes a mano)
- **Evidencia:**
  - `motor.js:373`: `let t = Number(acc.t); if (!isFinite(t) || Math.abs(t - ahora) > 1500) t = ahora;`. Se acepta cualquier hora hasta 1,5 s anterior a la llegada.
  - Prueba: el pulsador honesto pulsa primero y el tramposo pulsa 60 ms después diciendo que fue 1,4 s antes: **gana el tramposo** (`seguridad.test.js`, PL-005).
- Causa raíz: la hora del móvil se usa para compensar la latencia, pero sin límite por conexión.
- **Arreglo propuesto:** el servidor mide la ida y vuelta de cada conexión de pulsador con el `ping` nativo de ws, que ya existe en `index.js:420`. Acepta como hora de pulsación `max(t, llegada − (rtt/2 + 40 ms))`, y nunca una hora posterior a la llegada. Así un móvil honesto con mala red sigue compensado y el adelanto máximo de un tramposo baja de 1500 ms a su media ida más 40 ms. Lo que ves en pantalla no cambia.
- Test: `seguridad.test.js` › «PL-005…»; la ventana de 150 ms sigue cubierta en `tests/modulos/reloj.test.js`.
- Estado: abierto

### [PL-008] El motor acepta turno 99/NaN, puntos infinitos y crono negativo
- Área: código (validación)
- Severidad: **S2** (el marcador en emisión enseñaría «NaN», un hueco o un crono absurdo)
- Probabilidad: baja (hace falta un atajo mal escrito o un control externo con datos raros)
- **Evidencia** (`tests/modulos/validacion.test.js`):
  - `motor.js:149` `case 'turno': S.marcador.turno = Number(acc.j)`: `j: 99` → 99 y `j: 'x'` → NaN.
  - `motor.js:320–322` `sumar`: `delta: '1e309'` → Infinity, que en JSON sale como `null` (`puntos=[null,0]`).
  - `motor.js:330` `crono reiniciar`: `segundos: -5` → `total -5`; `1e12` se acepta.
- **Arreglo propuesto** (motor.js):
```js
const enRango = (v, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null; };
case 'turno': { const j = Number(acc.j); if (Number.isInteger(j) && j >= -1 && j < S.marcador.puntos.length) S.marcador.turno = j; break; }
sumar(j, d, eventos) { const m = this.estado.marcador; d = Number(d); if (!(j >= 0 && j < m.puntos.length) || !d || !Number.isFinite(d)) return; const v = Math.round((m.puntos[j] + d) * 100) / 100; if (!Number.isFinite(v)) return; m.puntos[j] = v; eventos.push({ tipo: 'puntos', j, delta: d }); }
// crono reiniciar: segundos entre 1 y 86 400; si no es un número válido, se queda el total anterior
const s = enRango(acc.segundos, 1, 86400) || c.total;
```
  `setPuntos` y `apuesta` reciben la misma comprobación de número finito. Los negativos se mantienen (hay formatos que los usan).
- Test: `validacion.test.js` (3 pruebas `todo`).
- Estado: abierto

### [PL-009] Errores tragados: el operador no se entera
- Área: resiliencia / UI
- Severidad: S3
- Probabilidad: baja
- **Evidencia:**
  - `motor.js:344`: `try { const r = this.mod.alAcabarTiempo(…) … } catch (e) { }`. Si «Cuanto más rara, mejor» falla al acabar el tiempo, la ronda no se cierra y no queda ni una línea en el registro.
  - `motor.js:123`: una acción que lanza una excepción se descarta y solo va a la consola.
  - `index.js:1131–1132`: las excepciones globales van solo a la consola.
- Esperado: un aviso en el Directo («No se ha podido cerrar la ronda: …»). El estado se mantiene coherente (ya lo hace: se restaura la copia).
- **Arreglo propuesto:** la Partida recibe `alError(texto)`. index.js lo convierte en `difundir({ t: 'aviso', nivel: 'error', texto }, rol control)`, que la app ya pinta. El `catch` vacío de motor.js:344 pasa a `catch (e) { this.alError('El concurso no ha podido cerrarse al acabar el tiempo: ' + e.message); }`.
- Test: con el arreglo, una prueba de módulo con un concurso falso que lanza en `alAcabarTiempo` y comprueba el aviso, con reloj simulado.
- Estado: abierto

### [PL-010] Guardar el proyecto: gana el último, sin aviso
- Área: persistencia
- Severidad: S3. Pasa a S2 cuando exista el multioperador (M3).
- Probabilidad: media (dos pestañas o un portátil y una tablet editando)
- **Evidencia:** `index.js:924–930`: `PUT /api/proyecto` guarda el proyecto entero que llega del navegador, sin versión ni comparación.
- **Arreglo propuesto:**
  - El proyecto lleva `revision` (un número que sube en cada guardado; si falta al abrir, se toma 0, así que no hace falta migración).
  - El `PUT` debe incluir la revisión con la que se leyó. Si no coincide, responde 409 con la versión actual, y el control avisa: «Otro equipo ha guardado cambios: recarga para verlos (tus cambios siguen en esta pantalla)».
  - **Cambia lo que ve el operador cuando hay conflicto: confírmalo.**
- Test: con el arreglo, dos clientes guardan desde la misma revisión: el segundo recibe 409 y nada se pierde.
- Estado: abierto

### [PL-011] La salida va a ~32 fps en reposo en Chrome sin GPU
- Área: rendimiento
- Severidad: S3 **(dudoso)**. Sería S2 si se confirma en el PC de realización.
- **Evidencia:**
  - Página vacía: 60 fps. Salida en reposo: 32,5 fps. Con las animaciones en pausa: 59,3 fps.
  - Hay 110 animaciones infinitas de `transform` y `opacity` (el fondo de ciudad, los focos y el neón).
  - Medido con `tests/rendimiento/diagnostico-fps.js`.
- **Por qué es dudoso:** aquí Chrome pinta por software con 2 CPU. Con GPU (el Browser Input de vMix usa la GPU) esas propiedades van en el compositor y no deberían costar.
- **Cómo confirmarlo:** ejecutar `node tests/rendimiento/diagnostico-fps.js` en el PC de realización. Si la salida en reposo da < 59 fps, se confirma.
- **Arreglo posible** (solo si se confirma): un ajuste «Fondo ligero» que deje las ventanas de la ciudad quietas, o agrupar las ventanas en una sola capa animada. Se mediría antes y después.
- Estado: abierto, por confirmar

### [PL-012] Enlaces de pulsador: no caducan, no se revocan y valen en varios móviles a la vez
- Área: seguridad / concurso
- Severidad: S3
- Probabilidad: baja
- **Evidencia:** `index.js:373`: la clave es `HMAC(secreto, proyecto:j)`. No depende del episodio ni de la fecha, se compara con `===` (`index.js:401`) y nada impide dos conexiones con la misma clave.
- **Arreglo propuesto:**
  - Incluir una «generación» en la clave (`proyecto:j:gen`), con un botón «Regenerar enlaces» que la incremente.
  - Usar `timingSafeEqual`.
  - Si un segundo móvil entra con el mismo enlace, avisar en el Directo (sin cortar a ninguno).
- Estado: abierto

### [PL-006] Una ruta con byte nulo da 500 y enseña el error interno
- Área: seguridad (menor)
- Severidad: S4
- **Evidencia:** `GET /recursos/%00` → 500 con `{"error":"The argument 'path' must be a string, Uint8Array…"}`. Lo provoca el `catch` general de `index.js:1117`, que devuelve `e.message`.
- **Arreglo propuesto:**
  - En `enviarArchivo` (index.js:82), `if (String(f).includes('\0')) return 404`.
  - El `catch` general responde `{ error: 'Error interno' }` y deja el detalle en el registro.
- Test: `seguridad.test.js` › «PL-006…»
- Estado: abierto

### [PL-013] Duplicados y líneas kilométricas
- Área: código (mantenibilidad)
- Severidad: S4
- **Evidencia:**
  - `esc` está definida en web/comun.js:4 y web/app34.js:4, y vmix-simulado.js:11 tiene otra variante.
  - `clone` está en server/modulos.js:10, server/motor.js:6 y web/app.js:9.
  - Hay 541 líneas de más de 300 caracteres en `server/` y `web/` (68 son del diccionario de inglés): app.js 220, salida.js 44, salida34.js 39, index.js 39, modulos34.js 32…
  - La función de rutas de index.js (`rutas`, líneas 857–1119) ocupa 262 líneas, y casi cada ruta va en una sola línea.
- **Propuesta (para priorizar tú):**
  - `app34.js` usa `EC.esc` y `clone` se exporta desde un solo sitio.
  - Partir el router en una tabla `{ 'GET /api/x': fn }` por áreas (proyecto, directo, recursos, chat…), **sin cambiar ninguna ruta**, con la batería de integración como red.
  - Solo si lo apruebas: es una refactorización que no arregla ningún fallo, aunque reduce el riesgo de los siguientes.
- Estado: abierto (propuesta)

### [PL-014] 82 `catch` vacíos sin comentario de por qué
- Área: código
- Severidad: S4
- **Evidencia:**
  - Recuento por fichero: index.js 15, transicion-runtime.js 14, comun.js 10, arranque.js 7, obs.js 6, almacen.js 4, twitchapi.js 4, tunel.js 3, pulsador.js 3, votar.js 3, y uno o dos en el resto.
  - Además hay 12 `.catch(() => { })`.
  - La mayoría son deliberados (por ejemplo, «si no se puede borrar el temporal, da igual»). Los que importan están en PL-009.
- **Propuesta:** cambiar cada uno por `catch (e) { /* motivo */ }`, o por un registro de nivel «aviso», para que el próximo que lea el código sepa que es intencionado.
- Estado: abierto (propuesta)

### [PL-015] Nombres mezclados en los dibujos
- Área: código
- Severidad: S4
- **Evidencia:** los dibujos (`RENDER.x`) usan `build`/`apply` y parámetros como `Z` y `reg` (web/salida.js), mientras el servidor y el resto del código están en español (`aplicar`, `acciones`, `retomar`).
- **Propuesta:** dejarlo así (cambiarlo es mucho riesgo para ninguna ganancia), pero documentar el contrato de los dibujos en `docs/` con esos nombres.
- Estado: no se arregla (motivo: riesgo sin beneficio). Queda documentado.

---

## Qué falta de la lista 1.1–1.4 y por qué

- **Condiciones de carrera entre operadores:** el servidor es de un solo hilo y aplica las acciones en orden de llegada. El único punto de carrera real es PL-010 (guardar el proyecto). Lo de dos acciones contradictorias en el mismo milisegundo se prueba en la Fase 7.
- **Temporizadores que no se limpian:** `Partida.cerrar()` cancela los suyos y la batería ya lo cubre con reloj simulado. Los de index.js (registro, comunidad, transición de salida) se comprueban en la prueba de resistencia de la Fase 5, que busca temporizadores huérfanos.
- **Plugins:** no existen (M6); no aplica.
- **«¿Un `mini` debería ser un `completo`?»** El `mini` lleva jugadores, pulsador, votación, marcador y desempate (index.js `mensajeMini`), que es todo lo que pintan pulsador.js y votar.js. No he encontrado ningún caso que falte; se comprobará con la desconexión de la Fase 7.
