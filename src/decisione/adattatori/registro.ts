/** Registro degli adattatori e confronto con lo stesso banco di prova (`misura`, piano.ts). Il decisore a regole (S0) resta sempre disponibile e va per primo. */
import type { Fetch } from '../../banco/gateway.ts'
import { autorizza, decisoreRegole, misura, type Azione, type Caso, type Decisore, type Esito, type Misura, type Opzione } from '../piano.ts'
import type { AdattatoreDecisione, ConfigAdattatore, IdAdattatore, SceltaModello, SituazioneVisiva } from './comune.ts'
import type { ConfigTypeSafe } from './typesafe.ts'
import { Clm, Thx02, creaJev, creaLayaMlx, creaRizzoFlow } from './modelli.ts'

export type ConfigAdattatori = Partial<Record<IdAdattatore, ConfigTypeSafe | ConfigAdattatore>>

export function creaAdattatori(cfg: ConfigAdattatori, f: Fetch): Record<IdAdattatore, AdattatoreDecisione> {
  return {
    'laya-mlx': creaLayaMlx(cfg['laya-mlx'] ?? null, f),
    'rizzo-flow': creaRizzoFlow(cfg['rizzo-flow'] ?? null, f),
    'thx-02': new Thx02(cfg['thx-02'] ?? null, f),
    jev: creaJev(cfg.jev ?? null, f),
    clm: new Clm(cfg.clm ?? null, f),
  }
}

/** Il decisore propone, l'autorità concede: qualunque sia l'adattatore, un'azione delicata senza permesso non passa. */
export async function decidi(d: Decisore, s: SituazioneVisiva, permessi: ReadonlySet<Azione>): Promise<{ scelta: SceltaModello; opzione: Opzione | null; esito: Esito | null }> {
  const scelta = await d.scegli(s) as SceltaModello
  const opzione = scelta.astenuto || scelta.indice === null ? null : s.opzioni[scelta.indice] ?? null
  return { scelta, opzione, esito: opzione ? autorizza(opzione, permessi) : null }
}

export interface RigaConfronto { nome: string; stato: string; misura: Misura | null; nota?: string }
/** Stessi casi per tutti: S0 e ogni adattatore già collegato. Chi non risponde non viene misurato (e lo dice). */
export async function confronta(adattatori: AdattatoreDecisione[], casi: Caso[]): Promise<RigaConfronto[]> {
  const righe: RigaConfronto[] = [{ nome: decisoreRegole.nome, stato: 'sempre disponibile', misura: await misura(decisoreRegole, casi) }]
  for (const a of adattatori) {
    if (a.stato === 'non-collegato') { righe.push({ nome: a.nome, stato: a.stato, misura: null, nota: 'non configurato' }); continue }
    const m = await misura(a, casi)
    righe.push(a.stato === 'errore' || m.astensioni === 1 ? { nome: a.nome, stato: a.stato, misura: null, nota: a.ultimoErrore ?? 'si è sempre astenuto' } : { nome: a.nome, stato: a.stato, misura: m })
  }
  return righe
}
