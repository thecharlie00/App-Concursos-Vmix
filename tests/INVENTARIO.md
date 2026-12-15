# Inventario de funciones de PlatóLive 3.17.0

Generado por `node tests/utilidades/inventario.js`; no se edita a mano. Es la matriz de cobertura de las pruebas.

## Quién puede lanzar acciones

| Canal | Quién | Dónde |
|---|---|---|
| WS { t: "accion" } | cualquier papel con ws.autorizado (local siempre; en red local sin PIN, todos; con PIN, quien lo tenga). El papel no se comprueba. | server/index.js:455 |
| WS { t: "accion" } desde papel demo | cualquier cliente demo, sin PIN; solo actúa sobre su prueba aislada (sandbox) | server/index.js:458 |
| HTTP POST /api/directo/accion | autorizado(req) | server/index.js:1049 |
| HTTP GET /atajo/… | autorizado(req) (PIN en ?pin= o cookie); lo usan Stream Deck, Companion y atajos de vMix | server/index.js:954 |
| WS { t: "pulsar" } | papel pulsador con jugador asignado (ws.j ≥ 0); no pide PIN | server/index.js:450 |
| WS { t: "elegir" } | papel pulsador autorizado (elige qué jugador es) | server/index.js:451 |
| WS { t: "votar" } | papel votante; no pide PIN | server/index.js:452 |
| interno | temporizadores del servidor (alAcabarTiempo, transiciones, crono) | server/motor.js:380 |

Todas las acciones de la tabla siguiente entran por los cuatro primeros canales: el servidor **no distingue papeles** para `accion`; solo mira si la conexión está autorizada.

## Acciones del motor (estado general)

Vista: salida (todas las pantallas públicas) y control; las marcadas con * llegan también al móvil por `mini` (pulsador, votación, marcador, desempate).

| m | sub-acciones | cambia en el estado | motor.js |
|---|---|---|---|
| `seguro` | — | seguro | 151 |
| `transicion` | lanzar, mezclador, fin, cancelar | — (con estos argumentos, nada) | 152 |
| `animar` | — | sinAnimar | 153 |
| `presentar` | — | — (con estos argumentos, nada) | 164 |
| `escena` | — | — (con estos argumentos, nada) | 165 |
| `diseno` | — | diseno | 166 |
| `guias` | — | guias | 167 |
| `ensayo` | — | ensayo | 168 |
| `marcador` * | — | — (con estos argumentos, nada) | 169 |
| `turno` * | — | — (con estos argumentos, nada) | 170 |
| `puntos` * | — | — (con estos argumentos, nada) | 171 |
| `setPuntos` * | — | — (con estos argumentos, nada) | 172 |
| `crono` | iniciar, pausar, reiniciar, visible, restar | — (con estos argumentos, nada) | 173 |
| `pulsador` * | armar, desarmar, reiniciar, rearmarSin, decidir, pulsar | — (con estos argumentos, nada) | 174 |
| `apuesta` | — | — (con estos argumentos, nada) | 175 |
| `resolverApuesta` | — | — (con estos argumentos, nada) | 176 |
| `comodin` | — | — (con estos argumentos, nada) | 177 |
| `votacion` * | abrir, desdePregunta, cerrar, mostrar, borrar | — (con estos argumentos, nada) | 188 |
| `chatGana` | — | — (con estos argumentos, nada) | 190 |
| `chatRanking` | — | — (con estos argumentos, nada) | 196 |
| `alerta` | — | — (con estos argumentos, nada) | 202 |
| `comunidad` | — | — (con estos argumentos, nada) | 207 |
| `votosExternos` | — | — (con estos argumentos, nada) | 212 |
| `cuadro` | — | torneo | 217 |
| `podio` | — | torneo | 217 |
| `audio` | — | — (con estos argumentos, nada) | 222 |
| `sfx` | — | — (con estos argumentos, nada) | 231 |
| `clasificacion` | — | clasificacion | 233 |
| `pieza` | — | piezas | 239 |
| `desempate` * | — | — (con estos argumentos, nada) | 240 |
| `rotulo` | — | — (con estos argumentos, nada) | 249 |
| `reiniciar` | — | — (con estos argumentos, nada) | 256 |
| `deshacer` | — | piezas | 262 |
| `rehacer` | — | — (con estos argumentos, nada) | 268 |

