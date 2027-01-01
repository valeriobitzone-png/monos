import Foundation

/// I dati che l'app condivide con il compagno: i MONOS e poche impostazioni. Li scrive l'app (la finestra), che è la fonte;
/// il compagno li legge. File: ~/Library/Application Support/Monos/dati.json. Niente chiavi né indirizzi dei server.
enum Dati {
    static let chiavi = ["monos", "bracci", "compagno", "compagnoId", "presenza", "parlaRisposte", "tema", "introduzione"]

    static var cartella: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Monos", isDirectory: true)
    }
    static var file: URL { cartella.appendingPathComponent("dati.json") }

    static func leggi() -> [String: Any] {
        guard let d = try? Data(contentsOf: file), let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [:] }
        return o
    }

    static func salva(_ o: [String: Any]) {
        try? FileManager.default.createDirectory(at: cartella, withIntermediateDirectories: true)
        guard let d = try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys]) else { return }
        try? d.write(to: file, options: .atomic)
    }

    /// Il testo JSON, pronto da mettere dentro una pagina.
    static func json(_ o: [String: Any]) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return "{}" }
        return s
    }
}

extension Dati {
    /// Una lista di dizionari come testo JSON.
    static func jsonLista(_ l: [[String: String]]) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: l), let s = String(data: d, encoding: .utf8) else { return "[]" }
        return s
    }
}
