/* Pulsador en el móvil: un botón gigante. El servidor decide quién fue primero con la hora sincronizada. */
(function () {
  'use strict';
  const { esc } = EC, $ = s => document.querySelector(s), Q = new URLSearchParams(location.search), T = window.T || (x => x);
  let J = Q.get('j') === null ? -1 : Number(Q.get('j')), K = Q.get('k') || '', CON = null, M = null, ultimo = 0;
  const snd = EC.Sonidos();
  function pintar() {
    if (!M) return;
    $('#tit').textContent = M.proyecto || T('Pulsador');
    const js = M.jugadores || [];
    if (J < 0 || J >= js.length) {
      $('#juego').style.display = 'none'; $('#elegir').style.display = 'flex';
      $('#elegir').innerHTML = js.length ? `<div class="pregunta">${T('¿Quién eres?')}</div>` + js.map((j, i) => `<button data-j="${i}"><i style="background:${esc(j.color || '#888')}"></i>${esc(j.nombre)}</button>`).join('') : `<div class="aviso">${T('Todavía no hay concursantes. Espera a que realización cargue el concurso.')}</div>`;
      document.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { J = Number(b.dataset.j); CON.enviar({ t: 'elegir', j: J }); pintar(); });
      return;
    }
    $('#elegir').style.display = 'none'; $('#juego').style.display = 'flex';
    const yo = js[J], P = M.pulsador || {}, fuera = (P.excluidos || []).includes(J), b = $('#boton');
    document.body.style.setProperty('--c', yo.color || '#ff3d63'); b.style.setProperty('--c', yo.color || '#ff3d63');
    const ahora = CON ? CON.ahora() : Date.now(), castigo = Math.max(0, (((P.bloqueo || {})[J]) || 0) - ahora), limite = P.ganador === J ? Math.max(0, (P.limite || 0) - ahora) : 0;
    const listo = P.armado && !fuera && P.ganador < 0 && castigo <= 0;
    b.classList.toggle('apagado', !listo && P.ganador !== J); b.classList.toggle('listo', listo);
    let est = T('Espera…'), pie = esc(yo.nombre);
    if (castigo > 0) est = `${T('Te has adelantado: espera')} ${Math.ceil(castigo / 1000)} s`;
    else if (fuera && P.armado) est = T('Esta vez no puedes pulsar');
    else if (listo) est = T('¡Ya puedes pulsar!');
    else if (P.ganador === J) { est = limite > 0 ? `${T('¡Responde!')} ${Math.ceil(limite / 1000)} s` : T('¡Has sido el primero!'); }
    else if (P.ganador >= 0) { const o = (P.orden || []).find(x => x.j === J); est = `${T('Ha pulsado antes')} ${esc((js[P.ganador] || {}).nombre || '')}`; if (o && o.ms) pie += ` · ${T('a')} ${(o.ms / 1000).toFixed(3)} s`; }
    if (M.desempate && M.desempate.activo) est = (M.desempate.jugadores.includes(J) ? T('¡Desempate! ') : '') + est;
    if (M.marcador && M.marcador.puntos) pie += ` · ${M.marcador.puntos[J] || 0} ${T('puntos')}`;
    $('#estado').textContent = est; $('#pie').innerHTML = pie;
  }
  function pulsar(ev) {
    if (ev) ev.preventDefault();
    const ahora = performance.now(); if (ahora - ultimo < 250) return; ultimo = ahora;
    const hora = CON.ahora(); // hora del servidor estimada en el instante del toque
    CON.enviar({ t: 'pulsar', hora });
    const b = $('#boton'); b.classList.add('pulsado'); setTimeout(() => b.classList.remove('pulsado'), 140);
    try { navigator.vibrate && navigator.vibrate(60); } catch (e) { /* el móvil no vibra */ }
  }
  let ganadorAntes = -1, bloqueoAntes = 0;
  const vibrar = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* el móvil no vibra */ } };
  setInterval(() => { const P = M && M.pulsador; if (P && ((P.bloqueo && Object.values(P.bloqueo).some(t => t > CON.ahora())) || P.limite > CON.ahora())) pintar(); }, 250);
  function conectar() {
    CON = EC.conectar(Object.assign({ rol: 'pulsador' }, J >= 0 ? { j: J } : {}, K ? { k: K } : {}), m => {
      if (m.t === 'mini') {
        const g = m.pulsador ? m.pulsador.ganador : -1, bq = ((m.pulsador || {}).bloqueo || {})[J] || 0;
        if (g === J && J >= 0 && ganadorAntes !== J) { $('#boton').classList.add('gana'); setTimeout(() => $('#boton').classList.remove('gana'), 1600); snd.tocar('synth:zumbador'); vibrar([90, 40, 180]); }
        else if (g >= 0 && g !== J && ganadorAntes !== g && J >= 0) vibrar(40);
        if (bq > bloqueoAntes && bq > CON.ahora()) { snd.tocar('synth:error'); vibrar(350); }
        ganadorAntes = g; bloqueoAntes = bq; M = m; pintar();
      }
      else if (m.t === 'aviso') { $('#estado').textContent = m.texto; $('#juego').style.display = 'flex'; if (m.nivel === 'error' && /enlace/i.test(m.texto)) CON.cerrar(); } // un enlace que no vale no se reintenta
      // 3.17 (PL-061): el mismo enlace se ha abierto en otro móvil: este se queda parado (no se reconecta solo)
      else if (m.t === 'desplazado') { CON.cerrar(); $('#estado').innerHTML = ''; $('#estado').append(document.createTextNode(T(m.texto || 'Este pulsador se ha abierto en otro móvil.') + ' ')); const b = document.createElement('button'); b.textContent = T('Usar este móvil'); b.className = 'otra-vez'; b.onclick = () => location.reload(); $('#estado').append(b); $('#juego').style.display = 'flex'; }
    }, ok => { $('#con').textContent = ok ? '● ' + T('conectado') : '● ' + T('sin conexión'); $('#con').className = 'con' + (ok ? ' ok' : ''); });
    const b = $('#boton');
    b.addEventListener('touchstart', e => { snd.desbloquear(); pulsar(e); }, { passive: false });
    b.addEventListener('mousedown', e => { snd.desbloquear(); pulsar(e); });
    addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') pulsar(e); });
  }
  (async () => {
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
    if (K) return conectar(); // enlace personal: no hace falta PIN
    const info = await fetch('/api/info').then(r => r.json()).catch(() => ({}));
    if (info.pinRequerido && !info.autorizado) {
      $('#pin').style.display = 'block';
      const ir = async () => { const r = await fetch('/api/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('#pinIn').value }) }); if (r.ok) { $('#pin').style.display = 'none'; conectar(); } else $('#pinIn').value = ''; };
      $('#pinOk').onclick = ir; $('#pinIn').onkeydown = e => { if (e.key === 'Enter') ir(); };
    } else conectar();
  })();
})();
