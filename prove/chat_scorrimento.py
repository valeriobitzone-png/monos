"""La chat con tanti messaggi: la pagina non scorre, scorre solo la lista; il campo di scrittura resta visibile in basso; l'ultimo messaggio si vede.
Richiede vite dev su 4175."""
import json, sys
from playwright.sync_api import sync_playwright
MONOS = [{"id": "m-a", "nome": "Aria", "tuta": "#FFC61A", "occhi": "felice", "carattere": "Calmo", "collegamento": "api", "servizio": "altro", "urlApi": "http://127.0.0.1:8650", "modello": "m"}]
EV = [{"id": f"x{i}", "tipo": "msg", "filo": "m-a|-", "ruolo": "utente" if i % 2 else "monos", "testo": f"Messaggio numero {i} " + "parole " * (i % 7 * 4), "ts": 1700000000000 + i, "disp": "x", "n": i + 1} for i in range(60)]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for (w, h) in [(1280, 720), (1440, 900)]:
        ctx = b.new_context(viewport={'width': w, 'height': h}, locale='it-IT')
        ctx.add_init_script("localStorage.setItem('mono.nucleo.eventi.v1', %s);localStorage.setItem('mono.monos.v1', %s);localStorage.setItem('mono.chiavi.v1', JSON.stringify({'m-a':'sk'}));localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({introduzione:false,suoni:false,tema:'chiaro'}))" % (json.dumps(json.dumps(EV)), json.dumps(json.dumps(MONOS))))
        pg = ctx.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
        pg.goto('http://127.0.0.1:4175/?apertura=0'); pg.wait_for_timeout(1500)
        # apre la chat di Aria e riempie la conversazione tramite l'archivio dell'app
        if w >= 1024: pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(400); pg.locator('aside').get_by_role('button', name='Aria', exact=True).first.click()
        else: pg.get_by_role('navigation', name='Sezioni').get_by_role('button', name='Chat').click(); pg.wait_for_timeout(400); pg.get_by_text('Aria', exact=True).first.click()
        pg.wait_for_timeout(800)
        campo = pg.locator('#messaggio'); campo.wait_for(timeout=5000)
        # la pagina non deve essere più alta della finestra
        alto = pg.evaluate("[document.documentElement.scrollHeight, window.innerHeight, document.querySelector('main').scrollHeight, document.querySelector('main').clientHeight]")
        r = campo.bounding_box()
        print(w, h, 'documento/finestra/main:', alto, 'campo y:', round(r['y']), '-', round(r['y'] + r['height']), 'errori', err)
        ultimo = pg.evaluate("(()=>{const l=document.querySelector('.sfuma-chat');return l?[l.scrollTop+l.clientHeight>=l.scrollHeight-4, l.scrollHeight>l.clientHeight]:null})()")
        print('lista: in fondo / scorre:', ultimo)
        ok = bool(ultimo and ultimo[0] and ultimo[1]) and alto[0] <= alto[1] + 1 and alto[2] <= alto[3] + 1 and r['y'] + r['height'] <= h
        print('ESITO', 'OK' if ok else 'FALLITO')
        ctx.close()
        if not ok: sys.exit(1)
