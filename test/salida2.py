import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'
def post(u, d):
    r=urllib.request.Request(B+u, data=json.dumps(d).encode(), headers={'Content-Type':'application/json'}); return json.loads(urllib.request.urlopen(r).read())
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1280,'height':720})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda c: errs.append(c.text) if c.type=='error' else None)
    await pg.goto(B+'/salida/principal'); await pg.wait_for_timeout(800)
    A=lambda a: post('/api/directo/accion', a)
    post('/api/directo/cargar',{'episodio':'ep_tablero'}); await pg.wait_for_timeout(1500)
    A({'m':'mod','a':'abrir','args':{'i':4}}); A({'m':'mod','a':'abrir','args':{'i':0}}); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/n_tab0.png')
    await pg.wait_for_timeout(1200); A({'m':'mod','a':'mostrarRespuesta'}); A({'m':'mod','a':'acierto'}); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/n_tab1.png')
    A({'m':'mod','a':'cerrar'}); await pg.wait_for_timeout(1200); await pg.screenshot(path='/tmp/n_tab2.png')
    post('/api/directo/cargar',{'episodio':'ep_masomenos'}); await pg.wait_for_timeout(1500)
    A({'m':'mod','a':'mas'}); await pg.wait_for_timeout(700); await pg.screenshot(path='/tmp/n_mm0.png')
    A({'m':'mod','a':'revelar'}); await pg.wait_for_timeout(2600); await pg.screenshot(path='/tmp/n_mm1.png')
    A({'m':'mod','a':'siguiente'}); await pg.wait_for_timeout(1300); await pg.screenshot(path='/tmp/n_mm2.png')
    post('/api/directo/cargar',{'episodio':'ep_revelado'}); await pg.wait_for_timeout(1500)
    for k in range(6): A({'m':'mod','a':'descubrir'})
    await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/n_rv0.png')
    A({'m':'mod','a':'resolver'}); await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/n_rv1.png')
    # pixelado y desenfoque
    pr=json.loads(urllib.request.urlopen(B+'/api/proyecto').read())
    pl=[x for x in pr['plantillas'] if x['id']=='pl_revelado'][0]
    for modo in ['pixelado','desenfoque']:
      pl['reglas']['modo']=modo
      urllib.request.urlopen(urllib.request.Request(B+'/api/proyecto',data=json.dumps(pr).encode(),method='PUT',headers={'Content-Type':'application/json'}))
      await pg.wait_for_timeout(800); A({'m':'reiniciar'})
      for k in range(3): A({'m':'mod','a':'descubrir'})
      await pg.wait_for_timeout(1500); await pg.screenshot(path=f'/tmp/n_rv_{modo}.png')
    A({'m':'diseno','v':'dividido'}); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/n_rv_div.png')
    print(errs); await b.close()
asyncio.run(m())
