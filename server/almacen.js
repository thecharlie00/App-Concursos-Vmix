'use strict';
// Guardado de proyectos en disco: una carpeta por proyecto con proyecto.json, recursos/ y partidas/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const nuevoId = (p = '') => p + crypto.randomBytes(5).toString('hex');
const TIPOS = {
  imagen: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif', '.bmp'],
  video: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  audio: ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.opus'],
  fuente: ['.ttf', '.otf', '.woff', '.woff2'],
  lottie: ['.json']
};
const tipoDe = nombre => { const e = path.extname(nombre).toLowerCase(); for (const [t, l] of Object.entries(TIPOS)) if (l.includes(e)) return t; return null; };

const TEMA_DEF = {
  nombre: 'Noche neón',
  colores: { neon: '#ff3d63', oro: '#f5b82e', fondoArriba: '#07060f', fondoAbajo: '#3e0a1a', placa: '#140309', texto: '#fff1f4', tapado: '#2a0a16', acierto: '#2f9e5f', fallo: '#d62f4b' },
  fuentes: { rotulo: 'DL Script', grande: 'DL Leyendas', texto: 'Inter' },
  fondo: { tipo: 'ciudad', recurso: '', oscurecer: 0.2 },
  efectos: { bombillas: true, focos: true, polvo: true, chispas: true, temblor: true, confeti: true },
  volumen: 0.8,
  rendimiento: false
};

class Almacen {
  constructor(raiz) {
    this.raiz = raiz; fs.mkdirSync(raiz, { recursive: true });
    this.actual = null; this.proyecto = null;
    const cfg = this.leerJSON(path.join(raiz, 'ajustes.json')) || {};
    this.ajustes = cfg;
  }
  leerJSON(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } }
  escribirJSON(f, obj) {
    const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(obj, null, 2)); fs.renameSync(tmp, f); // escritura atómica
  }
  guardarAjustes() { this.escribirJSON(path.join(this.raiz, 'ajustes.json'), this.ajustes); }
  carpeta(id = this.actual) { return path.join(this.raiz, id); }
  lista() {
    return fs.readdirSync(this.raiz, { withFileTypes: true }).filter(d => d.isDirectory())
      .map(d => { const p = this.leerJSON(path.join(this.raiz, d.name, 'proyecto.json')); return p ? { id: d.name, nombre: p.nombre, cambiado: p.cambiado || 0 } : null; })
      .filter(Boolean).sort((a, b) => b.cambiado - a.cambiado);
  }
  crear(nombre) {
    const id = (nombre || 'proyecto').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) + '-' + nuevoId().slice(0, 4);
    const dir = this.carpeta(id);
    ['recursos', 'partidas', 'copias'].forEach(s => fs.mkdirSync(path.join(dir, s), { recursive: true }));
    const p = { id, nombre: nombre || 'Proyecto sin nombre', version: 1, creado: Date.now(), cambiado: Date.now(), tema: JSON.parse(JSON.stringify(TEMA_DEF)), plantillas: [], episodios: [], recursos: [], ajustes: { vmix: { ip: '127.0.0.1', puerto: 8088 } } };
    this.escribirJSON(path.join(dir, 'proyecto.json'), p);
    return id;
  }
  abrir(id) {
    const p = this.leerJSON(path.join(this.carpeta(id), 'proyecto.json'));
    if (!p) throw new Error('No se encuentra el proyecto ' + id);
    p.tema = Object.assign(JSON.parse(JSON.stringify(TEMA_DEF)), p.tema || {});
    ['colores', 'fuentes', 'fondo', 'efectos'].forEach(k => { p.tema[k] = Object.assign({}, TEMA_DEF[k], p.tema[k] || {}); });
    p.plantillas = p.plantillas || []; p.episodios = p.episodios || []; p.recursos = p.recursos || [];
    p.ajustes = Object.assign({ vmix: { ip: '127.0.0.1', puerto: 8088 } }, p.ajustes || {});
    ['recursos', 'partidas', 'copias'].forEach(s => fs.mkdirSync(path.join(this.carpeta(id), s), { recursive: true }));
    this.actual = id; this.proyecto = p; this.ajustes.ultimo = id; this.guardarAjustes();
    this.copiaDiaria();
    return p;
  }
  guardar(p) {
    if (!this.actual) throw new Error('No hay proyecto abierto');
    p.cambiado = Date.now(); this.proyecto = p;
    this.escribirJSON(path.join(this.carpeta(), 'proyecto.json'), p);
  }
  copiaDiaria() {
    const hoy = new Date().toISOString().slice(0, 10), f = path.join(this.carpeta(), 'copias', `proyecto-${hoy}.json`);
    if (!fs.existsSync(f)) try { fs.copyFileSync(path.join(this.carpeta(), 'proyecto.json'), f); } catch (e) {}
  }
  rutaRecurso(archivo) { return path.join(this.carpeta(), 'recursos', path.basename(archivo)); }
  añadirRecurso(nombre, buffer) {
    const tipo = tipoDe(nombre); if (!tipo) throw new Error('Formato no admitido: ' + path.extname(nombre));
    const id = nuevoId('r'), archivo = id + path.extname(nombre).toLowerCase();
    fs.writeFileSync(this.rutaRecurso(archivo), buffer);
    const r = { id, nombre: path.basename(nombre), archivo, tipo, tam: buffer.length, añadido: Date.now(), etiquetas: [] };
    this.proyecto.recursos.push(r); this.guardar(this.proyecto);
    return r;
  }
  borrarRecurso(id) {
    const r = this.proyecto.recursos.find(x => x.id === id); if (!r) return false;
    this.proyecto.recursos = this.proyecto.recursos.filter(x => x.id !== id);
    try { fs.unlinkSync(this.rutaRecurso(r.archivo)); } catch (e) {}
    this.guardar(this.proyecto); return true;
  }
  usosRecurso(id) {
    const s = JSON.stringify({ t: this.proyecto.tema, p: this.proyecto.plantillas, e: this.proyecto.episodios });
    return s.split(id).length - 1;
  }
  rutaPartida(epId) { return path.join(this.carpeta(), 'partidas', epId.replace(/[^\w-]/g, '') + '.json'); }
}

module.exports = { Almacen, TEMA_DEF, tipoDe, nuevoId, TIPOS };
