import Foundation
import Security
import Network
import AppKit

/// Il vault di Mono. Chiavi API e accessi con abbonamento stanno NEL PORTACHIAVI del Mac, non in un file e non nella pagina.
///  - Dall'esterno non esce mai un segreto: l'elenco mostra solo nome, servizio e stato.
///  - Chi vuole usare una chiave (la chat, un MONOS, un agente) chiede al Mac di farlo: il Mac aggiunge la credenziale e inoltra la chiamata.
///  - Ogni voce è legata a UN indirizzo, fissato quando si salva: una pagina o un agente non possono mandare la chiave altrove.
/// Questo file contiene anche il login «Continue with ChatGPT» (OpenAI, flusso per app open source: OAuth + PKCE, ritorno su 127.0.0.1).
final class VaultMono {
    static let servizioPortachiavi = "app.monos.vault"
    static let noti: [String: (base: String, auth: String)] = [
        "anthropic": ("https://api.anthropic.com", "x-api-key"),
        "openai": ("https://api.openai.com", "bearer"),
        "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai", "bearer"),
        "xai": ("https://api.x.ai", "bearer"),
        "deepseek": ("https://api.deepseek.com", "bearer"),
        "openrouter": ("https://openrouter.ai/api", "bearer"),
        "meshy": ("https://api.meshy.ai", "bearer"),
        "typesafe": ("https://api.typesafe.ai", "bearer"),
        "chatgpt": ("https://api.openai.com", "bearer"),
    ]
    /// Solo per le prove: un falso OpenAI al posto del vero (si imposta dall'ambiente al lancio, mai dalla pagina).
    static var emittenteProva: String? { ProcessInfo.processInfo.environment["MONOS_PROVA_SIWC"] }
    static var emittente: String { emittenteProva ?? "https://auth.openai.com" }
    static let scopeChatGPT = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct"

    private let blocco = NSLock()
    private var voci: [String: [String: Any]] = [:]       // metadati senza segreti
    private var accessi: [String: Accesso] = [:]            // login in corso
    private let file: URL
    private let sessione: URLSession

    final class Accesso {
        var stato = "attesa"; var motivo = ""; var account = ""
        let verificatore: String, nonce: String, statoOAuth: String, id: String
        var listener: NWListener?; var redirect = ""
        init(id: String) { self.id = id; verificatore = VaultMono.casuale(32); nonce = VaultMono.casuale(16); statoOAuth = VaultMono.casuale(16) }
    }

    init() {
        try? FileManager.default.createDirectory(at: Dati.cartella, withIntermediateDirectories: true)
        file = Dati.cartella.appendingPathComponent("vault.json")
        if let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: [String: Any]] { voci = o }
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 120; c.waitsForConnectivity = false
        sessione = URLSession(configuration: c)
    }

    // MARK: utilità

    static func casuale(_ n: Int) -> String {
        var b = [UInt8](repeating: 0, count: n)
        if SecRandomCopyBytes(kSecRandomDefault, n, &b) != errSecSuccess { b = (0..<n).map { _ in UInt8.random(in: 0...255) } }
        return b64url(Data(b))
    }
    static func b64url(_ d: Data) -> String { d.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }
    static func sha256(_ s: String) -> Data {
        // SHA-256 senza dipendenze extra (CommonCrypto non è esposto in Swift puro: uso Security/CryptoKit se c'è, altrimenti implementazione diretta)
        var h: [UInt32] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
        let k: [UInt32] = [
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
            0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
            0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
            0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]
        var m = Array(s.utf8)
        let lunghezzaBit = UInt64(m.count) * 8
        m.append(0x80)
        while m.count % 64 != 56 { m.append(0) }
        for i in (0..<8).reversed() { m.append(UInt8((lunghezzaBit >> (UInt64(i) * 8)) & 0xff)) }
        func ror(_ x: UInt32, _ n: UInt32) -> UInt32 { (x >> n) | (x << (32 - n)) }
        for blocco in stride(from: 0, to: m.count, by: 64) {
            var w = [UInt32](repeating: 0, count: 64)
            for i in 0..<16 { let o = blocco + i * 4; w[i] = UInt32(m[o]) << 24 | UInt32(m[o + 1]) << 16 | UInt32(m[o + 2]) << 8 | UInt32(m[o + 3]) }
            for i in 16..<64 {
                let s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >> 3)
                let s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >> 10)
                w[i] = w[i - 16] &+ s0 &+ w[i - 7] &+ s1
            }
            var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7]
            for i in 0..<64 {
                let S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)
                let ch = (e & f) ^ (~e & g)
                let t1 = hh &+ S1 &+ ch &+ k[i] &+ w[i]
                let S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)
                let maj = (a & b) ^ (a & c) ^ (b & c)
                let t2 = S0 &+ maj
                hh = g; g = f; f = e; e = d &+ t1; d = c; c = b; b = a; a = t1 &+ t2
            }
            h[0] = h[0] &+ a; h[1] = h[1] &+ b; h[2] = h[2] &+ c; h[3] = h[3] &+ d; h[4] = h[4] &+ e; h[5] = h[5] &+ f; h[6] = h[6] &+ g; h[7] = h[7] &+ hh
        }
        var out = Data()
        for v in h { out.append(contentsOf: [UInt8(v >> 24), UInt8((v >> 16) & 0xff), UInt8((v >> 8) & 0xff), UInt8(v & 0xff)]) }
        return out
    }

    private func salvaMeta() {
        guard let d = try? JSONSerialization.data(withJSONObject: voci, options: [.sortedKeys]) else { return }
        try? d.write(to: file, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    }

    // MARK: portachiavi

    private func kcQuery(_ id: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: VaultMono.servizioPortachiavi, kSecAttrAccount as String: id]
    }
    @discardableResult private func kcScrivi(_ id: String, _ o: [String: Any]) -> Bool {
        guard let d = try? JSONSerialization.data(withJSONObject: o) else { return false }
        var q = kcQuery(id)
        let nuovo: [String: Any] = [kSecValueData as String: d, kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let st = SecItemUpdate(q as CFDictionary, nuovo as CFDictionary)
        if st == errSecSuccess { return true }
        if st == errSecItemNotFound { q.merge(nuovo) { $1 }; return SecItemAdd(q as CFDictionary, nil) == errSecSuccess }
        return false
    }
    private func kcLeggi(_ id: String) -> [String: Any]? {
        var q = kcQuery(id); q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
        var r: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }
    private func kcElimina(_ id: String) { SecItemDelete(kcQuery(id) as CFDictionary) }

    // MARK: API del vault (mai segreti in uscita)

    static func idValido(_ s: String) -> Bool { !s.isEmpty && s.count <= 80 && s.range(of: "^[A-Za-z0-9_.:-]+$", options: .regularExpression) != nil }

    func elenco() -> [String: Any] {
        blocco.lock(); defer { blocco.unlock() }
        let lista = voci.map { (id, m) -> [String: Any] in var o = m; o["id"] = id; return o }.sorted { ($0["id"] as? String ?? "") < ($1["id"] as? String ?? "") }
        return ["voci": lista, "portachiavi": true]
    }

    /// Salva (o sostituisce) una chiave. Per i servizi noti l'indirizzo è fisso; per «altro» lo scrive chi salva e resta legato alla voce.
    func salvaChiave(id: String, servizio: String, valore: String, base: String?, etichetta: String?) -> (ok: Bool, motivo: String) {
        guard VaultMono.idValido(id) else { return (false, "Nome non valido.") }
        let v = valore.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !v.isEmpty, v.count <= 4096, v.range(of: "\\s", options: .regularExpression) == nil else { return (false, "La chiave non sembra valida.") }
        var b: String, auth: String
        if let n = VaultMono.noti[servizio], servizio != "chatgpt" { b = n.base; auth = n.auth }
        else if servizio == "altro" {
            guard let u = base.flatMap(URL.init(string:)), let s = u.scheme, s == "http" || s == "https", u.host != nil, u.user == nil else { return (false, "Indirizzo non valido.") }
            b = (base ?? "").trimmingCharacters(in: CharacterSet(charactersIn: "/")); auth = "bearer"
        } else { return (false, "Servizio sconosciuto.") }
        blocco.lock(); defer { blocco.unlock() }
        guard kcScrivi(id, ["tipo": "chiave", "valore": v]) else { return (false, "Il Portachiavi non ha accettato la chiave.") }
        voci[id] = ["tipo": "chiave", "servizio": servizio, "base": b, "auth": auth, "etichetta": etichetta ?? servizio, "creato": Int(Date().timeIntervalSince1970 * 1000), "stato": "ok"]
        salvaMeta()
        return (true, "")
    }

    func elimina(id: String) {
        blocco.lock(); defer { blocco.unlock() }
        kcElimina(id); voci[id] = nil; accessi[id]?.listener?.cancel(); accessi[id] = nil; salvaMeta()
    }

    // MARK: login «Continue with ChatGPT»

    private func hostId() -> String {
        if let h = kcLeggi("_host")?["id"] as? String { return h }
        let n = "monos-" + VaultMono.casuale(12); kcScrivi("_host", ["id": n]); return n
    }

    /// Avvia il login. Restituisce l'indirizzo da aprire nel browser (lo apre anche da solo, salvo nelle prove).
    func avviaChatGPT(id: String) -> (url: String?, motivo: String) {
        guard VaultMono.idValido(id) else { return (nil, "Nome non valido.") }
        blocco.lock()
        accessi[id]?.listener?.cancel()
        let a = Accesso(id: id); accessi[id] = a
        blocco.unlock()
        // 1) ascolto il ritorno su 127.0.0.1 (porta 1455 se libera, altrimenti un'altra)
        var porta: UInt16 = 0
        for p in [UInt16(1455), 0] {
            let par = NWParameters.tcp
            par.requiredLocalEndpoint = NWEndpoint.hostPort(host: .ipv4(.loopback), port: NWEndpoint.Port(rawValue: p) ?? .any)
            guard let l = try? NWListener(using: par) else { continue }
            let sem = DispatchSemaphore(value: 0); var pronto = false
            l.stateUpdateHandler = { s in if case .ready = s { pronto = true; sem.signal() } else if case .failed = s { sem.signal() } }
            l.newConnectionHandler = { [weak self] c in self?.ritornoChatGPT(c, a) }
            l.start(queue: DispatchQueue(label: "app.monos.vault.cb"))
            _ = sem.wait(timeout: .now() + 2)
            if pronto, let n = l.port?.rawValue { a.listener = l; porta = n; break } else { l.cancel() }
        }
        guard porta != 0 else { return (nil, "Non riesco ad ascoltare il ritorno del login su questo Mac.") }
        a.redirect = "http://127.0.0.1:\(porta)/auth/callback"
        // 2) indirizzo di autorizzazione
        var c = URLComponents(string: VaultMono.emittente + "/api/accounts/authorize")!
        c.queryItems = [
            .init(name: "client_id", value: "dynamic_agent_client"), .init(name: "agent_name_hint", value: "Monos"),
            .init(name: "ext_agent_host_id", value: hostId()), .init(name: "response_type", value: "code"),
            .init(name: "redirect_uri", value: a.redirect), .init(name: "scope", value: VaultMono.scopeChatGPT),
            .init(name: "resource", value: "https://api.openai.com/v1"), .init(name: "state", value: a.statoOAuth),
            .init(name: "nonce", value: a.nonce), .init(name: "code_challenge_method", value: "S256"),
            .init(name: "code_challenge", value: VaultMono.b64url(VaultMono.sha256(a.verificatore))),
        ]
        let url = c.url!.absoluteString
        if VaultMono.emittenteProva == nil { DispatchQueue.main.async { NSWorkspace.shared.open(c.url!) } }
        // scade dopo 10 minuti
        DispatchQueue.global().asyncAfter(deadline: .now() + 600) { [weak self] in
            guard let self else { return }
            self.blocco.lock(); defer { self.blocco.unlock() }
            if let x = self.accessi[id], x === a, x.stato == "attesa" { x.stato = "errore"; x.motivo = "Il login è scaduto. Riprova."; x.listener?.cancel() }
        }
        return (url, "")
    }

    func statoAccesso(id: String) -> [String: Any] {
        blocco.lock(); defer { blocco.unlock() }
        guard let a = accessi[id] else { return ["stato": voci[id] != nil ? "ok" : "nessuno"] }
        var o: [String: Any] = ["stato": a.stato]
        if !a.motivo.isEmpty { o["motivo"] = a.motivo }
        if !a.account.isEmpty { o["account"] = a.account }
        return o
    }

    private func finisci(_ a: Accesso, _ ok: Bool, _ motivo: String) {
        blocco.lock(); a.stato = ok ? "ok" : "errore"; a.motivo = motivo; blocco.unlock()
        // lascio un attimo il tempo di rispondere al browser, poi chiudo l'ascolto
        DispatchQueue.global().asyncAfter(deadline: .now() + 2) { a.listener?.cancel() }
    }

    private func ritornoChatGPT(_ c: NWConnection, _ a: Accesso) {
        c.start(queue: DispatchQueue(label: "app.monos.vault.cb.c"))
        c.receive(minimumIncompleteLength: 1, maximumLength: 16384) { [weak self] d, _, _, _ in
            guard let self, let d, let testo = String(data: d, encoding: .utf8), let riga = testo.components(separatedBy: "\r\n").first else { c.cancel(); return }
            let p = riga.split(separator: " ")
            guard p.count >= 2, let u = URLComponents(string: "http://x" + String(p[1])), u.path == "/auth/callback" else {
                self.pagina(c, 404, "Non trovato"); return
            }
            func q(_ n: String) -> String? { u.queryItems?.first { $0.name == n }?.value }
            guard q("state") == a.statoOAuth else { self.pagina(c, 400, "Richiesta non valida."); return }   // senza lo stato giusto non cambia nulla
            if let e = q("error") {
                self.pagina(c, 200, e == "access_denied" ? "Accesso negato. Puoi chiudere questa pagina." : "Accesso non riuscito. Puoi chiudere questa pagina.")
                self.finisci(a, false, e == "access_denied" ? "Hai negato l'accesso." : "ChatGPT ha risposto con un errore.")
                return
            }
            guard let codice = q("code"), let cid = q("client_id"), cid.hasPrefix("oaiapp_") || VaultMono.emittenteProva != nil else {
                self.pagina(c, 400, "Registrazione incompleta."); self.finisci(a, false, "ChatGPT non ha completato la registrazione di Monos."); return
            }
            self.pagina(c, 200, "Fatto. Puoi chiudere questa pagina e tornare a Monos.")
            self.scambia(a, codice: codice, clientId: cid)
        }
    }

    private func pagina(_ c: NWConnection, _ codice: Int, _ testo: String) {
        let corpo = "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Monos</title><body style='font:16px -apple-system,system-ui;display:grid;place-items:center;min-height:100vh;margin:0'><p>\(testo)</p>"
        let r = "HTTP/1.1 \(codice) OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: \(corpo.utf8.count)\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n\(corpo)"
        c.send(content: Data(r.utf8), completion: .contentProcessed { _ in c.cancel() })
    }

    private func scambia(_ a: Accesso, codice: String, clientId: String) {
        let corpo = VaultMono.form(["grant_type": "authorization_code", "client_id": clientId, "code": codice, "code_verifier": a.verificatore, "redirect_uri": a.redirect, "resource": "https://api.openai.com/v1"])
        postForm(VaultMono.emittente + "/api/accounts/oauth/token", corpo) { [weak self] esito in
            guard let self else { return }
            guard case .success(let j) = esito, let acc = j["access_token"] as? String, let rif = j["refresh_token"] as? String, let idt = j["id_token"] as? String else {
                self.finisci(a, false, "ChatGPT non ha dato i permessi. Riprova."); return
            }
            // L'ID token arriva direttamente dall'endpoint di OpenAI su TLS: controllo emittente, destinatario, scadenza e nonce (la firma non serve in questo caso, OIDC Core 3.1.3.7).
            guard let cl = VaultMono.claims(idt), (cl["iss"] as? String) == VaultMono.emittente,
                  ((cl["aud"] as? String) == clientId || ((cl["aud"] as? [String])?.contains(clientId) ?? false)),
                  (cl["exp"] as? Double ?? 0) > Date().timeIntervalSince1970, (cl["nonce"] as? String) == a.nonce else {
                self.finisci(a, false, "La risposta di ChatGPT non ha superato i controlli di sicurezza."); return
            }
            let scope = (j["scope"] as? String) ?? ""
            guard scope.split(separator: " ").contains("chatgpt.tokens.use.direct") else {
                self.finisci(a, false, "Hai fatto l'accesso ma non hai consentito di usare il piano ChatGPT. Riprova e consenti."); return
            }
            let scade = Date().timeIntervalSince1970 + (j["expires_in"] as? Double ?? 3600)
            let email = (cl["email"] as? String) ?? ""
            self.blocco.lock()
            let ok = self.kcScrivi(a.id, ["tipo": "abbonamento", "client_id": clientId, "host": self.hostId(), "id_token": idt, "access": acc, "refresh": rif, "scade": scade, "scope": scope, "sub": cl["sub"] as? String ?? ""])
            if ok {
                self.voci[a.id] = ["tipo": "abbonamento", "servizio": "chatgpt", "base": VaultMono.emittenteProva != nil ? (ProcessInfo.processInfo.environment["MONOS_PROVA_API"] ?? "https://api.openai.com") : "https://api.openai.com", "auth": "bearer", "etichetta": email.isEmpty ? "ChatGPT" : "ChatGPT · \(email)", "account": email, "creato": Int(Date().timeIntervalSince1970 * 1000), "stato": "ok"]
                self.salvaMeta(); a.account = email
            }
            self.blocco.unlock()
            self.finisci(a, ok, ok ? "" : "Il Portachiavi non ha accettato l'accesso.")
        }
    }

    /// Token d'accesso valido per una voce «abbonamento»: se scade entro 2 minuti lo rinnova (il refresh token cambia a ogni rinnovo).
    private func tokenAbbonamento(_ id: String, _ fine: @escaping (String?, String?) -> Void) {
        guard var s = kcLeggi(id), let acc = s["access"] as? String, let rif = s["refresh"] as? String, let cid = s["client_id"] as? String else { fine(nil, "Accesso non trovato. Rifai il login."); return }
        if (s["scade"] as? Double ?? 0) - Date().timeIntervalSince1970 > 120 { fine(acc, nil); return }
        let corpo = VaultMono.form(["grant_type": "refresh_token", "client_id": cid, "refresh_token": rif, "resource": "https://api.openai.com/v1"])
        postForm(VaultMono.emittente + "/api/accounts/oauth/token", corpo) { [weak self] esito in
            guard let self else { return }
            guard case .success(let j) = esito, let n = j["access_token"] as? String else {
                self.blocco.lock(); self.voci[id]?["stato"] = "scaduto"; self.salvaMeta(); self.blocco.unlock()
                fine(nil, "L'accesso a ChatGPT è scaduto. Rifai il login."); return
            }
            s["access"] = n
            if let r = j["refresh_token"] as? String { s["refresh"] = r }
            if let sc = j["scope"] as? String { s["scope"] = sc }
            s["scade"] = Date().timeIntervalSince1970 + (j["expires_in"] as? Double ?? 3600)
            self.blocco.lock(); self.kcScrivi(id, s); self.blocco.unlock()
            fine(n, nil)
        }
    }

    static func form(_ d: [String: String]) -> Data {
        var cs = CharacterSet.alphanumerics; cs.insert(charactersIn: "-._~")
        return Data(d.map { "\($0.key)=\($0.value.addingPercentEncoding(withAllowedCharacters: cs) ?? "")" }.joined(separator: "&").utf8)
    }
    static func claims(_ jwt: String) -> [String: Any]? {
        let p = jwt.split(separator: ".")
        guard p.count >= 2 else { return nil }
        var b = String(p[1]).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while b.count % 4 != 0 { b += "=" }
        guard let d = Data(base64Encoded: b) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }
    private func postForm(_ url: String, _ corpo: Data, _ fine: @escaping (Result<[String: Any], Error>) -> Void) {
        guard let u = URL(string: url) else { fine(.failure(NSError(domain: "vault", code: 1))); return }
        var r = URLRequest(url: u); r.httpMethod = "POST"; r.httpBody = corpo
        r.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        sessione.dataTask(with: r) { d, resp, e in
            guard e == nil, let d, (resp as? HTTPURLResponse)?.statusCode == 200, let j = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { fine(.failure(e ?? NSError(domain: "vault", code: 2))); return }
            fine(.success(j))
        }.resume()
    }

    // MARK: inoltro (il Mac mette la credenziale; chi chiede non la vede mai)

    private static let intestazioniAmmesse: Set<String> = ["content-type", "accept", "anthropic-version", "anthropic-beta"]

    /// `inizia(stato, tipo)` una volta, `pezzo` per ogni parte, `fine()` alla fine. Restituisce un'azione per annullare (se la connessione si chiude).
    func inoltra(_ j: [String: Any], inizia: @escaping (Int, String) -> Void, pezzo: @escaping (Data) -> Void, fine: @escaping () -> Void) -> () -> Void {
        func errore(_ n: Int, _ m: String) { inizia(n, "application/json; charset=utf-8"); pezzo(Data("{\"errore\":\"\(m)\"}".utf8)); fine() }
        guard let id = j["id"] as? String, let metodo = (j["metodo"] as? String)?.uppercased(), metodo == "GET" || metodo == "POST",
              let percorso = j["percorso"] as? String, percorso.hasPrefix("/"), !percorso.contains("..") , !percorso.contains("//"), !percorso.contains("@"), !percorso.contains("\\") else {
            errore(400, "richiesta"); return {}
        }
        blocco.lock(); let meta = voci[id]; blocco.unlock()
        guard let meta, let base = meta["base"] as? String, let auth = meta["auth"] as? String, let tipo = meta["tipo"] as? String else { errore(404, "voce"); return {} }
        guard let url = URL(string: base + percorso), url.host == URL(string: base)?.host else { errore(400, "indirizzo"); return {} }
        var r = URLRequest(url: url); r.httpMethod = metodo
        for (k, v) in (j["intestazioni"] as? [String: String]) ?? [:] where VaultMono.intestazioniAmmesse.contains(k.lowercased()) { r.setValue(v, forHTTPHeaderField: k) }
        if metodo == "POST" { r.httpBody = (j["corpo"] as? String).map { Data($0.utf8) } ?? Data() }
        var annulla: () -> Void = {}
        var annullato = false
        let parti = { (credenziale: String?) in
            if let c = credenziale, !c.isEmpty { auth == "x-api-key" ? r.setValue(c, forHTTPHeaderField: "x-api-key") : r.setValue("Bearer \(c)", forHTTPHeaderField: "Authorization") }
            if annullato { return }
            let flusso = FlussoInoltro(inizia: inizia, pezzo: pezzo, fine: fine)
            let s = URLSession(configuration: self.sessione.configuration, delegate: flusso, delegateQueue: nil)
            let t = s.dataTask(with: r); t.resume()
            annulla = { t.cancel(); s.invalidateAndCancel() }
        }
        if tipo == "abbonamento" {
            tokenAbbonamento(id) { tok, motivo in
                if let tok { parti(tok) } else { errore(401, motivo ?? "accesso") }
            }
        } else {
            guard let v = kcLeggi(id)?["valore"] as? String else { errore(404, "chiave"); return {} }
            parti(v)
        }
        return { annullato = true; annulla() }
    }

    final class FlussoInoltro: NSObject, URLSessionDataDelegate {
        let inizia: (Int, String) -> Void, pezzo: (Data) -> Void, fine: () -> Void
        private var iniziato = false
        init(inizia: @escaping (Int, String) -> Void, pezzo: @escaping (Data) -> Void, fine: @escaping () -> Void) { self.inizia = inizia; self.pezzo = pezzo; self.fine = fine }
        func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive r: URLResponse, completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
            let h = r as? HTTPURLResponse
            iniziato = true
            inizia(h?.statusCode ?? 502, h?.value(forHTTPHeaderField: "Content-Type") ?? "application/octet-stream")
            completionHandler(.allow)
        }
        func urlSession(_ s: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) { pezzo(data) }
        func urlSession(_ s: URLSession, task: URLSessionTask, didCompleteWithError e: Error?) {
            if !iniziato { inizia(502, "application/json; charset=utf-8"); pezzo(Data("{\"errore\":\"rete\"}".utf8)) }
            fine(); s.finishTasksAndInvalidate()
        }
    }
}
