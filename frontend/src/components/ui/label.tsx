"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const labelVariants = cva("text-foreground", {
  variants: {
    variant: {
      default: "text-sm font-medium",
      report: "text-[11px] leading-[1.2] font-semibold text-muted-foreground",
      field: "mt-1 mb-2 block text-base font-medium",
    },
  },
  defaultVariants: {
    variant: "default",
  },
})

function Label({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"label"> & VariantProps<typeof labelVariants>) {
  return (
    <label
      data-slot="label"
      className={cn(labelVariants({ variant, className }))}
      {...props}
    />
  )
}

export { Label }
