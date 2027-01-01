from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    errs=[]
    pg = b.new_page(viewport={'width':1440,'height':900})
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:4174/'); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='Impostazioni').first.click(); pg.wait_for_timeout(600)
    txt = pg.inner_text('main')
    for bad in ['Capacità','Cosa sa fare','Esporta','Importa','Altri collegamenti','Sandbox Linux','GitHub','127.0.0.1']:
        print('ASSENTE' if bad not in txt else 'PRESENTE!!', bad)
    pg.evaluate("document.getElementById('imp-permessi').scrollIntoView()"); pg.wait_for_timeout(300)
    pg.screenshot(path='prove/schermate/o_permessi.png')
    # cambia un permesso
    grp = pg.get_by_role('radiogroup', name='Pagare o comprare')
    grp.get_by_role('radio', name='Da solo').click(); pg.wait_for_timeout(200)
    print('acquisto da solo:', grp.get_by_role('radio', name='Da solo').get_attribute('aria-checked'))
    pg.reload(); pg.wait_for_timeout(1000)
    pg.get_by_role('button', name='Impostazioni').first.click(); pg.wait_for_timeout(500)
    print('persistente:', pg.get_by_role('radiogroup', name='Pagare o comprare').get_by_role('radio', name='Da solo').get_attribute('aria-checked'))
    # ufficio
    u = b.new_page(viewport={'width':1440,'height':900})
    logs=[]
    u.on('console', lambda m: logs.append(m.type+': '+m.text) if m.type in ('error',) else None)
    u.on('pageerror', lambda e: logs.append('PAGEERR '+str(e)))
    u.on('requestfailed', lambda r: logs.append('FAIL '+r.url))
    u.goto('http://127.0.0.1:4174/ufficio/ufficio.html'); u.wait_for_timeout(25000)
    u.screenshot(path='prove/schermate/o_ufficio.png')
    print('LOG UFFICIO', logs[:10]); print('ERRORI APP', errs)
    b.close()
