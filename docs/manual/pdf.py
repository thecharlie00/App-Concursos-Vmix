import asyncio
from playwright.async_api import async_playwright
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await b.new_page()
    await pg.goto('file:///home/claude/manual/manual.html'); await pg.wait_for_timeout(1500)
    await pg.pdf(path='/home/claude/manual/manual.pdf', format='A4', print_background=True, margin={'top':'14mm','bottom':'16mm','left':'14mm','right':'14mm'},
      display_header_footer=True, header_template='<span></span>', footer_template='<div style="font-size:8px;width:100%;text-align:center;color:#888">Estudio de Concursos 1.0 · <span class="pageNumber"></span>/<span class="totalPages"></span></div>')
    await b.close()
asyncio.run(m())
