/* Vista para presentadores: chuleta de solo lectura con lo que hay en pantalla y la respuesta correcta. */
(function () {
  'use strict';
  const { esc } = EC, $ = s => document.querySelector(s);
  let CTX = null, ST = null, CON = null, tCrono = null;
  const normL = ch => ch.toUpperCase().replace('Ñ', '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace('\u0001', 'Ñ');
  const listaResp = it => String((it || {}).respuestas || '').split(/\r?\n|;/).map(l => l.trim()).filter(Boolean).slice(0, 8).map(l => { const m = /^(.*?)[\s:=\-–]+(\d+)\s*$/.exec(l); return m ? { texto: m[1].trim(), puntos: Number(m[2]) } : { texto: l, puntos: 0 }; });
  const caja = (et, html, cls) => `<div class="${cls || 'caja'}"><div class="et">${et}</div>${html}</div>`;
  const ord = n => n + '.ª';

  function modulo(m, items, r, mod) {
    switch (mod) {
      case 'paneles': {
        const perm = m.perm || items.map((_, i) => i), BP = []; perm.forEach((ci, bp) => BP[ci] = bp);
        const lit = m.e.indexOf(1);
        let h = lit >= 0 ? caja('Iluminada ahora', `<div class="grande">${String.fromCharCode(65 + BP[lit])} · ${esc(items[lit].titulo || '')}</div>`) + caja('Es la', `<div class="grande">${ord(lit + 1)}${items[lit].fecha ? ' · ' + esc(items[lit].fecha) : ''}</div>`, 'resp') : '';
        h += caja('Orden correcto', '<div class="lista">' + items.map((it, i) => `<div class="${m.e[i] === 2 ? 'si' : m.e[i] === 1 ? 'act' : ''}"><b>${ord(i + 1)}</b>${esc(it.titulo || '')}${it.fecha ? ` <small>· ${esc(it.fecha)}</small>` : ''} <small>(casilla ${String.fromCharCode(65 + BP[i])})</small></div>`).join('') + '</div><div class="nota">Verde: ya revelada · amarillo: iluminada</div>');
        return h;
      }
      case 'ruleta': { const it = items[m.resultado]; return caja('Ruleta', `<div class="grande">${m.giro ? 'Girando…' : it ? 'Ha salido: ' + esc(it.texto || '') : 'Lista para girar'}</div>`); }
      case 'preguntas': {
        const q = items[m.idx] || {}, ops = ['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim());
        return caja(`Pregunta ${m.idx + 1} de ${items.length} · ${m.fase === 'oculta' ? 'aún no está en pantalla' : 'en pantalla'}`, `<div class="grande">${esc(q.pregunta || '')}</div>`) +
          caja('Correcta', `<div class="grande">${esc((q.correcta || '').toUpperCase())} · ${esc(q[q.correcta] || '')}</div>`, 'resp') +
          caja('Opciones', '<div class="lista">' + ops.map(k => `<div class="${k === q.correcta ? 'si' : m.elegida === k ? 'act' : ''} ${(m.quitadas || []).includes(k) ? 'apag' : ''}"><b>${k.toUpperCase()}</b>${esc(q[k])}${m.elegida === k ? ' ← elegida' : ''}</div>`).join('') + '</div>');
      }
      case 'letras': {
        const it = items[m.idx] || {}, en = new Set([...(it.frase || '')].map(normL));
        return caja(`Panel ${m.idx + 1} de ${items.length} · ${esc(it.categoria || '')}`, `<div class="nota">Pista: ${esc(it.pista || '—')}</div>`) + caja('Solución', `<div class="grande">${esc(it.frase || '')}</div>`, 'resp') +
          caja('Letras pedidas', '<div class="lista">' + (m.usadas.map(l => `<div class="${en.has(l) ? 'si' : 'no'}"><b>${l}</b>${en.has(l) ? 'está' : 'no está'}</div>`).join('') || '<div>Ninguna todavía</div>') + '</div>');
      }
      case 'tablero': {
        const it = items[m.abierta];
        if (!it) return caja('Tablero', `<div class="grande">En el tablero · ${m.usadas.length} de ${items.length} casillas jugadas</div>`);
        return caja(`${esc(it.categoria || '')} · ${esc((r.prefijo || '') + it.valor + (r.sufijo || ''))}`, `<div class="grande">${esc(it.pregunta || '')}</div>`) + caja('Respuesta', `<div class="grande">${esc(it.respuesta || '')}</div>`, 'resp');
      }
      case 'masomenos': {
        const a = items[m.idx - 1] || {}, b = items[m.idx] || {}, va = Number(a.valor) || 0, vb = Number(b.valor) || 0;
        return caja(`Pareja ${m.idx} de ${items.length - 1} · racha ${m.racha}`, `<div class="grande">${esc(a.texto || '')}: ${esc(String(a.valor))} ${esc(a.unidad || '')}</div><div class="grande" style="margin-top:6px">${esc(b.texto || '')}: ?</div>`) +
          caja('Respuesta', `<div class="grande">${vb === va ? 'Iguales (vale cualquiera)' : vb > va ? 'MÁS' : 'MENOS'} · ${esc(String(b.valor))} ${esc(b.unidad || '')}</div>${m.apuesta ? `<div class="nota">Ha dicho ${m.apuesta === 'mas' ? 'MÁS' : 'MENOS'}</div>` : ''}`, 'resp');
      }
      case 'revelado': { const it = items[m.idx] || {}; return caja(`Imagen ${m.idx + 1} de ${items.length} · paso ${m.paso}`, `<div class="nota">Pista: ${esc(it.pista || '—')}</div>`) + caja('Respuesta', `<div class="grande">${esc(it.respuesta || '')}</div>`, 'resp'); }
      case 'rosco': {
        const it = items[m.actual] || {}, ok = m.e.filter(x => x === 1).length, mal = m.e.filter(x => x === 2).length;
        // 3.19: con varios roscos, de quién es el turno y las letras solo de ese rosco
        const quien = m.multi ? `${esc(((CTX.episodio.jugadores || [])[m.multi.turno] || {}).nombre || 'Rosco ' + (m.multi.turno + 1))} · ` : '';
        return caja(`${quien}Vuelta ${m.vuelta} · ${ok} ${ok === 1 ? 'acierto' : 'aciertos'} · ${mal} ${mal === 1 ? 'fallo' : 'fallos'}`, m.terminado ? '<div class="grande">Rosco terminado</div>' : `<div class="grande">${it.tipo === 'contiene' ? 'Contiene la' : 'Empieza por'} ${esc((it.letra || '').toUpperCase())}: ${esc(it.definicion || '')}</div>`) +
          (m.terminado ? '' : caja('Respuesta', `<div class="grande">${esc(it.respuesta || '')}</div>`, 'resp')) +
          caja('Letras', '<div class="lista">' + items.map((x, i) => m.e[i] === -1 ? '' : `<div class="${m.e[i] === 1 ? 'si' : m.e[i] === 2 ? 'no' : i === m.actual ? 'act' : ''}"><b>${esc((x.letra || '').toUpperCase())}</b>${esc(x.respuesta || '')}</div>`).join('') + '</div>');
      }
      case 'respuestas': {
        const it = items[m.idx] || {}, L = listaResp(it);
        return caja(`Pregunta ${m.idx + 1} de ${items.length} · ${m.fallos} ✗`, `<div class="grande">${esc(it.pregunta || '')}</div>`) +
          caja('Respuestas', '<div class="lista">' + L.map((a, i) => `<div class="${m.reveladas.includes(i) ? 'si' : ''}"><b>${i + 1}</b>${esc(a.texto)} · ${a.puntos}</div>`).join('') + '</div><div class="nota">Verde: ya destapada</div>', 'resp');
      }
    }
    return '';
  }
  function pintar() {
    const v = $('#vista');
    if (!CTX || !CTX.plantilla || !ST) { v.innerHTML = '<div class="aviso">Ningún concurso en directo.<br>Cuando realización cargue uno, aparecerá aquí.</div>'; return; }
    const items = CTX.episodio.contenido.items || [], js = CTX.episodio.jugadores || [];
    let h = `<div class="cab"><h1>${esc(CTX.episodio.nombre)}</h1>${ST.ensayo ? '<span class="pill ens">ENSAYO</span>' : '<span class="pill vivo">DIRECTO</span>'}<span class="pill">${ST.escena === 'juego' ? 'Concurso en pantalla' : ST.escena === 'portada' ? 'Solo letrero' : 'Pantalla vacía'}</span>${ST.crono.visible || ST.crono.corriendo ? '<span class="crono" id="crono"></span>' : ''}</div>`;
    h += modulo(ST.mod, items, CTX.reglas, CTX.plantilla.modulo);
    if (js.length && ST.marcador.visible) h += '<div class="marc">' + js.map((j, i) => `<div class="${ST.marcador.turno === i ? 'turno' : ''}" style="border-left:8px solid ${esc(j.color || '#888')}">${esc(j.nombre)}${ST.marcador.turno === i ? ' ★' : ''}<span>${ST.marcador.puntos[i] || 0}</span></div>`).join('') + '</div>';
    v.innerHTML = h; reloj();
  }
  function reloj() {
    clearTimeout(tCrono); const el = $('#crono'); if (!el || !ST) return; const c = ST.crono;
    const rest = c.corriendo ? Math.max(0, (c.finEn - CON.ahora()) / 1000) : c.restante, s = Math.ceil(rest);
    el.textContent = s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : s + ' s'; el.classList.toggle('alerta', s <= 10 && c.corriendo);
    if (c.corriendo) tCrono = setTimeout(reloj, 200);
  }
  function conectar() {
    CON = EC.conectar({ rol: 'presentador' }, m => {
      if (m.t === 'completo') { CTX = m.ctx; ST = m.estado; pintar(); }
      else if (m.t === 'estado') { ST = m.estado; pintar(); }
    }, ok => { $('#con').textContent = ok ? '' : '● Sin conexión con el programa'; });
  }
  (async () => {
    // Pantalla siempre encendida en tablets que lo permitan
    try { if (navigator.wakeLock) await navigator.wakeLock.request('screen'); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
    const info = await fetch('/api/info').then(r => r.json()).catch(() => ({}));
    if (info.pinRequerido && !info.autorizado) {
      $('#pin').style.display = 'block';
      const ir = async () => { const r = await fetch('/api/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('#pinIn').value }) }); if (r.ok) { $('#pin').style.display = 'none'; conectar(); } else $('#pinIn').value = ''; };
      $('#pinOk').onclick = ir; $('#pinIn').onkeydown = e => { if (e.key === 'Enter') ir(); };
    } else conectar();
  })();
})();
