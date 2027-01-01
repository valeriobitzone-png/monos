import Foundation

/// Programmi di intelligenza già installati sul Mac (Claude Code, Codex, Gemini, Grok, Cursor, Qwen Code, Kimi Code).
/// Chi ha un abbonamento li usa attraverso il programma ufficiale, con il SUO accesso: Monos non vede né tocca le credenziali, lancia il programma e legge la risposta.
/// Di base in sola lettura (modalità «plan» / sandbox di sola lettura) e in una cartella vuota: in chat il programma risponde, non agisce sul Mac.
/// Se l'utente concede permessi a quel MONOS (leggere, scrivere, comandi, web, connettori), il programma parte con SOLO quelli, nella cartella scelta.
final class ProgrammiMac {
    struct Programma {
        let id: String, nome: String, comando: String
        let modello: String?                 // opzione per scegliere il modello (nil = non selezionabile da qui)
        let sistema: String?                 // opzione per le istruzioni (nil = si mettono nel testo)
        let accesso: [String]?               // comando che dice se l'utente è collegato (nil = non verificabile)
        let args: (_ prompt: String, _ cartella: String) -> [String]
    }

    static let catalogo: [Programma] = [
        Programma(id: "claude", nome: "Claude Code", comando: "claude", modello: "--model", sistema: nil, accesso: ["auth", "status"],
                  args: { p, _ in ["-p", p, "--permission-mode", "plan", "--tools", ""] }),
        Programma(id: "codex", nome: "Codex (ChatGPT)", comando: "codex", modello: "-m", sistema: nil, accesso: ["login", "status"],
                  args: { p, c in ["exec", "--skip-git-repo-check", "--ephemeral", "-s", "read-only", "-C", c, p] }),
        Programma(id: "gemini", nome: "Gemini CLI", comando: "gemini", modello: "-m", sistema: nil, accesso: nil,
                  args: { p, _ in ["-p", p, "--approval-mode", "plan", "-o", "text", "--skip-trust"] }),
        Programma(id: "grok", nome: "Grok", comando: "grok", modello: "-m", sistema: nil, accesso: ["models"],
                  args: { p, c in ["-p", p, "--permission-mode", "plan", "--cwd", c, "--no-memory"] }),
        Programma(id: "cursor", nome: "Cursor Agent", comando: "cursor-agent", modello: "--model", sistema: nil, accesso: ["status"],
                  args: { p, _ in ["-p", "--mode", "plan", "--trust", "--output-format", "text", p] }),
        Programma(id: "qwen", nome: "Qwen Code", comando: "qwen", modello: "-m", sistema: nil, accesso: nil,
                  args: { p, _ in ["-p", p, "--approval-mode", "plan"] }),
        // OpenCode: «run» con l'agente «plan» (solo lettura); con permessi di scrittura o comandi passa a «build». Provato sul Mac il 11 nov 2026.
        Programma(id: "opencode", nome: "OpenCode", comando: "opencode", modello: "-m", sistema: nil, accesso: ["auth", "list"],
                  args: { p, _ in ["run", "--agent", "plan", p] }),
        // Hermes Agent: «-z» è la risposta singola. Senza permessi di scrittura o comandi usa solo il web (niente file né terminale). Provato sul Mac il 11 nov 2026.
        Programma(id: "hermes", nome: "Hermes Agent", comando: "hermes", modello: "-m", sistema: nil, accesso: nil,
                  args: { p, _ in ["-t", "web", "-z", p] }),
        Programma(id: "kimi", nome: "Kimi Code", comando: "kimi", modello: "-m", sistema: nil, accesso: nil,
                  args: { p, _ in ["--quiet", "--plan", "-p", p] }),
    ]


    /// Permessi concessi dall'utente a un MONOS per questo programma. Solo le categorie che il programma sa far rispettare.
    struct Permessi {
        var leggi = false, scrivi = false, comandi = false, web = false, connettori = false, invii = false
        var cartella: String? = nil
        var qualcuno: Bool { leggi || scrivi || comandi || web || connettori }
        init(_ j: [String: Any]?) {
            guard let j = j else { return }
            leggi = j["leggi"] as? Bool == true; scrivi = j["scrivi"] as? Bool == true; comandi = j["comandi"] as? Bool == true
            web = j["web"] as? Bool == true; connettori = j["connettori"] as? Bool == true; invii = j["invii"] as? Bool == true
            cartella = j["cartella"] as? String
        }
    }

