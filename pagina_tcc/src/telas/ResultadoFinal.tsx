import { Legenda, Lide, Tela, Titulo } from "@/apresentacao/Tela";
import { Amostra } from "@/componentes/Amostra";
import { Halteres } from "@/componentes/Halteres";
import { Termo } from "@/componentes/Termo";
import { CLIMA, MATRIZ } from "@/dados/resultados";
import { decimal, inteiro, porcento } from "@/lib/formato";
import { cn } from "@/lib/utils";

const ocupadas = MATRIZ.vp + MATRIZ.fn;
const livres = MATRIZ.fp + MATRIZ.vn;

const CELULAS = [
  { sigla: "VP", nome: "ocupada, certa", n: MATRIZ.vp, de: ocupadas, grupo: "das ocupadas", certo: true },
  { sigla: "FN", nome: "ocupada dada como livre", n: MATRIZ.fn, de: ocupadas, grupo: "das ocupadas", certo: false },
  { sigla: "FP", nome: "livre dada como ocupada", n: MATRIZ.fp, de: livres, grupo: "das livres", certo: false },
  { sigla: "VN", nome: "livre, certa", n: MATRIZ.vn, de: livres, grupo: "das livres", certo: true },
];

const METRICAS = [
  { nome: "Precisão", valor: MATRIZ.precisao, texto: "das vagas dadas como ocupadas estavam mesmo ocupadas" },
  { nome: "Revocação", valor: MATRIZ.revocacao, texto: "das vagas ocupadas foram encontradas" },
  { nome: "F1", valor: MATRIZ.f1, texto: "média harmônica das duas" },
  { nome: "Acurácia", valor: MATRIZ.acuracia, texto: "das vagas classificadas corretamente" },
];

function Cabeca({ tipo, children }: { tipo: "ocupada" | "livre"; children: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-lg leading-tight font-bold">
      <Amostra tipo={tipo} />
      {children}
    </span>
  );
}

export function ResultadoFinal() {
  return (
    <Tela id="resultado">
      <div className="grid gap-6">
        <div className="grid gap-5 palco:grid-cols-[minmax(0,1fr)_minmax(0,33rem)] palco:items-end palco:gap-12">
          <Titulo de="resultado">O resultado final</Titulo>
          <Lide>
            Modelo treinado com <Termo>PKLot</Termo> e <Termo>PUCPR+</Termo>, avaliado em {inteiro(ocupadas + livres)} vagas do{" "}
            <Termo>UFPR04</Termo> e do <Termo>UFPR05</Termo>, um estacionamento que ele nunca viu.
          </Lide>
        </div>

        <dl className="grid grid-cols-2 gap-x-8 gap-y-5 palco:grid-cols-4">
          {METRICAS.map((m) => (
            <div key={m.nome} className="baia flex flex-col gap-1.5">
              <dt className="text-lg leading-none font-bold">{m.nome}</dt>
              <dd className={cn("numero text-[4rem]", m.nome === "F1" && "text-amarelo")}>{m.valor}</dd>
              <dd className="text-[0.9375rem] leading-snug text-tinta-2">{m.texto}</dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-10 palco:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] palco:gap-14">
          <figure className="grid content-start gap-3">
            <div
              role="table"
              aria-label="Matriz de confusão"
              className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-2"
            >
              <div role="row" className="contents">
                <span role="cell" />
                <span role="columnheader" className="pb-1">
                  <Cabeca tipo="ocupada">Prevista: ocupada</Cabeca>
                </span>
                <span role="columnheader" className="pb-1">
                  <Cabeca tipo="livre">Prevista: livre</Cabeca>
                </span>
              </div>
              {[0, 1].map((linha) => (
                <div role="row" key={linha} className="contents">
                  <span role="rowheader" className="flex items-center pr-3 text-lg leading-tight font-bold [writing-mode:vertical-rl] [rotate:180deg] sm:[rotate:none] sm:[writing-mode:horizontal-tb]">
                    {linha === 0 ? "Real: ocupada" : "Real: livre"}
                  </span>
                  {CELULAS.slice(linha * 2, linha * 2 + 2).map((c) => (
                    <div
                      role="cell"
                      key={c.sigla}
                      className={cn(
                        "grid content-center gap-0.5 px-5 py-4 palco:min-h-[9.25rem]",
                        c.certo ? "bg-tinta text-piso" : "border-2 border-linha-forte text-tinta",
                      )}
                    >
                      <p className={cn("text-base leading-tight font-bold", !c.certo && "text-tinta-2")}>
                        <span translate="no">{c.sigla}</span>: {c.nome}
                      </p>
                      <p className="numero text-[3.25rem] palco:text-[3.75rem]">{inteiro(c.n)}</p>
                      <p className={cn("text-base leading-tight tabular-nums", c.certo ? "font-semibold" : "text-tinta-2")}>
                        {porcento(c.n / c.de)} {c.grupo}
                      </p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <Legenda>Matriz de confusão da primeira execução do modelo, com a regra de IoU de pelo menos 0,30 (Figura 10 do artigo).</Legenda>
          </figure>

          <div className="grid content-start gap-4">
            <h3 className="font-display text-[2rem] leading-none font-extrabold uppercase">F1 por clima</h3>
            <Halteres
              linhas={CLIMA.map((c) => ({ rotulo: c.clima, de: c.soPklot, para: c.comPucpr }))}
              nomeDe="Só PKLot"
              nomePara="PKLot + PUCPR+"
              formatar={(v) => decimal(v, 3)}
            />
            <p className="border-t border-linha pt-3 text-base leading-snug text-tinta-2">
              Com o <Termo>PUCPR+</Termo>, o F1 passa de 0,92 nos três climas. Os dias de sol são os mais difíceis nos dois modelos.
            </p>
          </div>
        </div>
      </div>
    </Tela>
  );
}
