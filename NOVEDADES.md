# Novedades

## 3.19.0 (diciembre 2026) — Un rosco por concursante
- **Varios roscos a la vez.** En el rosco, «Ajustes y aspecto» → Reglas → «Roscos a la vez»: de 2 a 4, uno por concursante. Cada uno tiene sus letras, sus aciertos y su tiempo, que es el del cronómetro del concurso.
  - Al fallar o pasar, el turno pasa al siguiente con el tiempo que le quedaba. Si a uno se le acaba el tiempo, juega el otro.
  - Al final gana quien más acierta (a igualdad, quien menos falla).
- **Definiciones distintas para cada uno:** en las preguntas, la columna «Rosco» dice de quién es cada fila (1, 2…). Vacía, vale para todos.
- **En pantalla:** los roscos van uno al lado de otro, cada uno con su placa (nombre, aciertos y tiempo). Abajo sale la definición de quien tiene el turno.
  - Con «Sobre la cámara», cada rosco queda encima de su concursante.
- **En el Directo:** un bloque por concursante con sus letras y botones «Turno: rosco 1, 2…» para cambiar a mano.

## 3.18.0 (diciembre 2026) — El rosco sobre la cámara
- **Rosco «sobre la cámara».** Ponlo encima de la imagen del concursante, como en la tele: en el concurso de rosco, «Ajustes y aspecto» → Reglas → «Sobre la cámara». La salida se queda con fondo transparente y sin letrero.
  - Pon la cámara debajo en vMix u OBS.
  - El rosco puede ir en el centro, alrededor del concursante (la definición sale en una franja abajo), o a un lado.
- **Manual nuevo**, al día con todo lo de la 3.3 a la 3.18.

## 3.17.0 (diciembre 2026) — Más seguro en directo
- **Modo seguro.** Con el botón rojo de arriba (o la tecla F9), la salida se queda limpia al momento, sin sonido y solo con el fondo, y no se puede jugar hasta que salgas. Al salir, todo vuelve a estar como estaba.
- **Rehacer.** Si deshaces de más, Ctrl+Y (o el botón «Rehacer») lo devuelve tal cual, incluido lo que salió al azar.
- **Puntos y nombres, en el sitio.** En el Directo, haz clic en los puntos de un concursante para cambiarlos, o doble clic en su nombre. Se ve en pantalla al momento.
- **«Cuanto más rara, mejor».** Lo que escribes ya no puntúa solo: aparece «✓ Vale» o «✗ No vale» y decides tú.
- **Si otra persona guarda a la vez**, no se pierde el trabajo de nadie: te preguntamos si recargar o guardar lo tuyo encima.
- **Pulsadores.**
  - Un enlace solo funciona en un móvil a la vez: si se abre en otro, el primero se desconecta y te avisamos.
  - En la ventana de enlaces hay un botón «Renovar enlaces» para que los QR de antes dejen de valer.
- **Avisos que se ven.**
  - Arriba ves si vMix u OBS responden y si el mando MIDI está conectado.
  - Si falta una imagen en el disco, te lo decimos y en pantalla sale un hueco neutro en vez de una imagen rota.
- **En emisión ya no sale «Sin conexión»** si se corta la red: la salida mantiene la imagen y se reconecta sola.
- **«Solo grafismo» es transparente de verdad.**
- **Textos largos.** Si un texto no cabe, la letra se reduce sola. En el editor, el campo se pone en ámbar cuando el texto es demasiado largo.
- **Proyecto dañado.** Si el proyecto no se puede leer, se recupera solo de su última copia de seguridad y te decimos de qué hora es.
- **Tras actualizar PlatóLive**, las pantallas de vMix se recargan solas (desde esta versión). Las que tengas abiertas con la 3.16 recárgalas una vez a mano.
- **Nuevo en el tema:**
  - «Respetar la zona segura», para teles que recortan los bordes;
  - «Fondo quieto», para ordenadores justos.
- **En «Vista» del Directo:** «Botones grandes», pensado para pantallas táctiles.
- **La escaleta** se ordena arrastrando.
- **Para vMix:** los títulos pueden leer nombres y puntos de `/api/datos.xml` (Data Source).

## 3.16.1 (diciembre 2026) — Arreglos de seguridad y de la salida
- **Arreglado:** si cargabas otro concurso justo después de enseñar u ocultar el marcador, la salida podía quedarse con el texto «Ningún episodio en directo» hasta recargarla.
- **El PIN ya no se puede adivinar probando.** Tras cinco intentos fallidos seguidos, ese equipo tiene que esperar antes de volver a probar. El PIN tampoco se guarda tal cual en los navegadores.
- **Aviso en el Directo** si la red local está abierta sin PIN, porque entonces cualquier móvil de la wifi puede abrir el control. Ponle un PIN en «Salidas y mezclador».

## 3.16.0 (diciembre 2026) — Las respuestas no salen del control
- **Las pantallas ya no reciben las respuestas.** Hasta ahora cada salida recibía el episodio entero, con todas las soluciones dentro. Alguien con acceso al navegador de una salida (o a la red) podía verlas. Desde esta versión, las salidas de vMix u OBS, la pantalla del recinto, la vista previa y la prueba del editor solo reciben lo que ya se ha revelado:
  - las letras que se han dicho;
  - las respuestas acertadas;
  - la posición de los paneles girados;
  - las cajas abiertas;
  - las cartas giradas.

  El control y el presentador lo siguen viendo todo. En pantalla no cambia nada.
