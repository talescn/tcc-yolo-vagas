import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";
import { ArrowsHorizontalIcon } from "@phosphor-icons/react";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Slider } from "@/components/ui/slider";
import { CabecalhoSecao, Conteiner } from "@/componentes/Conteiner";
import { Termo } from "@/componentes/Termo";
import { dados } from "@/dados";
import { dataHora, porcento } from "@/lib/formato";

const SOMBRA = { filter: "drop-shadow(0 0 1px rgb(0 0 0 / 0.85))" };

// Varredura única quando o comparador entra na tela: mostra que a divisória
// se move e passa pelas duas pontas da foto antes de voltar.
const VARREDURA = [40, 88, 12, 40];
const naVarredura = (t: number) => {
  const s = t * (VARREDURA.length - 1);
  const i = Math.min(Math.floor(s), VARREDURA.length - 2);
  return VARREDURA[i] + (VARREDURA[i + 1] - VARREDURA[i]) * (s - i);
};

function Comparador() {
  const c = dados.comparacao;
  // 40%: as fileiras de cima, sem vagas anotadas, aparecem dos dois lados da divisória
  const [posicao, setPosicao] = useState(40);
  const figRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const arrastando = useRef(false);
  const mexeu = useRef(false);
  const varredura = useRef<{ stop: () => void } | null>(null);
  const visivel = useInView(figRef, { once: true, amount: 0.6 });
  const reduzir = useReducedMotion();
  const corte = (posicao / 100) * 1280;

  useEffect(() => {
    if (!visivel || reduzir || mexeu.current) return;
    varredura.current = animate(0, 1, {
      duration: 2.8,
      ease: "easeInOut",
      onUpdate: (t) => setPosicao(Math.round(naVarredura(t))),
    });
    return () => varredura.current?.stop();
  }, [visivel, reduzir]);

  const assumir = () => {
    mexeu.current = true;
    varredura.current?.stop();
  };

  const moverPara = (e: PointerEvent<SVGSVGElement>) => {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    setPosicao(Math.round(Math.min(100, Math.max(0, (p.x / 1280) * 100))));
  };

  // as caixas não mudam com a divisória; só o recorte muda
  const vagas = useMemo(
    () => c.vagas.map((b, i) => <rect key={i} className="cmp-vaga" x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} />),
    [c],
  );
  const carrosV1 = useMemo(
    () => c.v1.map((b, i) => <rect key={i} className="cmp-carro" x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} />),
    [c],
  );
  const carrosV2 = useMemo(
    () => c.v2.map((b, i) => <rect key={i} className="cmp-carro" x={b[0]} y={b[1]} width={b[2] - b[0]} height={b[3] - b[1]} />),
    [c],
  );

  return (
    <figure ref={figRef} className="grid gap-6">
      <div className="grid grid-cols-2 items-end gap-6">
        <p className="grid gap-1">
          <span className="text-sm font-bold text-tinta-2">Versão 1</span>
          <span className="text-6xl leading-none font-black tracking-[-0.04em] text-tinta-2 sm:text-7xl lg:text-8xl">{c.v1.length}</span>
          <span className="text-sm leading-snug text-tinta-2">carros encontrados, todos dentro de vagas anotadas</span>
        </p>
        <p className="grid justify-items-end gap-1 text-right">
          <span className="text-sm font-bold text-carro">Versão 2</span>
          <span className="text-6xl leading-none font-black tracking-[-0.04em] text-carro sm:text-7xl lg:text-8xl">{c.v2.length}</span>
          <span className="text-sm leading-snug text-tinta-2">carros encontrados, 103 fora das vagas anotadas</span>
        </p>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-xl bg-[#2a2f33] ring-1 ring-white/10 shadow-[0_30px_80px_rgb(0_0_0/0.5)]">
        <img
          src={c.src}
          width={1280}
          height={720}
          loading="lazy"
          decoding="async"
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
        <svg
          ref={svgRef}
          viewBox="0 0 1280 720"
          role="img"
          aria-labelledby="comparacao-desc"
          className="absolute inset-0 size-full cursor-ew-resize touch-pan-y select-none"
          onPointerDown={(e) => {
            assumir();
            arrastando.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            moverPara(e);
          }}
          onPointerMove={(e) => arrastando.current && moverPara(e)}
          onPointerUp={() => (arrastando.current = false)}
          onPointerCancel={() => (arrastando.current = false)}
        >
          <desc id="comparacao-desc">
            A mesma foto do estacionamento da PUCPR. À esquerda da divisória, os carros encontrados pela versão 1; à direita, os da
            versão 2. A versão 1 só marca carros dentro das vagas anotadas; a versão 2 marca quase todos os carros da foto.
          </desc>
          <defs>
            <clipPath id="corte-v1">
              <rect x="0" y="0" width={corte} height="720" />
            </clipPath>
            <clipPath id="corte-v2">
              <rect x={corte} y="0" width={1280 - corte} height="720" />
            </clipPath>
          </defs>
          <rect x="0" y="0" width={corte} height="720" style={{ fill: "rgb(19 23 26 / 0.3)" }} />
          <g style={SOMBRA}>{vagas}</g>
          <g clipPath="url(#corte-v1)" style={SOMBRA}>
            {carrosV1}
          </g>
          <g clipPath="url(#corte-v2)" style={SOMBRA}>
            {carrosV2}
          </g>
          <line x1={corte} x2={corte} y1="0" y2="720" vectorEffect="non-scaling-stroke" style={{ stroke: "#fff", strokeWidth: 3 }} />
          <g transform={`translate(${corte} 360)`}>
            <circle r="32" style={{ fill: "var(--amarelo)", stroke: "rgb(0 0 0 / 0.35)", strokeWidth: 2 }} />
            <ArrowsHorizontalIcon x={-19} y={-19} size={38} weight="bold" color="#15191c" aria-hidden="true" />
          </g>
        </svg>
      </div>
      <Slider
        rotulo="Divisória entre a versão 1 e a versão 2"
        valorTexto={`${posicao}% da foto mostra a versão 1`}
        value={[posicao]}
        onValueChange={([v]) => {
          assumir();
          setPosicao(v);
        }}
        min={0}
        max={100}
        step={1}
      />
      <figcaption className="text-sm leading-relaxed text-tinta-2">
        A mesma foto da <Termo>PUCPR</Termo> ({dataHora(c.quando)}, dia de chuva) nas duas versões. Em amarelo, as 100 vagas anotadas no{" "}
        <Termo>PKLot</Termo>; em ciano, os carros encontrados. Arraste a divisória para comparar.
      </figcaption>
    </figure>
  );
}

