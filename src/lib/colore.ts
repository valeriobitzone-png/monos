/** Luminanza relativa (WCAG) di un colore #RRGGBB. */
function luminanza(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 0
  const v = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
}
const rapporto = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
/** Il colore del testo (quasi nero o bianco) con più contrasto su uno sfondo: per la bolla col colore del MONOS. */
export function testoSu(sfondo: string): string {
  const l = luminanza(sfondo)
  return rapporto(l, luminanza('#10131f')) >= rapporto(l, 1) ? '#10131f' : '#ffffff'
}
export const contrasto = (a: string, b: string): number => rapporto(luminanza(a), luminanza(b))
