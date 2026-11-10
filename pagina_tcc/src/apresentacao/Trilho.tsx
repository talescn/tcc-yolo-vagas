import { useEffect, useRef, useState } from "react";
import { CornersInIcon, CornersOutIcon } from "@phosphor-icons/react";

import { useDeck } from "@/apresentacao/deck";
import { cn } from "@/lib/utils";

/** Tempo de fala: começa e pausa com T, zera com Shift+T. */
function useCronometro() {
  const [ms, setMs] = useState(0);
  const [rodando, setRodando] = useState(false);
  const inicio = useRef(0);
  const acumulado = useRef(0);

  useEffect(() => {
    if (!rodando) return;
    inicio.current = performance.now();
    const id = window.setInterval(() => setMs(acumulado.current + performance.now() - inicio.current), 250);
    return () => {
      window.clearInterval(id);
      acumulado.current += performance.now() - inicio.current;
    };
  }, [rodando]);

  return {
    ms,
    rodando,
    alternar: () => setRodando((r) => !r),
    zerar: () => {
      acumulado.current = 0;
      inicio.current = performance.now();
      setMs(0);
      setRodando(false);
    },
  };
}

function useTelaCheia() {
  const [cheia, setCheia] = useState(false);
  useEffect(() => {
    const mudar = () => setCheia(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", mudar);
    return () => document.removeEventListener("fullscreenchange", mudar);
  }, []);
  const alternar = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  return { cheia, alternar, disponivel: typeof document.documentElement.requestFullscreen === "function" };
}

const relogio = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** Navegação: uma fileira de vagas numeradas. A vaga da tela atual fica pintada. */
export function Trilho() {
  const { telas, atual, palco, ir } = useDeck();
  const crono = useCronometro();
  const tela = useTelaCheia();
  const listaRef = useRef<HTMLOListElement>(null);

  // F: tela cheia. T: cronômetro. Os manipuladores mudam a cada render; o ouvinte, não.
  const atalhos = useRef({ crono, tela });
  atalhos.current = { crono, tela };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const alvo = e.target instanceof Element ? e.target : null;
      if (alvo?.closest("input, textarea, select, [contenteditable], canvas, [role='application']")) return;
      const k = e.key.toLowerCase();
      if (k === "f") atalhos.current.tela.alternar();
      else if (k === "t") {
        if (e.shiftKey) atalhos.current.crono.zerar();
        else atalhos.current.crono.alternar();
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  // Na barra horizontal (celular), a vaga atual fica sempre à vista.
  useEffect(() => {
    if (palco) return;
    const lista = listaRef.current;
    const item = lista?.children[atual] as HTMLElement | undefined;
    if (lista && item) lista.scrollTo({ left: item.offsetLeft - lista.clientWidth / 2 + item.clientWidth / 2 });
  }, [atual, palco]);

  const ultimaDoCorpo = telas.reduce((ultima, t, i) => (t.apendice ? ultima : i), -1);
  const segundos = crono.ms / 1000;

  return (
    <header
      data-trilho
      className="sticky top-[env(safe-area-inset-top,0px)] z-40 flex items-center gap-3 border-b border-linha bg-piso px-4 py-2 palco:fixed palco:inset-y-0 palco:left-0 palco:w-[var(--trilho)] palco:flex-col palco:gap-4 palco:border-r palco:border-b-0 palco:px-0 palco:py-4"
    >
      <a
        href={`#${telas[0].id}`}
        aria-label="Ir para a capa"
        onClick={(e) => {
          e.preventDefault();
          ir(0);
        }}
        className="grid size-9 shrink-0 place-items-center"
      >
        <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
          <path d="M8 27V6h16v21" style={{ fill: "none", stroke: "var(--amarelo)", strokeWidth: 4 }} />
        </svg>
      </a>

      <nav aria-label="Telas da apresentação" className="min-w-0 flex-1 palco:flex palco:min-h-0 palco:w-full palco:justify-end">
        <ol
          ref={listaRef}
          className="flex overflow-x-auto [scrollbar-width:none] palco:h-full palco:flex-col palco:justify-center palco:overflow-visible [&::-webkit-scrollbar]:hidden"
        >
          {telas.map((t, i) => (
            <li key={t.id} className={cn("group/vaga relative shrink-0 palco:min-h-0 palco:flex-1 palco:max-h-12", t.apendice && i === ultimaDoCorpo + 1 && "ml-3 palco:mt-4 palco:ml-0")}>
              <a
                href={`#${t.id}`}
                aria-current={i === atual ? "step" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  ir(i);
                }}
                className={cn("vaga-trilho", i === ultimaDoCorpo && "border-r-2 palco:border-r-0 palco:border-b-2")}
              >
                <span aria-hidden="true">{t.marca}</span>
                <span className="sr-only">{t.rotulo}</span>
              </a>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-full z-10 ml-3 hidden -translate-y-1/2 bg-tinta px-3 py-1.5 text-[0.9375rem] leading-none font-bold whitespace-nowrap text-piso opacity-0 transition-opacity duration-150 group-focus-within/vaga:opacity-100 group-hover/vaga:opacity-100 palco:block"
              >
                {t.rotulo}
              </span>
            </li>
          ))}
        </ol>
      </nav>

      <div className="hidden shrink-0 flex-col items-center gap-2 palco:flex">
        <button
          type="button"
          onClick={crono.alternar}
          onDoubleClick={crono.zerar}
          aria-label={`Cronômetro em ${relogio(crono.ms)}. Clique para ${crono.rodando ? "pausar" : "começar"}; duplo clique zera.`}
          title="Cronômetro: T começa e pausa, Shift+T zera"
          className={cn(
            "font-display text-xl leading-none font-extrabold tabular-nums transition-colors",
            segundos >= 600 ? "text-ocupada" : segundos >= 540 ? "text-amarelo" : crono.rodando ? "text-tinta" : "text-tinta-3 hover:text-tinta",
          )}
        >
          {relogio(crono.ms)}
        </button>
        {tela.disponivel && (
          <button
            type="button"
            onClick={tela.alternar}
            aria-label={tela.cheia ? "Sair da tela cheia" : "Tela cheia"}
            title="Tela cheia: F"
            className="grid size-9 place-items-center text-tinta-3 transition-colors hover:text-tinta"
          >
            {tela.cheia ? <CornersInIcon weight="bold" className="size-5" /> : <CornersOutIcon weight="bold" className="size-5" />}
          </button>
        )}
      </div>
    </header>
  );
}
