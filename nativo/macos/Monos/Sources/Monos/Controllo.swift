import AppKit
import Carbon.HIToolbox
import ApplicationServices

/// Competenze desktop del compagno, lato Mac. La pagina decide e chiede il consenso; questo lato RICONTROLLA tutto
/// (arresto, vocabolario chiuso, indirizzi sicuri) e fa solo ciò che sa fare davvero: aprire un'app, aprire un indirizzo.
/// Scorrere e scrivere dentro altre app richiedono il permesso Accessibilità: non sono implementati e rispondono «non ancora».
enum Controllo {
    /// Le sole app apribili da una macro (stesso elenco della pagina).
    static let appAmmesse: Set<String> = ["Safari", "Google Chrome", "Firefox", "Notes", "Calendar", "Music", "Finder", "Terminal", "Maps", "Photos", "Calculator", "Xcode", "Visual Studio Code"]

    struct Esito { let ok: Bool; let errore: String? }

    static func esegui(_ passo: [String: Any]) -> Esito {
        switch passo["tipo"] as? String {
        case "apri_app":
            guard let nome = passo["app"] as? String, appAmmesse.contains(nome) else { return Esito(ok: false, errore: "App non ammessa.") }
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
            p.arguments = ["-a", nome]               // argomenti separati: nessuna shell di mezzo
            do { try p.run(); p.waitUntilExit() } catch { return Esito(ok: false, errore: "Non riesco ad aprire \(nome).") }
            return p.terminationStatus == 0 ? Esito(ok: true, errore: nil) : Esito(ok: false, errore: "\(nome) non si apre (è installata?).")
        case "apri_url":
            guard let testo = passo["url"] as? String, let url = urlSicuro(testo) else { return Esito(ok: false, errore: "Indirizzo non sicuro.") }
            return NSWorkspace.shared.open(url) ? Esito(ok: true, errore: nil) : Esito(ok: false, errore: "Non riesco ad aprire l’indirizzo.")
        case "scorri", "scrivi", "tasto", "clicca":
            return input(passo)
        default:
            return Esito(ok: false, errore: "Passo sconosciuto.")
        }
    }

    // MARK: mouse e tastiera (permesso Accessibilità)

    /// I giochi non si giocano al posto tuo: con un gioco in primo piano mouse e tastiera restano fermi (anche se la pagina lo chiedesse).
    static let giochi = try! NSRegularExpression(pattern: "(steam|epic ?games|league of legends|riot|valorant|minecraft|fortnite|cyberpunk|battle\\.net|blizzard|geforce)", options: .caseInsensitive)
    static func giocoInPrimoPiano() -> Bool {
        guard let app = NSWorkspace.shared.frontmostApplication else { return false }
        let t = "\(app.localizedName ?? "") \(app.bundleIdentifier ?? "")"
        return giochi.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)) != nil
    }
    static func fidato(chiedi: Bool) -> Bool {
        AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: chiedi] as CFDictionary)
    }
    private static let tasti: [String: CGKeyCode] = ["invio": 36, "tab": 48, "esc": 53, "spazio": 49, "backspace": 51, "su": 126, "giu": 125, "sinistra": 123, "destra": 124]

    static func input(_ passo: [String: Any]) -> Esito {
        guard fidato(chiedi: true) else {
            return Esito(ok: false, errore: "Serve il permesso «Accessibilità» per Monos (Impostazioni di Sistema, Privacy e sicurezza). L’ho richiesto: concedilo, poi riprova.")
        }
        if giocoInPrimoPiano() { return Esito(ok: false, errore: "Sei in un gioco: non gioco al posto tuo. Posso solo consigliarti a parole.") }
        switch passo["tipo"] as? String {
        case "clicca":
            guard let x = (passo["x"] as? NSNumber)?.doubleValue, let y = (passo["y"] as? NSNumber)?.doubleValue else { return Esito(ok: false, errore: "Coordinate mancanti.") }
            let p = CGPoint(x: x, y: y)
            // dentro uno schermo vero (coordinate CoreGraphics, origine in alto a sinistra dello schermo principale)
            guard let primario = NSScreen.screens.first, NSScreen.screens.contains(where: { s in
                CGRect(x: s.frame.minX, y: primario.frame.height - s.frame.maxY, width: s.frame.width, height: s.frame.height).contains(p) }) else { return Esito(ok: false, errore: "Il punto è fuori dallo schermo.") }
            for t in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
                CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap)
                usleep(40_000)
            }
            return Esito(ok: true, errore: nil)
        case "scorri":
            let su = (passo["direzione"] as? String) == "su"
            CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: su ? 6 : -6, wheel2: 0, wheel3: 0)?.post(tap: .cghidEventTap)
            return Esito(ok: true, errore: nil)
        case "tasto":
            guard let nome = passo["tasto"] as? String, let codice = tasti[nome] else { return Esito(ok: false, errore: "Tasto non ammesso.") }
            // se è Esc e la scorciatoia d'arresto su Esc è attiva, la si sospende un attimo: il compagno non deve fermarsi da solo
            let sospesa = codice == 53 && ScorciatoiaArresto.condivisa?.sospendiEsc() == true
            for giu in [true, false] { CGEvent(keyboardEventSource: nil, virtualKey: codice, keyDown: giu)?.post(tap: .cghidEventTap); usleep(30_000) }
            if sospesa { usleep(120_000); ScorciatoiaArresto.condivisa?.escAttivo(true) }
            return Esito(ok: true, errore: nil)
        case "scrivi":
            guard let testo = passo["testo"] as? String, !testo.isEmpty, testo.count <= 200 else { return Esito(ok: false, errore: "Testo non valido.") }
            if IsSecureEventInputEnabled() { return Esito(ok: false, errore: "Il campo è protetto (password): lo scrivi tu.") }
            let unità = Array(testo.utf16)
            var i = 0
            while i < unità.count {
                let pezzo = Array(unità[i..<min(i + 16, unità.count)]); i += 16
                for giu in [true, false] {
                    let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: giu)
                    e?.keyboardSetUnicodeString(stringLength: pezzo.count, unicodeString: pezzo)
                    e?.post(tap: .cghidEventTap)
                }
                usleep(20_000)
            }
            return Esito(ok: true, errore: nil)
        default: return Esito(ok: false, errore: "Passo sconosciuto.")
        }
    }

    /// Solo http/https verso host pubblici, senza credenziali: stesse regole della pagina.
    static func urlSicuro(_ testo: String) -> URL? {
        guard let u = URL(string: testo.trimmingCharacters(in: .whitespaces)), let schema = u.scheme?.lowercased(), schema == "http" || schema == "https",
              u.user == nil, u.password == nil, let host = u.host?.lowercased(), host.contains(".") else { return nil }
        if host == "localhost" || host == "127.0.0.1" || host == "0.0.0.0" { return nil }
        if host.hasPrefix("10.") || host.hasPrefix("192.168.") || host.hasPrefix("169.254.") { return nil }
        if host.hasPrefix("172."), let s = host.split(separator: ".").dropFirst().first, let n = Int(s), (16...31).contains(n) { return nil }
        return u
    }

    /// App in primo piano e se è a schermo intero (una sua finestra grande quanto uno schermo). Nessun permesso richiesto.
    static func contesto(escludiPID: pid_t) -> [String: Any]? {
        guard let app = NSWorkspace.shared.frontmostApplication, app.processIdentifier != escludiPID else { return nil }
        var intero = false
        if let lista = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] {
            for info in lista where (info[kCGWindowOwnerPID as String] as? pid_t) == app.processIdentifier && (info[kCGWindowLayer as String] as? Int) == 0 {
                if let bd = info[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: bd as CFDictionary),
                   NSScreen.screens.contains(where: { abs($0.frame.width - r.width) < 2 && abs($0.frame.height - r.height) < 2 }) { intero = true; break }
            }
        }
        return ["app": app.localizedName ?? "", "bundle": app.bundleIdentifier ?? "", "schermoIntero": intero]
    }

    /// Da quanti millisecondi non arriva un evento di tastiera o mouse (di chiunque, in questa sessione). Nessun permesso richiesto.
    static func inattivoMs() -> Int {
        let s = CGEventSource.secondsSinceLastEventType(.combinedSessionState, eventType: CGEventType(rawValue: ~0)!)
        return s.isFinite && s >= 0 ? Int(s * 1000) : 0
    }
}