- **El chat ya no resuelve solo.** Si alguien del chat escribe la respuesta, te aparece en el Directo como «¿Acierto del chat?» con dos botones: **Dar por buena** (se resuelve, sale su nombre y suma en el ranking) o **✕** (no pasa nada). Ninguna respuesta se da por buena sin que lo decidas tú.
- El nombre original de las fotos y los audios (que a veces es la respuesta) tampoco llega a las pantallas.

## 3.15.0 (diciembre 2026) — Transiciones profesionales
- **Precisión de fotograma.** Cada transición tiene su velocidad de fotogramas (25, 30, 50 o 60). Todos los tiempos se ajustan a ella al guardar, y las salidas se corrigen solas si se separan más de un fotograma de la hora del programa.
- **Preroll de 120 ms.** La orden llega a todas las pantallas antes de que la transición empiece, así arrancan a la vez.
- **Stingers de mezclador:** tipo «Stinger» con **punto de corte** (la línea roja): el instante en que el gráfico tapa toda la pantalla y el mezclador puede cortar sin que se vea.
- **Latencia del mezclador medida** cada 10 s y visible en el Directo. Cada corte puede adelantarse lo que tarda en llegar a vMix u OBS. Si el mezclador no responde, la transición sigue igual y solo se avisa.
- **Si se corta a mitad:** salta al final, vuelve a como estaba o se congela en ese fotograma (y «Quitar de la salida» la retira).
- **Reiniciar el programa en mitad de una transición** ya no deja nada a medias: se retoma en su punto exacto y los cortes que ya salieron no se repiten.
- **Sonido programado en el reloj de audio**, con fundido de entrada y de salida y panorama. Si el navegador de una salida tiene el sonido bloqueado, el Directo lo avisa.
- **Editor nuevo:** vista previa en el centro, inspector a la derecha y línea de tiempo debajo.
  - Deshacer y rehacer.
  - Selección múltiple con recuadro, copiar y pegar, mover en bloque y estirar el tiempo de una selección (Alt).
  - Imán a fotogramas, marcadores, punto de corte y otros fotogramas (Mayús lo quita).
  - Editor de curvas con dos manejadores y curvas con nombre.
  - Marcadores de colores, pistas bloqueadas y silenciadas, forma de onda de los sonidos.
  - Atajos: Espacio, K, M, ←/→ fotograma a fotograma, Ctrl+Z.
  - La vista previa enseña los cortes del mezclador; con «Probar en mezclador» los manda de verdad.
- Nuevas propiedades: escala horizontal, escala vertical y color del texto. Las de transformación se componen siempre en el mismo orden (mover → girar → escalar).
- Las transiciones de la 3.14 se pasan solas al formato nuevo al abrir el proyecto.

## 3.14.0 (diciembre 2026) — Transiciones con línea de tiempo
- **Página nueva «Transiciones»:** diseña animaciones con una línea de tiempo. Cada pista anima toda la salida, la zona del concurso, el marcador, el cronómetro, el letrero, cualquier elemento (por selector CSS) o una **capa propia** (color, degradado, imagen y texto encima). Se animan opacidad, posición, escala, giro, desenfoque, barrido y color.
- Fotogramas clave como rombos que se **arrastran** con el ratón o el dedo, doble clic para añadir y flechas para afinar 10 ms. Cada tramo tiene su **curva** (lineal, suave, rebote, a saltos… o una propia).
- En la misma línea de tiempo van **sonidos** y **cortes de vMix u OBS** en su momento exacto. Los manda el programa una sola vez, aunque haya varias salidas abiertas. En ensayo no se envían.
- **Vista previa** con la salida de verdad y un concurso de fondo: reproducir, pausar y mover el cabezal.
- Cinco plantillas para empezar: barrido de color, entrada con zoom, fundido a negro, cortinilla con título y marcador que entra desde abajo.
- **Cada concurso puede tener transición de entrada** (al cargarlo en el directo) **y de salida** (antes de pasar al siguiente de la escaleta; si vuelves a pulsar, pasa ya).
- Las acciones del mezclador de cada concurso pueden **lanzar una transición** cuando pasa algo («cuando acierte, cortinilla»). También hay eventos «Empieza / Acaba una transición».
- En el Directo: panel **Transiciones** para lanzarlas, cortarlas y el interruptor **Con / sin animaciones** (sin animaciones, las salidas saltan al final y los cortes del mezclador salen ya). También con atajos: `/atajo/transicion/<nombre>`, `/atajo/transicion/cancelar`, `/atajo/animar/alternar`.
- Todas las pantallas van **sincronizadas con la hora del programa**: una salida que se conecta a mitad entra en el punto exacto y una que se desfasa se corrige sola. Si el operador actúa a mitad (Siguiente, cambiar de escena…), la transición se corta y la salida salta al instante a como debe estar.

## 3.13.0 (diciembre 2026) — «Cuanto más rara, mejor»
- **Concurso nuevo, al estilo de Krillion:** una pregunta con muchas respuestas válidas («Di una fruta»). La que diría cualquiera vale 10 puntos; la más rara, 100. En pantalla es un mar por capas: cada respuesta baja a su profundidad, de la superficie (10) al abismo (100 = 1000 m), con burbujas, chispas y confeti en las más raras.
- Contra el reloj (25 segundos por defecto). Cada respuesta que no vale **resta segundos** (3 por defecto) y al acabar el tiempo la pregunta se cierra sola y enseña las que nadie dijo.
- En el control: escribes lo que dice el concursante y pulsas Intro (se perdonan tildes, mayúsculas y artículos, y acepta otras formas: «Fresa / Frutilla»), o pulsas la respuesta en la lista. Los puntos van al jugador con turno, con multiplicador si quieres.
- **El chat también juega:** cada persona que escribe una respuesta válida y no dicha la baja al mar con su nombre y suma su rareza en el ranking del chat.
- Respuestas: una por línea, «respuesta = puntos». La IA también sabe generarlas con sus puntos.
- El cronómetro admite restar segundos (para cualquier concurso que penalice con tiempo).

