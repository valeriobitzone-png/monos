import Foundation
import Network

/// Server del Workspace e del nucleo. Due usi:
///  - locale (127.0.0.1:47821): serve la cartella `dist` alla finestra e al compagno (stessa origine = stesso archivio locale)
///    e il protocollo del nucleo. Dalla pagina stessa non serve il codice; da qualunque altra origine sì.
///  - rete (porta 47822): di base solo sull'indirizzo Tailscale, altrimenti su tutte le interfacce; spento se Valerio lo spegne. Serve la stessa pagina (così il telefono la apre da qui)
///    e il protocollo del nucleo, che lì chiede SEMPRE il codice.
final class ServerStatico {
    private let radice: URL
    private let nucleo: NucleoMono
    private let vault: VaultMono
    private let programmi: ProgrammiMac
    private let rete: Bool
    private let legaA: String?
    private let codice: () -> String
    private var listener: NWListener?
    private let coda = DispatchQueue(label: "app.monos.server")
    private(set) var porta: UInt16 = 0

    init(radice: URL, nucleo: NucleoMono, vault: VaultMono, programmi: ProgrammiMac, rete: Bool = false, legaA: String? = nil, codice: @escaping () -> String) {
        self.radice = radice.standardizedFileURL; self.nucleo = nucleo; self.vault = vault; self.programmi = programmi; self.rete = rete; self.legaA = legaA; self.codice = codice
    }

    func ferma() { listener?.cancel(); listener = nil }

    /// Avvia e restituisce la porta (la preferita se libera, altrimenti una a caso).
    func avvia(preferita: UInt16 = 47821) -> UInt16? {
        for p in [preferita, 0] {
            if let n = prova(p) { porta = n; return n }
        }
        return nil
    }

    private func prova(_ p: UInt16) -> UInt16? {
        let par = NWParameters.tcp
        // locale: solo loopback. Rete con indirizzo (Tailscale): solo quell'indirizzo. Rete aperta: tutte le interfacce.
        var host: NWEndpoint.Host? = rete ? nil : .ipv4(.loopback)
        if rete, let a = legaA { guard let ip = IPv4Address(a) else { return nil }; host = .ipv4(ip) }
        if let host { par.requiredLocalEndpoint = NWEndpoint.hostPort(host: host, port: NWEndpoint.Port(rawValue: p) ?? .any) }
        guard let l = try? (host == nil ? NWListener(using: par, on: NWEndpoint.Port(rawValue: p) ?? .any) : NWListener(using: par)) else { return nil }
        let sem = DispatchSemaphore(value: 0)
        var pronto = false
        l.stateUpdateHandler = { stato in
            switch stato {
            case .ready: pronto = true; sem.signal()
            case .failed, .cancelled: sem.signal()
            default: break
            }
        }
        l.newConnectionHandler = { [weak self] c in self?.gestisci(c) }
        l.start(queue: coda)
        _ = sem.wait(timeout: .now() + 3)
        guard pronto, let numero = l.port?.rawValue else { l.cancel(); return nil }
        listener = l
        return numero
    }

    // MARK: richieste

    private struct Richiesta {
        var metodo = "", percorso = "", query = ""
        var testa: [String: String] = [:]
        var lunghezza = 0
        init?(_ testo: String) {
            let righe = testo.components(separatedBy: "\r\n")
            let parti = (righe.first ?? "").split(separator: " ")
            guard parti.count >= 2 else { return nil }
            metodo = String(parti[0])
            var bersaglio = String(parti[1])
            if let q = bersaglio.firstIndex(of: "?") { query = String(bersaglio[bersaglio.index(after: q)...]); bersaglio = String(bersaglio[..<q]) }
            if let h = bersaglio.firstIndex(of: "#") { bersaglio = String(bersaglio[..<h]) }
            percorso = bersaglio.removingPercentEncoding ?? bersaglio
            for r in righe.dropFirst() { if let i = r.firstIndex(of: ":") { testa[r[..<i].lowercased()] = r[r.index(after: i)...].trimmingCharacters(in: .whitespaces) } }
            lunghezza = Int(testa["content-length"] ?? "") ?? 0
        }
    }

