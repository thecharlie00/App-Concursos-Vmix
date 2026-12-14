# Revisión completa: todos los concursos del proyecto de ejemplo, en pantalla completa, dividida y capa
import asyncio, json, urllib.request, sys
from playwright.async_api import async_playwright
B='http://localhost:8770'
def req(u, d=None):
    r=urllib.request.Request(B+u, data=json.dumps(d).encode() if d is not None else None, headers={'Content-Type':'application/json'}); return json.loads(urllib.request.urlopen(r).read())
GUION={'pistas':[('pista',{}),('pista',{}),('acierto',{})],'cifra':[('apuesta',{'j':0,'v':300}),('apuesta',{'j':1,'v':350}),('revelar',{})],'vf':[('verdadero',{}),('falso',{})],'parejas':[('voltear',{'i':0}),('voltear',{'i':1}),('tapar',{})],'paneles':[('iluminar',{'i':0}),('revelar',{'i':0}),('revelarTodas',{}),('ordenar',{})],'ruleta':[('girar',{})],'preguntas':[('mostrarPregunta',{}),('mostrarOpciones',{}),('elegir',{'k':'b'}),('revelar',{})],
 'letras':[('letra',{'l':'E'}),('letra',{'l':'A'}),('resolver',{})],'tablero':[('abrir',{'i':0}),('mostrarRespuesta',{}),('acierto',{})],'masomenos':[('mas',{}),('revelar',{})],
 'revelado':[('descubrir',{})]*5+[('resolver',{})],'rosco':[('empezar',{}),('acierto',{}),('fallo',{}),('pasa',{})],'respuestas':[('mostrarPregunta',{}),('revelar',{'i':0}),('fallo',{}),('revelar',{'i':2})]}
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    errs=[]
    def vigila(pg,n): pg.on('pageerror',lambda e:errs.append(f'{n}: {e}')); pg.on('console',lambda c: errs.append(f'{n}: {c.text}') if c.type=='error' else None)
    sal=await b.new_page(viewport={'width':960,'height':540}); vigila(sal,'principal'); await sal.goto(B+'/salida/principal')
    capa=await b.new_page(viewport={'width':960,'height':540}); vigila(capa,'capa'); await capa.goto(B+'/salida/capa')
    pr=req('/api/proyecto'); fps={}
    for ep_id in pr['ajustes']['escaleta']:
      ep=[e for e in pr['episodios'] if e['id']==ep_id][0]; mod=[x for x in pr['plantillas'] if x['id']==ep['plantillaId']][0]['modulo']
      for dis in ['completo','dividido']:
        req('/api/directo/cargar',{'episodio':ep_id}); req('/api/directo/accion',{'m':'reiniciar'}); req('/api/directo/accion',{'m':'diseno','v':dis}); await sal.wait_for_timeout(900)
        req('/api/directo/accion',{'m':'presentar'}); await sal.wait_for_timeout(1500)
        for a,args in GUION.get(mod, []): req('/api/directo/accion',{'m':'mod','a':a,'args':args}); await sal.wait_for_timeout(500)
        await sal.wait_for_timeout(8000 if mod=='ruleta' else 2500)
        await sal.screenshot(path=f'/tmp/qa_{mod}_{dis}.png')
        if dis=='completo':
          await capa.screenshot(path=f'/tmp/qa_{mod}_capa.png')
          fps[mod]=await sal.evaluate("new Promise(r=>{let n=0;const t0=performance.now();const f=()=>{n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else r(Math.round(n/2));}; requestAnimationFrame(f);})")
    app=await b.new_page(viewport={'width':1600,'height':950}); vigila(app,'app'); app.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    for pag in ['inicio','plantillas','contenido','tema','biblioteca','salidas','directo','ayuda']:
      await app.goto(B+'/#'+pag); await app.wait_for_timeout(1800); await app.screenshot(path=f'/tmp/qa_app_{pag}.png')
    await app.keyboard.press('?'); await app.wait_for_timeout(400); await app.screenshot(path='/tmp/qa_app_atajos.png')
    print('FPS', fps); print('ERRORES', len(errs)); print('\n'.join(errs[:20])); await b.close()
asyncio.run(m())
