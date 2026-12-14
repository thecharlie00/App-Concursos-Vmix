'use strict';
// Fase 2.3 · Matriz de cobertura: cada acción del inventario (tests/fixtures/inventario.json) con
//   feliz        en un estado donde el concurso la ofrece, se ejecuta sin error y cambia el estado
//   invalida     con datos basura no lanza, no rompe ningún invariante y no deja el estado a medias
//   fase         en un estado donde NO se ofrece (botón apagado o inexistente), no cambia nada
//   deshacer     deshacer justo después devuelve el estado exacto de antes
//   retomar      guardar y volver a abrir la partida (reinicio del programa) da el mismo estado
//   permiso      (por canal, no por acción: tests/integracion/seguridad.test.js, PL-001)
// Escribe la tabla resultante en tests/COBERTURA.md. Los casos que fallan son hallazgos (docs/calidad/FASE-2.md).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { revisar, nuevaPartida, diff } = require('../utilidades/fuzz');
const { crearReloj } = require('../utilidades/reloj');
const { mulberry32 } = require('../../web/compartido');
const INV = require('../fixtures/inventario.json');
const { EJEMPLOS } = require('../../server/modulos');
// Contenido doble (el ejemplo dos veces; en «Ordena», la copia es otra ronda) para que existan «anterior»/«siguiente»
const doble = mod => { const it = (EJEMPLOS[mod] || {}).items || []; const max = Math.max(0, ...it.map(x => Number(x.ronda) || 1)); return it.concat(it.map(x => mod === 'ordena' ? Object.assign({}, x, { ronda: (Number(x.ronda) || 1) + max }) : Object.assign({}, x))); };

const BASURA = [{}, null, { i: -1 }, { i: 9999 }, { i: 'x', k: {}, l: 5, c: -3 }, { k: '__proto__' }, { l: 'ññ', texto: '<b>' }];
let NID = 0;
const RAPIDO = !!process.env.PLATOLIVE_RAPIDO; // en --rapido el explorador lo intenta menos y no reescribe COBERTURA.md
// Con el crono en marcha, `restante` es solo la foto del momento: manda `finEn`. Para comparar estados se quita.
const canon = e => { const o = typeof e === 'string' ? JSON.parse(e) : JSON.parse(JSON.stringify(e)); if (o.crono && o.crono.corriendo) delete o.crono.restante; return JSON.stringify(o); };
// Hallazgos abiertos (la fila se marca `todo` hasta que se arreglen) y diferencias por diseño
const ABIERTOS = { fase: ['preguntas.revelar', 'preguntas.cincuenta', 'preguntas.mostrarOpciones', 'mapa.revelar', 'categorias.anterior', 'voz.anterior', 'voz.siguiente', 'intro.anterior', 'intro.siguiente', 'sonido.anterior', 'sonido.siguiente'].map(x => [x, 'PL-017']) };
const POR_DISENO = { 'ruleta.parar': { deshacer: 'deshacer tras parar la ruleta no vuelve a dejarla girando: limpiarTransitorios termina los giros a medias (motor.js), a propósito' } };
const abierto = clave => { for (const l of Object.values(ABIERTOS)) for (const [k, id] of l) if (k === clave) return id; return null; };
const DATOS_AZAR = ['abrir', 'elegir', 'voltear', 'colocar', 'letra', 'marcar', 'destapar', 'revelar', 'iluminar', 'empezar', 'girar'];
function conErrores(fn) { const e = [], o = console.error; console.error = (...a) => { if (/Acción descartada/.test(String(a[0]))) e.push(a.map(String).join(' ').slice(0, 300)); }; try { fn(); } finally { console.error = o; } return e; }
const ofrecida = (P, id) => (P.acciones() || []).find(a => a && a.id === id && a.activo !== false);
function argsDe(P, id) { const a = ofrecida(P, id); return a ? (a.args || {}) : null; }

