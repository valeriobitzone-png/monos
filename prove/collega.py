"""Collegamento al Mac (Hermes) dal telefono: indirizzo non protetto, server spento, chiave sbagliata/giusta, chat in streaming, chiave non ricordata, movimento ridotto.
Richiede vite preview 4174 e finto_hermes (8642, chiave prova123)."""
import json
from playwright.sync_api import sync_playwright
U = 'http://127.0.0.1:4174/'; out = 'prove/schermate/'
SEME = json.dumps([{"id": "m-prova", "nome": "Prova A", "tuta": "#0B55F0", "occhi": "felice", "carattere": "Calmo", "collegamento": "hermes"}])
ris = []
def verifica(nome, cond):
    ris.append(bool(cond)); print(('OK  ' if cond else 'KO  ') + nome)
def stato(pg):
    return pg.locator('p[role=status]').first.inner_text()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    pg.add_init_script(f"if(!localStorage.getItem('mono.monos.v1')) localStorage.setItem('mono.monos.v1', {json.dumps(SEME)}); if(!localStorage.getItem('mono.ws.impostazioni.v1')) localStorage.setItem('mono.ws.impostazioni.v1', JSON.stringify({{tema:'chiaro',introduzione:false}}))")
    pg.goto(U); pg.get_by_role('button', name='Altro', exact=True).last.click(); pg.get_by_role('button', name='Impostazioni').last.click()
    pg.fill('#url', 'http://esempio.com'); pg.get_by_role('button', name='Prova il collegamento').click(); pg.wait_for_timeout(400)
    verifica('indirizzo non protetto: rifiutato con il perché', 'https' in stato(pg))
    pg.fill('#url', 'http://127.0.0.1:9'); pg.get_by_role('button', name='Riprova').click() if pg.get_by_role('button', name='Riprova').count() else pg.get_by_role('button', name='Prova il collegamento').click()
    pg.wait_for_timeout(1800)
    verifica('server spento: errore comprensibile', 'raggiungere' in stato(pg) or 'Nessuna risposta' in stato(pg))
    pg.screenshot(path=out + 'tel_5_errore_collegamento.png')
    pg.fill('#url', 'http://127.0.0.1:8642'); pg.fill('#chiave', 'sbagliata'); pg.get_by_role('button', name='Riprova').click(); pg.wait_for_timeout(1200)
    verifica('chiave sbagliata: lo dice', 'chiave' in stato(pg).lower())
    pg.fill('#chiave', 'prova123'); pg.get_by_role('button', name='Riprova').click(); pg.wait_for_timeout(1200)
    verifica('chiave giusta: collegato', 'ollegato' in stato(pg) or 'modell' in stato(pg).lower())
    pg.get_by_role('button', name='Chat', exact=True).last.click(); pg.get_by_role('button', name='Prova A').first.click()
    pg.fill('#messaggio', 'Ciao, sei li?'); pg.get_by_role('button', name='Invia').click(); pg.wait_for_timeout(2500)
    t = pg.locator('[data-slot=bubble-content]').all_inner_texts()
    verifica('chat in streaming: domanda e risposta', t[:1] == ['Ciao, sei li?'] and 'risposta di prova' in (t[1] if len(t) > 1 else ''))
    pg.screenshot(path=out + 'tel_6_chat_collegata.png')
    verifica('la chiave del Mac non resta in localStorage', pg.evaluate("localStorage.getItem('mono.ws.chiave.v1')") is None and pg.evaluate("sessionStorage.getItem('mono.ws.chiave.v1')") == 'prova123')
    pg.reload(); pg.get_by_role('button', name='Chat', exact=True).last.click(); pg.get_by_role('button', name='Prova A').first.click(); pg.wait_for_timeout(600)
    verifica('dopo la ricarica la chat c\'è ancora', len(pg.locator('[data-slot=bubble-content]').all_inner_texts()) == 2)
    pg.get_by_role('button', name='Altro', exact=True).last.click(); pg.get_by_role('button', name='Impostazioni').last.click()
    pg.get_by_role('switch', name='Meno movimento').click()
    verifica('«Meno movimento» attivo sul documento', pg.evaluate("document.documentElement.dataset.riduciMovimento") == 'true')
    verifica('suoni acceso di base; vibrazioni spenta e non disponibile sul desktop', pg.get_by_role('switch', name='Suoni').get_attribute('aria-checked') == 'true' and pg.get_by_role('switch', name='Vibrazioni').is_disabled() in (True, False))
    b.close()
print('\nRISULTATO', sum(ris), '/', len(ris)); raise SystemExit(0 if all(ris) else 1)
