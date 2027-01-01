import AppKit
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate {
    private var server: ServerStatico?
    private var serverRete: ServerStatico?
    private let nucleo = NucleoMono()
    private let vault = VaultMono()
    private let programmi = ProgrammiMac()
    private var cartellaWeb: URL?
    private var rete = Rete.leggi()
    private var erroreRete: String?
    private var ipLegato: String?
    private var firmaRete = ""
    private var ufficio: FinestraUfficio?
    private var ultimeFinestreUfficio: [FinestraMac] = []
    private var ultimoInvioUfficio = Date.distantPast
    private var base: URL!
    private var finestra: FinestraApp!
    private var compagno: PannelloWeb?
    private var dati = Dati.leggi()
    private var sonda: Timer?
    private var giri = 0
    private var ultimeFinestre: [FinestraMac] = []
    private let statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private var vociMenuCompagno: NSMenuItem?
    private var voceArresto: NSMenuItem?
    private var browser: FinestraBrowser?
    private let scorciatoia = ScorciatoiaArresto()
    /// L'arresto resta anche dopo un riavvio: si toglie solo con una richiesta esplicita (menu «Riprendi» o impostazioni).
    private var arrestato = UserDefaults.standard.bool(forKey: "monos.arresto")
    private var ultimoContesto: NSDictionary?
    private var ultimaMusica = false
    private var ultimoInattivo = 0

    // MARK: avvio

    func applicationDidFinishLaunching(_ n: Notification) {
        guard let url = trovaBase() else { return }
        base = url
        creaMenuPrincipale()
        creaStatusItem()
        finestra = FinestraApp(url: pagina(""), ricevi: { [weak self] m, w in self?.messaggio(m, da: w) })
        finestra.makeKeyAndOrderFront(nil)
        creaCompagno()
        scorciatoia.installa { [weak self] in self?.impostaArresto(true) }
        // se l'ultima volta era fermo, le pagine lo sanno appena sono pronte
        if arrestato { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.impostaArresto(true) } }
        aggiornaVisibilita()

        let nc = NotificationCenter.default
        for nome in [NSWindow.willCloseNotification, NSWindow.didMiniaturizeNotification, NSWindow.didDeminiaturizeNotification, NSWindow.didBecomeKeyNotification] {
            nc.addObserver(forName: nome, object: finestra, queue: .main) { [weak self] _ in DispatchQueue.main.async { self?.aggiornaVisibilita() } }
        }
        for nome in [NSApplication.didHideNotification, NSApplication.didUnhideNotification] {
            nc.addObserver(forName: nome, object: nil, queue: .main) { [weak self] _ in DispatchQueue.main.async { self?.aggiornaVisibilita() } }
        }
        nc.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [weak self] _ in self?.ricostruisci() }
        // 30 volte al secondo: mouse → pagina; ogni terzo giro: finestre del Mac → pagina
        sonda = Timer.scheduledTimer(withTimeInterval: 1.0 / 30.0, repeats: true) { [weak self] _ in self?.passo() }
        // la rete si riallinea da sola se Tailscale cambia indirizzo o parte dopo l'app
        Timer.scheduledTimer(withTimeInterval: 10, repeats: true) { [weak self] _ in self?.controllaRete() }
        if let i = CommandLine.arguments.firstIndex(of: "--prova"), i + 1 < CommandLine.arguments.count { eseguiProva(cartella: CommandLine.arguments[i + 1]) }
    }

    // MARK: prova automatica (per sviluppo: `Monos --prova <cartella>` salva istantanee delle pagine e un resoconto, poi esce)

    private func eseguiProva(cartella: String) {
        // la prova semina MONOS finti nel file condiviso: se ne tiene una copia e si rimette a posto prima di uscire
        let copiaDati = try? Data(contentsOf: Dati.file)
        NotificationCenter.default.addObserver(forName: NSApplication.willTerminateNotification, object: nil, queue: nil) { _ in
            if let c = copiaDati { try? c.write(to: Dati.file, options: .atomic) } else { try? FileManager.default.removeItem(at: Dati.file) }
        }
        let dir = URL(fileURLWithPath: cartella, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var resoconto: [String] = []
        func nota(_ s: String) { resoconto.append(s); print(s) }
        func scatta(_ web: WKWebView, _ nome: String, _ fine: @escaping () -> Void) {
            web.takeSnapshot(with: WKSnapshotConfiguration()) { img, err in
                if let img, let tiff = img.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) {
                    try? png.write(to: dir.appendingPathComponent("\(nome).png")); nota("istantanea \(nome): \(Int(img.size.width))x\(Int(img.size.height))")
                } else { nota("istantanea \(nome) FALLITA: \(err?.localizedDescription ?? "vuota")") }
                fine()
            }
        }
        func ritaglia(_ w: NSWindow, _ nome: String) {
            let id = CGWindowID(w.windowNumber)
            if let cg = CGWindowListCreateImage(.null, .optionIncludingWindow, id, [.boundsIgnoreFraming, .bestResolution]) {
                let rep = NSBitmapImageRep(cgImage: cg)
                if let png = rep.representation(using: .png, properties: [:]) { try? png.write(to: dir.appendingPathComponent("\(nome).png")); nota("finestra \(nome): \(cg.width)x\(cg.height) frame=\(w.frame)") }
            } else { nota("finestra \(nome) FALLITA") }
        }
        func valuta(_ web: WKWebView, _ js: String, _ fine: @escaping (String) -> Void) {
            web.evaluateJavaScript(js) { r, e in fine(e != nil ? "ERRORE \(e!.localizedDescription)" : "\(r ?? "nil")") }
        }
        func dopo(_ s: Double, _ f: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f) }

        dopo(7) { [self] in
            nota("dati.json all'avvio: \(Dati.json(Dati.leggi()))")
            scatta(finestra.web, "1_finestra_oggi") {
                // 2. crea due MONOS nell'archivio della pagina e ricarica: l'app deve passarli al file, al compagno
                let semi = "[{\"nome\":\"Prova A\",\"tuta\":\"#0B55F0\",\"occhi\":\"naturale\",\"carattere\":\"Calmo\",\"collegamento\":\"nessuno\"},{\"nome\":\"Prova B\",\"tuta\":\"#E01A2E\",\"occhi\":\"felice\",\"carattere\":\"Giocoso\",\"collegamento\":\"nessuno\"}]"
                valuta(finestra.web, "localStorage.setItem('mono.monos.v1', JSON.stringify(\(semi))); location.reload(); 'ok'") { r in
                    nota("semina MONOS: \(r)")
                    dopo(6) {
                        nota("dati.json dopo la semina: \(Dati.json(Dati.leggi()))")
                        // un messaggio scritto da «un altro dispositivo» direttamente nel nucleo: la finestra deve ritirarlo da sola
                        if let primo = (Dati.leggi()["monos"] as? [[String: Any]])?.first, let id = primo["id"] as? String {
                            let esito = self.nucleo.aggiungi([["id": "prova-\(UUID().uuidString)", "tipo": "msg", "filo": "\(id)|-", "ruolo": "monos", "testo": "Messaggio arrivato dal nucleo", "ts": Int(Date().timeIntervalSince1970 * 1000), "disp": "altro-dispositivo"]])
                            nota("nucleo: scritto messaggio per \(id) → accettati \(esito.accettati)")
                        }
                        valuta(finestra.web, "[...document.querySelectorAll('nav button')].find(b=>b.textContent.includes('Capacità'))?.click(); 'click'") { r in
                            nota("apri Capacità: \(r)")
                            dopo(3) {
                                valuta(finestra.web, "document.querySelector('main').innerText.slice(0,400)") { t in
                                    nota("schermata Capacità: \(t.replacingOccurrences(of: "\n", with: " | "))")
                                    scatta(finestra.web, "2_finestra_capacita") {
                                      valuta(finestra.web, "[...document.querySelectorAll('nav button')].find(b=>b.textContent.trim().startsWith('Chat'))?.click(); 'click'") { _ in
                                       dopo(2) {
                                        valuta(finestra.web, "[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Prova A'))?.click(); 'click'") { _ in
                                         dopo(3) {
                                          valuta(finestra.web, "document.querySelector('main').innerText.slice(0,300)") { t in
                                           nota("chat di Prova A nella finestra: \(t.replacingOccurrences(of: "\n", with: " | "))")
                                           scatta(finestra.web, "2b_finestra_chat") {
                                        // 3. compagno con i MONOS dell'app
                                        compagno?.orderFrontRegardless()
                                        dopo(8) {
                                            valuta(self.compagno!.web, "document.querySelectorAll('canvas').length + ' canvas, aria: ' + [...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).join(';')") { c in
                                                nota("compagno: \(c)")
                                                ritaglia(self.compagno!, "3b_compagno_finestra"); ritaglia(self.finestra, "1b_app_finestra")
                                                scatta(self.compagno!.web, "3_compagno") {
                                                    dopo(0) {
                                                        // 4. browser del compagno: le regole sui campi e sui clic funzionano in un WebKit vero
                                                        let br = FinestraBrowser()
                                                        br.web.frame = NSRect(x: 0, y: 0, width: 800, height: 600)
                                                        br.web.loadHTMLString("<html><body><label>Email <input id=e type=email></label><input id=p type=password aria-label='Password'><button id=b onclick=\"document.title='cliccato'\">Mostra altro</button><button id=s type=submit onclick=\"document.title='inviato'\">Iscriviti</button></body></html>", baseURL: URL(string: "https://prova.example/"))
                                                        dopo(2) {
                                                            br.esegui(["op": "leggi"]) { r in
                                                                nota("browser leggi: \(Dati.json(r))")
                                                                br.esegui(["op": "scrivi", "i": 0, "testo": "a@b.it"]) { r1 in
                                                                    nota("browser scrivi email: \(r1["ok"] ?? "?")")
                                                                    br.esegui(["op": "scrivi", "i": 1, "testo": "x"]) { r2 in
                                                                        nota("browser scrivi password (deve essere rifiutato): \(r2["ok"] ?? "?") \(r2["errore"] ?? "")")
                                                                        br.esegui(["op": "clicca", "i": 3]) { r3 in
                                                                            nota("browser clic delicato senza consenso (deve essere rifiutato): \(r3["ok"] ?? "?") \(r3["errore"] ?? "")")
                                                                            br.esegui(["op": "clicca", "i": 2]) { r4 in
                                                                                nota("browser clic normale: \(r4["ok"] ?? "?")")
                                                                                valuta(br.web, "document.getElementById('e').value + '|' + document.title") { v in
                                                                                    nota("browser stato pagina: \(v)")
                                                                                    nota("accessibilità concessa: \(Controllo.fidato(chiedi: false)) · gioco in primo piano: \(Controllo.giocoInPrimoPiano())")
                                                                                    // connettori dalla pagina vera: la finestra dell'app chiede quali programmi ci sono, la risposta torna per il ponte
                                                                                    self.finestra.web.evaluateJavaScript("window.__prova = null; window.__monosConnettore = (r) => { window.__prova = JSON.stringify(r) }; window.webkit.messageHandlers.monos.postMessage({t:'connettore', id: 7, op:'scopri'}); 1", completionHandler: nil)
                                                                                    dopo(15) {
                                                                                        valuta(self.finestra.web, "window.__prova || 'nessuna risposta'") { c in
                                                                                            nota("connettori dalla pagina: \(c.prefix(400))")
                                                                                            try? resoconto.joined(separator: "\n").write(to: dir.appendingPathComponent("resoconto.txt"), atomically: true, encoding: .utf8)
                                                                                            NSApp.terminate(nil)
                                                                                        }
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                           }
                                          }
                                         }
                                        }
                                       }
                                      }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    /// Indirizzo del Workspace: server di sviluppo (--url) oppure la dist incorporata servita in locale.
    private func trovaBase() -> URL? {
        if let u = Config.urlSviluppo { return u }
        if let dist = Config.cartellaDist {
            cartellaWeb = dist
            let s = ServerStatico(radice: dist, nucleo: nucleo, vault: vault, programmi: programmi, codice: { [weak self] in self?.rete.codice ?? "" })
            if let porta = s.avvia() {
                server = s
                if rete.attiva { avviaRete() }
                return URL(string: "http://127.0.0.1:\(porta)/")!
            }
            errore("Non riesco ad avviare il server locale dell'app.")
            return nil
        }
        errore("Non trovo il Workspace. Avvia con --url http://127.0.0.1:5174/ oppure metti la cartella dist dentro l'app (crea_app.sh).")
        return nil
    }

    private func errore(_ testo: String) {
        let a = NSAlert(); a.messageText = "Monos"; a.informativeText = testo; a.runModal(); NSApp.terminate(nil)
    }

    private func pagina(_ query: String) -> URL {
        var c = URLComponents(url: base, resolvingAgainstBaseURL: false)!
        c.query = query.isEmpty ? nil : query
        return c.url!
    }

    // MARK: messaggi dalle pagine

    private func messaggio(_ m: [String: Any], da web: WKWebView) {
        switch m["t"] as? String {
        case "monos":
            // l'app ha salvato: file aggiornato e passato al compagno
            let vecchiMonos = dati["monos"], vecchiBracci = dati["bracci"]
            var nuovo = dati
            for k in Dati.chiavi { if let v = m[k] { nuovo[k] = v } }
            guard !NSDictionary(dictionary: nuovo).isEqual(to: dati) else { return }
            dati = nuovo
            Dati.salva(dati)
            // l'Ufficio 3D aperto riparte con i MONOS nuovi
            let ora = (dati["monos"] as? [Any]) ?? [], prima = (vecchiMonos as? [Any]) ?? []
            let braOra = (dati["bracci"] as? [Any]) ?? [], braPrima = (vecchiBracci as? [Any]) ?? []
            if let u = ufficio, !NSArray(array: ora).isEqual(to: prima) || !NSArray(array: braOra).isEqual(to: braPrima) {
                u.aggiorna(nucleo: ("http://127.0.0.1:\(server?.porta ?? 47821)", rete.codice), monos: dati["monos"], bracci: dati["bracci"])
            }
            for p in [compagno].compactMap({ $0 }) {
                Pagina.aggiornaDati(p.web)
                p.js("window.__monosDati && window.__monosDati(\(Dati.json(dati)))")
            }
            aggiornaVisibilita()
        case "rete?":
            inviaRete(a: [web])
        case "rete":
            // di base accesa e solo su Tailscale; qui si spegne, si apre alla rete di casa o si cambia il codice
            if m["rigenera"] as? Bool == true { rete.codice = Rete.nuovoCodice() }
            if let v = m["attiva"] as? Bool { rete.attiva = v }
            if let v = m["soloTailscale"] as? Bool { rete.soloTailscale = v }
            Rete.salva(rete)
            fermaRete()
            if rete.attiva { avviaRete() }
            inviaRete(a: [finestra.web])
        case "arresto":
            // fermare è sempre ammesso da qualunque pagina nostra; riprendere solo dalla finestra dell'app (impostazioni) o dal menu
            let v = m["v"] as? Bool ?? true
            if v || web === finestra.web { impostaArresto(v) }
        case "agisce":
            // il compagno sta usando mouse e tastiera: finché è vero, Esc ferma tutto (solo dal compagno; con l'arresto attivo non serve)
            guard web === compagno?.web else { return }
            scorciatoia.escAttivo((m["v"] as? Bool ?? false) && !arrestato)
        case "macro":
            // un passo alla volta, solo dal compagno; con l'arresto attivo non si esegue nulla, qualunque cosa dica la pagina
            guard web === compagno?.web, let id = m["id"] as? Int, let passo = m["passo"] as? [String: Any] else { return }
            func rispondi(_ ok: Bool, _ errore: String?) {
                var o: [String: Any] = ["id": id, "ok": ok]; if let e = errore { o["errore"] = e }
                web.evaluateJavaScript("window.__monosMacro && window.__monosMacro(\(Dati.json(o)))", completionHandler: nil)
            }
            if arrestato { rispondi(false, "Arresto attivo."); return }
            let r = Controllo.esegui(passo)
            rispondi(r.ok, r.errore)
        case "apri":
            apriFinestra()
        case "ufficio":
            guard web === finestra.web else { return }
            apriUfficio(m["url"] as? String ?? "", a: web)
        case "schermo":
            // solo dal compagno o dall'app, solo su richiesta: la pagina ha già chiesto il consenso; con l'arresto attivo non si guarda nulla
            guard web === compagno?.web || web === finestra.web else { return }
            func rispondiS(_ o: [String: Any]) { web.evaluateJavaScript("window.__monosSchermo && window.__monosSchermo(\(Dati.json(o)))", completionHandler: nil) }
            if arrestato { rispondiS(["errore": "Arresto attivo."]); return }
            let sotto: NSWindow? = (web === compagno?.web ? compagno : finestra)
            guard let sch = sotto?.screen ?? NSScreen.main else { return }
            let r = Schermo.scatta(sotto: sotto, schermo: sch)
            var o: [String: Any] = [:]
            if let i = r.immagine { o["immagine"] = i }
            if let e = r.errore { o["errore"] = e }
            if let q = r.rect { o["rect"] = ["x": q.minX, "y": q.minY, "w": q.width, "h": q.height] }
            if let z = r.img { o["img"] = ["w": z.width, "h": z.height] }
            rispondiS(o)
        case "browser":
            // browser del compagno: stesse regole dei passi di macro (solo compagno, arresto rispettato)
            guard web === compagno?.web, let id = m["id"] as? Int, let op = m["op"] as? [String: Any] else { return }
            func rispondiB(_ o: [String: Any]) { var x = o; x["id"] = id; web.evaluateJavaScript("window.__monosBrowser && window.__monosBrowser(\(Dati.json(x)))", completionHandler: nil) }
            if arrestato { rispondiB(["ok": false, "errore": "Arresto attivo."]); return }
            if browser == nil { browser = FinestraBrowser() }
            browser?.esegui(op) { rispondiB($0) }
        case "stampa":
            // pacchetto 3MF dallo Studio: salvato in Documenti e aperto in Bambu Studio. Solo dalla finestra dell'app, su richiesta dell'utente.
            guard web === finestra.web, let id = m["id"] as? Int, let nome = m["nome"] as? String, let b64 = m["b64"] as? String else { return }
            var o: [String: Any] = ["id": id]
            let r = Stampa.salvaEApri(nome: nome, base64: b64)
            o["ok"] = r.ok; if let e = r.errore { o["errore"] = e }; if let p = r.percorso { o["percorso"] = p }; o["aperto"] = r.aperto
            web.evaluateJavaScript("window.__monosStampa && window.__monosStampa(\(Dati.json(o)))", completionHandler: nil)
        case "connettore":
            // programmi installati sul Mac (Blender…): solo dalla finestra dell'app, solo operazioni in lista fissa, con l'arresto rispettato
            guard web === finestra.web, let id = m["id"] as? Int, let op = m["op"] as? String else { return }
            func rispondiC(_ o: [String: Any]) { var x = o; x["id"] = id; web.evaluateJavaScript("window.__monosConnettore && window.__monosConnettore(\(Dati.json(x)))", completionHandler: nil) }
            if arrestato { rispondiC(["ok": false, "errore": "Arresto attivo."]); return }
            DispatchQueue.global().async {
                var r: [String: Any]
                if op == "scopri" { r = ["ok": true, "strumenti": Connettori.scopri()] }
                else if op == "godot-importa", let b64 = m["b64"] as? String { r = Connettori.godotImporta(base64: b64) }
                else if op == "freecad-step", let b64 = m["b64"] as? String { r = Connettori.freecadStep(base64: b64) }
                else if op == "openscad", let src = m["sorgente"] as? String { r = Connettori.openscadRenderizza(sorgente: src) }
                else if op == "scarica", let u = m["url"] as? String { r = Connettori.scarica(url: u) }
                else if op == "cognitive" { r = CognitiveCore.stato(rapporto: (m["rapporto"] as? Bool) ?? false) }
                else if let nome = m["nome"] as? String, let fin = m["formatoIn"] as? String, let b64 = m["b64"] as? String {
                    r = Connettori.blender(op: op, nome: nome, formatoIn: fin, base64: b64, formatoOut: m["formatoOut"] as? String)
                } else { r = ["ok": false, "errore": "Richiesta incompleta."] }
                DispatchQueue.main.async { rispondiC(r) }
            }
        default: break
        }
    }

    // MARK: Ufficio 3D

    /// La porta del Workspace: apre l'Ufficio in una finestra sua, col nucleo già collegato (se l'indirizzo è di questo Mac o Tailscale).
    private func apriUfficio(_ testo: String, a web: WKWebView) {
        func rispondi(_ ok: Bool, _ errore: String?) {
            var o: [String: Any] = ["ok": ok]; if let e = errore { o["errore"] = e }
            web.evaluateJavaScript("window.__monosUfficio && window.__monosUfficio(\(Dati.json(o)))", completionHandler: nil)
        }
        guard let url = URL(string: testo.trimmingCharacters(in: .whitespaces)), let schema = url.scheme, schema == "http" || schema == "https", url.host != nil else {
            rispondi(false, "L’indirizzo dell’Ufficio non è valido. Si cambia in Impostazioni."); return
        }
        SondaUfficio.raggiungibile(url) { [weak self] ok, errore in
            guard let self else { return }
            guard ok else { rispondi(false, errore); return }
            if let u = self.ufficio, u.indirizzo == url { u.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true); rispondi(true, nil); return }
            self.ufficio?.close()
            let base = "http://127.0.0.1:\(self.server?.porta ?? 47821)"
            let w = FinestraUfficio(url: url, nucleo: (base, self.rete.codice), monos: self.dati["monos"], bracci: self.dati["bracci"])
            self.ufficio = w
            w.suMessaggio = { [weak self] m in self?.dallUfficio(m) }
            w.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
            rispondi(true, nil)
        }
    }

    // MARK: rete (telefono, Ufficio 3D)

    private func avviaRete() {
        guard serverRete == nil, let dist = cartellaWeb else { return }
        var ip: String? = nil
        if rete.soloTailscale {
            guard let t = Rete.tailscaleIP() else { erroreRete = "Tailscale non è acceso su questo Mac. Appena parte, la rete si collega da sola."; return }
            ip = t
        }
        let s = ServerStatico(radice: dist, nucleo: nucleo, vault: vault, programmi: programmi, rete: true, legaA: ip, codice: { [weak self] in self?.rete.codice ?? "" })
        if s.avvia(preferita: 47822) != nil { serverRete = s; ipLegato = ip; erroreRete = nil }
        else { erroreRete = "Non riesco ad aprire la porta di rete (47822)." }
    }

    private func fermaRete() { serverRete?.ferma(); serverRete = nil; ipLegato = nil; erroreRete = nil }

    /// Ogni 10 secondi: se la rete deve essere accesa e non lo è (o Tailscale ha cambiato indirizzo), la riallinea.
    private func controllaRete() {
        guard rete.attiva else { return }
        if serverRete != nil, rete.soloTailscale, Rete.tailscaleIP() != ipLegato { fermaRete() }
        if serverRete == nil { avviaRete() }
        let firma = "\(serverRete != nil)|\(ipLegato ?? "")|\(erroreRete ?? "")|\(Rete.indirizzi().map { $0["ip"] ?? "" })"
        if firma != firmaRete { firmaRete = firma; inviaRete(a: [finestra.web]) }
    }

    private func inviaRete(a: [WKWebView]) {
        var indirizzi = serverRete != nil ? Rete.indirizzi() : []
        if rete.soloTailscale { indirizzi = indirizzi.filter { $0["tipo"] == "tailscale" } }
        var o: [String: Any] = ["attiva": rete.attiva, "porta": Int(serverRete?.porta ?? 0), "indirizzi": indirizzi, "codice": rete.codice, "soloTailscale": rete.soloTailscale]
        if let e = erroreRete { o["errore"] = e }
        for w in a { w.evaluateJavaScript("window.__monosRete && window.__monosRete(\(Dati.json(o)))", completionHandler: nil) }
    }

    // MARK: compagno

    private func creaCompagno() {
        guard let s = NSScreen.screens.first else { return }
        // visibleFrame = schermo senza barra dei menu e senza Dock: il «pavimento» del MONOS è il bordo alto del Dock
        compagno = PannelloWeb(frame: s.visibleFrame, livello: .floating, url: pagina("overlay=compagno"), ricevi: { [weak self] m, w in self?.messaggio(m, da: w) })
    }

    private func ricostruisci() {
        compagno?.orderOut(nil)
        compagno = nil
        creaCompagno(); aggiornaVisibilita()
    }

    /// Il compagno vive FUORI dall'app: si vede solo quando la finestra è chiusa, ridotta a icona o nascosta, e se l'impostazione è accesa.
    private func aggiornaVisibilita() {
        let appAperta = finestra.isVisible && !finestra.isMiniaturized && !NSApp.isHidden
        let acceso = dati["compagno"] as? Bool ?? true
        if acceso && !appAperta { compagno?.orderFrontRegardless() } else { compagno?.orderOut(nil) }
        vociMenuCompagno?.state = acceso ? .on : .off
    }

    /// Dal tavolo dell'Ufficio: un tocco su uno schermo-finestra porta avanti l'app vera. Nessun'altra azione passa da qui.
    private func dallUfficio(_ m: [String: Any]) {
        if !arrestato, (m["t"] as? String) == "app" { apriFinestra(); return }   // un progetto o un MONOS dell'Ufficio chiede l'app (il segnale vero passa dall'archivio della pagina)
        guard !arrestato, (m["t"] as? String) == "finestra", (m["op"] as? String) == "porta-avanti",
              let id = m["id"] as? String, id.hasPrefix("w"),
              let n = Int(id.dropFirst().split(separator: "_").first ?? "") else { return }
        FinestreMac.portaAvanti(numero: n, escludiPID: ProcessInfo.processInfo.processIdentifier)
    }
    private var ultimaMiniatura = Date.distantPast
    private var ultimoCoreUfficio = Date.distantPast
    private var giroMiniature = 0

    private func passo() {
        giri += 1
        let mouse = NSEvent.mouseLocation
        // posizione del mouse nelle coordinate di ogni pagina (origine in alto a sinistra)
        for p in [compagno].compactMap({ $0 }) where p.isVisible && p.frame.contains(mouse) {
            p.js("window.__monosMouse && window.__monosMouse(\(mouse.x - p.frame.minX), \(p.frame.maxY - mouse.y))")
        }
        // contesto e fatti misurati per il compagno: app in primo piano, da quanto non tocchi nulla, se suona musica.
        // Si manda quando cambia qualcosa, quando torni dopo una pausa, e comunque ogni 5 secondi (la pagina aggiorna l'inattività da sola fra un invio e l'altro).
        if giri % 15 == 0, let c = compagno, var ctx = Controllo.contesto(escludiPID: ProcessInfo.processInfo.processIdentifier) {
            let inattivo = Controllo.inattivoMs(), musica = Audio.musica()
            let cambiato = !(ultimoContesto?.isEqual(to: ctx) ?? false)
            if cambiato || musica != ultimaMusica || (ultimoInattivo > 60_000 && inattivo < 2_000) || giri % 150 == 0 {
                ultimoContesto = ctx as NSDictionary; ultimaMusica = musica
                ctx["inattivoMs"] = inattivo; ctx["musica"] = musica
                c.js("window.__monosContesto && window.__monosContesto(\(Dati.json(ctx)))")
            }
            ultimoInattivo = inattivo
        }
        // L'Ufficio 3D: gli schermi sul tavolo combaciano con le finestre aperte sul Mac (solo posizioni e nome dell'app; la pagina deve essere fidata)
        if giri % 6 == 0, let u = ufficio, u.isVisible, FinestraUfficio.fidato(u.indirizzo), let pr = NSScreen.screens.first {
            let fu = FinestreMac.elenco(origineCG: .zero, dimensione: pr.frame.size, escludiPID: ProcessInfo.processInfo.processIdentifier)
            if fu != ultimeFinestreUfficio || Date().timeIntervalSince(ultimoInvioUfficio) > 20, let d = try? JSONEncoder().encode(fu), let json = String(data: d, encoding: .utf8) {
                ultimeFinestreUfficio = fu; ultimoInvioUfficio = Date()
                u.web.evaluateJavaScript("(function(i){var f=window.__monosFinestreMac;if(f)f(i);document.querySelectorAll('iframe').forEach(function(x){try{if(x.contentWindow.__monosFinestreMac)x.contentWindow.__monosFinestreMac(i)}catch(e){}})})({schermo:{w:\(Int(pr.frame.width)),h:\(Int(pr.frame.height))},finestre:\(json)})", completionHandler: nil)
            }
        }
        // Cognitive Core (SSD AMBRO) sulla Team Map: solo lettura, ogni minuto circa, fuori dal thread principale
        if giri % 30 == 0, !arrestato, let u = ufficio, u.isVisible, FinestraUfficio.fidato(u.indirizzo), Date().timeIntervalSince(ultimoCoreUfficio) > 60 {
            ultimoCoreUfficio = Date()
            DispatchQueue.global(qos: .utility).async { [weak self] in
                let o = CognitiveCore.stato(rapporto: false)
                let ridotto: [String: Any] = ["stato": o["stato"] ?? "", "ultimo_ciclo": o["ultimo_ciclo"] ?? "", "cicli": o["cicli"] ?? 0]
                let json = Dati.json(ridotto)
                DispatchQueue.main.async {
                    guard let self, let u = self.ufficio else { return }
                    u.web.evaluateJavaScript("(function(i){var f=window.__monosCore;if(f)f(i);document.querySelectorAll('iframe').forEach(function(x){try{if(x.contentWindow.__monosCore)x.contentWindow.__monosCore(i)}catch(e){}})})(\(json))")
                }
            }
        }
        // Miniature vive delle finestre sul tavolo: una finestra per volta, circa ogni 0,6 s; ogni finestra si rinnova ogni pochi secondi
        if giri % 18 == 0, !arrestato, let u = ufficio, u.isVisible, FinestraUfficio.fidato(u.indirizzo), !ultimeFinestreUfficio.isEmpty {
            var visti = Set<Int>(); let uniche = ultimeFinestreUfficio.filter { visti.insert($0.numero).inserted }
            if !uniche.isEmpty {
                giroMiniature += 1
                let f = uniche[giroMiniature % uniche.count]
                let id = f.id
                DispatchQueue.global(qos: .utility).async { [weak self] in
                    let img = FinestreMac.miniatura(numero: f.numero)
                    DispatchQueue.main.async {
                        guard let self, let u = self.ufficio else { return }
                        let arg = img.map { "'" + $0 + "'" } ?? "null"
                        u.web.evaluateJavaScript("(function(a,b,c){var f=window.__monosMiniatura;if(f)f(a,b,c);document.querySelectorAll('iframe').forEach(function(x){try{if(x.contentWindow.__monosMiniatura)x.contentWindow.__monosMiniatura(a,b,c)}catch(e){}})})('\(id)',\(arg),\(CGPreflightScreenCaptureAccess()))")
                    }
                }
            }
        }
        guard giri % 3 == 0, let c = compagno, c.isVisible, let primario = NSScreen.screens.first else { return }
        // angolo alto-sinistra dell'overlay in coordinate CoreGraphics (y dall'alto dello schermo principale)
        let origine = CGPoint(x: c.frame.minX, y: primario.frame.height - c.frame.maxY)
        let f = FinestreMac.elenco(origineCG: origine, dimensione: c.frame.size, escludiPID: ProcessInfo.processInfo.processIdentifier)
        guard f != ultimeFinestre, let d = try? JSONEncoder().encode(f), let json = String(data: d, encoding: .utf8) else { return }
        ultimeFinestre = f
        c.js("window.__monosFinestre && window.__monosFinestre(\(json))")
    }

    // MARK: arresto

    @objc private func commutaArresto() { impostaArresto(!arrestato) }

    private func aggiornaVoceArresto() {
        voceArresto?.title = arrestato ? "Riprendi (il compagno è fermo)" : "Ferma tutto (⌃⌥⌘ .)"
        statusItem.button?.title = arrestato ? "MONOS ■" : "MONOS"
    }

    /// Ferma o riprende. Salvato subito; tutte le pagine lo sanno; i passi di macro vengono rifiutati qui anche se la pagina insistesse.
    private func impostaArresto(_ v: Bool) {
        arrestato = v
        if v { scorciatoia.escAttivo(false) }   // fermato: Esc torna subito alle altre app
        UserDefaults.standard.set(v, forKey: "monos.arresto")
        aggiornaVoceArresto()
        for p in [finestra.web, compagno?.web].compactMap({ $0 }) {
            p.evaluateJavaScript("window.__monosArresto && window.__monosArresto(\(v ? "true" : "false"))", completionHandler: nil)
        }
    }

    // MARK: menu

    private func creaStatusItem() {
        statusItem.button?.title = "MONOS"
        let m = NSMenu()
        m.addItem(withTitle: "Apri Monos", action: #selector(apriFinestra), keyEquivalent: "").target = self
        let c = m.addItem(withTitle: "Compagno sul desktop", action: #selector(commutaCompagno), keyEquivalent: "")
        c.target = self
        vociMenuCompagno = c
        m.addItem(.separator())
        let a = m.addItem(withTitle: "Ferma tutto (⌃⌥⌘ .)", action: #selector(commutaArresto), keyEquivalent: "")
        a.target = self
        voceArresto = a
        aggiornaVoceArresto()
        m.addItem(.separator())
        m.addItem(withTitle: "Esci", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        statusItem.menu = m
    }

    private func creaMenuPrincipale() {
        let barra = NSMenu()
        func sotto(_ titolo: String, _ voci: [NSMenuItem]) {
            let v = NSMenuItem(); barra.addItem(v)
            let m = NSMenu(title: titolo); voci.forEach(m.addItem); v.submenu = m
        }
        let nome = "Monos"
        sotto(nome, [
            NSMenuItem(title: "Nascondi \(nome)", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h"),
            .separator(),
            NSMenuItem(title: "Esci da \(nome)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"),
        ])
        sotto("Modifica", [
            NSMenuItem(title: "Annulla", action: Selector(("undo:")), keyEquivalent: "z"),
            NSMenuItem(title: "Ripeti", action: Selector(("redo:")), keyEquivalent: "Z"),
            .separator(),
            NSMenuItem(title: "Taglia", action: #selector(NSText.cut(_:)), keyEquivalent: "x"),
            NSMenuItem(title: "Copia", action: #selector(NSText.copy(_:)), keyEquivalent: "c"),
            NSMenuItem(title: "Incolla", action: #selector(NSText.paste(_:)), keyEquivalent: "v"),
            NSMenuItem(title: "Seleziona tutto", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"),
        ])
        sotto("Finestra", [
            NSMenuItem(title: "Riduci a icona", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m"),
            NSMenuItem(title: "Chiudi", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w"),
        ])
        NSApp.mainMenu = barra
    }

    @objc private func apriFinestra() { NSApp.activate(ignoringOtherApps: true); finestra.makeKeyAndOrderFront(nil); aggiornaVisibilita() }
    @objc private func commutaCompagno() {
        let nuovo = !(dati["compagno"] as? Bool ?? true)
        dati["compagno"] = nuovo
        Dati.salva(dati)
        // l'app lo mostra nelle Impostazioni e lo ricorda
        finestra.js("window.__monosDati && window.__monosDati({compagno:\(nuovo)})")
        for p in [compagno].compactMap({ $0 }) { p.js("window.__monosDati && window.__monosDati(\(Dati.json(dati)))") }
        aggiornaVisibilita()
    }

    // MARK: ciclo di vita

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool { apriFinestra(); return true }
}
