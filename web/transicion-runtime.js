/* PlatóLive 3.14 — motor de transiciones en las salidas (y en la vista previa del editor).
 *
 * Cómo se mantiene sincronizado con el servidor:
 *  - El servidor solo dice CUÁNDO empezó la transición (`inicio`, hora absoluta del servidor) y su estado.
 *  - Cada pantalla calcula `transcurrido = ahoraServidor() - inicio` con su reloj corregido por ping/pong (EC.conectar).
 *    Una salida que se conecta a mitad entra en el punto exacto; una que va adelantada o atrasada se corrige sola.
 *  - Las animaciones son de la Web Animations API (element.animate): el navegador las mueve en el compositor
 *    (opacidad y transformaciones) sin bloquear el hilo principal. Un bucle de requestAnimationFrame solo vigila:
 *    si una animación se separa más de 40 ms de la hora del servidor, la recoloca (currentTime).
 *  - Los sonidos salen desde ese mismo bucle cuando les toca, no con setTimeout fijos: si el reloj se corrige
 *    a mitad, el siguiente sonido ya usa la hora buena. Uno que llega con más de 300 ms de retraso (una salida
 *    que se conecta tarde) no suena: es mejor callar que sonar fuera de sitio.
 *  - Los cortes del mezclador NO están aquí: los lanza el servidor (si los lanzara cada salida, con tres salidas
 *    abiertas vMix recibiría tres cortes).
 *  - Cancelar = quitar todas las animaciones (animation.cancel()) y las capas propias: el DOM vuelve al instante a
 *    lo que dice el estado del concurso, que es lo autoritativo. Nada se queda «a medias».
 *  - Un elemento que no existe (selector mal escrito, marcador oculto) se avisa con console.warn y se salta:
 *    nunca se lanza una excepción que congele la salida.
 */
