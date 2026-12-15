'use strict';
// Guardado de proyectos en disco: una carpeta por proyecto con proyecto.json, recursos/ y partidas/.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const TRE = require('../web/transicion-esquema');

const FORMATO = 1; // versión del formato de proyecto.json que entiende este programa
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
  /**
   * Escritura atómica: primero a «archivo.tmp» y después rename, que en el mismo disco es atómico. Si el proceso muere
   * a mitad (kill -9, cierre de la ventana) queda el archivo anterior entero o el nuevo entero, nunca uno a medias.
   * Los no compactos (proyecto, ajustes) además hacen fsync antes del rename, para sobrevivir a un corte de luz;
   * las partidas (se guardan muchas veces por minuto) no, para no frenar el directo.
   */
  escribirJSON(f, obj, compacto) {
    const tmp = f + '.tmp', datos = compacto ? JSON.stringify(obj) : JSON.stringify(obj, null, 2);
    try {
      if (compacto) fs.writeFileSync(tmp, datos);
      else { const fd = fs.openSync(tmp, 'w'); try { fs.writeSync(fd, datos); fs.fsyncSync(fd); } finally { fs.closeSync(fd); } }
      fs.renameSync(tmp, f);
    } catch (e) { try { fs.unlinkSync(tmp); } catch (x) { /* el temporal no llegó a crearse */ } throw e; } // 3.17: sin .tmp a medias si el disco está lleno
  }
  guardarAjustes() { this.escribirJSON(path.join(this.raiz, 'ajustes.json'), this.ajustes); }
  carpeta(id = this.actual) { return path.join(this.raiz, id); }
  /* 3.17 (PL-051): los proyectos que no se pueden leer ya no desaparecen de la lista: salen con «dañado» y cuántas
     copias tienen, para poder recuperarlos. `sanos()` es la lista de los que se pueden abrir sin más. */
  lista() {
    return fs.readdirSync(this.raiz, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('_'))
      .map(d => {
        const f = path.join(this.raiz, d.name, 'proyecto.json'), p = this.leerJSON(f);
        if (p && typeof p === 'object' && Array.isArray(p.plantillas)) return { id: d.name, nombre: p.nombre, cambiado: p.cambiado || 0 };
        if (!fs.existsSync(f)) return null; // carpeta suelta, sin proyecto
        let mt = 0; try { mt = fs.statSync(f).mtimeMs; } catch (e) { /* sin fecha */ }
        return { id: d.name, nombre: d.name, cambiado: mt, dañado: true, copias: this.copiasDe(d.name).length };
      })
      .filter(Boolean).sort((a, b) => b.cambiado - a.cambiado);
  }
  sanos() { return this.lista().filter(x => !x.dañado); }
  copiasDe(id) {
    const dir = path.join(this.carpeta(id), 'copias'); let l = []; try { l = fs.readdirSync(dir).filter(f => f.endsWith('.json')); } catch (e) { /* sin copias */ }
    return l.map(f => ({ archivo: f, fecha: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.fecha - a.fecha);
  }
  /** 3.17 (PL-051): aparta el proyecto.json dañado (no se borra nada) y pone en su lugar la copia más reciente que se lea bien. */
  recuperar(id) {
    const dir = this.carpeta(id), f = path.join(dir, 'proyecto.json');
    const buena = this.copiasDe(id).find(c => { const p = this.leerJSON(path.join(dir, 'copias', c.archivo)); return p && Array.isArray(p.plantillas); });
    if (!buena) throw new Error('El proyecto no se puede leer y no tiene ninguna copia de seguridad buena');
    const t = new Date(), aparte = `proyecto.json.dañado-${t.toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
    try { fs.renameSync(f, path.join(dir, aparte)); } catch (e) { /* si no estaba, no hay nada que apartar */ }
    const p = this.leerJSON(path.join(dir, 'copias', buena.archivo)); p.id = id;
    this.escribirJSON(f, p);
    return { copia: buena.archivo, fecha: buena.fecha, apartado: aparte, nombre: p.nombre };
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
    if (!p || typeof p !== 'object' || !Array.isArray(p.plantillas)) {
      const e = new Error(fs.existsSync(path.join(this.carpeta(id), 'proyecto.json')) ? `El proyecto ${id} está dañado (no se puede leer)` : 'No se encuentra el proyecto ' + id);
      e.dañado = fs.existsSync(path.join(this.carpeta(id), 'proyecto.json')); throw e;
    }
    // 3.17 (PL-052): un proyecto guardado por una versión más nueva se abre en solo lectura: nada se reescribe al formato
    // de esta versión (se perderían sus datos nuevos) y el operador ve por qué no se guarda
    const futuro = Number(p.version) > FORMATO || (Array.isArray(p.transiciones) && p.transiciones.some(t => t && Number(t.schema) > TRE.SCHEMA));
    if (futuro) { p.soloLectura = `Este proyecto es de una versión más nueva de PlatóLive: se abre en solo lectura (los cambios no se guardan). Actualiza el programa para editarlo.`; console.error('  Aviso: ' + p.soloLectura); }
    p.tema = Object.assign(JSON.parse(JSON.stringify(TEMA_DEF)), p.tema || {});
    ['colores', 'fuentes', 'fondo', 'efectos'].forEach(k => { p.tema[k] = Object.assign({}, TEMA_DEF[k], p.tema[k] || {}); });
    p.plantillas = p.plantillas || []; p.episodios = p.episodios || []; p.recursos = p.recursos || []; p.transiciones = Array.isArray(p.transiciones) ? (futuro ? p.transiciones : p.transiciones.map(TRE.normalizar).filter(Boolean)) : []; // 3.13 → []; 3.14 → schema 1 (migrarTransicion)
    p.ajustes = Object.assign({ vmix: { ip: '127.0.0.1', puerto: 8088 } }, p.ajustes || {});
    ['recursos', 'partidas', 'copias'].forEach(s => fs.mkdirSync(path.join(this.carpeta(id), s), { recursive: true }));
    this.actual = id; this.proyecto = p; this.ajustes.ultimo = id; this.guardarAjustes();
    this.copiaDiaria();
    return p;
  }
  guardar(p) {
    if (!this.actual) throw new Error('No hay proyecto abierto');
    if (this.proyecto && this.proyecto.soloLectura) { if (p !== this.proyecto) p.soloLectura = this.proyecto.soloLectura; this.proyecto = p; return; } // 3.17 (PL-052): en memoria sí; en disco no
    // 3.17 (PL-057): en memoria solo lo que se ha guardado de verdad; si el disco falla, sigue lo anterior (y su revisión)
    const cambiadoAntes = p.cambiado; p.cambiado = Date.now();
    try { this.escribirJSON(path.join(this.carpeta(), 'proyecto.json'), p); } catch (e) { p.cambiado = cambiadoAntes; throw e; }
    this.proyecto = p;
  }
  copiaDiaria() {
    const hoy = new Date().toISOString().slice(0, 10);
    if (!this.copias().some(c => c.archivo.startsWith('proyecto-' + hoy))) this.crearCopia('diaria');
  }
  // Copias de proyecto.json en copias/: proyecto-AAAA-MM-DD_HH-MM-SS_<motivo>.json (se guardan las 40 últimas)
  crearCopia(motivo = 'manual') {
    const t = new Date(), f = `proyecto-${t.toISOString().slice(0, 10)}_${String(t.getHours()).padStart(2, '0')}-${String(t.getMinutes()).padStart(2, '0')}-${String(t.getSeconds()).padStart(2, '0')}_${String(motivo).replace(/[^\w-]/g, '')}.json`;
    try { fs.copyFileSync(path.join(this.carpeta(), 'proyecto.json'), path.join(this.carpeta(), 'copias', f)); } catch (e) { return null; }
    this.copias().slice(40).forEach(c => { try { fs.unlinkSync(path.join(this.carpeta(), 'copias', c.archivo)); } catch (e) { /* si no se puede borrar, da igual */ } });
    return f;
  }
  copias() {
    const dir = path.join(this.carpeta(), 'copias'); let l = []; try { l = fs.readdirSync(dir).filter(f => f.endsWith('.json')); } catch (e) { /* archivo que no está o no se puede leer: se sigue sin él */ }
    return l.map(f => { const st = fs.statSync(path.join(dir, f)); const m = /_([a-z-]+)\.json$/i.exec(f); return { archivo: f, fecha: st.mtimeMs, tam: st.size, motivo: m ? m[1] : 'diaria' }; }).sort((a, b) => b.fecha - a.fecha);
  }
  restaurarCopia(archivo) {
    const f = path.join(this.carpeta(), 'copias', path.basename(archivo)), p = this.leerJSON(f);
    if (!p || !Array.isArray(p.plantillas)) throw new Error('La copia no se puede leer');
    this.crearCopia('antes-de-restaurar');
    p.id = this.actual; p.recursos = this.proyecto.recursos; // los archivos de la biblioteca se conservan tal como están
    this.guardar(p); return this.abrir(this.actual);
  }
  // Proyecto entero en un solo archivo (.estudio): JSON con los archivos en base64. Se escribe por partes para no llenar la memoria.
  exportarProyecto(escribir) {
    const p = this.proyecto;
    escribir('{"formato":"estudio-proyecto","version":1,"exportado":' + JSON.stringify(new Date().toISOString()) + ',"proyecto":' + JSON.stringify(p) + ',"archivos":{');
    p.recursos.forEach((r, i) => { let b = ''; try { b = fs.readFileSync(this.rutaRecurso(r.archivo)).toString('base64'); } catch (e) { /* archivo que no está o no se puede leer: se sigue sin él */ } escribir((i ? ',' : '') + JSON.stringify(r.archivo) + ':"' + b + '"'); });
    escribir('}}');
  }
  importarProyecto(texto) {
    let d; try { d = JSON.parse(texto); } catch (e) { throw new Error('El archivo no es una copia .estudio válida'); }
    if (d.formato !== 'estudio-proyecto' || !d.proyecto) throw new Error('El archivo no es una copia .estudio válida');
    let nombre = d.proyecto.nombre || 'Proyecto importado'; if (this.lista().some(x => x.nombre === nombre)) nombre += ' (importado)';
    const id = this.crear(nombre), dir = this.carpeta(id);
    Object.entries(d.archivos || {}).forEach(([a, b]) => fs.writeFileSync(path.join(dir, 'recursos', path.basename(a)), Buffer.from(b, 'base64')));
    const p = d.proyecto; p.id = id; p.nombre = nombre; p.cambiado = Date.now();
    this.escribirJSON(path.join(dir, 'proyecto.json'), p);
    return id;
  }
  // Borrar = mover a la papelera (_papelera/<id>-<fecha>), por si acaso
  borrarProyecto(id) {
    const papelera = path.join(this.raiz, '_papelera'); fs.mkdirSync(papelera, { recursive: true });
    fs.renameSync(this.carpeta(id), path.join(papelera, id + '-' + Date.now()));
    if (this.actual === id) { this.actual = null; this.proyecto = null; }
    if (this.ajustes.ultimo === id) { delete this.ajustes.ultimo; this.guardarAjustes(); }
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
  // 3.17 (PL-004): recurso que ya está en disco (la subida se escribe a un temporal sin pasar por memoria); se renombra
  tipoAdmitido(nombre) { return !!tipoDe(nombre); }
  añadirRecursoDesdeArchivo(nombre, temporal) {
    const tipo = tipoDe(nombre); if (!tipo) { try { fs.unlinkSync(temporal); } catch (e) { /* el temporal ya no estaba */ } throw new Error('Formato no admitido: ' + path.extname(nombre)); }
    const id = nuevoId('r'), archivo = id + path.extname(nombre).toLowerCase(), tam = fs.statSync(temporal).size;
    fs.renameSync(temporal, this.rutaRecurso(archivo));
    const r = { id, nombre: path.basename(nombre), archivo, tipo, tam, añadido: Date.now(), etiquetas: [] };
    this.proyecto.recursos.push(r); this.guardar(this.proyecto);
    return r;
  }
  borrarRecurso(id) {
    const r = this.proyecto.recursos.find(x => x.id === id); if (!r) return false;
    this.proyecto.recursos = this.proyecto.recursos.filter(x => x.id !== id);
    try { fs.unlinkSync(this.rutaRecurso(r.archivo)); } catch (e) { /* si no se puede borrar, da igual */ }
    this.guardar(this.proyecto); return true;
  }
  // Dónde se usa un archivo: lista de nombres legibles (vacía si no se usa)
  usosRecurso(id) {
    const p = this.proyecto, usa = o => JSON.stringify(o).includes('"' + id + '"') || JSON.stringify(o).includes('"rec:' + id + '"'), out = [];
    if (usa(p.tema)) out.push('Tema');
    p.plantillas.forEach(x => { if (usa(x)) out.push('Plantilla «' + x.nombre + '»'); });
    p.episodios.forEach(x => { if (usa(x)) out.push('Episodio «' + x.nombre + '»'); });
    return out;
  }
  rutaPartida(epId) { return path.join(this.carpeta(), 'partidas', epId.replace(/[^\w-]/g, '') + '.json'); }
}

module.exports = { Almacen, TEMA_DEF, tipoDe, nuevoId, TIPOS };
