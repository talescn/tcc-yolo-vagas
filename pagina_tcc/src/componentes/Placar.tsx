import { cn } from "@/lib/utils";

export interface ItemPlacar {
  rotulo: string;
  /** null: ainda não há o que mostrar */
  valor: number | null;
  /** classe de cor do número: text-carro, text-livre ou text-ocupada */
  cor: string;
}

/** Placar de entrada de estacionamento: o que o sistema devolve para a foto. */
export function Placar({ itens, compacto, className }: { itens: ItemPlacar[]; compacto?: boolean; className?: string }) {
  return (
    <dl className={cn("flex w-fit bg-black/85 ring-1 ring-white/15", className)}>
      {itens.map((it) => (
        <div
          key={it.rotulo}
          className={cn(
            "flex flex-col-reverse gap-1.5 border-l border-white/15 first:border-l-0",
            compacto ? "min-w-[6.25rem] px-3.5 py-2.5" : "min-w-[6.75rem] px-4 py-3 palco:min-w-[8.5rem] palco:px-5",
          )}
        >
          <dt className="text-base leading-none font-semibold text-tinta-2">{it.rotulo}</dt>
          <dd className={cn("numero", compacto ? "text-[3.5rem]" : "text-6xl palco:text-[5rem]", it.valor === null ? "text-tinta-3" : it.cor)}>
            {it.valor ?? "–"}
          </dd>
        </div>
      ))}
    </dl>
  );
}
