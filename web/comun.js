/* Utilidades comunes de la app y de las salidas: conexión WebSocket con reconexión y motor de sonido. */
(function (g) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Conexión que se reconecta sola y pide el estado completo al volver
  function conectar(params, alMensaje, alEstado) {
    let ws = null, espera = 500, cerrado = false, offset = 0, mejorRtt = Infinity, tPing = null;
    // Hora del servidor estimada como NTP: se queda con la medida de menor ida y vuelta (la más precisa)
    const ping = () => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', c: Date.now() })); };
    const url = () => (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?' + new URLSearchParams(params).toString();
    function abrir() {
      ws = new WebSocket(url());
      ws.onopen = () => { espera = 500; alEstado && alEstado(true); for (let k = 0; k < 4; k++) setTimeout(ping, k * 250); clearInterval(tPing); tPing = setInterval(ping, 5000); };
      ws.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m && m.t === 'idioma') { if (m.idioma !== (window.IDIOMA || 'es')) location.reload(); return; }
        if (m.t === 'pong' && m.c) { const t1 = Date.now(), rtt = t1 - m.c; if (rtt <= mejorRtt * 1.5 || rtt < 40) { mejorRtt = Math.min(mejorRtt, rtt); offset = m.ahora - (m.c + rtt / 2); } return; }
        if (m.ahora && mejorRtt === Infinity) offset = m.ahora - Date.now(); alMensaje(m); };
      ws.onclose = () => { clearInterval(tPing); alEstado && alEstado(false); if (!cerrado) setTimeout(abrir, espera); espera = Math.min(espera * 1.6, 4000); };
      ws.onerror = () => { try { ws.close(); } catch (e) { /* ya estaba cerrada */ } };
    }
    abrir();
    return {
      enviar(o) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; },
      ahora() { return Date.now() + offset; },
      cerrar() { cerrado = true; clearInterval(tPing); try { ws.close(); } catch (e) { /* ya estaba cerrada */ } },
      rtt() { return mejorRtt; },
      abierto() { return ws && ws.readyState === 1; }
    };
  }

  // ---------------- Sonido: sintetizado (sin archivos) o recursos de audio importados ----------------
  const LISTA_SYNTH = { encendido: 'Neón que se enciende', apagado: 'Apagado', impacto: 'Golpe + platillo + campana', fanfarria: 'Fanfarria', whoosh: 'Barrido (whoosh)', tic: 'Tic', ding: 'Ding', error: 'Error / fallo', brillo: 'Brillo', redoble: 'Redoble (en bucle)', entrada: 'Entrada del tablero', puntos: 'Puntos', bocina: 'Bocina de fin de tiempo', zumbador: 'Pulsador (zumbido)', campanilla: 'Campanilla', aplausos: 'Aplausos', subida: 'Subida de tensión' };
  // Músicas originales generadas en el momento (sin archivos ni derechos de autor)
  const LISTA_MUSICA = { tension: 'Tensión (pregunta difícil)', alegre: 'Alegre (entrada y celebraciones)', reloj: 'Contrarreloj', espera: 'Espera tranquila (fondo)', sintonia: 'Sintonía corta (no se repite)' };
  function Sonidos() {
    let AC = null, MASTER = null, NOISE = null, DEST = null, vol = 0.8, mudo = false;
    const buffers = {}, cargando = {};
    function ac() {
      if (mudo) return null;
      try {
        if (!AC) {
          AC = new (window.AudioContext || window.webkitAudioContext)();
          const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
          MASTER = AC.createGain(); MASTER.connect(comp).connect(AC.destination);
          const len = AC.sampleRate * 2; NOISE = AC.createBuffer(1, len, AC.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        }
        MASTER.gain.value = vol * 1.1; if (AC.state === 'suspended') AC.resume();
      } catch (e) { return null; }
      return AC;
    }
    const now = () => AC ? AC.currentTime : 0;
    const env = (g, t, v, att, dur) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(v, .0002), t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
    function osc(f, t, dur, v, type, f2, att) { if (!ac()) return; const o = AC.createOscillator(), gn = AC.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * .9); env(gn, t, v, att || .006, dur); o.connect(gn).connect(DEST || MASTER); o.start(t); o.stop(t + dur + .05); }
    function brass(f, t, dur, v) { if (!ac()) return; const gn = AC.createGain(), lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(3200, t + .08); lp.frequency.linearRampToValueAtTime(1800, t + dur); env(gn, t, v, .03, dur); lp.connect(gn).connect(DEST || MASTER); [0, 7, -6].forEach(dt => { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + dur + .05); }); }
    function noise(t, dur, v, type, f, q, f2, att) { if (!ac()) return; const s = AC.createBufferSource(), bq = AC.createBiquadFilter(), gn = AC.createGain(); s.buffer = NOISE; s.loop = true; bq.type = type; bq.frequency.setValueAtTime(f, t); bq.Q.value = q || 1; if (f2) bq.frequency.exponentialRampToValueAtTime(f2, t + dur); env(gn, t, v, att || .004, dur); s.connect(bq).connect(gn).connect(DEST || MASTER); s.start(t, Math.random()); s.stop(t + dur + .05); }
    const synth = {
      tic(t, o) { const k = (o && o.k) || 0; noise(t, .035, .22, 'bandpass', 2600 + k * 40, 6); osc(1700 + k * 30, t, .04, .04, 'square'); },
      encendido(t) { osc(120, t, .45, .07, 'sawtooth'); [0, .05, .13].forEach(d => noise(t + d, .04, .2, 'bandpass', 3200, 3)); osc(660, t + .05, .3, .1, 'sine', 1320); },
      apagado(t) { osc(700, t, .32, .09, 'triangle', 110); noise(t, .05, .12, 'bandpass', 2500, 3); },
      whoosh(t, o) { const dur = (o && o.dur) || .6, up = !(o && o.baja); noise(t, dur, .32, 'bandpass', up ? 350 : 3200, 1.3, up ? 3800 : 300, dur * .45); },
      impacto(t, o) { const k = (o && o.k) || 0; osc(100, t, .55, .55, 'sine', 42); noise(t, 1.5, .2, 'highpass', 5500, .7); noise(t, .12, .3, 'lowpass', 900, 1); const m = Math.pow(2, Math.min(k, 9) * 2 / 12); [1046.5, 1318.5, 1568].forEach((f, j) => { osc(f * m, t + j * .012, 1.8, .11, 'sine'); osc(f * m * 2.01, t, .7, .025, 'sine'); }); },
      ding(t, o) { const k = (o && o.k) || 0, m = Math.pow(2, Math.min(k, 12) / 12); osc(1567.98 * m, t, 1.6, .3); osc(3135.96 * m, t, .8, .06); osc(2349.3 * m, t, 1.1, .09); },
      error(t) { brass(146.8, t, .45, .1); brass(138.6, t + .02, .5, .08); osc(110, t, .5, .2, 'square', 90); },
      brillo(t) { [2093, 2637, 3136, 4186].forEach((f, k) => osc(f, t + k * .06, .9, .035)); },
      fanfarria(t) { [392, 523.25, 659.25, 783.99].forEach((f, k) => brass(f, t + k * .13, .26, .09)); [523.25, 659.25, 783.99, 1046.5].forEach(f => brass(f, t + .58, 1.9, .07)); osc(65.4, t + .58, 1.2, .3, 'sine', 60); noise(t + .58, 2, .16, 'highpass', 6000, .7); },
      entrada(t) { synth.encendido(t + .1); synth.whoosh(t, { dur: .9 }); for (let k = 0; k < 10; k++) synth.tic(t + .25 + k * .06, { k }); osc(85, t + 1, .8, .6, 'sine', 38); noise(t + 1, 1.8, .24, 'highpass', 4800, .7); [523.25, 659.25, 783.99].forEach(f => brass(f, t + 1, .9, .07)); synth.brillo(t + 1.6); },
      puntos(t) { [880, 1108.7, 1318.5].forEach((f, k) => osc(f, t + k * .05, .25, .08, 'triangle')); },
      bocina(t) { brass(220, t, 1.1, .16); brass(277.2, t, 1.1, .12); brass(329.6, t, 1.1, .1); },
      zumbador(t) { osc(196, t, .55, .16, 'square'); osc(201, t, .55, .1, 'sawtooth'); osc(392, t, .5, .04, 'square'); noise(t, .06, .2, 'bandpass', 1800, 2); },
      aplausos(t) { for (let k = 0; k < 140; k++) { const d = Math.random() * 3.2, v = .05 + .1 * Math.sin(Math.PI * Math.min(1, d / 3.2)); noise(t + d, .03 + Math.random() * .03, v, 'bandpass', 900 + Math.random() * 2600, 1.4); } },
      subida(t) { noise(t, 2.6, .2, 'bandpass', 200, 2, 4200, 2.2); osc(110, t, 2.6, .08, 'sawtooth', 440, 2.2); osc(165, t, 2.6, .05, 'sawtooth', 660, 2.2); },
      campanilla(t) { [1318.5, 1760].forEach((f, k) => { osc(f, t + k * .11, 1.2, .2); osc(f * 2.01, t + k * .11, .5, .04); }); }
    };
    let roll = null;
    function redoble() {
      if (roll || !ac()) return () => {};
      const t = now(), s = AC.createBufferSource(), bq = AC.createBiquadFilter(), am = AC.createGain(), out = AC.createGain(), lfo = AC.createOscillator(), depth = AC.createGain();
      s.buffer = NOISE; s.loop = true; bq.type = 'bandpass'; bq.frequency.value = 2300; bq.Q.value = .8; am.gain.value = .5; lfo.type = 'square'; lfo.frequency.value = 19; depth.gain.value = .5; lfo.connect(depth).connect(am.gain);
      out.gain.setValueAtTime(.0001, t); out.gain.exponentialRampToValueAtTime(.05, t + .15); out.gain.exponentialRampToValueAtTime(.2, t + 4.5);
      s.connect(bq).connect(am).connect(out).connect(MASTER); s.start(t); lfo.start(t);
      const r = { s, lfo, out }; roll = r;
      return (f = .08) => { if (roll !== r) return; roll = null; const t2 = now(); try { out.gain.cancelScheduledValues(t2); out.gain.setValueAtTime(out.gain.value, t2); out.gain.exponentialRampToValueAtTime(.0001, t2 + f + .01); s.stop(t2 + f + .05); lfo.stop(t2 + f + .05); } catch (e) { /* el sonido ya había parado */ } };
    }
    /* ---------- Música: secuenciador sencillo con patrones originales ---------- */
    const nota = n => 440 * Math.pow(2, (n - 69) / 12);  // número MIDI -> Hz
    const PISTAS = {
      tension: { bpm: 100, pasos: 32, toca(p, t, d) { // La menor: pulso grave, punteos y platillos
        if (p % 2 === 0) osc(nota(p % 16 < 12 ? 33 : 31), t, d * 1.6, .22, 'sawtooth', null, .005);
        if (p % 4 === 2) noise(t, .05, .06, 'highpass', 7000, .8);
        const mel = [69, null, 72, null, 76, null, 74, 72, null, 69, null, 67, 69, null, null, null, 69, null, 72, null, 77, 76, 74, null, 72, null, 71, null, 69, null, null, null];
        if (mel[p] != null) { osc(nota(mel[p]), t, d * 1.8, .05, 'triangle'); osc(nota(mel[p] + 12), t, d, .012, 'sine'); }
        if (p % 8 === 0) osc(nota(45), t, d * 8, .03, 'sine', null, .3);
      } },
      alegre: { bpm: 124, pasos: 32, toca(p, t, d) { // Do mayor: I–V–vi–IV con bajo saltarín
        const acordes = [[60, 64, 67], [59, 62, 67], [57, 60, 64], [57, 60, 65]], A = acordes[Math.floor(p / 8) % 4], raiz = [48, 43, 45, 41][Math.floor(p / 8) % 4];
        if (p % 4 === 0) osc(nota(raiz), t, d * 1.5, .22, 'triangle'); if (p % 4 === 2) osc(nota(raiz + 12), t, d, .12, 'triangle');
        if (p % 4 === 2) A.forEach(n => osc(nota(n), t, d * .9, .045, 'square'));
        if (p % 2 === 1) noise(t, .03, .05, 'highpass', 8000, .7); if (p % 8 === 4) noise(t, .12, .12, 'bandpass', 1800, .9);
        const mel = [72, null, 76, 79, null, 76, 74, null, 74, null, 79, null, 76, null, 74, 72, 72, null, 76, null, 72, null, 69, null, 69, 72, null, 77, 76, null, 74, null];
        if (mel[p] != null) osc(nota(mel[p]), t, d * 1.2, .05, 'sine');
      } },
      reloj: { bpm: 120, pasos: 16, toca(p, t, d) { // Tic-tac con latido y nota que sube
        if (p % 2 === 0) { noise(t, .025, .16, 'bandpass', p % 4 ? 2600 : 3400, 7); }
        if (p === 0 || p === 1 || p === 8 || p === 9) osc(p % 8 ? 52 : 60, t, .25, .35, 'sine', 40);
        if (p % 4 === 0) osc(nota(57 + (p / 4)), t, d * 3.5, .03, 'sawtooth', null, .05);
      } },
      espera: { bpm: 84, pasos: 32, toca(p, t, d) { // Acordes suaves de séptima
        const acordes = [[62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71], [57, 60, 64, 67]], i = Math.floor(p / 8) % 4;
        if (p % 8 === 0) acordes[i].forEach(n => { osc(nota(n), t, d * 8.5, .03, 'sine', null, .25); osc(nota(n) * 1.003, t, d * 8.5, .02, 'triangle', null, .3); });
        if (p % 8 === 0) osc(nota([38, 43, 36, 45][i]), t, d * 7, .12, 'sine', null, .05);
        if (p % 2 === 1) noise(t, .02, .025, 'highpass', 9000, .7);
        if (p % 8 === 5) osc(nota(acordes[i][3] + 12), t, d * 2, .02, 'sine');
      } },
      sintonia: { bpm: 132, pasos: 32, unaVez: true, toca(p, t, d) { // Fanfarria corta
        const mel = [67, null, 72, null, 76, null, 79, null, null, null, 76, 79, 84, null, null, null, 81, null, 79, null, 76, null, 77, 79, 84, null, null, null, null, null, null, null];
        if (mel[p] != null) { brass(nota(mel[p]), t, d * (p >= 24 ? 6 : 1.6), .08); brass(nota(mel[p] - 12), t, d * 1.2, .04); }
        if (p % 4 === 0 && p < 28) { osc(nota(36 + [0, 0, 5, 7][Math.floor(p / 8) % 4]), t, d * 3, .25, 'sine'); noise(t, .1, .1, 'lowpass', 600, 1); }
        if (p === 24) { noise(t, 2.2, .14, 'highpass', 6000, .7); osc(65.4, t, 1.6, .3, 'sine', 55); }
      } }
    };
    let musica = null;
    function empezarMusica(nombre, volumen, resolverUrl) {
      pararMusica(.6);
      if (!nombre || mudo || !ac()) return;
      const bus = AC.createGain(); bus.gain.setValueAtTime(.0001, now()); bus.gain.exponentialRampToValueAtTime(Math.max(.0002, volumen), now() + .8); bus.connect(MASTER);
      const M = { bus, vol: volumen, nombre, t: null, stop: null };
      if (nombre.startsWith('rec:')) { const url = resolverUrl && resolverUrl(nombre.slice(4)); if (url) cargar(url).then(b => { if (musica !== M || !b) return; const s = AC.createBufferSource(); s.buffer = b; s.loop = true; s.connect(bus); s.start(); M.stop = () => { try { s.stop(now() + 1.2); } catch (e) { /* el sonido ya había parado */ } }; }); }
      else {
        const P = PISTAS[nombre.replace(/^synth:/, '')]; if (!P) return;
        const d = 60 / P.bpm / 4; let paso = 0, prox = now() + .1;
        M.t = setInterval(() => { if (musica !== M) return; while (prox < now() + .2) { const prev = DEST; DEST = bus; try { P.toca(paso % P.pasos, prox, d); } finally { DEST = prev; } prox += d; paso++; if (P.unaVez && paso >= P.pasos) { clearInterval(M.t); setTimeout(() => { if (musica === M) musica = null; }, 4000); break; } } }, 40);
      }
      musica = M;
    }
    function pararMusica(f = 1) { const M = musica; if (!M) return; musica = null; clearInterval(M.t); try { const t = now(); M.bus.gain.cancelScheduledValues(t); M.bus.gain.setValueAtTime(Math.max(.0002, M.bus.gain.value), t); M.bus.gain.exponentialRampToValueAtTime(.0001, t + f); setTimeout(() => { try { M.bus.disconnect(); } catch (e) { /* el sonido ya había parado */ } }, f * 1000 + 300); } catch (e) { /* el sonido ya había parado */ } if (M.stop) M.stop(); }
    async function cargar(url) {
      if (buffers[url]) return buffers[url]; if (cargando[url]) return cargando[url];
      if (!ac()) return null;
      cargando[url] = fetch(url).then(r => r.arrayBuffer()).then(b => new Promise((ok, ko) => AC.decodeAudioData(b, ok, ko))).then(buf => (buffers[url] = buf)).catch(() => null);
      return cargando[url];
    }
    function reproducirBuffer(buf, loop, volumen) {
      if (!buf || !ac()) return () => {};
      const s = AC.createBufferSource(), gn = AC.createGain(); s.buffer = buf; s.loop = !!loop; gn.gain.value = volumen == null ? 1 : volumen; s.connect(gn).connect(MASTER); s.start();
      return (f = .15) => { try { const t = now(); gn.gain.setValueAtTime(gn.gain.value, t); gn.gain.exponentialRampToValueAtTime(.0001, t + f); s.stop(t + f + .02); } catch (e) { /* el sonido ya había parado */ } };
    }
    return {
      LISTA_SYNTH,
      volumen(v) { vol = Math.max(0, Math.min(1, Number(v))); if (MASTER) MASTER.gain.value = vol * 1.1; },
      mudo(v) { mudo = !!v; if (mudo) pararMusica(.2); },
      // Música de fondo: una sola a la vez, con fundido. nombre: 'synth:<pista>' | 'rec:<id>' | '' (parar)
      musica(nombre, volumen, resolverUrl) { const v = Math.max(.0002, Math.min(1, volumen == null ? .5 : Number(volumen))); if (musica && musica.nombre === nombre) { try { musica.bus.gain.setTargetAtTime(v, now(), .2); musica.vol = v; } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } return; } if (!nombre) pararMusica(1.2); else empezarMusica(nombre, v, resolverUrl); },
      sonandoMusica() { return musica ? musica.nombre : ''; },
      desbloquear() { ac(); },
      /** 3.15: estado del audio del navegador ('running', 'suspended' = bloqueado hasta que alguien haga clic…) */
      estadoAudio() { return mudo ? 'mudo' : AC ? AC.state : 'sin-iniciar'; },
      /** Hora del reloj de audio (s). Para programar un sonido a una hora del servidor: ahora + (tServidor − ahoraServidor) / 1000. */
      relojAudio() { return ac() ? AC.currentTime : null; },
      /** ¿Está ya descargado y decodificado? (para no programar un sonido que llegaría tarde) */
      listo(url) { return !!buffers[url]; },
      /**
       * Programa un sonido a una hora exacta del reloj de audio, con fundidos y panorama (Web Audio: GainNode con
       * rampas lineales y StereoPannerNode). Los sintetizados pasan por el mismo bus redirigiendo DEST un instante.
       * op: { cuando (s), volumen 0–1, fadeInMs, fadeOutMs (solo sonidos de la biblioteca: se sabe cuánto duran), pan −1..1 }
       * Devuelve { parar(fundidoSeg) } o null si no se pudo (audio bloqueado o el archivo aún no está).
       */
      programar(nombre, op, resolverUrl) {
        if (!nombre || nombre === 'ninguno' || mudo || !ac()) return null;
        op = op || {}; const t = Math.max(now(), Number(op.cuando) || now()), v = Math.max(0.0001, Math.min(1, op.volumen == null ? 1 : Number(op.volumen)));
        let buf = null;
        if (nombre.startsWith('rec:')) { const url = resolverUrl ? resolverUrl(nombre.slice(4)) : null; if (!url) return null; buf = buffers[url]; if (!buf) { cargar(url); return null; } }
        else if (!nombre.startsWith('synth:') || !synth[nombre.slice(6)]) return null;
        const bus = AC.createGain(), pn = AC.createStereoPanner ? AC.createStereoPanner() : null;
        const fi = Math.max(0, Number(op.fadeInMs) || 0) / 1000, fo = Math.max(0, Number(op.fadeOutMs) || 0) / 1000;
        if (fi > 0) { bus.gain.setValueAtTime(0.0001, t); bus.gain.linearRampToValueAtTime(v, t + fi); } else bus.gain.setValueAtTime(v, t);
        if (pn) { pn.pan.setValueAtTime(Math.max(-1, Math.min(1, Number(op.pan) || 0)), t); bus.connect(pn).connect(DEST || MASTER); } else bus.connect(DEST || MASTER);
        let fuente = null;
        if (buf) {
          fuente = AC.createBufferSource(); fuente.buffer = buf; fuente.connect(bus); fuente.start(t);
          if (fo > 0) { const fin = t + buf.duration; bus.gain.setValueAtTime(v, Math.max(t + fi, fin - fo)); bus.gain.linearRampToValueAtTime(0.0001, fin); }
        } else { const antes = DEST; DEST = bus; try { synth[nombre.slice(6)](t, {}); } finally { DEST = antes; } }
        return { parar(f = 0.05) { try { const n = now(); bus.gain.cancelScheduledValues(n); bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), n); bus.gain.linearRampToValueAtTime(0.0001, n + f); if (fuente) fuente.stop(n + f + 0.02); setTimeout(() => { try { bus.disconnect(); } catch (e) { /* el sonido ya había parado */ } }, (f + 4) * 1000); } catch (e) { /* el sonido ya había parado */ } } };
      },
      precargar(url) { cargar(url); },
      // nombre: 'synth:x' | 'rec:<url>' | 'ninguno'
      tocar(nombre, opts, resolverUrl) {
        if (!nombre || nombre === 'ninguno' || mudo) return;
        const t = (opts && opts.retardo) ? now() + opts.retardo : now();
        if (nombre.startsWith('synth:')) { const f = synth[nombre.slice(6)]; if (f && ac()) { if (nombre === 'synth:redoble') { const st = redoble(); setTimeout(() => st(.3), 3000); } else f(t, opts); } return; }
        if (nombre.startsWith('rec:')) { const url = resolverUrl ? resolverUrl(nombre.slice(4)) : null; if (url) cargar(url).then(b => reproducirBuffer(b, false, opts && opts.volumen)); }
      },
      bucle(nombre, resolverUrl) {
        if (!nombre || nombre === 'ninguno' || mudo) return () => {};
        if (nombre === 'synth:redoble') return redoble();
        if (nombre.startsWith('synth:')) { const f = synth[nombre.slice(6)]; if (f && ac()) f(now()); return () => {}; }
        if (nombre.startsWith('rec:')) { let stop = null, parado = false; const url = resolverUrl && resolverUrl(nombre.slice(4)); if (url) cargar(url).then(b => { if (!parado) stop = reproducirBuffer(b, true); }); return f => { parado = true; stop && stop(f); }; }
        return () => {};
      }
    };
  }
  g.EC = { esc, conectar, Sonidos, LISTA_SYNTH, LISTA_MUSICA };
})(window);
