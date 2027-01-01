"""Lavagna del piano di missione nell'Ufficio (dati veri: missioni attive con passi; vuota = lo dichiara). Richiede vite dev su 4175."""
import io, json, math, sys
from playwright.sync_api import sync_playwright
from PIL import Image
URL = 'http://127.0.0.1:4175/ufficio/ufficio.html'
MONOS = [{'id': 'm-ada', 'nome': 'Ada', 'tuta': '#E6E3EE', 'occhi': 'naturale', 'carattere': 'Curioso', 'collegamento': 'nessuno', 'missioni': [
    {'id': 'ms1', 'testo': 'Rifare il tavolo', 'attiva': True, 'passi': [{'id': 'p1', 'testo': 'Misurare il piano', 'fatto': True}, {'id': 'p2', 'testo': 'Disegnare le gambe', 'fatto': False}, {'id': 'p3', 'testo': 'Ordinare il legno', 'fatto': False}]},
    {'id': 'ms2', 'testo': 'Solo testo', 'attiva': True}]}]
def apri(b, monos):
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, locale='it-IT')
    ctx.add_init_script("localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({introduzione:false,suoni:false}));localStorage.setItem('mono.monos.v1', %s)" % json.dumps(json.dumps(monos)))
    pg = ctx.new_page(); err = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(9000)
    return ctx, pg, err
def guarda(pg, nome):
    pg.evaluate("window.cam('piano')")
    pg.wait_for_timeout(1500)
    pg.screenshot(path='docs/atlas/audit/schermate/%s.png' % nome)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx, pg, e1 = apri(b, MONOS)
    n_vero = pg.evaluate('window.__pianoApplicato'); guarda(pg, 'ufficio_piano_vero'); ctx.close()
    ctx, pg, e2 = apri(b, [{**MONOS[0], 'missioni': [{'id': 'x', 'testo': 'senza passi', 'attiva': True}]}])
    n_vuoto = pg.evaluate('window.__pianoApplicato'); guarda(pg, 'ufficio_piano_vuoto'); ctx.close()
    print('righe con dati veri:', n_vero, '· righe senza passi:', n_vuoto, '· errori:', e1 + e2)
    ok = n_vero == 1 and n_vuoto == 0 and not (e1 + e2)
    print('ESITO:', 'OK' if ok else 'FALLITO'); sys.exit(0 if ok else 1)
