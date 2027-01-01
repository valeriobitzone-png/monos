"""Prova della versione desktop: barra riducibile, porta dell'Ufficio, Impostazioni, interruttori a capsula. Richiede vite preview su 4174."""
import json
from playwright.sync_api import sync_playwright
SEME = json.dumps([{"id":"m-a","nome":"Prova A","tuta":"#0B55F0","occhi":"naturale","carattere":"Calmo","collegamento":"hermes"}])
err=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for tema in ('chiaro','scuro'):
        ctx = b.new_context(viewport={'width':1440,'height':900})
        ctx.add_init_script(f"localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({{tema:'{tema}',introduzione:false,suoni:false,vibrazioni:false}}));")
        pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e)))
        pg.goto('http://127.0.0.1:4174/'); pg.wait_for_timeout(1500)
        print(tema, 'voci barra:', pg.locator('nav[aria-label=Sezioni] button').all_inner_texts()[:10])
        pg.screenshot(path=f'prove/schermate/desk_{tema}_oggi.png')
        pg.get_by_role('button',name='Impostazioni').first.click(); pg.wait_for_timeout(600)
        pg.screenshot(path=f'prove/schermate/desk_{tema}_impostazioni.png')
        if tema=='chiaro':
            # porta socchiusa al passaggio, barra ridotta
            pg.locator('.porta').hover(); pg.wait_for_timeout(800); pg.screenshot(path='prove/schermate/desk_porta_socchiusa.png', clip={'x':0,'y':700,'width':300,'height':200})
            pg.get_by_role('button',name='Riduci la barra').click(); pg.wait_for_timeout(600)
            pg.screenshot(path='prove/schermate/desk_barra_ridotta.png')
            print('barra ridotta, voci con etichetta:', pg.locator('aside[aria-label=Navigazione] button[aria-label]').count(), '| larghezza:', pg.evaluate("document.querySelector('aside').getBoundingClientRect().width"))
            pg.get_by_role('button',name='Allarga la barra').click(); pg.wait_for_timeout(500)
            # porta: clic fuori dall'app -> window.open
            with ctx.expect_page() as nuova:
                pg.locator('.porta').click()
            n = nuova.value; print('porta apre:', n.url)
            pg.wait_for_timeout(2000); print('stato porta:', pg.locator('.porta').get_attribute('data-stato'))
            # salto «Permessi»
            pg.get_by_role('button',name='Permessi',exact=True).click(); pg.wait_for_timeout(700)
            print('capacità dentro Impostazioni:', pg.locator('#imp-capacita').count(), '| voce Capacità nella barra:', pg.locator('nav[aria-label=Sezioni]').get_by_text('Capacità').count())
            # interruttore: dimensioni
            print('interruttore:', pg.evaluate("(()=>{const t=document.querySelector('[role=switch] > span');const r=t.getBoundingClientRect();return [r.width,r.height]})()"))
    print('errori:', err or 'nessuno'); b.close()
