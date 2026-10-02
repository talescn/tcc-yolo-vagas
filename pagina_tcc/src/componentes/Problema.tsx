import { useMemo, useRef, type CSSProperties } from "react";
import { useInView } from "motion/react";
import { SecurityCameraIcon } from "@phosphor-icons/react";

import { CabecalhoSecao, Conteiner } from "@/componentes/Conteiner";
import { Termo } from "@/componentes/Termo";
import { dados } from "@/dados";
import { dataHora } from "@/lib/formato";

/** Cem sensores, um por vaga, que se apagam um a um quando o quadro entra na tela. */
function SensoresOuCamera() {
  const ref = useRef<HTMLDivElement>(null);
  const visivel = useInView(ref, { once: true, amount: 0.6 });
  return (
    <div
      ref={ref}
      data-visivel={visivel}
      className="grid items-center gap-8 rounded-xl border border-white/10 bg-superficie p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] sm:grid-cols-[auto_auto_auto] sm:p-8"
    >
      <figure className="grid justify-items-start gap-4">
        <div className="grid grid-cols-10 gap-1.5" aria-hidden="true">
          {Array.from({ length: 100 }, (_, i) => (
            <span
              key={i}
              className="sensor size-3 rounded-[3px] border border-amarelo/70 sm:size-3.5"
              style={{ "--i": i } as CSSProperties}
            />
          ))}
        </div>
        <figcaption>
          <strong className="block text-3xl font-black tracking-[-0.03em]">100 sensores</strong>
          <span className="text-sm text-tinta-2">um instalado em cada vaga</span>
        </figcaption>
      </figure>
      <p className="text-lg font-bold text-tinta-3" aria-hidden="true">
        ou
      </p>
      <figure className="grid justify-items-start gap-4 sm:justify-items-center sm:text-center">
        <div className="grid size-28 place-items-center rounded-full bg-amarelo text-sobre-amarelo shadow-[0_0_60px_rgb(247_194_27/0.35)]">
          <SecurityCameraIcon size={52} weight="fill" aria-hidden="true" />
        </div>
        <figcaption>
          <strong className="block text-3xl font-black tracking-[-0.03em]">1 câmera</strong>
          <span className="text-sm text-tinta-2">no alto de um prédio</span>
        </figcaption>
      </figure>
    </div>
  );
}

export function Problema() {
  const { problema } = dados;
  const fotoRef = useRef<HTMLDivElement>(null);
  const visivel = useInView(fotoRef, { once: true, amount: 0.5 });

  // Quando a foto entra na tela, as 100 vagas acendem da esquerda para a direita.
  const ordem = useMemo(() => {
    const centros = problema.vagas.map((b) => (b[0] + b[2]) / 2);
    const min = Math.min(...centros);
    const max = Math.max(...centros);
    return centros.map((c) => (c - min) / (max - min || 1));
  }, [problema]);

  return (
    <section id="problema" aria-labelledby="problema-titulo" className="pt-20 lg:pt-28">
      <Conteiner className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-16">
        <CabecalhoSecao id="problema-titulo" titulo="Um sensor por vaga custa caro">
          <p>
            O controle tradicional instala um sensor em cada vaga: laço indutivo no asfalto, ultrassom ou sensor magnético. Cada vaga a
            mais é mais um aparelho para comprar, instalar e manter (Almeida et al., 2015), e sem essa informação os motoristas rodam
            procurando lugar (Shoup, 2006).
          </p>
          <p>
            Uma câmera no alto troca tudo isso por uma imagem. O difícil passa a ser ler essa imagem com sol, chuva, sombras e árvores no
            caminho (Valera; Velastin, 2005).
          </p>
        </CabecalhoSecao>
        <SensoresOuCamera />
      </Conteiner>

      <figure className="mt-16 lg:mt-24">
        <div
          ref={fotoRef}
          data-visivel={visivel}
          className="relative aspect-[4/3] w-full overflow-hidden bg-[#2a2f33] sm:aspect-[16/9] lg:aspect-[21/9]"
        >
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
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,var(--asfalto)_0%,rgb(19_23_26/0)_18%),linear-gradient(0deg,var(--asfalto)_0%,rgb(19_23_26/0.75)_22%,rgb(19_23_26/0)_52%)]"
          />
          <Conteiner className="absolute inset-x-0 bottom-0 pb-6 lg:pb-12">
            <p className="text-4xl leading-[0.95] font-black tracking-[-0.04em] sm:text-6xl lg:text-8xl">Uma câmera, 100 vagas</p>
          </Conteiner>
        </div>
        <Conteiner>
          <figcaption className="mt-4 text-sm text-tinta-2">
            Câmera da <Termo>PUCPR</Termo> no <Termo>PKLot</Termo>, {dataHora(problema.quando)}. Em amarelo, as 100 vagas anotadas no
            conjunto de dados.
          </figcaption>
        </Conteiner>
      </figure>
    </section>
  );
}
