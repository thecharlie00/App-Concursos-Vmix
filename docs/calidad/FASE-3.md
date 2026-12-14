# Testeo total de PlatóLive · Fase 3: concursos, uno por uno

Versión: **3.16.1**, más los ajustes del filtro de esta fase (en el repositorio; entran en la próxima versión). Fecha: 14-12-2026.

Pruebas nuevas:

| Fichero | Qué prueba |
|---|---|
| `tests/modulos/concursos.test.js` | 3.1: reglas, jugadores, parámetros, contenido y azar |
| `tests/e2e/sincronia.test.js` | 3.2 |
| `tests/e2e/informacion-oculta.test.js` | 3.3 |
| `tests/integracion/pulsadores.test.js` | 3.4 |

«¿En qué orden pasó?» es el concurso `paneles` («Antes o después»), junto con `ordena`. Los concursos nuevos del Motor de Concursos todavía no existen.

## 3.1 Reglas

`concursos.test.js` tiene 178 pruebas: pasan 176 y hay 2 `todo` (hallazgos abiertos). Tarda 2 min 24 s.

| Comprobación | Resultado |
|---|---|
| Partida al azar con **1, 2 y 8 jugadores** (1 500 acciones cada una, todos los invariantes de la Fase 2), en los 43 concursos | ✓ 43/43 |
| **Parámetros en sus límites:** 158 reglas; las 95 numéricas con su valor por defecto, 0, 1, 1 000 000, `'x'`, `null` y −1; las de sí/no y las de lista, con todos sus valores (300 acciones cada combinación) | ✓, salvo los **segundos negativos** de 3 concursos → PL-021 |
| **Contenido vacío, de una fila y con textos raros** (tildes, Ñ, Ç, emojis, comillas, HTML y textos de 480 caracteres) | ✓ 43/43 |
| **El tiempo se acaba en el mismo milisegundo que una acción del operador**, en los dos órdenes posibles (con el reloj simulado) | ✓ 43/43: estado coherente y ningún crono «en marcha con el final ya pasado» |
| **Empates** | El motor tiene «Desempate» (los jugadores con el máximo empatado). **El podio no sabe de empates** → PL-023 |
| **Contenido agotado** («Siguiente» en la última fila, «Anterior» en la primera) | ✓ No hacen nada (Fase 2, columna «fase») |
| **Jugador eliminado que intenta jugar** | Pulsador: un jugador excluido (`rearmarSin`) no puede pulsar; está en el código (`motor.js`, `P.excluidos.includes(j)`) y lo cubre el fuzzing |
| **Imagen que no existe** | No rompe nada, pero en emisión sale el texto «Sin imagen» → PL-025 |
| **Azar, misma semilla → mismo resultado** | ✓ `barajar` (paneles, parejas, ordena, conexiones, cajas), dados y bomba. ✗ **ruleta** → PL-020 |
| **Azar, distribución en 10 000 tiradas** (chi-cuadrado, p = 0,001) | ✓ posiciones de `barajar` uniformes; suma de dos dados 2–12 como debe; la ruleta respeta los pesos de cada gajo (1:2:3:4) |

## 3.2 Sincronía entre salidas

Hay dos salidas en **dos Chrome distintos**, una con el reloj del sistema adelantado **10 minutos** (se sobrescribe `Date` en esa página). Las horas se miden con `performance.timeOrigin + performance.now()`, que no depende de `Date`.

| Medida | Resultado | Objetivo |
|---|---|---|
| Acción → primer cambio del DOM: diferencia entre las dos salidas (20 acciones) | p50 4,4 ms · p99 15,8 ms | ≤ 2 fotogramas |
| Giro de la ruleta: hora del servidor que cada salida «cree» estar pintando (se despeja de la curva del giro en cada fotograma) | A y B se diferencian en **0,7 ms** | ≤ 1 fotograma (20 ms) |
| Crono a los 3 s | Las dos marcan lo mismo | igual |
| El reloj adelantado 10 min | **Ningún efecto**: manda la hora del servidor | ningún efecto |

