import AppKit
import WebKit

/// La finestra dell'app: il Workspace, come sul telefono ma su Mac. Chiuderla non chiude Monos: il compagno resta.
final class FinestraApp: NSWindow, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let web: WKWebView
    private let ricevi: Ricevi
    private let ponte = ContenitoreGestore()

    init(url: URL, ricevi: @escaping Ricevi) {
        self.ricevi = ricevi
        web = WKWebView(frame: .zero, configuration: Pagina.configurazione(gestore: ponte))
        super.init(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        ponte.vero = self
        title = "Monos"
        minSize = NSSize(width: 420, height: 560)
        isReleasedWhenClosed = false
        setFrameAutosaveName("MonosFinestra")
        center()
        web.navigationDelegate = self
        web.uiDelegate = self
        web.autoresizingMask = [.width, .height]
        contentView = web
        web.load(URLRequest(url: url))
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        if let d = m.body as? [String: Any] { ricevi(d, web) }
    }

    func js(_ codice: String) { web.evaluateJavaScript(codice, completionHandler: nil) }

    // MARK: collegamenti e file

    /// I link esterni si aprono nel browser, non dentro l'app.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = navigationAction.request.url, u.scheme == "http" || u.scheme == "https" { NSWorkspace.shared.open(u) }
        return nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if navigationAction.shouldPerformDownload { decisionHandler(.download); return }
        // dentro l'app solo il nostro indirizzo locale; il resto va nel browser
        if let u = navigationAction.request.url, navigationAction.navigationType == .linkActivated, let h = u.host, h != "127.0.0.1", h != "localhost" {
            NSWorkspace.shared.open(u); decisionHandler(.cancel); return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(navigationResponse.canShowMIMEType ? .allow : .download)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    /// «Esporta» dei MONOS: salva dove sceglie l'utente.
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let p = NSSavePanel()
        p.nameFieldStringValue = suggestedFilename
        p.begin { r in completionHandler(r == .OK ? p.url : nil) }
    }

    /// «Importa»: il selettore di file della pagina.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let p = NSOpenPanel()
        p.allowsMultipleSelection = parameters.allowsMultipleSelection
        p.canChooseDirectories = false
        p.begin { r in completionHandler(r == .OK ? p.urls : nil) }
    }
}
