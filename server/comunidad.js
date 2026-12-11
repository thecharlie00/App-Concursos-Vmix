'use strict';
/*
 * Comunidad del chat (Twitch, YouTube y Kick a la vez):
 *  - Monedas del canal: se ganan por escribir, votar, acertar, suscribirse o mandar bits.
 *  - Comandos: !monedas, !top, !tienda, !participar, !apostar, !jugar y comandos propios con respuesta.
 *  - Tienda: el chat gasta monedas en cosas que pasan en el plató (cualquier atajo: sonido, comodín, crono…).
 *  - Sorteos con ruleta en pantalla, apuestas con monedas (sirven sin ser afiliado y en cualquier plataforma),
 *    «Último en pie» (supervivencia: quien falla una pregunta queda fuera) y metas con barra (bits, subs, seguidores…).
 *  - Mensajes programados en el chat.
 * Lo que sale en pantalla se manda al motor con la acción «comunidad»; las respuestas en el chat, con responder().
 */
const { normalizar } = require('./chatjuego');

const CFG_DEF = {
  prefijo: '!', moneda: 'monedas', responder: true,
  porMensaje: 1, cadaSeg: 60, porVoto: 1, porAcierto: 20, porSub: 100, porBit: 1, porSeguir: 10, inicial: 0,
  comandos: [{ cmd: 'concurso', texto: 'Escribe la respuesta en el chat: el primero que acierta se lleva los puntos. !monedas para ver las tuyas.' }],
  tienda: [{ cmd: 'aplauso', nombre: 'Aplauso del público', coste: 50, hacer: 'sfx/aplausos', espera: 20 }, { cmd: 'golpe', nombre: 'Golpe de efecto', coste: 100, hacer: 'sfx/impacto', espera: 30 }],
  programados: [],
  meta: { activa: false, tipo: 'subs', titulo: 'Meta de suscripciones', objetivo: 20, actual: 0 }
};
const ALIAS = { monedas: ['monedas', 'puntos', 'coins', 'points', 'saldo'], top: ['top', 'ranking', 'lideres'], tienda: ['tienda', 'shop', 'store'], participar: ['participar', 'sorteo', 'join', 'enter'], apostar: ['apostar', 'apuesta', 'bet'], jugar: ['jugar', 'play', 'juego'], dar: ['dar', 'darmonedas', 'give'] };
const esAlias = (c, k) => ALIAS[k].includes(c);
const azar = n => Math.floor(Math.random() * n);

