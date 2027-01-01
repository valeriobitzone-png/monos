from playwright.sync_api import sync_playwright
import json
U = 'http://127.0.0.1:4174/'
out = 'prove/schermate/'
errori = []
SEME = json.dumps([
  {"nome": "Prova A", "tuta": "#39D6FF", "secondo": "#141414", "visiera": "#0B0D12", "occhi": "felice", "carattere": "Calmo", "collegamento": "hermes"},
  {"nome": "Prova B", "tuta": "#FF9A3C", "secondo": "#F5F5F5", "visiera": "#1E3A8A", "occhi": "curioso", "carattere": "Giocoso", "collegamento": "nessuno"},
])
def clic(pg, nome):
    pg.get_by_role('button', name=nome, exact=True).last.click()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    for nome, (w, h, mobile) in {'tel': (390, 844, True), 'desk': (1440, 900, False)}.items():
        for tema in ('chiaro', 'scuro'):
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile)
            pg = ctx.new_page()
            pg.on('console', lambda m: errori.append(f'{nome} console {m.type}: {m.text}') if m.type in ('error', 'warning') else None)
            pg.on('pageerror', lambda e: errori.append(f'{nome} pageerror: {e}'))
            imp = json.dumps({'tema': tema, 'introduzione': nome == 'desk' and tema == 'chiaro'})
            pg.add_init_script(f"if(!localStorage.getItem('mono.monos.v1')){{localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); localStorage.setItem('mono.ws.impostazioni.v1', {json.dumps(imp)});}}")
            pg.goto(U); pg.wait_for_selector('h1')
            if nome == 'desk' and tema == 'chiaro':
                pg.wait_for_timeout(1900); pg.screenshot(path=f'{out}desk_0_intro_notch.png')
                pg.wait_for_timeout(2300)
            pg.wait_for_timeout(700)
            pre = f'{nome}_{tema}_'
            pg.screenshot(path=f'{out}{pre}1_oggi.png')
            pg.locator('button.bordo-luce').first.click(); pg.wait_for_selector('[role=dialog]'); pg.wait_for_timeout(400)
            pg.screenshot(path=f'{out}{pre}2_approva.png')
            pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
            clic(pg, 'Chat'); pg.wait_for_selector('h1:has-text("Chat")'); pg.wait_for_timeout(900)
            pg.screenshot(path=f'{out}{pre}3_chat_elenco.png')
            pg.get_by_role('button', name='Prova A').first.click(); pg.wait_for_timeout(500)
            pg.screenshot(path=f'{out}{pre}4_chat_monos.png')
            if tema == 'chiaro':
                pg.get_by_role('button', name='Modifica', exact=True).last.click(); pg.wait_for_selector('[role=dialog]'); pg.wait_for_timeout(400)
                pg.screenshot(path=f'{out}{pre}5_editor.png')
                pg.keyboard.press('Escape'); pg.wait_for_timeout(150)
            clic(pg, 'Progetti'); pg.wait_for_selector('h1:has-text("Progetti")'); pg.wait_for_timeout(700)
            pg.screenshot(path=f'{out}{pre}6_progetti.png')
            pg.get_by_role('button', name='Progetto di prova 2').first.click(); pg.wait_for_timeout(500)
            pg.screenshot(path=f'{out}{pre}7_progetto.png')
            clic(pg, 'Libreria'); pg.wait_for_selector('h1:has-text("Libreria")'); pg.wait_for_timeout(700)
            pg.screenshot(path=f'{out}{pre}8_libreria.png')
            if mobile:
                clic(pg, 'Altro'); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}{pre}9_altro.png')
                clic(pg, 'Impostazioni')
            else:
                clic(pg, 'Studio'); pg.wait_for_timeout(400); pg.screenshot(path=f'{out}{pre}9_studio.png')
                clic(pg, 'Impostazioni')
            pg.wait_for_selector('h1:has-text("Impostazioni")'); pg.wait_for_timeout(400)
            pg.screenshot(path=f'{out}{pre}A_impostazioni.png')
            ctx.close()
    b.close()
errori = [e for e in errori if 'Failed to load resource' not in e]
print('\n'.join(errori) or 'nessun errore in console')
raise SystemExit(1 if errori else 0)
