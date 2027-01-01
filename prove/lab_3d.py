"""Laboratorio 3D (Studio): tavolo che proietta il modello, selezione, esploso, sezione, mesh unica, pipeline, versioni.
Richiede: vite dev su 4175 (npm run dev -- --port 4175)."""
import json, struct, os
from playwright.sync_api import sync_playwright
ris = []
def ok(n, c, x=''):
    ris.append(bool(c)); print(('OK    ' if c else 'FALLITO ') + n + (' · ' + str(x) if x else ''))
os.makedirs('prove/schermate', exist_ok=True)

def glb(path, chiuso=True, scala=1.0):
    v = [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]
    idx = [0,2,1,0,3,2, 4,5,6,4,6,7, 0,1,5,0,5,4, 2,3,7,2,7,6, 0,4,7,0,7,3, 1,2,6,1,6,5]
    if not chiuso: idx = idx[:-6]
    pos = b''.join(struct.pack('<3f', *[c*scala for c in p]) for p in v); ind = b''.join(struct.pack('<H', i) for i in idx)
    ind += b'\x00' * ((4 - len(ind) % 4) % 4)
    bin_ = pos + ind
    j = {"asset":{"version":"2.0"},"scene":0,"scenes":[{"nodes":[0]}],"nodes":[{"mesh":0,"name":"Cubo"}],
         "meshes":[{"primitives":[{"attributes":{"POSITION":0},"indices":1}]}],
         "buffers":[{"byteLength":len(bin_)}],
         "bufferViews":[{"buffer":0,"byteOffset":0,"byteLength":len(pos)},{"buffer":0,"byteOffset":len(pos),"byteLength":len(idx)*2}],
         "accessors":[{"bufferView":0,"componentType":5126,"count":8,"type":"VEC3","min":[-scala]*3,"max":[scala]*3},{"bufferView":1,"componentType":5123,"count":len(idx),"type":"SCALAR"}]}
    js = json.dumps(j).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    tot = 12 + 8 + len(js) + 8 + len(bin_)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, tot) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bin_)
