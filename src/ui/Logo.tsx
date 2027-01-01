/** Scritta MONOS del logo ufficiale (file tracciato da Valerio, mai ridisegnata): colori nel chiaro, bianco nello scuro. */
export function Logo({ altezza = 28, className = '' }: { altezza?: number; className?: string }) {
  const b = import.meta.env.BASE_URL
  return (
    <span className={`inline-flex ${className}`} role="img" aria-label="MONOS">
      <img src={`${b}logo/MONOS_logo_colori.svg`} alt="" draggable={false} style={{ height: altezza }} className="logo-chiaro w-auto" />
      <img src={`${b}logo/MONOS_logo_bianco.svg`} alt="" draggable={false} style={{ height: altezza }} className="logo-scuro w-auto" />
    </span>
  )
}

/** La M del logo in vetro satinato: segno compatto (barra ridotta, icone dell'app). Chiara nello scuro, viola nel chiaro. */
export function LogoM({ lato = 40, className = '' }: { lato?: number; className?: string }) {
  const b = import.meta.env.BASE_URL
  return (
    <span className={`inline-flex ${className}`} role="img" aria-label="MONOS">
      <img src={`${b}icone/m-vetro-chiaro.svg`} alt="" draggable={false} style={{ width: lato, height: lato }} className="logo-chiaro" />
      <img src={`${b}icone/m-vetro.svg`} alt="" draggable={false} style={{ width: lato, height: lato }} className="logo-scuro" />
    </span>
  )
}
