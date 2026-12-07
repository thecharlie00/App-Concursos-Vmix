import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'; D='/home/claude/manual/img/'
def req(u, d=None):
    r=urllib.request.Request(B+u, data=json.dumps(d).encode() if d is not None else None, headers={'Content-Type':'application/json'}); return json.loads(urllib.request.urlopen(r).read())
GUION={'paneles':[('iluminar',{'i':2}),('revelar',{'i':0}),('revelar',{'i':3}),('iluminar',{'i':1})],'ruleta':[('girarA',{'i':6})],'preguntas':[('mostrarPregunta',{}),('mostrarOpciones',{}),('elegir',{'k':'a'})],
 'letras':[('letra',{'l':'E'}),('letra',{'l':'N'}),('letra',{'l':'Z'})],'tablero':[('abrir',{'i':3}),('mostrarRespuesta',{})],'masomenos':[('menos',{})],
 'revelado':[('descubrir',{})]*7,'rosco':[('empezar',{}),('acierto',{}),('acierto',{}),('fallo',{}),('pasa',{})],'respuestas':[('mostrarPregunta',{}),('revelar',{'i':0}),('revelar',{'i':3}),('revelar',{'i':1})]}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    sal=await b.new_page(viewport={'width':1920,'height':1080}); await sal.goto(B+'/salida/principal?mute=1')
    app=await b.new_page(viewport={'width':1500,'height':900}); app.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    pr=req('/api/proyecto')
    for pag in ['inicio','plantillas','contenido','tema','biblioteca','salidas','ayuda']:
      await app.goto(B+'/#'+pag); await app.wait_for_timeout(2200); await app.screenshot(path=D+f'app_{pag}.png')
    # ajustar posiciones
    await app.goto(B+'/#plantillas'); await app.wait_for_timeout(1200); await app.click('#ajOn'); await app.wait_for_timeout(2200)
    el=await app.query_selector('#prev'); await el.screenshot(path=D+'app_ajustar.png')
    # salidas: tarjeta de atajos
    await app.goto(B+'/#salidas'); await app.wait_for_timeout(1800)
    el=await app.query_selector('#atajos'); await el.scroll_into_view_if_needed(); await app.wait_for_timeout(300)
    card=await app.query_selector('#atajos >> xpath=..'); await card.screenshot(path=D+'app_atajos.png')
    for ep_id in pr['ajustes']['escaleta']:
      ep=[e for e in pr['episodios'] if e['id']==ep_id][0]; mod=[x for x in pr['plantillas'] if x['id']==ep['plantillaId']][0]['modulo']
      req('/api/directo/cargar',{'episodio':ep_id}); req('/api/directo/accion',{'m':'reiniciar'}); req('/api/directo/accion',{'m':'diseno','v':'completo'}); req('/api/directo/accion',{'m':'guias','v':False}); req('/api/directo/accion',{'m':'turno','j':0})
      await sal.wait_for_timeout(1200)
      for a,args in GUION[mod]: req('/api/directo/accion',{'m':'mod','a':a,'args':args}); await sal.wait_for_timeout(700)
      await sal.wait_for_timeout(8500 if mod=='ruleta' else 2600)
      await sal.screenshot(path=D+f'sal_{mod}.jpg', type='jpeg', quality=80)
      await app.goto(B+'/#directo'); await app.wait_for_timeout(1800)
      el=await app.query_selector('#dMod'); await el.screenshot(path=D+f'ctl_{mod}.png')
      if mod=='paneles':
        await app.screenshot(path=D+'app_directo.png')
        req('/api/directo/accion',{'m':'diseno','v':'dividido'}); await sal.wait_for_timeout(2500); await sal.screenshot(path=D+'sal_dividido.jpg', type='jpeg', quality=80)
        req('/api/directo/accion',{'m':'guias','v':True}); await sal.wait_for_timeout(800); await sal.screenshot(path=D+'sal_guias.jpg', type='jpeg', quality=80)
        req('/api/directo/accion',{'m':'guias','v':False}); req('/api/directo/accion',{'m':'diseno','v':'completo'})
    # vista presentadores (tablet) con la pregunta en pantalla
    ep=[e for e in pr['episodios'] if 'Preguntas' in e['nombre']][0]['id']
    req('/api/directo/cargar',{'episodio':ep}); req('/api/directo/accion',{'m':'reiniciar'})
    for a in ['mostrarPregunta','mostrarOpciones']: req('/api/directo/accion',{'m':'mod','a':a})
    req('/api/directo/accion',{'m':'mod','a':'elegir','args':{'k':'b'}})
    t=await b.new_page(viewport={'width':820,'height':700}); await t.goto(B+'/presentador'); await t.wait_for_timeout(1500); await t.screenshot(path=D+'presentador.png')
    # pegar desde hoja de cálculo
    epm=[e for e in pr['episodios'] if 'Más o menos' in e['nombre']][0]['id']
    await app.goto(B+'/#inicio'); await app.wait_for_timeout(1200)
    await app.evaluate(f"document.querySelector('#eps .it[data-id=\"{epm}\"] button[data-a=ed]').click()"); await app.wait_for_timeout(1000)
    await app.click('#iPeg'); await app.fill('#pgT', "Elemento\tCifra\tUnidad\nAltura del Aneto\t3.404\tm\nAltura del Teide\t3.715\tm\nAltura del Tibidabo\t512\tm\n"); await app.wait_for_timeout(400)
    el=await app.query_selector('#modal .caja'); await el.screenshot(path=D+'pegar.png')
    await b.close()
asyncio.run(main())