## Acciones de cada concurso (`{ m: "mod", a }`)

Columnas: **B** sale como botón en `acciones()`; **C** aparece en el código de `aplicar`; **D** lleva datos (letra, carta, casilla…). «Cambia» son las claves de `estado.mod` que cambiaron al ejecutarla en la exploración (3×500 pasos, semilla fija). Vista: la salida dibuja `estado.mod` con `RENDER[modulo]`, filtrado por `server/publico.js`.

### Paneles que se revelan (`paneles`)

Contrato: init, acciones, aplicar · ejemplo con 6 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `iluminar` |  | ✓ |  | e |
| `ordenar` | ✓ | ✓ |  | o |
| `reiniciar` |  | ✓ |  | e, o |
| `revelar` |  | ✓ |  | e |
| `revelarTodas` | ✓ | ✓ |  | e |
| `siguiente` |  | ✓ |  | e |
| `tapar` |  | ✓ |  | e |

### Ruleta (`ruleta`)

Contrato: init, acciones, aplicar · ejemplo con 8 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `girar` | ✓ | ✓ |  | giro, resultado, tiradas |
| `girarA` |  | ✓ |  | giro, resultado, tiradas |
| `parar` |  | ✓ |  | angulo, giro, resultado |
| `reiniciar` | ✓ | ✓ |  | resultado |

### Preguntas con opciones (`preguntas`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | elegida, fase, idx, quitadas |
| `cincuenta` | ✓ | ✓ |  | quitadas, usados50 |
| `elegir` |  | ✓ |  | elegida, fase |
| `ir` |  | ✓ |  | elegida, fase, idx |
| `mostrarOpciones` | ✓ | ✓ |  | fase |
| `mostrarPregunta` | ✓ | ✓ |  | fase |
| `ocultar` | ✓ | ✓ |  | elegida, fase, quitadas |
| `reiniciar` |  | ✓ |  | elegida, fase, idx, usados50 |
| `revelar` | ✓ | ✓ |  | fase |
| `siguiente` | ✓ | ✓ |  | elegida, fase, idx, quitadas |

### Panel de letras (`letras`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | idx, resuelto, usadas |
| `letra` |  | ✓ |  | usadas |
| `reiniciar` |  | ✓ |  | resuelto, usadas |
| `resolver` | ✓ | ✓ |  | resuelto |
| `siguiente` | ✓ | ✓ |  | idx, resuelto, usadas |

### Rosco de letras (`rosco`)

Contrato: init, acciones, aplicar · ejemplo con 27 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | actual, e, ultimo, vuelta |
| `empezar` | ✓ | ✓ |  | — (no alcanzada) |
| `fallo` | ✓ | ✓ |  | actual, e, ultimo, vuelta |
| `ir` |  | ✓ |  | actual, e |
| `pasa` | ✓ | ✓ |  | actual, ultimo |
| `reiniciar` |  | ✓ |  | actual, e, ultimo, vuelta |

### Respuestas ocultas (`respuestas`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | fallos, fase, idx, reveladas |
| `fallo` | ✓ | ✓ |  | fallos |
| `ir` |  | ✓ |  | fallos, fase, idx, reveladas |
| `mostrarPregunta` | ✓ | ✓ |  | fase |
| `quitarFallo` |  | ✓ |  | fallos |
| `reiniciar` |  | ✓ |  | fallos, fase, reveladas |
| `revelar` |  | ✓ |  | fase, reveladas |
| `revelarTodas` | ✓ | ✓ |  | fase, reveladas |
| `siguiente` | ✓ | ✓ |  | fallos, fase, idx, reveladas |

### Tablero de categorías (`tablero`)

