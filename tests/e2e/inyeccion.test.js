'use strict';
// Fase 1.4 · Inyección de HTML: todos los textos que escribe el operador o el público (contenido de cada concurso,
// títulos, nombres de jugadores, chat) se cargan con una etiqueta <img onerror> única y se juega cada concurso en la
// salida, el control y el presentador. Si alguna llega a ejecutarse o a crear un elemento, la prueba dice de dónde vino.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { guion } = require('../utilidades/guion');

const carga = id => `<img src=x data-xss="${id}" onerror="(window.__xss=window.__xss||[]).push('${id}')">${id}`;
const NO_TOCAR = new Set(['letra', 'correcta', 'tipo', 'ronda', 'valor', 'x', 'y', 'zonas', 'imagen', 'audio', 'fecha', 'puntos', 'pos', 'intruso']);
function contaminar(mod, items) {
  return items.map((it, i) => {
    const o = Object.assign({}, it);
    for (const k of Object.keys(o)) {
      if (typeof o[k] !== 'string' || !o[k] || NO_TOCAR.has(k)) continue;
      const id = `${mod}.${i}.${k}`;
      if (k === 'respuestas') o[k] = o[k].split(/\r?\n|;/).filter(Boolean).map((l, n) => { const m = l.match(/[\s:=\-–]+(\d+)\s*$/); return carga(id + n) + (m ? ' ' + m[1] : ''); }).join('\n');
      else if (k === 'palabras') o[k] = o[k].split(/[,;\n]/).map((w, n) => carga(id + n)).join(', ');
      else if (k === 'frase' && mod === 'hueco') o[k] = carga(id) + ' [palabra]';
      else o[k] = carga(id);
    }
    return o;
  });
}

test('ningún texto de usuario se interpreta como HTML en la salida, el control ni el presentador', { timeout: 15 * 60e3 }, async () => {
  const S = await arrancar(); const nav = await abrirNavegador();
  try {
    const mods = (await S.get('/api/modulos')).modulos, p = await S.get('/api/proyecto'), guiones = {};
    for (const [mid, m] of Object.entries(mods)) {
      const items = contaminar(mid, (m.ejemplo && m.ejemplo.items) || []);
      p.plantillas.push({ id: 'pl_' + mid, nombre: carga('plantilla.' + mid), modulo: mid, reglas: {}, escena: { titulo: carga('titulo.' + mid), subtitulo: carga('subtitulo.' + mid), mostrarTitulo: true }, sonidos: {}, vmix: [] });
      p.episodios.push({ id: 'ep_' + mid, nombre: carga('episodio.' + mid), plantillaId: 'pl_' + mid, contenido: { items }, jugadores: [{ nombre: carga('jugador0.' + mid), color: '#ff3d63' }, { nombre: carga('jugador1.' + mid), color: '#3d6bff' }], rotulos: {}, crono: { segundos: 30 } });
      guiones[mid] = guion(mid, { items, pasos: 10 });
    }
    p.nombre = carga('proyecto');
    const r = await S.post('/api/proyecto', p, 'PUT'); assert.ok(r && !r.error, JSON.stringify(r));

    const sal = await nav.pagina(S.base + '/salida/principal?mute=1', { ancho: 1280, alto: 720 });
    const pre = await nav.pagina(S.base + '/presentador', { ancho: 390, alto: 844 });
    const ctl = await nav.pagina(S.base + '/#directo', { ancho: 1920, alto: 1080 });
    await espera(1500);
    const vistas = { salida: sal, presentador: pre, control: ctl }, hallados = {}, mostrados = [];
    const revisar = async etiqueta => {
      for (const [n, pg] of Object.entries(vistas)) {
        const x = await pg.evaluar(`({ ejecutados: window.__xss || [], elementos: [...document.querySelectorAll('[data-xss]')].map(e => e.dataset.xss) })`);
        for (const id of [...x.ejecutados, ...x.elementos]) (hallados[`${n} · ${id}`] = hallados[`${n} · ${id}`] || etiqueta);
      }
    };
    for (const mid of Object.keys(mods)) {
      await S.post('/api/directo/cargar', { episodio: 'ep_' + mid }); await espera(500);
      for (const a of guiones[mid]) { await S.post('/api/directo/accion', a); await espera(120); }
      await S.post('/api/directo/accion', { m: 'puntos', j: 0, delta: 10 }); await S.post('/api/directo/accion', { m: 'marcador', v: true });
      await espera(700); // deja acabar la animación de cambio de diseño (la carrera con un `completo` es PL-016, con su propia prueba) await revisar(mid);
      if (await sal.evaluar(`document.getElementById('stage').textContent.includes('<img src=x')`)) mostrados.push(mid);
    }
    // Las demás páginas del control (incluido el editor de cada concurso) con el proyecto contaminado
    for (const pag of ['inicio', 'concursos', 'plantillas', 'contenido', 'programas', 'resultados', 'salidas', 'tema', 'transiciones', 'biblioteca', 'galeria']) {
      await ctl.evaluar(`location.hash = '${pag}'; 0`); await espera(500); await revisar('página ' + pag);
    }
    for (const mid of Object.keys(mods)) {
      await ctl.evaluar(`location.hash = 'contenido'; 0`); await espera(250);
      const ok = await ctl.evaluar(`(() => { const s = document.querySelector('#edPl'); if (!s) return false; s.value = 'pl_${mid}'; s.dispatchEvent(new Event('change')); return true; })()`);
      if (ok) { await espera(300); await revisar('editor ' + mid); }
    }
    // Chat del público, con nombre y texto con HTML
    await S.post('/api/chat', { accion: 'prueba', nombre: carga('chat.nombre'), texto: carga('chat.texto') }); await espera(600); await revisar('chat');
    // Control de la propia prueba: el texto llegó a la pantalla (escapado) y un HTML sin escapar sí se detecta
    assert.ok(mostrados.length >= 30, 'la carga se vio como texto en pocos concursos: ' + mostrados.join(','));
    await sal.evaluar(`document.getElementById('stage').insertAdjacentHTML('beforeend', ${JSON.stringify(carga('control-positivo'))}); 0`); await espera(300);
    const pos = await sal.evaluar(`(window.__xss || []).includes('control-positivo')`); assert.ok(pos, 'la prueba no detecta un HTML sin escapar');
    await sal.evaluar(`window.__xss = (window.__xss || []).filter(x => x !== 'control-positivo'); document.querySelectorAll('[data-xss="control-positivo"]').forEach(e => e.remove()); 0`);
    const lista = Object.entries(hallados).map(([k, v]) => `${k} (en ${v})`);
    assert.deepEqual(lista, [], 'HTML de usuario interpretado:\n' + lista.join('\n'));
    for (const [n, pg] of Object.entries(vistas)) assert.deepEqual(pg.errores.filter(e => !/favicon|ERR_|Failed to load resource/.test(e)), [], 'errores en ' + n);
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});
