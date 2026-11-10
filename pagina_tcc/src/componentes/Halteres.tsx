import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

// Gráfico de halteres: cada linha mostra de onde um número saiu e aonde chegou.

export interface LinhaHalter {
  rotulo: string;
  de: number;
  para: number;
}

/** Rótulo sobre o ponto, sem vazar pela borda do gráfico. */
const ancora = (p: number) => (p < 8 ? "0%" : p > 92 ? "-100%" : "-50%");

export function Halteres({
  linhas,
  nomeDe,
  nomePara,
  formatar,
  minimo = 0,
  maximo = 1,
  className,
}: {
  linhas: readonly LinhaHalter[];
  nomeDe: string;
  nomePara: string;
  formatar: (v: number) => string;
  minimo?: number;
  maximo?: number;
  className?: string;
}) {
  const pos = (v: number) => ((v - minimo) / (maximo - minimo)) * 100;
  return (
    <figure className={cn("grid gap-4", className)}>
      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-[0.9375rem] text-tinta-2" aria-label="Legenda">
        <li className="inline-flex items-center gap-2">
          <span className="size-3.5 rounded-full border-2 border-tinta-2 bg-piso" aria-hidden="true" />
          {nomeDe}
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="size-3.5 rounded-full bg-amarelo" aria-hidden="true" />
          {nomePara}
        </li>
      </ul>
      <ul className="grid gap-4">
        {linhas.map((l, i) => {
          const a = pos(l.de);
          const b = pos(l.para);
          return (
            <li key={l.rotulo} className="grid gap-1">
              <p className="text-lg leading-tight font-bold">
                {l.rotulo}
                <span className="sr-only">
                  : {nomeDe}, {formatar(l.de)}; {nomePara}, {formatar(l.para)}
                </span>
              </p>
              <div className="relative h-12" aria-hidden="true">
                {[0, 50, 100].map((g) => (
                  <span key={g} className="absolute top-0 bottom-6 w-px bg-linha" style={{ left: `${g}%` }} />
                ))}
                <span
                  className="barra absolute top-[0.6875rem] h-1 bg-tinta-3"
                  style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(b - a)}%`, "--i": i } as CSSProperties}
                />
                <span className="absolute top-1 size-4 -translate-x-1/2 rounded-full border-2 border-tinta-2 bg-piso" style={{ left: `${a}%` }} />
                <span
                  className="surge absolute top-1 size-4 -translate-x-1/2 rounded-full bg-amarelo"
                  style={{ left: `${b}%`, "--i": i } as CSSProperties}
                />
                <span className="absolute top-6 text-base text-tinta-2 tabular-nums" style={{ left: `${a}%`, translate: `${ancora(a)} 0` }}>
                  {formatar(l.de)}
                </span>
                <span
                  className="surge absolute top-6 text-base font-bold text-amarelo tabular-nums"
                  style={{ left: `${b}%`, translate: `${ancora(b)} 0`, "--i": i } as CSSProperties}
                >
                  {formatar(l.para)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
