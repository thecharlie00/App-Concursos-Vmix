# Testeo total de PlatóLive · Fase 2: pruebas funcionales automatizadas

Versión: **3.16.1**. Fecha: 14-12-2026. Formato de hallazgos: el de la Fase 1 (`PL-###`).

## Qué hay ahora en la batería

| Pieza | Fichero | Qué hace |
|---|---|---|
| Reloj simulado (2.1) | `tests/utilidades/reloj.js` | La Partida acepta `reloj: { ahora, fijar, quitar }`. Las pruebas de crono, pulsador, bomba, deshacer y fuzzing no esperan nunca de verdad |
| vMix y OBS falsos (2.2) | `tests/utilidades/vmix-falso.js`, `obs-falso.js` | Registran cada llamada con hora de alta resolución. Pueden ir lentos, dar error o no responder; OBS además corta y se deja reconectar |
| Matriz de concursos (2.3) | `tests/modulos/matriz.test.js` → `tests/COBERTURA.md` | Las 296 acciones del inventario: feliz, inválida, fase incorrecta, deshacer y retomar |
| Huecos de la matriz | `tests/modulos/huecos.test.js` | 14 guiones para las acciones que el explorador al azar no alcanza |
| Matriz del motor | `tests/modulos/motor-matriz.test.js` | 34 casos: marcador, crono, pulsador, votación, rótulos… |
| Propiedades (2.4) | `tests/utilidades/fuzz.js`, `tests/modulos/propiedades.test.js` | 10 000 acciones al azar por concurso, con invariantes tras cada una y reducción al caso mínimo |
| Validación de entradas | `tests/modulos/validacion.test.js` | Turno, puntos y crono (PL-008) |

`node tests/ejecutar.js --rapido` hace 500 acciones por concurso en vez de 10 000, el explorador de la matriz lo intenta menos y los pasos van de dos en dos: tarda menos de 30 s.

## Resultados

### Matriz de cobertura (2.3)

Resultado de las 296 acciones de concurso, por comprobación:

| Comprobación | ✓ | Otro resultado |
|---|---|---|
| Feliz | 282 | Las 14 que el explorador no alcanza tienen su guion en `huecos.test.js`, y las 14 pasan (también deshacer, repetir y retomar). Total: **296/296** |
| Entrada inválida | 282 | Datos basura (índices negativos o enormes, tipos cambiados, `__proto__`, HTML): ninguna lanza ni rompe un invariante. Las 14 restantes, sin estado alcanzado |
| Fase incorrecta | 75 aplicables | **11 ✗ → PL-017**. Las otras 210 se ofrecen desde el principio o no son botones |
| Deshacer exacto | 273 | 22 no entran en el historial (solo emiten un sonido o aviso: no hay nada que deshacer) y 1 es distinta por diseño (`ruleta.parar`, ver abajo) |
| Retomar tras reinicio | 266 | 16 con un temporizador en marcha, que se prueban con reloj simulado y en `reinicio315`; 14 sin estado alcanzado |

Además, las **34 acciones del motor** pasan feliz, deshacer, repetir, retomar y entrada inválida (`motor-matriz.test.js`). Las alertas del chat no entran en el historial a propósito.

El **permiso por papel** no depende de la acción sino del canal. Está en `tests/integracion/seguridad.test.js`: el pulsador y el votante están bloqueados; la salida y el recinto, todavía no (PL-001).

### Propiedades: 10 000 acciones por concurso (2.4)

- **43 concursos × 10 000 acciones × semillas 1 a 4: ningún invariante roto**.
- Cada secuencia mezcla:
  - acciones ofrecidas (40 %);
  - acciones apagadas, es decir, en fase incorrecta (6 %);
  - acciones con datos al azar (20 %);
  - acciones del motor (24 %);
  - deshacer (5 %);
  - basura (5 %).
- Avance del reloj al azar: hasta 5 s.
- Invariantes comprobados tras cada acción:
  - estado JSON puro;
  - números finitos y crono no negativo;
  - turno válido;
  - vista pública sin secretos de estado;
  - persistencia cada 250 pasos;
  - deshacer exacto de 1 a 8 acciones cada 150 pasos.
- La semilla 1 tarda 2 min 43 s en este equipo de 2 CPU. Las semillas 2 a 4 se ejecutaron una vez, de forma exploratoria: la batería usa la 1, y se puede cambiar con `PLATOLIVE_FUZZ_SEMILLA`.
- **Control de la propia prueba:** con las entradas de PL-008 activadas, el fuzzing encuentra el fallo y lo **reduce a un solo paso**: `[{"m":"turno","j":1000000000}]`. Una prueba lo comprueba cada vez.
- Los casos mínimos de fallos futuros se guardarán en `tests/fixtures/regresiones/` y se repetirán siempre.

---

## Hallazgos nuevos

