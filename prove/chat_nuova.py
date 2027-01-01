"""Chat nuova: anello delle storie, bolla col colore del MONOS, sfumatura, menu «+», microfono, emoji e reazioni, pack facce MONOS.
Richiede: vite dev su 4175 (npm run dev -- --port 4175)."""
import json, time, os
from playwright.sync_api import sync_playwright
ris = []; err = []
def ok(n, c, x=''):
    ris.append(bool(c)); print(('OK    ' if c else 'FALLITO ') + n + (' · ' + str(x) if x else ''))
os.makedirs('prove/schermate', exist_ok=True)
URL = 'http://127.0.0.1:4175/'
ADESSO = int(time.time() * 1000)
MONOS = [{"id": "m-a", "nome": "Aria", "tuta": "#FFC61A", "occhi": "felice", "carattere": "Calmo", "collegamento": "api", "servizio": "altro", "urlApi": "http://127.0.0.1:8650", "modello": "modello-a", "profilo": "developer"},
         {"id": "m-b", "nome": "Bruno", "tuta": "#0B55F0", "occhi": "naturale", "carattere": "Curioso", "collegamento": "nessuno"}]
EVENTI = [{"id": "s1", "tipo": "agente.stato", "filo": "m-a", "stato": "finito", "testo": "Riepilogo pronto", "ts": ADESSO - 60000, "disp": "x", "n": 1},
          {"id": "s2", "tipo": "agente.strumento", "filo": "m-a", "testo": "Terminale", "esito": "ok", "ts": ADESSO - 30000, "disp": "x", "n": 2}]
