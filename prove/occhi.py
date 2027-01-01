from playwright.sync_api import sync_playwright
import json
U='http://127.0.0.1:4174/'; out='prove/schermate/'
SEME=json.dumps([
 {"nome":"Prova A","tuta":"#0B55F0","occhi":"naturale","carattere":"Calmo","collegamento":"hermes"},
 {"nome":"Prova B","tuta":"#E01A2E","occhi":"naturale","carattere":"Giocoso","collegamento":"nessuno"},
 {"nome":"Prova C","tuta":"#12A86B","occhi":"arrabbiato","carattere":"Energico","collegamento":"nessuno"},
 {"nome":"Prova D","tuta":"#FFC61A","occhi":"curioso","carattere":"Curioso","collegamento":"nessuno"}])
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg=b.new_context(viewport={'width':1440,'height':900}, device_scale_factor=2).new_page(); err=[]
    pg.on('pageerror', lambda e: err.append(str(e))); pg.on('console', lambda m: err.append(m.text) if m.type=='error' else None)
    pg.add_init_script(f"localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); localStorage.setItem('mono.ws.impostazioni.v1', {json.dumps(json.dumps({'introduzione':True}))});")
    pg.goto(U); pg.wait_for_selector('h1'); pg.wait_for_timeout(100)
    for i in range(6):
        pg.screenshot(path=out+f'o_0_notch{i}.png', clip={'x':420,'y':0,'width':600,'height':110}); pg.wait_for_timeout(450)
    pg.wait_for_timeout(200)
    pg.get_by_role('button', name='Chat', exact=True).first.click(); pg.wait_for_timeout(900)
    pg.screenshot(path=out+'o_1_cascata.png', clip={'x':0,'y':0,'width':300,'height':420})
    pg.get_by_role('button', name='Prova B').first.click(); pg.wait_for_timeout(700)
    pg.screenshot(path=out+'o_2_chat.png', clip={'x':250,'y':60,'width':700,'height':200})
    pg.screenshot(path=out+'o_3_nessun_compagno.png')
    print(err or 'nessun errore'); b.close()