glb('/tmp/cubo_chiuso.glb', True); glb('/tmp/cubo_aperto.glb', False, 1.5)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1360, 'height': 900})
    ctx.add_init_script("if(!sessionStorage.getItem('seme')){sessionStorage.setItem('seme','1');localStorage.clear();localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false}));}")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://127.0.0.1:4175/'); pg.wait_for_timeout(800)
    pg.locator('aside').get_by_role('button', name='Studio').first.click()
    pg.wait_for_selector('text=Oggetto di prova', timeout=60000); pg.wait_for_timeout(1500)
    m = pg.locator('main')
    ok('Prova: etichetta onesta «Oggetto di prova»', m.get_by_text('Oggetto di prova').first.is_visible())
    ok('Prova: parti reali nell’albero', all(m.get_by_role('button', name=n, exact=True).count() >= 1 for n in ['Base', 'Albero', 'Coperchio']))
    ok('Nessun MONOS nella scena: il tavolo proietta', 'Il modello è proiettato dal tavolo' in m.inner_text())
    pg.screenshot(path='prove/schermate/lab_1_prova.png')
    # selezione dal pannello e isolamento
    m.get_by_role('button', name='Ingranaggio A', exact=True).click(); pg.wait_for_timeout(300)
    ok('Selezione: pulsante premuto + quote della selezione', m.get_by_role('button', name='Ingranaggio A', exact=True).get_attribute('aria-pressed') == 'true' and 'Selezione' in m.inner_text())
    m.get_by_role('button', name='Isola Ingranaggio A').click(); pg.wait_for_timeout(300)
    ok('Isola: attivo', m.get_by_role('button', name='Isola Ingranaggio A').get_attribute('aria-pressed') == 'true')
    pg.screenshot(path='prove/schermate/lab_2_isola.png')
    m.get_by_role('button', name='Ricomponi tutto').click(); pg.wait_for_timeout(300)
    ok('Ricomponi: selezione azzerata', m.get_by_role('button', name='Ingranaggio A', exact=True).get_attribute('aria-pressed') == 'false')
    # esploso e sezione
    pg.get_by_label('Esploso').fill('0.8'); pg.wait_for_timeout(300)
    m.get_by_role('button', name='Sezione', exact=True).click(); pg.wait_for_timeout(400)
    ok('Sezione: cursore del piano compare', pg.get_by_label('Posizione del piano').count() == 1)
    pg.get_by_label('Posizione del piano').fill('0.2'); pg.wait_for_timeout(500)
    pg.screenshot(path='prove/schermate/lab_3_esploso_sezione.png')
    # tocco sul canvas: seleziona (o deseleziona) senza errori
    box = pg.locator('[role=img]').first.bounding_box(); pg.mouse.click(box['x'] + box['width'] * 0.5, box['y'] + box['height'] * 0.45); pg.wait_for_timeout(400)
    ok('Tocco sul tavolo: nessun errore', not errs, errs[:1])
    # pipeline: gioco / stampa, non implementati dichiarati
    t = m.inner_text()
    ok('Pipeline gioco: controlli e «Non ancora»', 'Triangoli' in t and 'Non ancora' in t)
    m.get_by_role('button', name='Per stampa 3D').click(); pg.wait_for_timeout(300)
    t = m.inner_text(); ok('Pipeline stampa: mesh chiusa e spessore dichiarato non eseguito', 'Mesh chiusa' in t and 'Spessore minimo' in t)
    # analisi vere, comandi, modifica, esportazione (oggetto di prova)
    m.get_by_role('button', name='Analizza', exact=True).click(); pg.wait_for_function("!document.body.innerText.includes('Premi «Analizza»')", timeout=90000); pg.wait_for_timeout(500)
    t = m.inner_text()
    ok('Analisi: spessore misurato con i campioni', 'campioni' in t and 'Spessore minimo' in t, t[t.find('Spessore minimo'):t.find('Spessore minimo')+140].replace('\n', ' '))
    ok('Analisi: sbalzi misurati', '% della superficie oltre 45°' in t)
    m.get_by_role('button', name='Per un gioco').click(); pg.wait_for_timeout(300); t = m.inner_text()
    ok('Analisi gioco: LOD generati con meshoptimizer', 'triangoli' in t and 'LOD' in t and '→' in t, t[t.find('LOD'):t.find('LOD')+120].replace('\n', ' '))
    pg.locator('#lab-comando').fill('isola la base'); m.get_by_role('button', name='Esegui').click(); pg.wait_for_timeout(300)
    ok('Comando a parole: isola la base', 'Isolata: Base' in m.inner_text())
    pg.locator('#lab-comando').fill('fammi un caffè'); m.get_by_role('button', name='Esegui').click(); pg.wait_for_timeout(300)
    ok('Comando non capito: lo dice, non indovina', 'Non ho capito' in m.inner_text())
    pg.locator('#lab-comando').fill('ricomponi'); m.get_by_role('button', name='Esegui').click(); pg.wait_for_timeout(200)
    m.get_by_role('button', name='Albero', exact=True).click(); pg.wait_for_timeout(300)
    ing0 = m.inner_text()
    pg.locator('label:has-text("Scala") input[type=range]').fill('2'); pg.wait_for_timeout(600)
    ok('Modifica: scala ×2.00 e annulla disponibile', '×2.00' in m.inner_text() and m.get_by_role('button', name='Annulla le modifiche').count() == 1)
    pg.screenshot(path='prove/schermate/lab_6_modifica.png')
    with pg.expect_download(timeout=60000) as d: m.get_by_role('button', name='Esporta .glb', exact=True).click()
    dl = d.value; dl.save_as('/tmp/uscita.glb'); ok('Esporta .glb: file glTF valido', open('/tmp/uscita.glb','rb').read(4) == b'glTF' and os.path.getsize('/tmp/uscita.glb') > 1000, os.path.getsize('/tmp/uscita.glb'))
    with pg.expect_download(timeout=60000) as d: m.get_by_role('button', name='.glb al 50%').click()
    d.value.save_as('/tmp/uscita50.glb'); ok('Esporta .glb ottimizzato', open('/tmp/uscita50.glb','rb').read(4) == b'glTF')
    m.get_by_role('button', name='Per stampa 3D').click(); pg.wait_for_timeout(300)
    with pg.expect_download(timeout=30000) as d: m.get_by_role('button', name='Esporta .stl (mm)').click()
    d.value.save_as('/tmp/uscita.stl'); import struct as _s
    b_ = open('/tmp/uscita.stl','rb').read(); n_ = _s.unpack('<I', b_[80:84])[0]
    ok('Esporta .stl: binario coerente', len(b_) == 84 + n_ * 50 and n_ > 100, n_)
    m.get_by_role('button', name='Annulla le modifiche').click(); pg.wait_for_timeout(300)
    ok('Operazioni: «Non provato» e «Non ancora» distinti', 'Non provato' in m.inner_text() and 'Non ancora' in m.inner_text())
    # modello vero: cubo chiuso → mesh unica, 0 bordi aperti, ipotesi
    pg.locator('input[type=file]').set_input_files('/tmp/cubo_chiuso.glb'); pg.wait_for_selector('text=cubo_chiuso', timeout=20000); pg.wait_for_timeout(800)
    t = m.inner_text()
    ok('GLB chiuso: nome del file, mesh unica dichiarata', 'cubo_chiuso' in t and 'mesh unica' in t.lower())
    ok('GLB chiuso: nessun bordo aperto', 'Nessun bordo aperto' in t)
    ok('GLB chiuso: ingombro 2 m × 2 m × 2 m', '2 m × 2 m × 2 m' in t, t[t.find('Ingombro'):t.find('Ingombro')+60])
    m.get_by_role('button', name='Ipotizza 4 zone').click(); pg.wait_for_timeout(500)
    ok('Ipotesi: 4 zone marcate come ipotesi', m.get_by_text('·ipotesi').count() == 4)
    m.get_by_role('button', name='Zona 2 (ipotesi) ·ipotesi', exact=True).click(); pg.wait_for_timeout(400)
    pg.screenshot(path='prove/schermate/lab_4_mesh_unica.png')
    # secondo file aperto: confronto versioni, bordi aperti
    pg.locator('input[type=file]').set_input_files('/tmp/cubo_aperto.glb'); pg.wait_for_selector('text=cubo_aperto', timeout=20000); pg.wait_for_timeout(800)
    t = m.inner_text()
    ok('GLB aperto: bordi aperti segnalati', 'bordi aperti' in t, '')
    ok('Versioni: confronto col precedente', 'cubo_chiuso' in t and 'cambiate' in t and 'Cubo: dimensioni' in t)
    pg.screenshot(path='prove/schermate/lab_5_versioni.png')
    # file non valido
    open('/tmp/falso.glb', 'wb').write(b'non sono un glb')
    pg.locator('input[type=file]').set_input_files('/tmp/falso.glb'); pg.wait_for_timeout(800)
    ok('File non valido: errore chiaro', 'non è un .glb valido' in m.inner_text())
    # documenti ancora raggiungibili
    pg.get_by_role('button', name='Documenti e file').click(); pg.wait_for_timeout(400)
    ok('Documenti e file ancora disponibili', 'Nuovo' in m.inner_text())
    ok('Nessun errore di pagina', not errs, errs[:2])
    b.close()
print(f'{sum(ris)}/{len(ris)}'); raise SystemExit(0 if all(ris) else 1)
