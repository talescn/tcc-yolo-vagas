// Adaptado do Button do shadcn/ui v4 (obtido pelo MCP do shadcn): tamanhos com
// alvo de toque de 44px, foco pelo contorno global e aperto tátil em :active.
import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-[0.9375rem] font-bold whitespace-nowrap transition-[background-color,color,border-color,box-shadow,translate,scale] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_8px_30px_rgb(247_194_27/0.25)] hover:-translate-y-px hover:bg-[#ffd23d] hover:shadow-[0_12px_36px_rgb(247_194_27/0.35)]",
        outline: "border border-input bg-transparent hover:border-foreground hover:bg-accent",
        vidro:
          "border border-white/20 bg-white/5 text-tinta backdrop-blur-sm hover:-translate-y-px hover:border-white/50 hover:bg-white/10",
        ghost: "hover:bg-accent hover:text-accent-foreground",
      },
      size: {
        default: "h-11 px-5",
        lg: "h-13 px-7 text-base",
        sm: "h-9 px-3.5",
        icon: "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
