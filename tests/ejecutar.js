#!/usr/bin/env node
'use strict';
/* Comando único de pruebas de PlatóLive.
 *
 *   node tests/ejecutar.js --rapido     unidad + módulos + inventario (< 30 s): en cada cambio
 *   node tests/ejecutar.js --completo   todo menos la prueba de resistencia (lo que hace `npm test`)
 *   node tests/ejecutar.js --soak       la prueba de resistencia de 4 horas (tests/rendimiento/soak.js)
 *   Opciones: --solo=texto (solo los pasos cuyo nombre lo contenga) · --detalle (muestra la salida de cada paso)
 *
 * Termina con código 0 si todo pasa y 1 si algo falla, después de un resumen legible.
 */
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const T = __dirname, RAIZ = path.join(T, '..');
const args = process.argv.slice(2), tiene = a => args.includes(a);
const modo = tiene('--soak') ? 'soak' : tiene('--completo') ? 'completo' : 'rapido';
const solo = (args.find(a => a.startsWith('--solo=')) || '').slice(7), detalle = tiene('--detalle');

const lista = d => { try { return fs.readdirSync(path.join(T, d)).filter(f => /\.test\.js$/.test(f)).sort().map(f => path.join(d, f)); } catch (e) { return []; } };
const esNodeTest = f => /require\(['"]node:test['"]\)/.test(fs.readFileSync(path.join(T, f), 'utf8'));
const usaCompartido = f => /process\.env\.PUERTO/.test(fs.readFileSync(path.join(T, f), 'utf8'));
const paso = f => ({ nombre: f, cmd: esNodeTest(f) ? ['--test', path.join(T, f)] : [path.join(T, f)] });

const pasos = [{ nombre: 'inventario al día', cmd: [path.join(T, 'utilidades/inventario.js'), '--comprobar'] }];
if (modo !== 'soak') {
  pasos.push(...lista('unit').map(paso), ...lista('modulos').map(paso));
  if (modo === 'completo') {
    pasos.push({ nombre: 'integracion/compartido.js (' + lista('integracion').filter(usaCompartido).length + ' pruebas con un servidor)', cmd: [path.join(T, 'integracion/compartido.js')] });
    pasos.push(...lista('integracion').filter(f => !usaCompartido(f)).map(paso), ...lista('e2e').map(paso), ...lista('caos').map(paso), ...lista('rendimiento').map(paso));
  }
} else {
  const soak = path.join(T, 'rendimiento/soak.js');
  if (!fs.existsSync(soak)) { console.error('La prueba de resistencia (tests/rendimiento/soak.js) aún no existe: llega con la Fase 5.'); process.exit(2); }
  pasos.push({ nombre: 'soak 4 h', cmd: [soak] });
}

const correr = p => new Promise(ok => {
  const t0 = Date.now(), pr = spawn(process.execPath, p.cmd, { cwd: RAIZ, env: Object.assign({ PLATOLIVE_FUZZ_N: modo === 'rapido' ? '500' : '10000' }, modo === 'rapido' ? { PLATOLIVE_RAPIDO: '1' } : {}, process.env) });
  let out = ''; const g = d => { out += d; if (detalle) process.stdout.write(d); };
  pr.stdout.on('data', g); pr.stderr.on('data', g);
  pr.on('close', code => ok({ p, code, ms: Date.now() - t0, out }));
});

(async () => {
  const sel = pasos.filter(p => !solo || p.nombre.includes(solo)), res = [], t0 = Date.now(); let totTodo = 0;
  console.log(`PlatóLive · pruebas en modo ${modo} · ${sel.length} pasos\n`);
  // En --rapido los pasos (unidad y módulos, sin servidor ni temporizadores reales) van de dos en dos para caber en 30 s
  const hilos = modo === 'rapido' ? Math.max(1, Math.min(2, require('os').cpus().length)) : 1, enCurso = [];
  const lanzar = p => { const pr = correr(p).then(r => { enCurso.splice(enCurso.indexOf(pr), 1); return r; }); enCurso.push(pr); return pr; };
  const resultados = [];
  for (const p of sel) { if (enCurso.length >= hilos) await Promise.race(enCurso); resultados.push(lanzar(p)); }
  for (const pr of resultados) {
    const r = await pr; res.push(r); const p = r.p;
    const nTest = (r.out.match(/^# pass (\d+)/m) || [])[1], nTodo = Number((r.out.match(/^# todo (\d+)/m) || [])[1] || 0), nOk = (r.out.match(/^OK/gm) || []).length; totTodo += nTodo;
    console.log(`${r.code === 0 ? ' ✓' : ' ✗'} ${p.nombre.padEnd(62)} ${(r.ms / 1000).toFixed(1).padStart(6)} s${nTest ? `  ${nTest} pruebas` : nOk ? `  ${nOk} OK` : ''}${nTodo ? ` · ${nTodo} hallazgos abiertos` : ''}`);
    if (r.code !== 0 && !detalle) console.log(r.out.split('\n').filter(l => /not ok|Error|assert|FALLA|esperado|expected|actual|✗/i.test(l)).slice(0, 25).map(l => '     │ ' + l).join('\n') || r.out.slice(-2000));
  }
  const malos = res.filter(r => r.code !== 0);
  console.log(`\n${malos.length ? '✗ FALLAN ' + malos.length + ' de ' + res.length : '✓ Todo bien: ' + res.length + ' pasos'} en ${((Date.now() - t0) / 1000).toFixed(1)} s${totTodo ? ` · ${totTodo} pruebas de hallazgos abiertos (todo), ver docs/calidad/` : ''}`);
  if (malos.length) console.log('Repite uno con detalle: node tests/ejecutar.js --' + modo + ' --detalle --solo=' + JSON.stringify(malos[0].p.nombre.split(' ')[0]));
  process.exit(malos.length ? 1 : 0);
})();
