'use strict';
// Cliente de la API de vMix (http://IP:8088/api). Lee el estado en XML y lanza funciones.
const http = require('http');

function peticion(ip, puerto, ruta, ms = 2500) {
  return new Promise((res, rej) => {
    const req = http.get({ host: ip, port: puerto, path: ruta, timeout: ms }, r => {
      let d = ''; r.setEncoding('utf8'); r.on('data', c => d += c); r.on('end', () => res({ status: r.statusCode, body: d }));
    });
    req.on('timeout', () => { req.destroy(new Error('vMix no responde (tiempo agotado)')); });
    req.on('error', rej);
  });
}
const attr = (s, k) => { const m = s.match(new RegExp(`\\b${k}="([^"]*)"`)); return m ? m[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>') : ''; };

async function estado(ip, puerto) {
  const r = await peticion(ip, puerto, '/api');
  if (r.status === 401) throw new Error('vMix pide contraseña: quítala en Settings → Web Controller');
  if (r.status !== 200) throw new Error('vMix respondió ' + r.status);
  const x = r.body;
  const entradas = [...x.matchAll(/<input\b([^>]*)>/g)].map(m => ({
    numero: Number(attr(m[1], 'number')), titulo: attr(m[1], 'title'), tipo: attr(m[1], 'type'), clave: attr(m[1], 'key'), estado: attr(m[1], 'state')
  }));
  const tag = t => { const m = x.match(new RegExp(`<${t}>([^<]*)</${t}>`)); return m ? m[1] : ''; };
  return { version: tag('version'), edicion: tag('edition'), programa: Number(tag('active')) || 0, preview: Number(tag('preview')) || 0, entradas };
}
async function funcion(ip, puerto, fn, params = {}) {
  const q = new URLSearchParams(Object.assign({ Function: fn }, Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''))));
  const r = await peticion(ip, puerto, '/api/?' + q.toString());
  if (r.status !== 200) throw new Error('vMix respondió ' + r.status + ' a ' + fn);
  return true;
}
module.exports = { estado, funcion };
