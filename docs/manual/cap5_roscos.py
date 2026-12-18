import asyncio, json, urllib.request, sys
from playwright.async_api import async_playwright
B='http://localhost:8770'; D='/tmp/capm/'
def api(p, d=None, m=None):
  r=urllib.request.Request(B+p, data=None if d is None else json.dumps(d).encode(), headers={'Content-Type':'application/json'}, method=m or ('POST' if d is not None else 'GET'))
  return json.loads(urllib.request.urlopen(r).read() or b'null')
def cam(n):
  capas=[]
  for k in range(n):
    x=100*(k+.5)/n
    capas.append(f'radial-gradient(ellipse {int(260/n)}px {int(320/n)+40}px at {x:.1f}% 38%, #c79a78 98%, transparent 100%)')
    capas.append(f'radial-gradient(ellipse {int(620/n)}px 300px at {x:.1f}% 100%, #2f4a63 98%, transparent 100%)')
  return "document.documentElement.style.background='"+", ".join(capas)+", linear-gradient(180deg,#6f7f86,#3a464c)'; 1"
JS=[{'nombre':'Txabi','color':'#ff3d63'},{'nombre':'Marisol','color':'#3d8bff'},{'nombre':'Màrius','color':'#2ecc71'},{'nombre':'Teresa','color':'#f5b82e'}]
async def main():
  N=int(sys.argv[1]); camara=sys.argv[2]=='1'; nombre=sys.argv[3]
  pr=api('/api/proyecto'); ep=[e for e in pr['episodios'] if 'Rosco' in e['nombre']][0]
  pl=[x for x in pr['plantillas'] if x['id']==ep['plantillaId']][0]
  pl['reglas'].update({'sobreCamara':camara,'roscos':str(N)}); ep['jugadores']=JS[:N]
  pl.setdefault('escena',{})['mostrarMarcador']=False
  api('/api/proyecto', pr, 'PUT'); api('/api/directo/cargar', {'episodio':ep['id']})
  for a in ['empezar','acierto','acierto','fallo','empezar','acierto','pasa','empezar','acierto']:
    api('/api/directo/accion', {'m':'mod','a':a}); await asyncio.sleep(.3)
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    s=await b.new_page(viewport={'width':1280,'height':720})
    await s.goto(B+'/salida/principal?mute=1'); await s.wait_for_timeout(3500)
    if camara: await s.evaluate(cam(N))
    await s.wait_for_timeout(300); await s.screenshot(path=D+nombre+'.jpg', type='jpeg', quality=85)
    a=await b.new_page(viewport={'width':1600,'height':950}); await a.goto(B+'/#directo'); await a.wait_for_timeout(2500); await a.screenshot(path=D+nombre+'_ctl.png')
    await b.close()
asyncio.run(main())
