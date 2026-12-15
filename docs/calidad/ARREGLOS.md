# Testeo total de PlatóLive · Arreglos (versión 3.17.0)

Fecha: 15-12-2026.

Aquí está lo que se ha hecho con cada hallazgo de las Fases 1–8 y cómo se comprueba.

- Las pruebas que antes estaban como `todo` (hallazgo abierto) ahora son pruebas normales que deben pasar.
- Las que siguen como `todo` se explican abajo.
- Las pruebas nuevas de regresión están en:
  - `tests/modulos/arreglos317.test.js`
  - `tests/integracion/arreglos317.test.js`

**Decisiones pendientes que se han resuelto con la opción propuesta:**
- **PL-010:** sube a S2 y se arregla con bloqueo optimista.
- **PL-018:** en «Cuanto más rara», lo escrito queda como sugerencia y el operador decide con «✓ Vale / ✗ No vale».
- **PL-019:** hay «Rehacer».
- **PL-023:** en el podio, los empatados comparten puesto y altura.

## Seguridad y red

| Hallazgo | Sev. | Qué se ha hecho | Prueba |
|---|---|---|---|
| PL-001 | S2 | Solo el papel `control` (y la demo) manda acciones. Una pantalla que lo intente recibe «Esta pantalla no puede controlar el programa». | `seguridad.test.js` |
| PL-002 | S2 | `maxPayload` de 1 MiB en el WebSocket. Un mensaje mayor cierra esa conexión (1009) y el resto sigue. | `seguridad.test.js` |
| PL-004 | S2 | Las subidas se escriben a disco por trozos, a un temporal en la carpeta de recursos, y luego se renombran. La memoria es constante y el directo no se para. Tope: 4 GB (413). | `seguridad.test.js` |
| PL-005 | S2 | El servidor mide la ida y vuelta de cada móvil con el ping nativo (se queda la menor). La hora que manda el móvil no puede ser anterior a llegada − (ida y vuelta / 2 + 40 ms), ni posterior a la llegada. | `seguridad.test.js` |
| PL-006 | S4 | Una ruta con byte nulo da 404. Los errores internos ya no enseñan rutas ni tipos de JavaScript: los de disco salen en claro («No queda espacio en el disco (ENOSPC)») y el resto como «Error interno (el detalle está en registro.log)». | `seguridad.test.js` |
| PL-012 / PL-061 | S3 | **Un pulsador por jugador:** si el mismo enlace se abre en otro móvil, el anterior se desconecta sin reconectarse solo, ve «Este pulsador se ha abierto en otro móvil» con un botón «Usar este móvil», y el Directo avisa. **«Renovar enlaces»** (en la ventana de enlaces): los QR de antes dejan de valer. Con generación 0, la clave es la de siempre, así que los QR ya repartidos siguen valiendo al actualizar. La comparación de claves es en tiempo constante. | `protocolo.test.js`, `integracion/arreglos317.test.js` |
| PL-022 | S3 | El contenido de ejemplo del concurso ya no va a las pantallas públicas. | `informacion-oculta.test.js` |
| PL-059 | S4 | Todas las rutas `/api/` responden los errores en JSON. `/recursos/` sigue en texto a propósito: lo pide el navegador. | `protocolo.test.js` |
| PL-064 | S4 | La versión comprimida lleva su propia ETag (`-gz`), y las dos mandan `Vary: Accept-Encoding`. | `protocolo.test.js` |

## Motor, concursos y persistencia

