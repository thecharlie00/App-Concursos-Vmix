'use strict';
// Fase 4.3 · Editor de transiciones con ratón y teclado de verdad (CDP Input), en Chrome:
//  1) crear una transición desde cero solo con el ratón (y que se guarda bien);
//  2) imán a fotograma, a marcador y a otros fotogramas clave, y Mayús lo desactiva;
//  3) selección con recuadro, copiar/pegar, estirar el tiempo con Alt, y deshacer/rehacer cada operación;
//  4) crear una transición solo con el teclado (PL-031 si no se puede).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { arrancar, espera } = require('../utilidades/servidor');
const { abrirNavegador } = require('../utilidades/cdp');
const { entrada } = require('../utilidades/entrada');

// Lo que hay en la línea de tiempo, leído del DOM (cada rombo lleva su momento en el title)
const ROMBOS = `[...document.querySelectorAll('.te-cuerpo .te-ev')].map(b => { const r = b.getBoundingClientRect(), f = b.closest('.te-fila');
  return { k: b.dataset.k, t: Number((/· (\\d+) ms/.exec(b.title) || [])[1]), prop: f && f.dataset.prop || '', p: f && f.dataset.p || '', fila: f && f.dataset.fila, x: r.left + r.width / 2, y: r.top + r.height / 2, sel: b.classList.contains('sel') }; })`;
// x en pantalla de un instante (ms) de la línea de tiempo
const X_DE = `(ms => { const fin = document.querySelector('.te-finl'), D = Number(document.querySelector('#teDur').value), xf = Number(/translateX\\(([-\\d.]+)px/.exec(fin.style.transform)[1]);
  return document.querySelector('.te-int').getBoundingClientRect().left + ms * xf / D; })`;
const MARCAS = `[...document.querySelectorAll('.te-regla .te-marca')].map(b => Number((/· (\\d+) ms/.exec(b.title) || [])[1]))`;

// La línea de tiempo queda debajo de la vista previa: se baja hasta ella antes de leer posiciones
const verLinea = pg => pg.evaluar(`document.querySelector('.te-lt') && document.querySelector('.te-lt').scrollIntoView({ block: 'end' })`);
async function abrirEditor(S, nav, hash = '#transiciones') {
  const pg = await nav.pagina(S.base + '/' + hash, { ancho: 1440, alto: 900 });
  await pg.esperarA(`document.querySelector('#trNueva')`, 15000); await espera(400);
  return pg;
}
const rombos = async pg => { await verLinea(pg); return pg.evaluar(ROMBOS); };
const xDe = async (pg, ms) => pg.evaluar(`${X_DE}(${ms})`);
const proyecto = async S => { await espera(1200); return S.get('/api/proyecto'); }; // el guardado automático va a los 700 ms

