"""Lo stesso MONOS su due dispositivi (Mac largo + telefono) collegati allo stesso nucleo: chat scritta da una parte, letta dall'altra.
Richiede vite preview 4174, finto_hermes (8642, chiave prova123) e nucleo_prova.mjs (47830, codice prova-codice)."""
import json
from playwright.sync_api import sync_playwright
U = 'http://127.0.0.1:4174/'; NUCLEO = 'http://127.0.0.1:47830'; COD = 'prova-codice'; out = 'prove/schermate/'
SEME = json.dumps([{"id": "m-prova", "nome": "Prova A", "tuta": "#0B55F0", "occhi": "felice", "carattere": "Calmo", "collegamento": "hermes"}])
ris = []
def verifica(nome, cond):
    ris.append(bool(cond)); print(('OK  ' if cond else 'KO  ') + nome)
def testi(pg): return pg.locator('[data-slot=bubble-content]').all_inner_texts()
def apri(b, w, h, mobile):
    pg = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1, is_mobile=mobile, has_touch=mobile).new_page()
    pg.add_init_script(f"if(!localStorage.getItem('mono.monos.v1')) localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({{tema:'chiaro',introduzione:false,suoni:false,vibrazioni:false}}))")
    pg.goto(U); return pg
def impostazioni(pg, mobile):
    if mobile: pg.get_by_role('button', name='Altro', exact=True).last.click()
    pg.get_by_role('button', name='Impostazioni').last.click()
def chat(pg):
    pg.get_by_role('button', name='Chat', exact=True).last.click(); pg.get_by_role('button', name='Prova A').first.click()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    mac = apri(b, 1440, 900, False); tel = apri(b, 390, 844, True)
    for pg, m in ((mac, False), (tel, True)):
        impostazioni(pg, m)
        pg.fill('#url', 'http://127.0.0.1:8642'); pg.fill('#chiave', 'prova123'); pg.get_by_role('button', name='Prova il collegamento').click()
        pg.fill('#sync-url', NUCLEO); pg.fill('#sync-codice', 'sbagliato'); pg.get_by_role('button', name='Collega', exact=True).click(); pg.wait_for_timeout(1200)
    verifica('codice sbagliato: lo dice', 'non accettato' in ' '.join(tel.locator('[role=status]').all_inner_texts()).lower() or 'non accettato' in tel.locator('body').inner_text().lower())
    for pg in (mac, tel):
        pg.fill('#sync-codice', COD); pg.get_by_role('button', name='Collega', exact=True).click(); pg.wait_for_timeout(1500)
    verifica('codice giusto: collegati entrambi', mac.get_by_text('Collegato', exact=True).count() >= 1 and tel.get_by_text('Collegato', exact=True).count() >= 1)
    chat(mac); chat(tel)
    mac.fill('#messaggio', 'Ciao dal Mac'); mac.get_by_role('button', name='Invia').click(); mac.wait_for_timeout(3000); tel.wait_for_timeout(3000)
    verifica('Mac → telefono: il messaggio e la risposta arrivano', 'Ciao dal Mac' in ' '.join(testi(tel)) and len(testi(tel)) == 2)
    tel.fill('#messaggio', 'E questo dal telefono'); tel.get_by_role('button', name='Invia').click(); tel.wait_for_timeout(3000); mac.wait_for_timeout(3000)
    a, t = testi(mac), testi(tel)
    verifica('telefono → Mac: stessa conversazione di 4 messaggi su entrambi', a == t and len(a) == 4)
    mac.screenshot(path=out + 'sync_mac.png'); tel.screenshot(path=out + 'sync_telefono.png')
    tel.reload(); chat(tel); tel.wait_for_timeout(2000)
    verifica('telefono ricaricato: la chat torna dal nucleo', len(testi(tel)) == 4)
    b.close()
print('\nRISULTATO', sum(ris), '/', len(ris)); raise SystemExit(0 if all(ris) else 1)
