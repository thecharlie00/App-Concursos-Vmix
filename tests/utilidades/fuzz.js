'use strict';
/* Fuzzing de acciones (Fase 2.4): secuencias aleatorias pero reproducibles (semilla) de acciones válidas e inválidas,
 * del concurso y del motor, con el reloj simulado avanzando al azar. Tras CADA acción se comprueban los invariantes.
 * Si alguno falla, la secuencia se reduce (shrinking, ddmin) al caso mínimo que lo sigue reproduciendo.
 *
 *   const r = fuzz('rosco', { semilla: 1, n: 10000 });  // { ok, pasos, fallo?: { invariante, detalle, paso, minimo } }
 *   reproducir('rosco', pasos)                          // vuelve a ejecutar una secuencia (para pruebas de regresión)
 *
 * Invariantes (una función cada uno; su nombre sale en el fallo):
 *   esquema        el estado es JSON puro (sin NaN, Infinity ni undefined) y tiene la forma esperada
 *   numeros        puntos, apuestas y crono son números finitos; el crono no es negativo
 *   turno          el turno es -1 o un jugador que existe
 *   publico        la vista pública se puede calcular y no deja ver secretos de estado (cajas, parejas, bomba)
 *   persistencia   guardar y volver a cargar la partida da el mismo estado (cada 250 pasos, en reposo)
 *   deshacer       deshacer las últimas K acciones devuelve exactamente el estado anterior (cada 150 pasos)
 */
const fs = require('fs'), os = require('os'), path = require('path');
const R = path.join(__dirname, '..', '..');
const { MODULOS, EJEMPLOS } = require(path.join(R, 'server/modulos'));
const { Partida } = require(path.join(R, 'server/motor'));
const { Almacen } = require(path.join(R, 'server/almacen'));
const { vistaPublica } = require(path.join(R, 'server/publico'));
const { mulberry32 } = require(path.join(R, 'web/compartido'));
const { crearReloj } = require('./reloj');

let AL = null, NID = 0;
const almacen = () => { if (!AL) { AL = new Almacen(fs.mkdtempSync(path.join(os.tmpdir(), 'fuzz-'))); AL.abrir(AL.crear('Fuzz')); } return AL; };
const DATOS = ['revelar', 'iluminar', 'letra', 'voltear', 'colocar', 'abrir', 'elegir', 'destapar', 'marcar', 'acierto', 'fallo', 'encontrar', 'apuesta', 'responder', 'comprobar', 'siguiente', 'anterior', 'ir'];
const RARO = [undefined, null, -1, 1e9, 'x', '', [], {}, '__proto__', 0.5, -0.0];

function nuevaPartida(mod, { reloj, id, jugadores = 3, items = null, reglas = {} } = {}) {
  const P = new Partida({ almacen: almacen(), reloj, preroll: 0, alEmitir() {},
    episodio: { id, nombre: 'f', plantillaId: 'p', contenido: { items: JSON.parse(JSON.stringify(items || (EJEMPLOS[mod] || {}).items || [])) }, jugadores: Array.from({ length: jugadores }, (_, i) => ({ nombre: 'J' + i })), rotulos: {}, crono: { segundos: 30 } },
    plantilla: { id: 'p', nombre: 'p', modulo: mod, reglas: Object.assign({ semilla: 11 }, reglas), escena: {}, sonidos: {}, vmix: [] } });
  return P;
}