En esa medida las dos salidas pintan unos 88 ms «por detrás» de la hora real. **No es un retraso del programa:** el muestreo lee el ángulo del fotograma anterior, y con Chrome sin GPU aquí los fotogramas van a unos 12 por segundo. Lo que importa (la diferencia entre salidas) es de 0,7 ms.

## 3.3 Información oculta (cero tolerancia)

Se juega cada concurso (22 acciones con semilla, hasta resolver) y se intercepta **todo** el tráfico WebSocket de:
- la salida;
- el recinto;
- un pulsador de concursante;
- un móvil de votante.

En él se busca **cada solución como valor de su propio campo**: respuesta, frase, palabra, respuestas de la lista, valor, explicación, ejemplos, grupo…

El **oráculo es independiente del filtro**: otra copia del programa **sin filtro** juega la misma partida y una salida de verdad en Chrome dice cuándo cada texto se **ve** (elemento con tamaño, visible y con opacidad > 0, contando los padres). Una solución en el tráfico antes de verse, o que no se ve nunca, es un fallo.

**Resultado final: cero soluciones antes de tiempo en los 43 concursos.** Por el camino aparecieron cuatro casos reales, que he corregido en el filtro de la 3.16 porque eran parte de esa función. No cambia nada en pantalla: lo comprobé repitiendo la comparación de capturas con y sin filtro.
- **Rosco:** al terminar se mandaban todas las respuestas, también las de letras no jugadas, que no salen nunca en pantalla. Ahora solo va la de la última letra fallada, que es la única que se enseña.
- **Tablero:** las casillas usadas mandaban su respuesta aunque no se hubiera enseñado («Acierto» sin «Mostrar respuesta»). Ahora la respuesta solo va mientras la tarjeta la enseña.
- **Cadena:** al acabar se mandaban todas las respuestas. Ahora solo las acertadas y la de la pregunta actual una vez resuelta.
- **Contexto público:** lleva el **contenido de ejemplo** del concurso → **PL-022** (abierto; se prueba aparte).

## 3.4 Pulsadores

Con el servidor de verdad y 8 móviles (`pulsadores.test.js`):

| Caso | Resultado |
|---|---|
| 8 pulsan con 0, 5, 15, 30 y 100 ms de diferencia; los de los empates cercanos se mandan a propósito en orden inverso de llegada | ✓ Gana uno de los dos que pulsaron a la vez. El orden es el real y los milisegundos medidos coinciden con los reales (± 3 ms) |
| Pulsar antes de armar | ✓ No cuenta y no deja nada a medias |
| Reconexión a mitad de pregunta | ✓ Al volver, el móvil recibe que el pulsador está armado y su pulsación cuenta |
| 50 pulsaciones por segundo de un móvil (intentando además adelantarse 40 ms) | ✓ Aparece una sola vez y el servidor responde en < 100 ms. El adelanto de hasta 1,5 s sigue abierto (PL-005) |

## 3.5 Experiencia de juego (valoración como realizador)

Revisadas las capturas del Directo y de la salida de los 43 concursos a mitad de partida (se regeneran con `node tests/utilidades/capturas-concursos.js`, con el guion de la Fase 2).

**Valoración general:**
- **El estado se entiende en < 2 s en casi todos:** titular de neón, una sola zona de juego y marcador aparte.
- **El panel marca la siguiente acción lógica:** el botón principal va en dorado con su atajo («Acierto · Intro», «Revelar · Intro»…), lo que no toca está apagado y la respuesta sale en verde para el operador.
- **Puntos flojos generales:**
  - la salida de los concursos de foto, voz y audio queda muy vacía mientras no se resuelve;
  - los revelados de varios elementos (100 personas, lista) se encadenan rápido, pero con la CPU cargada tardan más de 1,3 s en completarse (en la Fase 5 se medirá con la CPU ralentizada).

