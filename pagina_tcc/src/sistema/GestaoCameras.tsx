import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowCounterClockwiseIcon,
  CheckCircleIcon,
  CircleNotchIcon,
  DeviceMobileCameraIcon,
  FileImageIcon,
  ImagesIcon,
  LinkSimpleIcon,
  MonitorPlayIcon,
  PencilSimpleIcon,
  PlusIcon,
  SquaresFourIcon,
  TrashIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { EXEMPLOS } from "@/componentes/teste/exemplos";
import { carregarImagem } from "@/componentes/teste/useDetector";
import { cn } from "@/lib/utils";

import { ESTACIONAMENTO_INICIAL, NOME_TIPO, descreverFonte, novoId, type Camera, type Estacionamento, type FonteCamera } from "./cameras";

// Gestão das câmeras do estacionamento: cadastrar várias (por link de câmera
// IP, exemplo, arquivo enviado ou a câmera deste aparelho), editar, remover e
// testar a conexão.

export interface ArquivoDaGestao {
  id: string;
  nome: string;
}

const ICONE: Record<FonteCamera["tipo"], ReactNode> = {
  link: <LinkSimpleIcon weight="bold" aria-hidden="true" />,
  exemplo: <ImagesIcon weight="bold" aria-hidden="true" />,
  arquivo: <FileImageIcon weight="bold" aria-hidden="true" />,
  aparelho: <DeviceMobileCameraIcon weight="bold" aria-hidden="true" />,
};

const CAMPO =
  "h-11 w-full rounded-md border border-input bg-piso px-3 text-[0.9375rem] text-tinta placeholder:text-tinta-3 focus-visible:border-amarelo focus-visible:outline-none";

type Teste = { estado: "testando" } | { estado: "ok"; texto: string } | { estado: "falha"; texto: string } | null;

