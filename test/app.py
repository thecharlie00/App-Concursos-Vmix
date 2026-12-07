import asyncio
from playwright.async_api import async_playwright
B='http://localhost:8770'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1600,'height':950})
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept())); errs=[]; pg.on('pageerror',lambda e:errs.append('PAGE '+str(e))); pg.on('console',lambda c: errs.append(c.text) if c.type=='error' else None)
    vm=await b.new_page(viewport={'width':960,'height':540}); await vm.goto(B+'/salida/principal')
    for pag in ['inicio','plantillas','contenido','tema','biblioteca','salidas']:
      await pg.goto(B+'/#'+pag); await pg.wait_for_timeout(2200); await pg.screenshot(path=f'/tmp/a_{pag}.png')
    await pg.goto(B+'/#inicio'); await pg.wait_for_timeout(800)
    await pg.click('#eps .it[data-id="ep_paneles"] button[data-a="vivo"]'); await pg.wait_for_timeout(1500)
    await pg.keyboard.press('b'); await pg.wait_for_timeout(500); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1500)
    await pg.click('[data-dis="dividido"]'); await pg.wait_for_timeout(2000)
    await pg.screenshot(path='/tmp/a_directo.png')
    await pg.select_option('#dEp','ep_letras'); await pg.click('#dCar'); await pg.wait_for_timeout(1200)
    for k in 'EAR': await pg.keyboard.press(k); await pg.wait_for_timeout(200)
    await pg.wait_for_timeout(2500); await pg.screenshot(path='/tmp/a_directo2.png')
    await vm.screenshot(path='/tmp/a_vmix.png')
    print('\n'.join(errs)); await b.close()
asyncio.run(m())