## 3.12.0 (diciembre 2026) — Concursos y Programas
- **«Concursos» sustituye a «Plantillas» y «Contenido»:** cada concurso se edita en un solo sitio, con dos pestañas: **Preguntas y jugadores** y **Ajustes y aspecto** (reglas, aspecto, posición, sonidos y mezclador, con la prueba al lado). Arriba tiene «Al directo», «A un programa», «Duplicar», «Exportar» y «Borrar».
- **Nuevo concurso:** eliges el tipo de juego (con buscador) y se crea entero, listo para poner preguntas. Si dos concursos compartían los mismos ajustes, se avisa y un botón hace que cada uno tenga los suyos.
- **«Programas» (crear programa):** pon los concursos que quieras en el orden que quieras (añadir, crear uno nuevo, subir, bajar y quitar) y pulsa **Cargar en el directo**. Pasan a la escaleta del Directo y se carga el primero; con «Siguiente» va pasando al resto. Puedes tener varios programas guardados y el Directo indica cuál está cargado.
- La escaleta que ya tenías se convierte en tu primer programa, «Mi programa». Los proyectos de antes se abren igual: nada se pierde.

## 3.11.0 (diciembre 2026) — editar más cosas de cada concurso
- **Aspecto de este concurso (en todas las plantillas):** en Plantillas, cada concurso puede tener sus propios colores (neón, oro, placas, texto, tapado, acierto, fallo, fondo), sus letras y su fondo. Lo que dejes «Por defecto» sale del Tema del proyecto, y «Todo como el tema» lo deja como estaba. Se ve al momento en la prueba y en el directo.
- **Panel de letras, editable entero** (Plantillas → Reglas):
  - casillas por fila (8 a 24) y número de filas (2 a 6);
  - tamaño máximo de casilla y separación entre casillas;
  - filas centradas o a la izquierda;
  - colores de las casillas con letra, de las letras, de las casillas vacías y del marco;
  - mostrar u ocultar la categoría, la pista y las letras ya pedidas.
  Las casillas se ajustan ahora también al alto de su zona: al cambiarla en «Posición y tamaño» el panel crece o se encoge entero.
- **Cortar la frase donde quieras:** en Contenido, una barra parte la frase en filas («LA CASA / DE PAPEL»). La barra no cuenta como letra ni para el chat.
- Los campos de color de las reglas tienen «Quitar» para volver al color de siempre.

## 3.10.2 (diciembre 2026)
- **Plantillas:** la columna de la derecha solo lleva la prueba, que se queda fija mientras bajas. «Posición y tamaño», «Sonidos por momento» y «Acciones en el mezclador» pasan a la columna del editor, debajo de «Reglas», en vez de quedar debajo de la prueba.

## 3.10.1 (diciembre 2026) — se ajusta solo a cada pantalla
- **Móvil, tablet y ordenador:** Plantillas, Contenido, Salidas y mezclador, Tema y el Editor visual se reordenan solos según el ancho. En tablet, la prueba de Plantillas sale encima del editor; en el móvil todo va en una columna, la lista de episodios o plantillas no empuja el editor hasta abajo y las tablas se deslizan de lado en vez de aplastar los campos.
- **En el móvil** los campos usan letra de 16 px, para que el iPhone no haga zoom al escribir, y las reglas del mezclador se apilan.
- **La salida** (lo que sale en pantalla) se ve siempre entera y centrada en cualquier pantalla, también en el móvil y al girarlo, sin el zoom automático del navegador.

## 3.10.0 (diciembre 2026) — vMix y OBS por igual
- **¿Con qué mezclas?** En «Salidas y mezclador» (antes «Salidas y vMix») eliges vMix, OBS Studio, los dos u otro. PlatóLive enseña solo lo que te sirve y manda las acciones automáticas a ese mezclador. Se guarda en el proyecto; los proyectos de antes siguen con vMix.
- **Acciones en el mezclador por concurso:** las reglas de cada plantilla sirven para vMix y para OBS. En OBS pueden cambiar de escena, mostrar u ocultar una fuente, reiniciar un vídeo, guardar la repetición o grabar. Con «Los dos», cada regla dice a qué mezclador va.
- **Cámaras de los jugadores en OBS:** en Contenido → Jugadores, además de la entrada de vMix, cada jugador puede tener su escena y su fuente de OBS. «Pasar a la cámara de quien pulsa» funciona en los dos mezcladores.
- **Encajar en OBS:** en el editor visual coloca y recorta la fuente de cámara de cada jugador en su marco, ajustado al lienzo de OBS, y deja el grafismo de PlatóLive encima. La ficha de cada cámara da los valores para vMix y para OBS.
- Las automatizaciones con órdenes de OBS solo se lanzan si el proyecto usa OBS, y el panel OBS del Directo solo aparece entonces.
- Ayuda, guía de inicio y LEEME explican los dos mezcladores.