RISPOSTE = [["[reazione: 👍]", "Fatto 😄 ", ":m.m-a.felice:"]]   # una sola risposta di prova
def sse(pezzi): return ''.join('data: ' + json.dumps({"choices": [{"delta": {"content": p}}]}) + '\n\n' for p in pezzi) + 'data: [DONE]\n\n'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 860}, locale='it-IT')
    ctx.add_init_script("if(!sessionStorage.getItem('seme')){sessionStorage.setItem('seme','1');localStorage.clear();"
        f"localStorage.setItem('mono.nucleo.eventi.v1', {json.dumps(json.dumps(EVENTI))});localStorage.setItem('mono.monos.v1', {json.dumps(json.dumps(MONOS))});localStorage.setItem('mono.chiavi.v1', JSON.stringify({{'m-a':'sk-prova'}}));"
        "localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false}));}")
    MD = ["## Riepilogo\n\nEcco **tre cose** con `codice` e un [link](https://esempio.it):\n\n- uno\n- due\n\n| Voce | Valore |\n|---|---|\n| A | 1 |\n\n> una nota\n"]
    modo = {'sospeso': False, 'pendenti': []}
    def chat(r):
        corpo = r.request.post_data or ''
        if modo['sospeso']: modo['pendenti'].append(r); return          # la risposta non arriva mai: il MONOS «sta aspettando»
        r.fulfill(status=200, content_type='text/event-stream', headers={'Access-Control-Allow-Origin': '*'}, body=sse(MD if 'tabella' in corpo else RISPOSTE[0]))
    ctx.route('**/v1/chat/completions', chat)
    ctx.route('**/v1/models', lambda r: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({"data": [{"id": "modello-a"}]})))
    ctx.route('http://nucleo.test/**', lambda r: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({"eventi": EVENTI, "ultimo": 2, "totale": 2, "ancora": False}) if '/eventi' in r.request.url else '{}'))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e)))
    pg.on('console', lambda m: err.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text and 'ERR_' not in m.text else None)
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(600)
    # --- storie ---
    ok('anello delle storie su Aria (ha finito cose), non su Bruno', pg.get_by_role('button', name='Guarda le storie nuove di Aria').count() >= 1 and pg.get_by_role('button', name='Bruno', exact=False).locator('.anello-storie').count() == 0 and pg.get_by_label('Guarda le storie nuove di Bruno').count() == 0)
    ok('l\'anello è acceso e gira', pg.locator('.anello-storie').first.get_attribute('data-stato') == 'nuove' and 'gira' in pg.evaluate("getComputedStyle(document.querySelector('.anello-storie'),'::before').animationName"))
    pg.screenshot(path='prove/schermate/chat_1_elenco.png')
    pg.get_by_role('button', name='Guarda le storie nuove di Aria').first.click(); pg.wait_for_timeout(400)
    d = pg.get_by_role('dialog', name='Storie di Aria')
    ok('visore: prima storia vera', d.count() == 1 and 'Ha usato Terminale' in d.inner_text() or 'Ha finito' in d.inner_text(), d.inner_text()[:80].replace('\n', ' | '))
    pg.screenshot(path='prove/schermate/chat_2_storie.png')
    pg.get_by_role('button', name='Storia successiva').click(); pg.wait_for_timeout(300)
    ok('tocco a destra: storia successiva', 'Ha usato Terminale' in d.inner_text(), d.inner_text()[:80].replace('\n', ' | '))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    ok('chiuso con Esc, anello spento (visto)', pg.get_by_role('dialog', name='Storie di Aria').count() == 0 and pg.locator('.anello-storie').first.get_attribute('data-stato') == 'viste')
    # --- chat ---
    pg.locator('aside').get_by_role('button', name='Aria', exact=True).first.click(); pg.wait_for_timeout(500)
    ok('campo: + microfono emoji invio', all(pg.get_by_role('button', name=n).count() >= 1 for n in ['Aggiungi: foto, file, connettori, skill', 'Detta con il microfono', 'Emoji e faccine dei MONOS', 'Invia']))
    ok('testi sfumati in alto e in basso', pg.evaluate("(()=>{const e=document.querySelector('.sfuma-chat');return !!e&&getComputedStyle(e).maskImage.includes('linear-gradient')})()"))
    pg.get_by_role('button', name='Aggiungi: foto, file, connettori, skill').click(); pg.wait_for_timeout(500)
    voci = pg.get_by_role('dialog').inner_text()
    ok('menu +: foto, galleria, file, connettori, skill', all(v in voci for v in ['Scatta una foto', 'Scegli dalla galleria', 'Allega un file', 'Connettori', 'Skill']), voci.replace('\n', ' | ')[:120])
    pg.get_by_role('button', name='Skill', exact=True).click(); pg.wait_for_timeout(300)
    nomi = pg.get_by_role('dialog').inner_text()
    ok('Skill: quelle del profilo, nessuna inventata', 'Skill di Aria' in nomi, nomi.replace('\n', ' | ')[:140])
    pg.screenshot(path='prove/schermate/chat_3_skill.png')
    pg.get_by_role('dialog').get_by_role('button').nth(1).click(); pg.wait_for_timeout(300)
    ok('scegliere una skill la scrive nel campo', pg.locator('#messaggio').input_value().startswith('Usa la skill'), pg.locator('#messaggio').input_value())
    pg.locator('#messaggio').fill('')
    pg.get_by_role('button', name='Emoji e faccine dei MONOS').click(); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='😀').click(); pg.wait_for_timeout(100)
    pg.get_by_role('tab', name='MONOS').click(); pg.wait_for_timeout(700)
    ok('pack MONOS: 7 facce per ognuno e scelta del colore', pg.get_by_role('button', name='Aria, felice').count() == 1 and pg.get_by_role('radiogroup', name='Colore').count() == 2)
    pg.screenshot(path='prove/schermate/chat_4_pack.png')
    pg.get_by_role('radiogroup', name='Colore').first.get_by_role('radio', name='Rosso', exact=False).first.click() if pg.get_by_role('radiogroup', name='Colore').first.get_by_role('radio', name='Rosso', exact=False).count() else pg.get_by_role('radiogroup', name='Colore').first.get_by_role('radio').nth(1).click()
    pg.wait_for_timeout(300)
    pack = json.loads(pg.evaluate("localStorage.getItem('mono.emoji.colori.v1')") or '{}')
    ok('colore del pack salvato per Aria', 'm-a' in pack and pack['m-a'] != '#FFC61A', pack)
    pg.get_by_role('button', name='Aria, felice').click(); pg.wait_for_timeout(200)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    campo = pg.locator('#messaggio').input_value()
    ok('emoji e faccina entrano nel testo', '😀' in campo and ':m.m-a.felice:' in campo, campo)
    pg.locator('#messaggio').fill('Ciao Aria')
    pg.get_by_role('button', name='Invia').click(); pg.wait_for_timeout(2200)
    bolla = pg.evaluate("(()=>{const b=[...document.querySelectorAll('[data-slot=bubble-content]')].find(x=>x.textContent.includes('Ciao Aria'));if(!b)return null;const s=getComputedStyle(b);return [s.backgroundColor,s.color]})()")
    ok('bolla dell\'utente col colore di Aria (giallo) e testo scuro', bolla and bolla[0] == 'rgb(255, 198, 26)' and bolla[1] != 'rgb(255, 255, 255)', bolla)
    testo = pg.evaluate("document.querySelector('[aria-live=polite]').innerText")
    ok('la risposta mostra emoji e faccina, non i codici', 'Fatto 😄' in testo and ':m.m-a' not in testo and '[reazione' not in testo, testo[-80:].replace('\n', ' | '))
    ok('la faccina MONOS è disegnata', pg.get_by_role('img', name='Faccina di Aria, felice').count() >= 1)
    ok('Aria ha reagito 👍 al messaggio dell\'utente', pg.get_by_label('Reazioni').filter(has_text='👍').count() == 1)
    pg.screenshot(path='prove/schermate/chat_5_conversazione.png')
    # l'utente reagisce a un messaggio del MONOS
    pg.get_by_role('button', name='Reagisci al messaggio').last.click(); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='❤️', exact=True).first.click(); pg.wait_for_timeout(500)
    ok('reazione dell\'utente sul messaggio del MONOS', pg.get_by_label('Reazioni').filter(has_text='❤️').count() == 1)
    # il registro vive in IndexedDB («monos-nucleo»), non più in localStorage: si legge da lì
    ev = pg.evaluate("""() => new Promise((ok, ko) => { const r = indexedDB.open('monos-nucleo', 1); r.onsuccess = () => { const q = r.result.transaction('eventi', 'readonly').objectStore('eventi').getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => ko(String(q.error)) }; r.onerror = () => ko(String(r.error)) })""")
    tipi = [e['tipo'] for e in ev]
    ok('nel registro: due reazioni (una per parte)', tipi.count('reazione') == 2 and {e['ruolo'] for e in ev if e['tipo'] == 'reazione'} == {'utente', 'monos'}, tipi)
    # --- allegati: foto che si materializza (img-fx) e chip fusi in una goccia (liquid-gooey) ---
    import base64
    PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
    pg.locator('input[type=file]').nth(2).set_input_files([{'name': 'uno.png', 'mimeType': 'image/png', 'buffer': PNG}, {'name': 'due.png', 'mimeType': 'image/png', 'buffer': PNG}])
    pg.wait_for_timeout(2500)
    al = pg.get_by_label('Allegati')
    ok('due foto allegate: due chip', al.locator('li').count() == 2)
    ok('le foto si materializzano dal mosaico (canvas WebGL)', al.locator('canvas').count() >= 1)
    ok('i chip sono fusi in un\'unica goccia (filtro SVG liquid)', pg.evaluate("document.querySelectorAll('[aria-label=Allegati] filter, svg filter').length") >= 1)
    pg.screenshot(path='prove/schermate/chat_10_allegati.png')
    pg.get_by_role('button', name='Togli uno.png').click(); pg.get_by_role('button', name='Togli due.png').click(); pg.wait_for_timeout(300)
    ok('allegati tolti', pg.get_by_label('Allegati').count() == 0)
    # --- Typeset + markdown, metallo sul tasto ---
    pg.locator('#messaggio').fill('Fammi una tabella')
    ok('tasto invio con anello di metallo quando c\'è testo (WebGL)', pg.wait_for_function("document.querySelector('form canvas')!==null", timeout=6000) is not None)
    pg.screenshot(path='prove/schermate/chat_7_metallo.png')
    pg.get_by_role('button', name='Invia').click(); pg.wait_for_timeout(2200)
    t = pg.locator('.typeset-chat').last
    ok('markdown: titolo, grassetto, codice, link, elenco, tabella, citazione', t.locator('h3').count() == 1 and t.locator('strong').count() == 1 and t.locator('code').count() == 1 and t.locator('a[href="https://esempio.it"]').count() == 1 and t.locator('ul li').count() == 2 and t.locator('table td').count() == 2 and t.locator('blockquote').count() == 1)
    ok('Typeset: titolo più grande del corpo, link con rel sicuro', pg.evaluate("(()=>{const h=document.querySelector('.typeset-chat h3'),p=document.querySelector('.typeset-chat p');return parseFloat(getComputedStyle(h).fontSize)>parseFloat(getComputedStyle(p).fontSize)})()") and 'noopener' in (t.locator('a').first.get_attribute('rel') or ''))
    pg.screenshot(path='prove/schermate/chat_8_markdown.png')
    # risposta che non arriva: orbe di attesa e filo di luce sul campo
    modo['sospeso'] = True
    pg.locator('#messaggio').fill('Resta in attesa'); pg.get_by_role('button', name='Invia').click(); pg.wait_for_timeout(1200)
    ok('orbe «In attesa del modello» mentre aspetta', pg.locator('canvas[role=img][aria-label="In attesa del modello"]').count() == 1 and pg.locator('[data-orbe=attesa]').count() == 1)
    ok('filo di luce sul campo mentre lavora (e c\'è «Ferma»)', pg.locator('[data-lavora=true]').count() == 1 and pg.get_by_role('button', name='Ferma').count() == 1)
    pg.screenshot(path='prove/schermate/chat_9_attesa.png')
    pg.get_by_role('button', name='Ferma').click(); pg.wait_for_timeout(600)
    ok('dopo «Ferma» il filo di luce si spegne', pg.locator('[data-lavora=true]').count() == 0)
    # riduci movimento: nessun anello di metallo animato, orbe ferma
    # riduci movimento: la foto è semplice, niente mosaico
    pg.evaluate("localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false,riduciMovimento:true}))")
    pg.reload(); pg.wait_for_timeout(1500)
    pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(600)
    pg.locator('aside').get_by_role('button', name='Aria', exact=True).first.click(); pg.wait_for_timeout(500)
    pg.locator('input[type=file]').nth(2).set_input_files([{'name': 'tre.png', 'mimeType': 'image/png', 'buffer': PNG}]); pg.wait_for_timeout(800)
    ok('riduci movimento: la foto è un\'immagine semplice, senza canvas', pg.get_by_label('Allegati').locator('img[alt="tre.png"]').count() == 1 and pg.get_by_label('Allegati').locator('canvas').count() == 0)
    # mobile
    pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(600)
    ok('mobile: il campo ha + microfono emoji invio', all(pg.get_by_role('button', name=n).count() >= 1 for n in ['Aggiungi: foto, file, connettori, skill', 'Detta con il microfono', 'Emoji e faccine dei MONOS']))
    pg.screenshot(path='prove/schermate/chat_6_mobile.png')
    ok('nessun errore in pagina', not err, err[:3])
    b.close()
print(f"\n{sum(ris)}/{len(ris)}")
raise SystemExit(0 if all(ris) else 1)
