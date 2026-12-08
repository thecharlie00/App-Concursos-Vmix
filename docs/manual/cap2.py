# Capturas nuevas de la 2.0: galería, editor visual, pulsadores, votación, internet, hoja, programa, simulador
import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'; D='/home/claude/manual/img/'
def req(u, d=None):
    r=urllib.request.Request(B+u, data=json.dumps(d).encode() if d is not None else None, headers={'Content-Type':'application/json'}, method='POST' if d is not None else 'GET'); return json.loads(urllib.request.urlopen(r).read())
def A(a): return req('/api/directo/accion', a)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    app=await b.new_page(viewport={'width':1500,'height':920}); app.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    sal=await b.new_page(viewport={'width':1920,'height':1080}); await sal.goto(B+'/salida/principal?mute=1')
    # galería
    await app.goto(B+'/#galeria'); await app.wait_for_timeout(2000); await app.screenshot(path=D+'app_galeria.png')
    await app.click('[data-gv="quiz-pulsadores.es.concurso"]'); await app.wait_for_timeout(2500)
    el=await app.query_selector('#modal .caja'); await el.screenshot(path=D+'galeria_ver.png')
    await app.click('#galU'); await app.wait_for_timeout(400); await app.click('#guOk'); await app.wait_for_timeout(1500)
    pr=req('/api/proyecto'); pl=[x for x in pr['plantillas'] if x['nombre']=='Quiz con pulsadores'][0]; ep=[e for e in pr['episodios'] if e['plantillaId']==pl['id']][0]
    # editor visual
    await app.goto(B+'/#plantillas'); await app.wait_for_timeout(1200); await app.evaluate(f"document.querySelector('#lpl .it[data-id=\"{pl['id']}\"]')?.click()"); await app.wait_for_timeout(900)
    await app.click('#ajEd'); await app.wait_for_timeout(2600); await app.click('#edLista [data-k=marcador]'); await app.wait_for_timeout(500); await app.screenshot(path=D+'app_editor.png')
    # directo con pulsadores, 3 móviles
    req('/api/directo/cargar',{'episodio':ep['id']}); A({'m':'turno','j':0})
    enl=req('/api/pulsadores/enlaces?base='+B)['enlaces']
    tels=[]
    for x in enl:
      t=await b.new_page(viewport={'width':390,'height':760}); await t.goto(x['url']); tels.append(t)
    await app.wait_for_timeout(1500)
    A({'m':'mod','a':'mostrarPregunta'}); A({'m':'mod','a':'mostrarOpciones'}); A({'m':'pulsador','a':'armar'}); await app.wait_for_timeout(800)
    await tels[0].screenshot(path=D+'movil_listo.png')
    await tels[1].locator('#boton, button.pulsar, .boton').first.dispatch_event('mousedown') if await tels[1].locator('#boton, button.pulsar, .boton').count() else None
    await app.wait_for_timeout(300)
    await tels[2].locator('#boton, button.pulsar, .boton').first.dispatch_event('mousedown') if await tels[2].locator('#boton, button.pulsar, .boton').count() else None
    await app.wait_for_timeout(1200)
    await tels[1].screenshot(path=D+'movil_primero.png'); await tels[2].screenshot(path=D+'movil_tarde.png')
    await sal.wait_for_timeout(800); await sal.screenshot(path=D+'sal_pulsa.jpg', type='jpeg', quality=80)
    await app.goto(B+'/#directo'); await app.wait_for_timeout(2000)
    el=await app.query_selector('#dPul'); await el.screenshot(path=D+'app_pulsadores.png')
    await app.click('#puEnl'); await app.wait_for_timeout(1200); el=await app.query_selector('#modal .caja'); await el.screenshot(path=D+'app_enlaces.png'); await app.click('#mcerrar')
    # comodines y apuesta en el marcador
    A({'m':'comodin','j':1,'nombre':'50:50'}); A({'m':'apuesta','j':0,'v':200}); await app.wait_for_timeout(800)
    el=await app.query_selector('#dMar') or await app.query_selector('#dEsc2'); 
    # votación del público desde la pregunta
    A({'m':'votacion','a':'desdePregunta'}); await app.wait_for_timeout(500)
    vots=[]
    for i,o in enumerate([0,1,1,2,1]):
      v=await b.new_page(viewport={'width':390,'height':700}); await v.goto(B+f'/votar?v=man{i}'); await v.wait_for_timeout(900)
      bs=v.locator('#opciones button, .opciones button, button[data-o]'); 
      if await bs.count()>o: await bs.nth(o).click()
      vots.append(v)
    await app.wait_for_timeout(800); await vots[1].screenshot(path=D+'movil_votar.png')
    A({'m':'votacion','a':'mostrar','v':True}); await sal.wait_for_timeout(1800); await sal.screenshot(path=D+'sal_votacion.jpg', type='jpeg', quality=80)
    await app.wait_for_timeout(600); el=await app.query_selector('#dVot'); await el.screenshot(path=D+'app_votacion.png')
    A({'m':'votacion','a':'cerrar'}); A({'m':'votacion','a':'borrar'})
    # salidas: internet y simulador
    await app.goto(B+'/#salidas'); await app.wait_for_timeout(1500)
    el=await app.query_selector('#tunB >> xpath=../..'); await el.screenshot(path=D+'app_internet.png')
    req('/api/vmix/simulador',{'encender':True,'puerto':0}); await app.goto(B+'/#salidas'); await app.wait_for_timeout(1500)
    A({'m':'pulsador','a':'armar'}); A({'m':'pulsador','a':'pulsar','j':1,'t':0}); await app.wait_for_timeout(1800)
    el=await app.query_selector('#simB >> xpath=../..'); await el.screenshot(path=D+'app_simulador.png'); req('/api/vmix/simulador',{'encender':False})
    # hoja enlazada
    await app.goto(B+'/#contenido'); await app.wait_for_timeout(1200); await app.evaluate(f"document.querySelector('#leps .it[data-id=\"{ep['id']}\"]')?.click()"); await app.wait_for_timeout(900)
    await app.fill('#fuU','https://docs.google.com/spreadsheets/d/1AbCdEf/edit#gid=0'); await app.wait_for_timeout(300)
    el=await app.query_selector('#fuU >> xpath=ancestor::div[contains(@class,"tarj")]'); await el.screenshot(path=D+'app_hoja.png')
    # programa en la escaleta
    pr=req('/api/proyecto'); pr['ajustes']['programa']={'activo':True,'puntos':'arrastrar','jugadores':[{'nombre':'Ana','color':'#ff3d63'},{'nombre':'Bruno','color':'#3d6bff'},{'nombre':'Carla','color':'#2f9e5f'},{'nombre':'David','color':'#f5b82e'}],'pasan':{pr['ajustes']['escaleta'][0]:3,pr['ajustes']['escaleta'][1]:2}}
    urllib.request.urlopen(urllib.request.Request(B+'/api/proyecto', data=json.dumps(pr).encode(), headers={'Content-Type':'application/json'}, method='PUT'))
    req('/atajo/escaleta/primero') if False else urllib.request.urlopen(B+'/atajo/escaleta/primero')
    for j,pts in enumerate([300,100,200,50]): urllib.request.urlopen(B+f'/atajo/puntos/{j}/+{pts}')
    urllib.request.urlopen(B+'/atajo/escaleta/siguiente')
    await app.goto(B+'/#directo'); await app.wait_for_timeout(2000)
    el=await app.query_selector('#dEscEd'); await el.scroll_into_view_if_needed(); await el.screenshot(path=D+'app_programa.png')
    pr=req('/api/proyecto'); pr['ajustes']['programa']['activo']=False
    urllib.request.urlopen(urllib.request.Request(B+'/api/proyecto', data=json.dumps(pr).encode(), headers={'Content-Type':'application/json'}, method='PUT'))
    # inglés
    req('/api/idioma',{'idioma':'en'}); await app.goto(B+'/#directo'); await app.wait_for_timeout(2200); await app.screenshot(path=D+'app_ingles.png'); req('/api/idioma',{'idioma':'es'})
    await b.close()
asyncio.run(main())
