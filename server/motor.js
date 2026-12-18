'use strict';
// Motor de partida: estado en directo de un episodio, acciones, deshacer, temporizadores y guardado continuo.
const fs = require('fs');
const { MODULOS, reglasCon, clone } = require('./modulos'); // 3.17 (PL-013): un solo clone en el servidor

// 3.17 (PL-008, PL-021): segundos de crono válidos (1 s a 24 h). Lo que no es un número positivo da null (se usa el anterior).
const enRango = (v, min, max) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : null; };
const { crearPlanificador } = require('./planificador');
// Acciones del operador que interrumpen una transición en curso
const INTERRUMPEN = ['mod', 'escena', 'diseno', 'reiniciar', 'presentar', 'seguro'];
const SEGURO_BLOQUEA = ['mod', 'puntos', 'setPuntos', 'turno', 'pulsador', 'presentar', 'crono', 'votacion', 'desempate', 'apuesta', 'resolverApuesta', 'comodin', 'escena', 'transicion', 'reiniciar', 'sfx', 'alerta', 'chatGana'];
// Guardado en disco agrupado: varias acciones seguidas se guardan en una sola escritura (como mucho 150 ms después).
// Si se abre otra partida del mismo episodio o se cierra el programa, lo pendiente se escribe antes.
const PENDIENTES = new Map();
function guardarTodo() { for (const fn of [...PENDIENTES.values()]) { try { fn(); } catch (e) { /* no es crítico: si falla, se sigue sin ello */ } } }
process.on('exit', guardarTodo);

