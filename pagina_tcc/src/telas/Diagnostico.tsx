import { useMemo } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react";

import { useTela } from "@/apresentacao/deck";
import { Legenda, Tela, Titulo } from "@/apresentacao/Tela";
import { Divisoria } from "@/componentes/Divisoria";
import { Halteres } from "@/componentes/Halteres";
import { Termo } from "@/componentes/Termo";
import { dados, type Caixa } from "@/dados";
import { INTERVENCAO, PRIMEIRA_VERSAO, VERSAO_FINAL_CAMERA_NOVA } from "@/dados/resultados";
import { dataHora, porcento } from "@/lib/formato";

const SOMBRA = { filter: "drop-shadow(0 0 1px rgb(0 0 0 / 0.85))" };

const CORRECOES = [
  { titulo: "Máscara na perda", texto: "Fora das vagas anotadas, a rede deixa de ser punida por ver um carro." },
  { titulo: "Aumento de dados", texto: "Zoom, recortes e rotações tiram a posição como pista." },
  { titulo: "Grade de 26 × 26", texto: "A de 13 × 13 perdia 44% dos carros da PUCPR. As âncoras passaram a vir do k-means." },
  { titulo: "Validação por dias", texto: "Os pesos são escolhidos em dias separados, nunca no teste." },
];

/** A foto da PUCPR com as vagas anotadas e os carros que uma versão do modelo encontrou. */
function FotoComCarros({ src, vagas, carros }: { src: string; vagas: Caixa[]; carros: Caixa[] }) {
  return (
    <>
      <img src={src} width={1280} height={720} loading="lazy" decoding="async" alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
      <svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full">
        <g style={SOMBRA}>
          {vagas.map((b, i) => (
            <rect key={i} className="cmp-vaga" x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} />
          ))}
          {carros.map((b, i) => (
            <rect key={i} className="cmp-carro" x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} />
          ))}
        </g>
      </svg>
    </>
  );
}

export function Diagnostico() {
  const c = dados.comparacao;
  const { vista } = useTela("diagnostico");
  // as caixas não mudam com a divisória; só o recorte muda
  const antes = useMemo(() => <FotoComCarros src={c.src} vagas={c.vagas} carros={c.v1} />, [c]);
  const depois = useMemo(() => <FotoComCarros src={c.src} vagas={c.vagas} carros={c.v2} />, [c]);

  return (
    <Tela id="diagnostico">
      <div className="grid gap-7">
        <Titulo de="diagnostico" className="palco:text-[4.5rem]">
          Decorou as vagas, não os carros
        </Titulo>

        <div className="grid gap-10 palco:grid-cols-[minmax(0,44rem)_minmax(0,1fr)] palco:gap-12">
          <div className="grid content-start gap-4">
            <figure className="grid gap-3">
              <Divisoria
                nome="Divisória entre a primeira versão e a versão final"
                esquerda={antes}
                direita={depois}
                rotuloEsquerda={`Primeira versão: ${c.v1.length} carros`}
                rotuloDireita={`Versão final: ${c.v2.length} carros`}
                inicial={42}
                varrer={vista}
              />
              <Legenda>
                A mesma foto da <Termo>PUCPR</Termo> ({dataHora(c.quando)}). Em amarelo, as vagas anotadas; em azul, os carros que cada
                versão encontrou. A primeira só via carro dentro de vaga anotada. Arraste a divisória.
              </Legenda>
            </figure>
            <ul className="grid gap-x-8 gap-y-3 border-t border-linha pt-4 sm:grid-cols-2">
              {CORRECOES.map((m) => (
                <li key={m.titulo} className="text-base leading-snug text-tinta-2">
                  <strong className="font-bold text-tinta">{m.titulo}.</strong> {m.texto}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid content-start gap-7">
            <div className="grid gap-3">
              <h3 className="font-display text-[2rem] leading-none font-extrabold uppercase">Testes de intervenção</h3>
              <p className="text-lg leading-snug text-tinta-2">
                Mexemos na foto e medimos quantas vezes o carro continua sendo encontrado. Se a rede reconhece carros, a posição não
                deveria importar.
              </p>
            </div>
            <Halteres
              linhas={INTERVENCAO.map((t) => ({ rotulo: t.teste, de: t.v1, para: t.final }))}
              nomeDe="Primeira versão"
              nomePara="Versão final, só PKLot"
              formatar={porcento}
            />
            <div className="baia grid gap-2 pb-1">
              <p className="text-lg leading-tight font-bold">F1 numa câmera nova, depois das correções</p>
              <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="numero text-[3.25rem] text-tinta-3">{PRIMEIRA_VERSAO.f1CameraNova}</span>
                <ArrowRightIcon weight="bold" className="size-8 text-tinta-3" aria-label="para" />
                <span className="numero text-[5.5rem] text-amarelo">{VERSAO_FINAL_CAMERA_NOVA.f1}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </Tela>
  );
}
