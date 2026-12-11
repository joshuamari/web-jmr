import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-solid border-transparent bg-clip-padding font-medium whitespace-nowrap outline-none select-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-1 focus-visible:outline-[var(--jmr-accent)] disabled:cursor-not-allowed disabled:opacity-100 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "border-primary bg-primary text-primary-foreground disabled:border-[var(--jmr-disabled)] disabled:bg-[var(--jmr-disabled)] disabled:text-[var(--jmr-disabled-text)]",
        outline:
          "border-primary bg-white text-primary disabled:border-[var(--jmr-disabled)] disabled:bg-[var(--jmr-disabled)] disabled:text-[var(--jmr-disabled-text)]",
        secondary:
          "border-[var(--jmr-control-border)] bg-white text-foreground disabled:border-[var(--jmr-disabled)] disabled:bg-[var(--jmr-disabled)] disabled:text-[var(--jmr-disabled-text)]",
        ghost:
          "border-transparent bg-transparent text-foreground hover:bg-[var(--jmr-hover)]",
        destructive:
          "border-destructive bg-destructive text-white disabled:border-[var(--jmr-disabled)] disabled:bg-[var(--jmr-disabled)] disabled:text-[var(--jmr-disabled-text)]",
        link:
          "h-auto min-h-0 border-0 bg-transparent p-0 text-[#1d6aab] disabled:bg-transparent disabled:text-[var(--jmr-disabled-text)]",
      },
      size: {
        default:
          "h-8 gap-1.5 px-3 text-[13px] [&_svg:not([class*='size-'])]:size-[15px]",
        form:
          "h-auto min-h-[38px] gap-2 px-3.5 py-2 text-base [&_svg:not([class*='size-'])]:size-4",
        inline:
          "h-auto min-h-0 gap-1 px-0 py-0 text-[13px] font-semibold [&_svg:not([class*='size-'])]:size-4",
        pill:
          "h-[30px] gap-1.5 rounded-full border-[var(--jmr-control-border)] bg-white px-3.5 text-[13px] text-foreground hover:bg-[var(--jmr-hover)] disabled:border-[var(--jmr-disabled)] disabled:bg-[var(--jmr-disabled)] disabled:text-[var(--jmr-disabled-text)] [&_svg:not([class*='size-'])]:size-[15px]",
        xs: "h-6 gap-1 px-2 text-xs [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 px-2.5 text-[13px] [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-3 text-sm [&_svg:not([class*='size-'])]:size-4",
        icon: "size-8 [&_svg:not([class*='size-'])]:size-4",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-lg": "size-9 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
