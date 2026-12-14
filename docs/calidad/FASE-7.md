# Testeo total de PlatóLive · Fase 7: caos y resiliencia

Versión: **3.16.1**, con los cambios de las Fases 3–6 (pruebas y filtro). Fecha: 14-12-2026.

**Pruebas nuevas:**

| Fichero | Qué cubre |
|---|---|
| `tests/caos/servidor.test.js` | `kill -9` en una ronda y al escribir el proyecto; proyecto corrupto, vacío o futuro; disco lleno; WebSocket malformados, gigantes y en avalancha; dos operadores a la vez |
| `tests/caos/salida.test.js` | Reinicio con 6 pantallas; corte de red de 2 s, 30 s y 5 min (este con `PLATOLIVE_CAOS_LARGO=1`); reloj retrasado; vMix y OBS caídos; imagen borrada; audio bloqueado; escena «Vacía» |

**Utilidades:**
- `obs-falso.js` tiene un modo `rechazar` (OBS «cerrado»), para medir la espera entre reintentos.
- El proxy TCP que se «desenchufa» está dentro de `salida.test.js`.

**La regla del prompt:** la salida nunca enseña una pantalla en blanco, un error ni un estado intermedio incoherente. **Se incumple en tres casos:**
- con un corte de red, la salida enseña «Sin conexión con el programa» (PL-055);
- una imagen borrada del disco sale como imagen rota (PL-054);
- un `proyecto.json` dañado hace que se abra otro proyecto en silencio (PL-051).

Todo lo demás aguanta: vMix y OBS caídos no bloquean nada, los reinicios y los cortes se recuperan solos, el disco lleno no estropea nada y los mensajes basura no afectan a nadie.

## Resultados, caso por caso