test('editor de transiciones con ratón y teclado', { timeout: 240e3 }, async () => {
  const S = await arrancar(); await S.sembrar(); const nav = await abrirNavegador();
  const informe = {};
  try {
    // ---------- 1) Solo con el ratón ----------
    let pg = await abrirEditor(S, nav); let E = entrada(pg);
    await E.clicEn('#trNueva'); await pg.esperarA(`document.querySelectorAll('.te-cuerpo .te-kf').length === 2`);
    await E.clicEn('#teAddP'); await pg.esperarA(`document.querySelector('#mcuerpo [data-op="capa"]')`); await E.clicEn('#mcuerpo [data-op="capa"]');
    await pg.esperarA(`document.querySelectorAll('.te-cuerpo .te-kf').length === 4`);
    let R = await rombos(pg); const pCapa = R.find(r => r.fila === 'kf' && r.p !== R[0].p).p;
    // Un clic en la línea cambia el inspector de al lado y, con la página bajada, la línea de tiempo se desplaza bajo
    // el ratón (PL-032): se mide, y para seguir se vuelve a leer la posición antes del doble clic
    let filaCapa = await E.caja(`.te-fila[data-p="${pCapa}"][data-prop="opacidad"]`);
    await E.clic(await xDe(pg, 500), filaCapa.cy);
    const y2 = (await pg.evaluar(`document.querySelector('.te-fila[data-p="${pCapa}"][data-prop="opacidad"]').getBoundingClientRect().top`)) - filaCapa.y;
    informe.desplazamientoTrasClic = Math.round(y2); global.__desplazamiento = informe.desplazamientoTrasClic;
    filaCapa = await E.caja(`.te-fila[data-p="${pCapa}"][data-prop="opacidad"]`);
    await E.dobleClic(await xDe(pg, 500), filaCapa.cy);
    R = await rombos(pg); let nuevo = R.find(r => r.p === pCapa && r.t > 0 && r.t < 1000);
    assert.ok(nuevo, 'doble clic crea un fotograma clave'); assert.equal(nuevo.t, 500);
    await E.arrastrar([nuevo.x, nuevo.y], [await xDe(pg, 700), nuevo.y]);
    R = await rombos(pg); nuevo = R.find(r => r.k === nuevo.k); assert.equal(nuevo.t, 700, 'arrastrado a 700 ms');
    await E.clicEn('#teAddM'); R = await rombos(pg); const corte = R.find(r => r.fila === 'mez'); assert.ok(corte, 'corte de mezclador añadido'); assert.equal(corte.t, 700, 'en el cabezal');
    let P = await proyecto(S); assert.equal(P.transiciones.length, 1); let T = P.transiciones[0];
    assert.deepEqual([T.pistas.length, T.keyframes.length, T.eventosMezclador.length, T.eventosMezclador[0].tiempoMs], [2, 5, 1, 700], 'se guarda lo que se ve');
    assert.ok(T.keyframes.some(k => k.pistaId === pCapa && k.tiempoMs === 700));
    informe.raton = 'ok';

    // ---------- 2) Imán ----------
    const id = 'tr_iman';
    P.transiciones.push({ id, nombre: 'Imán', duracionTotal: 3000, fps: 50, pistas: [{ id: 'p1', objetivo: 'mundo' }], marcadores: [{ id: 'm1', tiempoMs: 2000, nombre: 'Golpe' }],
      keyframes: [{ pistaId: 'p1', tiempoMs: 0, propiedad: 'opacidad', valor: 0 }, { pistaId: 'p1', tiempoMs: 3000, propiedad: 'opacidad', valor: 1 }, { pistaId: 'p1', tiempoMs: 0, propiedad: 'x', valor: 0 },
        { id: 'k_mover', pistaId: 'p1', tiempoMs: 1000, propiedad: 'x', valor: 100 }, { pistaId: 'p1', tiempoMs: 3000, propiedad: 'x', valor: 0 }, { pistaId: 'p1', tiempoMs: 1500, propiedad: 'y', valor: 50 }] });
    await S.post('/api/proyecto', P, 'PUT');
    pg = await abrirEditor(S, nav); E = entrada(pg);
    await E.clicEn(`[data-tr="${id}"]`); await pg.esperarA(`document.querySelectorAll('.te-cuerpo .te-kf').length === 6`); await espera(300);
    assert.deepEqual(await pg.evaluar(MARCAS), [2000]);
    const px8 = (await xDe(pg, 1000)) - (await xDe(pg, 0)); informe.pxPorMs = +(px8 / 1000).toFixed(3);
    // Arrastres rápidos (4 movimientos): con arrastres lentos el cabezal, que sigue al rombo, lo atrae (PL-033, abajo)
    const mover = async (destino, mods, pasos = 4) => { const r = (await rombos(pg)).find(x => x.k === 'k:k_mover'); await E.arrastrar([r.x, r.y], [await xDe(pg, destino), r.y], { mods, pasos }); return (await rombos(pg)).find(x => x.k === 'k:k_mover').t; };
    const deshacer = () => E.tecla('z', { ctrl: true });
    const casos = [[2012, {}, 2000, 'marcador'], [2012, { shift: true }, 2020, 'Mayús: solo fotograma'], [1512, {}, 1500, 'otro fotograma clave'], [1253, {}, 1260, 'fotograma (nada cerca)'], [1253, { shift: true }, 1260, 'Mayús, fotograma']];
    informe.iman = {};
    for (const [destino, mods, esperado, que] of casos) {
      const t = await mover(destino, mods); informe.iman[que] = t;
      assert.equal(t, esperado, `${que}: soltado en ${destino} ms, queda en ${t}`);
      await deshacer(); assert.equal((await rombos(pg)).find(x => x.k === 'k:k_mover').t, 1000, `${que}: deshacer lo devuelve`);
    }
    // Arrastre lento (40 movimientos de ~5 px) hasta 1600 ms, donde no hay nada cerca: debería quedar en 1600
    informe.arrastreLento = await mover(1600, {}, 40); global.__lento = informe.arrastreLento; await deshacer();

    // ---------- 3) Recuadro, copiar/pegar, Alt para estirar, deshacer y rehacer ----------
    const foto = async () => JSON.stringify((await rombos(pg)).map(r => [r.k, r.t]).sort());
    const fotos = [await foto()];
    const filaOp = await E.caja(`.te-fila[data-prop="opacidad"]`), filaY = await E.caja(`.te-fila[data-prop="y"]`);
    await E.arrastrar([await xDe(pg, 900), filaOp.y + 2], [await xDe(pg, 1600), filaY.y + filaY.h - 2], { pasos: 8 });
    let sel = (await rombos(pg)).filter(r => r.sel).map(r => r.t).sort((a, b) => a - b);
    assert.deepEqual(sel, [1000, 1500], 'el recuadro selecciona los dos fotogramas de dentro');
    await E.tecla('c', { ctrl: true });
    const regla = await E.caja('.te-regla'); await E.clic(await xDe(pg, 2400), regla.cy); // cabezal a 2400 ms (clic en la regla)
    await E.tecla('v', { ctrl: true }); fotos.push(await foto());
    let R2 = await rombos(pg); const pegados = R2.filter(r => r.sel).map(r => r.t).sort((a, b) => a - b);
    assert.deepEqual(pegados, [2400, 2900], 'se pega en el cabezal manteniendo la separación');
    // Alt + arrastrar el ÚLTIMO de la selección 250 ms a la izquierda: el primero se queda y el bloque se comprime a la mitad
    const ult = R2.find(r => r.sel && r.t === 2900);
    await E.arrastrar([ult.x, ult.y], [ult.x - ((await xDe(pg, 250)) - (await xDe(pg, 0))), ult.y], { mods: { alt: true }, pasos: 4 }); fotos.push(await foto());
    const estirados = (await rombos(pg)).filter(r => r.sel).map(r => r.t).sort((a, b) => a - b); informe.alt = estirados;
    assert.equal(estirados[0], 2400, 'Alt: el primero no se mueve'); assert.ok(Math.abs(estirados[1] - 2650) <= 20, `Alt: el último pasa de 2900 a ~2650 (± 1 fotograma por el redondeo a píxel); queda en ${estirados[1]}`);
    await E.tecla('Delete'); fotos.push(await foto());
    const quedan = (await rombos(pg)).map(r => r.k); assert.ok(R2.filter(r => r.sel).every(r => !quedan.includes(r.k)), 'Supr borra los dos pegados'); assert.equal(quedan.length, R2.length - 2, 'y nada más');
    for (let i = fotos.length - 1; i > 0; i--) { await deshacer(); assert.equal(await foto(), fotos[i - 1], `deshacer el paso ${i}`); }
    for (let i = 1; i < fotos.length; i++) { await E.tecla('z', { ctrl: true, shift: true }); assert.equal(await foto(), fotos[i], `rehacer el paso ${i}`); }

    // ---------- 4) Solo con el teclado ----------
    pg = await abrirEditor(S, nav); E = entrada(pg);
    let tabs = 0; while (tabs < 120 && (await pg.evaluar('document.activeElement && document.activeElement.id')) !== 'trNueva') { await E.tecla('Tab'); tabs++; }
    informe.tabsHastaNueva = tabs; assert.ok(tabs < 120, 'se llega a «Nueva» con el tabulador');
    const antes = (await S.get('/api/proyecto')).transiciones.length;
    await E.tecla('Enter'); await pg.esperarA(`document.querySelectorAll('.te-cuerpo .te-kf').length === 2`);
    await pg.evaluar('document.activeElement.blur()');
    for (let i = 0; i < 15; i++) await E.tecla('ArrowRight'); // 15 fotogramas = 300 ms
    await E.tecla('m'); await E.tecla('k'); // la K después: el inspector enseña el fotograma recién creado
    R = await rombos(pg); assert.ok(R.some(r => r.fila === 'kf' && r.t === 300), 'K: fotograma clave en el cabezal (300 ms)');
    assert.deepEqual(await pg.evaluar(MARCAS), [300], 'M: marcador en el cabezal');
    // El valor del fotograma, desde el inspector (Tab hasta su campo numérico)
    let campo = null; for (let i = 0; i < 150 && !campo; i++) { await E.tecla('Tab'); campo = await pg.evaluar(`(() => { const a = document.activeElement; return a && a.closest('#teProp') && a.type === 'number' && /Opacidad/.test((a.closest('label') || {}).textContent || '') ? 1 : null; })()`); }
    assert.ok(campo, 'se llega al valor del fotograma con el tabulador');
    await E.tecla('a', { ctrl: true }); await E.escribir('0.5'); await E.tecla('Tab');
    P = await proyecto(S); T = P.transiciones[antes];
    assert.ok(T.keyframes.some(k => k.tiempoMs === 300 && k.valor === 0.5), 'el valor escrito se guarda: ' + JSON.stringify(T.keyframes));
    // Añadir una pista: «＋ Pista visual» abre una ventana de opciones; ¿se elige con el teclado?
    await pg.evaluar(`document.querySelector('#teAddP').focus()`); await E.tecla('Enter');
    await pg.esperarA(`document.querySelector('#mcuerpo [data-op]')`);
    let op = null; for (let i = 0; i < 15 && !op; i++) { await E.tecla('Tab'); op = await pg.evaluar(`document.activeElement && document.activeElement.dataset && document.activeElement.dataset.op || null`); }
    informe.teclado = { llegaAOpcion: !!op };
    if (op) { await E.tecla('Enter'); await espera(300); informe.teclado.enterElige = (await pg.evaluar(`document.querySelectorAll('.te-cabp').length`)) === 2; }
    if (!informe.teclado.enterElige) { await E.tecla(' '); await espera(300); informe.teclado.espacioElige = (await pg.evaluar(`document.querySelectorAll('.te-cabp').length`)) === 2; }
    await E.tecla('Escape'); informe.teclado.escapeCierra = await pg.evaluar(`document.querySelector('#modal').classList.contains('oculto')`);
    console.log('  ' + JSON.stringify(informe));
    global.__teclado = informe.teclado;
  } finally { await nav.cerrar(); await S.parar(); S.borrar(); }
});

