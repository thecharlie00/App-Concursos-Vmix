# Testeo total de PlatóLive · Fase 4: diseñador de transiciones

Versión: **3.16.1**, con el filtro de la Fase 3 (en el repositorio). Fecha: 14-12-2026.

Pruebas nuevas:

| Fichero | Qué prueba |
|---|---|
| `tests/unit/transiciones-extremos.test.js` | 4.1 |
| `tests/e2e/compilador.test.js` | 4.1 |
| `tests/integracion/transiciones-precision.test.js` | 4.2 |
| `tests/modulos/planificador-carga.test.js` | 4.2 |
| `tests/e2e/transiciones-salida.test.js` | 4.2 |
| `tests/e2e/editor-transiciones.test.js` | 4.3 |
| `tests/e2e/vista-previa.test.js` | 4.3 |
| `tests/e2e/editor-rendimiento.test.js` | 4.3 |
| `tests/integracion/edicion-simultanea.test.js` | 4.3 |

Utilidad nueva: `tests/utilidades/entrada.js`. Hace de ratón y teclado de verdad por CDP (`Input.dispatch*`), con Mayús, Ctrl y Alt.

Las mediciones se guardan en `tests/rendimiento/resultados/transiciones-precision.json` y `editor.json`.

**Resumen:**
- El motor de transiciones es preciso:
  - los cortes de mezclador llegan a **2,9 ms (p99)** de su momento;
  - el compilador coincide con Chrome en **más de 44 000 comparaciones**;
  - la vista previa es igual que la salida.
- Los problemas están en tres sitios:
  - **el editor:** el teclado no puede elegir en las ventanas de opciones, un clic desplaza la línea de tiempo, el imán del cabezal frena los arrastres lentos y va lento con la vista previa en marcha;
  - **la edición entre dos personas:** se pierde trabajo sin aviso;
  - **dos casos límite del motor:** lanzar una transición encima de otra y nombres de propiedad heredados.

## 4.1 Modelo y compilador

| Comprobación | Resultado |
|---|---|
| 0 fotogramas clave | ✓ Válida, con aviso. Compila a nada; una definición vacía se normaliza a algo válido |
| **5000 fotogramas clave** | ✓ Validar tarda 0,9 ms, normalizar 11 ms y compilar < 300 ms. Normalizar deja 2000 (el límite) **sin avisar** → PL-028 |
| Fotogramas en el mismo instante | ✓ Se queda el primero, siempre el mismo (también tras cuantizar: 505 ms → 500 ms) |
| Tiempos fuera de rango (−1, D+1, NaN, ±∞, «12abc», `{}`, `[1,2]`) en fotogramas, cortes, sonidos y marcadores; duración > 30 s; fps 24; stinger sin punto de corte | ✓ Error en todos. `normalizar` los mete dentro sin lanzar |
| Propiedades fuera de la lista blanca (`width`, `left`, `transform`, `innerHTML`, `''`, `null`, 42), objetivos inexistentes, selector con HTML | ✓ Error |
| Propiedades con nombre heredado de `Object` (`__proto__`, `constructor`, `toString`…) | ✗ **Pasan la validación y hacen fallar el compilador** → PL-027 |
| 15 curvas mal escritas (bézier fuera de rango, `steps(0)`, `steps(1,jump-none)`, `url(x)`, `ease-in;color:red`, `var(--x)`, `linear(…)`…) y 11 válidas | ✓ |
| **Cuantización a 25, 30, 50 y 60 fps** (300 fotogramas al azar más duración, corte, cortes, sonidos y marcadores) | ✓ Todo a ≤ 0,5 ms de su fotograma; entre muestras del compilador, como mucho 1 fotograma + 1 ms |
| Migración de una 3.14 (sin `schema`, con `fadeMs`) | ✓ Sin pérdidas. Migrar dos veces no cambia nada, y es pura |
| **Fuzzing de `normalizar`**: 3000 definiciones basura por semilla (semillas 11, 12 y 13) | ✓ Nunca lanza, su salida es válida y compila, y es idempotente (`normalizar(normalizar(x)) = normalizar(x)`). Única excepción, a propósito: una pista de selector sin selector se guarda y el editor la marca como error mientras se escribe |
| Punto de corte de las plantillas de stinger | ✓ Las dos tapan el 100 % un fotograma antes, en el corte y uno después. El validador no lo comprueba en las transiciones propias → PL-029 |

