"""Ufficio: la galleria sta nell'arco libero e non copre gli schermi; la Team Map ha UNA sola scheda Cognitive Core. Screenshot per l'occhio. Richiede vite dev su 4175."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, locale='it-IT')
    ctx.add_init_script("localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({introduzione:false,suoni:false}))")
    pg = ctx.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
    pg.goto('http://127.0.0.1:4175/ufficio/ufficio.html'); pg.wait_for_timeout(9000)
    for v in ['galleria', 'piano', 'team', 'ufficio']:
        pg.evaluate("n => window.cam(n)", v); pg.wait_for_timeout(1500); pg.screenshot(path=f'docs/atlas/audit/schermate/ufficio_{v}.png')
    print('errori:', err); sys.exit(1 if err else 0)
