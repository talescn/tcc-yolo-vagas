import { Conteiner } from "@/componentes/Conteiner";
import { Termo } from "@/componentes/Termo";

export function Ficha() {
  return (
    <section aria-labelledby="ficha-titulo" className="py-20 lg:py-28">
      <Conteiner className="grid gap-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-20">
        {/* Título oficial, sem ponto final, com o subtítulo subordinado em peso mais leve (ABNT). */}
        <div className="border-l-4 border-amarelo pl-6 lg:pl-10">
          <h2
            id="ficha-titulo"
            className="text-[1.875rem] leading-[1.12] font-extrabold tracking-[-0.02em] sm:text-4xl lg:text-[2.75rem]"
          >
            Sistema de detecção e classificação de padrões baseado em redes neurais convolucionais e análise de imagens aéreas:{" "}
            <span className="font-light text-tinta-2">um estudo de caso na ocupação de vagas</span>
          </h2>
        </div>
        <dl className="grid content-center gap-7 text-base leading-relaxed sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
            <dt className="text-sm font-bold text-amarelo">Autores</dt>
            <dd className="mt-1.5 text-lg font-semibold">Tales de Campos Noronha</dd>
            <dd className="text-lg font-semibold">Junior Antonio Pereira da Silva</dd>
            <dd className="text-lg font-semibold">Felipe de Oliveira Soares</dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-1 xl:col-span-2">
            <dt className="text-sm font-bold text-amarelo">Orientador</dt>
            <dd className="mt-1.5 text-lg font-semibold">Clayton Augusto Valdo</dd>
          </div>
          <div>
            <dt className="text-sm font-bold text-amarelo">Curso</dt>
            <dd className="mt-1.5 text-tinta-2">
              Ciência da Computação, <Termo>Unianchieta</Termo>, 2026
            </dd>
          </div>
          <div>
            <dt className="text-sm font-bold text-amarelo">Área</dt>
            <dd className="mt-1.5 text-tinta-2">Visão computacional, aprendizado de máquina e reconhecimento de padrões</dd>
          </div>
        </dl>
      </Conteiner>
    </section>
  );
}
