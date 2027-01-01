// shadcn/ui · Bubble (MIT) — adattato ai token Monos. Variante «vetro» per le risposte, «default» per l'utente.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/cn.ts"

function BubbleGroup({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="bubble-group" className={cn("flex min-w-0 flex-col gap-2", className)} {...props} />
}

const bubbleVariants = cva(
  "group/bubble relative flex w-fit min-w-0 max-w-[85%] flex-col gap-1 data-[align=end]:self-end group-data-[align=end]/message:self-end data-[variant=ghost]:max-w-full",
  {
    variants: {
      variant: {
        default: "*:data-[slot=bubble-content]:bg-primary *:data-[slot=bubble-content]:text-primary-foreground",
        vetro: "*:data-[slot=bubble-content]:vetro",
        muted: "*:data-[slot=bubble-content]:bg-muted",
        outline: "*:data-[slot=bubble-content]:border-border *:data-[slot=bubble-content]:bg-background",
        ghost: "*:data-[slot=bubble-content]:rounded-none *:data-[slot=bubble-content]:bg-transparent *:data-[slot=bubble-content]:p-0",
        destructive: "*:data-[slot=bubble-content]:bg-destructive/10 *:data-[slot=bubble-content]:text-destructive",
      },
    },
    defaultVariants: { variant: "default" },
  }
)

function Bubble({ variant = "default", align = "start", className, ...props }: React.ComponentProps<"div"> & VariantProps<typeof bubbleVariants> & { align?: "start" | "end" }) {
  return <div data-slot="bubble" data-variant={variant} data-align={align} className={cn(bubbleVariants({ variant }), className)} {...props} />
}

function BubbleContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="bubble-content"
      className={cn("w-fit max-w-full min-w-0 overflow-hidden wrap-break-word rounded-m border border-transparent px-4 py-3 text-corpo leading-relaxed whitespace-pre-wrap group-data-[align=end]/bubble:self-end", className)}
      {...props}
    />
  )
}

export { BubbleGroup, Bubble, BubbleContent }
