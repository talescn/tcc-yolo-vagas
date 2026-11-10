import { Legenda, Lide, Tela, Titulo } from "@/apresentacao/Tela";
import { BlocosRede } from "@/componentes/BlocosRede";
import { CurvaTreino } from "@/componentes/CurvaTreino";
import { REDE } from "@/dados/resultados";

// Duas telas de apoio para a hora das perguntas. Ficam depois da conclusão e
// aparecem como A e B na navegação.

const TOPICOS = [
  {
    secao: "2.1",
    titulo: "Redes neurais convolucionais e detecção de objetos",
    texto:
      "Como camadas de convolução aprendem filtros direto dos pixels, das bordas às partes de objetos, e por que detectores de estágio único como o YOLO servem para imagens amplas e aéreas.",
    refs: "LeCun et al. (1998); Zeiler e Fergus (2014); Redmon et al. (2016); Liu et al. (2016); Redmon e Farhadi (2017)",
  },
  {
    secao: "2.2",
    titulo: "Generalização e aprendizado por transferência",
    texto:
      "Por que acertar no treino não basta, como redes profundas decoram dados e pegam atalhos, e onde entra o ajuste fino, tratado só como teoria, já que a rede foi treinada do zero.",
    refs: "Pan e Yang (2010); Yosinski et al. (2014); Zhang et al. (2017); He, Girshick e Dollár (2019); Geirhos et al. (2020)",
  },
  {
    secao: "2.3",
    titulo: "Processamento geométrico e mapeamento espacial",
    texto:
      "A matemática que transforma caixas em estado de vaga: área de polígonos pela fórmula do laço, interseção pelo recorte de Sutherland-Hodgman, IoU e razão de cobertura.",
    refs: "Jaccard (1912); Sutherland e Hodgman (1974); O’Rourke (1998); Everingham et al. (2010)",
  },
  {
    secao: "2.4",
    titulo: "Validação e métricas de desempenho",
    texto:
      "Separação entre treino, validação e teste por câmera; matriz de confusão, precisão, revocação, F1 e mAP no protocolo do PASCAL VOC, com o PKLot sob sol, nuvens e chuva.",
    refs: "Fawcett (2006); Sokolova e Lapalme (2009); Almeida et al. (2015); Padilla, Netto e Silva (2020)",
  },
];

const FICHA = [
  {
    termo: "Arquitetura",
    valor: `Versão reduzida do YOLOv2, escrita em PyTorch: ${REDE.convolucoes} camadas de convolução com normalização em lote e Leaky ReLU, e 4 de max-pooling.`,
  },
  { termo: "Tamanho", valor: `${REDE.parametros} parâmetros e ${REDE.operacoes} de operações de ponto flutuante por imagem.` },
  { termo: "Âncoras", valor: "3 por célula, calculadas por k-means sobre as caixas de treino e gravadas junto com os pesos." },
  {
    termo: "Treino",
    valor: `AdamW, taxa de aprendizado de 0,001 e decaimento de pesos de 0,0005, por 60 épocas de 4.000 imagens em lotes de 16. Cerca de ${REDE.minutosPorTreino} minutos na GTX 1050 Ti.`,
  },
  { termo: "Aumento de dados", valor: "Zoom de 0,75 a 2,5 vezes, translação, espelhamentos, rotações de 90°, cor, tons de cinza e desfoque." },
  { termo: "Limiares", valor: "Fixados antes de qualquer teste: confiança de 0,30, NMS com IoU de 0,45 e IoU de 0,30 entre a vaga e o carro." },
];

export function BaseTeorica() {
  return (
    <Tela id="base-teorica">
      <div className="grid gap-9">
        <div className="grid gap-5 palco:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] palco:items-end palco:gap-12">
          <Titulo de="base-teorica">Base teórica</Titulo>
          <Lide>Os quatro tópicos definidos com o orientador, na ordem das seções do artigo.</Lide>
        </div>
        <ol className="grid gap-x-8 gap-y-8 sm:grid-cols-2 palco:grid-cols-4">
          {TOPICOS.map((t) => (
            <li key={t.secao} className="baia grid content-start gap-3">
              <p className="font-estencil text-[3.5rem] leading-none font-extrabold text-amarelo" aria-label={`Seção ${t.secao}`}>
                {t.secao}
              </p>
              <h3 className="text-xl leading-tight font-bold">{t.titulo}</h3>
              <p className="text-base leading-snug text-tinta-2">{t.texto}</p>
              <p className="border-t border-linha pt-3 text-[0.9375rem] leading-snug text-tinta-3">{t.refs}</p>
            </li>
          ))}
        </ol>
      </div>
    </Tela>
  );
}

export function RedeETreino() {
  return (
    <Tela id="rede-e-treino">
      <div className="grid gap-6">
        <Titulo de="rede-e-treino">A rede e o treino</Titulo>
        <div className="grid gap-10 palco:grid-cols-[minmax(0,46rem)_minmax(0,1fr)] palco:gap-12">
          <div className="grid content-start gap-5">
            <BlocosRede className="block h-auto w-full" />
            <figure className="grid max-w-[38.5rem] gap-2">
              <h3 className="font-display text-[1.75rem] leading-none font-extrabold uppercase">O treino, época por época</h3>
              <CurvaTreino />
            </figure>
          </div>
          <div className="grid content-start gap-5">
            <dl className="grid gap-2.5">
              {FICHA.map((f) => (
                <div key={f.termo}>
                  <dt className="text-lg leading-tight font-bold">{f.termo}</dt>
                  <dd className="text-[0.9375rem] leading-snug text-tinta-2">{f.valor}</dd>
                </div>
              ))}
            </dl>
            <Legenda className="border-t border-linha pt-3">
              A curva é do treino do modelo que roda nesta página (só PKLot, cenário de câmera nova). A perda de validação para de cair na
              época 34: os pesos usados são os dessa época, escolhidos em dias separados das câmeras de treino.
            </Legenda>
          </div>
        </div>
      </div>
    </Tela>
  );
}
