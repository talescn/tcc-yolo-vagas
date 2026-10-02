import { Conteiner } from "@/componentes/Conteiner";
import { Termo } from "@/componentes/Termo";

// Todos medidos: acurácia em resultados_v2.md; tempo e parâmetros medidos no
// checkpoint yolo_lite_v2_by_lot_aug2_best.pt, na GTX 1050 Ti do grupo.
const NUMEROS = [
  {
    valor: "97,3%",
    texto: (
      <>
        das vagas classificadas certo numa câmera que a rede não viu no treino (<Termo>UFPR05</Termo>)
      </>
    ),
  },
  { valor: "16 ms", texto: <>por foto numa GeForce GTX 1050 Ti: mais de 60 fotos por segundo</> },
  { valor: "1,4 mi", texto: <>de parâmetros, uma rede pequena o bastante para uma placa de vídeo comum</> },
  { valor: "0", texto: <>pesos pré-treinados: tudo aprendido do zero, como exigiu a banca</> },
];

export function Numeros() {
  return (
    <section aria-label="O trabalho em números" className="relative">
      <Conteiner>
        <div className="faixa-pista" aria-hidden="true" />
        <dl className="grid grid-cols-2 lg:grid-cols-4">
          {NUMEROS.map((n, i) => (
            <div
              key={n.valor}
              className="relative flex flex-col-reverse gap-3 px-1 py-10 sm:px-4 lg:px-8 lg:py-14 lg:first:pl-0"
            >
              {i > 0 && <span aria-hidden="true" className="faixa-pista-v absolute top-10 bottom-10 left-0 hidden lg:block" />}
              <dt className="max-w-[24ch] text-[0.9375rem] leading-snug text-tinta-2">{n.texto}</dt>
              <dd className="text-[2.75rem] leading-none font-black tracking-[-0.04em] text-amarelo sm:text-6xl lg:text-7xl">
                {n.valor}
              </dd>
            </div>
          ))}
        </dl>
        <div className="faixa-pista" aria-hidden="true" />
      </Conteiner>
    </section>
  );
}
