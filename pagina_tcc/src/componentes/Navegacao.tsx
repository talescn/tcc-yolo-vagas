import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

const SECOES = [
  { id: "problema", rotulo: "O problema" },
  { id: "como-funciona", rotulo: "Como funciona" },
  { id: "o-que-deu-errado", rotulo: "O que deu errado" },
  { id: "resultados", rotulo: "Resultados" },
  { id: "teste", rotulo: "Teste você" },
  { id: "base-teorica", rotulo: "Base teórica" },
] as const;

/** Seção no meio da tela e se o topo ainda está visível (IntersectionObserver, sem ouvir o scroll). */
function useObservacao() {
  const [atual, setAtual] = useState<string | null>(null);
  const [sobreTopo, setSobreTopo] = useState(true);
  useEffect(() => {
    const alvos = SECOES.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => !!el);
    const secoes = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) if (e.isIntersecting) setAtual(e.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    alvos.forEach((el) => secoes.observe(el));
    const topo = document.getElementById("topo");
    const cabecalho = new IntersectionObserver(([e]) => setSobreTopo(e.isIntersecting), { rootMargin: "-72px 0px 0px 0px" });
    if (topo) cabecalho.observe(topo);
    return () => {
      secoes.disconnect();
      cabecalho.disconnect();
    };
  }, []);
  return { atual, sobreTopo };
}

export function Navegacao() {
  const { atual, sobreTopo } = useObservacao();
  return (
    <header
      className={cn(
        "border-b border-white/10 bg-asfalto transition-[background-color,border-color,backdrop-filter] duration-300 lg:fixed lg:inset-x-0 lg:top-0 lg:z-40",
        sobreTopo
          ? "lg:border-transparent lg:bg-transparent"
          : "lg:bg-[rgb(19_23_26/0.82)] lg:backdrop-blur-md",
      )}
    >
      <div className="mx-auto flex max-w-[88rem] flex-col gap-1 px-4 pt-3 sm:px-6 lg:h-[4.5rem] lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:px-10 lg:pt-0">
        <a href="#topo" className="-mx-1 inline-flex h-11 items-center gap-2.5 self-start rounded-md px-1 lg:self-auto">
          <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden="true">
            <rect width="32" height="32" rx="7" style={{ fill: "var(--superficie-2)" }} />
            <path d="M9 25V7h14v18" style={{ fill: "none", stroke: "var(--amarelo)", strokeWidth: 3.5 }} />
          </svg>
          <span className="text-[1.0625rem] font-extrabold tracking-[-0.01em]">Ocupação de vagas</span>
          <span className="text-sm font-semibold text-tinta-2">TCC 2026</span>
        </a>
        <nav
          aria-label="Seções da página"
          className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex w-max gap-x-1">
            {SECOES.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  aria-current={atual === s.id ? "location" : undefined}
                  className={cn(
                    "inline-flex h-11 items-center rounded-md px-3 text-[0.9375rem] font-semibold whitespace-nowrap text-tinta-2 transition-colors hover:text-tinta",
                    atual === s.id && "text-tinta underline decoration-amarelo decoration-2 underline-offset-[7px]",
                  )}
                >
                  {s.rotulo}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}
