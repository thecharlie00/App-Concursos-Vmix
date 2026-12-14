#!/usr/bin/env node
'use strict';
/* Fase 5.2 · Render de la salida, en Chrome por CDP:
 *  A) Firmas de DOM: para cada uno de los 43 concursos se juega su guion y, por acción, se cuentan las mutaciones del
 *     DOM de la salida (MutationObserver: nodos añadidos/quitados, atributos, textos). Además una acción «neutra»
 *     (+1 punto) que solo debería tocar el marcador: se mira qué más cambia.
 *  B) Perfil de los momentos caros (revelados, giros, transición) con Tracing: layouts forzados desde JS (lectura
 *     de layout tras escribir estilos), animaciones no aceleradas (Animation.compositeFailed), repintados grandes
 *     (> 50 % de la pantalla), decodificación de imágenes en el hilo principal y tareas > 50 ms. Sin y con CPU ×4.
 *
 *   node tests/rendimiento/render.js [--solo=preguntas,ruleta]
 * Deja tests/rendimiento/resultados/render-<fecha>.{json,md}.
 */
const fs = require('fs'), path = require('path');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { guion } = require('../utilidades/guion');
const SOLO = ((process.argv.find(a => a.startsWith('--solo=')) || '').slice(7) || '').split(',').filter(Boolean);
const med = xs => { if (!xs.length) return 0; const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const OBS = `(() => { window.__mut = { añadidos: 0, quitados: 0, atributos: 0, textos: 0, registros: 0, confeti: 0, fuera: new Set() };
  const esConfeti = n => n.nodeType === 1 && n.classList.contains('conf');
  const marc = () => document.querySelector('.marcador, #marcador, .score, [class*="marcador"]');
  new MutationObserver(rs => { const M = window.__mut, mc = marc(); for (const r of rs) { M.registros++; if (r.type === 'childList') { for (const n of r.addedNodes) esConfeti(n) ? M.confeti++ : M.añadidos++; for (const n of r.removedNodes) if (!esConfeti(n)) M.quitados++; if ([...r.addedNodes, ...r.removedNodes].every(esConfeti)) continue; } else if (r.type === 'attributes') M.atributos++; else M.textos++;
    const el = r.target.nodeType === 1 ? r.target : r.target.parentElement; if (el && !(mc && mc.contains(el)) && !el.closest('.tr-capa')) M.fuera.add((el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 2).join('.') : el.tagName.toLowerCase())); } })
    .observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); })()`;
const LEE = `(() => { const M = window.__mut, r = { añadidos: M.añadidos, quitados: M.quitados, atributos: M.atributos, textos: M.textos, registros: M.registros, confeti: M.confeti, fuera: [...M.fuera].slice(0, 6) }; window.__mut.añadidos = window.__mut.quitados = window.__mut.atributos = window.__mut.textos = window.__mut.registros = window.__mut.confeti = 0; window.__mut.fuera = new Set(); return r; })()`;

// ---------- Análisis de una traza ----------
function analizar(eventos, ancho, alto) {
  const nombres = {}; eventos.filter(e => e.name === 'thread_name').forEach(e => { nombres[e.pid + ':' + e.tid] = e.args.name; });
  const main = new Set(Object.entries(nombres).filter(([, n]) => n === 'CrRendererMain').map(([k]) => k));
  const delMain = e => main.has(e.pid + ':' + e.tid);
  const JS = new Set(['FunctionCall', 'EvaluateScript', 'TimerFire', 'FireAnimationFrame', 'EventDispatch', 'v8.callFunction', 'RunMicrotasks']);
  const js = eventos.filter(e => e.ph === 'X' && JS.has(e.name) && delMain(e));
  const dentroDeJs = e => js.some(j => j.pid === e.pid && j.tid === e.tid && e.ts >= j.ts && e.ts + (e.dur || 0) <= j.ts + j.dur);
  const forzados = eventos.filter(e => e.ph === 'X' && (e.name === 'Layout' || e.name === 'UpdateLayoutTree') && delMain(e) && dentroDeJs(e));
  const donde = {};
  for (const e of forzados) { const st = (e.args && e.args.beginData && e.args.beginData.stackTrace) || (e.args && e.args.data && e.args.data.stackTrace) || []; const f = st[0]; const k = f ? `${(f.url || '').split('/').pop()}:${f.lineNumber + 1} ${f.functionName || '(anónima)'}` : '(sin pila)'; donde[k] = (donde[k] || 0) + 1; }
  const pintados = eventos.filter(e => e.name === 'Paint' && e.ph === 'X' && delMain(e));
  // el clip de una capa propia sale «infinito» (±8 388 607): eso es repintar SU capa, no media pantalla; no cuenta
  const area = e => { const q = e.args && e.args.data && e.args.data.clip; if (!q || q.length < 8 || q.some(v => Math.abs(v) > 1e6)) return 0; const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]]; return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); };
  const grandes = pintados.filter(e => area(e) > 0.5 * ancho * alto);
  const anims = eventos.filter(e => e.name === 'Animation' && e.args && e.args.data && (e.args.data.compositeFailed || e.args.data.unsupportedProperties));
  const noAcel = {}; for (const e of anims) for (const p of (e.args.data.unsupportedProperties || ['(motivo ' + e.args.data.compositeFailed + ')'])) noAcel[p] = (noAcel[p] || 0) + 1;
  const decod = eventos.filter(e => /ImageDecodeTask|Decode Image|DecodeImage/.test(e.name) && e.ph === 'X' && delMain(e));
  const tareas = eventos.filter(e => e.name === 'RunTask' && e.ph === 'X' && delMain(e) && e.dur > 50000);
  const ms = xs => +(xs.reduce((a, e) => a + (e.dur || 0), 0) / 1000).toFixed(1);
  const raiz = pintados.filter(e => e.args && e.args.data && e.args.data.nodeName === '#document').length;
  return { repintadosRaiz: raiz, layoutsForzados: forzados.length, layoutsForzadosMs: ms(forzados), dondeForzados: Object.entries(donde).sort((a, b) => b[1] - a[1]).slice(0, 5),
    layoutsTotal: eventos.filter(e => e.name === 'Layout' && e.ph === 'X' && delMain(e)).length, pintados: pintados.length, pintadosGrandes: grandes.length,
    animacionesNoAceleradas: Object.entries(noAcel).sort((a, b) => b[1] - a[1]).slice(0, 8), decodificacionesEnMain: decod.length, decodificacionMs: ms(decod), tareasLargas: tareas.length, peorTareaMs: tareas.length ? +(Math.max(...tareas.map(t => t.dur)) / 1000).toFixed(0) : 0 };
}

