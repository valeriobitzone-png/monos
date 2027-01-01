import AppKit
import Foundation

// Prova dei connettori senza aprire finestre: `Monos --connettori scopri` oppure
// `Monos --connettori blender <info|converti> <file> [formato_uscita]` (stampa il risultato in JSON ed esce).
let argomenti = CommandLine.arguments
if let i = argomenti.firstIndex(of: "--connettori") {
    func stampa(_ o: Any) {
        let d = (try? JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys])) ?? Data()
        print(String(decoding: d, as: UTF8.self))
    }
    let a = Array(argomenti.dropFirst(i + 1))
    if a.first == "scopri" { stampa(Connettori.scopri()); exit(0) }
    if a.first == "cognitive" { stampa(CognitiveCore.stato(rapporto: a.contains("--rapporto"))); exit(0) }
    if a.count >= 2, ["godot-importa", "freecad-step"].contains(a[0]), let dati = FileManager.default.contents(atPath: a[1]) {
        var r = a[0] == "godot-importa" ? Connettori.godotImporta(base64: dati.base64EncodedString()) : Connettori.freecadStep(base64: dati.base64EncodedString())
        if let b64 = r["b64"] as? String, let out = Data(base64Encoded: b64) { let dest = (a[1] as NSString).deletingPathExtension + "_freecad.stl"; FileManager.default.createFile(atPath: dest, contents: out); r["b64"] = "(\(out.count) byte scritti in \(dest))" }
        stampa(r); exit(0)
    }
    if a.count >= 2, a[0] == "openscad", let src = try? String(contentsOfFile: a[1], encoding: .utf8) {
        var r = Connettori.openscadRenderizza(sorgente: src)
        if let b64 = r["b64"] as? String, let out = Data(base64Encoded: b64) { let dest = (a[1] as NSString).deletingPathExtension + "_openscad.stl"; FileManager.default.createFile(atPath: dest, contents: out); r["b64"] = "(\(out.count) byte scritti in \(dest))" }
        stampa(r); exit(0)
    }
    if a.count >= 3, a[0] == "blender", let dati = FileManager.default.contents(atPath: a[2]) {
        let ext = (a[2] as NSString).pathExtension.lowercased()
        var r = Connettori.blender(op: a[1], nome: (a[2] as NSString).lastPathComponent, formatoIn: ext, base64: dati.base64EncodedString(), formatoOut: a.count > 3 ? a[3] : nil)
        if let b64 = r["b64"] as? String, let out = Data(base64Encoded: b64), a.count > 3 {
            let dest = (a[2] as NSString).deletingPathExtension + "_convertito." + a[3]
            FileManager.default.createFile(atPath: dest, contents: out); r["b64"] = "(\(out.count) byte scritti in \(dest))"
        }
        stampa(r); exit(0)
    }
    print("uso: Monos --connettori scopri | cognitive [--rapporto] | godot-importa <file.glb> | freecad-step <file.step> | openscad <file.scad> | blender <info|converti> <file> [formato]"); exit(2)
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)   // finestra e icona nel Dock; il compagno vive anche con la finestra chiusa
app.run()
