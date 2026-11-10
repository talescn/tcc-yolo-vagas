import type { CSSProperties } from "react";
import { ArrowRightIcon } from "@phosphor-icons/react";

import { Legenda, Tela, Titulo } from "@/apresentacao/Tela";
import { Termo } from "@/componentes/Termo";
import { REGRA, TEMPO } from "@/dados/resultados";
import { decimal } from "@/lib/formato";
import { cn } from "@/lib/utils";

// Cinzas para as etapas comuns e o azul dos carros para a rede: é o trecho que muda entre GPU e CPU.
const COR_ETAPA = ["#6b6c68", "#93918a", "var(--carro)", "#bdbab0", "#f3f0e6"];
const MAIOR = TEMPO.total.cpu;

function Antes({ rotulo, de, para }: { rotulo: string; de: string; para: string }) {
  return (
    <div className="baia grid gap-1.5 pb-1">
      <p className="text-base leading-tight font-bold">{rotulo}</p>
      <p className="flex flex-wrap items-center gap-x-3">
        <span className="numero text-[2.5rem] text-tinta-3">{de}</span>
        <ArrowRightIcon weight="bold" className="size-6 text-tinta-3" aria-label="para" />
        <span className="numero text-[3.75rem] text-amarelo">{para}</span>
      </p>
    </div>
  );
}

function BarraTempo({ onde, maquina, chave, i }: { onde: string; maquina: string; chave: "gpu" | "cpu"; i: number }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <p className="text-lg leading-tight">
          <strong className="font-bold">{onde}</strong> <span className="text-tinta-2">{maquina}</span>
        </p>
        <p className="whitespace-nowrap">
          <span className="numero text-[4rem] text-amarelo">{TEMPO.quadros[chave]}</span>
          <span className="ml-2 text-lg font-semibold">quadros por segundo</span>
        </p>
      </div>
      <div
        className="barra flex h-9"
        style={{ width: `${(TEMPO.total[chave] / MAIOR) * 100}%`, "--i": i } as CSSProperties}
        role="img"
        aria-label={`${decimal(TEMPO.total[chave], 1)} milissegundos por foto: ${TEMPO.etapas.map((e) => `${e.nome}, ${decimal(e[chave], 1)}`).join("; ")}.`}
      >
        {TEMPO.etapas.map((e, k) => (
          <span
            key={e.nome}
            className={cn("grid place-items-center overflow-hidden text-[0.9375rem] font-bold tabular-nums", k === 4 ? "text-piso" : "text-piso")}
            style={{ flexGrow: e[chave], flexBasis: 0, background: COR_ETAPA[k] }}
          >
            {e[chave] >= 6 ? decimal(e[chave], 1) : ""}
          </span>
        ))}
      </div>
      <p className="text-base text-tinta-2 tabular-nums">{decimal(TEMPO.total[chave], 1)} ms por foto de 1280 × 720</p>
    </div>
  );
}

export function UsoReal() {
  return (
    <Tela id="uso-real">
      <div className="grid gap-6">
        <Titulo de="uso-real">No uso real: a regra e o relógio</Titulo>

        <div className="grid gap-10 palco:grid-cols-[minmax(0,41rem)_minmax(0,1fr)] palco:gap-14">
          <div className="grid content-start gap-4">
            <h3 className="font-display text-[2rem] leading-none font-extrabold uppercase">A regra pesa tanto quanto o detector</h3>
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_13.5rem] sm:items-start">
              <figure className="grid gap-2">
                <img
                  src="img/cnrpark_camera1_regra.jpg"
                  width={1000}
                  height={750}
                  loading="lazy"
                  decoding="async"
                  alt="Câmera 1 do CNRPark-EXT: carros detectados em azul, vagas ocupadas aceitas pela regra de IoU em vermelho e rejeitadas em amarelo."
                  className="block h-auto w-full"
                />
                <Legenda>
                  Câmera 1 do <Termo>CNRPark-EXT</Termo>. Em amarelo, vagas com um carro detectado em cima que a regra de IoU rejeitou.
                </Legenda>
              </figure>
              <div className="grid gap-5">
                <Antes rotulo="F1 na câmera 1" de={REGRA.camera1.iou} para={REGRA.camera1.cobertura} />
                <Antes rotulo="F1 no CNRPark-EXT inteiro" de={REGRA.cnrpark.iou} para={REGRA.cnrpark.cobertura} />
              </div>
            </div>
            <p className="text-lg leading-snug text-tinta-2">
              Ali as vagas anotadas são quadrados menores que o carro, e o IoU fica abaixo de 0,30 mesmo com o carro bem localizado. A
              razão de cobertura, com limiar de 0,20, resolve. No <Termo>PKLot</Termo>, a mesma troca derruba a precisão de{" "}
              {REGRA.estacionamentoNovo.precisaoIou} para {REGRA.estacionamentoNovo.precisaoCobertura}: a regra certa depende de como as
              vagas foram demarcadas.
            </p>
          </div>

          <div className="grid content-start gap-6">
            <h3 className="font-display text-[2rem] leading-none font-extrabold uppercase">Tempo por foto</h3>
            <BarraTempo onde="Com placa de vídeo" maquina="GeForce GTX 1050 Ti" chave="gpu" i={0} />
            <BarraTempo onde="Só no processador" maquina="Core i5-9400F" chave="cpu" i={1} />
            <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-[0.9375rem] text-tinta-2" aria-label="Etapas, em milissegundos">
              {TEMPO.etapas.map((e, k) => (
                <li key={e.nome} className="inline-flex items-center gap-2">
                  <span className="size-3.5" style={{ background: COR_ETAPA[k] }} aria-hidden="true" />
                  {e.nome}
                </li>
              ))}
            </ul>
            <p className="border-t border-linha pt-4 text-lg leading-snug text-tinta-2">
              A rede é o trecho em azul: 7,2 ms na placa de vídeo. Um carro leva segundos para entrar ou sair de uma vaga, então uma foto
              por segundo já bastaria. O sistema dá conta em tempo real até sem placa de vídeo.
            </p>
          </div>
        </div>
      </div>
    </Tela>
  );
}
