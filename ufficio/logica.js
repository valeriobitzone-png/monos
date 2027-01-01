// MONO ∞ · Ufficio — logica pura della vita dei MONOS e dei bracci (nessuna dipendenza da three.js: si prova con Node).
// Regola: qui si decide SOLO a partire da fatti veri (eventi del Nucleo, richieste di chi usa l'Ufficio). Niente attività inventata per riempire il tempo.
// Coordinate: piano x/z in metri. Davanti di un MONOS = (sin yaw, cos yaw).

import { ETICHETTE_STATO, SCADENZA_STATO_MS } from '../src/nucleo/registro.ts'
import { leggiControllo, MARCA_CONTROLLO } from '../src/lib/controllo.ts'
import { scenaDi } from '../src/dna/profili.ts'
import { righeParete, vetrina } from '../src/progetti.ts'
import { righeLavagna } from '../src/lavagna.ts'
import { CHIAVE_PIN } from '../src/atlas/widget/scena.ts'

export const R_TAVOLO = 4.6            // tavolo rotondo grande
export const KEEP_TAVOLO = R_TAVOLO + 0.35   // sotto questo raggio nessun MONOS cammina (casa a 5,08)
export const R_CASA = R_TAVOLO + 0.48
export const VELOCITA = 1.35           // m/s, passo normale
export const RAGGIO_MONOS = 0.42
export const RAGGIO_BRACCIO = 1.0
export const ANELLO = 6.9               // corsia di cammino attorno alle postazioni: fuori dalla zona dei MONOS fermi a casa

const TAU = Math.PI * 2
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const angolo = (da, a) => Math.atan2(a.x - da.x, a.z - da.z)           // yaw per guardare da → a
export const norma = (a) => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a }
export const polare = (aDeg, r) => { const a = aDeg * Math.PI / 180; return { x: Math.sin(a) * r, z: -Math.cos(a) * r } }

/** Distanza minima fra un segmento e un punto. */
export function distSegmento(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz))
}

/** Percorso da `da` ad `a` che gira attorno al tavolo (cerchio al centro) senza attraversarlo: l'arco più corto, a tappe di 18°. Restituisce i punti da toccare (ultimo = a). */
export function percorso(da, a, { centro = { x: 0, z: 0 }, raggio = KEEP_TAVOLO, margine = 0.45, limite = Infinity, anello = ANELLO } = {}) {
  const lim = (p) => { const r = Math.hypot(p.x, p.z); return r > limite ? { x: p.x * limite / r, z: p.z * limite / r } : p }
  const meta = lim(a)
  if (distSegmento(centro, da, meta) >= raggio + 0.1) return [meta]
  // la strada diretta passa dal tavolo: si esce sulla corsia esterna, si gira, si rientra verso la meta
  const Rw = Math.max(anello, raggio + margine + 0.2)
  const ang = (p) => Math.atan2(p.x - centro.x, -(p.z - centro.z))
  const su = (t) => ({ x: centro.x + Math.sin(t) * Rw, z: centro.z - Math.cos(t) * Rw })
  const t1 = ang(da), t2 = ang(meta)
  const d = norma(t2 - t1)
  const n = Math.max(1, Math.ceil(Math.abs(d) / (Math.PI / 10)))
  const pts = []
  if (Math.hypot(da.x - centro.x, da.z - centro.z) < Rw - 0.25) pts.push(su(t1))
  for (let i = 1; i < n; i++) pts.push(su(t1 + d * i / n))
  if (Math.hypot(meta.x - centro.x, meta.z - centro.z) < Rw - 0.25) pts.push(su(t2))
  pts.push(meta)
  return pts
}

/**
 * Un passo di cammino con sterzo: va verso `bersaglio`, si scosta da chi è vicino (MONOS, bracci) e dagli ostacoli fissi,
 * e non entra mai in un ostacolo (alla fine si spinge fuori). Restituisce la nuova posizione e se è arrivato.
 * `a`: {x,z,yaw}. `vicini`: [{x,z,r}] mobili. `ostacoli`: [{x,z,r}] fissi. Il tavolo è sempre un ostacolo fisso.
 */
