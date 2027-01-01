import Foundation

/// Nucleo di Mono (lato Mac): custode del registro degli eventi. Stesso protocollo di `nucleo/PROTOCOLLO.md` e del server da riga di comando.
/// File: ~/Library/Application Support/Monos/nucleo/eventi.jsonl (un evento per riga, aggiunti in fondo; riscritto per intero, in modo atomico, solo quando si compatta).
/// I numeri `n` non si riusano mai: compattare toglie eventi superati (vedi `nucleo/PROTOCOLLO.md`) ma non rinumera, così ogni dispositivo tiene il suo cursore.
final class NucleoMono {
    private let blocco = NSLock()
    private var eventi: [[String: Any]] = []   // ordinati per "n"; dopo una compattazione la numerazione ha dei buchi
    private var ids = Set<String>()
    private var contatore = 0                  // il numero dell'ultimo evento mai accettato
    private var dalUltimaCompattazione = 0
    private var ultimoRoster: [String: Any]?
    private var ultimiStati: [String: [String: Any]] = [:]
    private let file: URL
    /// Richieste in attesa lunga (`GET /eventi?dopo=N&attendi=25`): restano aperte finché arriva un evento dei tipi chiesti o scade l'attesa.
    private struct Attesa { let id: UUID; let dopo: Int; let tipi: Set<String>?; let risposta: ([String: Any]) -> Void }
    private var attese: [Attesa] = []
    static let maxAttese = 64
    static let maxAttesaSecondi = 25

    static let perRichiesta = 500
    /// Quanto restano gli eventi «di passaggio» (stessa regola di `FINESTRA_TRANSITORI_MS` in registro.ts).
    static let finestra: Int64 = 48 * 3_600_000
    static let soglia = 200
    static let tipiNoti: Set<String> = ["msg", "filo.cancella", "agente.stato", "agente.strumento", "agente.passa", "roster", "reazione", "letto"]

    init() {
        let cartella = Dati.cartella.appendingPathComponent("nucleo", isDirectory: true)
        try? FileManager.default.createDirectory(at: cartella, withIntermediateDirectories: true)
        file = cartella.appendingPathComponent("eventi.jsonl")
        if let testo = try? String(contentsOf: file, encoding: .utf8) {
            for riga in testo.split(separator: "\n") {
                guard let d = riga.data(using: .utf8), let o = try? JSONSerialization.jsonObject(with: d), let e = NucleoMono.valida(o) else { continue }
                // dopo una compattazione le righe portano il loro n; quelle aggiunte dopo no (seguono di uno)
                let nFile = (o as? [String: Any])?["n"] as? Int
                _ = accoda(e, n: nFile)
            }
        }
        ricostruisciUltimi()
        if compatta() > 0 { riscrivi() }
    }

