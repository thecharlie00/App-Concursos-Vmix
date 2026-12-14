// Galería: todos los paquetes de serie se pueden usar y su episodio carga en directo
const assert = require('assert'); const B = 'http://localhost:' + (process.env.PUERTO || 8770);
const j = async (u, o = {}) => (await fetch(B + u, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o))).json();
(async () => {
  const g = (await j('/api/galeria')).plantillas.filter(x => x.origen === 'serie'); assert.ok(g.length >= 18, 'hay galería');
  for (const x of g) {
    const r = await j('/api/galeria/usar', { method: 'POST', body: JSON.stringify({ archivo: x.archivo, tema: false }) }); assert.ok(r.plantilla, x.archivo + ' ' + JSON.stringify(r));
    const p = await j('/api/proyecto'), ep = p.episodios.find(e => e.plantillaId === r.plantilla); assert.ok(ep && ep.contenido.items.length === x.items, x.archivo);
    await j('/api/directo/cargar', { method: 'POST', body: JSON.stringify({ episodio: ep.id }) }); const e = await j('/atajo/estado'); assert.strictEqual(e.modulo, x.modulo);
    if ((ep.contenido.items[0] || {}).imagen) { const rec = p.recursos.find(rr => rr.id === ep.contenido.items[0].imagen); assert.ok(rec, 'imagen importada ' + x.archivo); }
  }
  const pr = await j('/api/proyecto'), pl = pr.plantillas[pr.plantillas.length - 1];
  const s = await j('/api/galeria/guardar', { method: 'POST', body: JSON.stringify({ plantilla: pl.id, descripcion: 'prueba' }) }); assert.ok(s.ok);
  assert.ok((await j('/api/galeria')).plantillas.some(x => x.archivo === s.archivo && x.descripcion === 'prueba'));
  await j('/api/galeria/borrar', { method: 'POST', body: JSON.stringify({ archivo: s.archivo }) });
  assert.ok(!(await j('/api/galeria')).plantillas.some(x => x.archivo === s.archivo));
  console.log(`OK: galería (${g.length} paquetes usados y cargados, guardar y quitar la propia)`); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
