import type { Retangulo } from "@/rede";

import { area, caixaDe, centro, contem, deRetangulo, girar, mover, ordenar, sobrepoe, type Poligono, type Ponto } from "./geometria";

// Editor das vagas que a pessoa marca na própria foto ou vídeo: desenhar (4
// cantos ou um retângulo arrastado), aceitar ou recusar sugestões, selecionar,
// mover, girar, ajustar cantos, excluir e desfazer. Só guarda estado e regras;
// quem traduz ponteiro e teclado em chamadas é useDetector.

export type Selecao = { tipo: "vaga" | "sugestao"; i: number };

interface Arraste {
  tipo: "vertice" | "vaga" | "giro";
  i: number;
  /** vértice arrastado (tipo "vertice") */
  v: number;
  inicio: Ponto;
  original: Poligono;
  antes: Estado;
  mexeu: boolean;
}

interface Estado {
  vagas: Poligono[];
  sugestoes: Poligono[];
}

const copiar = (e: Estado): Estado => ({
  vagas: e.vagas.map((p) => p.map((q) => [...q] as Ponto)),
  sugestoes: e.sugestoes.map((p) => p.map((q) => [...q] as Ponto)),
});

/** Vaga desenhada menor que isso (em px² da mídia) é descartada: foi clique acidental. */
const AREA_MINIMA = 60;

export class EditorVagas {
  vagas: Poligono[] = [];
  sugestoes: Poligono[] = [];
  selecao: Selecao | null = null;
  /** vértice ativo no teclado; null = a vaga inteira */
  vertice: number | null = null;
  desenhando = false;
  /** cantos já marcados da vaga em construção */
  pontos: Ponto[] = [];
  /** ponteiro (ou mira do teclado) no modo desenho, para a linha de prévia */
  cursor: Ponto | null = null;
  /** retângulo sendo arrastado no modo desenho */
  retangulo: Retangulo | null = null;
  arraste: Arraste | null = null;
  private pilha: Estado[] = [];

  /** `mudouVagas`: a lista de vagas mudou e a ocupação precisa ser recalculada. */
  constructor(private readonly avisar: (mensagem: string, mudouVagas: boolean) => void) {}

  get podeDesfazer() {
    return this.pilha.length > 0;
  }

  private guardar(estado: Estado = this) {
    this.pilha.push(copiar(estado));
    if (this.pilha.length > 60) this.pilha.shift();
  }

  reiniciar() {
    this.vagas = [];
    this.sugestoes = [];
    this.selecao = null;
    this.vertice = null;
    this.pararDesenho();
    this.arraste = null;
    this.pilha = [];
  }

  desfazer() {
    const anterior = this.pilha.pop();
    if (!anterior) return;
    this.vagas = anterior.vagas;
    this.sugestoes = anterior.sugestoes;
    this.selecao = null;
    this.vertice = null;
    this.avisar("Desfeito.", true);
  }

  apagarTudo() {
    if (!this.vagas.length && !this.sugestoes.length) return;
    this.guardar();
    this.vagas = [];
    this.sugestoes = [];
    this.selecao = null;
    this.avisar("Todas as vagas apagadas.", true);
  }

  // ---------------- desenho ----------------

  comecarDesenho() {
    this.desenhando = true;
    this.pontos = [];
    this.retangulo = null;
    this.selecao = null;
    this.avisar("Desenho de vaga: marque os 4 cantos.", false);
  }

  pararDesenho() {
    this.desenhando = false;
    this.pontos = [];
    this.cursor = null;
    this.retangulo = null;
  }

  /** Marca um canto; no quarto, a vaga fecha. */
  adicionarPonto(p: Ponto) {
    this.pontos.push(p);
    if (this.pontos.length === 4) this.fechar();
    else this.avisar(`Canto ${this.pontos.length} de 4 marcado.`, false);
  }

  /** Fecha a vaga com os cantos marcados até agora (3 ou mais). */
  fechar() {
    const pontos = this.pontos;
    this.pontos = [];
    if (pontos.length < 3 || area(pontos) < AREA_MINIMA) {
      this.avisar("Vaga pequena demais; desenhe de novo.", false);
      return;
    }
    this.criar(pontos);
  }

