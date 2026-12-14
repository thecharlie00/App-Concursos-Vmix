'use strict';
/* Planificador de tareas a una hora absoluta del servidor (3.15).
 *
 * Por qué no un setTimeout largo: un temporizador de 1,5 s puede despertar tarde (bucle de eventos ocupado, el
 * sistema ahorrando energía) y no se entera si el reloj cambia. Aquí cada tarea se guarda con su HORA ABSOLUTA y el
 * temporizador se recalcula contra `ahora()` en cada vuelta: si falta mucho, se despierta un poco antes y vuelve a
 * mirar; si falta poco, espera justo lo que queda. Así un corte de vMix sale en su milisegundo aunque el proceso
 * haya estado ocupado.
 *
 * El reloj y los temporizadores se inyectan para poder probarlo con un reloj simulado (tests/unit/planificador.test.js).
 */

/**
 * @param {{ ahora?: () => number, fijar?: Function, quitar?: Function, margenMs?: number, vueltaMaxMs?: number }} [op]
 */
function crearPlanificador(op = {}) {
  const ahora = op.ahora || Date.now, fijar = op.fijar || setTimeout, quitar = op.quitar || clearTimeout;
  const MARGEN = op.margenMs == null ? 25 : op.margenMs, VUELTA = op.vueltaMaxMs || 1000;
  let tareas = [], temp = null, sec = 0;

  function vuelta() {
    temp = null;
    const t = ahora();
    tareas.sort((a, b) => a.cuando - b.cuando || a.n - b.n);
    // Todo lo que ya toca (con 1 ms de gracia) sale en orden; una tarea que falla no para a las demás
    while (tareas.length && tareas[0].cuando <= t + 1) {
      const x = tareas.shift();
      try { x.fn(Math.max(0, t - x.cuando)); } catch (e) { console.error('Planificador: tarea con error', e && e.message); }
    }
    armar();
  }
  function armar() {
    if (temp) { quitar(temp); temp = null; }
    if (!tareas.length) return;
    const proxima = Math.min(...tareas.map(x => x.cuando)), falta = proxima - ahora();
    // Lejos: despertar antes de tiempo y recalcular. Cerca: esperar exactamente lo que falta.
    const espera = falta > MARGEN * 2 ? Math.min(VUELTA, falta - MARGEN) : Math.max(0, falta);
    temp = fijar(vuelta, espera);
  }
  return {
    /** Programa fn(retrasoMs) para la hora absoluta `cuando` (ms del servidor). Si ya pasó, sale en la siguiente vuelta. */
    en(cuando, fn, grupo = '') { tareas.push({ cuando: Number(cuando) || 0, fn, grupo, n: sec++ }); armar(); },
    /** Quita las tareas pendientes de un grupo (o todas). Devuelve cuántas quitó. */
    cancelar(grupo) { const antes = tareas.length; tareas = grupo == null ? [] : tareas.filter(x => x.grupo !== grupo); armar(); return antes - tareas.length; },
    pendientes(grupo) { return tareas.filter(x => grupo == null || x.grupo === grupo).length; },
    detener() { tareas = []; if (temp) quitar(temp); temp = null; }
  };
}
module.exports = { crearPlanificador };
