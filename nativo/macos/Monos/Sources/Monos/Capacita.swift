import Foundation

/// Skill DNA lato Mac: cosa c'è DAVVERO nei framework agentici installati (Claude Code, Hermes, OpenClaw), in SOLA LETTURA,
/// e l'aggiunta di uno SkillPack di MONOS solo dopo il consenso esplicito dell'utente.
/// Si leggono solo nomi e descrizioni di cartelle note: mai chiavi, mai valori di configurazione (dei server MCP si legge solo il nome).
enum CapacitaMac {
    private static let fm = FileManager.default
    private static var casa: URL { fm.homeDirectoryForCurrentUser }
    private static func url(_ tilde: String) -> URL { casa.appendingPathComponent(String(tilde.dropFirst(2))) }

    /// (radice del framework, cartella dove vivono le sue skill) — percorsi dalla documentazione ufficiale di ciascun framework.
    private static func percorsi(_ framework: String) -> (radice: String, skill: String)? {
        switch framework {
        case "claude-code": return ("~/.claude", "~/.claude/skills")
        case "hermes": return ("~/.hermes", "~/.hermes/skills")
        case "openclaw": return ("~/.openclaw", "~/.openclaw/skills")
        default: return nil
        }
    }

    // MARK: lettura

    private static func pulisci(_ s: String) -> String? {
        var v = s.trimmingCharacters(in: .whitespaces)
        if v.count >= 2, v.hasPrefix("\""), v.hasSuffix("\"") { v = String(v.dropFirst().dropLast()) }
        if v.isEmpty || v == ">" || v == "|" { return nil }
        return String(v.prefix(200))
    }

    /// Nome e descrizione dall'intestazione di un SKILL.md o di un agente (solo i primi 4 KB).
    private static func intestazione(_ f: URL) -> (nome: String?, descrizione: String?) {
        guard let h = try? FileHandle(forReadingFrom: f) else { return (nil, nil) }
        defer { try? h.close() }
        let d = (try? h.read(upToCount: 4096)) ?? Data()
        let righe = String(decoding: d, as: UTF8.self).components(separatedBy: "\n")
        guard righe.first?.trimmingCharacters(in: .whitespaces) == "---" else { return (nil, nil) }
        var nome: String?, descr: String?
        for r in righe.dropFirst() {
            if r.trimmingCharacters(in: .whitespaces) == "---" { break }
            if r.hasPrefix("name:") { nome = pulisci(String(r.dropFirst(5))) }
            else if r.hasPrefix("description:") { descr = pulisci(String(r.dropFirst(12))) }
        }
        return (nome, descr)
    }

