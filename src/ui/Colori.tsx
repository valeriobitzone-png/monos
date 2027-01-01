import { PRESET, presetDi } from '../monos.ts'

/** Scelta del colore fra gli 11 preset (MONOS e bracci). */
export function Colori({ scelto, onScegli }: { scelto: string; onScegli: (c: string) => void }) {
  const attuale = presetDi(scelto).id
  return (
    <div className="flex flex-col gap-1">
      <p className="m-0 text-base font-semibold">Colore</p>
      <div role="radiogroup" aria-label="Colore" className="flex flex-wrap">
        {PRESET.map((p) => {
          const su = p.id === attuale
          return (
            <button key={p.id} type="button" role="radio" aria-checked={su} aria-label={p.nome} title={p.nome} onClick={() => onScegli(p.hex)}
              className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
              <span className="block size-7 rounded-pieno border border-bordo-forte" style={{ background: p.hex, outline: su ? '3px solid var(--color-accento)' : 'none', outlineOffset: 2 }} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
