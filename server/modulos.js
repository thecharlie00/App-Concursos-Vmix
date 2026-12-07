'use strict';
/*
 * Módulos de juego. Cada módulo define:
 *   nombre, descripcion, campos (columnas del contenido), reglas (opciones), eventos (nombre legible),
 *   sonidos (sonido por defecto de cada evento), init(contenido, reglas) -> estado,
 *   acciones(estado, contenido, reglas) -> botones disponibles, aplicar(estado, accion, args, ctx) -> { estado, eventos }
 * El estado siempre es JSON serializable. Las funciones no tienen efectos secundarios.
 */

const clone = o => JSON.parse(JSON.stringify(o));

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function barajar(n, semilla) {
  const r = mulberry32(Number(semilla) || 2026), a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (n > 1 && a.every((v, i) => v === i)) a.push(a.shift());
  return a;
}
// Para comparar letras sin acentos (la Ñ se mantiene)
const normLetra = c => c.toUpperCase().replace('Ñ', '\u0001').normalize('NFD').replace(/[̀-ͯ]/g, '').replace('\u0001', 'Ñ');

const MODULOS = {
  /* ------------------------------------------------------------------ */
  paneles: {
    nombre: 'Paneles que se revelan',
    descripcion: 'Fotos o textos con un panel que se ilumina y se gira para mostrar su posición. Al final se ordenan. Es «Antes o después».',
    como: 'Antes o después',
    campos: [
      { k: 'titulo', label: 'Título', tipo: 'texto' },
      { k: 'fecha', label: 'Fecha / dato', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen', tipo: 'imagen' }
    ],
    ayudaContenido: 'Escribe las filas en el orden correcto: la primera es la 1.ª. En pantalla salen barajadas.',
    reglas: [
      { k: 'formatoOrdinal', label: 'Formato de posición', tipo: 'select', opciones: [['ca', 'Catalán: 1r, 2n, 3r, 4t'], ['es', 'Castellano: 1º, 2º, 3º'], ['num', 'Solo número: 1, 2, 3']], def: 'ca' },
      { k: 'mostrarTitulo', label: 'Título bajo cada foto', tipo: 'bool', def: true },
      { k: 'mostrarFecha', label: 'Fecha en el panel al revelar', tipo: 'bool', def: true },
      { k: 'semilla', label: 'Orden del tablero (cambia el número para barajar)', tipo: 'numero', def: 2026 },
      { k: 'textoFinal', label: 'Rótulo al ordenar', tipo: 'texto', def: '¡Orden correcto!' }
    ],
    eventos: { iluminada: 'Casilla iluminada', revelada: 'Casilla revelada', tapada: 'Casilla tapada', ordenado: 'Orden completado', desordenado: 'Vuelta al tablero' },
    sonidos: { iluminada: 'synth:encendido', revelada: 'synth:impacto', tapada: 'synth:apagado', ordenado: 'synth:fanfarria', desordenado: 'synth:whoosh', suspense: 'synth:redoble' },
    init(c, r) { const n = (c.items || []).length; return { e: Array(n).fill(0), o: false, perm: barajar(n, r.semilla) }; },
    acciones(st) {
      const all = st.e.length && st.e.every(v => v === 2);
      return [
        { id: 'revelarTodas', label: 'Revelar todas', estilo: 'oro', activo: !all },
        { id: 'ordenar', label: st.o ? 'Volver al tablero' : 'Ordenar', estilo: st.o ? '' : 'rosa', activo: true }
      ];
    },
    porItem: [{ id: 'iluminar', label: 'Iluminar', estilo: 'rosa' }, { id: 'revelar', label: 'Revelar', estilo: 'oro' }, { id: 'tapar', label: 'Tapar' }],
    aplicar(st, a, args) {
      const s = clone(st), ev = [], i = args && args.i;
      const set = (k, v) => { if (k < 0 || k >= s.e.length || s.e[k] === v) return; const was = s.e[k]; s.e[k] = v; ev.push({ tipo: v === 1 ? 'iluminada' : v === 2 ? 'revelada' : 'tapada', i: k, antes: was }); };
      if (a === 'iluminar') { s.e.forEach((v, k) => { if (v === 1 && k !== i) set(k, 0); }); set(i, 1); }
      else if (a === 'revelar') set(i, 2);
      else if (a === 'tapar') set(i, 0);
      else if (a === 'siguiente') { const k = s.e.findIndex(v => v !== 2); if (k >= 0) set(k, s.e[k] === 1 ? 2 : 1); }
      else if (a === 'revelarTodas') s.e.forEach((v, k) => { if (v !== 2) set(k, 2); });
      else if (a === 'ordenar') { s.o = !s.o; ev.push({ tipo: s.o ? 'ordenado' : 'desordenado' }); }
      else if (a === 'reiniciar') { s.e = s.e.map(() => 0); s.o = false; }
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  ruleta: {
    nombre: 'Ruleta',
    descripcion: 'Ruleta con gajos de texto, color, valor y peso. Gira al azar o hacia el gajo que elija realización.',
    como: 'La Ruleta de la Fortuna',
    campos: [
      { k: 'texto', label: 'Texto', tipo: 'texto' },
      { k: 'valor', label: 'Valor / premio', tipo: 'texto' },
      { k: 'color', label: 'Color', tipo: 'color' },
      { k: 'peso', label: 'Probabilidad (peso)', tipo: 'numero', def: 1 },
      { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Cada fila es un gajo, en el sentido de las agujas del reloj desde arriba. Con peso 2, un gajo sale el doble de veces que uno con peso 1.',
    reglas: [
      { k: 'duracion', label: 'Duración del giro (segundos)', tipo: 'numero', def: 7 },
      { k: 'vueltas', label: 'Vueltas mínimas', tipo: 'numero', def: 5 },
      { k: 'sumarPuntos', label: 'Sumar el valor al jugador con turno', tipo: 'bool', def: false }
    ],
    eventos: { giro: 'Empieza el giro', tic: 'Tic de gajo', parada: 'Ruleta parada', reinicio: 'Ruleta reiniciada' },
    sonidos: { giro: 'synth:whoosh', tic: 'synth:tic', parada: 'synth:impacto', reinicio: 'ninguno' },
    init() { return { angulo: 0, giro: null, resultado: null }; },
    acciones(st) {
      return [
        { id: 'girar', label: st.giro ? 'Girando…' : 'Girar (azar)', estilo: 'rosa', activo: !st.giro },
        { id: 'reiniciar', label: 'Reiniciar', activo: !st.giro && st.resultado !== null }
      ];
    },
    porItem: [{ id: 'girarA', label: 'Girar aquí', estilo: 'oro' }],
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], gajos = (ctx.contenido.items || []);
      const n = gajos.length;
      if (a === 'girar' || a === 'girarA') {
        if (s.giro || !n) return { estado: s, eventos: ev };
        let res = a === 'girarA' ? Number(args.i) : -1;
        if (!(res >= 0 && res < n)) {
          const pesos = gajos.map(g => Math.max(0, Number(g.peso) || 1)), tot = pesos.reduce((x, y) => x + y, 0) || n;
          let r = Math.random() * tot; res = 0;
          for (let k = 0; k < n; k++) { r -= pesos[k] || (tot / n); if (r <= 0) { res = k; break; } }
        }
        const seg = 360 / n, quiero = res * seg + seg / 2 + (Math.random() - .5) * seg * .6;
        const objetivo = ((-quiero) % 360 + 360) % 360, desde = s.angulo;
        const vueltas = Math.max(1, Number(ctx.reglas.vueltas) || 5);
        const hasta = desde + vueltas * 360 + ((objetivo - (desde % 360)) % 360 + 360) % 360;
        const dur = Math.max(2, Number(ctx.reglas.duracion) || 7) * 1000;
        s.giro = { desde, hasta, inicio: ctx.ahora, dur, resultado: res };
        s.resultado = null;
        ev.push({ tipo: 'giro', resultado: res });
        return { estado: s, eventos: ev, programar: { en: dur, accion: 'parar' } };
      }
      if (a === 'parar') {
        if (!s.giro) return { estado: s, eventos: ev };
        s.angulo = s.giro.hasta % 360; s.resultado = s.giro.resultado; s.giro = null;
        ev.push({ tipo: 'parada', i: s.resultado, valor: (gajos[s.resultado] || {}).valor });
        if (ctx.reglas.sumarPuntos) { const v = parseFloat((gajos[s.resultado] || {}).valor); if (isFinite(v)) ev.push({ tipo: '_puntosTurno', delta: v }); }
      }
      if (a === 'reiniciar') { if (s.giro) return { estado: s, eventos: ev }; s.resultado = null; ev.push({ tipo: 'reinicio' }); }
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  preguntas: {
    nombre: 'Preguntas con opciones',
    descripcion: 'Pregunta con 2 a 4 respuestas. Se muestra la pregunta, después las opciones, se marca la elegida y se revela la correcta.',
    como: '¿Quién quiere ser millonario?',
    campos: [
      { k: 'pregunta', label: 'Pregunta', tipo: 'texto' },
      { k: 'a', label: 'A', tipo: 'texto' }, { k: 'b', label: 'B', tipo: 'texto' },
      { k: 'c', label: 'C', tipo: 'texto' }, { k: 'd', label: 'D', tipo: 'texto' },
      { k: 'correcta', label: 'Correcta', tipo: 'select', opciones: [['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']], def: 'a' },
      { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Una fila por pregunta. Deja C y D vacías para preguntas de dos opciones.',
    reglas: [
      { k: 'puntos', label: 'Puntos por acierto (al jugador con turno)', tipo: 'numero', def: 0 },
      { k: 'comodin50', label: 'Comodín 50:50', tipo: 'bool', def: true }
    ],
    eventos: { pregunta: 'Aparece la pregunta', opciones: 'Aparecen las opciones', elegida: 'Respuesta elegida', correcta: 'Respuesta correcta', fallo: 'Respuesta fallada', comodin: 'Comodín 50:50', cambio: 'Cambio de pregunta' },
    sonidos: { pregunta: 'synth:whoosh', opciones: 'synth:tic', elegida: 'synth:encendido', correcta: 'synth:fanfarria', fallo: 'synth:error', comodin: 'synth:brillo', cambio: 'ninguno', suspense: 'synth:redoble' },
    init() { return { idx: 0, fase: 'oculta', elegida: null, quitadas: [], usados50: false }; },
    acciones(st, c, r) {
      const n = (c.items || []).length;
      return [
        { id: 'anterior', label: '◀ Anterior', activo: st.idx > 0 },
        { id: 'mostrarPregunta', label: 'Mostrar pregunta', estilo: 'rosa', activo: st.fase === 'oculta' },
        { id: 'mostrarOpciones', label: 'Mostrar opciones', estilo: 'rosa', activo: st.fase === 'pregunta' },
        { id: 'cincuenta', label: '50:50', activo: !!r.comodin50 && !st.usados50 && ['opciones'].includes(st.fase) },
        { id: 'revelar', label: 'Revelar correcta', estilo: 'oro', activo: st.fase === 'elegida' || st.fase === 'opciones' },
        { id: 'ocultar', label: 'Ocultar', activo: st.fase !== 'oculta' },
        { id: 'siguiente', label: 'Siguiente ▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], q = items[s.idx] || {};
      const opts = ['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim());
      const go = i => { if (i < 0 || i >= items.length) return; s.idx = i; s.fase = 'oculta'; s.elegida = null; s.quitadas = []; ev.push({ tipo: 'cambio', idx: i }); };
      if (a === 'mostrarPregunta') { s.fase = 'pregunta'; ev.push({ tipo: 'pregunta' }); }
      else if (a === 'mostrarOpciones') { s.fase = 'opciones'; ev.push({ tipo: 'opciones' }); }
      else if (a === 'elegir') { if (!opts.includes(args.k)) return { estado: s, eventos: ev }; s.elegida = args.k; s.fase = 'elegida'; ev.push({ tipo: 'elegida', k: args.k }); }
      else if (a === 'revelar') {
        s.fase = 'resuelta'; const ok = s.elegida === q.correcta;
        ev.push({ tipo: s.elegida == null ? 'correcta' : ok ? 'correcta' : 'fallo', k: q.correcta });
        if (ok && Number(ctx.reglas.puntos)) ev.push({ tipo: '_puntosTurno', delta: Number(ctx.reglas.puntos) });
      }
      else if (a === 'cincuenta') {
        // quita respuestas falsas hasta dejar dos opciones (la correcta y una falsa)
        const malas = opts.filter(k => k !== q.correcta);
        const orden = barajar(malas.length, s.idx * 31 + 7).map(j => malas[j]);
        s.quitadas = opts.length > 2 ? orden.slice(0, opts.length - 2) : [];
        if (s.elegida && s.quitadas.includes(s.elegida)) s.elegida = null;
        s.usados50 = true; ev.push({ tipo: 'comodin' });
      }
      else if (a === 'ocultar') { s.fase = 'oculta'; s.elegida = null; s.quitadas = []; }
      else if (a === 'siguiente') go(s.idx + 1);
      else if (a === 'anterior') go(s.idx - 1);
      else if (a === 'ir') go(Number(args.i));
      else if (a === 'reiniciar') { s.idx = 0; s.fase = 'oculta'; s.elegida = null; s.quitadas = []; s.usados50 = false; }
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  letras: {
    nombre: 'Panel de letras',
    descripcion: 'Frase oculta en un panel de casillas. Se piden letras y se encienden donde aparecen, hasta resolver.',
    como: 'Panel de La Ruleta de la Fortuna',
    campos: [
      { k: 'frase', label: 'Frase', tipo: 'texto' },
      { k: 'pista', label: 'Pista', tipo: 'texto' },
      { k: 'categoria', label: 'Categoría', tipo: 'texto' }
    ],
    ayudaContenido: 'Una fila por panel. Las tildes no cuentan: pedir la A también enciende la Á.',
    reglas: [
      { k: 'puntosLetra', label: 'Puntos por cada letra acertada (al jugador con turno)', tipo: 'numero', def: 0 },
      { k: 'columnas', label: 'Casillas por fila', tipo: 'numero', def: 14 }
    ],
    eventos: { acierto: 'Letra acertada', fallo: 'Letra que no está', resuelto: 'Panel resuelto', cambio: 'Cambio de panel' },
    sonidos: { acierto: 'synth:ding', fallo: 'synth:error', resuelto: 'synth:fanfarria', cambio: 'synth:whoosh' },
    init() { return { idx: 0, usadas: [], resuelto: false }; },
    acciones(st, c) {
      const n = (c.items || []).length;
      return [
        { id: 'anterior', label: '◀ Anterior', activo: st.idx > 0 },
        { id: 'resolver', label: 'Resolver', estilo: 'oro', activo: !st.resuelto },
        { id: 'siguiente', label: 'Siguiente ▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], frase = ((items[s.idx] || {}).frase || '');
      const go = i => { if (i < 0 || i >= items.length) return; s.idx = i; s.usadas = []; s.resuelto = false; ev.push({ tipo: 'cambio', idx: i }); };
      if (a === 'letra') {
        const L = normLetra(String(args.l || '').slice(0, 1));
        if (!/^[A-ZÑ]$/.test(L) || s.usadas.includes(L) || s.resuelto) return { estado: s, eventos: ev };
        s.usadas.push(L);
        const n = [...frase].filter(ch => normLetra(ch) === L).length;
        ev.push(n ? { tipo: 'acierto', l: L, n } : { tipo: 'fallo', l: L });
        if (n && Number(ctx.reglas.puntosLetra)) ev.push({ tipo: '_puntosTurno', delta: n * Number(ctx.reglas.puntosLetra) });
        const quedan = [...frase].some(ch => /[A-ZÑ]/.test(normLetra(ch)) && !s.usadas.includes(normLetra(ch)));
        if (!quedan) { s.resuelto = true; ev.push({ tipo: 'resuelto' }); }
      }
      else if (a === 'resolver') { s.resuelto = true; ev.push({ tipo: 'resuelto' }); }
      else if (a === 'siguiente') go(s.idx + 1);
      else if (a === 'anterior') go(s.idx - 1);
      else if (a === 'reiniciar') { s.usadas = []; s.resuelto = false; }
      return { estado: s, eventos: ev };
    }
  }
};

// Eventos comunes a todas las plantillas
const EVENTOS_COMUNES = {
  presentar: 'Presentar tablero (entrada)', escena: 'Cambio de escena', puntos: 'Cambio de puntos', tiempoAviso: 'Aviso de tiempo (10 s)',
  tiempoFin: 'Fin del tiempo', rotuloEntra: 'Entra un rótulo', rotuloSale: 'Sale un rótulo'
};
const SONIDOS_COMUNES = { presentar: 'synth:entrada', escena: 'synth:whoosh', puntos: 'synth:puntos', tiempoAviso: 'synth:tic', tiempoFin: 'synth:bocina', rotuloEntra: 'synth:whoosh', rotuloSale: 'ninguno' };

// Contenido de ejemplo para probar una plantilla sin episodio
const EJEMPLOS = {
  paneles: { items: ['Enero', 'Marzo', 'Abril', 'Junio', 'Agosto', 'Octubre'].map((f, i) => ({ titulo: 'Acontecimiento ' + (i + 1), fecha: f, imagen: '' })) },
  ruleta: { items: [['100', '#ff3d63'], ['200', '#f5b82e'], ['QUIEBRA', '#1b1b1b'], ['300', '#7b3fa0'], ['x2', '#2f9e8f'], ['50', '#ff8a3d'], ['500', '#3d6bff'], ['PIERDE TURNO', '#d0d0d0']].map(([v, c]) => ({ texto: v, valor: v, color: c, peso: 1, imagen: '' })) },
  preguntas: { items: [
    { pregunta: '¿En qué ciudad se celebraron los Juegos de Invierno de 2026?', a: 'Milán y Cortina', b: 'Oslo', c: 'Sapporo', d: 'Vancouver', correcta: 'a', imagen: '' },
    { pregunta: '¿Cuántos países organizaron el Mundial de fútbol de 2026?', a: 'Uno', b: 'Dos', c: 'Tres', d: 'Cuatro', correcta: 'c', imagen: '' }] },
  letras: { items: [{ frase: 'Descubriendo leyendas', pista: 'El programa', categoria: 'Televisión' }, { frase: 'Antes o después', pista: 'Una sección', categoria: 'Concursos' }] }
};

function definiciones() {
  const out = {};
  for (const [id, m] of Object.entries(MODULOS)) {
    out[id] = { id, nombre: m.nombre, descripcion: m.descripcion, como: m.como, campos: m.campos, reglas: m.reglas, ayudaContenido: m.ayudaContenido,
      eventos: Object.assign({}, m.eventos, EVENTOS_COMUNES), sonidos: Object.assign({}, SONIDOS_COMUNES, m.sonidos), porItem: m.porItem || [], ejemplo: EJEMPLOS[id] };
  }
  return out;
}
function reglasCon(mod, reglas) {
  const r = {}; (MODULOS[mod].reglas || []).forEach(d => { r[d.k] = reglas && reglas[d.k] !== undefined ? reglas[d.k] : d.def; }); return r;
}

module.exports = { MODULOS, EJEMPLOS, definiciones, reglasCon, normLetra, barajar, EVENTOS_COMUNES, SONIDOS_COMUNES };
