import type { CSSProperties } from "react";

import { useTela } from "@/apresentacao/deck";
import { Legenda, Lide, Tela, Titulo } from "@/apresentacao/Tela";
import { Divisoria } from "@/componentes/Divisoria";
import { Termo } from "@/componentes/Termo";
import { ABLACAO } from "@/dados/resultados";
import { decimal } from "@/lib/formato";
import { cn } from "@/lib/utils";

const MELHOR = "PKLot + PUCPR+";

const foto = (src: string, alt: string) => (
  <img src={src} width={930} height={523} loading="lazy" decoding="async" alt={alt} draggable={false} className="absolute inset-0 size-full object-cover" />
);

export function Descoberta() {
  const { vista } = useTela("descoberta");
  return (
    <Tela id="descoberta">
      <div className="grid gap-8">
        <div className="grid gap-5 palco:grid-cols-[minmax(0,1fr)_minmax(0,31rem)] palco:items-end palco:gap-12">
          <Titulo de="descoberta">125 fotos valem mais que 989</Titulo>
          <Lide>
            No teste mais difícil, um estacionamento que a rede nunca viu, 125 fotos da mesma câmera com todos os carros anotados renderam
            mais que 989 fotos de drone.
          </Lide>
        </div>

        <div className="grid gap-10 palco:grid-cols-[minmax(0,1fr)_minmax(0,35rem)] palco:gap-12">
          <figure className="grid content-start gap-5">
            <figcaption className="text-lg leading-snug text-tinta-2">
              <strong className="font-bold text-tinta">F1 no estacionamento novo</strong>, por conjunto de treino. Média de três execuções
              e desvio-padrão.
            </figcaption>
            <ul className="grid gap-4">
              {ABLACAO.map((a, i) => {
                const melhor = a.treino === MELHOR;
                return (
                  <li key={a.treino} className="grid gap-1.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <p className={cn("text-xl leading-tight font-bold", melhor && "text-amarelo")} translate="no">
                        {a.treino}
                      </p>
                      <p className="surge whitespace-nowrap tabular-nums" style={{ "--i": i } as CSSProperties}>
                        <span className={cn("numero text-[2.75rem]", melhor ? "text-amarelo" : "text-tinta")}>{decimal(a.f1, 3)}</span>
                        <span className="ml-2 text-lg text-tinta-2">± {decimal(a.dp, 3)}</span>
                      </p>
                    </div>
                    <div className="relative h-5 bg-piso-3" aria-hidden="true">
                      <span
                        className={cn("barra absolute inset-y-0 left-0", melhor ? "bg-amarelo" : "bg-tinta-3")}
                        style={{ width: `${a.f1 * 100}%`, "--i": i } as CSSProperties}
                      />
                      {/* desvio-padrão: um traço de tinta em volta da ponta da barra */}
                      <span
                        className="surge absolute top-1/2 h-[3px] -translate-y-1/2 bg-tinta"
                        style={{ left: `${(a.f1 - a.dp) * 100}%`, width: `${a.dp * 200}%`, "--i": i } as CSSProperties}
                      />
                    </div>
                    <p className="text-[0.9375rem] leading-snug text-tinta-3 tabular-nums">
                      precisão {a.precisao}, revocação {a.revocacao}. No <Termo>CNRPark-EXT</Termo>, F1 de {a.f1Cnr}. No{" "}
                      <Termo>CARPK</Termo>, AP de {a.apCarpk}.
                    </p>
                  </li>
                );
              })}
            </ul>
          </figure>

          <figure className="grid content-start gap-3">
            <Divisoria
              nome="Divisória entre o modelo treinado só com o PKLot e o treinado com o PUCPR+"
              esquerda={foto("img/ufpr04_so_pklot.jpg", "Foto do UFPR04 analisada pelo modelo treinado só com o PKLot: as fileiras do fundo aparecem como livres.")}
              direita={foto("img/ufpr04_com_pucpr.jpg", "A mesma foto analisada pelo modelo treinado com PKLot e PUCPR+: as fileiras do fundo aparecem como ocupadas.")}
              rotuloEsquerda="Só PKLot"
              rotuloDireita="PKLot + PUCPR+"
              proporcao="930 / 523"
              inicial={50}
              varrer={vista}
            />
            <Legenda>
              A mesma foto do <Termo>UFPR04</Termo>, fora do treino. Só com o <Termo>PKLot</Termo>, a rede perde os carros das fileiras do
              fundo e dá as vagas como livres. Arraste a divisória.
            </Legenda>
            <p className="mt-2 border-t border-linha pt-4 text-lg leading-snug text-tinta-2">
              As 125 fotos do <Termo>PUCPR+</Termo> são 2,7% das imagens de treino. Elas mostram, na mesma vista oblíqua, todos os carros,
              inclusive os que estão fora das vagas. As do <Termo>CARPK</Termo> mostram os carros de cima, outro ponto de vista.
            </p>
          </figure>
        </div>
      </div>
    </Tela>
  );
}
