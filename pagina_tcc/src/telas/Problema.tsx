import { useMemo, type CSSProperties } from "react";

import { Legenda, Tela, Titulo } from "@/apresentacao/Tela";
import { Termo } from "@/componentes/Termo";
import { dados } from "@/dados";
import { dataHora } from "@/lib/formato";

export function Problema() {
  const { problema } = dados;

  // Quando a tela aparece, as 100 vagas acendem da esquerda para a direita.
  const ordem = useMemo(() => {
    const centros = problema.vagas.map((b) => (b[0] + b[2]) / 2);
    const min = Math.min(...centros);
    const max = Math.max(...centros);
    return centros.map((c) => (c - min) / (max - min || 1));
  }, [problema]);

  return (
    <Tela id="problema">
      <div className="grid gap-10 palco:grid-cols-[minmax(0,28.5rem)_minmax(0,1fr)] palco:items-center palco:gap-12">
        <div className="grid gap-5">
          <Titulo de="problema">Um sensor por vaga custa caro</Titulo>
          <p className="text-xl leading-normal text-tinta-2">
            O controle tradicional instala um sensor em cada vaga: laço indutivo, ultrassom ou sensor magnético. Cada vaga a mais é mais
            um aparelho para comprar, instalar e manter (Almeida et al., 2015).
          </p>
          <p className="text-xl leading-normal text-tinta-2">
            Uma câmera no alto cobre dezenas de vagas de uma vez. O difícil passa a ser ler a imagem com sol, chuva, sombras e árvores no
            caminho.
          </p>
          <div className="baia grid gap-2">
            <h3 className="font-display text-[1.75rem] leading-none font-extrabold uppercase">Objetivo</h3>
            <p className="text-lg leading-snug">
              Uma arquitetura que detecta padrões em imagens aéreas, validada em precisão e tempo de inferência, com a ocupação de vagas
              como estudo de caso.
            </p>
            <p className="text-lg leading-snug font-bold text-amarelo">Regra do trabalho: nenhum peso pré-treinado. A rede aprende do zero.</p>
          </div>
        </div>

        <figure className="grid gap-4">
          <div className="grid gap-5 sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:items-stretch">
            <div className="grid content-between gap-4">
              <div className="grid w-fit grid-cols-10 gap-[0.3125rem]" aria-hidden="true">
                {Array.from({ length: 100 }, (_, i) => (
                  <span key={i} className="sensor size-[0.6875rem] bg-amarelo" style={{ "--i": i } as CSSProperties} />
                ))}
              </div>
              <p>
                <span className="numero block text-7xl">100</span>
                <span className="mt-1 block text-lg leading-tight font-semibold text-tinta-2">sensores, um em cada vaga</span>
              </p>
            </div>
            <div className="relative aspect-video overflow-hidden bg-piso-3">
              <img
                src={problema.src}
                width={1280}
                height={720}
                loading="lazy"
                decoding="async"
                alt="Estacionamento da PUCPR visto do alto, com as 100 vagas anotadas no PKLot contornadas em amarelo."
                className="absolute inset-0 size-full object-cover"
              />
              <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
                <g style={{ filter: "drop-shadow(0 0 1px rgb(0 0 0 / 0.8))" }}>
                  {problema.vagas.map((b, i) => (
                    <rect
                      key={i}
                      className="vaga-pucpr"
                      x={b[0]}
                      y={b[1]}
                      width={b[2] - b[0]}
                      height={b[3] - b[1]}
                      style={{ "--ordem": ordem[i] } as CSSProperties}
                    />
                  ))}
                </g>
              </svg>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgb(26_27_27/0.92)_0%,rgb(26_27_27/0)_42%)]"
              />
              <p className="absolute bottom-4 left-5">
                <span className="numero block text-7xl">1</span>
                <span className="mt-1 block text-lg leading-tight font-semibold">câmera, as mesmas 100 vagas</span>
              </p>
            </div>
          </div>
          <Legenda>
            Câmera da <Termo>PUCPR</Termo> no <Termo>PKLot</Termo>, {dataHora(problema.quando)}. Em amarelo, as 100 vagas anotadas no
            conjunto de dados.
          </Legenda>
        </figure>
      </div>
    </Tela>
  );
}
