# Testeo total de PlatóLive · Fase 5: rendimiento

Versión: **3.16.1** con los cambios de las Fases 3–4 (solo pruebas y filtro). Fecha: 14-12-2026.

**Máquina:** 2 CPU Xeon a 2,3 GHz, 7,8 GB, Linux y Chrome headless **sin GPU**. Los clientes de prueba, el servidor y Chrome comparten esas dos CPU. Todo lo que dependa de pintar (fps, tareas largas de la salida) va marcado como **«por confirmar en el PC de realización»**: aquí Chrome pinta por software.

**Scripts nuevos** (en `tests/rendimiento/`):

| Script | Qué mide |
|---|---|
| `carga.js` | Clientes en hilos hasta encontrar el punto de ruptura |
| `soak.js` | Resistencia con el reloj real y fotos de memoria; es el `--soak` del lanzador |
| `render.js` | Firmas de DOM con `MutationObserver` y trazas de Chrome de los momentos caros, sin y con CPU ×4 |

Utilidad: `arrancar({ argsNode })` en `tests/utilidades/servidor.js`, para arrancar el servidor con `--inspect` y `--expose-gc`.

Resultados en `tests/rendimiento/resultados/`:
- `carga-*.md`
- `soak-2026-12-14-17-40-45min.md`
- `render-2026-12-14-17-22.md` (trazas)
- `render-2026-12-14-17-30.md` (firmas)

**Resumen:**
- **El servidor va sobrado:**
  - latencias de 1–3 ms;
  - sin ruptura hasta 800 clientes a 10 acciones/s;
  - CPU en reposo del 0,2 %;
  - memoria acotada.
- **El cuello de botella es pintar la salida:** cada fotograma de un revelado cuesta 50–150 ms de estilos y pintado en esta máquina. Es PL-011, que ya estaba abierto; aquí se amplía con la causa.
- **La prueba de resistencia no encuentra fugas:** nodos, listeners, animaciones, temporizadores y audio se quedan planos.
- **La de 4 horas está lista** (`node tests/ejecutar.js --soak`), pero aquí solo he podido correr 45 minutos.

## 5.1 Presupuestos

| Métrica | Objetivo | Medido | ¿Cumple? |
|---|---|---|---|
| FPS de la salida en animaciones | ≥ 59, 0 perdidos | 30 fps en revelados (28 con CPU ×4) | ✗ **por confirmar con GPU** (PL-011) |
| Tareas > 50 ms en la salida en el directo | 0 | Revelados sueltos: 0 por la API Long Tasks, pero 2–10 fotogramas de 58–116 ms en las trazas. Soak (20 clientes, todo en 2 CPU): 1974 en 45 min, la peor de 480 ms | ✗ **por confirmar con GPU** (PL-011) |
| Acción del operador → píxel (LAN) | p50 < 30, p99 < 50 ms | Acción → DOM: p50 2,3 / p99 8,5 ms; con CPU ×4: 6,6 / 21,1 ms. Más un fotograma hasta el píxel | ✓ (el fotograma depende de PL-011) |
| `completo` comprimido | < 200 KB | 8 KB (247 KB sin comprimir, episodio de 100 filas) | ✓ |
| Arranque con proyecto grande | < 1,5 s | 90–115 ms (50 concursos, 5000 preguntas, 200 transiciones) | ✓ |
| Carga inicial de la salida | < 1 s | 238 ms sin caché, 105–134 ms con caché | ✓ |
| Memoria de la salida tras 4 h | < 10 % frente al minuto 5 | 45 min: **+17,5 %** frente al minuto 5 (2,17 → 2,55 MB), pero +4,9 % desde el minuto 10, con el DOM plano | ⚠ **por confirmar con la de 4 h** |
| Memoria del servidor tras 4 h con 20 clientes | estable | 45 min: 10,2 → 11,6 MB. Explicación probable: el registro, que tiene tope de 5000 eventos | ✓ probable, a confirmar con la de 4 h |
| CPU del servidor en reposo con 20 clientes | < 2 % | 0,2 % | ✓ |

**Por qué las tareas largas salen distintas según cómo se midan:**
- La línea de base (Fase 0) usaba la API Long Tasks de la página: 30 acciones de un concurso y 0 tareas largas.
- En las trazas, un fotograma de pintado de 58–116 ms sale como tarea (`RunTask` → `BeginMainFrame`).
- En la prueba de resistencia (con 20 clientes y todo en 2 CPU) la API sí cuenta 1974.

Las tres medidas son ciertas. La diferencia es cuánta CPU queda libre para Chrome.

## 5.2 Pruebas

### Carga y punto de ruptura (`carga.js`)

