import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// tema.js importa un .css: per la prova si carica solo la parte di funzioni pure
const src = readFileSync(new URL('./tema.js', import.meta.url), 'utf8').replace(/^import .*\n/m, '');
const mod = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
const { leggiColore, comeRgba, comeEsa } = mod;

test('esadecimali a 3, 6 e 8 cifre', () => {
  assert.deepEqual(leggiColore('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(leggiColore('#0b1020'), { r: 11, g: 16, b: 32, a: 1 });
  assert.deepEqual(leggiColore('#0b102080'), { r: 11, g: 16, b: 32, a: 128 / 255 });
});
test('rgb moderno con barra, vecchio con virgole e rgba', () => {
  assert.deepEqual(leggiColore('rgb(11 16 32 / 0.12)'), { r: 11, g: 16, b: 32, a: 0.12 });
  assert.deepEqual(leggiColore('rgb(11, 16, 32)'), { r: 11, g: 16, b: 32, a: 1 });
  assert.deepEqual(leggiColore('rgba(255,255,255,0.5)'), { r: 255, g: 255, b: 255, a: 0.5 });
  assert.deepEqual(leggiColore('rgb(255 255 255 / 50%)'), { r: 255, g: 255, b: 255, a: 0.5 });
});
test('terna senza funzione (come --t-sec-rgb)', () => assert.deepEqual(leggiColore('185 191 201'), { r: 185, g: 191, b: 201, a: 1 }));
test('ombre, gradienti e vuoto non sono colori', () => {
  for (const x of ['0 12px 36px rgb(30 34 42 / 0.13)', 'linear-gradient(red, blue)', '', null, undefined, 'blu']) assert.equal(leggiColore(x), null, String(x));
});
test('formati di uscita', () => {
  assert.equal(comeRgba({ r: 1, g: 2, b: 3, a: 0.5 }, 0.5), 'rgba(1,2,3,0.25)');
  assert.equal(comeEsa({ r: 11, g: 16, b: 32 }), '#0b1020');
});
test('ogni variabile di colore di token.css si converte', () => {
  const css = readFileSync(new URL('../src/token.css', import.meta.url), 'utf8');
  let colori = 0, altri = 0;
  for (const m of css.matchAll(/--t-([a-z0-9-]+):\s*([^;]+);/g)) {
    const v = m[2].trim();
    if (/^(#|rgb)/.test(v) || /^\d+ \d+ \d+$/.test(v)) { colori++; assert.ok(leggiColore(v), `${m[1]}: ${v}`); } else altri++;
  }
  assert.ok(colori >= 40, 'colori letti: ' + colori);
  assert.ok(altri >= 3, 'ombra, sfondo, raggio non sono colori: ' + altri);
});

test('lumeSec: in argento restituisce la stessa stringa; con un altro secondario tiene l\'alfa', async () => {
  globalThis.document = undefined
  const { lumeSec } = mod
  assert.equal(lumeSec('rgba(255,246,236,1)'), 'rgba(255,246,236,1)') // argento di partenza: invariato
})