**Compilador contra Chrome** (`compilador.test.js`):
- **Cómo se prueba:** 120 transiciones al azar por semilla, con las 9 propiedades, las 13 curvas y los 4 fps. Se ponen en un elemento con `element.animate()`, como hace la salida, y en 10 instantes **fuera de la rejilla** se compara `getComputedStyle` con un cálculo independiente:
  - opacidad, desenfoque y barrido: la curva de cada tramo;
  - `transform`: se compone a mano translate → rotate → scale con `DOMMatrix`.
- **Resultado:** 4 semillas, **44 210 comparaciones, 0 fuera de tolerancia**:
  - opacidad: ± 0,002;
  - desenfoque y barrido: ± 0,05;
  - transform: ± 0,02 px y ± 0,2 %.
- **El orden de composición importa y es el bueno:** con giro y traslación a la vez, el orden inverso daría 300 px de diferencia.

Tres cosas aprendidas por el camino. No son fallos.
- Con curvas de rebote, el valor se sale del rango (opacidad > 1, desenfoque < 0, barrido > 100 %), pero CSS lo recorta y lo que se ve es lo mismo.
- En las propiedades de `transform`, un tramo «a saltos» (`steps`) se convierte en una rampa de 1 fotograma, porque el compilador muestrea al fotograma. Está documentado en el código.
- La escala general multiplica a la horizontal y a la vertical **antes** de interpolar, como debe ser.

## 4.2 Precisión temporal

**Cortes de mezclador** (servidor de verdad y un vMix falso que tarda 30 ms en contestar; la latencia se mide antes de cada pasada):

| Caso | Cortes | p50 | p95 | p99 | Máx. | Perdidos o repetidos |
|---|---|---|---|---|---|---|
| Sin carga | 500 | 1,0 ms | 2,1 ms | **2,9 ms** | 4,9 ms | 0 |
| Con carga: 2 hilos al 100 % (las dos CPU), 20 pantallas y 10 acciones/s | 200 | 2,1 ms | 7,6 ms | 14,6 ms | 17,1 ms | 0 |

El objetivo era p99 ≤ 1 fotograma (20 ms a 50 fps): **se cumple también con carga**.

La mitad de los cortes compensan la latencia y la otra mitad no; los dos grupos aciertan igual. Uno de cada diez es el del punto de corte del stinger.

**Deriva del planificador con el bucle de eventos ocupado** (reloj real, trabajo síncrono de B ms cada 20 ms):

| Bloqueo | p50 | p99 | Máx. | Adelantadas | Media de las 10 últimas |
|---|---|---|---|---|---|
| 0 ms | −0,2 ms | 0,8 ms | 2,8 ms | 0 | −0,3 ms |
| 5 ms | 0 | 5,1 ms | 5,4 ms | 0 | 0,8 ms |
| 15 ms | 4,4 ms | 14,2 ms | 15,2 ms | 0 | 6,2 ms |
| 40 ms | 30,2 ms | 58,9 ms | 59 ms | 0 | 26,4 ms |

- **Nunca se adelanta** y **el retraso no se acumula**: cada tarea va a su hora absoluta.
- El retraso queda acotado por lo que dura el bloqueo, y por el doble cuando dos bloqueos van seguidos.
- En el servidor real, el trabajo síncrono más largo medido en la Fase 0 son 2–3 ms (el `completo` de 247 KB). Por eso con carga sale un p99 de 14,6 ms.

