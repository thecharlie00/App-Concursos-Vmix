// 3.14: transiciones con línea de tiempo — esquema, motor (lanzar, fin, cancelar, interrumpir, cortes del mezclador), entrada automática
const assert = require('assert');
const TRE = require('../../web/transicion-esquema'), { Partida } = require('../../server/motor'), { EJEMPLOS } = require('../../server/modulos');
const espera = ms => new Promise(r => setTimeout(r, ms));

// --- Esquema: normaliza en vez de rechazar ---
const raro = TRE.normalizar({ id: 'x y<', nombre: 'A'.repeat(200), duracionTotal: 999999, pistas: [{ id: 'p1', tipo: 'visual', objetivo: 'nada', selectorDOM: '<b>' }, { id: 'p2', tipo: 'visual', objetivo: 'selector', selectorDOM: '.marcador{x}' }],
  keyframes: [{ pistaId: 'p1', tiempoMs: -5, propiedad: 'opacidad', valor: 7, easing: 'cubic-bezier(2,0,1,1)' }, { pistaId: 'p1', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }, { pistaId: 'zz', tiempoMs: 0, propiedad: 'x', valor: 1 }, { pistaId: 'p2', tiempoMs: 10, propiedad: 'hack', valor: 1 }, { pistaId: 'p2', tiempoMs: 10, propiedad: 'x', valor: 'abc', easing: 'steps(3)' }],
  eventosMezclador: [{ tiempoMs: 100, plataforma: 'obs', funcion: 'borrarTodo' }, { tiempoMs: 50, funcion: 'Cut;rm', input: '{camara}' }], eventosAudio: [{ tiempoMs: 0, sonidoId: 'javascript:1' }, { tiempoMs: 5, sonidoId: 'synth:ding', volumen: 3 }] });
assert.ok(/^[\w-]+$/.test(raro.id) && raro.id !== 'x y<', 'id seguro');
assert.strictEqual(raro.nombre.length, 60); assert.strictEqual(raro.duracionTotal, 30000);
assert.strictEqual(raro.pistas[0].objetivo, 'mundo'); assert.strictEqual(raro.pistas[1].selectorDOM, '', 'un selector con llaves no se acepta');
assert.deepStrictEqual(raro.keyframes.map(k => [k.pistaId, k.tiempoMs, k.propiedad, k.valor, k.easing]), [['p1', 0, 'opacidad', 1, 'linear'], ['p2', 20, 'x', 0, 'steps(3)']], 'fuera de rango, duplicados, pistas y propiedades que no existen');
assert.deepStrictEqual(raro.eventosMezclador.map(e => [e.tiempoMs, e.plataforma, e.funcion]), [[60, 'vmix', 'Cutrm'], [100, 'obs', 'escena']]);
assert.deepStrictEqual(raro.eventosAudio.map(e => [e.sonidoId, e.volumen]), [['synth:ding', 1]]);
assert.strictEqual(TRE.easingOk('cubic-bezier(.34, 1.56, .64, 1)'), 'cubic-bezier(0.34,1.56,0.64,1)');
assert.strictEqual(TRE.normalizar(null), null);
const PL = TRE.plantillas(); assert.ok(PL.length >= 5 && PL.every(t => t && t.keyframes.length && TRE.normalizar(t).keyframes.length === t.keyframes.length), 'plantillas de partida válidas');
assert.ok(TRE.revisar(TRE.normalizar({ pistas: [{ id: 'a', objetivo: 'zona' }] })).some(a => /no tiene fotogramas/.test(a)));

// --- Motor ---
const def = TRE.normalizar({ id: 'tr1', nombre: 'Barrido', duracionTotal: 200, pistas: [{ id: 'p', objetivo: 'capa' }], keyframes: [{ pistaId: 'p', tiempoMs: 0, propiedad: 'recorte', valor: 0 }, { pistaId: 'p', tiempoMs: 200, propiedad: 'recorte', valor: 100 }],
  eventosMezclador: [{ tiempoMs: 0, plataforma: 'vmix', funcion: 'Cut', input: '{camara}' }, { tiempoMs: 120, plataforma: 'obs', funcion: 'escena', input: 'Plano general' }] });
const larga = TRE.normalizar({ id: 'tr2', nombre: 'Larga', duracionTotal: 5000, pistas: [{ id: 'p', objetivo: 'mundo' }], keyframes: [{ pistaId: 'p', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }], eventosMezclador: [{ tiempoMs: 3000, funcion: 'Fade' }] });
const terca = Object.assign({}, larga, { id: 'tr3', interrumpible: false });
const TRS = [def, larga, terca];
const crear = (escena = {}) => { const ev = []; const P = new Partida({ plantilla: { id: 'pl', modulo: 'preguntas', reglas: {}, escena }, episodio: { id: 'e', contenido: EJEMPLOS.preguntas, jugadores: [{ nombre: 'A' }, { nombre: 'B' }] },
  almacen: { leerJSON: () => null, escribirJSON() { }, rutaPartida: () => '/tmp/no' }, alEmitir() { }, alEventos: e => ev.push(...e), transiciones: () => TRS, preroll: 0 }); return { P, ev }; };