  removerUltimoPonto() {
    if (!this.pontos.length) return;
    this.pontos.pop();
    this.avisar(this.pontos.length ? `Canto ${this.pontos.length + 1} desfeito.` : "Primeiro canto desfeito.", false);
  }

  cancelarVagaAtual() {
    this.pontos = [];
    this.retangulo = null;
    this.avisar("Vaga em andamento cancelada.", false);
  }

  criarRetangulo(r: Retangulo) {
    this.retangulo = null;
    if ((r[2] - r[0]) * (r[3] - r[1]) < AREA_MINIMA) return;
    this.criar(deRetangulo(r));
  }

  private criar(p: Poligono) {
    this.guardar();
    this.vagas.push(p);
    this.avisar(`Vaga ${this.vagas.length} criada.`, true);
  }

  // ---------------- sugestões ----------------

  /** Sugere uma vaga em cada caixa de carro que não coincide com uma vaga já marcada. */
  sugerir(caixas: Retangulo[]) {
    const marcadas = this.vagas.map(caixaDe);
    const novas = caixas.filter((c) => !marcadas.some((m) => sobrepoe(m, c)));
    this.pararDesenho();
    if (!novas.length) {
      this.avisar(caixas.length ? "Todos os carros encontrados já estão em vagas marcadas." : "Nenhum carro encontrado para sugerir vagas.", false);
      return;
    }
    this.guardar();
    this.sugestoes = ordenar(novas, (c) => c).map(deRetangulo);
    this.selecao = null;
    const n = this.sugestoes.length;
    this.avisar(`${n} ${n === 1 ? "vaga sugerida" : "vagas sugeridas"}.`, false);
  }

  aceitar(i: number) {
    const s = this.sugestoes[i];
    if (!s) return;
    this.guardar();
    this.vagas.push(s);
    this.sugestoes.splice(i, 1);
    this.selecao = this.sugestoes.length ? { tipo: "sugestao", i: Math.min(i, this.sugestoes.length - 1) } : null;
    this.avisar(`Sugestão aceita: vaga ${this.vagas.length}.`, true);
  }

  recusar(i: number) {
    if (!this.sugestoes[i]) return;
    this.guardar();
    this.sugestoes.splice(i, 1);
    this.selecao = this.sugestoes.length ? { tipo: "sugestao", i: Math.min(i, this.sugestoes.length - 1) } : null;
    this.avisar("Sugestão recusada.", false);
  }

  aceitarTodas() {
    const n = this.sugestoes.length;
    if (!n) return;
    this.guardar();
    this.vagas.push(...this.sugestoes);
    this.sugestoes = [];
    this.selecao = null;
    this.avisar(`${n} ${n === 1 ? "sugestão aceita" : "sugestões aceitas"}. Clique numa vaga para ajustar.`, true);
  }

  recusarTodas() {
    if (!this.sugestoes.length) return;
    this.guardar();
    this.sugestoes = [];
    this.selecao = null;
    this.avisar("Sugestões recusadas.", false);
  }

  // ---------------- seleção e edição ----------------

  selecionar(sel: Selecao | null) {
    this.selecao = sel;
    this.vertice = null;
  }

  /** Percorre sugestões e depois vagas (tecla N). */
  proxima(delta: 1 | -1) {
    const itens: Selecao[] = [
      ...this.sugestoes.map((_, i) => ({ tipo: "sugestao" as const, i })),
      ...this.vagas.map((_, i) => ({ tipo: "vaga" as const, i })),
    ];
    if (!itens.length) return;
    const atual = this.selecao ? itens.findIndex((s) => s.tipo === this.selecao!.tipo && s.i === this.selecao!.i) : -1;
    const alvo = itens[(atual + delta + itens.length) % itens.length];
    this.selecionar(alvo);
    this.avisar(alvo.tipo === "sugestao" ? `Sugestão ${alvo.i + 1} de ${this.sugestoes.length}.` : `Vaga ${alvo.i + 1} de ${this.vagas.length}.`, false);
  }

  excluir(i: number) {
    if (!this.vagas[i]) return;
    this.guardar();
    this.vagas.splice(i, 1);
    this.selecao = null;
    this.vertice = null;
    this.avisar(`Vaga ${i + 1} excluída.`, true);
  }

