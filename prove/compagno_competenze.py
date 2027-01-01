"""Competenze desktop del compagno, in overlay con guscio finto. Richiede `vite preview` su 4174 (npm run build prima)."""
import json
from playwright.sync_api import sync_playwright
SEME = json.dumps([{"nome":"Prova A","tuta":"#0B55F0","occhi":"naturale","carattere":"Calmo","collegamento":"nessuno"}])
IMP = json.dumps({"livello":"normale","mini":False,"colonna":False,"sicurezza":{"fermato":False,"modo":"azioni"}})
esiti = []
def ok(n, c, extra=''):
    esiti.append(bool(c)); print(('OK    ' if c else 'FALLITO ') + n + (' · ' + str(extra) if extra else ''))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width':1280,'height':800}); err = []
    ctx.add_init_script(f"""window.__monosIniziale={{monos:{SEME}}}; if(!sessionStorage.getItem('seme')){{localStorage.setItem('mono.compagno.v1', {json.dumps(IMP)}); sessionStorage.setItem('seme','1')}}
window.__msg=[]; window.webkit={{messageHandlers:{{monos:{{postMessage:(m)=>{{window.__msg.push(m); if(m.t==='macro') setTimeout(()=>window.__monosMacro&&window.__monosMacro({{id:m.id, ok:true}}),30)}}}}}}}};""")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e)))
    pg.goto('http://127.0.0.1:4174/?overlay=compagno'); pg.wait_for_timeout(7000)
    c = pg.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.left+r.width/2, r.top+r.height/2]})()")
    pg.evaluate(f"window.__monosMouse({c[0]},{c[1]})")
    pg.mouse.click(c[0], c[1]); pg.wait_for_timeout(600)
    inp = pg.locator('#compagno-testo'); ok('fumetto aperto con campo', inp.count() == 1)
    inp.fill('macro: apri Safari e vai su mono.it e paga la bolletta e vai su localhost:3000'); inp.press('Enter'); pg.wait_for_timeout(300)
    t = pg.locator('[role=dialog]').inner_text()
    ok('piano mostrato', 'Apre Safari' in t and 'Apre https://mono.it/' in t, t.replace('\n',' | ')[:200])
    ok('passi sensibili/non sicuri rifiutati', t.count('Non faccio') == 2, t.count('Non faccio'))
    pg.get_by_role('button', name='Esegui').click(); pg.wait_for_timeout(1200)
    macro = [m for m in pg.evaluate('window.__msg') if m.get('t') == 'macro']
    ok('al guscio vanno solo i 2 passi validi', [m['passo']['tipo'] for m in macro] == ['apri_app', 'apri_url'], macro)
    ok('esito mostrato', 'Fatto: 2 passi' in pg.locator('[role=dialog]').inner_text())
    pg.screenshot(path='prove/schermate/compagno_macro.png')
    # reazione allo stato vero «finito» (la macro lo scrive nel registro): etichetta sopra il compagno dopo aver chiuso il fumetto
    # reazione allo stato vero «finito»: la macro lo scrive nel registro; con il fumetto CHIUSO il motore lascia una frase breve
    def pos():
        q = pg.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.left+r.width/2, r.top+r.height/2]})()"); pg.evaluate(f"window.__monosMouse({q[0]},{q[1]})"); return q
    def lancia_e_chiudi(frase):
        q = pos(); pg.mouse.click(q[0], q[1]); pg.wait_for_timeout(500)
        pg.locator('#compagno-testo').fill(frase); pg.locator('#compagno-testo').press('Enter'); pg.wait_for_timeout(300)
        pg.get_by_role('button', name='Esegui').click(); pg.wait_for_timeout(300)
        pg.keyboard.press('Escape'); pg.wait_for_timeout(3300)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(15500)  # cooldown del motore: 15 s tra due «finito» dello stesso MONOS
    lancia_e_chiudi('macro: apri Finder e aspetta 2 secondi')
    ok('reazione: etichetta «Macro fatta» col fumetto chiuso', pg.get_by_role('status').filter(has_text='Macro fatta').count() == 1)
    pg.screenshot(path='prove/schermate/compagno_etichetta.png')
    # contesto: gioco a schermo intero → il compagno tace (priorità 60 < 90). Si aspetta che finisca etichetta e cooldown.
    pg.wait_for_timeout(16500)
    pg.evaluate("window.__monosContesto({app:'Steam', bundle:'com.valvesoftware.steam', schermoIntero:true})")
    lancia_e_chiudi('macro: apri Finder e aspetta 2 secondi')
    ok('contesto occupato: nessuna etichetta', pg.get_by_role('status').filter(has_text='Macro fatta').count() == 0)
    pg.evaluate("window.__monosContesto({app:'Notes', bundle:'com.apple.Notes', schermoIntero:false})")
    # arresto dal guscio: i passi non si eseguono e l'arresto sopravvive al ricaricamento
    pg.evaluate('window.__monosArresto(true)'); pg.wait_for_timeout(300)
    ok('arresto salvato', json.loads(pg.evaluate("localStorage.getItem('mono.compagno.v1')"))['sicurezza']['fermato'] is True)
    (lambda q: pg.mouse.click(q[0], q[1]))(pos()); pg.wait_for_timeout(500)
    t = pg.locator('[role=dialog]').inner_text(); ok('avviso di arresto nel fumetto', 'Arresto attivo' in t)
    pg.locator('#compagno-testo').fill('macro: apri Finder'); pg.locator('#compagno-testo').press('Enter'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Esegui').click(); pg.wait_for_timeout(600)
    ok('con arresto nessun passo parte', 'Arresto attivo' in pg.locator('[role=dialog]').inner_text() and len([m for m in pg.evaluate('window.__msg') if m.get('t') == 'macro']) == 4)
    pg.reload(); pg.wait_for_timeout(6000)
    ok('arresto persiste al riavvio e lo dice al guscio', json.loads(pg.evaluate("localStorage.getItem('mono.compagno.v1')"))['sicurezza']['fermato'] is True and {'t':'arresto','v':True} in pg.evaluate('window.__msg'))
    pg.evaluate('window.__monosArresto(false)'); pg.wait_for_timeout(300)
    ok('ripresa esplicita', json.loads(pg.evaluate("localStorage.getItem('mono.compagno.v1')"))['sicurezza']['fermato'] is False)
    # sola lettura
    pg.evaluate("(()=>{const x=JSON.parse(localStorage.getItem('mono.compagno.v1'));x.sicurezza.modo='lettura';localStorage.setItem('mono.compagno.v1',JSON.stringify(x));window.dispatchEvent(new StorageEvent('storage',{key:'mono.compagno.v1'}))})()"); pg.wait_for_timeout(300)
    pg.reload(); pg.wait_for_timeout(6000)
    c = pg.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.left+r.width/2, r.top+r.height/2]})()"); pg.evaluate(f"window.__monosMouse({c[0]},{c[1]})")
    (lambda q: pg.mouse.click(q[0], q[1]))(pos()); pg.wait_for_timeout(500)
    pg.locator('#compagno-testo').fill('macro: apri Finder'); pg.locator('#compagno-testo').press('Enter'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='Esegui').click(); pg.wait_for_timeout(500)
    ok('sola lettura: non tocca', 'sola lettura' in pg.locator('[role=dialog]').inner_text().lower())
    # contesto: gioco a schermo intero → il guscio dice l'app, la pagina la classifica
    ok('nessun errore di pagina', not err, err)
    print('RISULTATO', sum(esiti), '/', len(esiti)); b.close()