## 3.9.0 (diciembre 2026) — OBS Studio
- **OBS conectado:** PlatóLive se conecta a OBS por su servidor WebSocket (viene de serie en OBS 28 o posterior: Herramientas → Ajustes del servidor WebSocket). Admite contraseña y se reconecta solo cuando abres OBS.
- **Añadir a OBS en un clic:** crea las fuentes de navegador de PlatóLive (grafismo transparente o concurso completo) en la escena que elijas, ajustadas al lienzo y con el audio por OBS. Si ya existen, solo las actualiza.
- **Panel OBS en el Directo:** botones con todas las escenas, guardar repetición y grabar.
- **Atajos de OBS:** `obs/escena/<nombre>`, `obs/fuente/<escena o *>/<fuente>/on|off`, `obs/grabar/on|off|pausa`, `obs/stream/on|off`, `obs/repeticion`, `obs/silenciar/<audio>` y `obs/media/<fuente>`. Sirven en Stream Deck, en la tienda del chat y en las reglas de Twitch: el chat puede cambiar de cámara gastando monedas.
- **Automatizaciones:** «cuando pasa esto, haz esto» con cualquier atajo y con retardo. Por ejemplo, al revelar la respuesta correcta, pasar a la escena de la cámara y volver al juego a los 5 segundos. También se pueden lanzar al acertar alguien del chat, al salir el ganador del sorteo o al llegar a la meta. En modo ensayo no se disparan.

## 3.8.0 (diciembre 2026) — comunidad del chat
Lo que dan por separado los bots y las extensiones de Twitch (Mix It Up, StreamElements, Crowd Control, Marbles, Jackbox, Streamlabs), dentro del concurso y en Twitch, YouTube y Kick a la vez.
- **Chat de Kick:** se lee igual que el de Twitch (gratis). Vota, adivina y juega. Se pueden tener Twitch, YouTube y Kick conectados al mismo tiempo.
- **Monedas del canal:** se ganan por escribir (una vez por minuto), votar, acertar, suscribirse, mandar bits o seguir el canal. Tú eliges cuántas y cómo se llaman. Se exportan en CSV.
- **Comandos:** !monedas, !top, !tienda, !participar, !apostar y !jugar, más los comandos propios con respuesta. Los moderadores pueden dar o quitar monedas con !dar. Si la cuenta de Twitch está conectada, PlatóLive contesta en el chat. Las respuestas siempre se ven en el panel del chat del Directo.
- **Tienda:** el chat gasta monedas en cosas que pasan en el plató (aplausos, un golpe de efecto, parar el crono, un comodín… cualquier atajo). Cada producto tiene su espera entre canjes y sale como aviso en pantalla.
- **Sorteos:** con entrada gratis o de pago en monedas, y solo para suscriptores si quieres. El ganador sale en una ruleta a pantalla completa y no se repite al sacar otro.
- **Apuestas con monedas:** como las predicciones de Twitch, pero sirven sin ser afiliado y en YouTube y Kick. El bote se reparte entre los que aciertan en proporción a lo que apostaron. Si nadie acierta, se devuelve todo.
- **«Último en pie»:** con «Preguntas con opciones», el chat se apunta con !jugar y responde A, B, C o D. Al revelar la respuesta queda fuera quien falla o no contesta; si fallan todos, siguen todos. En pantalla se ve cuántos quedan y, al final, el ganador.
- **Metas con barra:** de suscripciones, bits, seguidores, raids o a mano. Suben solas con los eventos de Twitch y lo celebran al llegar.
- **Mensajes programados** en el chat de Twitch, solo si el chat se ha movido desde el anterior.
- Cuando alguien acierta desde el chat, PlatóLive lo anuncia también en el chat.
- Atajos nuevos: `sorteo/abrir|cerrar|sacar|ocultar`, `apuestachat/abrir|cerrar|resolver/<n>|cancelar|ocultar`, `ultimo/inscripcion|empezar|terminar|ocultar` y `meta/on|off|sumar/<n>`.
- Al conectar la cuenta de Twitch se piden dos permisos más (escribir en el chat y ver seguidores). Si ya la tenías conectada, vuelve a conectarla.

## 3.7.0 (diciembre 2026) — para streamers de Twitch
- **El chat adivina:** en 17 concursos de respuesta escrita (pistas, rosco, ahorcado, panel de letras, zoom, silueta, logo, voz, intro, sonido, Top 10, 100 personas dijeron, cadena, palabra que falta, mímica, revelado y caras mezcladas) el público escribe la respuesta en el chat. El primero que acierta resuelve la prueba y sale su nombre en un cartel con confeti. Se perdonan mayúsculas, tildes, artículos y, si quieres, una errata en respuestas largas. Los concursantes del plató no reciben esos puntos.
- **Ranking del chat:** quien acierta suma puntos en un ranking que dura toda la temporada. Se enseña a pantalla completa con un botón en el Directo o con `/atajo/rankingchat` desde Stream Deck. Se puede exportar en CSV y empezar una temporada nueva.
- **Leer el chat de Twitch es gratis:** votar y adivinar desde el chat de Twitch funciona en todas las ediciones. YouTube sigue siendo Pro.
- **Cuenta de Twitch (Pro):** conecta tu cuenta una vez con tu propia aplicación de dev.twitch.tv. Cada votación abre también una encuesta nativa de Twitch y, al cerrarla, sus votos se suman a los del chat y los móviles.
- **Predicciones con puntos de canal:** desde el Directo abres «¿Acertará…?» con el nombre del concursante con turno, cierras las apuestas y das el resultado.
- **Puntos de canal, bits, suscripciones y raids:** salen como aviso en pantalla con sonido. Con reglas puedes hacer que un canje, unos bits o una raid lancen cualquier atajo: un efecto de sonido, el crono, un comodín…
- Nuevos atajos: `sfx/<nombre>`, `rankingchat` y `alerta/<texto>`.