function crearComunidad({ cfg, datos, guardar, responder, orden, pantalla, partida }) {
  const C = () => Object.assign({}, CFG_DEF, cfg() || {});
  const D = () => { const d = datos(); d.u = d.u || {}; return d; };
  const clave = m => (m.plataforma || 'prueba') + ':' + String(m.usuario || m.nombre || '').toLowerCase();
  function usuario(k, nombre, color) {
    const d = D(); let u = d.u[k];
    if (!u) u = d.u[k] = { n: nombre || k.split(':')[1], c: color || '', m: Number(C().inicial) || 0, t: 0, g: 0 };
    if (nombre) u.n = String(nombre).slice(0, 40); if (color) u.c = color;
    return u;
  }
  function sumar(k, nombre, n, color) { if (!n) return null; const u = usuario(k, nombre, color); u.m = Math.max(0, Math.round(u.m + n)); if (n > 0) u.g += n; guardar(); return u; }
  const top = (n = 10) => Object.entries(D().u).map(([k, u]) => ({ k, n: u.n, c: u.c, m: u.m })).sort((a, b) => b.m - a.m).slice(0, n);
  const puesto = k => top(100000).findIndex(x => x.k === k) + 1;
  const di = (texto, m) => { if (C().responder) responder(String(texto).replace(/\{usuario\}/g, m ? '@' + m.nombre : ''), m); };

  /* ---------------- estado en vivo (no se guarda: dura lo que dura el directo) ---------------- */
  const S = {
    sorteo: { abierto: false, titulo: '', coste: 0, soloSubs: false, part: new Map(), ganador: null, ganadores: [] },
    apuesta: { abierta: false, titulo: '', opciones: [], bets: new Map(), ganadora: -1 },
    superv: { fase: 'off', vivos: new Map(), caidos: 0, ronda: 0, resp: new Map(), total: 0 },
    enfriar: new Map(), // comando de tienda -> instante en que vuelve a estar disponible
    actividad: 0, ultimoProg: new Map()
  };
  function pintarSorteo(evento) {
    const s = S.sorteo, nombres = [...s.part.values()].map(x => x.n);
    pantalla('sorteo', { pre: C().prefijo, abierto: s.abierto, titulo: s.titulo, coste: s.coste, n: s.part.size, visible: s.abierto || !!s.ganador, ganador: s.ganador,
      ruleta: s.ganador ? Array.from({ length: 24 }, (_, i) => i === 23 ? s.ganador.n : nombres[azar(nombres.length)] || s.ganador.n) : [], t: Date.now() }, evento);
  }
  function pintarApuesta(evento) {
    const a = S.apuesta, tot = a.opciones.map(() => 0), n = a.opciones.map(() => 0);
    for (const b of a.bets.values()) { tot[b.o] += b.c; n[b.o]++; }
    pantalla('apuesta', { pre: C().prefijo, moneda: C().moneda, visible: a.abierta || a.ganadora >= 0 || a.bets.size > 0 && !!a.titulo, abierta: a.abierta, titulo: a.titulo, opciones: a.opciones.map((t, i) => ({ t, total: tot[i], n: n[i] })), ganadora: a.ganadora, bote: tot.reduce((x, y) => x + y, 0) }, evento);
  }
  function pintarSuperv(evento) {
    const v = S.superv, vivos = [...v.vivos.values()]; if (v.fase === 'fin' && vivos.length === 1) v.ganador = vivos[0].n;
    pantalla('superv', { pre: C().prefijo, fase: v.fase, total: v.total, vivos: vivos.length, caidos: v.caidos, ronda: v.ronda, nombres: vivos.length <= 12 ? vivos.map(x => x.n) : [], respondido: v.resp.size, ganador: v.fase === 'fin' ? (v.ganador || '') : '' }, evento);
  }
  // Muchos mensajes seguidos (inscripciones, respuestas): se repinta como mucho cada 400 ms
  const tPronto = {};
  const pronto = (k, fn) => { if (!tPronto[k]) tPronto[k] = setTimeout(() => { tPronto[k] = null; fn(); }, 400); };
  function pintarMeta(evento) { const M = C().meta || {}; pantalla('meta', { visible: !!M.activa, tipo: M.tipo, titulo: M.titulo, actual: Number(M.actual) || 0, objetivo: Math.max(1, Number(M.objetivo) || 1) }, evento); }

  /* ---------------- tienda ---------------- */
  function canjear(m, item) {
    const k = clave(m), u = usuario(k, m.nombre, m.color), coste = Math.max(0, Number(item.coste) || 0), ahora = Date.now(), libre = S.enfriar.get(item.cmd) || 0;
    if (libre > ahora) return di(`{usuario} «${item.nombre || item.cmd}» vuelve en ${Math.ceil((libre - ahora) / 1000)} s`, m);
    if (u.m < coste) return di(`{usuario} te faltan ${coste - u.m} ${C().moneda} para «${item.nombre || item.cmd}» (tienes ${u.m})`, m);
    u.m -= coste; guardar(); S.enfriar.set(item.cmd, ahora + (Number(item.espera) || 0) * 1000);
    pantalla('alerta', { tipo: 'canje', quien: m.nombre, texto: item.nombre || item.cmd, cantidad: coste });
    if (item.hacer) orden(item.hacer);
    di(`{usuario} ha canjeado «${item.nombre || item.cmd}» (−${coste}). Te quedan ${u.m}.`, m);
  }

  /* ---------------- sorteo ---------------- */
  function sorteo(a, b = {}) {
    const s = S.sorteo;
    if (a === 'abrir') { Object.assign(s, { abierto: true, titulo: String(b.titulo || 'Sorteo').slice(0, 80), coste: Math.max(0, Number(b.coste) || 0), soloSubs: !!b.soloSubs, part: new Map(), ganador: null, ganadores: [] }); di(`¡Sorteo abierto${s.titulo !== 'Sorteo' ? ': ' + s.titulo : ''}! Escribe ${C().prefijo}participar${s.coste ? ` (cuesta ${s.coste} ${C().moneda})` : ''}${s.soloSubs ? ' · solo suscriptores' : ''}`); pintarSorteo('sorteoAbierto'); }
    else if (a === 'cerrar') { s.abierto = false; pintarSorteo('sorteoCerrado'); }
    else if (a === 'sacar') {
      const cand = [...s.part.entries()].filter(([k]) => !s.ganadores.includes(k)); if (!cand.length) throw new Error('No hay participantes (o ya han ganado todos)');
      const [k, x] = cand[azar(cand.length)]; s.abierto = false; s.ganador = { n: x.n, c: x.c, k }; s.ganadores.push(k);
      pintarSorteo('sorteoGanador'); setTimeout(() => di(`🎉 ¡${x.n} gana el sorteo${s.titulo !== 'Sorteo' ? ' «' + s.titulo + '»' : ''}!`), 6500);
    }
    else if (a === 'ocultar') { s.ganador = null; s.abierto = false; s.part = new Map(); pintarSorteo('sorteoFin'); }
    return infoSorteo();
  }
  const infoSorteo = () => ({ abierto: S.sorteo.abierto, titulo: S.sorteo.titulo, coste: S.sorteo.coste, soloSubs: S.sorteo.soloSubs, n: S.sorteo.part.size, ganador: S.sorteo.ganador, participantes: [...S.sorteo.part.values()].slice(-30).map(x => x.n) });

  /* ---------------- apuestas con monedas ---------------- */
  function apuesta(a, b = {}) {
    const A = S.apuesta;
    if (a === 'abrir') {
      if (A.abierta || A.bets.size && A.ganadora < 0) throw new Error('Ya hay una apuesta en marcha: resuélvela o cancélala');
      const ops = (Array.isArray(b.opciones) ? b.opciones : ['Sí', 'No']).map(x => String(x).trim()).filter(Boolean).slice(0, 4); if (ops.length < 2) throw new Error('Hacen falta dos opciones');
      Object.assign(A, { abierta: true, titulo: String(b.titulo || '¿Lo acertará?').slice(0, 80), opciones: ops, bets: new Map(), ganadora: -1 });
      di(`💰 Apuestas abiertas: ${A.titulo} ${ops.map((o, i) => `${i + 1}=${o}`).join(' · ')}. Escribe ${C().prefijo}apostar <cantidad> <opción> (ej. ${C().prefijo}apostar 50 1)`); pintarApuesta('apuestaAbierta');
    } else if (a === 'cerrar') { A.abierta = false; di('Apuestas cerradas. ¡Suerte!'); pintarApuesta('apuestaCerrada'); }
    else if (a === 'resolver') {
      const g = Number(b.i); if (!(g >= 0 && g < A.opciones.length)) throw new Error('Opción no válida');
      let bote = 0, ganado = 0; for (const x of A.bets.values()) { bote += x.c; if (x.o === g) ganado += x.c; }
      // reparto: cada ganador recupera lo suyo y se lleva su parte del bote perdedor (proporcional a lo apostado)
      const pierde = bote - ganado; let mejor = null;
      for (const [k, x] of A.bets) if (x.o === g) { const premio = x.c + (ganado ? Math.floor(pierde * x.c / ganado) : 0); sumar(k, x.n, premio); if (!mejor || premio > mejor.p) mejor = { n: x.n, p: premio }; }
      if (!ganado && bote) for (const [k, x] of A.bets) sumar(k, x.n, x.c); // nadie acertó: se devuelve todo
      A.abierta = false; A.ganadora = g;
      di(`Gana «${A.opciones[g]}». ${ganado ? `Se reparten ${bote} ${C().moneda}${mejor ? `; ${mejor.n} se lleva ${mejor.p}` : ''}.` : 'Nadie la eligió: se devuelve lo apostado.'}`);
      pintarApuesta('apuestaResuelta');
    } else if (a === 'cancelar') { for (const [k, x] of A.bets) sumar(k, x.n, x.c); Object.assign(A, { abierta: false, titulo: '', opciones: [], bets: new Map(), ganadora: -1 }); di('Apuesta cancelada: se devuelve todo.'); pintarApuesta('apuestaFin'); }
    else if (a === 'ocultar') { Object.assign(A, { abierta: false, titulo: '', opciones: [], bets: new Map(), ganadora: -1 }); pintarApuesta('apuestaFin'); }
    return infoApuesta();
  }
  const infoApuesta = () => { const A = S.apuesta, t = A.opciones.map(() => 0); for (const x of A.bets.values()) t[x.o] += x.c; return { abierta: A.abierta, titulo: A.titulo, opciones: A.opciones, totales: t, n: A.bets.size, ganadora: A.ganadora, enMarcha: A.abierta || (A.bets.size > 0 && A.ganadora < 0) }; };
  function apostar(m, args) {
    const A = S.apuesta; if (!A.abierta) return di('{usuario} ahora no hay ninguna apuesta abierta', m);
    const k = clave(m), u = usuario(k, m.nombre, m.color);
    let cant = String(args[0] || '').toLowerCase(), op = args.slice(1).join(' ');
    if (!/^\d+$|^todo$|^all$/.test(cant) && /^\d+$|^todo$|^all$/.test(String(args[args.length - 1] || ''))) { cant = String(args[args.length - 1]).toLowerCase(); op = args.slice(0, -1).join(' '); }
    const previo = A.bets.get(k); const disponible = u.m + (previo ? previo.c : 0);
    const c = cant === 'todo' || cant === 'all' ? disponible : Math.floor(Number(cant));
    let o = /^\d+$/.test(op.trim()) ? Number(op) - 1 : A.opciones.findIndex(x => normalizar(x) === normalizar(op) || normalizar(x).startsWith(normalizar(op)) && normalizar(op).length >= 2);
    if (!(o >= 0 && o < A.opciones.length)) return di(`{usuario} elige una opción: ${A.opciones.map((x, i) => `${i + 1}=${x}`).join(' · ')}`, m);
    if (!(c > 0)) return di(`{usuario} escribe cuánto: ${C().prefijo}apostar 50 ${o + 1}`, m);
    if (c > disponible) return di(`{usuario} solo tienes ${disponible} ${C().moneda}`, m);
    if (previo) u.m += previo.c; // cambiar la apuesta: se devuelve la anterior
    u.m -= c; A.bets.set(k, { n: m.nombre, o, c }); guardar();
    pronto('ap', () => pintarApuesta('apuestaNueva'));
  }

  /* ---------------- «Último en pie» (supervivencia con las preguntas de opciones) ---------------- */
  function superv(a) {
    const v = S.superv;
    if (a === 'inscripcion') { Object.assign(v, { fase: 'inscripcion', vivos: new Map(), caidos: 0, ronda: 0, resp: new Map(), total: 0, ganador: '' }); di(`🏆 «Último en pie»: escribe ${C().prefijo}jugar para entrar. Con cada pregunta, responde A, B, C o D en el chat. Si fallas o no contestas, quedas fuera.`); pintarSuperv('supervInscripcion'); }
    else if (a === 'empezar') { if (!v.vivos.size) throw new Error('Aún no se ha apuntado nadie'); v.fase = 'jugando'; v.total = v.vivos.size; v.resp = new Map(); di(`¡Empieza «Último en pie» con ${v.total} jugadores!`); pintarSuperv('supervEmpieza'); }
    else if (a === 'terminar' || a === 'ocultar') { v.fase = a === 'ocultar' ? 'off' : 'fin'; pintarSuperv(a === 'ocultar' ? 'supervFin' : 'supervGanan'); }
    return infoSuperv();
  }
  const infoSuperv = () => ({ fase: S.superv.fase, total: S.superv.total, vivos: S.superv.vivos.size, ronda: S.superv.ronda, respondido: S.superv.resp.size, nombres: [...S.superv.vivos.values()].slice(0, 30).map(x => x.n) });
  // La pregunta se ha resuelto: fuera quien no acertó (si fallan todos, siguen todos)
  function correcta(letra) {
    const v = S.superv; if (v.fase !== 'jugando') return; letra = String(letra || '').toLowerCase();
    const siguen = [...v.vivos.keys()].filter(k => v.resp.get(k) === letra);
    v.ronda++;
    if (!siguen.length) { v.caidos = 0; di('¡Nadie ha acertado! Seguís todos.'); }
    else { v.caidos = v.vivos.size - siguen.length; for (const k of [...v.vivos.keys()]) if (!siguen.includes(k)) v.vivos.delete(k); }
    v.resp = new Map();
    if (v.vivos.size === 1) { const g = [...v.vivos.entries()][0]; v.fase = 'fin'; sumar(g[0], g[1].n, Number(C().porAcierto) * 5 || 100); di(`👑 ¡${g[1].n} es el último en pie!`); pintarSuperv('supervGanan'); return; }
    if (v.caidos) di(`Caen ${v.caidos}. Quedan ${v.vivos.size}.`);
    pintarSuperv(v.caidos ? 'supervCaen' : 'supervSiguen');
  }
  function nuevaPregunta() { if (S.superv.fase === 'jugando') { S.superv.resp = new Map(); pintarSuperv(); } }

  /* ---------------- meta ---------------- */
  function meta(tipo, n) {
    const c = cfg(); const M = c.meta = Object.assign({}, CFG_DEF.meta, c.meta); if (!M.activa || M.tipo !== tipo || !n) return;
    const antes = Number(M.actual) || 0; M.actual = antes + n; guardar(true);
    pintarMeta(antes < M.objetivo && M.actual >= M.objetivo ? 'metaLograda' : 'metaSube');
    if (antes < M.objetivo && M.actual >= M.objetivo) di(`🎯 ¡Meta conseguida: ${M.titulo}!`);
  }

  /* ---------------- mensajes del chat ---------------- */
  function mensaje(m) {
    if (!m || m.plataforma === 'sistema') return false;
    const c = C(), k = clave(m), ahora = Date.now(); S.actividad++;
    // monedas por participar (una vez por minuto, para que no compense hacer spam)
    const u = usuario(k, m.nombre, m.color);
    if (c.porMensaje && ahora - u.t >= (Number(c.cadaSeg) || 60) * 1000) { u.t = ahora; sumar(k, m.nombre, Number(c.porMensaje)); }
    const t = String(m.texto || '').trim(), v = S.superv;
    // respuestas de «Último en pie»
    if (v.fase === 'jugando' && v.vivos.has(k)) { const P = partida(); const r = /^\s*([a-d])\s*[.!]?\s*$/i.exec(t); if (r && P && P.plantilla.modulo === 'preguntas' && ['pregunta', 'opciones', 'elegida'].includes(P.estado.mod.fase)) { const nuevo = !v.resp.has(k); v.resp.set(k, r[1].toLowerCase()); if (nuevo) pronto('sv', () => pintarSuperv()); } }
    if (!t.startsWith(c.prefijo || '!')) return false;
    const [cmd0, ...args] = t.slice((c.prefijo || '!').length).trim().split(/\s+/), cmd = normalizar(cmd0).replace(/\s/g, '');
    if (!cmd) return false;
    if (esAlias(cmd, 'monedas')) { di(`{usuario} tienes ${u.m} ${c.moneda} (puesto ${puesto(k)})`, m); return true; }
    if (esAlias(cmd, 'top')) { di('🏆 ' + top(5).map((x, i) => `${i + 1}. ${x.n} (${x.m})`).join(' · '), m); return true; }
    if (esAlias(cmd, 'tienda')) { di((c.tienda || []).length ? '🛒 ' + c.tienda.map(x => `${c.prefijo}${x.cmd} ${x.nombre ? '«' + x.nombre + '» ' : ''}(${x.coste})`).join(' · ') : 'La tienda está vacía', m); return true; }
    if (esAlias(cmd, 'participar')) {
      const s = S.sorteo; if (!s.abierto) { di('{usuario} ahora no hay ningún sorteo abierto', m); return true; }
      if (s.soloSubs && !m.sub && !m.mod) { di('{usuario} este sorteo es solo para suscriptores', m); return true; }
      if (s.part.has(k)) return true;
      if (s.coste) { if (u.m < s.coste) { di(`{usuario} te faltan ${s.coste - u.m} ${c.moneda} para entrar`, m); return true; } u.m -= s.coste; guardar(); }
      s.part.set(k, { n: m.nombre, c: m.color }); pronto('so', () => pintarSorteo()); return true;
    }
    if (esAlias(cmd, 'apostar')) { apostar(m, args); return true; }
    if (esAlias(cmd, 'jugar')) { if (v.fase === 'inscripcion' && !v.vivos.has(k)) { v.vivos.set(k, { n: m.nombre, c: m.color }); pronto('sv', () => pintarSuperv()); } return true; }
    if (esAlias(cmd, 'dar') && m.mod) { const quien = String(args[0] || '').replace(/^@/, '').toLowerCase(), n = Math.round(Number(args[1]) || 0); const kk = Object.keys(D().u).find(x => x.split(':')[1] === quien || normalizar(D().u[x].n) === normalizar(quien)); if (kk && n) { sumar(kk, null, n); di(`${D().u[kk].n} ${n > 0 ? 'recibe' : 'pierde'} ${Math.abs(n)} ${c.moneda}`, m); } return true; }
    const item = (c.tienda || []).find(x => normalizar(x.cmd).replace(/\s/g, '') === cmd); if (item) { canjear(m, item); return true; }
    const propio = (c.comandos || []).find(x => normalizar(x.cmd).replace(/\s/g, '') === cmd); if (propio) { di(String(propio.texto || '').replace(/\{monedas\}/g, u.m), m); return true; }
    return false;
  }
  // Ganancias por otras vías
  const acierto = m => sumar(clave(m), m.nombre, Number(C().porAcierto) || 0, m.color);
  const voto = m => { const c = C(); if (c.porVoto) { const k = clave(m), u = usuario(k, m.nombre, m.color); if (!u.v || Date.now() - u.v > 20000) { u.v = Date.now(); sumar(k, m.nombre, Number(c.porVoto)); } } };
  function eventoTwitch(e) {
    const c = C(), k = e.login ? 'twitch:' + e.login : null;
    if (e.tipo === 'sub') { if (k) sumar(k, e.quien, Number(c.porSub) || 0); meta('subs', 1); }
    if (e.tipo === 'regalo') { if (k) sumar(k, e.quien, (Number(c.porSub) || 0) * (e.cantidad || 1)); meta('subs', e.cantidad || 1); }
    if (e.tipo === 'bits') { if (k) sumar(k, e.quien, Math.round((Number(c.porBit) || 0) * (e.cantidad || 0))); meta('bits', e.cantidad || 0); }
    if (e.tipo === 'seguidor') { if (k) sumar(k, e.quien, Number(c.porSeguir) || 0); meta('seguidores', 1); }
    if (e.tipo === 'raid') meta('raids', 1);
  }
  // Mensajes programados: cada uno a su ritmo, y solo si el chat se ha movido desde el anterior (como los bots de siempre)
  let actividadVista = 0;
  const tProg = setInterval(() => {
    const ps = (C().programados || []).filter(p => p.texto && Number(p.minutos) > 0); if (!ps.length) return; const ahora = Date.now();
    for (const [i, p] of ps.entries()) { const ult = S.ultimoProg.get(i) || ahora; if (!S.ultimoProg.has(i)) { S.ultimoProg.set(i, ahora); continue; } if (ahora - ult >= p.minutos * 60000 && S.actividad > actividadVista) { S.ultimoProg.set(i, ahora); actividadVista = S.actividad; responder(p.texto); } }
  }, 15000); if (tProg.unref) tProg.unref();

  // Al cambiar de episodio el estado de pantalla empieza de cero: se vuelve a pintar lo que siga en marcha
  function repintar() {
    pintarMeta();
    if (S.sorteo.abierto || S.sorteo.ganador) pintarSorteo();
    if (S.apuesta.titulo) pintarApuesta();
    if (S.superv.fase !== 'off') pintarSuperv();
  }
  function info() { return { sorteo: infoSorteo(), apuesta: infoApuesta(), superv: infoSuperv(), top: top(20), total: Object.keys(D().u).length, meta: Object.assign({}, CFG_DEF.meta, C().meta) }; }
  function reiniciar() { D().u = {}; guardar(); }
  const csv = () => [['Puesto', 'Nombre', 'Plataforma', C().moneda, 'Ganadas en total']].concat(Object.entries(D().u).map(([k, u]) => [u.n, k.split(':')[0], u.m, u.g]).sort((a, b) => b[2] - a[2]).map((f, i) => [i + 1, ...f]));
  return { decir: di, repintar, mensaje, acierto, voto, eventoTwitch, sorteo, apuesta, superv, correcta, nuevaPregunta, meta, pintarMeta, info, reiniciar, csv, sumar, top, CFG_DEF };
}
module.exports = { crearComunidad, CFG_DEF };