async function testarLink(url: string): Promise<Exclude<Teste, null | { estado: "testando" }>> {
  const u = url.trim();
  if (/^rtsps?:/i.test(u))
    return {
      estado: "falha",
      texto: "Link RTSP salvo, mas o navegador não abre RTSP direto: na instalação real, um servidor converte o fluxo para HLS, WebRTC ou MJPEG.",
    };
  if (!/^https?:\/\//i.test(u)) return { estado: "falha", texto: "O link precisa começar com rtsp://, http:// ou https://." };
  if (/\.(mp4|m4v|webm|mov|ogv|m3u8)(\?|#|$)/i.test(u)) return { estado: "ok", texto: "Link de vídeo: abra no monitor para conectar." };
  try {
    const img = await carregarImagem(u, true);
    return { estado: "ok", texto: `Conectou: imagem de ${img.naturalWidth} × ${img.naturalHeight}.` };
  } catch {
    return { estado: "falha", texto: "Sem resposta. A câmera precisa estar acessível nesta rede e permitir acesso pelo navegador (CORS)." };
  }
}

export function GestaoCameras({
  estacionamento,
  arquivos,
  onMudar,
  onAbrir,
  onPainel,
  onEnviarArquivo,
}: {
  estacionamento: Estacionamento;
  arquivos: ArquivoDaGestao[];
  onMudar: (e: Estacionamento) => void;
  onAbrir: (c: Camera) => void;
  onPainel: () => void;
  onEnviarArquivo: () => void;
}) {
  const [editando, setEditando] = useState<Camera | null>(null);
  const [testes, setTestes] = useState<Record<string, Teste>>({});
  const nomeArquivo = (id: string) => arquivos.find((a) => a.id === id)?.nome;
  const cams = estacionamento.cameras;

  const salvar = (c: Camera) => {
    const existe = cams.some((x) => x.id === c.id);
    onMudar({ ...estacionamento, cameras: existe ? cams.map((x) => (x.id === c.id ? c : x)) : [...cams, c] });
    setEditando(null);
  };

  const remover = (c: Camera) => onMudar({ ...estacionamento, cameras: cams.filter((x) => x.id !== c.id) });

  const testar = async (c: Camera) => {
    if (c.fonte.tipo !== "link") return;
    setTestes((t) => ({ ...t, [c.id]: { estado: "testando" } }));
    const r = await testarLink(c.fonte.url);
    setTestes((t) => ({ ...t, [c.id]: r }));
  };

  const nova = (): Camera => ({ id: novoId(), nome: `Câmera ${String(cams.length + 1).padStart(2, "0")}`, local: "", fonte: { tipo: "link", url: "" } });

  return (
    <div className="grid content-start gap-6 px-4 py-5 lg:px-8 lg:py-7">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="grid gap-1.5">
          <p className="rotulo-secao">Gestão de câmeras</p>
          <h2 className="font-display text-4xl leading-none font-black uppercase">Câmeras do estacionamento</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onPainel}>
            <SquaresFourIcon weight="bold" aria-hidden="true" />
            Ver painel geral
          </Button>
          <Button size="sm" onClick={() => setEditando(nova())} disabled={!!editando}>
            <PlusIcon weight="bold" aria-hidden="true" />
            Adicionar câmera
          </Button>
        </div>
      </div>

      <label className="grid max-w-xl gap-1.5">
        <span className="text-[0.875rem] font-semibold text-tinta-2">Nome do estacionamento</span>
        <input className={CAMPO} value={estacionamento.nome} onChange={(e) => onMudar({ ...estacionamento, nome: e.target.value })} />
      </label>

      {editando && (
        <Formulario
          key={editando.id}
          inicial={editando}
          novo={!cams.some((c) => c.id === editando.id)}
          arquivos={arquivos}
          onSalvar={salvar}
          onCancelar={() => setEditando(null)}
          onEnviarArquivo={onEnviarArquivo}
        />
      )}

      <section className="grid gap-3" aria-labelledby="lista-cameras">
        <div className="flex items-center justify-between gap-3">
          <h3 id="lista-cameras" className="rotulo-secao">
            {cams.length} {cams.length === 1 ? "câmera cadastrada" : "câmeras cadastradas"}
          </h3>
          <button
            type="button"
            className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-tinta-3 hover:text-tinta"
            onClick={() => onMudar(ESTACIONAMENTO_INICIAL)}
          >
            <ArrowCounterClockwiseIcon weight="bold" className="size-3.5" aria-hidden="true" />
            Restaurar a demonstração
          </button>
        </div>
        {cams.length === 0 ? (
          <p className="rounded-md border-2 border-dashed border-linha-forte p-6 text-center text-tinta-2">Nenhuma câmera cadastrada ainda.</p>
        ) : (
          <ul className="grid gap-2">
            {cams.map((c) => {
              const t = testes[c.id];
              return (
                <li key={c.id} className="grid gap-3 rounded-md bg-piso-2 p-3.5 ring-1 ring-linha sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-md bg-piso-3 text-amarelo [&_svg]:size-5">{ICONE[c.fonte.tipo]}</span>
                    <div className="grid min-w-0 gap-1">
                      <p className="truncate font-bold">
                        {c.nome}
                        {c.local && <span className="font-normal text-tinta-2"> · {c.local}</span>}
                      </p>
                      <p className="truncate text-[0.8125rem] text-tinta-3">
                        {NOME_TIPO[c.fonte.tipo]} · {descreverFonte(c.fonte, nomeArquivo)}
                      </p>
                      {t && t.estado !== "testando" && (
                        <p className={cn("flex items-start gap-1.5 text-[0.8125rem] leading-snug", t.estado === "ok" ? "text-livre" : "text-ocupada")}>
                          {t.estado === "ok" ? (
                            <CheckCircleIcon weight="fill" className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <WarningCircleIcon weight="fill" className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {t.texto}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 sm:justify-end">
                    {c.fonte.tipo === "link" && (
                      <Button variant="ghost" size="sm" onClick={() => void testar(c)} disabled={t?.estado === "testando"}>
                        {t?.estado === "testando" ? (
                          <CircleNotchIcon weight="bold" className="animate-spin" aria-hidden="true" />
                        ) : (
                          <LinkSimpleIcon weight="bold" aria-hidden="true" />
                        )}
                        Testar
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => onAbrir(c)}>
                      <MonitorPlayIcon weight="bold" aria-hidden="true" />
                      Abrir
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditando(c)} disabled={!!editando} aria-label={`Editar ${c.nome}`}>
                      <PencilSimpleIcon weight="bold" aria-hidden="true" />
                      Editar
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => remover(c)} aria-label={`Remover ${c.nome}`}>
                      <TrashIcon weight="bold" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-[0.8125rem] leading-snug text-tinta-3">
          O cadastro fica guardado neste navegador. Câmeras que usam um arquivo enviado valem só enquanto a página estiver aberta.
        </p>
      </section>
    </div>
  );
}

function Formulario({
  inicial,
  novo,
  arquivos,
  onSalvar,
  onCancelar,
  onEnviarArquivo,
}: {
  inicial: Camera;
  novo: boolean;
  arquivos: ArquivoDaGestao[];
  onSalvar: (c: Camera) => void;
  onCancelar: () => void;
  onEnviarArquivo: () => void;
}) {
  const [nome, setNome] = useState(inicial.nome);
  const [local, setLocal] = useState(inicial.local);
  const [tipo, setTipo] = useState<FonteCamera["tipo"]>(inicial.fonte.tipo);
  const [url, setUrl] = useState(inicial.fonte.tipo === "link" ? inicial.fonte.url : "");
  const [exemplo, setExemplo] = useState(inicial.fonte.tipo === "exemplo" ? inicial.fonte.exemplo : "sol");
  const [escolhido, setItem] = useState(inicial.fonte.tipo === "arquivo" ? inicial.fonte.item : "");
  // um arquivo enviado com o formulário aberto já vem escolhido
  const item = escolhido || arquivos[0]?.id || "";
  const [teste, setTeste] = useState<Teste>(null);

  const fonte: FonteCamera | null =
    tipo === "link"
      ? url.trim()
        ? { tipo, url: url.trim() }
        : null
      : tipo === "exemplo"
        ? { tipo, exemplo }
        : tipo === "arquivo"
          ? item
            ? { tipo, item }
            : null
          : { tipo: "aparelho" };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!fonte || !nome.trim()) return;
    onSalvar({ ...inicial, nome: nome.trim(), local: local.trim(), fonte, vagas: fonte.tipo === "link" ? inicial.vagas : undefined });
  };

  return (
    <form onSubmit={enviar} className="grid gap-4 rounded-md border border-amarelo/60 bg-piso-2 p-4 lg:p-5">
      <h3 className="text-lg font-bold">{novo ? "Nova câmera" : `Editar ${inicial.nome}`}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5">
          <span className="text-[0.875rem] font-semibold text-tinta-2">Nome</span>
          <input className={CAMPO} value={nome} onChange={(e) => setNome(e.target.value)} required />
        </label>
        <label className="grid gap-1.5">
          <span className="text-[0.875rem] font-semibold text-tinta-2">Local</span>
          <input className={CAMPO} value={local} onChange={(e) => setLocal(e.target.value)} placeholder="Ex.: Bloco B, 2º andar, entrada norte" />
        </label>
      </div>

      <div className="grid gap-1.5">
        <span id="tipo-fonte" className="text-[0.875rem] font-semibold text-tinta-2">
          De onde vem a imagem
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-labelledby="tipo-fonte"
          value={tipo}
          onValueChange={(v) => {
            if (!v) return;
            setTipo(v as FonteCamera["tipo"]);
            setTeste(null);
          }}
          className="flex-wrap"
        >
          {(["link", "exemplo", "arquivo", "aparelho"] as const).map((t) => (
            <ToggleGroupItem key={t} value={t}>
              {ICONE[t]}
              {NOME_TIPO[t]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      {tipo === "link" && (
        <div className="grid gap-1.5">
          <label htmlFor="link-camera" className="text-[0.875rem] font-semibold text-tinta-2">
            Link ou endereço da câmera ao vivo
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="link-camera"
              className={cn(CAMPO, "min-w-0 flex-1 font-mono text-[0.875rem]")}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setTeste(null);
              }}
              placeholder="rtsp://usuario:senha@192.168.0.10:554/stream1"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!url.trim() || teste?.estado === "testando"}
              onClick={async () => {
                setTeste({ estado: "testando" });
                setTeste(await testarLink(url));
              }}
            >
              {teste?.estado === "testando" ? <CircleNotchIcon weight="bold" className="animate-spin" aria-hidden="true" /> : <LinkSimpleIcon weight="bold" aria-hidden="true" />}
              Testar conexão
            </Button>
          </div>
          {teste && teste.estado !== "testando" && (
            <p className={cn("text-[0.875rem] leading-snug", teste.estado === "ok" ? "text-livre" : "text-ocupada")}>{teste.texto}</p>
          )}
          <p className="text-[0.8125rem] leading-snug text-tinta-3">
            Aceita RTSP (o padrão das câmeras IP), um link http de foto (snapshot ou MJPEG) ou de vídeo. Exemplos:{" "}
            <code className="font-mono">http://192.168.0.10/snapshot.jpg</code>, <code className="font-mono">https://camera.exemplo.com/video.mp4</code>.
          </p>
        </div>
      )}

      {tipo === "exemplo" && (
        <label className="grid max-w-sm gap-1.5">
          <span className="text-[0.875rem] font-semibold text-tinta-2">Exemplo da câmera UFPR05</span>
          <select className={CAMPO} value={exemplo} onChange={(e) => setExemplo(e.target.value)}>
            {EXEMPLOS.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.id === "dia" ? "Dia inteiro (vídeo)" : ex.rotulo} · {ex.detalhe}
              </option>
            ))}
          </select>
        </label>
      )}

      {tipo === "arquivo" &&
        (arquivos.length ? (
          <label className="grid max-w-md gap-1.5">
            <span className="text-[0.875rem] font-semibold text-tinta-2">Arquivo enviado</span>
            <select className={CAMPO} value={item} onChange={(e) => setItem(e.target.value)}>
              {arquivos.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-[0.9375rem] text-tinta-2">Nenhum arquivo enviado ainda.</p>
            <Button type="button" variant="outline" size="sm" onClick={onEnviarArquivo}>
              <UploadSimpleIcon weight="bold" aria-hidden="true" />
              Enviar fotos ou vídeos
            </Button>
          </div>
        ))}

      {tipo === "aparelho" && (
        <p className="text-[0.9375rem] leading-snug text-tinta-2">A webcam do computador ou a câmera do celular, analisada ao vivo no monitor.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!fonte || !nome.trim()}>
          {novo ? "Adicionar câmera" : "Salvar"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
