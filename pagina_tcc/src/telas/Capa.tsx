import { useRef } from "react";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";

import { Tela } from "@/apresentacao/Tela";
import { Button } from "@/components/ui/button";
import { contar, Palco, SeletorEtapa, useDemo } from "@/componentes/Demonstracao";
import { Placar } from "@/componentes/Placar";
import { Termo } from "@/componentes/Termo";
import { dataHora } from "@/lib/formato";

// No modo palco, a foto analisada ocupa a tela inteira e o texto fica sobre um
// véu de asfalto à esquerda. No celular, texto, foto e placar se empilham.
const VEU =
  "linear-gradient(90deg, rgb(26 27 27 / 0.96) 0%, rgb(26 27 27 / 0.9) 30%, rgb(26 27 27 / 0.55) 48%, rgb(26 27 27 / 0) 66%)," +
  "linear-gradient(0deg, rgb(26 27 27 / 0.94) 0%, rgb(26 27 27 / 0.6) 18%, rgb(26 27 27 / 0) 38%)";

export function Capa() {
  const palcoRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const demo = useDemo(palcoRef, imgRef, { sequencia: true });
  const c = contar(demo.quadro);
  const comCarros = demo.etapa !== "foto";
  const comResultado = demo.etapa === "resultado";

  return (
    <Tela id="capa" sangria>
      <div className="relative grid gap-9 px-5 pt-8 pb-10 palco:flex palco:min-h-screen palco:flex-col palco:justify-between palco:gap-4 palco:pt-9 palco:pr-14 palco:pb-8 palco:pl-[calc(var(--trilho)+3.25rem)]">
        <p className="text-lg leading-snug font-semibold palco:text-xl">
          Trabalho de Conclusão de Curso em Ciência da Computação, <Termo>Unianchieta</Termo>, 2026
        </p>

        <div className="pointer-events-none">
          <h1 id="capa-titulo" className="font-display text-[3.75rem] leading-[0.88] font-black uppercase palco:text-[7rem]">
            Livre ou
            <br />
            ocupada,
            <br />
            vaga por vaga
          </h1>
          <p className="mt-6 max-w-[40rem] text-xl leading-snug palco:mt-7 palco:text-[1.375rem]">
            Sistema de detecção e classificação de padrões baseado em redes neurais convolucionais e análise de imagens aéreas: um estudo
            de caso na ocupação de vagas
          </p>
        </div>

        <div className="grid gap-8 palco:grid-cols-[minmax(0,1fr)_auto] palco:items-end palco:gap-10">
          <dl className="grid gap-4 text-lg leading-snug">
            <div>
              <dt className="text-base font-semibold text-tinta-2">Autores</dt>
              <dd className="font-bold">Felipe de Oliveira Soares</dd>
              <dd className="font-bold">Junior Antonio Pereira da Silva</dd>
              <dd className="font-bold">Tales de Campos Noronha</dd>
            </div>
            <div>
              <dt className="text-base font-semibold text-tinta-2">Orientador</dt>
              <dd className="font-bold">Clayton Augusto Valdo</dd>
            </div>
            <p className="hidden text-[0.9375rem] text-tinta-3 palco:block">
              As setas e a barra de espaço passam as telas. F abre em tela cheia.
            </p>
          </dl>

          <div className="grid gap-3 palco:justify-items-end">
            <div className="flex flex-wrap items-center gap-2">
              <SeletorEtapa demo={demo} etapas={["foto", "carros", "vagas", "resultado"]} rotulo="Etapa da análise" className="bg-piso/85" />
              <Button variant="outline" size="icon" onClick={demo.repetir} aria-label="Repetir a análise" title="Repetir a análise" className="bg-piso/85">
                <ArrowClockwiseIcon weight="bold" aria-hidden="true" />
              </Button>
            </div>
            <Placar
              itens={[
                { rotulo: "carros", valor: comCarros ? c.carros : null, cor: "text-carro" },
                { rotulo: "vagas livres", valor: comResultado ? c.livres : null, cor: "text-livre" },
                { rotulo: "ocupadas", valor: comResultado ? c.ocupadas : null, cor: "text-ocupada" },
              ]}
            />
            <p className="max-w-[30rem] text-[0.9375rem] leading-snug text-tinta-2 palco:text-right">
              {comResultado && (
                <strong className="font-bold text-tinta">
                  {c.certas} de {c.vagas} vagas conferem com a anotação do <Termo>PKLot</Termo>.{" "}
                </strong>
              )}
              Foto de teste da câmera <Termo>UFPR05</Termo>, {dataHora(demo.quadro.quando)}, que a rede não viu no treino.
            </p>
          </div>
        </div>
      </div>

      <div className="relative palco:absolute palco:inset-0 palco:-z-10">
        <Palco demo={demo} palcoRef={palcoRef} imgRef={imgRef} fixo prioridade className="aspect-video palco:aspect-auto palco:h-full" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden palco:block" style={{ background: VEU }} />
      </div>
    </Tela>
  );
}
