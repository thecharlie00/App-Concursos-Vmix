// Contenido desde una hoja: CSV local y por HTTP (como Google Sheets), títulos en otro orden, y protección del episodio en directo
const assert = require('assert'), fs = require('fs'), http = require('http'), os = require('os'), path = require('path');
const T = require('../../server/tabla'); const B = 'http://localhost:' + (process.env.PUERTO || 8770);
const j = async (u, o = {}) => { const r = await fetch(B + u, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o)); return Object.assign(await r.json(), { _s: r.status }); };
(async () => {
  assert.strictEqual(T.urlDescarga('https://docs.google.com/spreadsheets/d/ABC_1-x/edit#gid=123'), 'https://docs.google.com/spreadsheets/d/ABC_1-x/export?format=csv&gid=123');
  assert.strictEqual(T.urlDescarga('https://docs.google.com/spreadsheets/d/ABC/edit?usp=sharing'), 'https://docs.google.com/spreadsheets/d/ABC/export?format=csv&gid=0');
  assert.strictEqual(T.urlDescarga('https://docs.google.com/spreadsheets/d/e/2PACX/pubhtml?gid=1'), 'https://docs.google.com/spreadsheets/d/e/2PACX/pub?output=csv');
  const csv = path.join(os.tmpdir(), 'preg.csv');
  fs.writeFileSync(csv, 'Correcta,Pregunta,A,B,C,D\nb,"¿Capital de Francia?",Roma,París,Berlín,Lisboa\nA,"Dos, más dos",4,5,6,7\n');
  let srv = 'Pregunta;A;B;C;D;Correcta\n¿Uno?;1;2;3;4;a\n';
  const h = http.createServer((q, r) => { r.writeHead(200, { 'Content-Type': 'text/csv' }); r.end(srv); }).listen(0); await new Promise(r => h.on('listening', r));
  const p = await j('/api/proyecto'); const ep = p.episodios.find(e => /Preguntas/.test(e.nombre));
  ep.fuente = { url: csv, cada: 0 }; await j('/api/proyecto', { method: 'PUT', body: JSON.stringify(p) });
  let r = await j('/api/fuente/sincronizar', { method: 'POST', body: JSON.stringify({ episodio: ep.id }) });
  assert.ok(r.ok && r.filas === 2, JSON.stringify(r));
  let q = (await j('/api/proyecto')).episodios.find(e => e.id === ep.id);
  assert.deepStrictEqual([q.contenido.items[0].correcta, q.contenido.items[0].b, q.contenido.items[1].pregunta, q.contenido.items[1].correcta], ['b', 'París', 'Dos, más dos', 'a']);
  // por HTTP y en directo: si cambia el número de filas, queda pendiente salvo que se fuerce
  q.fuente.url = 'http://localhost:' + h.address().port + '/hoja.csv'; const p2 = await j('/api/proyecto'); p2.episodios.find(e => e.id === ep.id).fuente = q.fuente; await j('/api/proyecto', { method: 'PUT', body: JSON.stringify(p2) });
  await j('/api/directo/cargar', { method: 'POST', body: JSON.stringify({ episodio: ep.id }) });
  r = await j('/api/fuente/sincronizar', { method: 'POST', body: JSON.stringify({ episodio: ep.id }) }); assert.ok(r.pendiente, 'pendiente en directo');
  assert.strictEqual((await j('/api/proyecto')).episodios.find(e => e.id === ep.id).contenido.items.length, 2);
  r = await j('/api/fuente/sincronizar', { method: 'POST', body: JSON.stringify({ episodio: ep.id, forzar: true }) }); assert.ok(r.cambiado && r.filas === 1);
  // misma cantidad de filas: se aplica en directo sin reiniciar (corrección de una errata)
  srv = 'Pregunta;A;B;C;D;Correcta\n¿Uno corregido?;1;2;3;4;a\n';
  r = await j('/api/fuente/sincronizar', { method: 'POST', body: JSON.stringify({ episodio: ep.id }) }); assert.ok(r.cambiado && !r.pendiente);
  // errores claros
  srv = '<!DOCTYPE html><html>login</html>'; r = await j('/api/fuente/sincronizar', { method: 'POST', body: JSON.stringify({ episodio: ep.id }) }); assert.ok(r._s === 400 && /página/.test(r.error));
  h.close(); console.log('OK: contenido desde hoja (CSV, Google Sheets, en directo)'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
