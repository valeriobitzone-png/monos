# Atlas: prova di resa REALE di ogni componente (Chrome vero, WebGL software). Misura: errori, schermata, overflow a 320 px, movimento ridotto, axe.
# Uso: python3 prove/atlas_resa.py [id ...]   (serve la pagina di prova su 127.0.0.1:4181: cd prove/atlas_resa && npx vite build && npx vite preview)
from playwright.sync_api import sync_playwright
import json, sys, io, os, hashlib, datetime
from PIL import Image, ImageChops

RADICE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
USCITA = os.path.join(RADICE, 'docs/atlas/audit')
AXE = open(os.path.join(RADICE, 'prove/atlas_resa/node_modules/axe-core/axe.min.js'), encoding='utf8').read()
IDS = ['border-beam','thinking-orbs','bot-avatars','liquid-gooey','voice-glow','metal-fx','img-fx','uplot','roughjs','tanstack-table','konva','react-konva','tabler-icons-react','react-konva-nudo','recharts','xyflow-react','motion']
sel = sys.argv[1:] or IDS
REGOLE_PAGINA = ['region','landmark-one-main','page-has-heading-one','document-title','html-has-lang','html-lang-valid','bypass','landmark-unique']

def colori(png):
    im = Image.open(io.BytesIO(png)).convert('RGB'); px = im.resize((64, 64)).getdata()
    uniche = len(set(px)); sfondo = px[0]; diverso = sum(1 for p in px if p != sfondo) / len(px)
    return uniche, round(diverso, 4)

def diff(a, b):
    ia = Image.open(io.BytesIO(a)).convert('RGB'); ib = Image.open(io.BytesIO(b)).convert('RGB')
    if ia.size != ib.size: return 1.0
    d = ImageChops.difference(ia, ib).convert('L'); h = d.histogram()
    return round(sum(h[8:]) / (ia.size[0] * ia.size[1]), 5)

esiti = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for id_ in sel:
        r = {'id': id_, 'ambiente': 'Chrome vero in contenitore Linux, WebGL software (swiftshader): non misura le prestazioni su GPU', 'eseguitoIl': datetime.datetime.utcnow().isoformat() + 'Z'}
        errori = []
        def apri(larghezza, ridotto):
            ctx = b.new_context(viewport={'width': larghezza, 'height': 700}, reduced_motion='reduce' if ridotto else 'no-preference')
            pg = ctx.new_page()
            pg.on('pageerror', lambda e: errori.append('PAGEERR ' + str(e)[:200]))
            pg.on('console', lambda m: errori.append('CONSOLE ' + m.text[:200]) if m.type == 'error' else None)
            pg.goto(f'http://127.0.0.1:4181/#{id_}'); pg.reload()
            pg.wait_for_function('window.__pronto === true', timeout=30000); pg.wait_for_timeout(500)
            return ctx, pg
        # desktop, movimento normale
        ctx, pg = apri(1280, False)
        el = pg.locator('#demo')
        f1 = el.screenshot(); pg.wait_for_timeout(450); f2 = el.screenshot()
        open(os.path.join(USCITA, 'schermate', id_ + '.png'), 'wb').write(f1)
        r['colori'], r['areaNonSfondo'] = colori(f1)
        r['animazioniCss'] = pg.evaluate("document.getAnimations().filter(a=>a.playState==='running').length")
        r['cambioFotogrammi'] = diff(f1, f2)
        pg.add_script_tag(content=AXE)
        ax = pg.evaluate("axe.run('#demo',{rules:{" + ','.join(f"'{x}':{{enabled:false}}" for x in REGOLE_PAGINA) + "}})")
        r['axe'] = [{'regola': v['id'], 'impatto': v['impact'], 'nodi': len(v['nodes']), 'aiuto': v['help']} for v in ax['violations']]
        r['axePassate'] = len(ax['passes'])
        r['focusabili'] = pg.evaluate("document.querySelectorAll('#demo a[href],#demo button,#demo input,#demo [tabindex]:not([tabindex=\"-1\"])').length")
        ctx.close()
        # movimento ridotto
        ctx, pg = apri(1280, True)
        el = pg.locator('#demo'); g1 = el.screenshot(); pg.wait_for_timeout(450); g2 = el.screenshot()
        r['ridotto'] = {'animazioniCss': pg.evaluate("document.getAnimations().filter(a=>a.playState==='running').length"), 'cambioFotogrammi': diff(g1, g2)}
        ctx.close()
        # 320 px
        ctx, pg = apri(320, False)
        r['overflow320'] = pg.evaluate("document.documentElement.scrollWidth > window.innerWidth + 1")
        r['larghezzaContenuto320'] = pg.evaluate("document.documentElement.scrollWidth")
        ctx.close()
        r['erroriConsole'] = sorted(set(errori))
        esiti[id_] = r
        os.makedirs(os.path.join(USCITA, 'resa'), exist_ok=True)
        json.dump(r, open(os.path.join(USCITA, 'resa', id_ + '.json'), 'w'), indent=1, ensure_ascii=False)
        print(f"{id_:22} errori={len(r['erroriConsole'])} colori={r['colori']} area={r['areaNonSfondo']} 320overflow={r['overflow320']} axe={[v['regola']+':'+str(v['impatto']) for v in r['axe']]} anim={r['animazioniCss']}/{r['cambioFotogrammi']} ridotto={r['ridotto']['animazioniCss']}/{r['ridotto']['cambioFotogrammi']}")
    b.close()
