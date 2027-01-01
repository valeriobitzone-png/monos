import { useState } from 'react'
import { azioni } from '../stato.ts'
import { CATEGORIE, type Categoria, type Oggetto } from '../dati/esempio.ts'
import { Pillola, Vuoto } from '../ui/Base.tsx'
import { Titolo } from '../ui/Titolo.tsx'
import { Scelta } from '../ui/Scelta.tsx'
import { Entra } from '../ui/effetti/Entra.tsx'
import { Luce } from '../ui/effetti/Luce.tsx'
import { IcoCubo, IcoCanvas } from '../ui/Icone.tsx'
import { L } from '../lessico.ts'
import { suona } from '../lib/suoni.ts'

type FCat = 'tutti' | Categoria
type FTipo = 'tutti' | '3D' | 'Canvas'

export function Libreria() {
  const [cat, setCat] = useState<FCat>('tutti')
  const [tipo, setTipo] = useState<FTipo>('tutti')
  const lista = ([] as Oggetto[]).filter((o) => (cat === 'tutti' || o.categoria === cat) && (tipo === 'tutti' || o.tipo === tipo))

  return (
    <div className="flex flex-col gap-6">
      <Titolo sotto="Tutti i 3D e i Canvas prodotti: gli espositori dell'Ufficio.">Libreria</Titolo>
      <div className="flex flex-col gap-3">
        <Scelta<FCat> etichetta="Categoria" valore={cat} onCambia={setCat}
          opzioni={[{ id: 'tutti', nome: 'Tutti' }, ...CATEGORIE.map((c) => ({ id: c, nome: c }))]} />
        <Scelta<FTipo> etichetta="Tipo" valore={tipo} onCambia={setTipo}
          opzioni={[{ id: 'tutti', nome: 'Tutti' }, { id: '3D', nome: '3D' }, { id: 'Canvas', nome: 'Canvas' }]} />
      </div>
      {lista.length === 0 ? (
        <Vuoto titolo="La Libreria è vuota" testo="Qui compariranno i 3D e i Canvas che produci. Per ora non ce n'è nessuno." />
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((o, i) => (
            <li key={o.id}>
              <Entra i={i}>
                <Luce className="vetro rounded-m">
                  <button type="button" onClick={() => { suona('tocco'); azioni.apriProgetto(o.progettoId) }}
                    className="flex w-full cursor-pointer flex-col items-start gap-3 rounded-m p-3 text-left">
                    <span className="vetro-piano flex h-24 w-full items-center justify-center rounded-s text-testo-2">
                      {o.tipo === '3D' ? <IcoCubo /> : <IcoCanvas />}
                    </span>
                    <span className="text-corpo font-semibold">{o.nome}</span>
                    <span className="flex gap-2"><Pillola segno="esempio">{o.tipo}</Pillola><span className="text-base text-testo-2">{o.categoria}</span></span>
                  </button>
                </Luce>
              </Entra>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
