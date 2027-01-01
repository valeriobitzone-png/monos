// shadcn/ui · Code Block (MIT) — versione ridotta ai token Monos: titolo, copia, scorrimento orizzontale.
import * as React from "react"
import { IconCheck as CheckIcon, IconCopy as CopyIcon } from '@tabler/icons-react'
import { cn } from "../../lib/cn.ts"

function CodeBlock({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="code-block" className={cn("group/code-block relative flex w-full min-w-0 flex-col overflow-hidden rounded-s border border-bordo-forte bg-vetro-2 text-base", className)} {...props} />
}

function CodeBlockHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="code-block-header" className={cn("flex min-w-0 shrink-0 items-center gap-2 border-b border-border px-3 py-1 text-nota text-muted-foreground", className)} {...props} />
}

function CodeBlockTitle({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="code-block-title" className={cn("min-w-0 flex-1 truncate", className)} {...props} />
}

function CodeBlockContent({ className, ...props }: React.ComponentProps<"pre">) {
  return <pre data-slot="code-block-content" tabIndex={0} className={cn("m-0 overflow-x-auto p-3 font-mono text-base leading-relaxed whitespace-pre outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className)} {...props} />
}

function CodeBlockCopyButton({ value, className, ...props }: React.ComponentProps<"button"> & { value: string }) {
  const [copiato, setCopiato] = React.useState(false)
  React.useEffect(() => {
    if (!copiato) return
    const t = setTimeout(() => setCopiato(false), 2000)
    return () => clearTimeout(t)
  }, [copiato])
  return (
    <button
      type="button"
      data-slot="code-block-copy-button"
      aria-label={copiato ? "Copiato" : "Copia"}
      title={copiato ? "Copiato" : "Copia"}
      onClick={() => { navigator.clipboard.writeText(value).then(() => setCopiato(true)).catch(() => {}) }}
      className={cn("flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-s text-muted-foreground outline-none transition-colors hover:bg-vetro hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 -my-2 -mr-2", className)}
      {...props}
    >
      {copiato ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
    </button>
  )
}

export { CodeBlock, CodeBlockHeader, CodeBlockTitle, CodeBlockContent, CodeBlockCopyButton }
