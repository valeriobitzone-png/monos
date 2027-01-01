import AppKit
import WebKit

/// Il browser del compagno: una finestra sua, visibile, che il compagno legge e usa a comando (apri, leggi, clicca, scrivi).
/// Le regole sono ricontrollate qui, a prescindere dalla pagina: mai password o campi sensibili, i clic delicati solo con il consenso già dato.
/// Il sito è un normale WKWebView con la memoria di navigazione di Monos: se ti accedi tu, resta acceso per questo browser.
final class FinestraBrowser: NSWindow, WKNavigationDelegate {
    let web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
    private var attesa: (([String: Any]) -> Void)?
    private var scadenza: Timer?

    init() {
        super.init(contentRect: NSRect(x: 0, y: 0, width: 1000, height: 720), styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
        title = "Browser di Monos"
        isReleasedWhenClosed = false
        web.navigationDelegate = self
        web.autoresizingMask = [.width, .height]
        contentView = web
        center()
    }

    private func chiudi(_ r: [String: Any]) { scadenza?.invalidate(); let f = attesa; attesa = nil; f?(r) }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { chiudi(["ok": true, "url": w.url?.absoluteString ?? "", "titolo": w.title ?? ""]) }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { chiudi(["ok": false, "errore": "Pagina non caricata: \(e.localizedDescription)"]) }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { chiudi(["ok": false, "errore": "Pagina non caricata: \(e.localizedDescription)"]) }
    /// Solo http/https: nessun file:, nessun javascript: da un link.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let s = a.request.url?.scheme?.lowercased() ?? ""
        decisionHandler(s == "http" || s == "https" || s == "about" ? .allow : .cancel)
    }

    func esegui(_ op: [String: Any], fine: @escaping ([String: Any]) -> Void) {
        switch op["op"] as? String {
        case "apri":
            guard let t = op["url"] as? String, let url = Controllo.urlSicuro(t) else { return fine(["ok": false, "errore": "Indirizzo non sicuro."]) }
            makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
            attesa = fine
            scadenza = Timer.scheduledTimer(withTimeInterval: 20, repeats: false) { [weak self] _ in self?.chiudi(["ok": false, "errore": "La pagina non risponde."]) }
            web.load(URLRequest(url: url))
        case "leggi":
            web.evaluateJavaScript(FinestraBrowser.scriptLeggi) { r, e in
                if let s = r as? String, let d = s.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d) { fine(["ok": true, "dati": o]) }
                else { fine(["ok": false, "errore": e?.localizedDescription ?? "Non riesco a leggere la pagina."]) }
            }
        case "clicca":
            guard let i = op["i"] as? Int else { return fine(["ok": false, "errore": "Elemento mancante."]) }
            let ok = op["consenso"] as? Bool == true
            web.evaluateJavaScript("(\(FinestraBrowser.scriptClicca))(\(i), \(ok ? "true" : "false"))") { r, e in
                fine(["ok": (r as? String) == "ok", "errore": (r as? String) == "ok" ? "" : ((r as? String) ?? e?.localizedDescription ?? "Clic non riuscito.")])
            }
        case "scrivi":
            guard let i = op["i"] as? Int, let t = op["testo"] as? String, t.count <= 200 else { return fine(["ok": false, "errore": "Dati mancanti."]) }
            let lit = Dati.json(["t": t])
            web.evaluateJavaScript("(\(FinestraBrowser.scriptScrivi))(\(i), \(lit).t)") { r, e in
                fine(["ok": (r as? String) == "ok", "errore": (r as? String) == "ok" ? "" : ((r as? String) ?? e?.localizedDescription ?? "Scrittura non riuscita.")])
            }
        default: fine(["ok": false, "errore": "Operazione sconosciuta."])
        }
    }

    // MARK: script nella pagina (le stesse regole di src/compagno/browser.ts)

    private static let segreto = "/(password|passwd|pwd|cvv|cvc|carta|card|iban|codice fiscale|fiscal|ssn|pin\\b|otp|verifica|segret|secret|token)/i"
    private static let delicato = "/(acquist|compra|paga|ordina|conferma|invia|manda|pubblica|elimina|cancella|accedi|login|entra|registrati|iscriviti|abbonati|installa|scarica|autorizza|consenti)/i"
    private static let comune = """
    const segreto = \(segreto), delicato = \(delicato);
    const etichetta = (e) => (e.getAttribute('aria-label') || (e.labels && e.labels[0] && e.labels[0].innerText) || e.placeholder || e.innerText || e.value || e.name || e.title || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
    const sens = (e) => { const t = (e.type || '').toLowerCase(), ac = e.getAttribute('autocomplete') || ''; return t === 'password' || /^cc-|one-time-code|current-password|new-password/i.test(ac) || segreto.test(etichetta(e) + ' ' + (e.name || '')); };
    const invia = (e) => (((e.type || '').toLowerCase() === 'submit' && !!e.form) || delicato.test(etichetta(e)));
    """
    static let scriptLeggi = """
    (() => { \(comune)
      const sel = 'a[href],button,input,select,textarea,[role=button],[role=link]';
      const els = [...document.querySelectorAll(sel)].filter(e => e.offsetParent !== null && e.type !== 'hidden').slice(0, 60);
      const elementi = els.map((e, i) => { e.dataset.monoI = i; const s = sens(e);
        return { i, tag: e.tagName.toLowerCase(), tipo: (e.type || e.getAttribute('role') || '').toLowerCase(), etichetta: etichetta(e), ...(s ? { sensibile: true } : (e.value && e.tagName !== 'BUTTON' ? { valore: String(e.value).slice(0, 60) } : {})), ...(invia(e) ? { invia: true } : {}) }; });
      return JSON.stringify({ url: location.href, titolo: document.title, testo: (document.body.innerText || '').slice(0, 5000), elementi });
    })()
    """
    static let scriptClicca = """
    function(i, consenso) { \(comune)
      const e = document.querySelector('[data-mono-i="' + i + '"]'); if (!e) return 'Elemento non trovato: rileggi la pagina.';
      if (sens(e)) return 'Elemento sensibile: lo fai tu.';
      if (invia(e) && !consenso) return 'Clic delicato: serve il tuo consenso.';
      e.scrollIntoView({ block: 'center' }); e.click(); return 'ok'; }
    """
    static let scriptScrivi = """
    function(i, testo) { \(comune)
      const e = document.querySelector('[data-mono-i="' + i + '"]'); if (!e) return 'Elemento non trovato: rileggi la pagina.';
      if (sens(e)) return 'Campo sensibile (password, carta, codice): lo scrivi tu.';
      if (e.tagName === 'SELECT') { const o = [...e.options].find(o => o.text.trim().toLowerCase() === testo.trim().toLowerCase()); if (!o) return 'Opzione non trovata.'; e.value = o.value; }
      else if (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA') { const p = e.tagName === 'INPUT' ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype; Object.getOwnPropertyDescriptor(p, 'value').set.call(e, testo); }
      else return 'Non è un campo.';
      e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return 'ok'; }
    """
}
