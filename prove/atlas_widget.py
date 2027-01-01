"""Atlas F2: widget `monos.inline-ui.v1` dentro un messaggio della chat. Richiede vite dev su 4175.
Verifica: render da blocco ```monos-ui```, grafico con testo alternativo, comando a parole che cambia la STESSA barra, annulla/ripeti,
persistenza dopo ricarica, JSON non valido → avviso (niente esecuzione), nessun errore in console, overflow a 360 px."""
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
    ok('widget disegnato dal blocco monos-ui', w.count() == 1, w.count())
    ok('etichetta «Dati d\'esempio»: i dati demo si dichiarano', 'Dati d’esempio' in w.inner_text())
    svg = w.locator('svg[role="img"]')
    ok('grafico con testo alternativo che contiene i valori', svg.count() == 1 and 'Ricerca 40' in (svg.get_attribute('aria-label') or ''), svg.get_attribute('aria-label'))
    ok('tabella per lettori di schermo', w.locator('table.sr-only tbody tr').count() == 3)
    def largh(i): return pg.evaluate(f"document.querySelectorAll('[data-widget=\"prova-richieste\"] svg rect')[{i}].getAttribute('width')")
    l0 = float(largh(0))
    pg.screenshot(path='docs/atlas/audit/schermate/widget_1_iniziale.png')
    pg.evaluate(AXE)
    ax = pg.evaluate("axe.run('[data-widget=\"prova-richieste\"]')")
    ok('axe sul widget: nessuna violazione', not ax['violations'], [(v['id'], v['impact'], len(v['nodes'])) for v in ax['violations']])
    # comando a parole
    campo = w.get_by_label('Comando per il widget')
    campo.fill('allunga la barra Ricerca di 20%'); w.get_by_role('button', name='Applica').click(); pg.wait_for_timeout(500)
    l1 = float(largh(0))
    ok('«allunga la barra Ricerca di 20%» allunga la stessa barra (+20%)', l1 > l0 * 1.19 and l1 < l0 * 1.21 and 'Ricerca: 40 → 48' in w.inner_text(), f'{l0:.1f} → {l1:.1f}')
    ok('la barra non è stata ricreata: il widget è ancora uno solo', pg.locator('[data-widget="prova-richieste"]').count() == 1)
    w.get_by_role('button', name='Annulla').click(); pg.wait_for_timeout(300)
    ok('Annulla riporta la barra com\'era', abs(float(largh(0)) - l0) < 0.01)
    w.get_by_role('button', name='Ripeti').click(); pg.wait_for_timeout(300)
    ok('Ripeti la riallunga', abs(float(largh(0)) - l1) < 0.01)
    campo.fill('fammi un caffè'); w.get_by_role('button', name='Applica').click(); pg.wait_for_timeout(300)
    ok('un comando incomprensibile non cambia nulla e lo dice', abs(float(largh(0)) - l1) < 0.01 and 'non ho capito' in w.get_by_role('status').inner_text())
    # cursore da tastiera
    cur = w.get_by_role('slider'); cur.focus(); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(200)
    ok('cursore da tastiera (ArrowRight → 35)', '35' in w.inner_text(), cur.input_value())
    # persistenza
    pg.reload(); pg.wait_for_timeout(1500)
    pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(400)
    pg.locator('aside').get_by_role('button', name='Aria', exact=True).first.click(); pg.wait_for_timeout(600)
    w2 = pg.locator('[data-widget="prova-richieste"]')
    ok('dopo la ricarica il widget è ancora lì con lo stato modificato', w2.count() >= 1 and abs(float(pg.evaluate("document.querySelectorAll('[data-widget=\"prova-richieste\"] svg rect')[0].getAttribute('width')")) - l1) < 0.01)
    # 360 px
    pg.set_viewport_size({'width': 360, 'height': 780}); pg.wait_for_timeout(500)
    ok('a 360 px nessuno scorrimento orizzontale', pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), pg.evaluate("document.documentElement.scrollWidth"))
    pg.screenshot(path='docs/atlas/audit/schermate/widget_2_mobile.png')
    pg.set_viewport_size({'width': 1280, 'height': 860}); pg.wait_for_timeout(300)
    # widget non valido
    pg.locator('#messaggio').fill('Mostrami uno cattivo'); pg.get_by_role('button', name='Invia').click(); pg.wait_for_timeout(2200)
    ok('widget non valido: avviso con la ragione, nessun iframe', pg.get_by_text('Widget non valido').count() >= 1 and pg.locator('iframe').count() == 0 and 'fuori lista' in pg.locator('main').inner_text())
    ok('nessun errore in console', not err, err[:3])
    b.close()
print(f'{sum(ris)}/{len(ris)}')
raise SystemExit(0 if all(ris) else 1)