Contrato: init, acciones, aplicar · ejemplo con 9 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `abrir` |  | ✓ |  | abierta, fase |
| `acierto` | ✓ | ✓ |  | fase, resultado |
| `cerrar` | ✓ | ✓ |  | abierta, fase, resultado, usadas |
| `devolver` |  | ✓ |  | usadas |
| `fallo` | ✓ | ✓ |  | resultado |
| `mostrarRespuesta` | ✓ | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | abierta, fase, resultado, usadas |

### Más o menos (`masomenos`)

Contrato: init, acciones, aplicar · ejemplo con 5 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` |  | ✓ |  | apuesta, fase, idx, ok |
| `mas` | ✓ | ✓ |  | apuesta |
| `menos` | ✓ | ✓ |  | apuesta |
| `reiniciar` |  | ✓ |  | apuesta, fase, idx, mejor, ok, racha |
| `revelar` | ✓ | ✓ |  | fase, mejor, ok, racha |
| `siguiente` | ✓ | ✓ |  | apuesta, fase, idx, ok |

### Foto que se revela (`revelado`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | idx, paso, resuelto |
| `descubrir` | ✓ | ✓ |  | paso |
| `fallo` | ✓ | ✓ |  | — (no alcanzada) |
| `reiniciar` |  | ✓ |  | paso, resuelto |
| `resolver` | ✓ | ✓ |  | resuelto |
| `siguiente` | ✓ | ✓ |  | idx, paso, resuelto |

### ¿Quién soy? (pistas) (`pistas`)

Contrato: init, acciones, aplicar · ejemplo con 3 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | fase |
| `anterior` | ✓ | ✓ |  | fase, idx, vistas |
| `fallo` | ✓ | ✓ |  | — (no alcanzada) |
| `ir` |  | ✓ |  | fase, idx, vistas |
| `pista` | ✓ | ✓ |  | vistas |
| `reiniciar` |  | ✓ |  | fase, idx, vistas |
| `revelar` | ✓ | ✓ |  | fase |
| `siguiente` | ✓ | ✓ |  | fase, idx, vistas |

### Acierta la cifra (`cifra`)

Contrato: init, acciones, aplicar · ejemplo con 3 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | apuestas, fase, ganadores, idx |
| `apuesta` |  | ✓ |  | apuestas |
| `quitarApuesta` |  | ✓ |  | apuestas |
| `reiniciar` |  | ✓ |  | apuestas, fase, ganadores |
| `revelar` | ✓ | ✓ |  | fase, ganadores |
| `siguiente` | ✓ | ✓ |  | apuestas, fase, ganadores, idx |

### Verdadero o falso (`vf`)

Contrato: init, acciones, aplicar · ejemplo con 5 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | idx, ultima |
| `falso` | ✓ | ✓ |  | fin, idx, res, ultima |
| `ir` |  | ✓ |  | fin, idx, res, ultima |
| `pasar` | ✓ | ✓ |  | idx, ultima |
| `reiniciar` |  | ✓ |  | fin, idx, res, ultima |
| `siguiente` | ✓ | ✓ |  | idx, ultima |
| `verdadero` | ✓ | ✓ |  | fin, idx, res, ultima |

### Parejas (memoria) (`parejas`)

Contrato: init, acciones, aplicar · ejemplo con 6 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `barajar` | ✓ | ✓ |  | abiertas, intentos, orden, semilla |
| `reiniciar` |  | ✓ |  | abiertas, hechas, intentos, orden, semilla |
| `tapar` | ✓ | ✓ |  | abiertas |
| `voltear` |  | ✓ |  | abiertas, hechas, intentos |

### Ordena (¿en qué orden pasó?) (`ordena`)

Contrato: init, acciones, aplicar · ejemplo con 6 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | — (no alcanzada) |
| `colocar` |  | ✓ |  | prop |
| `comprobar` | ✓ | ✓ |  | — (no alcanzada) |
| `ir` |  | ✓ |  | — (no alcanzada) |
| `limpiar` |  | ✓ |  | prop |
| `quitar` | ✓ | ✓ |  | prop |
| `reiniciar` |  | ✓ |  | fase, prop |
| `siguiente` | ✓ | ✓ |  | — (no alcanzada) |
| `solucion` | ✓ | ✓ |  | fase |

### Escalera de premios (`escalera`)

Contrato: init, acciones, aplicar · ejemplo con 10 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `c50` | ✓ | ✓ |  | quitadas, usados |
| `deshacerFin` |  | ✓ |  | fase, fin, ganado |
| `devolverComodin` |  | ✓ |  | — (no alcanzada) |
| `elegir` |  | ✓ |  | elegida, fase |
| `ir` |  | ✓ |  | elegida, fase, nivel, quitadas |
| `llamada` | ✓ | ✓ |  | usados |
| `mostrar` | ✓ | ✓ |  | fase |
| `plantarse` | ✓ | ✓ |  | fin, ganado |
| `publico` | ✓ | ✓ |  | usados |
| `reiniciar` |  | ✓ |  | elegida, fase, fin, ganado, nivel, quitadas, usados |
| `revelar` | ✓ | ✓ |  | fase, fin, ganado |
| `subir` | ✓ | ✓ |  | elegida, fase, nivel, quitadas |

### Ahorcado (palabra oculta) (`ahorcado`)

Contrato: init, acciones, aplicar · ejemplo con 3 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | fallos, fase, idx, usadas |
| `fallaResolver` | ✓ | ✓ |  | fallos |
| `ir` |  | ✓ |  | fallos, fase, idx, usadas |
| `letra` |  | ✓ |  | fallos, fase, usadas |
| `quitarFallo` |  | ✓ |  | fallos |
| `reiniciar` |  | ✓ |  | fallos, fase, idx, usadas |
| `resolver` | ✓ | ✓ |  | fase |
| `siguiente` | ✓ | ✓ |  | fallos, fase, idx, usadas |

### Duelo cara a cara (`duelo`)

Contrato: init, acciones, aplicar, retomar · ejemplo con 12 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | finEn, idx, t, turno, ultima |
| `aviso` |  | ✓ |  | — (no alcanzada) |
| `cambiarTurno` | ✓ | ✓ |  | turno |
| `empezar` | ✓ | ✓ |  | corriendo, empezado, finEn |
| `pareja` |  | ✓ |  | — (no alcanzada) |
| `pasar` | ✓ | ✓ |  | corriendo, finEn, idx, perdedor, t, ultima |
| `pausar` | ✓ | ✓ |  | corriendo, finEn, t |
| `reiniciar` |  | ✓ |  | corriendo, empezado, finEn, idx, perdedor, t, turno, ultima |
| `saltar` |  | ✓ |  | idx |
| `segundos` |  | ✓ |  | t |
| `tiempo` |  | ✓ |  | — (no alcanzada) |

### Cadena de palabras (`cadena`)

Contrato: init, acciones, aplicar · ejemplo con 8 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | fin, idx, mejor, racha, res |
| `anterior` | ✓ |  |  | fin, idx, res |
| `fallo` | ✓ | ✓ |  | fin, idx, racha, res |
| `pasar` | ✓ | ✓ |  | fin, idx, racha, res |
| `reiniciar` |  | ✓ |  | fin, idx, mejor, racha, res |
| `siguiente` | ✓ |  |  | idx, res |

### Palabra que falta (`hueco`)

Contrato: init, acciones, aplicar · ejemplo con 4 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | fase |
| `anterior` | ✓ |  |  | fase, idx, letras |
| `fallo` | ✓ | ✓ |  | fase |
| `pista` | ✓ | ✓ |  | letras |
| `reabrir` |  | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | fase, idx, letras |
| `siguiente` | ✓ |  |  | fase, idx, letras |

### Categorías encadenadas (`categorias`)

Contrato: init, acciones, aplicar · ejemplo con 3 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | dichas, ganador, idx, t, vivos |
| `fuera` | ✓ | ✓ |  | ganador, t, vivos |
| `reiniciar` |  | ✓ |  | dichas, ganador, idx, t, vivos |
| `revivir` |  | ✓ |  | ganador, t, vivos |
| `siguiente` | ✓ |  |  | dichas, ganador, idx, t, vivos |
| `turno` |  | ✓ |  | t, vivos |
| `vale` | ✓ | ✓ |  | dichas, t, vivos |

### Una entre cuatro (el intruso) (`intruso`)

Contrato: init, acciones, aplicar · ejemplo con 3 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | elegida, fase, idx |
| `elegir` |  | ✓ |  | elegida, fase |
| `mostrar` | ✓ | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | elegida, fase, idx |
| `revelar` | ✓ | ✓ |  | fase |
| `siguiente` | ✓ |  |  | elegida, fase, idx |

### Lista oculta (top 10) (`lista`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | fin, idx, rev |
| `destapar` |  | ✓ |  | rev |
| `reiniciar` |  | ✓ |  | fin, idx, rev |
| `rendirse` | ✓ | ✓ |  | fin |
| `siguiente` | ✓ |  |  | fin, idx, rev |
| `tapar` |  | ✓ |  | fin, rev |

### Conexiones (4 grupos de 4) (`conexiones`)

Contrato: init, acciones, aplicar · ejemplo con 4 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ | ✓ |  | — (no alcanzada) |
| `comprobar` | ✓ | ✓ |  | — (no alcanzada) |
| `limpiar` | ✓ | ✓ |  | sel |
| `marcar` |  | ✓ |  | sel |
| `reiniciar` |  | ✓ |  | fin, hechos, sel |
| `resolver` | ✓ | ✓ |  | fin, hechos, sel |
| `siguiente` | ✓ | ✓ |  | — (no alcanzada) |

### Pregunta con apuesta (`apuesta`)

Contrato: init, acciones, aplicar · ejemplo con 3 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | fase, idx |
| `mostrarPregunta` | ✓ | ✓ |  | fase |
| `mostrarRespuesta` | ✓ | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | fase, idx |
| `siguiente` | ✓ |  |  | fase, idx |

### ¿Quién es? por partes (`mezcla`)

Contrato: init, acciones, aplicar · ejemplo con 1 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` |  | ✓ |  | ok |
| `anterior` | ✓ |  |  | — (no alcanzada) |
| `quitar` |  | ✓ |  | ok |
| `reiniciar` |  | ✓ |  | ok, separada |
| `separar` | ✓ | ✓ |  | ok, separada |
| `siguiente` | ✓ |  |  | — (no alcanzada) |