class Partida {
  constructor({ almacen, episodio, plantilla, alEmitir, alEventos, alAviso, jugadores, puntosIniciales, nueva, transiciones, preroll, latencia, reloj }) {
    // Reloj inyectable (pruebas con reloj simulado: tests/utilidades/reloj.js). En el programa es siempre el real.
    const R = reloj || {}; this.ahora = R.ahora || Date.now; this.fijar = R.fijar || setTimeout; this.quitar = R.quitar || clearTimeout;
    // 3.15: margen antes de empezar una transición (para que todas las pantallas reciban la orden a tiempo) y
    // latencia medida de cada mezclador (para adelantar los cortes). Funciones: se leen en el momento de lanzar.
    this.preroll = typeof preroll === 'function' ? preroll : () => (preroll == null ? 120 : Number(preroll) || 0);
    this.latencia = typeof latencia === 'function' ? latencia : () => 0;
    this.plan = crearPlanificador({ ahora: this.ahora, fijar: this.fijar, quitar: this.quitar });
    // Transiciones del proyecto: se leen al lanzarlas (función, no copia) para usar siempre la versión guardada
    this.transicionesDe = typeof transiciones === 'function' ? transiciones : () => (Array.isArray(transiciones) ? transiciones : []);
    this.almacen = almacen; this.episodio = episodio; this.plantilla = plantilla;
    // Los jugadores pueden venir del programa (rondas encadenadas) en vez del episodio
    this.jugadores = Array.isArray(jugadores) ? jugadores : (episodio.jugadores || []);
    this.jugadoresDelEpisodio = !Array.isArray(jugadores); // 3.17 (PL-039): si salen del episodio, se pueden renombrar en directo
    this.puntosIniciales = puntosIniciales || null;
    this.votantes = new Map(); this.tEmitir = null;
    this.alEmitir = alEmitir; this.alEventos = alEventos || (() => {});
    // 3.17 (PL-009, PL-017, PL-057): avisos para el operador (el servidor los manda al Directo). Nunca lanza.
    this.alAviso = (texto, nivel) => { try { (alAviso || (() => {}))(String(texto), nivel || 'aviso'); } catch (e) { /* un aviso que falla no puede tumbar el directo */ } };
    this.rehacerPila = []; // 3.17 (PL-019): lo deshecho, para rehacerlo; cualquier acción nueva la vacía
    this.mod = MODULOS[plantilla.modulo];
    this.reglas = reglasCon(plantilla.modulo, plantilla.reglas);
    this.historial = []; this.timers = [];
    const pend = PENDIENTES.get(almacen.rutaPartida(episodio.id)); if (pend) pend();
    const guardada = almacen.leerJSON(almacen.rutaPartida(episodio.id));
    const huella = this.huella();
    if (!nueva && guardada && guardada.huella === huella && guardada.estado && ((guardada.estado.marcador || {}).puntos || []).length === this.jugadores.length) {
      this.estado = guardada.estado; this.historial = guardada.historial || []; this.recuperada = true;
      // La transición que sonaba al cerrar se guarda aparte: retomarTransicion() la continúa si el programa se reinició
      // en mitad; si el operador vuelve a cargar el concurso, no vuelve (una salida que tapaba la pantalla, por ejemplo)
      this.transicionPrevia = guardada.estado.transicion ? clone(guardada.estado.transicion) : null;
      this.normalizar(); this.limpiarTransitorios();
      this.estado.transicion = null; // la transición de la vez anterior (p. ej. una salida que tapaba la pantalla) no vuelve
    } else this.estado = this.inicial();
  }
  // Rellena partes del estado que no existían en versiones anteriores (partidas guardadas con la 1.x)
  normalizar() {
    const S = this.estado, n = this.jugadores.length;
    S.pulsador = Object.assign({ armado: false, excluidos: [], orden: [], ganador: -1, bloqueo: {}, limite: 0 }, S.pulsador);
    S.votacion = Object.assign({ id: 0, abierta: false, visible: false, pregunta: '', opciones: [], votos: [], total: 0 }, S.votacion);
    S.desempate = Object.assign({ activo: false, jugadores: [] }, S.desempate);
    S.clasificacion = Object.assign({ visible: false, modo: 'ronda' }, S.clasificacion);
    S.piezas = Object.assign({}, S.piezas);
    S.torneo = Object.assign({ cuadro: false, podio: false }, S.torneo);
    S.chat = Object.assign({ gana: null, top: [], ranking: false, alerta: null }, S.chat);
    S.audio = Object.assign({ musica: '', volMusica: 0.5, general: 1, mudo: false }, S.audio);
    if (S.transicion === undefined) S.transicion = null;
    S.sinAnimar = !!S.sinAnimar;
    const m = S.marcador;
    while (m.puntos.length < n) m.puntos.push(0);
    m.apuestas = Array.from({ length: n }, (_, j) => (m.apuestas || [])[j] ?? null);
    m.comodines = Array.from({ length: n }, (_, j) => ((m.comodines || [])[j] || []).slice());
  }
  // Si cambia el contenido del episodio, un estado guardado anterior ya no vale
  huella() { return JSON.stringify([this.plantilla.modulo, (this.episodio.contenido.items || []).length, this.reglas.semilla]); }
  inicial() {
    const ep = this.episodio, rot = ep.rotulos || {};
    const disenoDef = (this.plantilla.escena || {}).diseno === 'dividido' ? 'dividido' : 'completo';
    return {
      mod: this.mod.init(ep.contenido || {}, this.reglas),
      escena: 'juego', p: 0, diseno: disenoDef, guias: false, ensayo: false,
      marcador: { visible: !!(this.plantilla.escena || {}).mostrarMarcador, puntos: this.jugadores.map((_, j) => Number((this.puntosIniciales || [])[j]) || 0), turno: this.jugadores.length ? 0 : -1,
        apuestas: this.jugadores.map(() => null), comodines: this.jugadores.map(() => []) },
      pulsador: { armado: false, excluidos: [], orden: [], ganador: -1, bloqueo: {}, limite: 0 },
      votacion: { id: 0, abierta: false, visible: false, pregunta: '', opciones: [], votos: [], total: 0 },
      transicion: null, sinAnimar: false,
      desempate: { activo: false, jugadores: [] },
      clasificacion: { visible: false, modo: 'ronda' },
      chat: { gana: null, top: [], ranking: false, alerta: null }, // «El chat adivina»: último acierto del chat, ranking y avisos de Twitch
      torneo: { cuadro: false, podio: false }, // cuadro de eliminatorias y podio a pantalla completa
      audio: { musica: '', volMusica: 0.5, general: 1, mudo: false }, // música de fondo y volumen en la salida
      piezas: {}, // piezas propias de la plantilla encendidas o apagadas en directo (id -> visible)
      crono: { visible: !!(this.plantilla.escena || {}).mostrarCrono, total: enRango((ep.crono || {}).segundos, 1, 86400) || 60, restante: enRango((ep.crono || {}).segundos, 1, 86400) || 60, corriendo: false, finEn: 0 },
      rotulos: {
        invitado: { visible: true, nombre: (rot.invitado || {}).nombre || '', detalle: (rot.invitado || {}).detalle || '' },
        presentador: { visible: true, nombre: (rot.presentador || {}).nombre || '', detalle: (rot.presentador || {}).detalle || '' }
      }
    };
  }
  limpiarTransitorios() {
    // Una transición a medias (tras recuperar o deshacer) no se vuelve a reproducir: sus temporizadores ya no existen
    // y repetir los cortes del mezclador sería peor que saltarla. Se da por terminada.
    const T = this.estado.transicion; if (T && T.estado === 'reproduciendo') T.estado = 'terminada';
    // Tras recuperar: termina giros a medias y retoma el cronómetro
    const m = this.estado.mod;
    if (m && m.giro) { const r = this.mod.aplicar(m, 'parar', {}, this.ctx()); this.estado.mod = r.estado; }
    // Relojes propios del módulo (duelo): se vuelven a programar
    if (m && this.mod.retomar) { const pr = this.mod.retomar(this.estado.mod, this.ctx()); if (pr) { this.programar(pr.en, () => this.ejecutar({ m: 'mod', a: pr.accion }, { interna: true }), 'mod'); if (pr.en > 5200) { const fin = this.estado.mod.finEn; this.programar(pr.en - 5030, () => { if (this.estado.mod.finEn === fin) this.ejecutar({ m: 'mod', a: 'aviso' }, { interna: true }); }, 'mod'); } } }
    const c = this.estado.crono;
    if (c.corriendo) { c.restante = Math.max(0, (c.finEn - this.ahora()) / 1000); if (c.restante <= 0) { c.corriendo = false; c.restante = 0; } else this.programarCrono(); }
  }
  ctx() { const c = this.estado && this.estado.crono; return { contenido: this.episodio.contenido || {}, reglas: this.reglas, ahora: this.ahora(), jugadores: this.jugadores, votacion: this.estado && this.estado.votacion, crono: c ? { total: c.total, restante: c.restante, corriendo: c.corriendo, finEn: c.finEn } : null }; }
  comodinesPlantilla() { return String((this.plantilla.escena || {}).comodines || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean); }
  guardar() {
    const ruta = this.almacen.rutaPartida(this.episodio.id);
    PENDIENTES.set(ruta, () => this.guardarYa());
    if (!this.tGuardar) this.tGuardar = this.fijar(() => this.guardarYa(), 150);
  }
  /** 3.17 (PL-050): lo que hace el operador se escribe en el acto (1–2 ms con la partida compacta). Medido con kill -9
   *  justo después de la acción: ya no se pierde. */
  guardarPronto() { return this.guardarYa(); }
  guardarYa() {
    this.quitar(this.tGuardar); this.tGuardar = null; this.tUltGuardado = this.ahora();
    const ruta = this.almacen.rutaPartida(this.episodio.id); if (PENDIENTES.get(ruta)) PENDIENTES.delete(ruta);
    try { this.almacen.escribirJSON(ruta, { huella: this.huella(), estado: this.estado, historial: this.historial.slice(-60), guardado: this.ahora() }, true); } catch (e) { console.error('No se pudo guardar la partida:', e.message);
      // 3.17 (PL-057): el operador se entera (una vez por minuto como mucho), con una frase clara
      const t = Date.now(); if (!this.tAvisoDisco || t - this.tAvisoDisco > 60e3) { this.tAvisoDisco = t; this.alAviso(`No se puede guardar la partida: ${require('./errores').deDisco(e)}. Lo jugado se pierde si se cierra el programa.`, 'error'); } }
  }
  piezaVisible(id) { const S = this.estado; if (S.piezas && id in S.piezas) return !!S.piezas[id]; const pz = ((this.plantilla.escena || {}).piezas || []).find(x => x.id === id); return !pz || pz.visible !== false; }
  acciones() { return this.mod.acciones(this.estado.mod, this.episodio.contenido || {}, this.reglas); }

