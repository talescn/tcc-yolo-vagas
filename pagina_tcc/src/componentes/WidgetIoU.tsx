import { useRef, useState, type PointerEvent } from "react";

import { Slider } from "@/components/ui/slider";
import { Amostra } from "@/componentes/Amostra";
import { LIMIAR } from "@/dados";
import { decimal, inteiro } from "@/lib/formato";
import { cn } from "@/lib/utils";

// Cena vista de cima, em unidades do SVG (600 x 280). A vaga do meio é a vaga V;
// a caixa D do carro detectado é um pouco maior que a vaga, como costuma
// acontecer com câmeras inclinadas.
const V = { x: 244, y: 40, w: 112, h: 196 };
const C = { y: 34, w: 128, h: 204 };
const XMIN = 8;
const XMAX = 464;

function calcular(t: number) {
  const x = XMIN + t * (XMAX - XMIN);
  const x1 = Math.max(x, V.x);
  const x2 = Math.min(x + C.w, V.x + V.w);
  const y1 = Math.max(C.y, V.y);
  const y2 = Math.min(C.y + C.h, V.y + V.h);
  const largura = Math.max(0, x2 - x1);
  const altura = Math.max(0, y2 - y1);
  const intersecao = largura * altura;
  const uniao = V.w * V.h + C.w * C.h - intersecao;
  return {
    x,
    caixa: { x: x1, y: y1, largura, altura },
    intersecao,
    uniao,
    iou: intersecao / uniao,
    cobertura: intersecao / (V.w * V.h),
  };
}

export function WidgetIoU({ className }: { className?: string }) {
  const [posicao, setPosicao] = useState(40);
  const cenaRef = useRef<SVGSVGElement>(null);
  const arrastando = useRef(false);
  const r = calcular(posicao / 100);
  const ocupada = r.iou >= LIMIAR;

  const moverPara = (e: PointerEvent<SVGSVGElement>) => {
    const ctm = cenaRef.current?.getScreenCTM();
    if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const t = (p.x - C.w / 2 - XMIN) / (XMAX - XMIN);
    setPosicao(Math.round(Math.min(1, Math.max(0, t)) * 100));
  };

  return (
    <article
      aria-labelledby="iou-titulo"
      className={cn(
        "grid gap-8 rounded-xl border border-white/10 bg-superficie p-6 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-center lg:gap-12 lg:p-10",
        className,
      )}
    >
      <div className="grid gap-5">
        <svg
          ref={cenaRef}
          viewBox="0 0 600 280"
          role="img"
          aria-label={`Vaga vista de cima e a caixa de um carro detectado. Área em comum de ${inteiro(r.intersecao)} pixels quadrados.`}
          className="block h-auto w-full cursor-ew-resize touch-pan-y rounded-lg select-none"
          onPointerDown={(e) => {
            arrastando.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            moverPara(e);
          }}
          onPointerMove={(e) => arrastando.current && moverPara(e)}
          onPointerUp={() => (arrastando.current = false)}
          onPointerCancel={() => (arrastando.current = false)}
        >
          <defs>
            <pattern id="hachura-iou" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="7" style={{ stroke: "#fff", strokeWidth: 2.2, opacity: 0.85 }} />
            </pattern>
          </defs>
          <rect x="0" y="0" width="600" height="280" style={{ fill: "var(--asfalto)" }} />
          <path
            d="M132 40 V236 M468 40 V236 M132 40 H244 M356 40 H468"
            style={{ fill: "none", stroke: "var(--vaga)", strokeWidth: 6, strokeLinecap: "square", opacity: 0.35 }}
          />
          <rect x={V.x} y={V.y} width={V.w} height={V.h} style={{ fill: "rgb(255 198 26 / 0.12)" }} />
          <path
            d={`M${V.x} ${V.y + V.h} V${V.y} H${V.x + V.w} V${V.y + V.h}`}
            style={{ fill: "none", stroke: "var(--vaga)", strokeWidth: 6, strokeLinecap: "square" }}
          />
          <g transform={`translate(${r.x} ${C.y})`}>
            <rect x="16" y="12" width="96" height="180" rx="24" style={{ fill: "#c9ced2" }} />
            <rect x="25" y="40" width="78" height="36" rx="9" style={{ fill: "#1d2226" }} />
            <rect x="28" y="140" width="72" height="26" rx="8" style={{ fill: "#1d2226" }} />
            <rect
              x="0"
              y="0"
              width={C.w}
              height={C.h}
              style={{ fill: "none", stroke: "var(--carro)", strokeWidth: 3, filter: "drop-shadow(0 0 6px rgb(62 230 255 / 0.6))" }}
            />
          </g>
          {r.intersecao > 0 && (
            <rect
              x={r.caixa.x}
              y={r.caixa.y}
              width={r.caixa.largura}
              height={r.caixa.altura}
              style={{ fill: "url(#hachura-iou)", stroke: "#fff", strokeWidth: 1.5 }}
            />
          )}
        </svg>
        <Slider
          rotulo="Posição do carro"
          valorTexto={`IoU ${decimal(r.iou)}, ${ocupada ? "ocupada" : "livre"}`}
          value={[posicao]}
          onValueChange={([v]) => setPosicao(v)}
          min={0}
          max={100}
          step={1}
        />
      </div>

      <div className="grid content-start gap-5">
        <h3 id="iou-titulo" className="text-3xl leading-[1.05] font-black tracking-[-0.03em]">
          Interseção sobre união
        </h3>
        <p className="text-base leading-relaxed text-tinta-2">
          A área em comum entre a vaga (amarelo) e a caixa do carro (ciano), dividida pela área que as duas cobrem juntas. Arraste o carro.
        </p>
        <p className="flex items-baseline gap-3">
          <span className="text-2xl font-black text-tinta-2">IoU</span>
          <output aria-live="polite" className="text-7xl leading-none font-black tracking-[-0.04em] text-amarelo tabular-nums">
            {decimal(r.iou)}
          </output>
        </p>
        <p className="flex items-center gap-2.5 text-base font-bold">
          <Amostra tipo={ocupada ? "ocupada" : "livre"} />
          {ocupada ? "Ocupada: o IoU é pelo menos 0,30." : "Livre: o IoU fica abaixo de 0,30."}
        </p>
        <dl className="grid grid-cols-[auto_auto] justify-start gap-x-8 gap-y-1 text-[0.9375rem] tabular-nums">
          <dt className="text-tinta-2">Interseção</dt>
          <dd className="text-right font-semibold">{inteiro(r.intersecao)} px²</dd>
          <dt className="text-tinta-2">União</dt>
          <dd className="text-right font-semibold">{inteiro(r.uniao)} px²</dd>
          <dt className="text-tinta-2">Cobertura da vaga</dt>
          <dd className="text-right font-semibold">{decimal(r.cobertura)}</dd>
        </dl>
        <p className="text-sm leading-relaxed text-tinta-3">
          Equação 6 do texto. Como a caixa costuma ser maior que a vaga, o texto também define a cobertura, a fração da vaga que a caixa
          cobre (Equação 7).
        </p>
      </div>
    </article>
  );
}
