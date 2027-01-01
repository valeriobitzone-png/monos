import AppKit
import CoreAudio

/// «Sta suonando musica»: un fatto misurato, senza ascoltare nulla e senza permessi.
/// Il sistema dice quali processi stanno mandando audio in uscita (macOS 14.2+): è musica se uno di questi è un'app di musica
/// e il microfono non è in uso (in chiamata non si balla). La musica dentro un browser non si riconosce: resta falso.
enum Audio {
    static let appMusica: [String] = ["com.apple.Music", "com.spotify.client", "com.tidal.desktop", "com.deezer.deezer-desktop", "com.amazon.music", "com.coppertino.Vox", "com.swinsian.Swinsian", "tv.plex.plexamp", "com.apple.podcasts", "com.colliderli.iina", "org.videolan.vlc"]

    private static func leggi<T>(_ oggetto: AudioObjectID, _ selettore: AudioObjectPropertySelector, _ valore: inout T) -> Bool {
        var indirizzo = AudioObjectPropertyAddress(mSelector: selettore, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        var dimensione = UInt32(MemoryLayout<T>.size)
        return AudioObjectGetPropertyData(oggetto, &indirizzo, 0, nil, &dimensione, &valore) == noErr
    }

    /// Il microfono di sistema è aperto da qualcuno (chiamata, dettatura, registrazione).
    static func microfonoInUso() -> Bool {
        var dispositivo = AudioObjectID(0)
        guard leggi(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultInputDevice, &dispositivo), dispositivo != 0 else { return false }
        var attivo: UInt32 = 0
        return leggi(dispositivo, kAudioDevicePropertyDeviceIsRunningSomewhere, &attivo) && attivo != 0
    }

    static func musica() -> Bool {
        guard #available(macOS 14.2, *) else { return false }
        var indirizzo = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyProcessObjectList, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
        var dimensione: UInt32 = 0
        let sistema = AudioObjectID(kAudioObjectSystemObject)
        guard AudioObjectGetPropertyDataSize(sistema, &indirizzo, 0, nil, &dimensione) == noErr, dimensione > 0 else { return false }
        var processi = [AudioObjectID](repeating: 0, count: Int(dimensione) / MemoryLayout<AudioObjectID>.size)
        guard AudioObjectGetPropertyData(sistema, &indirizzo, 0, nil, &dimensione, &processi) == noErr else { return false }
        for p in processi {
            var suona: UInt32 = 0
            guard leggi(p, kAudioProcessPropertyIsRunningOutput, &suona), suona != 0 else { continue }
            var pid: pid_t = 0
            guard leggi(p, kAudioProcessPropertyPID, &pid), let app = NSRunningApplication(processIdentifier: pid), let bundle = app.bundleIdentifier else { continue }
            if appMusica.contains(where: { bundle.hasPrefix($0) }) { return !microfonoInUso() }
        }
        return false
    }
}