export function passo(a, bersaglio, dt, { vicini = [], ostacoli = [], velocita = VELOCITA, raggio = RAGGIO_MONOS, tolleranza = 0.12, giro = 6 } = {}) {
  const tutti = [{ x: 0, z: 0, r: KEEP_TAVOLO, fisso: true }, ...ostacoli.map((o) => ({ ...o, fisso: true })), ...vicini]
  let dx = bersaglio.x - a.x, dz = bersaglio.z - a.z
  const d = Math.hypot(dx, dz)
  if (d <= tolleranza) return { x: a.x, z: a.z, yaw: a.yaw, arrivato: true, fermo: false }
  dx /= d; dz /= d
  let vx = dx, vz = dz, frena = 1
  for (const o of tutti) {
    if (o.fisso && o.r === KEEP_TAVOLO && Math.hypot(a.x, a.z) < KEEP_TAVOLO - 0.01) continue   // già dentro per errore: ci si fa uscire dalla spinta di sotto
    const ox = a.x - o.x, oz = a.z - o.z, od = Math.hypot(ox, oz) || 1e-6
    const sicuro = o.r + raggio, zona = sicuro + (o.fisso ? 0.6 : 0.8)
    if (o.fisso && d < 1.4 && Math.hypot(bersaglio.x - o.x, bersaglio.z - o.z) < sicuro + 0.1) continue   // la meta sta a ridosso di questo ostacolo (casa a bordo tavolo): ci si arriva
    if (od < zona) {
      const forza = (zona - od) / (zona - sicuro + 1e-6)
      // spinta radiale + un po' di laterale (si gira attorno, non si incolla)
      const lat = Math.sign(ox * dz - oz * dx) || 1
      vx += (ox / od) * forza * 1.4 + (-oz / od) * lat * forza * 0.7
      vz += (oz / od) * forza * 1.4 + (ox / od) * lat * forza * 0.7
      if (!o.fisso && od < sicuro + 0.3 && (ox * dx + oz * dz) < 0) frena = Math.min(frena, 0.35)   // qualcuno è davanti e vicino: rallenta
    }
  }
  const vl = Math.hypot(vx, vz) || 1
  vx /= vl; vz /= vl
  const yawVoluto = Math.atan2(vx, vz)
  const dy = norma(yawVoluto - a.yaw)
  const yaw = norma(a.yaw + Math.sign(dy) * Math.min(Math.abs(dy), giro * dt))
  // si avanza nella direzione in cui si è già girati (a meno di 70°): niente scivolate di lato
  const allin = Math.max(0, Math.cos(Math.min(Math.abs(dy), Math.PI / 2)))
  const lun = Math.min(d, velocita * frena * allin * dt)
  let x = a.x + Math.sin(yaw) * lun, z = a.z + Math.cos(yaw) * lun
  for (const o of tutti) {   // mai dentro nessuno
    const ox = x - o.x, oz = z - o.z, od = Math.hypot(ox, oz) || 1e-6, minimo = o.r + raggio * (o.fisso ? 0.4 : 1)
    if (od < minimo) { x = o.x + ox / od * minimo; z = o.z + oz / od * minimo }
  }
  return { x, z, yaw, arrivato: false, fermo: lun < velocita * dt * 0.05 }
}

// ───────── Stati dichiarati → come si vede il personaggio ─────────
export const ETICHETTE = ETICHETTE_STATO
export const SCADENZA = SCADENZA_STATO_MS   // uno stato che nessuno rinnova non è più attuale…
export const SCADENZA_ATTENDE = 1800000 // …tranne «novità» (mano alzata), che resta finché qualcuno non risponde (30 min)
export const RECENTE = 15000            // gli eventi di strumento/passaggio si mettono in scena solo se hanno meno di 15 s

/** Regole di aspetto per stato. `clip`: animazione del corpo; `occhi`: visiera; `device`: lo schermo di vetro esce dal petto; `una`: gesto singolo. */
export const ASPETTO = {
  libero:    { clip: null, occhi: null, device: false },
  ascolta:   { clip: 'Ascolto', occhi: 'felice', device: false },
  pensa:     { clip: 'Pensiero', occhi: 'pensiero', device: false },
  lavora:    { clip: 'Lavoro_scrivendo', occhi: 'concentrato', device: true },
  revisione: { clip: 'Pensiero', occhi: 'scan', device: false, guarda: 'tavolo' },
  bloccato:  { clip: 'Braccia_incrociate', occhi: 'triste', device: false },
  attende:   { clip: 'Saluto', occhi: 'sorpresa', device: false, guarda: 'camera', segnale: true },   // mano alzata: «novità»
  finito:    { clip: 'Esultanza', occhi: 'felice', device: false, una: true },
  errore:    { clip: 'No_scuote', occhi: 'triste', device: false, una: true, occhiFissi: 'triste' },
}

