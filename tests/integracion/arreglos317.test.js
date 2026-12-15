'use strict';
// 3.17 · Regresión de los arreglos que pasan por el servidor: renovar enlaces de pulsador (PL-012), modo seguro y
// rehacer por atajo (PL-056, PL-019), acción apagada por atajo (PL-017), renombrar en directo (PL-039), bloqueo
// optimista (PL-010) y proyecto de una versión más nueva (PL-052).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { arrancar, espera } = require('../utilidades/servidor');
const WS = require('ws');

test('arreglos 3.17 por el servidor', { timeout: 90e3 }, async t => {
  const S = await arrancar(); await S.sembrar();
  try {
    const P0 = await S.get('/api/proyecto'), ep = P0.episodios.find(e => /preguntas/i.test(e.plantillaId + e.nombre)) || P0.episodios[0];
    await S.post('/api/directo/cargar', { episodio: ep.id }); await espera(300);

    await t.test('PL-012 · «Renovar enlaces»: el QR de antes deja de valer y el nuevo sí vale', async () => {
      const viejo = new URL((await S.get('/api/pulsadores/enlaces?base=' + encodeURIComponent(S.base))).enlaces[0].url).searchParams.get('k');
      const r = await S.post('/api/pulsadores/renovar', {}); assert.equal(r.ok, true);
      const nuevo = new URL((await S.get('/api/pulsadores/enlaces?base=' + encodeURIComponent(S.base))).enlaces[0].url).searchParams.get('k');
      assert.notEqual(nuevo, viejo);
      // desde la red (X-Forwarded-For): en local todo está autorizado y no se miraría la clave
      const prueba = async k => { const w = new WS(`ws://127.0.0.1:${S.puerto}/ws?rol=pulsador&j=0&k=${k}`, { headers: { 'X-Forwarded-For': '192.168.1.70' } }), msgs = []; w.on('message', d => msgs.push(JSON.parse(d))); w.on('error', () => { }); await espera(500); const ok = w.readyState === 1 && !msgs.some(m => m.t === 'aviso' && /no es válido/.test(m.texto)); w.close(); return ok; };
      assert.equal(await prueba(viejo), false, 'el enlace viejo ya no entra'); assert.equal(await prueba(nuevo), true, 'el nuevo sí');
    });

    await t.test('PL-056 / PL-019 · atajos de modo seguro y rehacer', async () => {
      assert.equal((await S.post('/atajo/seguro/on', {})).ok, true); assert.equal((await S.get('/api/directo/estado')).estado.seguro, true);
      const r = await S.pedir('/atajo/puntos/0/100', { method: 'POST', body: '{}' }); assert.equal(r.status, 409, 'en modo seguro no se juega');
      await S.post('/atajo/seguro/off', {}); assert.equal((await S.get('/api/directo/estado')).estado.seguro, false);
      const p0 = (await S.get('/api/directo/estado')).estado.marcador.puntos[0];
      await S.post('/atajo/puntos/0/100', {}); await S.post('/atajo/deshacer', {}); await S.post('/atajo/rehacer', {});
      assert.equal((await S.get('/api/directo/estado')).estado.marcador.puntos[0], p0 + 100);
    });

    await t.test('PL-017 · una acción apagada por atajo responde 409 con el motivo', async () => {
      const { acciones } = await S.get('/api/directo/estado'); const off = (acciones || []).find(b => b.activo === false);
      if (!off) return; const r = await S.pedir('/api/directo/accion', { method: 'POST', body: JSON.stringify({ m: 'mod', a: off.id }) });
      assert.equal(r.status, 409); assert.match(r.json.error, /no está disponible/);
    });

    await t.test('PL-039 · cambiar el nombre de un concursante llega al directo sin recargar', async () => {
      const sal = await S.cliente({ rol: 'salida', salida: 'principal' }); await espera(300);
      const P = await S.get('/api/proyecto'), e = P.episodios.find(x => x.id === ep.id); e.jugadores[0].nombre = 'Anabel';
      const llega = sal.esperar(m => JSON.stringify(m).includes('Anabel'), 4000);
      const r = await S.pedir('/api/proyecto', { method: 'PUT', body: JSON.stringify(P) }); assert.equal(r.status, 200);
      await llega; sal.cerrar();
      assert.equal((await S.get('/api/datos.json')).jugadores[0].nombre, 'Anabel', 'y en la fuente de datos');
    });

    await t.test('PL-010 · guardar desde una revisión vieja da 409 y no pisa nada; «forzar» sí guarda', async () => {
      const A = await S.get('/api/proyecto'), B = await S.get('/api/proyecto');
      A.nombre = 'Desde A'; assert.equal((await S.pedir('/api/proyecto', { method: 'PUT', body: JSON.stringify(A) })).status, 200);
      B.nombre = 'Desde B'; const r = await S.pedir('/api/proyecto', { method: 'PUT', body: JSON.stringify(B) });
      assert.equal(r.status, 409); assert.equal(r.json.conflicto, true); assert.equal((await S.get('/api/proyecto')).nombre, 'Desde A');
      assert.equal((await S.pedir('/api/proyecto', { method: 'PUT', body: JSON.stringify(Object.assign(B, { forzar: true })) })).status, 200);
      assert.equal((await S.get('/api/proyecto')).nombre, 'Desde B');
    });
  } finally { await S.parar(); S.borrar(); }
});

test('PL-052 · un proyecto de una versión más nueva se abre en solo lectura y no se reescribe', { timeout: 60e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); const id = (await S.get('/api/info')).proyecto; await S.parar();
  const f = path.join(S.datos, id, 'proyecto.json'), p = JSON.parse(fs.readFileSync(f, 'utf8'));
  p.version = 99; p.campoDelFuturo = { algo: 1 }; fs.writeFileSync(f, JSON.stringify(p)); const antes = fs.readFileSync(f, 'utf8');
  const S2 = await arrancar({ datos: S.datos });
  try {
    assert.match((await S2.get('/api/info')).soloLectura || '', /solo lectura/);
    const P = await S2.get('/api/proyecto'); P.nombre = 'Cambio'; const r = await S2.pedir('/api/proyecto', { method: 'PUT', body: JSON.stringify(P) });
    assert.equal(r.status, 409); assert.equal(r.json.soloLectura, true);
    await S2.post('/api/directo/cargar', { episodio: P.episodios[0].id }); await espera(400);
    assert.equal(fs.readFileSync(f, 'utf8'), antes, 'el archivo sigue intacto (con su campo del futuro)');
  } finally { await S2.parar(); S2.borrar(); }
});
