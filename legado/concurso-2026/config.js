/* =========================================================================
   CONFIGURACIÓN DEL CONCURSO (EJEMPLO)
   No hace falta editar este archivo a mano:
   abre index.html → PREPARAR FOTOS, arrastra las fotos y pulsa
   "Guardar config.js". Este archivo se sustituirá por el nuevo.
   ========================================================================= */

window.CONCURSO = {
  titulo: "¿En qué orden pasó?",
  subtitulo: "2026",

  // "ca" -> 1r, 2n, 3r, 4t, 5è ...   |   "es" -> 1º, 2º, 3º ...
  formatoOrdinal: "ca",

  mostrarTitulo: true,   // texto debajo de cada foto
  mostrarFecha: true,    // la fecha aparece en el panel al revelarlo
  sonido: true,          // "ding" al revelar (sale por el audio de la entrada de vMix)
  fondoTransparente: false, // true = solo los gráficos, para ponerlo encima de otra imagen

  // Cambia este número para barajar las fotos de otra manera en pantalla.
  semilla: 2026,

  // OPCIONAL: fija tú el orden en pantalla. Números = posición cronológica.
  // Ejemplo con 8 fotos: ordenTablero: [5, 2, 8, 1, 7, 3, 6, 4],
  ordenTablero: null,

  // Pantalla dividida: invitado · concurso · presentadores (se edita en PREPARAR)
  diseno: "completo",
  estiloRotulo: "neon",
  triptico: {
    invitado: { etiqueta: "Invitado", nombre: "Nombre del invitado", detalle: "Descripción del invitado", foto: "" },
    presentadores: { etiqueta: "Presentan", ventanas: 1, personas: [
      { nombre: "Presentador/a", detalle: "Presenta", foto: "" },
      { nombre: "", detalle: "", foto: "" } ] }
  },

  fotos: [
    { titulo: "Acontecimiento 1", imagen: "fotos/01.jpg", fecha: "Enero" },
    { titulo: "Acontecimiento 2", imagen: "fotos/02.jpg", fecha: "Febrero" },
    { titulo: "Acontecimiento 3", imagen: "fotos/03.jpg", fecha: "Abril" },
    { titulo: "Acontecimiento 4", imagen: "fotos/04.jpg", fecha: "Mayo" },
    { titulo: "Acontecimiento 5", imagen: "fotos/05.jpg", fecha: "Julio" },
    { titulo: "Acontecimiento 6", imagen: "fotos/06.jpg", fecha: "Agosto" },
    { titulo: "Acontecimiento 7", imagen: "fotos/07.jpg", fecha: "Octubre" },
    { titulo: "Acontecimiento 8", imagen: "fotos/08.jpg", fecha: "Noviembre" }
  ]
};
