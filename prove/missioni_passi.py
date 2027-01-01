"""Piano di missione a passi nell'editor del MONOS. Richiede vite dev su 4175."""
import json
from playwright.sync_api import sync_playwright
ris = []; err = []
AXE = open('prove/atlas_resa/node_modules/axe-core/axe.min.js', encoding='utf8').read()
def ok(n, c, x=''):
    ris.append(bool(c)); print(('OK    ' if c else 'FALLITO ') + n + (' · ' + str(x) if x else ''))
MONOS = [{"id": "m-a", "nome": "Aria", "tuta": "#FFC61A", "occhi": "felice", "carattere": "Calmo", "collegamento": "api", "servizio": "altro", "urlApi": "http://127.0.0.1:8650", "modello": "modello-a", "profilo": "developer",
          "missioni": [{"id": "ms-1", "testo": "Preventivo staffa", "attiva": True}]}]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 860}, locale='it-IT')
    ctx.add_init_script("if(!sessionStorage.getItem('seme')){sessionStorage.setItem('seme','1');localStorage.clear();"
        f"localStorage.setItem('mono.monos.v1', {json.dumps(json.dumps(MONOS))});localStorage.setItem('mono.chiavi.v1', JSON.stringify({{'m-a':'sk-prova'}}));"
        "localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false}));}")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e)))
    pg.on('console', lambda m: err.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text and 'ERR_' not in m.text else None)
    pg.goto('http://127.0.0.1:4175/'); pg.wait_for_timeout(1500)
    pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(400)
    pg.locator('aside').get_by_role('button', name='Aria', exact=True).first.click(); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='Modifica', exact=False).first.click(); pg.wait_for_timeout(600)
    pg.locator('[role=tab],[role=radio]').filter(has_text='Missioni').first.click()
    pg.wait_for_timeout(400)
    ok('missione senza piano: nessun avanzamento inventato', 'passi' not in pg.locator('body').inner_text().split('Preventivo staffa')[1][:60])
    pg.get_by_text('Piano', exact=False).first.click(); pg.wait_for_timeout(200)
    campo = pg.get_by_label('Nuovo passo per Preventivo staffa')
    for t in ['Misurare', 'Chiedere i prezzi', 'Scrivere il preventivo']:
        campo.fill(t); pg.get_by_role('button', name='Aggiungi passo').click(); pg.wait_for_timeout(120)
    ok('tre passi aggiunti, «0 di 3 passi»', '0 di 3 passi' in pg.locator('body').inner_text())
    pg.get_by_role('checkbox', name='Misurare').check(); pg.wait_for_timeout(200)
    ok('spuntato uno: «1 di 3 passi»', '1 di 3 passi' in pg.locator('body').inner_text())
    sal = pg.get_by_role('button', name='Salva', exact=False)
    print('salva:', sal.count()); sal.first.click(); pg.wait_for_timeout(400)
    pg.reload(); pg.wait_for_timeout(1200)
    pg.locator('aside').get_by_role('button', name='Chat').first.click(); pg.wait_for_timeout(300)
    pg.locator('aside').get_by_role('button', name='Aria', exact=True).first.click(); pg.wait_for_timeout(400)
    pg.get_by_role('button', name='Modifica', exact=False).first.click(); pg.wait_for_timeout(500)
    pg.locator('[role=tab],[role=radio]').filter(has_text='Missioni').first.click()
    pg.wait_for_timeout(300)
    ok('dopo la ricarica il piano è ancora lì', '1 di 3 passi' in pg.locator('body').inner_text())
    pg.evaluate(AXE); ax = pg.evaluate("axe.run('details')")
    ok('axe: nessuna violazione', not ax['violations'], [(v['id'], len(v['nodes'])) for v in ax['violations']])

    ok('nessun errore in console', not err, err[:3])
    b.close()
print(f'{sum(ris)}/{len(ris)}')
raise SystemExit(0 if all(ris) else 1)
