/* PlatóLive 3.15 — motor de transiciones en las salidas (y en la vista previa del editor: es el mismo código).
 *
 * Cómo se mantiene sincronizado con el servidor:
 *  - El servidor dice CUÁNDO empieza (`inicio`, hora absoluta del servidor, con un margen de preroll) y su estado.
 *  - Cada pantalla calcula `transcurrido = ahoraServidor() − inicio` con su reloj corregido por ping/pong
 *    (EC.conectar). Una salida que se conecta a mitad entra en el punto exacto; durante el preroll el tiempo es
 *    negativo y la animación espera en su primer fotograma.
 *  - Las animaciones son de la Web Animations API, compiladas por PLTE.compilar (puro y memorizado por id +
 *    actualizadoEn). transform, opacity y filter van por el compositor sin bloquear el hilo principal. Un bucle de
 *    requestAnimationFrame solo vigila: si una animación se separa más de un fotograma de la hora del servidor, la
 *    recoloca (currentTime).
 *  - Los sonidos se programan en el reloj de Web Audio (precisión de muestra) cuando faltan menos de 250 ms, con
 *    fundidos y panorama. Uno que llega con más de 300 ms de retraso (una salida que entra tarde) no suena.
 *  - Los cortes del mezclador NO están aquí: los lanza el servidor. En la vista previa solo se enseñan (alMezclador).
 *  - Cortar a mitad respeta `alAbortar`: saltarAlFinal (como acaba), revertir (como estaba) o congelar (en ese
 *    fotograma). Al acabar: commitStyles() si se queda puesta y cancel() siempre, para no acumular animaciones.
 *    limpiar() devuelve cada elemento a su estilo original.
 *  - Un elemento que no existe se avisa con console.warn y se salta: nunca una excepción que congele la salida.
 */
