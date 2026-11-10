import { Tela, Titulo } from "@/apresentacao/Tela";
import { Termo } from "@/componentes/Termo";
import { ABLACAO, TEMPO } from "@/dados/resultados";
import { decimal } from "@/lib/formato";

const melhor = ABLACAO.find((a) => a.treino === "PKLot + PUCPR+")!;

const LIMITES = [
  "O PKLot anota vagas, não carros. Fora delas, a detecção foi medida pelos testes de intervenção e no CARPK.",
  "O sistema reconhece uma classe só: carro.",
  "O desempenho cai com sol forte, e a noite não foi avaliada.",
  "A demarcação das vagas é manual, uma vez por câmera.",
];

const PROXIMOS = [
  "Anotar fotos de câmeras novas.",
  "Treinar um modelo final com todo o PKLot e o PUCPR+.",
  "Avaliar à noite.",
  "Testar uma regra que combine IoU e cobertura.",
];

export function Conclusao() {
  return (
    <Tela id="conclusao">
      <div className="grid gap-7">
        <div className="grid gap-5">
          <Titulo de="conclusao" className="max-w-[72rem] palco:text-[4.25rem]">
            Uma rede pequena, treinada do zero, generaliza para estacionamentos que nunca viu
          </Titulo>
          <p className="max-w-[74rem] text-2xl leading-snug text-tinta-2">
            Desde que exista um pequeno conjunto de fotos com todos os carros anotados, na mesma perspectiva de uso. E a regra que cruza as
            caixas com as vagas pesa tanto quanto o detector.
          </p>
        </div>

        <dl className="grid gap-6 sm:grid-cols-3 palco:gap-8">
          <div className="baia flex flex-col-reverse gap-2 pb-1">
            <dt className="text-lg leading-snug text-tinta-2">
              de F1 num estacionamento novo, com <Termo>PKLot</Termo> e <Termo>PUCPR+</Termo> (média de três execuções)
            </dt>
            <dd className="numero text-[5.5rem] text-amarelo palco:text-[6rem]">{decimal(melhor.f1, 3)}</dd>
          </div>
          <div className="baia flex flex-col-reverse gap-2 pb-1">
            <dt className="text-lg leading-snug text-tinta-2">fotos com todos os carros anotados fizeram a diferença: 2,7% do treino</dt>
            <dd className="numero text-[5.5rem] palco:text-[6rem]">125</dd>
          </div>
          <div className="baia flex flex-col-reverse gap-2 pb-1">
            <dt className="text-lg leading-snug text-tinta-2">
              quadros por segundo numa GTX 1050 Ti; {TEMPO.quadros.cpu} só no processador
            </dt>
            <dd className="numero text-[5.5rem] palco:text-[6rem]">{TEMPO.quadros.gpu}</dd>
          </div>
        </dl>

        <div className="grid gap-8 border-t border-linha pt-6 sm:grid-cols-2 palco:gap-14">
          <div className="grid content-start gap-3">
            <h3 className="font-display text-[1.75rem] leading-none font-extrabold uppercase">Limites</h3>
            <ul className="grid gap-1.5 text-lg leading-snug text-tinta-2">
              {LIMITES.map((t) => (
                <li key={t} className="border-l-2 border-linha-forte pl-3">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid content-start gap-3">
            <h3 className="font-display text-[1.75rem] leading-none font-extrabold uppercase">Com mais tempo</h3>
            <ul className="grid gap-1.5 text-lg leading-snug text-tinta-2">
              {PROXIMOS.map((t) => (
                <li key={t} className="border-l-2 border-linha-forte pl-3">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </Tela>
  );
}
