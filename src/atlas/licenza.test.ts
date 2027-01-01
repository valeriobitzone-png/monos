import test from 'node:test'
import assert from 'node:assert/strict'
import { giudicaLicenza as giudica, giudicaChiusura, giudicaAsset, leggiSpdx, sostitutoMit, eAmmessa, type NodoDip, type DatiLicenza, type Politica } from './licenza.ts'
/** Le prove del mandato originale («solo MIT») usano la politica MIT_ONLY; quelle della scelta di Valerio usano MIT_E_APACHE. */
const giudicaLicenza = (d: DatiLicenza, p: Politica = 'MIT_ONLY') => giudica(d, p)
import { avanza, bloccaCon, aggiorna, identita, installabile, type Candidato } from './stati.ts'

const MIT = `MIT License

Copyright (c) 2025 Esempio Autori

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED.`
const COMMONS = MIT + `\n\n"Commons Clause" License Condition v1.0\nWithout limiting other conditions in the License, the grant of rights under the License will not include, and the License does not grant to you, the right to Sell the Software.`
const APACHE = `Apache License\nVersion 2.0, January 2004\nhttp://www.apache.org/licenses/`

test('MIT esatto con testo e copyright passa', () => {
  const e = giudicaLicenza({ manifest: 'MIT', testoLicenza: MIT })
  assert.equal(e.decisione, 'MIT_VERIFICATO')
  assert.match(e.copyright ?? '', /Esempio Autori/)
})
test('ISC non è MIT: bloccata, anche se permissiva', () => {
  const e = giudicaLicenza({ manifest: 'ISC', testoLicenza: 'ISC License Permission to use, copy, modify' })
  assert.equal(e.decisione, 'BLOCKED'); assert.equal(e.codice, 'REJECT_NON_MIT')
})
test('solo MIT: Apache-2.0 non è MIT, anche con testo valido', () => {
  const e = giudicaLicenza({ manifest: 'Apache-2.0', testoLicenza: APACHE })
  assert.equal(e.decisione, 'BLOCKED'); assert.equal(e.codice, 'REJECT_NON_MIT')
})
test('MIT e Apache-2.0 (scelta di Valerio): Apache con testo passa e porta gli obblighi da dichiarare', () => {
  const e = giudicaLicenza({ manifest: 'Apache-2.0', testoLicenza: APACHE }, 'MIT_E_APACHE')
  assert.equal(e.decisione, 'APACHE_VERIFICATO'); assert.equal(eAmmessa(e), true)
  assert.ok(e.obblighi?.some(o => /NOTICE/.test(o)))
  assert.equal(giudicaLicenza({ manifest: 'Apache-2.0' }, 'MIT_E_APACHE').decisione, 'BLOCKED') // senza testo resta dichiarato, non provato
  assert.equal(giudicaLicenza({ manifest: 'Apache-2.0', testoLicenza: MIT }, 'MIT_E_APACHE').decisione, 'BLOCKED') // testo diverso dal dichiarato
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: MIT, testoRadice: APACHE }, 'MIT_E_APACHE').decisione, 'BLOCKED') // radice discordante
  assert.equal(giudicaLicenza({ manifest: 'ISC', testoLicenza: 'ISC License' }, 'MIT_E_APACHE').decisione, 'BLOCKED') // ISC resta fuori
  assert.equal(giudicaLicenza({ manifest: 'Apache-2.0', testoLicenza: APACHE + '\n\n"Commons Clause" License Condition v1.0' }, 'MIT_E_APACHE').codice, 'REJECT_PAID_OR_RESTRICTED')
})
test('MIT e Apache-2.0: MIT OR Apache passa da solo; Apache OR ISC passa solo se il testo è Apache; MIT AND Apache va a mano', () => {
  assert.equal(giudicaLicenza({ manifest: 'MIT OR Apache-2.0', testoLicenza: MIT }, 'MIT_E_APACHE').decisione, 'MIT_VERIFICATO')
  assert.equal(giudicaLicenza({ manifest: 'Apache-2.0 OR ISC', testoLicenza: APACHE }, 'MIT_E_APACHE').decisione, 'APACHE_VERIFICATO')
  assert.equal(giudicaLicenza({ manifest: 'Apache-2.0 OR ISC', testoLicenza: MIT }, 'MIT_E_APACHE').decisione, 'BLOCKED')
  assert.equal(giudicaLicenza({ manifest: 'MIT AND Apache-2.0', testoLicenza: MIT }, 'MIT_E_APACHE').decisione, 'REVISIONE_MANUALE')
  assert.equal(giudicaLicenza({ manifest: 'MIT AND ISC', testoLicenza: MIT }, 'MIT_E_APACHE').decisione, 'BLOCKED')
  assert.equal(giudicaLicenza({ manifest: '(MIT AND BSD-3-Clause)', testoLicenza: MIT }, 'MIT_E_APACHE').decisione, 'BLOCKED')
})
test('la politica in vigore è PERMISSIVE (MIT, Apache-2.0, ISC, 0BSD, BSD-2/3)', async () => {
  const m = await import('./licenza.ts'); assert.equal(m.POLITICA_IN_VIGORE, 'PERMISSIVE')
  assert.equal(m.giudicaLicenza({ manifest: 'Apache-2.0', testoLicenza: APACHE }).decisione, 'APACHE_VERIFICATO')
})
const ISC = `ISC License

Copyright (c) 2015, Mark Author

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE.`
const ZERO_BSD = `Copyright (C) 2020 by Mark Author

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.`
const BSD2 = `BSD 2-Clause License

Copyright (c) 2018, Mark Author
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS".`
const BSD3 = BSD2.replace('2-Clause', '3-Clause').replace('THIS SOFTWARE', `3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE`)
test('con PERMISSIVE: ISC, 0BSD, BSD-2 e BSD-3 passano con testo e obblighi; con le politiche vecchie no', () => {
  const p = (spdx: string, t: string) => giudica({ manifest: spdx, testoLicenza: t }, 'PERMISSIVE')
  for (const [spdx, t, obbl] of [['ISC', ISC, 1], ['0BSD', ZERO_BSD, 0], ['BSD-2-Clause', BSD2, 1], ['BSD-3-Clause', BSD3, 2]] as const) {
    const e = p(spdx, t)
    assert.equal(e.decisione, 'PERMISSIVA_VERIFICATA', spdx + e.motivo)
    assert.equal(e.spdx, spdx); assert.equal(e.obblighi?.length, obbl, spdx)
    assert.equal(eAmmessa(e), true)
    assert.equal(giudica({ manifest: spdx, testoLicenza: t }, 'MIT_E_APACHE').decisione, 'BLOCKED')
    assert.equal(giudica({ manifest: spdx, testoLicenza: t }, 'MIT_ONLY').decisione, 'BLOCKED')
  }
})
test('PERMISSIVE resta fail-closed: testo non corrispondente, ISC senza testo, BSD con clausola aggiunta, copyright mancante', () => {
  const p = (spdx: string, t?: string | null) => giudica({ manifest: spdx, testoLicenza: t }, 'PERMISSIVE')
  assert.equal(p('ISC', MIT).decisione, 'MIT_VERIFICATO')     // PERMISSIVE: vale il testo (MIT, ammessa)
  assert.match(giudica({ manifest: 'ISC', testoLicenza: MIT }, 'PERMISSIVE').motivo, /Discordanza/)
  assert.equal(giudica({ manifest: 'ISC', testoLicenza: MIT }, 'MIT_E_APACHE').decisione, 'BLOCKED')   // le politiche vecchie restano rigide
  assert.equal(p('ISC', 'Questo software è proprietario. Tutti i diritti riservati.').decisione, 'BLOCKED')
  assert.equal(p('ISC', null).decisione, 'BLOCKED')           // dichiarato, non provato
  assert.equal(p('BSD-3-Clause', BSD2).decisione, 'PERMISSIVA_VERIFICATA')  // discordanza dichiarata, testo ammesso
  assert.equal(p('ISC', ISC + '\nYou may not sell this.').decisione, 'BLOCKED')
  assert.equal(p('ISC', ISC.replace(/Copyright.*\n/, '')).decisione, 'REVISIONE_MANUALE')
  assert.equal(p('GPL-3.0', ISC).decisione, 'BLOCKED')
  assert.equal(p('(MIT OR ISC)', MIT).decisione, 'MIT_VERIFICATO')
  assert.equal(p('(ISC AND BSD-3-Clause)', ISC).decisione, 'PERMISSIVA_VERIFICATA')   // il testo non contiene BSD-3: discordanza scritta
  assert.match(p('(ISC AND BSD-3-Clause)', ISC).motivo, /Discordanza/)
  const due = p('(ISC AND BSD-3-Clause)', ISC + '\n\n' + BSD3)
  assert.equal(due.decisione, 'PERMISSIVA_VERIFICATA'); assert.doesNotMatch(due.motivo, /Discordanza/); assert.equal(due.spdx, 'ISC + BSD-3-Clause')
  assert.equal(giudica({ manifest: '(ISC AND BSD-3-Clause)', testoLicenza: ISC }, 'MIT_E_APACHE').decisione, 'BLOCKED')
})
test('la chiusura con ISC, BSD-3 e 0BSD passa con PERMISSIVE: il caso tslib / d3 / secure-json-parse', () => {
  const nodo = (nome: string, spdx: string, t: string): NodoDip => ({ nome, versione: '1.0.0', esito: giudica({ manifest: spdx, testoLicenza: t }, 'PERMISSIVE'), ambito: 'runtime' })
  const r = giudicaChiusura([nodo('tslib', '0BSD', ZERO_BSD), nodo('d3-time', 'ISC', ISC), nodo('secure-json-parse', 'BSD-3-Clause', BSD3)])
  assert.equal(r.ok, true)
})
test('MIT + Commons Clause è bloccata, nel manifest e nel testo', () => {
  assert.equal(giudicaLicenza({ manifest: 'MIT + Commons Clause', testoLicenza: COMMONS }).codice, 'REJECT_PAID_OR_RESTRICTED')
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: COMMONS }).codice, 'REJECT_PAID_OR_RESTRICTED')
  assert.equal(giudicaLicenza({ manifest: 'SEE LICENSE IN LICENSE.md', testoLicenza: COMMONS }).decisione, 'BLOCKED')
})
test('NOASSERTION, UNLICENSED e manifest vuoto sono bloccati', () => {
  for (const m of ['NOASSERTION', 'UNLICENSED', undefined, '', null, 'SEE LICENSE IN LICENSE']) {
    assert.equal(giudicaLicenza({ manifest: m, testoLicenza: MIT }).decisione, 'BLOCKED', String(m))
  }
})
test('MIT OR Apache-2.0 non passa da solo: revisione manuale; il resto con AND/WITH è bloccato', () => {
  assert.equal(giudicaLicenza({ manifest: 'MIT OR Apache-2.0', testoLicenza: MIT }).decisione, 'REVISIONE_MANUALE')
  assert.equal(giudicaLicenza({ manifest: '(MIT OR Apache-2.0)', testoLicenza: MIT }).decisione, 'REVISIONE_MANUALE')
  assert.equal(giudicaLicenza({ manifest: 'MIT AND CC-BY-4.0', testoLicenza: MIT }).decisione, 'BLOCKED')
  assert.equal(giudicaLicenza({ manifest: 'Apache-2.0 OR ISC', testoLicenza: MIT }).decisione, 'BLOCKED')
  assert.equal(giudicaLicenza({ manifest: 'MIT WITH Exception', testoLicenza: MIT }).decisione, 'BLOCKED')
})
test('manifest MIT senza testo della licenza: dichiarato, non provato → bloccato', () => {
  const e = giudicaLicenza({ manifest: 'MIT' })
  assert.equal(e.decisione, 'BLOCKED'); assert.equal(e.codice, 'REJECT_UNVERIFIED_ASSET')
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: '   ' }).decisione, 'BLOCKED')
})
test('licenza di radice diversa dal pacchetto: bloccata', () => {
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: MIT, testoRadice: APACHE }).decisione, 'BLOCKED')
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: MIT, testoRadice: COMMONS }).codice, 'REJECT_PAID_OR_RESTRICTED')
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: APACHE, testoRadice: MIT }).decisione, 'BLOCKED')
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: MIT, testoRadice: MIT }).decisione, 'MIT_VERIFICATO')
})
test('MIT senza riga di copyright: serve la revisione, la nota va conservata', () => {
  const senza = MIT.replace(/Copyright .*\n/, '')
  assert.equal(giudicaLicenza({ manifest: 'MIT', testoLicenza: senza }).decisione, 'REVISIONE_MANUALE')
})
test('forme vecchie del campo license', () => {
  assert.equal(leggiSpdx({ type: 'MIT', url: 'x' }), 'MIT')
  assert.equal(leggiSpdx({ licenses: [{ type: 'MIT' }, { type: 'Apache-2.0' }] }), '(MIT OR Apache-2.0)')
  assert.equal(leggiSpdx(42), null)
})
test('asset sconosciuto: senza licenza, senza SHA-256 o non MIT è bloccato', () => {
  assert.equal(giudicaAsset({ percorso: 'a.glb', tipo: 'modello3d' }).codice, 'REJECT_UNVERIFIED_ASSET')
  assert.equal(giudicaAsset({ percorso: 'a.glb', tipo: 'modello3d', licenza: 'MIT', testoLicenza: MIT }).codice, 'REJECT_UNVERIFIED_ASSET')
  assert.equal(giudicaAsset({ percorso: 'f.ttf', tipo: 'font', licenza: 'OFL-1.1', sha256: 'ab', testoLicenza: 'x' }).decisione, 'BLOCKED')
  assert.equal(giudicaAsset({ percorso: 'poly.glb', tipo: 'modello3d', licenza: 'CC0-1.0', sha256: 'ab' }).codice, 'REJECT_NON_MIT')
  assert.equal(giudicaAsset({ percorso: 'ok.svg', tipo: 'icona', licenza: 'MIT', sha256: 'ab', testoLicenza: MIT }).decisione, 'MIT_VERIFICATO')
})
test('chiusura delle dipendenze: un solo nodo non MIT blocca tutto; gli strumenti di sviluppo non contano', () => {
  const ok = giudicaLicenza({ manifest: 'MIT', testoLicenza: MIT })
  const isc = giudicaLicenza({ manifest: 'ISC', testoLicenza: 'x' })
  const nodi: NodoDip[] = [
    { nome: 'a', versione: '1.0.0', esito: ok, ambito: 'runtime' },
    { nome: 'lucide-react', versione: '1.0.0', esito: isc, ambito: 'runtime' },
    { nome: 'vitest', versione: '3.0.0', esito: isc, ambito: 'sviluppo' },
  ]
  const r = giudicaChiusura(nodi)
  assert.equal(r.ok, false); assert.deepEqual(r.bloccanti.map(b => b.nome), ['lucide-react']); assert.equal(r.scartatiSviluppo, 1)
  assert.equal(giudicaChiusura([nodi[0], nodi[2]]).ok, true)
  assert.equal(giudicaChiusura([]).ok, true)
})
test('lucide-react (ISC) ha un sostituto proposto; le Apache ammesse non ne hanno bisogno', () => {
  assert.equal(sostitutoMit('lucide-react')?.licenza, 'ISC')
  assert.equal(sostitutoMit('streamdown'), null)
  assert.equal(sostitutoMit('sconosciuto-xyz'), null)
})

