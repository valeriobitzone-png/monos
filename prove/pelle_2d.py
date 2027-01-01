"""Pelle dei MONOS nel 2D: ritratti dei 6 colori del riferimento (Pearl White, Electric Blue, Vivid Violet, Emerald Green, Warm Amber, Coral Red).
Richiede vite dev su 4175. Salva prove/schermate/pelle_2d.png (striscia) e controlla che la ricetta sia caricata."""
import json, sys
from playwright.sync_api import sync_playwright
COL = [('Pearl', '#F3F0F8'), ('Electric', '#0B55F0'), ('Violet', '#7B35E6'), ('Emerald', '#12A86B'), ('Amber', '#F58A14'), ('Coral', '#EE2F7E')]
MONOS = [{"id": f"m{i}", "nome": n, "tuta": h, "occhi": "naturale", "carattere": "Calmo", "collegamento": "nessuno"} for i, (n, h) in enumerate(COL)]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    ctx = b.new_context(viewport={'width': 1200, 'height': 520})
    ctx.add_init_script(f"localStorage.setItem('mono.monos.v1', {json.dumps(json.dumps(MONOS))});localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({{tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false}}));")
    pg = ctx.new_page(); err = []; pg.on('pageerror', lambda e: err.append(str(e)))
    pg.goto('http://127.0.0.1:4175/'); pg.wait_for_timeout(1000)
    r = pg.evaluate("""async () => {
      const m = await import('/src/monos3d.ts');
      const row = document.createElement('div'); row.style.cssText='position:fixed;inset:0;background:#EEEDF7;display:flex;gap:6px;align-items:flex-end;padding:10px;z-index:99999';
      document.body.appendChild(row);
      for (const h of %s) {
        const a = await m.creaAttore({tuta: h}); a.occhi('naturale'); a.poniA('riposo', 0.2); a.yaw = 0.35;
        const cv = document.createElement('canvas'); cv.width = 190; cv.height = 460; cv.style.cssText = 'width:190px;height:460px';
        a.disegna(cv.getContext('2d'), 190, 460, 'corpo'); row.appendChild(cv);
      }
      return row.children.length }""" % json.dumps([h for _, h in COL]))
    pg.wait_for_timeout(500); pg.screenshot(path='prove/schermate/pelle_2d.png')
    print('ritratti:', r, 'errori:', err[:2]); b.close()
