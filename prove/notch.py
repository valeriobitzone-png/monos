"""Prova del pannello del notch senza guscio: ponte finto che registra i messaggi e simula voce e schermata. Richiede vite preview su 4174 e finto_hermes su 8642."""
import json
from playwright.sync_api import sync_playwright
SEME = json.dumps([{"id":"m-a","nome":"Prova A","tuta":"#0B55F0","occhi":"naturale","carattere":"Calmo","collegamento":"hermes"},{"id":"m-b","nome":"Prova B","tuta":"#E01A2E","occhi":"felice","carattere":"Giocoso","collegamento":"hermes"}])
IMP = json.dumps({"url":"http://127.0.0.1:8642","ricordaChiave":True,"presenza":"notch","compagno":True,"introduzione":False,"parlaRisposte":False,"suoni":False,"vibrazioni":False})
PONTE = """window.__msg=[]; window.webkit={messageHandlers:{monos:{postMessage:(m)=>{window.__msg.push(m);
 if(m.t==='schermo') setTimeout(()=>window.__monosSchermo({immagine:'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='}),50);
 if(m.t==='voce'&&m.azione==='ascolta'){ setTimeout(()=>window.__monosVoce({ascolta:true}),30); setTimeout(()=>window.__monosVoce({testo:'ciao come stai',finale:false}),150); setTimeout(()=>window.__monosVoce({testo:'ciao come stai',finale:true,ascolta:false}),300) }
}}}};"""
err=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width':440,'height':500})
    ctx.add_init_script(f"window.__monosIniziale={{monos:{SEME},presenza:'notch',compagno:true,parlaRisposte:false}}; localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); localStorage.setItem('mono.ws.impostazioni.v1', {json.dumps(IMP)}); localStorage.setItem('mono.ws.chiave.v1','prova123');" + PONTE)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e))); pg.on('console', lambda m: err.append(m.text) if m.type=='error' else None)
    pg.goto('http://127.0.0.1:4174/?overlay=notch&nw=200&nh=32&intro=0'); pg.wait_for_timeout(6000)
    pg.get_by_role('button',name='Apri il notch di Mono').click(); pg.wait_for_timeout(800)
    print('messaggio di apertura:', [m for m in pg.evaluate('window.__msg') if m['t']=='notch'])
    pg.screenshot(path='prove/schermate/notch_1_apertura.png')
    print('scritte:', pg.get_by_role('dialog').inner_text()[:200].replace('\n',' | '))
    # chat scritta
    pg.fill('#notch-testo','Ciao scritto'); pg.get_by_role('button',name='Invia').click(); pg.wait_for_timeout(2500)
    print('chat:', pg.locator('div.whitespace-pre-wrap').all_inner_texts())
    pg.screenshot(path='prove/schermate/notch_2_chat.png')
    # chat a voce
    pg.get_by_role('button',name='Parla').click(); pg.wait_for_timeout(3000)
    print('dopo voce:', pg.locator('div.whitespace-pre-wrap').all_inner_texts()[-2:])
    print('messaggi al guscio:', [m['t'] + ':' + str(m.get('azione', m.get('ferma',''))) for m in pg.evaluate('window.__msg')])
    # agenti
    pg.get_by_role('button',name='Agenti',exact=True).click(); pg.wait_for_timeout(500)
    print('agenti:', pg.get_by_role('dialog').inner_text()[:400].replace('\n',' | '))
    pg.screenshot(path='prove/schermate/notch_3_agenti.png')
    # guida
    pg.get_by_role('button',name='Guida',exact=True).click(); pg.wait_for_timeout(300)
    pg.fill('#notch-obiettivo','Salvare un file'); pg.get_by_role('button',name='Guarda lo schermo e guidami').click(); pg.wait_for_timeout(300)
    print('schermo richiesto PRIMA del consenso:', any(m['t']=='schermo' for m in pg.evaluate('window.__msg')))
    pg.get_by_role('button',name='Sì, guarda').click(); pg.wait_for_timeout(2500)
    print('schermo richiesto DOPO il consenso:', sum(m['t']=='schermo' for m in pg.evaluate('window.__msg')))
    print('guida:', pg.locator('div.whitespace-pre-wrap').all_inner_texts())
    pg.screenshot(path='prove/schermate/notch_4_guida.png')
    # chiusura
    pg.get_by_role('button',name='Chiudi il notch').click(); pg.wait_for_timeout(500)
    print('ultimo messaggio notch:', [m for m in pg.evaluate('window.__msg') if m['t']=='notch'][-1])
    print('errori:', err or 'nessuno'); b.close()