## 3.6.0 (diciembre 2026) — interfaz de galería
- **Escaleta como en una galería de realización:** cada concurso es una ficha con su número, su nombre y su formato. Lo ya emitido se apaga, lo que está en el aire va en rojo y lo siguiente en verde. «Siguiente» es una tecla verde grande. Antes los nombres se partían en columnas estrechas y no se leían.
- **Colores con un solo significado:** rojo = en el aire, verde = siguiente o correcto, ámbar = marcado o armado, azul = acción principal. Los botones desactivados ya no conservan su color (se veían como pulsables): ahora son grises con borde discontinuo.
- **Títulos legibles:** las secciones dejan las mayúsculas pequeñas y espaciadas y pasan a títulos normales, con jerarquía por tamaño y peso.
- **Menos ruido en Inicio:** en cada episodio, «Al directo» se resalta al pasar por la fila; el resto de acciones quedan discretas.
- **Tablet y móvil:** por debajo de 1180 px el menú se queda en iconos. En el móvil pasa a una barra inferior, la cabecera se simplifica, nada se sale por los lados y los botones tienen tamaño de dedo.
- Si el sistema tiene activado «reducir movimiento», se respeta.

## 3.5.0 (diciembre 2026) — más rápida
Revisión de rendimiento, medida antes y después en el mismo ordenador:
- **Panel de control 5 veces más ligero en directo**: cada panel solo se repinta si ha cambiado lo que enseña (antes se rehacían todos en cada acción). 40 acciones seguidas pasan de 1,7 s a 0,35 s de trabajo del navegador.
- **La copia de la salida del panel de control** ya no hace en bucle los adornos (bombillas, focos y polvo). El juego se anima igual y el ordenador de realización pasa de un 26 % a un 8 % de CPU en reposo. La salida de vMix no cambia.
- **El motor responde unas 20 veces más rápido** (0,5 ms → 0,02 ms por acción): las acciones seguidas se guardan en disco de una vez, como mucho 150 ms después, y la partida guardada ocupa la mitad. Al cerrar la ventana o el programa, lo pendiente se guarda antes de salir.
- **Carga a la mitad**: la app y las pantallas se sirven comprimidas (la salida pasa de 629 KB a 313 KB y el panel de 1,3 MB a 0,7 MB), y el navegador no vuelve a descargar lo que no ha cambiado.
- Código: la lógica que necesitan a la vez el servidor y las pantallas (azar con semilla, letras sin acentos, la palabra tapada y los barcos) está en un solo archivo, `web/compartido.js`. Además, las definiciones de los concursos se calculan una sola vez.

## 3.4.0 (diciembre 2026)
**Veinticinco concursos nuevos: ya son 42.** Cada uno tiene su pantalla, su panel de control con chuleta, atajos de teclado, un paquete en la Galería y ayuda de la IA:
- **De preguntas:** Cadena de palabras · Palabra que falta · Categorías encadenadas · El intruso · Lista oculta (top 10) · Conexiones (4 grupos de 4) · Pregunta con apuesta.
- **De imagen:** Caras mezcladas · Zoom · Silueta · Logo o escudo borroso · Las diferencias · Mapa (gana el más cercano).
- **De audio, para la radio:** ¿De quién es esta voz? (distorsionada) · Intro musical (fragmentos cada vez más largos) · Sonido misterioso. Suenan en la salida de vMix u OBS, con tus propios archivos.
- **De estrategia y azar:** Cajas con ofertas de la banca · Bomba de relojería · Tres en raya de preguntas · Hundir la flota · Doble o nada · Dados.
- **Con el público:** Encuesta en directo (adivina el porcentaje) · El público contra el concursante · Mímica o dibujo.
- Las tablas de contenido admiten **columnas de audio**, y las reglas pueden llevar imagen (el mapa).

## 3.3.0 (diciembre 2026)
**Cuatro concursos nuevos** (17 en total), con su paquete en la Galería, atajos de teclado y ayuda de la IA:
- **Ordena (¿en qué orden pasó?)**: tarjetas barajadas, con foto o sin ella, que el concursante coloca en orden. Se comprueba hueco a hueco, con puntos por cada acierto, un extra si está todo bien y la solución animada. Con la columna «Ronda» caben varias rondas.
- **Escalera de premios**: preguntas de dificultad creciente con la escalera de premios en pantalla, escalones asegurados, comodines 50 %, público (abre la votación) y llamada (pone el cronómetro), y la opción de plantarse.
- **Ahorcado**: palabra oculta; los acentos no cuentan y la Ñ va aparte. Cada fallo dibuja un trazo de neón.
- **Duelo cara a cara**: dos relojes, como en el ajedrez. Al acertar corre el del rival; pasar cuesta segundos. Avisa en los 5 últimos y da los puntos al ganador.

**Música y efectos**: panel nuevo en Directo con cinco músicas originales generadas por el programa (sin derechos de autor), tus propios audios, fundidos, volumen de la música y general, silencio y una botonera de efectos (aplausos, fanfarria, redoble…). Todo suena en la salida de vMix u OBS.

**Torneo por eliminatorias**: en la escaleta, el programa puede ser una liga (como hasta ahora) o un **cuadro de eliminatorias** a dos. Pasa quien tiene más puntos, con cabezas de serie y pases directos si no sois 4, 8 o 16. En caso de empate se elige a mano. Además, **cuadro del torneo** y **podio** animados a pantalla completa.

**Pulsadores mejores**:
- **Tiempo para responder** tras pulsar, con cuenta atrás en pantalla y en el móvil.
- **Castigo a quien se adelanta**: si pulsa antes de que se armen, queda bloqueado unos segundos.
- En pantalla, los tiempos de reacción de los demás.
- En el móvil, vibraciones distintas al ganar o al adelantarse.