    /// Controlla un evento arrivato dalla rete e lo riscrive pulito, oppure lo scarta.
    static func valida(_ x: Any) -> [String: Any]? {
        guard let e = x as? [String: Any],
              let id = e["id"] as? String, !id.isEmpty, id.count <= 80,
              let tipo = e["tipo"] as? String, ["msg", "filo.cancella", "agente.stato", "agente.strumento", "agente.passa", "roster", "reazione", "letto"].contains(tipo),
              let filo = e["filo"] as? String, !filo.isEmpty, filo.count <= 200,
              let ts = e["ts"] as? NSNumber, CFGetTypeID(ts) != CFBooleanGetTypeID(), ts.doubleValue.isFinite, ts.doubleValue >= 0,
              let disp = e["disp"] as? String, !disp.isEmpty, disp.count <= 80 else { return nil }
        var o: [String: Any] = ["id": id, "tipo": tipo, "filo": filo, "ts": Int64(ts.doubleValue.rounded(.down)), "disp": disp]
        if tipo == "msg" {
            guard let ruolo = e["ruolo"] as? String, ruolo == "utente" || ruolo == "monos",
                  let testo = e["testo"] as? String, !testo.isEmpty, testo.count <= 40_000 else { return nil }
            o["ruolo"] = ruolo; o["testo"] = testo
        }
        if tipo == "agente.stato" {
            guard let stato = e["stato"] as? String, ["libero", "ascolta", "pensa", "lavora", "revisione", "bloccato", "attende", "finito", "errore"].contains(stato) else { return nil }
            o["stato"] = stato
            if let t = e["testo"] as? String, !t.isEmpty { o["testo"] = String(t.prefix(200)) }
        }
        if tipo == "agente.strumento" {
            guard let t = e["testo"] as? String, !t.trimmingCharacters(in: .whitespaces).isEmpty,
                  let esito = e["esito"] as? String, ["avvio", "ok", "errore"].contains(esito) else { return nil }
            o["testo"] = String(t.prefix(200)); o["esito"] = esito
        }
        if tipo == "reazione" {
            // un'emoji (o una faccina MONOS) su un messaggio: `verso` = id del messaggio, `ruolo` = chi reagisce, «-» toglie
            guard let ruolo = e["ruolo"] as? String, ruolo == "utente" || ruolo == "monos",
                  let verso = e["verso"] as? String, !verso.isEmpty, verso.count <= 80,
                  let testo = e["testo"] as? String, !testo.trimmingCharacters(in: .whitespaces).isEmpty, testo.count <= 80 else { return nil }
            o["ruolo"] = ruolo; o["verso"] = verso; o["testo"] = testo
        }
        if tipo == "letto" {
            // «ho visto fin qui»: `verso` = id dell'ultimo messaggio visto, o «*» per le novità dichiarate (come in registro.ts)
            guard let verso = e["verso"] as? String, !verso.isEmpty, verso.count <= 80 else { return nil }
            o["verso"] = verso
        }
        if tipo == "roster" {
            // l'elenco di MONOS e bracci: un solo filo («roster»), un JSON; vale l'ultimo per tempo (come in registro.ts)
            guard filo == "roster", let testo = e["testo"] as? String, !testo.isEmpty, testo.count <= 40_000 else { return nil }
            o["testo"] = testo
        }
        if tipo == "agente.passa" {
            guard let verso = e["verso"] as? String, !verso.isEmpty, verso.count <= 80, verso != filo,
                  let modo = e["modo"] as? String, ["delega", "consegna", "aiuto", "revisione"].contains(modo) else { return nil }
            o["verso"] = verso; o["modo"] = modo
            if let t = e["testo"] as? String, !t.trimmingCharacters(in: .whitespaces).isEmpty { o["testo"] = String(t.prefix(200)) }
        }
        return o
    }

    // ── ordine e compattazione: stessa logica di `registro.ts` (ordina, eSuperato, daTenere) ──
    private static func prima(_ a: [String: Any], _ b: [String: Any]) -> Bool {
        let ta = a["ts"] as? Int64 ?? 0, tb = b["ts"] as? Int64 ?? 0
        return ta != tb ? ta < tb : (a["id"] as? String ?? "") < (b["id"] as? String ?? "")
    }

    private func ricostruisciUltimi() {
        ultimoRoster = nil; ultimiStati = [:]
        for e in eventi { aggiornaUltimi(e) }
    }

    private func aggiornaUltimi(_ e: [String: Any]) {
        switch e["tipo"] as? String {
        case "roster": if ultimoRoster == nil || NucleoMono.prima(ultimoRoster!, e) { ultimoRoster = e }
        case "agente.stato":
            guard let f = e["filo"] as? String else { return }
            if let u = ultimiStati[f] { if NucleoMono.prima(u, e) { ultimiStati[f] = e } } else { ultimiStati[f] = e }
        default: break
        }
    }

    /// Un evento è superato se non cambierebbe più nulla di ciò che si vede. I messaggi, le reazioni e le cancellazioni non si toccano mai.
    private func superato(_ e: [String: Any], _ ora: Int64) -> Bool {
        let ts = e["ts"] as? Int64 ?? 0
        switch e["tipo"] as? String {
        case "roster":
            guard let u = ultimoRoster, (u["id"] as? String) != (e["id"] as? String) else { return false }
            return NucleoMono.prima(e, u)
        case "agente.stato":
            guard ts < ora - NucleoMono.finestra, let f = e["filo"] as? String, let u = ultimiStati[f], (u["id"] as? String) != (e["id"] as? String) else { return false }
            return NucleoMono.prima(e, u)
        case "agente.strumento", "agente.passa": return ts < ora - NucleoMono.finestra
        default: return false
        }
    }

