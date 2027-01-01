"""Uso del computer, browser e aiuto sullo schermo del compagno, con guscio e modello finti. Richiede vite preview su 4174 (npm run build) e finto_hermes su 8642."""
import json
from playwright.sync_api import sync_playwright
SEME = json.dumps([{"id":"m-a","nome":"Prova A","tuta":"#0B55F0","occhi":"naturale","carattere":"Calmo","collegamento":"hermes"}])
IMP = json.dumps({"url":"http://127.0.0.1:8642","ricordaChiave":True,"compagno":True,"introduzione":False,"parlaRisposte":False,"suoni":False,"vibrazioni":False})
COMP = json.dumps({"livello":"normale","mini":False,"colonna":False,"sicurezza":{"fermato":False,"modo":"azioni"}})
PROFILO = json.dumps({"email":"valerio@esempio.it","nome":"Valerio"})
PONTE = """window.__msg=[]; window.__ctx={}; window.webkit={messageHandlers:{monos:{postMessage:(m)=>{window.__msg.push(m);
 if(m.t==='schermo') setTimeout(()=>window.__monosSchermo({immagine:'data:image/jpeg;base64,AAAA', img:{w:100,h:50}, rect:{x:1000,y:200,w:1000,h:500}}),30);
 if(m.t==='macro') setTimeout(()=>window.__monosMacro({id:m.id, ok:true}),30);
 if(m.t==='browser'){ const o=m.op.op; let r={id:m.id, ok:true};
   if(o==='leggi') r.dati={url:'https://negozio.it/modulo',titolo:'Modulo',testo:'Iscriviti alla newsletter',elementi:[{i:0,tag:'input',tipo:'email',etichetta:'Email'},{i:1,tag:'input',tipo:'password',etichetta:'Password',sensibile:true},{i:2,tag:'button',tipo:'submit',etichetta:'Iscriviti',invia:true}]};
   setTimeout(()=>window.__monosBrowser(r),30) } }}}};"""
esiti=[]
def ok(n,c,extra=''):
    esiti.append(bool(c)); print(('OK    ' if c else 'FALLITO ')+n+(' · '+str(extra) if extra else ''))