### [PL-017] Una acción apagada en el panel se ejecuta igual si llega por un atajo: «Revelar» enseña la respuesta antes de la pregunta
- Área: concurso:preguntas, mapa y otros / código
- Severidad: **S2**. Pulsar «Revelar» en el Stream Deck, el MIDI o un atajo de vMix con la pregunta aún oculta resuelve la pregunta y enseña la correcta en emisión.
- Probabilidad en directo: media (las botoneras se pulsan por error)
- **Evidencia** (`tests/modulos/matriz.test.js`, columna «fase»):
  - `preguntas.revelar` en fase `oculta`, con el botón apagado (`activo: false`): fase `oculta` → `resuelta`.
  - `preguntas.cincuenta` antes de enseñar las opciones: quita dos.
  - `preguntas.mostrarOpciones` con la pregunta oculta.
  - `mapa.revelar` en `marcando`: → `revelado`.
  - Inofensivas, pero del mismo tipo: `categorias.anterior` y `anterior`/`siguiente` en `voz`, `intro` y `sonido` solo inicializan un campo.
  - `server/index.js` (`atajo`, caso `'mod'`) manda `{ m: 'mod', a, args }` sin mirar si el concurso la ofrece. `Partida.ejecutar` tampoco lo mira. Solo el panel apaga el botón.
- **Pasos:**
  1. Cargar `ep_preguntas`.
  2. `GET /atajo/mod/revelar`.
  3. La salida muestra la respuesta correcta sin haber enseñado la pregunta.
- Esperado: rechazada, sin cambios, con un aviso «"Revelar" no está disponible ahora» al operador. Obtenido: se aplica.
- Causa raíz: el permiso por fase está solo en la interfaz.
- **Arreglo propuesto** (server/motor.js, en `_ejecutar`, caso `'mod'`, solo para acciones del operador y no para las internas):
```js
case 'mod': {
  if (!interna) { const ofr = (this.acciones() || []).find(x => x && x.id === acc.a);
    if (ofr && ofr.activo === false) { this.alAviso && this.alAviso(`«${ofr.label || acc.a}» no está disponible ahora`); return; } }
  // … resto igual
```
  Las acciones con datos que no salen como botón (letra, carta, casilla…) no se ven afectadas, porque no aparecen en `acciones()`. El aviso llega al operador con el mismo canal que PL-009.
- Test de regresión: `tests/modulos/matriz.test.js`, columna «fase» (las 11 filas, hoy `todo`), y una prueba de integración nueva por `/atajo/`.
- Estado: abierto

### [PL-018] «Solo sugerir» no está completo: en «Cuanto más rara, mejor» el texto escrito se da por bueno solo
- Área: concurso:rara
- Severidad: **S2**. Incumple la decisión de la 3.16 («la validación es siempre del operador, en todos los concursos»).
- Probabilidad: alta (es el flujo normal de ese concurso)
- **Evidencia:**
  - Acción `texto` en `server/modulos34.js` (concurso `rara`): busca el texto en la lista con `formasR` (comparación tolerante) y, si coincide, llama directamente a `dar(i, …)`, que revela la respuesta y suma los puntos.
  - Prueba: `tests/modulos/huecos.test.js` › «rara.texto», que hoy pasa porque comprueba que se aplica.
  - En la 3.16 solo se cambió el chat (`chatAdivina` → sugerencias).
- Esperado, según lo que decidiste: el texto marca la fila candidata como **sugerencia** («¿Es "X"? ✓ / ✗») y la confirma el operador.
- **Arreglo propuesto:** `texto` deja la coincidencia en `s.sugerida = { i, texto }` sin revelar. Dos acciones nuevas, `confirmar` (→ `dar`) y `descartar`, con botones en el panel. Las que no coinciden siguen yendo a «fallos» como ahora.
  **Cambia el uso del concurso** (un clic más por respuesta): confírmalo.
- Test: con el arreglo, `huecos.test.js` › «rara.texto» comprobará que **no** se revela sin confirmar.
- Estado: abierto

### [PL-019] No hay «rehacer»
- Área: UI/UX / código
- Severidad: S3
- Probabilidad: media (Ctrl+Z de más con prisas)
- **Evidencia:**
  - `motor.js:241`: solo existe `deshacer`, que saca el último estado del historial y lo tira.
  - En la app, `Ctrl+Z` y el botón «Deshacer» (app.js:1346, 1574); no existen `rehacer` ni `Ctrl+Y`.
  - El prompt pide probar «deshacer y rehacer». Hoy las pruebas comprueban «deshacer y repetir la acción a mano», que no vale para lo que tiene azar (ruleta, sorteo).
- **Propuesta** (función nueva, para que la priorices):
  - `historialRehacer`, que se vacía con cualquier acción nueva.
  - `{ m: 'rehacer' }`, `Ctrl+Y` y un botón junto a «Deshacer».
  - Las pruebas de deshacer comprobarían entonces la ida y la vuelta exactas.
- Estado: abierto (propuesta)

### Diferencia por diseño, no hallazgo

`ruleta.parar` seguido de deshacer no deja la ruleta girando otra vez: `limpiarTransitorios` (motor.js) termina los giros a medias al deshacer o al reiniciar. Es intencionado (repetir media animación sería peor) y la matriz lo marca con ≈.

## Lo que esta fase no cubre (y dónde se cubre)

- **Esperas reales en integración:** reinicio315 y transiciones314 miden la puntualidad del servidor de verdad (cortes de vMix a ±1 fotograma). Ahí el reloj real es lo que se prueba; no se puede simular sin dejar de medirlo. El resto de temporizadores ya va con reloj simulado.
- **«Solo un jugador activo»:** el fuzzing comprueba el turno del marcador. Los turnos propios de cada concurso (duelo, tres en raya) se prueban jugando partidas completas en la Fase 3.
- **Información oculta durante una partida completa, por WebSocket:** Fase 3.3. Aquí solo se comprueban los secretos de estado.
