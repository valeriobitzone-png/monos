"""Colore unico (A2): il bagliore dei pannelli dell'Ufficio segue il secondario. In «argento» i pixel devono essere IDENTICI a prima.
Richiede vite dev su 4175. Confronto: argento vs argento (determinismo), argento vs oro (deve cambiare), e tinta oro nei pixel dei bordi."""
import io, json, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
URL = 'http://127.0.0.1:4175/ufficio/ufficio.html'
def scatta(b, sec, tema='chiaro'):
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, locale='it-IT')
    ctx.add_init_script("localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({tema:'%s',secondario:'%s',introduzione:false,suoni:false}))" % (tema, sec))
    pg = ctx.new_page(); err = []
    pg.on('pageerror', lambda e: err.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(9000)
    attr = pg.evaluate("document.documentElement.getAttribute('data-sec')")
    im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB'); ctx.close()
    return im, attr, err
def diff(a, b, soglia=8):
    d = ImageChops.difference(a, b).convert('L').point(lambda v: 255 if v > soglia else 0)
    return sum(1 for v in (d.get_flattened_data() if hasattr(d, 'get_flattened_data') else d.getdata()) if v)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    a1, s1, e1 = scatta(b, 'argento'); a2, s2, e2 = scatta(b, 'argento'); o, so, eo = scatta(b, 'oro')
    a1.save('docs/atlas/audit/schermate/ufficio_argento.png'); o.save('docs/atlas/audit/schermate/ufficio_oro.png')
    print('data-sec argento:', s1, '· oro:', so)
    d_aa, d_ao = diff(a1, a2), diff(a1, o)
    print('pixel diversi argento vs argento (rumore del render):', d_aa)
    print('pixel diversi argento vs oro:', d_ao)
    print('errori:', e1 + e2 + eo)
    # tinta: pixel «oro» (rosso molto sopra il blu) nei due scatti
    def oro(im): return sum(1 for r, g, bl in im.get_flattened_data() if r - bl > 60 and r > 150) if hasattr(im, 'get_flattened_data') else sum(1 for r, g, bl in im.getdata() if r - bl > 60 and r > 150)
    n_arg, n_oro = oro(a1), oro(o)
    print('pixel oro in argento:', n_arg, '· in oro:', n_oro)
    # l'Ufficio è animato (Monos, luci): due scatti uguali differiscono comunque di qualche migliaio di pixel, quindi «pixel identici in argento» qui non si misura:\n    # lo garantisce la costruzione (lumeSec restituisce la stessa stringa, provato in tema.test.mjs). Qui si misura che con «oro» il cambio sia molto più grande del rumore e caldo.
    ok = s1 is None and so == 'oro' and d_ao > 2 * d_aa and n_oro > 1.5 * n_arg and not (e1 + e2 + eo)
    print('ESITO:', 'OK' if ok else 'FALLITO'); sys.exit(0 if ok else 1)
