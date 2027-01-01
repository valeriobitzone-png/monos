from playwright.sync_api import sync_playwright
ok=[]
def v(n,c): print(('OK  ' if c else 'KO  ')+n); ok.append(c)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for nome,vp in [('desk',{'width':1440,'height':900}),('tel',{'width':390,'height':844})]:
        pg=b.new_page(viewport=vp); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto('http://127.0.0.1:4174/'); pg.wait_for_timeout(1500)
        # apri una richiesta dalla Home
        pg.get_by_text('Pubblicare «correzione-titolo»').first.click(); pg.wait_for_timeout(900)
        d=pg.get_by_role('dialog', name='Richiesta di consenso')
        v(nome+': scheda di consenso aperta', d.count()==1)
        v(nome+': focus sulla scheda, non su un pulsante', pg.evaluate("document.activeElement?.getAttribute('role')")=='dialog')
        pg.screenshot(path=f'prove/schermate/s_{nome}_foglio.png')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(700)
        v(nome+': Esc chiude senza decidere', pg.get_by_role('dialog').count()==0)
        # ricerca
        if nome=='desk':
            pg.get_by_role('button',name='Cerca').click(); pg.wait_for_timeout(800)
            pg.get_by_placeholder('Cerca MONOS, chat, progetti, file').fill('prova'); pg.wait_for_timeout(400)
            pg.screenshot(path='prove/schermate/s_desk_ricerca.png')
            pg.keyboard.press('ArrowDown'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
            v('desk: ricerca con tastiera apre il risultato', pg.get_by_role('dialog').count()==0)
            pg.get_by_role('button',name='Impostazioni').first.click(); pg.wait_for_timeout(500)
            sw=pg.get_by_role('switch',name='Suoni'); st=sw.get_attribute('aria-checked'); sw.click(); pg.wait_for_timeout(200)
            v('desk: interruttore cambia', sw.get_attribute('aria-checked')!=st)
            pg.locator('#volume').scroll_into_view_if_needed(); pg.screenshot(path='prove/schermate/s_desk_imp.png')
            pg.get_by_role('radio',name='Scuro').click(); pg.wait_for_timeout(400)
            pg.get_by_role('button',name='Progetti').first.click(); pg.wait_for_timeout(300)
            pg.screenshot(path='prove/schermate/s_desk_scuro.png')
        v(nome+': nessun errore di pagina', not errs)
    b.close()
print('RISULTATO',sum(ok),'/',len(ok))
