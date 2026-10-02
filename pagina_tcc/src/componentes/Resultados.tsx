import { CaretDownIcon, CloudIcon, CloudRainIcon, SunIcon } from "@phosphor-icons/react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CabecalhoSecao, Conteiner } from "@/componentes/Conteiner";
import { Termo } from "@/componentes/Termo";
import { dados, type Quadro } from "@/dados";
import { dataHora, porcento } from "@/lib/formato";

// Números de tcc_yolo/outputs/resultados_v2.md (checkpoints *_best.pt, limiares 0,30).
const EXPERIMENTOS = [
  {
    nome: "Versão 1",
    rota: "PUCPR e UFPR04 → UFPR05",
    vagas: "166.080",
    acuracia: 0.4156,
    palpite: 0.4134,
    precisao: 0.9973,
    revocacao: 0.0038,
    f1: "0,0075",
    map: "1,1%",
  },
  {
    nome: "Versão 2",
    rota: "PUCPR e UFPR04 → UFPR05",
    vagas: "166.080",
    acuracia: 0.9732,
    palpite: 0.4134,
    precisao: 0.9924,
    revocacao: 0.9618,
    f1: "0,977",
    map: "59,6%",
  },
  {
    nome: "Versão 2, estacionamento novo",
    rota: "PUCPR → UFPR04 e UFPR05",
    vagas: "264.556",
    acuracia: 0.7072,
    palpite: 0.4575,
    precisao: 0.9082,
    revocacao: 0.5121,
    f1: "0,655",
    map: "23,9%",
  },
];

const CLIMAS = [
  { clima: "Sunny", nome: "Sol", Icone: SunIcon },
  { clima: "Cloudy", nome: "Nublado", Icone: CloudIcon },
  { clima: "Rainy", nome: "Chuva", Icone: CloudRainIcon },
] as const;