const TESTES = [
  { rotulo: "Carro colado numa vaga livre", v1: 0.742, v2: 0.962 },
  { rotulo: "O mesmo carro colado fora de vaga", v1: 0.007, v2: 0.847 },
  { rotulo: "Foto deslocada 40 pixels", v1: 0.245, v2: 0.972 },
];

/** Rótulo sobre o ponto, sem vazar pela borda do gráfico. */
const ancora = (v: number) => (v < 0.06 ? "0%" : v > 0.94 ? "-100%" : "-50%");

function Intervencao() {
  return (
    <figure aria-labelledby="intervencao-titulo" className="grid content-start gap-6">
      <div className="grid gap-2">
        <h3 id="intervencao-titulo" className="text-3xl leading-[1.05] font-black tracking-[-0.03em]">
          Carros reencontrados nos testes
        </h3>
        <ul className="flex gap-5 text-sm text-tinta-2" aria-label="Legenda">
          <li className="inline-flex items-center gap-2">
            <span className="size-3 rounded-full border-2 border-tinta-2 bg-asfalto" aria-hidden="true" />
            Versão 1
          </li>
          <li className="inline-flex items-center gap-2">
            <span className="size-3 rounded-full bg-amarelo" aria-hidden="true" />
            Versão 2
          </li>
        </ul>
      </div>

      <ul className="grid gap-6">
        {TESTES.map((t) => (
          <li key={t.rotulo} className="grid gap-1">
            <p className="text-base font-bold">
              {t.rotulo}
              <span className="sr-only">
                : versão 1, {porcento(t.v1)}; versão 2, {porcento(t.v2)}
              </span>
            </p>
            <div className="relative h-12" aria-hidden="true">
              {[0, 0.5, 1].map((g) => (
                <span key={g} className="absolute top-1 bottom-5 w-px bg-linha" style={{ left: `${g * 100}%` }} />
              ))}
              <span
                className="absolute top-[18px] h-1 rounded-full bg-[linear-gradient(90deg,var(--tinta-3),var(--amarelo))]"
                style={{ left: `${t.v1 * 100}%`, width: `${(t.v2 - t.v1) * 100}%` }}
              />
              <span
                className="absolute top-[12px] size-4 -translate-x-1/2 rounded-full border-2 border-tinta-2 bg-asfalto"
                style={{ left: `${t.v1 * 100}%` }}
              />
              <span
                className="absolute top-[12px] size-4 -translate-x-1/2 rounded-full bg-amarelo shadow-[0_0_14px_rgb(247_194_27/0.6)]"
                style={{ left: `${t.v2 * 100}%` }}
              />
              <span
                className="absolute top-8 text-xs text-tinta-2 tabular-nums"
                style={{ left: `${t.v1 * 100}%`, translate: `${ancora(t.v1)} 0` }}
              >
                {porcento(t.v1)}
              </span>
              <span
                className="absolute top-8 text-xs font-bold text-amarelo tabular-nums"
                style={{ left: `${t.v2 * 100}%`, translate: `${ancora(t.v2)} 0` }}
              >
                {porcento(t.v2)}
              </span>
            </div>
          </li>
        ))}
      </ul>

      <figcaption className="text-sm leading-relaxed text-tinta-2">
        300 fotos de teste. A versão 1 foi avaliada no teste de chuva, com as câmeras do treino; a versão 2, na câmera{" "}
        <Termo>UFPR05</Termo>, que ficou fora do treino. Com a foto deslocada, a versão 1 caiu de 58,2% para 24,5%; a versão 2 foi de
        96,3% para 97,2%.
      </figcaption>
    </figure>
  );
}

