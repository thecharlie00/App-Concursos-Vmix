// Programa con rondas encadenadas: los jugadores llevan sus puntos por la escaleta y tras cada concurso pasan los N mejores
const assert = require('assert'); const B = 'http://localhost:' + (process.env.PUERTO || 8770);
const j = async (u, o = {}) => (await fetch(B + u, Object.assign({ headers: { 'Content-Type': 'application/json' } }, o))).json();
(async () => {
  const p = await j('/api/proyecto'); const es = p.ajustes.escaleta.slice(0, 3);
  p.ajustes.programa = { activo: true, puntos: 'arrastrar', jugadores: [{ nombre: 'Ana', color: '#f00' }, { nombre: 'Bea', color: '#0f0' }, { nombre: 'Carla', color: '#00f' }, { nombre: 'Dani', color: '#ff0' }], pasan: { [es[0]]: 3, [es[1]]: 2 } };
  await j('/api/proyecto', { method: 'PUT', body: JSON.stringify(p) });
  let r = await j('/atajo/escaleta/primero'); assert.strictEqual(r.posicion, 1);
  let e = await j('/atajo/estado'); assert.deepStrictEqual(e.puntos, [0, 0, 0, 0]);
  await j('/atajo/puntos/0/+100'); await j('/atajo/puntos/1/+30'); await j('/atajo/puntos/2/+50'); await j('/atajo/puntos/3/+10');
  r = await j('/atajo/escaleta/siguiente'); assert.deepStrictEqual(r.programa.eliminados, ['Dani']);
  e = await j('/atajo/estado'); assert.deepStrictEqual(e.puntos, [100, 30, 50], 'llevan sus puntos');
  await j('/atajo/puntos/1/+100'); // Bea 130, Ana 100, Carla 50
  r = await j('/atajo/escaleta/siguiente'); assert.deepStrictEqual(r.programa.eliminados, ['Carla']);
  e = await j('/atajo/estado'); assert.deepStrictEqual(e.puntos, [100, 130]);
  const ctx = r.programa; assert.deepStrictEqual(ctx.jugadores.filter(x => x.sigue).map(x => x.nombre), ['Ana', 'Bea']);
  // empezar de nuevo
  r = await j('/atajo/programa/reiniciar'); e = await j('/atajo/estado'); assert.deepStrictEqual(e.puntos, [0, 0, 0, 0]);
  // apagado: vuelven los jugadores de cada episodio
  const p2 = await j('/api/proyecto'); p2.ajustes.programa.activo = false; await j('/api/proyecto', { method: 'PUT', body: JSON.stringify(p2) });
  await j('/atajo/escaleta/primero'); e = await j('/atajo/estado'); assert.strictEqual(e.puntos.length, (p2.episodios.find(x => x.id === es[0]).jugadores || []).length);
  console.log('OK: programa con rondas encadenadas y eliminatorias'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