  /** Tecla V: alterna entre os cantos da vaga selecionada e a vaga inteira. */
  proximoVertice() {
    const s = this.selecao;
    if (s?.tipo !== "vaga") return;
    const n = this.vagas[s.i].length;
    this.vertice = this.vertice === null ? 0 : this.vertice + 1 < n ? this.vertice + 1 : null;
    this.avisar(this.vertice === null ? "Movendo a vaga inteira." : `Movendo o canto ${this.vertice + 1}.`, false);
  }

  /** Setas do teclado: move a vaga selecionada ou o canto ativo. */
  empurrar(dx: number, dy: number, largura: number, altura: number) {
    const s = this.selecao;
    if (s?.tipo !== "vaga") return;
    this.guardar();
    const p = this.vagas[s.i];
    if (this.vertice === null) this.vagas[s.i] = this.moverDentro(p, dx, dy, largura, altura);
    else p[this.vertice] = [Math.min(largura, Math.max(0, p[this.vertice][0] + dx)), Math.min(altura, Math.max(0, p[this.vertice][1] + dy))];
    this.avisar("", true);
  }

  /** Tecla R: gira a vaga selecionada em volta do centro. */
  girarSelecao(angulo: number) {
    const s = this.selecao;
    if (s?.tipo !== "vaga") return;
    this.guardar();
    this.vagas[s.i] = girar(this.vagas[s.i], angulo);
    this.avisar(`Vaga ${s.i + 1} girada.`, true);
  }

  private moverDentro(p: Poligono, dx: number, dy: number, largura: number, altura: number) {
    const [x1, y1, x2, y2] = caixaDe(p);
    const ddx = Math.min(largura - x2, Math.max(-x1, dx));
    const ddy = Math.min(altura - y2, Math.max(-y1, dy));
    return mover(p, ddx, ddy);
  }

  // ---------------- arraste com o ponteiro ----------------

  comecarArraste(tipo: Arraste["tipo"], i: number, v: number, inicio: Ponto) {
    this.arraste = { tipo, i, v, inicio, original: this.vagas[i].map((q) => [...q] as Ponto), antes: copiar(this), mexeu: false };
  }

  arrastar(p: Ponto, largura: number, altura: number) {
    const a = this.arraste;
    if (!a) return;
    const dx = p[0] - a.inicio[0];
    const dy = p[1] - a.inicio[1];
    if (!a.mexeu && Math.hypot(dx, dy) < 1) return;
    a.mexeu = true;
    if (a.tipo === "vaga") this.vagas[a.i] = this.moverDentro(a.original, dx, dy, largura, altura);
    else if (a.tipo === "vertice") {
      const v = a.original[a.v];
      this.vagas[a.i][a.v] = [Math.min(largura, Math.max(0, v[0] + dx)), Math.min(altura, Math.max(0, v[1] + dy))];
    } else {
      const c = centro(a.original);
      const angulo = Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(a.inicio[1] - c[1], a.inicio[0] - c[0]);
      this.vagas[a.i] = girar(a.original, angulo, c);
    }
  }

  terminarArraste() {
    const a = this.arraste;
    this.arraste = null;
    if (!a?.mexeu) return;
    this.guardar(a.antes);
    this.avisar(a.tipo === "giro" ? "Vaga girada." : a.tipo === "vertice" ? `Canto ${a.v + 1} ajustado.` : "Vaga movida.", true);
  }

  // ---------------- o que está debaixo do ponteiro ----------------

  vagaEm(p: Ponto): number {
    // a menor que contém o ponto, para vagas encostadas
    let melhor = -1;
    let menor = Infinity;
    this.vagas.forEach((v, i) => {
      if (contem(v, p) && area(v) < menor) {
        menor = area(v);
        melhor = i;
      }
    });
    return melhor;
  }

  sugestaoEm(p: Ponto): number {
    let melhor = -1;
    let menor = Infinity;
    this.sugestoes.forEach((s, i) => {
      if (contem(s, p) && area(s) < menor) {
        menor = area(s);
        melhor = i;
      }
    });
    return melhor;
  }
}