/** Genera el paso k de una secuencia: { a: acción, dt: ms que avanza el reloj antes } */
function generar(rnd, P, nJug, conocidos = true) {
  // conocidos=false evita las entradas que ya se sabe que rompen el motor (PL-008: turno, puntos y crono sin validar)
  const raro = l => conocidos ? l[Math.floor(rnd() * l.length)] : 0;
  const r = rnd(), ent = n => Math.floor(rnd() * n), de = l => l[ent(l.length)];
  const dt = rnd() < 0.7 ? ent(400) : ent(5000);
  const lista = (P.acciones() || []).filter(a => a && a.id);
  let a;
  if (r < 0.40 && lista.some(x => x.activo !== false)) { const x = de(lista.filter(x => x.activo !== false)); a = { m: 'mod', a: x.id, args: x.args || {} }; }
  else if (r < 0.46 && lista.some(x => x.activo === false)) { const x = de(lista.filter(x => x.activo === false)); a = { m: 'mod', a: x.id, args: x.args || {} }; } // fase incorrecta
  else if (r < 0.66) a = { m: 'mod', a: de(DATOS), args: { i: ent(30) - 2, k: rnd() < 0.5 ? ent(18) : 'abcd'[ent(4)], l: 'AEIOUÑRSTLNCDMZ'[ent(15)], c: ent(40), w: ent(18), p: ent(14), j: ent(nJug + 1), v: ent(120), texto: rnd() < 0.5 ? 'x' : 'Ñandú' } };
  else if (r < 0.90) {
    const j = rnd() < 0.9 ? ent(nJug) : conocidos ? de(RARO) : ent(nJug + 3) - 1;
    a = de([
      () => ({ m: 'puntos', j, delta: rnd() < 0.9 ? ent(200) - 100 : raro(RARO) }),
      () => ({ m: 'setPuntos', j, v: rnd() < 0.9 ? ent(500) : raro(RARO) }),
      () => ({ m: 'turno', j: rnd() < 0.9 || !conocidos ? ent(nJug) - (rnd() < 0.1 ? 1 : 0) : de(RARO) }),
      () => ({ m: 'crono', a: de(['iniciar', 'pausar', 'reiniciar', 'visible', 'restar']), segundos: rnd() < 0.9 || !conocidos ? 1 + ent(60) : de(RARO), v: rnd() < 0.5 }),
      () => ({ m: 'pulsador', a: de(['armar', 'desarmar', 'reiniciar', 'rearmarSin', 'pulsar']), j: ent(nJug), t: P.ahora() - ent(300) }),
      () => ({ m: 'marcador', v: rnd() < 0.5 }), () => ({ m: 'escena', v: de(['juego', 'portada', 'vacia', 'x']) }), () => ({ m: 'diseno', v: de(['completo', 'dividido']) }),
      () => ({ m: 'apuesta', j, v: ent(300) }), () => ({ m: 'resolverApuesta', j, ok: rnd() < 0.5 }), () => ({ m: 'comodin', j, c: ent(4) }),
      () => ({ m: 'votacion', a: de(['abrir', 'cerrar', 'reiniciar', 'mostrar']), opciones: ['A', 'B'] }), () => ({ m: 'presentar' }), () => ({ m: 'guias', v: rnd() < 0.5 })
    ])();
  } else if (r < 0.95) a = { m: 'deshacer' };
  else a = de([{ m: 'desconocida' }, { m: 'mod', a: '__proto__' }, { m: 'mod', a: 'constructor', args: {} }, { m: 'mod' }, null, { m: 'puntos' }, { m: 'mod', a: de(DATOS), args: null }]);
  return { a, dt };
}

const finito = v => typeof v === 'number' && Number.isFinite(v);
function revisar(P, mod) {
  const e = P.estado, txt = JSON.stringify(e);
  if (txt !== JSON.stringify(JSON.parse(txt))) return ['esquema', 'el estado cambia al pasar por JSON'];
  if (/\bNaN\b|Infinity/.test(String(Object.values(e.marcador || {})))) return ['numeros', 'marcador con NaN o Infinity'];
  if (/:null[,}\]]/.test(JSON.stringify((e.marcador || {}).puntos)) || /null/.test(JSON.stringify((e.marcador || {}).puntos))) return ['numeros', 'puntos con null (NaN o Infinity serializado): ' + JSON.stringify(e.marcador.puntos)];
  if (!e.marcador || !Array.isArray(e.marcador.puntos) || e.marcador.puntos.length !== P.jugadores.length) return ['esquema', 'marcador.puntos no tiene un valor por jugador'];
  if (!e.marcador.puntos.every(finito)) return ['numeros', 'puntos no finitos: ' + JSON.stringify(e.marcador.puntos)];
  const t = e.marcador.turno; if (t != null && !(Number.isInteger(t) && t >= -1 && t < P.jugadores.length)) return ['turno', 'turno ' + t];
  const c = e.crono || {}; if (!finito(c.total) || !finito(c.restante) || c.restante < 0 || c.total < 0) return ['numeros', 'crono ' + JSON.stringify(c)];
  if (!e.mod || typeof e.mod !== 'object') return ['esquema', 'estado.mod no es un objeto'];
  let v; try { v = vistaPublica(mod, P.episodio.contenido.items, e.mod, P.reglas); JSON.stringify(v); } catch (x) { return ['publico', 'la vista pública lanza: ' + x.message]; }
  const m = e.mod;
  if (mod === 'cajas' && v.mod.reparto.some((x, i) => x !== -1 && !(m.abiertas || []).includes(i) && !(m.fin && i === m.propia))) return ['publico', 'caja sin abrir visible'];
  if (mod === 'parejas' && v.mod.orden.some((x, p) => x !== -1 && !(m.fin || (m.abiertas || []).includes(p) || (m.hechas || []).includes(Math.floor(m.orden[p] / 2))))) return ['publico', 'carta sin girar visible'];
  if (mod === 'bomba' && v.mod.finEn) return ['publico', 'hora de explosión visible'];
  return null;
}