| Concurso | ¿Se entiende en < 2 s? | ¿Siguiente acción clara? | Momentos muertos / suspense | Mejora concreta |
|---|---|---|---|---|
| paneles (Antes o después) | Sí | Sí (iluminar → revelar) | Bien dosificado | Contador «x de 9 colocados» en la salida |
| ruleta | Sí | Sí | Giro de 7 s: bien | — |
| preguntas | Sí | Sí, pero ver PL-017 | Bien | Pausa breve antes de pintar la correcta |
| letras | Sí | Sí | Bien | — |
| rosco | Sí | Sí | Bien | — |
| respuestas | Sí | Sí | Bien | — |
| tablero | Sí | Sí | Bien | — |
| masomenos | Sí | Sí | Bien | — |
| revelado | Sí | Sí | Sin imagen, «Sin imagen» en emisión (PL-025) | — |
| pistas | Sí | Sí | Bien | — |
| cifra | Sí | Sí | Bien | Animar la diferencia al revelar |
| vf | Sí | Sí | Bien | — |
| parejas | Sí | Sí | Bien | — |
| ordena | Sí | Sí | Bien | — |
| escalera | Sí | Sí | La votación del público tapa la zona de la pregunta (PL-024) | — |
| ahorcado | Sí | Sí | El dibujo del ahorcado empieza casi vacío | Más trazo desde el primer fallo |
| duelo | Sí | Sí | Bien | — |
| cadena | Sí | Sí | Bien | — |
| hueco | Sí | Sí | Bien | — |
| categorias | Sí | Sí | Bien | Mostrar las palabras ya dichas |
| intruso | Sí | Sí | Bien | — |
| lista | Sí | Sí | Numeración por columnas (1, 3, 5… / 2, 4, 6…): se lee raro | Numerar por filas |
| conexiones | Sí | Sí | Bien | — |
| apuesta | Sí | Sí | La pregunta sale muy tenue hasta que se fija la apuesta | Más contraste |
| mezcla | Sí | Sí | Sin fotos queda vacío | — |
| zoom, silueta, logo | Sí | Sí | Sin imagen: «?» neutro, bien | — |
| diferencias | Sí | Sí | Bien | — |
| mapa | Sí | Sí | Un marcador puede quedar en la esquina del mapa | Limitar al área |
| voz, intro, sonido | Sí | Sí; el panel avisa si falta el audio | Sin audio, la salida enseña la onda igual | Onda quieta si no hay audio (por comprobar en la Fase 7) |
| cajas | Sí | Sí | La oferta tapa dos cajas | Oferta en una banda propia |
| bomba | Sí | Sí | Bien | — |
| tresenraya | Sí | Sí | Bien | — |
| flota | Sí | Sí | La leyenda de barcos (▬▬) no dice qué es | Texto «Barcos: 3·2·2» |
| riesgo | Sí | Sí | «Pierde 0» al empezar es raro | Ocultar hasta el primer fallo |
| dados | Sí | Sí | Bien | — |
| encuesta | Sí | Sí | Bien | — |
| publico | Sí | Sí | Bien | — |
| mimica | Sí | Sí | Bien | — |
| rara | Sí | Sí, pero ver PL-018 | Bien | — |

---

## Hallazgos nuevos

### [PL-020] La ruleta no admite semilla: una partida no se puede repetir
- Área: concurso:ruleta
- Severidad: S4. No afecta a la emisión; afecta a la depuración y a la repetición de partidas.
- **Evidencia:** `server/modulos.js` (ruleta, `aplicar`, `girar`) usa `Math.random()` para el gajo y para el ángulo dentro del gajo. Prueba: `concursos.test.js` › «PL-020…» (todo).
- **Evidencia (código):** `server/modulos.js:95` y `:98`.
- **Arreglo propuesto:** usar `mulberry32` (ya importado en `modulos.js`) con una regla `semilla` opcional, como dados y bomba. Si falta, se queda el azar de siempre.
- Estado: abierto

