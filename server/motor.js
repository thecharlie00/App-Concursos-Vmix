'use strict';
// Motor de partida: estado en directo de un episodio, acciones, deshacer, temporizadores y guardado continuo.
const fs = require('fs');
const { MODULOS, reglasCon } = require('./modulos');

const clone = o => JSON.parse(JSON.stringify(o));

class Partida {
  constructor({ almacen, episodio, plantilla, alEmitir, alEventos }) {
    this.almacen = almacen; this.episodio = episodio; this.plantilla = plantilla;
    this.alEmitir = alEmitir; this.alEventos = alEventos || (() => {});
    this.mod = MODULOS[plantilla.modulo];
    this.reglas = reglasCon(plantilla.modulo, plantilla.reglas);
    this.historial = []; this.timers = [];
    const guardada = almacen.leerJSON(almacen.rutaPartida(episodio.id));
    const huella = this.huella();
    if (guardada && guardada.huella === huella && guardada.estado) {
      this.estado = guardada.estado; this.historial = guardada.historial || []; this.recuperada = true;
      this.limpiarTransitorios();
    } else this.estado = this.inicial();
  }
  // Si cambia el contenido del episodio, un estado guardado anterior ya no vale
  huella() { return JSON.stringify([this.plantilla.modulo, (this.episodio.contenido.items || []).length, this.reglas.semilla]); }
  inicial() {
    const ep = this.episodio, rot = ep.rotulos || {};
    const disenoDef = (this.plantilla.escena || {}).diseno === 'dividido' ? 'dividido' : 'completo';
    return {
      mod: this.mod.init(ep.contenido || {}, this.reglas),
      escena: 'juego', p: 0, diseno: disenoDef, guias: false, ensayo: false,
      marcador: { visible: !!(this.plantilla.escena || {}).mostrarMarcador, puntos: (ep.jugadores || []).map(() => 0), turno: (ep.jugadores || []).length ? 0 : -1 },
      crono: { visible: !!(this.plantilla.escena || {}).mostrarCrono, total: Number((ep.crono || {}).segundos) || 60, restante: Number((ep.crono || {}).segundos) || 60, corriendo: false, finEn: 0 },
      rotulos: {
        invitado: { visible: true, nombre: (rot.invitado || {}).nombre || '', detalle: (rot.invitado || {}).detalle || '' },
        presentador: { visible: true, nombre: (rot.presentador || {}).nombre || '', detalle: (rot.presentador || {}).detalle || '' }
      }
    };
  }
  limpiarTransitorios() {
    // Tras recuperar: termina giros a medias y retoma el cronómetro
    const m = this.estado.mod;
    if (m && m.giro) { const r = this.mod.aplicar(m, 'parar', {}, this.ctx()); this.estado.mod = r.estado; }
    const c = this.estado.crono;
    if (c.corriendo) { c.restante = Math.max(0, (c.finEn - Date.now()) / 1000); if (c.restante <= 0) { c.corriendo = false; c.restante = 0; } else this.programarCrono(); }
  }
  ctx() { return { contenido: this.episodio.contenido || {}, reglas: this.reglas, ahora: Date.now(), jugadores: this.episodio.jugadores || [] }; }
  guardar() {
    try { this.almacen.escribirJSON(this.almacen.rutaPartida(this.episodio.id), { huella: this.huella(), estado: this.estado, historial: this.historial.slice(-60), guardado: Date.now() }); } catch (e) { console.error('No se pudo guardar la partida:', e.message); }
  }
  acciones() { return this.mod.acciones(this.estado.mod, this.episodio.contenido || {}, this.reglas); }