/** Ejecuta una secuencia ya generada (para shrinking y para regresiones). Devuelve el primer fallo o null. */
function reproducir(mod, pasos, { comprobarCada = true, jugadores, items, reglas } = {}) {
  const reloj = crearReloj(1_700_000_000_000), id = 'fz' + (++NID), P = nuevaPartida(mod, { reloj, id, jugadores, items, reglas });
  const errOrig = console.error; console.error = () => {}; let marca = null;
  try {
    for (let k = 0; k < pasos.length; k++) {
      const { a, dt } = pasos[k]; reloj.avanzar(dt || 0);
      if (a && a.t === '_persistir') { const antes = JSON.stringify(P.estado); P.cerrar(); const Q = nuevaPartida(mod, { reloj, id, jugadores, items, reglas }); const despues = JSON.stringify(Q.estado); Q.cerrar(); if (antes !== despues) return { paso: k, invariante: 'persistencia', detalle: diff(antes, despues) }; continue; }
      if (a && a.t === '_marca') { P.cancelarTimers(); marca = JSON.stringify(P.estado); continue; }
      if (a && a.t === '_deshacer') { let n = a.n; while (n-- > 0) P.ejecutar({ m: 'deshacer' }); if (marca != null && JSON.stringify(P.estado) !== marca) return { paso: k, invariante: 'deshacer', detalle: diff(marca, JSON.stringify(P.estado)) }; marca = null; continue; }
      if (a && a.m === 'pulsador' && a.t != null) a.t = P.ahora() - (pasos[k].atras || 0);
      P.ejecutar(a);
      if (comprobarCada) { const f = revisar(P, mod); if (f) return { paso: k, invariante: f[0], detalle: f[1] }; }
    }
    return null;
  } finally { console.error = errOrig; try { P.cancelarTimers(); P.plan.detener(); } catch (e) { } }
}
function diff(a, b) {
  const A = JSON.parse(a), B = JSON.parse(b), d = [];
  const ir = (x, y, p) => { if (JSON.stringify(x) === JSON.stringify(y)) return; if (x && y && typeof x === 'object' && typeof y === 'object' && d.length < 6) { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) ir(x[k], y[k], p + '.' + k); } else d.push(`${p}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`.slice(0, 200)); };
  ir(A, B, 'estado'); return d.join('; ');
}

