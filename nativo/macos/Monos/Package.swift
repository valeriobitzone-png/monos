// swift-tools-version:5.9
import PackageDescription

// Monos per macOS: l'app (finestra del Workspace) + il compagno sul desktop, in un solo programma.
// I tre condividono i MONOS tramite un file (Application Support/Monos/dati.json) che scrive l'app.
let package = Package(
    name: "Monos",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(name: "Monos", path: "Sources/Monos")
    ]
)
