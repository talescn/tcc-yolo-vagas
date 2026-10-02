import { ArrowRightIcon, CaretDownIcon } from "@phosphor-icons/react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Arquitetura } from "@/componentes/Arquitetura";
import { CabecalhoSecao, Conteiner } from "@/componentes/Conteiner";
import { CurvaTreino } from "@/componentes/CurvaTreino";
import { GradeRede } from "@/componentes/GradeRede";
import { Termo } from "@/componentes/Termo";
import { WidgetIoU } from "@/componentes/WidgetIoU";
import { dados } from "@/dados";

// Mesmo pedaço da foto nublada nas três etapas: a fileira ocupada e a fileira livre ao lado.
const RECORTE = "380 200 440 330";
const nublado = dados.quadros.find((q) => q.clima === "Cloudy")!;

type EtapaRecorte = "carros" | "vagas" | "resultado";

function Recorte({ etapa, descricao }: { etapa: EtapaRecorte; descricao: string }) {
  return (
    <svg viewBox={RECORTE} role="img" aria-label={descricao} className="block aspect-[4/3] h-auto w-full bg-[#2a2f33]">
      <image href={nublado.src} x="0" y="0" width="1280" height="720" preserveAspectRatio="none" />
      <g style={{ filter: "drop-shadow(0 0 1.5px rgb(0 0 0 / 0.9))" }}>
        {etapa !== "carros" &&
          nublado.vagas.map((v, i) => {
            const [x1, y1, x2, y2] = v.b;
            const estilo =
              etapa === "vagas"
                ? { fill: "none", stroke: "var(--vaga)", strokeWidth: 2.5 }
                : v.ocupada
                  ? { fill: "rgb(255 77 61 / 0.45)", stroke: "var(--ocupada)", strokeWidth: 3 }
                  : { fill: "rgb(43 212 106 / 0.16)", stroke: "var(--livre)", strokeWidth: 3, strokeDasharray: "7 5" };
            return <rect key={i} x={x1} y={y1} width={x2 - x1} height={y2 - y1} vectorEffect="non-scaling-stroke" style={estilo} />;
          })}
        {etapa !== "resultado" &&
          nublado.dets.map((d, i) => (
            <rect
              key={i}
              x={d[0]}
              y={d[1]}
              width={d[2] - d[0]}
              height={d[3] - d[1]}
              vectorEffect="non-scaling-stroke"
              style={{ fill: "none", stroke: "var(--carro)", strokeWidth: 2.5, opacity: etapa === "vagas" ? 0.45 : 1 }}
            />
          ))}
      </g>
    </svg>
  );
}

const PASSOS: { etapa: EtapaRecorte; titulo: string; texto: string; descricao: string }[] = [
  {
    etapa: "carros",
    titulo: "Encontrar os carros",
    texto: "A rede olha a foto inteira de uma vez e desenha uma caixa em cada carro que encontra com confiança acima de 0,30.",
    descricao: "Trecho da foto com caixas ciano em volta de cada carro encontrado.",
  },
  {
    etapa: "vagas",
    titulo: "Cruzar com as vagas",
    texto: "Cada vaga é um polígono marcado uma única vez. O sistema mede o IoU entre a vaga e a caixa de carro que mais se sobrepõe a ela.",
    descricao: "O mesmo trecho com as vagas contornadas em amarelo por cima das caixas dos carros.",
  },
  {
    etapa: "resultado",
    titulo: "Decidir",
    texto: "IoU a partir de 0,30: ocupada. Abaixo disso: livre. É só geometria, então serve para qualquer câmera depois que as vagas são marcadas.",
    descricao: "O mesmo trecho com as vagas ocupadas em vermelho e as livres tracejadas em verde.",
  },
];

const FIGURAS = [
  { valor: "1.419.490", rotulo: "parâmetros" },
  { valor: "69 min", rotulo: "de treino, 60 épocas" },
  { valor: "34ª", rotulo: "época, a melhor na validação" },
  { valor: "416 px", rotulo: "de lado na entrada" },
];

const FICHA = [
  { termo: "Arquitetura", valor: "versão reduzida do YOLOv2 (Redmon; Farhadi, 2017), escrita em PyTorch" },
  { termo: "Camadas", valor: "13 convolucionais, com normalização em lote e Leaky ReLU, e 4 de max-pooling" },
  { termo: "Âncoras", valor: "22 × 26, 56 × 29 e 35 × 63 pixels, por k-means sobre as caixas de treino" },
  { termo: "Aumento de dados", valor: "zoom de 0,75 a 2,5 vezes, recortes, rotações de 90°, espelhamentos, cor e desfoque" },
  { termo: "Otimização", valor: "AdamW, taxa de aprendizado 0,001, weight decay 0,0005, lotes de 16 fotos" },
  { termo: "Hardware", valor: "uma GeForce GTX 1050 Ti de 4 GB, em precisão fp32" },
];