| Fallo inyectado | Esperado | Medido | ¿Cumple? |
|---|---|---|---|
| `kill -9` a mitad de una ronda (paneles, 8 acciones y +7 puntos) | Estado exacto al volver | 1 s después de la última acción: **igual**. Justo después: **distinto**, se pierde la última acción | ⚠ PL-050 |
| `kill -9` a mitad de una transición | Retoma y no deja nada a medias | Fase 4: una sola capa, retoma en su punto y acaba bien | ✓ |
| `kill -9` escribiendo `proyecto.json` (1,3 MB, 12 veces, a 5–45 ms del envío) | Proyecto no corrupto | **0 corruptos**: 6 veces queda la versión anterior entera y 6 la nueva entera (escritura atómica `.tmp` + `fsync` + `rename`) | ✓ |
| Reinicio del servidor con pantallas conectadas (salida, capa, recinto, presentador, Directo y pulsador en Chrome) | Se reconectan solas y reciben `completo` | Las 6, en unos 1,1 s, con el dato cambiado tras el reinicio | ✓ (6 pantallas reales; con 20 clientes de prueba, en la Fase 5) |
| Corte de red de la salida, 2 s | Último fotograma y al día al volver | La imagen se queda (0,4 % de cambio: las luces). Al día en 0,65 s. **Pero enseña «Sin conexión con el programa»** | ⚠ PL-055 |
| Corte de red, 30 s | Igual | Igual: al día en 2,0 s, con el mismo aviso en pantalla | ⚠ PL-055 |
| Corte de red, 5 min (`PLATOLIVE_CAOS_LARGO=1`) | Igual | La imagen se queda y se pone al día en **4,2 s** al volver: los reintentos de la salida crecen hasta 4 s. Con el mismo aviso en pantalla | ⚠ PL-055 |
| Reloj de la salida retrasado 10 min (y adelantado, Fase 3) | Ningún efecto | El crono marca lo mismo en las dos salidas | ✓ |
| vMix apagado (puerto cerrado) durante una transición con 3 cortes | Sigue, avisa y nada se bloquea | Acción más lenta: 2 ms. Transición terminada. 3 avisos al Directo («vMix: connect ECONNREFUSED 127.0.0.1:45277 (la transición sigue)») | ✓ (mensaje técnico: PL-058) |
| vMix lento (2 s) | Igual | 1,5 ms; los cortes agotan su tiempo a los 500 ms y se avisa («vMix no responde (tiempo agotado)») | ✓ |
| vMix con error 500 | Igual | 1,9 ms; avisa («vMix respondió 500 a Fade») | ✓ |
| OBS se cae a mitad de una transición | Sigue y reconecta con espera creciente | Acción más lenta: 3 ms. Transición terminada. **Reintentos a 1, 2, 4 y 8 s** (hasta 30 s); reconecta solo cuando OBS vuelve | ✓ |
| Disco lleno al guardar (tmpfs de 4 MB) | Error claro, memoria y último proyecto válido intactos | HTTP 500 y en la app «No se pudo guardar: ENOSPC: no space left on device, write». `proyecto.json` intacto, sin `.tmp` suelto. El directo sigue. Al liberar espacio, guarda | ✓ (pero ver PL-057) |
| `proyecto.json` corrupto o vacío | Mensaje claro, restaurar copia, no arrancar con basura | **Abre otro proyecto («Proyecto de ejemplo», que crea si hace falta) sin decir nada.** El proyecto dañado desaparece de la lista aunque tiene su copia en `copias/` | ✗ PL-051 |
| `proyecto.json` de una versión futura (`version: 99`) | No arrancar con basura | Lo abre como si nada. Al guardar conserva los campos desconocidos, **pero las transiciones futuras se reescriben al formato actual** | ✗ PL-052 |
| Complementos (*plugins*) que fallan, se cuelgan o comen 2 GB | Aislados | **No aplica:** PlatóLive no tiene complementos | — |
| WebSocket malformados (texto, `[]`, `null`, `__proto__`, `constructor`, tipos raros) | Rechazados sin afectar a otros | El servidor sigue y la conexión sigue abierta | ✓ |
| Mensaje de 30 MB | Rechazado o limitado | Se acepta (PL-002, abierto). A los demás no les afecta: p99 de 2,3 ms | ⚠ PL-002 |
| 1900 mensajes por segundo desde un móvil durante 3 s | Limitado sin afectar a otros | Sin límite, pero a los demás no les afecta: p99 de 1,8 ms (sin avalancha, 5,5 ms) | ✓ (sin límite: PL-002) |
| Dos operadores, acciones contradictorias en el mismo milisegundo (24 parejas: revelar/reiniciar, opciones/anterior, +50/poner a 0, elegir/revelar) | Estado coherente; se aplica una y la otra se rechaza o se avisa | **24 de 24 coherentes**: siempre igual que aplicar una y luego la otra. Pero no se avisa a nadie | ⚠ PL-053 |
| Imagen borrada del disco con el proyecto abierto | Marcador neutro en la salida y aviso en el panel | **Imagen rota** en la salida y ningún aviso en el panel | ✗ PL-054 |
| `AudioContext` bloqueado por la política de autoplay | Aviso al operador y lo demás funciona | ✓ El Directo enseña «🔇 Salida "principal": el navegador tiene el sonido bloqueado. Haz clic una vez en ella (en vMix u OBS, activa el audio de la fuente de navegador)» | ✓ |
| Modo seguro en cualquier fase de cualquier concurso | Salida limpia en < 1 fotograma; se vuelve sin perder nada | **No hay modo seguro.** Lo más parecido es la escena «Vacía»: en 8 concursos deja la salida limpia (0 textos) y al volver el estado está entero, pero con un fundido de **455–521 ms** | ⚠ PL-056 |

---

## Hallazgos nuevos

