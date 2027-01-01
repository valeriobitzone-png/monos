import Foundation

/// Connettori verso programmi già installati sul Mac (Blender, Bambu Studio, FreeCAD, OpenSCAD, Godot…).
/// Regole: Monos non installa niente da solo; ogni operazione è in una lista fissa (nessun comando libero, nessuna shell di mezzo);
/// i file entrano ed escono solo dalla cartella Documenti/MONOS Studio/Connettori; ogni esecuzione ha un tempo massimo.
enum Connettori {
    struct Strumento { let id: String, nome: String, comando: String?, app: String?, interno: String?, versione: [String] }

    static let catalogo: [Strumento] = [
        Strumento(id: "blender", nome: "Blender", comando: "blender", app: "Blender", interno: nil, versione: ["--version"]),
        Strumento(id: "bambu", nome: "Bambu Studio", comando: nil, app: "BambuStudio", interno: nil, versione: []),
        Strumento(id: "freecad", nome: "FreeCAD", comando: "freecadcmd", app: "FreeCAD", interno: "Contents/Resources/bin/freecadcmd", versione: ["--version"]),
        Strumento(id: "openscad", nome: "OpenSCAD", comando: "openscad", app: "OpenSCAD", interno: "Contents/MacOS/OpenSCAD", versione: ["--version"]),
        Strumento(id: "godot", nome: "Godot", comando: "godot", app: "Godot", interno: "Contents/MacOS/Godot", versione: ["--version"]),
        Strumento(id: "python3", nome: "Python 3", comando: "python3", app: nil, interno: nil, versione: ["--version"]),
        Strumento(id: "node", nome: "Node.js", comando: "node", app: nil, interno: nil, versione: ["--version"]),
    ]