    /// Cartella in cui lavora il programma: quella scelta dall'utente se esiste, è dentro la sua casa e non è la casa stessa; altrimenti una cartella riservata.
    static func cartellaLavoro(_ scelta: String?, id: String) -> String {
        let fm = FileManager.default
        if let c = scelta, c.hasPrefix("/"), !c.contains(".."), c.count < 300 {
            let casa = fm.homeDirectoryForCurrentUser.path
            var dir: ObjCBool = false
            if c.hasPrefix(casa + "/"), fm.fileExists(atPath: c, isDirectory: &dir), dir.boolValue { return c }
        }
        let u = Dati.cartella.appendingPathComponent("lavoro", isDirectory: true).appendingPathComponent(id, isDirectory: true)
        try? fm.createDirectory(at: u, withIntermediateDirectories: true)
        return u.path
    }

    /// Nomi dei server MCP che l'utente ha collegato a Claude Code (solo nomi semplici): servono per permettere solo quelli.
    static func serverMcpClaude() -> [String] {
        let f = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".claude.json")
        guard let d = try? Data(contentsOf: f), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let m = j["mcpServers"] as? [String: Any] else { return [] }
        return m.keys.filter { $0.range(of: "^[A-Za-z0-9_-]{1,60}$", options: .regularExpression) != nil }.sorted()
    }

    /// Argomenti con i permessi. nil = il programma non sa farli rispettare: si resta in sola risposta.
    static func argsConPermessi(_ id: String, _ prompt: String, _ p: Permessi, _ cartella: String) -> [String]? {
        guard p.qualcuno else { return nil }
        switch id {
        case "claude":
            var t: [String] = []
            if p.leggi { t += ["Read", "Grep", "Glob"] }
            if p.scrivi { t += ["Edit", "Write", "NotebookEdit"] }
            if p.comandi { t += ["Bash"] }
            if p.web { t += ["WebSearch", "WebFetch"] }
            if p.connettori {
                // senza «invii»: solo leggere, cercare e preparare bozze (le altre azioni, come inviare, non sono permesse e in modo non interattivo vengono negate)
                let letture = ["get_*", "list_*", "search_*", "read_*", "find_*", "create_draft", "update_draft"]
                for s in serverMcpClaude() { t += p.invii ? ["mcp__\(s)__*"] : letture.map { "mcp__\(s)__\($0)" } }
            }
            if t.isEmpty { return nil }
            return ["-p", prompt, "--permission-mode", p.scrivi ? "acceptEdits" : "default", "--allowedTools", t.joined(separator: ",")]
        case "codex":
            guard p.leggi || p.scrivi || p.comandi else { return nil }
            return ["exec", "--skip-git-repo-check", "--ephemeral", "-s", (p.scrivi || p.comandi) ? "workspace-write" : "read-only", "-C", cartella, prompt]
        case "gemini":
            guard p.leggi || p.scrivi else { return nil }
            return ["-p", prompt, "--approval-mode", p.scrivi ? "auto_edit" : "plan", "-o", "text", "--skip-trust"]
        case "opencode":
            guard p.leggi || p.scrivi || p.comandi else { return nil }
            return ["run", "--agent", (p.scrivi || p.comandi) ? "build" : "plan", prompt]
        case "hermes":
            guard p.leggi || p.scrivi || p.comandi else { return nil }
            return (p.scrivi || p.comandi) ? ["-z", prompt] : ["-t", "web", "-z", prompt]
        default: return nil
        }
    }

    private let coda = DispatchQueue(label: "app.monos.programmi", attributes: .concurrent)
    private let blocco = NSLock()
    private var percorsi: [String: String?] = [:]
    private var quando = Date.distantPast

    static var cartellaVuota: URL {
        let u = Dati.cartella.appendingPathComponent("programmi", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }

    /// Esegue un comando con la shell di accesso (così trova gli stessi programmi del Terminale: Homebrew, ~/.local/bin, nvm…).
    private static func shell(_ riga: String, secondi: Double = 8) -> (uscita: Int32, testo: String)? {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = ["-lc", riga]
        let o = Pipe(); p.standardOutput = o; p.standardError = o; p.standardInput = FileHandle.nullDevice
        do { try p.run() } catch { return nil }
        let fine = DispatchSemaphore(value: 0)
        DispatchQueue.global().async { p.waitUntilExit(); fine.signal() }
        if fine.wait(timeout: .now() + secondi) == .timedOut { p.terminate(); return nil }
        let d = o.fileHandleForReading.readDataToEndOfFile()
        return (p.terminationStatus, String(decoding: d, as: UTF8.self))
    }

    private func trova(_ c: Programma) -> String? {
        blocco.lock()
        if Date().timeIntervalSince(quando) < 60, let v = percorsi[c.id] { blocco.unlock(); return v }
        blocco.unlock()
        let r = ProgrammiMac.shell("command -v \(c.comando)", secondi: 6)
        let p = r.flatMap { $0.uscita == 0 ? $0.testo.split(separator: "\n").last.map(String.init) : nil }
        blocco.lock(); percorsi[c.id] = .some(p); quando = Date(); blocco.unlock()
        return p
    }

    /// true/false se il programma dice se l'utente è collegato, nil se non lo dice. Ricordato per 30 secondi.
    private var statoAccesso: [String: (Bool?, Date)] = [:]
    private func collegato(_ c: Programma) -> Bool? {
        guard let a = c.accesso else { return nil }
        blocco.lock()
        if let v = statoAccesso[c.id], Date().timeIntervalSince(v.1) < 30 { blocco.unlock(); return v.0 }
        blocco.unlock()
        var k: Bool? = nil
        if let r = ProgrammiMac.shell(([c.comando] + a).joined(separator: " "), secondi: 10) {
            let t = r.testo.lowercased()
            let no = t.contains("not authenticated") || t.contains("not logged") || t.contains("logged out") || t.contains("\"loggedin\": false") || t.contains("login required")
            k = r.uscita == 0 && !no
        }
        blocco.lock(); statoAccesso[c.id] = (k, Date()); blocco.unlock()
        return k
    }

    /// Sonde per riconoscere i framework di agenti già sul Mac: solo nomi di comandi e cartelle dentro la home, validati. Non avvia nulla.
    func sonde(comandi: [String], cartelle: [String]) -> [String: Any] {
        func nomeOk(_ n: String) -> Bool { n.range(of: "^[A-Za-z0-9._-]{1,40}$", options: .regularExpression) != nil }
        func cartellaOk(_ c: String) -> Bool { c.hasPrefix("~/") && !c.contains("..") && c.range(of: "^~/[A-Za-z0-9._/-]{1,80}$", options: .regularExpression) != nil }
        var cmd: [String: Bool] = [:], dir: [String: Bool] = [:]
        let l = NSLock(); let g = DispatchGroup()
        for n in comandi.prefix(20) where nomeOk(n) {
            g.enter()
            coda.async {
                let r = ProgrammiMac.shell("command -v \(n)", secondi: 6)
                l.lock(); cmd[n] = (r?.uscita == 0); l.unlock(); g.leave()
            }
        }
        for c in cartelle.prefix(20) where cartellaOk(c) {
            let p = (c as NSString).expandingTildeInPath
            var d: ObjCBool = false
            dir[c] = FileManager.default.fileExists(atPath: p, isDirectory: &d) && d.boolValue
        }
        _ = g.wait(timeout: .now() + 15)
        return ["comandi": cmd, "cartelle": dir]
    }

    /// Elenco con stato: installato? collegato? (collegato = nil quando il programma non lo dice).
    func elenco() -> [String: Any] {
        var out = [[String: Any]](repeating: [:], count: ProgrammiMac.catalogo.count)
        let g = DispatchGroup(); let l = NSLock()
        for (i, c) in ProgrammiMac.catalogo.enumerated() {
            g.enter()
            coda.async {
                var o: [String: Any] = ["id": c.id, "nome": c.nome, "comando": c.comando, "modelloSelezionabile": c.modello != nil]
                if let p = self.trova(c) {
                    o["installato"] = true
                    if let k = self.collegato(c) { o["collegato"] = k }
                    _ = p
                } else { o["installato"] = false }
                l.lock(); out[i] = o; l.unlock(); g.leave()
            }
        }
        _ = g.wait(timeout: .now() + 25)
        return ["programmi": out]
    }

    /// Lancia il programma e passa l'uscita man mano. Restituisce come annullare.
    func esegui(_ j: [String: Any], inizia: @escaping (Int, String) -> Void, pezzo: @escaping (Data) -> Void, fine: @escaping () -> Void) -> () -> Void {
        func errore(_ n: Int, _ m: String) { inizia(n, "application/json; charset=utf-8"); pezzo(Data("{\"errore\":\"\(m)\"}".utf8)); fine() }
        guard let id = j["id"] as? String, let c = ProgrammiMac.catalogo.first(where: { $0.id == id }),
              let prompt = j["prompt"] as? String, !prompt.isEmpty, prompt.utf8.count <= 200_000 else { errore(400, "richiesta"); return {} }
        guard trova(c) != nil else { errore(404, "non installato"); return {} }
        if collegato(c) == false { errore(401, "non collegato: nel Terminale esegui «\(c.comando) login»"); return {} }
        let perm = Permessi(j["permessi"] as? [String: Any])
        let cartella = perm.qualcuno ? ProgrammiMac.cartellaLavoro(perm.cartella, id: c.id) : ProgrammiMac.cartellaVuota.path
        var args = ProgrammiMac.argsConPermessi(c.id, prompt, perm, cartella) ?? c.args(prompt, ProgrammiMac.cartellaVuota.path)
        if let m = j["modello"] as? String, !m.isEmpty, m.count <= 80, m.range(of: "^[A-Za-z0-9_.:/-]+$", options: .regularExpression) != nil, let flag = c.modello {
            args = [flag, m] + args
        }
        // via la shell di accesso, con gli argomenti protetti: niente interpretazione del testo dell'utente
        let riga = ([c.comando] + args).map { "'" + $0.replacingOccurrences(of: "'", with: "'\\''") + "'" }.joined(separator: " ")
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = ["-lc", riga]
        p.currentDirectoryURL = URL(fileURLWithPath: cartella, isDirectory: true)
        let out = Pipe(), err = Pipe()
        p.standardOutput = out; p.standardError = err; p.standardInput = FileHandle.nullDevice
        let l = NSLock()
        var iniziato = false, chiuso = false, ultimaErr = Data()
        func apri() { if !iniziato { iniziato = true; inizia(200, "text/plain; charset=utf-8") } }
        out.fileHandleForReading.readabilityHandler = { h in
            let d = h.availableData
            if d.isEmpty { return }
            l.lock(); apri(); l.unlock()
            pezzo(d)
        }
        err.fileHandleForReading.readabilityHandler = { h in
            let d = h.availableData
            if d.isEmpty { return }
            l.lock(); ultimaErr.append(d); if ultimaErr.count > 4000 { ultimaErr = ultimaErr.suffix(4000) }; l.unlock()
        }
        p.terminationHandler = { q in
            out.fileHandleForReading.readabilityHandler = nil; err.fileHandleForReading.readabilityHandler = nil
            let resto = out.fileHandleForReading.availableData
            l.lock(); defer { l.unlock() }
            if chiuso { return }
            chiuso = true
            if !resto.isEmpty { apri(); pezzo(resto) }
            if !iniziato {
                let t = String(decoding: ultimaErr, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
                let det = String(t.suffix(300)).replacingOccurrences(of: "\"", with: "'").replacingOccurrences(of: "\n", with: " ")
                inizia(q.terminationStatus == 0 ? 200 : 502, "application/json; charset=utf-8")
                pezzo(Data("{\"errore\":\"uscita \(q.terminationStatus)\",\"dettaglio\":\"\(det)\"}".utf8))
            }
            fine()
        }
        do { try p.run() } catch { errore(502, "avvio"); return {} }
        // limite di tempo: 3 minuti
        DispatchQueue.global().asyncAfter(deadline: .now() + 180) { if p.isRunning { p.terminate() } }
        return { if p.isRunning { p.terminate() } }
    }
}
