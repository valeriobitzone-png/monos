// MONO ∞ · Ufficio — matematica pura di: camminata in prima persona, puntamento da controller (Quest 3) e aggancio del tablet ai pannelli curvi.
// Nessuna dipendenza da three.js: si prova con Node (spazio.test.mjs). Piano x/z in metri; yaw 0 = si guarda verso -z (come la camera di three).
export const ALTEZZA_OCCHI = 1.62
export const RAGGIO_CORPO = 0.3
export const V_PASSO = 2.2     // m/s
export const V_CORSA = 4.2
export const PITCH_MAX = 1.35

/** Davanti e destra di chi guarda con `yaw`. */
export const davanti = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) })
export const destra = (yaw) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) })

/**
 * Un passo di camminata: `avanti` e `lato` in [-1, 1] (tasti o levetta). Si cammina nella direzione in cui si guarda; in diagonale non si va più veloci.
 * `ostacoli`: [{x,z,r}] cerchi pieni (tavolo, MONOS, bracci, espositori); `limite`: raggio massimo dal centro (la cupola).
 * Non si entra mai in un ostacolo: ci si scosta lungo il bordo. Restituisce la nuova posizione {x,z}.
 */
export function passoCamminata(p, { avanti = 0, lato = 0, yaw = 0, dt = 1 / 60, corre = false } = {}, { ostacoli = [], limite = Infinity, raggio = RAGGIO_CORPO } = {}) {
  let a = Math.max(-1, Math.min(1, avanti)), l = Math.max(-1, Math.min(1, lato))
  const n = Math.hypot(a, l)
  if (n > 1) { a /= n; l /= n }
  const f = davanti(yaw), r = destra(yaw), v = (corre ? V_CORSA : V_PASSO) * dt
  let x = p.x + (f.x * a + r.x * l) * v, z = p.z + (f.z * a + r.z * l) * v
  for (let giro = 0; giro < 3; giro++) {   // più passate: spingersi fuori da un ostacolo può entrare in un altro
    for (const o of ostacoli) {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz) || 1e-6, minimo = o.r + raggio
      if (d < minimo) { x = o.x + dx / d * minimo; z = o.z + dz / d * minimo }
    }
    const rc = Math.hypot(x, z), max = limite - raggio
    if (rc > max) { x *= max / rc; z *= max / rc }
  }
  return { x, z }
}

/** Sguardo con il mouse o il dito: `dx`,`dy` in pixel. Il capo non si ribalta mai. */
export function guarda(s, dx, dy, sens = 0.0034) {
  return { yaw: s.yaw - dx * sens, pitch: Math.max(-PITCH_MAX, Math.min(PITCH_MAX, s.pitch - dy * sens)) }
}

/** Rotazione a scatti della levetta (VR, comoda per lo stomaco): un passo di `gradi` ogni volta che la levetta supera la soglia e poi torna al centro. */
export function scatto(valore, attivo, soglia = 0.7) {
  if (Math.abs(valore) < soglia * 0.5) return { passo: 0, attivo: false }
  if (Math.abs(valore) >= soglia && !attivo) return { passo: Math.sign(valore), attivo: true }
  return { passo: 0, attivo }
}

/** Ostacoli dell'Ufficio per chi cammina. `monos`/`bracci`: [{x,z}]; `nicchie`: [{x,z}] espositori della galleria. */
export function ostacoliUfficio({ raggioTavolo = 4.6, monos = [], bracci = [], nicchie = [] } = {}) {
  return [
    { x: 0, z: 0, r: raggioTavolo + 0.1 },
    ...monos.map((m) => ({ x: m.x, z: m.z, r: 0.42 })),
    ...bracci.map((b) => ({ x: b.x, z: b.z, r: 0.8 })),
    ...nicchie.map((n) => ({ x: n.x, z: n.z, r: 1.15 })),
  ]
}

// ───────── Puntamento: un raggio (mouse o controller) contro la cupola ─────────
/** Dove un raggio {o:{x,y,z}, d:{x,y,z} unitario} incontra la sfera di raggio R centrata nell'origine, dall'interno. Restituisce {x,y,z,az,el} (gradi) o null. */
export function sulla_cupola(o, d, R) {
  const b = o.x * d.x + o.y * d.y + o.z * d.z, c = o.x * o.x + o.y * o.y + o.z * o.z - R * R
  const disc = b * b - c
  if (disc < 0) return null
  const t = -b + Math.sqrt(disc)           // la radice lontana: si guarda la cupola da dentro
  if (t <= 0) return null
  const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t
  return { x, y, z, az: Math.atan2(x, -z) * 180 / Math.PI, el: Math.asin(Math.max(-1, Math.min(1, y / R))) * 180 / Math.PI }
}

const dAz = (a, b) => { let d = (a - b) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return d }

/** Quale pannello curvo copre il punto (az, el)? `pannelli`: {nome:{az,w,e0,e1}} in gradi. `margine` gradi attorno. Nessuno → null. */
export function pannelloSu(az, el, pannelli, margine = 3) {
  let migliore = null, mdist = Infinity
  for (const [nome, p] of Object.entries(pannelli || {})) {
    if (nome === 'logo') continue
    const da = Math.abs(dAz(az, p.az)), de = el < p.e0 ? p.e0 - el : el > p.e1 ? el - p.e1 : 0
    if (da <= p.w / 2 + margine && de <= 1) { const d = da / (p.w / 2) + de; if (d < mdist) { mdist = d; migliore = nome } }
  }
  return migliore
}

export const POSTI_DOCK = 3
/** Dove si aggancia il tablet: sul pannello `p`, nel posto `k` (0..2) della fascia bassa; larghezza = 30 % del pannello in metri. */
export function postoDock(p, k, Rp, ingombro = 0.5) {
  const az = p.az + (k - (POSTI_DOCK - 1) / 2) * p.w * 0.33
  const el = p.e0 + (p.e1 - p.e0) * 0.3
  const R = Rp - ingombro
  const a = az * Math.PI / 180, e = el * Math.PI / 180
  const larghezza = 0.3 * p.w * Math.PI / 180 * Rp * Math.cos(((p.e0 + p.e1) / 2) * Math.PI / 180)
  return { az, el, x: Math.sin(a) * Math.cos(e) * R, y: Math.sin(e) * R, z: -Math.cos(a) * Math.cos(e) * R, larghezza }
}

/** Primo posto libero di un pannello (`occupati`: indici già presi), o -1. */
export const postoLibero = (occupati) => { for (let k = 0; k < POSTI_DOCK; k++) if (!occupati.includes(k)) return k; return -1 }
