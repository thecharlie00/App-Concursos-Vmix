// node --test: escritura atómica (sobrevive a kill -9 a mitad) y migración de un proyecto de la 3.13 a la 3.15
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const { Almacen } = require('../../server/almacen');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'platolive-'));

test('proyecto.json sigue siendo JSON válido tras matar el proceso con kill -9 mientras escribe', async () => {
  const dir = tmp(), f = path.join(dir, 'proyecto.json');
  // Un proceso hijo reescribe sin parar un JSON grande (≈ 2 MB) con escribirJSON; lo matamos de golpe varias veces
  const hijo = `
    const { Almacen } = require(${JSON.stringify(path.resolve(__dirname, '../../server/almacen'))});
    const A = new Almacen(${JSON.stringify(dir)}); let n = 0; const relleno = 'x'.repeat(2000);
    const filas = Array.from({ length: 1000 }, (_, i) => ({ i, relleno }));
    process.stdout.write('listo\\n');
    for (;;) { n++; A.escribirJSON(${JSON.stringify(f)}, { n, filas }, n % 2 === 0); }`;
  for (let vuelta = 0; vuelta < 5; vuelta++) {
    const p = spawn(process.execPath, ['-e', hijo], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise(r => p.stdout.once('data', r));
    await new Promise(r => setTimeout(r, 60 + Math.random() * 120));
    p.kill('SIGKILL'); await new Promise(r => p.once('exit', r));
    if (fs.existsSync(f)) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); assert.equal(j.filas.length, 1000, 'nunca a medias'); }
  }
  assert.ok(fs.existsSync(f), 'llegó a escribirse');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('un proyecto de la 3.13 (sin transiciones) se abre con transiciones vacías', () => {
  const dir = tmp(), A = new Almacen(dir), id = A.crear('Viejo');
  const f = path.join(dir, id, 'proyecto.json'), p = JSON.parse(fs.readFileSync(f, 'utf8')); delete p.transiciones; fs.writeFileSync(f, JSON.stringify(p));
  A.abrir(id); assert.deepEqual(A.proyecto.transiciones, []);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('las transiciones de la 3.14 (sin schema) se migran al abrir', () => {
  const dir = tmp(), A = new Almacen(dir), id = A.crear('De la 3.14');
  const f = path.join(dir, id, 'proyecto.json'), p = JSON.parse(fs.readFileSync(f, 'utf8'));
  p.transiciones = [{ id: 'trabc', nombre: 'Antigua', duracionTotal: 1010, pistas: [{ id: 'p1', objetivo: 'mundo' }], keyframes: [{ pistaId: 'p1', tiempoMs: 333, propiedad: 'opacidad', valor: 0.5 }], eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:ding', fadeMs: 200 }] }];
  fs.writeFileSync(f, JSON.stringify(p));
  A.abrir(id); const t = A.proyecto.transiciones[0];
  assert.equal(t.schema, 1); assert.equal(t.id, 'trabc', 'conserva el id'); assert.equal(t.duracionTotal, 1020, 'cuantizada a 50 fps (1010 → 1020)');
  assert.equal(t.keyframes[0].tiempoMs, 340); assert.equal(t.eventosAudio[0].fadeInMs, 200); assert.equal(t.alAbortar, 'saltarAlFinal');
  fs.rmSync(dir, { recursive: true, force: true });
});