const MUDANCAS = [
  {
    titulo: "Rótulos só dentro das vagas",
    texto:
      "O PKLot anota vagas, não carros. Na versão 1, todo carro parado em corredor ou em fileira sem anotação era ensinado como “não é carro”. Na versão 2, a rede só recebe esse sinal dentro das vagas.",
  },
  {
    titulo: "Aumento de dados",
    texto: "Zoom, recortes, rotações e variações de cor fazem a posição na imagem deixar de ser pista.",
  },
  {
    titulo: "Grade mais fina",
    texto: "De 13 × 13 para 26 × 26 células. Na grade antiga, 44% dos carros da PUCPR se perdiam por dividir a célula com outro carro.",
  },
  {
    titulo: "Âncoras medidas",
    texto: "Calculadas por k-means sobre as caixas de treino, em vez de estimadas à mão.",
  },
  {
    titulo: "Validação sem espiar o teste",
    texto: "O melhor modelo é escolhido com dias separados das próprias câmeras de treino, nunca com fotos de teste.",
  },
];

export function Decoreba() {
  return (
    <section id="o-que-deu-errado" aria-labelledby="errado-titulo" className="bg-asfalto-2 py-20 lg:py-28">
      <Conteiner className="grid gap-16 lg:gap-20">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
          <CabecalhoSecao id="errado-titulo" titulo="O modelo que decorou as vagas">
            <p>
              A primeira versão chegou a 90,66% de mAP no teste com fotos de chuva. Só que as câmeras do <Termo>PKLot</Termo> são fixas, e
              aquele teste repetia as câmeras e as vagas do treino.
            </p>
            <p>
              Para checar, o grupo copiou carros que a rede encontrava e os colou em outros pontos da foto. Fora de qualquer vaga, a versão 1
              quase nunca achava o carro: tinha aprendido um atalho, e carro era o que estivesse numa vaga conhecida (Geirhos et al., 2020).
            </p>
          </CabecalhoSecao>
          <div className="grid gap-3 rounded-xl border border-white/10 bg-superficie p-6 lg:p-8">
            <p className="text-sm font-bold text-tinta-2">Carro colado fora de qualquer vaga, encontrado em</p>
            <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="text-5xl font-black tracking-[-0.04em] text-tinta-2 line-through decoration-tinta-3 decoration-4 sm:text-6xl">
                0,7%
              </span>
              <span className="text-5xl font-black tracking-[-0.04em] text-amarelo sm:text-7xl">84,7%</span>
            </p>
            <p className="text-sm text-tinta-2">da versão 1 para a versão 2</p>
          </div>
        </div>

        <Comparador />

        <div className="grid gap-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-20">
          <Intervencao />
          <div className="grid content-start gap-4">
            <h3 className="text-3xl leading-[1.05] font-black tracking-[-0.03em]">O que mudou na versão 2</h3>
            <Accordion type="single" collapsible className="border-t border-white/10">
              {MUDANCAS.map((m) => (
                <AccordionItem key={m.titulo} value={m.titulo} className="border-white/10">
                  <AccordionTrigger nivel={4} className="text-lg">
                    {m.titulo}
                  </AccordionTrigger>
                  <AccordionContent className="text-base text-tinta-2">{m.texto}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </div>
      </Conteiner>
    </section>
  );
}
