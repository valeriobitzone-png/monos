// Il ritmo della musica che c'è intorno: SOLO analisi. Prende lo spettro di un istante alla volta, trova i colpi (kick) e stima il tempo.
// Non conserva suono: tiene pochi numeri (energia media, ultimi colpi). Pura: si prova con segnali sintetici.

export interface StatoRitmo {
  /** C'è stato un colpo in questo istante. */
  battito: boolean
  /** Spinta 0..1: sale al colpo e scende in circa un quarto di secondo. */
  p: number
  /** Battiti al minuto, solo se i colpi sono abbastanza regolari; altrimenti null (meglio nessun numero che uno inventato). */
  bpm: number | null
}
export interface OpzioniRitmo {
  /** Parte bassa dello spettro (0..1) in cui cercare i colpi. */
  bassi?: number
  /** Quanto il colpo deve superare la media recente. */
  soglia?: number
  /** Distanza minima tra due colpi, in secondi (0,25 s = al massimo 240 al minuto). */
  rifrattario?: number
  /** Energia minima assoluta (0..255): sotto, è silenzio o rumore di fondo. */
  minimo?: number
}

const mediana = (v: number[]) => { const o = [...v].sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2 }

export class RilevatoreRitmo {
  private media = 0
  private prec = 0
  private ultimo = -Infinity
  private t0 = -Infinity
  private intervalli: number[] = []
  private readonly o: Required<OpzioniRitmo>
  constructor(o: OpzioniRitmo = {}) { this.o = { bassi: o.bassi ?? 0.12, soglia: o.soglia ?? 1.45, rifrattario: o.rifrattario ?? 0.25, minimo: o.minimo ?? 40 } }

  /** `spettro`: un'ampiezza per banda (0..255, come getByteFrequencyData); `t`: secondi. */
  alimenta(spettro: ArrayLike<number>, t: number): StatoRitmo {
    const n = Math.max(1, Math.floor(spettro.length * this.o.bassi))
    let e = 0
    for (let i = 0; i < n; i++) e += spettro[i] ?? 0
    e /= n
    // una pausa lunga (scheda in secondo piano, musica ferma) azzera la storia: i vecchi colpi non contano più
    if (t - this.ultimo > 2.5 && this.ultimo > -Infinity) { this.intervalli = []; this.ultimo = -Infinity }
    const sale = e > this.prec
    const colpo = sale && e >= this.o.minimo && e > this.media * this.o.soglia && t - this.ultimo >= this.o.rifrattario
    if (colpo) {
      if (this.ultimo > -Infinity) { this.intervalli.push(t - this.ultimo); if (this.intervalli.length > 10) this.intervalli.shift() }
      this.ultimo = t; this.t0 = t
    }
    // media mobile lenta (circa un secondo a 60 fotogrammi): il colpo si misura contro il «normale» di adesso
    this.media += (e - this.media) * 0.06
    this.prec = e
    return { battito: colpo, p: this.t0 === -Infinity ? 0 : Math.exp(-(t - this.t0) / 0.18), bpm: this.bpm() }
  }

  private bpm(): number | null {
    if (this.intervalli.length < 4) return null
    const m = mediana(this.intervalli)
    const vicini = this.intervalli.filter((x) => Math.abs(x - m) <= m * 0.2).length
    if (vicini < this.intervalli.length * 0.7) return null
    let b = 60 / m
    while (b < 70) b *= 2
    while (b > 180) b /= 2
    return Math.round(b)
  }
}