  // Nunca deja que una acción rara tumbe el directo: si algo falla, el estado vuelve a como estaba
  ejecutar(acc, opciones) {
    const copia = clone(this.estado);
    try { return this._ejecutar(acc, opciones); }
    catch (e) { this.estado = copia; console.error('Acción descartada por error:', JSON.stringify(acc), e && e.stack || e); return null; }
  }
  _ejecutar(acc, { interna = false } = {}) {
    if (!acc || typeof acc !== 'object') return;
    const antes = clone(this.estado);
    let eventos = [];
    const S = this.estado;
    switch (acc.m) {
      case 'mod': {
        const r = this.mod.aplicar(S.mod, acc.a, acc.args || {}, this.ctx());
        S.mod = r.estado; eventos = r.eventos || [];
        if (r.programar) this.programar(r.programar.en, () => this.ejecutar({ m: 'mod', a: r.programar.accion }, { interna: true }), 'mod');
        break;
      }
      case 'presentar': S.p = (S.p || 0) + 1; eventos.push({ tipo: 'presentar' }); break;
      case 'escena': if (['juego', 'portada', 'vacia'].includes(acc.v) && S.escena !== acc.v) { S.escena = acc.v; eventos.push({ tipo: 'escena', v: acc.v }); } break;
      case 'diseno': if (['completo', 'dividido'].includes(acc.v)) S.diseno = acc.v; break;
      case 'guias': S.guias = !!acc.v; break;
      case 'ensayo': S.ensayo = !!acc.v; break;
      case 'marcador': S.marcador.visible = !!acc.v; break;
      case 'turno': S.marcador.turno = Number(acc.j); break;
      case 'puntos': this.sumar(Number(acc.j), Number(acc.delta) || 0, eventos); break;
      case 'setPuntos': { const j = Number(acc.j); if (j >= 0 && j < S.marcador.puntos.length) { const d = (Number(acc.v) || 0) - S.marcador.puntos[j]; this.sumar(j, d, eventos); } break; }
      case 'crono': this.crono(acc, eventos); break;
      case 'rotulo': {
        const r = S.rotulos[acc.k]; if (!r) break;
        if (acc.nombre !== undefined) r.nombre = String(acc.nombre);
        if (acc.detalle !== undefined) r.detalle = String(acc.detalle);
        if (acc.visible !== undefined && r.visible !== !!acc.visible) { r.visible = !!acc.visible; eventos.push({ tipo: r.visible ? 'rotuloEntra' : 'rotuloSale', k: acc.k }); }
        break;
      }
      case 'reiniciar': {
        this.cancelarTimers();
        const p = S.p, dis = S.diseno, rot = S.rotulos;
        this.estado = this.inicial(); this.estado.p = p; this.estado.diseno = dis; this.estado.rotulos = rot;
        break;
      }
      case 'deshacer': {
        const prev = this.historial.pop(); if (!prev) return;
        this.cancelarTimers(); this.estado = prev; this.limpiarTransitorios(); this.guardar();
        this.alEmitir(this.estado, [{ tipo: '_deshacer' }]); return;
      }
      default: return;
    }
    // Eventos internos de puntos (desde los módulos)
    eventos = eventos.flatMap(e => { if (e.tipo === '_crono') { const ev2 = []; this.crono({ a: e.a }, ev2); return ev2; } if (e.tipo === '_puntosTurno') { const ev2 = []; if (this.estado.marcador.turno >= 0) this.sumar(this.estado.marcador.turno, e.delta, ev2); return ev2; } return [e]; });
    if (!interna && JSON.stringify(antes) !== JSON.stringify(this.estado)) { this.historial.push(antes); if (this.historial.length > 200) this.historial.shift(); }
    this.guardar();
    this.alEmitir(this.estado, eventos);
    if (eventos.length) this.alEventos(eventos);
  }
  sumar(j, d, eventos) {
    const m = this.estado.marcador; if (!(j >= 0 && j < m.puntos.length) || !d) return;
    m.puntos[j] = Math.round((m.puntos[j] + d) * 100) / 100; eventos.push({ tipo: 'puntos', j, delta: d });
  }
  crono(acc, eventos) {
    const c = this.estado.crono, ahora = Date.now();
    if (acc.a === 'iniciar' && !c.corriendo && c.restante > 0) { c.corriendo = true; c.finEn = ahora + c.restante * 1000; this.programarCrono(); }
    else if (acc.a === 'pausar' && c.corriendo) { c.restante = Math.max(0, (c.finEn - ahora) / 1000); c.corriendo = false; this.cancelarTimers('crono'); }
    else if (acc.a === 'reiniciar') { this.cancelarTimers('crono'); const s = Number(acc.segundos) || c.total; c.total = s; c.restante = s; c.corriendo = false; c.finEn = 0; }
    else if (acc.a === 'visible') c.visible = !!acc.v;
  }
  programarCrono() {
    this.cancelarTimers('crono');
    const c = this.estado.crono, falta = c.finEn - Date.now(), fin = c.finEn;
    if (falta > 10500) this.programar(falta - 10000, () => { if (this.estado.crono.corriendo && this.estado.crono.finEn === fin) { this.alEmitir(this.estado, [{ tipo: 'tiempoAviso' }]); this.alEventos([{ tipo: 'tiempoAviso' }]); } }, 'crono');
    this.programar(Math.max(0, falta), () => {
      const cc = this.estado.crono; if (!cc.corriendo || cc.finEn !== fin) return;
      cc.corriendo = false; cc.restante = 0; this.guardar(); this.alEmitir(this.estado, [{ tipo: 'tiempoFin' }]); this.alEventos([{ tipo: 'tiempoFin' }]);
    }, 'crono');
  }
  programar(ms, fn, grupo) { const t = setTimeout(() => { this.timers = this.timers.filter(x => x.t !== t); fn(); }, ms); this.timers.push({ t, grupo }); }
  cancelarTimers(grupo) { this.timers.filter(x => !grupo || x.grupo === grupo).forEach(x => clearTimeout(x.t)); this.timers = this.timers.filter(x => grupo && x.grupo !== grupo); }
  cerrar() { this.cancelarTimers(); this.guardar(); }
}

module.exports = { Partida };
