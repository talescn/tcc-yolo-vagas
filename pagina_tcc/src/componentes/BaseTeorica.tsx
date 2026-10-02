import { BrainIcon, ChartLineUpIcon, CpuIcon, PolygonIcon, ShuffleIcon, type Icon } from "@phosphor-icons/react";

import { CabecalhoSecao, Conteiner } from "@/componentes/Conteiner";
import { cn } from "@/lib/utils";

const PILARES: { secao: string; titulo: string; texto: string; refs: string; Icone: Icon }[] = [
  {
    secao: "2.1",
    titulo: "Redes neurais convolucionais e detecção de objetos",
    texto:
      "Como camadas de convolução aprendem filtros direto dos pixels, das bordas às partes de objetos, e por que detectores de estágio único como o YOLO servem para imagens amplas e aéreas.",
    refs: "LeCun et al. (1998); Zeiler e Fergus (2014); Redmon et al. (2016); Liu et al. (2016); Redmon e Farhadi (2017)",
    Icone: BrainIcon,
  },
  {
    secao: "2.2",
    titulo: "Generalização e aprendizado por transferência",
    texto:
      "Por que acertar no treino não basta, como redes profundas decoram dados e pegam atalhos, e onde entra o ajuste fino, tratado como teoria, já que a implementação treina do zero.",
    refs: "Pan e Yang (2010); Yosinski et al. (2014); Zhang et al. (2017); He, Girshick e Dollár (2019); Geirhos et al. (2020)",
    Icone: ShuffleIcon,
  },
  {
    secao: "2.3",
    titulo: "Processamento geométrico e mapeamento espacial",
    texto:
      "A matemática que transforma caixas em estado de vaga: área de polígonos pela fórmula do laço, interseção pelo recorte de Sutherland-Hodgman, IoU e razão de cobertura.",
    refs: "Jaccard (1912); Sutherland e Hodgman (1974); O’Rourke (1998); Everingham et al. (2010)",
    Icone: PolygonIcon,
  },
  {
    secao: "2.4",
    titulo: "Metodologia de validação e métricas de desempenho",
    texto:
      "Separação entre treino, validação e teste por câmera; matriz de confusão, precisão, revocação, F1 e mAP no protocolo do PASCAL VOC, com o PKLot sob sol, nuvens e chuva.",
    refs: "Fawcett (2006); Sokolova e Lapalme (2009); Almeida et al. (2015); Padilla, Netto e Silva (2020)",
    Icone: ChartLineUpIcon,
  },
  {
    secao: "2.5",
    titulo: "Tecnologias complementares",
    texto: "PyTorch para construir e treinar a rede, CUDA para rodá-la na placa de vídeo, o otimizador AdamW e o OpenCV para vídeo e geometria.",
    refs: "Kingma e Ba (2015); Loshchilov e Hutter (2019); Paszke et al. (2019)",
    Icone: CpuIcon,
  },
];

export function BaseTeorica() {
  return (
    <section id="base-teorica" aria-labelledby="base-titulo" className="bg-asfalto-2 py-20 lg:py-28">
      <Conteiner className="grid gap-14 lg:gap-16">
        <CabecalhoSecao id="base-titulo" titulo="Base teórica">
          <p>
            A fundamentação vai da tecnologia mais geral à mais específica: quatro pilares definidos com o orientador, mais as ferramentas
            usadas. Os números são as seções do texto.
          </p>
        </CabecalhoSecao>

        {/* 5 itens: três na primeira linha, dois mais largos na segunda */}
        <ol className="grid gap-5 md:grid-cols-2 lg:grid-cols-6">
          {PILARES.map((p, i) => (
            <li
              key={p.secao}
              className={cn(
                "group grid content-start gap-4 rounded-xl border border-white/10 bg-superficie p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] transition-[border-color,translate] duration-300 hover:-translate-y-1 hover:border-amarelo/50 lg:p-8",
                i < 3 ? "lg:col-span-2" : "lg:col-span-3",
              )}
            >
              <div className="flex items-center justify-between gap-4">
                <span className="grid size-12 place-items-center rounded-lg bg-amarelo/12 text-amarelo">
                  <p.Icone size={26} weight="duotone" aria-hidden="true" />
                </span>
                <span className="text-sm font-bold text-tinta-3 tabular-nums">Seção {p.secao}</span>
              </div>
              <h3 className="text-xl leading-snug font-black tracking-[-0.015em]">{p.titulo}</h3>
              <p className="text-[0.9375rem] leading-relaxed text-tinta-2">{p.texto}</p>
              <p className="border-t border-white/10 pt-4 text-sm leading-relaxed text-tinta-3">{p.refs}</p>
            </li>
          ))}
        </ol>
      </Conteiner>
    </section>
  );
}
