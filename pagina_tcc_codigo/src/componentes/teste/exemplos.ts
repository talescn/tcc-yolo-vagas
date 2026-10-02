import { dados, type Clima } from "@/dados";
import dia from "@/dados/dia.json";
import type { Retangulo } from "@/rede";

import type { Poligono } from "./geometria";

// Exemplos da seção "Teste você mesmo": todos da câmera UFPR05, que ficou fora do
// treino da versão 2. Os pixels vêm de public/exemplos/*.js (bytes originais do
// PKLot em base64), e não de img/, para a rede poder lê-los até em file://.

export type ClimaDia = "sol" | "nublado" | "chuva";

export interface QuadroDia {
  hora: string;
  clima: ClimaDia;
  /** "0101…": rótulo do PKLot de cada vaga, 1 = ocupada */
  rotulos: string;
}

export interface Exemplo {
  id: string;
  tipo: "imagem" | "video";
  rotulo: string;
  detalhe: string;
  /** miniatura, só para exibir */
  capa: string;
  /** nome registrado pelo arquivo JS e o caminho dele */
  recurso: string;
  arquivo: string;
  mime: string;
  /** retângulo envolvente de cada vaga (é o que entra no IoU, como em eval.py) */
  vagas: Retangulo[];
  /** o polígono de 4 cantos de cada vaga no PKLot, só para desenhar */
  poligonos: Poligono[];
  /** rótulos do PKLot (fotos); no vídeo, vêm por quadro */
  rotulos?: number[];
  quadros?: QuadroDia[];
  fps?: number;
}

const NOMES: Record<Clima, { id: ClimaDia; rotulo: string }> = {
  Sunny: { id: "sol", rotulo: "Sol" },
  Cloudy: { id: "nublado", rotulo: "Nublado" },
  Rainy: { id: "chuva", rotulo: "Chuva" },
};

// as 40 vagas do UFPR05 são as mesmas em todas as fotos dessa câmera
const POLIGONOS = dia.poligonos as Poligono[];

const hora = (iso: string) => iso.slice(11, 16).replace(":", "h");
const data = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

export const EXEMPLOS: Exemplo[] = [
  ...(["Sunny", "Cloudy", "Rainy"] as Clima[]).map((c) => {
    const q = dados.quadros.find((x) => x.clima === c)!;
    const { id, rotulo } = NOMES[c];
    return {
      id,
      tipo: "imagem" as const,
      rotulo,
      detalhe: `${data(q.quando)}, ${hora(q.quando)}`,
      capa: q.src,
      recurso: `ufpr05-${id}`,
      arquivo: `exemplos/ufpr05_${id}.js`,
      mime: "image/jpeg",
      vagas: q.vagas.map((v) => v.b),
      poligonos: POLIGONOS,
      rotulos: q.vagas.map((v) => v.rotulo),
    };
  }),
  {
    id: "dia",
    tipo: "video",
    rotulo: "Um dia inteiro",
    detalhe: `${data(dia.data)}, ${dia.quadros.length} fotos`,
    capa: "img/ufpr05_dia_capa.jpg",
    recurso: "ufpr05-dia",
    arquivo: "exemplos/ufpr05_dia.js",
    mime: "video/mp4",
    vagas: dia.vagas as Retangulo[],
    poligonos: POLIGONOS,
    quadros: dia.quadros as QuadroDia[],
    fps: dia.fps,
  },
];

export const NOME_CLIMA: Record<ClimaDia, string> = { sol: "Sol", nublado: "Nublado", chuva: "Chuva" };
