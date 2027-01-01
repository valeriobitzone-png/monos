import AppKit

/// Una schermata del Mac (compagno o app). Solo su richiesta esplicita della pagina (che prima ha chiesto il consenso all'utente).
/// L'immagine esce come testo (JPEG in base64) e non viene scritta su disco.
enum Schermo {
    static func scatta(sotto finestra: NSWindow?, schermo: NSScreen) -> (immagine: String?, errore: String?, rect: CGRect?, img: CGSize?) {
        guard CGPreflightScreenCaptureAccess() else {
            _ = CGRequestScreenCaptureAccess()
            return (nil, "Serve il permesso «Registrazione schermo» per Monos. Si dà in Impostazioni di Sistema, Privacy e sicurezza; poi riapri Monos e riprova.", nil, nil)
        }
        // rettangolo dello schermo in coordinate CoreGraphics (origine in alto a sinistra dello schermo principale)
        let primario = NSScreen.screens.first ?? schermo
        let f = schermo.frame
        let rect = CGRect(x: f.minX, y: primario.frame.height - f.maxY, width: f.width, height: f.height)
        let cg: CGImage?
        if let w = finestra, w.windowNumber > 0 {
            cg = CGWindowListCreateImage(rect, .optionOnScreenBelowWindow, CGWindowID(w.windowNumber), [.bestResolution])   // tutto ciò che sta sotto la finestra di Monos
        } else {
            cg = CGWindowListCreateImage(rect, .optionOnScreenOnly, kCGNullWindowID, [.bestResolution])
        }
        guard let img = cg, img.width > 0 else { return (nil, "Non riesco a catturare lo schermo.", nil, nil) }
        let scala = min(1, 1600 / CGFloat(img.width))
        let w = max(1, Int(CGFloat(img.width) * scala)), h = max(1, Int(CGFloat(img.height) * scala))
        guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return (nil, "Non riesco a preparare la schermata.", nil, nil) }
        ctx.interpolationQuality = .high
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        guard let piccola = ctx.makeImage(),
              let jpg = NSBitmapImageRep(cgImage: piccola).representation(using: .jpeg, properties: [.compressionFactor: 0.7]) else { return (nil, "Non riesco a comprimere la schermata.", nil, nil) }
        return ("data:image/jpeg;base64," + jpg.base64EncodedString(), nil, rect, CGSize(width: w, height: h))
    }
}
