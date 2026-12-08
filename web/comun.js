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
      ws.onerror = () => { try { ws.close(); } catch (e) {} };
    }
    abrir();
    return {
      enviar(o) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; },
      ahora() { return Date.now() + offset; },
      cerrar() { cerrado = true; clearInterval(tPing); try { ws.close(); } catch (e) {} },
      rtt() { return mejorRtt; },
      abierto() { return ws && ws.readyState === 1; }
    };
  }

  // ---------------- Sonido: sintetizado (sin archivos) o recursos de audio importados ----------------
  const LISTA_SYNTH = { encendido: 'Neón que se enciende', apagado: 'Apagado', impacto: 'Golpe + platillo + campana', fanfarria: 'Fanfarria', whoosh: 'Barrido (whoosh)', tic: 'Tic', ding: 'Ding', error: 'Error / fallo', brillo: 'Brillo', redoble: 'Redoble (en bucle)', entrada: 'Entrada del tablero', puntos: 'Puntos', bocina: 'Bocina de fin de tiempo', zumbador: 'Pulsador (zumbido)', campanilla: 'Campanilla' };
  function Sonidos() {
    let AC = null, MASTER = null, NOISE = null, vol = 0.8, mudo = false;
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
    function osc(f, t, dur, v, type, f2, att) { if (!ac()) return; const o = AC.createOscillator(), gn = AC.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * .9); env(gn, t, v, att || .006, dur); o.connect(gn).connect(MASTER); o.start(t); o.stop(t + dur + .05); }
    function brass(f, t, dur, v) { if (!ac()) return; const gn = AC.createGain(), lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(3200, t + .08); lp.frequency.linearRampToValueAtTime(1800, t + dur); env(gn, t, v, .03, dur); lp.connect(gn).connect(MASTER); [0, 7, -6].forEach(dt => { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + dur + .05); }); }
    function noise(t, dur, v, type, f, q, f2, att) { if (!ac()) return; const s = AC.createBufferSource(), bq = AC.createBiquadFilter(), gn = AC.createGain(); s.buffer = NOISE; s.loop = true; bq.type = type; bq.frequency.setValueAtTime(f, t); bq.Q.value = q || 1; if (f2) bq.frequency.exponentialRampToValueAtTime(f2, t + dur); env(gn, t, v, att || .004, dur); s.connect(bq).connect(gn).connect(MASTER); s.start(t, Math.random()); s.stop(t + dur + .05); }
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
      return (f = .08) => { if (roll !== r) return; roll = null; const t2 = now(); try { out.gain.cancelScheduledValues(t2); out.gain.setValueAtTime(out.gain.value, t2); out.gain.exponentialRampToValueAtTime(.0001, t2 + f + .01); s.stop(t2 + f + .05); lfo.stop(t2 + f + .05); } catch (e) {} };
    }
    async function cargar(url) {
      if (buffers[url]) return buffers[url]; if (cargando[url]) return cargando[url];
      if (!ac()) return null;
      cargando[url] = fetch(url).then(r => r.arrayBuffer()).then(b => new Promise((ok, ko) => AC.decodeAudioData(b, ok, ko))).then(buf => (buffers[url] = buf)).catch(() => null);
      return cargando[url];
    }
    function reproducirBuffer(buf, loop, volumen) {
      if (!buf || !ac()) return () => {};
      const s = AC.createBufferSource(), gn = AC.createGain(); s.buffer = buf; s.loop = !!loop; gn.gain.value = volumen == null ? 1 : volumen; s.connect(gn).connect(MASTER); s.start();
      return (f = .15) => { try { const t = now(); gn.gain.setValueAtTime(gn.gain.value, t); gn.gain.exponentialRampToValueAtTime(.0001, t + f); s.stop(t + f + .02); } catch (e) {} };
    }
    return {
      LISTA_SYNTH,
      volumen(v) { vol = Math.max(0, Math.min(1, Number(v))); if (MASTER) MASTER.gain.value = vol * 1.1; },
      mudo(v) { mudo = !!v; },
      desbloquear() { ac(); },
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
  g.EC = { esc, conectar, Sonidos, LISTA_SYNTH };
})(window);
