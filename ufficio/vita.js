// MONO ∞ · Ufficio — la vita dei MONOS e dei bracci.
// I MONOS si muovono SOLO per fatti veri arrivati dal Nucleo: uno stato dichiarato, uno strumento usato (riuscito o fallito), un passaggio a un altro MONOS.
// Camminano (con collisioni), guardano ciò che li riguarda, alzano la mano quando serve una persona. Senza eventi stanno fermi al loro posto.
// I bracci non pensano con un provider: obbediscono a un decisore (logica.js · decidiBraccio) e afferrano pezzi virtuali a richiesta.
import * as THREE from 'three';
import * as L from './logica.js';
import { polar } from './ambiente.js';

const D2R = Math.PI / 180;
const LIMITE = 17.2            // oltre non si cammina (la cupola è a 21)
const ALTEZZA_BADGE = 2.15
const DUR = { progetti: 3.2, strumento: 2.6, errore: 2.4, incontro: 4.4 }

// Ostacoli fissi della pianta (stessi numeri di ambiente.js e della galleria in ufficio.html): pouf, piante, espositori.
function ostacoliFissi() {
  const o = []
  // pouf e piante tolti: lasciavano la galleria stretta e non servivano a niente
  const GAL = { R: 12.6, n: 7, pitchDeg: 2.15 / 12.6 * 180 / Math.PI, c0: 146 }
  for (let k = 0; k < GAL.n; k++) { const [x, z] = polar(GAL.c0 + k * GAL.pitchDeg, GAL.R); o.push({ x, z, r: 1.15 }) }
  return o
}

