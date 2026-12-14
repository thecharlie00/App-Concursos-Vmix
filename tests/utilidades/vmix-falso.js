'use strict';
/* vMix falso para las pruebas: servidor HTTP en un puerto al azar que apunta cada llamada /api/?Function=… con su hora
 * (performance.timeOrigin + performance.now(), en ms con decimales) y que puede responder bien, lento, con error o no
 * responder. GET /api (sin Function) devuelve un XML de estado como el de vMix.
 *
 *   const v = await crearVmixFalso();           // { puerto, llamadas, modo(...), cerrar() }
 *   v.modo({ retraso: 2000 });                   // lento
 *   v.modo({ error: 500 });                      // responde 500
 *   v.modo({ mudo: true });                      // no responde nunca (el cliente agota su tiempo)
 */
const http = require('http');
const { performance } = require('perf_hooks');
const hora = () => performance.timeOrigin + performance.now();

function xmlEstado(entradas, programa, preview) {
  const inp = entradas.map((e, i) => `<input key="k${i + 1}" number="${i + 1}" type="${e.tipo || 'Browser'}" title="${e.titulo}" state="Running">${e.titulo}</input>`).join('');
  return `<vmix><version>27.0.0.49</version><edition>4K</edition><inputs>${inp}</inputs><active>${programa}</active><preview>${preview}</preview></vmix>`;
}

function crearVmixFalso({ entradas = [{ titulo: 'Camara' }, { titulo: 'PlatoLive' }, { titulo: 'Pausa' }] } = {}) {
  const llamadas = []; let config = { retraso: 0, error: 0, mudo: false }; let programa = 1, preview = 2;
  const colgadas = new Set();
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), t = hora();
    if (u.pathname !== '/api' && u.pathname !== '/api/') { res.writeHead(404); return res.end(); }
    const fn = u.searchParams.get('Function');
    const reg = { t, funcion: fn, params: Object.fromEntries([...u.searchParams].filter(([k]) => k !== 'Function')) };
    if (fn !== null) llamadas.push(reg);
    if (config.mudo) { colgadas.add(res); res.on('close', () => colgadas.delete(res)); return; }
    const responder = () => {
      if (config.error) { res.writeHead(config.error); return res.end('Error'); }
      if (fn === null) { res.writeHead(200, { 'Content-Type': 'text/xml' }); return res.end(xmlEstado(entradas, programa, preview)); }
      if (fn === 'Cut' || fn === 'Fade' || /^Stinger/.test(fn) || /^Merge|^Wipe|^Zoom/.test(fn)) { const p = programa; programa = preview; preview = p; }
      if (fn === 'PreviewInput') preview = Number(reg.params.Input) || preview;
      if (fn === 'ActiveInput' || fn === 'CutDirect') programa = Number(reg.params.Input) || programa;
      res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('Function completed successfully.');
    };
    if (config.retraso) setTimeout(responder, config.retraso); else responder();
  });
  return new Promise(ok => srv.listen(0, '127.0.0.1', () => ok({
    puerto: srv.address().port, llamadas,
    modo(c) { config = Object.assign({ retraso: 0, error: 0, mudo: false }, c); if (!config.mudo) colgadas.forEach(r => r.destroy()); },
    funciones: nombre => llamadas.filter(x => x.funcion === nombre),
    limpiar() { llamadas.length = 0; },
    estado: () => ({ programa, preview }),
    cerrar: () => new Promise(r => { colgadas.forEach(x => x.destroy()); srv.closeAllConnections && srv.closeAllConnections(); srv.close(() => r()); })
  })));
}
module.exports = { crearVmixFalso, hora };
