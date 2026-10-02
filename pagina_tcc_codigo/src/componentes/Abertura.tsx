import { useRef } from "react";

import { Button } from "@/components/ui/button";
import { Painel, Palco, useDemo } from "@/componentes/Demonstracao";

// No desktop, a foto analisada ocupa o topo inteiro e o texto fica sobre um
// degradê de asfalto à esquerda. No celular, texto, foto e controles se empilham.
const DEGRADE =
  "linear-gradient(90deg, rgb(19 23 26 / 0.97) 0%, rgb(19 23 26 / 0.92) 30%, rgb(19 23 26 / 0.55) 46%, rgb(19 23 26 / 0) 64%)," +
  "linear-gradient(180deg, rgb(19 23 26 / 0.9) 0%, rgb(19 23 26 / 0) 16%)," +
  "linear-gradient(0deg, rgb(19 23 26) 0%, rgb(19 23 26 / 0.7) 20%, rgb(19 23 26 / 0) 44%)";

export function Abertura() {
  const palcoRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const demo = useDemo(palcoRef, imgRef);

  return (
    <section
      id="topo"
      aria-labelledby="titulo-abertura"
      className="relative isolate lg:flex lg:min-h-[clamp(44rem,94svh,62rem)] lg:flex-col"
    >
      {/* texto: não captura cliques fora dele, para as vagas atrás continuarem clicáveis */}
      <div className="pointer-events-none mx-auto w-full max-w-[88rem] px-4 pt-10 sm:px-6 lg:flex lg:flex-1 lg:items-center lg:px-10 lg:pt-28 lg:pb-10">
        <div className="pointer-events-auto max-w-[50rem]">
          <p className="text-[0.9375rem] font-semibold text-amarelo">Trabalho de Conclusão de Curso em Ciência da Computação</p>
          <h1
            id="titulo-abertura"
            className="mt-5 text-[3.25rem] leading-[0.94] font-black tracking-[-0.045em] sm:text-7xl xl:text-[5.25rem]"
          >
            <span className="block">Livre ou ocupada,</span> <span className="block">vaga por vaga</span>
          </h1>
          <p className="mt-7 max-w-[32ch] text-xl leading-relaxed text-tinta-2">
            Uma rede neural convolucional treinada do zero encontra os carros na foto aérea e decide o estado de cada vaga.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href="#como-funciona">Como funciona</a>
            </Button>
            <Button asChild size="lg" variant="vidro">
              <a href="#teste">Teste com sua foto</a>
            </Button>
          </div>
        </div>
      </div>

      <div className="relative mt-10 px-4 sm:px-6 lg:absolute lg:inset-0 lg:-z-10 lg:mt-0 lg:px-0">
        <Palco
          demo={demo}
          palcoRef={palcoRef}
          imgRef={imgRef}
          className="aspect-video rounded-xl ring-1 ring-white/10 lg:aspect-auto lg:h-full lg:rounded-none lg:ring-0"
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block" style={{ background: DEGRADE }} />
      </div>

      <div className="mx-auto w-full max-w-[88rem] px-4 pt-6 pb-4 sm:px-6 lg:px-10 lg:pt-0 lg:pb-10">
        <Painel
          demo={demo}
          className="lg:rounded-xl lg:border lg:border-white/10 lg:bg-[rgb(19_23_26/0.72)] lg:p-5 lg:shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_24px_60px_rgb(0_0_0/0.45)] lg:backdrop-blur-md"
        />
      </div>
    </section>
  );
}
