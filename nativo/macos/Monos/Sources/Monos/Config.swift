import Foundation

/// Da dove viene il Workspace.
///  1. `--url http://127.0.0.1:5174/` (o MONOS_URL): un server di sviluppo (`npm run dev`).
///  2. altrimenti la cartella `dist` incorporata nell'app (`Monos.app/Contents/Resources/dist`), o `--dist <cartella>` / MONOS_DIST,
///     servita solo su 127.0.0.1 da un piccolo server dentro l'app.
enum Config {
    private static func arg(_ nome: String, env: String) -> String? {
        let a = CommandLine.arguments
        if let i = a.firstIndex(of: nome), i + 1 < a.count { return a[i + 1] }
        return ProcessInfo.processInfo.environment[env]
    }

    static var urlSviluppo: URL? { arg("--url", env: "MONOS_URL").flatMap(URL.init(string:)) }

    static var cartellaDist: URL? {
        if let p = arg("--dist", env: "MONOS_DIST") { return URL(fileURLWithPath: p) }
        let dentro = Bundle.main.resourceURL?.appendingPathComponent("dist")
        if let d = dentro, FileManager.default.fileExists(atPath: d.appendingPathComponent("index.html").path) { return d }
        return nil
    }
}
