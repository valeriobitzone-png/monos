"""Ascolto del ritmo con un microfono finto (colpi di basso a 120 al minuto, generati qui). Richiede vite dev su 4175.
Prove: spento di base = nessun microfono richiesto; acceso = bpm ~120 e il flusso non finisce nell'uscita audio; spento di nuovo = tracce ferme."""
import json, math, struct, sys, wave
from playwright.sync_api import sync_playwright
SR = 44100; DUR = 30
with wave.open('/tmp/ritmo120.wav', 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    out = bytearray()
    for i in range(SR * DUR):
        t = i / SR; fase = t % 0.5
        v = math.sin(2 * math.pi * 60 * fase) * math.exp(-fase * 25) * 0.9 if fase < 0.2 else 0
        out += struct.pack('<h', int(v * 32767))
    w.writeframes(bytes(out))
URL = 'http://127.0.0.1:4175/?apertura=0'
def nuovo(b, ritmo):
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, locale='it-IT', permissions=['microphone'])
    ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false});localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({introduzione:false,suoni:false,nomeUtente:'Prova',ritmo:%s}))" % ('true' if ritmo else 'false'))
    pg = ctx.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
    pg.add_init_script("window.__gum=0;const o=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async(c)=>{window.__gum++;const s=await o(c);window.__tracce=s.getTracks();return s}")
    return ctx, pg, err
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture=/tmp/ritmo120.wav', '--autoplay-policy=no-user-gesture-required'])
    ctx, pg, e0 = nuovo(b, False); pg.goto(URL); pg.wait_for_timeout(3000)
    spento = pg.evaluate('window.__gum||0'); ctx.close()
    ctx, pg, e1 = nuovo(b, True); pg.goto(URL); pg.wait_for_timeout(14000)
    r = pg.evaluate('window.__ritmo ? {bpm: window.__ritmo.bpm, p: window.__ritmo.p} : null'); gum = pg.evaluate('window.__gum||0')
    pg.get_by_role('button', name='Impostazioni').first.click(); pg.wait_for_timeout(700)
    chk = pg.get_by_role('switch', name='Muoviti a tempo con la musica')
    stato_sw = chk.get_attribute('aria-checked') if chk.count() else None
    if chk.count(): chk.click(); pg.wait_for_timeout(1200)
    fermo = pg.evaluate("(window.__tracce||[]).every(t=>t.readyState==='ended')"); dopo = pg.evaluate('typeof window.__ritmo')
    ctx.close()
    print('microfono richiesto da spento:', spento, '· da acceso:', gum, '· ritmo:', r, '· interruttore:', stato_sw, '· tracce ferme dopo lo spegnimento:', fermo, '· __ritmo dopo:', dopo, '· errori:', e0 + e1)
    ok = spento == 0 and gum == 1 and r and r['bpm'] is not None and abs(r['bpm'] - 120) <= 4 and stato_sw == 'true' and fermo and dopo == 'undefined' and not (e0 + e1)
    print('ESITO:', 'OK' if ok else 'FALLITO'); sys.exit(0 if ok else 1)
