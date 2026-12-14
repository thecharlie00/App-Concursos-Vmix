// Arranca el programa con datos de prueba en otro puerto y pasa las pruebas que necesitan el servidor
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PUERTO = String(8790 + Math.floor(Math.random() * 100)), datos = fs.mkdtempSync(path.join(os.tmpdir(), 'estudio-'));
const srv = spawn(process.execPath, [path.join(__dirname, '../../server/index.js')], { env: Object.assign({}, process.env, { ESTUDIO_DATOS: datos, ESTUDIO_SIN_NAVEGADOR: '1', PUERTO, PLATOLIVE_TWITCH_WS: `ws://localhost:${Number(PUERTO) + 1000}`, PLATOLIVE_ANTHROPIC_URL: `http://localhost:${Number(PUERTO) + 1001}/v1/messages`, PLATOLIVE_TWITCH_API: `http://localhost:${Number(PUERTO) + 1002}/helix`, PLATOLIVE_TWITCH_ID: `http://localhost:${Number(PUERTO) + 1002}/oauth2`, PLATOLIVE_TWITCH_EVENTSUB: `ws://localhost:${Number(PUERTO) + 1003}`, PLATOLIVE_KICK_WS: `ws://localhost:${Number(PUERTO) + 1004}`, PLATOLIVE_KICK_API: `http://localhost:${Number(PUERTO) + 1005}/channels` }), stdio: 'ignore' });
const pruebas = ['simulador', 'fuente', 'programa', 'companion', 'galeria', 'plato30', 'streamer37', 'streamer38', 'obs39', 'mezclador310', 'transiciones314'];
(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PUERTO}/api/info`); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  let ok = true;
  for (const p of pruebas) { try { process.stdout.write(execFileSync(process.execPath, [path.join(__dirname, p + '.test.js')], { env: Object.assign({}, process.env, { PUERTO }) })); } catch (e) { ok = false; console.error('FALLA ' + p + '\n' + (e.stdout || '') + (e.stderr || '')); } }
  const fin = new Promise(r => srv.on('exit', r)); srv.kill(); await Promise.race([fin, new Promise(r => setTimeout(r, 3000))]); try { fs.rmSync(datos, { recursive: true, force: true }); } catch (e) { } process.exit(ok ? 0 : 1);
})();