### Zoom (de cerca a lejos) (`zoom`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `aclarar` | ✓ | ✓ |  | paso |
| `anterior` | ✓ |  |  | idx, paso, resuelto |
| `fallo` | ✓ | ✓ |  | — (no alcanzada) |
| `reiniciar` |  | ✓ |  | idx, paso, resuelto |
| `resolver` | ✓ | ✓ |  | resuelto |
| `siguiente` | ✓ |  |  | idx, paso, resuelto |

### Silueta (`silueta`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `aclarar` | ✓ | ✓ |  | paso |
| `anterior` | ✓ |  |  | idx, paso, resuelto |
| `fallo` | ✓ | ✓ |  | — (no alcanzada) |
| `reiniciar` |  | ✓ |  | idx, paso, resuelto |
| `resolver` | ✓ | ✓ |  | resuelto |
| `siguiente` | ✓ |  |  | idx, paso, resuelto |

### Logo borroso (`logo`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `aclarar` | ✓ | ✓ |  | paso |
| `anterior` | ✓ |  |  | idx, paso, resuelto |
| `fallo` | ✓ | ✓ |  | — (no alcanzada) |
| `reiniciar` |  | ✓ |  | idx, paso, resuelto |
| `resolver` | ✓ | ✓ |  | resuelto |
| `siguiente` | ✓ |  |  | idx, paso, resuelto |

