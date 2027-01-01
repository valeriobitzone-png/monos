# Prova: i MONOS e i bracci creati in Monos compaiono nell'Ufficio 3D (7 MONOS, 3 bracci, uno guidato) e la scena segue le modifiche.
# Tre strade: archivio locale (stesso indirizzo dell'app), Nucleo (/mono/v1/roster, vale l'ultimo) e modifica fatta da un'altra scheda.
from playwright.sync_api import sync_playwright
import json
esiti = []
def ok(n, c, x=''):
    esiti.append(bool(c)); print(('OK    ' if c else 'FALLITO ') + n + (' · ' + str(x) if x else ''))
URL = 'http://127.0.0.1:4175/ufficio/ufficio.html?w=900&h=560'
NOMI = ['Aria','Bruno','Carla','Dario','Elsa','Fabio','Gina']
TUTE = ['#0B55F0','#E01A2E','#12A86B','#7B35E6','#FFC61A','#F3F0F8','#F2461F']
monos = [{'id': f'm{i}', 'nome': n, 'tuta': TUTE[i], 'carattere': 'Calmo', 'occhi': 'felice'} for i, n in enumerate(NOMI)]
bracci = [{'id': 'b1', 'nome': 'Gru', 'tuta': '#E01A2E', 'decisore': 'motore', 'puo': {'sposta': True, 'presenta': True}},
          {'id': 'b2', 'nome': 'Mano', 'tuta': '#12A86B', 'decisore': 'guidato', 'guidatoDa': 'm2', 'puo': {'sposta': True, 'presenta': False}},
          {'id': 'b3', 'nome': 'Ago', 'tuta': '#FFC61A', 'decisore': 'motore', 'puo': {'sposta': False, 'presenta': True}}]
