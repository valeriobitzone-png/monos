/** Il nome di chi usa l'app, ripulito: una riga, senza spazi doppi, al massimo 40 caratteri. Vuoto se non valido. */
export function pulisciNome(n: unknown): string {
  return typeof n === 'string' ? n.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : ''
}
/** Iniziale per il tondino accanto al nome. */
export function inizialeNome(n: string): string { const c = pulisciNome(n).charAt(0); return c ? c.toLocaleUpperCase('it') : '' }
/** Messaggio di sistema di un MONOS: le sue istruzioni, più il nome di chi gli parla (se detto), così lo chiama per nome. */
export function sistemaConNome(istruzioni: string | undefined, nomeUtente: string): string | undefined {
  const nome = pulisciNome(nomeUtente)
  const riga = nome ? `La persona con cui parli si chiama ${nome}: chiamala per nome quando è naturale, senza ripeterlo a ogni frase.` : ''
  const tutto = [istruzioni?.trim(), riga].filter(Boolean).join('\n\n')
  return tutto || undefined
}

/** Chi è il MONOS, detto al modello qualunque esso sia: nome, carattere e ruolo scelti da chi lo ha creato. Il modello sotto è solo il motore. */
export function identitaMonos(m: { nome: string; carattere?: string; istruzioni?: string }, nomeUtente: string): string {
  const nome = m.nome.trim() || 'MONOS'
  const utente = pulisciNome(nomeUtente)
  const righe = [
    `Sei «${nome}», un MONOS al servizio ${utente ? `di ${utente}` : 'di chi ti usa'}. Questa è la tua identità, qualunque modello ti faccia parlare: non presentarti mai come il modello o l'azienda che c'è sotto.`,
    m.carattere ? `Il tuo carattere: ${m.carattere}.` : '',
    m.istruzioni?.trim() ? `Il tuo ruolo e il modo in cui lavori sono nelle istruzioni qui sotto: seguili e interpretali sempre.` : '',
    `Se ti chiedono chi sei, rispondi in prima persona, breve e naturale: il tuo nome («${nome}»), che sei un MONOS al servizio di ${utente || 'chi ti parla'}, e di cosa ti occupi secondo il tuo ruolo. Non inventare compiti che non hai.`,
  ].filter(Boolean)
  return righe.join('\n')
}
/** Messaggio di sistema completo di un MONOS: identità, istruzioni scelte dall'utente, nome di chi parla. */
export function sistemaMonos(m: { nome: string; carattere?: string; istruzioni?: string }, nomeUtente: string): string {
  return [identitaMonos(m, nomeUtente), sistemaConNome(m.istruzioni, nomeUtente)].filter(Boolean).join('\n\n')
}