### Las diferencias (`diferencias`)

Contrato: init, acciones, aplicar · ejemplo con 1 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | — (no alcanzada) |
| `encontrar` |  | ✓ |  | enc |
| `mostrarTodas` | ✓ | ✓ |  | todas |
| `quitar` |  | ✓ |  | enc, todas |
| `reiniciar` |  | ✓ |  | enc, todas |
| `siguiente` | ✓ |  |  | — (no alcanzada) |

### Mapa: ¿dónde está? (`mapa`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | fase, ganadores, idx, marcas |
| `borrar` |  | ✓ |  | marcas |
| `marcar` |  | ✓ |  | marcas |
| `reiniciar` |  | ✓ |  | fase, ganadores, idx, marcas |
| `revelar` | ✓ | ✓ |  | fase, ganadores |
| `siguiente` | ✓ |  |  | fase, ganadores, idx, marcas |

### ¿De quién es esta voz? (`voz`)

Contrato: init, acciones, aplicar · ejemplo con 1 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | — (no alcanzada) |
| `escuchar` | ✓ | ✓ |  | parado, reproduccion |
| `fallo` | ✓ | ✓ |  | parado |
| `mas` | ✓ | ✓ |  | parado, paso, reproduccion |
| `parar` | ✓ | ✓ |  | parado, reproduccion |
| `reiniciar` |  | ✓ |  | parado, paso, reproduccion, resuelto |
| `resolver` | ✓ | ✓ |  | parado, reproduccion, resuelto |
| `siguiente` | ✓ |  |  | — (no alcanzada) |

