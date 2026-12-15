/* PlatóLive — pantalla del recinto: la pantalla grande para el público que está en el plató o en la sala.
   Distinta de la de emisión: letra enorme, QR para votar siempre a mano, clasificación y quién ha pulsado. */
(function () {
  'use strict';
  const { esc } = EC, TX = t => (window.T ? window.T(t) : t);
  const stage = document.getElementById('stage'), W = 1920, H = 1080;
  const fit = () => { const k = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = `translate(${(innerWidth - W * k) / 2}px,${(innerHeight - H * k) / 2}px) scale(${k})`; };
  addEventListener('resize', fit); fit();
  let CTX = null, ST = null, modo = '', raf = null, chat = [], tPulsa = null;

  function colores() { const c = (CTX && CTX.tema && CTX.tema.colores) || {}; ['neon', 'oro', 'placa', 'texto', 'acierto', 'fallo'].forEach(k => { if (c[k]) stage.style.setProperty('--' + k, c[k]); }); }
  const url = () => ((CTX && CTX.enlaces) || {}).votar || '';
  const qr = (titulo) => `<div class="qr"><img src="/api/qr?texto=${encodeURIComponent(url())}"><b>${esc(titulo)}</b><span>${esc(url().replace(/^https?:\/\//, ''))}</span></div>`;

  function pintar() {
    if (!CTX) return;
    colores();
    if (CTX.licencia && !CTX.licencia.pro) { modo = 'pro'; stage.innerHTML = `<div class="pro"><div>${esc(TX('La pantalla del recinto es una función de PlatóLive Pro'))}<small>${esc(TX('Actívala en «Salidas y vMix → Licencia».'))}</small></div></div>`; return; }
    const e = ST, V = e && e.votacion, js = (CTX.episodio && CTX.episodio.jugadores) || [];
    const nuevo = !e ? 'espera' : V && V.visible && V.opciones.length >= 2 ? 'vot' : (e.clasificacion && e.clasificacion.visible) || (e.marcador.visible && js.length) ? 'rank' : 'espera';
    const sig = nuevo + '|' + (nuevo === 'vot' ? V.id + V.abierta : '') + '|' + js.length + '|' + (CTX.episodio || {}).nombre;
    if (sig !== modo) {
      modo = sig;
      stage.innerHTML = `<div class="cab"><h1><small>${esc((CTX.proyecto || {}).nombre || 'PlatóLive')}</small>${esc((CTX.episodio || {}).nombre || '')}</h1><div class="crono" id="cr"></div></div><div class="cuerpo" id="cu"></div><div class="chat" id="ch"></div><div class="pulsa" id="pu"></div><div id="con">${esc(TX('Sin conexión con el programa'))}</div>`;
      const cu = stage.querySelector('#cu');
      if (nuevo === 'vot') cu.innerHTML = `<div class="vot"><div class="p">${esc(V.pregunta || TX('Vota'))}</div>${V.opciones.map((o, i) => `<div class="op" data-i="${i}"><div class="t"><span>${esc(o)}</span><b></b></div><div class="bar"><i></i></div></div>`).join('')}</div>${V.abierta && url() ? qr(TX('Vota desde el móvil')) : ''}`;
      else if (nuevo === 'rank') cu.innerHTML = '<div class="rank" id="rk"></div>';
      else cu.innerHTML = `<div class="espera"><h2>${esc(TX('¡Prepárate para jugar!'))}</h2><p>${esc(TX('Escanea el código para votar cuando se abra la votación'))}</p></div>${url() ? qr(TX('Vota desde el móvil')) : ''}`;
      pintarChat();
    }
    if (!e) return;
    if (nuevo === 'vot') { const tot = Math.max(1, V.total), mx = Math.max(...V.votos); stage.querySelectorAll('.op').forEach(o => { const i = +o.dataset.i, n = V.votos[i] || 0, pc = Math.round(100 * n / tot); o.querySelector('b').textContent = V.total ? pc + '%' : ''; o.querySelector('i').style.width = (V.total ? pc : 0) + '%'; o.classList.toggle('max', !V.abierta && V.total > 0 && n === mx); }); }
    if (nuevo === 'rank') {
      const rk = stage.querySelector('#rk'), pts = e.marcador.puntos, filas = js.map((j, i) => ({ i, j, p: Number(pts[i]) || 0 })).sort((a, b) => b.p - a.p), alto = Math.min(130, Math.floor(720 / Math.max(1, filas.length)));
      rk.style.height = filas.length * alto + 'px';
      filas.forEach((f, pos) => {
        let el = rk.querySelector(`[data-i="${f.i}"]`);
        if (!el) { el = document.createElement('div'); el.className = 'fila'; el.dataset.i = f.i; el.style.setProperty('--c', f.j.color || '#ff3d63'); el.innerHTML = `<div class="po"></div><div class="n">${esc(f.j.nombre || '')}</div><div class="v"></div>`; rk.appendChild(el); }
        el.style.height = (alto - 16) + 'px'; el.style.top = pos * alto + 'px'; el.classList.toggle('l', pos === 0 && f.p > 0);
        el.querySelector('.po').textContent = pos + 1; el.querySelector('.v').textContent = Math.round(f.p * 100) / 100;
      });
    }
    crono();
  }
  function crono() {
    cancelAnimationFrame(raf); const el = stage.querySelector('#cr'); if (!el || !ST) return; const c = ST.crono;
    if (!c.visible && !c.corriendo) { el.textContent = ''; return; }
    const paso = () => { const r = c.corriendo ? Math.max(0, (c.finEn - CON.ahora()) / 1000) : c.restante, s = Math.ceil(r); el.textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : s; el.classList.toggle('alerta', c.corriendo && r <= 10 && r > 0); if (c.corriendo && r > 0) raf = requestAnimationFrame(paso); };
    paso();
  }
  function pintarChat() { const ch = stage.querySelector('#ch'); if (!ch) return; if (!modo.startsWith('espera')) { ch.innerHTML = ''; return; } /* el chat solo en la espera: no tapa QR ni clasificación */ ch.innerHTML = chat.slice(-4).map(m => `<div><b>${esc(m.nombre)}</b>${esc(m.texto)}</div>`).join(''); }
  function pulsa(j) {
    const jg = ((CTX.episodio || {}).jugadores || [])[j], el = stage.querySelector('#pu'); if (!jg || !el) return;
    el.style.setProperty('--c', jg.color || '#f5b82e'); el.innerHTML = `<small>${esc(TX('Pulsa'))}</small><b>${esc(jg.nombre)}</b>`;
    el.classList.add('on'); clearTimeout(tPulsa); tPulsa = setTimeout(() => el.classList.remove('on'), 2600);
  }

  let VERSION_PAGINA = null;
  const CON = EC.conectar({ rol: 'salida', salida: 'recinto' }, m => {
    if (m.t === 'completo') { const v = m.ctx && m.ctx.version; if (v && VERSION_PAGINA && v !== VERSION_PAGINA) return location.reload(); if (v) VERSION_PAGINA = v; CTX = m.ctx; ST = m.estado; modo = ''; pintar(); } // 3.17 (PL-063): tras actualizar, se recarga sola
    else if (m.t === 'estado') { ST = m.estado; pintar(); (m.eventos || []).forEach(e => { if (e.tipo === 'pulsado') pulsa(e.j); }); }
    else if (m.t === 'chat') { if (CTX && CTX.chat && CTX.chat.pantalla === false) return; chat.push(m.m); if (chat.length > 20) chat.shift(); pintarChat(); }
  }, ok => { const c = stage.querySelector('#con'); if (c) c.style.display = ok ? 'none' : 'block'; });
})();
