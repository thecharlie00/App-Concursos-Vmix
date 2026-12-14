'use strict';
/*
 * 3.4: veinticinco concursos más. Mismo contrato que modulos.js:
 *   init(contenido, reglas) -> estado · acciones(estado, contenido, reglas) -> botones · aplicar(estado, accion, args, ctx) -> { estado, eventos, programar? }
 * Eventos internos que entiende el motor: _puntosTurno, _puntos, _siguienteTurno, _crono, _votacion, _programarAviso.
 */
module.exports = function ({ clone, barajar, mulberry32, normLetra, partesHueco, colocarBarcos }) {
  const lineas = t => String(t || '').split(/\r?\n|;/).map(x => x.trim()).filter(Boolean);
  const num = (v, d = 0) => { const n = Number(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : d; };
  const navegar = (s, a, args, n, ev, reset) => {
    const i = a === 'ir' ? Number(args.i) : s.idx + (a === 'siguiente' ? 1 : -1);
    if (Number.isInteger(i) && i >= 0 && i < n && i !== s.idx) { s.idx = i; reset(s); ev.push({ tipo: 'cambio', idx: i }); return true; }
    return false;
  };
  const NAV = ['siguiente', 'anterior', 'ir'];
  const navBotones = (st, n) => [{ id: 'anterior', label: '◀', activo: st.idx > 0 }, { id: 'siguiente', label: '▶', activo: st.idx < n - 1 }];
  const opcionesABCD = q => ['a', 'b', 'c', 'd'].filter(k => String(q[k] || '').trim());

  const M = {};

  /* 1 ---------------------------------------------------------------- */
  M.cadena = {
    nombre: 'Cadena de palabras',
    descripcion: 'Cada respuesta empieza por la última letra de la anterior. Contra el reloj: aciertos seguidos suben la racha y se ve la cadena de palabras.',
    como: 'La cadena / Encadenados',
    campos: [{ k: 'pregunta', label: 'Definición o pregunta', tipo: 'texto' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }],
    ayudaContenido: 'Escribe las filas en cadena: cada respuesta tiene que empezar por la última letra de la anterior. En pantalla sale «Empieza por…».',
    reglas: [{ k: 'puntos', label: 'Puntos por acierto (al jugador con turno)', tipo: 'numero', def: 10 }, { k: 'bonusRacha', label: 'Puntos extra por cada 5 seguidos', tipo: 'numero', def: 20 }],
    eventos: { acierto: 'Acierto', fallo: 'Fallo', pasa: 'Pasa', racha: 'Cinco seguidos', fin: 'Cadena terminada', cambio: 'Siguiente' },
    sonidos: { acierto: 'synth:ding', fallo: 'synth:error', pasa: 'synth:whoosh', racha: 'synth:fanfarria', fin: 'synth:fanfarria', cambio: 'ninguno' },
    init(c) { const n = (c.items || []).length; return { idx: 0, res: Array(n).fill(0), racha: 0, mejor: 0, fin: n === 0 }; },
    acciones(st, c) { const p = !st.fin && st.res[st.idx] === 0; return [{ id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: p }, { id: 'fallo', label: '✗ Fallo', estilo: 'rosa', activo: p }, { id: 'pasar', label: 'Pasa', activo: p }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas;
      if (s.res.length !== items.length) return { estado: this.init(ctx.contenido), eventos: [] };
      const pend = !s.fin && s.res[s.idx] === 0, avanza = () => { if (s.idx < items.length - 1) { s.idx++; ev.push({ tipo: 'cambio', idx: s.idx }); } else { s.fin = true; ev.push({ tipo: 'fin' }); } };
      if (a === 'acierto' && pend) { s.res[s.idx] = 1; s.racha++; s.mejor = Math.max(s.mejor, s.racha); ev.push({ tipo: 'acierto', i: s.idx }); if (num(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(r.puntos) }); if (s.racha % 5 === 0) { ev.push({ tipo: 'racha', n: s.racha }); if (num(r.bonusRacha)) ev.push({ tipo: '_puntosTurno', delta: num(r.bonusRacha) }); } avanza(); }
      else if ((a === 'fallo' || a === 'pasar') && pend) { s.res[s.idx] = a === 'fallo' ? 2 : 3; s.racha = 0; ev.push({ tipo: a === 'fallo' ? 'fallo' : 'pasa', i: s.idx }); avanza(); }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.res[x.idx] = 0; x.fin = false; });
      else if (a === 'reiniciar') return { estado: this.init(ctx.contenido), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 2 ---------------------------------------------------------------- */
  M.hueco = {
    nombre: 'Palabra que falta',
    descripcion: 'Una frase, refrán o titular con una palabra tapada. Se pueden destapar letras como pista; cuantas menos, más puntos.',
    como: 'Completa la frase',
    campos: [{ k: 'frase', label: 'Frase con la palabra que falta entre corchetes, p. ej. «Más vale [tarde] que nunca»', tipo: 'texto' }, { k: 'categoria', label: 'Categoría (opcional)', tipo: 'texto' }],
    ayudaContenido: 'Pon entre [corchetes] la palabra que hay que adivinar. Si no hay corchetes, se tapa la última palabra.',
    reglas: [{ k: 'puntosInicio', label: 'Puntos si se acierta sin pistas', tipo: 'numero', def: 50 }, { k: 'restaLetra', label: 'Puntos que se pierden por letra destapada', tipo: 'numero', def: 10 }],
    eventos: { pista: 'Se destapa una letra', acierto: 'Acierto', fallo: 'Fallo', cambio: 'Siguiente frase' },
    sonidos: { pista: 'synth:tic', acierto: 'synth:fanfarria', fallo: 'synth:error', cambio: 'synth:whoosh' },
    partes: partesHueco,
    init() { return { idx: 0, letras: 0, fase: 'jugando' }; },
    acciones(st, c) { const j = st.fase === 'jugando'; return [{ id: 'pista', label: 'Destapar letra', activo: j }, { id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: j }, { id: 'fallo', label: '✗ Fallo', estilo: 'rosa', activo: j }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, P = this.partes((items[s.idx] || {}).frase), L = [...P.palabra].filter(ch => /[\p{L}\p{N}]/u.test(ch)).length;
      if (a === 'pista' && s.fase === 'jugando' && s.letras < L - 1) { s.letras++; ev.push({ tipo: 'pista', n: s.letras }); }
      else if (a === 'acierto' && s.fase === 'jugando') { s.fase = 'acertada'; ev.push({ tipo: 'acierto' }); const p = Math.max(0, num(r.puntosInicio) - s.letras * num(r.restaLetra)); if (p) ev.push({ tipo: '_puntosTurno', delta: p }); }
      else if (a === 'fallo' && s.fase === 'jugando') { s.fase = 'fallada'; ev.push({ tipo: 'fallo' }); }
      else if (a === 'reabrir') s.fase = 'jugando';
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.letras = 0; x.fase = 'jugando'; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 3 ---------------------------------------------------------------- */
  M.categorias = {
    nombre: 'Categorías encadenadas',
    descripcion: 'Por turnos, cada jugador dice algo de la categoría. Quien repite, se equivoca o se queda en blanco, fuera. El último en pie gana.',
    como: 'Di uno de… / Lista por turnos',
    campos: [{ k: 'categoria', label: 'Categoría', tipo: 'texto' }, { k: 'ejemplos', label: 'Respuestas válidas (para ti; una por línea, opcional)', tipo: 'area' }],
    ayudaContenido: 'Una fila por categoría. Las respuestas válidas solo las ves tú, como chuleta.',
    reglas: [{ k: 'puntos', label: 'Puntos para el ganador', tipo: 'numero', def: 50 }, { k: 'segundos', label: 'Segundos por turno (0 = sin reloj)', tipo: 'numero', def: 5 }],
    eventos: { vale: 'Respuesta válida', fuera: 'Jugador eliminado', gana: 'Último en pie', cambio: 'Nueva categoría' },
    sonidos: { vale: 'synth:ding', fuera: 'synth:error', gana: 'synth:fanfarria', cambio: 'synth:whoosh' },
    init(c, r, n) { return { idx: 0, vivos: [], t: 0, dichas: [], ganador: -1 }; },
    vivos(s, n) { return s.vivos.length === n ? s.vivos : Array(n).fill(true); },
    acciones(st, c) { const j = st.ganador < 0; return [{ id: 'vale', label: '✓ Vale', estilo: 'oro', activo: j }, { id: 'fuera', label: '✗ Fuera', estilo: 'rosa', activo: j }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, n = Math.max(1, (ctx.jugadores || []).length);
      s.vivos = this.vivos(s, n); if (!s.vivos[s.t]) s.t = s.vivos.indexOf(true);
      const sig = () => { for (let k = 1; k <= n; k++) { const i = (s.t + k) % n; if (s.vivos[i]) { s.t = i; return; } } };
      const crono = () => { if (num(r.segundos) > 0) ev.push({ tipo: '_crono', a: 'reiniciar', segundos: num(r.segundos) }, { tipo: '_crono', a: 'iniciar' }); };
      if (a === 'vale' && s.ganador < 0) { const t = String(args.texto || '').trim().slice(0, 40); s.dichas.push({ j: s.t, t }); ev.push({ tipo: 'vale', j: s.t }); sig(); crono(); }
      else if (a === 'fuera' && s.ganador < 0) {
        s.vivos[s.t] = false; ev.push({ tipo: 'fuera', j: s.t }); const quedan = s.vivos.map((v, i) => v ? i : -1).filter(i => i >= 0);
        if (quedan.length <= 1 && n > 1) { s.ganador = quedan[0] ?? -1; ev.push({ tipo: '_crono', a: 'pausar' }, { tipo: 'gana', j: s.ganador }); if (s.ganador >= 0 && num(r.puntos)) ev.push({ tipo: '_puntos', j: s.ganador, delta: num(r.puntos) }); }
        else { sig(); crono(); }
      }
      else if (a === 'turno') { const j = Number(args.j); if (s.vivos[j]) s.t = j; }
      else if (a === 'revivir') { const j = Number(args.j); if (j >= 0 && j < n) { s.vivos[j] = true; s.ganador = -1; } }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.vivos = Array(n).fill(true); x.t = 0; x.dichas = []; x.ganador = -1; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 4 ---------------------------------------------------------------- */
  M.intruso = {
    nombre: 'Una entre cuatro (el intruso)',
    descripcion: 'Cuatro elementos y uno no encaja con los demás. El concursante elige cuál es el intruso y se explica por qué.',
    como: '¿Cuál sobra?',
    campos: [{ k: 'a', label: 'A', tipo: 'texto' }, { k: 'b', label: 'B', tipo: 'texto' }, { k: 'c', label: 'C', tipo: 'texto' }, { k: 'd', label: 'D', tipo: 'texto' },
      { k: 'intruso', label: 'El intruso', tipo: 'select', opciones: [['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']], def: 'a' }, { k: 'explicacion', label: 'Por qué (sale al resolver)', tipo: 'texto' }],
    ayudaContenido: 'Una fila por ronda.',
    reglas: [{ k: 'puntos', label: 'Puntos por acierto (al jugador con turno)', tipo: 'numero', def: 20 }, { k: 'enunciado', label: 'Enunciado', tipo: 'texto', def: '¿Cuál sobra?' }],
    eventos: { muestra: 'Aparecen los cuatro', elegida: 'Elige uno', correcta: 'Acierta el intruso', fallo: 'Falla', cambio: 'Siguiente' },
    sonidos: { muestra: 'synth:whoosh', elegida: 'synth:encendido', correcta: 'synth:fanfarria', fallo: 'synth:error', cambio: 'ninguno', suspense: 'synth:redoble' },
    init() { return { idx: 0, fase: 'oculta', elegida: null }; },
    acciones(st, c) { return [{ id: 'mostrar', label: 'Mostrar', estilo: 'rosa', activo: st.fase === 'oculta' }, { id: 'revelar', label: 'Revelar', estilo: 'oro', activo: st.fase === 'elegida' || st.fase === 'visible' }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], q = items[s.idx] || {};
      if (a === 'mostrar' && s.fase === 'oculta') { s.fase = 'visible'; ev.push({ tipo: 'muestra' }); }
      else if (a === 'elegir' && ['visible', 'elegida'].includes(s.fase) && opcionesABCD(q).includes(args.k)) { s.elegida = args.k; s.fase = 'elegida'; ev.push({ tipo: 'elegida', k: args.k }); }
      else if (a === 'revelar' && ['visible', 'elegida'].includes(s.fase)) { s.fase = 'resuelta'; const ok = s.elegida === (q.intruso || 'a'); ev.push({ tipo: s.elegida && !ok ? 'fallo' : 'correcta', k: q.intruso || 'a' }); if (ok && num(ctx.reglas.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(ctx.reglas.puntos) }); }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.fase = 'oculta'; x.elegida = null; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 5 ---------------------------------------------------------------- */
  M.lista = {
    nombre: 'Lista oculta (top 10)',
    descripcion: 'Una pregunta con una lista de respuestas tapadas («los 10 países más poblados»). Se destapan al decirlas; al acabar el tiempo se enseñan las que faltan.',
    como: 'Top 10 / Dime los diez',
    campos: [{ k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'respuestas', label: 'Respuestas en orden (una por línea, hasta 12)', tipo: 'area' }],
    ayudaContenido: 'Una fila por lista. Las respuestas, una por línea, en su orden (1.ª, 2.ª…).',
    reglas: [{ k: 'puntos', label: 'Puntos por respuesta (al jugador con turno)', tipo: 'numero', def: 10 }],
    eventos: { destapa: 'Respuesta encontrada', completa: 'Lista completa', rendirse: 'Se enseñan las que faltan', cambio: 'Siguiente lista' },
    sonidos: { destapa: 'synth:ding', completa: 'synth:fanfarria', rendirse: 'synth:whoosh', cambio: 'synth:whoosh' },
    init() { return { idx: 0, rev: [], fin: false }; },
    acciones(st, c) { return [{ id: 'rendirse', label: 'Enseñar las que faltan', activo: !st.fin }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], L = lineas((items[s.idx] || {}).respuestas).slice(0, 12);
      if (a === 'destapar' && !s.fin) { const i = Number(args.i); if (i >= 0 && i < L.length && !s.rev.includes(i)) { s.rev.push(i); ev.push({ tipo: 'destapa', i }); if (num(ctx.reglas.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(ctx.reglas.puntos) }); if (s.rev.length === L.length) { s.fin = true; ev.push({ tipo: 'completa' }); } } }
      else if (a === 'tapar') { const i = Number(args.i); s.rev = s.rev.filter(x => x !== i); s.fin = false; }
      else if (a === 'rendirse' && !s.fin) { s.fin = true; ev.push({ tipo: 'rendirse' }, { tipo: '_crono', a: 'pausar' }); }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.rev = []; x.fin = false; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 6 ---------------------------------------------------------------- */
  M.conexiones = {
    nombre: 'Conexiones (4 grupos de 4)',
    descripcion: 'Dieciséis palabras mezcladas que forman cuatro grupos con algo en común. Se eligen de cuatro en cuatro; cuatro fallos y se acaba.',
    como: 'Conexiones / Muro de palabras',
    campos: [{ k: 'grupo', label: 'Qué tienen en común (sale al acertar)', tipo: 'texto' }, { k: 'palabras', label: 'Las cuatro palabras (separadas por comas)', tipo: 'texto' }],
    ayudaContenido: 'Cada fila es un grupo de 4 palabras. Cada 4 filas forman un panel (16 palabras). De más fácil a más difícil.',
    reglas: [{ k: 'fallos', label: 'Fallos permitidos', tipo: 'numero', def: 4 }, { k: 'puntos', label: 'Puntos por grupo (al jugador con turno)', tipo: 'numero', def: 25 }, { k: 'semilla', label: 'Semilla del barajado', tipo: 'numero', def: 2026 }],
    eventos: { marca: 'Se marca una palabra', grupo: 'Grupo encontrado', fallo: 'Grupo equivocado', casi: 'A una de acertar', fin: 'Panel terminado', cambio: 'Siguiente panel' },
    sonidos: { marca: 'synth:tic', grupo: 'synth:fanfarria', fallo: 'synth:error', casi: 'synth:campanilla', fin: 'synth:impacto', cambio: 'synth:whoosh' },
    paneles(c) { const it = c.items || [], P = []; for (let i = 0; i + 3 < it.length; i += 4) P.push([i, i + 1, i + 2, i + 3]); return P; },
    palabras(it) { return String(it.palabras || '').split(/[,;\n]/).map(x => x.trim()).filter(Boolean).slice(0, 4); },
    init(c, r) { const sem = num((r || {}).semilla, 2026); return { b: 0, orden: barajar(16, sem), sel: [], hechos: [], fallos: 0, fin: false, ult: null }; },
    acciones(st, c) { const P = this.paneles(c); return [{ id: 'comprobar', label: 'Comprobar', estilo: 'oro', activo: !st.fin && st.sel.length === 4 }, { id: 'limpiar', label: 'Quitar marcas', activo: st.sel.length > 0 }, { id: 'resolver', label: 'Enseñar todo', activo: !st.fin }, { id: 'anterior', label: '◀ Panel', activo: st.b > 0 }, { id: 'siguiente', label: 'Panel ▶', activo: st.b < P.length - 1 }]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], r = ctx.reglas, P = this.paneles(ctx.contenido), max = Math.max(1, num(r.fallos, 4));
      const grupoDe = w => Math.floor(w / 4); // w = 0..15 (grupo*4 + posición)
      if (a === 'marcar' && !s.fin) { const w = Number(args.w); if (w >= 0 && w < 16 && !s.hechos.includes(grupoDe(w))) { const k = s.sel.indexOf(w); if (k >= 0) s.sel.splice(k, 1); else if (s.sel.length < 4) s.sel.push(w); ev.push({ tipo: 'marca' }); } }
      else if (a === 'limpiar') s.sel = [];
      else if (a === 'comprobar' && !s.fin && s.sel.length === 4) {
        const g = s.sel.map(grupoDe), cuenta = {}; g.forEach(x => cuenta[x] = (cuenta[x] || 0) + 1); const mx = Math.max(...Object.values(cuenta));
        if (mx === 4) { s.hechos.push(g[0]); s.ult = { ok: true, g: g[0] }; ev.push({ tipo: 'grupo', g: g[0] }); if (num(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(r.puntos) }); s.sel = []; if (s.hechos.length === 4) { s.fin = true; ev.push({ tipo: 'fin' }); } }
        else { s.fallos++; s.ult = { ok: false, sel: s.sel.slice() }; ev.push({ tipo: mx === 3 ? 'casi' : 'fallo' }); s.sel = []; if (s.fallos >= max) { s.fin = true; ev.push({ tipo: 'fin' }); } }
      }
      else if (a === 'resolver' && !s.fin) { for (let g = 0; g < 4; g++) if (!s.hechos.includes(g)) s.hechos.push(g); s.fin = true; s.sel = []; ev.push({ tipo: 'fin' }); }
      else if ((a === 'siguiente' || a === 'anterior') && P.length) { const b = s.b + (a === 'siguiente' ? 1 : -1); if (b >= 0 && b < P.length) { Object.assign(s, this.init(ctx.contenido, { semilla: num(r.semilla, 2026) + b * 37 }), { b }); ev.push({ tipo: 'cambio', idx: b }); } }
      else if (a === 'reiniciar') return { estado: Object.assign(this.init(ctx.contenido, { semilla: num(r.semilla, 2026) + s.b * 37 }), { b: s.b }), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 7 ---------------------------------------------------------------- */
  M.apuesta = {
    nombre: 'Pregunta con apuesta',
    descripcion: 'Se enseña solo la categoría y cada concursante apuesta parte de sus puntos. Después sale la pregunta: quien acierta gana lo apostado, quien falla lo pierde.',
    como: 'Doble o nada / Apuesta final',
    campos: [{ k: 'categoria', label: 'Categoría', tipo: 'texto' }, { k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }],
    ayudaContenido: 'Una fila por pregunta. Las apuestas se apuntan en el propio panel (o con los botones de apuesta del marcador).',
    reglas: [{ k: 'maximo', label: 'Apuesta máxima (0 = todos sus puntos)', tipo: 'numero', def: 0 }],
    eventos: { categoria: 'Sale la categoría', pregunta: 'Sale la pregunta', respuesta: 'Sale la respuesta', cambio: 'Siguiente' },
    sonidos: { categoria: 'synth:whoosh', pregunta: 'synth:impacto', respuesta: 'synth:fanfarria', cambio: 'ninguno', suspense: 'synth:redoble' },
    init() { return { idx: 0, fase: 'categoria' }; },
    acciones(st, c) { return [{ id: 'mostrarPregunta', label: 'Mostrar pregunta', estilo: 'rosa', activo: st.fase === 'categoria' }, { id: 'mostrarRespuesta', label: 'Mostrar respuesta', estilo: 'oro', activo: st.fase === 'pregunta' }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [];
      if (a === 'mostrarPregunta' && s.fase === 'categoria') { s.fase = 'pregunta'; ev.push({ tipo: 'pregunta' }); }
      else if (a === 'mostrarRespuesta' && s.fase === 'pregunta') { s.fase = 'respuesta'; ev.push({ tipo: 'respuesta' }); }
      else if (NAV.includes(a)) { if (navegar(s, a, args, items.length, ev, x => { x.fase = 'categoria'; })) ev.push({ tipo: 'categoria' }); }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 8 ---------------------------------------------------------------- */
  M.mezcla = {
    nombre: '¿Quién es? por partes',
    descripcion: 'Una cara hecha con trozos de tres personas: frente y ojos de una, nariz de otra, boca y barbilla de otra. Hay que decir de quién es cada trozo.',
    como: 'Caras mezcladas',
    campos: [{ k: 'imagen1', label: 'Foto 1 (se usa la parte de arriba)', tipo: 'imagen' }, { k: 'nombre1', label: 'Nombre 1', tipo: 'texto' },
      { k: 'imagen2', label: 'Foto 2 (la parte del medio)', tipo: 'imagen' }, { k: 'nombre2', label: 'Nombre 2', tipo: 'texto' },
      { k: 'imagen3', label: 'Foto 3 (la parte de abajo)', tipo: 'imagen' }, { k: 'nombre3', label: 'Nombre 3', tipo: 'texto' }],
    ayudaContenido: 'Usa retratos de frente, del mismo tamaño y con la cara centrada (por ejemplo, fotos de carné de tus invitados). Una fila por cara.',
    reglas: [{ k: 'puntos', label: 'Puntos por cada nombre (al jugador con turno)', tipo: 'numero', def: 10 }],
    eventos: { acierto: 'Se acierta un trozo', completo: 'Los tres acertados', separa: 'Se separan las caras', cambio: 'Siguiente cara' },
    sonidos: { acierto: 'synth:ding', completo: 'synth:fanfarria', separa: 'synth:whoosh', cambio: 'synth:whoosh' },
    init() { return { idx: 0, ok: [false, false, false], separada: false }; },
    acciones(st, c) { return [{ id: 'separar', label: 'Separar las tres caras', activo: !st.separada }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [];
      if (a === 'acierto') { const k = Number(args.k); if (k >= 0 && k < 3 && !s.ok[k]) { s.ok[k] = true; ev.push({ tipo: 'acierto', k }); if (num(ctx.reglas.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(ctx.reglas.puntos) }); if (s.ok.every(Boolean)) ev.push({ tipo: 'completo' }); } }
      else if (a === 'quitar') { const k = Number(args.k); if (k >= 0 && k < 3) s.ok[k] = false; }
      else if (a === 'separar' && !s.separada) { s.separada = true; s.ok = [true, true, true]; ev.push({ tipo: 'separa' }); }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.ok = [false, false, false]; x.separada = false; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* Imagen que se va aclarando por pasos (zoom, silueta, logo borroso): una sola lógica */
  const imagenPorPasos = (nombre, descripcion, como, extraReglas, eventosExtra) => ({
    nombre, descripcion, como,
    campos: [{ k: 'imagen', label: 'Imagen', tipo: 'imagen' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }, { k: 'pista', label: 'Pista (opcional)', tipo: 'texto' }].concat(extraReglas.campos || []),
    ayudaContenido: 'Una fila por imagen. La respuesta solo sale en pantalla al resolver.',
    reglas: [{ k: 'pasos', label: 'Número de pasos hasta verse entera', tipo: 'numero', def: extraReglas.pasos || 6 },
      { k: 'puntosInicio', label: 'Puntos si se acierta en el primer paso', tipo: 'numero', def: 60 }, { k: 'restaPaso', label: 'Puntos que se pierden por paso', tipo: 'numero', def: 10 },
      { k: 'mostrarPista', label: 'Mostrar la pista en pantalla', tipo: 'bool', def: true }].concat(extraReglas.reglas || []),
    eventos: Object.assign({ paso: 'Se aclara un paso', resuelto: 'Se resuelve', fallo: 'Respuesta fallada', cambio: 'Siguiente imagen' }, eventosExtra),
    sonidos: { paso: 'synth:brillo', resuelto: 'synth:fanfarria', fallo: 'synth:error', cambio: 'synth:whoosh' },
    init() { return { idx: 0, paso: 0, resuelto: false }; },
    acciones(st, c, r) { const tot = Math.max(1, num(r.pasos, 6)); return [{ id: 'aclarar', label: 'Aclarar', estilo: 'rosa', activo: !st.resuelto && st.paso < tot }, { id: 'resolver', label: 'Resolver', estilo: 'oro', activo: !st.resuelto }, { id: 'fallo', label: '✗ Fallo', activo: !st.resuelto }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, tot = Math.max(1, num(r.pasos, 6));
      if (a === 'aclarar' && !s.resuelto && s.paso < tot) { s.paso++; ev.push({ tipo: 'paso', paso: s.paso }); }
      else if (a === 'resolver' && !s.resuelto) { s.resuelto = true; ev.push({ tipo: 'resuelto' }); const p = Math.max(0, num(r.puntosInicio) - s.paso * num(r.restaPaso)); if (p && !args.sinPuntos) ev.push({ tipo: '_puntosTurno', delta: p }); }
      else if (a === 'fallo' && !s.resuelto) ev.push({ tipo: 'fallo' });
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.paso = 0; x.resuelto = false; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  });
  /* 9 */ M.zoom = imagenPorPasos('Zoom (de cerca a lejos)', 'Una foto muy ampliada que se va alejando por pasos hasta verse entera. Cuanto antes se acierta, más puntos.', '¿Qué es esto de tan cerca?',
    { pasos: 6, campos: [{ k: 'x', label: 'Dónde empieza el zoom: horizontal (0–100 %)', tipo: 'numero' }, { k: 'y', label: 'Dónde empieza el zoom: vertical (0–100 %)', tipo: 'numero' }], reglas: [{ k: 'zoom', label: 'Aumento al empezar (veces)', tipo: 'numero', def: 8 }] });
  /* 11 */ M.silueta = imagenPorPasos('Silueta', 'Se ve solo la sombra negra de un objeto, animal o persona. Por pasos se va llenando de color hasta verse.', '¿De quién es esta sombra?',
    { pasos: 3 }, {});
  /* 13 */ M.logo = imagenPorPasos('Logo borroso', 'Un logo, escudo o cartel muy borroso y pixelado que se va enfocando. Ideal para escudos de equipos o marcas del pueblo.', '¿De qué equipo es este escudo?',
    { pasos: 6, reglas: [{ k: 'grises', label: 'En blanco y negro hasta resolver', tipo: 'bool', def: true }] }, {});

  /* 10 ---------------------------------------------------------------- */
  M.diferencias = {
    nombre: 'Las diferencias',
    descripcion: 'Dos fotos casi iguales una al lado de otra. Se marcan con un círculo las diferencias que va encontrando el concursante.',
    como: 'Encuentra las diferencias',
    campos: [{ k: 'imagenA', label: 'Foto original', tipo: 'imagen' }, { k: 'imagenB', label: 'Foto cambiada', tipo: 'imagen' }, { k: 'zonas', label: 'Diferencias: posición en % «x,y» separadas por «;» (p. ej. 20,35; 70,60)', tipo: 'texto' }],
    ayudaContenido: 'Para saber la posición: en la foto cambiada, mide en % desde la esquina de arriba a la izquierda (x horizontal, y vertical).',
    reglas: [{ k: 'puntos', label: 'Puntos por diferencia (al jugador con turno)', tipo: 'numero', def: 10 }],
    eventos: { encuentra: 'Diferencia encontrada', todas: 'Todas encontradas', muestra: 'Se enseñan las que faltan', cambio: 'Siguiente pareja de fotos' },
    sonidos: { encuentra: 'synth:ding', todas: 'synth:fanfarria', muestra: 'synth:whoosh', cambio: 'synth:whoosh' },
    zonas(it) { return String((it || {}).zonas || '').split(';').map(z => z.split(',').map(x => num(x))).filter(z => z.length >= 2).slice(0, 12); },
    init() { return { idx: 0, enc: [], todas: false }; },
    acciones(st, c) { return [{ id: 'mostrarTodas', label: 'Enseñar las que faltan', activo: !st.todas }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], Z = this.zonas(items[s.idx]);
      if (a === 'encontrar') { const k = Number(args.k); if (k >= 0 && k < Z.length && !s.enc.includes(k)) { s.enc.push(k); ev.push({ tipo: 'encuentra', k }); if (num(ctx.reglas.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(ctx.reglas.puntos) }); if (s.enc.length === Z.length) { s.todas = true; ev.push({ tipo: 'todas' }); } } }
      else if (a === 'quitar') { const k = Number(args.k); s.enc = s.enc.filter(x => x !== k); s.todas = false; }
      else if (a === 'mostrarTodas' && !s.todas) { s.todas = true; ev.push({ tipo: 'muestra' }); }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.enc = []; x.todas = false; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 12 ---------------------------------------------------------------- */
  M.mapa = {
    nombre: 'Mapa: ¿dónde está?',
    descripcion: 'Cada concursante marca en el mapa dónde cree que está un lugar. Se revela el sitio real y gana quien se queda más cerca.',
    como: 'Sitúalo en el mapa',
    campos: [{ k: 'lugar', label: 'Lugar', tipo: 'texto' }, { k: 'x', label: 'Posición real: horizontal (0–100 %)', tipo: 'numero' }, { k: 'y', label: 'Posición real: vertical (0–100 %)', tipo: 'numero' }, { k: 'mapa', label: 'Mapa (opcional; si no, el de la plantilla)', tipo: 'imagen' }],
    ayudaContenido: 'Pon un mapa en las reglas (o en cada fila). La posición real se mide en % desde la esquina de arriba a la izquierda. Marca la respuesta de cada concursante haciendo clic en el mapa del panel de control.',
    reglas: [{ k: 'mapa', label: 'Mapa por defecto', tipo: 'imagen', def: '' }, { k: 'puntos', label: 'Puntos para el más cercano', tipo: 'numero', def: 50 }, { k: 'escalaKm', label: 'Kilómetros que mide el mapa de lado a lado (para enseñar la distancia; 0 = no)', tipo: 'numero', def: 0 }],
    eventos: { marca: 'Se marca una respuesta', revela: 'Se revela el lugar', ganador: 'El más cercano', cambio: 'Siguiente lugar' },
    sonidos: { marca: 'synth:tic', revela: 'synth:impacto', ganador: 'synth:fanfarria', cambio: 'synth:whoosh', suspense: 'synth:redoble' },
    init() { return { idx: 0, marcas: {}, fase: 'marcando', ganadores: [] }; },
    acciones(st, c) { return [{ id: 'revelar', label: 'Revelar el lugar', estilo: 'oro', activo: st.fase === 'marcando' && Object.keys(st.marcas).length > 0 }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], it = items[s.idx] || {};
      if (a === 'marcar' && s.fase === 'marcando') { const j = Number(args.j), x = num(args.x), y = num(args.y); if (j >= 0 && j < (ctx.jugadores || []).length) { s.marcas[j] = [Math.max(0, Math.min(100, x)), Math.max(0, Math.min(100, y))]; ev.push({ tipo: 'marca', j }); } }
      else if (a === 'borrar') { delete s.marcas[Number(args.j)]; }
      else if (a === 'revelar' && s.fase === 'marcando') {
        s.fase = 'revelado'; const d = Object.entries(s.marcas).map(([j, [x, y]]) => [Number(j), Math.hypot(x - num(it.x), y - num(it.y))]); const min = Math.min(...d.map(z => z[1]));
        s.ganadores = d.filter(z => Math.abs(z[1] - min) < 0.01).map(z => z[0]); ev.push({ tipo: 'revela' }, { tipo: 'ganador', j: s.ganadores[0] });
        if (num(ctx.reglas.puntos)) s.ganadores.forEach(j => ev.push({ tipo: '_puntos', j, delta: num(ctx.reglas.puntos) }));
      }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.marcas = {}; x.fase = 'marcando'; x.ganadores = []; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* Concursos de audio (voz, intro musical, sonido misterioso): suena en la salida */
  const audioQuiz = (nombre, descripcion, como, campos, reglasExtra, ayuda) => ({
    nombre, descripcion, como, campos, ayudaContenido: ayuda,
    reglas: [{ k: 'puntosInicio', label: 'Puntos si se acierta a la primera', tipo: 'numero', def: 50 }, { k: 'restaPaso', label: 'Puntos que se pierden por cada pista más', tipo: 'numero', def: 10 }].concat(reglasExtra),
    eventos: { escucha: 'Suena el audio', pista: 'Se da más audio', resuelto: 'Se resuelve', fallo: 'Respuesta fallada', cambio: 'Siguiente' },
    sonidos: { escucha: 'ninguno', pista: 'ninguno', resuelto: 'synth:fanfarria', fallo: 'synth:error', cambio: 'synth:whoosh' },
    init() { return { idx: 0, paso: 0, resuelto: false, reproduccion: 0 }; },
    pasos(r) { return Math.max(1, String(r.duraciones || '').split(/[,;\s]+/).filter(Boolean).length || num(r.pasos, 4)); },
    acciones(st, c, r) { return [{ id: 'escuchar', label: '▶ Escuchar', estilo: 'rosa', activo: true }, { id: 'mas', label: 'Más audio', activo: !st.resuelto && st.paso < this.pasos(r) - 1 }, { id: 'resolver', label: 'Resolver', estilo: 'oro', activo: !st.resuelto }, { id: 'fallo', label: '✗ Fallo', activo: !st.resuelto }, { id: 'parar', label: '■ Parar', activo: true }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas;
      if (a === 'escuchar') { s.reproduccion++; ev.push({ tipo: 'escucha', paso: s.paso }); }
      else if (a === 'mas' && !s.resuelto && s.paso < this.pasos(r) - 1) { s.paso++; s.reproduccion++; ev.push({ tipo: 'pista', paso: s.paso }); }
      else if (a === 'resolver' && !s.resuelto) { s.resuelto = true; s.reproduccion++; ev.push({ tipo: 'resuelto' }); const p = Math.max(0, num(r.puntosInicio) - s.paso * num(r.restaPaso)); if (p && !args.sinPuntos) ev.push({ tipo: '_puntosTurno', delta: p }); }
      else if (a === 'fallo' && !s.resuelto) ev.push({ tipo: 'fallo' });
      else if (a === 'parar') { s.reproduccion++; s.parado = true; return { estado: s, eventos: [{ tipo: 'paraAudio' }] }; }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.paso = 0; x.resuelto = false; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      s.parado = false;
      return { estado: s, eventos: ev };
    }
  });
  /* 14 */ M.voz = audioQuiz('¿De quién es esta voz?', 'Suena una voz distorsionada (acelerada, grave o con filtro) que se va aclarando en cada pista. Al resolver suena limpia y sale la foto.', 'La voz misteriosa',
    [{ k: 'audio', label: 'Audio de la voz', tipo: 'audio' }, { k: 'respuesta', label: 'De quién es', tipo: 'texto' }, { k: 'imagen', label: 'Foto (sale al resolver)', tipo: 'imagen' }],
    [{ k: 'pasos', label: 'Pistas hasta oírse limpia', tipo: 'numero', def: 4 }, { k: 'efecto', label: 'Cómo se distorsiona', tipo: 'select', opciones: [['rapida', 'Acelerada y aguda'], ['grave', 'Lenta y grave'], ['radio', 'Filtro de teléfono']], def: 'rapida' }],
    'Una fila por voz. Importa los audios en la Biblioteca (clips cortos de tus invitados, compañeros o archivo propio).');
  /* 15 */ M.intro = audioQuiz('Intro musical', 'Suenan los primeros segundos de una canción. Cada pista alarga el fragmento (1 s, 2 s, 4 s…). Al resolver sigue sonando y sale el título.', 'Adivina la canción',
    [{ k: 'audio', label: 'Canción (archivo de audio)', tipo: 'audio' }, { k: 'respuesta', label: 'Título y artista', tipo: 'texto' }, { k: 'inicio', label: 'Empezar en el segundo', tipo: 'numero' }, { k: 'imagen', label: 'Portada o foto (opcional)', tipo: 'imagen' }],
    [{ k: 'duraciones', label: 'Duración de cada fragmento en segundos (separados por comas)', tipo: 'texto', def: '1, 2, 4, 8' }, { k: 'segResolver', label: 'Segundos que suena al resolver', tipo: 'numero', def: 15 }],
    'Una fila por canción, con su archivo de audio importado en la Biblioteca. Usa solo música con la que puedas emitir (licencias de tu emisora o música libre).');
  /* 16 */ M.sonido = audioQuiz('Sonido misterioso', 'Un sonido real (una puerta, un animal, una máquina, un estadio…) que hay que adivinar. Se puede repetir tantas veces como haga falta.', '¿Qué suena?',
    [{ k: 'audio', label: 'Sonido', tipo: 'audio' }, { k: 'respuesta', label: 'Qué es', tipo: 'texto' }, { k: 'imagen', label: 'Foto (sale al resolver)', tipo: 'imagen' }],
    [{ k: 'pasos', label: 'Veces que se puede pedir otra pista', tipo: 'numero', def: 3 }],
    'Una fila por sonido. Graba sonidos propios o usa bancos de sonidos libres.');

  /* 17 ---------------------------------------------------------------- */
  M.cajas = {
    nombre: 'Cajas (¿trato o no?)',
    descripcion: 'Cajas cerradas con premios. El concursante se queda una y va abriendo las demás; la banca le hace ofertas. ¿Acepta o sigue hasta el final?',
    como: 'Cajas y ofertas de la banca',
    campos: [{ k: 'valor', label: 'Premio de una caja', tipo: 'numero' }],
    ayudaContenido: 'Una fila por caja (de 6 a 24), con su premio. Se reparten al azar.',
    reglas: [{ k: 'ofertaCada', label: 'La banca llama cada (cajas abiertas)', tipo: 'numero', def: 3 }, { k: 'factor', label: 'Generosidad de la banca (0,5 = media de lo que queda × 0,5)', tipo: 'numero', def: 0.6 },
      { k: 'prefijo', label: 'Antes de la cifra', tipo: 'texto', def: '' }, { k: 'sufijo', label: 'Después de la cifra', tipo: 'texto', def: ' €' }, { k: 'semilla', label: 'Semilla del reparto', tipo: 'numero', def: 2026 }, { k: 'sumar', label: 'Sumar el premio al marcador', tipo: 'bool', def: false }],
    eventos: { elige: 'Elige su caja', abre: 'Se abre una caja', llama: 'Llama la banca', trato: '¡Trato!', noTrato: 'No hay trato', final: 'Se abre su caja', cambio: 'Cambia de caja' },
    sonidos: { elige: 'synth:encendido', abre: 'synth:impacto', llama: 'synth:campanilla', trato: 'synth:fanfarria', noTrato: 'synth:whoosh', final: 'synth:fanfarria', cambio: 'synth:whoosh', suspense: 'synth:redoble' },
    valores(c) { return (c.items || []).map(x => num(x.valor)).slice(0, 24); },
    init(c, r) { const n = this.valores(c || {}).length; return { reparto: barajar(n, num((r || {}).semilla, 2026)), propia: -1, abiertas: [], oferta: null, ofertas: [], trato: null, fin: false }; },
    restantes(s, V) { return s.reparto.map((v, i) => i).filter(i => !s.abiertas.includes(i)).map(i => V[s.reparto[i]]); },
    acciones(st, c, r) { const n = this.valores(c).length, cerradas = n - st.abiertas.length - (st.propia >= 0 ? 1 : 0); return [{ id: 'llamar', label: 'Llamada de la banca', activo: !st.fin && st.propia >= 0 && st.oferta === null && st.abiertas.length > 0 }, { id: 'trato', label: '✓ Trato', estilo: 'oro', activo: st.oferta !== null && !st.fin }, { id: 'noTrato', label: '✗ No hay trato', estilo: 'rosa', activo: st.oferta !== null && !st.fin }, { id: 'abrirPropia', label: 'Abrir su caja', activo: st.propia >= 0 && !st.abiertas.includes(st.propia) && (st.fin || cerradas <= 1) }]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], V = this.valores(ctx.contenido), r = ctx.reglas;
      if (s.reparto.length !== V.length) return { estado: this.init(ctx.contenido, r), eventos: [] };
      const media = () => { const R = this.restantes(s, V); return R.length ? R.reduce((a, b) => a + b, 0) / R.length : 0; };
      if (a === 'elegir' && s.propia < 0) { const i = Number(args.i); if (i >= 0 && i < V.length) { s.propia = i; ev.push({ tipo: 'elige', i }); } }
      else if (a === 'abrir' && s.propia >= 0 && s.oferta === null) {
        const i = Number(args.i); if (i >= 0 && i < V.length && i !== s.propia && !s.abiertas.includes(i)) {
          s.abiertas.push(i); ev.push({ tipo: 'abre', i, v: V[s.reparto[i]] });
          const cada = Math.max(1, num(r.ofertaCada, 3)), cerradas = V.length - s.abiertas.length - 1;
          if (!s.fin && cerradas > 0 && s.abiertas.length % cada === 0) { s.oferta = Math.round(media() * num(r.factor, 0.6)); s.ofertas.push(s.oferta); ev.push({ tipo: 'llama', v: s.oferta }); }
        }
      }
      else if (a === 'llamar' && s.oferta === null && !s.fin && s.propia >= 0) { s.oferta = Math.round(media() * num(r.factor, 0.6)); s.ofertas.push(s.oferta); ev.push({ tipo: 'llama', v: s.oferta }); }
      else if (a === 'trato' && s.oferta !== null && !s.fin) { s.trato = s.oferta; s.fin = true; ev.push({ tipo: 'trato', v: s.oferta }); if (r.sumar) ev.push({ tipo: '_puntosTurno', delta: s.oferta }); s.oferta = null; }
      else if (a === 'noTrato' && s.oferta !== null) { s.oferta = null; ev.push({ tipo: 'noTrato' }); }
      else if (a === 'cambiar' && s.propia >= 0 && !s.fin) { const otra = s.reparto.map((v, i) => i).find(i => i !== s.propia && !s.abiertas.includes(i)); if (otra !== undefined && V.length - s.abiertas.length === 2) { s.propia = otra; ev.push({ tipo: 'cambio' }); } }
      else if (a === 'abrirPropia' && s.propia >= 0 && !s.abiertas.includes(s.propia)) { s.abiertas.push(s.propia); const v = V[s.reparto[s.propia]]; ev.push({ tipo: 'final', v }); if (!s.fin) { s.fin = true; if (r.sumar) ev.push({ tipo: '_puntosTurno', delta: v }); } }
      else if (a === 'reiniciar') return { estado: this.init(ctx.contenido, r), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 18 ---------------------------------------------------------------- */
  M.bomba = {
    nombre: 'Bomba de relojería',
    descripcion: 'Una bomba con un tiempo secreto pasa de mano en mano: quien la tiene responde y, si acierta, se la pasa al siguiente. Explota cuando menos se espera.',
    como: 'La patata caliente',
    campos: [{ k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }],
    ayudaContenido: 'Una fila por pregunta (rápidas). El tiempo de la bomba es al azar entre el mínimo y el máximo y nadie lo ve.',
    reglas: [{ k: 'minimo', label: 'Segundos mínimos', tipo: 'numero', def: 20 }, { k: 'maximo', label: 'Segundos máximos', tipo: 'numero', def: 60 }, { k: 'penal', label: 'Puntos que pierde a quien le explota', tipo: 'numero', def: 50 }, { k: 'semilla', label: 'Semilla', tipo: 'numero', def: 7 }],
    eventos: { enciende: 'Se enciende la mecha', pasa: 'Pasa la bomba', fallo: 'Fallo (se la queda)', explota: '¡Explota!', cambio: 'Siguiente pregunta' },
    sonidos: { enciende: 'synth:encendido', pasa: 'synth:whoosh', fallo: 'synth:error', explota: 'synth:impacto', cambio: 'ninguno' },
    init() { return { idx: 0, portador: 0, corriendo: false, finEn: 0, restante: 0, ronda: 0, explotado: -1 }; },
    acciones(st) { return [{ id: 'encender', label: st.restante > 0 ? '▶ Seguir' : '💣 Encender', estilo: 'rosa', activo: !st.corriendo && st.explotado < 0 }, { id: 'acierto', label: '✓ Acierto: pasa', estilo: 'oro', activo: st.corriendo }, { id: 'fallo', label: '✗ Fallo', activo: st.corriendo }, { id: 'pausar', label: '❚❚ Pausa', activo: st.corriendo }, { id: 'nueva', label: 'Bomba nueva', activo: st.explotado >= 0 }]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, ahora = ctx.ahora || Date.now(), n = Math.max(1, (ctx.jugadores || []).length);
      let programar = null;
      const sigPregunta = () => { if (items.length) { s.idx = (s.idx + 1) % items.length; ev.push({ tipo: 'cambio', idx: s.idx }); } };
      if (a === 'encender' && !s.corriendo && s.explotado < 0) {
        if (!(s.restante > 0)) { const rnd = mulberry32(num(r.semilla, 7) * 997 + s.ronda * 7919)(), mn = Math.max(0.2, num(r.minimo, 20)), mx = Math.max(mn, num(r.maximo, 60)); s.restante = mn + rnd * (mx - mn); ev.push({ tipo: 'enciende' }); }
        s.corriendo = true; s.finEn = ahora + s.restante * 1000; programar = { en: s.restante * 1000 + 20, accion: 'boom' };
      }
      else if (a === 'pausar' && s.corriendo) { s.restante = Math.max(0.5, (s.finEn - ahora) / 1000); s.corriendo = false; s.finEn = 0; }
      else if (a === 'acierto' && s.corriendo) { s.portador = (s.portador + 1) % n; ev.push({ tipo: 'pasa', j: s.portador }); sigPregunta(); }
      else if (a === 'fallo' && s.corriendo) { ev.push({ tipo: 'fallo', j: s.portador }); sigPregunta(); }
      else if (a === 'boom' && s.corriendo && ahora >= s.finEn - 60) { s.corriendo = false; s.finEn = 0; s.restante = 0; s.explotado = s.portador; ev.push({ tipo: 'explota', j: s.portador }); if (num(r.penal)) ev.push({ tipo: '_puntos', j: s.portador, delta: -num(r.penal) }); }
      else if (a === 'nueva' && s.explotado >= 0) { s.ronda++; s.explotado = -1; s.restante = 0; s.portador = (s.portador + 1) % n; sigPregunta(); }
      else if (a === 'portador') { const j = Number(args.j); if (j >= 0 && j < n) s.portador = j; }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev, programar };
    },
    retomar(s, ctx) { if (!s.corriendo) return null; return { en: Math.max(0, s.finEn - (ctx.ahora || Date.now())) + 20, accion: 'boom' }; }
  };

  /* 19 ---------------------------------------------------------------- */
  M.tresenraya = {
    nombre: 'Tres en raya de preguntas',
    descripcion: 'Un tablero de 3 × 3: cada casilla esconde una pregunta. Si aciertas, pones tu ficha. Gana quien hace tres en raya.',
    como: 'Tres en raya',
    campos: [{ k: 'tema', label: 'Tema de la casilla', tipo: 'texto' }, { k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }],
    ayudaContenido: 'Nueve filas, una por casilla (de izquierda a derecha y de arriba abajo). Juegan los dos primeros jugadores.',
    reglas: [{ k: 'robo', label: 'Si falla, la casilla es del rival', tipo: 'bool', def: false }, { k: 'puntos', label: 'Puntos para el ganador', tipo: 'numero', def: 100 }],
    eventos: { abre: 'Se abre una casilla', ficha: 'Se pone una ficha', fallo: 'Fallo', raya: '¡Tres en raya!', empate: 'Tablas', cambio: 'Cambio de turno' },
    sonidos: { abre: 'synth:whoosh', ficha: 'synth:impacto', fallo: 'synth:error', raya: 'synth:fanfarria', empate: 'synth:bocina', cambio: 'ninguno' },
    LINEAS: [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]],
    init() { return { c: Array(9).fill(-1), abierta: -1, t: 0, ganador: -1, linea: null, tablas: false }; },
    acciones(st) { const ab = st.abierta >= 0; return [{ id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: ab }, { id: 'fallo', label: '✗ Fallo', estilo: 'rosa', activo: ab }, { id: 'cerrar', label: 'Cerrar pregunta', activo: ab }]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], r = ctx.reglas, fin = s.ganador >= 0 || s.tablas;
      const comprobar = () => { for (const L of this.LINEAS) { const v = s.c[L[0]]; if (v >= 0 && L.every(i => s.c[i] === v)) { s.ganador = v; s.linea = L; ev.push({ tipo: 'raya', j: v }); if (num(r.puntos)) ev.push({ tipo: '_puntos', j: v, delta: num(r.puntos) }); return; } } if (s.c.every(x => x >= 0)) { s.tablas = true; ev.push({ tipo: 'empate' }); } };
      const turno = () => { s.t = 1 - s.t; ev.push({ tipo: 'cambio', j: s.t }); };
      if (a === 'abrir' && !fin) { const i = Number(args.i); if (i >= 0 && i < 9 && s.c[i] < 0) { s.abierta = i; ev.push({ tipo: 'abre', i }); } }
      else if (a === 'acierto' && s.abierta >= 0) { s.c[s.abierta] = s.t; ev.push({ tipo: 'ficha', i: s.abierta, j: s.t }); s.abierta = -1; comprobar(); if (s.ganador < 0 && !s.tablas) turno(); }
      else if (a === 'fallo' && s.abierta >= 0) { ev.push({ tipo: 'fallo', j: s.t }); if (r.robo) { s.c[s.abierta] = 1 - s.t; ev.push({ tipo: 'ficha', i: s.abierta, j: 1 - s.t }); } s.abierta = -1; comprobar(); if (s.ganador < 0 && !s.tablas) turno(); }
      else if (a === 'cerrar') s.abierta = -1;
      else if (a === 'turno') s.t = Number(args.j) === 1 ? 1 : 0;
      else if (a === 'vaciar') { const i = Number(args.i); if (i >= 0 && i < 9) { s.c[i] = -1; s.ganador = -1; s.linea = null; s.tablas = false; } }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 20 ---------------------------------------------------------------- */
  M.flota = {
    nombre: 'Hundir la flota',
    descripcion: 'Una cuadrícula con barcos escondidos. Cada pregunta acertada da un disparo: agua, tocado o hundido. Gana quien más barcos toca.',
    como: 'Batalla naval',
    campos: [{ k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }],
    ayudaContenido: 'Las preguntas se van alternando. Los barcos se colocan solos al azar (cambia la semilla para otro reparto).',
    reglas: [{ k: 'lado', label: 'Tamaño del tablero (casillas por lado)', tipo: 'numero', def: 7 }, { k: 'barcos', label: 'Barcos (largos separados por comas)', tipo: 'texto', def: '4, 3, 3, 2, 2' }, { k: 'puntosTocado', label: 'Puntos por tocado', tipo: 'numero', def: 10 }, { k: 'puntosHundido', label: 'Puntos extra por hundido', tipo: 'numero', def: 20 }, { k: 'semilla', label: 'Semilla de los barcos', tipo: 'numero', def: 11 }],
    eventos: { disparo: 'Disparo concedido', agua: 'Agua', tocado: 'Tocado', hundido: 'Hundido', fallo: 'Pregunta fallada', fin: 'Flota hundida', cambio: 'Siguiente pregunta' },
    sonidos: { disparo: 'synth:encendido', agua: 'synth:whoosh', tocado: 'synth:impacto', hundido: 'synth:fanfarria', fallo: 'synth:error', fin: 'synth:fanfarria', cambio: 'ninguno' },
    colocar: colocarBarcos,
    init() { return { idx: 0, tiros: {}, disparos: 0, fin: false, por: {} }; },
    acciones(st, c) { return [{ id: 'acierto', label: '✓ Acierto: dispara', estilo: 'oro', activo: !st.fin }, { id: 'fallo', label: '✗ Fallo', estilo: 'rosa', activo: !st.fin }, { id: 'mostrarBarcos', label: 'Enseñar los barcos', activo: !st.fin }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, { L, B } = this.colocar(r);
      const sigPregunta = () => { if (items.length) { s.idx = (s.idx + 1) % items.length; ev.push({ tipo: 'cambio', idx: s.idx }); } };
      if (a === 'acierto' && !s.fin) { s.disparos++; ev.push({ tipo: 'disparo' }); }
      else if (a === 'fallo' && !s.fin) { ev.push({ tipo: 'fallo' }, { tipo: '_siguienteTurno' }); sigPregunta(); }
      else if (a === 'disparar' && !s.fin) {
        const c = Number(args.c); if (!(c >= 0 && c < L * L) || s.tiros[c]) return { estado: s, eventos: ev };
        if (s.disparos > 0) s.disparos--;
        const b = B.findIndex(x => x.includes(c));
        if (b < 0) { s.tiros[c] = 'a'; ev.push({ tipo: 'agua', c }, { tipo: '_siguienteTurno' }); }
        else { s.tiros[c] = 't'; ev.push({ tipo: 'tocado', c }); if (num(r.puntosTocado)) ev.push({ tipo: '_puntosTurno', delta: num(r.puntosTocado) });
          if (B[b].every(x => s.tiros[x])) { B[b].forEach(x => s.tiros[x] = 'h'); ev.push({ tipo: 'hundido', b }); if (num(r.puntosHundido)) ev.push({ tipo: '_puntosTurno', delta: num(r.puntosHundido) }); }
          if (B.every(x => x.every(y => s.tiros[y]))) { s.fin = true; ev.push({ tipo: 'fin' }); } }
        sigPregunta();
      }
      else if (a === 'mostrarBarcos' && !s.fin) { s.fin = true; ev.push({ tipo: 'fin' }); }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, () => { });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 21 ---------------------------------------------------------------- */
  M.riesgo = {
    nombre: 'Escalera de riesgo',
    descripcion: 'Cada acierto sube el bote (10, 20, 40, 80…). El concursante puede plantarse y guardarlo, o seguir: un fallo y lo pierde todo.',
    como: 'Doble o nada',
    campos: [{ k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }],
    ayudaContenido: 'Una fila por pregunta; se van usando en orden.',
    reglas: [{ k: 'escalones', label: 'Valor de cada escalón (separados por comas)', tipo: 'texto', def: '10, 20, 40, 80, 160, 320, 640' }, { k: 'pasarTurno', label: 'Al plantarse o fallar, turno para el siguiente', tipo: 'bool', def: true }],
    eventos: { sube: 'Sube el bote', planta: 'Se planta', pierde: 'Lo pierde todo', tope: 'Llega arriba del todo', cambio: 'Siguiente pregunta' },
    sonidos: { sube: 'synth:brillo', planta: 'synth:fanfarria', pierde: 'synth:error', tope: 'synth:impacto', cambio: 'ninguno', suspense: 'synth:redoble' },
    escalones(r) { return String(r.escalones || '').split(/[,;\s]+/).map(Number).filter(x => isFinite(x) && x > 0); },
    init() { return { idx: 0, nivel: 0, ultimo: null }; },
    acciones(st, c, r) { return [{ id: 'acierto', label: '✓ Acierto: sube', estilo: 'oro', activo: st.nivel < this.escalones(r).length }, { id: 'fallo', label: '✗ Fallo: lo pierde', estilo: 'rosa', activo: st.nivel > 0 || true }, { id: 'plantarse', label: 'Se planta', activo: st.nivel > 0 }]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, E = this.escalones(r), bote = () => E[s.nivel - 1] || 0;
      const sig = () => { if (items.length) { s.idx = (s.idx + 1) % items.length; ev.push({ tipo: 'cambio', idx: s.idx }); } };
      if (a === 'acierto' && s.nivel < E.length) { s.nivel++; ev.push({ tipo: 'sube', nivel: s.nivel }); sig(); if (s.nivel === E.length) { ev.push({ tipo: 'tope' }); s.ultimo = { tipo: 'planta', v: bote() }; ev.push({ tipo: '_puntosTurno', delta: bote() }); s.nivel = 0; if (r.pasarTurno !== false) ev.push({ tipo: '_siguienteTurno' }); } }
      else if (a === 'fallo') { s.ultimo = { tipo: 'pierde', v: bote() }; s.nivel = 0; ev.push({ tipo: 'pierde' }); sig(); if (r.pasarTurno !== false) ev.push({ tipo: '_siguienteTurno' }); }
      else if (a === 'plantarse' && s.nivel > 0) { s.ultimo = { tipo: 'planta', v: bote() }; ev.push({ tipo: 'planta' }, { tipo: '_puntosTurno', delta: bote() }); s.nivel = 0; sig(); if (r.pasarTurno !== false) ev.push({ tipo: '_siguienteTurno' }); }
      else if (a === 'saltar') sig();
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 22 ---------------------------------------------------------------- */
  M.dados = {
    nombre: 'Dados',
    descripcion: 'Se tiran los dados en pantalla: la suma son los puntos que vale la pregunta y, si quieres, el primer dado elige la categoría.',
    como: 'Tira los dados',
    campos: [{ k: 'categoria', label: 'Categoría (número del 1 al 6, o nombre)', tipo: 'texto' }, { k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }],
    ayudaContenido: 'Si pones las categorías en las reglas (1=Historia, 2=Deportes…), el primer dado decide de qué categoría es la pregunta. Si no, van en orden.',
    reglas: [{ k: 'dados', label: 'Número de dados (1 a 3)', tipo: 'numero', def: 2 }, { k: 'multiplicador', label: 'Puntos = suma × ', tipo: 'numero', def: 10 }, { k: 'caras', label: 'Categorías por cara (p. ej. 1=Historia, 2=Deportes; vacío = sin categorías)', tipo: 'texto', def: '' }, { k: 'semilla', label: 'Semilla', tipo: 'numero', def: 3 }],
    eventos: { tirada: 'Se tiran los dados', pregunta: 'Sale la pregunta', acierto: 'Acierto', fallo: 'Fallo', cambio: 'Nueva tirada' },
    sonidos: { tirada: 'synth:redoble', pregunta: 'synth:whoosh', acierto: 'synth:fanfarria', fallo: 'synth:error', cambio: 'ninguno' },
    caras(r) { const o = {}; String(r.caras || '').split(/[,;\n]/).forEach(p => { const m = /^\s*([1-6])\s*[=:]\s*(.+)$/.exec(p); if (m) o[m[1]] = m[2].trim(); }); return o; },
    init() { return { n: 0, tirada: [], idx: -1, valor: 0, fase: 'tirar', usadas: [] }; },
    acciones(st) { return [{ id: 'tirar', label: '🎲 Tirar', estilo: 'rosa', activo: st.fase !== 'tirando' }, { id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: st.fase === 'pregunta' }, { id: 'fallo', label: '✗ Fallo', activo: st.fase === 'pregunta' }]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas;
      if (a === 'tirar') {
        const nd = Math.max(1, Math.min(3, num(r.dados, 2))), rnd = mulberry32(num(r.semilla, 3) * 1009 + s.n * 7919 + 1); s.n++;
        s.tirada = Array.from({ length: nd }, () => 1 + Math.floor(rnd() * 6)); s.valor = s.tirada.reduce((a, b) => a + b, 0) * num(r.multiplicador, 10);
        const C = this.caras(r), cat = C[String(s.tirada[0])];
        const libres = items.map((x, i) => i).filter(i => !s.usadas.includes(i)), elegibles = cat ? libres.filter(i => String(items[i].categoria || '').trim().toLowerCase() === cat.toLowerCase() || String(items[i].categoria || '').trim() === String(s.tirada[0])) : libres;
        s.idx = (elegibles.length ? elegibles : libres)[0] ?? -1; if (s.idx >= 0) s.usadas.push(s.idx);
        s.fase = 'pregunta'; ev.push({ tipo: 'tirada', d: s.tirada }, { tipo: 'pregunta' });
      }
      else if (a === 'acierto' && s.fase === 'pregunta') { s.fase = 'resuelta'; s.ok = true; ev.push({ tipo: 'acierto' }); if (s.valor) ev.push({ tipo: '_puntosTurno', delta: s.valor }); }
      else if (a === 'fallo' && s.fase === 'pregunta') { s.fase = 'resuelta'; s.ok = false; ev.push({ tipo: 'fallo' }); }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 23 ---------------------------------------------------------------- */
  M.encuesta = {
    nombre: 'Encuesta en directo',
    descripcion: 'El público vota desde el móvil y los concursantes intentan adivinar qué porcentaje ha elegido una opción. Gana quien más se acerca.',
    como: '¿Qué ha votado el público?',
    campos: [{ k: 'pregunta', label: 'Pregunta para el público', tipo: 'texto' }, { k: 'opciones', label: 'Opciones (una por línea, 2 a 6)', tipo: 'area' }],
    ayudaContenido: 'Los concursantes adivinan el porcentaje de la PRIMERA opción. Se usa la votación del público (QR de «votar»).',
    reglas: [{ k: 'puntos', label: 'Puntos para el más cercano', tipo: 'numero', def: 50 }, { k: 'exacto', label: 'Extra si lo clava (±1 %)', tipo: 'numero', def: 50 }],
    eventos: { abre: 'Se abre la votación', cierra: 'Se cierra la votación', apuesta: 'Un concursante dice su porcentaje', revela: 'Se revela el resultado', cambio: 'Siguiente encuesta' },
    sonidos: { abre: 'synth:campanilla', cierra: 'synth:tic', apuesta: 'synth:tic', revela: 'synth:fanfarria', cambio: 'synth:whoosh', suspense: 'synth:redoble' },
    init() { return { idx: 0, fase: 'preparada', apuestas: {}, real: null, ganadores: [] }; },
    acciones(st, c) { return [{ id: 'abrir', label: 'Abrir votación', estilo: 'rosa', activo: st.fase === 'preparada' }, { id: 'cerrar', label: 'Cerrar votación', activo: st.fase === 'votando' }, { id: 'revelar', label: 'Revelar', estilo: 'oro', activo: st.fase === 'cerrada' || st.fase === 'votando' }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], it = items[s.idx] || {}, r = ctx.reglas, op = lineas(it.opciones).slice(0, 6);
      if (a === 'abrir' && s.fase === 'preparada' && op.length >= 2) { s.fase = 'votando'; ev.push({ tipo: '_votacion', a: 'abrir', pregunta: it.pregunta || '', opciones: op }, { tipo: 'abre' }); }
      else if (a === 'cerrar' && s.fase === 'votando') { s.fase = 'cerrada'; ev.push({ tipo: '_votacion', a: 'cerrar' }, { tipo: 'cierra' }); }
      else if (a === 'apuesta' && s.fase !== 'revelada') { const j = Number(args.j), v = num(args.v, NaN); if (j >= 0 && isFinite(v)) { s.apuestas[j] = Math.max(0, Math.min(100, v)); ev.push({ tipo: 'apuesta', j }); } }
      else if (a === 'revelar' && ['votando', 'cerrada'].includes(s.fase)) {
        if (s.fase === 'votando') ev.push({ tipo: '_votacion', a: 'cerrar' });
        const V = ctx.votacion || {}, tot = V.total || 0; s.real = tot ? Math.round(1000 * (V.votos || [])[0] / tot) / 10 : 0; s.votos = (V.votos || []).slice(); s.total = tot; s.fase = 'revelada';
        const d = Object.entries(s.apuestas).map(([j, v]) => [Number(j), Math.abs(v - s.real)]); const min = d.length ? Math.min(...d.map(x => x[1])) : 0;
        s.ganadores = d.filter(x => Math.abs(x[1] - min) < 0.001).map(x => x[0]); ev.push({ tipo: 'revela' });
        s.ganadores.forEach(j => { if (num(r.puntos)) ev.push({ tipo: '_puntos', j, delta: num(r.puntos) }); if (min <= 1 && num(r.exacto)) ev.push({ tipo: '_puntos', j, delta: num(r.exacto) }); });
      }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { Object.assign(x, { fase: 'preparada', apuestas: {}, real: null, ganadores: [] }); });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 24 ---------------------------------------------------------------- */
  M.publico = {
    nombre: 'El público contra el concursante',
    descripcion: 'Concursante y público responden la misma pregunta: el público, desde el móvil. Se compara quién acierta más a lo largo de la ronda.',
    como: '¿Sabes más que el público?',
    campos: [{ k: 'pregunta', label: 'Pregunta', tipo: 'texto' }, { k: 'a', label: 'A', tipo: 'texto' }, { k: 'b', label: 'B', tipo: 'texto' }, { k: 'c', label: 'C', tipo: 'texto' }, { k: 'd', label: 'D', tipo: 'texto' }, { k: 'correcta', label: 'Correcta', tipo: 'select', opciones: [['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']], def: 'a' }],
    ayudaContenido: 'Una fila por pregunta. El público vota con el QR de «votar» (la votación se abre sola). Gana la pregunta el público si la mayoría acierta.',
    reglas: [{ k: 'puntos', label: 'Puntos al concursante por acierto', tipo: 'numero', def: 10 }],
    eventos: { pregunta: 'Sale la pregunta y se abre la votación', elegida: 'El concursante responde', revela: 'Se revela', ganaConcursante: 'Punto para el concursante', ganaPublico: 'Punto para el público', cambio: 'Siguiente' },
    sonidos: { pregunta: 'synth:campanilla', elegida: 'synth:encendido', revela: 'synth:impacto', ganaConcursante: 'synth:fanfarria', ganaPublico: 'synth:fanfarria', cambio: 'ninguno', suspense: 'synth:redoble' },
    init() { return { idx: 0, fase: 'oculta', elegida: null, marcador: [0, 0], ult: null }; },
    acciones(st, c) { return [{ id: 'mostrar', label: 'Mostrar y abrir votación', estilo: 'rosa', activo: st.fase === 'oculta' }, { id: 'revelar', label: 'Cerrar y revelar', estilo: 'oro', activo: st.fase === 'abierta' || st.fase === 'elegida' }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], q = items[s.idx] || {}, op = opcionesABCD(q);
      if (a === 'mostrar' && s.fase === 'oculta' && op.length >= 2) { s.fase = 'abierta'; ev.push({ tipo: '_votacion', a: 'abrir', pregunta: q.pregunta || '', opciones: op.map(k => `${k.toUpperCase()}: ${q[k]}`) }, { tipo: 'pregunta' }); }
      else if (a === 'elegir' && ['abierta', 'elegida'].includes(s.fase) && op.includes(args.k)) { s.elegida = args.k; s.fase = 'elegida'; ev.push({ tipo: 'elegida', k: args.k }); }
      else if (a === 'revelar' && ['abierta', 'elegida'].includes(s.fase)) {
        ev.push({ tipo: '_votacion', a: 'cerrar' }); const V = ctx.votacion || {}, tot = V.total || 0, kc = op.indexOf(q.correcta || 'a'), pct = tot ? Math.round(100 * ((V.votos || [])[kc] || 0) / tot) : 0;
        const okC = s.elegida === (q.correcta || 'a'), okP = pct > 50; s.fase = 'revelada'; s.ult = { okC, okP, pct, votos: (V.votos || []).slice(), total: tot };
        if (okC) { s.marcador[0]++; ev.push({ tipo: 'ganaConcursante' }); if (num(ctx.reglas.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(ctx.reglas.puntos) }); }
        if (okP) { s.marcador[1]++; ev.push({ tipo: 'ganaPublico' }); }
        ev.push({ tipo: 'revela', k: q.correcta || 'a' });
      }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.fase = 'oculta'; x.elegida = null; x.ult = null; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* 25 ---------------------------------------------------------------- */
  M.mimica = {
    nombre: 'Mímica o dibujo',
    descripcion: 'Un concursante representa una palabra con gestos o dibujándola, y los demás pulsan para adivinarla. La palabra solo la ven realización y quien actúa (en la pantalla del presentador).',
    como: 'Adivina el dibujo / Mímica',
    campos: [{ k: 'palabra', label: 'Palabra o película', tipo: 'texto' }, { k: 'categoria', label: 'Categoría', tipo: 'texto' }],
    ayudaContenido: 'Una fila por palabra. Quien actúa va rotando. Usa los pulsadores para saber quién responde primero.',
    reglas: [{ k: 'segundos', label: 'Segundos por palabra', tipo: 'numero', def: 60 }, { k: 'puntos', label: 'Puntos para quien acierta', tipo: 'numero', def: 20 }, { k: 'puntosActor', label: 'Puntos para quien actúa', tipo: 'numero', def: 10 }],
    eventos: { empieza: 'Empieza la palabra', acierto: 'La adivinan', pasa: 'Se pasa', cambio: 'Siguiente palabra' },
    sonidos: { empieza: 'synth:encendido', acierto: 'synth:fanfarria', pasa: 'synth:whoosh', cambio: 'synth:whoosh' },
    init() { return { idx: 0, actor: 0, fase: 'lista' }; },
    acciones(st, c) { return [{ id: 'empezar', label: '▶ Empezar', estilo: 'rosa', activo: st.fase === 'lista' }, { id: 'acierto', label: '✓ Acierto (quien tiene turno)', estilo: 'oro', activo: st.fase === 'jugando' }, { id: 'pasar', label: 'Pasa', activo: st.fase === 'jugando' }, ...navBotones(st, (c.items || []).length)]; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, n = Math.max(1, (ctx.jugadores || []).length);
      if (a === 'empezar' && s.fase === 'lista') { s.fase = 'jugando'; ev.push({ tipo: 'empieza' }, { tipo: '_crono', a: 'reiniciar', segundos: num(r.segundos, 60) }, { tipo: '_crono', a: 'visible', v: true }, { tipo: '_crono', a: 'iniciar' }); }
      else if (a === 'acierto' && s.fase === 'jugando') { s.fase = 'acertada'; ev.push({ tipo: 'acierto' }, { tipo: '_crono', a: 'pausar' }); if (num(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: num(r.puntos) }); if (num(r.puntosActor)) ev.push({ tipo: '_puntos', j: s.actor, delta: num(r.puntosActor) }); }
      else if (a === 'pasar' && s.fase === 'jugando') { s.fase = 'pasada'; ev.push({ tipo: 'pasa' }, { tipo: '_crono', a: 'pausar' }); }
      else if (a === 'actor') { const j = Number(args.j); if (j >= 0 && j < n) s.actor = j; }
      else if (NAV.includes(a)) { const antes = s.idx; if (navegar(s, a, args, items.length, ev, x => { x.fase = 'lista'; })) { if (a === 'siguiente' || s.idx > antes) s.actor = (s.actor + 1) % n; } }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };


  /* 3.13 · «Cuanto más rara, mejor»: respuestas con premio según lo poco que se digan (al estilo de Krillion) ------------- */
  const NIVELES = [10, 25, 50, 75, 100];
  const nivelDe = p => NIVELES.reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) ? b : a, 10);
  const respuestasRara = t => lineas(t).map(l => { const m = /^(.*?)(?:\s*[=:|]\s*|\s+)(\d{1,4})\s*$/.exec(l); return m ? { r: m[1].trim(), p: Number(m[2]) } : { r: l.trim(), p: 10 }; }).filter(x => x.r).slice(0, 40);
  const normR = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(el|la|los|las|un|una|unos|unas) /, '');
  const formasR = r => String(r).split(/\s*\/\s*/).map(normR).filter(Boolean);
  M.rara = {
    nombre: 'Cuanto más rara, mejor',
    descripcion: 'Una pregunta con muchas respuestas válidas. Las que dice todo el mundo valen poco; las raras, muchísimo. Contra el reloj, y cada respuesta que no vale quita segundos.',
    como: 'Krillion',
    campos: [{ k: 'pregunta', label: 'Pregunta («Di una fruta»)', tipo: 'texto' }, { k: 'respuestas', label: 'Respuestas válidas, una por línea: respuesta = puntos (10 la más dicha … 100 la más rara). Otras formas con /', tipo: 'area' }],
    ayudaContenido: 'Una fila por pregunta. En «Respuestas», una por línea con sus puntos: «Manzana = 10», «Fresa / Frutilla = 25», «Pitahaya = 100». Los puntos van de 10 (la que diría cualquiera) a 100 (casi nadie la dice); en pantalla se ven como profundidad: 100 puntos = 1000 metros.',
    reglas: [{ k: 'segundos', label: 'Segundos por pregunta', tipo: 'numero', def: 25 }, { k: 'penalizacion', label: 'Segundos que resta una respuesta que no vale', tipo: 'numero', def: 3 }, { k: 'porJugador', label: 'Respuestas por jugador y pregunta (0 = sin límite)', tipo: 'numero', def: 0 }, { k: 'multiplicador', label: 'Multiplicador de puntos', tipo: 'numero', def: 1 }],
    eventos: { empieza: 'Empieza la pregunta', acierto: 'Respuesta válida', profunda: 'Respuesta muy rara (75 o más)', fallo: 'Respuesta que no vale', repetida: 'Respuesta ya dicha', fin: 'Se acaba la pregunta', cambio: 'Siguiente pregunta' },
    sonidos: { empieza: 'synth:entrada', acierto: 'synth:ding', profunda: 'synth:fanfarria', fallo: 'synth:error', repetida: 'synth:tic', fin: 'synth:whoosh', cambio: 'synth:whoosh' },
    respuestas: respuestasRara, nivelDe, formas: formasR,
    init() { return { idx: 0, fase: 'lista', dichas: [], fallos: [] }; },
    acciones(st, c) {
      const n = (c.items || []).length, sg = st.sugerida;
      // 3.17 (PL-018): lo que se escribe solo se SUGIERE; la respuesta la da por buena (o no) el operador
      const conf = sg ? [{ id: 'confirmar', label: `✓ Vale: «${String(sg.dicho || '').slice(0, 24)}» = ${String(sg.r || '').slice(0, 24)}`, estilo: 'oro', activo: true }, { id: 'descartar', label: '✗ No vale', activo: true }] : [];
      return [...conf, { id: 'empezar', label: '▶ Empezar', estilo: 'rosa', activo: st.fase === 'lista' }, { id: 'terminar', label: 'Enseñar todas', estilo: 'oro', activo: st.fase !== 'fin' }, ...navBotones(st, n)];
    },
    alAcabarTiempo(st) { if (st.fase !== 'jugando') return null; const s = clone(st); s.fase = 'fin'; delete s.sugerida; return { estado: s, eventos: [{ tipo: 'fin' }] }; },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], it = items[s.idx] || {}, L = respuestasRara(it.respuestas), r = ctx.reglas || {};
      const mult = num(r.multiplicador, 1) || 1;
      const dar = (i, quien, chat) => {
        if (s.fase === 'fin' || !(i >= 0 && i < L.length)) return;
        if (s.dichas.some(d => d.i === i)) { ev.push({ tipo: 'repetida', i }); return; }
        const p = Math.round(L[i].p * mult); s.dichas.push({ i, p, quien: String(quien || '').slice(0, 40), chat: !!chat });
        ev.push({ tipo: 'acierto', i, p, nivel: nivelDe(L[i].p) }); if (L[i].p >= 75) ev.push({ tipo: 'profunda', i });
        if (!chat) ev.push({ tipo: '_puntosTurno', delta: p });
        if (s.dichas.length >= L.length) { s.fase = 'fin'; ev.push({ tipo: 'fin' }, { tipo: '_crono', a: 'pausar' }); }
      };
      if (a === 'empezar' && s.fase === 'lista') { s.fase = 'jugando'; ev.push({ tipo: 'empieza' }, { tipo: '_crono', a: 'reiniciar', segundos: num(r.segundos, 25) }, { tipo: '_crono', a: 'visible', v: true }, { tipo: '_crono', a: 'iniciar' }); }
      else if (a === 'responder') { if (s.fase === 'lista') s.fase = 'jugando'; dar(Number(args.i), args.quien, args.chat); }
      else if (a === 'texto') {
        const t = normR(args.texto); if (!t || s.fase === 'fin') return { estado: s, eventos: ev };
        if (s.fase === 'lista') s.fase = 'jugando';
        const i = L.findIndex(x => formasR(x.r).includes(t));
        if (i >= 0 && args.chat) dar(i, args.quien, args.chat);
        else if (i >= 0) { if (s.dichas.some(d => d.i === i)) ev.push({ tipo: 'repetida', i }); else s.sugerida = { i, r: L[i].r, dicho: String(args.texto).slice(0, 40), quien: String(args.quien || '').slice(0, 40) }; }
        else if (!args.chat) { s.fallos = s.fallos.concat(String(args.texto).slice(0, 40)).slice(-12); ev.push({ tipo: 'fallo', texto: String(args.texto).slice(0, 40) }); if (num(r.penalizacion, 3) > 0) ev.push({ tipo: '_crono', a: 'restar', segundos: num(r.penalizacion, 3) }); }
      }
      else if (a === 'confirmar' && s.sugerida) { const g = s.sugerida; delete s.sugerida; dar(g.i, g.quien, false); }
      else if (a === 'descartar' && s.sugerida) { const g = s.sugerida; delete s.sugerida; s.fallos = s.fallos.concat(g.dicho).slice(-12); ev.push({ tipo: 'fallo', texto: g.dicho }); if (num(r.penalizacion, 3) > 0) ev.push({ tipo: '_crono', a: 'restar', segundos: num(r.penalizacion, 3) }); }
      else if (a === 'quitar') { const i = Number(args.i); s.dichas = s.dichas.filter(d => d.i !== i); if (s.fase === 'fin') s.fase = 'jugando'; }
      else if (a === 'terminar' && s.fase !== 'fin') { s.fase = 'fin'; ev.push({ tipo: 'fin' }, { tipo: '_crono', a: 'pausar' }); }
      else if (NAV.includes(a)) navegar(s, a, args, items.length, ev, x => { x.fase = 'lista'; x.dichas = []; x.fallos = []; delete x.sugerida; });
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  };

  /* ------------------------------ Ejemplos ------------------------------ */
  const E = {
    cadena: { items: [] },
    hueco: { items: [{ frase: 'Más vale [tarde] que nunca', categoria: 'Refranes' }, { frase: 'A quien madruga, Dios le [ayuda]', categoria: 'Refranes' }, { frase: 'En casa del herrero, cuchillo de [palo]', categoria: 'Refranes' }, { frase: 'No por mucho madrugar amanece más [temprano]', categoria: 'Refranes' }] },
    categorias: { items: [{ categoria: 'Ríos de España', ejemplos: 'Ebro\nTajo\nDuero\nGuadalquivir\nGuadiana\nMiño\nJúcar\nSegura\nLlobregat' }, { categoria: 'Deportes con pelota', ejemplos: 'Fútbol\nBaloncesto\nBalonmano\nTenis\nPádel\nVoleibol\nRugby\nGolf\nWaterpolo' }, { categoria: 'Cosas que hay en una cocina', ejemplos: 'Nevera\nHorno\nSartén\nCuchara\nMicroondas\nFregadero' }] },
    intruso: { items: [{ a: 'Mercurio', b: 'Venus', c: 'Plutón', d: 'Marte', intruso: 'c', explicacion: 'Plutón ya no se considera planeta' }, { a: 'Tenis', b: 'Pádel', c: 'Bádminton', d: 'Balonmano', intruso: 'd', explicacion: 'Es el único que no se juega con raqueta' }, { a: 'Violín', b: 'Chelo', c: 'Arpa', d: 'Trompeta', intruso: 'd', explicacion: 'Es de viento; los demás, de cuerda' }] },
    lista: { items: [{ pregunta: 'Los 10 países más grandes del mundo', respuestas: 'Rusia\nCanadá\nChina\nEstados Unidos\nBrasil\nAustralia\nIndia\nArgentina\nKazajistán\nArgelia' }, { pregunta: 'Los planetas del sistema solar', respuestas: 'Mercurio\nVenus\nTierra\nMarte\nJúpiter\nSaturno\nUrano\nNeptuno' }] },
    conexiones: { items: [{ grupo: 'Colores', palabras: 'Rojo, Verde, Azul, Amarillo' }, { grupo: 'Frutas', palabras: 'Pera, Kiwi, Mango, Uva' }, { grupo: 'Pueden ser de naranja', palabras: 'Zumo, Mermelada, Árbol, Piel' }, { grupo: 'Llevan «sol» dentro', palabras: 'Girasol, Soldado, Consola, Solapa' }] },
    apuesta: { items: [{ categoria: 'Deportes', pregunta: '¿Cuántos minutos dura un partido de balonmano?', respuesta: '60 (dos partes de 30)' }, { categoria: 'Geografía', pregunta: '¿Cuál es el río más largo de Cataluña?', respuesta: 'El Segre' }, { categoria: 'Ciencia', pregunta: '¿A qué temperatura se congela el agua en grados Fahrenheit?', respuesta: '32 °F' }] },
    mezcla: { items: [{ imagen1: '', nombre1: 'Invitado 1', imagen2: '', nombre2: 'Invitado 2', imagen3: '', nombre3: 'Invitado 3' }] },
    zoom: { items: [{ imagen: '', respuesta: 'Una pelota de tenis', pista: 'Deporte', x: 50, y: 50 }, { imagen: '', respuesta: 'Un teclado', pista: 'Oficina', x: 30, y: 40 }] },
    silueta: { items: [{ imagen: '', respuesta: 'Un canguro', pista: 'Animal' }, { imagen: '', respuesta: 'La Torre Eiffel', pista: 'Monumento' }] },
    logo: { items: [{ imagen: '', respuesta: 'El escudo de tu equipo', pista: 'Deportes' }, { imagen: '', respuesta: 'El logo de la radio', pista: 'Medios' }] },
    diferencias: { items: [{ imagenA: '', imagenB: '', zonas: '20,30; 65,45; 40,80' }] },
    mapa: { items: [{ lugar: 'Cerdanyola del Vallès', x: 52, y: 40, mapa: '' }, { lugar: 'Tarragona', x: 35, y: 70, mapa: '' }] },
    voz: { items: [{ audio: '', respuesta: 'Un compañero de la radio', imagen: '' }] },
    intro: { items: [{ audio: '', respuesta: 'Tu canción', inicio: 0, imagen: '' }] },
    sonido: { items: [{ audio: '', respuesta: 'Una puerta que cruje', imagen: '' }] },
    cajas: { items: [0.5, 1, 5, 10, 25, 50, 75, 100, 200, 300, 500, 750, 1000, 2500, 5000, 10000].map(valor => ({ valor })) },
    bomba: { items: [['Capital de Portugal', 'Lisboa'], ['5 × 9', '45'], ['Color de la esmeralda', 'Verde'], ['Animal que ladra', 'El perro'], ['Mes con 28 días', 'Febrero (y todos)'], ['País con forma de bota', 'Italia'], ['Lo opuesto a frío', 'Caliente'], ['Patas de una araña', 'Ocho']].map(([pregunta, respuesta]) => ({ pregunta, respuesta })) },
    tresenraya: { items: [['Deportes', '¿Cuántos jugadores tiene un equipo de baloncesto en pista?', 'Cinco'], ['Historia', '¿En qué año llegó Colón a América?', '1492'], ['Ciencia', '¿Qué gas respiramos para vivir?', 'Oxígeno'], ['Geografía', '¿Cuál es la capital de Galicia?', 'Santiago de Compostela'], ['Música', '¿Cuántas cuerdas tiene una guitarra española?', 'Seis'], ['Cine', '¿Cómo se llama el premio más famoso del cine?', 'El Óscar'], ['Comida', '¿Con qué se hace el guacamole?', 'Aguacate'], ['Animales', '¿Cuál es el animal terrestre más grande?', 'El elefante'], ['Cataluña', '¿Qué día se celebra Sant Jordi?', '23 de abril']].map(([tema, pregunta, respuesta]) => ({ tema, pregunta, respuesta })) },
    flota: { items: [['Capital de Francia', 'París'], ['3 × 7', '21'], ['Planeta más cercano al Sol', 'Mercurio'], ['Idioma de Brasil', 'Portugués'], ['Océano más grande', 'Pacífico'], ['Autor de La Gioconda', 'Leonardo da Vinci']].map(([pregunta, respuesta]) => ({ pregunta, respuesta })) },
    riesgo: { items: [['¿Cuántos días tiene un año bisiesto?', '366'], ['¿Cuál es el metal más ligero?', 'El litio'], ['¿Qué país tiene más habitantes de la UE?', 'Alemania'], ['¿Cuántos lados tiene un octógono?', 'Ocho'], ['¿En qué continente está Kenia?', 'África'], ['¿Quién escribió «La casa de Bernarda Alba»?', 'Lorca']].map(([pregunta, respuesta]) => ({ pregunta, respuesta })) },
    dados: { items: [['1', '¿Qué rey de España abdicó en 2014?', 'Juan Carlos I'], ['2', '¿Cuántos puntos vale un triple en baloncesto?', 'Tres'], ['3', '¿Cuál es el planeta más grande?', 'Júpiter'], ['4', '¿Cuál es la capital de Japón?', 'Tokio'], ['5', '¿Cuántas cuerdas tiene un violín?', 'Cuatro'], ['6', '¿De qué país es la paella?', 'España'], ['1', '¿En qué año cayó el muro de Berlín?', '1989'], ['2', '¿Cuánto dura un partido de fútbol sin prórroga?', '90 minutos']].map(([categoria, pregunta, respuesta]) => ({ categoria, pregunta, respuesta })) },
    encuesta: { items: [{ pregunta: '¿Tortilla de patatas con cebolla o sin cebolla?', opciones: 'Con cebolla\nSin cebolla' }, { pregunta: '¿Playa o montaña?', opciones: 'Playa\nMontaña' }, { pregunta: '¿Cuál es tu comida del domingo?', opciones: 'Paella\nCanelones\nAsado\nPizza' }] },
    publico: { items: [{ pregunta: '¿Cuál es el hueso más largo del cuerpo humano?', a: 'Fémur', b: 'Tibia', c: 'Húmero', d: 'Radio', correcta: 'a' }, { pregunta: '¿Qué planeta tiene más lunas conocidas?', a: 'Júpiter', b: 'Saturno', c: 'Urano', d: 'Neptuno', correcta: 'b' }] },
    rara: { items: [
      { pregunta: 'Di una fruta', respuestas: 'Manzana = 10\nPlátano / Banana = 10\nNaranja = 10\nFresa / Frutilla = 25\nPera = 25\nSandía = 25\nMelocotón / Durazno = 50\nKiwi = 50\nCereza = 50\nGranada = 75\nMango = 50\nNíspero = 75\nCaqui = 75\nChirimoya = 75\nPitahaya / Fruta del dragón = 100\nMaracuyá = 100\nCarambola = 100\nLichi = 100' },
      { pregunta: 'Di un animal que vive en el mar', respuestas: 'Tiburón = 10\nDelfín = 10\nBallena = 10\nPulpo = 25\nMedusa = 25\nEstrella de mar = 25\nCangrejo = 50\nFoca = 50\nCaballito de mar = 50\nManta raya / Raya = 75\nMorsa = 75\nNarval = 100\nRape = 100\nKrill = 100\nPez luna = 100' }] },
    mimica: { items: [{ palabra: 'Cepillarse los dientes', categoria: 'Acciones' }, { palabra: 'Un pulpo', categoria: 'Animales' }, { palabra: 'Esquiar', categoria: 'Deportes' }, { palabra: 'Un paraguas', categoria: 'Objetos' }] }
  };
  // La cadena de ejemplo: cada respuesta empieza por la última letra de la anterior
  E.cadena.items = [
    { pregunta: 'Insecto que fabrica miel', respuesta: 'Abeja' }, { pregunta: 'Fruta del olivo', respuesta: 'Aceituna' }, { pregunta: 'Instrumento de cuerda muy grande', respuesta: 'Arpa' },
    { pregunta: 'Planta del desierto parecida al aloe', respuesta: 'Agave' }, { pregunta: 'Animal con trompa', respuesta: 'Elefante' }, { pregunta: 'Astro que brilla de noche', respuesta: 'Estrella' },
    { pregunta: 'Fruto rojo pequeño muy de moda en los yogures', respuesta: 'Arándano' }, { pregunta: 'Animal grande que hiberna', respuesta: 'Oso' }];
  return { modulos: M, ejemplos: E };
};
