## PlatóLive

Controla **PlatóLive** (concursos de televisión para vMix, OBS y cualquier mezclador) desde Companion / Stream Deck.

**Configuración**
- **IP**: la del ordenador donde corre PlatóLive (`127.0.0.1` si es el mismo).
- **Puerto**: 8770.
- **PIN**: solo si lo has puesto en el programa y Companion está en otro ordenador.

**Acciones**: presentar, deshacer, escena, pantalla dividida, marcador, cronómetro, rótulos, escaleta (siguiente / anterior), pulsadores (armar, rearmar sin el que falló, pulsar por un jugador), puntos y turno, votación del público, comodines, apuestas, desempate, **clasificación a pantalla completa**, **piezas propias** (poner / quitar) y **cualquier acción del concurso cargado** (se rellena sola). Y «Atajo libre» para cualquier dirección `/atajo/...`.

**Feedbacks**: pulsador armado, quién pulsó primero (con su color), turno, cronómetro en marcha, votación abierta, modo ensayo, escena, clasificación en pantalla, pieza propia en pantalla, acción del concurso disponible.

**Variables**: `$(concursos:episodio)`, `$(concursos:crono)`, `$(concursos:ganador)`, `$(concursos:turno)`, `$(concursos:nombre_1)`…`$(concursos:puntos_8)`, `$(concursos:escaleta)`, `$(concursos:votos_total)`, `$(concursos:votacion_1)`…
