/* Votación del público desde el móvil: un voto por teléfono, se puede cambiar mientras esté abierta. */
(function () {
  'use strict';
  const { esc } = EC, $ = s => document.querySelector(s), T = window.T || (x => x);
  let yo = ''; try { yo = localStorage.getItem('estudio_votante') || ''; if (!yo) { yo = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('estudio_votante', yo); } } catch (e) { yo = Math.random().toString(36).slice(2); }
  let M = null, mio = {}, CON = null;
  try { mio = JSON.parse(sessionStorage.getItem('estudio_votos') || '{}'); } catch (e) { /* contenido no válido: se ignora */ }
  function pintar() {
    const v = $('#vista'); if (!M) return; $('#tit').textContent = M.proyecto || T('Votación');
    const V = M.votacion;
    if (!V || !V.opciones || !V.opciones.length) { v.innerHTML = `<div class="aviso">${T('No hay ninguna votación abierta. Deja esta página abierta: aparecerá sola.')}</div>`; return; }
    const elegida = mio[V.id];
    v.innerHTML = `<div class="pregunta">${esc(V.pregunta || T('Vota'))}</div><div class="lista">${V.opciones.map((o, i) => `<button class="opc ${elegida === i ? 'elegida' : ''}" data-o="${i}" ${V.abierta ? '' : 'disabled'}>${esc(o)}</button>`).join('')}</div>
      <div class="pie" style="margin-top:16px">${!V.abierta ? T('La votación está cerrada.') : elegida !== undefined ? T('Voto registrado. Puedes cambiarlo mientras siga abierta.') : T('Toca una opción para votar.')}</div>`;
    v.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const o = Number(b.dataset.o); CON.enviar({ t: 'votar', o, id: V.id }); mio[V.id] = o; try { sessionStorage.setItem('estudio_votos', JSON.stringify(mio)); } catch (e) { /* conexión cerrándose: se ignora */ } try { navigator.vibrate && navigator.vibrate(30); } catch (e) { /* conexión cerrándose: se ignora */ } pintar(); });
  }
  CON = EC.conectar({ rol: 'votante', v: yo }, m => {
    if (m.t === 'mini') { M = m; pintar(); }
    else if (m.t === 'voto' && !m.ok && M && M.votacion) { delete mio[m.id]; pintar(); }
  }, ok => { $('#con').textContent = ok ? '● ' + T('conectado') : '● ' + T('sin conexión'); $('#con').className = 'con' + (ok ? ' ok' : ''); });
})();