test('PL-031: las ventanas de opciones («¿Qué quieres animar?», plantillas…) se manejan con el teclado', { todo: 'PL-031 abierto' }, () => {
  const t = global.__teclado; assert.ok(t, 'la prueba anterior no llegó a medirlo');
  assert.ok(t.enterElige || t.espacioElige, 'Intro o Espacio sobre una opción enfocada deberían elegirla: ' + JSON.stringify(t));
  assert.ok(t.escapeCierra, 'Escape debería cerrar la ventana');
});

test('PL-032: un clic en la línea de tiempo no la mueve bajo el ratón', { todo: 'PL-032 abierto' }, () => {
  assert.ok(global.__desplazamiento != null, 'la prueba anterior no llegó a medirlo');
  assert.ok(Math.abs(global.__desplazamiento) <= 2, `la fila se movió ${global.__desplazamiento} px tras un clic: el doble clic cae en otra fila`);
});

test('PL-033: un arrastre lento deja el fotograma donde se suelta (el cabezal que lo sigue no lo atrae)', { todo: 'PL-033 abierto' }, () => {
  assert.ok(global.__lento != null, 'la prueba anterior no llegó a medirlo');
  assert.equal(global.__lento, 1600, `soltado en 1600 ms, queda en ${global.__lento} ms`);
});
