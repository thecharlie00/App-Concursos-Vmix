'use strict';
/* Reloj simulado para las pruebas. Se pasa a la Partida como `reloj` (y al planificador): { ahora, fijar, quitar }.
 * Nada pasa solo: el tiempo avanza cuando la prueba llama a avanzar(ms), y entonces se ejecutan, en orden de hora (y
 * de alta, si coinciden), todos los temporizadores que vencen, incluidos los que se programan mientras tanto.
 *
 *   const reloj = crearReloj(1_000_000);
 *   const P = new Partida({ ..., reloj });
 *   P.ejecutar({ m: 'crono', a: 'iniciar' });
 *   reloj.avanzar(30_000);            // el crono ha llegado a 0 sin esperar 30 s de verdad
 */
function crearReloj(inicio = 1_700_000_000_000) {
  let t = inicio, sec = 0;
  const pendientes = new Map(); // id → { cuando, fn, orden }
  const ahora = () => t;
  const fijar = (fn, ms = 0) => { const id = ++sec; pendientes.set(id, { cuando: t + Math.max(0, Number(ms) || 0), fn, orden: id }); return id; };
  const quitar = id => { pendientes.delete(id); };
  function siguiente(limite) {
    let mejor = null, idm = null;
    for (const [id, p] of pendientes) if (p.cuando <= limite && (!mejor || p.cuando < mejor.cuando || (p.cuando === mejor.cuando && p.orden < mejor.orden))) { mejor = p; idm = id; }
    return mejor ? [idm, mejor] : null;
  }
  /** Avanza `ms` milisegundos ejecutando lo que venza por el camino. Devuelve cuántos temporizadores se ejecutaron. */
  function avanzar(ms) {
    const fin = t + Math.max(0, ms); let n = 0, x;
    while ((x = siguiente(fin))) {
      const [id, p] = x; pendientes.delete(id); t = Math.max(t, p.cuando); p.fn(); n++;
      if (n > 1e6) throw new Error('Reloj simulado: más de un millón de temporizadores en un avance (¿bucle?)');
    }
    t = fin; return n;
  }
  /** Avanza hasta que no quede nada pendiente (con un tope de seguridad). */
  function vaciar(maxMs = 24 * 3600e3) { const lim = t + maxMs; let n = 0, x; while ((x = siguiente(lim))) { const [id, p] = x; pendientes.delete(id); t = Math.max(t, p.cuando); p.fn(); n++; } return n; }
  return { ahora, fijar, quitar, avanzar, vaciar, pendientes: () => pendientes.size, fijarHora: v => { t = v; } };
}
module.exports = { crearReloj };
