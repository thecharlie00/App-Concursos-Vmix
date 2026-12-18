import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'; D='/tmp/capm/'
def api(p, d=None, m=None):
  r=urllib.request.Request(B+p, data=None if d is None else json.dumps(d).encode(), headers={'Content-Type':'application/json'}, method=m or ('POST' if d is not None else 'GET'))
  return json.loads(urllib.request.urlopen(r).read() or b'null')
CAM="""document.documentElement.style.background='radial-gradient(ellipse 120px 150px at 50% 40%, #c79a78 98%, transparent 100%), radial-gradient(ellipse 330px 260px at 50% 100%, #2f4a63 98%, transparent 100%), linear-gradient(180deg,#6f7f86,#3a464c)'; 1"""
async def main():
  pr=api('/api/proyecto'); ep=[e for e in pr['episodios'] if 'Rosco' in e['nombre']][0]
  pl=[x for x in pr['plantillas'] if x['id']==ep['plantillaId']][0]
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for col in ['centro','izquierda']:
      pr=api('/api/proyecto'); pl=[x for x in pr['plantillas'] if x['id']==ep['plantillaId']][0]
      pl.setdefault('reglas',{}).update({'sobreCamara':True,'colocacion':col})
      api('/api/proyecto', pr, 'PUT')
      api('/api/directo/cargar', {'episodio':ep['id']})
      for a in [{'m':'mod','a':'empezar'},{'m':'mod','a':'acierto'},{'m':'mod','a':'fallo'},{'m':'mod','a':'acierto'},{'m':'mod','a':'acierto'}]:
        api('/api/directo/accion', a); await asyncio.sleep(.25)
      s=await b.new_page(viewport={'width':1280,'height':720})
      await s.goto(B+'/salida/principal?mute=1'); await s.wait_for_timeout(3500)
      await s.evaluate(CAM); await s.wait_for_timeout(300)
      await s.screenshot(path=D+'rosco_'+col+'.jpg', type='jpeg', quality=88); await s.close()
    # ajustes del rosco en la app
    a=await b.new_page(viewport={'width':1600,'height':950})
    await a.goto(B+'/#concursos'); await a.wait_for_timeout(2000)
    await a.evaluate("""[...document.querySelectorAll('*')].find(e=>e.children.length<3&&/Rosco de letras/.test(e.textContent)&&e.offsetParent&&e.closest('aside,nav,.lista,ul,#cLista'))?.click()""")
    await a.wait_for_timeout(1200)
    await a.evaluate("""[...document.querySelectorAll('button,a,.tab')].find(e=>/Ajustes y aspecto/.test(e.textContent))?.click()""")
    await a.wait_for_timeout(1200)
    el=await a.query_selector('text=Sobre la cámara')
    if el: await el.scroll_into_view_if_needed(); await a.evaluate("window.scrollBy(0,-120)")
    await a.wait_for_timeout(500); await a.screenshot(path=D+'a_rosco_ajustes.png')
    # dejar como estaba
    pr=api('/api/proyecto'); pl=[x for x in pr['plantillas'] if x['id']==ep['plantillaId']][0]; pl['reglas']['sobreCamara']=False; api('/api/proyecto', pr, 'PUT')
    await b.close()
asyncio.run(main())
