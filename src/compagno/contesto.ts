// Context awareness: capire in che attività si trova l'utente dall'app in primo piano, per decidere quanto disturbare.
// Qui c'è solo la classificazione (nome app → categoria). Cosa c'è DENTRO un gioco (telemetria) richiede un adattatore per gioco: non c'è ancora.
export type Attivita = 'gioco' | 'riunione' | 'video' | 'codice' | 'scrittura' | 'browser' | 'musica' | 'chat' | 'altro'
export interface ContestoApp { app: string; bundle?: string; schermoIntero?: boolean; ts?: number }

const GIOCHI = /(steam|epic ?games|league of legends|riot|valorant|minecraft|fortnite|cyberpunk|battle\.net|blizzard|unity|godot|geforce)/i
const RIUNIONI = /(zoom|teams|meet|webex|facetime|skype|slack huddle|discord)/i
const VIDEO = /(quicktime|vlc|iina|netflix|youtube|tv|plex|prime video|disney|final cut|premiere|davinci)/i
const CODICE = /(xcode|visual studio|code|cursor|terminal|iterm|warp|pycharm|intellij|android studio|sublime|nova|zed)/i
const SCRITTURA = /(word|pages|notes|note|obsidian|notion|bear|ulysses|scrivener|google docs|textedit)/i
const BROWSER = /(safari|chrome|firefox|arc|brave|edge|opera)/i
const MUSICA = /(music|spotify|tidal|deezer|garageband|logic)/i
const CHAT = /(messages|messaggi|telegram|whatsapp|signal|mail|outlook)/i

export function classifica(c: ContestoApp): Attivita {
  const t = `${c.app} ${c.bundle ?? ''}`
  if (GIOCHI.test(t)) return 'gioco'
  if (RIUNIONI.test(t)) return 'riunione'
  if (VIDEO.test(t)) return 'video'
  if (CODICE.test(t)) return 'codice'
  if (SCRITTURA.test(t)) return 'scrittura'
  if (MUSICA.test(t)) return 'musica'
  if (CHAT.test(t)) return 'chat'
  if (BROWSER.test(t)) return 'browser'
  return 'altro'
}
/** Interrompere costa: gioco, riunione, video a schermo intero, o qualunque app a schermo intero. */
export function occupato(c: ContestoApp | null | undefined): boolean {
  if (!c) return false
  const a = classifica(c)
  return a === 'gioco' || a === 'riunione' || (a === 'video' && !!c.schermoIntero) || !!c.schermoIntero
}
