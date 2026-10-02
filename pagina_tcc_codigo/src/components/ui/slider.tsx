// Adaptado do Slider do shadcn/ui v4 (MCP do shadcn): o polegar recebe nome e
// valor falado para leitores de tela, e tem área de toque de 44px.
import * as React from "react";
import { Slider as SliderPrimitive } from "radix-ui";

import { cn } from "@/lib/utils";

function Slider({
  className,
  rotulo,
  valorTexto,
  defaultValue,
  value,
  min = 0,
  max = 100,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** nome do controle lido pelo leitor de tela */
  rotulo: string;
  /** valor em palavras, ex.: "IoU 0,43, ocupada" */
  valorTexto?: string;
}) {
  const valores = React.useMemo(
    () => (Array.isArray(value) ? value : Array.isArray(defaultValue) ? defaultValue : [min, max]),
    [value, defaultValue, min, max],
  );

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn("relative flex h-6 w-full touch-none items-center select-none data-[disabled]:opacity-50", className)}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted"
      >
        <SliderPrimitive.Range data-slot="slider-range" className="absolute h-full bg-foreground" />
      </SliderPrimitive.Track>
      {valores.map((_, i) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={i}
          aria-label={rotulo}
          aria-valuetext={valorTexto}
          className="relative block size-6 shrink-0 cursor-grab rounded-full border-2 border-foreground bg-background shadow-sm transition-[box-shadow] duration-150 before:absolute before:-inset-2.5 before:content-[''] hover:ring-4 hover:ring-foreground/15 active:cursor-grabbing"
        />
      ))}
    </SliderPrimitive.Root>
  );
}

export { Slider };