/** Busca, jugando al azar con semilla, un estado en el que la acción cambia el estado. Devuelve { P, reloj, args } o null. */
function estadoFeliz(mod, accion, conDatos) {
  for (let intento = 0; intento < (RAPIDO ? 2 : 6); intento++) {
    const reloj = crearReloj(), P = nuevaPartida(mod, { reloj, id: `mx${++NID}`, items: intento % 2 ? doble(mod) : null }), rnd = mulberry32(intento * 31 + accion.length);
    let eventos = []; P.alEmitir = (e, ev) => { eventos = eventos.concat((ev || []).filter(x => x && x.tipo && x.tipo[0] !== '_')); };
    for (let k = 0; k < 400; k++) {
      const args = argsDe(P, accion);
      const candidatos = args ? [args] : (conDatos || !accion.enBotones) ? Array.from({ length: 6 }, () => ({ i: Math.floor(rnd() * 12), k: rnd() < 0.5 ? Math.floor(rnd() * 16) : 'abcd'[Math.floor(rnd() * 4)], l: 'AEIOURSTLNCDM'[Math.floor(rnd() * 13)], c: Math.floor(rnd() * 36), w: Math.floor(rnd() * 16), p: Math.floor(rnd() * 12), j: Math.floor(rnd() * 3), v: Math.floor(rnd() * 100) })) : [];
      for (const a of candidatos) {
        const antes = JSON.stringify(P.estado), hist = P.historial.length;
        eventos = []; let cambio = false; conErrores(() => { P.ejecutar({ m: 'mod', a: accion, args: a }); }); cambio = JSON.stringify(P.estado) !== antes;
        if (!cambio && eventos.length && (ofrecida(P, accion) || !accion.enBotones)) return { P, reloj, args: a, antes, items: P.episodio.contenido.items, soloEventos: eventos.map(x => x.tipo) };
        if (cambio) { // deshace la prueba para dejar el estado justo antes
          P.ejecutar({ m: 'deshacer' }); if (JSON.stringify(P.estado) !== antes) { void hist; }
          return { P, reloj, args: a, antes, items: P.episodio.contenido.items };
        }
      }
      const act = (P.acciones() || []).filter(x => x && x.id && x.activo !== false && x.id !== 'reiniciar');
      if (act.length && rnd() < 0.6) { const x = act[Math.floor(rnd() * act.length)]; conErrores(() => P.ejecutar({ m: 'mod', a: x.id, args: x.args || {} })); }
      else { const d = DATOS_AZAR[Math.floor(rnd() * DATOS_AZAR.length)]; conErrores(() => P.ejecutar({ m: 'mod', a: d, args: { i: Math.floor(rnd() * 12), k: Math.floor(rnd() * 16), c: Math.floor(rnd() * 36), j: Math.floor(rnd() * 3), l: 'AEIOURSTLN'[Math.floor(rnd() * 10)], v: Math.floor(rnd() * 100) } })); }
      reloj.avanzar(Math.floor(rnd() * 300));
    }
    P.cancelarTimers(); P.plan.detener();
  }
  return null;
}