**En una salida de verdad** (Chrome, `transiciones-salida.test.js`):

| Caso | Resultado |
|---|---|
| La salida se conecta cuando la transición ya lleva 2 s | ✓ Entra en su punto: 18 ms de diferencia, dentro de un fotograma. La opacidad cuadra y al acabar se queda puesta («mantener») sin animaciones vivas |
| Cortar a mitad con `saltarAlFinal`, `revertir` y `congelar` | ✓ Los tres: tapa del todo; quita la capa; se queda en su fotograma (opacidad ≈ 0,35). Nada sigue animándose |
| **Lanzar otra transición encima de una activa** | ✗ Las tres políticas acaban igual: la capa de la primera desaparece de golpe → PL-030 |
| `kill -9` del servidor a mitad y vuelta en el mismo puerto | ✓ La salida se reconecta sola. Una sola capa (la vieja no se queda debajo), sigue en su punto (15 ms de diferencia), acaba bien y no hay errores en la consola |

## 4.3 Editor

**Con el ratón** (`editor-transiciones.test.js`): crear una transición, añadir una pista «Capa propia», añadir un fotograma con doble clic, arrastrarlo a 700 ms y añadir un corte de mezclador en el cabezal. ✓ Se guarda lo que se ve: 2 pistas, 5 fotogramas y el corte a 700 ms.

**Imán** (transición de 3 s; en esta pantalla, 0,235 px/ms, así que 8 px son unos 34 ms):

| Soltado en | Con | Queda en | Esperado |
|---|---|---|---|
| 2012 ms | — | 2000 | el marcador ✓ |
| 2012 ms | Mayús | 2020 | solo el fotograma ✓ |
| 1512 ms | — | 1500 | otro fotograma clave ✓ |
| 1253 ms | — / Mayús | 1260 | el fotograma ✓ |
| 1600 ms, **arrastre lento** (40 movimientos) | — | **1580** | 1600 ✗ → PL-033 |

**Selección y deshacer:**
- ✓ El recuadro selecciona los dos fotogramas de dentro.
- ✓ Ctrl+C y, con el cabezal en 2400 ms, Ctrl+V pega en 2400 y 2900 (mantiene la separación).
- ✓ Alt + arrastrar el último comprime el bloque a la mitad (2400 y 2640, a ± 1 fotograma por el redondeo a píxel).
- ✓ Supr borra los dos.
- ✓ **Deshacer cuatro veces devuelve cada estado anterior exacto, y rehacer cuatro veces los vuelve a poner.**

Una cosa rara, sin hallazgo: con Alt, arrastrar el **primero** de la selección no lo mueve a él, sino que estira el último.

**Solo con el teclado:**
- ✓ Se llega a «＋ Nueva» con 6 pulsaciones de Tab y se crea con Intro.
- ✓ Las flechas mueven el cabezal, M pone un marcador y K un fotograma clave.
- ✓ Con Tab se llega al valor del fotograma en el inspector; lo escrito se guarda (0,5).
- ✗ **Añadir una pista o una propiedad no se puede**: la ventana de opciones recibe el foco, pero ni Intro ni Espacio eligen (Escape sí la cierra) → PL-031.

**Vista previa contra la salida real** (`vista-previa.test.js`):
- **Cómo se prueba:** una transición con barrido, giro y zoom de la salida. La vista previa se maneja como lo hace el editor. La salida real la lanza el servidor y se congela en cada instante (su reloj y la línea de tiempo del documento). Se mide la fracción de píxeles distintos (más de 48 en algún canal).
- **Resultado en 10 instantes:**

| Instante | Píxeles distintos |
|---|---|
| 100 ms | 1,41 % |
| 322 ms | 1,43 % |
| 544 ms | 1,46 % |
| 767 ms | 0,79 % |
| 989 ms | 0 % |
| 1211 ms | 0 % |
| 1433 ms | 0 % |
| 1656 ms | 0,56 % |
| 1878 ms | 0,74 % |
| 2100 ms | 0,87 % |