export function creaVita(C) {
  const { world, monosList, arms, glow, REDUCE, TOP, roamDi } = C
  const pan = () => C.pan()
  const fissi = ostacoliFissi()
  const luoghi = {}               // progetti, team, studio, principale, strumenti → {stand(k,n), guarda:{x,y,z}}
  const stato = { attiva: false, T: 0, ora: 0, stati: {}, pezzi: [], codaBracci: [], log: [] }
  const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion()
  const nota = (s) => { stato.log.push(s); if (stato.log.length > 40) stato.log.shift() }

  // ───── segnali sul personaggio: etichetta di stato e anello a terra ─────
  function disegnaBadge(cv, testo, forma) {
    const c = cv.getContext('2d'), W = cv.width, H = cv.height
    c.clearRect(0, 0, W, H)
    c.font = '700 40px Inter,system-ui,sans-serif'
    const w = Math.min(W - 12, c.measureText(testo).width + 112)
    const x0 = (W - w) / 2
    c.fillStyle = forma === 'rombo' ? 'rgba(233,162,59,.96)' : forma === 'esclamativo' ? 'rgba(214,60,60,.96)' : 'rgba(26,36,70,.86)'
    c.beginPath(); c.roundRect(x0, 8, w, H - 16, (H - 16) / 2); c.fill()
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3; c.stroke()
    c.fillStyle = forma === 'rombo' ? '#3a2a05' : '#fff'; c.textBaseline = 'middle'
    const cx = x0 + 46, cy = H / 2
    if (forma === 'rombo') { c.beginPath(); c.moveTo(cx, cy - 15); c.lineTo(cx + 15, cy); c.lineTo(cx, cy + 15); c.lineTo(cx - 15, cy); c.closePath(); c.fill() }
    else if (forma === 'esclamativo') { c.font = '800 44px Inter,system-ui,sans-serif'; c.textAlign = 'center'; c.fillText('!', cx, cy + 2); c.textAlign = 'left'; c.font = '700 40px Inter,system-ui,sans-serif' }
    else if (forma === 'punto') { c.beginPath(); c.arc(cx, cy, 11, 0, 7); c.fill() }
    else if (forma === 'segno') { c.lineWidth = 6; c.lineCap = 'round'; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(cx - 13, cy + 1); c.lineTo(cx - 3, cy + 11); c.lineTo(cx + 14, cy - 11); c.stroke() }
    else { c.beginPath(); c.arc(cx, cy, 13, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke() }
    c.fillStyle = forma === 'rombo' ? '#3a2a05' : '#fff'; c.fillText(testo, cx + 30, cy + 2)
  }
  const FORMA = { ascolta: 'cerchio', pensa: 'cerchio', lavora: 'punto', revisione: 'cerchio', bloccato: 'esclamativo', attende: 'rombo', finito: 'segno', errore: 'esclamativo' }

  function preparaMonos(m) {
    const p = m.inst.position
    const cv = document.createElement('canvas'); cv.width = 384; cv.height = 96
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }))
    badge.scale.set(1.28, 0.32, 1); badge.renderOrder = 12; badge.visible = false; world.add(badge)
    const anello = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 48), glow(0xffc24a, 1.4)); anello.rotation.x = -Math.PI / 2; anello.visible = false; world.add(anello)
    const testa = m.inst.getObjectByName('mixamorig:Head'), collo = m.inst.getObjectByName('mixamorig:Neck')
    // il passo non deve spostare il corpo: l'animazione di camminata resta sul posto, a muoverlo è il cammino
    const walk = m.clips.find((c) => c.name === 'Walking')
    if (walk && !walk.__sulPosto) {
      for (const t of walk.tracks) if (/Hips\.position$/.test(t.name)) { const v = t.values; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2] } }
      walk.__sulPosto = true
    }
    m.v = {
      attivo: false, stato: 'libero', compito: '', visto: false, x: p.x, z: p.z, yaw: m.inst.rotation.y,
      home: { x: p.x, z: p.z, yaw: m.inst.rotation.y }, fase: 'casa', coda: [], piano: null, sosta: null,
      az: { [m.sp.idle]: m.acts.idle, Lavoro_scrivendo: m.acts.work }, corrente: m.acts.idle, device: false, una: false,
      gaze: { yaw: 0, pitch: 0 }, gen: 0, unaGen: -1, fermoT: 0, ultimaVisita: -1e9, ascolta: null, badge, bt: tex, bcv: cv, btesto: '', anello, testa, collo, tempoFase: 0,
    }
  }

  function riproduci(m, nome, { loop = true, fade = 0.35 } = {}) {
    const v = m.v
    const clip = m.clips.find((c) => c.name === nome)
    if (!clip) return null
    let a = v.az[nome]
    if (!a) { a = m.mixer.clipAction(clip); v.az[nome] = a }
    if (v.corrente === a && a.isRunning()) return a
    a.reset(); a.enabled = true
    a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1); a.clampWhenFinished = !loop
    a.play()
    if (v.corrente && v.corrente !== a) v.corrente.crossFadeTo(a, fade, false)
    v.corrente = a
    return a
  }
  const occhi = (m, nome) => { m.eyes.stop(); const o = nome || m.sp.eye; if (o) { try { m.eyes.play(o, { loop: true }) } catch (e) { /* clip occhi assente */ } } }

  /** Ciò che il personaggio mostra per il suo stato, quando è al suo posto. */
  function mostraStato(m) {
    const v = m.v, asp = L.ASPETTO[v.stato] || L.ASPETTO.libero
    const giaFatta = asp.una && v.unaGen === v.gen          // il gesto singolo si fa una volta per cambio di stato
    const clip = giaFatta || REDUCE ? m.sp.idle : (asp.clip || m.sp.idle)
    v.una = !!asp.una && !giaFatta && !REDUCE
    if (v.una) v.unaGen = v.gen
    riproduci(m, clip, { loop: !v.una })
    occhi(m, asp.occhi)
    v.device = !!asp.device
    aggiornaBadge(m)
  }
  function aggiornaBadge(m) {
    const v = m.v, s = v.stato
    const t = s === 'libero' ? '' : (s === 'ascolta' && L.controlloDi(v.compito)) ? 'Controllo tuo' : L.ETICHETTE[s]
    if (t !== v.btesto) { v.btesto = t; if (t) { disegnaBadge(v.bcv, t, FORMA[s]); v.bt.needsUpdate = true } }
    v.badge.visible = !!t
    v.anello.visible = s === 'attende'
  }

  // ───── eventi del Nucleo → intenzioni ─────
  const trova = (id) => monosList.find((m) => m.sp.id === id)
  function accoda(m, voce) { if (m.v.coda.length < 6) m.v.coda.push(voce) }

  function applicaStati(stati, ora) {
    stato.stati = stati; stato.ora = ora
    let cambiato = false
    for (const m of monosList) {
      const v = m.v; if (!v) continue
      const s = L.statoAttuale(stati[m.sp.id], ora)
      const prima = v.stato
      const cambia = s.stato !== v.stato || s.compito !== v.compito
      v.stato = s.stato; v.compito = s.compito
      // ciò che leggono i pannelli (squadra, luci del pavimento)
      m.working = s.stato === 'lavora'
      m.statoVero = s.stato === 'lavora' ? 'lavora' : (s.stato === 'errore' || s.stato === 'bloccato') ? 'errore' : 'libero'
      m.statoEtichetta = L.ETICHETTE[s.stato]; m.compito = s.compito
      if (!cambia) continue
      cambiato = true
      if (s.stato !== prima) v.gen++
      const prima1 = !v.visto
      v.visto = true
      if (prima1) { if (v.attivo && v.fase === 'casa') mostraStato(m); continue }   // la storia passata non si rimette in scena
      if (s.stato === 'lavora' && prima !== 'lavora' && stato.T - v.ultimaVisita > 20 && !REDUCE) accoda(m, { tipo: 'progetti' })
      if (prima === 'lavora' && s.stato === 'libero' && !REDUCE) { v.finitoGesto = true; v.gen++ }
      if (v.fase === 'casa' && !v.fallimento) applicaGestoFine(m)
    }
    if (!stato.base) { stato.base = true; for (const m of monosList) if (m.v) m.v.visto = true }
    return cambiato
  }
  function applicaGestoFine(m) {
    const v = m.v
    if (v.finitoGesto && v.stato === 'libero') {
      v.finitoGesto = false; v.una = true; v.unaGen = v.gen
      riproduci(m, 'Esultanza', { loop: false }); occhi(m, 'felice'); v.device = false; aggiornaBadge(m)
    } else { v.finitoGesto = false; mostraStato(m) }
  }

  function suNuovi(eventi) {
    for (const e of eventi) {
      const m = trova(e.filo)
      // le storie hanno un filmato per ogni cosa finita, consegnata o riuscita: l'id è quello dell'evento (src/storie.ts)
      if (C.registra && !REDUCE && m && e.id && ((e.tipo === 'agente.stato' && e.stato === 'finito') || (e.tipo === 'agente.strumento' && e.esito === 'ok' && e.testo) || (e.tipo === 'agente.passa' && e.modo === 'consegna'))) C.registra(e.id)
      if (e.tipo === 'agente.strumento') {
        if (!m) continue
        const nome = e.testo
        if (e.esito === 'avvio') {
          if (REDUCE) { const P = pan(); if (P && P.vaultActivate) P.vaultActivate(L.tesseraStrumento(nome), 3.2) }   // niente cammino: si accende solo la tessera
          else accoda(m, { tipo: 'strumento', nome, tessera: L.tesseraStrumento(nome) })
        }
        else if (e.esito === 'errore') { m.v.coda = m.v.coda.filter((x) => x.tipo !== 'strumento' || x.nome !== nome); fallito(m, nome) }
        else if (m.v.sosta && m.v.sosta.strumento === nome) { m.v.sosta.fino = Math.min(m.v.sosta.fino, stato.T + 0.8) }
      } else if (e.tipo === 'agente.passa') {
        const a = m, b = trova(e.verso)
        if (!a || !b || REDUCE) continue
        accoda(a, { tipo: 'incontro', con: b, modo: e.modo, cosa: e.testo || '' })
        if (e.modo === 'consegna') consegna(a, b, e.testo || 'consegna')
      }
    }
  }

  /** Uno strumento è fallito: lo si vede subito, dove si trova (e, se è già al Vault, resta lì a scuotere la testa). */
  function fallito(m, nome) {
    const v = m.v
    if (v.sosta && v.sosta.strumento === nome) { v.sosta.fino = stato.T + DUR.errore; v.sosta.esito = 'errore' }
    v.fallimento = { fino: stato.T + DUR.errore, nome }
    if (v.fase === 'casa' || v.fase === 'sosta') { riproduci(m, 'No_scuote', { loop: false }); v.una = !REDUCE }
    occhi(m, 'triste')
    v.badge.visible = true; disegnaBadge(v.bcv, 'Strumento fallito', 'esclamativo'); v.bt.needsUpdate = true; v.btesto = 'fallito'
    v.anello.material.color?.setHex?.(0xff5a5a); v.anello.visible = true
  }

  // ───── cammino ─────
  function vaiA(m, dest, opz) {
    const v = m.v
    v.piano = { punti: L.percorso({ x: v.x, z: v.z }, dest, { limite: LIMITE }), i: 0, dest, opz: opz || {}, verso: dest.verso || null }
    v.fase = 'va'; v.fermoT = 0; v.tempoFase = 0
    riproduci(m, 'Walking', { loop: true, fade: 0.25 }); occhi(m, null)
    v.device = false; v.una = false; v.ascolta = null
    v.anello.visible = false
  }
  function tornaACasa(m) {
    const v = m.v
    v.piano = { punti: L.percorso({ x: v.x, z: v.z }, v.home, { limite: LIMITE }), i: 0, dest: v.home, opz: {}, verso: null }
    v.fase = 'torna'; v.fermoT = 0; v.tempoFase = 0
    riproduci(m, 'Walking', { loop: true, fade: 0.25 })
  }
  const vicini = (m) => {
    const o = []
    for (const q of monosList) if (q !== m && q.v) o.push({ x: q.v.x, z: q.v.z, r: L.RAGGIO_MONOS })
    for (const a of arms) o.push({ x: a.root.position.x, z: a.root.position.z, r: L.RAGGIO_BRACCIO })
    return o
  }
  function camminaStep(m, dt) {
    const v = m.v, p = v.piano
    v.tempoFase += dt
    const bersaglio = p.punti[p.i]
    const s = L.passo({ x: v.x, z: v.z, yaw: v.yaw }, bersaglio, dt, { vicini: vicini(m), ostacoli: [...fissi, ...(luoghi.ostacoli || [])] })
    v.x = s.x; v.z = s.z; v.yaw = s.yaw
    v.fermoT = s.fermo ? v.fermoT + dt : 0
    if (s.arrivato) { p.i++; v.fermoT = 0 }
    if (v.fermoT > 1.6 && (p.dev || 0) < 3) {   // fermo contro qualcuno: si prova una deviazione laterale prima di arrendersi
      p.dev = (p.dev || 0) + 1; v.fermoT = 0
      const t = p.punti[p.i], dx = t.x - v.x, dz = t.z - v.z, dd = Math.hypot(dx, dz) || 1, lato = p.dev % 2 ? 1 : -1
      let w = { x: v.x + (-dz / dd) * lato * 3 + dx / dd, z: v.z + (dx / dd) * lato * 3 + dz / dd }
      const rw = Math.hypot(w.x, w.z); const lo = L.KEEP_TAVOLO + 0.6
      if (rw < lo) w = { x: w.x / rw * lo, z: w.z / rw * lo }
      if (rw > LIMITE) w = { x: w.x / rw * LIMITE, z: w.z / rw * LIMITE }
      p.punti.splice(p.i, 0, w); nota('deviazione:' + m.sp.id)
    }
    const incastrato = v.fermoT > 3.5 || v.tempoFase > 90
    if (p.i >= p.punti.length || incastrato) {
      if (incastrato) nota('incastrato:' + m.sp.id)
      if (v.fase === 'va') arrivato(m, incastrato)
      else { v.x = v.home.x; v.z = v.home.z; v.yaw = v.home.yaw; v.fase = 'casa'; v.piano = null; mostraStato(m) }
    }
  }

  function arrivato(m, incastrato) {
    const v = m.v, p = v.piano, o = p.opz
    v.fase = 'sosta'; v.piano = null
    const verso = p.verso || p.dest.verso
    v.sosta = { fino: stato.T + (o.durata || 2), verso, strumento: o.strumento, libera: false, esito: 'avvio', dopo: o.dopo }
    if (verso) v.yawVoluto = L.angolo({ x: v.x, z: v.z }, verso)
    riproduci(m, o.clip || m.sp.idle, { loop: o.loop !== false, fade: 0.3 })
    occhi(m, o.occhi || null)
    if (o.alArrivo) o.alArrivo(m)
  }

  /** Visita a un luogo della scena: va, guarda, resta un po', torna. Usata per il nuovo compito e per gli strumenti. */
  function visita(m, luogo, opz) {
    const k = monosList.indexOf(m), n = monosList.length
    const posto = luogo.stand(k, n)
    vaiA(m, { x: posto.x, z: posto.z, yaw: posto.yaw, verso: luogo.guarda }, opz)
  }

  /** La tappa successiva del giro di chi lavora: ognuno parte da un punto diverso del percorso, così non si affollano. */
  function prossimoGiro(m) {
    const v = m.v, seq = ['strumenti', 'tavolo', 'progetti', 'team', 'strumenti', 'tavolo', 'studio'].filter((x) => luoghi[x])
    if (v.giroI === undefined) v.giroI = monosList.indexOf(m) * 2
    const luogo = seq[(v.giroI++) % seq.length] || 'progetti'
    return { tipo: 'giro', luogo }
  }
  function prossimaVoce(m) {
    const v = m.v
    const voce = v.coda.shift()
    if (!voce) return false
    if (voce.tipo === 'progetti' && luoghi.progetti) {
      v.ultimaVisita = stato.T
      // la specializzazione (profilo) cambia dove va, che gesto fa e se chiama un braccio; senza profilo resta il Project Wall
      const sc = L.scenaDi(m.sp.profilo)
      const luogo = (sc && luoghi[sc.luogo]) || luoghi.progetti
      const clip = (sc && sc.clip) || 'Indicare'
      visita(m, luogo, { durata: DUR.progetti, clip, loop: clip !== 'Indicare', occhi: 'concentrato', alArrivo: sc && sc.braccio ? () => lavoraConBraccio(m) : undefined })
      return true
    }
    if (voce.tipo === 'giro') {
      const luogo = luoghi[voce.luogo]; if (!luogo) return false
      const clip = voce.luogo === 'strumenti' ? 'Lavoro_scrivendo' : voce.luogo === 'tavolo' ? 'Lavoro_scrivendo' : 'Indicare'
      visita(m, luogo, { durata: 4.5 + (monosList.indexOf(m) % 3) * 0.8, clip, loop: clip !== 'Indicare', occhi: voce.luogo === 'strumenti' ? 'scan' : 'concentrato',
        strumento: voce.luogo === 'strumenti' ? 'giro' : undefined })
      nota(`giro:${m.sp.id}>${voce.luogo}`)
      return true
    }
    if (voce.tipo === 'strumento' && luoghi.strumenti) {
      visita(m, luoghi.strumenti, {
        durata: 12, strumento: voce.nome, clip: 'Lavoro_scrivendo', occhi: 'scan',
        alArrivo: () => { const P = pan(); if (P && P.vaultActivate) P.vaultActivate(voce.tessera, 3.2) },
      })
      return true
    }
    if (voce.tipo === 'incontro' && voce.con.v) {
      const b = voce.con
      const pt = L.puntoIncontro(b.v.home, v.home)
      vaiA(m, { x: pt.x, z: pt.z, verso: { x: b.v.x, z: b.v.z } }, {
        durata: DUR.incontro, clip: voce.modo === 'consegna' ? 'Indicare' : 'Gesti_parlando', occhi: 'felice',
        alArrivo: () => { b.v.ascolta = { da: m, fino: stato.T + DUR.incontro }; nota(`incontro:${m.sp.id}>${b.sp.id}:${voce.modo}`) },
      })
      v.gazeMono = b
      return true
    }
    return false
  }

  // ───── sguardo: la testa segue ciò che conta ─────
  function bersaglioSguardo(m) {
    const v = m.v, asp = L.ASPETTO[v.stato] || {}
    if (v.fase === 'sosta' && v.sosta && v.sosta.verso) { const t = v.sosta.verso; return { x: t.x, z: t.z, y: 2.4 } }
    if (v.fase === 'sosta' && v.gazeMono) return { x: v.gazeMono.v.x, z: v.gazeMono.v.z, y: 1.5 }
    if (v.ascolta && v.ascolta.da) return { x: v.ascolta.da.v.x, z: v.ascolta.da.v.z, y: 1.5 }
    if (v.fase !== 'casa') return null
    if (asp.guarda === 'camera') return { x: C.camera.position.x, z: C.camera.position.z, y: C.camera.position.y }
    if (asp.guarda === 'tavolo') return { x: 0, z: 0, y: 1.4 }
    return null
  }

  // ───── cinematica inversa dei bracci: corregge la posa delle clip perché la mano arrivi DAVVERO sul pezzo ─────
  // CCD sulle ossa da Bone_000 alla mano. Ogni giunto può scostarsi dalla posa della clip al massimo di LIM_IK gradi;
  // un MONOS vicino a un giunto blocca il passo (ostacolo). Il peso sale e scende col gesto, così l'inizio e la fine restano quelli della clip.
  const LIM_IK = 42 * Math.PI / 180, TOL_IK = 0.03
  const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3()
  function catenaIk(a) {
    if (a.catena) return a.catena
    const c = []; for (let o = a.mano; o && o.isBone; o = o.parent) c.unshift(o)
    return (a.catena = c)
  }
  function ostacoloVicino(punto) {
    for (const m of monosList) { const v = m.v; if (v && v.fase !== 'casa' && punto.y < 1.7 && Math.hypot(v.x - punto.x, v.z - punto.z) < 0.42) return true }
    return false
  }
  /** `bersaglio` in coordinate mondo, `peso` 0..1. Restituisce lo stato per le prove: {errore, limiti, collisione}. */
  function correggiBraccio(a, bersaglio, peso) {
    const cat = catenaIk(a); if (cat.length < 3 || peso <= 0.001) return null
    const riposo = cat.map((b) => b.quaternion.clone())
    a.root.updateMatrixWorld(true)
    const mano = _v1, perno = _v2
    a.mano.getWorldPosition(mano)
    const bers = _v4.copy(mano).lerp(bersaglio, Math.min(1, peso))
    let collisione = false, it = 0
    for (; it < 12; it++) {
      if (a.mano.getWorldPosition(mano).distanceTo(bers) < TOL_IK * 0.5) break
      for (let j = cat.length - 2; j >= 0; j--) {
        const b = cat[j]; b.updateWorldMatrix(true, false)
        b.getWorldPosition(perno); a.mano.getWorldPosition(mano)
        const aP = _v3.copy(mano).sub(perno).normalize(), aB = _v5.copy(bers).sub(perno).normalize()
        _q2.setFromUnitVectors(aP, aB)
        // passo parziale: più morbido e senza scatti
        _q2.slerp(_q1.identity(), 0.35)
        b.parent.getWorldQuaternion(_q3)
        const prova = _q3.clone().invert().multiply(_q2).multiply(_q3).multiply(b.quaternion)
        // limite dalla posa della clip
        const dev = prova.angleTo(riposo[j])
        if (dev > LIM_IK) { const dest = prova.clone(); prova.copy(riposo[j]).rotateTowards(dest, LIM_IK) }
        const prima = b.quaternion.clone(); b.quaternion.copy(prova); b.updateWorldMatrix(false, true)
        // ostacoli: nessun giunto dal secondo in poi può entrare in un MONOS
        let urta = false
        for (let k = 1; k < cat.length && !urta; k++) { cat[k].getWorldPosition(_v3); if (ostacoloVicino(_v3)) urta = true }
        if (urta) { b.quaternion.copy(prima); b.updateWorldMatrix(false, true); collisione = true }
      }
    }
    a.mano.getWorldPosition(mano)
    let limiti = true; for (let j = 0; j < cat.length; j++) if (cat[j].quaternion.angleTo(riposo[j]) > LIM_IK + 1e-3) limiti = false
    return { errore: mano.distanceTo(bersaglio), limiti, collisione, iterazioni: it }
  }
  /** Chiamata dopo il mixer: i due momenti in cui il braccio tocca il pezzo (prende, posa). */
  function ikBracci() {
    if (REDUCE) return
    for (const a of arms) {
      const k = a.task; a.ik = null
      if (!k || !a.mano || !(k.fase === 'afferra' || k.fase === 'posa')) continue
      const u = Math.max(0, Math.min(1, (k.t - k.t0) / (k.dur || 1)))
      const p = k.fase === 'afferra' ? k.rich.da : k.rich.a
      const w = Math.sin(Math.PI * u) ** 0.6
      // la mano arriva sul pezzo se il pezzo è alla sua portata; altrimenti sul punto più vicino che raggiunge (il pezzo la raggiunge in volo)
      const bx = a.root.position.x, bz = a.root.position.z, dx = p.x - bx, dz = p.z - bz, d = Math.hypot(dx, dz) || 1, r = Math.min(d, (a.portata || 0.85) * 0.95)
      a.ik = correggiBraccio(a, new THREE.Vector3(bx + dx / d * r, TOP + 0.16, bz + dz / d * r), w)
      if (a.ik) a.ik.fase = k.fase
    }
  }
  function dopoMixer(dt) {
    if (REDUCE) return
    ikBracci()
    for (const m of monosList) {
      const v = m.v; if (!v || !v.attivo || !v.testa) continue
      const t = bersaglioSguardo(m)
      let ty = 0, tp = 0
      if (t) {
        const rel = L.norma(L.angolo({ x: v.x, z: v.z }, t) - v.yaw)
        ty = Math.max(-1.0, Math.min(1.0, rel))
        const dh = (t.y ?? 1.5) - 1.55, dd = Math.max(0.5, Math.hypot(t.x - v.x, t.z - v.z))
        tp = Math.max(-0.35, Math.min(0.35, -Math.atan2(dh, dd)))
      }
      const k = Math.min(1, dt * 6)
      v.gaze.yaw += (ty - v.gaze.yaw) * k; v.gaze.pitch += (tp - v.gaze.pitch) * k
      if (Math.abs(v.gaze.yaw) < 0.002 && Math.abs(v.gaze.pitch) < 0.002) continue
      tmpQ.setFromEuler(new THREE.Euler(v.gaze.pitch * 0.6, v.gaze.yaw * 0.6, 0, 'YXZ')); v.testa.quaternion.multiply(tmpQ)
      tmpQ.setFromEuler(new THREE.Euler(v.gaze.pitch * 0.4, v.gaze.yaw * 0.4, 0, 'YXZ')); v.collo.quaternion.multiply(tmpQ)
    }
  }

  // ───── passo per fotogramma (prima dei mixer) ─────
  function step(dt, T) {
    stato.T = T
    for (const m of monosList) {
      const v = m.v; if (!v) continue
      if (!v.attivo) { if (stato.attiva) { v.attivo = true; mostraStato(m) } else continue }
      // un gesto singolo finito torna alla posa normale
      if (v.una && v.corrente && v.fase !== 'va' && v.fase !== 'torna') {
        const cl = v.corrente.getClip(), fine = v.corrente.time >= cl.duration - 0.06
        if (fine) { v.una = false; if (v.fallimento && T < v.fallimento.fino) { /* resta il segnale */ } else { v.fallimento = null; mostraStato(m) } }
      }
      if (v.fallimento && T >= v.fallimento.fino) { v.fallimento = null; v.anello.material.color?.setHex?.(0xffc24a); v.btesto = ''; if (v.fase === 'casa') mostraStato(m); else aggiornaBadge(m) }
      if (v.fase === 'casa') {
        // chi sta lavorando non resta piantato: dopo qualche secondo alla postazione parte per il giro (strumenti, tavolo, pannelli)
        v.fermoCasa = (v.fermoCasa || 0) + dt
        if (!REDUCE && !v.fuoco && v.stato === 'lavora' && !v.coda.length && !v.una && !v.fallimento && !v.ascolta && v.fermoCasa > 4 + (monosList.indexOf(m) % 4) * 1.3) accoda(m, prossimoGiro(m))
        if (!v.fuoco && v.coda.length && !v.una && !(v.fallimento)) { v.fermoCasa = 0; prossimaVoce(m) }
      } else if (v.fase === 'va' || v.fase === 'torna') camminaStep(m, dt)
      else if (v.fase === 'sosta') {
        const s = v.sosta
        if (v.yawVoluto !== undefined) { const d = L.norma(v.yawVoluto - v.yaw); v.yaw = L.norma(v.yaw + Math.sign(d) * Math.min(Math.abs(d), 4 * dt)) }
        if (T >= s.fino) {
          v.sosta = null; v.yawVoluto = undefined; v.gazeMono = null
          // ancora al lavoro: prossima tappa direttamente, senza passare dalla postazione; finito o libero: torna a casa
          if (!REDUCE && v.stato === 'lavora' && !v.coda.length) accoda(m, prossimoGiro(m))
          if (!(v.coda.length && prossimaVoce(m))) tornaACasa(m)
        }
      }
      // MONOS selezionato dall'utente (bolla aperta): a casa si ferma, si gira verso di lui e ascolta, finché la bolla resta aperta
      if (v.fuoco && v.fase === 'casa') {
        v.yawVoluto = L.angolo({ x: v.x, z: v.z }, v.fuoco.verso)
        if (v.corrente !== v.az.Ascolto) riproduci(m, 'Ascolto')
      } else if (v.ascolta && v.fase === 'casa') {
        if (T >= v.ascolta.fino) { v.ascolta = null; v.yawVoluto = undefined; mostraStato(m) }
        else { v.yawVoluto = L.angolo({ x: v.x, z: v.z }, { x: v.ascolta.da.v.x, z: v.ascolta.da.v.z }); if (v.corrente !== v.az.Ascolto) { riproduci(m, 'Ascolto'); occhi(m, 'felice') } }
      } else if (v.fase === 'casa' && v.yawVoluto === undefined && Math.abs(L.norma(v.home.yaw - v.yaw)) > 0.01) v.yawVoluto = v.home.yaw
      if (v.fase === 'casa' && v.yawVoluto !== undefined) {
        const d = L.norma(v.yawVoluto - v.yaw); v.yaw = L.norma(v.yaw + Math.sign(d) * Math.min(Math.abs(d), 3 * dt))
        if (Math.abs(d) < 0.01) { v.yaw = v.yawVoluto; if (!v.ascolta) v.yawVoluto = undefined }
      }
      // scena: posizione, davanti, segnali
      m.inst.position.set(v.x, 0, v.z); m.inst.rotation.y = v.yaw
      m.fwd.set(Math.sin(v.yaw), 0, Math.cos(v.yaw))
      v.badge.position.set(v.x, ALTEZZA_BADGE, v.z)
      if (v.anello.visible) { const k = 1 + 0.12 * Math.sin(T * 4); v.anello.position.set(v.x, 0.01, v.z); v.anello.scale.setScalar(k) }
      // lo schermo di vetro esce solo se sta lavorando ed è al suo posto
      m.v.deviceMostra = v.device && v.fase === 'casa'
    }
    stepBracci(dt, T)
    stepPezzi(dt, T)
  }

  // ───── bracci: decisore + presa ─────
  function calibra(a) {
    a.root.updateMatrixWorld(true)
    const base = new THREE.Vector3(); a.root.getWorldPosition(base)
    const af = a.act.Afferra; if (!af) return
    a.act.Scivola.stop(); af.reset().play(); af.time = af.getClip().duration * 0.5; a.mixer.update(0); a.root.updateMatrixWorld(true)
    let best = null, bd = -1
    a.root.traverse((o) => { if (o.isBone && !o.children.some((c) => c.isBone)) { o.getWorldPosition(tmpV); const d = Math.hypot(tmpV.x - base.x, tmpV.z - base.z); if (d > bd) { bd = d; best = { o, off: { x: tmpV.x - base.x, z: tmpV.z - base.z }, y: tmpV.y } } } })
    af.stop(); a.act.Scivola.reset().play(); a.mixer.update(0)
    a.mano = best && best.o; a.off0 = best ? best.off : { x: 0, z: 1.2 }; a.rot0 = a.root.rotation.y; a.altezzaMano = best ? best.y : 1
    a.portata = Math.max(0.8, bd)
  }
  const offAlYaw = (a, yaw) => { const d = yaw - a.rot0, c = Math.cos(d), s = Math.sin(d); return { x: a.off0.x * c + a.off0.z * s, z: -a.off0.x * s + a.off0.z * c } }
  /** Dove metto la base perché la mano arrivi sul punto (due giri di approssimazione sul verso della presa). */
  function basePerMano(a, punto, parte) {
    let yaw = L.angolo(parte, punto), b = { x: punto.x, z: punto.z }
    for (let i = 0; i < 3; i++) { const o = offAlYaw(a, yaw); b = { x: punto.x - o.x, z: punto.z - o.z }; yaw = L.angolo(b, punto) + (i === 2 ? 0 : 0) }
    const r = Math.hypot(b.x, b.z)
    if (r < L.KEEP_TAVOLO + 0.3) { b = { x: b.x / r * (L.KEEP_TAVOLO + 0.3), z: b.z / r * (L.KEEP_TAVOLO + 0.3) } }
    return { x: b.x, z: b.z, yaw: L.angolo(b, punto) }
  }

  function creaPezzo(nome, hex = 0xdfe9ff) {
    const g = new THREE.Group()
    const cubo = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.15, clearcoat: 1, transparent: true, opacity: 0.88, emissive: 0x7aa6ff, emissiveIntensity: 0.35 }))
    const alone = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 6, 40), glow(0xbfe0ff, 1.4)); alone.rotation.x = Math.PI / 2
    g.add(cubo, alone)
    const cv = document.createElement('canvas'); cv.width = 384; cv.height = 72
    const c = cv.getContext('2d'); c.fillStyle = 'rgba(26,36,70,.86)'; c.beginPath(); c.roundRect(4, 4, 376, 64, 32); c.fill()
    c.fillStyle = '#fff'; c.font = '600 32px Inter,system-ui,sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center'
    let t = String(nome); while (t.length > 3 && c.measureText(t).width > 340) t = t.slice(0, -2); if (t !== nome) t += '…'
    c.fillText(t, 192, 38)
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace
    const et = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthTest: false, toneMapped: false })); et.scale.set(0.7, 0.13, 1); et.position.y = 0.3; et.renderOrder = 12
    g.add(et)
    world.add(g)
    return g
  }
  const sulTavolo = (p) => ({ x: p.x, y: TOP + 0.16, z: p.z })

  /** Richiesta di spostare un pezzo virtuale: il decisore sceglie il braccio, o dice di aspettare. */
  function sposta(rich) {
    if (REDUCE) { nota('bracci fermi: movimento ridotto'); return false }
    const persone = monosList.filter((m) => m.v).map((m) => ({ x: m.v.x, z: m.v.z }))
    const bracci = arms.map((a, i) => ({ id: i, x: a.root.position.x, z: a.root.position.z, occupato: !!a.task || a.rientro, puo: a.A.puo, guidatoDa: a.A.guidatoDa }))
    const d = L.decidiBraccio({ tipo: 'sposta', da: rich.da, a: rich.a, chi: rich.chi }, bracci, persone.map((p) => p), 0.8)
    nota(`decisione:${d.azione}${d.braccio !== undefined ? ':' + d.braccio : ''}`)
    if (d.azione === 'esegui') {
      const a = arms[d.braccio]
      a.task = { fase: 'vai', rich, pezzo: creaPezzo(rich.nome || 'pezzo'), t: 0 }
      a.task.pezzo.visible = false
      return true
    }
    if (d.azione === 'attendi' && !d.definitivo && (rich.tentativi || 0) < 6) { stato.codaBracci.push({ rich: { ...rich, tentativi: (rich.tentativi || 0) + 1 }, quando: stato.T + (d.ritenta || 2) }); return 'riprovo' }
    nota('richiesta lasciata cadere')
    return false
  }
  /** Un MONOS di 3D/automazioni, arrivato alla sua postazione, fa spostare un pezzo verso il centro del tavolo dal braccio che il decisore sceglie. */
  function lavoraConBraccio(m) {
    if (!arms.length) return
    const da = puntoTavolo(m, +1)
    sposta({ da, a: { x: da.x * 0.5, z: da.z * 0.5 }, nome: m.sp.profilo || 'pezzo', chi: m.sp.id })
    nota(`braccio:${m.sp.id}:${m.sp.profilo}`)
  }
  function puntoTavolo(m, lato) {
    const h = m.v.home, a = Math.atan2(h.x, -h.z) / D2R + lato * 9
    const [x, z] = polar(a, L.R_TAVOLO - 0.2)
    return { x, z }
  }
  function consegna(da, a, nome) {
    const ok = sposta({ da: puntoTavolo(da, +1), a: puntoTavolo(a, -1), nome, chi: da.sp && da.sp.id })
    if (!ok) volaToken(da, a, nome)   // nessun braccio disponibile: il pezzo passa di mano
  }
  function volaToken(da, a, nome) {
    const g = creaPezzo(nome)
    stato.pezzi.push({ g, tipo: 'volo', da: new THREE.Vector3(da.v.x, 1.2, da.v.z), a: new THREE.Vector3(a.v.home.x, 1.2, a.v.home.z), t: 0, dur: 1.3, fine: stato.T + 6 })
  }

  function muoviBase(a, bersaglio, dt, vel = 2.4) {
    const p = a.root.position
    const dx = bersaglio.x - p.x, dz = bersaglio.z - p.z, d = Math.hypot(dx, dz)
    // il braccio non attraversa i MONOS: si ferma se uno è troppo vicino alla sua strada
    for (const m of monosList) { if (m.v && Math.hypot(m.v.x - p.x, m.v.z - p.z) < 1.5 && m.v.fase !== 'casa') return false }
    if (d < 0.05) return true
    const l = Math.min(d, vel * dt); p.x += dx / d * l; p.z += dz / d * l
    const yaw = Math.atan2(dx, dz); const dy = L.norma(yaw - a.root.rotation.y); a.root.rotation.y += Math.sign(dy) * Math.min(Math.abs(dy), 4 * dt)
    a.ring.position.set(p.x, 0.006, p.z)
    return d - l < 0.05
  }
  function gesto(a, nome) {
    const ac = a.act[nome]; if (!ac) return 0
    ac.reset(); ac.play(); a.act.Scivola.crossFadeTo(ac, 0.3, false); a.cur = nome
    return ac.getClip().duration
  }
  const aScivola = (a) => { const sc = a.act.Scivola; sc.reset(); sc.play(); if (a.act[a.cur]) a.act[a.cur].crossFadeTo(sc, 0.4, false); a.cur = 'Scivola' }
  const manoMondo = (a, out) => { if (a.mano) { a.root.updateMatrixWorld(true); return a.mano.getWorldPosition(out) } return out.set(a.root.position.x, 1, a.root.position.z) }

  function stepBracci(dt, T) {
    // richieste in attesa che il decisore aveva rimandato
    for (let i = stato.codaBracci.length - 1; i >= 0; i--) if (T >= stato.codaBracci[i].quando) { const q = stato.codaBracci.splice(i, 1)[0]; sposta(q.rich) }
    for (const a of arms) {
      if (!a.task && !a.rientro) {
        // a spasso: se un MONOS cammina vicino, si ferma e lascia libera l'area
        let vicino = false
        const p = a.root.position
        for (const m of monosList) if (m.v && m.v.fase !== 'casa' && Math.hypot(m.v.x - p.x, m.v.z - p.z) < 1.9) vicino = true
        // fermo da troppo: riparte (altrimenti braccio e MONOS si aspettano a vicenda)
        if (vicino && a.cedeFino && T < a.cedeFino) vicino = false
        a.pausaT = vicino ? (a.pausaT || 0) + dt : 0
        if (a.pausaT > 2.5) { a.cedeFino = T + 4; a.pausaT = 0; vicino = false }
        a.pausa = vicino
        continue
      }
      a.pausa = false
      const k = a.task
      if (a.rientro && !k) {
        const r = roamDi(a)
        if (muoviBase(a, r, dt, 2.6) || Math.hypot(r.x - a.root.position.x, r.z - a.root.position.z) < 0.6) a.rientro = false
        continue
      }
      k.t += dt
      const R = k.rich
      if (k.t > 60) {   // un compito che non si chiude non blocca il braccio per sempre
        nota('compito del braccio scaduto'); if (k.pezzo) world.remove(k.pezzo); if (k.azione) k.azione(); aScivola(a); a.task = null; a.rientro = true; continue
      }
      if (!k.init) { k.init = true; if (a.cur !== 'Scivola') aScivola(a) }
      if (k.fase === 'presenta') {
        if (!k.gest) {
          if (!k.base) { const ang = Math.atan2(a.root.position.x, -a.root.position.z) / D2R, [bx, bz] = polar(ang, L.KEEP_TAVOLO + 0.9); k.base = { x: bx, z: bz, yaw: L.angolo({ x: bx, z: bz }, { x: 0, z: 0 }) } }
          if (muoviBase(a, k.base, dt)) {
            const dy = L.norma(k.base.yaw - a.root.rotation.y); a.root.rotation.y += Math.sign(dy) * Math.min(Math.abs(dy), 5 * dt)
            if (Math.abs(dy) < 0.03) { k.dur = gesto(a, 'Indicare'); k.t0 = k.t; k.gest = true; k.azione() }
          }
        } else if (k.t - k.t0 >= (k.dur || 1) - 0.1) { aScivola(a); a.task = null; a.rientro = true }
        continue
      }
      if (k.fase === 'vai') {
        const dest = basePerMano(a, R.da, a.root.position)
        k.base = dest
        if (muoviBase(a, dest, dt)) {
          const dy = L.norma(dest.yaw - a.root.rotation.y)
          a.root.rotation.y += Math.sign(dy) * Math.min(Math.abs(dy), 5 * dt)
          if (Math.abs(dy) < 0.03) { k.dur = gesto(a, 'Afferra'); k.t0 = k.t; k.fase = 'afferra'; k.pezzo.visible = true; k.pezzo.position.set(R.da.x, TOP + 0.16, R.da.z) }
        }
      } else if (k.fase === 'afferra') {
        const u = (k.t - k.t0) / (k.dur || 1)
        if (!k.preso) { const mano = manoMondo(a, tmpV); const f = Math.min(1, Math.max(0, (u - 0.3) / 0.25)); k.pezzo.position.set(R.da.x + (mano.x - R.da.x) * f, TOP + 0.16 + (mano.y - TOP - 0.16) * f, R.da.z + (mano.z - R.da.z) * f); if (u >= 0.55) { k.preso = true } }
        else { const mano = manoMondo(a, tmpV); k.pezzo.position.copy(mano) }
        if (u >= 0.97) { aScivola(a); k.fase = 'trasporta' }
      } else if (k.fase === 'trasporta') {
        const mano = manoMondo(a, tmpV); k.pezzo.position.copy(mano)
        const dest = basePerMano(a, R.a, a.root.position)
        if (muoviBase(a, dest, dt)) {
          const dy = L.norma(dest.yaw - a.root.rotation.y); a.root.rotation.y += Math.sign(dy) * Math.min(Math.abs(dy), 5 * dt)
          if (Math.abs(dy) < 0.03) { k.dur = gesto(a, 'Afferra'); k.t0 = k.t; k.fase = 'posa' }
        }
      } else if (k.fase === 'posa') {
        const u = (k.t - k.t0) / (k.dur || 1)
        const mano = manoMondo(a, tmpV)
        if (u < 0.55) k.pezzo.position.copy(mano)
        else { const f = Math.min(1, (u - 0.55) / 0.25); const fin = sulTavolo(R.a); k.pezzo.position.set(mano.x + (fin.x - mano.x) * f, mano.y + (fin.y - mano.y) * f, mano.z + (fin.z - mano.z) * f) }
        if (u >= 0.97) {
          aScivola(a); a.rientro = true
          stato.pezzi.push({ g: k.pezzo, tipo: 'posato', fine: T + 14 })
          nota('pezzo posato:' + (R.nome || '')); a.task = null
        }
      }
    }
  }
  function stepPezzi(dt, T) {
    for (let i = stato.pezzi.length - 1; i >= 0; i--) {
      const p = stato.pezzi[i]
      if (p.tipo === 'volo') {
        p.t += dt; const f = Math.min(1, p.t / p.dur)
        p.g.position.lerpVectors(p.da, p.a, f); p.g.position.y += Math.sin(f * Math.PI) * 0.8
        if (f >= 1) { p.tipo = 'posato'; p.fine = T + 3 }
      } else if (p.tipo === 'posato') {
        p.g.rotation.y += dt * 0.6
        if (T >= p.fine) { world.remove(p.g); stato.pezzi.splice(i, 1) }
      }
    }
  }
  /** Un braccio «indica» mentre l'oggetto sul tavolo si apre: il gesto serve a chi guarda, l'azione la fa chi chiama. */
  function accompagna(azione, chi) {
    if (REDUCE) { azione(); return }
    const persone = monosList.filter((m) => m.v).map((m) => ({ x: m.v.x, z: m.v.z }))
    const bracci = arms.map((a, i) => ({ id: i, x: a.root.position.x, z: a.root.position.z, occupato: !!a.task || a.rientro, puo: a.A.puo, guidatoDa: a.A.guidatoDa }))
    const punto = { x: 0, z: L.R_TAVOLO + 1.4 }
    const d = L.decidiBraccio({ tipo: 'presenta', a: punto, chi: chi }, bracci, persone, 0.8)
    if (d.azione !== 'esegui') { azione(); return }
    const a = arms[d.braccio]
    a.task = { fase: 'presenta', rich: { a: punto }, azione, t: 0 }
  }

  // ───── punti di scena (dalle misure dei pannelli) ─────
  function inizializza() {
    const P = pan(), lay = P && P.layout
    if (lay) {
      const { panels: SP, vaultAz, Rp } = lay
      const luogoPannello = (az) => {
        const c = polar(az, Rp - 4.5), cima = polar(az, Rp)
        return { stand: (k, n) => L.postoDavanti(c ? { x: c[0], z: c[1] } : { x: 0, z: 0 }, k, n), guarda: { x: cima[0], z: cima[1] } }
      }
      luoghi.progetti = luogoPannello(SP.pw.az); luoghi.team = luogoPannello(SP.team.az); luoghi.studio = luogoPannello(SP.studio.az); luoghi.principale = luogoPannello(SP.main.az)
      const vc = polar(vaultAz, Rp - 2.4), vs = polar(vaultAz, Rp - 2.4 - 3.4)
      luoghi.strumenti = { stand: (k, n) => L.postoDavanti({ x: vs[0], z: vs[1] }, k, n), guarda: { x: vc[0], z: vc[1] } }
      luoghi.ostacoli = [{ x: vc[0], z: vc[1], r: 1.6 }]
      // il tavolo: ci si ferma al suo bordo, in un punto diverso dalla propria postazione, a guardare l'oggetto al centro
      luoghi.tavolo = { stand: (k, n) => { const a = (k + 1.5) / Math.max(1, n) * 360, q = polar(a, L.KEEP_TAVOLO + 0.55); return { x: q[0], z: q[1], yaw: 0 } }, guarda: { x: 0, z: 0, y: 1.15 } }
    }
    for (const m of monosList) preparaMonos(m)
    for (const a of arms) calibra(a)
    window.__vita = { info, sposta, stato, bracci: arms, monos: monosList, ostacoloVicino, correggiBraccio, step, dopoMixer }
  }
  function attiva(v) { stato.attiva = !!v }
  function info() {
    return {
      attiva: stato.attiva, log: stato.log.slice(-12),
      monos: monosList.map((m) => m.v && ({ id: m.sp.id, stato: m.v.stato, fase: m.v.fase, x: +m.v.x.toFixed(2), z: +m.v.z.toFixed(2), yaw: +m.v.yaw.toFixed(2), r: +Math.hypot(m.v.x, m.v.z).toFixed(2), clip: m.v.corrente && m.v.corrente.getClip().name, badge: m.v.btesto, mano: m.v.stato === 'attende', gaze: +m.v.gaze.yaw.toFixed(2), device: !!m.v.deviceMostra, coda: m.v.coda.length })),
      bracci: arms.map((a) => ({ fase: a.task ? a.task.fase : a.rientro ? 'rientro' : a.pausa ? 'pausa' : 'ronda', x: +a.root.position.x.toFixed(2), z: +a.root.position.z.toFixed(2), portata: +(a.portata || 0).toFixed(2) })),
      pezzi: stato.pezzi.length,
    }
  }

  /** L'utente seleziona un MONOS (apre la sua bolla): smette le attività d'ambiente e si volta verso `verso` {x,z}; `null` lo lascia tornare alla vita di prima. */
  function fuoco(m, verso) {
    const v = m && m.v; if (!v) return
    if (verso) { v.fuoco = { verso }; v.coda.length = 0 }
    else if (v.fuoco) { v.fuoco = null; v.yawVoluto = undefined; if (v.fase === 'casa') mostraStato(m) }
  }
  return { inizializza, attiva, applicaStati, suNuovi, step, dopoMixer, sposta, accompagna, info, fuoco, get stato() { return stato } }
}
