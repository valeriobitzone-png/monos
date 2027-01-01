import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sembraInglese, leggiElenco, traduciDescrizioni, chiaveCache } from './descrizioni.ts'

test('sembraInglese: riconosce l’inglese, non l’italiano né i nomi', () => {
  assert.equal(sembraInglese('Create and manage files with your tools and run the code'), true)
  assert.equal(sembraInglese('Helps you build a plugin for the data pipeline'), true)
  assert.equal(sembraInglese('Crea e gestisce i file con gli strumenti del tuo Mac'), false)
  assert.equal(sembraInglese('Presente in plugins/ del marketplace ufficiale.'), false)
  assert.equal(sembraInglese('OpenClaw'), false)
  assert.equal(sembraInglese('Écrit du code et gère les tests pour le projet'), false)
})

test('leggiElenco: solo un elenco JSON della lunghezza giusta', () => {
  assert.deepEqual(leggiElenco('ecco: ["uno","due"] fine', 2), ['uno', 'due'])
  assert.equal(leggiElenco('["uno"]', 2), null)
  assert.equal(leggiElenco('non è JSON', 1), null)
  assert.equal(leggiElenco('["uno",""]', 2), null)
  assert.equal(leggiElenco('[1,2]', 2), null)
})

test('traduciDescrizioni: a lotti, usa la cache, un lotto sbagliato lascia gli originali', async () => {
  const cache = new Map<string, string>()
  const t = Array.from({ length: 12 }, (_, i) => `Create and manage the files with your tools ${i}`)
  let chiamate = 0
  const chiedi = async (_s: string, u: string) => { chiamate++; return JSON.stringify((JSON.parse(u) as string[]).map((x) => 'IT ' + x)) }
  assert.equal(await traduciDescrizioni(t, 'it', cache, chiedi), 12)
  assert.equal(chiamate, 2)
  assert.equal(cache.get(chiaveCache('it', t[0]!)), 'IT ' + t[0])
  assert.equal(await traduciDescrizioni(t, 'it', cache, chiedi), 0)
  assert.equal(chiamate, 2)
  const cache2 = new Map<string, string>()
  assert.equal(await traduciDescrizioni(t, 'fr', cache2, async () => 'boh'), 0)
  assert.equal(cache2.size, 0)
})
