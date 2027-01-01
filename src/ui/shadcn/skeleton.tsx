import { cn } from "../../lib/cn.ts"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-s bg-accent", className)}
      {...props}
    />
  )
}

export { Skeleton }
