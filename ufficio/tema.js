// Tavolozza dell'Ufficio 3D legata al tema dell'app. Legge tema e secondario dalle Impostazioni (la stessa chiave di lingua.js), li mette su <html>
// (data-tema, data-sec) e legge i token di src/token.css, già risolti, in forma pronta per three e per le tele (canvas 2D).
// `getComputedStyle` restituisce il testo com'è scritto («rgb(11 16 32 / 0.12)», «185 191 201»): `leggiColore` lo traduce in {r,g,b,a}.
import './../src/token.css';

const CHIAVE = 'mono.ws.impostazioni.v1';
const SECONDARI = ['argento', 'viola', 'oro', 'azzurro', 'bronzo', 'rosso', 'lime'];

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const pct = (t) => (t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t));

/** Testo CSS di un colore → {r,g,b,a} (0-255, 0-1), oppure null se non è un colore (ombre, gradienti, vuoto). */
export function leggiColore(testo) {
  const t = String(testo || '').trim().toLowerCase();
  if (!t) return null;
  let m = /^#([0-9a-f]{3,8})$/.exec(t);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  m = /^rgba?\(\s*([^)]+?)\s*\)$/.exec(t);
  if (m) {
    const [corpo, alfaSlash] = m[1].split('/').map((x) => x.trim());
    const parti = corpo.split(/[\s,]+/).filter(Boolean);
    let alfa = alfaSlash !== undefined ? pct(alfaSlash) : 1;
    if (parti.length === 4) alfa = pct(parti.pop());
    if (parti.length !== 3) return null;
    const v = parti.map((x) => (x.endsWith('%') ? (parseFloat(x) / 100) * 255 : parseFloat(x)));
    if (v.some((x) => !Number.isFinite(x)) || !Number.isFinite(alfa)) return null;
    return { r: clamp(Math.round(v[0]), 0, 255), g: clamp(Math.round(v[1]), 0, 255), b: clamp(Math.round(v[2]), 0, 255), a: clamp(alfa, 0, 1) };
  }
  // terna «185 191 201» (come --t-sec-rgb)
  m = /^(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})$/.exec(t);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: 1 };
  return null;
}
export const comeRgba = (c, moltAlfa = 1) => `rgba(${c.r},${c.g},${c.b},${+(c.a * moltAlfa).toFixed(3)})`;
export const comeEsa = (c) => '#' + [c.r, c.g, c.b].map((x) => x.toString(16).padStart(2, '0')).join('');

function impostazioni() { try { return JSON.parse(localStorage.getItem(CHIAVE) || '{}'); } catch (e) { return {}; } }
/** Imposta data-tema e data-sec su <html> come fa l'app (App.tsx), così i token si risolvono uguali anche nell'Ufficio. */
export function applicaTema(radice = document.documentElement) {
  const s = impostazioni();
  const scuro = s.tema === 'scuro' || (s.tema === 'auto' && typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  radice.setAttribute('data-tema', scuro ? 'scuro' : 'chiaro');
  const sec = SECONDARI.includes(s.secondario) ? s.secondario : 'argento';
  if (sec === 'argento') radice.removeAttribute('data-sec'); else radice.setAttribute('data-sec', sec);
  return { tema: scuro ? 'scuro' : 'chiaro', sec };
}

/** Colore di un token (--t-nome) già risolto. Se non è un colore → null (nessun valore inventato). */
export function token(nome, radice = document.documentElement) {
  return leggiColore(getComputedStyle(radice).getPropertyValue('--t-' + nome));
}

const ascoltatori = new Set();
/** Chiama `f` (con tema e secondario) ora e a ogni cambio delle Impostazioni, anche da un'altra finestra. */
export function seguiTema(f) {
  ascoltatori.add(f);
  f(applicaTema());
  return () => ascoltatori.delete(f);
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === CHIAVE || e.key === null) { const t = applicaTema(); ascoltatori.forEach((f) => f(t)); } });
}

let _sec = 'argento';
/** Colore del bagliore dei pannelli: in «argento» è esattamente quello di prima (stessa stringa, stessi pixel); con un altro secondario prende la tinta del token e tiene l'alfa dell'originale. */
export function lumeSec(base) {
  if (_sec === 'argento') return base;
  const o = leggiColore(base), t = token('sec');
  return o && t ? comeRgba(t, o.a) : base;
}
if (typeof document !== 'undefined') _sec = applicaTema().sec;
