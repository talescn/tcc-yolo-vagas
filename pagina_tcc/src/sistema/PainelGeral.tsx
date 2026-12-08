import { useEffect, useRef, useState } from "react";
import {
  ArrowClockwiseIcon,
  CircleNotchIcon,
  GearSixIcon,
  InfoIcon,
  LinkSimpleIcon,
  MonitorPlayIcon,
  VideoCameraIcon,
  WifiSlashIcon,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { desenharCena } from "@/componentes/teste/desenho";
import { EXEMPLOS } from "@/componentes/teste/exemplos";
import { caixaDe, type Poligono } from "@/componentes/teste/geometria";
import { carregarImagem, urlDoExemplo, type AnaliseAvulsa, type Detector } from "@/componentes/teste/useDetector";
import { inteiro, porcento } from "@/lib/formato";
import { cn } from "@/lib/utils";
import type { Retangulo } from "@/rede";

import { descreverFonte, type Camera, type Estacionamento } from "./cameras";
import { quadroDeVideo } from "./miniatura";

// Painel geral: todas as câmeras do estacionamento de uma vez. Cada câmera com
// imagem disponível passa pela mesma rede (uma de cada vez) e o painel soma as
// vagas livres e ocupadas de todas.

export interface ArquivoDoPainel {
  id: string;
  arquivo: File;
  tipo: "imagem" | "video";
  vagas: Poligono[];
}

type Resultado =
  | { estado: "analisando" }
  | { estado: "ok"; carros: number; vagas: number; ocupadas: number; imagem: string; ms: number }
  | { estado: "sem-conexao"; mensagem: string }
  | { estado: "ao-vivo" }
  | { estado: "sem-rede" };

interface Imagem {
  fonte: CanvasImageSource;
  largura: number;
  altura: number;
  poligonos: Poligono[];
  retangulos: Retangulo[];
  liberar?: () => void;
}

async function imagemDaCamera(c: Camera, arquivos: ArquivoDoPainel[]): Promise<Imagem | Resultado> {
  const f = c.fonte;
  if (f.tipo === "aparelho") return { estado: "ao-vivo" };
  if (f.tipo === "exemplo") {
    const ex = EXEMPLOS.find((e) => e.id === f.exemplo);
    if (!ex) return { estado: "sem-conexao", mensagem: "Exemplo não encontrado." };
    if (ex.tipo === "video") return { estado: "sem-conexao", mensagem: "O dia inteiro é um vídeo: abra no monitor." };
    const img = await carregarImagem(await urlDoExemplo(ex));
    return { fonte: img, largura: img.naturalWidth, altura: img.naturalHeight, poligonos: ex.poligonos, retangulos: ex.vagas };
  }
  if (f.tipo === "arquivo") {
    const a = arquivos.find((x) => x.id === f.item);
    if (!a) return { estado: "sem-conexao", mensagem: "O arquivo desta câmera não está mais aberto. Envie de novo em Meus arquivos." };
    const retangulos = a.vagas.map(caixaDe);
    if (a.tipo === "video") {
      const q = await quadroDeVideo(a.arquivo);
      if (!q) return { estado: "sem-conexao", mensagem: "Não foi possível ler o vídeo." };
      return { fonte: q, largura: q.width, altura: q.height, poligonos: a.vagas, retangulos };
    }
    const url = URL.createObjectURL(a.arquivo);
    const img = await carregarImagem(url);
    return { fonte: img, largura: img.naturalWidth, altura: img.naturalHeight, poligonos: a.vagas, retangulos, liberar: () => URL.revokeObjectURL(url) };
  }
  // link
  if (/^rtsps?:/i.test(f.url))
    return { estado: "sem-conexao", mensagem: "RTSP precisa de um servidor que converta o fluxo para o navegador (HLS, WebRTC ou MJPEG)." };
  if (/\.(mp4|m4v|webm|mov|ogv|m3u8)(\?|#|$)/i.test(f.url)) return { estado: "sem-conexao", mensagem: "Vídeo por link: abra no monitor para analisar." };
  try {
    const img = await carregarImagem(f.url, true);
    const vagas = c.vagas ?? [];
    return { fonte: img, largura: img.naturalWidth, altura: img.naturalHeight, poligonos: vagas, retangulos: vagas.map(caixaDe) };
  } catch {
    return { estado: "sem-conexao", mensagem: "A câmera não respondeu ou não permite acesso pelo navegador (CORS)." };
  }
}

/** Miniatura com o resultado desenhado (vagas coloridas e caixas dos carros). */
function miniatura(im: Imagem, r: AnaliseAvulsa) {
  const w = 640;
  const h = Math.round((w * im.altura) / im.largura);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  desenharCena(c.getContext("2d")!, w, h, {
    fonte: im.fonte,
    largura: im.largura,
    altura: im.altura,
    deteccoes: r.deteccoes,
    mapa: null,
    grade: 26,
    vagas: im.poligonos,
    estados: r.estados,
    mostrar: { caixas: true, vagas: true, grade: false },
    revelar: 1,
    foco: null,
  });
  return c.toDataURL("image/jpeg", 0.82);
}

const horaAgora = (d: Date) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }).replace(":", "h");

export function PainelGeral({
  d,
  estacionamento,
  arquivos,
  ativo,
  onAbrir,
  onGerenciar,
}: {
  d: Detector;
  estacionamento: Estacionamento;
  arquivos: ArquivoDoPainel[];
  ativo: boolean;
  onAbrir: (c: Camera) => void;
  onGerenciar: () => void;
}) {
  const [resultados, setResultados] = useState<Record<string, Resultado>>({});
  const [quando, setQuando] = useState<Date | null>(null);
  const [rodada, setRodada] = useState(0);
  const pronto = d.motor.fase === "pronto";
  const { analisarAvulso } = d;
  const geracao = useRef(0);

  // o que muda o resultado: câmeras, vagas marcadas, limiar e a rede
  const chave = JSON.stringify([
    estacionamento.cameras.map((c) => [c.id, c.fonte, c.vagas?.length ?? 0]),
    arquivos.map((a) => [a.id, a.vagas.length]),
    d.limiar,
    pronto,
    rodada,
  ]);

  useEffect(() => {
    if (!ativo) return;
    const minha = ++geracao.current;
    const cams = estacionamento.cameras;
    setResultados((r) => Object.fromEntries(cams.map((c) => [c.id, r[c.id]?.estado === "ok" ? r[c.id] : { estado: "analisando" }])));
    void (async () => {
      for (const c of cams) {
        if (geracao.current !== minha) return;
        let res: Resultado;
        try {
          const im = await imagemDaCamera(c, arquivos);
          if ("estado" in im) res = im;
          else {
            try {
              const r = await analisarAvulso(im.fonte, im.largura, im.altura, im.retangulos);
              if (!r) res = { estado: "sem-rede" };
              else
                res = {
                  estado: "ok",
                  carros: r.deteccoes.length,
                  vagas: r.estados.length,
                  ocupadas: r.estados.filter((e) => e.ocupada).length,
                  imagem: miniatura(im, r),
                  ms: r.ms,
                };
            } finally {
              im.liberar?.();
            }
          }
        } catch (e) {
          res = { estado: "sem-conexao", mensagem: e instanceof Error ? e.message : String(e) };
        }
        if (geracao.current !== minha) return;
        setResultados((atual) => ({ ...atual, [c.id]: res }));
      }
      if (geracao.current === minha) setQuando(new Date());
    })();
    // a chave resume as dependências que importam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ativo, chave]);

  const cams = estacionamento.cameras;
  const oks = cams.map((c) => resultados[c.id]).filter((r): r is Extract<Resultado, { estado: "ok" }> => r?.estado === "ok");
  const vagas = oks.reduce((s, r) => s + r.vagas, 0);
  const ocupadas = oks.reduce((s, r) => s + r.ocupadas, 0);
  const carros = oks.reduce((s, r) => s + r.carros, 0);
  const comVagas = oks.filter((r) => r.vagas > 0).length;
  const online = cams.filter((c) => {
    const r = resultados[c.id];
    return r?.estado === "ok" || r?.estado === "ao-vivo";
  }).length;
  const analisando = cams.some((c) => resultados[c.id]?.estado === "analisando");
  const temExemplo = cams.some((c) => c.fonte.tipo === "exemplo");
  const taxa = vagas ? ocupadas / vagas : 0;

  return (
    <div className="grid content-start gap-6 px-4 py-5 lg:px-8 lg:py-7">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="grid gap-1.5">
          <p className="rotulo-secao">Painel geral</p>
          <h2 className="font-display text-4xl leading-none font-black uppercase">{estacionamento.nome}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[0.875rem] text-tinta-3 tabular-nums">
            {analisando ? "Analisando as câmeras…" : quando ? `Atualizado às ${horaAgora(quando)}` : ""}
          </span>
          <Button variant="outline" size="sm" onClick={() => setRodada((n) => n + 1)} disabled={analisando || !pronto}>
            <ArrowClockwiseIcon weight="bold" className={cn(analisando && "animate-spin")} aria-hidden="true" />
            Atualizar
          </Button>
          <Button variant="outline" size="sm" onClick={onGerenciar}>
            <GearSixIcon weight="bold" aria-hidden="true" />
            Gerenciar câmeras
          </Button>
        </div>
      </div>

      {temExemplo && (
        <p className="flex items-start gap-2.5 rounded-md border-l-4 border-carro bg-carro/10 p-3 text-[0.9375rem] leading-snug">
          <InfoIcon weight="fill" className="mt-0.5 size-4 shrink-0 text-carro" aria-hidden="true" />
          <span>
            Demonstração: as câmeras de exemplo usam fotos reais da câmera UFPR05 do PKLot, tiradas em dias diferentes. Cadastre câmeras por link
            ou envie fotos em <strong className="font-bold">Gerenciar câmeras</strong>.
          </span>
        </p>
      )}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-linha ring-1 ring-linha sm:grid-cols-3 xl:grid-cols-5">
        <Indicador rotulo="Vagas livres" valor={vagas ? inteiro(vagas - ocupadas) : "–"} cor="text-livre" />
        <Indicador rotulo="Ocupadas" valor={vagas ? inteiro(ocupadas) : "–"} cor="text-ocupada" />
        <Indicador rotulo="Ocupação" valor={vagas ? porcento(taxa) : "–"} />
        <Indicador rotulo="Carros encontrados" valor={oks.length ? inteiro(carros) : "–"} cor="text-carro" />
        <Indicador rotulo="Câmeras com imagem" valor={`${online} de ${cams.length}`} />
      </dl>
      {vagas > 0 && (
        <div className="grid gap-1.5">
          <div className="flex h-3 overflow-hidden rounded-full bg-livre/80" aria-hidden="true">
            <div className="bg-ocupada transition-[width] duration-500" style={{ width: `${taxa * 100}%` }} />
          </div>
          <p className="text-[0.875rem] text-tinta-2 tabular-nums">
            {inteiro(vagas)} vagas monitoradas em {comVagas} {comVagas === 1 ? "câmera" : "câmeras"}.
          </p>
        </div>
      )}

      {cams.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-md border-2 border-dashed border-linha-forte p-10 text-center">
          <VideoCameraIcon weight="bold" className="size-8 text-amarelo" aria-hidden="true" />
          <p className="text-lg font-bold">Nenhuma câmera cadastrada</p>
          <Button onClick={onGerenciar}>Adicionar câmeras</Button>
        </div>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-4">
          {cams.map((c) => (
            <CartaoCamera
              key={c.id}
              c={c}
              r={resultados[c.id]}
              detalhe={descreverFonte(c.fonte, (id) => arquivos.find((a) => a.id === id)?.arquivo.name)}
              onAbrir={() => onAbrir(c)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function Indicador({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="flex flex-col-reverse gap-2 bg-piso-2 px-4 py-3.5">
      <dt className="text-[0.875rem] font-semibold text-tinta-2">{rotulo}</dt>
      <dd className={cn("numero text-[2.75rem]", cor)}>{valor}</dd>
    </div>
  );
}

function CartaoCamera({ c, r, detalhe, onAbrir }: { c: Camera; r: Resultado | undefined; detalhe: string; onAbrir: () => void }) {
  const ok = r?.estado === "ok" ? r : null;
  let chip: { texto: string; cor: string };
  if (!r || r.estado === "analisando") chip = { texto: "Analisando", cor: "bg-tinta-3" };
  else if (r.estado === "ok") chip = { texto: "Online", cor: "bg-livre" };
  else if (r.estado === "ao-vivo") chip = { texto: "Ao vivo no monitor", cor: "bg-ocupada" };
  else if (r.estado === "sem-rede") chip = { texto: "Aguardando a rede", cor: "bg-tinta-3" };
  else chip = { texto: "Sem conexão", cor: "bg-ocupada" };
  const taxa = ok && ok.vagas ? ok.ocupadas / ok.vagas : 0;

  return (
    <li className="grid content-start overflow-hidden rounded-md bg-piso-2 ring-1 ring-linha">
      <button type="button" onClick={onAbrir} className="group relative block aspect-video overflow-hidden bg-piso-3 text-left" aria-label={`Abrir ${c.nome} no monitor`}>
        {ok ? (
          <img src={ok.imagem} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        ) : (
          <span className="grid size-full place-items-center p-5 text-center">
            {!r || r.estado === "analisando" || r.estado === "sem-rede" ? (
              <CircleNotchIcon weight="bold" className="size-7 animate-spin text-carro" aria-hidden="true" />
            ) : r.estado === "ao-vivo" ? (
              <span className="grid justify-items-center gap-2 text-[0.875rem] text-tinta-2">
                <VideoCameraIcon weight="bold" className="size-8 text-tinta-3" aria-hidden="true" />
                Abra no monitor para ver ao vivo.
              </span>
            ) : (
              <span className="grid justify-items-center gap-2 text-[0.8125rem] leading-snug text-tinta-2">
                <WifiSlashIcon weight="bold" className="size-8 text-ocupada" aria-hidden="true" />
                {r.estado === "sem-conexao" ? r.mensagem : ""}
              </span>
            )}
          </span>
        )}
        <span className="absolute top-2 left-2 inline-flex items-center gap-1.5 rounded-sm bg-piso/90 px-2 py-1 text-[0.75rem] font-bold">
          <span className={cn("size-2 rounded-full", chip.cor, chip.texto === "Online" && "ponto-ao-vivo")} aria-hidden="true" />
          {chip.texto}
        </span>
      </button>
      <div className="grid gap-3 p-3.5">
        <div className="grid min-w-0 gap-1">
          <h3 className="truncate text-base leading-tight font-bold">
            {c.nome}
            {c.local && <span className="font-normal text-tinta-2"> · {c.local}</span>}
          </h3>
          <p className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-tinta-3">
            {c.fonte.tipo === "link" && <LinkSimpleIcon weight="bold" className="size-3.5 shrink-0" aria-hidden="true" />}
            <span className="truncate">{detalhe}</span>
          </p>
        </div>
        {ok && ok.vagas > 0 ? (
          <div className="grid gap-2">
            <div className="flex items-baseline gap-4">
              <span className="text-[0.875rem] text-tinta-2">
                <span className="numero mr-1.5 text-3xl text-livre">{ok.vagas - ok.ocupadas}</span>livres
              </span>
              <span className="text-[0.875rem] text-tinta-2">
                <span className="numero mr-1.5 text-3xl text-ocupada">{ok.ocupadas}</span>ocupadas
              </span>
              <span className="ml-auto text-[0.875rem] font-semibold tabular-nums">{porcento(taxa)}</span>
            </div>
            <div className="flex h-1.5 overflow-hidden rounded-full bg-livre/80" aria-hidden="true">
              <div className="bg-ocupada" style={{ width: `${taxa * 100}%` }} />
            </div>
          </div>
        ) : ok ? (
          <p className="text-[0.875rem] text-tinta-2">
            <span className="numero mr-1.5 text-2xl text-carro">{ok.carros}</span>carros · sem vagas marcadas
          </p>
        ) : null}
        <Button variant="ghost" size="sm" className="-mx-1 justify-self-start px-2" onClick={onAbrir}>
          <MonitorPlayIcon weight="bold" aria-hidden="true" />
          Abrir no monitor
        </Button>
      </div>
    </li>
  );
}