| Hallazgo | Sev. | Qué se ha hecho | Prueba |
|---|---|---|---|
| PL-008 | S2 | El turno solo admite un jugador que exista o −1. Los puntos y las apuestas, solo números finitos. | `validacion.test.js`, `propiedades.test.js` |
| PL-009 | S3 | Si una acción falla dentro del concurso, se deshace y el operador ve «No se ha podido hacer «X»: … El directo sigue como estaba». Lo mismo si el concurso no puede cerrarse al acabar el tiempo. | `modulos/arreglos317.test.js` |
| PL-010 | S2 | **Bloqueo optimista:** el proyecto lleva `revision`. Quien guarda desde una revisión vieja recibe 409 y no se pisa nada. La app pregunta «Recargar el proyecto» o «Guardar lo mío encima». Sin `revision` (scripts, versiones anteriores) se guarda como siempre. | `edicion-simultanea.test.js`, `integracion/arreglos317.test.js` |
| PL-017 | S2 | Una acción que el concurso tiene apagada no se ejecuta aunque llegue por atajo, MIDI o Stream Deck. Responde 409 con el motivo y el Directo avisa. De paso, el `off` de `/atajo/estado` ya refleja las acciones apagadas (antes siempre era `false`). | `matriz.test.js` (sin excepciones), `arreglos317` |
| PL-018 | S2 | En «Cuanto más rara, mejor», lo escrito que coincide queda como sugerencia: «✓ Vale: "kiwi" = Kiwi» o «✗ No vale». No puntúa hasta confirmarlo, y la sugerencia no sale en las pantallas públicas. El chat ya iba por sugerencias desde la 3.16. | `huecos.test.js`, `rara313.test.js` |
| PL-019 | S3 | **Rehacer:** botón en el Directo, Ctrl+Y o Ctrl+Mayús+Z, y atajo `/atajo/rehacer`. Vuelve exactamente al estado deshecho, incluido lo que salió al azar. Cualquier acción nueva lo vacía. | `arreglos317` |
| PL-020 | S4 | Regla «Semilla del azar» en la ruleta: con un número, la partida se repite igual. Vacía, el azar es de verdad, como antes. | `concursos.test.js`, `arreglos317` |
| PL-021 | S3 | El crono solo admite de 1 s a 24 h. Las reglas de segundos tienen mínimo: 0 en penalizaciones y «0 = sin reloj»; 0,1 s en el resto. El editor lo respeta con `min` y el servidor lo recorta si llega a mano. | `concursos.test.js`, `arreglos317` |
| PL-039 | S2 | Cambiar el nombre o el color de un concursante llega al directo al momento, sin tocar puntos ni juego. Además, en el Directo se puede hacer doble clic en el nombre para cambiarlo. | `tareas.test.js` (tarea 3), `arreglos317` |
| PL-050 | S3 | Lo que hace el operador se guarda en el acto: 1–2 ms con la partida compacta. Medido con kill -9 justo después de la acción: ya no se pierde. Las pulsaciones y los temporizadores siguen agrupados cada 150 ms. | `caos/servidor.test.js` |
| PL-051 | S2 | Un proyecto dañado ya no desaparece ni se cambia por otro en silencio. Al abrirlo, se aparta el archivo dañado (`proyecto.json.dañado-<fecha>`), se restaura la copia de seguridad más reciente que se lea bien y la app enseña un aviso fijo con la fecha de la copia. En la lista de proyectos sale marcado como dañado. | `caos/servidor.test.js` |
| PL-052 | S3 | Un proyecto de una versión más nueva se abre en **solo lectura**: nada se reescribe al formato viejo y la app explica por qué no se guarda. | `caos/servidor.test.js`, `arreglos317` |
| PL-053 | S4 | Si dos operadores mandan acciones a menos de 300 ms, se aplican en orden de llegada y el segundo ve qué acaba de hacer el otro. | `caos/servidor.test.js` |
| PL-057 | S3 | Si no se puede guardar la partida (disco lleno, permisos…), el Directo lo dice en claro una vez por minuto. Los errores de disco al guardar el proyecto también salen en claro. | `arreglos317` |
| PL-058 | S4 | Avisos del mezclador en claro, por ejemplo «vMix en 192.168.1.20:8088 no contesta: ¿está abierto?» o «vMix ha rechazado la orden (error 500): revisa el nombre de la entrada». | — (`server/errores.js`) |
| PL-060 | S4 | `/api/datos.json` y `/api/datos.xml`: una fila por jugador (nombre, color, puntos, puesto, turno, líder) y la general (episodio, escena, turno, crono en texto). De solo lectura, con el PIN de los atajos y con el XML escapado. Sirve para la «Data Source» de vMix. | `protocolo.test.js` |

