// Adattatore minimo: i test di OpenBot (MIT) usano `bun:test`; qui girano con node:test. Solo i confronti che servono davvero.
import nodeTest from 'node:test'
import assert from 'node:assert/strict'
type Caso = readonly unknown[]
export const test = Object.assign((nome: string, fn: () => void | Promise<void>) => nodeTest(nome, fn), {
  each: (casi: readonly Caso[]) => (nome: string, fn: (...a: never[]) => void) => casi.forEach((c, i) => nodeTest(nome.replace('%#', String(i)), () => fn(...(c as never[])))),
})
const contiene = (a: unknown, b: unknown): boolean => (typeof a === 'string' ? a.includes(b as string) : Array.isArray(a) ? a.includes(b) : false)
function conferma(valore: unknown, negato: boolean) {
  const ok = (c: boolean, m: string) => assert.ok(negato ? !c : c, (negato ? 'non ' : '') + m)
  return {
    toBe: (v: unknown) => (negato ? assert.notStrictEqual(valore, v) : assert.strictEqual(valore, v)),
    toEqual: (v: unknown) => (negato ? assert.notDeepStrictEqual(valore, v) : assert.deepStrictEqual(valore, v)),
    toContain: (v: unknown) => ok(contiene(valore, v), `deve contenere ${String(v)}`),
    toMatch: (r: RegExp) => ok(r.test(String(valore)), `deve corrispondere a ${r}`),
    toBeLessThan: (n: number) => ok((valore as number) < n, `< ${n}`),
    toBeLessThanOrEqual: (n: number) => ok((valore as number) <= n, `<= ${n}`),
    toBeGreaterThan: (n: number) => ok((valore as number) > n, `> ${n}`),
    toHaveLength: (n: number) => ok((valore as { length: number }).length === n, `lunghezza ${n}`),
    toThrow: () => { let lanciato = false; try { (valore as () => void)() } catch { lanciato = true } ok(lanciato, 'deve lanciare') },
  }
}
export function expect(valore: unknown) { return { ...conferma(valore, false), not: conferma(valore, true) } }