def sse(testo): return 'data: '+json.dumps({"choices":[{"delta":{"content":testo}}]})+'\n\ndata: [DONE]\n\n'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    ctx=b.new_context(viewport={'width':1280,'height':800}); err=[]
    ctx.add_init_script(f"window.__monosIniziale={{monos:{SEME},compagno:true,parlaRisposte:false}}; if(!sessionStorage.getItem('s')){{sessionStorage.setItem('s','1');localStorage.setItem('mono.ws.impostazioni.v1', {json.dumps(IMP)}); localStorage.setItem('mono.ws.chiave.v1','prova123'); localStorage.setItem('mono.compagno.v1', {json.dumps(COMP)}); localStorage.setItem('mono.compagno.profilo.v1', {json.dumps(PROFILO)});}}"+PONTE)
    pg=ctx.new_page(); pg.on('pageerror',lambda e:err.append(str(e)))
    coda=[]; visti=[]
    def modello(route):
        corpo=route.request.post_data or ''; visti.append(corpo)
        t=coda.pop(0) if coda else '{"a":"fine","esito":"ok"}'
        route.fulfill(status=200, headers={'Content-Type':'text/event-stream','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type'}, body=sse(t))
    pg.route('**/v1/chat/completions', modello)
    pg.goto('http://127.0.0.1:4174/?overlay=compagno'); pg.wait_for_timeout(7000)
    def pos():
        q=pg.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.left+r.width/2, r.top+r.height/2]})()"); pg.evaluate(f"window.__monosMouse({q[0]},{q[1]})"); return q
    def apri():
        q=pos(); pg.mouse.click(q[0],q[1]); pg.wait_for_timeout(500)
    def dai(frase):
        pg.locator('#compagno-testo').fill(frase); pg.locator('#compagno-testo').press('Enter')
    def msgs(t): return [m for m in pg.evaluate('window.__msg') if m.get('t')==t]
    apri()
    ok('modello collegato', 'Collega Prova A' not in pg.locator('[role=dialog]').inner_text())
    # 1) usa: il modello vede la schermata e propone clic (pixel immagine 50,25 → schermo 1500,450) poi tasto poi fine
    coda[:]=['{"a":"clicca","x":50,"y":25,"motivo":"apre il menu"}','{"a":"tasto","tasto":"invio"}','{"a":"fine","esito":"Fatto davvero"}']
    dai('usa: apri il menu'); pg.wait_for_timeout(5000)
    mac=msgs('macro'); ok('clic mappato sullo schermo vero', mac and mac[0]['passo']=={'tipo':'clicca','x':1500,'y':450}, mac[:1])
    ok('tasto inviato', len(mac)>1 and mac[1]['passo']=={'tipo':'tasto','tasto':'invio'})
    ok('esito mostrato', 'Fatto davvero' in pg.locator('[role=dialog]').inner_text())
    ok('immagine mandata al modello', any('image_url' in v or 'AAAA' in v for v in visti), len(visti))
    # 2) passo delicato: chiede e, se rifiuto, non esegue
    n0=len(msgs('macro'))
    coda[:]=['{"a":"clicca","x":10,"y":10,"sensibile":true,"motivo":"Conferma e paga"}']
    dai('usa: compra'); pg.wait_for_timeout(2500)
    ok('scheda di consenso', pg.get_by_role('alertdialog').count()==1, pg.locator('[role=dialog]').inner_text()[-200:])
    pg.get_by_role('button', name='Non ora').click(); pg.wait_for_timeout(800)
    ok('rifiutato: nessun clic', len(msgs('macro'))==n0 and 'non consentito' in pg.locator('[role=dialog]').inner_text())
    # 3) browser: compila l'email dal profilo (il modello non vede il valore) e il clic su Iscriviti chiede consenso
    del visti[:]; n_b=len(msgs('browser'))
    coda[:]=['{"a":"b_apri","url":"https://negozio.it/modulo"}','{"a":"b_compila","i":0,"chiave":"email"}','{"a":"b_scrivi","i":1,"testo":"hunter2"}']
    dai('browser: iscrivimi alla newsletter'); pg.wait_for_timeout(5000)
    bro=msgs('browser'); ops=[m['op']['op'] for m in bro]
    ok('apre, legge, scrive l’email dal profilo', 'apri' in ops and any(m['op'].get('testo')=='valerio@esempio.it' for m in bro), ops)
    ok('il modello non ha visto l’email', not any('valerio@esempio.it' in v for v in visti))
    ok('password: rifiutata, nessuna scrittura', not any(m['op'].get('testo')=='hunter2' for m in bro))
    ok('motivo spiegato', 'sensibile' in pg.locator('[role=dialog]').inner_text())
    coda[:]=['{"a":"b_clicca","i":2}','{"a":"fine","esito":"Iscritto"}']
    dai('browser: invia il modulo'); pg.wait_for_timeout(3000)
    ok('invio chiede consenso', pg.get_by_role('alertdialog').count()==1)
    pg.get_by_role('button', name='Consenti').click(); pg.wait_for_timeout(3000)
    cl=[m for m in msgs('browser') if m['op']['op']=='clicca']
    ok('clic inviato con consenso', cl and cl[-1]['op'].get('consenso') is True, cl[-1:] )
    # 4) in un gioco: niente mouse/tastiera, ma «Guarda» consiglia a parole
    pg.evaluate("window.__monosContesto({app:'Steam', bundle:'com.valvesoftware.steam', schermoIntero:true})"); pg.wait_for_timeout(300)
    n1=len(msgs('macro')); coda[:]=['{"a":"clicca","x":5,"y":5}']
    dai('usa: gioca per me'); pg.wait_for_timeout(2500)
    ok('gioco: mouse fermo', len(msgs('macro'))==n1 and 'non gioco al posto tuo' in pg.locator('[role=dialog]').inner_text())
    del visti[:]; coda[:]=['Prova a coprirti dietro la roccia e ricarica.']
    n_s=len(msgs('schermo')); pg.locator('#compagno-testo').fill('dove mi nascondo?'); pg.get_by_role('button', name='Guarda').click(); pg.wait_for_timeout(3500)
    ok('guarda: schermata chiesta e risposta a parole', len(msgs('schermo'))==n_s+1 and 'roccia' in pg.locator('[role=dialog]').inner_text())
    ok('coach, non cheat nel prompt', any('coach' in v for v in visti), len(visti))
    pg.screenshot(path='prove/schermate/compagno_guarda.png')
    # 5) arresto: nessun aiuto
    pg.evaluate('window.__monosArresto(true)'); pg.wait_for_timeout(300)
    n_s=len(msgs('schermo')); pg.locator('#compagno-testo').fill('aiuto'); pg.get_by_role('button', name='Guarda').click(); pg.wait_for_timeout(800)
    ok('arresto: non guarda', len(msgs('schermo'))==n_s)
    ok('nessun errore di pagina', not err, err)
    print('RISULTATO',sum(esiti),'/',len(esiti)); b.close()