Clientes de salida en 8 hilos y un operador mandando acciones; se mide de la acción a la llegada del `estado` a cada cliente.

| Clientes | Ritmo | p50 | p95 | p99 | Máx | Perdidos | CPU servidor | Salida |
|---|---|---|---|---|---|---|---|---|
| 1 | 10/s | 1,4 | 2,2 | 4,5 | 5,7 ms | 0 | 1,6 % | 0,01 MB/s |
| 10 | 10/s | 1,7 | 2,9 | 5,8 | 7,4 ms | 0 | 1,7 % | 0,11 MB/s |
| 50 | 10/s | 2,6 | 4,8 | 7,4 | 10,4 ms | 0 | 2,2 % | 0,57 MB/s |
| 100 | 10/s | 3,1 | 6,0 | 7,6 | 15,2 ms | 0 | 2,2 % | 1,15 MB/s |
| 200 | 10/s | 4,2 | 9,0 | 13,2 | 20,5 ms | 0 | 3,0 % | 2,3 MB/s |
| 400 | 10/s | 6,1 | 15,4 | 21,2 | 32,6 ms | 0 | 5,0 % | 4,6 MB/s |
| 800 | 10/s | 9,4 | 21,3 | 26,0 | 44,9 ms | 0 | 8,6 % | 9,2 MB/s |
| **1600** | 10/s | 16,3 | 43,7 | **75,6** | 112,7 ms | 0 | 16,1 % | 18,3 MB/s |
| 3200 | 10/s | 33,7 | 304 | 389 | 462 ms | 0 | 31,8 % | 36,7 MB/s |
| 400 | 50/s | 4,6 | 20,5 | 44,1 | 93,3 ms | 0 | 20,1 % | 21,7 MB/s |
| **800** | 50/s | 8,9 | 132 | **186** | 204 ms | 0 | 36,7 % | 43 MB/s |
| 1600 | 50/s | 1272 | 1961 | 2015 | 2141 ms | **21 249** | 48,7 % | 80 MB/s |

- **Punto de ruptura** (p99 > 50 ms):
  - **1600 clientes** a 10 acciones/s;
  - **800 clientes** a 50 acciones/s.
- **Pérdidas:** el primer estado perdido aparece con 1600 clientes a 50/s.
- **Reserva:** un programa real tiene entre 5 y 50 pantallas, así que hay más de 30 veces de margen. Además, los clientes de prueba se comen parte de esas dos CPU, así que el servidor solo daría más.
- Ninguna conexión rechazada en ningún caso.

### Resistencia (`soak.js`)

**Cómo es la prueba:** partida automática con el reloj real que recorre los 43 concursos con sus guiones. Cada 4 concursos lanza una transición de escena; además, puntos y marcador. Hay 20 clientes: una salida de verdad en Chrome **con sonido** y 19 WebSocket.

**Qué se fotografía:**
- **Servidor:** con `--inspect`, `gc()` y `v8.writeHeapSnapshot` resumido por constructor.
- **Salida:** CDP `HeapProfiler` (montón y nodos separados), `Performance.getMetrics`, animaciones WAAPI vivas, temporizadores vivos (envoltorio de `setTimeout`/`setInterval`), fuentes de audio creadas y sin terminar (envoltorio de `createBufferSource`/`createOscillator`) y la API Long Tasks.

**Aquí: 45 minutos, una foto cada 5, 3202 acciones.**

| Min | Servidor: montón / RSS | Asas | Salida: montón | Nodos DOM | Listeners | Animaciones | Temporizadores | Audio vivas / creadas | Nodos separados | Tareas largas |
|---|---|---|---|---|---|---|---|---|---|---|
| 5 | 10,2 / 65 MB | 24 | 2,17 MB | 2304 | 9 | 138 | 5 | 1 / 2184 | 482 | 410 |
| 10 | 11,1 / 130 MB | 25 | 2,43 MB | 2937 | 9 | 110 | 3 | 1 / 3638 | 656 | 368 |
| 20 | 11,4 / 132 MB | 24 | 2,44 MB | 2922 | 9 | 110 | 3 | 1 / 4363 | 655 | 113 |
| 30 | 11,5 / 134 MB | 24 | 2,52 MB | 2920 | 9 | 110 | 3 | 1 / 5281 | 638 | 178 |
| 45 | 11,6 / 136 MB | 25 | 2,55 MB | 2920 | 9 | 110 | 3 | 1 / 6313 | 663 | 186 |

(La tabla completa está en el `.md` del resultado.)