**Resultados**: página nueva con todo lo que pasa en el directo (aciertos, fallos, puntos, pulsadores, comodines…) y los puntos de cada concurso. Puedes filtrarlo y exportarlo de dos formas: en **CSV para Excel** o como **informe imprimible / PDF**.

## 3.2.4 (diciembre 2026) — sin avisos de Windows
- **Sin aviso del firewall al abrir.** De entrada PlatóLive solo escucha en este ordenador, así que Windows no pregunta nada. Funciona igual con vMix u OBS en el mismo PC y con el enlace por internet (pulsadores y votación desde casa).
- **Nueva tarjeta «Red local»** en *Salidas y vMix*: un botón la activa para móviles en la wifi, el panel remoto o vMix en otro PC. Se recuerda para la próxima vez. Solo entonces Windows pregunta, una única vez.
- **«Windows protegió su PC» solo la primera vez.** Al arrancar, el programa quita la marca de «descargado de internet» de sí mismo y de los archivos de su carpeta; en Mac, la cuarentena de Gatekeeper. Las siguientes veces abre sin avisos.

## 3.2.3 (diciembre 2026)
- **Arreglado: «EPERM: operation not permitted, mkdir …\Proyectos» al abrir en Windows.** Si Windows no deja escribir junto al programa (el «acceso controlado a carpetas» protege Escritorio y Documentos), los proyectos se guardan en la carpeta de datos del usuario (`%LOCALAPPDATA%\PlatoLive\Proyectos`; en Mac, `~/Library/Application Support/PlatoLive`). La ventana del servidor dice dónde.

## 3.2.2 (diciembre 2026)
- **Arreglado: el programa no arrancaba en Windows** («V8 rejected the bytecode cache»). Los ejecutables se compilaban desde otro sistema con código precompilado que Windows rechaza; ahora llevan el código sin precompilar y arrancan en cualquier sistema.

## 3.2.1 (diciembre 2026) — arreglo de arranque en Windows
- **Arreglado: en algunos Windows la ventana se cerraba al abrir y no salía nada en el navegador.** Si el puerto 8770 estaba ocupado o Windows lo tenía reservado (pasa con Hyper-V, WSL o Docker), el error quedaba sin tratar y el programa se quedaba sin servidor. Ahora prueba solo el siguiente puerto libre (8771, 8772…) y lo avisa; si el ocupante es otro PlatóLive abierto, abre ese.
- Si algo impide arrancar, la ventana ya no se cierra: enseña el error, lo guarda en `PlatoLive-error.txt` junto al programa y espera a que pulses Intro.
- El navegador se abre en Windows de una forma más fiable, y si no puede, dice qué dirección abrir.
- Nuevo `Abrir PlatoLive (diagnostico).bat` en el zip de Windows: arranca el programa y deja la ventana abierta pase lo que pase.

## 3.2 (diciembre 2026) — marcos de cámara
Inspirado en cómo lo resuelven vMix (capas con posición, recorte y borde), OBS (máscaras de imagen para dar forma a la cámara) y StreamYard o Riverside (formas de cámara, etiquetas de nombre y disposiciones):
- **Formas (máscaras)**: redondeada, rectangular, pastilla, círculo, hexágono, rombo e inclinada.
- **Marcos**: neón que brilla, sólido, doble, esquinas de visor o sin marco, con el grosor que quieras y el color del jugador.
- **Nombre del jugador**: barra dentro, etiqueta flotante, pestaña debajo o **podio con marcador** (nombre y puntos en su color).
- **Resalte al pulsar o con el turno**: brilla con el piloto EN DIRECTO, también puede agrandarse, y las demás cámaras pueden atenuarse.
- **Colocar las cámaras** de una vez: en fila abajo o arriba, en columna a un lado, a los dos lados, en cuadrícula o como **podios de concurso**.
- **Encajar en vMix**: calcula Zoom, Pan X y Pan Y de cada cámara y los envía a la entrada de cámara de cada jugador, para ponerlas como overlay encima de PlatóLive y que caigan dentro de su marco. También se pueden copiar los valores.
- **Máscara PNG para OBS**: descarga la máscara de la forma elegida para el filtro «Máscara de imagen» de OBS.
- «Este estilo a todas las cámaras» copia forma, marco, nombre y resalte al resto.

## 3.1 (diciembre 2026)
- **Cuatro concursos nuevos** (13 en total), con su grafismo, controles, atajos y formato en la galería:
  - **¿Quién soy? (pistas)**: hasta cinco pistas de la más difícil a la más fácil; cada pista más resta puntos. Atajos: Espacio otra pista, Intro acierto, F fallo.
  - **Acierta la cifra**: cada concursante dice una cifra (precio, año, cantidad), un contador revela la real y gana el más cercano, sin pasarse o por arriba y por abajo, con puntos extra si alguien la clava.
  - **Verdadero o falso**: ronda rápida que pasa sola a la siguiente, con explicación tras responder y fila de puntos de progreso. Atajos: V, F y P.
  - **Parejas (memoria)**: hasta 24 cartas que se levantan de dos en dos (iguales o relacionadas: país y capital…), con opción de pasar el turno al fallar.
