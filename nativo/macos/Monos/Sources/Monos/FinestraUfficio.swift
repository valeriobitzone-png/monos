import AppKit
import WebKit

/// La finestra dell'Ufficio 3D (l'app `mono-ui`, aperta dalla porta nel Workspace).
/// Se l'indirizzo è su questo Mac o su Tailscale, alla pagina arrivano il nucleo e il suo codice (`window.__monosNucleo`):
/// la chat e lo stato degli agenti dell'Ufficio finiscono nello stesso registro di app e telefono.
/// A un indirizzo qualunque (internet) il codice NON si dà.
final class FinestraUfficio: NSWindow, WKUIDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    let web: WKWebView
    private(set) var indirizzo: URL
    /// Messaggi dalla pagina dell'Ufficio (solo da un indirizzo fidato: questo Mac o Tailscale).
    var suMessaggio: (([String: Any]) -> Void)?

    /// Vero se l'host è questo Mac o Tailscale: solo lì ci si fida abbastanza da dare il codice.
    static func fidato(_ u: URL) -> Bool {
        guard let h = u.host?.lowercased() else { return false }
        return h == "127.0.0.1" || h == "localhost" || h == "::1" || Rete.eTailscale(h)
    }

    /// Allo script di partenza della pagina: il nucleo (indirizzo + codice) e l'elenco dei MONOS veri dell'app. Solo se l'indirizzo è di questo Mac o Tailscale.
    private static func copioni(_ url: URL, nucleo: (base: String, codice: String)?, monos: Any?, bracci: Any? = nil) -> [WKUserScript] {
        guard FinestraUfficio.fidato(url) else { return [] }
        var out: [WKUserScript] = []
        if let n = nucleo, let d = try? JSONSerialization.data(withJSONObject: ["base": n.base, "codice": n.codice]), let js = String(data: d, encoding: .utf8) {
            out.append(WKUserScript(source: "window.__monosNucleo = \(js);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        if let m = monos as? [Any], JSONSerialization.isValidJSONObject(m), let d = try? JSONSerialization.data(withJSONObject: m), let js = String(data: d, encoding: .utf8) {
            out.append(WKUserScript(source: "window.__monosElenco = \(js);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        // i bracci creati nell'app: lista vuota = nessun braccio in scena (l'Ufficio mostra solo quelli creati)
        if let b = bracci as? [Any], JSONSerialization.isValidJSONObject(b), let d = try? JSONSerialization.data(withJSONObject: b), let js = String(data: d, encoding: .utf8) {
            out.append(WKUserScript(source: "window.__bracciElenco = \(js);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        return out
    }

    /// I MONOS dell'app sono cambiati (nome, colore, occhi…): l'Ufficio riparte con l'elenco nuovo.
    func aggiorna(nucleo: (base: String, codice: String)?, monos: Any?, bracci: Any? = nil) {
        let c = web.configuration.userContentController
        c.removeAllUserScripts()
        for s in FinestraUfficio.copioni(indirizzo, nucleo: nucleo, monos: monos, bracci: bracci) { c.addUserScript(s) }
        web.reload()
    }

    init(url: URL, nucleo: (base: String, codice: String)?, monos: Any? = nil, bracci: Any? = nil) {
        indirizzo = url
        let conf = WKWebViewConfiguration()
        conf.mediaTypesRequiringUserActionForPlayback = []
        for s in FinestraUfficio.copioni(url, nucleo: nucleo, monos: monos, bracci: bracci) { conf.userContentController.addUserScript(s) }
        let contenitore = ContenitoreGestore()
        conf.userContentController.add(contenitore, name: "monosUfficio")
        web = WKWebView(frame: .zero, configuration: conf)
        super.init(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        title = "Ufficio 3D · Monos"
        minSize = NSSize(width: 800, height: 560)
        isReleasedWhenClosed = false
        setFrameAutosaveName("MonosUfficio")
        center()
        contenitore.vero = self
        web.uiDelegate = self
        web.navigationDelegate = self
        web.autoresizingMask = [.width, .height]
        contentView = web
        web.load(URLRequest(url: url))
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.name == "monosUfficio", FinestraUfficio.fidato(indirizzo), let corpo = m.body as? [String: Any] else { return }
        suMessaggio?(corpo)
    }

    /// Microfono per la voce dell'Ufficio: solo se la pagina sta su questo Mac.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == "127.0.0.1" || origin.host == "localhost" ? .grant : .deny)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = navigationAction.request.url, u.scheme == "http" || u.scheme == "https" { NSWorkspace.shared.open(u) }
        return nil
    }
}

/// Controlla che l'Ufficio risponda, prima di aprire una finestra sul vuoto.
enum SondaUfficio {
    static func raggiungibile(_ url: URL, fine: @escaping (Bool, String?) -> Void) {
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 2.5)
        r.httpMethod = "GET"
        URLSession.shared.dataTask(with: r) { _, resp, err in
            DispatchQueue.main.async {
                if let h = resp as? HTTPURLResponse, (200..<400).contains(h.statusCode) { fine(true, nil) }
                else if let h = resp as? HTTPURLResponse { fine(false, "L’Ufficio ha risposto con errore \(h.statusCode).") }
                else { fine(false, "L’Ufficio non risponde su \(url.host ?? "")\(url.port.map { ":\($0)" } ?? ""). Avvialo sul Mac e riprova.") }
                _ = err
            }
        }.resume()
    }
}