### [PL-050] Un `kill -9` en los 150 ms siguientes a una acción la pierde
- Área: motor / persistencia
- Severidad: S3. Hace falta un cierre brusco (corte de luz o el proceso matado) justo detrás de la acción.
- **Evidencia:** `server/motor.js:106`: `guardar()` programa `guardarYa()` a los 150 ms. Medido: estado distinto al volver si se mata justo después de la acción, e igual con 1 s de margen. Prueba: `tests/caos/servidor.test.js` › «PL-050…» (todo).
- **Arreglo propuesto:** guardar en el acto las acciones del operador (son pocas por segundo: escribir la partida compacta cuesta 1–2 ms) y dejar los 150 ms solo para lo que llega en ráfaga (votos y pulsaciones).
- Estado: abierto

### [PL-051] Con `proyecto.json` dañado o vacío se abre otro proyecto sin avisar, y el dañado desaparece de la lista
- Área: persistencia / recuperación
- Severidad: **S2**. El día del programa, el operador abre PlatóLive y ve «Proyecto de ejemplo» en lugar de su programa, sin saber por qué ni cómo recuperarlo. La copia existe (`copias/` del proyecto), pero la app solo enseña las copias del proyecto abierto.
- **Evidencia:** `almacen.lista()` descarta en silencio los proyectos que no se pueden leer, y `arrancar()` (`server/index.js`) abre el siguiente o crea el de ejemplo; tampoco escribe nada en la consola. Prueba: «PL-051…» (todo).
- **Arreglo propuesto:**
  - `lista()` devuelve también los dañados, con `dañado: true` y el número de copias.
  - Al arrancar, si el último está dañado, no se abre otro: la app enseña «Tu proyecto "X" no se puede leer. ¿Restaurar la copia de las 18:05?».
  - Antes de tocar nada, se guarda el archivo dañado aparte (`proyecto.json.dañado-<fecha>`).
- Estado: abierto

### [PL-052] Un proyecto de una versión futura se abre como si nada y, al guardar, sus transiciones se reescriben al formato actual
- Área: persistencia / migraciones
- Severidad: S3. Solo pasa al abrir con una versión vieja un proyecto guardado con una más nueva (por ejemplo, dos PC con versiones distintas), pero se pierden datos sin avisar.
- **Evidencia:** `almacen.abrir` no mira `version`; `TRE.normalizar` convierte una transición con `schema: 99` al `schema: 1` y quita lo que no conoce. Prueba: «PL-052…» (todo).
- **Arreglo propuesto:** si `version` es mayor que la que entiende el programa, abrir en solo lectura con el aviso «Este proyecto es de una versión más nueva de PlatóLive (X). Actualiza para editarlo». Lo mismo por transición con `schema` mayor: se conserva tal cual y no se edita.
- Estado: abierto

### [PL-053] Cuando dos operadores chocan, se aplican las dos en orden de llegada y nadie se entera
- Área: directo (multioperador)
- Severidad: S4. El estado queda siempre coherente (24 de 24); falta el aviso que pide el prompt.
- **Evidencia:** prueba «PL-053…» (todo). Ninguno de los dos clientes recibe aviso.
- **Arreglo propuesto:** si llegan dos acciones de operadores distintos con menos de 300 ms de diferencia, al segundo le llega «Otro operador acaba de hacer "Reiniciar"». Encaja con el multioperador (M3) del plan.
- Estado: abierto (propuesta)

### [PL-054] Una imagen borrada del disco sale rota en la salida y el panel no avisa
- Área: salida / recursos
- Severidad: S3
- **Evidencia:** «Foto que se revela» con un recurso PNG de verdad; se borra el archivo y se descubre: 1 imagen rota (`naturalWidth = 0`) en la salida y ningún aviso en el Directo. Prueba: «PL-054…» (todo). Relacionado con PL-025 («Sin imagen» cuando no hay ninguna).
- **Arreglo propuesto:**
  - En la salida: `onerror` en las imágenes, que las sustituya por el mismo marcador neutro de PL-025.
  - En el servidor: comprobar que existen los archivos de los recursos del concurso al cargarlo, y avisar en Comprobaciones si falta alguno.
