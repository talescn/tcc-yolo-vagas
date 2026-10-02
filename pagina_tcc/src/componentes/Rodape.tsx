import { Conteiner } from "@/componentes/Conteiner";
import { Termo } from "@/componentes/Termo";

export function Rodape() {
  return (
    <footer className="overflow-hidden pt-20 pb-12">
      <Conteiner className="grid gap-12">
        <div className="faixa-pista" aria-hidden="true" />
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end">
          <p className="text-[2.75rem] leading-[0.92] font-black tracking-[-0.05em] text-tinta sm:text-6xl xl:text-7xl">
            <span className="block">Livre ou ocupada,</span> <span className="block text-amarelo">vaga por vaga</span>
          </p>
          <div className="grid gap-3 text-sm leading-relaxed text-tinta-2">
            <p className="text-base font-bold text-tinta">
              Trabalho de Conclusão de Curso em Ciência da Computação, <Termo>Unianchieta</Termo>, 2026.
            </p>
            <p>
              Tales de Campos Noronha, Junior Antonio Pereira da Silva e Felipe de Oliveira Soares, com orientação de Clayton Augusto Valdo.
            </p>
            <p>
              Fotos do conjunto <Termo>PKLot</Termo> (Almeida et al., 2015). As caixas e as classificações desenhadas sobre elas saem do
              próprio modelo do trabalho.
            </p>
          </div>
        </div>
      </Conteiner>
    </footer>
  );
}
