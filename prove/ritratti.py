"""Foglio di controllo dei ritratti (testa, visiera, corpo) dal modello vero. Richiede `npx vite --port 4190`."""
import base64
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1000, 'height': 700}); err = []
    pg.on('pageerror', lambda e: err.append(str(e))); pg.on('console', lambda m: err.append(m.text) if m.type in ('error','warning') else None)
    pg.goto('http://127.0.0.1:4190/'); pg.wait_for_timeout(500)
    url = pg.evaluate("""async () => {
      const m = await import('/src/monos3d.ts')
      const C = [{tuta:'#0B55F0'},{tuta:'#E01A2E'},{tuta:'#12A86B'},{tuta:'#F3F0F8'}]
      const occ = ['naturale','felice','arrabbiato','curioso']
      const o = document.createElement('canvas'); o.width = 1000; o.height = 700
      const x = o.getContext('2d'); x.fillStyle = '#e8eefc'; x.fillRect(0,0,o.width,o.height)
      for (let i=0;i<4;i++) {
        const t = await m.ritratto(C[i],occ[i],'testa',240); x.drawImage(t, i*250, 0, 240, 240)
        const v = await m.ritratto(C[i],occ[i],'visiera',120); x.drawImage(v, i*250, 250, 240, 120)
        const a = await m.creaAttore(C[i]); a.yaw = 0.6; a.posa(['riposo','parla','saluto','cammina'][i],0); a.avanza(0.4); a.occhi(occ[i])
        const cv = document.createElement('canvas'); cv.width = cv.height = 320; a.disegna(cv.getContext('2d'),320,320,'corpo'); x.drawImage(cv, i*250, 380, 250, 250*1)
      }
      return o.toDataURL('image/png')
    }""")
    open('/tmp/ritratti.png', 'wb').write(base64.b64decode(url.split(',')[1])); print(err[:5] or 'ok'); b.close()
