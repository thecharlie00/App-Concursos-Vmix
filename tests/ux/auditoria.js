#!/usr/bin/env node
'use strict';
/* Fase 6 · Auditoría automática de UI en Chrome (CDP), pantalla por pantalla y tamaño por tamaño:
 *  - objetivos de clic: < 44 px (y < 64 px en los botones de juego del Directo: paneles «Concurso» y «Pulsadores»);
 *  - contraste WCAG 2.1 de cada texto contra su fondo real (AA: 4,5:1; 3:1 en texto grande); los textos sobre
 *    imagen o degradado se cuentan aparte como «sin determinar»;
 *  - desbordes: barra horizontal de la página y textos recortados sin puntos suspensivos;
 *  - teclado (a 1366×768): recorrido con Tab real, foco visible (cambia outline o sombra) y saltos hacia atrás;
 *  - prefers-reduced-motion: animaciones que siguen corriendo en las vistas de control (y que la salida NO lo
 *    respeta, porque es para emisión);
 *  - capturas JPEG de cada pantalla y tamaño en la carpeta que se indique.
 *
 *   node tests/ux/auditoria.js [carpeta-de-capturas]
 * Deja tests/ux/resultados/auditoria-<fecha>.{json,md}.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { entrada } = require('../utilidades/entrada');
const { guion } = require('../utilidades/guion');
const CAP = process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'ux-')); fs.mkdirSync(CAP, { recursive: true });

const ESCRITORIO = [[1366, 768], [1920, 1080], [2560, 1440]];
const MOVIL = [[360, 640, 'vertical'], [390, 844, 'vertical'], [640, 360, 'horizontal'], [844, 390, 'horizontal']];
const PAGINAS_APP = ['inicio', 'galeria', 'concursos', 'programas', 'contenido', 'transiciones', 'tema', 'biblioteca', 'salidas', 'ayuda', 'directo', 'resultados'];

const AUDITAR = `(() => {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.bottom > 0 && r.right > 0 && r.top < innerHeight * 3 && r.left < innerWidth; };
  const nombre = e => ((e.getAttribute('aria-label') || e.title || e.textContent || e.value || e.placeholder || e.tagName).trim().replace(/\\s+/g, ' ').slice(0, 40));
  // Objetivos de clic
  const OBJ = 'button, a[href], a[data-p], input:not([type=hidden]), select, textarea, [onclick], [role=button], [tabindex]:not([tabindex="-1"])';
  const objs = [...document.querySelectorAll(OBJ)].filter(vis).filter(e => !e.closest('[disabled]') && !(e.type === 'checkbox' && e.closest('label')) && !(e.type === 'radio' && e.closest('label')));
  // un checkbox dentro de su etiqueta cuenta con el tamaño de la etiqueta
  const tam = e => { const l = (e.type === 'checkbox' || e.type === 'radio') && e.closest('label'); const r = (l || e).getBoundingClientRect(); return [r.width, r.height]; };
  const peq = objs.filter(e => Math.min(...tam(e)) < 44);
  const juego = objs.filter(e => e.closest('[data-panel=mod], [data-panel=pul]') && e.tagName === 'BUTTON');
  const juegoPeq = juego.filter(e => Math.min(...tam(e)) < 64);
  // Contraste
  const rgba = c => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const mezcla = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const fondoDe = e => { const capas = []; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage && s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c && c[3] > 0) { capas.push(c); if (c[3] >= 1) break; } } let f = [255, 255, 255, 1]; for (let i = capas.length - 1; i >= 0; i--) f = mezcla(capas[i], f); return f; };
  const textos = [...document.querySelectorAll('body *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && vis(e) && !e.closest('svg, iframe, [aria-hidden=true]'));
  let ind = 0; const fallos = [];
  for (const e of textos) { const s = getComputedStyle(e), c = rgba(s.color), f = fondoDe(e); if (!c || !f) { ind++; continue; }
    const fg = mezcla(c, f), L1 = lum(fg), L2 = lum(f), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05), px = parseFloat(s.fontSize), grande = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
    if (ratio < (grande ? 3 : 4.5)) fallos.push({ texto: nombre(e), ratio: +ratio.toFixed(2), px, color: s.color, fondo: 'rgb(' + f.slice(0, 3).map(Math.round).join(',') + ')' }); }
  // Desbordes
  const scrollH = document.scrollingElement.scrollWidth > innerWidth + 1;
  const recortados = textos.filter(e => { const s = getComputedStyle(e); return e.scrollWidth > e.clientWidth + 2 && /hidden|clip/.test(s.overflowX) && s.textOverflow !== 'ellipsis'; }).map(nombre);
  const fuentes = textos.map(e => parseFloat(getComputedStyle(e).fontSize));
  return { objetivos: objs.length, pequenos: peq.length, ejemplosPequenos: peq.slice(0, 8).map(e => nombre(e) + ' (' + tam(e).map(Math.round).join('×') + ')'),
    botonesJuego: juego.length, juegoPequenos: juegoPeq.length, ejemplosJuego: juegoPeq.slice(0, 6).map(e => nombre(e) + ' (' + tam(e).map(Math.round).join('×') + ')'),
    textos: textos.length, contrasteFallos: fallos.length, contrasteSinDeterminar: ind, ejemplosContraste: fallos.sort((a, b) => a.ratio - b.ratio).slice(0, 6),
    scrollHorizontal: scrollH, recortados: recortados.length, ejemplosRecortados: recortados.slice(0, 5), fuenteMin: fuentes.length ? Math.min(...fuentes) : null };
})()`;

// Foco visible y orden de tabulación (Tab real)
async function teclado(pg, E, n = 60) {
  await pg.evaluar('document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); 1');
  const pasos = [];
  for (let i = 0; i < n; i++) {
    await E.tecla('Tab');
    const r = await pg.evaluar(`(() => { const a = document.activeElement; if (!a || a === document.body) return null; const s = getComputedStyle(a), r = a.getBoundingClientRect();
      const visible = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none') || a.matches(':focus-visible') && s.outlineStyle !== 'none';
      return { quien: (a.getAttribute('aria-label') || a.textContent || a.value || a.tagName).trim().replace(/\\s+/g, ' ').slice(0, 30), x: Math.round(r.left), y: Math.round(r.top + scrollY + (() => { let t = 0; for (let n = a.parentElement; n; n = n.parentElement) t += n.scrollTop || 0; return t; })()), zona: a.closest('nav, aside, #barra, header, #menu, .lateral') || a === document.body || a.id === 'bMini' ? 'nav' : 'main', visible, outline: s.outlineStyle + ' ' + s.outlineWidth, sombra: s.boxShadow !== 'none' }; })()`);
    if (!r) continue; pasos.push(r);
  }
  const sinFoco = pasos.filter(p => !p.visible), // 3.17: posiciones dentro de su contenedor con scroll; no cuentan el paso de la barra/menú al contenido ni la
  // vuelta al principio (el Tab da la vuelta), que son lo esperado
  atras = pasos.filter((p, i) => i > 0 && p.zona === 'main' && pasos[i - 1].zona === 'main' && p.y < pasos[i - 1].y - 40 && Math.abs(pasos[i - 1].x - p.x) < 200).length; // un cambio de columna (a izquierda o derecha) es leer en orden
  return { recorridos: pasos.length, sinFocoVisible: sinFoco.length, ejemplosSinFoco: [...new Set(sinFoco.map(p => p.quien))].slice(0, 6), saltosAtras: atras };
}

// Animaciones vivas con prefers-reduced-motion: reduce
async function movimiento(pg) {
  await pg.enviar('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await pg.enviar('Page.reload'); await espera(2500);
  const r = await pg.evaluar(`(() => { const a = document.getAnimations().filter(x => x.playState === 'running' && x.effect && (x.effect.getComputedTiming().duration > 50 || x.effect.getComputedTiming().iterations === Infinity));
    return { animando: a.length, infinitas: a.filter(x => x.effect.getComputedTiming().iterations === Infinity).length, ejemplos: [...new Set(a.map(x => (x.animationName || x.transitionProperty || 'waapi') + ' @ ' + ((x.effect.target && x.effect.target.className) || '').toString().split(' ')[0]))].slice(0, 6) }; })()`);
  await pg.enviar('Emulation.setEmulatedMedia', { features: [] });
  return r;
}

async function main() {
  const S = await arrancar(); const mods = await S.sembrar();
  await S.post('/api/directo/cargar', { episodio: 'ep_preguntas' }); await espera(500);
  for (const a of guion('preguntas', { pasos: 3, semilla: 2 })) await S.post('/api/directo/accion', a);
  const enl = await S.get('/api/pulsadores/enlaces?base=' + encodeURIComponent(S.base));
  const urlPulsador = enl.enlaces[0].url;
  const nav = await abrirNavegador(); const R = { fecha: new Date().toISOString(), pantallas: [] };
  const anota = (pantalla, tam, a, extra = {}) => { R.pantallas.push(Object.assign({ pantalla, tam }, a, extra)); process.stdout.write(`  ${pantalla} ${tam}: ${a.pequenos}/${a.objetivos} < 44 px · juego ${a.juegoPequenos}/${a.botonesJuego} < 64 · contraste ${a.contrasteFallos} fallos (${a.contrasteSinDeterminar} sin determinar) · scroll-h ${a.scrollHorizontal} · recortados ${a.recortados}${extra.teclado ? ` · Tab ${extra.teclado.sinFocoVisible}/${extra.teclado.recorridos} sin foco visible, ${extra.teclado.saltosAtras} saltos atrás` : ''}${extra.movimiento ? ` · reducido: ${extra.movimiento.animando} animando` : ''}\n`); };
  try {
    // ---------- App (escritorio) ----------
    for (const [w, h] of ESCRITORIO) {
      const pg = await nav.pagina(S.base + '/#inicio', { ancho: w, alto: h }); const E = entrada(pg); await espera(2000);
      for (const p of PAGINAS_APP) {
        await pg.evaluar(`location.hash = '#${p}'`); await espera(p === 'directo' ? 2200 : 1300);
        const a = await pg.evaluar(AUDITAR); await pg.captura(path.join(CAP, `app-${p}-${w}x${h}.jpg`), { formato: 'jpeg', calidad: 60 });
        const extra = {};
        if (w === 1366) { extra.teclado = await teclado(pg, E); }
        anota('app #' + p, `${w}×${h}`, a, extra);
      }
      if (w === 1366) { // movimiento reducido en dos vistas de control
        for (const p of ['inicio', 'directo']) { await pg.evaluar(`location.hash = '#${p}'`); await espera(800); const m = await movimiento(pg); R.pantallas.find(x => x.pantalla === 'app #' + p && x.tam === '1366×768').movimiento = m; process.stdout.write(`  reducido #${p}: ${JSON.stringify(m)}\n`); }
      }
      await pg.cerrar();
    }
    // ---------- Móvil ----------
    const MOVILES = [['presentador', '/presentador'], ['votar', '/votar'], ['pulsador', urlPulsador || '/pulsador']];
    for (const [w, h, o] of MOVIL) {
      for (const [n, u] of MOVILES) {
        const pg = await nav.pagina(null, { ancho: w, alto: h });
        await pg.enviar('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true, screenOrientation: { type: o === 'vertical' ? 'portraitPrimary' : 'landscapePrimary', angle: o === 'vertical' ? 0 : 90 } });
        await pg.enviar('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        await pg.navegar(u.startsWith('http') ? u : S.base + u); await espera(2000);
        const a = await pg.evaluar(AUDITAR); await pg.captura(path.join(CAP, `movil-${n}-${w}x${h}.jpg`), { formato: 'jpeg', calidad: 60 });
        const extra = {}; if (w === 390 && n === 'presentador') extra.movimiento = await movimiento(pg);
        anota(n, `${w}×${h} ${o}`, a, extra); await pg.cerrar();
      }
    }
    // ---------- Recinto y salida (pantallas de emisión: sin reduced-motion) ----------
    for (const [n, u] of [['recinto', '/recinto'], ['salida', '/salida/principal']]) {
      const pg = await nav.pagina(S.base + u, { ancho: 1920, alto: 1080 }); await espera(2500);
      const a = await pg.evaluar(AUDITAR); await pg.captura(path.join(CAP, `${n}-1920x1080.jpg`), { formato: 'jpeg', calidad: 60 });
      anota(n, '1920×1080', a, n === 'salida' ? { movimiento: await movimiento(pg) } : {}); await pg.cerrar();
    }
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
  const dir = path.join(__dirname, 'resultados'); fs.mkdirSync(dir, { recursive: true });
  const nombre = `auditoria-${R.fecha.slice(0, 16).replace(/[:T]/g, '-')}`;
  fs.writeFileSync(path.join(dir, nombre + '.json'), JSON.stringify(R, null, 1));
  const L = ['# Auditoría de UI (' + R.fecha + ')', '', '| Pantalla | Tamaño | Objetivos < 44 px | Juego < 64 px | Contraste < AA (sin determinar) | Scroll horizontal | Recortados | Tab: sin foco visible / saltos atrás | Animando con «reduced-motion» |', '|---|---|---|---|---|---|---|---|---|'];
  for (const p of R.pantallas) L.push(`| ${p.pantalla} | ${p.tam} | ${p.pequenos} / ${p.objetivos} | ${p.botonesJuego ? p.juegoPequenos + ' / ' + p.botonesJuego : '—'} | ${p.contrasteFallos} (${p.contrasteSinDeterminar}) | ${p.scrollHorizontal ? '**sí**' : 'no'} | ${p.recortados} | ${p.teclado ? p.teclado.sinFocoVisible + ' / ' + p.teclado.recorridos + ' · ' + p.teclado.saltosAtras : '—'} | ${p.movimiento ? p.movimiento.animando + ' (' + p.movimiento.infinitas + ' infinitas)' : '—'} |`);
  L.push('', '## Ejemplos', '');
  for (const p of R.pantallas) { const ej = [...(p.ejemplosPequenos || []).slice(0, 4), ...(p.ejemplosJuego || []).slice(0, 3).map(x => 'juego: ' + x)]; const c = (p.ejemplosContraste || []).slice(0, 3).map(x => `«${x.texto}» ${x.ratio}:1 (${x.px}px)`);
    if (ej.length || c.length || (p.ejemplosRecortados || []).length || (p.teclado && p.teclado.ejemplosSinFoco.length)) L.push(`- **${p.pantalla} ${p.tam}**: ${ej.join('; ')}${c.length ? ' · contraste: ' + c.join('; ') : ''}${(p.ejemplosRecortados || []).length ? ' · recortados: ' + p.ejemplosRecortados.join('; ') : ''}${p.teclado && p.teclado.ejemplosSinFoco.length ? ' · sin foco visible: ' + p.teclado.ejemplosSinFoco.join('; ') : ''}`); }
  fs.writeFileSync(path.join(dir, nombre + '.md'), L.join('\n') + '\n');
  process.stdout.write(`\nGuardado en tests/ux/resultados/${nombre}.md · capturas en ${CAP}\n`);
}
main().catch(e => { console.error(e); process.exit(1); });
