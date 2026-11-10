import { useRef, useState, type PointerEvent } from "react";

import { Slider } from "@/components/ui/slider";
import { Amostra } from "@/componentes/Amostra";
import { LIMIAR } from "@/dados";
import { decimal, inteiro } from "@/lib/formato";
import { cn } from "@/lib/utils";

// Cena vista de cima, em unidades do SVG (600 x 250). A vaga do meio é a vaga V;
// a caixa D do carro detectado é um pouco maior que a vaga, como costuma
// acontecer com câmeras inclinadas.
const V = { x: 244, y: 26, w: 112, h: 196 };
const C = { y: 20, w: 128, h: 204 };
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

/** A regra de ocupação na mão: arraste o carro e veja o IoU cruzar o limiar de 0,30. */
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
    <div className={cn("grid gap-4", className)}>
      <svg
        ref={cenaRef}
        viewBox="0 0 600 250"
        role="img"
        aria-label={`Vaga vista de cima e a caixa de um carro detectado. Área em comum de ${inteiro(r.intersecao)} pixels quadrados.`}
        className="block h-auto w-full cursor-ew-resize touch-pan-y select-none"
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
        <rect x="0" y="0" width="600" height="250" style={{ fill: "var(--piso-2)" }} />
        <path
          d={`M132 ${V.y} V${V.y + V.h} M468 ${V.y} V${V.y + V.h} M132 ${V.y} H244 M356 ${V.y} H468`}
          style={{ fill: "none", stroke: "var(--vaga)", strokeWidth: 6, strokeLinecap: "square", opacity: 0.35 }}
        />
        <rect x={V.x} y={V.y} width={V.w} height={V.h} style={{ fill: "rgb(255 198 26 / 0.12)" }} />
        <path
          d={`M${V.x} ${V.y + V.h} V${V.y} H${V.x + V.w} V${V.y + V.h}`}
          style={{ fill: "none", stroke: "var(--vaga)", strokeWidth: 6, strokeLinecap: "square" }}
        />
        <g transform={`translate(${r.x} ${C.y})`}>
          <rect x="16" y="12" width="96" height="180" rx="24" style={{ fill: "#cfccc2" }} />
          <rect x="25" y="40" width="78" height="36" rx="9" style={{ fill: "#222323" }} />
          <rect x="28" y="140" width="72" height="26" rx="8" style={{ fill: "#222323" }} />
          <rect x="0" y="0" width={C.w} height={C.h} style={{ fill: "none", stroke: "var(--carro)", strokeWidth: 3 }} />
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
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <p className="flex items-baseline gap-3">
          <span className="font-display text-3xl font-extrabold text-tinta-2">IoU</span>
          <output aria-live="polite" className="numero text-7xl text-amarelo">
            {decimal(r.iou)}
          </output>
        </p>
        <div className="grid gap-1.5">
          <p className="flex items-center gap-2.5 text-lg font-bold">
            <Amostra tipo={ocupada ? "ocupada" : "livre"} />
            {ocupada ? "Ocupada: pelo menos 0,30" : "Livre: abaixo de 0,30"}
          </p>
          <p className="text-[0.9375rem] text-tinta-2 tabular-nums">
            interseção {inteiro(r.intersecao)} px² ÷ união {inteiro(r.uniao)} px²
          </p>
          <p className="text-[0.9375rem] text-tinta-2 tabular-nums">cobertura da vaga: {decimal(r.cobertura)}</p>
        </div>
      </div>
    </div>
  );
}