async function trazar(nav, pg, fn) {
  const eventos = []; const q1 = nav.en('Tracing.dataCollected', p => eventos.push(...p.value), pg.sesion);
  const fin = new Promise(r => { const q = nav.en('Tracing.tracingComplete', () => { q(); r(); }, pg.sesion); });
  await pg.enviar('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.stack', 'blink.animations', 'disabled-by-default-devtools.timeline.frame', '__metadata', 'toplevel', 'v8.execute'] } });
  await fn(); await pg.enviar('Tracing.end'); await Promise.race([fin, espera(20000)]); q1();
  return eventos;
}

async function main() {
  const S = await arrancar(); const mods = (await S.sembrar()).filter(m => !SOLO.length || SOLO.includes(m));
  const P = await S.get('/api/proyecto');
  P.transiciones = [{ id: 'tr_r', nombre: 'Render', tipo: 'escena', duracionTotal: 1400, pistas: [{ id: 'p_1', objetivo: 'capa', capa: { color: '#101030', texto: 'PlatóLive' } }, { id: 'p_2', objetivo: 'mundo' }],
    keyframes: [{ pistaId: 'p_1', tiempoMs: 0, propiedad: 'recorte', valor: 0 }, { pistaId: 'p_1', tiempoMs: 600, propiedad: 'recorte', valor: 100 }, { pistaId: 'p_1', tiempoMs: 800, propiedad: 'recorte', valor: 100 }, { pistaId: 'p_1', tiempoMs: 1400, propiedad: 'recorte', valor: 0 },
      { pistaId: 'p_2', tiempoMs: 0, propiedad: 'desenfoque', valor: 0 }, { pistaId: 'p_2', tiempoMs: 700, propiedad: 'desenfoque', valor: 12 }, { pistaId: 'p_2', tiempoMs: 1400, propiedad: 'desenfoque', valor: 0 }] }];
  await S.post('/api/proyecto', P, 'PUT');
  const nav = await abrirNavegador(); const R = { fecha: new Date().toISOString(), firmas: [], trazas: [] };
  try {
    // ---------- A) Firmas de DOM ----------
    const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1920, alto: 1080 });
    await espera(1500); await pg.evaluar(OBS);
    for (const mod of mods) {
      await S.post('/api/directo/cargar', { episodio: 'ep_' + mod }); await espera(1800); await pg.evaluar(LEE);
      const porAccion = [];
      const g = guion(mod, { pasos: 12, semilla: 3 }); // la ruleta no tiene guion (girar es azar): se gira dos veces
      for (const a of g.length ? g : [{ m: 'mod', a: 'girar' }, { m: 'mod', a: 'girar' }]) { await S.post('/api/directo/accion', a); await espera(a.a === 'girar' ? 7500 : 450); const r = await pg.evaluar(LEE); porAccion.push(Object.assign({ accion: a.a || a.m }, r)); }
      // Acción neutra en reposo: se espera a que acaben las animaciones de la última acción y se mira 600 ms
      await espera(3000); const ruido = await pg.evaluar(LEE); await espera(600); const fondo = await pg.evaluar(LEE);
      await S.post('/api/directo/accion', { m: 'puntos', j: 0, delta: 1 }); await espera(600); const neutra = await pg.evaluar(LEE);
      neutra.fondo = fondo.añadidos + fondo.quitados + fondo.atributos + fondo.textos; // lo que cambia solo (marquesina, crono…) en 600 ms
      const tot = porAccion.map(x => x.añadidos + x.quitados + x.atributos + x.textos), peor = porAccion[tot.indexOf(Math.max(...tot, 0))] || {};
      R.firmas.push({ concurso: mod, acciones: porAccion.length, medianaMutaciones: med(tot), maxMutaciones: Math.max(0, ...tot), peorAccion: peor.accion, peorAñadidos: peor.añadidos, confeti: porAccion.reduce((a, x) => a + x.confeti, 0), punto: { fondo: neutra.fondo, mutaciones: neutra.añadidos + neutra.quitados + neutra.atributos + neutra.textos, añadidos: neutra.añadidos, fueraDelMarcador: neutra.fuera } });
      process.stdout.write(`  ${mod}: mediana ${med(tot)} · máx ${Math.max(0, ...tot)} (${peor.accion}, +${peor.añadidos} nodos) · +1 punto: ${neutra.añadidos + neutra.quitados + neutra.atributos + neutra.textos} mutaciones (solo: ${neutra.fondo})${neutra.fuera.length ? ' (fuera: ' + neutra.fuera.join(' ') + ')' : ''}\n`);
    }
    await pg.cerrar();

    // ---------- B) Trazas de los momentos caros ----------
    const MOMENTOS = [['preguntas', [{ m: 'mod', a: 'mostrarPregunta' }, { m: 'mod', a: 'mostrarOpciones' }, { m: 'mod', a: 'revelar' }]], ['paneles', [{ m: 'mod', a: 'revelar', args: { i: 0 } }, { m: 'mod', a: 'revelar', args: { i: 1 } }]],
      ['ruleta', [{ m: 'mod', a: 'girar' }]], ['respuestas', [{ m: 'mod', a: 'revelarTodas' }]], ['rosco', [{ m: 'mod', a: 'empezar' }, { m: 'mod', a: 'acierto' }, { m: 'mod', a: 'fallo' }]], ['tablero', [{ m: 'mod', a: 'abrir', args: { i: 0 } }, { m: 'mod', a: 'mostrarRespuesta' }]],
      ['revelado', [{ m: 'mod', a: 'descubrir' }, { m: 'mod', a: 'resolver' }]], ['podio', null], ['transicion', null]].filter(([m]) => !SOLO.length || SOLO.includes(m) || m === 'transicion' || m === 'podio');
    for (const lento of process.env.PLATOLIVE_SOLO_FIRMAS ? [] : [1, 4]) {
      const pg2 = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1920, alto: 1080 }); await espera(1500);
      if (lento > 1) await pg2.enviar('Emulation.setCPUThrottlingRate', { rate: lento });
      for (const [mod, acciones] of MOMENTOS) {
        if (mod === 'transicion') { await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(1500); }
        else if (mod === 'podio') { await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(1500); }
        else { await S.post('/api/directo/cargar', { episodio: 'ep_' + mod }); await espera(1800); }
        const ev = await trazar(nav, pg2, async () => {
          if (mod === 'transicion') { await S.get('/atajo/transicion/tr_r'); await espera(1800); }
          else if (mod === 'podio') { await S.post('/api/directo/accion', { m: 'podio', v: true }); await espera(3500); await S.post('/api/directo/accion', { m: 'podio', v: false }); }
          else for (const a of acciones) { await S.post('/api/directo/accion', a); await espera(mod === 'ruleta' ? 7500 : 1600); }
        });
        const r = Object.assign({ momento: mod, cpu: '×' + lento, eventos: ev.length }, analizar(ev, 1920, 1080));
        R.trazas.push(r);
        process.stdout.write(`  traza ${mod} cpu×${lento}: forzados ${r.layoutsForzados} (${r.layoutsForzadosMs} ms) · repintados de toda la pantalla ${r.repintadosRaiz} (zonas > 50 %: ${r.pintadosGrandes}) de ${r.pintados} · no aceleradas ${JSON.stringify(r.animacionesNoAceleradas)} · decod ${r.decodificacionesEnMain} · largas ${r.tareasLargas} (${r.peorTareaMs} ms)\n`);
      }
      await pg2.cerrar();
    }
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
  const dir = path.join(__dirname, 'resultados'), nombre = `render-${R.fecha.slice(0, 16).replace(/[:T]/g, '-')}`;
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, nombre + '.json'), JSON.stringify(R, null, 1));
  const md = ['# Render de la salida (' + R.fecha + ')', '', '## Firmas de DOM: mutaciones por acción', '', '| Concurso | Mediana | Máx (acción, nodos añadidos) | Confeti | +1 punto: mutaciones (sin acción, en 600 ms) | +1 punto: fuera del marcador |', '|---|---|---|---|---|---|',
    ...R.firmas.map(f => `| ${f.concurso} | ${f.medianaMutaciones} | ${f.maxMutaciones} (${f.peorAccion}, +${f.peorAñadidos}) | ${f.confeti} | ${f.punto.mutaciones} (${f.punto.fondo}) | ${f.punto.fueraDelMarcador.join(' ') || '—'} |`), '',
    '## Trazas', '', '| Momento | CPU | Layouts forzados (ms) | Dónde | Repintados de la raíz / zonas > 50 % / total | Animaciones no aceleradas | Decodif. en main | Tareas > 50 ms (peor) |', '|---|---|---|---|---|---|---|---|',
    ...R.trazas.map(t => `| ${t.momento} | ${t.cpu} | ${t.layoutsForzados} (${t.layoutsForzadosMs}) | ${t.dondeForzados.map(([k, n]) => `${k} ×${n}`).join('<br>') || '—'} | ${t.repintadosRaiz} / ${t.pintadosGrandes} / ${t.pintados} | ${t.animacionesNoAceleradas.map(([k, n]) => `${k} ×${n}`).join(', ') || '—'} | ${t.decodificacionesEnMain} | ${t.tareasLargas} (${t.peorTareaMs} ms) |`)].join('\n');
  fs.writeFileSync(path.join(dir, nombre + '.md'), md + '\n'); process.stdout.write('\nGuardado en tests/rendimiento/resultados/' + nombre + '.md\n');
}
main().catch(e => { console.error(e); process.exit(1); });
