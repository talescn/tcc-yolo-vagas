// Números do artigo (Resultados e Discussão, Seção 3), copiados das tabelas e do
// texto. A origem de cada um está em tcc_yolo/outputs/resultados_v2.md e nos
// logs de tcc_yolo/logs/. Ao mudar um resultado no artigo, mude aqui também.

/** Tabela 3: bases de dados. */
export const BASES = [
  { nome: "PKLot", imagens: "12.416", anotacao: "estado de cada vaga", uso: "treino e teste" },
  { nome: "PUCPR+", imagens: "125", anotacao: "caixa de todos os carros", uso: "treino" },
  { nome: "CARPK", imagens: "1.448", anotacao: "caixa de todos os carros", uso: "treino (989) e teste (459)" },
  { nome: "CNRPark-EXT", imagens: "4.081", anotacao: "estado de cada vaga", uso: "só teste" },
] as const;

/** Seção 3.5.1: a primeira versão, nas mesmas câmeras do treino e numa câmera nova. */
export const PRIMEIRA_VERSAO = {
  mapMesmasCameras: "90,66%",
  revocacaoCameraNova: "0,38%",
  f1CameraNova: "0,0075",
};

/** Depois das correções, no cenário de câmera nova (PUCPR e UFPR04 → UFPR05). */
export const VERSAO_FINAL_CAMERA_NOVA = { f1: "0,977", f1ComBasesExternas: "0,984" };

/** Tabela 4: testes de intervenção. Frações de 0 a 1. */
export const INTERVENCAO = [
  { teste: "Carro copiado para fora de uma vaga", v1: 0.007, final: 0.847, comPucpr: 0.942 },
  { teste: "Carro copiado para uma vaga livre", v1: 0.742, final: 0.962, comPucpr: 0.94 },
  { teste: "Foto inteira deslocada 40 pixels", v1: 0.245, final: 0.972, comPucpr: 0.924 },
] as const;

/** Tabela 5: média ± desvio-padrão de três execuções, no estacionamento novo (PUCPR → UFPR04 e UFPR05). */
export const ABLACAO = [
  { treino: "Só PKLot", f1: 0.694, dp: 0.066, precisao: "94,1%", revocacao: "55,3%", f1Cnr: "0,785", apCarpk: "40,5%" },
  { treino: "PKLot + CARPK", f1: 0.826, dp: 0.022, precisao: "99,7%", revocacao: "70,5%", f1Cnr: "0,717", apCarpk: "70,1%" },
  { treino: "PKLot + PUCPR+", f1: 0.944, dp: 0.005, precisao: "97,4%", revocacao: "91,7%", f1Cnr: "0,883", apCarpk: "54,9%" },
  { treino: "PKLot + CARPK + PUCPR+", f1: 0.928, dp: 0.004, precisao: "99,5%", revocacao: "87,0%", f1Cnr: "0,848", apCarpk: "70,3%" },
] as const;

/** Figura 10: matriz de confusão do modelo PKLot + PUCPR+ (1ª execução) no estacionamento novo. */
export const MATRIZ = {
  vp: 132432,
  fn: 11087,
  fp: 5582,
  vn: 115455,
  precisao: "96,0%",
  revocacao: "92,3%",
  f1: "0,941",
  acuracia: "93,7%",
};

/** Tabela 6: F1 por clima no estacionamento novo (primeira execução de cada modelo). */
export const CLIMA = [
  { clima: "Nublado", soPklot: 0.702, comPucpr: 0.965 },
  { clima: "Chuvoso", soPklot: 0.738, comPucpr: 0.964 },
  { clima: "Ensolarado", soPklot: 0.622, comPucpr: 0.926 },
] as const;

/** Tabela 7: tempo de inferência por etapa, em ms por foto de 1280 × 720. */
export const TEMPO = {
  etapas: [
    { nome: "Leitura da foto", gpu: 6.3, cpu: 6.1 },
    { nome: "Redução para 416 × 416", gpu: 9.8, cpu: 8.3 },
    { nome: "Rede YoloLite", gpu: 7.2, cpu: 33.3, rede: true },
    { nome: "Decodificação e NMS", gpu: 9.9, cpu: 7.7 },
    { nome: "Decisão das vagas", gpu: 0.6, cpu: 0.4 },
  ],
  total: { gpu: 33.8, cpu: 55.9 },
  quadros: { gpu: "29,6", cpu: "17,9" },
} as const;

/** Seção 3.5.3: regra de IoU ≥ 0,30 contra razão de cobertura ≥ 0,20. */
export const REGRA = {
  camera1: { iou: "0,447", cobertura: "0,852" },
  cnrpark: { iou: "0,883", cobertura: "0,920" },
  estacionamentoNovo: { iou: "0,941", cobertura: "0,916", precisaoIou: "96,0%", precisaoCobertura: "87,4%" },
};

/** Seção 3.2 e log do treino. */
export const REDE = {
  parametros: "1.419.490",
  operacoes: "3,88 bilhões",
  convolucoes: 13,
  minutosPorTreino: 75,
};
