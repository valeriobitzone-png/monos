/** Minuscolo, senza accenti né punteggiatura: per confrontare nomi e parole in modo tollerante. */
export const piano = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9+#]+/g, ' ').trim()
