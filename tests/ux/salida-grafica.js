#!/usr/bin/env node
'use strict';
/* Fase 6.3 · Salida gráfica, concurso por concurso, a 1920×1080:
 *  - zona segura de títulos (title safe 90 %: 96 px a los lados, 54 px arriba y abajo): textos que se salen;
 *  - tamaño de letra para TV: textos visibles de menos de 24 px (y de menos de 20, que ya no se leen a distancia);
 *  - textos largos: todos los campos de texto con 479 caracteres (no hay límite de longitud en el editor) y
 *    nombres de jugador de 20 (el máximo del editor). Se mide qué texto se sale de la pantalla, cuál queda recortado
 *    por su caja (overflow) y cuál se encoge por debajo de 24 px;
 *  - colores fijos en el código de la salida (fuera de las variables del tema);
 *  - fondo transparente de verdad en /salida/capa y sin destello blanco al cargar o recargar /salida/principal.
 *
 *   node tests/ux/salida-grafica.js [carpeta-de-capturas]      (PLATOLIVE_SOLO=preguntas,flota para unos pocos; los 43 tardan ~10 min)
 * Deja tests/ux/resultados/salida-<fecha>.{json,md}.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { guion } = require('../utilidades/guion');
const { MODULOS, EJEMPLOS } = require('../../server/modulos');
const CAP = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'salida-')); fs.mkdirSync(CAP, { recursive: true });
const LARGO = 'Texto muy largo '.repeat(30).trim(); // 479 caracteres
const NO_TOCAR = new Set(['letra', 'correcta', 'tipo', 'ronda', 'valor', 'x', 'y', 'zonas', 'imagen', 'audio', 'fecha', 'puntos', 'respuestas', 'palabras', 'pos', 'intruso']);
const largos = mod => ((EJEMPLOS[mod] || {}).items || []).map(it => { const o = JSON.parse(JSON.stringify(it)); for (const k of Object.keys(o)) if (typeof o[k] === 'string' && o[k] && !NO_TOCAR.has(k)) o[k] = LARGO; return o; });

const MEDIR = `(() => {
  const W = 1920, H = 1080, SX = 96, SY = 54;
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (!(r.width > 0 && r.height > 0) || s.visibility === 'hidden' || s.display === 'none') return false; for (let x = e; x; x = x.parentElement) if (Number(getComputedStyle(x).opacity) < 0.05) return false; return true; };
  const textos = [...document.querySelectorAll('#stage *, .world *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 0) && vis(e) && !e.closest('.tr-capa, .conf, .bulb'));
  const nombre = e => (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : e.tagName.toLowerCase()) + ' «' + e.textContent.trim().slice(0, 18) + '»';
  const fuera = [], pantalla = [], recortado = [], peq = [], ilegible = [];
  for (const e of textos) {
    const r = e.getBoundingClientRect(), px = parseFloat(getComputedStyle(e).fontSize) * (r.height / (e.offsetHeight || r.height) || 1);
    if (r.left < SX - 1 || r.right > W - SX + 1 || r.top < SY - 1 || r.bottom > H - SY + 1) fuera.push(nombre(e));
    if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) pantalla.push(nombre(e));
    // recortado por una caja con overflow oculto
    for (let x = e.parentElement; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (/hidden|clip/.test(s.overflow + s.overflowX + s.overflowY)) { const q = x.getBoundingClientRect(); if (r.right > q.right + 2 || r.bottom > q.bottom + 2 || r.left < q.left - 2 || r.top < q.top - 2) { recortado.push(nombre(e)); } break; } }
    if (e.scrollWidth > e.clientWidth + 2 && /hidden|clip/.test(getComputedStyle(e).overflowX) && getComputedStyle(e).textOverflow !== 'ellipsis') recortado.push(nombre(e) + ' (dentro)');
    if (px < 24) peq.push(nombre(e) + ' ' + px.toFixed(0) + 'px'); if (px < 20) ilegible.push(nombre(e) + ' ' + px.toFixed(0) + 'px');
  }
  const u = a => [...new Set(a)];
  return { textos: textos.length, fueraZonaSegura: u(fuera), fueraDePantalla: u(pantalla), recortados: u(recortado), menos24: u(peq), menos20: u(ilegible) };
})()`;

async function main() {
  const S = await arrancar(); const mods = await S.sembrar({ jugadores: [{ nombre: 'Ana', color: '#ff3d63' }, { nombre: 'Bea', color: '#3d6bff' }] });
  // Una copia de cada episodio con textos largos y nombres de 20 caracteres
  const P = await S.get('/api/proyecto');
  for (const m of mods) P.episodios.push({ id: 'epL_' + m, nombre: 'Largo ' + m, plantillaId: 'pl_' + m, contenido: { items: largos(m) }, jugadores: [{ nombre: 'Maximiliana Grimaldi', color: '#ff3d63' }, { nombre: 'Bartolomeu Fonseca A', color: '#3d6bff' }], rotulos: {}, crono: { segundos: 30 } });
  await S.post('/api/proyecto', P, 'PUT');
  const nav = await abrirNavegador(); const R = { fecha: new Date().toISOString(), concursos: [] };
  try {
    const pg = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1920, alto: 1080 }); await espera(1500);
    const SOLO = (process.env.PLATOLIVE_SOLO || '').split(',').filter(Boolean);
    for (const m of mods.filter(x => !SOLO.length || SOLO.includes(x))) {
      const fila = { concurso: m };
      for (const [cual, ep] of [['normal', 'ep_' + m], ['largo', 'epL_' + m]]) {
        await S.post('/api/directo/cargar', { episodio: ep }); await espera(1500);
        await S.post('/api/directo/accion', { m: 'marcador', v: true });
        for (const a of guion(m, { pasos: 5, semilla: 4 })) { await S.post('/api/directo/accion', a); await espera(250); }
        await espera(2200);
        fila[cual] = await pg.evaluar(MEDIR);
        if (cual === 'largo') await pg.captura(path.join(CAP, `largo-${m}.jpg`), { formato: 'jpeg', calidad: 55 });
      }
      R.concursos.push(fila);
      const n = fila.normal, l = fila.largo;
      process.stdout.write(`  ${m}: normal → fuera de zona segura ${n.fueraZonaSegura.length}, < 24 px ${n.menos24.length} · largo → fuera de pantalla ${l.fueraDePantalla.length}, recortados ${l.recortados.length}, < 20 px ${l.menos20.length}\n`);
    }
    // Destello blanco y transparencia
    R.carga = {};
    for (const [n, u, transparente] of [['principal', '/salida/principal?mute=1', false], ['capa', '/salida/capa?mute=1', true]]) {
      const p2 = await nav.pagina(null, { ancho: 960, alto: 540 });
      if (transparente) await p2.enviar('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
      // Cada fotograma que pinta Chrome durante la carga y una recarga (screencast en PNG, con canal alfa)
      const fotos = []; const q = p2.en('Page.screencastFrame', f => { fotos.push(f.data); p2.enviar('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
      await p2.enviar('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
      await p2.navegar(S.base + u, { esperarCarga: false }); await espera(2000); await p2.enviar('Page.reload'); await espera(2000);
      await p2.enviar('Page.stopScreencast'); q();
      const C = await nav.pagina('about:blank', { ancho: 100, alto: 100 });
      const r = await C.evaluar(`(async () => { const fotos = ${JSON.stringify(fotos.slice(0, 80))}; const out = [];
        for (const f of fotos) { const i = new Image(); await new Promise(ok => { i.onload = ok; i.src = 'data:image/png;base64,' + f; }); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data; let blanco = 0, opaco = 0, n = 0; for (let k = 0; k < d.length; k += 4 * 37) { n++; if (d[k + 3] > 250) opaco++; if (d[k] > 235 && d[k + 1] > 235 && d[k + 2] > 235 && d[k + 3] > 250) blanco++; } out.push({ blanco: +(blanco / n).toFixed(3), opaco: +(opaco / n).toFixed(3) }); }
        return out; })()`);
      R.carga[n] = { capturas: r.length, maxBlanco: Math.max(0, ...r.map(x => x.blanco)), maxOpaco: Math.max(0, ...r.map(x => x.opaco)), serie: r.map(x => x.blanco + '/' + x.opaco).join(' ') };
      process.stdout.write(`  carga ${n}: ${r.length} capturas · máx. blanco ${R.carga[n].maxBlanco} · máx. opaco ${R.carga[n].maxOpaco}\n`);
      await C.cerrar(); await p2.cerrar();
    }
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
  // Colores fijos en el código de la salida
  R.coloresFijos = {};
  for (const f of ['web/salida.js', 'web/salida34.js', 'web/salida.css']) {
    const t = fs.readFileSync(path.join(__dirname, '../..', f), 'utf8').split('\n'); const hits = [];
    t.forEach((l, i) => { const sinVars = l.replace(/--[\w-]+\s*:[^;]+;/g, ''); const m = sinVars.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/g); if (m) hits.push({ linea: i + 1, colores: m.filter(c => !/^#(fff|ffffff|000|000000)$/i.test(c) && !/^rgba?\(\s*(255\s*,\s*255\s*,\s*255|0\s*,\s*0\s*,\s*0)/.test(c)) }); });
    const conColor = hits.filter(h => h.colores.length);
    R.coloresFijos[f] = { lineas: conColor.length, colores: conColor.reduce((a, h) => a + h.colores.length, 0), ejemplos: conColor.slice(0, 8).map(h => `${h.linea}: ${h.colores.slice(0, 3).join(' ')}`) };
  }
  const dir = path.join(__dirname, 'resultados'); fs.mkdirSync(dir, { recursive: true });
  const nombre = `salida-${R.fecha.slice(0, 16).replace(/[:T]/g, '-')}`; fs.writeFileSync(path.join(dir, nombre + '.json'), JSON.stringify(R, null, 1));
  const L = ['# Salida gráfica (' + R.fecha + ')', '', '| Concurso | Normal: fuera de zona segura | Normal: < 24 px | Largo: fuera de pantalla | Largo: recortados | Largo: < 20 px |', '|---|---|---|---|---|---|'];
  for (const c of R.concursos) L.push(`| ${c.concurso} | ${c.normal.fueraZonaSegura.length ? c.normal.fueraZonaSegura.slice(0, 3).join(', ') : '0'} | ${c.normal.menos24.length ? c.normal.menos24.slice(0, 3).join(', ') : '0'} | ${c.largo.fueraDePantalla.length ? c.largo.fueraDePantalla.slice(0, 2).join(', ') : '0'} | ${c.largo.recortados.length ? c.largo.recortados.slice(0, 2).join(', ') : '0'} | ${c.largo.menos20.length ? c.largo.menos20.slice(0, 2).join(', ') : '0'} |`);
  L.push('', '## Carga', '', ...Object.entries(R.carga).map(([k, v]) => `- ${k}: ${v.capturas} capturas; fracción máxima de píxeles blancos ${v.maxBlanco}, opacos ${v.maxOpaco}`), '', '## Colores fijos', '', ...Object.entries(R.coloresFijos).map(([k, v]) => `- ${k}: ${v.colores} en ${v.lineas} líneas · ${v.ejemplos.join(' · ')}`));
  fs.writeFileSync(path.join(dir, nombre + '.md'), L.join('\n') + '\n');
  process.stdout.write(`\nGuardado en tests/ux/resultados/${nombre}.md\n`);
}
main().catch(e => { console.error(e); process.exit(1); });
