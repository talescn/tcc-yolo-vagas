import type { ReactNode } from "react";

import { useTela } from "@/apresentacao/deck";
import { cn } from "@/lib/utils";

/** Uma tela da apresentação. No modo palco ocupa a janela inteira; fora dele, é uma seção comum. */
export function Tela({
  id,
  tom,
  sangria,
  className,
  children,
}: {
  id: string;
  /** "advertencia": fundo amarelo de placa, usado uma única vez, na virada da história */
  tom?: "advertencia";
  /** sem margens: o conteúdo vai de ponta a ponta (capa) */
  sangria?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { ativa, vista } = useTela(id);
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      data-tom={tom}
      data-sangria={sangria}
      data-ativa={ativa}
      data-vista={vista}
      className={cn("tela", className)}
    >
      {sangria ? children : <div className="tela-area">{children}</div>}
    </section>
  );
}

/** Título da tela: caixa alta, na letra de sinalização. */
export function Titulo({ de, className, children }: { de: string; className?: string; children: ReactNode }) {
  return (
    <h2 id={`${de}-titulo`} className={cn("titulo", className)}>
      {children}
    </h2>
  );
}

/** Texto de apoio logo abaixo do título. */
export function Lide({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("max-w-[38rem] text-xl leading-normal text-tinta-2", className)}>{children}</p>;
}

/** Legenda de figura: de onde veio a foto ou o número. */
export function Legenda({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-[0.9375rem] leading-snug text-tinta-3", className)}>{children}</p>;
}