ARGS = ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-accelerated-2d-canvas']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
    # 1) archivio locale
    ctx = b.new_context(viewport={'width': 900, 'height': 560})
    ctx.add_init_script(f"localStorage.setItem('mono.monos.v1', {json.dumps(json.dumps(monos))}); localStorage.setItem('mono.bracci.v1', {json.dumps(json.dumps(bracci))}); window.__senzaRicarica=true;")
    errs = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__ready === true', timeout=90000)
    i = pg.evaluate('window.info()')
    ok('7 MONOS veri in scena', len(i['monos']) == 7 and i['reale'], [m['nome'] for m in i['monos']])
    ok('nomi e id uguali alla chat', [m['id'] for m in i['monos']] == [f'm{k}' for k in range(7)])
    ok('colori dei MONOS dalle tute', [m['preset'] for m in i['monos']][:3] == ['electric_blue', 'crimson_red', 'emerald_green'], [m['preset'] for m in i['monos']])
    ok('3 bracci veri (non i 2 di serie)', len(i['bracci']) == 3 and [a['nome'] for a in i['bracci']] == ['Gru', 'Mano', 'Ago'], i['bracci'])
    ok('colori dei bracci', [a['preset'] for a in i['bracci']] == ['crimson_red', 'emerald_green', 'golden_yellow'], [a['preset'] for a in i['bracci']])
    ok('permessi e braccio guidato passano', i['bracci'][1]['guidatoDa'] == 'm2' and i['bracci'][2]['puo'] == {'sposta': False, 'presenta': True})
    pg.evaluate('window.avanza(3)')
    pos = pg.evaluate('window.info().vita.monos.map(m=>[m.x,m.z])')
    import math
    dmin = min(math.hypot(pos[a][0]-pos[c][0], pos[a][1]-pos[c][1]) for a in range(7) for c in range(a+1, 7))
    ok('7 MONOS a bordo tavolo senza sovrapporsi', dmin > 0.9, round(dmin, 2))
    pg.close(); ctx.close()
    # 1b) specializzazione: profilo → dove va e se chiama un braccio
    mp = [dict(x) for x in monos[:3]]
    mp[0]['profilo'] = 'designer-3d'; mp[1]['profilo'] = 'developer'    # il terzo senza profilo → Project Wall
    ctx = b.new_context(viewport={'width': 900, 'height': 560})
    ctx.add_init_script(f"localStorage.setItem('mono.monos.v1', {json.dumps(json.dumps(mp))}); localStorage.setItem('mono.bracci.v1', {json.dumps(json.dumps(bracci[:1]))}); window.__senzaRicarica=true;")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '&vita=1'); pg.wait_for_function('window.__ready === true', timeout=90000)
    ok('il profilo arriva all\'Ufficio', [m['profilo'] for m in pg.evaluate('window.info().monos')] == ['designer-3d', 'developer', None])
    import time
    pg.evaluate('window.__vitaFeed([])'); pg.evaluate('window.avanza(3)')
    pg.evaluate("(e)=>window.__vitaFeed(e)", [{'id': f'p{i}', 'tipo': 'agente.stato', 'filo': f'm{i}', 'stato': 'lavora', 'testo': 'prova', 'ts': int(time.time()*1000), 'disp': 'x'} for i in range(3)])
    sosta = {}
    for _ in range(36):
        pg.evaluate('window.avanza(2)')
        for k, m in enumerate(pg.evaluate('window.info().vita.monos')):
            if m['fase'] == 'sosta' and k not in sosta: sosta[k] = (m['x'], m['z'])
    ang = {k: round(math.degrees(math.atan2(x, -z))) for k, (x, z) in sosta.items()}
    ok('tre mestieri, tre luoghi diversi', len(ang) == 3 and len(set(a // 15 for a in ang.values())) == 3, ang)
    log = pg.evaluate('window.__vita.stato.log.join("|")')
    ok('il 3D Designer fa spostare un pezzo da un braccio', 'braccio:m0:designer-3d' in log, log[-160:])
    ok('chi non ha il profilo non chiama il braccio', 'braccio:m2' not in log and 'braccio:m1' not in log)
    pg.close(); ctx.close()
    ctx = b.new_context(viewport={'width': 900, 'height': 560})
    ctx.add_init_script(f"localStorage.setItem('mono.monos.v1', {json.dumps(json.dumps(monos))}); localStorage.setItem('mono.bracci.v1', {json.dumps(json.dumps(bracci))}); window.__senzaRicarica=true;")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__ready === true', timeout=90000)
    # 2) un'altra scheda modifica l'elenco: la scena lo nota
    pg.evaluate('window.__senzaRicarica=true')
    p2 = ctx.new_page(); p2.goto('http://127.0.0.1:4175/ufficio/ufficio.html?w=300&h=200')
    p2.evaluate("(l)=>localStorage.setItem('mono.bracci.v1', l)", json.dumps(bracci[:1]))
    pg.wait_for_timeout(800)
    ok('modifica da un\'altra scheda → la scena si ricostruisce', pg.evaluate('window.info().ricariche') >= 1)
    p2.close(); ctx.close()
    # 3) Nucleo: vale l'ultimo roster, anche contro l'archivio locale
    ctx = b.new_context(viewport={'width': 900, 'height': 560})
    ctx.add_init_script("localStorage.setItem('mono.monos.v1', '[{\"id\":\"vecchio\",\"nome\":\"Vecchio\",\"tuta\":\"#0B55F0\"}]'); window.__monosNucleo={base:'http://nucleo.test'}; window.__senzaRicarica=true;")
    testo = json.dumps({'v': 1, 'monos': monos[:4], 'bracci': bracci[:2]})
    ctx.route('**/mono/v1/roster', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'ts': 5, 'disp': 'tel', 'testo': testo})))
    ctx.route('**/mono/v1/eventi**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'eventi': [], 'ultimo': 0, 'totale': 0, 'ancora': False})))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__ready === true', timeout=90000)
    i = pg.evaluate('window.info()')
    ok('Nucleo: 4 MONOS dal telefono al posto dell\'archivio locale', [m['nome'] for m in i['monos']] == NOMI[:4], [m['nome'] for m in i['monos']])
    ok('Nucleo: 2 bracci', [a['nome'] for a in i['bracci']] == ['Gru', 'Mano'])
    pg.screenshot(path='prove/schermate/roster_ufficio.png')
    pg.close(); ctx.close()
    # 4) progetti veri: Project Wall e Galleria dai dati di Monos (senza dati restano ESEMPIO / PROVA GRAFICA)
    prog = [
        {'id': 'a', 'nome': 'Casa', 'categoria': 'Design', 'creato': 1, 'lavori': [{'id': '1', 'nome': 'Rilievo', 'stato': 'da_fare', 'priorita': 'media', 'chi': 'Valerio', 'dopo': [], 'tipo': 'Documento'}]},
        {'id': 'b', 'nome': 'Sito', 'categoria': 'Software', 'creato': 2, 'lavori': [{'id': '2', 'nome': 'Home', 'stato': 'fatto', 'fattoIl': 1793000000000, 'priorita': 'alta', 'chi': 'Aria', 'dopo': [], 'tipo': 'Canvas'}]},
        {'id': 'c', 'nome': 'Robot', 'categoria': 'Hardware', 'creato': 3, 'lavori': [{'id': '3', 'nome': 'Giunto', 'stato': 'in_corso', 'priorita': 'alta', 'chi': 'Bruno', 'dopo': [], 'tipo': '3D'}]},
    ]
    ctx = b.new_context(viewport={'width': 900, 'height': 560})
    ctx.add_init_script("window.__senzaRicarica=true;")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__ready === true', timeout=90000)
    i = pg.evaluate('window.info()')
    ok('senza progetti: la Project Wall resta ESEMPIO e la Galleria PROVA GRAFICA', i['progetti']['parete'] is None and i['progetti']['applicati'] == 0 and 'Progetto di prova 1' in i['progetti']['galleria'])
    pg.evaluate("(l)=>localStorage.setItem('mono.progetti.v1', l)", json.dumps(prog))
    pg.evaluate("window.dispatchEvent(new StorageEvent('storage',{key:'mono.progetti.v1'}))")
    pg.wait_for_timeout(300)
    i = pg.evaluate('window.info()')
    ok('Project Wall: stati veri, prima ciò che è in corso', [(r['nome'], r['stato']) for r in i['progetti']['parete']] == [('Robot', 'In esecuzione'), ('Casa', 'Da fare'), ('Sito', 'Completato')], i['progetti']['parete'])
    ok('Galleria: solo i progetti finiti, niente nomi di prova', i['progetti']['galleria'][0] == 'Sito' and all(x is None for x in i['progetti']['galleria'][1:]), i['progetti']['galleria'])
    pg.evaluate("(l)=>localStorage.setItem('mono.progetti.v1', l)", json.dumps([]))
    pg.evaluate("window.dispatchEvent(new StorageEvent('storage',{key:'mono.progetti.v1'}))")
    pg.wait_for_timeout(300)
    i = pg.evaluate('window.info()')
    ok('nessun progetto: parete e galleria vuote, non di prova', i['progetti']['parete'] == [] and all(x is None for x in i['progetti']['galleria']), i['progetti'])
    pg.close(); ctx.close()
    # 4b) dal Nucleo (creati sul telefono)
    ctx = b.new_context(viewport={'width': 900, 'height': 560})
    ctx.add_init_script("window.__monosNucleo={base:'http://nucleo.test'}; window.__senzaRicarica=true;")
    testo = json.dumps({'v': 1, 'monos': monos[:2], 'bracci': [], 'progetti': prog})
    ctx.route('**/mono/v1/roster', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'ts': 9, 'disp': 'tel', 'testo': testo})))
    ctx.route('**/mono/v1/eventi**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'eventi': [], 'ultimo': 0, 'totale': 0, 'ancora': False})))
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.__ready === true', timeout=90000)
    i = pg.evaluate('window.info()')
    ok('Nucleo: i progetti creati sul telefono arrivano alla parete', [r['nome'] for r in (i['progetti']['parete'] or [])] == ['Robot', 'Casa', 'Sito'], i['progetti']['parete'])
    ok('Nucleo: nessun braccio creato → nessun braccio in scena', i['bracci'] == [])
    pg.close(); ctx.close()
    ok('nessun errore in pagina', not errs, errs[:3])
    b.close()
print(f"\n{sum(esiti)}/{len(esiti)}")
raise SystemExit(0 if all(esiti) else 1)