- **El rosco, con el abecedario completo**: el ejemplo y la galería traen las 27 letras (con la Ñ; 26 en inglés), y en Contenido hay un botón **«Completar el abecedario»** que añade las letras que falten y lo ordena de la A a la Z. El generador con IA también crea el rosco completo.
- **Cámaras en todos los concursos**: nueva pieza **Cámara** en el editor visual y botón **«＋ Cámaras de los jugadores»** (una por jugador). Cada cámara puede ser un **hueco transparente** (la imagen la pone vMix u OBS debajo, con la salida «capa»), una **cámara o capturadora del ordenador** de la salida, o una **dirección de vídeo, MJPEG o foto**. Va unida a un jugador (o al que tiene el turno) con su color, su nombre y sus puntos, y se enciende el piloto «EN DIRECTO» cuando pulsa o tiene el turno. Las cámaras funcionan también en la edición Gratis.
- La galería pasa a 20 formatos (40 paquetes en español e inglés). Prueba nueva de los formatos 3.1.

## 3.0 (diciembre 2026) — PlatóLive
**Estudio de Concursos pasa a llamarse PlatóLive** y deja de ser solo para vMix.
- **Chat en directo de Twitch y YouTube** (Salidas → «Chat en directo»): el público vota escribiendo A, B, C… o 1, 2, 3 en el chat mientras la votación está abierta; cada persona cuenta una vez, igual que en el móvil. Panel «Chat en directo» en Directo con los mensajes y los votos marcados. Twitch sin cuenta; YouTube con una clave gratuita de la API de YouTube Data v3.
- **Clasificación animada a pantalla completa** (Directo → «Clasificación y piezas», paleta Ctrl+K o Companion): entra de último a primero, el líder brilla en oro y las filas se recolocan solas si cambian los puntos. También la del programa entero cuando hay rondas encadenadas.
- **Pantalla del recinto** (`/recinto`): una salida aparte para la pantalla grande del plató o la sala, con letra enorme, QR para votar siempre a mano, la votación en directo, quién ha pulsado, el marcador y el cronómetro.
- **Generador con IA** (Contenido → «Generar con IA»): a partir de un tema o de un texto pegado escribe preguntas, paneles, rosco, tablero… en el formato del concurso. Enseña lo generado para elegir qué filas añadir. Usa tu propia clave de Anthropic u OpenAI (Salidas → «Inteligencia artificial»).
- **Piezas propias en el editor visual**: textos que se rellenan solos ({episodio}, {lider}, {puntos_lider}, {votos}, {hora}, {web}), imágenes o logos, QR para votar, reloj y el chat en pantalla. Se arrastran como las demás y se encienden y apagan en directo, desde la paleta o desde Companion (`/atajo/pieza/<id>`).
- **OBS, Wirecast y mezcladores por hardware**: instrucciones en Salidas; la salida funciona como fuente Navegador de OBS (con `/salida/capa` transparente).
- **Packs de formatos** en la galería (filtro «Packs»): Navidad, Empresa, Infantil, Deportes y Bodas y fiestas, en español y en inglés. La galería pasa a 15 formatos.
- **Ediciones**: 30 días de prueba con todo; después, **Gratis** (todo funciona, con una marca de agua discreta en la salida) o **Pro / Estudio / Pase de evento** con una clave que se comprueba sin internet (Salidas → «Licencia»). Chat, IA, pantalla del recinto y piezas propias son Pro.
- **Companion**: el módulo pasa a llamarse `platolive` (los botones de `estudio-concursos` siguen valiendo) y añade clasificación y piezas propias con sus feedbacks.
- **Versión para Mac** (`npm run mac`).
- Arreglado: el color de cada jugador en el cartel de «Pulsa» se veía mezclado con magenta.
- Pruebas: nueva prueba de integración 3.0 (licencias, votos desde un Twitch de mentira, IA de mentira, clasificación, piezas y recinto).

## 2.1 (diciembre 2026) — Interfaz profesional
- **Nuevo aspecto**: colores neutros (grafito) que no compiten con el grafismo; el color se reserva para el estado, como en un control de realización: rojo = en el aire, ámbar = ensayo o activo, verde = listo, azul = acción principal. Iconos de línea en lugar de emojis.
- **Barra de estado** siempre visible: tally EN DIRECTO / ENSAYO / SIN EMISIÓN, episodio en el aire, salidas de vMix y móviles conectados, guardado y hora.
- **Buscar acción** (Ctrl+K): cualquier acción del concurso, escena, marcador, cronómetro, pulsadores, episodios y páginas, a dos teclas.
- **Directo a medida**: paneles que se pliegan u ocultan, una o dos columnas, salida a la izquierda o a la derecha y vistas rápidas (Todo, Realización, Solo concurso, Tablet). Se guarda en cada equipo.
- **Preferencias por equipo**: aspecto oscuro, claro o alto contraste; densidad compacta, normal o táctil; tamaño de la interfaz del 80 al 140 %; menú solo con iconos.
- **Bloquear** (Ctrl+L) los controles del directo para evitar clics accidentales (los pulsadores siguen funcionando).
- Las teclas de cada acción se ven en el propio botón; Alt+1…9 para ir a cada página; Esc cierra ventanas.
- Monitor de la salida con marco de tally (rojo en el aire, ámbar en ensayo).

## 2.0 (diciembre 2026)
- **Inglés**: la aplicación, la salida, los móviles de concursantes y público y la vista de presentadores, en español o en inglés (selector abajo a la izquierda). El contenido de los concursos nunca se traduce. Las plantillas nuevas salen con los textos por defecto en el idioma elegido.
- **Galería**: 10 formatos listos (quiz con pulsadores, escalera del millón, 100 personas dijeron, rueda de la suerte, panel de letras, tablero de categorías, rosco express, ¿más o menos?, ¿qué es esto? y antes o después), cada uno con su aspecto y un episodio de muestra en español y en inglés. «Ver» los prueba sin tocar nada y «Usar» los añade al proyecto. **Mi galería**: guarda tus plantillas desde Exportar y las tienes en todos tus proyectos.
- **Editor visual de piezas** (Plantillas → «Editor visual»): pantalla grande con la lista de piezas (letrero, concurso, marcador, cronómetro), posición y tamaño exactos, alinear a izquierda/centro/derecha/arriba/medio/abajo con margen seguro, mover con las flechas y visible al empezar.
- Pruebas: nueva prueba de la galería (los 20 paquetes se usan y cargan en directo) y todas las de integración en `npm test`.

