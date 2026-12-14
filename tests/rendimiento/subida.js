// Medida: memoria y bloqueo del servidor al subir un archivo grande (node tests/rendimiento/subida.js)
const { arrancar, espera } = require('../utilidades/servidor');
const fs = require('fs'), http = require('http');
const rss = pid => Number((fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/) || [])[1]) / 1024;
(async () => { const S = await arrancar(); const pid = S.proc.pid; await espera(500); const r0 = rss(pid); let pico = r0, lagMax = 0;
 const mon = setInterval(() => { pico = Math.max(pico, rss(pid)); }, 50);
 // latencia del bucle de eventos del servidor mientras sube: pido /api/info cada 50 ms
 let seguir = true; (async () => { while (seguir) { const t = performance.now(); await fetch(S.base + '/api/info'); lagMax = Math.max(lagMax, performance.now() - t); await espera(50); } })();
 const MB = 300, trozo = Buffer.alloc(1024 * 1024, 7); const t0 = Date.now();
 await new Promise(ok => { const q = http.request({ host: '127.0.0.1', port: S.puerto, path: '/api/recursos?nombre=grande.mp4', method: 'POST', headers: { 'Content-Length': MB * 1024 * 1024 } }, res => { res.resume(); res.on('end', ok); }); let n = 0; const w = () => { while (n < MB) { n++; if (!q.write(trozo)) return q.once('drain', w); } q.end(); }; w(); });
 const dur = Date.now() - t0; await espera(300); seguir = false; clearInterval(mon);
 console.log(JSON.stringify({ subidaMB: MB, ms: dur, rssAntesMB: Math.round(r0), rssPicoMB: Math.round(pico), maxRespuestaInfoMs: Math.round(lagMax) }));
 await S.parar(); S.borrar(); })();
