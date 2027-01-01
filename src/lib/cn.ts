import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Le nostre scale chiuse (corpi e raggi) devono essere note a tailwind-merge, altrimenti `text-corpo` viene scambiato per un colore
// e cancella `text-primary-foreground`.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [{ text: ['nota', 'base', 'corpo', 'titolo', 'grande'] }],
      rounded: [{ rounded: ['s', 'm', 'pieno', 'capsula'] }],
    },
  },
})

/** Unisce classi Tailwind senza conflitti (usato dai componenti shadcn/ui). */
export function cn(...inputs: ClassValue[]): string { return twMerge(clsx(inputs)) }