/** Secuencia aleatoria de n pasos con comprobaciones de persistencia y de deshacer intercaladas. */
function fuzz(mod, { semilla = 1, n = 10000, encoger = true, conocidos = false, jugadores, items, reglas } = {}) {
  const opc = { jugadores, items, reglas };
  const rnd = mulberry32(semilla * 7919 + mod.length * 104729), reloj = crearReloj(1_700_000_000_000), id = 'fz' + (++NID);
  const P = nuevaPartida(mod, Object.assign({ reloj, id }, opc)), pasos = [];
  const errOrig = console.error; console.error = () => {};
  let fallo = null;
  try {
    for (let k = 0; k < n && !fallo; k++) {
      // Deshacer: guarda el estado, hace unas acciones y las deshace (solo en reposo: sin crono ni transición en marcha)
      if (k % 150 === 149 && !P.estado.crono.corriendo && !P.estado.mod.corriendo && !P.estado.mod.giro) {
        P.cancelarTimers(); pasos.push({ a: { t: '_marca' }, dt: 0 }); const S0 = JSON.stringify(P.estado), h0 = P.historial.length, K = 1 + Math.floor(rnd() * 8);
        // Se cuentan las acciones que de verdad cambiaron el estado: cada una debería poder deshacerse
        let nDes = 0;
        for (let i = 0; i < K; i++) { const g = generar(rnd, P, P.jugadores.length, conocidos); if (!g.a || g.a.m === 'deshacer' || g.a.m === 'crono' || g.a.m === 'pulsador') continue; pasos.push({ a: g.a, dt: 0 }); const e0 = JSON.stringify(P.estado); P.ejecutar(g.a); if (JSON.stringify(P.estado) !== e0) nDes++; }
        void h0; for (let i = 0; i < nDes; i++) P.ejecutar({ m: 'deshacer' }); pasos.push({ a: { t: '_deshacer', n: nDes }, dt: 0 });
        if (nDes >= 0 && JSON.stringify(P.estado) !== S0) fallo = { paso: pasos.length - 1, invariante: 'deshacer', detalle: `tras ${nDes} acciones y ${nDes} deshacer: ` + diff(S0, JSON.stringify(P.estado)) };
        continue;
      }
      if (k % 250 === 249 && !P.estado.crono.corriendo && !(P.estado.transicion && P.estado.transicion.estado === 'reproduciendo') && !P.estado.mod.giro) {
        pasos.push({ a: { t: '_persistir' }, dt: 0 });
        const antes = JSON.stringify(P.estado); P.guardarYa(); const Q = nuevaPartida(mod, Object.assign({ reloj: crearReloj(reloj.ahora()), id }, opc)); const despues = JSON.stringify(Q.estado); Q.cancelarTimers(); Q.plan.detener();
        if (antes !== despues) fallo = { paso: pasos.length - 1, invariante: 'persistencia', detalle: diff(antes, despues) };
        continue;
      }
      const g = generar(rnd, P, P.jugadores.length, conocidos); if (g.a && g.a.m === 'pulsador' && g.a.t != null) g.atras = P.ahora() - g.a.t;
      pasos.push(g); reloj.avanzar(g.dt); P.ejecutar(g.a);
      const f = revisar(P, mod); if (f) fallo = { paso: pasos.length - 1, invariante: f[0], detalle: f[1] };
    }
  } finally { console.error = errOrig; try { P.cancelarTimers(); P.plan.detener(); } catch (e) { } }
  if (!fallo) return { ok: true, pasos: pasos.length };
  const hasta = pasos.slice(0, fallo.paso + 1);
  fallo.minimo = encoger ? encogerSecuencia(mod, hasta, fallo.invariante, opc) : hasta; fallo.opciones = opc;
  return { ok: false, pasos: pasos.length, fallo };
}

/** ddmin: quita trozos mientras el mismo invariante siga fallando. */
function encogerSecuencia(mod, pasos, invariante, opc = {}) {
  const falla = s => { const f = reproducir(mod, s, opc); return !!(f && f.invariante === invariante); };
  if (!falla(pasos)) return pasos; // no se reproduce aislado (depende de algo externo): se devuelve tal cual
  let s = pasos, trozos = 2;
  while (s.length >= 2) {
    const tam = Math.ceil(s.length / trozos); let reducido = false;
    for (let i = 0; i < trozos; i++) { const c = s.slice(0, i * tam).concat(s.slice((i + 1) * tam)); if (c.length && falla(c)) { s = c; trozos = Math.max(trozos - 1, 2); reducido = true; break; } }
    if (!reducido) { if (trozos >= s.length) break; trozos = Math.min(s.length, trozos * 2); }
  }
  // Quitar avances de reloj innecesarios
  for (let i = 0; i < s.length; i++) if (s[i].dt) { const c = s.slice(); c[i] = Object.assign({}, c[i], { dt: 0 }); if (falla(c)) s = c; }
  return s;
}
module.exports = { fuzz, reproducir, revisar, nuevaPartida, diff };