**Lectura:**
- **No hay nada vivo que crezca sin parar:**
  - Nodos DOM, listeners, temporizadores, animaciones y nodos separados están planos desde el minuto 10.
  - Las animaciones son 110 del fondo, más 28 cuando hay un efecto en marcha.
  - En audio, de **6313 fuentes creadas solo queda viva 1** (la música de fondo): no se acumulan `AudioBufferSourceNode`.
  - Los 650 nodos separados no crecen; son una cantidad fija, no una fuga.
- **Salida:**
  - El +17,5 % frente al minuto 5 se debe sobre todo al calentamiento: a los 5 minutos solo se habían visto 12 concursos.
  - Desde el minuto 10 crece +0,12 MB en 35 minutos (unos 0,2 MB/h), y lo que más sube son estructuras de estilos de Blink, no objetos JS de la app.
  - Con 45 minutos **no se puede decir si se estabiliza**. Hay que correr la de 4 h en el PC de realización.
- **Servidor:**
  - El montón sube 1,5 MB en 45 minutos, y casi todo son `Object` (+1564).
  - Encaja con el **registro del directo**, que guarda un evento por cada cosa que pasa, con **tope de 5000** (`server/index.js`, `registrar`). Al ritmo de la prueba, el tope se alcanza hacia la hora 2,5 y a partir de ahí debería quedarse plano.
  - El salto del RSS de 65 a 130 MB es del primer heap snapshot (V8 reserva memoria para escribirlo), no de la app.

**Para correr la de 4 h:** `node tests/ejecutar.js --soak` (o `node tests/rendimiento/soak.js`). Saca una foto cada 30 minutos, deja el informe y termina con código 1 si algún presupuesto falla.

### Render (`render.js`)

**Firmas de DOM**: mutaciones por acción en los 43 concursos, con su guion de 12 pasos. El confeti se cuenta aparte.
- **Ninguna acción reconstruye una vista.** El máximo sin confeti es de 23 nodos añadidos. Los picos de 150–170 nodos eran el confeti (150 `<i>` por celebración; 5400 en total en la pasada).
- **+1 punto, con la salida en reposo:** 12–81 mutaciones, de las cuales 6–23 son nodos añadidos (la animación de la cifra del marcador). Fuera del marcador solo cambian el arco del crono y la marquesina.
- Hay vistas que **reasignan `className` a todas sus casillas** en cada `estado`, aunque no cambien:
  - Hundir la flota: 81 mutaciones por un punto;
  - también rosco, más o menos, pistas y verdadero o falso.

  Cuesta poco, pero hace trabajo de estilos de balde → PL-037.

**Trazas** de los momentos caros (Chrome Tracing, 1920×1080). Paneles, tablero y revelado no cuentan: el script mandó sus acciones sin la casilla y no pasó nada.

| Momento | Layouts forzados | Repintados de toda la pantalla | Animaciones no aceleradas | Fotogramas > 50 ms ×1 | ×4 |
|---|---|---|---|---|---|
| Preguntas: pregunta, opciones y revelar | 1 (`salida.js:340`) | 19 | `border-*-color` (las opciones) | 10 (116 ms) | 16 (648 ms) |
| Ruleta: giro | 4 (`reflow`, `apply`) | 50 | 1 (filtro) | 2 (58 ms) | 30 (447 ms) |
| Rosco: empezar, acierto y fallo | **11 (19,8 ms; 159 ms con ×4)**: `pintar` del crono ×6 | 57 | **`box-shadow` ×4** | 2 (61 ms) | 19 (756 ms) |
| Respuestas: revelar todas | 0 | 1 | — | 0 | 5 (295 ms) |
| Podio | 0 | 2 | 1 | 7 (72 ms) | 22 (541 ms) |
| Transición (barrido y desenfoque) | 0 | 4 | 2 (el desenfoque) | 2 (79 ms) | 6 (133 ms) |

**De qué están hechos los fotogramas largos.** Desglose de los de un revelado de preguntas:
- **Recalcular estilos:** 15–66 ms para solo **140–274 elementos**, unos 0,15 ms por elemento. Es mucho por elemento; apunta a selectores y variables CSS caras (`color-mix`, `--neon`…) en esta CPU.
- **Pintar:** 18–51 ms.
- **Pasar la capa al compositor:** 17–25 ms.

**No hay decodificación de imágenes en el hilo principal** en ningún momento.

**CPU ×4** (PC de realización compartiendo CPU con vMix):
- Acción → DOM sigue en p99 21 ms.
- Los fotogramas de revelado pasan de 300 ms (el peor, 756 ms en el rosco). Si el PC de realización confirma PL-011, este es el escenario que más se notaría en pantalla.

### Hardware modesto y vMix real

