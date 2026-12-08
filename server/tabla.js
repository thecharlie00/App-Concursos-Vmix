'use strict';
// Contenido sincronizado con una hoja de cálculo: Google Sheets (enlace compartido o publicado), un CSV en internet o un CSV del disco.
const fs = require('fs');

function leerTabla(txt) {
  txt = String(txt || '').replace(/^﻿/, ''); const l0 = txt.split('\n')[0];
  const sep = txt.includes('\t') ? '\t' : (l0.split(';').length >= l0.split(',').length ? ';' : ',');
  const filas = []; let f = [], c = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) { if (ch === '"' && txt[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
    else if (ch === '"' && c === '') q = true;
    else if (ch === sep) { f.push(c); c = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; f.push(c); filas.push(f); f = []; c = ''; }
    else c += ch;
  }
  if (c !== '' || f.length) { f.push(c); filas.push(f); }
  return filas.filter(r => r.some(x => x.trim()));
}
function conv(col, v, recursos) {
  v = String(v == null ? '' : v).trim();
  if (col.tipo === 'numero') { if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v)) return Number(v.replace(/\./g, '').replace(',', '.')); return Number(v.replace(',', '.')) || 0; }
  if (col.tipo === 'select') { const o = col.opciones.find(o => o[0].toLowerCase() === v.toLowerCase() || o[1].toLowerCase() === v.toLowerCase()); return o ? o[0] : col.opciones[0][0]; }
  if (col.tipo === 'imagen') { const r = recursos.find(r => r.nombre.toLowerCase() === v.toLowerCase() || r.nombre.replace(/\.[^.]+$/, '').toLowerCase() === v.toLowerCase()); return r ? r.id : ''; }
  if (col.tipo === 'area') return v.split(/\s*;\s*|\r?\n/).filter(Boolean).join('\n');
  return v;
}
// Columnas por título si la primera fila los trae (en cualquier orden); si no, en el orden de los campos
function aItems(filas, campos, recursos) {
  let orden = campos.map((c, i) => i), faltan = 0;
  const norm = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (filas.length) {
    const cab = filas[0].map(norm), idx = campos.map(c => { const i = cab.indexOf(norm(c.label)); return i >= 0 ? i : cab.indexOf(norm(c.k)); });
    if (idx.some(i => i >= 0)) { orden = idx; filas = filas.slice(1); }
  }
  const items = filas.map(f => { const it = {}; campos.forEach((col, i) => { const v = orden[i] >= 0 ? f[orden[i]] : ''; it[col.k] = conv(col, v, recursos); if (col.tipo === 'imagen' && String(v || '').trim() && !it[col.k]) faltan++; }); return it; });
  return { items, faltanImagenes: faltan };
}
function urlDescarga(url) {
  url = String(url || '').trim();
  const g = url.match(/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (g && !/\/d\/e\//.test(url) && !/output=csv|format=csv/.test(url)) { const gid = (url.match(/[#&?]gid=(\d+)/) || [])[1] || '0'; return `https://docs.google.com/spreadsheets/d/${g[1]}/export?format=csv&gid=${gid}`; }
  if (/docs\.google\.com\/spreadsheets\/d\/e\//.test(url) && /pubhtml/.test(url)) return url.replace(/pubhtml.*$/, 'pub?output=csv');
  return url;
}
async function descargar(origen) {
  if (!/^https?:\/\//i.test(origen)) { if (!fs.existsSync(origen)) throw new Error('No existe el archivo ' + origen); return fs.readFileSync(origen, 'utf8'); }
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(urlDescarga(origen), { signal: ctl.signal, redirect: 'follow' });
    const txt = await r.text();
    if (!r.ok) throw new Error('La hoja respondió ' + r.status + (r.status === 401 || r.status === 403 || r.status === 404 ? ': compártela como «Cualquier persona con el enlace»' : ''));
    if (/^\s*<!doctype html|^\s*<html/i.test(txt)) throw new Error('Eso es una página, no una tabla: comparte la hoja como «Cualquier persona con el enlace» o usa Archivo → Compartir → Publicar en la web → CSV');
    return txt;
  } catch (e) { if (e.name === 'AbortError') throw new Error('La hoja tarda demasiado en responder'); throw e; } finally { clearTimeout(t); }
}
module.exports = { leerTabla, conv, aItems, urlDescarga, descargar };