/** Quale vista dello strumento accendere nel Tool Vault: dal nome che l'agente ha dichiarato (nessun nome → la tessera generica). */
export function tesseraStrumento(nome) {
  const n = String(nome || '').toLowerCase()
  // gli indici sono gli argomenti del Tool Vault (src/banco/strumenti.ts): 0 agente, 1 codice, 2 rete, 3 file, 4 modelli, 5 creare 3D, 6 vedere/riparare, 7 stampa
  if (/(stamp|slic|bambu|3mf|print)/.test(n)) return 7
  if (/(cad|meshy|tripo|openscad|freecad|genera|build123d|staffa)/.test(n)) return 5
  if (/(blender|godot|gltf|analisi|mesh|three|tavolo|vista)/.test(n)) return 6
  if (/(code|codice|terminal|shell|bash|exec|script|git)/.test(n)) return 1
  if (/(mcp|api|server|rete|network|http|web|browser|fetch)/.test(n)) return 2
  if (/(file|read|write|edit|leggi|scrivi|doc|folder|cartella|screen|schermo)/.test(n)) return 3
  if (/(model|llm|modello|chip|gpu|cognitive|ricerca)/.test(n)) return 4
  return 0
}

/**
 * Ripiega gli eventi del Nucleo (in ordine di arrivo) in ciò che serve all'Ufficio. Tiene l'ultimo stato per MONOS e raccoglie, una sola volta,
 * gli eventi di strumento e di passaggio nuovi (con `ts` abbastanza recente). `visti` = id già messi in scena.
 */
export function ripiega(eventi, stati, visti, ora) {
  const nuovi = []
  for (const e of eventi || []) {
    if (!e || typeof e.filo !== 'string') continue
    if (e.tipo === 'agente.stato') {
      const p = stati[e.filo]; if (!p || e.ts >= p.ts) stati[e.filo] = { stato: e.stato, ts: e.ts, compito: String(e.testo || '') }
      // «finito» è anche una storia con il suo filmato: si consegna una volta sola come gli altri eventi nuovi (suNuovi non ne fa altro)
      if (e.stato === 'finito' && e.id && !visti.has(e.id)) { visti.add(e.id); if (ora - e.ts <= RECENTE) nuovi.push(e) }
    }
    else if (e.tipo === 'agente.strumento' || e.tipo === 'agente.passa') {
      if (visti.has(e.id)) continue
      visti.add(e.id)
      if (ora - e.ts <= RECENTE) nuovi.push(e)
    }
  }
  return nuovi
}

/** Passaggio di controllo: vive in src/lib/controllo.ts (unica copia). Restituisce {prima, compito} o null. */
export { MARCA_CONTROLLO }
export const controlloDi = leggiControllo

/** Lo stato che vale adesso per un MONOS, con la scadenza applicata. Nessun segnale → libero (non si inventa altro). */
export function statoAttuale(s, ora) {
  if (!s || !ETICHETTE[s.stato]) return { stato: 'libero', compito: '' }
  const scade = s.stato === 'attende' || (s.stato === 'ascolta' && controlloDi(s.compito)) ? SCADENZA_ATTENDE : SCADENZA   // «novità» e «tuo il controllo» restano finché qualcuno non risponde
  if ((s.stato === 'libero') || ora - s.ts >= scade) {
    // finito/errore sono gesti singoli: dopo la scadenza non contano più
    return { stato: 'libero', compito: '' }
  }
  return { stato: s.stato, compito: s.compito || '' }
}

// ───────── Posti dove stare ─────────
/** Punto in cui un MONOS si ferma davanti a un luogo, con uno scarto laterale per non sovrapporsi agli altri (indice `k` su `n`). */
export function postoDavanti(luogo, k, n, passoLaterale = 1.1) {
  const r = Math.hypot(luogo.x, luogo.z) || 1
  const fx = luogo.x / r, fz = luogo.z / r              // verso l'esterno
  const tx = -fz, tz = fx                                // tangente
  const off = (k - (n - 1) / 2) * passoLaterale
  return { x: luogo.x + tx * off, z: luogo.z + tz * off, yaw: Math.atan2(fx, fz), verso: { x: luogo.x * 1.2, z: luogo.z * 1.2 } }
}

