'use strict';
/* Recorrer una tarea de usuario como lo haría una persona (Fase 6.2): se hace clic en lo que se VE (por su texto),
 * se escribe con el teclado y se cuenta todo: clics, teclas, pantallas visitadas, errores en consola y lo que tarda
 * la interfaz en responder a cada clic (primer cambio del DOM tras el clic).
 *
 *   const T = tarea(pg);
 *   await T.clic('＋ Usar', { dentro: '.tarjeta:has(h3:contains(...))' });   // por texto visible
 *   await T.escribir('Mi programa'); await T.tecla('Enter');
 *   T.resumen() → { clics, teclas, pantallas, respuestaMs: { p50, max }, klmSegundos }
 * klmSegundos: estimación con el modelo KLM (Card, Moran y Newell): apuntar y hacer clic 1,1 s, tecla 0,28 s,
 * pensar antes de cada acción que cambia de pantalla 1,35 s. Es una cota orientativa, no un cronómetro de persona.
 */
const { entrada } = require('./entrada');
const espera = ms => new Promise(r => setTimeout(r, ms));

function tarea(pg) {
  const E = entrada(pg), cuenta = { clics: 0, teclas: 0, pantallas: new Set(), respuesta: [], pasos: [], dialogos: [] };
  // Los confirm()/alert() nativos bloquean la página: se aceptan como haría el operador (y se cuentan: son un clic más)
  pg.en('Page.javascriptDialogOpening', d => { cuenta.dialogos.push(d.type + ': ' + d.message.slice(0, 80)); cuenta.clics++; if (d.type === 'prompt' && T.textoDialogo != null) cuenta.teclas += T.textoDialogo.length; pg.enviar('Page.handleJavaScriptDialog', { accept: true, promptText: T.textoDialogo != null ? T.textoDialogo : d.defaultPrompt }).catch(() => {}); });
  // fila: el texto de algo que está en la misma fila (p. ej. el nombre del jugador): se busca dentro del menor
  // antepasado de ese texto que contenga el botón
  const BUSCA = (texto, dentro, exacto, fila) => `(() => { let raiz = ${dentro ? `document.querySelector(${JSON.stringify(dentro)})` : 'document'}; if (!raiz) return null;
    ${fila ? `{ const f = [...raiz.querySelectorAll('*')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim() === ${JSON.stringify(fila)}))[0]; if (!f) return null; let a = f; while (a && a !== raiz && ![...a.querySelectorAll('button, [onclick]')].some(b => (b.textContent || '').includes(${JSON.stringify(texto)}))) a = a.parentElement; raiz = a || raiz; }` : ''}
    const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const t = ${JSON.stringify(texto)}, norm = s => (s || '').replace(/\\s+/g, ' ').trim();
    const c = [...raiz.querySelectorAll('button, a, [onclick], [role=button], .it, [data-op], label, summary, [data-tr], [data-p], [data-k], .btn, option, li, .tarj, .card')].filter(vis)
      .filter(e => { const x = norm(e.textContent) || norm(e.title) || norm(e.getAttribute('aria-label')); return ${exacto ? 'x === t' : 'x.includes(t)'}; });
    c.sort((a, b) => norm(a.textContent).length - norm(b.textContent).length); const e = c[0]; if (!e) return null;
    e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, que: norm(e.textContent).slice(0, 40) }; })()`;
  const T = {
    E, textoDialogo: null, // lo que se escribe en un prompt() nativo
    async clic(texto, { dentro, exacto, mods, opcional, fila } = {}) {
      const p = await pg.evaluar(BUSCA(texto, dentro, exacto, fila));
      if (!p) { if (opcional) return false; throw new Error(`No veo «${texto}»${dentro ? ' dentro de ' + dentro : ''} en ${await pg.evaluar('location.hash')}`); }
      await pg.evaluar(`window.__mt = 0; window.__mo && window.__mo.disconnect(); window.__mo = new MutationObserver(() => { if (!window.__mt) window.__mt = performance.now(); }); window.__mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); window.__t0 = performance.now(); 1`);
      await E.clic(p.x, p.y, { mods, espera: 0 }); cuenta.clics++;
      await espera(120);
      const ms = await pg.evaluar('window.__mt ? window.__mt - window.__t0 : null'); if (ms != null) cuenta.respuesta.push(ms);
      cuenta.pantallas.add(await pg.evaluar('location.hash')); cuenta.pasos.push('clic «' + p.que + '»'); await espera(250);
      return true;
    },
    async clicEn(sel) { const r = await E.caja(sel); await E.clic(r.cx, r.cy); cuenta.clics++; cuenta.pasos.push('clic ' + sel); await espera(300); },
    async escribir(texto) { await E.escribir(texto); cuenta.teclas += texto.length; cuenta.pasos.push('escribe «' + texto + '»'); await espera(150); },
    async tecla(k, mods) { await E.tecla(k, mods); cuenta.teclas++; cuenta.pasos.push('tecla ' + (mods && mods.ctrl ? 'Ctrl+' : '') + k); await espera(200); },
    async ir(hash) { await T.clic(hash, { opcional: false }); },
    resumen() {
      const r = cuenta.respuesta.slice().sort((a, b) => a - b);
      return { clics: cuenta.clics, teclas: cuenta.teclas, pantallas: cuenta.pantallas.size, respuestaMs: r.length ? { p50: +r[Math.floor(r.length / 2)].toFixed(0), max: +r[r.length - 1].toFixed(0) } : null,
        klmSegundos: +(cuenta.clics * 1.1 + cuenta.teclas * 0.28 + cuenta.clics * 1.35).toFixed(1), dialogos: cuenta.dialogos, pasos: cuenta.pasos };
    }
  };
  return T;
}
module.exports = { tarea };