    private static func adesso() -> Int64 { Int64(Date().timeIntervalSince1970 * 1000) }

    /// Toglie gli eventi superati (l'ultimo evento in assoluto resta: tiene fermo il contatore dopo un riavvio). Restituisce quanti. Da chiamare con il blocco preso (o dall'init).
    private func compatta() -> Int {
        let ora = NucleoMono.adesso()
        let ultimoN = eventi.last?["n"] as? Int
        var tenuti: [[String: Any]] = []
        tenuti.reserveCapacity(eventi.count)
        for e in eventi where (e["n"] as? Int) == ultimoN || !superato(e, ora) { tenuti.append(e) }
        let tolti = eventi.count - tenuti.count
        if tolti > 0 {
            let restano = Set(tenuti.compactMap { $0["id"] as? String })
            for e in eventi { if let id = e["id"] as? String, !restano.contains(id) { ids.remove(id) } }
            eventi = tenuti
        }
        dalUltimaCompattazione = 0
        return tolti
    }

    /// Riscrive il file con ciò che resta (ogni riga con il suo n), in modo atomico: o il vecchio o il nuovo, mai a metà.
    private func riscrivi() {
        var righe: [String] = []
        righe.reserveCapacity(eventi.count)
        for e in eventi { if let d = try? JSONSerialization.data(withJSONObject: e, options: [.sortedKeys]), let r = String(data: d, encoding: .utf8) { righe.append(r) } }
        guard let d = (righe.joined(separator: "\n") + "\n").data(using: .utf8) else { return }
        try? d.write(to: file, options: .atomic)
    }

    /// Aggiunge se l'id è nuovo. `n` solo quando si rilegge il file. Da chiamare con il blocco già preso (o dall'init).
    private func accoda(_ e: [String: Any], n: Int? = nil) -> [String: Any]? {
        guard let id = e["id"] as? String, !ids.contains(id) else { return nil }
        ids.insert(id)
        if let n = n, n > contatore { contatore = n } else { contatore += 1 }
        var en = e; en["n"] = contatore
        eventi.append(en)
        return e
    }

    var ultimo: Int { blocco.lock(); defer { blocco.unlock() }; return contatore }

    func aggiungi(_ lista: [Any]) -> (accettati: Int, scartati: Int) {
        blocco.lock()
        var righe: [String] = []
        var scartati = 0
        var tipiNuovi = Set<String>()
        let ora = NucleoMono.adesso()
        for x in lista.prefix(NucleoMono.perRichiesta) {
            guard let v = NucleoMono.valida(x) else { scartati += 1; continue }
            // un evento già superato (un dispositivo rimasto spento rimanda un vecchio elenco) non entra: sarebbe compattato subito
            if let id = v["id"] as? String, !ids.contains(id), superato(v, ora) { continue }
            if let nuovo = accoda(v), let d = try? JSONSerialization.data(withJSONObject: nuovo, options: [.sortedKeys]), let r = String(data: d, encoding: .utf8) {
                righe.append(r)
                if let en = eventi.last { aggiornaUltimi(en) }
                if let t = nuovo["tipo"] as? String { tipiNuovi.insert(t) }
            }
        }
        scartati += max(0, lista.count - NucleoMono.perRichiesta)
        if !righe.isEmpty, let d = (righe.joined(separator: "\n") + "\n").data(using: .utf8) {
            if let h = try? FileHandle(forWritingTo: file) { defer { try? h.close() }; _ = try? h.seekToEnd(); try? h.write(contentsOf: d) }
            else { try? d.write(to: file, options: .atomic) }
        }
        dalUltimaCompattazione += righe.count
        if dalUltimaCompattazione >= NucleoMono.soglia, compatta() > 0 { riscrivi() }
        // chi aspetta un evento di questi tipi si sveglia ora (la risposta parte fuori dal blocco)
        var sveglie: [(([String: Any]) -> Void, [String: Any])] = []
        if !tipiNuovi.isEmpty {
            attese.removeAll { a in
                guard a.tipi == nil || !a.tipi!.isDisjoint(with: tipiNuovi) else { return false }
                sveglie.append((a.risposta, dopoSenzaBlocco(a.dopo, a.tipi)))
                return true
            }
        }
        blocco.unlock()
        for (risposta, corpo) in sveglie { risposta(corpo) }
        return (righe.count, scartati)
    }

