// Crea plantillas y episodios de prueba para los 4 módulos por la API
const B = 'http://localhost:8770';
const j = async (u, o = {}) => { const r = await fetch(B + u, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o)); return r.json(); };
(async () => {
  const mods = (await j('/api/modulos')).modulos;
  const p = await j('/api/proyecto');
  p.nombre = 'Descubriendo Leyendas (prueba)';
  const jug = [{ nombre: 'Txabi', color: '#ff3d63' }, { nombre: 'Plató', color: '#3d6bff' }];
  for (const [id, m] of Object.entries(mods)) {
    const pl = { id: 'pl_' + id, nombre: m.nombre, modulo: id, reglas: {}, escena: { titulo: id === 'paneles' ? '¿En qué orden pasó?' : m.nombre, subtitulo: '2026', mostrarTitulo: true, mostrarMarcador: id !== 'paneles', mostrarCrono: id === 'preguntas', diseno: 'completo', ventanas: { invitado: { etiqueta: 'Invitado', foto: '' }, presentadores: { etiqueta: 'Presentan', foto: '' } } }, sonidos: {}, vmix: [] };
    p.plantillas.push(pl);
    p.episodios.push({ id: 'ep_' + id, nombre: 'Prueba ' + m.nombre, plantillaId: pl.id, contenido: JSON.parse(JSON.stringify(m.ejemplo)), jugadores: id === 'paneles' ? [] : jug, rotulos: { invitado: { nombre: 'Txabi Franquesa', detalle: 'Invitado' }, presentador: { nombre: 'Carlos', detalle: 'Presenta' } }, crono: { segundos: 30 } });
  }
  console.log(await j('/api/proyecto', { method: 'PUT', body: JSON.stringify(p) }));
})();
