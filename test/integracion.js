// Arranca el programa con datos de prueba en otro puerto y pasa las pruebas que necesitan el servidor
const { spawn, execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const PUERTO = String(8790 + Math.floor(Math.random() * 100)), datos = fs.mkdtempSync(path.join(os.tmpdir(), 'estudio-'));
const srv = spawn(process.execPath, [path.join(__dirname, '../server/index.js')], { env: Object.assign({}, process.env, { ESTUDIO_DATOS: datos, ESTUDIO_SIN_NAVEGADOR: '1', PUERTO }), stdio: 'ignore' });
const pruebas = ['simulador', 'fuente', 'programa', 'companion', 'galeria'];
(async () => {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PUERTO}/api/info`); break; } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
  let ok = true;
  for (const p of pruebas) { try { process.stdout.write(execFileSync(process.execPath, [path.join(__dirname, p + '.test.js')], { env: Object.assign({}, process.env, { PUERTO }) })); } catch (e) { ok = false; console.error('FALLA ' + p + '\n' + (e.stdout || '') + (e.stderr || '')); } }
  srv.kill(); fs.rmSync(datos, { recursive: true, force: true }); process.exit(ok ? 0 : 1);
})();
