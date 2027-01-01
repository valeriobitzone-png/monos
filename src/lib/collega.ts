// Da un MONOS al punto d'arrivo della sua intelligenza.
import type { Monos } from '../monos.ts'
import { LOCALI, harnessConIndirizzo } from '../monos.ts'
import { normalizza } from './hermes.ts'
import { puntoDi, servizio, type Punto } from './provider.ts'
import { abbonamento } from './abbonamenti.ts'
import { ponteMac, vaultHa, viaVault, viaProgramma, type Ponte } from './vault.ts'

export type Risolto = { ok: true; punto: Punto } | { ok: false; motivo: string }
export const LOCALE_PREDEFINITO = 'http://localhost:11434'
export const OPENCLAW_PREDEFINITO = 'http://127.0.0.1:18789'

/** Ciò da cui dipende la risoluzione oltre al MONOS: dov'è l'app Mac e cosa c'è nel Vault. Di base è lo stato vero; le prove lo sostituiscono. */
export interface Ambiente { ponte: Ponte | null; vaultHa: (id: string) => boolean }
const vero = (): Ambiente => ({ ponte: ponteMac(), vaultHa })

const SENZA_APP = 'Serve l’app Mono sul Mac, che qui non è collegata.'

/** `hermes`: indirizzo e chiave del Mac (Impostazioni). `chiaveMonos`: la chiave di QUESTO MONOS tenuta nel browser (senza Vault). */
export function puntoPerMonos(m: Monos, hermes: { url: string; chiave: string }, chiaveMonos: string, amb: Ambiente = vero()): Risolto {
  switch (m.collegamento) {
    case 'locale': {
      const preset = LOCALI.find((l) => l.id === m.locale)?.url
      const n = normalizza(m.urlApi || preset || LOCALE_PREDEFINITO)
      return n.ok ? { ok: true, punto: { formato: 'openai', base: n.base, prefisso: '/v1', chiave: '' } } : n
    }
    case 'abbonamento': {
      const a = abbonamento(m.abbonamento)
      if (!a) return { ok: false, motivo: 'Scegli l’abbonamento di questo MONOS.' }
      if (!amb.ponte) return { ok: false, motivo: SENZA_APP }
      if (a.via === 'programma') return { ok: true, punto: { formato: 'programma', base: '', prefisso: '', chiave: '', via: viaProgramma(amb.ponte, a.id) } }
      if (!amb.vaultHa(m.id)) return { ok: false, motivo: `Accedi con ${a.nome} per collegare questo MONOS.` }
      return { ok: true, punto: { formato: 'responses', base: 'https://api.openai.com', prefisso: '/v1', chiave: '', via: viaVault(amb.ponte, m.id) } }
    }
    case 'api': {
      const s = servizio(m.servizio)
      if (!s) return { ok: false, motivo: 'Scegli il servizio di questo MONOS.' }
      if (amb.ponte && amb.vaultHa(m.id)) {
        const r = puntoDi(s, 'nel-vault', m.urlApi)
        return r.ok ? { ok: true, punto: { ...r.punto, chiave: '', via: viaVault(amb.ponte, m.id) } } : r
      }
      return puntoDi(s, chiaveMonos, m.urlApi)
    }
    case 'harness': {
      if (m.harness === 'hermes') {
        const n = normalizza(hermes.url)
        return n.ok ? { ok: true, punto: { formato: 'openai', base: n.base, prefisso: '/v1', chiave: hermes.chiave } } : n
      }
      if (!harnessConIndirizzo(m.harness)) return { ok: false, motivo: 'Scegli l’harness di questo MONOS.' }
      const n = normalizza(m.urlApi || (m.harness === 'openclaw' ? OPENCLAW_PREDEFINITO : ''))
      if (!n.ok) return n
      const punto: Punto = { formato: 'openai', base: n.base, prefisso: '/v1', chiave: chiaveMonos.trim() }
      if (amb.ponte && amb.vaultHa(m.id)) return { ok: true, punto: { ...punto, chiave: '', via: viaVault(amb.ponte, m.id) } }
      return { ok: true, punto }
    }
    default:
      return { ok: false, motivo: 'Questo MONOS non è collegato a nessuna intelligenza.' }
  }
}

/** Etichetta breve per elenchi e pillole. `haChiave`: c'è una credenziale nel browser; il Vault si controlla da solo. */
export function etichettaCollegamento(m: Monos, haChiave: boolean, amb: Ambiente = vero()): { testo: string; pronto: boolean } {
  const cred = haChiave || amb.vaultHa(m.id)
  if (m.collegamento === 'harness') {
    const nome = m.harness === 'hermes' ? 'Hermes sul Mac' : m.harness === 'openclaw' ? 'OpenClaw' : m.harness === 'deepseek' ? 'DeepSeek Harness' : m.harness === 'altro' ? 'Harness' : ''
    return nome ? { testo: nome, pronto: true } : { testo: 'Harness da scegliere', pronto: false }
  }
  if (m.collegamento === 'locale') return { testo: LOCALI.find((l) => l.id === m.locale)?.nome ?? 'Server locale', pronto: !!m.modello }
  if (m.collegamento === 'abbonamento') {
    const a = abbonamento(m.abbonamento)
    if (!a) return { testo: 'Abbonamento da scegliere', pronto: false }
    return { testo: `${a.nome} · abbonamento`, pronto: a.via === 'programma' ? true : cred && !!m.modello }
  }
  if (m.collegamento === 'api') {
    const s = servizio(m.servizio)
    return s ? { testo: s.nome, pronto: cred && !!m.modello } : { testo: 'Servizio da scegliere', pronto: false }
  }
  return { testo: 'Non collegato', pronto: false }
}

export interface ContestoHermes { url: string; chiave: string; collegato: boolean; modelli: string[] }
export type Connessione = { pronto: true; punto: Punto; modello: string } | { pronto: false; motivo: string }

/** Tutto ciò che serve per far rispondere un MONOS: punto d'arrivo e modello, oppure il motivo per cui non si può ancora. Unica porta per chat e compagno. */
export function connessione(m: Monos, h: ContestoHermes, chiaveMonos: string, amb: Ambiente = vero()): Connessione {
  const r = puntoPerMonos(m, h, chiaveMonos, amb)
  if (!r.ok) return { pronto: false, motivo: r.motivo }
  if (m.collegamento === 'harness' && m.harness === 'hermes') {
    if (!h.collegato) return { pronto: false, motivo: 'Il Mac non è collegato.' }
    return { pronto: true, punto: r.punto, modello: m.modello ?? h.modelli[0] ?? 'default' }
  }
  // un programma installato usa il suo modello di base se non ne scegli uno
  if (r.punto.formato === 'programma') return { pronto: true, punto: r.punto, modello: m.modello ?? '' }
  if (!m.modello) return { pronto: false, motivo: 'Manca il modello da usare.' }
  return { pronto: true, punto: r.punto, modello: m.modello }
}
