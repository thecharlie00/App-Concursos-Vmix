'use strict';
/* Vista pública de un concurso (3.16).
 *
 * Las salidas de vídeo, la pantalla del recinto y las pruebas reciben el contenido y el estado del concurso PASADOS
 * POR AQUÍ: sin ninguna solución que aún no se haya revelado. Solo la app de control y el presentador (los que tienen
 * que saber las respuestas) reciben todo.
 *
 * Cada concurso dice qué es secreto y cuándo deja de serlo, mirando su propio estado. Hay tres tipos de secreto:
 *  1. Un campo de una fila (la respuesta, la opción correcta, el precio…): se quita hasta que se revela.
 *  2. Un texto que se descubre letra a letra (panel, ahorcado): las letras no dichas se cambian por OCULTA.
 *  3. Un ORDEN: en «Paneles» y «Ordena» las filas se escriben en el orden correcto, así que la posición de cada una en
 *     la lista ya es la solución. Ahí la salida recibe las filas en el orden en que se ven en pantalla, y la posición
 *     real solo cuando se revela. Lo mismo con el reparto de las cajas, las parejas, los grupos de «Conexiones» y los
 *     barcos de «Hundir la flota», que se ven solo a medida que se destapan.
 *
 * Todo es puro: (filas, estado del módulo, reglas) → { items, mod, reglas }. Se prueba en tests/unit/publico.test.js.
 */
const { colocarBarcos, normLetra, partesHueco } = require('../web/compartido');

const OCULTA = '•'; // marca de letra oculta: la salida la dibuja como casilla tapada
const clon = o => JSON.parse(JSON.stringify(o));
const sin = (it, ...campos) => { const o = Object.assign({}, it); campos.forEach(c => delete o[c]); return o; };
/** Aplica `fn(i, fila)` a cada fila y devuelve filas nuevas (nunca toca las originales). */
const cada = (items, fn) => (items || []).map((it, i) => fn(i, Object.assign({}, it || {})));
/** Cambia por OCULTA cada letra (con o sin tilde) que no esté en `visibles` (letras normalizadas: A–Z y Ñ). */
function mascara(texto, visibles, conCifras) {
  const v = visibles instanceof Set ? visibles : new Set(visibles || []);
  return [...String(texto || '')].map(ch => { const n = normLetra(ch); return (/^[A-ZÑ]$/.test(n) || (conCifras && /^\p{N}$/u.test(ch))) && !v.has(n) ? OCULTA : ch; }).join('');
}
/** Enseña las `n` primeras letras de un texto y oculta el resto (pistas por letras). */
function primeras(texto, n) { let k = 0; return [...String(texto || '')].map(ch => /[\p{L}\p{N}]/u.test(ch) ? (k++ < n ? ch : OCULTA) : ch).join(''); } // igual que cuenta la salida
const lineas = t => String(t || '').split(/\r?\n|;/).map(l => l.trim()).filter(Boolean);
/** Listas de respuestas con puntos («Paella 32»): las no reveladas quedan como hueco con 0 puntos (se ve cuántas hay). */
const listaOculta = (t, reveladas, max = 99) => lineas(t).slice(0, max).map((l, i) => reveladas.has(i) ? l : `${OCULTA} 0`).join('\n');