- Estado: abierto

### [PL-055] Con la red cortada, la salida enseña «Sin conexión con el programa» (en emisión)
- Área: salida
- Severidad: **S2**. La salida conserva bien su último fotograma y se pone al día sola al volver (0,65 s tras 2 s de corte; 2,0 s tras 30 s), pero encima pinta un rótulo rojo arriba a la izquierda, y ese rótulo sale en vMix.
- **Evidencia:** `web/salida.js:18` y `:1590`: `conDiv` con «Sin conexión con el programa», visible cuando se pierde la conexión (salvo en vista previa y demostración). Prueba: «PL-055…» (todo).
- **Arreglo propuesto:** no enseñarlo en las salidas de emisión (`principal`, `capa`). El operador ya lo ve en el Directo («Salidas 0»), y así está mejor. Solo con `?diagnostico=1`, para quien monte el plató.
- Estado: abierto

### [PL-056] No hay modo seguro: «Vacía» limpia la salida con un fundido de medio segundo
- Área: directo / salida
- Severidad: S3. El prompt pide una salida limpia en menos de un fotograma, en cualquier fase y en cualquier concurso, y poder volver sin perder nada. Lo segundo se cumple, pero lo primero no.
- **Evidencia:** `salida.css:53`: `.esc-vacia > *:not(.bg) { opacity: 0; transition: opacity .5s }`. Medido: 455–521 ms en 8 concursos. El estado se conserva en todos.
- **Arreglo propuesto:** «Modo seguro» (botón grande, con atajo y en el mando) que ponga la clase al momento sin transición, corte el sonido y bloquee las acciones de juego hasta salir. Es «Vacía» sin fundido, más el bloqueo, que ya existe.
- Estado: abierto (propuesta)

### [PL-057] Los fallos al guardar la partida (disco lleno) solo van a la consola; el aviso del proyecto es técnico
- Área: persistencia / recuperación
- Severidad: S3
- **Evidencia:** con el disco lleno, las acciones del directo siguen (bien), pero la partida no se guarda (`console.error('No se pudo guardar la partida')`, `motor.js`) y el operador no lo sabe. Si después se reinicia, se pierde lo jugado. Al guardar el proyecto, la app dice «No se pudo guardar: ENOSPC: no space left on device, write».
- **Arreglo propuesto:** si falla el guardado de la partida, mandar al Directo el aviso «No se puede guardar en el disco (¿está lleno?): lo jugado se pierde si se cierra el programa», y repetirlo cada minuto. Traducir ENOSPC, EACCES y EPERM a frases claras.
- Estado: abierto

### [PL-058] Los avisos del mezclador son técnicos
- Área: UI (Directo)
- Severidad: S4
- **Evidencia:** «vMix: connect ECONNREFUSED 127.0.0.1:45277 (la transición sigue)».
- **Arreglo propuesto:** «vMix no contesta en 127.0.0.1:45277: ¿está abierto y con el Web Controller activado? (la transición sigue)». Hay que traducir ECONNREFUSED, ETIMEDOUT, EHOSTUNREACH y los HTTP 4xx/5xx.
- Estado: abierto (propuesta)

## Resumen de hallazgos abiertos tras la Fase 7

| Severidad | Abiertos |
|---|---|
| S2 | PL-001, PL-002, PL-004, PL-005, PL-008, PL-017, PL-018, PL-038, PL-039, **PL-051, PL-055** |
| S3 | PL-009, PL-010 (propuesto S2), PL-011 (dudoso), PL-012, PL-019, PL-021…PL-025, PL-027, PL-029…PL-034, PL-040…PL-044, PL-047, **PL-050, PL-052, PL-054, PL-056, PL-057** |
| S4 | PL-006, PL-013, PL-014, PL-015 (no se arregla), PL-020, PL-026, PL-028, PL-035…PL-037, PL-045, PL-046, PL-048, PL-049, **PL-053, PL-058** |
