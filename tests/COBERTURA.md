# Matriz de cobertura por acción

Generada por `tests/modulos/matriz.test.js`. ✓ comprobado · ✗ falla (ver nota y docs/calidad/FASE-2.md) · · el explorador al azar no llega: cubierta con un guion en tests/modulos/huecos.test.js · ⏱ con temporizador en marcha (retomar se prueba en tests/modulos/reloj.test.js y reinicio315) · ≈ diferencia por diseño (ver nota) · — no aplica (se ofrece desde el principio o no es un botón).

El permiso por papel no es por acción sino por canal: `tests/integracion/seguridad.test.js` (PL-001).

| concurso | acción | feliz | inválida | fase | deshacer | retomar | nota |
|---|---|---|---|---|---|---|---|
| ahorcado | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| ahorcado | `fallaResolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ahorcado | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ahorcado | `letra` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ahorcado | `quitarFallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ahorcado | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ahorcado | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ahorcado | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| apuesta | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| apuesta | `mostrarPregunta` | ✓  | ✓  | —  | ✓  | ✓  |  |
| apuesta | `mostrarRespuesta` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| apuesta | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| apuesta | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| bomba | `acierto` | ✓  | ✓  | ✓  | ✓  | ⏱  |  |
| bomba | `boom` | ✓  | ✓  | —  | ✓  | ✓  |  |
| bomba | `encender` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| bomba | `fallo` | ✓  | ✓  | ✓  | ✓  | ⏱  |  |
| bomba | `nueva` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| bomba | `pausar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| bomba | `portador` | ✓  | ✓  | —  | ✓  | ✓  |  |
| bomba | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cadena | `acierto` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cadena | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| cadena | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cadena | `pasar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cadena | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cadena | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cajas | `abrir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cajas | `abrirPropia` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| cajas | `cambiar` | ·  | —  | —  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| cajas | `elegir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cajas | `llamar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| cajas | `noTrato` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| cajas | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cajas | `trato` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| categorias | `anterior` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.vivos.0: undefined → true; estado.mod.vivos.1: undefined → true; estado.mod.vivos.2: undefined → true |
| categorias | `fuera` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| categorias | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| categorias | `revivir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| categorias | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| categorias | `turno` | ✓  | ✓  | —  | ✓  | ✓  |  |
| categorias | `vale` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| cifra | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| cifra | `apuesta` | ✓  | ✓  | —  | ✓  | ✓  |  |
| cifra | `quitarApuesta` | ·  | —  | —  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| cifra | `reiniciar` | ·  | —  | —  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| cifra | `revelar` | ·  | —  | ✓  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| cifra | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| conexiones | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| conexiones | `comprobar` | ·  | —  | ✓  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| conexiones | `limpiar` | ·  | —  | ✓  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| conexiones | `marcar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| conexiones | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| conexiones | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| conexiones | `siguiente` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| dados | `acierto` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| dados | `fallo` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| dados | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| dados | `tirar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| diferencias | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| diferencias | `encontrar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| diferencias | `mostrarTodas` | ✓  | ✓  | —  | ✓  | ✓  |  |
| diferencias | `quitar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| diferencias | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| diferencias | `siguiente` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| duelo | `acierto` | ✓  | ✓  | ✓  | ✓  | ⏱  |  |
| duelo | `aviso` | ✓  | ✓  | —  | —  | ⏱  | solo eventos (ultimos), sin cambio de estado |
| duelo | `cambiarTurno` | ✓  | ✓  | —  | ✓  | ✓  |  |
| duelo | `empezar` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| duelo | `pareja` | ·  | —  | —  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| duelo | `pasar` | ✓  | ✓  | ✓  | ✓  | ⏱  |  |
| duelo | `pausar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| duelo | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| duelo | `saltar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| duelo | `segundos` | ✓  | ✓  | —  | ✓  | ✓  |  |
| duelo | `tiempo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| encuesta | `abrir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| encuesta | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| encuesta | `apuesta` | ✓  | ✓  | —  | ✓  | ✓  |  |
| encuesta | `cerrar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| encuesta | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| encuesta | `revelar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| encuesta | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| escalera | `c50` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| escalera | `deshacerFin` | ·  | —  | —  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| escalera | `devolverComodin` | ·  | —  | —  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| escalera | `elegir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| escalera | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| escalera | `llamada` | ✓  | ✓  | ✓  | ✓  | ⏱  |  |
| escalera | `mostrar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| escalera | `plantarse` | ·  | —  | ✓  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| escalera | `publico` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| escalera | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| escalera | `revelar` | ·  | —  | ✓  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| escalera | `subir` | ·  | —  | ✓  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| flota | `acierto` | ✓  | ✓  | —  | ✓  | ✓  |  |
| flota | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| flota | `disparar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| flota | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| flota | `mostrarBarcos` | ✓  | ✓  | —  | ✓  | ✓  |  |
| flota | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| flota | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| hueco | `acierto` | ✓  | ✓  | —  | ✓  | ✓  |  |
| hueco | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| hueco | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| hueco | `pista` | ✓  | ✓  | —  | ✓  | ✓  |  |
| hueco | `reabrir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| hueco | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| hueco | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intro | `anterior` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.parado: undefined → false |
| intro | `escuchar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intro | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intro | `mas` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intro | `parar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intro | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intro | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intro | `siguiente` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.parado: undefined → false |
| intruso | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| intruso | `elegir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intruso | `mostrar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intruso | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| intruso | `revelar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| intruso | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| letras | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| letras | `letra` | ✓  | ✓  | —  | ✓  | ✓  |  |
| letras | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| letras | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| letras | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| lista | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| lista | `destapar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| lista | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| lista | `rendirse` | ✓  | ✓  | —  | ✓  | ✓  |  |
| lista | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| lista | `tapar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| logo | `aclarar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| logo | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| logo | `fallo` | ✓  | ✓  | —  | —  | ✓  | solo eventos (fallo), sin cambio de estado |
| logo | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| logo | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| logo | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mapa | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| mapa | `borrar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mapa | `marcar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mapa | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mapa | `revelar` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.fase: "marcando" → "revelado" |
| mapa | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| masomenos | `anterior` | ✓  | ✓  | —  | ✓  | ✓  |  |
| masomenos | `mas` | ✓  | ✓  | —  | ✓  | ✓  |  |
| masomenos | `menos` | ✓  | ✓  | —  | ✓  | ✓  |  |
| masomenos | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| masomenos | `revelar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| masomenos | `siguiente` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| mezcla | `acierto` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mezcla | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| mezcla | `quitar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mezcla | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mezcla | `separar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mezcla | `siguiente` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| mimica | `acierto` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| mimica | `actor` | ✓  | ✓  | —  | ✓  | ✓  |  |
| mimica | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| mimica | `empezar` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| mimica | `pasar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| mimica | `reiniciar` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| mimica | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ordena | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| ordena | `colocar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ordena | `comprobar` | ·  | —  | ✓  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| ordena | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ordena | `limpiar` | ✓  | ✓  | —  | —  | ✓  | solo eventos (quita), sin cambio de estado |
| ordena | `quitar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| ordena | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ordena | `siguiente` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| ordena | `solucion` | ✓  | ✓  | —  | ✓  | ✓  |  |
| paneles | `iluminar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| paneles | `ordenar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| paneles | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| paneles | `revelar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| paneles | `revelarTodas` | ✓  | ✓  | —  | ✓  | ✓  |  |
| paneles | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| paneles | `tapar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| parejas | `barajar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| parejas | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| parejas | `tapar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| parejas | `voltear` | ✓  | ✓  | —  | ✓  | ✓  |  |
| pistas | `acierto` | ✓  | ✓  | —  | ✓  | ✓  |  |
| pistas | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| pistas | `fallo` | ✓  | ✓  | —  | —  | ✓  | solo eventos (fallo), sin cambio de estado |
| pistas | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| pistas | `pista` | ✓  | ✓  | —  | ✓  | ✓  |  |
| pistas | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| pistas | `revelar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| pistas | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| preguntas | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| preguntas | `cincuenta` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.quitadas.0: undefined → "c"; estado.mod.quitadas.1: undefined → "d"; estado.mod.usados50: false → true |
| preguntas | `elegir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| preguntas | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| preguntas | `mostrarOpciones` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.fase: "oculta" → "opciones" |
| preguntas | `mostrarPregunta` | ✓  | ✓  | —  | ✓  | ✓  |  |
| preguntas | `ocultar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| preguntas | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| preguntas | `revelar` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.fase: "oculta" → "resuelta" |
| preguntas | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| publico | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| publico | `elegir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| publico | `mostrar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| publico | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| publico | `revelar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| publico | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rara | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| rara | `empezar` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| rara | `quitar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rara | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rara | `responder` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rara | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rara | `terminar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rara | `texto` | ·  | —  | —  | —  | —  | hueco: el explorador no encuentra un estado donde haga algo |
| respuestas | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| respuestas | `fallo` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| respuestas | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| respuestas | `mostrarPregunta` | ✓  | ✓  | —  | ✓  | ✓  |  |
| respuestas | `quitarFallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| respuestas | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| respuestas | `revelar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| respuestas | `revelarTodas` | ✓  | ✓  | —  | ✓  | ✓  |  |
| respuestas | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| revelado | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| revelado | `descubrir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| revelado | `fallo` | ✓  | ✓  | —  | —  | ✓  | solo eventos (fallo), sin cambio de estado |
| revelado | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| revelado | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| revelado | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| riesgo | `acierto` | ✓  | ✓  | —  | ✓  | ✓  |  |
| riesgo | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| riesgo | `plantarse` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| riesgo | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| riesgo | `saltar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rosco | `acierto` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rosco | `empezar` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| rosco | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rosco | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rosco | `pasa` | ✓  | ✓  | —  | ✓  | ✓  |  |
| rosco | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| ruleta | `girar` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| ruleta | `girarA` | ✓  | ✓  | —  | ✓  | ⏱  |  |
| ruleta | `parar` | ✓  | ✓  | —  | ≈  | ✓  | deshacer: deshacer tras parar la ruleta no vuelve a dejarla girando: limpiarTransitorios termina los giros a medias (motor.js), a propósito |
| ruleta | `reiniciar` | ✓  | ✓  | ✓  | —  | ✓  | solo eventos (reinicio), sin cambio de estado |
| silueta | `aclarar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| silueta | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| silueta | `fallo` | ✓  | ✓  | —  | —  | ✓  | solo eventos (fallo), sin cambio de estado |
| silueta | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| silueta | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| silueta | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| sonido | `anterior` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.parado: undefined → false |
| sonido | `escuchar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| sonido | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| sonido | `mas` | ✓  | ✓  | —  | ✓  | ✓  |  |
| sonido | `parar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| sonido | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| sonido | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| sonido | `siguiente` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.parado: undefined → false |
| tablero | `abrir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| tablero | `acierto` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| tablero | `cerrar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| tablero | `devolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| tablero | `fallo` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| tablero | `mostrarRespuesta` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| tablero | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| tresenraya | `abrir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| tresenraya | `acierto` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| tresenraya | `cerrar` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| tresenraya | `fallo` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| tresenraya | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| tresenraya | `turno` | ✓  | ✓  | —  | ✓  | ✓  |  |
| tresenraya | `vaciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| vf | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| vf | `falso` | ✓  | ✓  | —  | ✓  | ✓  |  |
| vf | `ir` | ✓  | ✓  | —  | ✓  | ✓  |  |
| vf | `pasar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| vf | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| vf | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |
| vf | `verdadero` | ✓  | ✓  | —  | ✓  | ✓  |  |
| voz | `anterior` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.parado: undefined → false |
| voz | `escuchar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| voz | `fallo` | ✓  | ✓  | —  | ✓  | ✓  |  |
| voz | `mas` | ✓  | ✓  | —  | ✓  | ✓  |  |
| voz | `parar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| voz | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| voz | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| voz | `siguiente` | ✓  | ✓  | ✗  | ✓  | ✓  | fase: cambia el estado sin estar ofrecida: estado.mod.parado: undefined → false |
| zoom | `aclarar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| zoom | `anterior` | ✓  | ✓  | ✓  | ✓  | ✓  |  |
| zoom | `fallo` | ✓  | ✓  | —  | —  | ✓  | solo eventos (fallo), sin cambio de estado |
| zoom | `reiniciar` | ✓  | ✓  | —  | ✓  | ✓  |  |
| zoom | `resolver` | ✓  | ✓  | —  | ✓  | ✓  |  |
| zoom | `siguiente` | ✓  | ✓  | —  | ✓  | ✓  |  |

Total: 296 acciones · feliz 282 · inválida 282 · fase 75 · deshacer 273 · retomar 266
