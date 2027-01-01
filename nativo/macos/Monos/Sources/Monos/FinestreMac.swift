import AppKit
import CoreGraphics

/// Rettangolo di una finestra del Mac, nelle coordinate della pagina overlay (origine in alto a sinistra, y verso il basso).
struct FinestraMac: Encodable, Equatable {
    let id: String
    let l: Double, t: Double, r: Double, b: Double
    let app: String
    var numero: Int = 0
    var pid: Int = 0
    var larg: Double = 0, alt: Double = 0   // misure vere dell'intera finestra (il tratto l…r può essere solo la parte non coperta)
}

enum FinestreMac {
    /// Finestre normali visibili (livello 0), dalla più in primo piano, senza le nostre.
    /// `origineCG` = angolo in alto a sinistra dell'overlay in coordinate CoreGraphics (origine in alto a sinistra dello schermo principale).
    /// Il bordo superiore di una finestra è calpestabile solo nei tratti non coperti da una finestra davanti (ogni tratto libero è una voce).
    /// Posizione e dimensione delle finestre NON richiedono il permesso «Registrazione schermo»; i titoli sì, e non servono.
    static func elenco(origineCG: CGPoint, dimensione: CGSize, escludiPID: pid_t) -> [FinestraMac] {
        guard let lista = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] else { return [] }
        var davanti: [CGRect] = []
        var out: [FinestraMac] = []
        for info in lista {
            guard (info[kCGWindowLayer as String] as? Int) == 0,
                  (info[kCGWindowOwnerPID as String] as? pid_t) != escludiPID,
                  ((info[kCGWindowAlpha as String] as? Double) ?? 1) > 0.1,
                  let bd = info[kCGWindowBounds as String] as? NSDictionary,
                  let rect = CGRect(dictionaryRepresentation: bd as CFDictionary) else { continue }
            defer { davanti.append(rect) }
            guard rect.width >= 120, rect.height >= 60 else { continue }
            // Il bordo alto è calpestabile solo nei tratti NON coperti da una finestra davanti: altrimenti il MONOS resterebbe seduto
            // «nell'aria», sopra il contenuto di un'altra finestra. Si tolgono dal bordo gli intervalli delle finestre che lo coprono.
            let y = rect.minY + 2
            let coperti: [(Double, Double)] = davanti.filter { $0.minY <= y && $0.maxY >= y }.map { (Double($0.minX), Double($0.maxX)) }.sorted { $0.0 < $1.0 }
            var liberi: [(Double, Double)] = []
            var x = Double(rect.minX)
            for (a, b) in coperti { if a > x { liberi.append((x, min(a, Double(rect.maxX)))) }; x = max(x, b); if x >= Double(rect.maxX) { break } }
            if x < Double(rect.maxX) { liberi.append((x, Double(rect.maxX))) }
            let numero = (info[kCGWindowNumber as String] as? Int) ?? 0
            let nome = (info[kCGWindowOwnerName as String] as? String) ?? ""
            for (k, tratto) in liberi.filter({ $0.1 - $0.0 >= 120 }).enumerated() {
                out.append(FinestraMac(id: "w\(numero)_\(k)",
                                       l: tratto.0 - Double(origineCG.x), t: Double(rect.minY - origineCG.y),
                                       r: tratto.1 - Double(origineCG.x), b: Double(rect.maxY - origineCG.y),
                                       app: nome, numero: numero, pid: Int((info[kCGWindowOwnerPID as String] as? pid_t) ?? 0), larg: Double(rect.width), alt: Double(rect.height)))
            }
        }
        return out
    }

    /// Miniatura viva di UNA finestra (JPEG in base64, mai su disco). Serve il permesso «Registrazione schermo», senza non si scatta nulla
    /// e il tavolo mostra la scheda col solo nome dell'app. Non si chiede il permesso da qui: lo chiede l'utente dalla pagina dello schermo.
    static func miniatura(numero: Int, larghezzaMax: CGFloat = 720) -> String? {
        guard numero > 0, CGPreflightScreenCaptureAccess(),
              let img = CGWindowListCreateImage(.null, .optionIncludingWindow, CGWindowID(numero), [.boundsIgnoreFraming, .nominalResolution]),
              img.width > 8, img.height > 8 else { return nil }
        let k = min(1, larghezzaMax / CGFloat(img.width))
        let w = max(1, Int(CGFloat(img.width) * k)), h = max(1, Int(CGFloat(img.height) * k))
        guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return nil }
        ctx.interpolationQuality = .medium
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        guard let piccola = ctx.makeImage(), let jpg = NSBitmapImageRep(cgImage: piccola).representation(using: .jpeg, properties: [.compressionFactor: 0.6]) else { return nil }
        return "data:image/jpeg;base64," + jpg.base64EncodedString()
    }

    /// Il tocco sullo schermo del tavolo: l'app di quella finestra passa davanti. Solo se la finestra esiste ancora fra quelle visibili
    /// (il numero arriva dalla pagina, quindi si riconferma qui) e non è una nostra.
    @discardableResult
    static func portaAvanti(numero: Int, escludiPID: pid_t) -> Bool {
        guard numero > 0, let lista = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]],
              let info = lista.first(where: { ($0[kCGWindowNumber as String] as? Int) == numero }),
              (info[kCGWindowLayer as String] as? Int) == 0,
              let pid = info[kCGWindowOwnerPID as String] as? pid_t, pid != escludiPID,
              let app = NSRunningApplication(processIdentifier: pid) else { return false }
        return app.activate(options: [.activateIgnoringOtherApps])
    }
}