### Intro musical (`intro`)

Contrato: init, acciones, aplicar · ejemplo con 1 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | — (no alcanzada) |
| `escuchar` | ✓ | ✓ |  | parado, reproduccion |
| `fallo` | ✓ | ✓ |  | parado |
| `mas` | ✓ | ✓ |  | parado, paso, reproduccion |
| `parar` | ✓ | ✓ |  | parado, reproduccion |
| `reiniciar` |  | ✓ |  | parado, paso, reproduccion, resuelto |
| `resolver` | ✓ | ✓ |  | parado, reproduccion, resuelto |
| `siguiente` | ✓ |  |  | — (no alcanzada) |

### Sonido misterioso (`sonido`)

Contrato: init, acciones, aplicar · ejemplo con 1 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | — (no alcanzada) |
| `escuchar` | ✓ | ✓ |  | parado, reproduccion |
| `fallo` | ✓ | ✓ |  | parado |
| `mas` | ✓ | ✓ |  | parado, paso, reproduccion |
| `parar` | ✓ | ✓ |  | parado, reproduccion |
| `reiniciar` |  | ✓ |  | parado, paso, reproduccion, resuelto |
| `resolver` | ✓ | ✓ |  | parado, reproduccion, resuelto |
| `siguiente` | ✓ |  |  | — (no alcanzada) |

### Cajas (¿trato o no?) (`cajas`)

Contrato: init, acciones, aplicar · ejemplo con 16 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `abrir` |  | ✓ |  | abiertas, oferta, ofertas |
| `abrirPropia` | ✓ | ✓ |  | abiertas |
| `cambiar` |  | ✓ |  | — (no alcanzada) |
| `elegir` |  | ✓ |  | propia |
| `llamar` | ✓ | ✓ |  | oferta, ofertas |
| `noTrato` | ✓ | ✓ |  | oferta |
| `reiniciar` |  | ✓ |  | abiertas, fin, oferta, ofertas, propia, trato |
| `trato` | ✓ | ✓ |  | fin, oferta, trato |

### Bomba de relojería (`bomba`)

Contrato: init, acciones, aplicar, retomar · ejemplo con 8 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | idx, portador |
| `boom` |  | ✓ |  | — (no alcanzada) |
| `encender` | ✓ | ✓ |  | corriendo, finEn, restante |
| `fallo` | ✓ | ✓ |  | idx |
| `nueva` | ✓ | ✓ |  | — (no alcanzada) |
| `pausar` | ✓ | ✓ |  | corriendo, finEn, restante |
| `portador` |  | ✓ |  | portador |
| `reiniciar` |  | ✓ |  | corriendo, finEn, idx, portador, restante |

### Tres en raya de preguntas (`tresenraya`)