function FotoClassificada({ quadro, descricao }: { quadro: Quadro; descricao: string }) {
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl bg-[#2a2f33] ring-1 ring-white/10">
      <img
        src={quadro.src}
        width={1280}
        height={720}
        loading="lazy"
        decoding="async"
        alt={descricao}
        className="absolute inset-0 size-full object-cover"
      />
      <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
        <g style={{ filter: "drop-shadow(0 0 1.5px rgb(0 0 0 / 0.9))" }}>
          {quadro.vagas.map((v, i) => {
            const [x1, y1, x2, y2] = v.b;
            const certo = v.ocupada === v.rotulo;
            return (
              <g key={i}>
                <rect
                  x={x1}
                  y={y1}
                  width={x2 - x1}
                  height={y2 - y1}
                  vectorEffect="non-scaling-stroke"
                  style={
                    v.ocupada
                      ? { fill: "rgb(255 77 61 / 0.42)", stroke: "var(--ocupada)", strokeWidth: 2 }
                      : { fill: "rgb(43 212 106 / 0.14)", stroke: "var(--livre)", strokeWidth: 2, strokeDasharray: "6 4" }
                  }
                />
                {!certo && (
                  <g transform={`translate(${x2 - 8} ${y1 + 8})`}>
                    <circle r="15" style={{ fill: "#fff", stroke: "rgb(0 0 0 / 0.55)", strokeWidth: 1.5 }} />
                    <path d="M-6 -6 6 6 M6 -6 -6 6" style={{ fill: "none", stroke: "#15191c", strokeWidth: 3, strokeLinecap: "round" }} />
                  </g>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

function Triptico() {
  return (
    <figure className="grid gap-5">
      <ul className="grid gap-8 md:grid-cols-3 md:gap-5">
        {CLIMAS.map(({ clima, nome, Icone }) => {
          const q = dados.quadros.find((x) => x.clima === clima)!;
          const certas = q.vagas.filter((v) => v.ocupada === v.rotulo).length;
          return (
            <li key={clima} className="grid content-start gap-4">
              <FotoClassificada
                quadro={q}
                descricao={`Foto do UFPR05 em dia de ${nome.toLowerCase()}, com as vagas classificadas pelo modelo: ${certas} de ${q.vagas.length} certas.`}
              />
              <div className="flex items-end justify-between gap-4">
                <p className="grid gap-0.5">
                  <span className="inline-flex items-center gap-2 text-lg font-black">
                    <Icone weight="fill" className="size-5 text-amarelo" aria-hidden="true" />
                    {nome}
                  </span>
                  <span className="text-sm text-tinta-2 tabular-nums">{dataHora(q.quando)}</span>
                </p>
                <p className="text-right">
                  <span className="text-4xl leading-none font-black tracking-[-0.04em] tabular-nums">
                    {certas}
                    <span className="text-2xl text-tinta-3">/{q.vagas.length}</span>
                  </span>
                  <span className="block text-xs text-tinta-2">vagas certas</span>
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <figcaption className="text-sm leading-relaxed text-tinta-2">
        Três fotos de teste da câmera <Termo>UFPR05</Termo>, uma por clima, escolhidas por regra fixa sem olhar o resultado. O × marca
        onde o sistema discorda do rótulo do <Termo>PKLot</Termo>: com o sol baixo das 7h55, as caixas saem deslocadas das vagas e o erro
        aumenta.
      </figcaption>
    </figure>
  );
}

const MARCAS = [0, 0.25, 0.5, 0.75, 1];

function GraficoAcuracia() {
  return (
    <figure aria-labelledby="grafico-titulo" className="grid gap-7">
      <h3 id="grafico-titulo" className="text-3xl leading-[1.05] font-black tracking-[-0.03em]">
        Vagas classificadas corretamente
      </h3>
      <div className="grid gap-6">
        {EXPERIMENTOS.map((e) => (
          <div key={e.nome} className="grid gap-2 md:grid-cols-[16rem_minmax(0,1fr)_6rem] md:items-center md:gap-6">
            <div>
              <p className="text-base font-bold">{e.nome}</p>
              <p className="text-sm text-tinta-2">
                <Termo>{e.rota}</Termo>
              </p>
            </div>
            <div className="relative h-11" aria-hidden="true">
              {MARCAS.map((m) => (
                <span key={m} className="absolute inset-y-0 w-px bg-linha" style={{ left: `${m * 100}%` }} />
              ))}
              <span
                className="absolute top-1/2 left-0 h-6 -translate-y-1/2 rounded-r-[4px] bg-[linear-gradient(90deg,rgb(247_194_27/0.55),var(--amarelo))]"
                style={{ width: `${e.acuracia * 100}%` }}
              />
              <span
                className="absolute inset-y-0 w-[3px] -translate-x-1/2 rounded-full bg-tinta shadow-[0_0_0_2px_var(--superficie)]"
                style={{ left: `${e.palpite * 100}%` }}
              />
            </div>
            <p className="text-3xl font-black tracking-[-0.03em] tabular-nums md:text-right">
              {porcento(e.acuracia)}
              <span className="sr-only">; palpite cego: {porcento(e.palpite)}</span>
            </p>
          </div>
        ))}
        <div className="hidden text-xs text-tinta-3 tabular-nums md:grid md:grid-cols-[16rem_minmax(0,1fr)_6rem] md:gap-6" aria-hidden="true">
          <span />
          <div className="relative h-4">
            {MARCAS.map((m) => (
              <span key={m} className="absolute" style={{ left: `${m * 100}%`, translate: m === 0 ? "0" : m === 1 ? "-100%" : "-50%" }}>
                {m * 100}%
              </span>
            ))}
          </div>
          <span />
        </div>
      </div>
      <figcaption className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-tinta-2">
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-6 rounded-r-[3px] bg-amarelo" aria-hidden="true" />
          Acurácia do sistema
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-4 w-[3px] rounded-full bg-tinta" aria-hidden="true" />
          Palpite cego: prevê cada vaga sem olhar a foto
        </span>
      </figcaption>
    </figure>
  );
}

export function Resultados() {
  return (
    <section id="resultados" aria-labelledby="resultados-titulo" className="py-20 lg:py-28">
      <Conteiner className="grid gap-16 lg:gap-20">
        <CabecalhoSecao id="resultados-titulo" titulo="Resultados">
          <p>
            Todos os números vêm de câmeras que ficaram fora do treino, com limiares fixados antes de olhar o teste: confiança 0,30 para
            aceitar um carro e IoU 0,30 para marcar a vaga.
          </p>
        </CabecalhoSecao>

        <Triptico />

        <div className="rounded-xl border border-white/10 bg-superficie p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] lg:p-10">
          <GraficoAcuracia />
        </div>

        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <div className="grid content-start gap-5 text-lg leading-relaxed">
            <p>
              Na versão 2, quando o sistema diz que uma vaga está ocupada, acerta em{" "}
              <strong className="font-black text-amarelo">99,2%</strong> dos casos (precisão) e encontra{" "}
              <strong className="font-black text-amarelo">96,2%</strong> das vagas que estavam de fato ocupadas (revocação). A versão 1, no
              mesmo teste, não passava do palpite cego.
            </p>
            <p className="text-tinta-2">
              <Termo>UFPR04</Termo> e <Termo>UFPR05</Termo> são o mesmo estacionamento, fotografado do 4º e do 5º andar. Num estacionamento
              totalmente novo, a acurácia cai para 70,7%, ainda acima dos 45,8% do palpite. O que sobra é diferença de cenário: carros
              vistos de lado na câmera mais inclinada e alarmes falsos em árvores.
            </p>
          </div>
          <div className="grid content-start gap-5">
            <h3 className="text-3xl leading-[1.05] font-black tracking-[-0.03em]">Limitações e próximos passos</h3>
            <ul className="grid gap-5 text-base leading-relaxed text-tinta-2">
              <li className="border-l-2 border-amarelo pl-4">
                <strong className="font-bold text-tinta">Rótulo aproximado.</strong> O <Termo>PKLot</Termo> anota vagas, então a caixa de
                “carro” do treino é a caixa da vaga ocupada. Por isso o mAP da detecção fica abaixo da acurácia das vagas.
              </li>
              <li className="border-l-2 border-amarelo pl-4">
                <strong className="font-bold text-tinta">Caixas de carros de verdade.</strong> O próximo passo é treinar com os conjuntos{" "}
                <Termo>CARPK</Termo> e <Termo>PUCPR+</Termo>, ainda não obtidos, que trazem exemplos negativos na foto inteira.
              </li>
              <li className="border-l-2 border-amarelo pl-4">
                <strong className="font-bold text-tinta">Limiar por câmera.</strong> No estacionamento novo, confiança 0,10 levaria o F1
                de 0,655 a 0,811. Escolher o limiar olhando o teste seria viés; o certo é calibrá-lo com fotos rotuladas da própria câmera.
              </li>
            </ul>
          </div>
        </div>

        <Collapsible className="border-t border-white/10 pt-2">
          <CollapsibleTrigger className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-md text-lg font-bold transition-colors hover:text-amarelo">
            Ver tabela completa
            <CaretDownIcon
              weight="bold"
              aria-hidden="true"
              className="size-4 text-tinta-2 transition-transform duration-200 group-data-[state=open]:rotate-180"
            />
          </CollapsibleTrigger>
          <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
            <div className="pt-4">
              <Table className="min-w-[46rem]">
                <TableCaption>
                  Vagas avaliadas em imagens de teste. Precisão: das vagas marcadas como ocupadas, quantas estavam. Revocação: das vagas
                  ocupadas, quantas o sistema achou.
                </TableCaption>
                <TableHeader>
                  <TableRow className="border-white/10">
                    <TableHead>Experimento</TableHead>
                    <TableHead>Treino → teste</TableHead>
                    <TableHead className="text-right">Vagas</TableHead>
                    <TableHead className="text-right">Acurácia</TableHead>
                    <TableHead className="text-right">Precisão</TableHead>
                    <TableHead className="text-right">Revocação</TableHead>
                    <TableHead className="text-right">F1</TableHead>
                    <TableHead className="text-right">mAP@0,5</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {EXPERIMENTOS.map((e) => (
                    <TableRow key={e.nome} className="border-white/10">
                      <TableCell className="font-bold">{e.nome}</TableCell>
                      <TableCell>
                        <Termo>{e.rota}</Termo>
                      </TableCell>
                      <TableCell className="text-right">{e.vagas}</TableCell>
                      <TableCell className="text-right">{porcento(e.acuracia)}</TableCell>
                      <TableCell className="text-right">{porcento(e.precisao)}</TableCell>
                      <TableCell className="text-right">{porcento(e.revocacao)}</TableCell>
                      <TableCell className="text-right">{e.f1}</TableCell>
                      <TableCell className="text-right">{e.map}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </Conteiner>
    </section>
  );
}