(function (g) {
  'use strict';
  const E = () => g.PLTE;
  const ANTICIPO_AUDIO = 250, SONIDO_TARDE = 300;
  const MEMO = new Map();
  /** Compilado memorizado por id + actualizadoEn (+ duración, por si el servidor la acorta en «sin animaciones»). */
  function compilado(def) {
    const k = `${def.id}|${def.actualizadoEn || 0}|${def.duracionTotal}`;
    if (!MEMO.has(k)) { if (MEMO.size > 40) MEMO.delete(MEMO.keys().next().value); MEMO.set(k, E().compilar(def)); }
    return MEMO.get(k);
  }

  /**
   * @param {{ stage: HTMLElement, buscar: (objetivo:string, selector?:string) => (Element|null), snd?: any,
   *           recursoUrl?: (id:string)=>string, ahora: () => number, alMezclador?: (e:object)=>void }} op
   */
  function crear(op) {
    let act = null;
    // 3.17 (PL-030): lo que dejó puesto una transición anterior encadenada (capas y estilos fijados). Sigue ahí mientras
    // la nueva no lo toque; un elemento que la nueva anima pasa a ser suyo (al acabar vuelve a su estilo original).
    const retenidas = [], retenidosEstilo = new Map();
    const tocados = new Map(); // elemento → estilo original (para devolverlo tal cual en limpiar)
    const reloj = () => (act && act.local ? performance.now() : op.ahora());

    function capa(p) {
      const c = p.capa || {}, el = document.createElement('div'); el.className = 'tr-capa';
      el.style.background = c.color2 ? `linear-gradient(135deg, ${c.color}, ${c.color2})` : c.color || '#000';
      const img = c.imagen && op.recursoUrl ? op.recursoUrl(c.imagen) : '';
      if (img) { el.style.backgroundImage = `url("${String(img).replace(/["\\]/g, '')}")`; el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; }
      if (c.texto) { const t = document.createElement('span'); t.textContent = c.texto; el.appendChild(t); } // textContent: nunca HTML del usuario
      op.stage.appendChild(el); return el;
    }

    /** Crea las animaciones en pausa. Lo que no se encuentra se salta con un aviso. */
    function montar(def) {
      const C = compilado(def), anims = [], capas = [], dur = Math.max(1, C.D);
      for (const { pista: p, anims: lista } of C.pistas) {
        let el = null;
        try { el = p.objetivo === 'capa' ? capa(p) : op.buscar(p.objetivo, p.selectorDOM); } catch (e) { el = null; }
        if (!el) { console.warn(`Transición «${def.nombre}»: no encuentro «${p.objetivo === 'selector' ? p.selectorDOM : p.objetivo}» en la salida; me salto esa pista`); continue; }
        if (p.objetivo === 'capa') capas.push(el); else if (retenidosEstilo.has(el)) { tocados.set(el, retenidosEstilo.get(el)); retenidosEstilo.delete(el); } else if (!tocados.has(el)) tocados.set(el, el.getAttribute('style'));
        for (const a of lista) {
          try { const an = el.animate(a.frames, { duration: dur, fill: 'both', easing: 'linear' }); an.pause(); anims.push(an); }
          catch (e) { console.warn(`Transición «${def.nombre}»: animación de ${a.prop} descartada`, e && e.message); }
        }
      }
      return { anims, capas, D: C.D, fps: C.fps };
    }
    const colocar = (e, forzar) => { const tol = 1000 / (act.fps || 50); for (const a of act.anims) { try { if (forzar || Math.abs((a.currentTime || 0) - e) > tol) a.currentTime = e; } catch (er) { /* no es crítico: si falla, se sigue sin ello */ } } };
    function pararSonidos() { if (!act) return; (act.sonidos || []).forEach(s => { try { s.parar(0.04); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } }); act.sonidos = []; }
    function restaurar() { for (const [el, st] of tocados) { try { if (st == null) el.removeAttribute('style'); else el.setAttribute('style', st); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } } tocados.clear(); }
    /** Quita la transición actual (sus animaciones, sus capas y los estilos de lo que tocó). */
    function limpiarActual() {
      if (act) { cancelAnimationFrame(act.raf); clearTimeout(act.to); pararSonidos(); (act.anims || []).forEach(a => { try { a.cancel(); } catch (e) { /* animación ya terminada */ } }); (act.capas || []).forEach(c => c.remove()); }
      act = null; restaurar();
    }
    /** Todo fuera, también lo que dejaron puesto las anteriores encadenadas. */
    function limpiarTodo() {
      limpiarActual();
      retenidas.splice(0).forEach(c => { try { c.remove(); } catch (e) { /* ya no estaba */ } });
      for (const [el, st] of retenidosEstilo) { try { if (st == null) el.removeAttribute('style'); else el.setAttribute('style', st); } catch (e) { /* elemento ya fuera de la página */ } } retenidosEstilo.clear();
    }
    /** Termina la activa. mantener = commitStyles (el estilo final queda escrito) y fuera animaciones; si no, limpieza total. */
    function soltar(mantener) {
      if (!act) return;
      if (!mantener) return limpiarActual();
      cancelAnimationFrame(act.raf); clearTimeout(act.to); pararSonidos();
      act.anims.forEach(a => { try { a.pause(); a.commitStyles(); } catch (e) { /* el sonido ya había parado */ } try { a.cancel(); } catch (e) { /* el sonido ya había parado */ } });
      act = { parado: true, anims: [], capas: act.capas, sonidos: [] }; // las capas y los estilos se quedan hasta limpiar()
    }

    function sonidos(e) {
      if (!act.sonido || !op.snd || !op.snd.programar) return;
      for (const s of act.def.eventosAudio || []) {
        if (act.sonados.has(s.id) || s.tiempoMs > e + ANTICIPO_AUDIO) continue;
        if (e - s.tiempoMs > SONIDO_TARDE) { act.sonados.add(s.id); continue; }
        const ra = op.snd.relojAudio(); if (ra == null) continue; // audio bloqueado: se reintenta en el siguiente fotograma
        const h = op.snd.programar(s.sonidoId, { cuando: ra + (s.tiempoMs - e) / 1000, volumen: s.volumen, fadeInMs: s.fadeInMs, fadeOutMs: s.fadeOutMs, pan: s.pan }, op.recursoUrl);
        if (h) { act.sonados.add(s.id); act.sonidos.push(h); } // null: el archivo aún no está; se reintenta
      }
    }
    function mezclador(e) {
      if (!op.alMezclador) return;
      for (const m of act.def.eventosMezclador || []) if (!act.mezclados.has(m.id) && m.tiempoMs <= e) { act.mezclados.add(m.id); try { op.alMezclador(m); } catch (er) { /* no es crítico: si falla, se sigue sin ello */ } }
    }
    function bucle() {
      if (!act || act.parado) return;
      const D = act.D, e = Math.min(reloj() - act.inicio, D);
      colocar(e);
      try { sonidos(e); } catch (er) { /* no es crítico: si falla, se sigue sin ello */ }
      if (act.local) mezclador(e);
      if (act.alFrame) try { act.alFrame(Math.max(0, e)); } catch (er) { /* no es crítico: si falla, se sigue sin ello */ }
      if (e >= D) { const fin = act.alFin, def = act.def; soltar(def.alAcabar === 'mantener'); if (fin) try { fin(def); } catch (er) { /* no es crítico: si falla, se sigue sin ello */ } return; }
      // En una pestaña oculta requestAnimationFrame se para: entonces se sigue con setTimeout para no perder el final
      if (document.hidden) act.to = setTimeout(bucle, 50); else act.raf = requestAnimationFrame(bucle);
    }
    /** Pone la transición quieta en el instante t (ms) y la deja así. */
    function fijarEn(def, t, local) { const m = montar(def); act = Object.assign(m, { def, inicio: 0, sonados: new Set(), mezclados: new Set(), sonidos: [], parado: true, pausado: true, local }); colocar(Math.max(0, Math.min(t, m.D)), true); }
    function precargar(def) { if (!op.snd || !op.snd.precargar || !op.recursoUrl) return; (def.eventosAudio || []).forEach(s => { if (s.sonidoId.startsWith('rec:')) { const u = op.recursoUrl(s.sonidoId.slice(4)); if (u) op.snd.precargar(u); } }); }

    return {
      /**
       * Reproduce (o continúa, o aplica el final de) una transición del estado del servidor.
       * @param {object} def  TransicionDef
       * @param {{inicio:number, estado:string, duracion:number, cancelada?:number, alAbortar?:string}} T  estado.transicion
       * @param {{animar?:boolean, sonido?:boolean}} [o]
       */
      reproducir(def, T, o = {}) {
        // 3.17 (PL-030): encadenada sobre otra (o.conservar), lo que la anterior dejó puesto por su alAbortar o su
        // alAcabar («se queda como acaba», «congelar») sigue ahí; la nueva se monta encima. Si no, todo limpio.
        if (o.conservar) { if (act) { if (!act.parado) soltar(true); retenidas.push(...((act && act.capas) || [])); act = null; } for (const [el, st] of tocados) if (!retenidosEstilo.has(el)) retenidosEstilo.set(el, st); tocados.clear(); }
        else limpiarTodo();
        if (!def || !T) return;
        const d = T.duracion != null && T.duracion < def.duracionTotal ? Object.assign({}, def, { duracionTotal: T.duracion }) : def;
        if (o.animar === false) return; // «sin animaciones»: ni imagen ni sonido
        precargar(d);
        if (T.estado === 'cancelada') { // cortada (también al entrar tarde): se respeta alAbortar
          const modo = T.alAbortar || d.alAbortar || 'saltarAlFinal';
          if (modo === 'congelar') return fijarEn(d, (T.cancelada || op.ahora()) - T.inicio, false);
          if (modo === 'saltarAlFinal' && d.alAcabar === 'mantener') { fijarEn(d, d.duracionTotal, false); return soltar(true); }
          return; // revertir, o saltar al final de una que vuelve a su sitio: todo como estaba
        }
        const transcurrido = op.ahora() - T.inicio;
        if (T.estado === 'terminada' || transcurrido >= d.duracionTotal) { if (d.alAcabar === 'mantener') { fijarEn(d, d.duracionTotal, false); soltar(true); } return; }
        const m = montar(d);
        act = Object.assign(m, { def: d, inicio: T.inicio, sonados: new Set(), mezclados: new Set(), sonidos: [], sonido: o.sonido !== false });
        (d.eventosAudio || []).forEach(s => { if (transcurrido - s.tiempoMs > SONIDO_TARDE) act.sonados.add(s.id); }); // ya pasaron
        m.anims.forEach(a => { try { a.currentTime = transcurrido; a.play(); } catch (e) { /* el navegador no deja reproducir todavía */ } }); // negativo = preroll: espera en el primer fotograma
        bucle();
      },
      /** El servidor la ha cortado a mitad: se aplica su política alAbortar al momento. */
      abortar(T) {
        if (!act || act.parado || !act.def) return limpiarTodo();
        const modo = (T && T.alAbortar) || act.def.alAbortar || 'saltarAlFinal';
        if (modo === 'congelar') { const e = Math.min(((T && T.cancelada) || reloj()) - act.inicio, act.D); cancelAnimationFrame(act.raf); clearTimeout(act.to); pararSonidos(); colocar(Math.max(0, e), true); act.anims.forEach(a => { try { a.pause(); } catch (er) { /* el sonido ya había parado */ } }); act.parado = true; return; }
        if (modo === 'saltarAlFinal' && act.def.alAcabar === 'mantener') { colocar(act.D, true); return soltar(true); }
        limpiarTodo();
      },
      /** La salida se reconstruye (construir) o la transición desaparece del estado: todo fuera y estilos originales. */
      limpiar() { limpiarTodo(); },
      cancelar() { limpiarTodo(); },
      get activa() { return !!(act && !act.parado); },
      /* ---------- vista previa del editor (reloj local, sin servidor) ---------- */
      // 3.17 (PL-034): mover el cabezal sobre la misma transición solo cambia el tiempo de las animaciones ya montadas
      // (antes se desmontaban y montaban ~100 animaciones en cada paso). Si la definición cambia, se monta de nuevo.
      verEn(def, ms) {
        if (act && act.local && act.def === def && act.anims && act.anims.length) { try { colocar(Math.max(0, Math.min(act.D, ms)), true); return; } catch (e) { /* se monta de nuevo */ } }
        limpiarTodo(); fijarEn(def, ms, true);
      },
      probar(def, desde, alFrame, alFin) {
        limpiarTodo(); precargar(def); const m = montar(def);
        act = Object.assign(m, { def, inicio: performance.now() - (desde || 0), sonados: new Set(), mezclados: new Set(), sonidos: [], sonido: true, local: true, alFrame, alFin });
        (def.eventosAudio || []).forEach(s => { if (s.tiempoMs < (desde || 0)) act.sonados.add(s.id); });
        (def.eventosMezclador || []).forEach(s => { if (s.tiempoMs < (desde || 0)) act.mezclados.add(s.id); });
        m.anims.forEach(a => { try { a.currentTime = desde || 0; a.play(); } catch (e) { /* el navegador no deja reproducir todavía */ } });
        bucle();
      },
      pausar() { if (!act || !act.def) return 0; const e = Math.max(0, Math.min(reloj() - act.inicio, act.D)); cancelAnimationFrame(act.raf); clearTimeout(act.to); pararSonidos(); act.anims.forEach(a => { try { a.pause(); a.currentTime = e; } catch (er) { /* el sonido ya había parado */ } }); act.parado = true; act.pausado = true; return e; },
      estadoAudio() { return op.snd && op.snd.estadoAudio ? op.snd.estadoAudio() : 'sin-audio'; }
    };
  }
  g.PLT = { crear, compilado };
})(window);
