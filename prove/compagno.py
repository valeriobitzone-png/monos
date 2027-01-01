from playwright.sync_api import sync_playwright
import json, re
U='http://127.0.0.1:4174/'; out='prove/schermate/'
SEME = json.dumps([
  {"nome":"Prova A","tuta":"#39D6FF","secondo":"#141414","visiera":"#0B0D12","occhi":"felice","carattere":"Calmo","collegamento":"hermes"},
  {"nome":"Prova B","tuta":"#FF9A3C","secondo":"#F5F5F5","visiera":"#1E3A8A","occhi":"curioso","carattere":"Giocoso","collegamento":"nessuno"}])
def pos(pg):
    t=pg.evaluate("document.querySelector('div.fixed.left-0.top-0.z-30')?.style.transform || ''")
    m=re.findall(r'-?\d+',t); return tuple(map(int,m[:2])) if m else None
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    ctx=b.new_context(viewport={'width':1440,'height':900})
    pg=ctx.new_page(); err=[]
    pg.on('console', lambda m: err.append(m.text) if m.type in ('error','warning') else None); pg.on('pageerror', lambda e: err.append(str(e)))
    pg.add_init_script(f"if(!localStorage.getItem('mono.monos.v1')){{localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); localStorage.setItem('mono.ws.impostazioni.v1', {json.dumps(json.dumps({'introduzione':True}))});}}")
    pg.goto(U); pg.wait_for_selector('h1')
    pg.wait_for_timeout(1700); pg.screenshot(path=out+'c_0_notch.png', clip={'x':420,'y':0,'width':600,'height':140})
    pg.wait_for_timeout(2600)
    print('posizioni:', [pos(pg) for _ in range(1)])
    tr=[]
    for i in range(10):
        pg.wait_for_timeout(700); tr.append(pos(pg))
    print('traiettoria', tr)
    pg.screenshot(path=out+'c_1_oggi_compagno.png')
    # apre Chat a cascata
    pg.get_by_role('button', name='Chat', exact=True).first.click(); pg.wait_for_timeout(700)
    pg.screenshot(path=out+'c_2_cascata.png', clip={'x':0,'y':0,'width':420,'height':420})
    # clic sul compagno -> fumetto
    box=pg.evaluate("(()=>{const c=document.querySelector('div.fixed.left-0.top-0.z-30 canvas').getBoundingClientRect();return [c.x,c.y,c.width,c.height]})()")
    pg.mouse.click(box[0]+box[2]/2, box[1]+box[3]/2); pg.wait_for_timeout(500)
    print('fumetto aperto:', pg.locator('[role=dialog]').count())
    pg.screenshot(path=out+'c_3_fumetto.png')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # afferra e lancia
    box=pg.evaluate("(()=>{const c=document.querySelector('div.fixed.left-0.top-0.z-30 canvas').getBoundingClientRect();return [c.x,c.y,c.width,c.height]})()")
    cx,cy=box[0]+box[2]/2, box[1]+box[3]/2
    pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+100,cy-300, steps=8); pg.wait_for_timeout(100)
    print('trascinato:', pos(pg)); pg.screenshot(path=out+'c_4_afferrato.png')
    pg.mouse.move(cx+160, cy-340, steps=3); pg.mouse.up(); 
    after=[]
    for i in range(8): pg.wait_for_timeout(250); after.append(pos(pg))
    print('caduta', after)
    print('errori:', err or 'nessuno')
    b.close()
