import Foundation

/// Collegamento in SOLA LETTURA al Cognitive Core, che vive sull'SSD AMBRO e gira da solo a cicli di ricerca.
/// Monos è solo un cliente: legge il battito, l'ultimo ciclo e l'ultimo rapporto; non avvia, non ferma, non scrive nulla nel Core.
enum CognitiveCore {
    static let volume = "/Volumes/AMBRO"
    static let runner = "\(volume)/projects/CognitiveCore/realtest/deepen/local-runner"
    private static let limiteRapporto = 6000

    private static func leggiJSON(_ percorso: String) -> [String: Any]? {
        guard let d = FileManager.default.contents(atPath: percorso) else { return nil }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any]
    }

    private static func data(_ testo: String?) -> Date? {
        guard let t = testo else { return nil }
        let f = ISO8601DateFormatter(); f.formatOptions = [.withInternetDateTime]
        if let d = f.date(from: t) { return d }
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.date(from: t)
    }

    /// Stato del Core. `rapporto` aggiunge il testo dell'ultimo rapporto (tagliato).
    static func stato(rapporto: Bool) -> [String: Any] {
        var o: [String: Any] = ["ok": true, "sola_lettura": true]
        let fm = FileManager.default
        guard fm.fileExists(atPath: volume) else {
            o["montato"] = false; o["stato"] = "volume-non-montato"
            o["messaggio"] = "L’SSD AMBRO non è collegato al Mac: il Cognitive Core non è raggiungibile."
            return o
        }
        o["montato"] = true
        guard fm.fileExists(atPath: runner) else {
            o["stato"] = "core-non-trovato"; o["messaggio"] = "Sull’SSD AMBRO non trovo la cartella del ciclo locale del Cognitive Core."
            return o
        }
        // battito: il Core scrive pid, istante e tra quanti secondi ricontrolla
        if let hb = leggiJSON("\(runner)/state/heartbeat.json") {
            let at = hb["at"] as? String
            let prossimo = (hb["next_check_in_s"] as? NSNumber)?.doubleValue ?? 1800
            var hbo: [String: Any] = ["istante": at ?? "", "prossimo_controllo_s": prossimo]
            if let pid = hb["pid"] as? NSNumber { hbo["pid"] = pid.intValue }
            if let d = data(at) {
                let eta = Date().timeIntervalSince(d)
                hbo["eta_s"] = Int(eta)
                // vivo se l'ultimo battito è entro due intervalli + tolleranza (un ciclo può durare minuti)
                o["vivo"] = eta < prossimo * 2 + 300
            }
            o["battito"] = hbo
        } else { o["vivo"] = false }
        // cicli
        let cartellaCicli = "\(runner)/cycles"
        let cicli = ((try? fm.contentsOfDirectory(atPath: cartellaCicli)) ?? []).filter { $0.range(of: "^L[0-9]+$", options: .regularExpression) != nil }.sorted()
        o["cicli"] = cicli.count
        if let ultimo = cicli.last {
            o["ultimo_ciclo"] = ultimo
            if let r = leggiJSON("\(cartellaCicli)/\(ultimo)/results.json") {
                o["iniziato"] = r["started"] as? String ?? ""
                o["finito"] = r["finished"] as? String ?? ""
                var compiti: [[String: Any]] = []
                var errori = 0
                if let res = r["results"] as? [String: Any] {
                    for (nome, v) in res.sorted(by: { $0.key < $1.key }) {
                        guard let sotto = v as? [String: Any] else { continue }
                        for (chiave, s) in sotto.sorted(by: { $0.key < $1.key }) {
                            guard let dd = s as? [String: Any], let verdetto = dd["verdict"] as? String else { continue }
                            compiti.append(["compito": "\(nome)/\(chiave)", "verdetto": verdetto])
                            if verdetto.contains("error") { errori += 1 }
                        }
                        if let e = sotto["error"] { _ = e; errori += 1 }
                    }
                }
                o["compiti"] = compiti; o["errori"] = errori
            }
        } else { o["stato"] = "nessun-ciclo" }
        if o["stato"] == nil { o["stato"] = (o["vivo"] as? Bool) == true ? "in-corso" : "fermo-o-in-ritardo" }
        if rapporto, let d = fm.contents(atPath: "\(runner)/ULTIMO_REPORT_IT.md") {
            var t = String(decoding: d, as: UTF8.self)
            if t.count > limiteRapporto { t = String(t.prefix(limiteRapporto)) + "\n…(tagliato)" }
            o["rapporto"] = t
        }
        return o
    }
}
