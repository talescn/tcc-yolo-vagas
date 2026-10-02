import bruto from "./dados.json";

// Saída real do modelo, exportada dos checkpoints do projeto:
// - quadros: versão 2 (yolo_lite_v2_by_lot_aug2_best.pt) em 3 fotos de teste do
//   UFPR05, uma por clima, escolhidas por regra fixa (mediana na ordem dos caminhos de arquivo
//   entre as fotos com 35% a 65% de ocupação), sem olhar o resultado.
// - comparacao: versão 1 (yolo_lite_by_weather_final.pt) e versão 2 na mesma
//   foto da PUCPR.
// - problema: vagas anotadas no PKLot de uma foto da PUCPR (sem modelo).
// Limiares da avaliação: confiança 0,30, NMS 0,45, IoU espacial 0,30.

export type Caixa = [number, number, number, number];

export interface Vaga {
  /** caixa da vaga em pixels da foto original (1280 x 720) */
  b: Caixa;
  /** rótulo do PKLot: 1 = ocupada */
  rotulo: 0 | 1;
  /** decisão do sistema: 1 = ocupada (IoU >= 0,30) */
  ocupada: 0 | 1;
  /** maior IoU entre a vaga e as caixas de carro */
  iou: number;
  /** índice da caixa de carro com esse IoU, ou -1 */
  det: number;
}

export type Clima = "Sunny" | "Cloudy" | "Rainy";

export interface Quadro {
  clima: Clima;
  src: string;
  quando: string;
  /** caixas de carro que não encostam em nenhuma vaga */
  fora: number;
  dets: Caixa[];
  vagas: Vaga[];
}

export interface Comparacao {
  src: string;
  quando: string;
  vagas: Caixa[];
  v1: Caixa[];
  v2: Caixa[];
}

export interface Problema {
  src: string;
  quando: string;
  vagas: Caixa[];
}

export interface Epoca {
  e: number;
  treino: number;
  val: number;
  /** duração da época em segundos */
  s: number;
}

export interface Treino {
  /** log real de tcc_yolo/logs/treino_v2_by_lot_aug2.log */
  epocas: Epoca[];
  /** época escolhida pela menor perda de validação */
  melhor: number;
}

export interface Dados {
  quadros: Quadro[];
  comparacao: Comparacao;
  problema: Problema;
  treino: Treino;
}

export const dados = bruto as unknown as Dados;

/** IoU a partir do qual a vaga é marcada como ocupada (fixado antes do teste). */
export const LIMIAR = 0.3;
