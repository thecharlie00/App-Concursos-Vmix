/* PlatóLive 3.14 — esquema de las transiciones (línea de tiempo).
 * Lo usan a la vez el servidor (validar lo que se guarda en proyecto.json) y el navegador (editor y salidas),
 * igual que compartido.js: si hay `module.exports` se exporta para Node; si no, queda en window.PLTE.
 */
(function (g) {
  'use strict';

  /**
   * @typedef {Object} TransicionDef
   * @property {string} id
   * @property {string} nombre
   * @property {'escena'|'elemento'|'directo'} tipo  Solo informativo: escena = toda la pantalla, elemento = una parte, directo = cortinilla encima.
   * @property {number} duracionTotal  ms (0 a 60 000).
   * @property {'limpiar'|'mantener'} alAcabar  limpiar = al terminar todo vuelve a su sitio; mantener = se queda como acaba
   *   (para salidas: la pantalla sigue tapada hasta que carga el concurso siguiente).
   * @property {boolean} interrumpible  Si una acción del operador (siguiente, cambiar de escena…) la corta. Por defecto sí.
   * @property {Pista[]} pistas
   * @property {Keyframe[]} keyframes
   * @property {EventoMezclador[]} eventosMezclador
   * @property {EventoAudio[]} eventosAudio
   *
   * @typedef {Object} Pista
   * @property {string} id
   * @property {'visual'|'audio'|'mezclador'} tipo
   * @property {string} nombre
   * @property {string} objetivo  mundo | zona | marcador | crono | letrero | capa | selector
   * @property {string} [selectorDOM]  Solo con objetivo «selector»: se busca dentro de la salida.
   * @property {{color?:string, color2?:string, imagen?:string, texto?:string}} [capa]  Con objetivo «capa»: panel propio encima de todo.
   * @property {'izquierda'|'derecha'|'arriba'|'abajo'|'centro'} [direccion]  Hacia dónde se abre el «recorte».
   *
   * @typedef {{id:string, pistaId:string, tiempoMs:number, propiedad:string, valor:(number|string), easing:string}} Keyframe
   * @typedef {{id:string, tiempoMs:number, plataforma:'vmix'|'obs', funcion:string, input:string, valor:string}} EventoMezclador
   * @typedef {{id:string, tiempoMs:number, sonidoId:string, volumen:number, fadeMs:number}} EventoAudio
   */

  /** Propiedades animables. `css` es la propiedad que anima la Web Animations API. */
  const PROPIEDADES = {
    opacidad: { nombre: 'Opacidad', css: 'opacity', min: 0, max: 1, paso: 0.05, def: 1, unidad: '' },
    x: { nombre: 'Mover en horizontal', css: 'translate', min: -4000, max: 4000, paso: 10, def: 0, unidad: 'px' },
    y: { nombre: 'Mover en vertical', css: 'translate', min: -4000, max: 4000, paso: 10, def: 0, unidad: 'px' },
    escala: { nombre: 'Escala', css: 'scale', min: 0, max: 20, paso: 0.05, def: 1, unidad: '' },
    giro: { nombre: 'Giro', css: 'rotate', min: -3600, max: 3600, paso: 5, def: 0, unidad: 'deg' },
    desenfoque: { nombre: 'Desenfoque', css: 'filter', min: 0, max: 200, paso: 1, def: 0, unidad: 'px' },
    recorte: { nombre: 'Barrido (parte visible)', css: 'clip-path', min: 0, max: 100, paso: 1, def: 100, unidad: '%' },
    color: { nombre: 'Color de fondo', css: 'background-color', tipo: 'color', def: '#000000' }
  };
  const OBJETIVOS = {
    mundo: 'Toda la salida', zona: 'Zona del concurso', marcador: 'Marcador', crono: 'Cronómetro', letrero: 'Letrero', capa: 'Capa propia (panel encima)', selector: 'Elemento por selector CSS'
  };
  const DIRECCIONES = ['izquierda', 'derecha', 'arriba', 'abajo', 'centro'];
  const EASINGS = [
    ['linear', 'Lineal'], ['ease-in-out', 'Suave'], ['ease-in', 'Acelera'], ['ease-out', 'Frena'],
    ['cubic-bezier(.34,1.56,.64,1)', 'Rebote al llegar'], ['cubic-bezier(.7,0,.84,0)', 'Arranque fuerte'], ['cubic-bezier(.16,1,.3,1)', 'Llegada muy suave'], ['steps(6)', 'A saltos']
  ];
  const LIMITES = { duracion: 60000, pistas: 16, keyframes: 400, eventos: 60 };
  const FUNCIONES_OBS = ['escena', 'mostrar', 'ocultar', 'alternar', 'media', 'repeticion', 'grabar', 'pararGrabacion'];

  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const txt = (v, n = 120) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').slice(0, n);
  const idOk = v => /^[\w-]{1,40}$/.test(String(v || ''));
  let cont = 0;
  const nuevoId = p => p + Date.now().toString(36) + (cont++).toString(36) + Math.random().toString(36).slice(2, 5);

  /** Easing seguro: solo los nombres de CSS o cubic-bezier/steps bien formados (llega a element.animate tal cual). */
  function easingOk(e) {
    e = String(e || '').replace(/\s+/g, '');
    if (['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'].includes(e)) return e;
    let m = /^cubic-bezier\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)$/.exec(e);
    if (m) { const [a, b, c, d] = m.slice(1).map(Number); if ([a, b, c, d].every(Number.isFinite) && a >= 0 && a <= 1 && c >= 0 && c <= 1 && Math.abs(b) < 10 && Math.abs(d) < 10) return `cubic-bezier(${a},${b},${c},${d})`; }
    m = /^steps\((\d{1,3})\)$/.exec(e); if (m && Number(m[1]) > 0) return `steps(${Number(m[1])})`;
    return 'linear';
  }
  const colorOk = c => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : '';

  function valorOk(prop, v) {
    const P = PROPIEDADES[prop]; if (!P) return null;
    if (P.tipo === 'color') return colorOk(v) || P.def;
    return lim(num(v, P.def), P.min, P.max);
  }

  /**
   * Devuelve una copia limpia de la definición (o null si no se puede aprovechar).
   * Por qué normalizar en vez de rechazar: el proyecto se guarda entero cada 700 ms mientras se edita; si un valor
   * a medio escribir tumbara el guardado se perderían otros cambios. Lo raro se corrige y lo imposible se descarta.
   * @param {any} d
   * @returns {TransicionDef|null}
   */
  function normalizar(d) {
    if (!d || typeof d !== 'object') return null;
    const id = idOk(d.id) ? d.id : nuevoId('tr');
    const D = lim(Math.round(num(d.duracionTotal, 1000)), 0, LIMITES.duracion);
    const pistas = (Array.isArray(d.pistas) ? d.pistas : []).slice(0, LIMITES.pistas).map(p => {
      if (!p || typeof p !== 'object') return null;
      const tipo = ['visual', 'audio', 'mezclador'].includes(p.tipo) ? p.tipo : 'visual';
      const o = { id: idOk(p.id) ? p.id : nuevoId('p'), tipo, nombre: txt(p.nombre || OBJETIVOS[p.objetivo] || 'Pista', 60) };
      if (tipo === 'visual') {
        o.objetivo = OBJETIVOS[p.objetivo] ? p.objetivo : 'mundo';
        if (o.objetivo === 'selector') o.selectorDOM = txt(p.selectorDOM, 120).replace(/[<>{}]/g, '');
        if (o.objetivo === 'capa') { const c = p.capa || {}; o.capa = { color: colorOk(c.color) || '#000000', color2: colorOk(c.color2), imagen: txt(c.imagen, 40), texto: txt(c.texto, 80) }; }
        o.direccion = DIRECCIONES.includes(p.direccion) ? p.direccion : 'izquierda';
      }
      return o;
    }).filter(Boolean);
    const vis = new Set(pistas.filter(p => p.tipo === 'visual').map(p => p.id));
    const vistos = new Set();
    const keyframes = (Array.isArray(d.keyframes) ? d.keyframes : []).filter(k => k && vis.has(k.pistaId) && PROPIEDADES[k.propiedad]).slice(0, LIMITES.keyframes).map(k => ({
      id: idOk(k.id) ? k.id : nuevoId('k'), pistaId: k.pistaId, tiempoMs: lim(Math.round(num(k.tiempoMs, 0)), 0, D), propiedad: k.propiedad, valor: valorOk(k.propiedad, k.valor), easing: easingOk(k.easing)
    })).filter(k => { const c = k.pistaId + '|' + k.propiedad + '|' + k.tiempoMs; if (vistos.has(c)) return false; vistos.add(c); return true; }) // dos fotogramas en el mismo instante: vale el primero
      .sort((a, b) => a.tiempoMs - b.tiempoMs);
    const eventosMezclador = (Array.isArray(d.eventosMezclador) ? d.eventosMezclador : []).filter(e => e && txt(e.funcion)).slice(0, LIMITES.eventos).map(e => {
      const plataforma = e.plataforma === 'obs' ? 'obs' : 'vmix';
      return { id: idOk(e.id) ? e.id : nuevoId('m'), tiempoMs: lim(Math.round(num(e.tiempoMs, 0)), 0, D), plataforma, funcion: plataforma === 'obs' ? (FUNCIONES_OBS.includes(e.funcion) ? e.funcion : 'escena') : txt(e.funcion, 60).replace(/[^\w]/g, ''), input: txt(e.input, 80), valor: txt(e.valor, 80) };
    }).sort((a, b) => a.tiempoMs - b.tiempoMs);
    const eventosAudio = (Array.isArray(d.eventosAudio) ? d.eventosAudio : []).filter(e => e && /^(synth:[\w]+|rec:[\w-]+)$/.test(String(e.sonidoId || ''))).slice(0, LIMITES.eventos).map(e => ({
      id: idOk(e.id) ? e.id : nuevoId('a'), tiempoMs: lim(Math.round(num(e.tiempoMs, 0)), 0, D), sonidoId: e.sonidoId, volumen: lim(num(e.volumen, 1), 0, 1), fadeMs: lim(Math.round(num(e.fadeMs, 0)), 0, 10000)
    })).sort((a, b) => a.tiempoMs - b.tiempoMs);
    return { id, nombre: txt(d.nombre || 'Transición', 60), tipo: ['escena', 'elemento', 'directo'].includes(d.tipo) ? d.tipo : 'escena', duracionTotal: D, alAcabar: d.alAcabar === 'mantener' ? 'mantener' : 'limpiar', interrumpible: d.interrumpible !== false, pistas, keyframes, eventosMezclador, eventosAudio };
  }

  /** Avisos legibles para el editor (no bloquean el guardado). */
  function revisar(d) {
    const av = [];
    if (!d) return ['La transición no se puede leer'];
    if (!d.duracionTotal) av.push('Dura 0 ms: se aplica de golpe, sin animación');
    d.pistas.filter(p => p.tipo === 'visual').forEach(p => { if (!d.keyframes.some(k => k.pistaId === p.id)) av.push(`La pista «${p.nombre}» no tiene fotogramas clave`); if (p.objetivo === 'selector' && !p.selectorDOM) av.push(`La pista «${p.nombre}» no tiene selector`); });
    if (d.alAcabar === 'mantener' && d.keyframes.some(k => k.propiedad === 'opacidad') && !d.pistas.some(p => p.objetivo === 'capa')) av.push('Se mantiene al acabar: si la salida queda invisible, solo vuelve al cargar otro concurso');
    return av;
  }

  /** Transiciones de partida para no empezar de cero. Todas pasan por normalizar(). */
  function plantillas() {
    const P = (id, objetivo, extra) => Object.assign({ id, tipo: 'visual', nombre: OBJETIVOS[objetivo], objetivo }, extra || {});
    const K = (pistaId, tiempoMs, propiedad, valor, easing = 'ease-in-out') => ({ pistaId, tiempoMs, propiedad, valor, easing });
    return [
      { nombre: 'Barrido de color', tipo: 'directo', duracionTotal: 1400, pistas: [P('p1', 'capa', { nombre: 'Barrido', capa: { color: '#ff3d63', color2: '#f5b82e' }, direccion: 'izquierda' })],
        keyframes: [K('p1', 0, 'recorte', 0, 'cubic-bezier(.7,0,.84,0)'), K('p1', 600, 'recorte', 100), K('p1', 800, 'recorte', 100, 'cubic-bezier(.16,1,.3,1)'), K('p1', 1400, 'recorte', 0)],
        eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:whoosh', volumen: 1 }] },
      { nombre: 'Entrada con zoom', tipo: 'escena', duracionTotal: 900, pistas: [P('p1', 'mundo')],
        keyframes: [K('p1', 0, 'escala', 1.25, 'cubic-bezier(.16,1,.3,1)'), K('p1', 900, 'escala', 1), K('p1', 0, 'opacidad', 0), K('p1', 500, 'opacidad', 1), K('p1', 0, 'desenfoque', 18, 'ease-out'), K('p1', 700, 'desenfoque', 0)],
        eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:entrada', volumen: 0.9 }] },
      { nombre: 'Fundido a negro (salida)', tipo: 'escena', duracionTotal: 800, alAcabar: 'mantener', pistas: [P('p1', 'capa', { nombre: 'Negro', capa: { color: '#000000' }, direccion: 'centro' })],
        keyframes: [K('p1', 0, 'opacidad', 0), K('p1', 800, 'opacidad', 1)] },
      { nombre: 'Cortinilla con título', tipo: 'directo', duracionTotal: 2400,
        pistas: [P('p1', 'capa', { nombre: 'Panel', capa: { color: '#140309', color2: '#3e0a1a', texto: 'Siguiente prueba' }, direccion: 'abajo' })],
        keyframes: [K('p1', 0, 'recorte', 0, 'cubic-bezier(.7,0,.84,0)'), K('p1', 500, 'recorte', 100), K('p1', 1900, 'recorte', 100, 'cubic-bezier(.16,1,.3,1)'), K('p1', 2400, 'recorte', 0), K('p1', 500, 'escala', 1.06, 'ease-out'), K('p1', 1900, 'escala', 1)],
        eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:whoosh', volumen: 1 }, { tiempoMs: 520, sonidoId: 'synth:impacto', volumen: 0.8 }] },
      { nombre: 'Marcador que entra desde abajo', tipo: 'elemento', duracionTotal: 700, pistas: [P('p1', 'marcador')],
        keyframes: [K('p1', 0, 'y', 320, 'cubic-bezier(.34,1.56,.64,1)'), K('p1', 700, 'y', 0), K('p1', 0, 'opacidad', 0), K('p1', 250, 'opacidad', 1)] }
    ].map(normalizar);
  }

  const API = { PROPIEDADES, OBJETIVOS, DIRECCIONES, EASINGS, LIMITES, FUNCIONES_OBS, normalizar, revisar, plantillas, easingOk, nuevoId };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else g.PLTE = API;
})(typeof window !== 'undefined' ? window : globalThis);
