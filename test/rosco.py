import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'
def post(u, d):
    r=urllib.request.Request(B+u, data=json.dumps(d).encode(), headers={'Content-Type':'application/json'}); return json.loads(urllib.request.urlopen(r).read())
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1280,'height':720})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(B+'/salida/principal'); await pg.wait_for_timeout(800)
    A=lambda a: post('/api/directo/accion', a)
    post('/api/directo/cargar',{'episodio':'ep_rosco'}); await pg.wait_for_timeout(1500)
    A({'m':'crono','a':'reiniciar','segundos':150}); A({'m':'crono','a':'visible','v':True})
    A({'m':'mod','a':'empezar'}); A({'m':'mod','a':'acierto'}); A({'m':'mod','a':'acierto'}); A({'m':'mod','a':'pasa'}); A({'m':'mod','a':'fallo'})
    await pg.wait_for_timeout(1200); await pg.screenshot(path='/tmp/ro1.png')
    await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/ro2.png')
    A({'m':'diseno','v':'dividido'}); await pg.wait_for_timeout(3500); await pg.screenshot(path='/tmp/ro3.png')
    print(errs); await b.close()
asyncio.run(m())
