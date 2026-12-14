'use strict';
/* Ratón y teclado de verdad por CDP (Input.dispatchMouseEvent / dispatchKeyEvent): generan pointerdown, pointermove,
 * dblclick, keydown… igual que una persona, con Mayús, Ctrl y Alt.
 *
 *   const E = entrada(pg);
 *   await E.clic(x, y); await E.dobleClic(x, y); await E.arrastrar([x0, y0], [x1, y1], { pasos: 12, mods: { shift: true } });
 *   await E.tecla('k'); await E.tecla('z', { ctrl: true }); await E.tecla('ArrowRight');
 *   const r = await E.caja('#trNueva');      // { x, y, w, h, cx, cy } en px de la ventana (antes la hace visible)
 */
const espera = ms => new Promise(r => setTimeout(r, ms));
const MODS = m => (m && m.alt ? 1 : 0) | (m && m.ctrl ? 2 : 0) | (m && m.meta ? 4 : 0) | (m && m.shift ? 8 : 0);
const TECLAS = {
  Enter: { code: 'Enter', vk: 13, text: '\r' }, Tab: { code: 'Tab', vk: 9 }, Escape: { code: 'Escape', vk: 27 }, ' ': { code: 'Space', vk: 32, text: ' ' },
  ArrowLeft: { code: 'ArrowLeft', vk: 37 }, ArrowRight: { code: 'ArrowRight', vk: 39 }, ArrowUp: { code: 'ArrowUp', vk: 38 }, ArrowDown: { code: 'ArrowDown', vk: 40 },
  Delete: { code: 'Delete', vk: 46 }, Backspace: { code: 'Backspace', vk: 8 }, Home: { code: 'Home', vk: 36 }, End: { code: 'End', vk: 35 }
};

function entrada(pg) {
  const raton = (type, x, y, o = {}) => pg.enviar('Input.dispatchMouseEvent', Object.assign({ type, x, y, modifiers: MODS(o.mods), button: o.boton || (type === 'mouseMoved' && !o.pulsado ? 'none' : 'left'), buttons: o.pulsado || type === 'mousePressed' ? 1 : 0, clickCount: o.clics || (type === 'mouseMoved' ? 0 : 1) }));
  const E = {
    async caja(sel) {
      const r = await pg.evaluar(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()`);
      if (!r) throw new Error('No encuentro ' + sel); return r;
    },
    async clic(x, y, o = {}) { await raton('mouseMoved', x, y, o); await raton('mousePressed', x, y, o); await raton('mouseReleased', x, y, o); await espera(o.espera == null ? 60 : o.espera); },
    async clicEn(sel, o) { const r = await E.caja(sel); return E.clic(r.cx, r.cy, o); },
    async dobleClic(x, y, o = {}) { await raton('mouseMoved', x, y, o); await raton('mousePressed', x, y, Object.assign({}, o, { clics: 1 })); await raton('mouseReleased', x, y, Object.assign({}, o, { clics: 1 })); await raton('mousePressed', x, y, Object.assign({}, o, { clics: 2 })); await raton('mouseReleased', x, y, Object.assign({}, o, { clics: 2 })); await espera(80); },
    /** Arrastra en `pasos` movimientos (con `msPaso` entre ellos). Devuelve las horas de cada movimiento. */
    async arrastrar([x0, y0], [x1, y1], { pasos = 10, msPaso = 16, mods } = {}) {
      await raton('mouseMoved', x0, y0, { mods }); await raton('mousePressed', x0, y0, { mods });
      for (let i = 1; i <= pasos; i++) { await raton('mouseMoved', x0 + (x1 - x0) * i / pasos, y0 + (y1 - y0) * i / pasos, { mods, pulsado: true }); if (msPaso) await espera(msPaso); }
      await raton('mouseReleased', x1, y1, { mods }); await espera(80);
    },
    async tecla(key, mods = {}) {
      const t = TECLAS[key] || { code: /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : /^\d$/.test(key) ? 'Digit' + key : key, vk: key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0, text: key.length === 1 ? key : undefined };
      const texto = mods.ctrl || mods.alt || mods.meta ? undefined : t.text;
      await pg.enviar('Input.dispatchKeyEvent', { type: texto ? 'keyDown' : 'rawKeyDown', key, code: t.code, windowsVirtualKeyCode: t.vk, nativeVirtualKeyCode: t.vk, modifiers: MODS(mods), text: texto, unmodifiedText: texto });
      await pg.enviar('Input.dispatchKeyEvent', { type: 'keyUp', key, code: t.code, windowsVirtualKeyCode: t.vk, nativeVirtualKeyCode: t.vk, modifiers: MODS(mods) });
      await espera(40);
    },
    async escribir(texto) { await pg.enviar('Input.insertText', { text: texto }); await espera(40); }
  };
  return E;
}
module.exports = { entrada };
