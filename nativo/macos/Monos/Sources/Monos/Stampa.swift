import Foundation
import AppKit

/// Stampa 3D: il pacchetto 3MF preparato dallo Studio si salva in Documenti/MONOS Studio/Stampa e si apre in Bambu Studio.
/// Il guscio non slicia e non parla con la stampante: lo fa Bambu Studio (profili, supporti, invio all'X2D).
enum Stampa {
    struct Esito { let ok: Bool; let errore: String?; let percorso: String?; let aperto: Bool }
    static let nomiApp = ["BambuStudio", "Bambu Studio"]

    /// Nome sicuro: solo lettere, numeri, trattino e underscore; estensione sempre .3mf.
    static func nomeSicuro(_ nome: String) -> String {
        var base = nome
        if base.lowercased().hasSuffix(".3mf") { base = String(base.dropLast(4)) }
        let pulito = String(base.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" })
        let corto = String(pulito.prefix(60))
        return (corto.isEmpty ? "scomposizione" : corto) + ".3mf"
    }

    static func cartella() -> URL? {
        guard let doc = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return nil }
        let c = doc.appendingPathComponent("MONOS Studio", isDirectory: true).appendingPathComponent("Stampa", isDirectory: true)
        do { try FileManager.default.createDirectory(at: c, withIntermediateDirectories: true) } catch { return nil }
        return c
    }

    static func salvaEApri(nome: String, base64: String) -> Esito {
        guard let dati = Data(base64Encoded: base64), dati.count > 0, dati.count <= 80_000_000 else { return Esito(ok: false, errore: "Pacchetto non valido.", percorso: nil, aperto: false) }
        // un 3MF è uno zip: deve cominciare con «PK»
        guard dati.count > 4, dati[0] == 0x50, dati[1] == 0x4B else { return Esito(ok: false, errore: "Non è un file 3MF.", percorso: nil, aperto: false) }
        guard let dir = cartella() else { return Esito(ok: false, errore: "Non riesco a creare la cartella in Documenti.", percorso: nil, aperto: false) }
        let url = dir.appendingPathComponent(nomeSicuro(nome))
        do { try dati.write(to: url, options: .atomic) } catch { return Esito(ok: false, errore: "Non riesco a salvare il file.", percorso: nil, aperto: false) }
        for app in nomiApp {
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
            p.arguments = ["-a", app, url.path]      // argomenti separati: nessuna shell di mezzo
            do { try p.run(); p.waitUntilExit() } catch { continue }
            if p.terminationStatus == 0 { return Esito(ok: true, errore: nil, percorso: url.path, aperto: true) }
        }
        // salvato ma Bambu Studio non c'è: si mostra il file nel Finder
        NSWorkspace.shared.activateFileViewerSelecting([url])
        return Esito(ok: true, errore: "File salvato, ma Bambu Studio non si apre (è installato?).", percorso: url.path, aperto: false)
    }
}
