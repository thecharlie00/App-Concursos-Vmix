import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'
def post(u, d):
    r=urllib.request.Request(B+u, data=json.dumps(d).encode(), headers={'Content-Type':'application/json'}); return json.loads(urllib.request.urlopen(r).read())
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1280,'height':720})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda c: errs.append(c.text) if c.type=='error' else None)
    await pg.goto(B+'/salida/principal'); await pg.wait_for_timeout(1000)
    async def A(a): post('/api/directo/accion', a)
    # paneles
    post('/api/directo/cargar',{'episodio':'ep_paneles'}); await pg.wait_for_timeout(1500)
    await A({'m':'mod','a':'revelar','args':{'i':1}}); await A({'m':'mod','a':'iluminar','args':{'i':3}}); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/o_paneles.png')
    # ruleta
    post('/api/directo/cargar',{'episodio':'ep_ruleta'}); await pg.wait_for_timeout(1200)
    await A({'m':'mod','a':'girarA','args':{'i':4}}); await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/o_ruleta_gira.png'); await pg.wait_for_timeout(5500); await pg.screenshot(path='/tmp/o_ruleta.png')
    # preguntas
    post('/api/directo/cargar',{'episodio':'ep_preguntas'}); await pg.wait_for_timeout(1200)
    for a in ['mostrarPregunta','mostrarOpciones']: await A({'m':'mod','a':a})
    await A({'m':'mod','a':'elegir','args':{'k':'a'}}); await A({'m':'crono','a':'iniciar'}); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/o_preg1.png')
    await A({'m':'mod','a':'revelar'}); await pg.wait_for_timeout(1500); await pg.screenshot(path='/tmp/o_preg2.png')
    # letras
    post('/api/directo/cargar',{'episodio':'ep_letras'}); await pg.wait_for_timeout(1200)
    for l in 'EOS': await A({'m':'mod','a':'letra','args':{'l':l}})
    await A({'m':'mod','a':'letra','args':{'l':'Z'}}); await pg.wait_for_timeout(5000); await pg.screenshot(path='/tmp/o_letras.png')
    # dividido
    await A({'m':'diseno','v':'dividido'}); await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/o_div.png')
    print(errs); await b.close()
asyncio.run(m())