const base: Candidato = { id: 'border-beam', stato: 'DISCOVERED', commit: null, versione: '1.4.1' }
test('stati: un passo alla volta, mai salti', () => {
  let c = avanza(base, 'LICENSE_ROOT_VERIFIED')
  assert.equal(c.stato, 'LICENSE_ROOT_VERIFIED')
  assert.throws(() => avanza(c, 'ASSETS_MIT_VERIFIED'), /Passo non consentito/)
  assert.throws(() => avanza(c, 'LICENSE_ROOT_VERIFIED'), /Passo non consentito/)
  for (const s of ['ITEM_SOURCE_VERIFIED', 'RUNTIME_CLOSURE_MIT_VERIFIED', 'ASSETS_MIT_VERIFIED', 'SECURITY_CHECKED', 'A11Y_VISUAL_CHECKED', 'APPROVED'] as const) c = avanza(c, s)
  assert.equal(installabile(c), true)
})
test('stati: non pinnato non avanza; BLOCKED non si sblocca; blocco senza motivo vietato', () => {
  assert.throws(() => avanza({ ...base, versione: null }, 'LICENSE_ROOT_VERIFIED'), /non è pinnato/)
  const b = bloccaCon(base, 'dipendenza ISC')
  assert.equal(b.stato, 'BLOCKED'); assert.equal(installabile(b), false)
  assert.throws(() => avanza(b, 'LICENSE_ROOT_VERIFIED'), /BLOCKED/)
  assert.throws(() => bloccaCon(base, ' '), /motivo/)
})
test('stati: se cambia la versione o il commit, l\'approvazione decade', () => {
  let c: Candidato = base
  for (const s of ['LICENSE_ROOT_VERIFIED', 'ITEM_SOURCE_VERIFIED', 'RUNTIME_CLOSURE_MIT_VERIFIED', 'ASSETS_MIT_VERIFIED', 'SECURITY_CHECKED', 'A11Y_VISUAL_CHECKED', 'APPROVED'] as const) c = avanza(c, s)
  assert.equal(aggiorna(c, { commit: null, versione: '1.4.1' }).stato, 'APPROVED')
  const n = aggiorna(c, { commit: null, versione: '1.5.0' })
  assert.equal(n.stato, 'DISCOVERED'); assert.equal(identita(n), 'border-beam@1.5.0')
  assert.notEqual(identita(n), identita(c))
})
