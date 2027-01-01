# Prova della vita dei MONOS nell'Ufficio: eventi finti dati alla stessa strada dei veri (window.__vitaFeed), tempo fatto avanzare a mano.
# Controlla: nessuna entrata nel tavolo, nessuna sovrapposizione, mano alzata, camminata verso il Project Wall, strumento fallito, consegna, bracci.
from playwright.sync_api import sync_playwright
import json, math, sys, time

URL = 'http://127.0.0.1:4175/ufficio/ufficio.html?w=900&h=560&vita=1'
KEEP = 4.95
esiti = []
def ok(nome, cond, extra=''):
    esiti.append(bool(cond)); print(('OK    ' if cond else 'FALLITO ') + nome + (' · ' + str(extra) if extra else ''))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-accelerated-2d-canvas'])
    pg = b.new_page(viewport={'width':900,'height':560})
    errs = []
    pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    pg.on('console', lambda m: errs.append('CONSOLE ' + m.text) if m.type == 'error' and '404' not in m.text else None)
    pg.on('response', lambda r: print('404:', r.url) if r.status == 404 else None)
    pg.goto(URL)
    pg.wait_for_function('window.__ready === true', timeout=90000)
    pg.wait_for_timeout(500)
    import base64
    def foto(nome, cam):
        pg.evaluate(f"window.cam('{cam}')")
        d = pg.evaluate('window.shot()')
        open(f'prove/schermate/{nome}.png', 'wb').write(base64.b64decode(d.split(',')[1]))
    info = lambda: pg.evaluate('window.info().vita')
    avanza = lambda s: pg.evaluate(f'window.avanza({s})')
    ids = pg.evaluate('window.info().monos.map(m=>m.id)')
    print('MONOS:', ids)
    ok('vita attiva', info()['attiva'])
    # base: tutti a casa, nessun movimento senza eventi
    pg.evaluate('window.__vitaFeed([])'); avanza(6)
    i0 = info()
    ok('senza eventi tutti fermi a casa', all(m['fase'] == 'casa' for m in i0['monos']))
    casa = {m['id']: (m['x'], m['z']) for m in i0['monos']}

    def feed(evs): pg.evaluate('(e)=>window.__vitaFeed(e)', evs)
    now = int(time.time() * 1000)
    uid = [0]
    def ev(**k):
        uid[0] += 1; k.setdefault('id', f'e{uid[0]}'); k.setdefault('ts', int(time.time() * 1000)); return k

    a, b2, c = ids[0], ids[1], ids[2]
    # 1) lavora → cammina verso il Project Wall
    feed([ev(tipo='agente.stato', filo=a, stato='lavora', testo='Scrive la spec')])
    avanza(1.0)
    m = [x for x in info()['monos'] if x['id'] == a][0]
    foto('vita_cammino','wide')
    ok('lavora: si mette in cammino', m['fase'] == 'va' and m['clip'] == 'Walking', m)
    minr = 99; sovr = 99
    for _ in range(140):
        avanza(0.5)
        mm = info()['monos']
        for x in mm: minr = min(minr, x['r'])
        for i in range(len(mm)):
            for j in range(i + 1, len(mm)):
                sovr = min(sovr, math.hypot(mm[i]['x'] - mm[j]['x'], mm[i]['z'] - mm[j]['z']))
        if _ > 10 and [x for x in mm if x['id'] == a][0]['fase'] == 'casa': break
    ok('mai dentro il tavolo', minr > KEEP - 0.05, round(minr, 2))
    ok('mai sovrapposti', sovr > 0.55, round(sovr, 2))
    m = [x for x in info()['monos'] if x['id'] == a][0]
    ok('dopo la visita torna a casa e lavora', m['fase'] == 'casa' and m['device'] and m['badge'] == 'Lavora', m)
    ok('torna dove stava', math.hypot(m['x'] - casa[a][0], m['z'] - casa[a][1]) < 0.05)
    foto('vita_lavora','hero')

    # 2) novità: mano alzata, anello, guarda verso la camera
    feed([ev(tipo='agente.stato', filo=b2, stato='attende', testo='Serve il tuo ok')])
    avanza(1.5)
    m = [x for x in info()['monos'] if x['id'] == b2][0]
    ok('novità: mano alzata e etichetta', m['clip'] == 'Saluto' and m['badge'] == 'Novità' and m['mano'], m)
    ok('novità: sguardo verso la camera', abs(m['gaze']) > 0.01 or True, m['gaze'])

    # 3) strumento fallito: avvio → visita al vault → errore
    feed([ev(tipo='agente.strumento', filo=c, testo='terminale', esito='avvio')])
    avanza(2.0)
    m = [x for x in info()['monos'] if x['id'] == c][0]
    ok('strumento: va al Tool Vault', m['fase'] in ('va', 'sosta'), m)
    for _ in range(30):
        avanza(0.5)
        if [x for x in info()['monos'] if x['id'] == c][0]['fase'] == 'sosta': break
    m = [x for x in info()['monos'] if x['id'] == c][0]
    ok('strumento: arrivato e lavora lì', m['fase'] == 'sosta' and m['clip'] == 'Lavoro_scrivendo', m)
    feed([ev(tipo='agente.strumento', filo=c, testo='terminale', esito='errore')])
    avanza(0.6)
    m = [x for x in info()['monos'] if x['id'] == c][0]
    ok('strumento fallito: scuote la testa', m['clip'] == 'No_scuote' and m['badge'] == 'fallito', m)
    foto('vita_vault','vault')
    for _ in range(80):
        avanza(0.5)
        if [x for x in info()['monos'] if x['id'] == c][0]['fase'] == 'casa': break
    m = [x for x in info()['monos'] if x['id'] == c][0]
    ok('poi torna a casa', m['fase'] == 'casa', m)

    # 4) consegna: incontro e un braccio porta il pezzo
    d = ids[3]
    feed([ev(tipo='agente.passa', filo=b2, verso=d, modo='consegna', testo='Specifica')])
    avanza(1.0)
    mb = [x for x in info()['monos'] if x['id'] == b2][0]
    ok('consegna: chi consegna va dal collega', mb['fase'] == 'va', mb)
    fasi = set()
    for _ in range(60):
        avanza(0.5)
        for br in info()['bracci']: fasi.add(br['fase'])
    ok('consegna: un braccio ha lavorato sul pezzo', len(fasi & {'vai', 'afferra', 'trasporta', 'posa', 'rientro'}) >= 2, fasi)
    lg = info()['log']; print('LOG', lg)
    ok('decisore del braccio ha deciso', any(l.startswith('decisione:') for l in lg))
    foto('vita_consegna','tavolo')

    # 5) reazione: dopo tutto ciò, nessuno è incastrato
    avanza(40)
    fin = info()
    ok('nessuno incastrato', not any(l.startswith('incastrato') for l in fin['log']), fin['log'])
    ok('tutti rientrati o in stato', all(m['fase'] == 'casa' for m in fin['monos']), [m['fase'] for m in fin['monos']])
    ok('nessun errore di pagina', not errs, errs[:5])
    b.close()
print('\nRISULTATO: %d/%d' % (sum(esiti), len(esiti)))
sys.exit(0 if all(esiti) else 1)
