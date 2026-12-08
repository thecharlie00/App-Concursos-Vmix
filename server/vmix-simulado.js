'use strict';
// Simulador de la API HTTP de vMix: sirve para ensayar las acciones de vMix sin tener vMix delante.
// Responde a /api con un XML parecido al de vMix y apunta cada función que recibe.
const http = require('http');

function crearSimulador() {
  const S = { activo: 1, preview: 2, overlays: [0, 0, 0, 0, 0, 0, 0, 0], log: [], servidor: null, puerto: 0,
    entradas: [{ n: 1, t: 'Cam 1', tipo: 'Capture' }, { n: 2, t: 'Cam 2', tipo: 'Capture' }, { n: 3, t: 'Cam 3', tipo: 'Capture' }, { n: 4, t: 'Cam 4', tipo: 'Capture' },
      { n: 5, t: 'Concurso (salida/principal)', tipo: 'Browser' }, { n: 6, t: 'Grafismo (salida/capa)', tipo: 'Browser' }, { n: 7, t: 'Cortinilla', tipo: 'Video' }] };
  const buscar = v => { if (v === undefined || v === '') return null; const n = Number(v); if (n && S.entradas.some(e => e.n === n)) return n; const e = S.entradas.find(x => x.t.toLowerCase() === String(v).toLowerCase() || x.t.toLowerCase().startsWith(String(v).toLowerCase())); return e ? e.n : null; };
  const esc = x => String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const xml = () => `<vmix><version>29.0.0.0</version><edition>Simulador</edition><inputs>${S.entradas.map(e => `<input key="sim-${e.n}" number="${e.n}" type="${e.tipo}" title="${esc(e.t)}" state="Running">${esc(e.t)}</input>`).join('')}</inputs><overlays>${S.overlays.map((o, i) => `<overlay number="${i + 1}">${o || ''}</overlay>`).join('')}</overlays><preview>${S.preview}</preview><active>${S.activo}</active></vmix>`;
  function funcion(q) {
    const fn = q.get('Function') || '', inp = buscar(q.get('Input')), nota = { hora: Date.now(), funcion: fn, input: q.get('Input') || '', valor: q.get('Value') || '', ok: true, efecto: '' };
    const corte = n => { if (n) { S.preview = S.activo; S.activo = n; } else { const a = S.activo; S.activo = S.preview; S.preview = a; } };
    if (/^(Cut|Fade|Merge|Wipe|Zoom|Stinger\d|CutDirect|FadeToBlack)$/i.test(fn)) { if (q.get('Input') && !inp) { nota.ok = false; nota.efecto = 'No existe la entrada «' + q.get('Input') + '»'; } else { corte(inp); nota.efecto = 'Programa: ' + (S.entradas.find(e => e.n === S.activo) || {}).t; } }
    else if (/^PreviewInput$/i.test(fn)) { if (!inp) { nota.ok = false; nota.efecto = 'No existe la entrada'; } else { S.preview = inp; nota.efecto = 'Preview: ' + S.entradas.find(e => e.n === inp).t; } }
    else if (/^ActiveInput$/i.test(fn)) { if (!inp) { nota.ok = false; nota.efecto = 'No existe la entrada'; } else { S.activo = inp; nota.efecto = 'Programa: ' + S.entradas.find(e => e.n === inp).t; } }
    else { const m = /^OverlayInput(\d)(In|Out|Off)?$/i.exec(fn); if (m) { const k = Number(m[1]) - 1; S.overlays[k] = (m[2] || '').toLowerCase() === 'in' || (!m[2] && !S.overlays[k]) ? (inp || 0) : 0; nota.efecto = `Overlay ${k + 1}: ` + (S.overlays[k] ? S.entradas.find(e => e.n === S.overlays[k]).t : 'fuera'); } else nota.efecto = 'Recibida'; }
    S.log.push(nota); if (S.log.length > 200) S.log.shift();
    return nota;
  }
  return {
    iniciar(puerto) {
      return new Promise((ok, ko) => {
        if (S.servidor) return ok(S.puerto);
        S.servidor = http.createServer((req, res) => {
          const u = new URL(req.url, 'http://x');
          if (!u.pathname.startsWith('/api')) { res.writeHead(404); return res.end(); }
          if (!u.searchParams.get('Function')) { res.writeHead(200, { 'Content-Type': 'text/xml' }); return res.end(xml()); }
          const n = funcion(u.searchParams); res.writeHead(n.ok ? 200 : 500, { 'Content-Type': 'text/plain' }); res.end(n.ok ? 'Function completed successfully.' : n.efecto);
        });
        S.servidor.on('error', ko); S.servidor.listen(puerto, '127.0.0.1', () => { S.puerto = S.servidor.address().port; ok(S.puerto); });
      });
    },
    detener() { if (S.servidor) { S.servidor.close(); S.servidor = null; } },
    estado() { return { encendido: !!S.servidor, puerto: S.puerto, programa: (S.entradas.find(e => e.n === S.activo) || {}).t, preview: (S.entradas.find(e => e.n === S.preview) || {}).t, overlays: S.overlays.map(o => o ? S.entradas.find(e => e.n === o).t : ''), entradas: S.entradas.map(e => e.t), log: S.log.slice(-40).reverse() }; }
  };
}
module.exports = { crearSimulador };
