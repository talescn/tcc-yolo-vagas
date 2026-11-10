import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

// A página é uma apresentação: cada <Tela> ocupa a janela inteira no modo
// palco. Este módulo sabe qual tela está na frente, leva de uma a outra e
// ouve o teclado e o passador de slides.

export interface DefTela {
  id: string;
  /** o que aparece pintado na vaga da navegação: "1", "2"… ou "A", "B" no apêndice */
  marca: string;
  rotulo: string;
  apendice?: boolean;
}

/** Mesma condição do `@custom-variant palco` em index.css. */
export const MODO_PALCO = "(min-width: 60rem) and (min-aspect-ratio: 5/4)";

interface EstadoDeck {
  telas: DefTela[];
  atual: number;
  palco: boolean;
  ir: (indice: number) => void;
}

const Contexto = createContext<EstadoDeck | null>(null);

export function useDeck() {
  const c = useContext(Contexto);
  if (!c) throw new Error("useDeck fora de <Deck>");
  return c;
}

/** `ativa`: a tela está na frente agora. `vista`: já esteve na frente alguma vez. */
export function useTela(id: string) {
  const { telas, atual } = useDeck();
  const ativa = telas[atual]?.id === id;
  const [vista, setVista] = useState(ativa);
  useEffect(() => {
    if (ativa) setVista(true);
  }, [ativa]);
  return { ativa, vista, indice: telas.findIndex((t) => t.id === id) };
}

// Onde o foco está decide se a tecla é da apresentação ou do controle.
const CAMPO = "input, textarea, select, [contenteditable], canvas, [role='slider'], [role='application']";
const CONTROLE = "button, a, summary, [role='radio'], [role='tab'], [role='switch']";

export function Deck({ telas, children }: { telas: DefTela[]; children: ReactNode }) {
  const [atual, setAtual] = useState(0);
  const [palco, setPalco] = useState(() => window.matchMedia(MODO_PALCO).matches);
  const atualRef = useRef(0);
  /** para onde a rolagem está indo; evita que duas teclas seguidas partam da mesma tela */
  const destino = useRef<number | null>(null);
  const prazo = useRef(0);

  useEffect(() => {
    const mq = window.matchMedia(MODO_PALCO);
    const mudar = () => setPalco(mq.matches);
    mq.addEventListener("change", mudar);
    return () => mq.removeEventListener("change", mudar);
  }, []);

  // A tela atual é a que cruza o meio da janela.
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (!e.isIntersecting) continue;
          const i = telas.findIndex((t) => t.id === e.target.id);
          if (i < 0) continue;
          atualRef.current = i;
          if (destino.current === i) destino.current = null;
          setAtual(i);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const t of telas) {
      const el = document.getElementById(t.id);
      if (el) obs.observe(el);
    }
    return () => obs.disconnect();
  }, [telas]);

  // Abrir a página com #tela leva direto a ela (útil se for preciso recarregar no meio da fala).
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id && telas.some((t) => t.id === id)) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [telas]);

  useEffect(() => {
    try {
      window.history.replaceState(null, "", `#${telas[atual].id}`);
    } catch {
      // dentro de um quadro sem permissão para mexer no endereço: segue sem o #
    }
  }, [atual, telas]);

  const ir = useCallback(
    (indice: number) => {
      const alvo = Math.max(0, Math.min(telas.length - 1, indice));
      destino.current = alvo;
      window.clearTimeout(prazo.current);
      prazo.current = window.setTimeout(() => (destino.current = null), 1200);
      const reduzir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      document.getElementById(telas[alvo].id)?.scrollIntoView({ behavior: reduzir ? "auto" : "smooth", block: "start" });
    },
    [telas],
  );

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const alvo = e.target instanceof Element ? e.target : null;
      if (alvo?.closest(CAMPO)) return;
      const noTrilho = !!alvo?.closest("[data-trilho]");
      const emControle = !noTrilho && !!alvo?.closest(CONTROLE);
      const base = destino.current ?? atualRef.current;
      let para: number | null = null;

      if (e.key === "PageDown") para = base + 1;
      else if (e.key === "PageUp") para = base - 1;
      else if (e.key === "Escape" && emControle && alvo instanceof HTMLElement) {
        // devolve as setas para a apresentação
        alvo.blur();
        return;
      } else if (!emControle && window.matchMedia(MODO_PALCO).matches) {
        if (e.key === "ArrowRight" || e.key === "ArrowDown") para = base + 1;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") para = base - 1;
        else if (e.key === " ") para = base + (e.shiftKey ? -1 : 1);
        else if (e.key === "Home") para = 0;
        else if (e.key === "End") para = telas.length - 1;
        else if (/^[0-9]$/.test(e.key)) {
          const n = e.key === "0" ? 10 : Number(e.key);
          if (n <= telas.length) para = n - 1;
        }
      }
      if (para === null) return;
      e.preventDefault();
      ir(para);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [ir, telas]);

  const valor = useMemo(() => ({ telas, atual, palco, ir }), [telas, atual, palco, ir]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
