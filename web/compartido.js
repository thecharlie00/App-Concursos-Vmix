/* Lógica que comparten el servidor (Node) y las pantallas (navegador): azar con semilla, letras sin acentos,
   la palabra tapada de «Palabra que falta» y dónde caen los barcos de «Hundir la flota». Así no hay dos copias. */
(function (g) {
  'use strict';
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function barajar(n, semilla) {
    const r = mulberry32(Number(semilla) || 2026), a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (n > 1 && a.every((v, i) => v === i)) a.push(a.shift());
    return a;
  }
  // Para comparar letras sin acentos (la Ñ se mantiene)
  const normLetra = c => c.toUpperCase().replace('Ñ', '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace('\u0001', 'Ñ');
  const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : d; };
  // «Más vale [tarde] que nunca» -> { antes, palabra, despues }; sin corchetes, se tapa la última palabra
  function partesHueco(frase) {
    const f = String(frase || ''), m = /\[([^\]]+)\]/.exec(f);
    if (m) return { antes: f.slice(0, m.index), palabra: m[1], despues: f.slice(m.index + m[0].length) };
    const w = f.trim().split(/\s+/), palabra = (w.pop() || '').replace(/[.,;:!?¡¿]+$/, '');
    return { antes: w.join(' ') + ' ', palabra, despues: f.trim().slice(f.trim().lastIndexOf(palabra) + palabra.length) };
  }
  // Barcos sin tocarse, colocados con la semilla de las reglas: igual en el servidor y en la pantalla
  function colocarBarcos(r) {
    const L = Math.max(4, Math.min(10, num(r.lado, 7))), largos = String(r.barcos || '').split(/[,;\s]+/).map(Number).filter(x => x > 0 && x <= L).slice(0, 8), rnd = mulberry32(num(r.semilla, 11) * 31 + 5), ocupado = new Set(), B = [];
    for (const n of largos) for (let intento = 0; intento < 400; intento++) {
      const h = rnd() < 0.5, x = Math.floor(rnd() * (h ? L - n + 1 : L)), y = Math.floor(rnd() * (h ? L : L - n + 1)), cel = Array.from({ length: n }, (_, k) => (y + (h ? 0 : k)) * L + x + (h ? k : 0));
      const vecinos = cel.flatMap(c => { const cx = c % L, cy = Math.floor(c / L), v = []; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const nx = cx + dx, ny = cy + dy; if (nx >= 0 && ny >= 0 && nx < L && ny < L) v.push(ny * L + nx); } return v; });
      if (vecinos.some(c => ocupado.has(c))) continue; cel.forEach(c => ocupado.add(c)); B.push(cel); break;
    }
    return { L, B };
  }
  const API = { mulberry32, barajar, normLetra, num, partesHueco, colocarBarcos };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else g.PLC = API;
})(typeof window !== 'undefined' ? window : globalThis);
