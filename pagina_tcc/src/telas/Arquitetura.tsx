import { ArrowDownIcon } from "@phosphor-icons/react";

import { Lide, Tela, Titulo } from "@/apresentacao/Tela";
import { cn } from "@/lib/utils";

// A arquitetura em camadas da Figura 7 do artigo (tcc_yolo/logs/figura_arquitetura.py).
// Cada caixa é um módulo, classe ou função do código; a camada de cima usa a de baixo.
const CAMADAS = [
  {
    nome: "Interface de execução",
    secao: "Seção 3.4",
    modulos: [
      { nome: "Página web", detalhe: "React e TypeScript; rede em WebGPU ou no processador" },
      { nome: "live_demo.py", detalhe: "câmera ou vídeo ao vivo, com OpenCV" },
      { nome: "spot_calibrator.py", detalhe: "demarcação dos polígonos das vagas" },
    ],
    arquivo: { nome: "Vagas calibradas", detalhe: "JSON gravado pelo spot_calibrator.py" },
  },
  {
    nome: "Inferência e mapeamento",
    secao: "Seção 3.3",
    modulos: [
      { nome: "decode_predictions", detalhe: "anchors.py: caixas com confiança de pelo menos 0,30" },
      { nome: "nms", detalhe: "anchors.py: supressão de não máximos com IoU de 0,45" },
      { nome: "Regra de ocupação", detalhe: "IoU a partir de 0,30 (eval.py) ou cobertura a partir de 0,20" },
    ],
    arquivo: { nome: "Pesos da página", detalhe: "exportar_rede.py converte o checkpoint" },
  },
  {
    nome: "Modelo e treinamento",
    secao: "Seção 3.2",
    modulos: [
      { nome: "YoloLite", detalhe: "model.py: 13 conv., grade 26 × 26", rede: true },
      { nome: "YoloLoss", detalhe: "losses.py: perda com máscara", rede: true },
      { nome: "train.py", detalhe: "AdamW e âncoras por k-means" },
      { nome: "eval.py", detalhe: "AP, F1 e testes de diagnóstico" },
    ],
    arquivo: { nome: "Checkpoint .pt", detalhe: "pesos, âncoras e stride, gravados pelo train.py" },
  },
  {
    nome: "Dados",
    secao: "Seção 3.1",
    modulos: [
      { nome: "data_prep.py", detalhe: "PKLot pelo FiftyOne: vagas e clima" },
      { nome: "external_data.py", detalhe: "PUCPR+, CARPK e CNRPark-EXT" },
      { nome: "PKLotYoloDataset", detalhe: "dataset.py: aumento de dados e máscara" },
    ],
    arquivo: { nome: "Índice e divisões", detalhe: "data/*.json, gravados pelo data_prep.py" },
  },
] as const;

export function Arquitetura() {
  return (
    <Tela id="arquitetura">
      <div className="grid gap-6">
        <div className="grid gap-5 palco:grid-cols-[minmax(0,1fr)_minmax(0,32rem)] palco:items-end palco:gap-12">
          <Titulo de="arquitetura">Quatro camadas, do dado à tela</Titulo>
          <Lide>
            Escrito em Python com PyTorch e treinado do zero numa GeForce GTX 1050 Ti de 4 GB. Cada camada usa a de baixo, e elas trocam
            dados por arquivos.
          </Lide>
        </div>

        <div className="grid gap-x-6 palco:grid-cols-[minmax(0,1fr)_15.5rem]">
          <p className="hidden text-[0.9375rem] font-semibold text-tinta-3 palco:col-start-2 palco:block palco:pb-2">
            Arquivos que ligam as camadas
          </p>
          {CAMADAS.map((c, i) => (
            <div key={c.nome} className="contents">
              <section
                aria-label={`${c.nome}, ${c.secao}`}
                className="grid gap-3 py-1 palco:col-start-1 palco:grid-cols-[11.5rem_minmax(0,1fr)] palco:items-stretch palco:gap-5"
              >
                <div className="grid content-center gap-1">
                  <h3 className="font-display text-[1.75rem] leading-[0.95] font-extrabold uppercase">{c.nome}</h3>
                  <p className="text-[0.9375rem] text-tinta-3">{c.secao}</p>
                </div>
                <ul className="grid gap-3 sm:grid-flow-col sm:auto-cols-fr">
                  {c.modulos.map((m) => (
                    <li
                      key={m.nome}
                      className={cn(
                        "grid content-start gap-1 border-2 px-3.5 py-2.5",
                        "rede" in m && m.rede ? "border-carro" : "border-tinta/70",
                      )}
                    >
                      <p className={cn("text-lg leading-tight font-bold", "rede" in m && m.rede && "text-carro")} translate="no">
                        {m.nome}
                      </p>
                      <p className="text-[0.9375rem] leading-snug text-tinta-2">{m.detalhe}</p>
                    </li>
                  ))}
                </ul>
              </section>
              <div className="grid content-center gap-1 border-2 border-dashed border-linha-forte px-4 py-2 palco:col-start-2 palco:row-span-1">
                <p className="text-lg leading-tight font-bold">{c.arquivo.nome}</p>
                <p className="text-[0.9375rem] leading-snug text-tinta-2">{c.arquivo.detalhe}</p>
              </div>
              {i < CAMADAS.length - 1 && (
                <p className="flex items-center gap-2 py-1 text-[0.9375rem] font-semibold text-tinta-3 palco:col-span-2 palco:pl-[12.75rem]">
                  <ArrowDownIcon weight="bold" className="size-4" aria-hidden="true" />
                  usa
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </Tela>
  );
}
