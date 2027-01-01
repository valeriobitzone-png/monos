"""Prova dell'overlay nativo senza guscio: finestre finte passate dal posto del guscio. Richiede `vite preview` su 4174."""
import json
from playwright.sync_api import sync_playwright
SEME = json.dumps([{"nome":"Prova A","tuta":"#0B55F0","occhi":"naturale","carattere":"Calmo","collegamento":"nessuno"}])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width':1280,'height':800}); err = []
    ctx.add_init_script(f"window.__monosIniziale={{monos:{SEME}}}; window.__msg=[]; window.webkit={{messageHandlers:{{monos:{{postMessage:(m)=>window.__msg.push(m)}}}}}};")
    pg = ctx.new_page(); pg.on('pageerror', lambda e: err.append(str(e)))
    pg.goto('http://127.0.0.1:4174/?overlay=compagno'); pg.wait_for_timeout(8000)
    # una finestra finta di Safari: rettangolo tra x 300-900, y 200-650
    pg.evaluate("window.__monosFinestre([{id:'w1',l:300,t:260,r:900,b:700,app:'Safari'}])")
    c = pg.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [r.left+r.width/2, r.top+r.height/2]})()")
    pg.evaluate(f"window.__monosMouse({c[0]},{c[1]})")
    print('messaggi dopo mouse sul MONOS:', pg.evaluate("window.__msg"))
    pg.mouse.move(c[0], c[1]); pg.mouse.down(); pg.mouse.move(700, 150, steps=12); pg.mouse.move(600, 140, steps=4); pg.wait_for_timeout(400); pg.mouse.up()
    pos = []
    for i in range(10):
        pg.wait_for_timeout(1500)
        pos.append(pg.evaluate("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return [Math.round(r.left+r.width/2),Math.round(r.bottom - r.height*0.033)]})()"))
    pg.screenshot(path='prove/schermate/ov_compagno.png')
    print('posizioni (centro, piedi) dopo il lancio sulla finestra con tetto a y=260:', pos); print('messaggi:', pg.evaluate("window.__msg")); print('sfondo:', pg.evaluate("getComputedStyle(document.body).backgroundColor"))
    pg.goto('http://127.0.0.1:4174/?overlay=notch&nw=200&nh=32&intro=0'); pg.wait_for_timeout(7000)
    pg.evaluate("window.__monosNotch({aperto:true, occhi:'felice'})"); pg.wait_for_timeout(1500)
    pg.screenshot(path='prove/schermate/ov_notch.png', clip={'x':440,'y':0,'width':400,'height':100})
    print('errori:', err or 'nessuno'); b.close()
