# Capturas de la interfaz 2.1: barra de estado, paleta de comandos, vista del directo, preferencias, modo táctil
import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'; D='/home/claude/manual/img/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    app=await b.new_page(viewport={'width':1600,'height':950})
    pr=json.loads(urllib.request.urlopen(B+'/api/proyecto').read()); ep=[e for e in pr['episodios'] if 'Preguntas' in e['nombre']][0]['id']
    urllib.request.urlopen(urllib.request.Request(B+'/api/directo/cargar', data=json.dumps({'episodio':ep}).encode(), headers={'Content-Type':'application/json'}, method='POST'))
    await app.goto(B+'/#directo'); await app.wait_for_timeout(2200)
    el=await app.query_selector('#barra'); await el.screenshot(path=D+'ui_barra.png')
    await app.keyboard.press('Control+k'); await app.wait_for_timeout(300); await app.keyboard.type('crono'); await app.wait_for_timeout(300)
    el=await app.query_selector('#paleta .caja'); await el.screenshot(path=D+'ui_paleta.png'); await app.keyboard.press('Escape')
    await app.click('#dVista'); await app.wait_for_timeout(400); el=await app.query_selector('#modal .caja'); await el.screenshot(path=D+'ui_vista.png'); await app.click('#mcerrar')
    await app.click('#bPref'); await app.wait_for_timeout(400); el=await app.query_selector('#modal .caja'); await el.screenshot(path=D+'ui_pref.png'); await app.click('#mcerrar')
    t=await b.new_page(viewport={'width':1180,'height':820}); await t.goto(B+'/control'); await t.wait_for_timeout(300)
    await t.evaluate("localStorage.setItem('estudio_prefs', JSON.stringify({tema:'claro',densidad:'tactil',navMini:true,directo:{ocultos:['mon','esc','chk','vot'],plegados:[],columnas:1}}))")
    await t.reload(); await t.wait_for_timeout(2200); await t.screenshot(path=D+'ui_tablet.png')
    await b.close()
asyncio.run(main())
