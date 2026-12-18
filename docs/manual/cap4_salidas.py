import asyncio, json, urllib.request, sys
from playwright.async_api import async_playwright
B='http://localhost:8770'; D='/tmp/capm/'
def api(p, d=None, m=None):
  r=urllib.request.Request(B+p, data=None if d is None else json.dumps(d).encode(), headers={'Content-Type':'application/json'}, method=m or ('POST' if d is not None else 'GET'))
  return json.loads(urllib.request.urlopen(r).read() or b'null')
async def main():
  pr=api('/api/proyecto'); eps={e['nombre'].split('· ',1)[1]:e['id'] for e in pr['episodios']}
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    s=await b.new_page(viewport={'width':1280,'height':720})
    await s.goto(B+'/salida/principal?mute=1'); await s.wait_for_timeout(2000)
    for n in sys.argv[1:]:
      api('/api/directo/cargar', {'episodio':eps[n]}); await s.wait_for_timeout(2200)
      await s.screenshot(path=D+'s_'+str(list(eps).index(n))+'.jpg', type='jpeg', quality=85)
      print(n, list(eps).index(n))
    await b.close()
asyncio.run(main())
