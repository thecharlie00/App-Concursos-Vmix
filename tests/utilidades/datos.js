'use strict';
/* Generador de datos de prueba, determinista (semilla):
 *  - TEXTOS_RAROS: lo que más rompe una pantalla (tildes, Ñ, Ç, emojis, comillas, HTML, textos larguísimos).
 *  - itemsRaros(modulo): las filas de ejemplo de un concurso con sus textos cambiados por textos raros.
 *  - proyectoEnorme({...}): un proyecto con muchos concursos, preguntas y transiciones, en el formato actual.
 */
const fs = require('fs'), os = require('os'), path = require('path');
const R = path.join(__dirname, '..', '..');
const { EJEMPLOS, MODULOS } = require(path.join(R, 'server/modulos'));
const { Almacen } = require(path.join(R, 'server/almacen'));
const TRE = require(path.join(R, 'web/transicion-esquema'));
const { mulberry32 } = require(path.join(R, 'web/compartido'));

const TEXTOS_RAROS = [
  'Ñandú, cigüeña y pingüino: ¿Cuál vuela?',
  'Façade «comillas» “inglesas” y \'simples\'',
  'Emoji 🎉🔥👩‍👩‍👧‍👦 y banderas 🇪🇸',
  '<img src=x onerror="window.__xss=1"><b>negrita</b> & ampersand',
  'Texto muy largo '.repeat(30).trim(),
  'ALLÍ, AQUÍ, ACULLÁ · ÇÀÈÌÒÙ · 1 000 000 €',
  '   espacios   alrededor   ',
  'Línea uno\nLínea dos'
];
// Campos de texto que nunca se tocan porque su formato es parte de la regla (letra del rosco, opción correcta…)
const NO_TOCAR = new Set(['letra', 'correcta', 'tipo', 'ronda', 'valor', 'x', 'y', 'zonas', 'imagen', 'audio', 'fecha', 'puntos', 'respuestas', 'palabras', 'pos', 'intruso']);

function itemsRaros(modulo, semilla = 1) {
  const rnd = mulberry32(semilla), items = JSON.parse(JSON.stringify((EJEMPLOS[modulo] || {}).items || []));
  return items.map(it => { const o = Object.assign({}, it); for (const k of Object.keys(o)) if (typeof o[k] === 'string' && o[k] && !NO_TOCAR.has(k) && rnd() < 0.6) o[k] = TEXTOS_RAROS[Math.floor(rnd() * TEXTOS_RAROS.length)]; return o; });
}

/** Proyecto grande (formato actual, creado con el propio Almacen). Devuelve { proyecto, carpeta, almacen }. */
function proyectoEnorme({ concursos = 50, preguntasPorConcurso = 100, transiciones = 200, semilla = 7, carpeta = null } = {}) {
  const dir = carpeta || fs.mkdtempSync(path.join(os.tmpdir(), 'enorme-')); const al = new Almacen(dir); al.abrir(al.crear('Proyecto enorme'));
  const p = JSON.parse(JSON.stringify(al.proyecto)), mods = Object.keys(MODULOS), rnd = mulberry32(semilla);
  for (let c = 0; c < concursos; c++) {
    const mod = mods[c % mods.length], base = (EJEMPLOS[mod] || {}).items || [];
    p.plantillas.push({ id: `pl_${c}`, nombre: `Concurso ${c + 1} (${mod})`, modulo: mod, reglas: {}, escena: { titulo: `Concurso ${c + 1}` }, sonidos: {}, vmix: [] });
    const items = [];
    for (let i = 0; i < preguntasPorConcurso && base.length; i++) { const it = Object.assign({}, base[i % base.length]); for (const k of Object.keys(it)) if (typeof it[k] === 'string' && !NO_TOCAR.has(k) && it[k]) it[k] = it[k] + (rnd() < 0.1 ? ' ' + TEXTOS_RAROS[i % TEXTOS_RAROS.length] : ` ${i}`); items.push(it); }
    p.episodios.push({ id: `ep_${c}`, nombre: `Episodio ${c + 1}`, plantillaId: `pl_${c}`, contenido: { items }, jugadores: [{ nombre: 'Ana' }, { nombre: 'Bea' }, { nombre: 'Carla' }], rotulos: {}, crono: { segundos: 30 } });
  }
  const pre = TRE.plantillas(); p.transiciones = [];
  for (let t = 0; t < transiciones; t++) { const x = JSON.parse(JSON.stringify(pre[t % pre.length])); x.id = 'tr_e' + t.toString(36).padStart(8, '0'); x.nombre = `${x.nombre} ${t + 1}`; p.transiciones.push(x); }
  al.guardar(p);
  return { proyecto: p, carpeta: dir, almacen: al };
}
module.exports = { TEXTOS_RAROS, itemsRaros, proyectoEnorme };
