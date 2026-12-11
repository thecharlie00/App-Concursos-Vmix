'use strict';
/*
 * «El chat adivina»: el público escribe la respuesta en el chat de Twitch o YouTube y PlatóLive la reconoce sola.
 * Cada concurso dice qué respuestas valen ahora mismo y qué acción hacer cuando alguien acierta.
 * Además lleva el ranking del chat de la temporada (quién acierta más), que se puede enseñar en pantalla.
 */
const { normLetra, partesHueco } = require('../web/compartido');

// «¡El Búho!» → «buho»; quita artículos del principio, signos y espacios de más (la ñ se mantiene)
const ARTICULOS = /^(el|la|los|las|un|una|unos|unas|lo|the|a|an|l)\s+/;
function normalizar(t) {
  const s = [...String(t || '').toLowerCase()].map(c => /[a-zñ0-9]/.test(c) ? c : /\p{L}/u.test(c) ? normLetra(c).toLowerCase() : ' ').join('');
  return s.replace(/\s+/g, ' ').trim().replace(ARTICULOS, '').trim();
}
// Distancia de edición (para perdonar una errata en respuestas largas)
function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
// Una respuesta puede traer alternativas («Oca / Ganso») o ser «Título – Artista» (vale solo el título)
function variantes(r) {
  const out = new Set();
  String(r || '').split(/\s*[\/|]\s*/).forEach(p => { const n = normalizar(p); if (n) out.add(n); const t = p.split(/\s+[–—-]\s+/)[0]; if (t && t !== p) { const nt = normalizar(t); if (nt) out.add(nt); } const sinPar = p.replace(/\s*\([^)]*\)\s*/g, ' '); if (sinPar !== p) { const np = normalizar(sinPar); if (np) out.add(np); } });
  return [...out];
}
function coincide(mensaje, respuesta, tolerante) {
  const m = normalizar(mensaje); if (!m) return false;
  return variantes(respuesta).some(v => v === m || (tolerante && v.length >= 5 && distancia(v, m) <= (v.length >= 9 ? 2 : 1)));
}
// Respuestas que valen ahora mismo en cada concurso: [{ respuesta, accion, args }]
const lineasDe = t => String(t || '').split(/\r?\n|;/).map(x => x.trim()).filter(Boolean);
function objetivos(modulo, st, items, M) {
  const it = items[st.idx] || {}, uno = (respuesta, accion, args = {}) => respuesta ? [{ respuesta, accion, args }] : [];
  switch (modulo) {
    case 'revelado': return st.resuelto ? [] : uno(it.respuesta, 'resolver');
    case 'pistas': return st.fase === 'jugando' ? uno(it.respuesta, 'acierto') : [];
    case 'letras': return st.resuelto ? [] : uno(String(it.frase || '').replace(/\s*[\/|]\s*/g, ' '), 'resolver'); // la barra solo corta filas
    case 'rosco': return !st.terminado && st.e && st.e[st.actual] === 0 ? uno((items[st.actual] || {}).respuesta, 'acierto') : [];
    case 'respuestas': return st.fase === 'oculta' ? [] : ((M && M.lista) ? M.lista(it) : []).map((l, i) => st.reveladas.includes(i) ? null : { respuesta: l.texto, accion: 'revelar', args: { i } }).filter(Boolean);
    case 'cadena': return !st.fin && st.res && st.res[st.idx] === 0 ? uno(it.respuesta, 'acierto') : [];
    case 'hueco': return st.fase === 'jugando' ? uno(partesHueco(it.frase).palabra, 'acierto') : [];
    case 'zoom': case 'silueta': case 'logo': case 'voz': case 'intro': case 'sonido': return st.resuelto ? [] : uno(it.respuesta, 'resolver', { sinPuntos: true });
    case 'lista': return st.fin ? [] : lineasDe(it.respuestas).slice(0, 12).map((r, i) => st.rev.includes(i) ? null : { respuesta: r, accion: 'destapar', args: { i } }).filter(Boolean);
    case 'ahorcado': return st.fase === 'jugando' ? uno(it.palabra, 'resolver') : [];
    case 'mimica': return st.fase === 'jugando' ? uno(it.palabra, 'acierto') : [];
    case 'mezcla': return [0, 1, 2].map(k => st.ok[k] ? null : { respuesta: it['nombre' + (k + 1)], accion: 'acierto', args: { k } }).filter(x => x && x.respuesta);
    case 'rara': return st.fase === 'jugando' && M && M.respuestas ? M.respuestas(it.respuestas).map((x, i) => st.dichas.some(d => d.i === i) ? null : { respuesta: x.r, accion: 'responder', args: { i, chat: true }, puntos: x.p }).filter(Boolean) : [];
    default: return [];
  }
}
const MODULOS_CHAT = ['rara', 'revelado', 'pistas', 'letras', 'rosco', 'respuestas', 'cadena', 'hueco', 'zoom', 'silueta', 'logo', 'voz', 'intro', 'sonido', 'lista', 'ahorcado', 'mimica', 'mezcla'];

// Ranking del chat: { 'twitch:usuario': { n: nombre, c: color, p: puntos, a: aciertos, t: último acierto } }
function sumarRanking(R, clave, nombre, color, puntos) {
  const x = R[clave] || (R[clave] = { n: nombre, c: color || '', p: 0, a: 0, t: 0 });
  x.n = nombre || x.n; if (color) x.c = color; x.p += puntos; x.a += 1; x.t = Date.now(); return x;
}
const topRanking = (R, n = 10) => Object.entries(R || {}).map(([k, x]) => ({ k, n: x.n, c: x.c, p: x.p, a: x.a })).sort((a, b) => b.p - a.p || b.a - a.a).slice(0, n);

module.exports = { normalizar, coincide, objetivos, MODULOS_CHAT, sumarRanking, topRanking, distancia };