- **Control** (vista previa a 500 ms contra salida a 800 ms): 92,27 %.
- **Lectura:** las diferencias son las luces del fondo (bombillas y ventanas, en otra fase de su animación); con la pantalla tapada, 0 %. **La vista previa enseña lo mismo que la salida.**

**Rendimiento con 50 pistas y 2000 fotogramas clave** (`editor-rendimiento.test.js`, Chrome **sin GPU**):

| Operación | fps efectivos | Peor fotograma | Tareas > 50 ms (peor) |
|---|---|---|---|
| Abrir el editor | — (143 ms, 4579 nodos en la línea) | — | — |
| Arrastrar un rombo | 6,7 | 500 ms | 35 (478 ms) |
| Arrastrar los 2000 a la vez | 12,1 | 533 ms | 28 (475 ms) |
| Scrubbing por la regla | 2,1 | 700 ms | 285 (549 ms) |
| Reproducir la vista previa | 3 | 567 ms | 4 (95 ms) |
| **Arrastrar un rombo con la vista previa vacía** | **56,7** | 83 ms | 5 (68 ms) |

**Atribución:** la línea de tiempo del editor va a 57 fps con 2000 fotogramas. Lo que la frena es **la vista previa**, la salida entera dentro de un iframe del mismo proceso.
- Con una transición vacía dentro sigue igual de lento.
- Con los efectos reducidos (clase `perf`) también.
- Solo se recupera dejando el iframe en blanco.

Aquí no hay GPU, así que la cifra absoluta exagera. La causa, en cambio, es real → PL-034. La medición de la salida sola con y sin GPU, y el reparto por fases, van en la Fase 5.

**Edición simultánea:**
- **Escenario:** dos personas abren la app; A añade un fotograma y B cambia el nombre de la misma transición.
- **Resultado:** las dos escrituras devuelven 200 y **el fotograma de A se pierde sin aviso**. Es PL-010, abierto desde la Fase 1; aquí se confirma con el editor.
- **Causa:** el bloqueo optimista que describe `actualizadoEn` en el esquema no está hecho en el servidor; `PUT /api/proyecto` reemplaza el proyecto entero.

---

## Hallazgos nuevos

### [PL-027] Una propiedad con nombre heredado de `Object` («constructor», «__proto__»…) pasa la validación y rompe el compilador
- Área: transiciones / validación
- Severidad: S3. Necesita un proyecto escrito a mano o importado; desde el editor no se puede crear. Pero si pasa:
  - la salida descarta la transición entera (lo atrapa su `try`);
  - **el servidor sigue mandando los cortes del mezclador**, así que en un stinger se vería el corte sin el gráfico que lo tapa.
- **Evidencia:** `PROPIEDADES[k.propiedad]` se comprueba con `[]` sobre un objeto normal: `PROPIEDADES['constructor']` es `Object`, que cuenta como verdadero. `compilar` hace `(porProp[prop] = porProp[prop] || []).push(k)` y `porProp.constructor.push` no existe. Prueba: `transiciones-extremos.test.js` › «PL-027…» (todo).
- **Arreglo propuesto:** `Object.hasOwn(PROPIEDADES, p)` (y lo mismo con `OBJETIVOS` y `CSS_DE`), y `porProp = Object.create(null)` en `compilar`. Son tres líneas en `transicion-esquema.js`.
- Estado: abierto

### [PL-028] Pasar de los límites (2000 fotogramas, 50 pistas, 120 eventos) no da ni error ni aviso, y al guardar se pierde lo que sobra
- Área: transiciones / validación
- Severidad: S4. El editor no deja llegar ahí con el ratón, pero sí pegando muchas veces o importando.
- **Evidencia:** `validarTransicion` no mira `LIMITES`; `normalizar` hace `.slice(0, LIMITES.keyframes)`. Con 2500 fotogramas: válida, sin avisos, y se guardan 2000.
- **Arreglo propuesto:** un aviso en `validarTransicion` («se guardarán 2000 de 2500 fotogramas») y que pegar no deje pasar del límite.
- Estado: abierto

