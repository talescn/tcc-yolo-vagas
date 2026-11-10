import { useRef } from "react";

import { Legenda, Tela, Titulo } from "@/apresentacao/Tela";
import { Leitura, Palco, SeletorClima, SeletorEtapa, useDemo } from "@/componentes/Demonstracao";
import { Termo } from "@/componentes/Termo";
import { WidgetIoU } from "@/componentes/WidgetIoU";
import { REDE } from "@/dados/resultados";

export function ComoDecide() {
  const palcoRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const demo = useDemo(palcoRef, imgRef, { inicial: "grade" });

  return (
    <Tela id="como-decide">
      <div className="grid gap-6">
        <Titulo de="como-decide">Como o sistema decide</Titulo>

        <div className="grid gap-10 palco:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] palco:gap-12">
          <div className="grid content-start gap-4">
            <Palco demo={demo} palcoRef={palcoRef} imgRef={imgRef} className="aspect-video" />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <SeletorEtapa demo={demo} etapas={["foto", "grade", "carros", "vagas", "resultado"]} />
              <SeletorClima demo={demo} />
            </div>
            <Leitura demo={demo} />
            <Legenda className="border-t border-linha pt-3 text-base text-tinta-2">
              <Termo>YoloLite</Termo>: {REDE.convolucoes} camadas de convolução e {REDE.parametros} parâmetros. Entra a foto em 416 × 416,
              saem 26 × 26 células com 3 âncoras cada.
            </Legenda>
          </div>

          <div className="grid content-start gap-6">
            <div className="grid gap-2">
              <h3 className="font-display text-[2rem] leading-none font-extrabold uppercase">A regra: interseção sobre união</h3>
              <p className="text-lg leading-snug text-tinta-2">
                A área em comum entre a vaga (amarelo) e a caixa do carro (azul), dividida pela área que as duas cobrem juntas. Arraste o
                carro.
              </p>
            </div>
            <WidgetIoU />
          </div>
        </div>
      </div>
    </Tela>
  );
}
