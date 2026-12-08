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
  },

  /* ------------------------------------------------------------------ */
  rosco: {
    nombre: 'Rosco de letras',
    descripcion: 'Rosco con una definición por letra. Acierto, fallo o pasapalabra; se dan vueltas hasta completarlo o acabar el tiempo.',
    como: 'El rosco de Pasapalabra',
    campos: [
      { k: 'letra', label: 'Letra', tipo: 'texto' },
      { k: 'tipo', label: 'Tipo', tipo: 'select', opciones: [['empieza', 'Empieza por'], ['contiene', 'Contiene']], def: 'empieza' },
      { k: 'definicion', label: 'Definición', tipo: 'texto' },
      { k: 'respuesta', label: 'Respuesta', tipo: 'texto' }
    ],
    ayudaContenido: 'Una fila por letra, en el orden del rosco. Usa el cronómetro común para el tiempo: con la regla activada se para solo al fallar o pasar.',
    reglas: [
      { k: 'pararCrono', label: 'Parar el cronómetro al fallar o al pasar', tipo: 'bool', def: true },
      { k: 'puntos', label: 'Puntos por acierto (al jugador con turno)', tipo: 'numero', def: 0 },
      { k: 'respuestaFallo', label: 'Enseñar la respuesta en pantalla al fallar', tipo: 'bool', def: true },
      { k: 'textoFin', label: 'Rótulo al completar el rosco', tipo: 'texto', def: '¡Rosco completado!' }
    ],
    eventos: { acierto: 'Acierto', fallo: 'Fallo', pasa: 'Pasapalabra', fin: 'Rosco terminado', cambio: 'Cambia de letra' },
    sonidos: { acierto: 'synth:ding', fallo: 'synth:error', pasa: 'synth:whoosh', fin: 'synth:fanfarria', cambio: 'ninguno' },
    init(c) { const n = (c.items || []).length; return { actual: 0, e: Array(n).fill(0), vuelta: 1, terminado: n === 0, ultimo: null }; },
    siguientePendiente(e, desde) { const n = e.length; for (let k = 1; k <= n; k++) { const i = (desde + k) % n; if (e[i] === 0) return i; } return -1; },
    acciones(st) {
      const t = st.terminado;
      return [
        { id: 'empezar', label: '▶ Empezar / seguir', estilo: 'rosa', activo: !t },
        { id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: !t },
        { id: 'fallo', label: '✗ Fallo', activo: !t },
        { id: 'pasa', label: 'Pasapalabra', estilo: 'rosa', activo: !t }
      ];
    },
    porItem: [{ id: 'ir', label: 'Ir a esta letra' }],
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], r = ctx.reglas, n = s.e.length;
      const avanzar = () => { const sig = this.siguientePendiente(s.e, s.actual); if (sig < 0) { s.terminado = true; ev.push({ tipo: 'fin', aciertos: s.e.filter(x => x === 1).length }); ev.push({ tipo: '_crono', a: 'pausar' }); return; } if (sig <= s.actual) s.vuelta++; s.actual = sig; ev.push({ tipo: 'cambio', i: sig }); };
      if (s.terminado && a !== 'reiniciar' && a !== 'ir') return { estado: s, eventos: ev };
      if (a === 'empezar') ev.push({ tipo: '_crono', a: 'iniciar' });
      else if (a === 'acierto') { s.e[s.actual] = 1; s.ultimo = { i: s.actual, r: 'ok' }; ev.push({ tipo: 'acierto', i: s.actual }); if (Number(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: Number(r.puntos) }); avanzar(); }
      else if (a === 'fallo') { s.e[s.actual] = 2; s.ultimo = { i: s.actual, r: 'mal' }; ev.push({ tipo: 'fallo', i: s.actual }); if (r.pararCrono) ev.push({ tipo: '_crono', a: 'pausar' }); avanzar(); }
      else if (a === 'pasa') { s.ultimo = { i: s.actual, r: 'pasa' }; ev.push({ tipo: 'pasa', i: s.actual }); if (r.pararCrono) ev.push({ tipo: '_crono', a: 'pausar' }); avanzar(); }
      else if (a === 'ir') { const i = Number(args.i); if (i >= 0 && i < n) { s.actual = i; if (s.e[i] !== 0) s.e[i] = 0; s.terminado = false; ev.push({ tipo: 'cambio', i }); } }
      else if (a === 'reiniciar') return { estado: this.init(ctx.contenido), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },
  /* ------------------------------------------------------------------ */
  respuestas: {
    nombre: 'Respuestas ocultas',
    descripcion: 'Una pregunta hecha a 100 personas y sus respuestas más repetidas, tapadas con sus puntos. Se van destapando; los fallos suman una X.',
    como: '100 españoles dijeron / Family Feud',
    campos: [
      { k: 'pregunta', label: 'Pregunta', tipo: 'texto' },
      { k: 'respuestas', label: 'Respuestas (una por línea, con sus puntos al final)', tipo: 'area' }
    ],
    ayudaContenido: 'Una fila por pregunta. En respuestas, una por línea y los puntos al final, de más a menos: «Paella 32». Hasta 8 respuestas.',
    reglas: [
      { k: 'sumar', label: 'Al destapar una respuesta', tipo: 'select', opciones: [['turno', 'Sumar sus puntos al jugador con turno'], ['nada', 'No sumar (solo mostrar)']], def: 'turno' },
      { k: 'maxFallos', label: 'Fallos máximos (X)', tipo: 'numero', def: 3 },
      { k: 'textoPuntos', label: 'Texto junto a los puntos', tipo: 'texto', def: '' }
    ],
    eventos: { pregunta: 'Aparece la pregunta', revelada: 'Se destapa una respuesta', fallo: 'Fallo (X)', todas: 'Se destapan todas', cambio: 'Cambio de pregunta' },
    sonidos: { pregunta: 'synth:whoosh', revelada: 'synth:ding', fallo: 'synth:bocina', todas: 'synth:brillo', cambio: 'synth:whoosh' },
    lista(item) {
      return String((item || {}).respuestas || '').split(/\r?\n|;/).map(l => l.trim()).filter(Boolean).slice(0, 8).map(l => {
        const m = /^(.*?)[\s:=\-–]+(\d+)\s*$/.exec(l); return m ? { texto: m[1].trim(), puntos: Number(m[2]) } : { texto: l, puntos: 0 };
      });
    },
    init() { return { idx: 0, fase: 'oculta', reveladas: [], fallos: 0 }; },
    acciones(st, c, r) {
      const n = (c.items || []).length, tot = this.lista((c.items || [])[st.idx]).length;
      return [
        { id: 'anterior', label: '◀ Anterior', activo: st.idx > 0 },
        { id: 'mostrarPregunta', label: 'Mostrar pregunta', estilo: 'rosa', activo: st.fase === 'oculta' },
        { id: 'fallo', label: `✗ Fallo (${st.fallos}/${Number(r.maxFallos) || 3})`, activo: st.fase !== 'oculta' && st.fallos < (Number(r.maxFallos) || 3) },
        { id: 'revelarTodas', label: 'Destapar todas', estilo: 'oro', activo: st.reveladas.length < tot },
        { id: 'siguiente', label: 'Siguiente ▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], lista = this.lista(items[s.idx]);
      const go = i => { if (i < 0 || i >= items.length) return; s.idx = i; s.fase = 'oculta'; s.reveladas = []; s.fallos = 0; ev.push({ tipo: 'cambio', idx: i }); };
      if (a === 'mostrarPregunta') { if (s.fase === 'oculta') { s.fase = 'pregunta'; ev.push({ tipo: 'pregunta' }); } }
      else if (a === 'revelar') {
        const i = Number(args.i); if (!lista[i] || s.reveladas.includes(i)) return { estado: s, eventos: ev };
        s.reveladas.push(i); if (s.fase === 'oculta') s.fase = 'pregunta'; ev.push({ tipo: 'revelada', i, puntos: lista[i].puntos });
        if (ctx.reglas.sumar === 'turno' && lista[i].puntos) ev.push({ tipo: '_puntosTurno', delta: lista[i].puntos });
      }
      else if (a === 'fallo') { const max = Number(ctx.reglas.maxFallos) || 3; if (s.fase === 'oculta' || s.fallos >= max) return { estado: s, eventos: ev }; s.fallos++; ev.push({ tipo: 'fallo', n: s.fallos }); }
      else if (a === 'quitarFallo') { if (s.fallos > 0) s.fallos--; }
      else if (a === 'revelarTodas') { const nuevas = lista.map((_, i) => i).filter(i => !s.reveladas.includes(i)); if (!nuevas.length) return { estado: s, eventos: ev }; s.reveladas.push(...nuevas); s.fase = 'pregunta'; ev.push({ tipo: 'todas', nuevas }); }
      else if (a === 'siguiente') go(s.idx + 1);
      else if (a === 'anterior') go(s.idx - 1);
      else if (a === 'ir') go(Number(args.i));
      else if (a === 'reiniciar') { s.fase = 'oculta'; s.reveladas = []; s.fallos = 0; }
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  tablero: {
    nombre: 'Tablero de categorías',
    descripcion: 'Tablero con columnas de categorías y casillas de valor. Se abre una casilla, sale la pregunta, después la respuesta, y se suman o restan los puntos.',
    como: 'Jeopardy! / Pasapalabra por categorías',
    campos: [
      { k: 'categoria', label: 'Categoría', tipo: 'texto' },
      { k: 'valor', label: 'Valor', tipo: 'numero' },
      { k: 'pregunta', label: 'Pregunta / pista', tipo: 'texto' },
      { k: 'respuesta', label: 'Respuesta', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Una fila por casilla. Las filas con la misma categoría forman una columna, en el orden en que las escribas (de menos a más valor).',
    reglas: [
      { k: 'restarFallo', label: 'Restar el valor al fallar', tipo: 'bool', def: true },
      { k: 'prefijo', label: 'Texto delante del valor (p. ej. €)', tipo: 'texto', def: '' },
      { k: 'sufijo', label: 'Texto detrás del valor', tipo: 'texto', def: '' }
    ],
    eventos: { abrir: 'Se abre una casilla', respuesta: 'Se muestra la respuesta', acierto: 'Acierto', fallo: 'Fallo', cerrar: 'Vuelta al tablero' },
    sonidos: { abrir: 'synth:whoosh', respuesta: 'synth:brillo', acierto: 'synth:fanfarria', fallo: 'synth:error', cerrar: 'synth:apagado', suspense: 'synth:redoble' },
    init() { return { abierta: null, fase: 'tablero', usadas: [], resultado: null }; },
    acciones(st) {
      const ab = st.fase !== 'tablero';
      return [
        { id: 'mostrarRespuesta', label: 'Mostrar respuesta', estilo: 'rosa', activo: st.fase === 'pregunta' },
        { id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: ab && st.resultado !== 'ok' },
        { id: 'fallo', label: '✗ Fallo', activo: ab && st.resultado !== 'ok' },
        { id: 'cerrar', label: 'Volver al tablero', activo: ab }
      ];
    },
    porItem: [{ id: 'abrir', label: 'Abrir', estilo: 'rosa' }],
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], it = items[s.abierta] || {}, v = Number(it.valor) || 0;
      if (a === 'abrir') { const i = Number(args.i); if (s.fase !== 'tablero' || !items[i] || s.usadas.includes(i)) return { estado: s, eventos: ev }; s.abierta = i; s.fase = 'pregunta'; s.resultado = null; ev.push({ tipo: 'abrir', i }); }
      else if (a === 'mostrarRespuesta') { if (s.fase !== 'pregunta') return { estado: s, eventos: ev }; s.fase = 'respuesta'; ev.push({ tipo: 'respuesta' }); }
      else if (a === 'acierto') { if (s.fase === 'tablero') return { estado: s, eventos: ev }; s.resultado = 'ok'; s.fase = 'respuesta'; ev.push({ tipo: 'acierto' }); if (v) ev.push({ tipo: '_puntosTurno', delta: v }); }
      else if (a === 'fallo') { if (s.fase === 'tablero') return { estado: s, eventos: ev }; s.resultado = 'mal'; ev.push({ tipo: 'fallo' }); if (v && ctx.reglas.restarFallo) ev.push({ tipo: '_puntosTurno', delta: -v }); }
      else if (a === 'cerrar') { if (s.fase === 'tablero') return { estado: s, eventos: ev }; if (!s.usadas.includes(s.abierta)) s.usadas.push(s.abierta); s.abierta = null; s.fase = 'tablero'; s.resultado = null; ev.push({ tipo: 'cerrar' }); }
      else if (a === 'devolver') { const i = Number(args.i); s.usadas = s.usadas.filter(x => x !== i); }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  masomenos: {
    nombre: 'Más o menos',
    descripcion: 'Se muestra un dato con su cifra y el siguiente sin cifra. El concursante dice si es más o menos; se revela con un contador. Se puede encadenar una racha.',
    como: 'Higher or Lower / ¿Más o menos?',
    campos: [
      { k: 'texto', label: 'Elemento', tipo: 'texto' },
      { k: 'valor', label: 'Cifra', tipo: 'numero' },
      { k: 'unidad', label: 'Unidad (km, €, seguidores…)', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Una fila por elemento, en el orden en que se jugarán. Cada uno se compara con el anterior. Si las cifras son iguales, vale cualquier respuesta.',
    reglas: [
      { k: 'puntos', label: 'Puntos por acierto (al jugador con turno)', tipo: 'numero', def: 0 },
      { k: 'decimales', label: 'Decimales a mostrar', tipo: 'numero', def: 0 },
      { k: 'textoMas', label: 'Texto del botón «más»', tipo: 'texto', def: 'MÁS' },
      { k: 'textoMenos', label: 'Texto del botón «menos»', tipo: 'texto', def: 'MENOS' }
    ],
    eventos: { apuesta: 'El concursante elige', acierto: 'Acierto', fallo: 'Fallo', cambio: 'Siguiente pareja' },
    sonidos: { apuesta: 'synth:encendido', acierto: 'synth:fanfarria', fallo: 'synth:error', cambio: 'synth:whoosh', suspense: 'synth:redoble', contador: 'synth:tic' },
    init() { return { idx: 1, fase: 'esperando', apuesta: null, ok: null, racha: 0, mejor: 0 }; },
    acciones(st, c, r) {
      const n = (c.items || []).length, esp = st.fase === 'esperando';
      return [
        { id: 'mas', label: '▲ ' + (r.textoMas || 'MÁS'), estilo: st.apuesta === 'mas' ? 'oro' : 'rosa', activo: esp && n > 1 },
        { id: 'menos', label: '▼ ' + (r.textoMenos || 'MENOS'), estilo: st.apuesta === 'menos' ? 'oro' : 'rosa', activo: esp && n > 1 },
        { id: 'revelar', label: 'Revelar cifra', estilo: 'oro', activo: esp && !!st.apuesta },
        { id: 'siguiente', label: 'Siguiente ▶', activo: st.fase === 'revelado' && st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [];
      if ((a === 'mas' || a === 'menos') && s.fase === 'esperando') { s.apuesta = a; ev.push({ tipo: 'apuesta', v: a }); }
      else if (a === 'revelar' && s.fase === 'esperando' && s.apuesta && items[s.idx]) {
        const ant = Number(items[s.idx - 1].valor) || 0, act = Number(items[s.idx].valor) || 0;
        s.ok = act === ant || (s.apuesta === 'mas' ? act > ant : act < ant); s.fase = 'revelado';
        if (s.ok) { s.racha++; s.mejor = Math.max(s.mejor, s.racha); ev.push({ tipo: 'acierto', racha: s.racha }); if (Number(ctx.reglas.puntos)) ev.push({ tipo: '_puntosTurno', delta: Number(ctx.reglas.puntos) }); }
        else { s.racha = 0; ev.push({ tipo: 'fallo' }); }
      }
      else if (a === 'siguiente' && s.fase === 'revelado' && s.idx < items.length - 1) { s.idx++; s.fase = 'esperando'; s.apuesta = null; s.ok = null; ev.push({ tipo: 'cambio', idx: s.idx }); }
      else if (a === 'anterior' && s.idx > 1) { s.idx--; s.fase = 'esperando'; s.apuesta = null; s.ok = null; ev.push({ tipo: 'cambio', idx: s.idx }); }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  revelado: {
    nombre: 'Foto que se revela',
    descripcion: 'Una imagen tapada que se va descubriendo por partes (casillas, pixelado o desenfoque). Cuanto antes se acierta, más puntos.',
    como: '¿Quién es? / ¿Qué es esto?',
    campos: [
      { k: 'imagen', label: 'Imagen', tipo: 'imagen' },
      { k: 'respuesta', label: 'Respuesta', tipo: 'texto' },
      { k: 'pista', label: 'Pista (opcional)', tipo: 'texto' }
    ],
    ayudaContenido: 'Una fila por imagen. La respuesta solo sale en pantalla al resolver.',
    reglas: [
      { k: 'modo', label: 'Cómo se descubre', tipo: 'select', opciones: [['casillas', 'Casillas que se levantan'], ['pixelado', 'Pixelado que se afina'], ['desenfoque', 'Desenfoque que se aclara']], def: 'casillas' },
      { k: 'filas', label: 'Casillas: filas', tipo: 'numero', def: 4 },
      { k: 'columnas', label: 'Casillas: columnas', tipo: 'numero', def: 5 },
      { k: 'pasos', label: 'Pixelado/desenfoque: número de pasos', tipo: 'numero', def: 8 },
      { k: 'puntosInicio', label: 'Puntos si se acierta sin descubrir nada', tipo: 'numero', def: 0 },
      { k: 'restaPaso', label: 'Puntos que se pierden por cada paso', tipo: 'numero', def: 0 },
      { k: 'mostrarPista', label: 'Mostrar la pista en pantalla', tipo: 'bool', def: true }
    ],
    eventos: { descubre: 'Se descubre una parte', resuelto: 'Se resuelve', fallo: 'Respuesta fallada', cambio: 'Cambio de imagen' },
    sonidos: { descubre: 'synth:brillo', resuelto: 'synth:fanfarria', fallo: 'synth:error', cambio: 'synth:whoosh' },
    init() { return { idx: 0, paso: 0, resuelto: false }; },
    totalPasos(r) { return r.modo === 'casillas' ? Math.max(1, (Number(r.filas) || 4) * (Number(r.columnas) || 5)) : Math.max(2, Number(r.pasos) || 8); },
    acciones(st, c, r) {
      const n = (c.items || []).length, tot = this.totalPasos(r);
      return [
        { id: 'anterior', label: '◀ Anterior', activo: st.idx > 0 },
        { id: 'descubrir', label: `Descubrir (${st.paso}/${tot})`, estilo: 'rosa', activo: !st.resuelto && st.paso < tot },
        { id: 'resolver', label: 'Resolver', estilo: 'oro', activo: !st.resuelto },
        { id: 'fallo', label: '✗ Fallo', activo: !st.resuelto },
        { id: 'siguiente', label: 'Siguiente ▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], tot = this.totalPasos(ctx.reglas);
      const go = i => { if (i < 0 || i >= items.length) return; s.idx = i; s.paso = 0; s.resuelto = false; ev.push({ tipo: 'cambio', idx: i }); };
      if (a === 'descubrir' && !s.resuelto && s.paso < tot) { s.paso++; ev.push({ tipo: 'descubre', paso: s.paso }); }
      else if (a === 'resolver' && !s.resuelto) {
        s.resuelto = true; ev.push({ tipo: 'resuelto' });
        const pts = Math.max(0, (Number(ctx.reglas.puntosInicio) || 0) - s.paso * (Number(ctx.reglas.restaPaso) || 0));
        if (pts) ev.push({ tipo: '_puntosTurno', delta: pts });
      }
      else if (a === 'fallo' && !s.resuelto) ev.push({ tipo: 'fallo' });
      else if (a === 'siguiente') go(s.idx + 1);
      else if (a === 'anterior') go(s.idx - 1);
      else if (a === 'reiniciar') { s.paso = 0; s.resuelto = false; }
      return { estado: s, eventos: ev };
    }
  }
};

// Eventos comunes a todas las plantillas
const EVENTOS_COMUNES = {
  presentar: 'Presentar tablero (entrada)', escena: 'Cambio de escena', puntos: 'Cambio de puntos', tiempoAviso: 'Aviso de tiempo (10 s)',
  tiempoFin: 'Fin del tiempo', rotuloEntra: 'Entra un rótulo', rotuloSale: 'Sale un rótulo',
  pulsadorArmado: 'Pulsadores armados', pulsado: 'Alguien pulsa primero', turno: 'Cambio de turno',
  apuesta: 'Se hace una apuesta', apuestaGanada: 'Apuesta ganada', apuestaPerdida: 'Apuesta perdida', comodin: 'Se usa un comodín',
  votacionAbierta: 'Se abre la votación', votacionCerrada: 'Se cierra la votación', desempate: 'Empieza el desempate', desempateFin: 'Termina el desempate'
};
const SONIDOS_COMUNES = { presentar: 'synth:entrada', escena: 'synth:whoosh', puntos: 'synth:puntos', tiempoAviso: 'synth:tic', tiempoFin: 'synth:bocina', rotuloEntra: 'synth:whoosh', rotuloSale: 'ninguno', pulsadorArmado: 'synth:tic', pulsado: 'synth:zumbador', turno: 'ninguno', apuesta: 'synth:tic', apuestaGanada: 'synth:ding', apuestaPerdida: 'synth:error', comodin: 'synth:brillo', votacionAbierta: 'synth:campanilla', votacionCerrada: 'synth:tic', desempate: 'synth:impacto', desempateFin: 'ninguno' };

// Contenido de ejemplo para probar una plantilla sin episodio
const EJEMPLOS = {
  paneles: { items: ['Enero', 'Marzo', 'Abril', 'Junio', 'Agosto', 'Octubre'].map((f, i) => ({ titulo: 'Acontecimiento ' + (i + 1), fecha: f, imagen: '' })) },
  ruleta: { items: [['100', '#ff3d63'], ['200', '#f5b82e'], ['QUIEBRA', '#1b1b1b'], ['300', '#7b3fa0'], ['x2', '#2f9e8f'], ['50', '#ff8a3d'], ['500', '#3d6bff'], ['PIERDE TURNO', '#d0d0d0']].map(([v, c]) => ({ texto: v, valor: v, color: c, peso: 1, imagen: '' })) },
  preguntas: { items: [
    { pregunta: '¿En qué ciudad se celebraron los Juegos de Invierno de 2026?', a: 'Milán y Cortina', b: 'Oslo', c: 'Sapporo', d: 'Vancouver', correcta: 'a', imagen: '' },
    { pregunta: '¿Cuántos países organizaron el Mundial de fútbol de 2026?', a: 'Uno', b: 'Dos', c: 'Tres', d: 'Cuatro', correcta: 'c', imagen: '' }] },
  respuestas: { items: [{ pregunta: 'Dinos un plato típico de la cocina española', respuestas: 'Paella 32\nTortilla de patatas 27\nGazpacho 14\nCocido 9\nJamón 7\nCroquetas 5' }, { pregunta: 'Algo que se lleva a la playa', respuestas: 'Toalla 35\nCrema solar 22\nSombrilla 16\nBocadillo 10\nGafas de sol 8\nUn libro 4' }] },
  rosco: { items: [{"letra": "A", "tipo": "empieza", "definicion": "Sección del programa en la que se ordenan fotos de 2026: … o después", "respuesta": "Antes"}, {"letra": "B", "tipo": "empieza", "definicion": "Deporte de pista con portería y siete jugadores por equipo", "respuesta": "Balonmano"}, {"letra": "C", "tipo": "empieza", "definicion": "Ciudad del Vallès donde juega el CH Cerdanyola", "respuesta": "Cerdanyola"}, {"letra": "D", "tipo": "empieza", "definicion": "Programa de televisión que estás viendo, primera palabra", "respuesta": "Descubriendo"}, {"letra": "E", "tipo": "empieza", "definicion": "Lugar elevado de un teatro o un plató donde actúan los artistas", "respuesta": "Escenario"}, {"letra": "F", "tipo": "empieza", "definicion": "Instrumento de la cobla de sonido agudo, pequeño y de madera", "respuesta": "Flabiol"}, {"letra": "G", "tipo": "empieza", "definicion": "Empresa del móvil Pixel", "respuesta": "Google"}] },
  tablero: { items: [['Música', 'Autor de «La Bachata» (2022)', 'Manuel Turizo'], ['Música', 'Festival que se celebra en el Parc del Fòrum', 'Primavera Sound'], ['Música', 'Instrumento de la cobla con lengüeta doble', 'La tenora'],
    ['Deporte', 'Club de balonmano de Cerdanyola', 'CH Cerdanyola'], ['Deporte', 'Sede de la final del Mundial 2026', 'Nueva York / Nueva Jersey'], ['Deporte', 'Ciudad de los JJOO de invierno 2026', 'Milán-Cortina'],
    ['Tele', 'Programa que estás viendo', 'Descubriendo Leyendas'], ['Tele', 'Sección de ordenar fotos', 'Antes o después'], ['Tele', 'Plataforma de vídeo de Google', 'YouTube']]
    .map(([c, p, r], i) => ({ categoria: c, valor: (i % 3 + 1) * 100, pregunta: p, respuesta: r, imagen: '' })) },
  masomenos: { items: [['Altura de la Sagrada Família', 172.5, 'm'], ['Altura del Tibidabo', 512, 'm'], ['Altura de la Torre Glòries', 144, 'm'], ['Altura del Montseny (Turó de l’Home)', 1706, 'm'], ['Altura de la Pica d’Estats', 3143, 'm']].map(([t, v, u]) => ({ texto: t, valor: v, unidad: u, imagen: '' })) },
  revelado: { items: [{ imagen: '', respuesta: 'La Sagrada Família', pista: 'Monumento' }, { imagen: '', respuesta: 'El Camp Nou', pista: 'Estadio' }] },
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