const P = {
  /* «Antes o después»: las filas están en el orden correcto; la salida las recibe en el orden del tablero */
  paneles(items, m) {
    const perm = m.perm || items.map((_, i) => i), todo = !!m.o;
    const pub = perm.map(i => { const it = items[i] || {}, rev = todo || m.e[i] === 2; return rev ? Object.assign({}, it, { pos: i }) : sin(it, 'fecha'); });
    const BP = []; perm.forEach((ci, bp) => { BP[ci] = bp; });
    return { items: pub, mod: Object.assign({}, m, { perm: perm.map((_, k) => k), e: perm.map(i => m.e[i]) }), ev: e => (typeof e.i === 'number' && BP[e.i] != null ? Object.assign({}, e, { i: BP[e.i] }) : e) };
  },
  preguntas: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.fase === 'resuelta' ? it : sin(it, 'correcta')) }),
  escalera: (items, m) => ({ items: cada(items, (i, it) => i === m.nivel && ['acertada', 'fallada'].includes(m.fase) ? it : sin(it, 'correcta')) }),
  publico: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.fase === 'revelada' ? it : sin(it, 'correcta')) }),
  intruso: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.fase === 'resuelta' ? it : sin(it, 'intruso', 'explicacion')) }),
  letras(items, m) {
    const usadas = new Set(m.usadas || []);
    return { items: cada(items, (i, it) => (i === m.idx && m.resuelto) ? it : Object.assign(it, { frase: mascara(it.frase, i === m.idx ? usadas : []) })) };
  },
  ahorcado(items, m) {
    const usadas = new Set(m.usadas || []);
    return { items: cada(items, (i, it) => (i === m.idx && ['resuelto', 'perdido'].includes(m.fase)) ? it : Object.assign(it, { palabra: mascara(it.palabra, i === m.idx ? usadas : [], true) })) };
  },
  // 3.16.2: la respuesta de cada letra llega solo cuando se acierta o se falla; al terminar, las que quedaron sin jugar
  // no se enseñan en pantalla, así que tampoco se mandan
  // (la pantalla solo enseña la respuesta de la última letra fallada: un acierto ya lo ha dicho el concursante)
  // 3.19: con varios roscos, también la última fallada de cada uno (la pantalla la enseña al pasar el turno)
  rosco: (items, m, r) => {
    const ver = new Set(); if (m.ultimo && m.e && m.e[m.ultimo.i] === 2) ver.add(m.ultimo.i);
    ((m.multi && m.multi.r) || []).forEach(x => { if (x.ultimo && x.e && x.e[x.ultimo.i] === 2) ver.add(x.ultimo.i); });
    return { items: cada(items, (i, it) => r.respuestaFallo !== false && ver.has(i) ? it : sin(it, 'respuesta')) };
  },
  respuestas(items, m) {
    const rev = new Set(m.reveladas || []);
    return { items: cada(items, (i, it) => i === m.idx ? Object.assign(it, { respuestas: listaOculta(it.respuestas, rev, 8) }) : Object.assign(it, { respuestas: listaOculta(it.respuestas, new Set(), 8) })) };
  },
  lista(items, m) {
    const rev = new Set(m.rev || []);
    return { items: cada(items, (i, it) => i === m.idx && m.fin ? it : Object.assign(it, { respuestas: listaOculta(it.respuestas, i === m.idx ? rev : new Set()) })) };
  },
  rara(items, m) {
    const dichas = new Set((m.dichas || []).map(d => d.i));
    // 3.17 (PL-018): la sugerencia pendiente (dice qué respuesta es válida) no sale hasta que el operador la confirma
    if (m.sugerida) delete m.sugerida;
    return { mod: m, items: cada(items, (i, it) => i === m.idx && m.fase === 'fin' ? it : Object.assign(it, { respuestas: listaOculta(it.respuestas, i === m.idx ? dichas : new Set()) })) };
  },
  tablero(items, m) {
    const usadas = new Set(m.usadas || []);
    // 3.16.2: la respuesta solo mientras se enseña (tarjeta abierta en fase «respuesta»): una casilla usada sin enseñarla
    // no la manda nunca. La pregunta, desde que se abre.
    return { items: cada(items, (i, it) => i === m.abierta && m.fase === 'respuesta' ? it : (usadas.has(i) || i === m.abierta) ? sin(it, 'respuesta') : sin(it, 'respuesta', 'pregunta')) };
  },
  masomenos: (items, m) => ({ items: cada(items, (i, it) => i < m.idx || (i === m.idx && m.fase === 'revelado') ? it : sin(it, 'valor')) }),
  cifra: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.fase === 'revelado' ? it : sin(it, 'valor')) }),
  revelado: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.resuelto ? it : sin(it, 'respuesta')) }),
  pistas(items, m) {
    return { items: cada(items, (i, it) => {
      if (i === m.idx && m.fase !== 'jugando') return it;
      // Las pistas que faltan se mandan tapadas (se sabe cuántas hay, no qué dicen); la foto es de la respuesta
      const o = sin(it, 'respuesta', 'imagen'); for (let k = 1; k <= 5; k++) if ((i !== m.idx || k > (m.vistas || 1)) && String(o['pista' + k] || '').trim()) o['pista' + k] = OCULTA;
      return o;
    }) };
  },
  vf: (items, m) => ({ items: cada(items, (i, it) => (m.res || [])[i] ? it : sin(it, 'correcta', 'explicacion')) }),
  duelo: (items, m) => ({ items: cada(items, (i, it) => m.ultima && m.ultima.i === i ? it : sin(it, 'respuesta')) }),
  /* Parejas: qué carta hay en cada posición solo se sabe al darle la vuelta (o al acabar) */
  parejas(items, m) {
    const hechas = new Set(m.hechas || []), vis = p => m.fin || (m.abiertas || []).includes(p) || hechas.has(Math.floor(m.orden[p] / 2));
    const orden = (m.orden || []).map((k, p) => vis(p) ? k : -1), conocidas = new Set(orden.filter(k => k >= 0).map(k => Math.floor(k / 2)));
    return { items: cada(items, (i, it) => conocidas.has(i) ? it : sin(it, 'a', 'b', 'imagen')), mod: Object.assign({}, m, { orden, semilla: null }) };
  },
  /* Ordena: las filas de cada ronda están en el orden correcto. En la salida, las de la ronda ocupan sus mismos huecos
     pero en el orden barajado del tablero; la solución (m.sol) llega al comprobar o al enseñar la solución */
  ordena(items, m) {
    const pub = items.map(it => Object.assign({}, it || {})), mapa = items.map((_, i) => i);
    (m.baraja || []).forEach(b => { const huecos = b.slice().sort((x, y) => x - y); b.forEach((i, k) => { mapa[i] = huecos[k]; pub[huecos[k]] = Object.assign({}, items[i] || {}); }); });
    const ronda = new Set((m.baraja || [])[m.r] || []), ver = m.fase !== 'ordenando';
    items.forEach((it, i) => { if (!(ver && ronda.has(i))) delete pub[mapa[i]].dato; });
    const g = ((m.baraja || [])[m.r] || []).slice().sort((x, y) => x - y); // en el contenido real, la ronda va en orden correcto
    return { items: pub, mod: Object.assign({}, m, { prop: (m.prop || []).map(i => mapa[i]), baraja: (m.baraja || []).map(b => b.map(i => mapa[i])), sol: m.fase === 'solucion' ? g.map(i => mapa[i]) : null }),
      ev: e => (typeof e.i === 'number' && mapa[e.i] != null ? Object.assign({}, e, { i: mapa[e.i] }) : e) };
  },
  /* Cadena: la respuesta se ve al acertarla. La letra por la que empieza la actual se manda aparte (`empieza`), igual
     que la calcula la pantalla: la última de la respuesta anterior, o la primera de la propia si es la primera fila */
  cadena(items, m) {
    const res = m.res || [];
    return { items: cada(items, (i, it) => {
      // 3.16.2: solo las acertadas y la de la pregunta actual una vez resuelta (al acabar no se enseñan las demás)
      if (res[i] !== 1 && !(i === m.idx && m.fase && m.fase !== 'jugando')) delete it.respuesta;
      if (i === m.idx) { const prev = items[i - 1], t = String(prev ? prev.respuesta : (items[i] || {}).respuesta || '').trim(); it.empieza = prev ? t.slice(-1) : t.slice(0, 1); }
      return it;
    }) };
  },
  hueco(items, m) {
    // La palabra que falta (entre corchetes o, si no hay, la última): se ven las primeras `letras` letras
    const tapar = (f, n) => { const p = partesHueco(f); return p.antes + '[' + primeras(p.palabra, n) + ']' + p.despues; };
    return { items: cada(items, (i, it) => i === m.idx && m.fase !== 'jugando' ? it : Object.assign(it, { frase: tapar(it.frase, i === m.idx ? (m.letras || 0) : 0) })) };
  },
  categorias: items => ({ items: cada(items, (i, it) => sin(it, 'ejemplos')) }), // ayuda para el operador: nunca en pantalla
  conexiones(items, m) {
    // La salida recibe las 16 palabras en el orden del tablero, sin saber de qué grupo es cada una hasta que se resuelve
    const base = (m.b || 0) * 4, pal = k => String((items[base + k] || {}).palabras || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean).slice(0, 4);
    const palabra = w => pal(Math.floor(w / 4))[w % 4] || '', hechos = m.hechos || [];
    const tablero = (m.orden || []).map((w, slot) => ({ slot, w })).filter(x => !hechos.includes(Math.floor(x.w / 4)));
    const pubMod = Object.assign({}, m, {
      orden: null, // fuera: el número de cada palabra dice su grupo
      palabras: tablero.map(x => ({ slot: x.slot, t: palabra(x.w), sel: (m.sel || []).includes(x.w), mal: !!(m.ult && !m.ult.ok && (m.ult.sel || []).includes(x.w)) })),
      grupos: hechos.map(g => ({ g, nombre: (items[base + g] || {}).grupo || '', palabras: pal(g) })),
      sel: (m.sel || []).length, ult: m.ult ? { ok: m.ult.ok } : null
    });
    return { items: cada(items, (i, it) => sin(it, 'grupo', 'palabras')), mod: pubMod };
  },
  apuesta: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.fase === 'respuesta' ? it : i === m.idx && m.fase === 'pregunta' ? sin(it, 'respuesta') : sin(it, 'respuesta', 'pregunta')) }),
  mezcla: (items, m) => ({ items: cada(items, (i, it) => { if (i !== m.idx) return sin(it, 'nombre1', 'nombre2', 'nombre3'); [0, 1, 2].forEach(k => { if (!m.separada && !(m.ok || [])[k]) delete it['nombre' + (k + 1)]; }); return it; }) }),
  diferencias(items, m) {
    const enc = new Set(m.enc || []);
    const zonas = t => String(t || '').split(';').filter(z => z.split(',').length >= 2).slice(0, 12); // como la salida
    return { items: cada(items, (i, it) => i === m.idx && m.todas ? it : Object.assign(it, { zonas: zonas(it.zonas).map((z, k) => i === m.idx && enc.has(k) ? z : '0,0').join(';') })) };
  },
  mapa: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.fase === 'revelado' ? it : sin(it, 'x', 'y')) }),
  /* Cajas: el reparto (qué cantidad hay en cada caja) solo se ve al abrirlas; la del concursante, al final */
  cajas: (items, m) => ({ items, mod: Object.assign({}, m, { reparto: (m.reparto || []).map((v, i) => (m.abiertas || []).includes(i) || (m.fin && i === m.propia) ? v : -1) }) }),
  /* Bomba: cuándo explota es secreto */
  bomba: (items, m) => ({ items: cada(items, (i, it) => sin(it, 'respuesta')), mod: Object.assign({}, m, { finEn: 0, restante: m.restante > 0 ? 1 : 0 }) }),
  tresenraya: (items, m) => ({ items: cada(items, (i, it) => (m.c || [])[i] >= 0 || i === m.abierta ? sin(it, 'respuesta') : sin(it, 'respuesta', 'pregunta')) }),
  /* Hundir la flota: los barcos se colocan con la semilla; la salida no la recibe y solo ve tamaños y hundidos */
  flota(items, m, r) {
    const { L, B } = colocarBarcos(r), tiros = m.tiros || {};
    return { items: cada(items, (i, it) => sin(it, 'respuesta')), reglas: Object.assign({}, r, { semilla: null }),
      mod: Object.assign({}, m, { tablero: { L, barcos: B.map(b => ({ largo: b.length, hundido: b.every(c => tiros[c] === 'h'), celdas: m.fin ? b : null })) } }) };
  },
  riesgo: items => ({ items: cada(items, (i, it) => sin(it, 'respuesta')) }), // la pantalla no la enseña nunca
  dados: (items, m) => ({ items: cada(items, (i, it) => i === m.idx ? (m.fase === 'resuelta' ? it : sin(it, 'respuesta')) : sin(it, 'respuesta', 'pregunta')) }),
  mimica: (items, m) => ({ items: cada(items, (i, it) => i === m.idx && ['acertada', 'pasada'].includes(m.fase) ? it : sin(it, 'palabra')) })
};
// Los de foto o audio que se descubren poco a poco: la respuesta, al resolver
for (const k of ['zoom', 'silueta', 'logo']) P[k] = (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.resuelto ? it : sin(it, 'respuesta')) });
// En los de audio la foto es la de la respuesta: llega al resolver
for (const k of ['voz', 'intro', 'sonido']) P[k] = (items, m) => ({ items: cada(items, (i, it) => i === m.idx && m.resuelto ? it : sin(it, 'respuesta', 'imagen')) });

/**
 * Vista pública: { items, mod, reglas }. Si el concurso no tiene nada secreto (ruleta, encuesta, dados sin pregunta…),
 * sale tal cual. Si el filtro falla por un contenido raro, se oculta todo el contenido: antes vacío que una respuesta.
 */
function vistaPublica(modulo, items, mod, reglas) {
  const f = P[modulo]; if (!f) return { items: items || [], mod, reglas };
  try { const r = f(clon(items || []), clon(mod || {}), reglas || {}) || {}; return { items: r.items || items || [], mod: r.mod || mod, reglas: r.reglas || reglas, ev: r.ev || null }; }
  catch (e) { console.error(`Vista pública de «${modulo}»: ${e.message}. Se oculta el contenido.`); return { items: (items || []).map(() => ({})), mod, reglas, ev: null }; }
}
/** Eventos para las pantallas: con los índices que cambian de sitio (paneles, ordena) ya traducidos */
function eventosPublicos(vista, eventos) { const f = vista && vista.ev; return f ? (eventos || []).map(e => { try { return f(e); } catch (x) { return e; } }) : (eventos || []); }
module.exports = { vistaPublica, eventosPublicos, mascara, primeras, OCULTA, FILTROS: P };