Contrato: init, acciones, aplicar · ejemplo con 9 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `abrir` |  | ✓ |  | abierta |
| `acierto` | ✓ | ✓ |  | abierta, c, t |
| `cerrar` | ✓ | ✓ |  | abierta |
| `fallo` | ✓ | ✓ |  | abierta, t |
| `reiniciar` |  | ✓ |  | abierta, c, t |
| `turno` |  | ✓ |  | t |
| `vaciar` |  | ✓ |  | c |

### Hundir la flota (`flota`)

Contrato: init, acciones, aplicar · ejemplo con 6 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | disparos |
| `anterior` | ✓ |  |  | idx |
| `disparar` |  | ✓ |  | disparos, idx, tiros |
| `fallo` | ✓ | ✓ |  | idx |
| `mostrarBarcos` | ✓ | ✓ |  | fin |
| `reiniciar` |  | ✓ |  | disparos, fin, idx, tiros |
| `siguiente` | ✓ |  |  | idx |

### Escalera de riesgo (`riesgo`)

Contrato: init, acciones, aplicar · ejemplo con 6 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | idx, nivel |
| `fallo` | ✓ | ✓ |  | idx, nivel, ultimo |
| `plantarse` | ✓ | ✓ |  | idx, nivel, ultimo |
| `reiniciar` |  | ✓ |  | idx, nivel, ultimo |
| `saltar` |  | ✓ |  | idx |

### Dados (`dados`)

Contrato: init, acciones, aplicar · ejemplo con 8 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | fase, ok |
| `fallo` | ✓ | ✓ |  | fase, ok |
| `reiniciar` |  | ✓ |  | fase, idx, n, ok, tirada, usadas, valor |
| `tirar` | ✓ | ✓ |  | fase, idx, n, tirada, usadas, valor |

### Encuesta en directo (`encuesta`)

Contrato: init, acciones, aplicar · ejemplo con 3 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `abrir` | ✓ | ✓ |  | fase |
| `anterior` | ✓ |  |  | apuestas, fase, ganadores, idx, real |
| `apuesta` |  | ✓ |  | apuestas |
| `cerrar` | ✓ | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | apuestas, fase, ganadores, idx, real, total, votos |
| `revelar` | ✓ | ✓ |  | fase, ganadores, real, total, votos |
| `siguiente` | ✓ |  |  | apuestas, fase, ganadores, idx, real |

### El público contra el concursante (`publico`)

Contrato: init, acciones, aplicar · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | elegida, fase, idx, ult |
| `elegir` |  | ✓ |  | elegida, fase |
| `mostrar` | ✓ | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | elegida, fase, idx, marcador, ult |
| `revelar` | ✓ | ✓ |  | fase, marcador, ult |
| `siguiente` | ✓ |  |  | elegida, fase, idx, ult |

### Mímica o dibujo (`mimica`)

Contrato: init, acciones, aplicar · ejemplo con 4 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `acierto` | ✓ | ✓ |  | fase |
| `actor` |  | ✓ |  | actor |
| `anterior` | ✓ |  |  | fase, idx |
| `empezar` | ✓ | ✓ |  | fase |
| `pasar` | ✓ | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | actor, fase, idx |
| `siguiente` | ✓ | ✓ |  | actor, fase, idx |

### Cuanto más rara, mejor (`rara`)

Contrato: init, acciones, aplicar, alAcabarTiempo · ejemplo con 2 filas · dibujo en la salida: sí

| acción | B | C | D | cambia |
|---|---|---|---|---|
| `anterior` | ✓ |  |  | dichas, fallos, fase, idx |
| `confirmar` |  | ✓ |  | — (no alcanzada) |
| `descartar` |  | ✓ |  | — (no alcanzada) |
| `empezar` | ✓ | ✓ |  | fase |
| `quitar` |  | ✓ |  | fase |
| `reiniciar` |  | ✓ |  | fallos, fase, idx |
| `responder` |  | ✓ |  | dichas, fase |
| `siguiente` | ✓ |  |  | dichas, fallos, fase, idx |
| `terminar` | ✓ | ✓ |  | fase |
| `texto` |  | ✓ |  | fallos, fase |