### [PL-021] Un parámetro de segundos negativo deja el crono en negativo
- Área: concurso:escalera, mimica, rara / validación
- Severidad: S3. En emisión saldría un crono «−1».
- **Evidencia:** `concursos.test.js`: `escalera.segLlamada = −1`, `mimica.segundos = −1` y `rara.segundos = −1` → `crono {"total":-1,"restante":-1}`. Caso mínimo: `[{ m: 'mod', a: 'empezar' }]`. Las reglas numéricas no declaran mínimo ni máximo (`MODULOS[x].reglas`), así que el editor acepta cualquier número.
- **Arreglo propuesto:**
  - El mismo `enRango` de PL-008 en `crono reiniciar`, que también usan los concursos por el evento interno `_crono` (`server/modulos34.js:87`, `:602`).
  - Además, `min`/`max` en las reglas de segundos, que el editor ya respetaría con `<input min max>`.
- Estado: abierto

### [PL-022] El `completo` de las pantallas públicas lleva el contenido de ejemplo del concurso
- Área: seguridad / información oculta
- Severidad: S3. Si se emite el contenido de ejemplo tal cual (primeras pruebas, demostraciones), sus respuestas van en el tráfico de las salidas. Además, son KB de más en cada `completo`.
- **Evidencia:** `contexto()` en index.js añade `modulo: definiciones()[…]`, que incluye `ejemplo`. Ruta encontrada: `m.ctx.modulo.ejemplo.items[1].respuesta = "Balonmano"`. Prueba: `informacion-oculta.test.js` › «PL-022…» (todo). Ningún fichero de `web/salida*.js` ni `recinto.js` usa `ejemplo`.
- **Arreglo propuesto:** en `ctxPublico`, `modulo: Object.assign({}, ctx.modulo, { ejemplo: undefined })`.
- Estado: abierto

### [PL-023] El podio no sabe de empates
- Área: UI (salida)
- Severidad: S3. Dos jugadores con los mismos puntos salen en el escalón 1 y en el 2.
- **Evidencia:** `web/salida.js:1241–1245`: ordena con `b.puntos − a.puntos` y pinta la posición como `k + 1`. Con el mismo resultado, el orden lo decide el número de jugador.
- **Arreglo propuesto:** la posición es «1 + número de jugadores con más puntos» (dos primeros → dos «1»), con los dos a la misma altura. Si no se quiere enseñar un empate en el podio, avisar en el Directo para usar «Desempate» antes.
- Estado: abierto (propuesta visual: decide tú cuál de las dos)

### [PL-024] La votación del público tapa las opciones de la Escalera de premios
- Área: UI (salida) / concurso:escalera
- Severidad: S3
- **Evidencia:** captura de `escalera` tras el comodín «Público»: la tarjeta «Vota desde el móvil» con el QR (`web/salida.js:808`, `.vq`) se pinta encima de la zona de la pregunta, que sigue en juego.
- **Arreglo propuesto:** con la votación abierta en la Escalera, el QR va en la columna del marcador de premios o en una banda inferior.
- Estado: abierto

### [PL-025] Una imagen que falta enseña el texto «Sin imagen» en emisión
- Área: UI (salida) / resiliencia
- Severidad: S3
- **Evidencia:** `web/salida.js:544`: `'<div class="sin">Sin imagen</div>'` en «Foto que se revela». Zoom, silueta y logo, en cambio, enseñan un «?» neutro.
- **Arreglo propuesto:** el mismo «?» neutro en la salida y el aviso solo en el Directo (como ya hace con el audio). En la Fase 7 se probará también el caso de una imagen borrada del disco con el proyecto abierto.
- Estado: abierto

### [PL-026] La leyenda de barcos de «Hundir la flota» no dice qué es
- Área: UI (salida)
- Severidad: S4
- **Evidencia:** captura de `flota`: una fila de rectángulos sin texto.
- **Arreglo propuesto:** el texto «Barcos» delante, y tachar los hundidos (la salida ya sabe cuáles son: `web/salida34.js:266`).
- Estado: abierto
