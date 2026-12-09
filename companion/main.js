'use strict';
// Módulo de Bitfocus Companion para PlatóLive. Habla con el programa por sus atajos HTTP (/atajo/...).
const { InstanceBase, InstanceStatus, runEntrypoint, combineRgb } = require('@companion-module/base');

const MAXJ = 8;
const ROJO = combineRgb(255, 61, 99), ORO = combineRgb(245, 184, 46), VERDE = combineRgb(47, 158, 95), NEGRO = combineRgb(0, 0, 0), BLANCO = combineRgb(255, 255, 255);
const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '')); if (!m) return ROJO; const n = parseInt(m[1], 16); return combineRgb(n >> 16, (n >> 8) & 255, n & 255); };

class Concursos extends InstanceBase {
  async init(config) { this.config = config; this.estado = { episodio: null }; this.firmaDef = ''; this.definir(); this.arrancar(); }
  async destroy() { clearInterval(this.t); }
  async configUpdated(config) { this.config = config; this.arrancar(); }
  getConfigFields() {
    return [
      { type: 'static-text', id: 'info', width: 12, label: 'PlatóLive', value: 'Pon la IP del ordenador donde corre el programa. El PIN solo hace falta si lo has puesto y Companion está en otro ordenador.' },
      { type: 'textinput', id: 'host', label: 'IP', width: 6, default: '127.0.0.1' },
      { type: 'number', id: 'port', label: 'Puerto', width: 3, default: 8770, min: 1, max: 65535 },
      { type: 'textinput', id: 'pin', label: 'PIN (opcional)', width: 3, default: '' },
      { type: 'number', id: 'cada', label: 'Leer el estado cada (ms)', width: 4, default: 250, min: 100, max: 5000 }
    ];
  }
  base() { return `http://${this.config.host || '127.0.0.1'}:${this.config.port || 8770}`; }
  async pedir(ruta) {
    const u = this.base() + '/atajo/' + String(ruta).replace(/^\/?(atajo\/)?/, '') ;
    const url = this.config.pin ? u + (u.includes('?') ? '&' : '?') + 'pin=' + encodeURIComponent(this.config.pin) : u;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3000);
    try { const r = await fetch(url, { signal: ctl.signal }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status); return j; }
    finally { clearTimeout(t); }
  }
  async orden(ruta) { try { await this.pedir(ruta); this.leer(); } catch (e) { this.log('warn', 'PlatóLive: ' + e.message); } }
  arrancar() { clearInterval(this.t); this.updateStatus(InstanceStatus.Connecting); this.leer(); this.t = setInterval(() => this.leer(), Math.max(100, Number(this.config.cada) || 250)); }
  async leer() {
    if (this.leyendo) return; this.leyendo = true;
    try {
      const e = await this.pedir('estado'); this.estado = e; if (this.estadoConex !== 'ok') { this.estadoConex = 'ok'; this.updateStatus(InstanceStatus.Ok); }
      const firma = JSON.stringify([e.modulo, (e.acciones || []).map(a => a.id + a.label), (e.jugadores || []).map(j => j.nombre), (e.piezas || []).map(z => z.id + z.nombre)]);
      if (firma !== this.firmaDef) { this.firmaDef = firma; this.definir(); }
      this.variables(); this.checkFeedbacks();
    } catch (err) {
      if (this.estadoConex !== 'mal') { this.estadoConex = 'mal'; this.updateStatus(/PIN/.test(err.message) ? InstanceStatus.AuthenticationFailure : InstanceStatus.ConnectionFailure, err.message); }
    } finally { this.leyendo = false; }
  }
  jugadoresOpc() { const js = this.estado.jugadores || []; const o = []; for (let i = 0; i < MAXJ; i++) o.push({ id: i, label: `${i + 1}${js[i] ? ' · ' + js[i].nombre : ''}` }); return o; }
  definir() {
    const J = { type: 'dropdown', id: 'j', label: 'Jugador', default: 0, choices: this.jugadoresOpc() };
    const OAF = (id, def = 'alternar') => ({ type: 'dropdown', id, label: 'Estado', default: def, choices: [{ id: 'alternar', label: 'Alternar' }, { id: 'on', label: 'Mostrar / encender' }, { id: 'off', label: 'Ocultar / apagar' }] });
    const accionesMod = (this.estado.acciones || []).map(a => ({ id: a.id, label: a.label }));
    const A = (name, options, ruta) => ({ name, options, callback: async ev => this.orden(typeof ruta === 'function' ? ruta(ev.options) : ruta) });
    this.setActionDefinitions({
      presentar: A('Presentar (entrada animada)', [], 'presentar'),
      deshacer: A('Deshacer', [], 'deshacer'),
      escena: A('Escena', [{ type: 'dropdown', id: 'v', label: 'Escena', default: 'juego', choices: [{ id: 'juego', label: 'Concurso' }, { id: 'titulo', label: 'Solo letrero' }, { id: 'vacia', label: 'Vacía' }] }], o => 'escena/' + o.v),
      diseno: A('Pantalla completa / dividida', [{ type: 'dropdown', id: 'v', label: 'Diseño', default: 'alternar', choices: [{ id: 'alternar', label: 'Alternar' }, { id: 'completo', label: 'Completa' }, { id: 'dividido', label: 'Dividida' }] }], o => 'diseno/' + o.v),
      marcador: A('Marcador visible', [OAF('v')], o => 'marcador/' + o.v),
      crono: A('Cronómetro', [{ type: 'dropdown', id: 'v', label: 'Orden', default: 'alternar', choices: [{ id: 'alternar', label: 'Iniciar / pausar' }, { id: 'iniciar', label: 'Iniciar' }, { id: 'pausar', label: 'Pausar' }, { id: 'reiniciar', label: 'Reiniciar' }] }, { type: 'number', id: 's', label: 'Segundos (al reiniciar, opcional)', default: 0, min: 0, max: 3600 }], o => 'crono/' + o.v + (o.v === 'reiniciar' && o.s ? '/' + o.s : '')),
      cronoVisible: A('Cronómetro visible', [OAF('v')], o => 'crono/visible/' + o.v),
      rotulo: A('Rótulo', [{ type: 'dropdown', id: 'r', label: 'Rótulo', default: 'invitado', choices: [{ id: 'invitado', label: 'Invitado' }, { id: 'presentador', label: 'Presentadores' }] }, OAF('v')], o => `rotulo/${o.r}/${o.v}`),
      ensayo: A('Modo ensayo', [OAF('v')], o => 'ensayo/' + o.v),
      escaleta: A('Escaleta', [{ type: 'dropdown', id: 'v', label: 'Ir a', default: 'siguiente', choices: [{ id: 'siguiente', label: 'Siguiente' }, { id: 'anterior', label: 'Anterior' }, { id: 'primero', label: 'Primero (empieza el programa)' }] }], o => 'escaleta/' + o.v),
      turno: A('Dar el turno', [J], o => 'turno/' + o.j),
      puntos: A('Sumar / restar puntos', [J, { type: 'number', id: 'n', label: 'Puntos (negativo para restar)', default: 100, min: -100000, max: 100000 }], o => `puntos/${o.j}/${o.n >= 0 ? '+' : ''}${o.n}`),
      pulsador: A('Pulsadores', [{ type: 'dropdown', id: 'v', label: 'Orden', default: 'armar', choices: [{ id: 'armar', label: 'Armar' }, { id: 'desarmar', label: 'Desarmar' }, { id: 'alternar', label: 'Armar / desarmar' }, { id: 'rearmar', label: 'Fallo: rearmar sin el que pulsó' }, { id: 'reiniciar', label: 'Todos otra vez' }] }], o => 'pulsador/' + o.v),
      pulsar: A('Pulsar por un jugador (pulsador físico conectado a Companion)', [J], o => 'pulsar/' + o.j),
      votacion: A('Votación del público', [{ type: 'dropdown', id: 'v', label: 'Orden', default: 'pregunta', choices: [{ id: 'pregunta', label: 'Abrir con las opciones de la pregunta' }, { id: 'cerrar', label: 'Cerrar' }, { id: 'mostrar', label: 'Mostrar / ocultar resultados' }, { id: 'borrar', label: 'Borrar' }] }], o => 'votacion/' + o.v),
      comodin: A('Usar comodín', [J, { type: 'textinput', id: 'n', label: 'Comodín (tal cual en la plantilla)', default: '50:50' }], o => `comodin/${o.j}/${encodeURIComponent(o.n)}`),
      apuesta: A('Apuesta', [J, { type: 'number', id: 'v', label: 'Cantidad', default: 100, min: 0, max: 1000000 }], o => `apuesta/${o.j}/${o.v}`),
      resolverApuesta: A('Resolver apuesta', [J, { type: 'dropdown', id: 'ok', label: 'Resultado', default: '1', choices: [{ id: '1', label: 'Gana' }, { id: '0', label: 'Pierde' }] }], o => `resolverApuesta/${o.j}/${o.ok}`),
      clasificacion: A('Clasificación a pantalla completa', [{ type: 'dropdown', id: 'v', label: 'Orden', default: 'alternar', choices: [{ id: 'alternar', label: 'Poner / quitar' }, { id: 'on', label: 'Poner' }, { id: 'off', label: 'Quitar' }] }, { type: 'dropdown', id: 'modo', label: 'De', default: 'ronda', choices: [{ id: 'ronda', label: 'Esta ronda' }, { id: 'programa', label: 'Todo el programa' }] }], o => `clasificacion/${o.v}/${o.modo}`),
      pieza: A('Pieza propia (poner / quitar)', [{ type: 'dropdown', id: 'id', label: 'Pieza', default: ((this.estado.piezas || [])[0] || {}).id || '', choices: (this.estado.piezas || []).map(z => ({ id: z.id, label: z.nombre })), allowCustom: true }, { type: 'dropdown', id: 'v', label: 'Orden', default: 'alternar', choices: [{ id: 'alternar', label: 'Poner / quitar' }, { id: 'on', label: 'Poner' }, { id: 'off', label: 'Quitar' }] }], o => `pieza/${encodeURIComponent(o.id)}/${o.v}`),
      desempate: A('Desempate', [{ type: 'dropdown', id: 'v', label: 'Orden', default: 'iniciar', choices: [{ id: 'iniciar', label: 'Iniciar (los empatados)' }, { id: 'terminar', label: 'Terminar' }] }], o => 'desempate/' + o.v),
      mod: A('Acción del concurso cargado', [{ type: 'dropdown', id: 'id', label: 'Acción', default: (accionesMod[0] || {}).id || '', choices: accionesMod, allowCustom: true }, { type: 'textinput', id: 'q', label: 'Parámetros (opcional, p. ej. i=2 o k=a)', default: '' }], o => 'mod/' + o.id + (o.q ? '?' + o.q : '')),
      libre: A('Atajo libre', [{ type: 'textinput', id: 'r', label: 'Dirección después de /atajo/', default: 'presentar' }], o => o.r)
    });
    const F = (name, options, fn, style = { bgcolor: ROJO, color: BLANCO }) => ({ type: 'boolean', name, defaultStyle: style, options, callback: ev => { try { return !!fn(ev.options, this.estado); } catch (e) { return false; } } });
    this.setFeedbackDefinitions({
      pulsadorArmado: F('Pulsador armado', [], (o, e) => e.pulsador && e.pulsador.armado, { bgcolor: VERDE, color: BLANCO }),
      ganador: F('Ha pulsado primero (jugador)', [J], (o, e) => e.pulsador && e.pulsador.ganador === Number(o.j)),
      ganadorColor: { type: 'advanced', name: 'Color de quien ha pulsado primero', options: [], callback: () => { const e = this.estado, g = e.pulsador ? e.pulsador.ganador : -1; return g >= 0 && e.jugadores && e.jugadores[g] ? { bgcolor: hexRgb(e.jugadores[g].color), color: BLANCO } : {}; } },
      turno: F('Tiene el turno (jugador)', [J], (o, e) => e.turno === Number(o.j), { bgcolor: ORO, color: NEGRO }),
      cronoCorriendo: F('Cronómetro en marcha', [], (o, e) => e.cronoCorriendo, { bgcolor: ROJO, color: BLANCO }),
      cronoUltimos: F('Cronómetro: últimos segundos', [{ type: 'number', id: 's', label: 'Segundos', default: 5, min: 1, max: 60 }], (o, e) => e.cronoCorriendo && e.crono <= o.s),
      votacionAbierta: F('Votación abierta', [], (o, e) => e.votacion && e.votacion.abierta, { bgcolor: ORO, color: NEGRO }),
      ensayo: F('Modo ensayo', [], (o, e) => e.ensayo, { bgcolor: ORO, color: NEGRO }),
      escena: F('Escena actual', [{ type: 'dropdown', id: 'v', label: 'Escena', default: 'juego', choices: [{ id: 'juego', label: 'Concurso' }, { id: 'titulo', label: 'Solo letrero' }, { id: 'vacia', label: 'Vacía' }, { id: 'presentar', label: 'Presentación' }] }], (o, e) => e.escena === o.v, { bgcolor: ORO, color: NEGRO }),
      marcador: F('Marcador visible', [], (o, e) => e.marcadorVisible, { bgcolor: ORO, color: NEGRO }),
      accionDisponible: F('Acción del concurso disponible', [{ type: 'textinput', id: 'id', label: 'Id de la acción', default: '' }], (o, e) => (e.acciones || []).some(a => a.id === o.id && !a.off), { bgcolor: VERDE, color: BLANCO }),
      clasificacion: F('Clasificación en pantalla', [], (o, e) => e.clasificacion && e.clasificacion.visible, { bgcolor: ORO, color: NEGRO }),
      pieza: F('Pieza propia en pantalla', [{ type: 'textinput', id: 'id', label: 'Id de la pieza', default: '' }], (o, e) => (e.piezas || []).some(z => z.id === o.id && z.visible), { bgcolor: VERDE, color: BLANCO }),
      desempate: F('Desempate en marcha', [], (o, e) => e.desempate && e.desempate.activo),
      conectado: F('Episodio cargado', [], (o, e) => !!e.episodio, { bgcolor: VERDE, color: BLANCO })
    });
    const v = [['episodio', 'Episodio en directo'], ['modulo', 'Tipo de concurso'], ['escena', 'Escena'], ['crono', 'Segundos del cronómetro'], ['ganador', 'Quién pulsó primero'], ['turno', 'Quién tiene el turno'], ['escaleta', 'Posición en la escaleta'], ['siguiente', 'Siguiente de la escaleta'], ['votos_total', 'Votos recibidos'], ['ensayo', 'Ensayo (sí/no)']];
    for (let i = 1; i <= MAXJ; i++) v.push(['nombre_' + i, 'Nombre del jugador ' + i], ['puntos_' + i, 'Puntos del jugador ' + i]);
    for (let i = 1; i <= 8; i++) v.push(['votacion_' + i, 'Votación: % de la opción ' + i]);
    this.setVariableDefinitions(v.map(([variableId, name]) => ({ variableId, name })));
    this.setPresetDefinitions(this.presets());
  }
  variables() {
    const e = this.estado, js = e.jugadores || [], es = e.escaleta || {}, vo = e.votacion || { votos: [], total: 0 };
    const v = { episodio: e.episodio || '', modulo: e.modulo || '', escena: e.escena || '', crono: e.crono ?? '', ganador: e.ganador || '', turno: e.turno >= 0 && js[e.turno] ? js[e.turno].nombre : '',
      escaleta: es.total ? `${es.posicion}/${es.total}` : '', siguiente: es.episodios && es.posicion < es.total ? es.episodios[es.posicion] : '', votos_total: vo.total || 0, ensayo: e.ensayo ? 'sí' : 'no' };
    for (let i = 0; i < MAXJ; i++) { v['nombre_' + (i + 1)] = js[i] ? js[i].nombre : ''; v['puntos_' + (i + 1)] = e.puntos && e.puntos[i] !== undefined ? e.puntos[i] : ''; }
    for (let i = 0; i < 8; i++) v['votacion_' + (i + 1)] = vo.total && vo.votos[i] !== undefined ? Math.round(100 * vo.votos[i] / vo.total) + '%' : '';
    this.setVariableValues(v);
  }
  presets() {
    const P = {}, boton = (cat, id, texto, accion, opciones = {}, fb = [], bg = combineRgb(30, 22, 40)) => {
      P[id] = { type: 'button', category: cat, name: texto.replace(/\\n/g, ' '), style: { text: texto, size: 'auto', color: BLANCO, bgcolor: bg }, steps: [{ down: [{ actionId: accion, options: opciones }], up: [] }], feedbacks: fb };
    };
    boton('Directo', 'presentar', 'PRESEN-\\nTAR', 'presentar', {}, [], ROJO);
    boton('Directo', 'deshacer', '↶\\nDESHACER', 'deshacer');
    boton('Directo', 'escSig', 'SIGUIENTE\\n$(concursos:escaleta)', 'escaleta', { v: 'siguiente' });
    boton('Directo', 'escAnt', 'ANTERIOR', 'escaleta', { v: 'anterior' });
    boton('Directo', 'crono', '⏱\\n$(concursos:crono)', 'crono', { v: 'alternar', s: 0 }, [{ feedbackId: 'cronoCorriendo', options: {} }]);
    boton('Directo', 'dividida', 'PANTALLA\\nDIVIDIDA', 'diseno', { v: 'alternar' });
    boton('Directo', 'marcador', 'MARCA-\\nDOR', 'marcador', { v: 'alternar' }, [{ feedbackId: 'marcador', options: {} }]);
    boton('Directo', 'ensayo', 'ENSAYO', 'ensayo', { v: 'alternar' }, [{ feedbackId: 'ensayo', options: {} }]);
    boton('Pulsadores', 'armar', 'ARMAR\\nPULSADOR', 'pulsador', { v: 'alternar' }, [{ feedbackId: 'pulsadorArmado', options: {} }]);
    boton('Pulsadores', 'rearmar', 'FALLO\\nREARMAR', 'pulsador', { v: 'rearmar' });
    boton('Pulsadores', 'quien', '$(concursos:ganador)', 'pulsador', { v: 'reiniciar' }, [{ feedbackId: 'ganadorColor', options: {} }]);
    for (let j = 0; j < 4; j++) {
      boton('Pulsadores', 'pulsa' + j, `$(concursos:nombre_${j + 1})`, 'pulsar', { j }, [{ feedbackId: 'ganador', options: { j } }]);
      boton('Marcador', 'turno' + j, `$(concursos:nombre_${j + 1})\\n$(concursos:puntos_${j + 1})`, 'turno', { j }, [{ feedbackId: 'turno', options: { j } }]);
      boton('Marcador', 'mas' + j, `+100\\n$(concursos:nombre_${j + 1})`, 'puntos', { j, n: 100 });
      boton('Marcador', 'menos' + j, `−100\\n$(concursos:nombre_${j + 1})`, 'puntos', { j, n: -100 });
    }
    boton('Público', 'votAbrir', 'VOTAR\\nPÚBLICO', 'votacion', { v: 'pregunta' }, [{ feedbackId: 'votacionAbierta', options: {} }]);
    boton('Público', 'votCerrar', 'CERRAR\\n$(concursos:votos_total)', 'votacion', { v: 'cerrar' });
    boton('Público', 'votMostrar', 'RESULTA-\\nDOS', 'votacion', { v: 'mostrar' });
    (this.estado.acciones || []).forEach(a => boton('Concurso cargado', 'mod_' + a.id, a.label.toUpperCase(), 'mod', { id: a.id, q: '' }, [{ feedbackId: 'accionDisponible', options: { id: a.id } }]));
    return P;
  }
}
runEntrypoint(Concursos, []);
