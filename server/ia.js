'use strict';
// Generador de contenido con IA: escribe preguntas, paneles, rosco… a partir de un tema o de un texto,
// con la clave de API del propio usuario (Anthropic u OpenAI). El resultado se revisa antes de añadirlo.
const PROVEEDORES = {
  anthropic: { nombre: 'Anthropic (Claude)', modelo: 'claude-sonnet-5-5', url: process.env.PLATOLIVE_ANTHROPIC_URL || 'https://api.anthropic.com/v1/messages' },
  openai: { nombre: 'OpenAI', modelo: 'gpt-4.1-mini', url: process.env.PLATOLIVE_OPENAI_URL || 'https://api.openai.com/v1/chat/completions' }
};
const PISTAS = {
  rara: 'En «respuestas» pon muchas respuestas válidas (12 a 25), una por línea con el formato «respuesta = puntos». Puntos según lo poco que la diría la gente: 10 la más típica, 25, 50, 75 y 100 la más rara. Otras formas de decir lo mismo, separadas por /.',
  cadena: 'Cadena de palabras: «pregunta» (definición breve) y «respuesta» de UNA palabra. Cada respuesta debe empezar por la ÚLTIMA letra de la respuesta anterior.',
  hueco: 'Frases conocidas, refranes o titulares en «frase», con la palabra que falta entre [corchetes], y «categoria».',
  categorias: '«categoria» amplia con muchas respuestas posibles (ríos, marcas, animales…) y en «ejemplos» al menos 12 respuestas válidas, una por línea.',
  intruso: 'Cuatro elementos «a», «b», «c», «d» donde uno no encaja; «intruso» con su letra (repártela) y «explicacion» breve del porqué.',
  lista: '«pregunta» que pida una lista cerrada y comprobable (máx. 10) y «respuestas» en su orden, una por línea.',
  conexiones: 'Cada fila es un grupo: «grupo» (lo que tienen en común) y «palabras» (4 palabras separadas por comas). Haz las filas de 4 en 4 (un panel = 4 grupos) y pon alguna palabra que pueda engañar entre grupos.',
  apuesta: '«categoria», «pregunta» de dificultad media-alta y «respuesta» corta.',
  mezcla: 'Solo «nombre1», «nombre2», «nombre3» con personas conocidas; las imágenes las pone el usuario (deja vacías las de imagen).',
  zoom: '«respuesta» con objetos o lugares reconocibles de cerca y «pista» de una palabra; deja «imagen» vacía.',
  silueta: '«respuesta» con animales, objetos o monumentos de silueta reconocible y «pista»; deja «imagen» vacía.',
  logo: '«respuesta» con escudos o logos y «pista»; deja «imagen» vacía.',
  diferencias: 'Deja las imágenes vacías y en «zonas» pon «50,50».',
  mapa: '«lugar» con ciudades o lugares; deja x e y en 50 y «mapa» vacío (el usuario lo ajusta).',
  voz: '«respuesta» con personas; deja «audio» e «imagen» vacíos.',
  intro: '«respuesta» con «Título – Artista»; deja «audio» vacío e «inicio» en 0.',
  sonido: '«respuesta» con sonidos fáciles de grabar o encontrar; deja «audio» e «imagen» vacíos.',
  cajas: 'Solo «valor»: entre 12 y 20 premios muy desiguales (de céntimos a miles).',
  bomba: 'Preguntas MUY rápidas: «pregunta» corta y «respuesta» de una o dos palabras.',
  tresenraya: 'Exactamente 9 filas: «tema» (una palabra), «pregunta» y «respuesta» corta.',
  flota: '«pregunta» y «respuesta» corta, de dificultad media.',
  riesgo: '«pregunta» y «respuesta» corta, de dificultad creciente.',
  dados: '«categoria» con un número del 1 al 6 (repártelos), «pregunta» y «respuesta».',
  encuesta: '«pregunta» de opinión (sin respuesta correcta) y «opciones» (2 a 4, una por línea).',
  publico: 'Preguntas A-D: «pregunta», «a», «b», «c», «d» y «correcta» con la letra.',
  mimica: '«palabra» fácil de representar con gestos o dibujo y «categoria».',
  ordena: 'Tarjetas para ordenar: «texto» breve (un hecho, objeto o persona) y «dato» (fecha o cifra que demuestre el orden). Escribe las filas YA en el orden correcto (de más antiguo a más reciente, o de menor a mayor). «ronda» vacía.',
  escalera: 'Escalera de preguntas de dificultad CRECIENTE (la primera muy fácil, la última muy difícil): «pregunta», opciones «a», «b», «c», «d» plausibles y «correcta» con la letra. Reparte la correcta entre las cuatro letras.',
  ahorcado: 'Palabras para el ahorcado: «palabra» (una palabra o dos, de 6 a 14 letras, sin números), «pista» corta y «categoria».',
  duelo: 'Preguntas rapidísimas para un duelo contrarreloj: «pregunta» muy corta (máx. 8 palabras) y «respuesta» de una o dos palabras, sin ambigüedad.',
  paneles: 'Cada fila es un acontecimiento: «titulo» breve y «fecha» (fecha o dato que permita ordenarlos). Escribe las filas ya en el orden correcto (de más antiguo a más reciente).',
  ruleta: 'Casillas de una ruleta: «texto» corto que se ve en la casilla, «valor» (premio o puntos), «color» en hexadecimal (#rrggbb, colores variados y vivos) y «peso» 1.',
  preguntas: 'Preguntas de opción múltiple: «pregunta», opciones «a», «b», «c», «d» plausibles y de longitud parecida, y «correcta» con la letra (a, b, c o d). Reparte la respuesta correcta entre las cuatro letras.',
  letras: 'Paneles de letras para adivinar: «frase» (2 a 5 palabras, sin signos raros), «pista» y «categoria».',
  rosco: 'Rosco de letras: una fila por letra del abecedario en orden (en español las 27, de la A a la Z con la Ñ después de la N; en inglés las 26), «tipo» «empieza» o «contiene», «definicion» clara y «respuesta» de una palabra que cumpla con la letra.',
  respuestas: 'Encuestas tipo «100 personas dijeron»: «pregunta» y «respuestas» con 5 a 8 líneas «Respuesta NN» donde NN son los puntos (de más a menos, que sumen unos 100).',
  tablero: 'Tablero de categorías: 5 categorías con 5 pistas cada una, «valor» 100, 200, 300, 400 y 500 según la dificultad, «pregunta» (la pista) y «respuesta».',
  masomenos: 'Más o menos: «texto» (qué se mide), «valor» (cifra real y verificable, número sin unidades) y «unidad».',
  pistas: '«¿Quién soy?»: «respuesta» (personaje, lugar u objeto conocido), «categoria» y cinco pistas «pista1»…«pista5» que van de la más difícil (dato poco conocido) a la más fácil (casi la regala). Ninguna pista puede contener la respuesta.',
  cifra: 'Acierta la cifra: «texto» (qué hay que adivinar: un precio, un año, una distancia…), «valor» (número real y verificable, sin unidades), «unidad» y una «pista» breve que ayude sin dar la cifra.',
  vf: 'Verdadero o falso: «afirmacion» clara y comprobable, «correcta» v o f (mitad verdaderas y mitad falsas, mezcladas) y «explicacion» corta con el dato correcto.',
  parejas: 'Parejas de memoria: «a» y «b» relacionadas y cortas (de una a tres palabras), por ejemplo país y capital, autor y obra, inventor e invento. Máximo 12 filas.',
  revelado: 'Imágenes que se descubren poco a poco: deja «imagen» vacía; escribe «respuesta» (lo que hay en la foto) y «pista».'
};