## 1.4 (diciembre 2026) — Formatos completos
- **Programa con rondas encadenadas** (Directo → Escaleta → «Mismos jugadores en todo el programa»): los concursantes pasan de un concurso al siguiente con sus puntos (o empezando de cero), y tras cada concurso pueden seguir solo los N mejores. Clasificación del programa y «Empezar el programa de nuevo».
- Apuestas, comodines y desempate (de la 1.2) funcionan dentro del programa.
- **Módulo propio de Companion** (`estudio-concursos-*.tgz`): acciones para todo (pulsadores, puntos, turno, cronómetro, escaleta, votación, comodines, apuestas y las acciones del concurso cargado), feedbacks (quién pulsó con su color, turno, cronómetro, votación, ensayo), variables (nombres, puntos, cronómetro, porcentajes de votos) y botones ya hechos.
- El atajo `/atajo/estado` trae también jugadores, acciones disponibles, escaleta y programa.

## 1.3 (diciembre 2026) — A distancia
- **Enlace por internet** (Salidas → «Concursantes y público por internet»): un botón crea una dirección pública temporal con Cloudflare (gratis, sin cuenta; la primera vez descarga `cloudflared`). Sirve para concursantes que entran por vMix Call desde casa y para que el público vote con datos móviles. Por esa dirección **solo** se abren el pulsador personal de cada jugador y la votación; el panel, las salidas y el contenido piden el PIN (y sin PIN no se abren).
- Los enlaces de pulsador y el QR de la votación usan la dirección de internet cuando está encendida.
- **Hoja enlazada** en Contenido: el contenido de un episodio viene de Google Sheets (enlace compartido o publicado) o de un CSV (en internet o en el disco), a mano o cada 30 s / 1 min / 5 min. Columnas por título en cualquier orden, imágenes por nombre de archivo. Si el episodio está en directo, las correcciones se aplican al momento; si cambia el número de filas, espera a que lo confirmes.

## 1.2 (diciembre 2026) — Pulsadores
- **Pulsador en el móvil** (`/pulsador`): cada concursante abre su enlace (o el QR) y tiene un botón grande con su color. El programa sincroniza el reloj de cada móvil, espera 150 ms tras la primera pulsación y da el turno a quien pulsó antes de verdad. Bloqueo, orden con diferencias en milésimas, vibración y sonido.
- **Pulsadores USB y teclado**: asigna una tecla o un botón de mando (gamepad, pulsadores USB de concurso) a cada jugador con «Aprender».
- **Cortar a la cámara de quien pulsa**: pon la cámara de cada jugador en Contenido y usa `{camara}` en las acciones de vMix (botón «Cortar a la cámara de quien pulsa»).
- **Simulador de vMix** en Salidas: ensaya todas las acciones de vMix sin tener vMix delante y ve qué cámara saldría.
- Tarjeta **Pulsadores** en Directo: armar, desarmar, «Fallo: rearmar sin…», orden, móviles conectados. Todo se puede deshacer.
- **Votación del público** con QR, **apuestas**, **comodines** (50:50, Público…) y **desempate**, también con atajos HTTP.

## 1.1 (diciembre 2026)
- Salida mucho más ligera: el brillo de las bombillas, el halo de la casilla iluminada, los pulsos y el reflejo del letrero ya no repintan la pantalla en cada fotograma, y los focos van con el desenfoque ya hecho. En la revisión completa la salida pasa de 17–36 a 49–61 imágenes por segundo en el mismo equipo de pruebas, y el trabajo del procesador baja de ~27 % a ~8 %.
- Nuevo concurso: **Respuestas ocultas** («100 personas dijeron»), con X de fallo y teclas 1–8.
- **Vista para presentadores** (`/presentador`): chuleta de solo lectura en tablet o móvil con la respuesta correcta, el marcador y el tiempo.
- **Pegar desde hoja de cálculo** en Contenido (Excel, Google Sheets o CSV) con vista previa, y descarga en CSV.
- Campo de texto largo en Contenido.

## 1.0 (diciembre 2026)
- Copias automáticas (diaria, antes de importar y antes de restaurar) y restauración desde Inicio.
- Proyecto entero en un archivo `.estudio` (copia de seguridad o traslado a otro ordenador).
- Proyecto de ejemplo al primer arranque, con un concurso de cada tipo e ilustraciones propias.
- Robustez: una acción con error se descarta sin parar el directo; la salida se reconstruye sola si falla al dibujar; registro en `Proyectos/registro.log`; aviso si el programa ya está abierto.
- PIN opcional para tablets y otros equipos (las salidas de vMix nunca lo piden).
- Página de Ayuda y atajos de teclado con la tecla `?`.
- Borrar proyecto (va a `Proyectos/_papelera`).
- Manual en PDF con capturas.
- Pruebas de resistencia: 36.000 acciones al azar sin errores.

## 0.3
- Rosco de letras, mando MIDI, exportar/importar plantillas (`.concurso`), escaleta.

## 0.2
- Tablero de categorías, más o menos, foto que se revela, atajos HTTP para Stream Deck, ajuste de posición y tamaño.

## 0.1
- Servidor local, motor, paneles, ruleta, preguntas, panel de letras, editor, directo y salidas para vMix.