    static var cartella: URL? {
        guard let doc = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return nil }
        let c = doc.appendingPathComponent("MONOS Studio", isDirectory: true).appendingPathComponent("Connettori", isDirectory: true)
        do { try FileManager.default.createDirectory(at: c, withIntermediateDirectories: true) } catch { return nil }
        return c
    }

    /// Esegue un eseguibile (percorso assoluto, argomenti separati) con tempo massimo; l'uscita va su file per non bloccarsi sul buffer.
    static func esegui(_ eseguibile: String, _ args: [String], secondi: Double, uscita: URL? = nil, ambiente: [String: String] = [:]) -> (stato: Int32, testo: String, scaduto: Bool)? {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: eseguibile); p.arguments = args
        if !ambiente.isEmpty { p.environment = ProcessInfo.processInfo.environment.merging(ambiente) { _, nuovo in nuovo } }
        let file = uscita ?? FileManager.default.temporaryDirectory.appendingPathComponent("monos-\(UUID().uuidString).log")
        FileManager.default.createFile(atPath: file.path, contents: nil)
        guard let h = try? FileHandle(forWritingTo: file) else { return nil }
        p.standardOutput = h; p.standardError = h; p.standardInput = FileHandle.nullDevice
        do { try p.run() } catch { try? h.close(); return nil }
        let fine = DispatchSemaphore(value: 0)
        DispatchQueue.global().async { p.waitUntilExit(); fine.signal() }
        var scaduto = false
        if fine.wait(timeout: .now() + secondi) == .timedOut { scaduto = true; p.terminate(); _ = fine.wait(timeout: .now() + 3) }
        try? h.close()
        let d = (try? Data(contentsOf: file)) ?? Data()
        if uscita == nil { try? FileManager.default.removeItem(at: file) }
        return (p.terminationStatus, String(decoding: d.suffix(200_000), as: UTF8.self), scaduto)
    }

    private static func cercaComando(_ c: String) -> String? {
        // la shell di accesso serve solo per trovare il percorso (come fa il Terminale); poi si lancia il percorso assoluto
        guard c.range(of: "^[a-z0-9]+$", options: .regularExpression) != nil else { return nil }
        guard let r = esegui("/bin/zsh", ["-lc", "command -v \(c)"], secondi: 6), r.stato == 0 else { return nil }
        return r.testo.split(separator: "\n").last.map(String.init)
    }

    private static func cercaApp(_ nome: String) -> String? {
        let home = NSHomeDirectory()
        for base in ["/Applications", "\(home)/Applications", "\(home)/Downloads", "\(home)/Desktop"] {
            let p = "\(base)/\(nome).app"
            if FileManager.default.fileExists(atPath: p) { return p }
        }
        // l'app può stare altrove (es. su un altro disco): Spotlight la trova per nome, senza shell
        if nome.range(of: "^[A-Za-z0-9 ]+$", options: .regularExpression) != nil,
           let r = esegui("/usr/bin/mdfind", ["kMDItemFSName == '\(nome).app'"], secondi: 6), r.stato == 0,
           let primo = r.testo.split(separator: "\n").map(String.init).first(where: { $0.hasSuffix("/\(nome).app") && !$0.contains("/.Trash") }) { return primo }
        return nil
    }

    /// Cosa c'è davvero sul Mac. Mai «installato» se non è stato trovato un file vero.
    static func scopri() -> [[String: Any]] {
        catalogo.map { s in
            var o: [String: Any] = ["id": s.id, "nome": s.nome, "stato": "non-trovato"]
            let app = s.app.flatMap { cercaApp($0) }
            let interno = app.flatMap { a in s.interno.map { "\(a)/\($0)" } }.flatMap { FileManager.default.isExecutableFile(atPath: $0) ? $0 : nil }
            let cmd = s.comando.flatMap { cercaComando($0) } ?? interno
            if let c = cmd {
                o["stato"] = "installato"; o["percorso"] = c
                if !s.versione.isEmpty, let r = esegui(c, s.versione, secondi: 8), !r.scaduto {
                    if let riga = r.testo.split(separator: "\n").first(where: { $0.contains(where: { $0.isNumber }) }) { o["versione"] = String(riga).trimmingCharacters(in: .whitespaces) }
                }
            } else if let a = app {
                o["stato"] = "installato"; o["percorso"] = a
                if let v = Bundle(path: a)?.infoDictionary?["CFBundleShortVersionString"] as? String { o["versione"] = v }
            }
            if let a = app { o["app"] = a }
            return o
        }
    }

    // MARK: Blender (operazioni fisse)

    static let formatiIn: Set<String> = ["glb", "gltf", "obj", "stl", "fbx"]
    static let formatiOut: Set<String> = ["glb", "obj", "stl", "fbx"]
    static let operazioni: Set<String> = ["info", "converti"]

    static func nomeSicuro(_ n: String) -> String {
        let base = (n as NSString).deletingPathExtension
        let p = String(base.unicodeScalars.map { CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" ? Character($0) : "_" })
        return String(p.prefix(50)).isEmpty ? "modello" : String(p.prefix(50))
    }

    /// Il programma Python è nostro e fisso: dal chiamante arrivano solo operazione, file e formato, già validati qui.
    static let scriptBlender = #"""
import bpy, bmesh, sys, os, json
a = sys.argv[sys.argv.index('--') + 1:]
op, src, dst = a[0], a[1], (a[2] if len(a) > 2 else '')
def fine(o):
    print('MONOS_JSON ' + json.dumps(o)); sys.stdout.flush()
IMP = {
    '.glb': lambda p: bpy.ops.import_scene.gltf(filepath=p), '.gltf': lambda p: bpy.ops.import_scene.gltf(filepath=p),
    '.obj': lambda p: bpy.ops.wm.obj_import(filepath=p), '.stl': lambda p: bpy.ops.wm.stl_import(filepath=p),
    '.fbx': lambda p: bpy.ops.import_scene.fbx(filepath=p),
}
EXP = {
    '.glb': lambda p: bpy.ops.export_scene.gltf(filepath=p, export_format='GLB'),
    '.obj': lambda p: bpy.ops.wm.obj_export(filepath=p), '.stl': lambda p: bpy.ops.wm.stl_export(filepath=p),
    '.fbx': lambda p: bpy.ops.export_scene.fbx(filepath=p),
}
try:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    IMP[os.path.splitext(src)[1].lower()](src)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    verts = tris = aperti = 0
    mn = [1e30] * 3; mx = [-1e30] * 3
    for o in meshes:
        bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        verts += len(bm.verts); tris += sum(len(f.verts) - 2 for f in bm.faces)
        aperti += sum(1 for e in bm.edges if not e.is_manifold)
        for v in bm.verts:
            for i in range(3):
                mn[i] = min(mn[i], v.co[i]); mx[i] = max(mx[i], v.co[i])
        bm.free()
    info = {'oggetti': len(meshes), 'vertici': verts, 'triangoli': tris, 'bordiAperti': aperti,
            'chiusa': bool(meshes) and aperti == 0,
            'ingombro': [round(mx[i] - mn[i], 4) for i in range(3)] if meshes else [0, 0, 0]}
    if op == 'converti':
        EXP[os.path.splitext(dst)[1].lower()](dst)
        info['scritto'] = os.path.exists(dst) and os.path.getsize(dst) > 0
    fine({'ok': True, 'op': op, 'info': info, 'blender': bpy.app.version_string})
except Exception as e:
    fine({'ok': False, 'errore': str(e)[:300]})
"""#

    /// `base64` = il file di partenza; per «converti» si dice il formato d'arrivo. Risponde con le misure e (se converti) il file in base64.
    static func blender(op: String, nome: String, formatoIn: String, base64: String, formatoOut: String?) -> [String: Any] {
        guard operazioni.contains(op) else { return ["ok": false, "errore": "Operazione non consentita."] }
        guard formatiIn.contains(formatoIn) else { return ["ok": false, "errore": "Formato di partenza non supportato."] }
        if op == "converti" { guard let f = formatoOut, formatiOut.contains(f) else { return ["ok": false, "errore": "Formato d'arrivo non supportato."] } }
        guard let dati = Data(base64Encoded: base64), dati.count > 0, dati.count <= 200_000_000 else { return ["ok": false, "errore": "File non valido o troppo grande."] }
        guard let b = cercaComando("blender") else { return ["ok": false, "errore": "Blender non è installato (non trovato)."] }
        guard let dir = cartella else { return ["ok": false, "errore": "Non riesco a creare la cartella in Documenti."] }
        let id = UUID().uuidString.prefix(8)
        let base = nomeSicuro(nome)
        let inUrl = dir.appendingPathComponent("\(base)-\(id).\(formatoIn)")
        let outUrl = dir.appendingPathComponent("\(base)-\(id)-out.\(formatoOut ?? "glb")")
        let py = dir.appendingPathComponent("blender_op.py")
        defer { try? FileManager.default.removeItem(at: inUrl); try? FileManager.default.removeItem(at: outUrl) }
        do {
            try dati.write(to: inUrl, options: .atomic)
            try scriptBlender.write(to: py, atomically: true, encoding: .utf8)
        } catch { return ["ok": false, "errore": "Non riesco a scrivere i file di lavoro."] }
        let args = ["-b", "--factory-startup", "--python", py.path, "--", op, inUrl.path] + (op == "converti" ? [outUrl.path] : [])
        guard let r = esegui(b, args, secondi: 120) else { return ["ok": false, "errore": "Blender non si avvia."] }
        if r.scaduto { return ["ok": false, "errore": "Blender ha impiegato troppo e è stato fermato."] }
        guard let riga = r.testo.split(separator: "\n").last(where: { $0.hasPrefix("MONOS_JSON ") }),
              let d = String(riga.dropFirst(11)).data(using: .utf8),
              var o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else {
            return ["ok": false, "errore": "Blender non ha risposto come previsto (uscita \(r.stato))."]
        }
        if op == "converti", o["ok"] as? Bool == true {
            guard let out = try? Data(contentsOf: outUrl), out.count > 0, out.count <= 200_000_000 else { return ["ok": false, "errore": "Blender non ha scritto il file."] }
            o["b64"] = out.base64EncodedString(); o["formato"] = formatoOut
        }
        return o
    }

    /// Scarica il file di un modello generato (Meshy): solo https, solo host del fornitore, tetto di dimensione. Non scrive su disco.
    static func scarica(url testo: String) -> [String: Any] {
        guard let u = URL(string: testo), u.scheme == "https", let host = u.host?.lowercased(), host == "meshy.ai" || host.hasSuffix(".meshy.ai"), u.user == nil else {
            return ["ok": false, "errore": "Scarico solo da indirizzi https di Meshy."]
        }
        var out: [String: Any] = ["ok": false, "errore": "Scarico non riuscito."]
        let sem = DispatchSemaphore(value: 0)
        var r = URLRequest(url: u); r.timeoutInterval = 90
        URLSession.shared.dataTask(with: r) { d, resp, err in
            defer { sem.signal() }
            guard err == nil, let d, let h = resp as? HTTPURLResponse, h.statusCode == 200 else { out = ["ok": false, "errore": "Il server non ha dato il file."]; return }
            guard d.count <= 150_000_000 else { out = ["ok": false, "errore": "File troppo grande (oltre 150 MB)."]; return }
            out = ["ok": true, "b64": d.base64EncodedString(), "byte": d.count]
        }.resume()
        if sem.wait(timeout: .now() + 100) == .timedOut { return ["ok": false, "errore": "Scarico scaduto."] }
        return out
    }

    // MARK: eseguibili trovati

    /// Percorso dell'eseguibile di uno strumento del catalogo (comando nel PATH oppure dentro l'app), o nil.
    static func eseguibile(_ id: String) -> String? {
        guard let s = catalogo.first(where: { $0.id == id }) else { return nil }
        let app = s.app.flatMap { cercaApp($0) }
        let interno = app.flatMap { a in s.interno.map { "\(a)/\($0)" } }.flatMap { FileManager.default.isExecutableFile(atPath: $0) ? $0 : nil }
        return s.comando.flatMap { cercaComando($0) } ?? interno
    }

    private static func cartellaLavoro(_ prefisso: String) -> URL? {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent("monos-\(prefisso)-\(UUID().uuidString.prefix(8))")
        return (try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)) != nil ? u : nil
    }

    // MARK: Godot (importazione verificata, senza finestra)

    /// Programma GDScript nostro e fisso: carica il modello importato, lo istanzia e conta mesh e triangoli.
    static let scriptGodot = """
    extends SceneTree
    func conta(n: Node, r: Dictionary) -> void:
    \tif n is MeshInstance3D:
    \t\tr["mesh"] += 1
    \t\tvar m: Mesh = n.mesh
    \t\tif m != null:
    \t\t\tfor i in m.get_surface_count():
    \t\t\t\tvar a = m.surface_get_arrays(i)
    \t\t\t\tif a[Mesh.ARRAY_INDEX] != null: r["tri"] += int(a[Mesh.ARRAY_INDEX].size() / 3)
    \t\t\t\telif a[Mesh.ARRAY_VERTEX] != null: r["tri"] += int(a[Mesh.ARRAY_VERTEX].size() / 3)
    \tfor c in n.get_children(): conta(c, r)
    func _init():
    \tvar ps = load("res://modello.glb")
    \tif ps == null:
    \t\tprint("MONOS_JSON:" + JSON.stringify({"ok": false}))
    \t\tquit(1); return
    \tvar inst = ps.instantiate()
    \tvar r = {"mesh": 0, "tri": 0}
    \tconta(inst, r)
    \tprint("MONOS_JSON:" + JSON.stringify({"ok": true, "mesh": r["mesh"], "tri": r["tri"]}))
    \tquit(0)
    """

    /// Importa un .glb in un progetto Godot temporaneo e dice se Godot lo ha davvero importato e che cosa contiene.
    static func godotImporta(base64: String) -> [String: Any] {
        guard let g = eseguibile("godot") else { return ["ok": false, "errore": "Godot non è installato (non trovato)."] }
        guard let dati = Data(base64Encoded: base64), dati.count > 0, dati.count <= 200_000_000 else { return ["ok": false, "errore": "File non valido o troppo grande."] }
        guard let dir = cartellaLavoro("godot") else { return ["ok": false, "errore": "Non riesco a creare la cartella di lavoro."] }
        defer { try? FileManager.default.removeItem(at: dir) }
        do {
            try dati.write(to: dir.appendingPathComponent("modello.glb"))
            try "config_version=5\n[application]\nconfig/name=\"monos_prova\"\n".write(to: dir.appendingPathComponent("project.godot"), atomically: true, encoding: .utf8)
            try scriptGodot.write(to: dir.appendingPathComponent("leggi.gd"), atomically: true, encoding: .utf8)
        } catch { return ["ok": false, "errore": "Non riesco a scrivere i file di lavoro."] }
        let versione = esegui(g, ["--version"], secondi: 10)?.testo.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        guard let imp = esegui(g, ["--headless", "--path", dir.path, "--import"], secondi: 120), !imp.scaduto else { return ["ok": false, "errore": "L'importazione di Godot è scaduta.", "godot": versione] }
        let importati = ((try? FileManager.default.contentsOfDirectory(atPath: dir.appendingPathComponent(".godot/imported").path)) ?? []).filter { $0.hasSuffix(".scn") }
        guard !importati.isEmpty else { return ["ok": false, "errore": "Godot non ha prodotto la scena importata.", "godot": versione] }
        guard let letto = esegui(g, ["--headless", "--path", dir.path, "--script", "res://leggi.gd"], secondi: 60), !letto.scaduto,
              let riga = letto.testo.split(separator: "\n").first(where: { $0.hasPrefix("MONOS_JSON:") }),
              let j = (try? JSONSerialization.jsonObject(with: Data(riga.dropFirst("MONOS_JSON:".count).utf8))) as? [String: Any], (j["ok"] as? Bool) == true else {
            return ["ok": false, "errore": "Godot ha importato il file ma non riesco a leggerne la scena.", "godot": versione]
        }
        return ["ok": true, "godot": versione, "importato": true, "mesh": j["mesh"] ?? 0, "triangoli": j["tri"] ?? 0]
    }

    // MARK: OpenSCAD (da codice .scad a mesh)

    /// Compila un sorgente OpenSCAD in STL. Il sorgente lo scrive chi chiama; si limita dimensione e tempo.
    static func openscadRenderizza(sorgente: String) -> [String: Any] {
        guard let o = eseguibile("openscad") else { return ["ok": false, "errore": "OpenSCAD non è installato (non trovato)."] }
        guard !sorgente.isEmpty, sorgente.utf8.count <= 200_000 else { return ["ok": false, "errore": "Sorgente vuoto o troppo lungo."] }
        guard !sorgente.contains("import(") && !sorgente.contains("include <") && !sorgente.contains("use <") && !sorgente.contains("surface(") else { return ["ok": false, "errore": "Il sorgente non può leggere altri file."] }
        guard let dir = cartellaLavoro("scad") else { return ["ok": false, "errore": "Non riesco a creare la cartella di lavoro."] }
        defer { try? FileManager.default.removeItem(at: dir) }
        let inUrl = dir.appendingPathComponent("p.scad"), outUrl = dir.appendingPathComponent("p.stl")
        do { try sorgente.write(to: inUrl, atomically: true, encoding: .utf8) } catch { return ["ok": false, "errore": "Non riesco a scrivere i file di lavoro."] }
        guard let r = esegui(o, ["-o", outUrl.path, inUrl.path], secondi: 120), !r.scaduto else { return ["ok": false, "errore": "OpenSCAD ha impiegato troppo."] }
        guard r.stato == 0, let d = FileManager.default.contents(atPath: outUrl.path), d.count > 0 else { return ["ok": false, "errore": "OpenSCAD non ha prodotto il modello.", "dettaglio": String(r.testo.suffix(400))] }
        return ["ok": true, "b64": d.base64EncodedString(), "formato": "stl", "byte": d.count, "openscad": (esegui(o, ["--version"], secondi: 8)?.testo ?? "").trimmingCharacters(in: .whitespacesAndNewlines)]
    }

    // MARK: FreeCAD (STEP → mesh con controlli di geometria esatta)

    static let scriptFreeCAD = """
    import os, json
    import Part, MeshPart
    src = os.environ["MONOS_IN"]; out = os.environ["MONOS_OUT"]
    s = Part.Shape(); s.read(src)
    if s.isNull():
    \tprint("MONOS_JSON:" + json.dumps({"ok": False}))
    else:
    \tm = MeshPart.meshFromShape(Shape=s, LinearDeflection=0.1, AngularDeflection=0.5)
    \tm.write(out)
    \tbb = s.BoundBox
    \tprint("MONOS_JSON:" + json.dumps({"ok": True, "solidi": len(s.Solids), "facce": len(s.Faces), "valido": bool(s.isValid()), "volume": s.Volume, "ingombro": [bb.XLength, bb.YLength, bb.ZLength], "triangoli": m.CountFacets}))
    """

    /// Legge un file STEP con FreeCAD, ne misura volume, ingombro e validità, e restituisce anche la mesh STL.
    static func freecadStep(base64: String) -> [String: Any] {
        guard let f = eseguibile("freecad") else { return ["ok": false, "errore": "FreeCAD non è installato (non trovato)."] }
        guard let dati = Data(base64Encoded: base64), dati.count > 0, dati.count <= 100_000_000 else { return ["ok": false, "errore": "File non valido o troppo grande."] }
        guard let dir = cartellaLavoro("freecad") else { return ["ok": false, "errore": "Non riesco a creare la cartella di lavoro."] }
        defer { try? FileManager.default.removeItem(at: dir) }
        let inUrl = dir.appendingPathComponent("in.step"), outUrl = dir.appendingPathComponent("out.stl"), py = dir.appendingPathComponent("op.py")
        do { try dati.write(to: inUrl); try scriptFreeCAD.write(to: py, atomically: true, encoding: .utf8) } catch { return ["ok": false, "errore": "Non riesco a scrivere i file di lavoro."] }
        guard let r = esegui(f, [py.path], secondi: 120, ambiente: ["MONOS_IN": inUrl.path, "MONOS_OUT": outUrl.path]), !r.scaduto else { return ["ok": false, "errore": "FreeCAD ha impiegato troppo."] }
        guard let riga = r.testo.split(separator: "\n").first(where: { $0.hasPrefix("MONOS_JSON:") }),
              let j = (try? JSONSerialization.jsonObject(with: Data(riga.dropFirst("MONOS_JSON:".count).utf8))) as? [String: Any], (j["ok"] as? Bool) == true,
              let stl = FileManager.default.contents(atPath: outUrl.path), stl.count > 84 else { return ["ok": false, "errore": "FreeCAD non ha letto la geometria del file STEP."] }
        var o = j; o["b64"] = stl.base64EncodedString(); o["formato"] = "stl"
        return o
    }
}
