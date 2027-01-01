// Chiavi dei servizi, UNA PER MONOS. Restano su questo dispositivo: mai nell'elenco dei MONOS, mai nell'esportazione,
// mai sincronizzate. Se l'utente non sceglie di ricordarle, vivono solo finché la scheda è aperta.
const CH = 'mono.chiavi.v1'

type Mappa = Record<string, string>
const leggi = (a: Storage): Mappa => { try { const j = JSON.parse(a.getItem(CH) ?? '{}'); return j && typeof j === 'object' ? j as Mappa : {} } catch { return {} } }
const scrivi = (a: Storage, m: Mappa) => { try { Object.keys(m).length ? a.setItem(CH, JSON.stringify(m)) : a.removeItem(CH) } catch { /* archivio non disponibile */ } }

export function chiaveDi(monosId: string): string {
  try { return leggi(localStorage)[monosId] ?? leggi(sessionStorage)[monosId] ?? '' } catch { return '' }
}
export function ricordata(monosId: string): boolean {
  try { return monosId in leggi(localStorage) } catch { return false }
}
export function salvaChiave(monosId: string, chiave: string, ricorda: boolean) {
  try {
    const l = leggi(localStorage), s = leggi(sessionStorage)
    delete l[monosId]; delete s[monosId]
    if (chiave) (ricorda ? l : s)[monosId] = chiave
    scrivi(localStorage, l); scrivi(sessionStorage, s)
  } catch { /* archivio non disponibile */ }
}
export function dimenticaChiave(monosId: string) { salvaChiave(monosId, '', false) }
/** Le chiavi di altri MONOS con lo stesso servizio si possono riusare solo se l'utente lo chiede: qui si contano soltanto. */
export function chiaviSalvate(): string[] {
  try { return Object.keys({ ...leggi(sessionStorage), ...leggi(localStorage) }) } catch { return [] }
}

// ───────── Ritorno dal login con OpenRouter ─────────
const CH_LOGIN = 'mono.login.v1'
/** Se l'indirizzo porta `?code=…&state=…` di un login in corso, restituisce il codice e ciò che serve a chiuderlo. Altrimenti null. */
export function loginInCorso(ricerca: string): { codice: string; verificatore: string; id: string; m: Record<string, unknown> } | null {
  const q = new URLSearchParams(ricerca)
  const codice = q.get('code'), stato = q.get('state')
  if (!codice || !stato) return null
  try {
    const j = JSON.parse(sessionStorage.getItem(CH_LOGIN) ?? 'null') as { verificatore?: string; stato?: string; id?: string; m?: Record<string, unknown> } | null
    if (!j || j.stato !== stato || !j.verificatore || !j.id || !j.m) return null
    return { codice, verificatore: j.verificatore, id: j.id, m: j.m }
  } catch { return null }
}
export function chiudiLogin() { try { sessionStorage.removeItem(CH_LOGIN) } catch { /* archivio non disponibile */ } }
