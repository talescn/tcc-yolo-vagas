import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { animate, useReducedMotion } from "motion/react";
import { ArrowsHorizontalIcon } from "@phosphor-icons/react";

import { cn } from "@/lib/utils";

// Duas versões da mesma foto, uma de cada lado de uma divisória que a pessoa arrasta.

const limitar = (v: number) => Math.min(100, Math.max(0, v));

export function Divisoria({
  esquerda,
  direita,
  rotuloEsquerda,
  rotuloDireita,
  nome,
  inicial = 50,
  proporcao = "16 / 9",
  varrer,
  className,
}: {
  esquerda: ReactNode;
  direita: ReactNode;
  rotuloEsquerda: ReactNode;
  rotuloDireita: ReactNode;
  /** nome da divisória para leitor de tela */
  nome: string;
  inicial?: number;
  proporcao?: string;
  /** quando vira true, a divisória passeia uma vez pelas duas pontas, para mostrar que se move */
  varrer?: boolean;
  className?: string;
}) {
  const [posicao, setPosicao] = useState(inicial);
  const ref = useRef<HTMLDivElement>(null);
  const arrastando = useRef(false);
  const mexeu = useRef(false);
  const passeio = useRef<{ stop: () => void } | null>(null);
  const reduzir = useReducedMotion();

  useEffect(() => {
    if (!varrer || reduzir || mexeu.current) return;
    const pontos = [inicial, 86, 14, inicial];
    passeio.current = animate(0, 1, {
      duration: 2.8,
      delay: 0.6,
      ease: "easeInOut",
      onUpdate: (t) => {
        const s = t * (pontos.length - 1);
        const i = Math.min(Math.floor(s), pontos.length - 2);
        setPosicao(Math.round(pontos[i] + (pontos[i + 1] - pontos[i]) * (s - i)));
      },
    });
    return () => passeio.current?.stop();
  }, [varrer, reduzir, inicial]);

  const assumir = () => {
    mexeu.current = true;
    passeio.current?.stop();
  };

  const moverPara = (e: PointerEvent<HTMLDivElement>) => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPosicao(Math.round(limitar(((e.clientX - r.left) / r.width) * 100)));
  };

  const teclado = (e: KeyboardEvent<HTMLDivElement>) => {
    let p = posicao;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") p -= e.shiftKey ? 10 : 2;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") p += e.shiftKey ? 10 : 2;
    else if (e.key === "Home") p = 0;
    else if (e.key === "End") p = 100;
    else return;
    e.preventDefault();
    assumir();
    setPosicao(limitar(p));
  };

  return (
    <div
      ref={ref}
      className={cn("relative cursor-ew-resize touch-pan-y overflow-hidden bg-piso-3 select-none", className)}
      style={{ aspectRatio: proporcao }}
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
      <div className="absolute inset-0">{direita}</div>
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - posicao}% 0 0)` }}>
        {esquerda}
      </div>
      <span className="pointer-events-none absolute top-3 left-3 bg-piso/85 px-2.5 py-1 text-[0.9375rem] leading-tight font-bold">{rotuloEsquerda}</span>
      <span className="pointer-events-none absolute top-3 right-3 bg-piso/85 px-2.5 py-1 text-[0.9375rem] leading-tight font-bold">{rotuloDireita}</span>
      <div className="pointer-events-none absolute inset-y-0 w-[3px] -translate-x-1/2 bg-white" style={{ left: `${posicao}%` }}>
        <div
          role="slider"
          tabIndex={0}
          aria-label={nome}
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={posicao}
          aria-valuetext={`${posicao}% da foto mostra o lado esquerdo`}
          onKeyDown={teclado}
          className="pointer-events-auto absolute top-1/2 left-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize place-items-center rounded-full bg-amarelo text-sobre-amarelo ring-2 ring-black/30"
        >
          <ArrowsHorizontalIcon weight="bold" className="size-6" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
