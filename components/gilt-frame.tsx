import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/**
 * A gilt picture frame with an ivory mat, for showing project images the
 * way the Hall of Fame hangs them.
 */
export function GiltFrame({
  children,
  className,
  thin = false,
}: {
  children: ReactNode
  className?: string
  /** A slimmer moulding for thumbnails. */
  thin?: boolean
}) {
  return (
    <div
      className={cn(
        "bg-[linear-gradient(135deg,#7a5a1a,#f3dc94_22%,#b8892f_48%,#f0d58a_74%,#6e5016)] shadow-[0_30px_60px_-28px_rgb(0_0_0/0.9),inset_0_0_0_1px_rgb(0_0_0/0.35)]",
        thin ? "p-1.5" : "p-2.5 sm:p-3.5",
        className
      )}
    >
      <div
        className={cn(
          "bg-[#efe8d8] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.25)]",
          thin ? "p-1.5" : "p-2.5 sm:p-4"
        )}
      >
        <div className="overflow-hidden shadow-[inset_0_2px_6px_rgb(0_0_0/0.35)]">{children}</div>
      </div>
    </div>
  )
}
