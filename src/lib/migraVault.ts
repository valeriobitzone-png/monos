// Sposta nel Vault del Mac le chiavi che stavano nel browser. Una chiave si toglie dal browser solo dopo che il Vault ha confermato di averla.
import type { Monos } from '../monos.ts'
import { harnessConIndirizzo } from '../monos.ts'
import { chiaveDi, dimenticaChiave } from './chiavi.ts'
import { normalizza } from './hermes.ts'
import { servizio } from './provider.ts'
import { aggiornaVault, vaultHa, salvaNelVault, ponteMac } from './vault.ts'
import { OPENCLAW_PREDEFINITO } from './collega.ts'

export async function migraChiavi(monos: Monos[]): Promise<number> {
  if (!ponteMac() || !(await aggiornaVault())) return 0
  let n = 0
  for (const m of monos) {
    const k = chiaveDi(m.id)
    const api = m.collegamento === 'api' && !!servizio(m.servizio)
    const libero = m.collegamento === 'harness' && harnessConIndirizzo(m.harness)
    if (!k || !(api || libero) || vaultHa(m.id)) continue
    let base: string | undefined
    if (libero || m.servizio === 'altro') {
      const u = normalizza(m.urlApi || (m.harness === 'openclaw' ? OPENCLAW_PREDEFINITO : ''))
      if (!u.ok) continue
      base = u.base
    }
    const r = await salvaNelVault(m.id, libero ? 'altro' : m.servizio!, k, { base, etichetta: libero ? 'Harness' : servizio(m.servizio)?.nome })
    if (r.ok) { dimenticaChiave(m.id); n++ }
  }
  return n
}