    private static func sottocartelle(_ u: URL) -> [URL] {
        let l = (try? fm.contentsOfDirectory(at: u, includingPropertiesForKeys: [.isDirectoryKey], options: [.skipsHiddenFiles])) ?? []
        return l.filter { (try? $0.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true }.sorted { $0.lastPathComponent < $1.lastPathComponent }
    }

    /// Cartelle di skill: ogni sottocartella con un SKILL.md è una skill; fino a `livelli` livelli di raggruppamento.
    private static func skill(in dir: URL, livelli: Int, origine: String, max: Int = 300) -> [[String: Any]] {
        var out: [[String: Any]] = []
        func visita(_ u: URL, _ l: Int) {
            for c in sottocartelle(u) {
                if out.count >= max { return }
                let f = c.appendingPathComponent("SKILL.md")
                if fm.fileExists(atPath: f.path) {
                    let h = intestazione(f)
                    var v: [String: Any] = ["tipo": "skill", "nome": h.nome ?? c.lastPathComponent, "origine": origine]
                    if let d = h.descrizione { v["descrizione"] = d }
                    out.append(v)
                } else if l > 1 { visita(c, l - 1) }
            }
        }
        visita(dir, livelli)
        return out
    }

    private static func json(_ u: URL) -> [String: Any]? {
        guard let d = try? Data(contentsOf: u), d.count < 8_000_000 else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    /// Quadro del framework: voci trovate + note oneste su ciò che NON si è potuto leggere.
    static func elenco(_ framework: String) -> [String: Any] {
        guard let p = percorsi(framework) else { return ["framework": framework, "rilevato": false, "voci": [], "note": ["Framework non supportato da questa versione di Monos."]] }
        let radice = url(p.radice)
        guard fm.fileExists(atPath: radice.path) else {
            return ["framework": framework, "rilevato": false, "voci": [], "note": ["Non trovo \(p.radice) su questo Mac: il framework non risulta installato o non è mai stato avviato."]]
        }
        var voci: [[String: Any]] = []
        var note: [String] = []
        switch framework {
        case "claude-code":
            voci += skill(in: url("~/.claude/skills"), livelli: 1, origine: "utente")
            // subagenti personali
            let agenti = url("~/.claude/agents")
            for f in ((try? fm.contentsOfDirectory(at: agenti, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles])) ?? []) where f.pathExtension == "md" {
                let h = intestazione(f)
                var v: [String: Any] = ["tipo": "subagente", "nome": h.nome ?? f.deletingPathExtension().lastPathComponent, "origine": "utente"]
                if let d = h.descrizione { v["descrizione"] = d }
                voci.append(v)
            }
            // server MCP dichiarati a livello utente: solo i NOMI (la configurazione può contenere chiavi e non si legge)
            if let j = json(casa.appendingPathComponent(".claude.json")), let mcp = j["mcpServers"] as? [String: Any] {
                for k in mcp.keys.sorted().prefix(60) { voci.append(["tipo": "mcp", "nome": String(k.prefix(80)), "origine": "utente"]) }
            }
            // hook: solo gli eventi usati
            if let j = json(url("~/.claude/settings.json")), let h = j["hooks"] as? [String: Any] {
                for k in h.keys.sorted().prefix(20) { voci.append(["tipo": "hook", "nome": String(k.prefix(60)), "origine": "utente"]) }
            }
            if fm.fileExists(atPath: url("~/.claude/CLAUDE.md").path) { voci.append(["tipo": "istruzioni", "nome": "CLAUDE.md personale", "origine": "utente"]) }
            // plugin installati: i nomi dall'elenco di Claude Code (nome@marketplace); nessun percorso né configurazione
            if let j = json(url("~/.claude/plugins/installed_plugins.json")), let pl = j["plugins"] as? [String: Any] {
                for k in pl.keys.sorted().prefix(80) {
                    let nome = String(k.split(separator: "@").first ?? Substring(k))
                    let da = k.contains("@") ? String(k.split(separator: "@").last ?? "") : ""
                    var v: [String: Any] = ["tipo": "plugin", "nome": String(nome.prefix(80)), "origine": "plugin"]
                    if !da.isEmpty { v["descrizione"] = "Plugin installato da \(da.prefix(60))" }
                    voci.append(v)
                }
            }
            // skill dei plugin installati (ricerca limitata)
            let plugin = url("~/.claude/plugins")
            if let it = fm.enumerator(at: plugin, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles, .skipsPackageDescendants]) {
                var visitati = 0, trovati = 0
                var visti = Set<String>(voci.compactMap { $0["nome"] as? String })
                while let f = it.nextObject() as? URL {
                    visitati += 1
                    if visitati > 8000 || trovati >= 200 { break }
                    guard f.lastPathComponent == "SKILL.md", f.path.contains("/skills/") else { continue }
                    let h = intestazione(f)
                    let nome = h.nome ?? f.deletingLastPathComponent().lastPathComponent
                    if visti.contains(nome) { continue }
                    visti.insert(nome); trovati += 1
                    var v: [String: Any] = ["tipo": "skill", "nome": nome, "origine": "plugin"]
                    if let d = h.descrizione { v["descrizione"] = d }
                    voci.append(v)
                }
            }
            note.append("Skill di progetto (.claude/ nei progetti) e server MCP di progetto non si leggono da qui.")
        case "hermes":
            voci += skill(in: url("~/.hermes/skills"), livelli: 3, origine: "utente")
            voci += sottocartelle(url("~/.hermes/plugins")).prefix(60).map { ["tipo": "plugin", "nome": String($0.lastPathComponent.prefix(80)), "origine": "plugin"] as [String: Any] }
            note.append("L'elenco include le skill fornite con Hermes.")
            note.append("Server MCP e cartelle esterne di skill stanno in ~/.hermes/config.yaml: MONOS non le legge, verificale in Hermes.")
        case "openclaw":
            voci += skill(in: url("~/.openclaw/skills"), livelli: 2, origine: "utente")
            voci += skill(in: url("~/.agents/skills"), livelli: 2, origine: "utente")
            voci += skill(in: url("~/.openclaw/workspace/skills"), livelli: 2, origine: "progetto")
            voci += sottocartelle(url("~/.openclaw/extensions")).prefix(60).map { ["tipo": "plugin", "nome": String($0.lastPathComponent.prefix(80)), "origine": "plugin"] as [String: Any] }
            note.append("Le skill incluse con OpenClaw, quelle dei plugin e i permessi per agente non si leggono da qui.")
        default: break
        }
        return ["framework": framework, "rilevato": true, "voci": voci, "note": note, "cartellaSkill": p.skill]
    }

    // MARK: aggiunta di uno SkillPack (solo con consenso)

    /// Scrive UNA cartella con un SKILL.md nella cartella delle skill del framework. Non sovrascrive, non crea il framework, non tocca altro.
    static func installa(_ j: [String: Any]) -> (stato: Int, corpo: [String: Any]) {
        guard (j["consenso"] as? Bool) == true else { return (400, ["errore": "Serve il consenso dell'utente."]) }
        guard let fw = j["framework"] as? String, let id = j["id"] as? String, let testo = j["contenuto"] as? String,
              let p = percorsi(fw) else { return (400, ["errore": "Richiesta non valida."]) }
        guard id.range(of: "^monos-[a-z0-9-]{1,48}$", options: .regularExpression) != nil else { return (400, ["errore": "Nome della skill non valido."]) }
        guard testo.utf8.count <= 20_000, testo.hasPrefix("---\nname: \(id)\n") else { return (400, ["errore": "Il file non è uno SKILL.md di Monos."]) }
        guard fm.fileExists(atPath: url(p.radice).path) else { return (409, ["errore": "Il framework non risulta installato su questo Mac."]) }
        let base = fw == "hermes" ? url("~/.hermes/skills/monos") : url(p.skill)
        let cartella = base.appendingPathComponent(id, isDirectory: true)
        guard !fm.fileExists(atPath: cartella.path) else { return (409, ["errore": "Esiste già una skill con questo nome: non la sovrascrivo."]) }
        do {
            try fm.createDirectory(at: cartella, withIntermediateDirectories: true)
            try testo.write(to: cartella.appendingPathComponent("SKILL.md"), atomically: true, encoding: .utf8)
        } catch { return (500, ["errore": "Non sono riuscito a scrivere il file."]) }
        let mostra = cartella.path.replacingOccurrences(of: casa.path, with: "~") + "/SKILL.md"
        return (200, ["ok": true, "percorso": mostra])
    }
}