## Transiciones

| Hallazgo | Sev. | Qué se ha hecho | Prueba |
|---|---|---|---|
| PL-027 | S3 | Las listas de propiedades y objetivos se miran sin lo heredado de `Object` (`constructor`, `__proto__`…). | `transiciones-extremos.test.js` |
| PL-028 | S3 | La validación avisa cuando se pasa de un límite («se guardarán los 2000 primeros») y pegar no deja pasarse. | `transiciones-extremos.test.js` |
| PL-029 | S3 | Aviso si en el punto de corte de un stinger ninguna capa tapa la pantalla (barrido 100 %, opacidad 1, escala 1). Las plantillas de serie cumplen. | `transiciones-extremos.test.js` |
| PL-030 | S3 | La transición nueva lleva la que corta (`anterior`). La salida aplica su `alAbortar` y conserva lo que deje puesto («se queda como acaba», «congelar») mientras la nueva no lo toque. | `transiciones-salida.test.js`, `arreglos317` |
| PL-031 | S3 | Las ventanas de opciones se manejan con el teclado: el foco entra en la primera, las flechas mueven, Intro o Espacio eligen y Escape cierra. | `editor-transiciones.test.js` |
| PL-032 | S3 | El inspector toma la altura de la vista previa y tiene scroll propio: la línea de tiempo ya no se mueve bajo el ratón. | `editor-transiciones.test.js` |
| PL-033 | S3 | Al arrastrar, el cabezal ya no atrae al rombo. | `editor-transiciones.test.js` |
| PL-034 | S3 | **Mejora parcial:** al mover el cabezal sobre la misma transición solo se cambia el tiempo de las animaciones (antes se desmontaban y montaban unas 100 en cada paso), y mientras se arrastra se para el fondo animado de la vista previa. Las tareas largas del scrubbing bajan de 369 a 182, pero sin GPU sigue lejos de 55 fps. **La prueba sigue como `todo`** hasta medirlo en el PC de producción. | `editor-rendimiento.test.js` |

## Salida (lo que se ve en emisión)

