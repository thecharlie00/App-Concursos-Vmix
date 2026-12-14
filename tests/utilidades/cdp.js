'use strict';
/* Chrome headless por Chrome DevTools Protocol con el WebSocket nativo de Node 22 (sin Playwright ni Puppeteer).
 *
 *   const nav = await abrirNavegador();                 // busca Chrome/Chromium (CHROME=/ruta para elegir)
 *   const pg = await nav.pagina('http://127.0.0.1:8770/salida/principal', { ancho: 1920, alto: 1080 });
 *   await pg.evaluar('document.title');                 // Runtime.evaluate (await de promesas incluido)
 *   await pg.captura('/tmp/a.png');                     // Page.captureScreenshot
 *   pg.errores                                          // excepciones y console.error de la página
 *   await nav.cerrar();
 */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const CANDIDATOS = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const espera = ms => new Promise(r => setTimeout(r, ms));

async function abrirNavegador({ argumentos = [] } = {}) {
  const exe = CANDIDATOS.find(f => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } });
  if (!exe) throw new Error('No encuentro Chrome ni Chromium (indica la ruta con CHROME=…)');
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + perfil, '--no-first-run', '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--hide-scrollbars', '--mute-audio', ...argumentos, 'about:blank'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 200 && !wsUrl; i++) { try { const [puerto, ruta] = fs.readFileSync(path.join(perfil, 'DevToolsActivePort'), 'utf8').trim().split('\n'); wsUrl = `ws://127.0.0.1:${puerto}${ruta}`; } catch (e) { await espera(50); } }
  if (!wsUrl) { proc.kill('SIGKILL'); throw new Error('Chrome no abrió el puerto de depuración'); }
  const ws = new WebSocket(wsUrl); await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('No conecta con Chrome')); });
  let id = 0; const pend = new Map(), oyentes = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.ko(new Error(m.error.message + (m.error.data ? ': ' + m.error.data : ''))) : p.ok(m.result); return; }
    if (m.method) oyentes.forEach(o => { if (o.metodo === m.method && (o.sesion === undefined || o.sesion === m.sessionId)) o.fn(m.params, m.sessionId); });
  };
  const enviar = (method, params = {}, sessionId) => new Promise((ok, ko) => { const i = ++id; pend.set(i, { ok, ko }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const en = (metodo, fn, sesion) => { const o = { metodo, fn, sesion }; oyentes.push(o); return () => oyentes.splice(oyentes.indexOf(o), 1); };

  async function pagina(url, { ancho = 1920, alto = 1080, escala = 1 } = {}) {
    const { targetId } = await enviar('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, p) => enviar(m, p, sessionId);
    const errores = [], consola = [];
    en('Runtime.exceptionThrown', p => errores.push((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text), sessionId);
    en('Runtime.consoleAPICalled', p => { const t = p.args.map(a => a.value !== undefined ? a.value : a.description).join(' '); consola.push({ tipo: p.type, t }); if (p.type === 'error') errores.push(t); }, sessionId);
    await Promise.all([s('Page.enable'), s('Runtime.enable'), s('Performance.enable')]);
    await s('Emulation.setDeviceMetricsOverride', { width: ancho, height: alto, deviceScaleFactor: escala, mobile: false });
    const pg = {
      sesion: sessionId, errores, consola, enviar: s,
      en: (metodo, fn) => en(metodo, fn, sessionId),
      async navegar(u, { esperarCarga = true } = {}) { const cargada = esperarCarga ? new Promise(r => { const q = en('Page.loadEventFired', () => { q(); r(); }, sessionId); }) : null; await s('Page.navigate', { url: u }); if (cargada) await Promise.race([cargada, espera(15000)]); },
      async evaluar(expr) { const r = await s('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error('En la página: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text)); return r.result.value; },
      async esperarA(expr, ms = 10000) { const fin = Date.now() + ms; for (;;) { let v = null; try { v = await pg.evaluar(expr); } catch (e) { } if (v) return v; if (Date.now() > fin) throw new Error('Tiempo agotado esperando: ' + expr); await espera(50); } },
      async captura(archivo, { formato = 'png', calidad } = {}) { const { data } = await s('Page.captureScreenshot', { format: formato, quality: calidad }); const b = Buffer.from(data, 'base64'); if (archivo) fs.writeFileSync(archivo, b); return b; },
      async metricas() { const { metrics } = await s('Performance.getMetrics'); return Object.fromEntries(metrics.map(m => [m.name, m.value])); },
      cerrar: () => enviar('Target.closeTarget', { targetId })
    };
    if (url) await pg.navegar(url);
    return pg;
  }
  return {
    pagina, enviar, en,
    async cerrar() { try { await enviar('Browser.close'); } catch (e) { } try { ws.close(); } catch (e) { } await Promise.race([new Promise(r => proc.once('exit', r)), espera(2000)]); if (proc.exitCode === null) proc.kill('SIGKILL'); try { fs.rmSync(perfil, { recursive: true, force: true }); } catch (e) { } }
  };
}
module.exports = { abrirNavegador };
