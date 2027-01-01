"""Widget → pannello 3D dell'Ufficio: dalla chat si modifica il widget, si preme «Porta nell'Ufficio» e il pannello WIDGET mostra la STESSA scena (stato modificato). Richiede vite dev su 4175."""
import json, time, os
from playwright.sync_api import sync_playwright
ris = []; err = []
AXE = open('prove/atlas_resa/node_modules/axe-core/axe.min.js', encoding='utf8').read()
def ok(n, c, x=''):
    ris.append(bool(c)); print(('OK    ' if c else 'FALLITO ') + n + (' · ' + str(x) if x else ''))
os.makedirs('docs/atlas/audit/schermate', exist_ok=True)
URL = 'http://127.0.0.1:4175/'
ADESSO = int(time.time() * 1000)
MONOS = [{"id": "m-a", "nome": "Aria", "tuta": "#FFC61A", "occhi": "felice", "carattere": "Calmo", "collegamento": "api", "servizio": "altro", "urlApi": "http://127.0.0.1:8650", "modello": "modello-a", "profilo": "developer"}]
W = {"schema": "monos.inline-ui.v1", "id": "prova-richieste", "titolo": "Richieste per ruolo", "fonte": "demo",
     "radice": {"componente": "Carta", "id": "carta", "props": {"titolo": "Richieste della settimana"}, "figli": [
         {"componente": "GraficoBarre", "id": "barre", "props": {"unita": "richieste", "dati": [{"etichetta": "Ricerca", "valore": 40}, {"etichetta": "Scrittura", "valore": 25}, {"etichetta": "Codice", "valore": 15}]}},
         {"componente": "Cursore", "id": "soglia", "props": {"etichetta": "Soglia", "valore": 30, "min": 0, "max": 100, "passo": 5}}]}}
TESTO_OK = "Ecco il grafico:\n\n```monos-ui\n" + json.dumps(W) + "\n```\n"
TESTO_MALE = "Prova:\n\n```monos-ui\n" + json.dumps({**W, "id": "prova-cattiva", "radice": {"componente": "Iframe", "props": {"src": "https://x.it"}}}) + "\n```\n"
ordine = {'n': 0}
def sse(t): return ''.join('data: ' + json.dumps({"choices": [{"delta": {"content": p}}]}) + '\n\n' for p in [t]) + 'data: [DONE]\n\n'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 860}, locale='it-IT')
    ctx.add_init_script("if(!sessionStorage.getItem('seme')){sessionStorage.setItem('seme','1');localStorage.clear();"
        f"localStorage.setItem('mono.monos.v1', {json.dumps(json.dumps(MONOS))});localStorage.setItem('mono.chiavi.v1', JSON.stringify({{'m-a':'sk-prova'}}));"
        "localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false}));}")
    def chat(r):
        corpo = r.request.post_data or ''
        r.fulfill(status=200, content_type='text/event-stream', headers={'Access-Control-Allow-Origin': '*'}, body=sse(TESTO_MALE if 'cattivo' in corpo else TESTO_OK))
    ctx.route('**/v1/chat/completions', chat)
    ctx.route('**/v1/models', lambda r: r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'}, body=json.dumps({"data": [{"id": "modello-a"}]})))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e)))
    pg.on('console', lambda m: err.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text and 'ERR_' not in m.text else None)
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(500)
    pg.locator('aside').get_by_role('button', name='Aria', exact=True).first.click(); pg.wait_for_timeout(500)
    pg.locator('#messaggio').fill('Fammi un grafico'); pg.get_by_role('button', name='Invia').click(); pg.wait_for_timeout(2200)
    w = pg.locator('[data-widget="prova-richieste"]')
    w.get_by_label('Comando per il widget').fill('allunga la barra Ricerca di 20%'); w.get_by_role('button', name='Applica').click(); pg.wait_for_timeout(400)
    w.get_by_role('button', name='Porta nell’Ufficio').click(); pg.wait_for_timeout(300)
    pin = pg.evaluate("JSON.parse(localStorage.getItem('mono.atlas.pin.v1'))")
    ok('scena salvata con lo stato modificato (Ricerca 48)', pin and any(r['k'] == 'barre' and r['dati'][0]['valore'] == 48 for r in pin['righe']), pin and pin['rev'])
    ok('dichiara i dati d\'esempio', pin and pin['demo'] is True)
    u = ctx.new_page(); u.add_init_script("localStorage.setItem('mono.atlas.pin.v1', %s)" % json.dumps(json.dumps(pin))); u.on('pageerror', lambda e: err.append(str(e)))
    u.goto(URL + 'ufficio/ufficio.html'); u.wait_for_timeout(9000)
    ok('l\'Ufficio applica lo stesso widget', u.evaluate('window.__widgetApplicato') == 'prova-richieste', u.evaluate('window.__widgetApplicato'))
    u.evaluate("window.cam('widget')"); u.wait_for_timeout(1500); u.screenshot(path='docs/atlas/audit/schermate/ufficio_widget.png')
    u.close(); u2 = ctx.new_page(); u2.add_init_script("localStorage.setItem('mono.atlas.pin.v1', '{\"v\":2}')"); u2.on('pageerror', lambda e: err.append(str(e))); u2.goto(URL + 'ufficio/ufficio.html'); u = u2; u.wait_for_timeout(1); u.wait_for_timeout(9000)
    ok('dato con forma sbagliata → pannello vuoto, nessun errore', u.evaluate('window.__widgetApplicato') in (None, False) and not err, err[:2])
    print(sum(ris), '/', len(ris)); import sys; sys.exit(0 if all(ris) else 1)
