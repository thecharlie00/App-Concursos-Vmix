'use strict';
/* Puente común con los mezcladores (3.15).
 *
 * Cada mezclador se ve igual desde fuera: { conectar(), enviar(funcion, input, valor), estado(), medirLatencia() }.
 * Hoy hay vMix (API HTTP) y OBS (obs-websocket 5). Para añadir otro (Ross, Grass Valley, CasparCG…) basta con
 * registrar un objeto con esa misma forma en `crearMezcladores` → `adaptadores`.
 *
 * Latencia: cada 10 s se mide la ida y vuelta de una petición pequeña y se guarda una media móvil. La mitad de esa
 * ida y vuelta es lo que tarda una orden en llegar: es lo que se adelanta un corte con «compensar latencia».
 *
 * Reglas de emisión: dentro de una transición, una orden tiene 500 ms y no se reintenta (un corte tarde es peor que
 * ningún corte). Si el mezclador no está, la transición sigue igual y se avisa.
 */
const vmix = require('../vmix');

const MEDIA = 0.3; // peso de la medida nueva en la media móvil

/**
 * @param {{ datosVmix: () => ({ip?:string, puerto?:number}), obs: any, ordenObs: (regla:object) => (string[]|null), usa: (p:string) => boolean, alCambio?: Function }} op
 */
function crearMezcladores(op) {
  const lat = { vmix: null, obs: null }, ok = { vmix: null, obs: null }, error = { vmix: '', obs: '' };
  const anotar = (p, ms) => { lat[p] = lat[p] == null ? ms : Math.round((lat[p] * (1 - MEDIA) + ms * MEDIA) * 10) / 10; ok[p] = true; error[p] = ''; };
  const fallo = (p, e) => { ok[p] = false; error[p] = e && e.message || String(e); };

  const adaptadores = {
    vmix: {
      conectar() { return Promise.resolve(); }, // HTTP: no hay conexión que abrir
      async enviar(funcion, input, valor, { ms = 500 } = {}) {
        const { ip, puerto } = op.datosVmix() || {};
        if (!ip) throw new Error('vMix no está configurado');
        return vmix.funcion(ip, puerto || 8088, funcion, { Input: input, Value: valor }, { ms });
      },
      estado() { return { conectado: ok.vmix, latenciaMs: lat.vmix, error: error.vmix }; },
      async medirLatencia() { const { ip, puerto } = op.datosVmix() || {}; if (!ip) return null; const rtt = await vmix.medir(ip, puerto || 8088); return rtt / 2; }
    },
    obs: {
      conectar() { op.obs.conectar(); return Promise.resolve(); },
      async enviar(funcion, input, valor) {
        const ord = op.ordenObs({ funcion, input, valor });
        if (!ord) throw new Error('Orden de OBS no válida: ' + funcion);
        return op.obs.orden(ord);
      },
      estado() { const e = op.obs.estado(); return { conectado: !!e.conectado, latenciaMs: lat.obs, error: e.error || error.obs }; },
      async medirLatencia() { if (!op.obs.estado().conectado) return null; const t = process.hrtime.bigint(); await op.obs.pedir('GetVersion'); return Number(process.hrtime.bigint() - t) / 2e6; }
    }
  };

  let temp = null;
  async function medirTodo() {
    for (const p of Object.keys(adaptadores)) {
      if (!op.usa(p)) continue;
      try { const ms = await adaptadores[p].medirLatencia(); if (ms != null) anotar(p, ms); } catch (e) { fallo(p, e); }
    }
    if (op.alCambio) try { op.alCambio(estados()); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ }
  }
  const estados = () => Object.fromEntries(Object.entries(adaptadores).map(([k, a]) => [k, Object.assign({ usado: op.usa(k) }, a.estado())]));

  return {
    adaptadores,
    /** Latencia de una dirección (ms) para compensar; 0 si no se sabe. */
    latencia: p => Number(lat[p]) || 0,
    estados,
    /** Envía una orden (de una transición). Lanza el error para que quien llama lo avise; nunca reintenta. */
    async enviar(p, funcion, input, valor) {
      const a = adaptadores[p]; if (!a) throw new Error('Mezclador desconocido: ' + p);
      try { const r = await a.enviar(funcion, input, valor, { ms: 500 }); if (p === 'vmix') ok.vmix = true; return r; } catch (e) { fallo(p, e); throw e; }
    },
    arrancar(cadaMs = 10000) { if (temp) return; setTimeout(medirTodo, 1500); temp = setInterval(medirTodo, cadaMs); if (temp.unref) temp.unref(); },
    detener() { clearInterval(temp); temp = null; },
    medirTodo
  };
}
module.exports = { crearMezcladores };