    /// L'ultimo elenco MONOS/bracci scritto (per tempo, poi per id), o nil. Stesso criterio di `Archivio.roster()` in registro.ts.
    func roster() -> [String: Any] {
        blocco.lock(); defer { blocco.unlock() }
        guard let r = ultimoRoster else { return ["ts": 0, "testo": ""] }
        return ["ts": r["ts"] ?? 0, "disp": r["disp"] ?? "", "testo": r["testo"] ?? ""]
    }

    /// Gli eventi con n maggiore di `n`. Con `tipi` solo quelli dei tipi indicati: `ultimo` salta comunque in avanti su ciò che non interessa.
    func dopo(_ n: Int, tipi: Set<String>? = nil) -> [String: Any] {
        blocco.lock(); defer { blocco.unlock() }
        return dopoSenzaBlocco(n, tipi)
    }

    /// Da chiamare con il blocco già preso. `lunga: true` dice al client che questo custode sa fare l'attesa lunga.
    private func dopoSenzaBlocco(_ n: Int, _ tipi: Set<String>?) -> [String: Any] {
        let da = max(0, n)
        // ordinati per n: ricerca binaria del primo con n > da
        var a = 0, b = eventi.count
        while a < b { let m = (a + b) / 2; if (eventi[m]["n"] as? Int ?? 0) > da { b = m } else { a = m + 1 } }
        func vale(_ e: [String: Any]) -> Bool { tipi == nil || tipi!.contains(e["tipo"] as? String ?? "") }
        var fetta: [[String: Any]] = []
        var k = a
        while k < eventi.count && fetta.count < NucleoMono.perRichiesta { if vale(eventi[k]) { fetta.append(eventi[k]) }; k += 1 }
        var ancora = false
        while k < eventi.count { if vale(eventi[k]) { ancora = true; break }; k += 1 }
        let ultimoN = ancora ? ((fetta.last?["n"] as? Int) ?? da) : max(contatore, da)
        return ["eventi": fetta, "ultimo": ultimoN, "ancora": ancora, "totale": contatore, "lunga": true]
    }

    /// Attesa lunga: risponde subito se c'è già qualcosa (o se `secondi` è 0, o se il cursore è più avanti del custode: va avvisato del reset);
    /// altrimenti tiene la richiesta fino a un evento dei tipi chiesti o alla scadenza. Restituisce l'id dell'attesa se è rimasta aperta.
    @discardableResult
    func attendi(_ n: Int, tipi: Set<String>?, secondi: Int, risposta: @escaping ([String: Any]) -> Void) -> UUID? {
        blocco.lock()
        let s = min(NucleoMono.maxAttesaSecondi, max(0, secondi))
        let subito = dopoSenzaBlocco(n, tipi)
        let vuota = (subito["eventi"] as? [[String: Any]])?.isEmpty ?? true
        if s == 0 || attese.count >= NucleoMono.maxAttese || !vuota || n > contatore { blocco.unlock(); risposta(subito); return nil }
        let id = UUID()
        attese.append(Attesa(id: id, dopo: n, tipi: tipi, risposta: risposta))
        blocco.unlock()
        DispatchQueue.global().asyncAfter(deadline: .now() + .seconds(s)) { [weak self] in self?.scadenza(id) }
        return id
    }

    private func scadenza(_ id: UUID) {
        blocco.lock()
        guard let i = attese.firstIndex(where: { $0.id == id }) else { blocco.unlock(); return }
        let a = attese.remove(at: i)
        let corpo = dopoSenzaBlocco(a.dopo, a.tipi)
        blocco.unlock()
        a.risposta(corpo)
    }