### [PL-029] Un stinger cuyo punto de corte no está tapado no da ni aviso
- Área: transiciones / validación
- Severidad: S3. El corte se vería en emisión.
- **Evidencia:** stinger con una capa que tapa el 20 % a 100 ms y el corte a 100 ms: el validador solo avisa si un corte está *fuera* del punto de corte, no si en el punto de corte la pantalla no está tapada.
- **Arreglo propuesto:** comprobar en el validador que, en `puntoDeCorteMs` (± 1 fotograma), alguna pista «capa» tiene barrido 100 y opacidad 1, y si no, avisar. Las cinco plantillas ya cumplen.
- Estado: abierto

### [PL-030] Lanzar una transición encima de otra no respeta el `alAbortar` de la primera
- Área: transiciones / salida
- Severidad: S3. Ejemplo: tras un «Fundido a negro (salida)» («se queda como acaba»), lanzar otra transición devuelve la imagen de golpe.
- **Evidencia:** en el servidor, `lanzar` cancela la activa y la sustituye en la misma acción. La salida ve otra `n` y llama a `TR.reproducir`, que empieza con `limpiarTodo()`, así que **la primera nunca pasa por `abortar()`**. Medido con las tres políticas: la capa desaparece. Prueba: `transiciones-salida.test.js` › «PL-030…» (todo).
- **Arreglo propuesto:** que el estado lleve también la transición cortada (`anterior: { id, alAbortar, cancelada }`). La salida la aplica con su política y mantiene sus capas mientras la nueva no las sustituya. Otra opción: si la nueva anima otros elementos, aplicar `abortar(anterior)` antes de `reproducir(nueva)`.
- Estado: abierto

### PL-010 (abierto desde la Fase 1), confirmado en el editor: dos personas editando a la vez, la segunda escritura pisa a la primera sin aviso
- Es el mismo hallazgo que PL-010 («Guardar el proyecto: gana el último, sin aviso»). No abro uno nuevo: añado la prueba y la evidencia del editor de transiciones.
- Severidad: S3, como se decidió en la Fase 1. **Propongo subirlo a S2:** no hace falta el multioperador, basta con la app abierta en dos pestañas o en dos ordenadores para perder trabajo sin enterarse.
- **Evidencia:** `PUT /api/proyecto` guarda el proyecto entero que manda cada app, sin mirar versión. `actualizadoEn` se calcula, pero el servidor no lo compara. El otro editor no recarga su copia (`refrescarTodo` manda el `completo` del directo, no el proyecto). Prueba: `tests/integracion/edicion-simultanea.test.js`: A añade un fotograma y B renombra la misma transición; las dos reciben 200 y el fotograma de A desaparece.
- **Arreglo propuesto:**
  - El servidor guarda `version` (contador) del proyecto. El PUT manda la versión de la que parte; si no coincide, responde 409 con la versión actual.
  - La app avisa («Otra persona ha cambiado el proyecto») y ofrece recargar o guardar una copia, sin perder lo suyo.
  - A medio plazo: guardar por partes (una transición, una plantilla) con su `actualizadoEn`.
  - Cambia el comportamiento de guardado, así que antes de hacerlo necesito tu visto bueno.
- Estado: abierto

### [PL-031] En las ventanas de opciones no se puede elegir con el teclado
- Área: UI / accesibilidad (editor y app)
- Severidad: S3. Solo con el teclado no se puede añadir una pista, una propiedad ni empezar desde una plantilla.
- **Evidencia:** `elegirOpcion` (`web/app.js`) pinta `<div class="it" tabindex="0">` con `onclick`. El foco llega, pero ni Intro ni Espacio eligen; Escape sí cierra. Prueba: `editor-transiciones.test.js` › «PL-031…» (todo).
- **Arreglo propuesto:** `<button>` en vez de `div`, o `onkeydown` con Intro/Espacio que llame a `click()`. Además, foco en la primera opción al abrir y flechas arriba/abajo.
- Estado: abierto

