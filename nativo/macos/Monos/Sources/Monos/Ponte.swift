import AppKit
import WebKit

/// Chi riceve i messaggi della pagina (`window.webkit.messageHandlers.monos.postMessage`): il messaggio e la pagina che lo manda.
typealias Ricevi = ([String: Any], WKWebView) -> Void

/// Serve per dare al WKWebView un gestore prima che la finestra esista; tiene il vero gestore «debole», altrimenti le finestre non si liberano mai.
final class ContenitoreGestore: NSObject, WKScriptMessageHandler {
    weak var vero: WKScriptMessageHandler?
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { vero?.userContentController(c, didReceive: m) }
}

enum Pagina {
    /// Configurazione comune: ponte «monos» e i dati salvati iniettati prima che la pagina parta (`window.__monosIniziale`).
    static func configurazione(gestore: WKScriptMessageHandler) -> WKWebViewConfiguration {
        let conf = WKWebViewConfiguration()
        conf.mediaTypesRequiringUserActionForPlayback = []      // suoni del Workspace
        conf.userContentController.add(gestore, name: "monos")
        conf.userContentController.addUserScript(scriptDati())
        return conf
    }

    static func scriptDati() -> WKUserScript {
        WKUserScript(source: "window.__monosIniziale = \(Dati.json(Dati.leggi()));", injectionTime: .atDocumentStart, forMainFrameOnly: true)
    }

    /// Rimette i dati aggiornati: valgono per la prossima volta che la pagina si ricarica.
    static func aggiornaDati(_ web: WKWebView) {
        let u = web.configuration.userContentController
        u.removeAllUserScripts()
        u.addUserScript(scriptDati())
    }
}

/// Finestra trasparente, senza bordi, che non ruba il focus e sta sopra le altre: contiene la pagina del Workspace in modo overlay.
/// Schema ripreso (con parole e codice nostri) dai pannelli di Coucou: NSPanel borderless + nonactivating, livello alto,
/// su tutti gli spazi, ignoresMouseEvents attivo finché il puntatore non è sopra qualcosa da toccare.
final class PannelloWeb: NSPanel, WKScriptMessageHandler {
    let web: WKWebView
    private let ricevi: Ricevi
    private let ponte = ContenitoreGestore()

    init(frame: NSRect, livello: NSWindow.Level, url: URL, ricevi: @escaping Ricevi) {
        self.ricevi = ricevi
        web = WKWebView(frame: NSRect(origin: .zero, size: frame.size), configuration: Pagina.configurazione(gestore: ponte))
        super.init(contentRect: frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        ponte.vero = self
        backgroundColor = .clear
        isOpaque = false
        hasShadow = false
        level = livello
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]
        hidesOnDeactivate = false
        isReleasedWhenClosed = false
        ignoresMouseEvents = true
        web.setValue(false, forKey: "drawsBackground")           // fondo della pagina trasparente
        if #available(macOS 12.0, *) { web.underPageBackgroundColor = .clear }
        web.autoresizingMask = [.width, .height]
        contentView = web
        web.load(URLRequest(url: url))
    }

    override var canBecomeKey: Bool { true }     // serve per scrivere nel fumetto del compagno
    override var canBecomeMain: Bool { false }
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let d = m.body as? [String: Any] else { return }
        if (d["t"] as? String) == "cattura", let v = d["v"] as? Bool { ignoresMouseEvents = !v }   // la pagina dice quando il puntatore è sul MONOS
        ricevi(d, web)
    }

    func js(_ codice: String) { web.evaluateJavaScript(codice, completionHandler: nil) }
}