| Hallazgo | Sev. | Qué se ha hecho | Prueba |
|---|---|---|---|
| PL-011 | S3 (dudoso) | Opción nueva del tema, «Fondo quieto»: las ventanas, los focos y el polvo del decorado no se mueven. Viene apagada: sin ella, todo se ve como antes. | — |
| PL-023 | S3 | Podio: con puntos, el puesto es 1 + cuántos tienen más. Los empatados comparten número y altura. Con eliminatorias, como antes. | — (captura) |
| PL-024 | S3 | En la Escalera, la votación del público va sobre la columna de premios y deja ver la pregunta y las opciones. | — (captura) |
| PL-025 | S3 | Sin imagen, en vez del texto «Sin imagen» sale un «?» neutro sobre trama. | — |
| PL-026 | S4 | La leyenda de «Hundir la flota» dice «Barcos 3/5» y tacha los hundidos. | — |
| PL-035 | S4 | Las animaciones continuas que repintaban ahora animan solo opacidad o transform: alerta del duelo, casilla activa de la cuenta, bombillas del tablero, ondas del audio. Se han quitado dos `@keyframes` que no usaba nadie. Quedan dos a propósito: el brillo de los gajos de la ruleta (filter) y las burbujas de «rara» (cada capa a su velocidad). | `render.js` |
| PL-036 | S4 | El crono ya no mide su ancho cada segundo: lo sabe al montarse. | `render.js` |
| PL-037 | S4 | Rosco, verdadero o falso, revelado, más o menos y flota solo escriben en el DOM lo que cambia. | `render.js` |
| PL-038 | S2 | «Solo grafismo» es transparente desde el primer fotograma: el `html` también, no solo el `body`. Medido: 82 % de píxeles transparentes con el concurso en pantalla. | `capa-transparente.test.js` |
| PL-040 | S3 | **Ajuste automático:** un texto que se sale de la pantalla o de su caja baja de letra hasta 32 px y, si aun así no cabe, se corta con «…». Nunca agranda nada. En el editor de contenido, el campo se marca en ámbar al pasar del largo recomendado, con una explicación. **Límite conocido:** lo que se sale por la maquetación (por ejemplo, un panel de ahorcado con una frase de 479 letras) no se arregla bajando la letra. Para eso está el aviso del editor. | `salida-grafica.js` |
| PL-045 | S3 | Opción del tema «Respetar la zona segura de la tele»: todo al 90 % central con el fondo a pantalla completa. Además, un mínimo de 26 px en los nombres del marcador, «Pregunta N de M» y las coordenadas de la flota. | — |
| PL-046 | S4 | **Parcial:** 33 colores fijos pasan a variables, todas con el mismo valor que antes, así que no cambia nada en pantalla: los del tema y 10 nuevas del decorado (`--texto-sobre-oro`, `--luz-calida`, `--agua`…). Las paletas de la ruleta y de «Conexiones» salen de `--ruleta-N` y `--grupo-N`. Los colores que quedan fijos son de marca (Twitch, YouTube), del filamento de las bombillas y de matices de decorado sin papel en un tema. | — |
| PL-054 | S3 | Al cargar un concurso, el servidor mira si falta en disco algún archivo que usa. Si una salida no puede cargar una imagen, lo comunica: el Directo avisa con el nombre del archivo, sale una línea en Comprobaciones y en pantalla se ve un marcador neutro del mismo tamaño. | `caos/salida.test.js` |
| PL-055 | S2 | En emisión ya no se pinta «Sin conexión con el programa». La salida mantiene su última imagen y se reconecta sola. El operador lo ve en el Directo («Salidas 0»). Con `?diagnostico=1` se ve en la propia salida. | `caos/salida.test.js` |
| PL-056 | S3 | **Modo seguro:** botón fijo en la barra superior, F9 en cualquier página, atajo `/atajo/seguro` y también desde MIDI. La salida queda limpia en el mismo fotograma (solo el fondo, sin fundido, sin sonido) y el juego queda bloqueado, con aviso fijo, hasta salir. El estado no se toca: al salir, todo vuelve donde estaba. | `caos/salida.test.js`, `arreglos317` |
| PL-063 | S3 | Las salidas y la pantalla del recinto se recargan solas si, al reconectar, el programa tiene otra versión (nunca a mitad de una transición). La app enseña «PlatóLive se ha actualizado… Recargar ahora». El Directo lista las pantallas que sigan con una versión anterior. **Ojo:** las pantallas abiertas con la 3.16.x hay que recargarlas a mano una vez, porque su código aún no sabe hacerlo. | `version-cliente.test.js` |

## App de control

