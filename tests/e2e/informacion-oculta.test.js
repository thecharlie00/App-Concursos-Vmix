'use strict';
// Fase 3.3 · Información oculta, concurso por concurso, durante una partida jugada de principio a fin.
// Se intercepta TODO lo que llega por WebSocket a las vistas públicas (salida, recinto) y a las de concursante
// (pulsador, votante), y se busca cada solución (tests/utilidades/secretos.js) ANTES de que se vea en pantalla.
// Oráculo independiente del filtro: otra copia del programa SIN filtro, con la misma partida, y una salida de verdad en
// Chrome; «revelado» = el texto ya es visible allí (elemento con tamaño, visible y opacidad > 0, contando los padres).
// Cero tolerancia: una solución en el tráfico antes de verse es un fallo.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { guion } = require('../utilidades/guion');
const { textosSecretos } = require('../utilidades/secretos');
const { MODULOS } = require('../../server/modulos');

const TEXTO_VISIBLE = `(() => { const out = []; const w = document.createTreeWalker(document.getElementById('stage'), NodeFilter.SHOW_TEXT);
  const visible = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false; } const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  let n; while ((n = w.nextNode())) { if (n.nodeValue.trim() && visible(n.parentElement)) out.push(n.nodeValue); } return out.join(' '); })()`;
// PL-022 (abierto): el `completo` público lleva el contenido de EJEMPLO del concurso (ctx.modulo.ejemplo). Se prueba
// aparte; aquí se quita para que no tape otras fugas.
const sinEjemplo = m => { if (m && m.ctx && m.ctx.modulo && m.ctx.modulo.ejemplo) { m = JSON.parse(JSON.stringify(m)); delete m.ctx.modulo.ejemplo; } return m; };
const norm = s => String(s).normalize("NFC").replace(/\s+/g, ' ').toLowerCase();

test('ninguna solución llega a una pantalla pública ni a un móvil antes de verse', { timeout: 40 * 60e3 }, async () => {
  const SIN = await arrancar({ env: { PLATOLIVE_SIN_FILTRO: '1' } }), CON = await arrancar(); const nav = await abrirNavegador();
  const fugas = [], vistos = { total: 0, comprobados: 0 };
  try {
    await SIN.sembrar(); await CON.sembrar();
    const oraculo = await nav.pagina(SIN.base + '/salida/principal?mute=1', { ancho: 1280, alto: 720 });
    const mods = Object.keys(MODULOS).filter(m => !process.env.PLATOLIVE_SOLO || process.env.PLATOLIVE_SOLO.split(',').includes(m));
    for (const mod of mods) {
      const items = ((await CON.get('/api/proyecto')).episodios.find(e => e.id === 'ep_' + mod) || {}).contenido.items;
      const secretos = textosSecretos(mod, items); if (!secretos.length) continue;
      const clientes = await Promise.all([CON.cliente({ rol: 'salida', salida: 'principal' }), CON.cliente({ rol: 'salida', salida: 'recinto' }), CON.cliente({ rol: 'pulsador', j: 0 }), CON.cliente({ rol: 'votante', v: 'v1' })]);
      for (const S of [SIN, CON]) await S.post('/api/directo/cargar', { episodio: 'ep_' + mod });
      await espera(900);
      const pasos = guion(mod, { pasos: 22, semilla: 3 }), reveladoEn = {};
      // En los paneles de letras cada letra es un elemento: se compara también sin espacios
      const mirar = async k => { const t = norm(await oraculo.evaluar(TEXTO_VISIBLE)), tc = t.replace(/\s+/g, ''); for (const s of secretos) if (reveladoEn[s.texto] == null && (t.includes(norm(s.texto)) || tc.includes(norm(s.texto).replace(/\s+/g, '')))) reveladoEn[s.texto] = k; };
      const trafico = () => norm(clientes.map(c => c.recibidos.map(r => JSON.stringify(sinEjemplo(r.m))).join('\n')).join('\n').replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
      // La solución cuenta como enviada si aparece COMO VALOR DE SU CAMPO (no como parte de otro texto público)
      const enCampo = (tx, s) => { const v = norm(JSON.stringify(s.texto).slice(1, -1)); if (s.campo === 'respuestas') { for (const m of tx.matchAll(/"respuestas":"((?:[^"\\]|\\.)*)"/g)) if (m[1].split(/\\n|;/).some(l => l.replace(/[\s:=\-–]+\d+\s*$/, '').trim() === v)) return true; return false; } return tx.includes(`"${s.campo}":"${v}"`); };
      const revisar = k => { const tx = trafico(); for (const s of secretos) if (enCampo(tx, s) && (reveladoEn[s.texto] == null || reveladoEn[s.texto] > k)) fugas.push(`${mod} · paso ${k} · fila ${s.fila}.${s.campo} «${s.texto.slice(0, 40)}» llegó por WebSocket antes de verse (visible ${reveladoEn[s.texto] == null ? 'nunca' : 'en el paso ' + reveladoEn[s.texto]})`); };
      await mirar(-1); revisar(-1);
      for (let k = 0; k < pasos.length; k++) {
        for (const S of [SIN, CON]) await S.post('/api/directo/accion', pasos[k]);
        await espera(700); await mirar(k);
        if (fugas.length < 200) revisar(k);
      }
      await espera(1200); await mirar(pasos.length);
      vistos.total += secretos.length; vistos.comprobados += secretos.filter(s => reveladoEn[s.texto] != null).length;
      clientes.forEach(c => c.cerrar());
      // Una fuga se apunta una sola vez (la primera vez que se ve en el tráfico)
    }
    const unicas = [...new Map(fugas.map(f => [f.replace(/ · paso \d+/, ''), f])).values()];
    assert.deepEqual(unicas, [], `Soluciones antes de tiempo:\n${unicas.join('\n')}`);
    assert.ok(vistos.comprobados > 30, `la partida reveló pocas soluciones (${vistos.comprobados} de ${vistos.total}): el guion no juega lo suficiente`);
    console.log(`# soluciones vigiladas: ${vistos.total}; reveladas durante las partidas: ${vistos.comprobados}`);
  } finally { await nav.cerrar(); for (const S of [SIN, CON]) { await S.parar(); S.borrar(); } }
});

test('PL-022 · el contexto público no lleva el contenido de ejemplo del concurso', { todo: 'PL-022 abierto' }, async () => {
  const S = await arrancar(); try { await S.sembrar(); const c = await S.cliente({ rol: 'salida', salida: 'principal' }); await S.post('/api/directo/cargar', { episodio: 'ep_rosco' }); const m = await c.esperar(x => x.t === 'completo' && x.ctx && x.ctx.plantilla && x.ctx.plantilla.modulo === 'rosco', 5000, 0); c.cerrar();
    assert.equal((m.ctx.modulo || {}).ejemplo, undefined); } finally { await S.parar(); S.borrar(); }
});
