import * as React from "react"
import { cn } from "../../lib/cn.ts"
import { Switch as SwitchPrimitive } from "radix-ui"

/** Interruttore shadcn/ui. Misura aggiunta per MONO: `capsula` = pista lunga con Sì/No, cursore a capsula. */
function Switch({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default" | "capsula"
}) {
  const capsula = size === "capsula"
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-pieno data-[size=capsula]:rounded-[0.625rem] border border-transparent shadow-xs transition-all outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:h-[1.15rem] data-[size=default]:w-8 data-[size=sm]:h-3.5 data-[size=sm]:w-6 data-[size=capsula]:h-8 data-[size=capsula]:w-[76px] data-[state=checked]:bg-primary data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-input/80 data-[size=capsula]:data-[state=checked]:border-secondario data-[size=capsula]:data-[state=checked]:bg-secondario data-[size=capsula]:data-[state=unchecked]:border-bordo-forte data-[size=capsula]:data-[state=unchecked]:bg-vetro",
        className
      )}
      {...props}
    >
      {capsula && (
        <>
          <span aria-hidden="true" className="absolute left-3 text-nota font-bold text-inchiostro opacity-0 group-data-[state=checked]/switch:opacity-100">Sì</span>
          <span aria-hidden="true" className="absolute right-3 text-nota font-bold text-testo-2 group-data-[state=checked]/switch:opacity-0">No</span>
        </>
      )}
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none relative block rounded-pieno bg-background ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0 dark:data-[state=checked]:bg-primary-foreground dark:data-[state=unchecked]:bg-foreground",
          capsula && "ml-[3px] h-6 w-9 rounded-[0.5rem] data-[state=checked]:translate-x-[32px] data-[state=checked]:bg-inchiostro data-[state=unchecked]:bg-testo-2 dark:data-[state=checked]:bg-inchiostro dark:data-[state=unchecked]:bg-testo-2"
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
