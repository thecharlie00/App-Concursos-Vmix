import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'; D='/tmp/capm/'
def api(p, d=None, m=None):
  r=urllib.request.Request(B+p, data=None if d is None else json.dumps(d).encode(), headers={'Content-Type':'application/json'}, method=m or ('POST' if d is not None else 'GET'))
  return json.loads(urllib.request.urlopen(r).read() or b'null')
async def main():
  pr=api('/api/proyecto'); eps={e['nombre'].split('· ',1)[1]:e['id'] for e in pr['episodios']}
  api('/api/directo/cargar', {'episodio':eps['Preguntas con opciones']})
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    a=await b.new_page(viewport={'width':1600,'height':950})
    for pg in ['inicio','galeria','concursos','programas','transiciones','salidas','resultados','directo']:
      await a.goto(B+'/#'+pg); await a.wait_for_timeout(2500)
      await a.screenshot(path=D+'a_'+pg+'.png'); print(pg)
    await b.close()
asyncio.run(main())
