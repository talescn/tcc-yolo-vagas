// Formato da rede exportada por exportar_rede_web.py (public/modelo/rede.js):
// 13 convoluções com a BatchNorm já fundida, pesos em float16, na ordem da rede.

export interface CamadaRede {
  ent: number;
  sai: number;
  /** lado do filtro: 3 ou 1 */
  k: number;
  /** LeakyReLU(0,1) depois da convolução */
  leaky: boolean;
  /** max-pooling 2 x 2 depois da ativação */
  pool: boolean;
}

export interface ManifestoRede {
  checkpoint: string;
  epoca: number;
  /** lado da entrada: 416 */
  entrada: number;
  stride: number;
  /** lado da grade de saída: 26 */
  grade: number;
  /** âncoras (largura, altura) em pixels da entrada 416 x 416 */
  ancoras: [number, number][];
  camadas: CamadaRede[];
  valores: number;
}

export interface PesosCamada {
  /** filtros em ordem [saída][entrada][y][x] */
  w: Float32Array;
  b: Float32Array;
}

export interface Rede {
  manifesto: ManifestoRede;
  pesos: PesosCamada[];
}

/** Saída bruta da última convolução: 18 canais (3 âncoras x 6 valores) em 26 x 26, sem sigmoide. */
export interface Inferencia {
  logits: Float32Array;
  /** tempo só da rede, em milissegundos */
  ms: number;
}

export interface Motor {
  tipo: "gpu" | "cpu";
  rodar(entrada: Float32Array): Promise<Inferencia>;
  destruir(): void;
}