/// Scorciatoia globale ⌃⌥⌘ . (punto) per fermare tutto, anche con un'altra app in primo piano. Non richiede permessi.
final class ScorciatoiaArresto {
    private var ref: EventHotKeyRef?
    private var refEsc: EventHotKeyRef?
    private var gestore: EventHandlerRef?
    private var scadenza: Timer?
    fileprivate static var azione: (() -> Void)?
    /// La scorciatoia installata dall'app (serve a `Controllo.input` per sospendere Esc quando è il compagno a premerlo).
    static weak var condivisa: ScorciatoiaArresto?

    func installa(_ azione: @escaping () -> Void) {
        ScorciatoiaArresto.azione = azione
        ScorciatoiaArresto.condivisa = self
        var tipo = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { _, _, _ in
            DispatchQueue.main.async { ScorciatoiaArresto.azione?() }
            return noErr
        }, 1, &tipo, nil, &gestore)
        let id = EventHotKeyID(signature: OSType(0x4D4F4E53), id: 1)
        RegisterEventHotKey(UInt32(kVK_ANSI_Period), UInt32(controlKey | optionKey | cmdKey), id, GetApplicationEventTarget(), 0, &ref)
    }

    /// Esc ferma tutto SOLO mentre il compagno sta usando mouse e tastiera. Finché è attivo, Esc non arriva all'app in primo piano:
    /// per questo si toglie a fine lavoro, all'arresto e comunque dopo 5 minuti senza rinnovo (se la pagina muore non resta catturato).
    func escAttivo(_ v: Bool) {
        scadenza?.invalidate(); scadenza = nil
        if !v { if let r = refEsc { UnregisterEventHotKey(r); refEsc = nil }; return }
        if refEsc == nil {
            let id = EventHotKeyID(signature: OSType(0x4D4F4E53), id: 2)
            RegisterEventHotKey(UInt32(kVK_Escape), 0, id, GetApplicationEventTarget(), 0, &refEsc)
        }
        scadenza = Timer.scheduledTimer(withTimeInterval: 300, repeats: false) { [weak self] _ in self?.escAttivo(false) }
    }
    /// Toglie Esc per un momento; dice se era attivo (chi chiama lo rimette).
    func sospendiEsc() -> Bool {
        guard let r = refEsc else { return false }
        UnregisterEventHotKey(r); refEsc = nil
        return true
    }
}