  // Nunca deja que una acción rara tumbe el directo: si algo falla, el estado vuelve a como estaba
  ejecutar(acc, opciones) {
    const copia = clone(this.estado);
    try { return this._ejecutar(acc, opciones); }
    catch (e) { this.estado = copia; console.error('Acción descartada por error:', JSON.stringify(acc), e && e.stack || e); this.alAviso(`No se ha podido hacer «${(acc && (acc.a || acc.m)) || '?'}»: ${(e && e.message) || e}. El directo sigue como estaba.`, 'error'); return null; }
  }
  _ejecutar(acc, { interna = false } = {}) {
    if (!acc || typeof acc !== 'object') return;
    const antes = clone(this.estado);
    let eventos = [];
    const S = this.estado;
    // Una acción del operador que cambia lo que se ve interrumpe la transición en curso: se cancela y las salidas
    // saltan al estado final al momento (nunca se quedan a medias). Las acciones internas (temporizadores) no cuentan.
    if (!interna && S.transicion && S.transicion.estado === 'reproduciendo' && S.transicion.interrumpible !== false && INTERRUMPEN.includes(acc.m) && !(acc.m === 'transicion'))
      this.cancelarTransicion(eventos);
    // 3.17 (PL-056): en modo seguro la salida está limpia y no se juega: solo se puede salir (o deshacer/rehacer)
    if (S.seguro && !interna && SEGURO_BLOQUEA.includes(acc.m)) { const txt = 'Modo seguro activado: sal del modo seguro para seguir jugando'; this.alAviso(txt); return { rechazada: txt }; }
    switch (acc.m) {
      case 'seguro': { const v = acc.v === undefined ? !S.seguro : !!acc.v; if (v !== !!S.seguro) { S.seguro = v; eventos.push({ tipo: v ? 'seguroEntra' : 'seguroSale' }); } break; }
      case 'transicion': this.transicion(acc, eventos); break;
      case 'animar': S.sinAnimar = !acc.v; break;
      case 'mod': {
        // 3.17 (PL-017): una acción que el concurso ofrece pero tiene apagada ahora (p. ej. «Revelar» con la pregunta
        // oculta) no se ejecuta aunque llegue por un atajo, el MIDI o el Stream Deck. Las internas (temporizadores) sí.
        if (!interna) { let ofr = null; try { ofr = (this.acciones() || []).find(x => x && x.id === acc.a); } catch (e) { /* sin lista de acciones: se deja pasar */ }
          if (ofr && (ofr.activo === false || ofr.off)) { const txt = `«${String(ofr.label || acc.a).replace(/[▲▼◀▶✓✗⟲↺]/g, '').trim()}» no está disponible ahora`; this.alAviso(txt); return { rechazada: txt }; } }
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
      case 'turno': { const j = Number(acc.j); if (Number.isInteger(j) && j >= -1 && j < S.marcador.puntos.length) S.marcador.turno = j; break; } // 3.17 (PL-008)
      case 'puntos': this.sumar(Number(acc.j), Number(acc.delta) || 0, eventos); break;
      case 'setPuntos': { const j = Number(acc.j), v = Number(acc.v); if (j >= 0 && j < S.marcador.puntos.length && Number.isFinite(v)) { const d = v - S.marcador.puntos[j]; this.sumar(j, d, eventos); } break; }
      case 'crono': this.crono(acc, eventos); break;
      case 'pulsador': this.pulsador(acc, eventos); break;
      case 'apuesta': { const j = Number(acc.j), m = S.marcador; if (!(j >= 0 && j < m.puntos.length)) break; const v = acc.v === null || acc.v === '' || acc.v === undefined ? null : Math.max(0, Number.isFinite(Number(acc.v)) ? Math.min(Number(acc.v), 1e9) : 0); m.apuestas[j] = v; eventos.push({ tipo: 'apuesta', j, v }); break; }
      case 'resolverApuesta': { const j = Number(acc.j), m = S.marcador, v = m.apuestas[j]; if (v === null || v === undefined) break; this.sumar(j, acc.ok ? v : -v, eventos); m.apuestas[j] = null; eventos.push({ tipo: acc.ok ? 'apuestaGanada' : 'apuestaPerdida', j, v }); break; }
      case 'comodin': {
        const j = Number(acc.j), m = S.marcador, nombre = String(acc.nombre || ''); if (!(j >= 0 && j < m.puntos.length) || !nombre) break;
        if (m.comodines[j].includes(nombre)) { if (acc.devolver) m.comodines[j] = m.comodines[j].filter(x => x !== nombre); break; }
        m.comodines[j].push(nombre); eventos.push({ tipo: 'comodin', j, nombre });
        // Comodines conocidos en Preguntas: 50:50 quita dos opciones, «público» abre la votación con las opciones que quedan
        if (this.plantilla.modulo === 'preguntas') {
          if (/50/.test(nombre)) { const r = this.mod.aplicar(S.mod, 'cincuenta', {}, this.ctx()); S.mod = r.estado; eventos.push(...(r.eventos || [])); }
          else if (/p[uú]blic|audien/i.test(nombre)) this.votacion({ a: 'desdePregunta' }, eventos);
        }
        break;
      }
      case 'votacion': this.votacion(acc, eventos); break;
      // Alguien del chat ha acertado: se aplica la acción del concurso (sin puntos para los concursantes) y sale su nombre en pantalla
      case 'chatGana': {
        if (acc.accion) { const r = this.mod.aplicar(S.mod, acc.accion, acc.args || {}, this.ctx()); S.mod = r.estado; eventos.push(...(r.eventos || []).filter(e => !/^_puntos/.test(e.tipo))); }
        S.chat.gana = { n: String(acc.nombre || '').slice(0, 40), c: String(acc.color || '').slice(0, 9), r: String(acc.respuesta || '').slice(0, 80), p: Number(acc.puntos) || 0, t: this.ahora(), sinCartel: !!acc.sinCartel };
        if (Array.isArray(acc.top)) S.chat.top = acc.top.slice(0, 10);
        eventos.push({ tipo: 'chatAcierta', nombre: S.chat.gana.n }); break;
      }
      case 'chatRanking': {
        if (Array.isArray(acc.top)) S.chat.top = acc.top.slice(0, 10);
        const v = acc.v === undefined ? S.chat.ranking : !!acc.v; if (v !== S.chat.ranking) { S.chat.ranking = v; if (v) { S.clasificacion.visible = false; S.torneo.cuadro = S.torneo.podio = false; } eventos.push({ tipo: v ? 'rankingChatEntra' : 'rankingChatSale' }); }
        break;
      }
      // Aviso de Twitch en pantalla (puntos de canal, bits, suscripción, raid). No se puede deshacer: es un aviso, no parte del concurso.
      case 'alerta': {
        S.chat.alerta = { tipo: String(acc.tipo || ''), quien: String(acc.quien || '').slice(0, 40), texto: String(acc.texto || '').slice(0, 120), cantidad: Number(acc.cantidad) || 0, t: this.ahora() };
        eventos.push({ tipo: 'alerta', k: S.chat.alerta.tipo }); this.guardar(); this.alEmitir(this.estado, eventos); this.alEventos(eventos); return;
      }
      // Comunidad del chat: sorteo, apuesta, «Último en pie» y meta (lo calcula el servidor; aquí solo se guarda para pintarlo)
      case 'comunidad': {
        if (!['sorteo', 'apuesta', 'superv', 'meta'].includes(acc.parte)) break;
        S.chat[acc.parte] = acc.v && typeof acc.v === 'object' ? acc.v : null; if (acc.evento) eventos.push({ tipo: String(acc.evento) }); break;
      }
      // Votos de fuera (encuesta nativa de Twitch) que se suman a la votación de PlatóLive
      case 'votosExternos': {
        const V = S.votacion; if (!Array.isArray(acc.votos) || Number(acc.id) !== V.id) break;
        acc.votos.forEach((n, i) => { n = Math.max(0, Math.round(Number(n) || 0)); if (i < V.votos.length && n) { V.votos[i] += n; V.total += n; } });
        eventos.push({ tipo: 'votos' }); break;
      }
      case 'cuadro': case 'podio': {
        const T = S.torneo, k = acc.m, v = acc.v === undefined ? !T[k] : !!acc.v; if (v === T[k]) break;
        T[k] = v; if (v) { T[k === 'cuadro' ? 'podio' : 'cuadro'] = false; S.clasificacion.visible = false; } eventos.push({ tipo: v ? (k + 'Entra') : (k + 'Sale') }); break;
      }
      // Música de fondo y volumen de la salida
      case 'audio': {
        const A = S.audio;
        if (acc.musica !== undefined) { A.musica = String(acc.musica || '').slice(0, 200); eventos.push({ tipo: A.musica ? 'musicaEmpieza' : 'musicaPara' }); }
        if (acc.volMusica !== undefined) A.volMusica = Math.max(0, Math.min(1, Number(acc.volMusica) || 0));
        if (acc.general !== undefined) A.general = Math.max(0, Math.min(1.5, Number(acc.general) || 0));
        if (acc.mudo !== undefined) A.mudo = !!acc.mudo;
        break;
      }
      // Efecto suelto (botonera de sonidos): no cambia el estado, solo suena en las salidas
      case 'sfx': { const n = String(acc.nombre || ''); if (/^(synth|rec):/.test(n)) { this.alEmitir(this.estado, [{ tipo: 'sfx', nombre: n }]); } return; }
      // Clasificación animada a pantalla completa (de esta ronda o del programa entero)
      case 'clasificacion': {
        const C = S.clasificacion, v = acc.v === undefined ? !C.visible : !!acc.v;
        if (['ronda', 'programa'].includes(acc.modo)) C.modo = acc.modo;
        if (v !== C.visible) { C.visible = v; eventos.push({ tipo: v ? 'clasificacionEntra' : 'clasificacionSale' }); }
        break;
      }
      case 'pieza': { const id = String(acc.id || ''); if (!id) break; const antes = this.piezaVisible(id), v = acc.v === undefined ? !antes : !!acc.v; S.piezas[id] = v; if (v !== antes) eventos.push({ tipo: v ? 'piezaEntra' : 'piezaSale', id }); break; }
      case 'desempate': {
        const m = S.marcador;
        if (acc.a === 'terminar') { if (S.desempate.activo) { S.desempate = { activo: false, jugadores: [] }; eventos.push({ tipo: 'desempateFin' }); } break; }
        let js = Array.isArray(acc.jugadores) ? acc.jugadores.map(Number).filter(j => j >= 0 && j < m.puntos.length) : null;
        if (!js) { const max = Math.max(...m.puntos); js = m.puntos.map((p, j) => p === max ? j : -1).filter(j => j >= 0); }
        if (js.length < 2) break;
        S.desempate = { activo: true, jugadores: js }; eventos.push({ tipo: 'desempate', jugadores: js });
        break;
      }
      case 'rotulo': {
        const r = S.rotulos[acc.k]; if (!r) break;
        if (acc.nombre !== undefined) r.nombre = String(acc.nombre);
        if (acc.detalle !== undefined) r.detalle = String(acc.detalle);
        if (acc.visible !== undefined && r.visible !== !!acc.visible) { r.visible = !!acc.visible; eventos.push({ tipo: r.visible ? 'rotuloEntra' : 'rotuloSale', k: acc.k }); }
        break;
      }
      case 'reiniciar': {
        this.cancelarTimers();
        const p = S.p, dis = S.diseno, rot = S.rotulos, pz = S.piezas, au = S.audio;
        this.estado = this.inicial(); this.estado.p = p; this.estado.diseno = dis; this.estado.rotulos = rot; this.estado.piezas = pz; this.estado.audio = au; this.estado.torneo = S.torneo; this.estado.chat = Object.assign({}, S.chat, { gana: null, alerta: null }); this.estado.sinAnimar = S.sinAnimar; this.estado.transicion = S.transicion;
        break;
      }
      case 'deshacer': {
        const prev = this.historial.pop(); if (!prev) return;
        this.rehacerPila.push(clone(this.estado)); if (this.rehacerPila.length > 200) this.rehacerPila.shift();
        this.cancelarTimers(); this.estado = prev; this.limpiarTransitorios(); this.guardarYa();
        this.alEmitir(this.estado, [{ tipo: '_deshacer' }]); return;
      }
      case 'rehacer': { // 3.17 (PL-019): vuelve exactamente al estado deshecho (también lo que fue al azar)
        const sig = this.rehacerPila.pop(); if (!sig) return;
        this.historial.push(clone(this.estado)); if (this.historial.length > 200) this.historial.shift();
        this.cancelarTimers(); this.estado = sig; this.limpiarTransitorios(); this.guardarYa();
        this.alEmitir(this.estado, [{ tipo: '_rehacer' }]); return;
      }
      default: return;
    }
    // Eventos internos de puntos (desde los módulos)
    eventos = this.internos(eventos);
    if (!interna && JSON.stringify(antes) !== JSON.stringify(this.estado)) { this.historial.push(antes); if (this.historial.length > 200) this.historial.shift(); this.rehacerPila = []; }
    // 3.17 (PL-050): lo que hace el operador se guarda en el acto (un kill -9 justo después ya no lo pierde); lo que
    // llega en ráfaga (pulsaciones) y lo interno (temporizadores) sigue agrupado cada 150 ms
    if (!interna && acc.m !== 'pulsador') this.guardarPronto(); else this.guardar();
    this.alEmitir(this.estado, eventos);
    if (eventos.length) this.alEventos(eventos);
  }
  /* ---------- transiciones (3.14 / 3.15) ----------
   * El servidor solo guarda CUÁNDO empieza (hora absoluta, con un margen de preroll para que la orden llegue a todas
   * las pantallas antes de empezar) y en qué estado está. Cada salida calcula el punto exacto con su reloj
   * sincronizado: así todas van a la vez aunque se conecten a mitad.
   * Los cortes del mezclador se lanzan AQUÍ, con el planificador (hora absoluta, se recalcula en cada vuelta) y
   * adelantados la latencia medida si el evento lo pide. Si los lanzara cada salida, con tres salidas abiertas vMix
   * recibiría tres cortes. */
  defTransicion(id) { try { return (this.transicionesDe() || []).find(t => t && t.id === id) || null; } catch (e) { return null; } }
  transicion(acc, eventos) {
    const S = this.estado, T = S.transicion;
    if (acc.a === 'lanzar') {
      const def = this.defTransicion(String(acc.id || '')); if (!def) return;
      if (T && T.estado === 'reproduciendo') this.cancelarTransicion(eventos);
      this.plan.cancelar('transicion');
      // 3.17 (PL-030): la que se corta (o la que acabó y se quedó puesta) viaja con la nueva, para que las salidas
      // apliquen su alAbortar antes de montar la nueva en vez de borrarlo todo de golpe
      const anterior = T && (T.estado === 'cancelada' || T.estado === 'terminada') ? { n: T.n, id: T.id, estado: T.estado, alAbortar: T.alAbortar, cancelada: T.cancelada || null } : null;
      // «Sin animaciones»: dura 0 (las salidas saltan al final) y los cortes del mezclador van todos ya
      const rapido = !!S.sinAnimar, n = ((T && T.n) || 0) + 1, D = rapido ? 0 : Math.max(0, Number(def.duracionTotal) || 0);
      const pre = rapido ? 0 : Math.max(0, Math.min(2000, Number(this.preroll()) || 0)), inicio = this.ahora() + pre;
      S.transicion = { id: def.id, nombre: def.nombre, n, inicio, duracion: D, finEn: inicio + D, estado: 'reproduciendo', origen: String(acc.origen || 'manual'),
        interrumpible: def.interrumpible !== false, alAbortar: def.alAbortar || 'saltarAlFinal', puntoDeCorteMs: def.puntoDeCorteMs == null ? null : (rapido ? 0 : def.puntoDeCorteMs), anterior };
      eventos.push({ tipo: 'transicionInicio', id: def.id, origen: S.transicion.origen });
      this.programarTransicion(def, S.transicion, rapido);
    } else if (acc.a === 'mezclador') {
      if (!T || T.n !== acc.n || T.estado !== 'reproduciendo') return;
      const def = this.defTransicion(T.id), e = def && (def.eventosMezclador || [])[acc.i]; if (!e) return;
      eventos.push({ tipo: 'transicionMezclador', id: T.id, plataforma: e.plataforma, funcion: e.funcion, input: e.input, valor: e.valor, previsto: acc.previsto, retrasoMs: acc.retraso || 0 });
    } else if (acc.a === 'fin') {
      if (!T || T.n !== acc.n || T.estado !== 'reproduciendo') return;
      T.estado = 'terminada'; eventos.push({ tipo: 'transicionFin', id: T.id, origen: T.origen });
    } else if (acc.a === 'cancelar') {
      // También quita una que ya acabó y se quedó puesta («se queda como acaba»): las salidas la retiran al momento
      if (T && T.estado === 'terminada') { T.estado = 'cancelada'; T.cancelada = this.ahora(); T.alAbortar = 'revertir'; eventos.push({ tipo: 'transicionCancelada', id: T.id, origen: T.origen }); }
      else this.cancelarTransicion(eventos);
    }
  }
  /** Programa los cortes y el final de una transición. `desde`: al retomar tras un reinicio, lo que ya pasó no se repite. */
  programarTransicion(def, T, rapido, desde = -Infinity) {
    const n = T.n;
    (def.eventosMezclador || []).forEach((e, i) => {
      const previsto = T.inicio + (rapido ? 0 : e.tiempoMs), comp = !rapido && e.compensarLatencia !== false ? Math.max(0, Number(this.latencia(e.plataforma)) || 0) : 0;
      if (previsto < desde) return;
      this.plan.en(previsto - comp, retraso => this.ejecutar({ m: 'transicion', a: 'mezclador', n, i, previsto, retraso: Math.round(retraso) }, { interna: true }), 'transicion');
    });
    this.plan.en(T.finEn != null ? T.finEn : T.inicio + T.duracion, () => this.ejecutar({ m: 'transicion', a: 'fin', n }, { interna: true }), 'transicion');
  }
  cancelarTransicion(eventos) {
    const T = this.estado.transicion; if (!T || T.estado !== 'reproduciendo') return;
    this.plan.cancelar('transicion'); // los cortes del mezclador que faltaban ya no se mandan
    T.estado = 'cancelada'; T.cancelada = this.ahora(); eventos.push({ tipo: 'transicionCancelada', id: T.id, origen: T.origen, alAbortar: T.alAbortar });
  }
  /**
   * Tras reiniciar el programa en mitad de una transición: si aún no ha acabado, sigue en su punto exacto (los cortes
   * que ya salieron no se repiten); si acabó mientras estaba parado, queda en su estado final. Devuelve si había algo.
   */
  retomarTransicion() {
    const T = this.transicionPrevia; this.transicionPrevia = null;
    if (!T) return false; const def = this.defTransicion(T.id); if (!def) return false;
    const ahora = this.ahora(), fin = T.finEn != null ? T.finEn : T.inicio + T.duracion;
    if (T.estado === 'reproduciendo' && fin > ahora) { this.estado.transicion = T; this.programarTransicion(def, T, T.duracion === 0, ahora); }
    else this.estado.transicion = Object.assign({}, T, { estado: T.estado === 'cancelada' ? 'cancelada' : 'terminada' });
    this.guardar(); this.alEmitir(this.estado, [{ tipo: 'transicionRetomada', id: T.id }]);
    return true;
  }
  /** Transición de entrada o salida del concurso: la de la plantilla o, si no tiene, la que declare el módulo. */
  idTransicion(cual) { const e = this.plantilla.escena || {}; return e[cual === 'salida' ? 'transicionSalida' : 'transicionEntrada'] || this.mod[cual === 'salida' ? 'transicionSalida' : 'transicionEntrada'] || ''; }
  lanzarEntrada() { const id = this.idTransicion('entrada'); if (id && this.defTransicion(id)) this.ejecutar({ m: 'transicion', a: 'lanzar', id, origen: 'entrada' }, { interna: true }); }
  sumar(j, d, eventos) {
    // 3.17 (PL-008): ni NaN ni infinitos en el marcador (en JSON saldrían como null)
    const m = this.estado.marcador; d = Number(d); if (!(Number.isInteger(j) && j >= 0 && j < m.puntos.length) || !d || !Number.isFinite(d)) return;
    const v = Math.round(((Number(m.puntos[j]) || 0) + d) * 100) / 100; if (!Number.isFinite(v) || Math.abs(v) > 1e12) return;
    m.puntos[j] = v; eventos.push({ tipo: 'puntos', j, delta: d });
  }
  // Eventos internos que piden los concursos (_crono, _puntos, _turno…): se aplican aquí y se cambian por los públicos
  internos(eventos) {
    return eventos.flatMap(e => { if (e.tipo === '_crono') { const ev2 = []; this.crono(e, ev2); return ev2; } if (e.tipo === '_votacion') { const ev2 = []; this.votacion(e, ev2); if (e.a === 'abrir') this.estado.votacion.visible = !!e.visible; return ev2; } /* el propio concurso enseña los resultados */ if (e.tipo === '_votacionPregunta') { const ev2 = []; this.votacion({ a: 'desdePregunta' }, ev2); return ev2; } if (e.tipo === '_programarAviso') { const M = this.estado.mod, fin = M.finEn; if (fin) this.programar(Math.max(0, fin - this.ahora() - 5000), () => { if (this.estado.mod.finEn === fin) this.ejecutar({ m: 'mod', a: 'aviso' }, { interna: true }); }, 'mod'); return []; } if (e.tipo === '_puntosTurno') { const ev2 = []; if (this.estado.marcador.turno >= 0) this.sumar(this.estado.marcador.turno, e.delta, ev2); return ev2; } if (e.tipo === '_puntos') { const ev2 = []; this.sumar(Number(e.j), Number(e.delta) || 0, ev2); return ev2; } if (e.tipo === '_turno') { const M = this.estado.marcador, j = Number(e.j); if (Number.isInteger(j) && j >= 0 && j < M.puntos.length && M.turno !== j) { M.turno = j; return [{ tipo: 'turno', j }]; } return []; } if (e.tipo === '_siguienteTurno') { const M = this.estado.marcador, n = M.puntos.length; if (n > 1 && M.turno >= 0) { M.turno = (M.turno + 1) % n; return [{ tipo: 'turno', j: M.turno }]; } return []; } return [e]; });
  }
  crono(acc, eventos) {
    const c = this.estado.crono, ahora = this.ahora();
    if (acc.a === 'iniciar' && !c.corriendo && c.restante > 0) { c.corriendo = true; c.finEn = ahora + c.restante * 1000; this.programarCrono(); }
    else if (acc.a === 'pausar' && c.corriendo) { c.restante = Math.max(0, (c.finEn - ahora) / 1000); c.corriendo = false; this.cancelarTimers('crono'); }
    else if (acc.a === 'reiniciar') { this.cancelarTimers('crono'); const s = enRango(acc.segundos, 1, 86400) || enRango(c.total, 1, 86400) || 60; // 3.17 (PL-021): nunca negativo ni absurdo
      c.total = s; c.restante = s; c.corriendo = false; c.finEn = 0; }
    else if (acc.a === 'poner') { this.cancelarTimers('crono'); c.restante = Math.max(0, Math.min(86400, Number(acc.segundos) || 0)); c.corriendo = false; c.finEn = 0; } // 3.19: el tiempo que le queda a otro rosco (no cambia el total)
    else if (acc.a === 'visible') c.visible = !!acc.v;
    else if (acc.a === 'restar') { // quitar segundos (penalización)
      const seg = Math.max(0, Number(acc.segundos) || 0); if (!seg) return;
      if (c.corriendo) { c.finEn = Math.max(ahora + 50, c.finEn - seg * 1000); this.programarCrono(); } else c.restante = Math.max(0, c.restante - seg);
      eventos.push({ tipo: 'cronoResta', segundos: seg });
    }
  }
  programarCrono() {
    this.cancelarTimers('crono');
    const c = this.estado.crono, falta = c.finEn - this.ahora(), fin = c.finEn;
    if (falta > 10500) this.programar(falta - 10000, () => { if (this.estado.crono.corriendo && this.estado.crono.finEn === fin) { this.alEmitir(this.estado, [{ tipo: 'tiempoAviso' }]); this.alEventos([{ tipo: 'tiempoAviso' }]); } }, 'crono');
    this.programar(Math.max(0, falta), () => {
      const cc = this.estado.crono; if (!cc.corriendo || cc.finEn !== fin) return;
      cc.corriendo = false; cc.restante = 0; const evs = [{ tipo: 'tiempoFin' }];
      // Concursos que se cierran solos al acabar el tiempo (por ejemplo, «Cuanto más rara, mejor»)
      if (this.mod && this.mod.alAcabarTiempo) { try { const r = this.mod.alAcabarTiempo(this.estado.mod, this.ctx()); if (r) { this.estado.mod = r.estado; evs.push(...this.internos(r.eventos || [])); } } catch (e) { this.alAviso('El concurso no ha podido cerrarse al acabar el tiempo: ' + ((e && e.message) || e), 'error'); } }
      this.guardar(); this.alEmitir(this.estado, evs); this.alEventos(evs);
    }, 'crono');
  }
  /* ---------- pulsadores: el primero que pulsa gana ---------- */
  // Todas las pulsaciones que llegan en los primeros 150 ms se ordenan por su hora (sincronizada con el servidor),
  // así un móvil con peor red no pierde por unos milisegundos de viaje.
  pulsador(acc, eventos) {
    const P = this.estado.pulsador, n = this.jugadores.length, ahora = this.ahora();
    if (acc.a === 'armar') {
      const exc = this.estado.desempate.activo ? this.jugadores.map((_, j) => j).filter(j => !this.estado.desempate.jugadores.includes(j)) : (Array.isArray(acc.excluidos) ? acc.excluidos.map(Number) : []);
      Object.assign(P, { armado: true, excluidos: exc, orden: [], ganador: -1, limite: 0 }); this.ventana = null; this.cancelarTimers('pulsador'); eventos.push({ tipo: 'pulsadorArmado' });
    } else if (acc.a === 'desarmar') { P.limite = 0; if (P.armado) { P.armado = false; this.ventana = null; this.cancelarTimers('pulsador'); eventos.push({ tipo: 'pulsadorDesarmado' }); } else this.cancelarTimers('pulsador'); }
    else if (acc.a === 'reiniciar') { Object.assign(P, { armado: false, excluidos: [], orden: [], ganador: -1, bloqueo: {}, limite: 0 }); this.ventana = null; this.cancelarTimers('pulsador'); }
    else if (acc.a === 'rearmarSin') {
      // Tras un fallo: se vuelve a armar sin quien ha fallado (y sin los que ya fallaron antes)
      const exc = [...new Set(P.excluidos.concat(P.ganador >= 0 ? [P.ganador] : [], acc.j !== undefined ? [Number(acc.j)] : []))];
      Object.assign(P, { armado: exc.length < n, excluidos: exc, orden: [], ganador: -1, limite: 0 }); this.ventana = null; this.cancelarTimers('pulsador'); eventos.push({ tipo: 'pulsadorArmado' });
    } else if (acc.a === 'decidir') {
      const v = this.ventana; this.ventana = null; if (!v || P.ganador >= 0) return;
      v.pulsos.sort((a, b) => a.t - b.t); const t0 = v.pulsos[0].t;
      P.ganador = v.pulsos[0].j; P.armado = false; P.orden = v.pulsos.map(x => ({ j: x.j, ms: Math.round(x.t - t0) }));
      eventos.push({ tipo: 'pulsado', j: P.ganador });
      // Tiempo para responder: cuenta atrás en pantalla y en el móvil; al acabar, aviso (y se puede rearmar sin él)
      const tr = Number((this.plantilla.escena || {}).tiempoRespuesta) || 0;
      if (tr > 0) { const lim = this.ahora() + tr * 1000; P.limite = lim; this.programar(tr * 1000, () => { const Q = this.estado.pulsador; if (Q.limite !== lim) return; Q.limite = 0; this.guardar(); this.alEmitir(this.estado, [{ tipo: 'respuestaTiempo', j: Q.ganador }]); this.alEventos([{ tipo: 'respuestaTiempo', j: Q.ganador }]); }, 'pulsador'); }
      if (this.estado.marcador.turno !== P.ganador && (this.plantilla.escena || {}).turnoAlPulsar !== false) { this.estado.marcador.turno = P.ganador; eventos.push({ tipo: 'turno', j: P.ganador }); }
    } else if (acc.a === 'pulsar') {
      const j = Number(acc.j); if (!(j >= 0 && j < n) || P.excluidos.includes(j)) return;
      let t = Number(acc.t); if (!isFinite(t) || Math.abs(t - ahora) > 1500) t = ahora;
      // Anti-adelantos: quien pulsa antes de que se armen se queda bloqueado unos segundos
      const pen = Number((this.plantilla.escena || {}).penalAdelanto) || 0;
      if (!P.armado && P.ganador < 0 && pen > 0) { P.bloqueo = Object.assign({}, P.bloqueo, { [j]: ahora + pen * 1000 }); eventos.push({ tipo: 'adelantado', j }); return; }
      if (P.armado && P.bloqueo && P.bloqueo[j] > t) return;
      if (P.armado && P.ganador < 0) {
        if (!this.ventana) { this.ventana = { pulsos: [] }; this.programar(150, () => this.ejecutar({ m: 'pulsador', a: 'decidir' }), 'pulsador'); eventos.push({ tipo: 'pulsacion', j }); } // la decisión entra en el historial: Ctrl+Z la deshace
        if (!this.ventana.pulsos.some(x => x.j === j)) this.ventana.pulsos.push({ j, t });
      } else if (P.ganador >= 0 && !P.orden.some(x => x.j === j) && P.orden.length < n) {
        // Pulsaciones tardías: solo informativas (quién pulsó después de decidir)
        P.orden.push({ j, ms: null, tarde: true });
      }
    }
  }
  /* ---------- votación del público ---------- */
  votacion(acc, eventos) {
    const V = this.estado.votacion;
    if (acc.a === 'abrir' || acc.a === 'desdePregunta') {
      let pregunta = String(acc.pregunta || ''), opciones = Array.isArray(acc.opciones) ? acc.opciones.map(String).map(x => x.trim()).filter(Boolean).slice(0, 8) : [];
      if (acc.a === 'desdePregunta' && ['preguntas', 'escalera'].includes(this.plantilla.modulo)) {
        const M = this.estado.mod, q = (this.episodio.contenido.items || [])[this.plantilla.modulo === 'escalera' ? M.nivel : M.idx] || {}, quit = M.quitadas || [];
        pregunta = q.pregunta || ''; opciones = ['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim() && !quit.includes(k)).map(k => `${k.toUpperCase()}: ${q[k]}`);
      }
      if (opciones.length < 2) return;
      Object.assign(V, { id: V.id + 1, abierta: true, visible: true, pregunta, opciones, votos: opciones.map(() => 0), total: 0 }); this.votantes = new Map();
      eventos.push({ tipo: 'votacionAbierta' });
    } else if (acc.a === 'cerrar') { if (V.abierta) { V.abierta = false; eventos.push({ tipo: 'votacionCerrada' }); } }
    else if (acc.a === 'mostrar') V.visible = !!acc.v;
    else if (acc.a === 'borrar') Object.assign(V, { abierta: false, visible: false, pregunta: '', opciones: [], votos: [], total: 0 });
  }
  // Un voto (cada móvil vota una vez; puede cambiar de opción mientras esté abierta). Se emite agrupado cada 300 ms.
  votar(opcion, votante, id) {
    const V = this.estado.votacion, o = Number(opcion);
    if (!V.abierta || (id && Number(id) !== V.id) || !(o >= 0 && o < V.opciones.length) || !votante) return false;
    const antes = this.votantes.get(votante);
    if (antes === o) return true;
    if (antes !== undefined) V.votos[antes]--; else V.total++;
    V.votos[o]++; this.votantes.set(votante, o);
    if (!this.tEmitir) this.tEmitir = this.fijar(() => { this.tEmitir = null; this.guardar(); this.alEmitir(this.estado, [{ tipo: 'votos' }]); }, 300);
    return true;
  }
  programar(ms, fn, grupo) { const t = this.fijar(() => { this.timers = this.timers.filter(x => x.t !== t); fn(); }, ms); this.timers.push({ t, grupo }); }
  cancelarTimers(grupo) { this.timers.filter(x => !grupo || x.grupo === grupo).forEach(x => this.quitar(x.t)); this.timers = this.timers.filter(x => grupo && x.grupo !== grupo); }
  cerrar() { this.cancelarTimers(); this.plan.detener(); this.quitar(this.tEmitir); this.guardarYa(); }
}

module.exports = { Partida, guardarTodo };