    private func gestisci(_ c: NWConnection) {
        c.start(queue: coda)
        leggi(c, Data())
    }

    private func leggi(_ c: NWConnection, _ acc: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] dati, _, fine, errore in
            guard let self, errore == nil else { c.cancel(); return }
            var buf = acc
            if let dati { buf.append(dati) }
            if buf.count > 5_000_000 { self.rispondi(c, 413, "Payload Too Large", "text/plain", Data(), testa: true); return }
            if let sep = buf.range(of: Data("\r\n\r\n".utf8)) {
                let intest = String(decoding: buf[..<sep.lowerBound], as: UTF8.self)
                guard let r = Richiesta(intest) else { c.cancel(); return }
                let corpo = buf[sep.upperBound...]
                if corpo.count >= r.lunghezza { self.instrada(c, r, Data(corpo.prefix(r.lunghezza))); return }
            }
            if fine { c.cancel(); return }
            self.leggi(c, buf)
        }
    }

    private func instrada(_ c: NWConnection, _ r: Richiesta, _ corpo: Data) {
        if r.percorso.hasPrefix("/mono/v1/") { api(c, r, corpo); return }
        guard r.metodo == "GET" || r.metodo == "HEAD" else { rispondi(c, 405, "Method Not Allowed", "text/plain", Data(), testa: true); return }
        var percorso = r.percorso
        if percorso.hasSuffix("/") { percorso += "index.html" }
        let file = radice.appendingPathComponent(String(percorso.dropFirst())).standardizedFileURL
        let tipo = ServerStatico.tipo(file.pathExtension)
        // Copia nel browser: i file di /assets/ hanno l'impronta nel nome (non cambiano mai) → si tengono per sempre.
        // Pagine e service worker: mai copiati. Tutto il resto (modelli 3D, wasm, icone): si tiene ma si chiede conferma con l'ETag,
        // così il telefono non riscarica megabyte uguali a ogni apertura e dopo un aggiornamento vede subito il file nuovo.
        let ext = file.pathExtension.lowercased()
        let copia = percorso.hasPrefix("/assets/") ? "public, max-age=31536000, immutable" : (ext == "html" || ext == "webmanifest" || percorso == "/sw.js") ? "no-store" : "no-cache"
        var extra: [String: String] = [:]
        // niente uscite dalla cartella (../)
        guard file.path.hasPrefix(radice.path + "/") else { rispondi(c, 404, "Not Found", "text/plain", Data("Non trovato".utf8), testa: r.metodo == "HEAD"); return }
        if copia != "no-store", let a = try? FileManager.default.attributesOfItem(atPath: file.path), let peso = a[.size] as? NSNumber, let quando = a[.modificationDate] as? Date {
            let etag = "\"\(peso.int64Value)-\(Int64(quando.timeIntervalSince1970))\""
            extra["ETag"] = etag
            if r.testa["if-none-match"] == etag { rispondi(c, 304, "Not Modified", tipo, Data(), testa: true, extra: extra, copia: copia); return }
        }
        guard let dati = try? Data(contentsOf: file) else {
            rispondi(c, 404, "Not Found", "text/plain", Data("Non trovato".utf8), testa: r.metodo == "HEAD"); return
        }
        rispondi(c, 200, "OK", tipo, dati, testa: r.metodo == "HEAD", extra: extra, copia: copia)
    }

    // MARK: protocollo del nucleo

    /// Chi può parlare al nucleo. Locale: la pagina stessa (Host e Origin sono questo indirizzo) senza codice. Tutto il resto: col codice.
    private func autorizzato(_ r: Richiesta) -> Bool {
        if let a = r.testa["authorization"], a.hasPrefix("Bearer "), ServerStatico.uguali(String(a.dropFirst(7)), codice()) { return true }
        if rete { return false }
        let host = r.testa["host"] ?? ""
        let miei = ["127.0.0.1:\(porta)", "localhost:\(porta)"]
        guard miei.contains(host) else { return false }   // un nome che punta qui da un altro sito (DNS rebinding) non passa
        if let o = r.testa["origin"] { return miei.map { "http://\($0)" }.contains(o) }
        return true
    }

    /// Per le azioni che cambiano qualcosa (salvare una chiave, lanciare un programma): serve il codice, oppure la pagina stessa
    /// (Origin presente e uguale a questo indirizzo). Un programma che chiama da riga di comando senza essere la pagina non passa.
    private func autorizzatoForte(_ r: Richiesta) -> Bool {
        if let a = r.testa["authorization"], a.hasPrefix("Bearer "), ServerStatico.uguali(String(a.dropFirst(7)), codice()) { return true }
        guard !rete, autorizzato(r), let o = r.testa["origin"] else { return false }
        return ["http://127.0.0.1:\(porta)", "http://localhost:\(porta)"].contains(o)
    }

    private static func uguali(_ a: String, _ b: String) -> Bool {
        let x = Array(a.utf8), y = Array(b.utf8)
        guard x.count == y.count else { return false }
        var d: UInt8 = 0
        for i in 0..<x.count { d |= x[i] ^ y[i] }
        return d == 0
    }

    private func api(_ c: NWConnection, _ r: Richiesta, _ corpo: Data) {
        let origine = r.testa["origin"]
        var extra: [String: String] = [:]
        if r.metodo == "OPTIONS" {
            extra = ["Access-Control-Allow-Origin": origine ?? "*", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Private-Network": "true", "Access-Control-Max-Age": "600"]   // Private-Network: Chrome/WebView lo chiede per pagine https che parlano a un indirizzo privato (Tailscale, casa)
            rispondi(c, 204, "No Content", "text/plain", Data(), testa: true, extra: extra); return
        }
        guard autorizzato(r) else { rispondiJSON(c, 401, "Unauthorized", ["errore": "codice"], extra: origine.map { ["Access-Control-Allow-Origin": $0, "Vary": "Origin"] } ?? [:]); return }   // con l'origine, così il telefono capisce «codice sbagliato» invece di «rete giù»
        if let o = origine { extra = ["Access-Control-Allow-Origin": o, "Vary": "Origin"] }
        func corpoJSON() -> [String: Any]? { (try? JSONSerialization.jsonObject(with: corpo)) as? [String: Any] }
        func param(_ n: String) -> String? { for kv in r.query.split(separator: "&") { let p = kv.split(separator: "=", maxSplits: 1); if p.count == 2, p[0] == n { return String(p[1]).removingPercentEncoding } }; return nil }
        switch (r.metodo, r.percorso) {
        // ── vault: mai segreti in uscita ──
        case ("GET", "/mono/v1/vault"):
            rispondiJSON(c, 200, "OK", vault.elenco(), extra: extra)
        case ("POST", "/mono/v1/vault/salva"):
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            guard let j = corpoJSON(), let id = j["id"] as? String, let sv = j["servizio"] as? String, let v = j["valore"] as? String else { rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return }
            let e = vault.salvaChiave(id: id, servizio: sv, valore: v, base: j["base"] as? String, etichetta: j["etichetta"] as? String)
            rispondiJSON(c, e.ok ? 200 : 400, e.ok ? "OK" : "Bad Request", e.ok ? ["ok": true] : ["errore": e.motivo], extra: extra)
        case ("POST", "/mono/v1/vault/elimina"):
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            guard let id = corpoJSON()?["id"] as? String, VaultMono.idValido(id) else { rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return }
            vault.elimina(id: id); rispondiJSON(c, 200, "OK", ["ok": true], extra: extra)
        case ("POST", "/mono/v1/vault/accedi"):
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            guard let j = corpoJSON(), let id = j["id"] as? String, (j["servizio"] as? String) == "chatgpt" else { rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return }
            let e = vault.avviaChatGPT(id: id)
            rispondiJSON(c, e.url != nil ? 200 : 400, e.url != nil ? "OK" : "Bad Request", e.url != nil ? ["url": e.url!, "aperto": VaultMono.emittenteProva == nil] : ["errore": e.motivo], extra: extra)
        case ("GET", "/mono/v1/vault/accesso"):
            rispondiJSON(c, 200, "OK", vault.statoAccesso(id: param("id") ?? ""), extra: extra)
        case ("POST", "/mono/v1/proxy"):
            // usa le chiavi salvate (e quindi il credito dell'utente): solo la pagina stessa o chi ha il codice, non un programma qualunque sul Mac
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            guard let j = corpoJSON() else { rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return }
            scorri(c, extra: extra) { i, p, f in self.vault.inoltra(j, inizia: i, pezzo: p, fine: f) }
        // ── programmi già installati sul Mac ──
        case ("GET", "/mono/v1/programmi"):
            coda.async { self.rispondiJSON(c, 200, "OK", self.programmi.elenco(), extra: extra) }
        case ("GET", "/mono/v1/sonde"):
            var cmd: [String] = [], dir: [String] = []
            for kv in r.query.split(separator: "&") {
                let p = kv.split(separator: "=", maxSplits: 1); guard p.count == 2 else { continue }
                let v = (String(p[1]).removingPercentEncoding ?? "").split(separator: ",").map(String.init)
                if p[0] == "c" { cmd = v } else if p[0] == "d" { dir = v }
            }
            coda.async { self.rispondiJSON(c, 200, "OK", self.programmi.sonde(comandi: cmd, cartelle: dir), extra: extra) }
        case ("GET", "/mono/v1/voce"):
            coda.async {
                var q = URLRequest(url: URL(string: "http://127.0.0.1:\(VoceMac.porta)/v1/models")!, timeoutInterval: 2); q.httpMethod = "GET"
                let sem = DispatchSemaphore(value: 0); var pronta = false
                URLSession.shared.dataTask(with: q) { _, resp, _ in pronta = (resp as? HTTPURLResponse)?.statusCode == 200; sem.signal() }.resume(); sem.wait()
                self.rispondiJSON(c, 200, "OK", ["presente": VoceMac.condivisa.presente, "attiva": VoceMac.condivisa.attiva, "pronta": pronta], extra: extra)
            }
        case ("POST", "/mono/v1/voce/avvia"):
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            rispondiJSON(c, 200, "OK", ["presente": VoceMac.condivisa.presente, "attiva": VoceMac.condivisa.avvia()], extra: extra)
        case ("POST", "/mono/v1/voce/parla"):
            // il telefono non raggiunge il motore (sta su 127.0.0.1 del Mac): lo chiede qui e riceve l'audio
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            guard let j = corpoJSON(), let testo = j["testo"] as? String, !testo.isEmpty else { rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return }
            let voci = ["serena", "vivian", "ono_anna", "sohee", "aiden", "ryan", "uncle_fu"]
            let voce = (j["voce"] as? String).flatMap { voci.contains($0) ? $0 : nil } ?? "serena"
            let vel = min(1.6, max(0.6, (j["velocita"] as? Double) ?? 1))
            guard VoceMac.condivisa.attiva || VoceMac.condivisa.avvia() else { rispondiJSON(c, 503, "Service Unavailable", ["errore": "voce non presente"], extra: extra); return }
            coda.async {
                var q = URLRequest(url: URL(string: "http://127.0.0.1:\(VoceMac.porta)/v1/audio/speech")!, timeoutInterval: 120)
                q.httpMethod = "POST"; q.setValue("application/json", forHTTPHeaderField: "Content-Type")
                q.httpBody = try? JSONSerialization.data(withJSONObject: ["model": "mlx-community/Qwen3-TTS-12Hz-0.6B-CustomVoice-8bit", "input": String(testo.prefix(1500)), "voice": voce, "speed": vel, "lang_code": "it", "language": "Italian", "response_format": "wav"] as [String: Any])
                let sem = DispatchSemaphore(value: 0); var dati: Data?; var ok = false
                URLSession.shared.dataTask(with: q) { d, resp, _ in dati = d; ok = (resp as? HTTPURLResponse)?.statusCode == 200; sem.signal() }.resume()
                sem.wait()
                if ok, let d = dati, d.count > 100 { self.rispondi(c, 200, "OK", "audio/wav", d, testa: false, extra: extra) }
                else { self.rispondiJSON(c, 502, "Bad Gateway", ["errore": "motore voce"], extra: extra) }
            }
        case ("GET", "/mono/v1/servizi"):
            coda.async { self.rispondiJSON(c, 200, "OK", ServiziMac.condivisi.stato(), extra: extra) }
        case ("POST", "/mono/v1/servizi/installa"), ("POST", "/mono/v1/servizi/avvia"):
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            let id = (corpoJSON()?["id"] as? String) ?? ""
            // solo i servizi con una ricetta fissa (Laya-MLX, Rizzo Flow, THX-02) si installano da qui
            guard ServiziMac.ricette[id] != nil else { rispondiJSON(c, 400, "Bad Request", ["errore": "servizio senza installazione guidata"], extra: extra); return }
            let ok = r.percorso.hasSuffix("installa") ? ServiziMac.condivisi.installa(id) : ServiziMac.condivisi.avvia(id)
            rispondiJSON(c, 200, "OK", ["ok": ok], extra: extra)
        case ("POST", "/mono/v1/programma"):
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            guard let j = corpoJSON() else { rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return }
            scorri(c, extra: extra) { i, p, f in self.programmi.esegui(j, inizia: i, pezzo: p, fine: f) }
        case ("GET", "/mono/v1/stato"):
            rispondiJSON(c, 200, "OK", ["nucleo": "mono", "protocollo": 1, "ultimo": nucleo.ultimo], extra: extra)
        case ("GET", "/mono/v1/eventi"):
            var dopo = 0
            var tipi: Set<String>?
            for kv in r.query.split(separator: "&") {
                let p = kv.split(separator: "=", maxSplits: 1)
                guard p.count == 2 else { continue }
                if p[0] == "dopo" { dopo = Int(p[1]) ?? 0 }
                // `tipi=agente.stato,agente.passa`: solo quelli (un tipo che non esiste si ignora; nessun tipo valido = nessun filtro)
                if p[0] == "tipi" { let t = Set((String(p[1]).removingPercentEncoding ?? "").split(separator: ",").map(String.init)).intersection(NucleoMono.tipiNoti); if !t.isEmpty { tipi = t } }
            }
            // `attendi=25`: la richiesta resta aperta finché c'è un evento (o scade); se il client se ne va si toglie l'attesa
            let secondi = Int(param("attendi") ?? "") ?? 0
            let aperta = nucleo.attendi(dopo, tipi: tipi, secondi: secondi) { corpo in self.rispondiJSON(c, 200, "OK", corpo, extra: extra) }
            if let id = aperta { c.stateUpdateHandler = { [weak self] stato in switch stato { case .failed, .cancelled: self?.nucleo.annulla(id); default: break } } }
        // ── Skill DNA: cosa c'è nei framework installati (sola lettura) e aggiunta di uno SkillPack (solo con consenso) ──
        case ("GET", "/mono/v1/capacita"):
            var fw = ""
            for kv in r.query.split(separator: "&") { let p = kv.split(separator: "=", maxSplits: 1); if p.count == 2, p[0] == "framework" { fw = String(p[1]).removingPercentEncoding ?? "" } }
            coda.async { self.rispondiJSON(c, 200, "OK", CapacitaMac.elenco(fw), extra: extra) }
        case ("POST", "/mono/v1/skillpack"):
            guard autorizzatoForte(r) else { rispondiJSON(c, 403, "Forbidden", ["errore": "origine"], extra: extra); return }
            guard let j = corpoJSON() else { rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return }
            coda.async {
                let esito = CapacitaMac.installa(j)
                self.rispondiJSON(c, esito.stato, esito.stato == 200 ? "OK" : "Error", esito.corpo, extra: extra)
            }
        case ("GET", "/mono/v1/roster"):
            rispondiJSON(c, 200, "OK", nucleo.roster(), extra: extra)
        case ("POST", "/mono/v1/eventi"):
            guard let j = try? JSONSerialization.jsonObject(with: corpo) as? [String: Any], let lista = j["eventi"] as? [Any] else {
                rispondiJSON(c, 400, "Bad Request", ["errore": "json"], extra: extra); return
            }
            let esito = nucleo.aggiungi(lista)
            rispondiJSON(c, 200, "OK", ["accettati": esito.accettati, "scartati": esito.scartati, "ultimo": nucleo.ultimo], extra: extra)
        default:
            rispondiJSON(c, 404, "Not Found", ["errore": "non trovato"], extra: extra)
        }
    }

    /// Risposta a flusso: intestazioni subito, poi i pezzi man mano, fine = chiusura. Se la pagina chiude, il lavoro si ferma.
    private func scorri(_ c: NWConnection, extra: [String: String], avvio: @escaping (@escaping (Int, String) -> Void, @escaping (Data) -> Void, @escaping () -> Void) -> () -> Void) {
        var annulla: () -> Void = {}
        c.stateUpdateHandler = { st in
            switch st { case .cancelled, .failed: annulla(); default: break }
        }
        let piu = extra.map { "\($0.key): \($0.value)\r\n" }.joined()
        annulla = avvio({ stato, tipo in
            let h = "HTTP/1.1 \(stato) \(HTTPURLResponse.localizedString(forStatusCode: stato))\r\nContent-Type: \(tipo)\r\nCache-Control: no-store\r\nX-Accel-Buffering: no\r\n\(piu)Connection: close\r\n\r\n"
            c.send(content: Data(h.utf8), isComplete: false, completion: .contentProcessed { _ in })
        }, { d in
            c.send(content: d, isComplete: false, completion: .contentProcessed { _ in })
        }, {
            c.send(content: nil, isComplete: true, completion: .contentProcessed { _ in c.cancel() })
        })
    }

    private func rispondiJSON(_ c: NWConnection, _ codice: Int, _ frase: String, _ o: [String: Any], extra: [String: String]) {
        let d = (try? JSONSerialization.data(withJSONObject: o)) ?? Data("{}".utf8)
        rispondi(c, codice, frase, "application/json; charset=utf-8", d, testa: false, extra: extra)
    }

    private func rispondi(_ c: NWConnection, _ codice: Int, _ frase: String, _ tipo: String, _ corpo: Data, testa: Bool, extra: [String: String] = [:], copia: String = "no-store") {
        let piu = extra.map { "\($0.key): \($0.value)\r\n" }.joined()
        let intestazione = "HTTP/1.1 \(codice) \(frase)\r\nContent-Type: \(tipo)\r\nContent-Length: \(corpo.count)\r\nCache-Control: \(copia)\r\n\(piu)Connection: close\r\n\r\n"
        var d = Data(intestazione.utf8)
        if !testa { d.append(corpo) }
        c.send(content: d, completion: .contentProcessed { _ in c.cancel() })
    }

    static func tipo(_ estensione: String) -> String {
        switch estensione.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json": return "application/json; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "ico": return "image/x-icon"
        case "glb": return "model/gltf-binary"
        case "woff2": return "font/woff2"
        case "woff": return "font/woff"
        case "ttf": return "font/ttf"
        case "webmanifest": return "application/manifest+json"
        case "webm": return "video/webm"
        case "mp4": return "video/mp4"
        case "wasm": return "application/wasm"
        case "txt", "md": return "text/plain; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
