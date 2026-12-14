'use strict';
// Fase 8 · Mando MIDI (Web MIDI en la app), con un dispositivo falso inyectado antes de cargar la página:
//   - modo «aprender»: se pulsa «MIDI» en un atajo, se toca una nota y queda guardado en el proyecto;
//   - el mapeo persiste: otra pestaña (recargada) ejecuta el atajo con esa nota;
//   - mensajes malformados (vacíos, SysEx, cortos, basura) no rompen nada ni disparan nada;
//   - el dispositivo se desconecta y vuelve: sigue funcionando; ¿se entera el operador en el Directo?
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { entrada } = require('../utilidades/entrada');

const FALSO = `(() => {
  const acc = { inputs: new Map(), outputs: new Map(), onstatechange: null };
  const nueva = n => ({ id: 'in' + n, name: 'Mando de prueba ' + n, state: 'connected', connection: 'open', type: 'input', onmidimessage: null });
  acc.inputs.set('in1', nueva(1));
  navigator.requestMIDIAccess = async () => acc;
  window.__midi = {
    enviar: data => acc.inputs.forEach(i => i.onmidimessage && i.onmidimessage({ data: new Uint8Array(data) })),
    quitar: () => { const p = acc.inputs.get('in1'); acc.inputs.delete('in1'); p.state = 'disconnected'; acc.onstatechange && acc.onstatechange({ port: p }); },
    poner: () => { const p = nueva(1); acc.inputs.set('in1', p); acc.onstatechange && acc.onstatechange({ port: p }); }
  };
})()`;
const H = {};

test('mando MIDI: aprender, persistir, mensajes malformados y desconexión', { timeout: 120e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); const nav = await abrirNavegador();
  try {
    const pg = await nav.pagina(null, { ancho: 1440, alto: 900 }); await pg.enviar('Page.addScriptToEvaluateOnNewDocument', { source: FALSO });
    await pg.navegar(S.base + '/#salidas'); await pg.esperarA(`document.querySelector('#atajos [data-midi="puntos/0/100"]')`, 15000);
    const E = entrada(pg);
    // un atajo de puntos (su efecto se ve en el marcador)
    const ruta = await pg.evaluar(`(() => { const b = document.querySelector('#atajos [data-midi="puntos/0/100"]'); b.scrollIntoView({ block: 'center' }); b.id = '__aprender'; return b.dataset.midi; })()`);
    await E.clicEn('#__aprender'); await espera(300);
    await pg.evaluar('__midi.enviar([0x90, 60, 100]); 1'); await espera(1500);
    const mapeo = ((await S.get('/api/proyecto')).ajustes.midi || []);
    H.aprender = { ruta, mapeo }; assert.ok(mapeo.some(m => m.clave === 'nota 60 · c1' && m.atajo === ruta), 'aprendido y guardado: ' + JSON.stringify(mapeo));
    // persistencia: otra pestaña recién abierta (Directo) con el mismo mando
    const pg2 = await nav.pagina(null, { ancho: 1440, alto: 900 }); await pg2.enviar('Page.addScriptToEvaluateOnNewDocument', { source: FALSO });
    await pg2.navegar(S.base + '/#directo'); await espera(2500);
    const p0 = (await S.get('/api/directo/estado')).estado.marcador.puntos[0];
    await pg2.evaluar('__midi.enviar([0x90, 60, 100]); __midi.enviar([0x80, 60, 0]); 1'); await espera(800);
    const p1 = (await S.get('/api/directo/estado')).estado.marcador.puntos[0];
    H.persiste = { antes: p0, despues: p1 }; assert.notEqual(p1, p0, 'la nota ejecuta el atajo en otra pestaña');
    // malformados
    await pg2.evaluar(`(() => { for (const d of [[], [0xF0, 1, 2, 3, 0xF7], [0x90], [0x90, 60], [0x90, 60, 0], [0xB0, 7, 127], [0xB0, 7, 0], [0xFF], Array.from({ length: 300 }, (_, i) => (i * 37) % 256)]) __midi.enviar(d); })(); 1`); await espera(800);
    const p2 = (await S.get('/api/directo/estado')).estado.marcador.puntos[0];
    H.malformados = { cambio: p2 !== p1, errores: pg2.errores.slice(0, 3) }; assert.equal(p2, p1, 'nada se dispara'); assert.deepEqual(pg2.errores, [], 'sin errores en la consola');
    // desconexión y vuelta
    await pg2.evaluar('__midi.quitar(); 1'); await espera(600);
    const aviso = await pg2.evaluar(`/mando|midi/i.test([...document.querySelectorAll('.toast, .aviso, .chip, #barra, header, [data-panel=chk]')].map(e => e.innerText).join(' '))`);
    await pg2.evaluar('__midi.poner(); 1'); await espera(400); await pg2.evaluar('__midi.enviar([0x90, 60, 100]); 1'); await espera(800);
    const p3 = (await S.get('/api/directo/estado')).estado.marcador.puntos[0];
    H.desconexion = { avisoEnElDirecto: aviso, vuelveAFuncionar: p3 !== p2 }; console.log('  ' + JSON.stringify(H));
    assert.ok(H.desconexion.vuelveAFuncionar, 'al volver a enchufarlo, funciona sin recargar');
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
test('PL-062: si el mando MIDI se desconecta en directo, el Directo lo avisa', { todo: 'PL-062 abierto' }, () => {
  assert.ok(H.desconexion, 'sin medir'); assert.ok(H.desconexion.avisoEnElDirecto, 'el mando se desconecta y en el Directo no se ve nada');
});