- **CPU ×4:** incluido arriba (línea de base y trazas).
- **vMix real:** no se puede aquí. Queda en la lista previa a emisión:
  1. Salida en un Browser Input de vMix a 1920×1080 durante 30 minutos, mirando el consumo de CPU y GPU de vMix.
  2. Comprobar que no hay parpadeos en los bordes ni fondo no transparente en la salida `/salida/capa` (la de superponer) o con el fondo «transparente» del tema.
  3. Correr `node tests/rendimiento/diagnostico-fps.js` en ese PC: si en reposo da < 59 fps, PL-011 pasa a S2.

---

## Hallazgos

### PL-011 (abierto desde la Fase 1), ampliado: la salida no llega a 59 fps y tiene fotogramas de más de 50 ms en esta máquina
- **Evidencia nueva:**
  - Soak de 45 min: 1974 tareas largas, la peor de 480 ms.
  - Trazas: fotogramas de revelado de 50–150 ms, y hasta 756 ms con CPU ×4.
  - Se va en **recalcular estilos a unos 0,15 ms por elemento** y en pintar.
  - En reposo no hay repintados (0 eventos `Paint` en 2 s): el coste está en los cambios.
- **Severidad:** sigue en S3 (dudoso) hasta medirlo con GPU.
- **Propuesta, por orden:**
  1. Medir en el PC de realización (`diagnostico-fps.js` y la de 4 h).
  2. Si se confirma: aislar los elementos de cada concurso con `contain: layout style paint` y `content-visibility`. Así un cambio no hace recalcular el mundo.
  3. Simplificar las variables CSS calculadas (`color-mix` en sombras animadas) y mover a `will-change: transform, opacity` lo que se mueve en los revelados.
- Estado: abierto, por confirmar

### [PL-035] Animaciones que no puede acelerar la tarjeta: sombras, colores de borde y posición de fondo
- Área: rendimiento (salida)
- Severidad: S4. Con GPU se nota poco, pero cada fotograma de esas animaciones se repinta en el hilo principal.
- **Evidencia:** la traza del rosco marca `box-shadow` como no acelerable ×4. Son las `@keyframes` `glow`, `pulso`, `duAl` y `cuAct` de `salida.css`, que animan `box-shadow`. En las opciones de preguntas, `border-*-color`. En la marquesina y los letreros, `glint` y `chase` animan `background-position`.
- **Arreglo propuesto:** la sombra, en un `::after` con la sombra fija y animar su `opacity`; el brillo de la marquesina, con un degradado que se desplaza con `transform`. Se ve igual.
- **Medida antes y después:** `node tests/rendimiento/render.js --solo=rosco,preguntas`.
- Estado: abierto (propuesta)

### [PL-036] El crono lee el ancho justo después de reescribirse: un layout forzado por segundo
- Área: rendimiento (salida)
- Severidad: S4
- **Evidencia:** `web/salida.js:717`, en `pintar` del crono: `dig.innerHTML = …` y en la misma línea `cronoEl.offsetWidth`. Cada vez que cambia el número, el navegador calcula el layout a la fuerza. En la traza del rosco son 6 de 11 layouts forzados (19,8 ms; 159 ms con CPU ×4).
- **Arreglo propuesto:** guardar el ancho al construir el crono (`construirCrono`, donde se fija en 130 o 170 px) y usar esa cifra.
- Estado: abierto (propuesta)

### [PL-037] Algunas vistas reasignan las clases de todas sus casillas en cada cambio, aunque no cambien
- Área: rendimiento (salida)
- Severidad: S4
- **Evidencia:** `web/salida34.js:267` (flota): `d.className = …` para las 100 casillas en cada `estado`. Un +1 punto produce 81 mutaciones del DOM (lo normal en el resto es 12–40). El mismo patrón aparece en rosco, más o menos, pistas y verdadero o falso (`render-2026-12-14-17-30.md`).
- **Arreglo propuesto:** comparar antes de asignar (`if (d.className !== n) d.className = n`), o usar la firma por casilla como en el resto.
- Estado: abierto (propuesta)

## Resumen de hallazgos abiertos tras la Fase 5

| Severidad | Abiertos |
|---|---|
| S2 | PL-001, PL-002, PL-004, PL-005, PL-008, PL-017, PL-018 |
| S3 | PL-009, PL-010 (propuesto S2), PL-011 (dudoso; ampliado), PL-012, PL-019, PL-021, PL-022, PL-023, PL-024, PL-025, PL-027, PL-029, PL-030, PL-031, PL-032, PL-033, PL-034 |
| S4 | PL-006, PL-013, PL-014, PL-015 (no se arregla), PL-020, PL-026, PL-028, **PL-035, PL-036, PL-037** |
