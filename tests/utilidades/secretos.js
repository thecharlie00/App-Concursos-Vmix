'use strict';
/* Qué campos de cada concurso son SOLUCIONES (no se pueden ver en una pantalla pública antes de revelarse).
 * Lo usan las pruebas del filtro (unit/publico) y la de información oculta por WebSocket (e2e/informacion-oculta). */
const SECRETOS = {
  paneles: ['fecha'], preguntas: ['correcta'], escalera: ['correcta'], publico: ['correcta'], intruso: ['intruso', 'explicacion'],
  letras: ['frase'], ahorcado: ['palabra'], rosco: ['respuesta'], respuestas: ['respuestas'], lista: ['respuestas'], rara: ['respuestas'],
  tablero: ['respuesta', 'pregunta'], cifra: ['valor'], revelado: ['respuesta'], pistas: ['respuesta', 'pista2', 'pista3', 'pista4', 'pista5'],
  vf: ['correcta', 'explicacion'], duelo: ['respuesta'], parejas: ['a', 'b'], cadena: ['respuesta'], categorias: ['ejemplos'],
  conexiones: ['grupo', 'palabras'], apuesta: ['respuesta'], mezcla: ['nombre1', 'nombre2', 'nombre3'], zoom: ['respuesta'], silueta: ['respuesta'],
  logo: ['respuesta'], voz: ['respuesta'], intro: ['respuesta'], sonido: ['respuesta'], mapa: ['x', 'y'], bomba: ['respuesta'], tresenraya: ['respuesta'],
  flota: ['respuesta'], riesgo: ['respuesta'], dados: ['respuesta'], mimica: ['palabra']
};
const lineasResp = t => String(t || '').split(/\r?\n|;/).map(l => l.trim().replace(/[\s:=\-–]+\d+\s*$/, '').trim()).filter(Boolean);
/** Textos secretos (de 4 caracteres o más) de las filas de un concurso: [{ fila, campo, texto }] */
function textosSecretos(mod, items) {
  const out = [];
  (items || []).forEach((it, i) => (SECRETOS[mod] || []).forEach(k => {
    const v = it && it[k]; if (v == null) return;
    if (k === 'respuestas') lineasResp(v).forEach(t => t.length >= 4 && out.push({ fila: i, campo: k, texto: t }));
    else if (typeof v === 'string' && v.trim().length >= 4 && !['correcta', 'x', 'y'].includes(k)) out.push({ fila: i, campo: k, texto: v.trim() });
  }));
  return out;
}
module.exports = { SECRETOS, textosSecretos };