const filas = [], fallos = [];
for (const c of INV.concursos) {
  for (const acc of c.acciones) {
    const clave = `${c.modulo}.${acc.id}`, pl = abierto(clave);
    test(clave, pl ? { todo: pl + ' abierto' } : {}, () => {
      const fila = { modulo: c.modulo, accion: acc.id, feliz: '—', invalida: '—', fase: '—', deshacer: '—', retomar: '—', nota: '' };
      filas.push(fila);
      const mal = (col, txt) => { fila[col] = '✗'; fila.nota += (fila.nota ? ' · ' : '') + `${col}: ${txt}`; fallos.push(`${c.modulo}.${acc.id} · ${col}: ${txt}`); };
      // fase incorrecta: estado inicial, si ahí no se ofrece
      { const P = nuevaPartida(c.modulo, { reloj: crearReloj(), id: `mx${++NID}` });
        if (!ofrecida(P, acc.id) && acc.enBotones) { const antes = JSON.stringify(P.estado.mod); const errs = conErrores(() => P.ejecutar({ m: 'mod', a: acc.id, args: {} })); if (errs.length) mal('fase', 'lanza: ' + errs[0]); else if (JSON.stringify(P.estado.mod) !== antes) mal('fase', 'cambia el estado sin estar ofrecida: ' + diff(JSON.stringify({ mod: JSON.parse(antes) }), JSON.stringify({ mod: P.estado.mod }))); else fila.fase = '✓'; }
        P.cancelarTimers(); P.plan.detener(); }
      const F = estadoFeliz(c.modulo, acc.id, acc.conDatos);
      // Sin un estado donde la acción haga algo, la fila queda como hueco de cobertura (·), no como fallo: lo apunta
      // COBERTURA.md y docs/calidad/FASE-2.md. No se puede decir nada de ella sin inventar.
      if (!F) { fila.feliz = '·'; fila.nota += 'hueco: el explorador no encuentra un estado donde haga algo'; return; }
      const { P, args, antes } = F; if (F.soloEventos) fila.nota += `solo eventos (${F.soloEventos.join(', ')}), sin cambio de estado`;
      // feliz
      const errs = conErrores(() => P.ejecutar({ m: 'mod', a: acc.id, args }));
      if (errs.length) mal('feliz', errs[0]); else { const f = revisar(P, c.modulo); if (f) mal('feliz', f.join(': ')); else fila.feliz = '✓'; }
      const despues = JSON.stringify(P.estado);
      // deshacer (una acción que solo emite eventos no entra en el historial: no hay nada que deshacer)
      if (!F.soloEventos) P.ejecutar({ m: 'deshacer' });
      if (F.soloEventos) fila.deshacer = '—'; else if ((POR_DISENO[clave] || {}).deshacer) { fila.deshacer = '≈'; fila.nota += 'deshacer: ' + POR_DISENO[clave].deshacer; } else if (canon(P.estado) !== canon(antes)) mal('deshacer', 'no vuelve al estado exacto: ' + diff(canon(antes), canon(P.estado))); else fila.deshacer = '✓';
      // retomar: rehace la acción, guarda y abre otra Partida con el mismo episodio
      conErrores(() => P.ejecutar({ m: 'mod', a: acc.id, args }));
      if (!P.estado.crono.corriendo && !P.estado.mod.giro && !P.estado.mod.corriendo) {
        const e1 = JSON.stringify(P.estado); P.guardarYa(); const id = P.episodio.id; P.cancelarTimers(); P.plan.detener();
        const Q = nuevaPartida(c.modulo, { reloj: crearReloj(), id, items: F.items }); if (JSON.stringify(Q.estado) !== e1) mal('retomar', 'el estado cambia al volver a abrir'); else fila.retomar = '✓'; Q.cancelarTimers(); Q.plan.detener();
      } else { fila.retomar = '⏱'; P.cancelarTimers(); P.plan.detener(); }
      void despues;
      // entrada inválida, desde el estado de antes
      const R2 = nuevaPartida(c.modulo, { reloj: crearReloj(), id: `mx${++NID}`, items: F.items }); R2.estado = JSON.parse(antes);
      let okInv = true;
      for (const b of BASURA) { const e0 = JSON.stringify(R2.estado); const er = conErrores(() => R2.ejecutar({ m: 'mod', a: acc.id, args: b })); const f = revisar(R2, c.modulo); if (er.length) { mal('invalida', `${JSON.stringify(b)} lanza: ${er[0].slice(0, 120)}`); okInv = false; break; } if (f) { mal('invalida', `${JSON.stringify(b)} → ${f.join(': ')}`); okInv = false; break; } R2.estado = JSON.parse(e0); }
      if (okInv) fila.invalida = '✓';
      R2.cancelarTimers(); R2.plan.detener();
      assert.ok(!/✗/.test(Object.values(fila).join('')), fila.nota);
    });
  }
}

test.after(() => {
  if (RAPIDO) return;
  const t = s => s.padEnd(2);
  const md = ['# Matriz de cobertura por acción', '', 'Generada por `tests/modulos/matriz.test.js`. ✓ comprobado · ✗ falla (ver nota y docs/calidad/FASE-2.md) · · el explorador al azar no llega: cubierta con un guion en tests/modulos/huecos.test.js · ⏱ con temporizador en marcha (retomar se prueba en tests/modulos/reloj.test.js y reinicio315) · ≈ diferencia por diseño (ver nota) · — no aplica (se ofrece desde el principio o no es un botón).', '', 'El permiso por papel no es por acción sino por canal: `tests/integracion/seguridad.test.js` (PL-001).', '', '| concurso | acción | feliz | inválida | fase | deshacer | retomar | nota |', '|---|---|---|---|---|---|---|---|'];
  filas.sort((a, b) => (a.modulo + a.accion).localeCompare(b.modulo + b.accion)).forEach(f => md.push(`| ${f.modulo} | \`${f.accion}\` | ${t(f.feliz)} | ${t(f.invalida)} | ${t(f.fase)} | ${t(f.deshacer)} | ${t(f.retomar)} | ${f.nota.replace(/\|/g, '\\|').slice(0, 200)} |`));
  const cuenta = col => filas.filter(f => f[col] === '✓').length;
  md.push('', `Total: ${filas.length} acciones · feliz ${cuenta('feliz')} · inválida ${cuenta('invalida')} · fase ${cuenta('fase')} · deshacer ${cuenta('deshacer')} · retomar ${cuenta('retomar')}`);
  fs.writeFileSync(path.join(__dirname, '..', 'COBERTURA.md'), md.join('\n') + '\n');
});
