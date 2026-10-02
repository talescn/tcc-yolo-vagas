import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Largura e margens laterais comuns a todas as seções (as fotos de ponta a ponta ficam fora dele). */
export function Conteiner({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-[88rem] px-4 sm:px-6 lg:px-10", className)}>{children}</div>;
}

/** Título de seção: frase curta em peso máximo e um parágrafo de apoio. */
export function CabecalhoSecao({
  id,
  titulo,
  children,
  className,
}: {
  id: string;
  titulo: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid max-w-[46rem] gap-6", className)}>
      <h2 id={id} className="text-[2.5rem] leading-[0.98] font-black tracking-[-0.04em] sm:text-6xl lg:text-[4.25rem]">
        {titulo}
      </h2>
      {children && <div className="grid gap-4 text-lg leading-relaxed text-tinta-2 lg:text-xl">{children}</div>}
    </div>
  );
}