(function (g) {
  'use strict';
  const DERIVA_MAX = 40, SONIDO_TARDE = 300; // más de 40 ms de desfase (algo más de dos fotogramas) se corrige
  const PROPS = { opacidad: 1, x: 1, y: 1, escala: 1, giro: 1, desenfoque: 1, recorte: 1, color: 1 };
  // Chrome 104+ anima translate/scale/rotate por separado; si no (un navegador de mezclador antiguo), se usa transform
  const SUELTAS = (() => { try { return CSS.supports('translate', '1px 1px') && CSS.supports('scale', '1') && CSS.supports('rotate', '1deg'); } catch (e) { return false; } })();

  function recorte(v, dir) {
    const r = Math.max(0, Math.min(100, 100 - v));
    if (dir === 'derecha') return `inset(0% 0% 0% ${r}%)`;
    if (dir === 'arriba') return `inset(0% 0% ${r}% 0%)`;
    if (dir === 'abajo') return `inset(${r}% 0% 0% 0%)`;
    if (dir === 'centro') return `inset(${r / 2}% ${r / 2}% ${r / 2}% ${r / 2}%)`;
    return `inset(0% ${r}% 0% 0%)`; // izquierda: se abre de izquierda a derecha
  }
  // Valor de una propiedad en el instante t (lineal entre fotogramas); para el modo «transform» de respaldo
  function valorEn(kfs, t, def) {
    if (!kfs.length) return def; if (t <= kfs[0].tiempoMs) return kfs[0].valor;
    for (let i = 1; i < kfs.length; i++) if (t <= kfs[i].tiempoMs) { const a = kfs[i - 1], b = kfs[i], k = (t - a.tiempoMs) / Math.max(1, b.tiempoMs - a.tiempoMs); return a.valor + (b.valor - a.valor) * k; }
    return kfs[kfs.length - 1].valor;
  }
  const CSSDE = {
    opacidad: v => ({ opacity: v }), escala: v => ({ scale: String(v) }), giro: v => ({ rotate: v + 'deg' }),
    x: v => ({ translate: v + 'px 0px' }), y: v => ({ translate: '0px ' + v + 'px' }),
    desenfoque: v => ({ filter: `blur(${v}px)` }), color: v => ({ backgroundColor: v })
  };

  /** Fotogramas de WAAPI de una propiedad. El easing de cada fotograma vale para el tramo que empieza en él. */
  function fotogramas(kfs, D, aCss) {
    const out = [], off = t => D > 0 ? Math.min(1, Math.max(0, t / D)) : 1;
    if (kfs[0].tiempoMs > 0) out.push(Object.assign({ offset: 0, easing: 'linear' }, aCss(kfs[0].valor)));
    kfs.forEach(k => out.push(Object.assign({ offset: off(k.tiempoMs), easing: k.easing || 'linear' }, aCss(k.valor))));
    if (kfs[kfs.length - 1].tiempoMs < D) out.push(Object.assign({ offset: 1 }, aCss(kfs[kfs.length - 1].valor)));
    return out; // offsets no decrecientes: los fotogramas ya vienen ordenados por tiempo
  }

  /**
   * @param {{ stage: HTMLElement, buscar: (objetivo:string, selector?:string) => (Element|null), snd?: any, recursoUrl?: (id:string)=>string, ahora: () => number }} op
   */
  function crear(op) {
    let act = null; // { def, inicio, anims[], capas[], sonados:Set, raf, local, alFrame, alFin, fin }
    const reloj = () => (act && act.local ? performance.now() : op.ahora());

    function capa(p) {
      const c = p.capa || {}, el = document.createElement('div'); el.className = 'tr-capa';
      el.style.background = c.color2 ? `linear-gradient(135deg, ${c.color}, ${c.color2})` : c.color || '#000';
      const img = c.imagen && op.recursoUrl ? op.recursoUrl(c.imagen) : '';
      if (img) { el.style.backgroundImage = `url("${img}")`; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; }
      if (c.texto) { const t = document.createElement('span'); t.textContent = c.texto; el.appendChild(t); }
      op.stage.appendChild(el); return el;
    }

    /** Crea las animaciones en pausa (en el punto 0). Devuelve false si no hay nada que animar. */
    function montar(def) {
      const anims = [], capas = [], D = Math.max(0, def.duracionTotal || 0), dur = Math.max(1, D);
      for (const p of def.pistas || []) {
        if (p.tipo !== 'visual') continue;
        const kfsP = (def.keyframes || []).filter(k => k.pistaId === p.id && PROPS[k.propiedad]).sort((a, b) => a.tiempoMs - b.tiempoMs); if (!kfsP.length) continue;
        let el = null;
        try { el = p.objetivo === 'capa' ? capa(p) : op.buscar(p.objetivo, p.selectorDOM); } catch (e) { el = null; }
        if (!el) { console.warn(`Transición «${def.nombre}»: no encuentro «${p.objetivo === 'selector' ? p.selectorDOM : p.objetivo}» en la salida; me salto esa pista`); continue; }
        if (p.objetivo === 'capa') capas.push(el);
        const porProp = {}; kfsP.forEach(k => (porProp[k.propiedad] = porProp[k.propiedad] || []).push(k));
        const animar = (frames, extra) => { try { const a = el.animate(frames, Object.assign({ duration: dur, fill: 'both', easing: 'linear' }, extra)); a.pause(); anims.push(a); } catch (e) { console.warn('Transición: animación descartada', e && e.message); } };
        for (const [prop, kfs] of Object.entries(porProp)) {
          if (!SUELTAS && ['x', 'y', 'escala', 'giro'].includes(prop)) continue; // van juntas más abajo
          if (prop === 'recorte') animar(fotogramas(kfs, D, v => ({ clipPath: recorte(v, p.direccion) })));
          else animar(fotogramas(kfs, D, CSSDE[prop]), (prop === 'x' || prop === 'y') ? { composite: 'add' } : undefined); // x e y se suman en «translate»
        }
        if (!SUELTAS && ['x', 'y', 'escala', 'giro'].some(k => porProp[k])) { // respaldo: un solo «transform» muestreado
          const ts = [...new Set([0, D].concat(['x', 'y', 'escala', 'giro'].flatMap(k => (porProp[k] || []).map(f => f.tiempoMs))))].sort((a, b) => a - b);
          const V = (k, t, d) => valorEn(porProp[k] || [], t, d);
          animar(ts.map(t => ({ offset: D ? t / D : 1, transform: `translate(${V('x', t, 0)}px, ${V('y', t, 0)}px) scale(${V('escala', t, 1)}) rotate(${V('giro', t, 0)}deg)` })));
        }
      }
      return { anims, capas };
    }

    function quitar(mantener) {
      if (!act) return;
      cancelAnimationFrame(act.raf); clearTimeout(act.to);
      if (!mantener) { act.anims.forEach(a => { try { a.cancel(); } catch (e) { } }); act.capas.forEach(c => c.remove()); act = null; return; }
      act.anims.forEach(a => { try { a.pause(); a.currentTime = Math.max(1, act.def.duracionTotal); } catch (e) { } });
      act.parado = true; // se queda como acaba hasta que la salida se reconstruya (limpiar)
    }

    function colocar(e) {
      for (const a of act.anims) { try { if (act.pausado || Math.abs((a.currentTime || 0) - e) > DERIVA_MAX) a.currentTime = Math.max(0, e); } catch (er) { } }
    }

    function bucle() {
      if (!act || act.parado) return;
      const D = act.def.duracionTotal, e = Math.min(reloj() - act.inicio, D);
      colocar(e);
      if (act.sonido && op.snd) for (const s of act.def.eventosAudio || []) {
        if (act.sonados.has(s.id) || s.tiempoMs > e) continue; act.sonados.add(s.id);
        if (e - s.tiempoMs <= SONIDO_TARDE) try { op.snd.tocar(s.sonidoId, { volumen: s.volumen }, op.recursoUrl); } catch (er) { }
      }
      if (act.alFrame) try { act.alFrame(e); } catch (er) { }
      if (e >= D) { const fin = act.alFin, def = act.def; quitar(def.alAcabar === 'mantener'); if (fin) fin(def); return; }
      // En una pestaña oculta requestAnimationFrame se para: entonces se sigue con setTimeout para no perder sonidos ni el final
      if (document.hidden) act.to = setTimeout(bucle, 50); else act.raf = requestAnimationFrame(bucle);
    }

    return {
      /**
       * Reproduce (o continúa) una transición del estado del servidor.
       * @param {object} def  TransicionDef
       * @param {{inicio:number, estado:string, duracion:number}} T  estado.transicion
       * @param {{animar?:boolean, sonido?:boolean, alFin?:Function}} [o]
       */
      reproducir(def, T, o = {}) {
        quitar(false);
        if (!def || !T) return;
        if (T.estado === 'cancelada') return; // lo autoritativo es el DOM sin transición: ya está quitada
        const D = Math.min(def.duracionTotal, T.duracion != null ? T.duracion : def.duracionTotal);
        const d = Object.assign({}, def, { duracionTotal: D });
        if (o.animar === false) return; // «sin animaciones»: se salta lo visual y el sonido
        const transcurrido = op.ahora() - T.inicio;
        if (T.estado === 'terminada' || transcurrido >= D) { // ya acabó: solo importa si se mantiene como acaba
          if (d.alAcabar !== 'mantener') return;
          const m = montar(d); act = Object.assign(m, { def: d, inicio: T.inicio, sonados: new Set(), parado: true }); m.anims.forEach(a => { try { a.currentTime = Math.max(1, D); } catch (e) { } }); return;
        }
        const m = montar(d);
        act = Object.assign(m, { def: d, inicio: T.inicio, sonados: new Set(), sonido: o.sonido !== false, alFin: o.alFin });
        // Sonidos que ya pasaron al conectarse a mitad: se marcan como sonados
        (d.eventosAudio || []).forEach(s => { if (transcurrido - s.tiempoMs > SONIDO_TARDE) act.sonados.add(s.id); });
        m.anims.forEach(a => { try { a.currentTime = Math.max(0, transcurrido); a.play(); } catch (e) { } });
        bucle();
      },
      /** Corta la transición en curso: animaciones canceladas, capas fuera, sonidos pendientes olvidados. */
      cancelar() { quitar(false); },
      /** La salida se reconstruye (construir): todo lo de la transición anterior se descarta. */
      limpiar() { quitar(false); },
      get activa() { return !!(act && !act.parado); },
      /* ---------- vista previa del editor (reloj local, sin servidor) ---------- */
      verEn(def, ms) { quitar(false); const m = montar(def); act = Object.assign(m, { def, inicio: 0, sonados: new Set(), pausado: true, parado: true, local: true }); colocar(Math.max(0, Math.min(ms, def.duracionTotal))); },
      probar(def, desde, alFrame, alFin) {
        quitar(false); const m = montar(def);
        act = Object.assign(m, { def, inicio: performance.now() - (desde || 0), sonados: new Set(), sonido: true, local: true, alFrame, alFin });
        (def.eventosAudio || []).forEach(s => { if (s.tiempoMs < (desde || 0)) act.sonados.add(s.id); });
        m.anims.forEach(a => { try { a.currentTime = desde || 0; a.play(); } catch (e) { } });
        bucle();
      },
      pausar() { if (!act) return 0; const e = Math.min(reloj() - act.inicio, act.def.duracionTotal); act.anims.forEach(a => { try { a.pause(); a.currentTime = e; } catch (er) { } }); cancelAnimationFrame(act.raf); clearTimeout(act.to); act.parado = true; act.pausado = true; return e; }
    };
  }
  g.PLT = { crear, recorte, fotogramas, SUELTAS };
})(window);
