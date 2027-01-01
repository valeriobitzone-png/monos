import AppKit
import Foundation

/// Voce di Monos dentro il pacchetto dell'app: Python, mlx-audio (MIT) e il modello Qwen3-TTS (Apache-2.0) stanno in
/// Monos.app/Contents/Resources/voce. Il server parte da solo la prima volta che serve, ascolta solo su 127.0.0.1 e si ferma quando l'app si chiude.
/// Nessuna rete e nessun account: il modello è già nel pacchetto (HF_HUB_OFFLINE).
final class VoceMac {
    static let condivisa = VoceMac()
    static let porta = 8791
    private let blocco = NSLock()
    private var processo: Process?
    private var osservatore: NSObjectProtocol?

    static var radice: URL? {
        guard let r = Bundle.main.resourceURL?.appendingPathComponent("voce", isDirectory: true),
              FileManager.default.isExecutableFile(atPath: r.appendingPathComponent("python/bin/python3").path) else { return nil }
        return r
    }
    var presente: Bool { VoceMac.radice != nil }
    var attiva: Bool { blocco.lock(); defer { blocco.unlock() }; return processo?.isRunning == true }

    /// Avvia il server se il pacchetto lo contiene e non è già attivo. Restituisce se è in marcia.
    @discardableResult func avvia() -> Bool {
        guard let r = VoceMac.radice else { return false }
        blocco.lock(); defer { blocco.unlock() }
        if processo?.isRunning == true { return true }
        let p = Process()
        p.executableURL = r.appendingPathComponent("python/bin/python3")
        p.arguments = ["-m", "mlx_audio.server", "--host", "127.0.0.1", "--port", String(VoceMac.porta)]
        var env = ProcessInfo.processInfo.environment
        env["PYTHONPATH"] = r.appendingPathComponent("lib").path
        env["HF_HOME"] = r.appendingPathComponent("hf").path
        env["HF_HUB_OFFLINE"] = "1"; env["PYTHONDONTWRITEBYTECODE"] = "1"
        p.environment = env
        p.currentDirectoryURL = Dati.cartella
        p.standardInput = FileHandle.nullDevice
        let log = Dati.cartella.appendingPathComponent("voce.log")
        FileManager.default.createFile(atPath: log.path, contents: nil)
        let f = try? FileHandle(forWritingTo: log); p.standardOutput = f; p.standardError = f
        do { try p.run() } catch { return false }
        processo = p
        if osservatore == nil {
            osservatore = NotificationCenter.default.addObserver(forName: NSApplication.willTerminateNotification, object: nil, queue: nil) { [weak self] _ in self?.ferma() }
        }
        return true
    }
    func ferma() { blocco.lock(); let p = processo; processo = nil; blocco.unlock(); if p?.isRunning == true { p?.terminate() } }
}