| Hallazgo | Sev. | Qué se ha hecho |
|---|---|---|
| PL-041 | S3 | Opción «Botones grandes (64 px)» en «Vista» para Concurso, Pulsadores y Marcador. La vista rápida «Tablet» la trae puesta. La siguiente acción de la escaleta mide siempre 64 px. |
| PL-042 | S3 | Fondos con texto blanco con contraste AA: botón principal azul a 4,7:1 y rojo de «EN DIRECTO» a 5,3:1. Los colores de texto y acento no cambian. |
| PL-043 | S3 | Sin `prompt` ni `confirm` en el Directo: los puntos se editan en el sitio (clic en la cifra, Intro guarda, Escape cancela) y las confirmaciones usan la ventana de la app. |
| PL-044 | S3 | La escaleta se ordena arrastrando, y con clic en el número para llevar un concurso a otra posición. |
| PL-047 | S3 | Barra superior: el estado de vMix u OBS con texto («vMix 12 ms», «vMix sin respuesta») y el del mando MIDI. Clic en el del mezclador para ir a Salidas. |
| PL-048 | S4 | Revisado con el Tab real: el orden ya sigue la lectura. Lo que se había contado como «saltos» venía del contenedor con scroll, del paso del menú al contenido y de la vuelta al principio. Se corrige la medida en `tests/ux/auditoria.js`. |
| PL-049 | S4 | Con «reducir movimiento» en el sistema, la luz y el «EN DIRECTO» se quedan fijos. |
| PL-062 | S3 | Si el mando MIDI se desconecta: chapa en rojo, aviso fijo, toast y línea en Comprobaciones. Al volver a enchufarlo, todo vuelve solo. |

## Código

| Hallazgo | Sev. | Qué se ha hecho |
|---|---|---|
| PL-013 | S4 | `clone` sale de un solo sitio en el servidor (`server/modulos.js`) y `app34.js` usa `EC.esc`. **No se hace ahora:** partir el router de `index.js` en una tabla y reformatear las líneas largas. Es reestructurar sin cambiar nada de lo que hace, y la regla del testeo pide cambios mínimos y seguros antes de una emisión. Queda como tarea propia, con la batería de integración como red. |
| PL-014 | S4 | Los 96 `catch` vacíos (eran 82 más los nuevos y los `.catch(() => {})`) llevan un comentario con el motivo. |
| PL-015 | S4 | No se cambia (lo acordado). El contrato de los dibujos está en `docs/dibujos.md`. |

## Arreglos que han salido al repasar

- **Disco lleno al guardar el proyecto.** La memoria se quedaba con el cambio que no se había guardado, y por eso el siguiente guardado daba un conflicto. Quedaba además un `proyecto.json.tmp` a medias. Ahora la memoria solo cambia si el archivo se escribe bien, y el temporal se borra si falla. Prueba: `caos/servidor.test.js`.
- **Conexiones reutilizadas (keep-alive).** El servidor cerraba las conexiones ociosas a los 5 s, y un cliente que reusaba una justo entonces recibía «other side closed». Ahora las mantiene 30 s. Prueba: `inyeccion.test.js`.

## Pruebas antiguas que se han adaptado

Tres pruebas de integración dependían de los fallos arreglados y se han corregido.

**Acciones apagadas (PL-017).** `obs39`, `streamer38`, `mezclador310` y `transiciones314` mandaban «mostrar opciones» sin haber mostrado antes la pregunta. Ahora la muestran antes, como haría el operador en el panel. Además:
- `obs39` reinicia el concurso antes de jugarlo;
- `streamer38` se asegura de tener dos preguntas.

**Bloqueo optimista (PL-010).**
- `mezclador310` guardaba varias veces el mismo proyecto sin actualizar la revisión; ahora sigue la que devuelve el servidor.
- `editor-transiciones` cierra la pestaña anterior antes de abrir otra (dos pestañas editando a la vez es justo el caso que ahora pregunta).

**Versión nueva (PL-063).** `version-cliente` ya no exige que la salida siga sin recargarse.

## Cambios que se notan (avisos para el operador)

- **Dos pestañas editando el mismo proyecto:** la segunda que guarde verá el aviso de conflicto (PL-010).
- **«Cuanto más rara»:** escribir una respuesta ya no puntúa sola; hay que pulsar «✓ Vale» (PL-018).
- **Mismo enlace de pulsador en dos móviles:** el primero se desconecta (PL-061).
- **Formato del proyecto:** `proyecto.json` gana el campo `revision`. Es aditivo: las versiones anteriores lo ignoran.
- **Ruleta por defecto:** los colores son exactamente los de antes.