(async () => {
  let { P, ev } = crear();
  assert.strictEqual(P.estado.transicion, null); assert.strictEqual(P.estado.sinAnimar, false);
  P.ejecutar({ m: 'transicion', a: 'lanzar', id: 'no-existe' }); assert.strictEqual(P.estado.transicion, null, 'una transición que no existe no hace nada');
  const t0 = Date.now(); P.ejecutar({ m: 'transicion', a: 'lanzar', id: 'tr1' });
  const T = P.estado.transicion; assert.strictEqual(T.estado, 'reproduciendo'); assert.strictEqual(T.duracion, 200); assert.ok(Math.abs(T.inicio - t0) < 20, 'hora absoluta del servidor');
  assert.ok(ev.some(e => e.tipo === 'transicionInicio' && e.id === 'tr1'));
  await espera(60); assert.deepStrictEqual(ev.filter(e => e.tipo === 'transicionMezclador').map(e => e.funcion), ['Cut'], 'el corte de 0 ms sale enseguida');
  await espera(240);
  assert.deepStrictEqual(ev.filter(e => e.tipo === 'transicionMezclador').map(e => [e.plataforma, e.funcion, e.input]), [['vmix', 'Cut', '{camara}'], ['obs', 'escena', 'Plano general']], 'cortes en su momento y en orden');
  assert.strictEqual(P.estado.transicion.estado, 'terminada'); assert.ok(ev.some(e => e.tipo === 'transicionFin'));

  // Cancelar a mano: no salen los cortes pendientes
  ev.length = 0; P.ejecutar({ m: 'transicion', a: 'lanzar', id: 'tr2' }); P.ejecutar({ m: 'transicion', a: 'cancelar' });
  assert.strictEqual(P.estado.transicion.estado, 'cancelada'); assert.ok(ev.some(e => e.tipo === 'transicionCancelada'));
  assert.strictEqual(P.plan.pendientes('transicion'), 0, 'sin temporizadores pendientes');

  // Interrupción: «Siguiente» a mitad de la entrada la cancela; las acciones internas no
  P.ejecutar({ m: 'transicion', a: 'lanzar', id: 'tr2' }); const n = P.estado.transicion.n;
  P.ejecutar({ m: 'puntos', j: 0, delta: 5 }); assert.strictEqual(P.estado.transicion.estado, 'reproduciendo', 'sumar puntos no interrumpe');
  P.ejecutar({ m: 'mod', a: 'siguiente' }); assert.strictEqual(P.estado.transicion.estado, 'cancelada', 'siguiente interrumpe'); assert.strictEqual(P.estado.transicion.n, n);
  P.ejecutar({ m: 'transicion', a: 'lanzar', id: 'tr3' }); P.ejecutar({ m: 'escena', v: 'portada' }); assert.strictEqual(P.estado.transicion.estado, 'reproduciendo', 'una transición no interrumpible sigue');
  // Lanzar otra encima cancela la anterior
  ev.length = 0; P.ejecutar({ m: 'transicion', a: 'lanzar', id: 'tr1' }); assert.deepStrictEqual(ev.filter(e => /^transicion/.test(e.tipo)).map(e => e.tipo), ['transicionCancelada', 'transicionInicio']);
  // Un temporizador viejo (de una transición anterior) no toca la nueva
  P.ejecutar({ m: 'transicion', a: 'fin', n: 1 }, { interna: true }); assert.strictEqual(P.estado.transicion.estado, 'reproduciendo');
  // Deshacer o recuperar a mitad: se da por terminada, no se repite
  P.ejecutar({ m: 'puntos', j: 1, delta: 1 }); P.ejecutar({ m: 'deshacer' }); assert.strictEqual(P.estado.transicion.estado, 'terminada');
  // Reiniciar conserva «sin animaciones»
  P.ejecutar({ m: 'animar', v: false }); assert.strictEqual(P.estado.sinAnimar, true); P.ejecutar({ m: 'reiniciar' }); assert.strictEqual(P.estado.sinAnimar, true);
  // Sin animaciones: dura 0 y los cortes salen ya
  ev.length = 0; P.ejecutar({ m: 'transicion', a: 'lanzar', id: 'tr2' }); assert.strictEqual(P.estado.transicion.duracion, 0);
  await espera(40); assert.ok(ev.some(e => e.tipo === 'transicionMezclador' && e.funcion === 'Fade') && P.estado.transicion.estado === 'terminada');
  P.cerrar();

  // Entrada automática al cargar (la de la plantilla), no si la partida se recupera
  ({ P, ev } = crear({ transicionEntrada: 'tr1' })); P.lanzarEntrada(); assert.strictEqual(P.estado.transicion.id, 'tr1'); assert.strictEqual(P.estado.transicion.origen, 'entrada');
  assert.strictEqual(P.historial.length, 0, 'la entrada automática no se puede deshacer'); P.cerrar();
  ({ P, ev } = crear({ transicionEntrada: 'borrada' })); P.lanzarEntrada(); assert.strictEqual(P.estado.transicion, null, 'una transición borrada no se lanza'); P.cerrar();
  ({ P } = crear({ transicionSalida: 'tr2' })); assert.strictEqual(P.idTransicion('salida'), 'tr2'); P.cerrar();
  console.log('OK: 3.14 transiciones (esquema, lanzar, cortes del mezclador a tiempo, cancelar, interrumpir, deshacer, sin animaciones, entrada automática)');
})().catch(e => { console.error(e); process.exit(1); });