### [PL-032] Un clic en la línea de tiempo la desplaza 71 px bajo el ratón
- Área: UI (editor)
- Severidad: S3. Un doble clic justo después de un clic cae en otra fila: en la prueba creaba un corte de mezclador en vez de un fotograma clave.
- **Evidencia:** a 1440×900 la línea de tiempo queda **por debajo del pliegue**: empieza a 860 px y hay que bajar. Un clic en vacío cambia el inspector de al lado (`pintaProp`, de «Pista» a «Transición»); su altura cambia, el contenedor recoloca el desplazamiento y la línea sube 71 px. Prueba: «PL-032…» (todo).
- **Arreglo propuesto:**
  - Inspector con altura fija y su propio desplazamiento.
  - Mejor aún, el inspector a la derecha de la línea de tiempo en lugar de encima, para que todo quepa en 900 px. Se verá en la Fase 6.
- Estado: abierto

### [PL-033] Al arrastrar despacio, el cabezal que sigue al rombo lo atrae y lo deja un poco antes de donde se suelta
- Área: UI (editor)
- Severidad: S3. Los arrastres lentos y precisos (lo normal al ajustar) quedan hasta 8 px por detrás del ratón: 1580 ms en vez de 1600.
- **Evidencia:** durante el arrastre, `S.ms = ancla.tiempoMs` mueve el cabezal con el rombo, y el imán (`iman`) usa `S.ms` como candidato. En cada movimiento el rombo se pega a donde estaba en el movimiento anterior si está a menos de 8 px. Con 4 movimientos rápidos llega bien; con 40 lentos, no.
- **Arreglo propuesto:** durante el arrastre, quitar el cabezal de los candidatos (o no moverlo hasta soltar).
- Estado: abierto

### [PL-034] El editor va a tirones con la vista previa en marcha (2–12 fps al arrastrar o mover el cabezal)
- Área: rendimiento (editor)
- Severidad: S3. Medido sin GPU (en un PC con tarjeta gráfica irá mejor), pero la causa es real: la vista previa es la salida entera dentro de un iframe del mismo proceso.
- **Evidencia:** ver la tabla de 4.3: arrastrar un rombo va a 6,7 fps con la vista previa y a 56,7 fps con el iframe vacío. El scrubbing además recrea 100 animaciones por paso (`verEn` → `montar`), así que en cada movimiento hay 285 tareas de más de 50 ms.
- **Arreglo propuesto, por orden de impacto:**
  - parar las animaciones continuas del fondo en la vista previa mientras se arrastra (pausar `document.getAnimations()` de lo que no sea transición);
  - en el scrubbing, mover `currentTime` de las animaciones ya montadas en vez de desmontar y montar;
  - si no basta, que la vista previa vaya en su propio proceso (otro origen o `iframe` con `credentialless`).
- **Medida antes y después:** `tests/e2e/editor-rendimiento.test.js`.
- Estado: abierto

## Resumen de hallazgos abiertos tras la Fase 4

Las Fases 0–4 llevan dos S1, los dos arreglados en la 3.16.1 (PL-007 y PL-016).

| Severidad | Abiertos |
|---|---|
| S2 | PL-001, PL-002, PL-004, PL-005, PL-008, PL-017, PL-018 |
| S3 | PL-009, PL-010 (propuesto S2), PL-011 (dudoso), PL-012, PL-019, PL-021, PL-022, PL-023, PL-024, PL-025, **PL-027, PL-029, PL-030, PL-031, PL-032, PL-033, PL-034** |
| S4 | PL-006, PL-013, PL-014, PL-015 (no se arregla), PL-020, PL-026, **PL-028** |
