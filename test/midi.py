import asyncio, json, urllib.request
from playwright.async_api import async_playwright
B='http://localhost:8770'
FAKE="""
window.__midiIn = { name: 'Pads de prueba', onmidimessage: null };
navigator.requestMIDIAccess = async () => ({ inputs: new Map([['1', window.__midiIn]]), onstatechange: null });
window.__pulsa = (n) => window.__midiIn.onmidimessage({ data: [0x90, n, 100] });
"""
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page(viewport={'width':1600,'height':950})
    await pg.add_init_script(FAKE); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(B+'/#salidas'); await pg.wait_for_timeout(1500)
    await pg.click('[data-midi="marcador/alternar"]'); await pg.wait_for_timeout(300)
    await pg.evaluate("__pulsa(40)"); await pg.wait_for_timeout(1000)
    v0=json.loads(urllib.request.urlopen(B+'/api/directo/estado').read())['estado']['marcador']['visible']
    await pg.evaluate("__pulsa(40)"); await pg.wait_for_timeout(600)
    v1=json.loads(urllib.request.urlopen(B+'/api/directo/estado').read())['estado']['marcador']['visible']
    pr=json.loads(urllib.request.urlopen(B+'/api/proyecto').read())
    print(v0, v1, pr['ajustes'].get('midi'), await pg.inner_text('#midiEst'))
    await pg.screenshot(path='/tmp/midi.png'); print(errs); await b.close()
asyncio.run(m())