    /// Il client se n'è andato: l'attesa si toglie (la risposta non serve più).
    func annulla(_ id: UUID) {
        blocco.lock(); attese.removeAll { $0.id == id }; blocco.unlock()
    }
}

/// Come l'app si apre agli altri dispositivi (telefono, Ufficio 3D). Il codice è come una password: sta in un file leggibile solo dall'utente.
/// Di base la rete è ACCESA ma ascolta SOLO sull'indirizzo Tailscale di questo Mac (cifrato, privato): così il telefono già collegato a Tailscale funziona
/// senza altro. In Impostazioni si può spegnere del tutto, o aprire anche alla rete di casa (in chiaro).
struct ConfigRete { var attiva: Bool; var codice: String; var soloTailscale: Bool }

enum Rete {
    static var file: URL { Dati.cartella.appendingPathComponent("rete.json") }

    static func leggi() -> ConfigRete {
        if let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let c = o["codice"] as? String, c.count >= 12 {
            if (o["v"] as? Int ?? 1) >= 2 { return ConfigRete(attiva: o["attiva"] as? Bool ?? true, codice: c, soloTailscale: o["soloTailscale"] as? Bool ?? true) }
            // file della versione precedente (rete spenta di base): una volta sola passa al nuovo di base, tenendo il codice
            let n = ConfigRete(attiva: true, codice: c, soloTailscale: true)
            salva(n); return n
        }
        let nuovo = ConfigRete(attiva: true, codice: nuovoCodice(), soloTailscale: true)
        salva(nuovo)
        return nuovo
    }

    static func salva(_ c: ConfigRete) {
        try? FileManager.default.createDirectory(at: Dati.cartella, withIntermediateDirectories: true)
        guard let d = try? JSONSerialization.data(withJSONObject: ["v": 2, "attiva": c.attiva, "codice": c.codice, "soloTailscale": c.soloTailscale]) else { return }
        try? d.write(to: file, options: .atomic)
        try? FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    }

    static func nuovoCodice() -> String {
        var b = [UInt8](repeating: 0, count: 18)
        if SecRandomCopyBytes(kSecRandomDefault, b.count, &b) != errSecSuccess { b = (0..<18).map { _ in UInt8.random(in: 0...255) } }
        return Data(b).base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    /// Vero se l'indirizzo IPv4 sta nell'intervallo di Tailscale (100.64.0.0/10).
    static func eTailscale(_ ip: String) -> Bool {
        let p = ip.split(separator: ".").compactMap { Int($0) }
        return p.count == 4 && p[0] == 100 && p[1] >= 64 && p[1] <= 127
    }

    /// Indirizzi IPv4 di questo Mac su Tailscale o sulla rete di casa (niente loopback né link-local).
    static func indirizzi() -> [[String: String]] {
        var out: [[String: String]] = []
        var visti = Set<String>()
        var lista: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&lista) == 0, let primo = lista else { return [] }
        defer { freeifaddrs(lista) }
        var p: UnsafeMutablePointer<ifaddrs>? = primo
        while let i = p {
            let f = i.pointee
            if let a = f.ifa_addr, a.pointee.sa_family == UInt8(AF_INET), (f.ifa_flags & UInt32(IFF_UP)) != 0, (f.ifa_flags & UInt32(IFF_LOOPBACK)) == 0 {
                var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                if getnameinfo(a, socklen_t(a.pointee.sa_len), &host, socklen_t(host.count), nil, 0, NI_NUMERICHOST) == 0 {
                    let s = String(cString: host)
                    if !s.hasPrefix("169.254.") && !visti.contains(s) { visti.insert(s); out.append(["ip": s, "tipo": eTailscale(s) ? "tailscale" : "casa"]) }
                }
            }
            p = f.ifa_next
        }
        return out
    }

    static func tailscaleIP() -> String? { indirizzi().first { $0["tipo"] == "tailscale" }?["ip"] }
}