export function ComoFunciona() {
  return (
    <section id="como-funciona" aria-labelledby="como-titulo" className="py-20 lg:py-28">
      <Conteiner className="grid gap-16 lg:gap-24">
        <CabecalhoSecao id="como-titulo" titulo="Como o sistema decide">
          <p>
            Três passos a cada foto, sempre nesta ordem: encontrar os carros, cruzar com as vagas e decidir. São as mesmas etapas da
            demonstração no topo da página.
          </p>
        </CabecalhoSecao>

        <ol className="grid gap-10 md:grid-cols-3 md:gap-6">
          {PASSOS.map((p, i) => (
            <li key={p.etapa} className="relative grid content-start gap-5">
              <div className="overflow-hidden rounded-xl ring-1 ring-white/10 shadow-[0_24px_60px_rgb(0_0_0/0.35)]">
                <Recorte etapa={p.etapa} descricao={p.descricao} />
              </div>
              {i < PASSOS.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute top-[calc(37.5%-1.25rem)] -right-5 z-10 hidden size-10 place-items-center rounded-full bg-amarelo text-sobre-amarelo md:grid"
                >
                  <ArrowRightIcon weight="bold" className="size-5" />
                </span>
              )}
              <div className="grid gap-2">
                <h3 className="flex items-baseline gap-3 text-2xl font-black tracking-[-0.02em]">
                  <span className="text-amarelo tabular-nums" aria-hidden="true">
                    {i + 1}
                  </span>
                  {p.titulo}
                </h3>
                <p className="text-base leading-relaxed text-tinta-2">{p.texto}</p>
              </div>
            </li>
          ))}
        </ol>

        <GradeRede />

        <Arquitetura />

        <WidgetIoU />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <article
            aria-labelledby="curva-titulo"
            className="grid content-start gap-6 rounded-xl border border-white/10 bg-superficie p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] lg:p-8"
          >
            <div className="grid gap-2">
              <h3 id="curva-titulo" className="text-3xl leading-[1.05] font-black tracking-[-0.03em]">
                O treino, época por época
              </h3>
              <p className="text-base leading-relaxed text-tinta-2">
                A perda no treino cai sem parar. A da validação para de cair na época 34 e depois sobe: a partir dali, a rede começa a
                decorar o treino. Por isso o modelo usado é o da época 34 (Goodfellow; Bengio; Courville, 2016).
              </p>
            </div>
            <CurvaTreino />
          </article>

          <article
            aria-labelledby="treino-titulo"
            className="grid content-start gap-6 rounded-xl border border-white/10 bg-superficie p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] lg:p-8"
          >
            <div className="grid gap-2">
              <h3 id="treino-titulo" className="text-3xl leading-[1.05] font-black tracking-[-0.03em]">
                Treinada do zero
              </h3>
              <p className="text-base leading-relaxed text-tinta-2">
                A banca vetou pesos pré-treinados: a rede começou com valores aleatórios e aprendeu só com as fotos do{" "}
                <Termo>PKLot</Termo>.
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-6">
              {FIGURAS.map((f) => (
                <div key={f.rotulo} className="flex flex-col-reverse gap-1">
                  <dt className="text-sm leading-snug text-tinta-2">{f.rotulo}</dt>
                  <dd className="text-3xl font-black tracking-[-0.03em] text-amarelo">{f.valor}</dd>
                </div>
              ))}
            </dl>
            <Collapsible className="border-t border-white/10 pt-2">
              <CollapsibleTrigger className="group flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-md text-left text-[0.9375rem] font-bold transition-colors hover:text-amarelo">
                Ficha técnica completa
                <CaretDownIcon
                  weight="bold"
                  aria-hidden="true"
                  className="size-4 text-tinta-2 transition-transform duration-200 group-data-[state=open]:rotate-180"
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
                <dl className="grid gap-3 pt-2 pb-1 text-sm leading-relaxed">
                  {FICHA.map((f) => (
                    <div key={f.termo}>
                      <dt className="font-bold">{f.termo}</dt>
                      <dd className="text-tinta-2">{f.valor}</dd>
                    </div>
                  ))}
                </dl>
              </CollapsibleContent>
            </Collapsible>
          </article>
        </div>
      </Conteiner>
    </section>
  );
}
