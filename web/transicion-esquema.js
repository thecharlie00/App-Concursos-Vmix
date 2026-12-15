/* PlatóLive — esquema de las transiciones (línea de tiempo). schema 1 (3.15).
 * Lo usan a la vez el servidor (validar lo que se guarda en proyecto.json), el editor y las salidas, igual que
 * compartido.js: si hay `module.exports` se exporta para Node; si no, queda en window.PLTE.
 * Todo lo de aquí es puro (sin DOM ni red): se puede probar con node:test.
 */
(function (g) {
  'use strict';
  const SCHEMA = 1;

  /**
   * @typedef {Object} TransicionDef
   * @property {number} schema       Versión del formato (para migrarTransicion).
   * @property {string} id           tr_xxxxxxxxxx
   * @property {string} nombre
   * @property {'escena'|'elemento'|'directo'} tipo  directo = stinger: tapa la pantalla y el mezclador corta en puntoDeCorteMs.
   * @property {string[]} etiquetas
   * @property {number} duracionTotal  ms (0 a 30 000), múltiplo de un fotograma.
   * @property {25|30|50|60} fps      Rejilla de tiempo: todos los tiempos se ajustan a ella al guardar.
   * @property {number|null} puntoDeCorteMs Instante en que el gráfico tapa el 100 % (obligatorio en «directo»).
   * @property {{id:string, tiempoMs:number, nombre:string, color:string}[]} marcadores
   * @property {'limpiar'|'mantener'} alAcabar  limpiar = todo vuelve a su sitio; mantener = se queda como acaba (salidas).
   * @property {'saltarAlFinal'|'revertir'|'congelar'} alAbortar  Qué se ve si se corta a mitad.
   * @property {boolean} interrumpible  Si una acción del operador (siguiente, escena…) la corta.
   * @property {Pista[]} pistas
   * @property {Keyframe[]} keyframes
   * @property {EventoMezclador[]} eventosMezclador
   * @property {EventoAudio[]} eventosAudio
   * @property {number} creadoEn
   * @property {number} actualizadoEn  Lo usa el bloqueo optimista (dos personas editando la misma transición).
   *
   * @typedef {Object} Pista
   * @property {string} id  p_xxxxxxxxxx
   * @property {'visual'|'audio'|'mezclador'} tipo
   * @property {string} nombre
   * @property {string} objetivo  mundo | zona | marcador | crono | letrero | capa | selector (la referencia principal)
   * @property {string} [selectorDOM]  Solo con objetivo «selector»: se busca SIEMPRE dentro de #stage.
   * @property {{color?:string, color2?:string, imagen?:string, texto?:string}} [capa]
   * @property {'izquierda'|'derecha'|'arriba'|'abajo'|'centro'} [direccion]  Hacia dónde se abre el barrido.
   * @property {boolean} bloqueada  No se puede editar en la línea de tiempo.
   * @property {boolean} silenciada No se reproduce (ni en la vista previa ni en el directo).
   *
   * @typedef {{id:string, pistaId:string, tiempoMs:number, propiedad:string, valor:(number|string), easing:string}} Keyframe
   *   El easing de un fotograma gobierna el tramo que SALE de él (como WAAPI y After Effects).
   * @typedef {{id:string, tiempoMs:number, plataforma:'vmix'|'obs', funcion:string, input:string, valor:string, compensarLatencia:boolean}} EventoMezclador
   * @typedef {{id:string, tiempoMs:number, sonidoId:string, volumen:number, fadeInMs:number, fadeOutMs:number, pan:number}} EventoAudio
   */

  /** Lista blanca de propiedades. Las de transformación se componen en un solo `transform` (translate → rotate → scale). */
  const PROPIEDADES = {
    opacidad: { nombre: 'Opacidad', css: 'opacity', min: 0, max: 1, paso: 0.05, def: 1, unidad: '', gpu: true },
    x: { nombre: 'Mover en horizontal', css: 'transform', min: -4000, max: 4000, paso: 10, def: 0, unidad: 'px', gpu: true },
    y: { nombre: 'Mover en vertical', css: 'transform', min: -4000, max: 4000, paso: 10, def: 0, unidad: 'px', gpu: true },
    giro: { nombre: 'Giro', css: 'transform', min: -3600, max: 3600, paso: 5, def: 0, unidad: 'deg', gpu: true },
    escala: { nombre: 'Escala', css: 'transform', min: 0, max: 20, paso: 0.05, def: 1, unidad: '', gpu: true },
    escalaX: { nombre: 'Escala horizontal', css: 'transform', min: 0, max: 20, paso: 0.05, def: 1, unidad: '', gpu: true },
    escalaY: { nombre: 'Escala vertical', css: 'transform', min: 0, max: 20, paso: 0.05, def: 1, unidad: '', gpu: true },
    desenfoque: { nombre: 'Desenfoque', css: 'filter', min: 0, max: 200, paso: 1, def: 0, unidad: 'px', gpu: true },
    recorte: { nombre: 'Barrido (parte visible)', css: 'clip-path', min: 0, max: 100, paso: 1, def: 100, unidad: '%' },
    color: { nombre: 'Color de fondo', css: 'background-color', tipo: 'color', def: '#000000' },
    colorTexto: { nombre: 'Color del texto', css: 'color', tipo: 'color', def: '#ffffff' }
  };
  const TRANSFORM = ['x', 'y', 'giro', 'escala', 'escalaX', 'escalaY'];
  const OBJETIVOS = {
    mundo: 'Toda la salida', zona: 'Zona del concurso', marcador: 'Marcador', crono: 'Cronómetro', letrero: 'Letrero', capa: 'Capa propia (panel encima)', selector: 'Elemento por selector CSS'
  };
  const DIRECCIONES = ['izquierda', 'derecha', 'arriba', 'abajo', 'centro'];
  const EASINGS = [
    ['linear', 'Lineal'], ['ease-in-out', 'Suave'], ['ease-in', 'Acelera'], ['ease-out', 'Frena'],
    ['cubic-bezier(0.34,1.56,0.64,1)', 'Rebote al llegar'], ['cubic-bezier(0.7,0,0.84,0)', 'Arranque fuerte'], ['cubic-bezier(0.16,1,0.3,1)', 'Llegada muy suave'], ['steps(6,jump-end)', 'A saltos']
  ];
  /** Curvas con nombre para el editor de curvas */
  const CURVAS = {
    ease: [0.25, 0.1, 0.25, 1], easeIn: [0.42, 0, 1, 1], easeOut: [0, 0, 0.58, 1], easeInOut: [0.42, 0, 0.58, 1],
    easeOutBack: [0.34, 1.56, 0.64, 1], easeInBack: [0.36, 0, 0.66, -0.56], easeInOutQuart: [0.76, 0, 0.24, 1], easeOutExpo: [0.16, 1, 0.3, 1], easeInExpo: [0.7, 0, 0.84, 0], easeInOutCirc: [0.85, 0, 0.15, 1]
  };
  const FPS_VALIDOS = [25, 30, 50, 60];
  const LIMITES = { duracion: 30000, pistas: 50, keyframes: 2000, eventos: 120, marcadores: 40, etiquetas: 10 };
  const FUNCIONES_OBS = ['escena', 'mostrar', 'ocultar', 'alternar', 'media', 'repeticion', 'grabar', 'pararGrabacion'];
  const ABORTAR = ['saltarAlFinal', 'revertir', 'congelar'];

  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  // 3.17 (PL-027): «está en la lista» sin contar lo heredado de Object (constructor, __proto__, toString…)
  const tiene = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const txt = (v, n = 120) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').slice(0, n);
  const idOk = v => /^[\w-]{1,40}$/.test(String(v || ''));
  const colorOk = c => /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : '';

  /** IDs estables con prefijo por tipo (tr_, p_, k_, e_, a_, m_). crypto.randomUUID solo existe en contextos seguros
   *  (https o localhost): un móvil por la red local entra por http, así que se cae a getRandomValues. */
  function nuevoId(pref) {
    const p = String(pref || 'x').replace(/_$/, '') + '_';
    const c = g.crypto;
    if (c && typeof c.randomUUID === 'function') return p + c.randomUUID().replace(/-/g, '').slice(0, 10);
    if (c && typeof c.getRandomValues === 'function') { const a = new Uint8Array(5); c.getRandomValues(a); return p + Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); }
    return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  /** Ajusta un tiempo a la rejilla de fotogramas: Math.round(t / (1000/fps)) * (1000/fps), redondeado al ms. */
  function cuantizar(t, fps) { const f = 1000 / (FPS_VALIDOS.includes(fps) ? fps : 50); return Math.round(Math.round(num(t, 0) / f) * f); }

  /* ---------------- curvas (easing) ---------------- */
  const BASE = { linear: null, ease: CURVAS.ease, 'ease-in': CURVAS.easeIn, 'ease-out': CURVAS.easeOut, 'ease-in-out': CURVAS.easeInOut };
  const STEPPOS = ['jump-start', 'jump-end', 'jump-none', 'jump-both', 'start', 'end'];
  /** Easing seguro (llega a element.animate tal cual) o null si no es válido. */
  function easingValido(e) {
    e = String(e || '').replace(/\s+/g, '');
    if (e in BASE) return e;
    let m = /^cubic-bezier\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)$/.exec(e);
    if (m) { const [a, b, c, d] = m.slice(1).map(Number); if ([a, b, c, d].every(Number.isFinite) && a >= 0 && a <= 1 && c >= 0 && c <= 1 && Math.abs(b) < 10 && Math.abs(d) < 10) return `cubic-bezier(${a},${b},${c},${d})`; return null; }
    m = /^steps\((\d{1,3})(?:,([a-z-]+))?\)$/.exec(e);
    if (m && Number(m[1]) > 0 && (!m[2] || STEPPOS.includes(m[2])) && !(m[2] === 'jump-none' && Number(m[1]) < 2)) return `steps(${Number(m[1])}${m[2] ? ',' + m[2] : ''})`;
    return null;
  }
  const easingOk = e => easingValido(e) || 'linear';

  /** Bézier cúbica (0,0)-(x1,y1)-(x2,y2)-(1,1): progreso para un instante x (Newton y, si falla, bisección). */
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let t = x; for (let i = 0; i < 8; i++) { const e = X(t) - x, d = dX(t); if (Math.abs(e) < 1e-6) return Y(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
      let a = 0, b = 1; t = x; for (let i = 0; i < 30; i++) { const v = X(t); if (Math.abs(v - x) < 1e-6) break; if (v < x) a = t; else b = t; t = (a + b) / 2; }
      return Y(t);
    };
  }
  const MEMO_E = new Map();
  /** Función de progreso (0..1 → 0..1, puede salirse en los rebotes) de un easing de CSS. */
  function evaluarEasing(e) {
    const k = easingOk(e); if (MEMO_E.has(k)) return MEMO_E.get(k);
    let f;
    if (k === 'linear') f = t => t;
    else if (BASE[k]) f = bezier(...BASE[k]);
    else if (k.startsWith('cubic-bezier')) f = bezier(...k.slice(13, -1).split(',').map(Number));
    else {
      const [n0, pos0] = k.slice(6, -1).split(','), n = Number(n0), pos = pos0 === 'start' ? 'jump-start' : (!pos0 || pos0 === 'end') ? 'jump-end' : pos0;
      f = t => {
        if (t >= 1) return 1; if (t < 0) return 0;
        if (pos === 'jump-start') return Math.min(1, (Math.floor(t * n) + 1) / n);
        if (pos === 'jump-none') return Math.min(1, Math.floor(t * n) / (n - 1));
        if (pos === 'jump-both') return Math.min(1, (Math.floor(t * n) + 1) / (n + 1));
        return Math.floor(t * n) / n;
      };
    }
    MEMO_E.set(k, f); return f;
  }
  /** Valor numérico de una propiedad en el instante t, con la curva de cada tramo. Antes del primero / después del último: se mantiene. */
  function valorEn(kfs, t, def) {
    if (!kfs || !kfs.length) return def; if (t <= kfs[0].tiempoMs) return kfs[0].valor;
    for (let i = 1; i < kfs.length; i++) if (t <= kfs[i].tiempoMs) {
      const a = kfs[i - 1], b = kfs[i], span = b.tiempoMs - a.tiempoMs; if (span <= 0) return b.valor;
      return a.valor + (b.valor - a.valor) * evaluarEasing(a.easing)((t - a.tiempoMs) / span);
    }
    return kfs[kfs.length - 1].valor;
  }
  const r4 = v => Math.round(v * 1e4) / 1e4;
  /**
   * Compila las propiedades de transformación de una pista en fotogramas de un solo `transform`, muestreando a la
   * rejilla de fps (y en cada fotograma clave). Así cada propiedad conserva su propia curva y el orden de composición
   * es siempre el mismo: translate → rotate → scale. Entre muestras WAAPI interpola en lineal (20 ms a 50 fps: invisible).
   * @param {Object<string, Keyframe[]>} porProp  Fotogramas de cada propiedad, ordenados por tiempo.
   * @returns {{offset:number, transform:string}[]}
   */
  function muestrasTransform(porProp, D, fps) {
    const paso = 1000 / (FPS_VALIDOS.includes(fps) ? fps : 50), ts = new Set([0, D]);
    for (let t = 0; t < D; t += paso) ts.add(Math.round(t));
    TRANSFORM.forEach(p => (porProp[p] || []).forEach(k => ts.add(k.tiempoMs)));
    const V = (p, t) => valorEn(porProp[p], t, PROPIEDADES[p].def);
    return [...ts].filter(t => t >= 0 && t <= D).sort((a, b) => a - b).map(t => {
      const s = V('escala', t);
      return { offset: D > 0 ? t / D : 1, transform: `translate(${r4(V('x', t))}px, ${r4(V('y', t))}px) rotate(${r4(V('giro', t))}deg) scale(${r4(s * V('escalaX', t))}, ${r4(s * V('escalaY', t))})` };
    });
  }

  /** Barrido: «parte visible» (0–100 %) → clip-path, abriéndose desde un lado o desde el centro. */
  function recorteCss(v, dir) {
    const r = r4(Math.max(0, Math.min(100, 100 - v)));
    if (dir === 'derecha') return `inset(0% 0% 0% ${r}%)`;
    if (dir === 'arriba') return `inset(0% 0% ${r}% 0%)`;
    if (dir === 'abajo') return `inset(${r}% 0% 0% 0%)`;
    if (dir === 'centro') return `inset(${r4(r / 2)}% ${r4(r / 2)}% ${r4(r / 2)}% ${r4(r / 2)}%)`;
    return `inset(0% ${r}% 0% 0%)`; // izquierda: se abre de izquierda a derecha
  }
  const CSS_DE = {
    opacidad: v => ({ opacity: v }), desenfoque: v => ({ filter: `blur(${v}px)` }), color: v => ({ backgroundColor: v }), colorTexto: v => ({ color: v })
  };
  /** Fotogramas de WAAPI de una propiedad no-transform. El easing de cada fotograma vale para el tramo que sale de él;
   *  antes del primero y después del último se mantiene su valor (fill: 'both'). */
  function fotogramas(kfs, D, aCss) {
    const out = [], off = t => D > 0 ? Math.min(1, Math.max(0, t / D)) : 1;
    if (kfs[0].tiempoMs > 0) out.push(Object.assign({ offset: 0, easing: 'linear' }, aCss(kfs[0].valor)));
    kfs.forEach(k => out.push(Object.assign({ offset: off(k.tiempoMs), easing: easingOk(k.easing) }, aCss(k.valor))));
    if (kfs[kfs.length - 1].tiempoMs < D) out.push(Object.assign({ offset: 1 }, aCss(kfs[kfs.length - 1].valor)));
    return out;
  }
  /**
   * Compila una transición (sin DOM): por cada pista visual no silenciada, la lista de animaciones listas para
   * element.animate(). Las de transformación van juntas en un único `transform` (translate → rotate → scale).
   * @returns {{ D:number, fps:number, pistas: { pista: Pista, anims: { prop:string, frames:object[] }[] }[] }}
   */
  function compilar(def) {
    const D = Math.max(0, Number(def.duracionTotal) || 0), fps = FPS_VALIDOS.includes(def.fps) ? def.fps : 50, pistas = [];
    for (const p of def.pistas || []) {
      if ((p.tipo || 'visual') !== 'visual' || p.silenciada) continue;
      const kfs = (def.keyframes || []).filter(k => k.pistaId === p.id && tiene(PROPIEDADES, k.propiedad)).sort((a, b) => a.tiempoMs - b.tiempoMs);
      if (!kfs.length) continue;
      const porProp = Object.create(null); kfs.forEach(k => (porProp[k.propiedad] = porProp[k.propiedad] || []).push(k));
      const anims = [];
      if (TRANSFORM.some(t => porProp[t])) anims.push({ prop: 'transform', frames: muestrasTransform(porProp, D, fps) });
      for (const [prop, ks] of Object.entries(porProp)) {
        if (TRANSFORM.includes(prop)) continue;
        anims.push({ prop, frames: fotogramas(ks, D, prop === 'recorte' ? v => ({ clipPath: recorteCss(v, p.direccion) }) : CSS_DE[prop]) });
      }
      pistas.push({ pista: p, anims });
    }
    return { D, fps, pistas };
  }

  function valorOk(prop, v) {
    const P = tiene(PROPIEDADES, prop) ? PROPIEDADES[prop] : null; if (!P) return null;
    if (P.tipo === 'color') return colorOk(v) || P.def;
    return lim(num(v, P.def), P.min, P.max);
  }

  /** Lleva una definición antigua (sin `schema`, de la 3.14.0) al formato actual sin perder nada. Pura (devuelve copia). */
  function migrarTransicion(d) {
    if (!d || typeof d !== 'object') return d;
    const o = JSON.parse(JSON.stringify(d));
    if (!o.schema) {
      o.schema = 1;
      (o.eventosAudio || []).forEach(e => { if (e && e.fadeMs != null && e.fadeInMs == null) e.fadeInMs = e.fadeMs; if (e) delete e.fadeMs; });
      if (o.alAbortar == null) o.alAbortar = 'saltarAlFinal';
      if (o.fps == null) o.fps = 50;
    }
    return o;
  }

  /** Selector CSS aceptable: corto y sin nada que no sea un selector. Se resuelve siempre dentro de #stage. */
  function selectorOk(s) { s = String(s || ''); return s.length > 0 && s.length <= 120 && !/[<>{}@\\]|javascript:/i.test(s); }

  /**
   * Comprueba una definición SIN cambiarla. Pura: la usan el servidor (antes de guardar) y el editor (avisos en vivo).
   * errores = lo que la hace inválida; avisos = lo que funciona pero conviene saber.
   * @returns {{ok:boolean, errores:string[], avisos:string[]}}
   */
  /** 3.17 (PL-029): ¿alguna pista «capa» visible tapa toda la pantalla en el instante t (± 1 fotograma)? */
  function tapaEn(d, t) {
    const f = 1000 / (FPS_VALIDOS.includes(Number(d.fps)) ? Number(d.fps) : 50);
    return (d.pistas || []).filter(p => p && p.objetivo === 'capa' && !p.silenciada).some(p => {
      const ks = prop => (d.keyframes || []).filter(k => k.pistaId === p.id && k.propiedad === prop).sort((a, b) => a.tiempoMs - b.tiempoMs);
      const rec = ks('recorte'), op = ks('opacidad'), esc = ks('escala');
      return [t - f, t, t + f].some(x => valorEn(rec, x, 100) >= 99.5 && valorEn(op, x, 1) >= 0.99 && valorEn(esc, x, 1) >= 0.999);
    });
  }
  function validarTransicion(d) {
    const errores = [], avisos = [];
    if (!d || typeof d !== 'object') return { ok: false, errores: ['La transición no se puede leer'], avisos };
    const D = Number(d.duracionTotal);
    if (!Number.isFinite(D) || D < 0) errores.push('La duración no es un número válido');
    else if (D > LIMITES.duracion) errores.push(`Dura ${D} ms: el máximo son ${LIMITES.duracion} ms`);
    if (d.fps != null && !FPS_VALIDOS.includes(Number(d.fps))) errores.push(`fps ${d.fps} no válido (25, 30, 50 o 60)`);
    if (d.tipo === 'directo' && !(d.puntoDeCorteMs != null && Number(d.puntoDeCorteMs) >= 0)) errores.push('Una transición de mezclador (stinger) necesita punto de corte');
    if (d.puntoDeCorteMs != null && (Number(d.puntoDeCorteMs) < 0 || Number(d.puntoDeCorteMs) > D)) errores.push('El punto de corte está fuera de la transición');
    const enRango = (t, que) => { const n = Number(t); if (!Number.isFinite(n) || n < 0 || n > D) errores.push(`${que}: el momento ${t} ms está fuera de 0–${D} ms`); };
    const pistas = Array.isArray(d.pistas) ? d.pistas : []; const ids = new Set();
    pistas.forEach(p => {
      if (!p || !p.id) return errores.push('Hay una pista sin id'); if (ids.has(p.id)) errores.push(`Pista repetida: ${p.id}`); ids.add(p.id);
      if ((p.tipo || 'visual') === 'visual' && !tiene(OBJETIVOS, p.objetivo)) errores.push(`La pista «${p.nombre || p.id}» anima algo que no existe (${p.objetivo})`);
      if (p.objetivo === 'selector' && !selectorOk(p.selectorDOM)) errores.push(`La pista «${p.nombre || p.id}» tiene un selector no válido`);
    });
    (Array.isArray(d.keyframes) ? d.keyframes : []).forEach(k => {
      if (!k || !ids.has(k.pistaId)) return errores.push(`Fotograma clave de una pista que no existe (${k && k.pistaId})`);
      if (!tiene(PROPIEDADES, k.propiedad)) errores.push(`Propiedad no permitida: ${k.propiedad}`);
      if (k.easing != null && !easingValido(k.easing)) errores.push(`Curva mal escrita: ${k.easing}`);
      enRango(k.tiempoMs, 'Fotograma clave');
    });
    (Array.isArray(d.eventosMezclador) ? d.eventosMezclador : []).forEach(e => enRango(e && e.tiempoMs, 'Corte de mezclador'));
    (Array.isArray(d.eventosAudio) ? d.eventosAudio : []).forEach(e => enRango(e && e.tiempoMs, 'Sonido'));
    (Array.isArray(d.marcadores) ? d.marcadores : []).forEach(m => enRango(m && m.tiempoMs, 'Marcador'));
    // 3.17 (PL-028): lo que pasa de los límites no se guarda; se dice antes
    [['pistas', pistas.length, 'pistas'], ['keyframes', (d.keyframes || []).length, 'fotogramas clave'], ['eventos', (d.eventosMezclador || []).length, 'cortes de mezclador'], ['eventos', (d.eventosAudio || []).length, 'sonidos'], ['marcadores', (d.marcadores || []).length, 'marcadores']]
      .forEach(([k, n, que]) => { if (n > LIMITES[k]) avisos.push(`Hay ${n} ${que}: se guardarán los ${LIMITES[k]} primeros (es el máximo)`); });
    if (!errores.length) {
      if (!D) avisos.push('Dura 0 ms: se aplica de golpe, sin animación');
      pistas.filter(p => (p.tipo || 'visual') === 'visual').forEach(p => { if (!(d.keyframes || []).some(k => k.pistaId === p.id)) avisos.push(`La pista «${p.nombre}» no tiene fotogramas clave`); });
      const noGpu = [...new Set((d.keyframes || []).filter(k => tiene(PROPIEDADES, k.propiedad) && !PROPIEDADES[k.propiedad].gpu).map(k => PROPIEDADES[k.propiedad].nombre))];
      if (noGpu.length) avisos.push(`${noGpu.join(', ')}: no van por la tarjeta gráfica; en un ordenador justo pueden ir a tirones`);
      if (d.tipo === 'directo' && !(d.eventosMezclador || []).length) avisos.push('Es un stinger pero no tiene cortes de mezclador');
      if (d.tipo === 'directo' && (d.eventosMezclador || []).some(e => Math.abs(e.tiempoMs - d.puntoDeCorteMs) > 1000 / (d.fps || 50))) avisos.push('Hay cortes de mezclador fuera del punto de corte: podrían verse');
      // 3.17 (PL-029): en el punto de corte, alguna capa tiene que tapar la pantalla entera (barrido 100 % y opacidad 1)
      if (d.tipo === 'directo' && d.puntoDeCorteMs != null && (d.eventosMezclador || []).length && !tapaEn(d, Number(d.puntoDeCorteMs))) avisos.push(`En el punto de corte (${d.puntoDeCorteMs} ms) ninguna capa tapa la pantalla entera: el corte del mezclador se vería`);
      if (d.alAcabar === 'mantener' && !pistas.some(p => p.objetivo === 'capa') && (d.keyframes || []).some(k => k.propiedad === 'opacidad')) avisos.push('Se mantiene al acabar: si la salida queda invisible, solo vuelve al cargar otro concurso');
    }
    return { ok: !errores.length, errores, avisos };
  }

  /**
   * Devuelve una copia limpia (o null). Por qué corregir en vez de rechazar al GUARDAR: el proyecto se guarda entero
   * cada 700 ms mientras se edita y un valor a medio escribir no puede tumbar el guardado. validarTransicion() es la
   * que dice qué estaba mal (el editor lo enseña).
   * @returns {TransicionDef|null}
   */
  function normalizar(entrada) {
    if (!entrada || typeof entrada !== 'object') return null;
    const d = migrarTransicion(entrada);
    const fps = FPS_VALIDOS.includes(Number(d.fps)) ? Number(d.fps) : 50, Q = t => cuantizar(t, fps);
    const id = idOk(d.id) ? d.id : nuevoId('tr');
    const D = lim(Q(lim(num(d.duracionTotal, 1000), 0, LIMITES.duracion)), 0, LIMITES.duracion);
    const T = t => lim(Q(t), 0, D);
    const pistas = (Array.isArray(d.pistas) ? d.pistas : []).slice(0, LIMITES.pistas).map(p => {
      if (!p || typeof p !== 'object') return null;
      const tipo = ['visual', 'audio', 'mezclador'].includes(p.tipo) ? p.tipo : 'visual';
      const o = { id: idOk(p.id) ? p.id : nuevoId('p'), tipo, nombre: txt(p.nombre || OBJETIVOS[p.objetivo] || 'Pista', 60), bloqueada: !!p.bloqueada, silenciada: !!p.silenciada };
      if (tipo === 'visual') {
        o.objetivo = tiene(OBJETIVOS, p.objetivo) ? p.objetivo : 'mundo';
        if (o.objetivo === 'selector') o.selectorDOM = selectorOk(p.selectorDOM) ? txt(p.selectorDOM, 120) : '';
        if (o.objetivo === 'capa') { const c = p.capa || {}; o.capa = { color: colorOk(c.color) || '#000000', color2: colorOk(c.color2), imagen: txt(c.imagen, 40), texto: txt(c.texto, 80) }; }
        o.direccion = DIRECCIONES.includes(p.direccion) ? p.direccion : 'izquierda';
      }
      return o;
    }).filter(Boolean);
    const vis = new Set(pistas.filter(p => p.tipo === 'visual').map(p => p.id)), vistos = new Set();
    const keyframes = (Array.isArray(d.keyframes) ? d.keyframes : []).filter(k => k && vis.has(k.pistaId) && tiene(PROPIEDADES, k.propiedad)).slice(0, LIMITES.keyframes).map(k => ({
      id: idOk(k.id) ? k.id : nuevoId('k'), pistaId: k.pistaId, tiempoMs: T(k.tiempoMs), propiedad: k.propiedad, valor: valorOk(k.propiedad, k.valor), easing: easingOk(k.easing)
    })).filter(k => { const c = k.pistaId + '|' + k.propiedad + '|' + k.tiempoMs; if (vistos.has(c)) return false; vistos.add(c); return true; }) // mismo instante: vale el primero
      .sort((a, b) => a.tiempoMs - b.tiempoMs);
    const eventosMezclador = (Array.isArray(d.eventosMezclador) ? d.eventosMezclador : []).filter(e => e && txt(e.funcion)).slice(0, LIMITES.eventos).map(e => {
      const plataforma = e.plataforma === 'obs' ? 'obs' : 'vmix';
      return { id: idOk(e.id) ? e.id : nuevoId('e'), tiempoMs: T(e.tiempoMs), plataforma, funcion: plataforma === 'obs' ? (FUNCIONES_OBS.includes(e.funcion) ? e.funcion : 'escena') : txt(e.funcion, 60).replace(/[^\w]/g, ''), input: txt(e.input, 80), valor: txt(e.valor, 80), compensarLatencia: e.compensarLatencia !== false };
    }).sort((a, b) => a.tiempoMs - b.tiempoMs);
    const eventosAudio = (Array.isArray(d.eventosAudio) ? d.eventosAudio : []).filter(e => e && /^(synth:\w+|rec:[\w-]+)$/.test(String(e.sonidoId || ''))).slice(0, LIMITES.eventos).map(e => ({
      id: idOk(e.id) ? e.id : nuevoId('a'), tiempoMs: T(e.tiempoMs), sonidoId: e.sonidoId, volumen: lim(num(e.volumen, 1), 0, 1), fadeInMs: lim(Math.round(num(e.fadeInMs, 0)), 0, 10000), fadeOutMs: lim(Math.round(num(e.fadeOutMs, 0)), 0, 10000), pan: lim(num(e.pan, 0), -1, 1)
    })).sort((a, b) => a.tiempoMs - b.tiempoMs);
    const marcadores = (Array.isArray(d.marcadores) ? d.marcadores : []).filter(m => m && typeof m === 'object').slice(0, LIMITES.marcadores).map(m => ({ id: idOk(m.id) ? m.id : nuevoId('m'), tiempoMs: T(m.tiempoMs), nombre: txt(m.nombre || 'Marcador', 40), color: colorOk(m.color) || '#f5b82e' })).sort((a, b) => a.tiempoMs - b.tiempoMs);
    const tipo = ['escena', 'elemento', 'directo'].includes(d.tipo) ? d.tipo : 'escena';
    const corte = d.puntoDeCorteMs != null && Number.isFinite(Number(d.puntoDeCorteMs)) ? T(d.puntoDeCorteMs) : (tipo === 'directo' ? T(D / 2) : null);
    const ahora = Date.now();
    return {
      schema: SCHEMA, id, nombre: txt(d.nombre || 'Transición', 60), tipo, etiquetas: [...new Set((Array.isArray(d.etiquetas) ? d.etiquetas : []).map(e => txt(e, 24).trim().toLowerCase()).filter(Boolean))].slice(0, LIMITES.etiquetas),
      duracionTotal: D, fps, puntoDeCorteMs: corte, marcadores,
      alAcabar: d.alAcabar === 'mantener' ? 'mantener' : 'limpiar', alAbortar: ABORTAR.includes(d.alAbortar) ? d.alAbortar : 'saltarAlFinal', interrumpible: d.interrumpible !== false,
      pistas, keyframes, eventosMezclador, eventosAudio,
      creadoEn: num(d.creadoEn, 0) > 0 ? num(d.creadoEn, ahora) : ahora, actualizadoEn: num(d.actualizadoEn, 0) > 0 ? num(d.actualizadoEn, ahora) : ahora
    };
  }

  /** Avisos legibles para el editor (compatibilidad con 3.14). */
  function revisar(d) { const r = validarTransicion(d); return r.errores.concat(r.avisos); }

  /** Transiciones de partida (la biblioteca completa de presets llega con M2). */
  function plantillas() {
    const P = (id, objetivo, extra) => Object.assign({ id, tipo: 'visual', nombre: OBJETIVOS[objetivo], objetivo }, extra || {});
    const K = (pistaId, tiempoMs, propiedad, valor, easing = 'ease-in-out') => ({ pistaId, tiempoMs, propiedad, valor, easing });
    return [
      { nombre: 'Barrido de color', tipo: 'directo', duracionTotal: 1400, puntoDeCorteMs: 700, pistas: [P('p_1', 'capa', { nombre: 'Barrido', capa: { color: '#ff3d63', color2: '#f5b82e' }, direccion: 'izquierda' })],
        keyframes: [K('p_1', 0, 'recorte', 0, 'cubic-bezier(0.7,0,0.84,0)'), K('p_1', 600, 'recorte', 100), K('p_1', 800, 'recorte', 100, 'cubic-bezier(0.16,1,0.3,1)'), K('p_1', 1400, 'recorte', 0)],
        eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:whoosh', volumen: 1 }], marcadores: [{ tiempoMs: 700, nombre: 'Corte', color: '#ff3b30' }] },
      { nombre: 'Entrada con zoom', tipo: 'escena', duracionTotal: 900, pistas: [P('p_1', 'mundo')],
        keyframes: [K('p_1', 0, 'escala', 1.25, 'cubic-bezier(0.16,1,0.3,1)'), K('p_1', 900, 'escala', 1), K('p_1', 0, 'opacidad', 0), K('p_1', 500, 'opacidad', 1), K('p_1', 0, 'desenfoque', 18, 'ease-out'), K('p_1', 700, 'desenfoque', 0)],
        eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:entrada', volumen: 0.9 }] },
      { nombre: 'Fundido a negro (salida)', tipo: 'escena', duracionTotal: 800, alAcabar: 'mantener', pistas: [P('p_1', 'capa', { nombre: 'Negro', capa: { color: '#000000' }, direccion: 'centro' })],
        keyframes: [K('p_1', 0, 'opacidad', 0), K('p_1', 800, 'opacidad', 1)] },
      { nombre: 'Cortinilla con título', tipo: 'directo', duracionTotal: 2400, puntoDeCorteMs: 1200,
        pistas: [P('p_1', 'capa', { nombre: 'Panel', capa: { color: '#140309', color2: '#3e0a1a', texto: 'Siguiente prueba' }, direccion: 'abajo' })],
        keyframes: [K('p_1', 0, 'recorte', 0, 'cubic-bezier(0.7,0,0.84,0)'), K('p_1', 500, 'recorte', 100), K('p_1', 1900, 'recorte', 100, 'cubic-bezier(0.16,1,0.3,1)'), K('p_1', 2400, 'recorte', 0), K('p_1', 500, 'escala', 1.06, 'ease-out'), K('p_1', 1900, 'escala', 1)],
        eventosAudio: [{ tiempoMs: 0, sonidoId: 'synth:whoosh', volumen: 1 }, { tiempoMs: 520, sonidoId: 'synth:impacto', volumen: 0.8 }] },
      { nombre: 'Marcador que entra desde abajo', tipo: 'elemento', duracionTotal: 700, pistas: [P('p_1', 'marcador')],
        keyframes: [K('p_1', 0, 'y', 320, 'cubic-bezier(0.34,1.56,0.64,1)'), K('p_1', 700, 'y', 0), K('p_1', 0, 'opacidad', 0), K('p_1', 240, 'opacidad', 1)] }
    ].map(normalizar);
  }

  const API = {
    SCHEMA, PROPIEDADES, TRANSFORM, OBJETIVOS, DIRECCIONES, EASINGS, CURVAS, FPS_VALIDOS, LIMITES, FUNCIONES_OBS, ABORTAR,
    normalizar, validarTransicion, migrarTransicion, revisar, plantillas, easingOk, easingValido, evaluarEasing, valorEn, muestrasTransform, fotogramas, compilar, recorteCss, cuantizar, nuevoId, selectorOk
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else g.PLTE = API;
})(typeof window !== 'undefined' ? window : globalThis);
