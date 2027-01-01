import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cn } from './cn.ts'

test('i corpi nostri non cancellano il colore del testo', () => {
  assert.equal(cn('text-primary-foreground', 'text-corpo'), 'text-primary-foreground text-corpo')
})
test('un corpo nostro sostituisce un altro corpo, un raggio nostro un altro raggio', () => {
  assert.equal(cn('text-base', 'text-corpo'), 'text-corpo')
  assert.equal(cn('rounded-s', 'rounded-pieno'), 'rounded-pieno')
})
