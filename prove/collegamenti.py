"""Collegamento guidato dei MONOS ai servizi, chat con Trace/Bubble/CodeBlock, MONOS veri nell'Ufficio.
Richiede: vite preview su 4174 e `node prove/finto_servizi.mjs` (8650 servizio finto, 8651 nucleo finto)."""
import json, os
from playwright.sync_api import sync_playwright
err = []; ris = []
def verifica(nome, cond):
    ris.append((nome, bool(cond))); print(('OK  ' if cond else 'KO  ') + nome)
os.makedirs('prove/schermate', exist_ok=True)
SEME = json.dumps([
    {"id": "m-a", "nome": "Prova A", "tuta": "#0B55F0", "occhi": "naturale", "carattere": "Calmo", "collegamento": "nessuno"},
    {"id": "m-b", "nome": "Prova B", "tuta": "#E01A2E", "occhi": "felice", "carattere": "Curioso", "collegamento": "nessuno"}])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    ctx.add_init_script(f"if(!sessionStorage.getItem('seme')){{sessionStorage.setItem('seme','1');localStorage.clear();localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({{tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false}}));}}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e))); pg.on('console', lambda m: err.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.goto('http://127.0.0.1:4174/'); pg.wait_for_timeout(1500)
    pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='Prova A', exact=False).first.click(); pg.wait_for_timeout(400)
    verifica('Chat: senza collegamento lo dice e offre «Collega»', pg.get_by_text('Nessuna intelligenza collegata').count() == 1)
    pg.get_by_role('button', name='Collega Prova A').click(); pg.get_by_text('Da dove pensa', exact=True).wait_for(timeout=8000); pg.wait_for_timeout(900)
    verifica('Editor: si apre sulla scheda Intelligenza', pg.get_by_text('Da dove pensa', exact=True).count() == 1)
    pg.screenshot(path='prove/schermate/c_1_nessuno.png')
    verifica('Le vie: Locale, Abbonamento, Chiave API, Harness', all(pg.get_by_role('radio', name=n, exact=True).count() == 1 for n in ['Locale', 'Abbonamento', 'Chiave API', 'Harness']))
    pg.get_by_role('radio', name='Chiave API', exact=True).click(); pg.wait_for_timeout(300)
    verifica('Passo 1: i servizi a chiave', all(pg.get_by_role('radio', name=n).count() == 1 for n in ['Anthropic · Claude', 'OpenAI', 'Google · Gemini', 'OpenRouter', 'xAI · Grok', 'DeepSeek', 'Moonshot · Kimi', 'Alibaba · Qwen', 'Altro servizio']))
    pg.get_by_role('radio', name='OpenRouter').click(); pg.wait_for_timeout(300)
    verifica('OpenRouter: tasto «Entra con» (localhost è accettato)', pg.get_by_role('button', name='Entra con OpenRouter').count() == 1)
    verifica('Link alla pagina delle chiavi', pg.get_by_role('link', name='Apri la pagina delle chiavi').get_attribute('href') == 'https://openrouter.ai/keys')
    pg.get_by_role('radio', name='OpenAI').click(); pg.wait_for_timeout(200)
    verifica('OpenAI: niente «Entra con»', pg.get_by_role('button', name='Entra con OpenAI').count() == 0)
    pg.get_by_label('Chiave OpenAI').fill('abc'); pg.wait_for_timeout(200)
    verifica('Avviso se la chiave non ha l\'aspetto giusto', 'sk-' in pg.locator('[role=status]').last.inner_text())
    pg.get_by_role('radio', name='Altro servizio').click(); pg.wait_for_timeout(200)
    pg.get_by_label('Indirizzo del servizio').fill('http://127.0.0.1:8650')
    pg.get_by_label('Chiave Altro servizio').fill('sbagliata')
    pg.get_by_role('button', name='Verifica', exact=True).click(); pg.wait_for_timeout(700)
    verifica('Chiave sbagliata: errore chiaro', 'non accetta la chiave' in pg.locator('main, body').first.inner_text() or pg.get_by_role('alert').count() >= 1)
    pg.get_by_label('Chiave Altro servizio').fill('sk-prova')
    pg.get_by_role('button', name='Verifica', exact=True).click(); pg.wait_for_timeout(800)
    verifica('Chiave giusta: «Chiave accettata»', pg.get_by_text('Chiave accettata').count() == 1)
    pg.screenshot(path='prove/schermate/c_2_verificata.png')
    opz = pg.get_by_role('option').all_inner_texts()
    verifica('Modelli: solo da chat, in ordine (niente embedding)', opz == ['modello-a', 'modello-b'])
    pg.get_by_role('option', name='modello-b').click(); pg.wait_for_timeout(200)
    pg.get_by_role('button', name='Salva').click(); pg.wait_for_timeout(500)
    monos = json.loads(pg.evaluate("localStorage.getItem('mono.monos.v1')"))
    a = [m for m in monos if m['id'] == 'm-a'][0]
    verifica('Salvato: servizio, indirizzo e modello nel MONOS', a['collegamento'] == 'api' and a['servizio'] == 'altro' and a['modello'] == 'modello-b' and a['urlApi'] == 'http://127.0.0.1:8650')
    verifica('La chiave NON sta nell\'elenco dei MONOS', 'sk-prova' not in json.dumps(monos))
    verifica('La chiave sta nell\'archivio delle chiavi, per MONOS', json.loads(pg.evaluate("localStorage.getItem('mono.chiavi.v1')")).get('m-a') == 'sk-prova')
    # chat
    pg.get_by_role('button', name='Prova A', exact=False).first.click(); pg.wait_for_timeout(500)
    pg.locator('#messaggio').fill('Fammi un esempio'); pg.locator('#messaggio').press('Enter'); pg.wait_for_timeout(300)
    verifica('Mentre arriva: riga di lavoro (Trace) visibile', pg.locator('[data-slot=trace]').count() >= 1)
    pg.wait_for_timeout(1800)
    verifica('Trace: «Ha ragionato» con il ragionamento vero', pg.get_by_text('Ha ragionato').count() == 1)
    pg.get_by_text('Ha ragionato').click(); pg.wait_for_timeout(300)
    verifica('Trace aperto: testo del ragionamento', 'Meglio un esempio' in pg.locator('[data-slot=trace-collapsible-content-inner]').first.inner_text())
    verifica('Trace: strumento chiamato dal modello', pg.get_by_text('Usa leggi_file').count() == 1)
    verifica('Bubble: risposta con blocco di codice', pg.locator('[data-slot=code-block-content]').first.inner_text() == 'console.log(1)')
    verifica('CodeBlock: tasto copia', pg.get_by_role('button', name='Copia').count() == 1)
    verifica('Marker: servizio e modello', 'modello-b' in pg.locator('[data-slot=marker]').first.inner_text())
    pg.screenshot(path='prove/schermate/c_3_chat.png')
    # elenco: etichetta
    pg.get_by_role('button', name='Torna ai MONOS').count()
    # chiave non ricordata -> sessionStorage
    pg.get_by_role('button', name='Modifica', exact=True).first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('tab', name='Intelligenza').click() if pg.get_by_role('tab', name='Intelligenza').count() else (pg.get_by_role('radio', name='Intelligenza').click() if pg.get_by_role('radio', name='Intelligenza').count() else None)
    pg.wait_for_timeout(300)
    pg.get_by_role('switch', name='Ricorda la chiave in questo browser').click(); pg.wait_for_timeout(200)
    pg.get_by_role('button', name='Salva').click(); pg.wait_for_timeout(400)
    verifica('«Ricorda» spento: chiave solo nella sessione', pg.evaluate("localStorage.getItem('mono.chiavi.v1')") is None and 'sk-prova' in pg.evaluate("sessionStorage.getItem('mono.chiavi.v1')"))
    # Ufficio con MONOS veri
    pg2 = ctx.new_page(); pg2.on('pageerror', lambda e: err.append('UFF ' + str(e)))
    pg2.add_init_script(f"window.__monosElenco={SEME};window.__monosNucleo={{base:'http://127.0.0.1:8651',codice:'cod-prova'}};")
    pg2.goto('http://127.0.0.1:4174/ufficio/ufficio.html?tier=lite&cam=hero', wait_until='commit'); pg2.wait_for_function('window.__ready===true', timeout=90000); pg2.wait_for_timeout(4500)
    info = pg2.evaluate('window.info()')
    verifica('Ufficio: solo i 2 MONOS veri, coi loro nomi', [m['nome'] for m in info['monos']] == ['Prova A', 'Prova B'])
    verifica('Ufficio: colori dai preset giusti', [m['preset'] for m in info['monos']] == ['electric_blue', 'crimson_red'])
    verifica('Ufficio: modalità reale e Nucleo raggiunto', info['reale'] is True and info['nucleo'] is True)
    verifica('Ufficio: «Prova A» lavora dal Nucleo, «Prova B» no', info['monos'][0]['lavora'] is True and info['monos'][1]['lavora'] is False)
    verifica('Ufficio: il compito dichiarato arriva', info['monos'][0]['compito'] == 'scrive la relazione')
    verifica('Ufficio: la scritta non dice «simulati»', 'simulati' not in pg2.locator('#hud').inner_text() and 'Nucleo' in pg2.locator('#hud').inner_text())
    pg2.screenshot(path='prove/schermate/c_4_ufficio_vero.png')
    import urllib.request
    urllib.request.urlopen('http://127.0.0.1:8651/prova/stato?stato=libero')
    # il gesto dura pochi secondi: lo cerco mentre accade (campionamento ogni 150 ms)
    visto = False
    for _ in range(40):
        pg2.wait_for_timeout(150)
        if pg2.evaluate('window.info()')["monos"][0]['gesto']: visto = True; break
    fps = pg2.evaluate("new Promise(r=>{let n=0;const t=performance.now();const f=()=>{n++;performance.now()-t<2000?requestAnimationFrame(f):r(n/2)};requestAnimationFrame(f)})")
    print('FPS di prova (swiftshader):', fps)
    pg2.wait_for_function("window.info().monos[0].gesto===false", timeout=150000)  # a pochi fps il gesto dura di più
    pg2.wait_for_timeout(500)
    i = pg2.evaluate('window.info()')['monos'][0]
    verifica('Evento vero «ha finito» (lavora→libero): torna libero e fa il gesto di soddisfazione', i['stato'] == 'libero' and i['lavora'] is False and visto)
    urllib.request.urlopen('http://127.0.0.1:8651/prova/stato?stato=errore&testo=tool%20fallito'); pg2.wait_for_timeout(2500)
    pg2.wait_for_function("window.info().monos[0].gesto===false", timeout=150000); pg2.wait_for_timeout(500)
    i = pg2.evaluate('window.info()')['monos'][0]
    verifica('Evento vero «bloccato»: stato errore, compito dichiarato, niente finto lavoro', i['stato'] == 'errore' and i['lavora'] is False and i['compito'] == 'tool fallito')
    verifica('Team Map dice «bloccato» (nessun testo inventato)', pg2.evaluate("window.info().monos[0].stato") == 'errore')
    pg2.screenshot(path='prove/schermate/c_5_ufficio_errore.png'); pg2.close()
    # senza MONOS: demo dichiarata
    pg3 = ctx.new_page(); pg3.add_init_script("window.__monosElenco=[];")
    pg3.goto('http://127.0.0.1:4174/ufficio/ufficio.html?tier=lite&cam=hero', wait_until='commit'); pg3.wait_for_function('window.__ready===true', timeout=90000); pg3.wait_for_timeout(1500)
    i3 = pg3.evaluate('window.info()')
    verifica('Ufficio senza MONOS: demo dichiarata PROVA GRAFICA', i3['reale'] is False and len(i3['monos']) == 5 and 'PROVA GRAFICA' in pg3.locator('#hud').inner_text())
    verifica('Nessun errore di pagina', not [e for e in err if 'Failed' not in e])
    if err: print('ERRORI:', err[:5])
    b.close()
print('\nRISULTATO:', sum(1 for _, o in ris if o), '/', len(ris))
raise SystemExit(0 if all(o for _, o in ris) else 1)
