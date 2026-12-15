// Idiomas de la interfaz. El programa está escrito en español; para otro idioma se traduce lo que se pinta
// (textos, placeholder, title, confirm/alert) con un diccionario. Los textos del concurso (el contenido) no se tocan
// salvo que coincidan exactamente con un texto de la interfaz.
(function () {
  const params = new URLSearchParams(location.search);
  let idioma = params.get('idioma') || params.get('lang') || '';
  if (!idioma) { try { const x = new XMLHttpRequest(); x.open('GET', '/api/idioma', false); x.send(); if (x.status === 200) idioma = JSON.parse(x.responseText).idioma || ''; } catch (e) { /* contenido no válido: se ignora */ } }
  idioma = idioma || 'es';
  window.IDIOMA = idioma;
  document.documentElement.lang = idioma;
  const D = (window.I18N || {})[idioma];
  if (idioma === 'es' || !D) { window.T = window.T || (x => x); return; }

  const exactos = new Map(), patrones = [];
  for (const [k, v] of Object.entries(D)) {
    if (/\{\d+\}/.test(k)) {
      const nombres = []; const re = new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\d+)\\?\}/g, (m, n) => { nombres.push(Number(n)); return '([\\s\\S]*?)'; }) + '$');
      patrones.push({ re, nombres, v });
    } else exactos.set(k, v);
  }
  const PRE = /^[\s.,;\p{Extended_Pictographic}️‍✓✗✕✥⚡⚔★●◀▶▼▲↶↺⟳⇩⇧⇪⌨⏸＋·•–—…:()\-+]*/u, POST = /[\s:…▶◀·.()]*$/;
  const cache = new Map();
  function nucleo(s) {
    if (exactos.has(s)) return exactos.get(s);
    for (const p of patrones) { const m = p.re.exec(s); if (m) { const val = []; p.nombres.forEach((n, i) => val[n] = m[i + 1]); return p.v.replace(/\{(\d+)\}/g, (x, n) => { const t = val[n] ?? ''; return exactos.get(t.trim()) || t; }); } }
    return null;
  }
  function tr(s) {
    if (typeof s !== 'string' || !/[A-Za-zÁÉÍÓÚáéíóúÑñ¿¡]{2}/.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    let r = null; const t = s.trim();
    if (t) {
      r = nucleo(t);
      if (r === null) { // sin iconos ni signos delante o detrás
        const a = (t.match(PRE) || [''])[0], resto = t.slice(a.length);
        if (a && resto) { const n = nucleo(resto); if (n !== null) r = a + n; }
        if (r === null) { const b = (resto.match(POST) || [''])[0], c = resto.slice(0, resto.length - b.length); if (c && c !== t) { const n = nucleo(c); if (n !== null) r = a + n + b; } }
      }
      if (r === null && t.includes(' · ')) { const partes = t.split(' · '), tr2 = partes.map(x => nucleo(x.trim()) ?? x); if (tr2.some((x, i) => x !== partes[i])) r = tr2.join(' · '); }
      if (r !== null) r = s.slice(0, s.indexOf(t[0])) + r + s.slice(s.lastIndexOf(t[t.length - 1]) + 1);
    }
    if (cache.size > 5000) cache.clear(); cache.set(s, r === null ? s : r);
    return r === null ? s : r;
  }
  window.T = tr;
  const ATR = ['placeholder', 'title', 'aria-label', 'alt'];
  const saltar = el => el && el.closest && el.closest('script,style,textarea,[translate="no"],.notr');
  function nodo(n) {
    if (n.nodeType === 3) { if (saltar(n.parentElement)) return; const v = n.nodeValue, t = tr(v); if (t !== v) n.nodeValue = t; return; }
    if (n.nodeType !== 1 || saltar(n)) return;
    for (const a of ATR) if (n.hasAttribute(a)) { const v = n.getAttribute(a), t = tr(v); if (t !== v) n.setAttribute(a, t); }
    if (n.tagName === 'INPUT' && (n.type === 'button' || n.type === 'submit') && n.value) n.value = tr(n.value);
    if (n.tagName === 'OPTION') { const v = n.textContent, t = tr(v); if (t !== v) n.textContent = t; return; }
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); let x; const lista = []; while ((x = w.nextNode())) lista.push(x);
    lista.forEach(nodo);
    n.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach(e => { if (saltar(e)) return; for (const a of ATR) if (e.hasAttribute(a)) { const v = e.getAttribute(a), t = tr(v); if (t !== v) e.setAttribute(a, t); } });
  }
  const obs = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') { nodo(m.target); continue; }
      if (m.type === 'attributes') { const e = m.target, v = e.getAttribute(m.attributeName); if (v) { const t = tr(v); if (t !== v) e.setAttribute(m.attributeName, t); } continue; }
      m.addedNodes.forEach(nodo);
    }
  });
  if (window.I18N_SOLO_T) { document.addEventListener('DOMContentLoaded', () => { document.title = tr(document.title); }); return; } // la salida solo traduce lo que pasa por T(): el contenido del concurso nunca
  const empezar = () => { nodo(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATR }); };
  if (document.body) empezar(); else document.addEventListener('DOMContentLoaded', empezar);
  const titulo = () => { const t = tr(document.title); if (t !== document.title) document.title = t; };
  document.addEventListener('DOMContentLoaded', titulo); setTimeout(titulo, 500);
  const c = window.confirm.bind(window), a = window.alert.bind(window), p = window.prompt.bind(window);
  window.confirm = m => c(trLargo(m)); window.alert = m => a(trLargo(m)); window.prompt = (m, d) => p(trLargo(m), d);
  function trLargo(m) { return String(m ?? '').split('\n').map(tr).join('\n'); }
})();
