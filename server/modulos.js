'use strict';
/*
 * Módulos de juego. Cada módulo define:
 *   nombre, descripcion, campos (columnas del contenido), reglas (opciones), eventos (nombre legible),
 *   sonidos (sonido por defecto de cada evento), init(contenido, reglas) -> estado,
 *   acciones(estado, contenido, reglas) -> botones disponibles, aplicar(estado, accion, args, ctx) -> { estado, eventos }
 * El estado siempre es JSON serializable. Las funciones no tienen efectos secundarios.
 */

const clone = o => JSON.parse(JSON.stringify(o));

// Azar con semilla, barajado y letras sin acentos: en web/compartido.js (lo usan también las pantallas)
const { mulberry32, barajar, normLetra, partesHueco, colocarBarcos } = require('../web/compartido');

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
      { k: 'sumarPuntos', label: 'Sumar el valor al jugador con turno', tipo: 'bool', def: false },
      { k: 'semilla', label: 'Semilla del azar (vacío = azar de verdad; con un número, la partida se puede repetir igual)', tipo: 'numero', def: '' }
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
        // 3.17 (PL-020): con «semilla», cada tirada sale de mulberry32(semilla, número de tirada): repetible
        const sem = ctx.reglas.semilla, conSemilla = sem !== '' && sem != null && Number.isFinite(Number(sem));
        s.tiradas = (s.tiradas || 0) + 1; const rnd = conSemilla ? mulberry32(Number(sem) * 7919 + s.tiradas) : null, azar = () => rnd ? rnd() : Math.random();
        let res = a === 'girarA' ? Number(args.i) : -1;
        if (!(res >= 0 && res < n)) {
          const pesos = gajos.map(g => Math.max(0, Number(g.peso) || 1)), tot = pesos.reduce((x, y) => x + y, 0) || n;
          let r = azar() * tot; res = 0;
          for (let k = 0; k < n; k++) { r -= pesos[k] || (tot / n); if (r <= 0) { res = k; break; } }
        }
        const seg = 360 / n, quiero = res * seg + seg / 2 + (azar() - .5) * seg * .6;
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
    ayudaContenido: 'Una fila por panel. Las tildes no cuentan: pedir la A también enciende la Á. Para cortar la frase donde quieras, pon una barra: «LA CASA / DE PAPEL» sale en dos filas.',
    reglas: [
      { k: 'puntosLetra', label: 'Puntos por cada letra acertada (al jugador con turno)', tipo: 'numero', def: 0 },
      { k: 'columnas', label: 'Casillas por fila (8 a 24)', tipo: 'numero', def: 14, min: 8, max: 24 },
      { k: 'filas', label: 'Filas del panel (2 a 6)', tipo: 'numero', def: 3, min: 2, max: 6 },
      { k: 'casillaMax', label: 'Tamaño máximo de cada casilla (px)', tipo: 'numero', def: 86, min: 30, max: 160 },
      { k: 'separacion', label: 'Separación entre casillas (px)', tipo: 'numero', def: 8, min: 0, max: 30 },
      { k: 'alinear', label: 'Alineación de las filas', tipo: 'select', def: 'centro', opciones: [['centro', 'Centradas'], ['izquierda', 'A la izquierda']] },
      { k: 'colorCasilla', label: 'Color de las casillas con letra (vacío: blanco)', tipo: 'color', def: '' },
      { k: 'colorLetra', label: 'Color de las letras (vacío: negro)', tipo: 'color', def: '' },
      { k: 'colorVacia', label: 'Color de las casillas sin letra (vacío: el del tema)', tipo: 'color', def: '' },
      { k: 'colorMarco', label: 'Color del marco (vacío: neón del tema)', tipo: 'color', def: '' },
      { k: 'verCategoria', label: 'Mostrar la categoría', tipo: 'bool', def: true },
      { k: 'verPista', label: 'Mostrar la pista', tipo: 'bool', def: true },
      { k: 'verUsadas', label: 'Mostrar las letras ya pedidas', tipo: 'bool', def: true }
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
      { k: 'respuesta', label: 'Respuesta', tipo: 'texto' },
      { k: 'rosco', label: 'Rosco (1, 2…; vacío = en todos)', tipo: 'texto' }
    ],
    ayudaContenido: 'Una fila por letra, en el orden del rosco (el abecedario completo, con la Ñ, son 27). «Completar el abecedario» añade las letras que falten. Usa el cronómetro común para el tiempo: con la regla activada se para solo al fallar o pasar. Con varios roscos (Ajustes → Reglas), cada uno tiene ese tiempo; la columna «Rosco» dice de qué rosco es cada fila (1, 2…) y vacía vale para todos.',
    reglas: [
      { k: 'pararCrono', label: 'Parar el cronómetro al fallar o al pasar', tipo: 'bool', def: true },
      { k: 'puntos', label: 'Puntos por acierto (al jugador con turno)', tipo: 'numero', def: 0 },
      { k: 'respuestaFallo', label: 'Enseñar la respuesta en pantalla al fallar', tipo: 'bool', def: true },
      { k: 'textoFin', label: 'Rótulo al completar el rosco', tipo: 'texto', def: '¡Rosco completado!' },
      // 3.18: el rosco encima de la imagen de la cámara (fondo transparente), con la definición abajo
      { k: 'sobreCamara', label: 'Sobre la cámara: fondo transparente, solo el rosco y la definición (para ponerlo encima del concursante en vMix u OBS)', tipo: 'bool', def: false },
      { k: 'colocacion', label: 'Dónde va el rosco sobre la cámara (con un solo rosco)', tipo: 'select', opciones: [['centro', 'En el centro, alrededor del concursante'], ['izquierda', 'A la izquierda'], ['derecha', 'A la derecha']], def: 'centro' },
      // 3.19: varios concursantes, cada uno con su rosco
      { k: 'roscos', label: 'Roscos a la vez (uno por concursante, cada uno con sus letras, sus aciertos y su tiempo)', tipo: 'select', opciones: [['1', 'Uno'], ['2', 'Dos'], ['3', 'Tres'], ['4', 'Cuatro']], def: '1' },
      { k: 'pasarTurno', label: 'Con varios roscos: al fallar o pasar, el turno pasa al siguiente concursante', tipo: 'bool', def: true }
    ],
    eventos: { acierto: 'Acierto', fallo: 'Fallo', pasa: 'Pasapalabra', fin: 'Rosco terminado', cambio: 'Cambia de letra', turnoRosco: 'Cambia el rosco con turno', roscoCompleto: 'Un rosco completado', roscoSinTiempo: 'Un rosco sin tiempo' },
    sonidos: { acierto: 'synth:ding', fallo: 'synth:error', pasa: 'synth:whoosh', fin: 'synth:fanfarria', cambio: 'ninguno', turnoRosco: 'synth:whoosh', roscoCompleto: 'synth:brillo', roscoSinTiempo: 'synth:bocina' },
    /* 3.19: varios roscos a la vez, uno por concursante (cada uno con sus letras, sus aciertos y su tiempo).
     * El estado de arriba (actual, e, vuelta, ultimo) es siempre el del rosco CON TURNO, así el control, el
     * presentador, el chat y el filtro de las pantallas siguen funcionando igual. En «multi» va cada rosco:
     * e de la misma longitud que las filas, con -1 en las letras que no son de ese rosco; t = segundos que le quedan
     * (null = aún no ha jugado: el tiempo del cronómetro del concurso). */
    nRoscos(r) { return Math.max(1, Math.min(4, Math.round(Number(r && r.roscos) || 1))); },
    // Filas de cada rosco: la columna «Rosco» (1, 2…) las reparte; una fila sin número va a todos. Sin la columna, todos usan todas.
    reparto(items, N) {
      const num = it => String((it && it.rosco) || '').trim(), conCol = items.some(it => num(it));
      return Array.from({ length: N }, (_, k) => items.map((_, i) => i).filter(i => { const v = num(items[i]); return !conCol || !v || v.split(/[\s,;y]+/).includes(String(k + 1)); }));
    },
    unRosco(n, filas) { const e = Array(n).fill(-1); filas.forEach(i => { e[i] = 0; }); return { actual: filas.length ? filas[0] : 0, e, vuelta: 1, terminado: !filas.length, ultimo: null, t: null }; },
    init(c, r) {
      const items = (c && c.items) || [], n = items.length, N = this.nRoscos(r);
      if (N < 2) return { actual: 0, e: Array(n).fill(0), vuelta: 1, terminado: n === 0, ultimo: null };
      const R = this.reparto(items, N).map(f => this.unRosco(n, f)), k = Math.max(0, R.findIndex(x => !x.terminado));
      return Object.assign(this.espejo(R[k]), { terminado: R.every(x => x.terminado), multi: { turno: k, r: R } });
    },
    espejo(x) { return { actual: x.actual, e: x.e.slice(), vuelta: x.vuelta, ultimo: x.ultimo }; },
    // Si se cambia el número de roscos con el concurso cargado, se empieza de cero con el nuevo número
    normalizar(st, c, r) {
      const N = this.nRoscos(r), n = ((c && c.items) || []).length;
      if (N >= 2 ? (!st.multi || st.multi.r.length !== N || st.multi.r[0].e.length !== n) : !!st.multi) return this.init(c, r);
      return st;
    },
    siguientePendiente(e, desde) { const n = e.length; for (let k = 1; k <= n; k++) { const i = (desde + k) % n; if (e[i] === 0) return i; } return -1; },
    nombreRosco(ctx, k) { const j = (ctx && ctx.jugadores) || []; return (j[k] && j[k].nombre) || `Rosco ${k + 1}`; },
    acciones(st0, c, r) {
      const st = this.normalizar(st0, c, r), t = st.terminado, L = [
        { id: 'empezar', label: '▶ Empezar / seguir', estilo: 'rosa', activo: !t },
        { id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: !t },
        { id: 'fallo', label: '✗ Fallo', activo: !t },
        { id: 'pasa', label: 'Pasapalabra', estilo: 'rosa', activo: !t }
      ];
      if (st.multi) st.multi.r.forEach((x, k) => L.push({ id: 'rosco' + (k + 1), label: `Turno: rosco ${k + 1}`, activo: k !== st.multi.turno && !x.terminado }));
      return L;
    },
    porItem: [{ id: 'ir', label: 'Ir a esta letra' }],
    aplicar(st0, a, args, ctx) {
      const r = ctx.reglas;
      if (a === 'reiniciar') return { estado: this.init(ctx.contenido, r), eventos: [] };
      const s = clone(this.normalizar(st0, ctx.contenido, r));
      return s.multi ? this.aplicarVarios(s, a, args, ctx) : this.aplicarUno(s, a, args, ctx);
    },
    aplicarUno(s, a, args, ctx) {
      const ev = [], r = ctx.reglas, n = s.e.length;
      const avanzar = () => { const sig = this.siguientePendiente(s.e, s.actual); if (sig < 0) { s.terminado = true; ev.push({ tipo: 'fin', aciertos: s.e.filter(x => x === 1).length }); ev.push({ tipo: '_crono', a: 'pausar' }); return; } if (sig <= s.actual) s.vuelta++; s.actual = sig; ev.push({ tipo: 'cambio', i: sig }); };
      if (s.terminado && a !== 'ir') return { estado: s, eventos: ev };
      if (a === 'empezar') ev.push({ tipo: '_crono', a: 'iniciar' });
      else if (a === 'acierto') { s.e[s.actual] = 1; s.ultimo = { i: s.actual, r: 'ok' }; ev.push({ tipo: 'acierto', i: s.actual }); if (Number(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: Number(r.puntos) }); avanzar(); }
      else if (a === 'fallo') { s.e[s.actual] = 2; s.ultimo = { i: s.actual, r: 'mal' }; ev.push({ tipo: 'fallo', i: s.actual }); if (r.pararCrono) ev.push({ tipo: '_crono', a: 'pausar' }); avanzar(); }
      else if (a === 'pasa') { s.ultimo = { i: s.actual, r: 'pasa' }; ev.push({ tipo: 'pasa', i: s.actual }); if (r.pararCrono) ev.push({ tipo: '_crono', a: 'pausar' }); avanzar(); }
      else if (a === 'ir') { const i = Number(args.i); if (i >= 0 && i < n) { s.actual = i; if (s.e[i] !== 0) s.e[i] = 0; s.terminado = false; ev.push({ tipo: 'cambio', i }); } }
      return { estado: s, eventos: ev };
    },
    // Segundos que le quedan al rosco con turno, leídos del cronómetro común
    restanteCrono(ctx) { const c = ctx.crono || {}; return c.corriendo ? Math.max(0, (c.finEn - ctx.ahora) / 1000) : Math.max(0, Number(c.restante) || 0); },
    totalCrono(ctx) { return Math.max(1, Number((ctx.crono || {}).total) || 150); },
    // Pasa el turno al rosco k: guarda el tiempo del que estaba, pone el suyo en el cronómetro y el turno del marcador
    darTurno(s, k, ctx, ev) {
      const M = s.multi, R = M.r; if (k === M.turno || !R[k]) return;
      const ant = R[M.turno]; Object.assign(ant, { actual: s.actual, e: s.e, vuelta: s.vuelta, ultimo: s.ultimo });
      ant.t = Math.round(this.restanteCrono(ctx) * 1000) / 1000;
      M.turno = k; Object.assign(s, this.espejo(R[k]));
      const t = R[k].t == null ? this.totalCrono(ctx) : R[k].t;
      ev.push({ tipo: '_crono', a: 'poner', segundos: t }, { tipo: '_turno', j: k }, { tipo: 'turnoRosco', k, nombre: this.nombreRosco(ctx, k) });
    },
    siguienteRosco(s, desde) { const R = s.multi.r, N = R.length; for (let d = 1; d < N; d++) { const k = (desde + d) % N; if (!R[k].terminado && R[k].t !== 0) return k; } return -1; },
    // Fin de la partida: ganan los que más aciertan (a igualdad, los que menos fallan)
    cerrar(s, ev) {
      s.terminado = true;
      const R = s.multi.r, ac = R.map(x => x.e.filter(v => v === 1).length), fa = R.map(x => x.e.filter(v => v === 2).length);
      const mejor = Math.max(...ac), cand = R.map((_, k) => k).filter(k => ac[k] === mejor), menos = Math.min(...cand.map(k => fa[k]));
      s.multi.ganadores = cand.filter(k => fa[k] === menos);
      ev.push({ tipo: 'fin', aciertos: ac[s.multi.turno], porRosco: ac, ganadores: s.multi.ganadores }, { tipo: '_crono', a: 'pausar' });
    },
    aplicarVarios(s, a, args, ctx) {
      const ev = [], r = ctx.reglas, M = s.multi, R = M.r;
      if (R.some(x => x.t == null)) { const T = this.totalCrono(ctx); R.forEach((x, k) => { if (x.t == null && k !== M.turno) x.t = T; }); }
      const yo = () => R[M.turno], guarda = () => Object.assign(yo(), { actual: s.actual, e: s.e, vuelta: s.vuelta, ultimo: s.ultimo });
      // Acaba el rosco con turno (completo): pasa al siguiente que quede o se cierra la partida
      const acabaEste = () => { yo().terminado = true; guarda(); ev.push({ tipo: 'roscoCompleto', k: M.turno, aciertos: s.e.filter(x => x === 1).length }); const k = this.siguienteRosco(s, M.turno); ev.push({ tipo: '_crono', a: 'pausar' }); if (k < 0) this.cerrar(s, ev); else this.darTurno(s, k, ctx, ev); };
      const avanzar = (pasaTurno) => {
        const sig = this.siguientePendiente(s.e, s.actual);
        if (sig < 0) return acabaEste();
        if (sig <= s.actual) s.vuelta++; s.actual = sig; guarda(); ev.push({ tipo: 'cambio', i: sig });
        if (pasaTurno && r.pasarTurno !== false) { const k = this.siguienteRosco(s, M.turno); if (k >= 0) this.darTurno(s, k, ctx, ev); }
      };
      if (s.terminado && a !== 'ir') return { estado: s, eventos: ev };
      const m = /^rosco([1-4])$/.exec(a);
      if (m) { const k = Number(m[1]) - 1; if (R[k] && !R[k].terminado) { ev.push({ tipo: '_crono', a: 'pausar' }); this.darTurno(s, k, ctx, ev); } }
      else if (a === 'empezar') ev.push({ tipo: '_turno', j: M.turno }, { tipo: '_crono', a: 'iniciar' });
      else if (a === 'acierto') { s.e[s.actual] = 1; s.ultimo = { i: s.actual, r: 'ok' }; ev.push({ tipo: 'acierto', i: s.actual, k: M.turno }); if (Number(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: Number(r.puntos) }); avanzar(false); }
      else if (a === 'fallo') { s.e[s.actual] = 2; s.ultimo = { i: s.actual, r: 'mal' }; ev.push({ tipo: 'fallo', i: s.actual, k: M.turno }); if (r.pararCrono || r.pasarTurno !== false) ev.push({ tipo: '_crono', a: 'pausar' }); avanzar(true); }
      else if (a === 'pasa') { s.ultimo = { i: s.actual, r: 'pasa' }; ev.push({ tipo: 'pasa', i: s.actual, k: M.turno }); if (r.pararCrono || r.pasarTurno !== false) ev.push({ tipo: '_crono', a: 'pausar' }); avanzar(true); }
      else if (a === 'ir') {
        // corrige una letra del rosco con turno; si la letra es solo de otro rosco, el turno pasa a ese rosco
        const i = Number(args.i); if (!(i >= 0 && i < s.e.length)) return { estado: s, eventos: ev };
        if (s.e[i] === -1) { const k = R.findIndex(x => x.e[i] !== -1); if (k < 0) return { estado: s, eventos: ev }; guarda(); ev.push({ tipo: '_crono', a: 'pausar' }); this.darTurno(s, k, ctx, ev); }
        s.actual = i; s.e[i] = 0; yo().terminado = false; if (yo().t === 0) yo().t = null; s.terminado = false; delete M.ganadores; guarda(); ev.push({ tipo: 'cambio', i });
      }
      return { estado: s, eventos: ev };
    },
    // Con varios roscos, al acabarse el tiempo del que tiene turno, ese rosco se cierra y el turno pasa al siguiente
    alAcabarTiempo(st, ctx) {
      if (!st.multi || st.terminado) return null;
      const s = clone(st), ev = [], M = s.multi, R = M.r;
      Object.assign(R[M.turno], { actual: s.actual, e: s.e, vuelta: s.vuelta, ultimo: s.ultimo, t: 0, terminado: true });
      ev.push({ tipo: 'roscoSinTiempo', k: M.turno });
      const k = this.siguienteRosco(s, M.turno);
      if (k < 0) this.cerrar(s, ev); else this.darTurno(s, k, ctx, ev);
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
  },
  /* ------------------------------------------------------------------ */
  // ¿Quién soy?: pistas que salen una a una; cuantas menos hagan falta, más puntos
  pistas: {
    nombre: '¿Quién soy? (pistas)',
    descripcion: 'La respuesta se adivina con pistas que van saliendo de una en una. Cuantas menos pistas hagan falta, más puntos vale.',
    como: '¿Quién soy? / Adivina con pistas',
    campos: [
      { k: 'respuesta', label: 'Respuesta', tipo: 'texto' },
      { k: 'categoria', label: 'Categoría (opcional)', tipo: 'texto' },
      { k: 'pista1', label: 'Pista 1 (la más difícil)', tipo: 'texto' },
      { k: 'pista2', label: 'Pista 2', tipo: 'texto' },
      { k: 'pista3', label: 'Pista 3', tipo: 'texto' },
      { k: 'pista4', label: 'Pista 4', tipo: 'texto' },
      { k: 'pista5', label: 'Pista 5 (la más fácil)', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen al resolver (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Una fila por personaje, lugar u objeto. Las pistas van de la más difícil a la más fácil; las vacías no salen.',
    reglas: [
      { k: 'puntosInicio', label: 'Puntos si se acierta con la primera pista', tipo: 'numero', def: 50 },
      { k: 'restaPista', label: 'Puntos que se pierden por cada pista más', tipo: 'numero', def: 10 },
      { k: 'mostrarCategoria', label: 'Mostrar la categoría en pantalla', tipo: 'bool', def: true }
    ],
    eventos: { pista: 'Sale una pista', acierto: 'Acierto', fallo: 'Fallo', revelar: 'Se enseña la respuesta', cambio: 'Siguiente' },
    sonidos: { pista: 'synth:brillo', acierto: 'synth:fanfarria', fallo: 'synth:error', revelar: 'synth:whoosh', cambio: 'synth:whoosh' },
    lista(it) { return ['pista1', 'pista2', 'pista3', 'pista4', 'pista5'].map(k => String((it || {})[k] || '').trim()).filter(Boolean); },
    valor(r, vistas) { return Math.max(0, (Number(r.puntosInicio) || 0) - (Math.max(1, vistas) - 1) * (Number(r.restaPista) || 0)); },
    init() { return { idx: 0, vistas: 1, fase: 'jugando' }; },
    acciones(st, c, r) {
      const items = c.items || [], n = items.length, N = this.lista(items[st.idx]).length, jug = st.fase === 'jugando' && n > 0;
      return [
        { id: 'anterior', label: '◀ Anterior', activo: st.idx > 0 },
        { id: 'pista', label: `Otra pista (${Math.min(st.vistas, N)}/${N})`, estilo: 'rosa', activo: jug && st.vistas < N },
        { id: 'acierto', label: `✓ Acierto (${this.valor(r, st.vistas)})`, estilo: 'oro', activo: jug },
        { id: 'fallo', label: '✗ Fallo', activo: jug },
        { id: 'revelar', label: 'Enseñar respuesta', activo: jug },
        { id: 'siguiente', label: 'Siguiente ▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], N = this.lista(items[s.idx]).length, jug = s.fase === 'jugando' && items.length > 0;
      const go = i => { if (i < 0 || i >= items.length) return; s.idx = i; s.vistas = 1; s.fase = 'jugando'; ev.push({ tipo: 'cambio', idx: i }); };
      if (a === 'pista' && jug && s.vistas < N) { s.vistas++; ev.push({ tipo: 'pista', n: s.vistas }); }
      else if (a === 'acierto' && jug) { s.fase = 'acertado'; const p = this.valor(ctx.reglas, s.vistas); ev.push({ tipo: 'acierto', puntos: p }); if (p) ev.push({ tipo: '_puntosTurno', delta: p }); }
      else if (a === 'fallo' && jug) ev.push({ tipo: 'fallo' });
      else if (a === 'revelar' && jug) { s.fase = 'revelado'; ev.push({ tipo: 'revelar' }); }
      else if (a === 'siguiente') go(s.idx + 1);
      else if (a === 'anterior') go(s.idx - 1);
      else if (a === 'ir') go(Number(args.i));
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  // Acierta la cifra: cada jugador dice una cifra (un precio, un año, una cantidad) y gana el que más se acerca
  cifra: {
    nombre: 'Acierta la cifra',
    descripcion: 'Cada concursante dice una cifra (un precio, un año, una cantidad) y se revela la real con un contador. Gana quien más se acerca, con o sin pasarse.',
    como: 'El precio justo / ¿Cuánto cuesta?',
    campos: [
      { k: 'texto', label: 'Qué hay que adivinar', tipo: 'texto' },
      { k: 'valor', label: 'Cifra real', tipo: 'numero' },
      { k: 'unidad', label: 'Unidad (€, km, años…)', tipo: 'texto' },
      { k: 'pista', label: 'Pista o detalle (opcional)', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Una fila por objeto o pregunta. En el directo se apunta la cifra de cada concursante y después se revela.',
    reglas: [
      { k: 'modo', label: 'Quién gana', tipo: 'select', opciones: [['sinPasarse', 'El más cercano sin pasarse'], ['cercano', 'El más cercano (por arriba o por abajo)']], def: 'sinPasarse' },
      { k: 'puntos', label: 'Puntos para quien gana', tipo: 'numero', def: 100 },
      { k: 'exacto', label: 'Puntos extra si alguien clava la cifra', tipo: 'numero', def: 0 },
      { k: 'decimales', label: 'Decimales a mostrar', tipo: 'numero', def: 0 }
    ],
    eventos: { apuesta: 'Un concursante dice su cifra', revelar: 'Se revela la cifra', ganador: 'Hay ganador', nadie: 'Nadie gana (todos se pasan)', exacto: 'Cifra clavada', cambio: 'Siguiente' },
    sonidos: { apuesta: 'synth:tic', revelar: 'synth:redoble', ganador: 'synth:fanfarria', nadie: 'synth:error', exacto: 'synth:fanfarria', cambio: 'synth:whoosh', contador: 'synth:tic' },
    init() { return { idx: 0, fase: 'apostando', apuestas: {}, ganadores: [] }; },
    ganadores(apuestas, valor, modo) {
      let c = Object.entries(apuestas).map(([j, v]) => ({ j: Number(j), v: Number(v) })).filter(x => isFinite(x.v));
      if (modo !== 'cercano') c = c.filter(x => x.v <= valor);
      if (!c.length) return [];
      const d = x => Math.abs(valor - x.v), mejor = Math.min(...c.map(d));
      return c.filter(x => d(x) === mejor).map(x => x.j);
    },
    acciones(st, c) {
      const n = (c.items || []).length, ap = st.fase === 'apostando';
      return [
        { id: 'anterior', label: '◀ Anterior', activo: st.idx > 0 },
        { id: 'revelar', label: 'Revelar cifra', estilo: 'oro', activo: ap && n > 0 && Object.keys(st.apuestas).length > 0 },
        { id: 'siguiente', label: 'Siguiente ▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, it = items[s.idx];
      const go = i => { if (i < 0 || i >= items.length) return; Object.assign(s, this.init(), { idx: i }); ev.push({ tipo: 'cambio', idx: i }); };
      if (a === 'apuesta' && s.fase === 'apostando') {
        const j = Number(args.j), v = Number(String(args.v ?? '').replace(',', '.'));
        if (Number.isInteger(j) && j >= 0 && j < 16 && String(args.v ?? '').trim() !== '' && isFinite(v)) { s.apuestas[j] = v; ev.push({ tipo: 'apuesta', j, v }); }
      }
      else if (a === 'quitarApuesta' && s.fase === 'apostando') delete s.apuestas[Number(args.j)];
      else if (a === 'revelar' && s.fase === 'apostando' && it && Object.keys(s.apuestas).length) {
        const valor = Number(it.valor) || 0; s.fase = 'revelado'; s.ganadores = this.ganadores(s.apuestas, valor, r.modo);
        ev.push({ tipo: 'revelar', valor });
        if (s.ganadores.length) {
          ev.push({ tipo: 'ganador', js: s.ganadores });
          s.ganadores.forEach(j => { const clava = Number(s.apuestas[j]) === valor, p = (Number(r.puntos) || 0) + (clava ? Number(r.exacto) || 0 : 0); if (clava) ev.push({ tipo: 'exacto', j }); if (p) ev.push({ tipo: '_puntos', j, delta: p }); });
        } else ev.push({ tipo: 'nadie' });
      }
      else if (a === 'siguiente') go(s.idx + 1);
      else if (a === 'anterior') go(s.idx - 1);
      else if (a === 'reiniciar') return { estado: Object.assign(this.init(), { idx: s.idx }), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  // Verdadero o falso: ronda rápida de afirmaciones
  vf: {
    nombre: 'Verdadero o falso',
    descripcion: 'Ronda rápida de afirmaciones: el concursante dice verdadero o falso y se pasa sola a la siguiente. Ideal contra el cronómetro.',
    como: 'Verdadero o falso / Ronda rápida',
    campos: [
      { k: 'afirmacion', label: 'Afirmación', tipo: 'texto' },
      { k: 'correcta', label: 'Es…', tipo: 'select', opciones: [['v', 'Verdadera'], ['f', 'Falsa']], def: 'v' },
      { k: 'explicacion', label: 'Explicación (opcional, sale al responder)', tipo: 'texto' }
    ],
    ayudaContenido: 'Una fila por afirmación. Usa el cronómetro común para hacerla contrarreloj.',
    reglas: [
      { k: 'puntos', label: 'Puntos por acierto (al jugador con turno)', tipo: 'numero', def: 10 },
      { k: 'avanzar', label: 'Pasar sola a la siguiente al responder', tipo: 'bool', def: true },
      { k: 'textoV', label: 'Texto de «verdadero»', tipo: 'texto', def: 'VERDADERO' },
      { k: 'textoF', label: 'Texto de «falso»', tipo: 'texto', def: 'FALSO' },
      { k: 'textoFin', label: 'Rótulo al acabar', tipo: 'texto', def: '¡Ronda terminada!' }
    ],
    eventos: { acierto: 'Acierto', fallo: 'Fallo', pasa: 'Pasa', cambio: 'Siguiente afirmación', fin: 'Ronda terminada' },
    sonidos: { acierto: 'synth:ding', fallo: 'synth:error', pasa: 'synth:whoosh', cambio: 'ninguno', fin: 'synth:fanfarria' },
    init(c) { const n = (c.items || []).length; return { idx: 0, res: Array(n).fill(0), ultima: null, fin: n === 0 }; },
    siguiente(res, desde) { const n = res.length; for (let k = 1; k <= n; k++) { const i = (desde + k) % n; if (res[i] === 0) return i; } return -1; },
    acciones(st, c, r) {
      const n = (c.items || []).length, pend = !st.fin && st.res[st.idx] === 0;
      return [
        { id: 'anterior', label: '◀', activo: st.idx > 0 },
        { id: 'verdadero', label: '✓ ' + (r.textoV || 'VERDADERO'), estilo: 'rosa', activo: pend },
        { id: 'falso', label: '✗ ' + (r.textoF || 'FALSO'), estilo: 'rosa', activo: pend },
        { id: 'pasar', label: 'Pasa', activo: pend && st.res.filter(x => x === 0).length > 1 },
        { id: 'siguiente', label: '▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas;
      if (s.res.length !== items.length) { const n = items.length; s.res = Array(n).fill(0).map((_, i) => s.res[i] || 0); if (s.idx >= n) s.idx = 0; }
      const pend = !s.fin && items[s.idx] && s.res[s.idx] === 0;
      const avanza = () => { const k = this.siguiente(s.res, s.idx); if (k < 0) { s.fin = true; ev.push({ tipo: 'fin' }); } else if (r.avanzar !== false) { s.idx = k; ev.push({ tipo: 'cambio', idx: k }); } };
      if ((a === 'verdadero' || a === 'falso') && pend) {
        const resp = a === 'verdadero' ? 'v' : 'f', ok = resp === (items[s.idx].correcta === 'f' ? 'f' : 'v');
        s.res[s.idx] = ok ? 1 : 2; s.ultima = { i: s.idx, resp, ok }; ev.push({ tipo: ok ? 'acierto' : 'fallo', i: s.idx });
        if (ok && Number(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: Number(r.puntos) });
        avanza();
      }
      else if (a === 'pasar' && pend) { const k = this.siguiente(s.res, s.idx); if (k >= 0) { s.ultima = null; ev.push({ tipo: 'pasa', i: s.idx }); s.idx = k; ev.push({ tipo: 'cambio', idx: k }); } }
      else if ((a === 'siguiente' || a === 'anterior' || a === 'ir') && items.length) {
        const i = a === 'ir' ? Number(args.i) : s.idx + (a === 'siguiente' ? 1 : -1);
        if (Number.isInteger(i) && i >= 0 && i < items.length) { s.idx = i; s.ultima = null; if (a === 'ir') { s.res[i] = 0; s.fin = false; } ev.push({ tipo: 'cambio', idx: i }); }
      }
      else if (a === 'reiniciar') return { estado: this.init(ctx.contenido), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  // Parejas: cartas boca abajo; se levantan de dos en dos buscando pareja
  parejas: {
    nombre: 'Parejas (memoria)',
    descripcion: 'Cartas boca abajo que se levantan de dos en dos para encontrar las parejas: iguales o relacionadas (país y capital, autor y obra…).',
    como: 'Memory / Juego de parejas',
    campos: [
      { k: 'a', label: 'Carta A', tipo: 'texto' },
      { k: 'b', label: 'Carta B (vacía: igual que la A)', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen de la carta A (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Una fila por pareja (hasta 12). Cada fila da dos cartas: la A y la B.',
    reglas: [
      { k: 'puntos', label: 'Puntos por pareja (al jugador con turno)', tipo: 'numero', def: 10 },
      { k: 'pasarTurno', label: 'Pasar el turno al fallar', tipo: 'bool', def: false },
      { k: 'textoFin', label: 'Rótulo al completar', tipo: 'texto', def: '¡Todas las parejas!' }
    ],
    eventos: { voltea: 'Se levanta una carta', pareja: 'Pareja encontrada', noPareja: 'No es pareja', tapa: 'Se tapan las cartas', fin: 'Todas encontradas' },
    sonidos: { voltea: 'synth:tic', pareja: 'synth:ding', noPareja: 'synth:error', tapa: 'synth:whoosh', fin: 'synth:fanfarria' },
    n(c) { return Math.min(12, (c.items || []).length); },
    init(c, r) { const n = this.n(c || {}); return { orden: barajar(2 * n, (r && r.semilla) || 2026), abiertas: [], hechas: [], intentos: 0, fin: n === 0, semilla: (r && r.semilla) || 2026 }; },
    acciones(st) {
      return [
        { id: 'tapar', label: 'Tapar las dos cartas', estilo: 'rosa', activo: st.abiertas.length === 2 },
        { id: 'barajar', label: 'Barajar de nuevo', activo: true }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], n = this.n(ctx.contenido), r = ctx.reglas;
      if (s.orden.length !== 2 * n) return { estado: this.init(ctx.contenido, r), eventos: ev };
      if (a === 'voltear' && !s.fin) {
        const p = Number(args.i); if (!Number.isInteger(p) || p < 0 || p >= s.orden.length) return { estado: s, eventos: ev };
        const item = k => Math.floor(s.orden[k] / 2);
        if (s.hechas.includes(item(p))) return { estado: s, eventos: ev };
        if (s.abiertas.length === 2) { s.abiertas = []; ev.push({ tipo: 'tapa' }); } // la tercera carta tapa las dos anteriores
        if (s.abiertas.includes(p)) return { estado: s, eventos: ev };
        s.abiertas.push(p); ev.push({ tipo: 'voltea', p });
        if (s.abiertas.length === 2) {
          s.intentos++; const [p1, p2] = s.abiertas;
          if (item(p1) === item(p2)) {
            s.hechas.push(item(p1)); s.abiertas = []; ev.push({ tipo: 'pareja', i: item(p1), p: [p1, p2] });
            if (Number(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: Number(r.puntos) });
            if (s.hechas.length === n) { s.fin = true; ev.push({ tipo: 'fin' }); }
          } else { ev.push({ tipo: 'noPareja', p: [p1, p2] }); if (r.pasarTurno) ev.push({ tipo: '_siguienteTurno' }); }
        }
      }
      else if (a === 'tapar' && s.abiertas.length) { s.abiertas = []; ev.push({ tipo: 'tapa' }); }
      else if (a === 'barajar' || a === 'reiniciar') { const sem = (Number(s.semilla) || 2026) + 7919; return { estado: Object.assign(this.init(ctx.contenido, { semilla: sem })), eventos: [{ tipo: 'tapa' }] }; }
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  // Ordena: el concursante coloca fotos, fechas o hechos en orden; se comprueba posición a posición
  ordena: {
    nombre: 'Ordena (¿en qué orden pasó?)',
    descripcion: 'Tarjetas barajadas (con foto o sin ella) que el concursante coloca en orden: cronológico, de mayor a menor… Se comprueba hueco a hueco y se enseña la solución.',
    como: '¿En qué orden pasó? / Ordena la historia',
    campos: [
      { k: 'texto', label: 'Tarjeta', tipo: 'texto' },
      { k: 'dato', label: 'Dato que sale al comprobar (fecha, cifra…)', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' },
      { k: 'ronda', label: 'Ronda (opcional: agrupa tarjetas)', tipo: 'texto' }
    ],
    ayudaContenido: 'Escribe las tarjetas YA en el orden correcto: la primera fila es la primera. En pantalla salen barajadas. Con la columna «Ronda» puedes hacer varias rondas (máx. 8 tarjetas cada una).',
    reglas: [
      { k: 'enunciado', label: 'Enunciado', tipo: 'texto', def: 'Ordena de más antiguo a más reciente' },
      { k: 'puntos', label: 'Puntos por tarjeta bien colocada (al jugador con turno)', tipo: 'numero', def: 10 },
      { k: 'bonus', label: 'Puntos extra si todo está bien', tipo: 'numero', def: 20 },
      { k: 'semilla', label: 'Semilla del barajado', tipo: 'numero', def: 2026 },
      { k: 'textoPerfecto', label: 'Rótulo si está todo bien', tipo: 'texto', def: '¡Orden perfecto!' }
    ],
    eventos: { coloca: 'Se coloca una tarjeta', quita: 'Se quita una tarjeta', compruebaOk: 'Tarjeta bien colocada', compruebaMal: 'Tarjeta mal colocada', perfecto: 'Todo bien', solucion: 'Se enseña la solución', cambio: 'Cambio de ronda' },
    sonidos: { coloca: 'synth:tic', quita: 'synth:apagado', compruebaOk: 'synth:ding', compruebaMal: 'synth:error', perfecto: 'synth:fanfarria', solucion: 'synth:whoosh', cambio: 'synth:whoosh' },
    rondas(c) {
      const items = (c.items || []), grupos = [], pos = {};
      items.forEach((it, i) => { const g = String(it.ronda || '').trim(); if (!(g in pos)) { pos[g] = grupos.length; grupos.push([]); } if (grupos[pos[g]].length < 8) grupos[pos[g]].push(i); });
      return grupos;
    },
    init(c, r) {
      const R = this.rondas(c || {}), sem = Number((r || {}).semilla) || 2026;
      return { r: 0, prop: [], fase: 'ordenando', res: [], baraja: R.map((g, k) => barajar(g.length, sem + k * 101).map(x => g[x])) };
    },
    acciones(st, c) {
      const R = this.rondas(c), g = R[st.r] || [], lleno = st.prop.length === g.length && g.length > 0;
      return [
        { id: 'anterior', label: '◀ Ronda', activo: st.r > 0 },
        { id: 'quitar', label: '⟲ Quitar última', activo: st.fase === 'ordenando' && st.prop.length > 0 },
        { id: 'comprobar', label: 'Comprobar', estilo: 'oro', activo: st.fase === 'ordenando' && lleno },
        { id: 'solucion', label: 'Enseñar solución', estilo: 'rosa', activo: st.fase !== 'solucion' && g.length > 0 },
        { id: 'siguiente', label: 'Ronda ▶', activo: st.r < R.length - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], R = this.rondas(ctx.contenido), r = ctx.reglas;
      if (s.baraja.length !== R.length || (s.baraja[s.r] || []).length !== (R[s.r] || []).length) return { estado: this.init(ctx.contenido, r), eventos: [] };
      const g = R[s.r] || [];
      if (a === 'colocar' && s.fase === 'ordenando') {
        const i = Number(args.i); if (!g.includes(i)) return { estado: s, eventos: ev };
        const k = s.prop.indexOf(i);
        if (k >= 0) { s.prop.splice(k, 1); ev.push({ tipo: 'quita', i }); }
        else if (s.prop.length < g.length) { s.prop.push(i); ev.push({ tipo: 'coloca', i, pos: s.prop.length - 1 }); }
      }
      else if (a === 'quitar' && s.fase === 'ordenando' && s.prop.length) { const i = s.prop.pop(); ev.push({ tipo: 'quita', i }); }
      else if (a === 'limpiar' && s.fase === 'ordenando') { s.prop = []; ev.push({ tipo: 'quita' }); }
      else if (a === 'comprobar' && s.fase === 'ordenando' && s.prop.length === g.length && g.length) {
        s.res = s.prop.map((i, p) => i === g[p] ? 1 : 2); s.fase = 'comprobado';
        const ok = s.res.filter(x => x === 1).length;
        s.res.forEach((x, p) => ev.push({ tipo: x === 1 ? 'compruebaOk' : 'compruebaMal', pos: p }));
        if (ok && Number(r.puntos)) ev.push({ tipo: '_puntosTurno', delta: ok * Number(r.puntos) });
        if (ok === g.length) { ev.push({ tipo: 'perfecto' }); if (Number(r.bonus)) ev.push({ tipo: '_puntosTurno', delta: Number(r.bonus) }); }
      }
      else if (a === 'solucion' && s.fase !== 'solucion' && g.length) { s.fase = 'solucion'; ev.push({ tipo: 'solucion' }); }
      else if ((a === 'siguiente' || a === 'anterior' || a === 'ir') && R.length) {
        const k = a === 'ir' ? Number(args.i) : s.r + (a === 'siguiente' ? 1 : -1);
        if (Number.isInteger(k) && k >= 0 && k < R.length && k !== s.r) { s.r = k; s.prop = []; s.res = []; s.fase = 'ordenando'; ev.push({ tipo: 'cambio', idx: k }); }
      }
      else if (a === 'reiniciar') return { estado: this.init(ctx.contenido, r), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  // Escalera de premios: preguntas de dificultad creciente, comodines y escalones asegurados
  escalera: {
    nombre: 'Escalera de premios',
    descripcion: 'Un concursante sube una escalera de preguntas con premios crecientes. Tiene comodines (50 %, público y llamada), escalones asegurados y puede plantarse.',
    como: 'Concurso de la escalera / Preguntas por un premio',
    campos: [
      { k: 'pregunta', label: 'Pregunta', tipo: 'texto' },
      { k: 'a', label: 'A', tipo: 'texto' }, { k: 'b', label: 'B', tipo: 'texto' },
      { k: 'c', label: 'C', tipo: 'texto' }, { k: 'd', label: 'D', tipo: 'texto' },
      { k: 'correcta', label: 'Correcta', tipo: 'select', opciones: [['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', 'D']], def: 'a' }
    ],
    ayudaContenido: 'Una fila por escalón, de la más fácil a la más difícil. Si hay más preguntas que premios, sobran las últimas.',
    reglas: [
      { k: 'premios', label: 'Premios de cada escalón (separados por comas)', tipo: 'texto', def: '100, 200, 300, 500, 1000, 2000, 5000, 10000, 25000, 50000' },
      { k: 'seguros', label: 'Escalones asegurados (números de escalón, separados por comas)', tipo: 'texto', def: '5, 8' },
      { k: 'prefijo', label: 'Antes de la cifra', tipo: 'texto', def: '' },
      { k: 'sufijo', label: 'Después de la cifra', tipo: 'texto', def: ' €' },
      { k: 'c50', label: 'Comodín 50 %', tipo: 'bool', def: true },
      { k: 'cPublico', label: 'Comodín del público (abre la votación)', tipo: 'bool', def: true },
      { k: 'cLlamada', label: 'Comodín de la llamada', tipo: 'bool', def: true },
      { k: 'segLlamada', label: 'Segundos de la llamada', tipo: 'numero', def: 30 },
      { k: 'sumar', label: 'Sumar el premio final al marcador', tipo: 'bool', def: false }
    ],
    eventos: { pregunta: 'Aparece la pregunta', elegida: 'Respuesta elegida', correcta: 'Respuesta correcta', fallo: 'Respuesta fallada', sube: 'Sube un escalón', comodin: 'Comodín', planta: 'Se planta', gana: 'Escalera completa', cambio: 'Siguiente pregunta' },
    sonidos: { pregunta: 'synth:whoosh', elegida: 'synth:encendido', correcta: 'synth:fanfarria', fallo: 'synth:error', sube: 'synth:brillo', comodin: 'synth:brillo', planta: 'synth:campanilla', gana: 'synth:impacto', cambio: 'ninguno', suspense: 'synth:redoble' },
    premios(r) { return String(r.premios || '').split(/[,;\n]/).map(x => Number(String(x).replace(/[^\d.-]/g, ''))).filter(x => isFinite(x) && String(x) !== ''); },
    seguros(r) { return String(r.seguros || '').split(/[,;\s]+/).map(Number).filter(x => x > 0); },
    // Lo que se lleva si falla en el escalón «nivel» (0 = primero): el último asegurado ya superado
    seguro(r, nivel) { const P = this.premios(r); const s = this.seguros(r).filter(n => n <= nivel).sort((a, b) => b - a)[0]; return s ? (P[s - 1] || 0) : 0; },
    niveles(c, r) { return Math.min((c.items || []).length, this.premios(r).length || (c.items || []).length); },
    init() { return { nivel: 0, fase: 'oculta', elegida: null, quitadas: [], usados: [], fin: null, ganado: 0 }; },
    acciones(st, c, r) {
      const n = this.niveles(c, r), jugando = !st.fin, op = jugando && ['pregunta', 'elegida'].includes(st.fase);
      return [
        { id: 'mostrar', label: 'Mostrar pregunta', estilo: 'rosa', activo: jugando && st.fase === 'oculta' && st.nivel < n },
        { id: 'revelar', label: 'Revelar', estilo: 'oro', activo: jugando && st.fase === 'elegida' },
        { id: 'subir', label: 'Siguiente escalón ▶', estilo: 'rosa', activo: jugando && st.fase === 'acertada' },
        { id: 'c50', label: '50 %', activo: op && r.c50 !== false && !st.usados.includes('c50') },
        { id: 'publico', label: 'Público', activo: op && r.cPublico !== false && !st.usados.includes('publico') },
        { id: 'llamada', label: 'Llamada', activo: op && r.cLlamada !== false && !st.usados.includes('llamada') },
        { id: 'plantarse', label: 'Se planta', activo: jugando && (st.nivel > 0 || st.fase === 'acertada') && ['oculta', 'pregunta', 'acertada'].includes(st.fase) }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, P = this.premios(r), n = this.niveles(ctx.contenido, r), q = items[s.nivel] || {};
      const opts = ['a', 'b', 'c', 'd'].filter(k => (q[k] || '').trim());
      const terminar = (fin, ganado) => { s.fin = fin; s.ganado = ganado; if (r.sumar && ganado) ev.push({ tipo: '_puntosTurno', delta: ganado }); };
      if (s.fin && !['reiniciar', 'deshacerFin'].includes(a)) return { estado: s, eventos: ev };
      if (a === 'mostrar' && s.fase === 'oculta' && s.nivel < n) { s.fase = 'pregunta'; ev.push({ tipo: 'pregunta', nivel: s.nivel }); }
      else if (a === 'elegir' && ['pregunta', 'elegida'].includes(s.fase) && opts.includes(args.k) && !s.quitadas.includes(args.k)) { s.elegida = args.k; s.fase = 'elegida'; ev.push({ tipo: 'elegida', k: args.k }); }
      else if (a === 'revelar' && s.fase === 'elegida') {
        if (s.elegida === q.correcta) {
          s.fase = 'acertada'; ev.push({ tipo: 'correcta', k: q.correcta }, { tipo: 'sube', nivel: s.nivel });
          if (s.nivel >= n - 1) { s.fase = 'acertada'; ev.push({ tipo: 'gana' }); terminar('gana', P[n - 1] || 0); }
        } else { s.fase = 'fallada'; ev.push({ tipo: 'fallo', k: q.correcta }); terminar('fallo', this.seguro(r, s.nivel)); }
      }
      else if (a === 'subir' && s.fase === 'acertada' && s.nivel < n - 1) { s.nivel++; s.fase = 'oculta'; s.elegida = null; s.quitadas = []; ev.push({ tipo: 'cambio', nivel: s.nivel }); }
      else if (a === 'plantarse' && (s.nivel > 0 || s.fase === 'acertada') && ['oculta', 'pregunta', 'acertada'].includes(s.fase)) {
        const ganado = s.fase === 'acertada' ? (P[s.nivel] || 0) : (P[s.nivel - 1] || 0); ev.push({ tipo: 'planta' }); terminar('planta', ganado);
      }
      else if (['c50', 'publico', 'llamada'].includes(a) && ['pregunta', 'elegida'].includes(s.fase) && !s.usados.includes(a)) {
        s.usados.push(a); ev.push({ tipo: 'comodin', k: a });
        if (a === 'c50') { const malas = opts.filter(k => k !== q.correcta && !s.quitadas.includes(k)), sem = (s.nivel + 1) * 7; while (malas.length > 1 && opts.length - s.quitadas.length > 2) { const k = malas.splice((sem + malas.length) % malas.length, 1)[0]; s.quitadas.push(k); } if (s.quitadas.includes(s.elegida)) { s.elegida = null; s.fase = 'pregunta'; } }
        if (a === 'publico') ev.push({ tipo: '_votacionPregunta' });
        if (a === 'llamada') ev.push({ tipo: '_crono', a: 'reiniciar', segundos: Number(r.segLlamada) || 30 }, { tipo: '_crono', a: 'visible', v: true }, { tipo: '_crono', a: 'iniciar' });
      }
      else if (a === 'devolverComodin') s.usados = s.usados.filter(x => x !== args.k);
      else if (a === 'ir') { const i = Number(args.i); if (Number.isInteger(i) && i >= 0 && i < n) { s.nivel = i; s.fase = 'oculta'; s.elegida = null; s.quitadas = []; s.fin = null; s.ganado = 0; ev.push({ tipo: 'cambio', nivel: i }); } }
      else if (a === 'deshacerFin') { s.fin = null; s.ganado = 0; if (s.fase === 'fallada') s.fase = 'elegida'; }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  // Ahorcado: se piden letras; cada fallo completa un trazo del dibujo
  ahorcado: {
    nombre: 'Ahorcado (palabra oculta)',
    descripcion: 'Una palabra o frase oculta. Se piden letras: las que están se destapan y cada fallo añade un trazo al dibujo. Si se completa, se pierde.',
    como: 'El ahorcado',
    campos: [
      { k: 'palabra', label: 'Palabra o frase', tipo: 'texto' },
      { k: 'pista', label: 'Pista (opcional)', tipo: 'texto' },
      { k: 'categoria', label: 'Categoría (opcional)', tipo: 'texto' }
    ],
    ayudaContenido: 'Una fila por palabra. Los acentos no cuentan (la A destapa también la Á); la Ñ es una letra aparte.',
    reglas: [
      { k: 'fallos', label: 'Fallos permitidos (trazos del dibujo)', tipo: 'numero', def: 7 },
      { k: 'puntosLetra', label: 'Puntos por cada letra destapada (al jugador con turno)', tipo: 'numero', def: 0 },
      { k: 'puntosResolver', label: 'Puntos por resolver', tipo: 'numero', def: 50 },
      { k: 'pasarTurno', label: 'Pasar el turno al fallar una letra', tipo: 'bool', def: false },
      { k: 'mostrarPista', label: 'Mostrar la pista en pantalla', tipo: 'bool', def: true }
    ],
    eventos: { acierto: 'Letra que está', fallo: 'Letra que no está', resuelto: 'Palabra resuelta', perdido: 'Dibujo completo (pierde)', cambio: 'Cambio de palabra' },
    sonidos: { acierto: 'synth:ding', fallo: 'synth:error', resuelto: 'synth:fanfarria', perdido: 'synth:bocina', cambio: 'synth:whoosh' },
    init() { return { idx: 0, usadas: [], fallos: 0, fase: 'jugando' }; },
    letrasDe(t) { return new Set([...String(t || '')].map(normLetra).filter(ch => /[A-ZÑ0-9]/.test(ch))); },
    acciones(st, c) {
      const n = (c.items || []).length, j = st.fase === 'jugando';
      return [
        { id: 'anterior', label: '◀', activo: st.idx > 0 },
        { id: 'resolver', label: '✓ Resuelve', estilo: 'oro', activo: j && n > 0 },
        { id: 'fallaResolver', label: '✗ Falla al resolver', activo: j && n > 0 },
        { id: 'siguiente', label: '▶', activo: st.idx < n - 1 }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, it = items[s.idx] || {}, max = Math.max(1, Math.min(12, Number(r.fallos) || 7));
      const L = this.letrasDe(it.palabra), fallar = () => { s.fallos++; if (s.fallos >= max) { s.fase = 'perdido'; ev.push({ tipo: 'perdido' }); } };
      if (a === 'letra' && s.fase === 'jugando') {
        const l = normLetra(String(args.l || '').slice(0, 1)); if (!/[A-ZÑ0-9]/.test(l) || s.usadas.includes(l)) return { estado: s, eventos: ev };
        s.usadas.push(l);
        if (L.has(l)) {
          const cuantas = [...String(it.palabra || '')].filter(ch => normLetra(ch) === l).length;
          ev.push({ tipo: 'acierto', l, n: cuantas }); if (Number(r.puntosLetra)) ev.push({ tipo: '_puntosTurno', delta: cuantas * Number(r.puntosLetra) });
          if ([...L].every(x => s.usadas.includes(x))) { s.fase = 'resuelto'; ev.push({ tipo: 'resuelto' }); if (Number(r.puntosResolver)) ev.push({ tipo: '_puntosTurno', delta: Number(r.puntosResolver) }); }
        } else { ev.push({ tipo: 'fallo', l }); fallar(); if (r.pasarTurno && s.fase === 'jugando') ev.push({ tipo: '_siguienteTurno' }); }
      }
      else if (a === 'resolver' && s.fase === 'jugando' && items.length) { s.fase = 'resuelto'; ev.push({ tipo: 'resuelto' }); if (Number(r.puntosResolver)) ev.push({ tipo: '_puntosTurno', delta: Number(r.puntosResolver) }); }
      else if (a === 'fallaResolver' && s.fase === 'jugando' && items.length) { ev.push({ tipo: 'fallo' }); fallar(); }
      else if (a === 'quitarFallo' && s.fallos > 0) { s.fallos--; if (s.fase === 'perdido') s.fase = 'jugando'; }
      else if ((a === 'siguiente' || a === 'anterior' || a === 'ir') && items.length) {
        const i = a === 'ir' ? Number(args.i) : s.idx + (a === 'siguiente' ? 1 : -1);
        if (Number.isInteger(i) && i >= 0 && i < items.length) { Object.assign(s, { idx: i, usadas: [], fallos: 0, fase: 'jugando' }); ev.push({ tipo: 'cambio', idx: i }); }
      }
      else if (a === 'reiniciar') return { estado: this.init(), eventos: ev };
      return { estado: s, eventos: ev };
    }
  },

  /* ------------------------------------------------------------------ */
  // Duelo cara a cara: dos relojes (como en el ajedrez). Corre el del que responde; al acertar pasa al rival.
  duelo: {
    nombre: 'Duelo cara a cara',
    descripcion: 'Dos concursantes, un reloj cada uno. Corre el del que tiene que responder; si acierta, para el suyo y empieza el del rival. Pasar cuesta segundos. Pierde quien se queda sin tiempo.',
    como: 'El duelo de los relojes',
    campos: [
      { k: 'pregunta', label: 'Pregunta o pista', tipo: 'texto' },
      { k: 'respuesta', label: 'Respuesta (solo la ve realización)', tipo: 'texto' },
      { k: 'imagen', label: 'Imagen (opcional)', tipo: 'imagen' }
    ],
    ayudaContenido: 'Una fila por pregunta; se van alternando. Pon muchas: en un duelo de 45 segundos caben 20 o 30.',
    reglas: [
      { k: 'segundos', label: 'Segundos de cada reloj', tipo: 'numero', def: 45 },
      { k: 'castigo', label: 'Segundos que cuesta pasar', tipo: 'numero', def: 3 },
      { k: 'puntosGanador', label: 'Puntos para el ganador', tipo: 'numero', def: 100 },
      { k: 'mostrarRespuesta', label: 'Enseñar la respuesta al acertar o pasar', tipo: 'bool', def: true }
    ],
    eventos: { empieza: 'Empieza el duelo', acierto: 'Acierto (cambia el reloj)', pasa: 'Pasa (pierde segundos)', pausa: 'Pausa', ultimos: 'Últimos 5 segundos', pierde: 'Se acaba un reloj', cambio: 'Siguiente pregunta' },
    sonidos: { empieza: 'synth:impacto', acierto: 'synth:ding', pasa: 'synth:whoosh', pausa: 'synth:tic', ultimos: 'synth:tic', pierde: 'synth:bocina', cambio: 'ninguno' },
    init(c, r) { const t = Math.max(5, Number((r || {}).segundos) || 45); return { js: [0, 1], t: [t, t], turno: 0, corriendo: false, finEn: 0, idx: 0, ultima: null, perdedor: -1, empezado: false }; },
    restante(s, ahora) { return s.corriendo ? Math.max(0, (s.finEn - ahora) / 1000) : s.t[s.turno]; },
    acciones(st) {
      const vivo = st.perdedor < 0;
      return [
        { id: 'empezar', label: st.empezado ? '▶ Seguir' : '▶ Empezar', estilo: 'rosa', activo: vivo && !st.corriendo },
        { id: 'acierto', label: '✓ Acierto', estilo: 'oro', activo: vivo && st.corriendo },
        { id: 'pasar', label: 'Pasa', activo: vivo && st.corriendo },
        { id: 'pausar', label: '❚❚ Pausa', activo: vivo && st.corriendo },
        { id: 'cambiarTurno', label: '⇄ Empieza el otro', activo: vivo && !st.empezado }
      ];
    },
    aplicar(st, a, args, ctx) {
      const s = clone(st), ev = [], items = ctx.contenido.items || [], r = ctx.reglas, ahora = ctx.ahora || Date.now();
      let programar = null;
      const arrancar = () => { s.corriendo = true; s.finEn = ahora + s.t[s.turno] * 1000; programar = { en: s.t[s.turno] * 1000 + 30, accion: 'tiempo' }; if (s.t[s.turno] > 5.2) ev.push({ tipo: '_programarAviso' }); };
      const congelar = () => { if (s.corriendo) { s.t[s.turno] = Math.round(this.restante(s, ahora) * 1000) / 1000; s.corriendo = false; s.finEn = 0; } };
      const siguientePregunta = () => { if (items.length) { s.idx = (s.idx + 1) % items.length; ev.push({ tipo: 'cambio', idx: s.idx }); } };
      if (a === 'empezar' && !s.corriendo && s.perdedor < 0) { if (!s.empezado) { s.empezado = true; ev.push({ tipo: 'empieza' }); } arrancar(); }
      else if (a === 'pausar' && s.corriendo) { congelar(); ev.push({ tipo: 'pausa' }); }
      else if (a === 'acierto' && s.corriendo) { congelar(); s.ultima = { i: s.idx, ok: true, j: s.turno }; ev.push({ tipo: 'acierto', j: s.turno }); s.turno = 1 - s.turno; siguientePregunta(); arrancar(); }
      else if (a === 'pasar' && s.corriendo) {
        congelar(); s.ultima = { i: s.idx, ok: false, j: s.turno }; s.t[s.turno] = Math.max(0, s.t[s.turno] - (Number(r.castigo) || 0)); ev.push({ tipo: 'pasa', j: s.turno }); siguientePregunta();
        if (s.t[s.turno] <= 0) { s.t[s.turno] = 0; s.perdedor = s.turno; ev.push({ tipo: 'pierde', j: s.turno }); this.premio(s, ev, r); } else arrancar();
      }
      else if (a === 'tiempo' && s.corriendo && ahora >= s.finEn - 80) { s.t[s.turno] = 0; s.corriendo = false; s.finEn = 0; s.perdedor = s.turno; ev.push({ tipo: 'pierde', j: s.turno }); this.premio(s, ev, r); }
      else if (a === 'aviso' && s.corriendo && s.finEn - ahora < 5600) ev.push({ tipo: 'ultimos', j: s.turno });
      else if (a === 'cambiarTurno' && !s.empezado) s.turno = 1 - s.turno;
      else if (a === 'pareja') { const n = (ctx.jugadores || []).length, x = Number(args.a), y = Number(args.b); if (x >= 0 && y >= 0 && x < n && y < n && x !== y && !s.empezado) s.js = [x, y]; }
      else if (a === 'segundos' && !s.corriendo) { const k = Number(args.k), v = Number(args.v); if ((k === 0 || k === 1) && v >= 0) { s.t[k] = v; if (s.perdedor === k && v > 0) s.perdedor = -1; } }
      else if (a === 'saltar') siguientePregunta();
      else if (a === 'reiniciar') return { estado: Object.assign(this.init(ctx.contenido, r), { js: s.js }), eventos: ev };
      return { estado: s, eventos: ev, programar };
    },
    premio(s, ev, r) { const g = s.js[1 - s.perdedor]; if (Number(r.puntosGanador)) ev.push({ tipo: '_puntos', j: g, delta: Number(r.puntosGanador) }); },
    // Tras recuperar o deshacer: vuelve a programar el fin del reloj
    retomar(s, ctx) { if (!s.corriendo) return null; const falta = s.finEn - (ctx.ahora || Date.now()); return { en: Math.max(0, falta) + 30, accion: 'tiempo' }; }
  }
};

// 3.4: veinticinco concursos más (en su propio archivo)
const M34 = require('./modulos34')({ clone, barajar, mulberry32, normLetra, partesHueco, colocarBarcos });
Object.assign(MODULOS, M34.modulos);

// Eventos comunes a todas las plantillas
const EVENTOS_COMUNES = {
  presentar: 'Presentar tablero (entrada)', escena: 'Cambio de escena', puntos: 'Cambio de puntos', tiempoAviso: 'Aviso de tiempo (10 s)',
  tiempoFin: 'Fin del tiempo', rotuloEntra: 'Entra un rótulo', rotuloSale: 'Sale un rótulo',
  pulsadorArmado: 'Pulsadores armados', pulsado: 'Alguien pulsa primero', turno: 'Cambio de turno',
  apuesta: 'Se hace una apuesta', apuestaGanada: 'Apuesta ganada', apuestaPerdida: 'Apuesta perdida', comodin: 'Se usa un comodín',
  votacionAbierta: 'Se abre la votación', votacionCerrada: 'Se cierra la votación', desempate: 'Empieza el desempate', desempateFin: 'Termina el desempate',
  adelantado: 'Alguien pulsa antes de tiempo', respuestaTiempo: 'Se acaba el tiempo para responder', cuadroEntra: 'Entra el cuadro del torneo', podioEntra: 'Entra el podio', musicaEmpieza: 'Empieza la música'
};
const SONIDOS_COMUNES = { presentar: 'synth:entrada', escena: 'synth:whoosh', puntos: 'synth:puntos', tiempoAviso: 'synth:tic', tiempoFin: 'synth:bocina', rotuloEntra: 'synth:whoosh', rotuloSale: 'ninguno', pulsadorArmado: 'synth:tic', pulsado: 'synth:zumbador', turno: 'ninguno', apuesta: 'synth:tic', apuestaGanada: 'synth:ding', apuestaPerdida: 'synth:error', comodin: 'synth:brillo', votacionAbierta: 'synth:campanilla', votacionCerrada: 'synth:tic', desempate: 'synth:impacto', desempateFin: 'ninguno', adelantado: 'synth:error', respuestaTiempo: 'synth:bocina', cuadroEntra: 'synth:whoosh', podioEntra: 'ninguno', musicaEmpieza: 'ninguno' };

// Contenido de ejemplo para probar una plantilla sin episodio
const EJEMPLOS = {
  paneles: { items: ['Enero', 'Marzo', 'Abril', 'Junio', 'Agosto', 'Octubre'].map((f, i) => ({ titulo: 'Acontecimiento ' + (i + 1), fecha: f, imagen: '' })) },
  ruleta: { items: [['100', '#ff3d63'], ['200', '#f5b82e'], ['QUIEBRA', '#1b1b1b'], ['300', '#7b3fa0'], ['x2', '#2f9e8f'], ['50', '#ff8a3d'], ['500', '#3d6bff'], ['PIERDE TURNO', '#d0d0d0']].map(([v, c]) => ({ texto: v, valor: v, color: c, peso: 1, imagen: '' })) },
  preguntas: { items: [
    { pregunta: '¿En qué ciudad se celebraron los Juegos de Invierno de 2026?', a: 'Milán y Cortina', b: 'Oslo', c: 'Sapporo', d: 'Vancouver', correcta: 'a', imagen: '' },
    { pregunta: '¿Cuántos países organizaron el Mundial de fútbol de 2026?', a: 'Uno', b: 'Dos', c: 'Tres', d: 'Cuatro', correcta: 'c', imagen: '' }] },
  respuestas: { items: [{ pregunta: 'Dinos un plato típico de la cocina española', respuestas: 'Paella 32\nTortilla de patatas 27\nGazpacho 14\nCocido 9\nJamón 7\nCroquetas 5' }, { pregunta: 'Algo que se lleva a la playa', respuestas: 'Toalla 35\nCrema solar 22\nSombrilla 16\nBocadillo 10\nGafas de sol 8\nUn libro 4' }] },
  rosco: { items: [{"letra": "A", "tipo": "empieza", "definicion": "Sección del programa en la que se ordenan fotos de 2026: … o después", "respuesta": "Antes"}, {"letra": "B", "tipo": "empieza", "definicion": "Deporte de pista con portería y siete jugadores por equipo", "respuesta": "Balonmano"}, {"letra": "C", "tipo": "empieza", "definicion": "Ciudad del Vallès donde juega el CH Cerdanyola", "respuesta": "Cerdanyola"}, {"letra": "D", "tipo": "empieza", "definicion": "Programa de televisión que estás viendo, primera palabra", "respuesta": "Descubriendo"}, {"letra": "E", "tipo": "empieza", "definicion": "Lugar elevado de un teatro o un plató donde actúan los artistas", "respuesta": "Escenario"}, {"letra": "F", "tipo": "empieza", "definicion": "Instrumento de la cobla de sonido agudo, pequeño y de madera", "respuesta": "Flabiol"}, {"letra": "G", "tipo": "empieza", "definicion": "Empresa del móvil Pixel", "respuesta": "Google"}, {"letra": "H", "tipo": "empieza", "definicion": "Agua en estado sólido", "respuesta": "Hielo"}, {"letra": "I", "tipo": "empieza", "definicion": "Porción de tierra rodeada de agua por todas partes", "respuesta": "Isla"}, {"letra": "J", "tipo": "empieza", "definicion": "Mamífero africano de cuello muy largo", "respuesta": "Jirafa"}, {"letra": "K", "tipo": "empieza", "definicion": "Arte marcial japonés cuyo nombre significa «mano vacía»", "respuesta": "Kárate"}, {"letra": "L", "tipo": "empieza", "definicion": "Satélite natural de la Tierra", "respuesta": "Luna"}, {"letra": "M", "tipo": "empieza", "definicion": "Aparato que recoge la voz del locutor en la radio", "respuesta": "Micrófono"}, {"letra": "N", "tipo": "empieza", "definicion": "Fiesta que se celebra el 25 de diciembre", "respuesta": "Navidad"}, {"letra": "Ñ", "tipo": "contiene", "definicion": "Estación del año que empieza en septiembre", "respuesta": "Otoño"}, {"letra": "O", "tipo": "empieza", "definicion": "Mamífero grande y peludo que hiberna en invierno", "respuesta": "Oso"}, {"letra": "P", "tipo": "empieza", "definicion": "Lugar donde se graba un programa de televisión", "respuesta": "Plató"}, {"letra": "Q", "tipo": "empieza", "definicion": "Alimento que se elabora cuajando la leche", "respuesta": "Queso"}, {"letra": "R", "tipo": "empieza", "definicion": "Medio de comunicación que se escucha pero no se ve", "respuesta": "Radio"}, {"letra": "S", "tipo": "empieza", "definicion": "Estrella alrededor de la cual gira la Tierra", "respuesta": "Sol"}, {"letra": "T", "tipo": "empieza", "definicion": "Medio de comunicación con imagen y sonido", "respuesta": "Televisión"}, {"letra": "U", "tipo": "empieza", "definicion": "Animal fantástico con forma de caballo y un cuerno en la frente", "respuesta": "Unicornio"}, {"letra": "V", "tipo": "empieza", "definicion": "Estación más calurosa del año", "respuesta": "Verano"}, {"letra": "W", "tipo": "empieza", "definicion": "Conexión a internet sin cables", "respuesta": "Wifi"}, {"letra": "X", "tipo": "contiene", "definicion": "Vehículo de alquiler con conductor que se para con la mano", "respuesta": "Taxi"}, {"letra": "Y", "tipo": "empieza", "definicion": "Parte amarilla del huevo", "respuesta": "Yema"}, {"letra": "Z", "tipo": "empieza", "definicion": "Calzado que cubre el pie", "respuesta": "Zapato"}] },
  tablero: { items: [['Música', 'Autor de «La Bachata» (2022)', 'Manuel Turizo'], ['Música', 'Festival que se celebra en el Parc del Fòrum', 'Primavera Sound'], ['Música', 'Instrumento de la cobla con lengüeta doble', 'La tenora'],
    ['Deporte', 'Club de balonmano de Cerdanyola', 'CH Cerdanyola'], ['Deporte', 'Sede de la final del Mundial 2026', 'Nueva York / Nueva Jersey'], ['Deporte', 'Ciudad de los JJOO de invierno 2026', 'Milán-Cortina'],
    ['Tele', 'Programa que estás viendo', 'Descubriendo Leyendas'], ['Tele', 'Sección de ordenar fotos', 'Antes o después'], ['Tele', 'Plataforma de vídeo de Google', 'YouTube']]
    .map(([c, p, r], i) => ({ categoria: c, valor: (i % 3 + 1) * 100, pregunta: p, respuesta: r, imagen: '' })) },
  masomenos: { items: [['Altura de la Sagrada Família', 172.5, 'm'], ['Altura del Tibidabo', 512, 'm'], ['Altura de la Torre Glòries', 144, 'm'], ['Altura del Montseny (Turó de l’Home)', 1706, 'm'], ['Altura de la Pica d’Estats', 3143, 'm']].map(([t, v, u]) => ({ texto: t, valor: v, unidad: u, imagen: '' })) },
  pistas: { items: [
    { respuesta: 'La Luna', categoria: 'Lugar', pista1: 'Hay huellas humanas desde 1969', pista2: 'No tiene atmósfera que se pueda respirar', pista3: 'Provoca las mareas', pista4: 'Cambia de forma cada pocos días', pista5: 'Sale de noche en el cielo', imagen: '' },
    { respuesta: 'El balonmano', categoria: 'Deporte', pista1: 'Se juega en pista cubierta', pista2: 'Cada equipo tiene siete jugadores en pista', pista3: 'Hay un área de seis metros', pista4: 'El balón se lleva con la mano botando', pista5: 'El CH Cerdanyola juega a esto', imagen: '' },
    { respuesta: 'El micrófono', categoria: 'Objeto', pista1: 'Convierte el sonido en una señal eléctrica', pista2: 'Puede ser dinámico o de condensador', pista3: 'A veces lleva una espuma o un filtro delante', pista4: 'Se usa en conciertos y en radio', pista5: 'El locutor habla delante de él', imagen: '' }] },
  cifra: { items: [
    { texto: 'Altura de la Torre Eiffel', valor: 330, unidad: 'm', pista: 'París', imagen: '' },
    { texto: 'Año de la inauguración de los Juegos Olímpicos de Barcelona', valor: 1992, unidad: '', pista: 'Cobi', imagen: '' },
    { texto: 'Kilómetros de la línea de costa de Cataluña (aprox.)', valor: 580, unidad: 'km', pista: 'Del Port de la Selva al delta', imagen: '' }] },
  vf: { items: [
    { afirmacion: 'El Everest es la montaña más alta del mundo sobre el nivel del mar', correcta: 'v', explicacion: 'Mide 8.849 m' },
    { afirmacion: 'Un partido de balonmano dura 90 minutos', correcta: 'f', explicacion: 'Son dos partes de 30 minutos' },
    { afirmacion: 'La Ñ es una letra del abecedario español', correcta: 'v', explicacion: 'Va entre la N y la O' },
    { afirmacion: 'La Luna tiene luz propia', correcta: 'f', explicacion: 'Refleja la luz del Sol' },
    { afirmacion: 'El agua hierve a 100 °C a nivel del mar', correcta: 'v', explicacion: '' }] },
  parejas: { items: [
    { a: 'Francia', b: 'París', imagen: '' }, { a: 'Italia', b: 'Roma', imagen: '' }, { a: 'Portugal', b: 'Lisboa', imagen: '' },
    { a: 'Alemania', b: 'Berlín', imagen: '' }, { a: 'Grecia', b: 'Atenas', imagen: '' }, { a: 'Irlanda', b: 'Dublín', imagen: '' }] },
  revelado: { items: [{ imagen: '', respuesta: 'La Sagrada Família', pista: 'Monumento' }, { imagen: '', respuesta: 'El Camp Nou', pista: 'Estadio' }] },
  ordena: { items: [
    { texto: 'Primera llegada a la Luna', dato: '1969', imagen: '', ronda: '' }, { texto: 'Caída del muro de Berlín', dato: '1989', imagen: '', ronda: '' },
    { texto: 'Juegos Olímpicos de Barcelona', dato: '1992', imagen: '', ronda: '' }, { texto: 'Llega el euro en monedas', dato: '2002', imagen: '', ronda: '' },
    { texto: 'Sale el primer iPhone', dato: '2007', imagen: '', ronda: '' }, { texto: 'España gana el Mundial', dato: '2010', imagen: '', ronda: '' }] },
  escalera: { items: [
    { pregunta: '¿Cuántas patas tiene una araña?', a: 'Seis', b: 'Ocho', c: 'Diez', d: 'Cuatro', correcta: 'b' },
    { pregunta: '¿De qué color es la caja negra de un avión?', a: 'Negra', b: 'Roja', c: 'Naranja', d: 'Gris', correcta: 'c' },
    { pregunta: '¿Qué planeta es el más grande del sistema solar?', a: 'Saturno', b: 'Neptuno', c: 'La Tierra', d: 'Júpiter', correcta: 'd' },
    { pregunta: '¿En qué año se inauguró el Camp Nou?', a: '1957', b: '1969', c: '1982', d: '1945', correcta: 'a' },
    { pregunta: '¿Cuál es el río más largo de la península ibérica?', a: 'Ebro', b: 'Tajo', c: 'Duero', d: 'Guadalquivir', correcta: 'b' },
    { pregunta: '¿Cuántos jugadores hay en pista por equipo en balonmano?', a: 'Cinco', b: 'Seis', c: 'Siete', d: 'Ocho', correcta: 'c' },
    { pregunta: '¿Qué elemento químico tiene el símbolo Au?', a: 'Plata', b: 'Aluminio', c: 'Argón', d: 'Oro', correcta: 'd' },
    { pregunta: '¿Quién pintó «Las Meninas»?', a: 'Velázquez', b: 'Goya', c: 'El Greco', d: 'Murillo', correcta: 'a' },
    { pregunta: '¿Cuál es la capital de Australia?', a: 'Sídney', b: 'Canberra', c: 'Melbourne', d: 'Perth', correcta: 'b' },
    { pregunta: '¿Cuántos huesos tiene el cuerpo humano adulto?', a: '186', b: '226', c: '206', d: '246', correcta: 'c' }] },
  ahorcado: { items: [{ palabra: 'Cerdanyola', pista: 'Una ciudad del Vallès', categoria: 'Lugares' }, { palabra: 'Balonmano', pista: 'Siete contra siete', categoria: 'Deportes' }, { palabra: 'Micrófono', pista: 'Imprescindible en la radio', categoria: 'Objetos' }] },
  duelo: { items: [
    { pregunta: 'Capital de Francia', respuesta: 'París', imagen: '' }, { pregunta: '7 × 8', respuesta: '56', imagen: '' }, { pregunta: 'Animal más rápido en tierra', respuesta: 'Guepardo', imagen: '' },
    { pregunta: 'Autor del Quijote', respuesta: 'Cervantes', imagen: '' }, { pregunta: 'Planeta rojo', respuesta: 'Marte', imagen: '' }, { pregunta: 'Moneda de Japón', respuesta: 'Yen', imagen: '' },
    { pregunta: 'Color que sale de mezclar azul y amarillo', respuesta: 'Verde', imagen: '' }, { pregunta: 'Océano entre Europa y América', respuesta: 'Atlántico', imagen: '' },
    { pregunta: 'Instrumento de 88 teclas', respuesta: 'Piano', imagen: '' }, { pregunta: 'Lados de un hexágono', respuesta: 'Seis', imagen: '' },
    { pregunta: 'Idioma oficial de Brasil', respuesta: 'Portugués', imagen: '' }, { pregunta: 'Montaña más alta de España', respuesta: 'Teide', imagen: '' }] },
  letras: { items: [{ frase: 'Descubriendo leyendas', pista: 'El programa', categoria: 'Televisión' }, { frase: 'Antes o después', pista: 'Una sección', categoria: 'Concursos' }] }
};

Object.assign(EJEMPLOS, M34.ejemplos);

// Las definiciones no cambian mientras el programa está abierto: se calculan una vez
let DEFS_CACHE = null;
function definiciones() {
  if (DEFS_CACHE) return DEFS_CACHE;
  const out = {};
  for (const [id, m] of Object.entries(MODULOS)) {
    out[id] = { id, nombre: m.nombre, descripcion: m.descripcion, como: m.como, campos: m.campos, reglas: m.reglas, ayudaContenido: m.ayudaContenido,
      eventos: Object.assign({}, m.eventos, EVENTOS_COMUNES), sonidos: Object.assign({}, SONIDOS_COMUNES, m.sonidos), porItem: m.porItem || [], ejemplo: EJEMPLOS[id] };
  }
  return (DEFS_CACHE = out);
}
/* 3.17 (PL-021): las reglas de segundos tienen mínimo y máximo (el editor los respeta con <input min max> y aquí se
   recortan, por si llegan de un proyecto escrito a mano). Una penalización puede ser 0; un tiempo de juego, no. */
for (const m of Object.values(MODULOS)) for (const d of (m.reglas || [])) {
  if (d.tipo === 'numero' && /segund/i.test(d.label || '') && d.min == null) { d.min = /rest|penaliz|quita|extra|añad|cuesta|0 = /i.test(d.label) ? 0 : 0.1; d.max = 86400; } // 0,1 s: nunca negativo ni cero, pero sí fracciones
}
function reglasCon(mod, reglas) {
  const r = {}; (MODULOS[mod].reglas || []).forEach(d => {
    let v = reglas && reglas[d.k] !== undefined ? reglas[d.k] : d.def;
    if (d.min != null && v !== '' && v != null && Number.isFinite(Number(v))) v = Math.min(d.max != null ? d.max : Infinity, Math.max(d.min, Number(v)));
    r[d.k] = v;
  }); return r;
}

module.exports = { MODULOS, EJEMPLOS, definiciones, reglasCon, normLetra, barajar, clone, EVENTOS_COMUNES, SONIDOS_COMUNES }; // 3.17 (PL-013): clone sale de aquí