function esquema(def) {
  return def.campos.filter(c => c.tipo !== 'imagen').map(c => `- "${c.k}" (${c.label}${c.tipo === 'numero' ? ', número' : ''}${c.tipo === 'select' ? ', uno de: ' + c.opciones.map(o => o[0]).join(', ') : ''})`).join('\n');
}
function instrucciones(def, { tema, n, idioma, nivel, texto }) {
  return `Eres guionista de concursos de televisión. Escribe contenido para un concurso del tipo «${def.nombre}» (${def.descripcion}).
${PISTAS[def.id] || ''}
Tema: ${tema || 'cultura general'}. Cantidad de filas: ${n}. Dificultad: ${nivel || 'media'}. Idioma: ${idioma === 'en' ? 'inglés' : 'español de España'}.
${texto ? `Basa el contenido SOLO en este texto de referencia (no inventes datos que no estén en él):\n"""\n${String(texto).slice(0, 20000)}\n"""\n` : 'Usa solo datos comprobables; si dudas de un dato, no lo uses.'}
Responde ÚNICAMENTE con un array JSON de objetos, sin texto antes ni después, con estas claves:
${esquema(def)}`;
}
// Saca el primer array JSON de la respuesta (los modelos a veces lo envuelven en ```json)
function extraerItems(txt, def) {
  const s = String(txt || ''), a = s.indexOf('['), b = s.lastIndexOf(']');
  if (a < 0 || b <= a) throw new Error('La IA no devolvió una lista válida. Prueba otra vez.');
  let arr; try { arr = JSON.parse(s.slice(a, b + 1)); } catch (e) { throw new Error('La IA no devolvió una lista válida. Prueba otra vez.'); }
  if (!Array.isArray(arr) || !arr.length) throw new Error('La IA no devolvió filas');
  return arr.filter(x => x && typeof x === 'object').map(x => {
    const it = {}; def.campos.forEach(c => {
      let v = x[c.k];
      if (c.tipo === 'imagen') v = '';
      else if (c.tipo === 'numero') v = v === undefined || v === '' ? (c.def !== undefined ? c.def : '') : Number(String(v).replace(',', '.')) || 0;
      else if (c.tipo === 'select') { v = String(v || '').toLowerCase(); if (!c.opciones.some(o => o[0] === v)) v = c.def !== undefined ? c.def : c.opciones[0][0]; }
      else v = v === undefined || v === null ? (c.def !== undefined ? c.def : '') : String(v);
      it[c.k] = v;
    });
    return it;
  });
}
async function generar(def, opciones, { proveedor = 'anthropic', clave, modelo } = {}) {
  const P = PROVEEDORES[proveedor]; if (!P) throw new Error('Proveedor de IA desconocido');
  if (!clave) throw new Error('Falta la clave de API (ponla en «Salidas y mezclador → Inteligencia artificial»)');
  const n = Math.max(1, Math.min(40, Number(opciones.n) || 8)), prompt = instrucciones(def, Object.assign({}, opciones, { n }));
  const cab = { 'Content-Type': 'application/json' }; let cuerpo;
  if (proveedor === 'anthropic') { Object.assign(cab, { 'x-api-key': clave, 'anthropic-version': '2023-06-01' }); cuerpo = { model: modelo || P.modelo, max_tokens: 8000, messages: [{ role: 'user', content: prompt }] }; }
  else { cab.Authorization = 'Bearer ' + clave; cuerpo = { model: modelo || P.modelo, messages: [{ role: 'user', content: prompt }] }; }
  let r; try { r = await fetch(P.url, { method: 'POST', headers: cab, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(120000) }); }
  catch (e) { throw new Error('No se pudo conectar con ' + P.nombre + ': ' + e.message); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(P.nombre + ': ' + ((j.error && (j.error.message || j.error.type)) || 'HTTP ' + r.status));
  const txt = proveedor === 'anthropic' ? (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('') : (((j.choices || [])[0] || {}).message || {}).content;
  return extraerItems(txt, def).slice(0, n);
}

module.exports = { generar, extraerItems, instrucciones, PROVEEDORES };