/** Dove si incontrano `da` e `a` per parlare: sul bordo davanti alla casa di `a`, un po' di lato, così non si attraversano. */
export function puntoIncontro(casaA, casaDa) {
  const r = Math.hypot(casaA.x, casaA.z) || 1
  const tx = -casaA.z / r, tz = casaA.x / r
  const verso = Math.sign((casaDa.x - casaA.x) * tx + (casaDa.z - casaA.z) * tz) || 1
  return { x: casaA.x + tx * verso * 1.15, z: casaA.z + tz * verso * 1.15 }
}

// ───────── Motore decisionale dei bracci ─────────
// Non è un modello di linguaggio: è un decisore a utilità che traduce fatti veri in intenzioni di scena
// (afferra, trasporta, presenta, libera l'area, aspetta). I MONOS pensano con i loro provider; i bracci decidono qui.
export const PORTATA = 2.4     // quanto lontano dalla base il braccio arriva con il gesto «Afferra» (in metri, stimato in scena)

/**
 * `richiesta`: {tipo:'sposta', da:{x,z}, a:{x,z}, pezzo} | {tipo:'presenta', a:{x,z}} .
 * `bracci`: [{id, x, z, occupato}]. `persone`: [{x,z}] MONOS (e chiunque non debba essere toccato).
 * Sceglie il braccio libero più vicino alla partenza; se la zona di lavoro non è libera, dice di aspettare o di spostare il punto.
 */
export function decidiBraccio(richiesta, bracci, persone, libero = 1.25) {
  // permessi: un braccio senza `puo` (o con `puo[tipo]` non falso) può fare il lavoro; uno a cui è vietato non viene mai scelto
  const abilitati = bracci.filter((b) => !b.puo || b.puo[richiesta.tipo] !== false)
  if (!abilitati.length) return { azione: 'attendi', motivo: 'nessun braccio può farlo', definitivo: true }
  const liberi = abilitati.filter((b) => !b.occupato)
  if (!liberi.length) return { azione: 'attendi', motivo: 'tutti i bracci sono occupati' }
  const origine = richiesta.da || richiesta.a
  // «guidato»: ha la precedenza su ciò che chiede il suo MONOS; per gli altri MONOS passa dopo i bracci del motore
  const prec = (b) => (b.guidatoDa ? (richiesta.chi && b.guidatoDa === richiesta.chi ? -50 : 8) : 0)
  const costo = (b) => prec(b) + dist(b, origine) + (richiesta.da ? 0.3 * dist(richiesta.da, richiesta.a) : 0)
  const ordinati = [...liberi].sort((x, y) => costo(x) - costo(y))
  const pt = (p) => persone.some((q) => dist(p, q) < libero)
  const punti = [richiesta.da, richiesta.a].filter(Boolean)
  const occupati = punti.filter(pt)
  if (occupati.length) return { azione: 'attendi', motivo: 'qualcuno è nell’area di lavoro', ritenta: 1.2 }
  return { azione: 'esegui', braccio: ordinati[0].id, tipo: richiesta.tipo }
}

/** Dove deve mettersi la base del braccio perché la mano arrivi su `punto`: a PORTATA dal punto, dal lato da cui arriva, fuori dal tavolo. */
export function baseDiPresa(punto, dallaParte, portata = PORTATA, minimoRaggio = KEEP_TAVOLO + 0.3) {
  const dx = dallaParte.x - punto.x, dz = dallaParte.z - punto.z, d = Math.hypot(dx, dz) || 1
  let b = { x: punto.x + dx / d * portata, z: punto.z + dz / d * portata }
  const r = Math.hypot(b.x, b.z)
  if (r < minimoRaggio) b = { x: b.x / (r || 1) * minimoRaggio, z: b.z / (r || 1) * minimoRaggio }
  return { ...b, yaw: Math.atan2(punto.x - b.x, punto.z - b.z) }
}

// Scena dei profili (Smart Presets), parete e galleria dei progetti: una sola copia, nei sorgenti dell'app.
export { scenaDi, vetrina }
export const parete = righeParete
export const lavagna = righeLavagna
export const chiavePin = CHIAVE_PIN
