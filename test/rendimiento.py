# Mide coste de la salida: fotogramas por segundo y % del hilo principal ocupado, con y sin cada efecto
import asyncio, json, urllib.request, sys
from playwright.async_api import async_playwright
B='http://localhost:8770'
def req(u, d=None):
    r=urllib.request.Request(B+u, data=json.dumps(d).encode() if d is not None else None, headers={'Content-Type':'application/json'}); return json.loads(urllib.request.urlopen(r).read())
QUITA={'todo':'', 'sin bombillas':'.bulb::after{animation:none!important}', 'sin focos':'.beam{display:none!important}', 'sin brillo letrero':'.bw-f,.script{animation:none!important}', 'sin polvo':'.dust{display:none!important}', 'sin casilla iluminada':'.card.lit .halo,.card.lit .tile::before,.card.lit .tile::after,.card.lit .q{animation:none!important}', 'modo ligero (todo fuera)':'.bulb::after,.halo,.bw-f,.script,.card.lit .tile,.card.lit .q,.card.lit .tile::before{animation:none!important}.beam,.dust{display:none!important}'}
async def medir(pg):
    cdp=await pg.context.new_cdp_session(pg); await cdp.send('Performance.enable')
    m0={x['name']:x['value'] for x in (await cdp.send('Performance.getMetrics'))['metrics']}
    fps=await pg.evaluate("new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++; if(performance.now()-t0<3000) requestAnimationFrame(f); else r(n/3);}; requestAnimationFrame(f);})")
    m1={x['name']:x['value'] for x in (await cdp.send('Performance.getMetrics'))['metrics']}
    return round(fps), round(100*(m1['TaskDuration']-m0['TaskDuration'])/(m1['Timestamp']-m0['Timestamp']))
async def m():
  pr=req('/api/proyecto'); ep=[e for e in pr['episodios'] if 'Paneles' in e['nombre']][0]['id']
  req('/api/directo/cargar',{'episodio':ep}); req('/api/directo/accion',{'m':'reiniciar'}); req('/api/directo/accion',{'m':'diseno','v':'completo'}); req('/api/directo/accion',{'m':'mod','a':'iluminar','args':{'i':1}})
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=sys.argv[1:])
    for k,css in QUITA.items():
      pg=await b.new_page(viewport={'width':1920,'height':1080}); await pg.goto(B+'/salida/principal?mute=1'); await pg.wait_for_timeout(2500)
      if css: await pg.add_style_tag(content=css)
      await pg.wait_for_timeout(500); print(f'{k:28s} fps={(await medir(pg))}'); await pg.close()
    await b.close()
asyncio.run(m())
