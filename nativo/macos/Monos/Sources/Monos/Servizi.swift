import Foundation
import Network

/// Servizi locali che Monos può trovare sul Mac e, per uno solo per ora (Laya-MLX), installare e avviare da sé.
/// Rilevamento: la porta di ognuno ascolta su 127.0.0.1? Installazione: solo ricette fisse, mai comandi arrivati dalla pagina.
final class ServiziMac {
    static let condivisi = ServiziMac()
    struct Servizio { let id: String; let porta: UInt16; let comando: String? }
    static let noti: [Servizio] = [
        Servizio(id: "hermes", porta: 8642, comando: "hermes"),
        Servizio(id: "laya-mlx", porta: 8767, comando: nil),
        Servizio(id: "rizzo-flow", porta: 8017, comando: "rizzo"),
        Servizio(id: "thx-02", porta: 8200, comando: nil),
        Servizio(id: "voce", porta: 8791, comando: nil),
    ]
    private let blocco = NSLock()
    private var installando: Set<String> = []
    private var errori: [String: String] = [:]
    private var avviati: [String: Process] = [:]

    /// true se qualcosa ascolta su 127.0.0.1:porta (prova di connessione breve).
    static func ascolta(_ porta: UInt16) -> Bool {
        let c = NWConnection(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: porta)!, using: .tcp)
        let s = DispatchSemaphore(value: 0); var ok = false
        c.stateUpdateHandler = { st in
            switch st { case .ready: ok = true; s.signal(); case .failed, .cancelled: s.signal(); case .waiting: s.signal(); default: break }
        }
        c.start(queue: .global())
        _ = s.wait(timeout: .now() + 1.0); c.cancel()
        return ok
    }

    private func comandoEsiste(_ n: String) -> Bool {
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = ["-lc", "command -v \(n)"]
        p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return false }
        let f = DispatchSemaphore(value: 0); DispatchQueue.global().async { p.waitUntilExit(); f.signal() }
        if f.wait(timeout: .now() + 6) == .timedOut { p.terminate(); return false }
        return p.terminationStatus == 0
    }

    func stato() -> [String: Any] {
        var out: [String: Any] = [:]
        let g = DispatchGroup(); let l = NSLock()
        for s in ServiziMac.noti {
            g.enter()
            DispatchQueue.global().async {
                var o: [String: Any] = ["attivo": ServiziMac.ascolta(s.porta)]
                if let c = s.comando { o["comando"] = self.comandoEsiste(c) }
                if s.id == "hermes" { o["cartella"] = FileManager.default.fileExists(atPath: NSHomeDirectory() + "/.hermes") }
                if let r = ServiziMac.ricette[s.id] {
                    o["installato"] = r.installato()
                    self.blocco.lock(); o["inCorso"] = self.installando.contains(s.id); if let e = self.errori[s.id] { o["errore"] = e }; self.blocco.unlock()
                }
                l.lock(); out[s.id] = o; l.unlock(); g.leave()
            }
        }
        _ = g.wait(timeout: .now() + 12)
        return out
    }

    /// Ricette fisse: ogni servizio ha un ambiente dedicato dentro i dati di Monos. Non tocca nient'altro sul Mac e non esegue mai comandi arrivati dalla pagina.
    struct Ricetta {
        let cartella: String            // sotto i dati di Monos
        let installa: String            // riga zsh; può usare $UV (uv, scaricato se manca)
        let segno: String               // file creato a fine installazione
        let avvia: String               // riga zsh per avviare in primo piano (cwd = lavoro)
        let lavoro: String              // sottocartella di lavoro ("" = la cartella)
        func dir() -> String { let u = Dati.cartella.appendingPathComponent(cartella, isDirectory: true); try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true); return u.path }
        func installato() -> Bool { FileManager.default.fileExists(atPath: dir() + "/" + segno) }
    }
    static let uvPrima = "UV=$(command -v uv || true); if [ -z \"$UV\" ]; then python3 -m venv .uvboot && .uvboot/bin/pip install -q uv && UV=\"$PWD/.uvboot/bin/uv\"; fi; "
    static let ricette: [String: Ricetta] = [
        "laya-mlx": Ricetta(cartella: "decisori/laya",
            installa: uvPrima + "$UV venv --python 3.12 .venv && $UV pip install --python .venv/bin/python laya-mlx && touch .pronto",
            segno: ".pronto", avvia: "LAYA_HOST=127.0.0.1 LAYA_PORT=8767 HF_HUB_DISABLE_XET=1 exec .venv/bin/laya-mlx-serve", lavoro: ""),
        // Rizzo Flow: ricetta del suo README per Mac Apple Silicon (backend mlx); i pesi (alcuni GB) si scaricano con `rizzo download`
        "rizzo-flow": Ricetta(cartella: "decisori/rizzo",
            installa: uvPrima + "{ [ -d rizzo-flow ] || git clone --depth 1 https://github.com/Rizzo-AI-Academy/rizzo-flow; } && cd rizzo-flow && $UV sync --locked --extra mlx && HF_HUB_DISABLE_XET=1 $UV run --no-sync rizzo download && touch ../.pronto",
            segno: ".pronto", avvia: "exec .venv/bin/rizzo serve --bits 8 --host 127.0.0.1 --port 8017", lavoro: "rizzo-flow"),
        // THX-02: pacchetto `thx02[server]` e pesi (circa 10 GB). Su Mac gira su CPU: lento, ma funziona senza GPU Nvidia.
        "thx-02": Ricetta(cartella: "decisori/thx02",
            installa: uvPrima + "$UV venv --python 3.12 .venv && $UV pip install --python .venv/bin/python 'thx02[server]' huggingface_hub && HF_HUB_DISABLE_XET=1 .venv/bin/python -c \"from huggingface_hub import snapshot_download; snapshot_download('HAL-X-AI/THX-02', local_dir='THX-02')\" && touch .pronto",
            segno: ".pronto", avvia: "exec .venv/bin/thx02-serve --model THX-02 --device cpu --no-fast --host 127.0.0.1 --port 8200", lavoro: ""),
    ]

    func installa(_ id: String) -> Bool {
        guard let r = ServiziMac.ricette[id] else { return false }
        blocco.lock()
        if installando.contains(id) { blocco.unlock(); return true }
        installando.insert(id); errori[id] = nil; blocco.unlock()
        DispatchQueue.global().async {
            let dir = r.dir()
            let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = ["-lc", "cd '\(dir)' && " + r.installa]
            let log = Pipe(); p.standardOutput = log; p.standardError = log; p.standardInput = FileHandle.nullDevice
            do { try p.run(); let d = log.fileHandleForReading.readDataToEndOfFile(); p.waitUntilExit()
                let testo = String(decoding: d.suffix(600), as: UTF8.self)
                self.blocco.lock(); if p.terminationStatus != 0 || !r.installato() { self.errori[id] = "Installazione non riuscita: " + testo.trimmingCharacters(in: .whitespacesAndNewlines) }; self.blocco.unlock()
            } catch { self.blocco.lock(); self.errori[id] = "Non riesco ad avviare l'installazione."; self.blocco.unlock() }
            self.blocco.lock(); self.installando.remove(id); self.blocco.unlock()
        }
        return true
    }

    /// Avvia il servizio solo su 127.0.0.1; si ferma quando si chiude Monos.
    func avvia(_ id: String) -> Bool {
        guard let r = ServiziMac.ricette[id], r.installato() else { return false }
        blocco.lock(); defer { blocco.unlock() }
        if avviati[id]?.isRunning == true { return true }
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/zsh")
        let lavoro = r.lavoro.isEmpty ? r.dir() : r.dir() + "/" + r.lavoro
        p.arguments = ["-lc", "cd '\(lavoro)' && " + r.avvia]
        p.standardInput = FileHandle.nullDevice; p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        do { try p.run() } catch { return false }
        avviati[id] = p
        NotificationCenter.default.addObserver(forName: Notification.Name("NSApplicationWillTerminateNotification"), object: nil, queue: nil) { _ in p.terminate() }
        return true
    }
}
