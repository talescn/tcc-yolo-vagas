"""Figura 7 do artigo: arquitetura do sistema em camadas.

Quatro camadas, de cima para baixo: interface de execução (Seção 3.4),
inferência e mapeamento espacial (3.3), modelo e treinamento (3.2) e dados
(3.1). Cada caixa é um módulo, classe ou função do código; as setas indicam
que a camada de cima usa a de baixo. A coluna da direita lista os arquivos
que ligam as camadas. Sem itálico (regra do artigo).

Uso: python logs/figura_arquitetura.py [saida.png]
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SAIDA = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "outputs" / "figura_arquitetura_sistema.png"

L, A = 16.0, 8.85          # largura e altura em cm
CINZA, BORDA, TINTA = "#F2F2F2", "#222222", "#1A1A1A"
AZUL, AZUL_BORDA = "#DCE6F2", "#2E5E8E"
ARQ, ARQ_BORDA = "#FBF3DD", "#8A6D1F"

# (nome da camada, seção, [(nome, detalhe, destaque)], (arquivo, detalhe))
CAMADAS = [
    ("Interface de\nexecução", "Seção 3.4", [
        ("Página web", "React e TypeScript;\nrede em WebGPU ou CPU", False),
        ("live_demo.py", "câmera ou vídeo\nao vivo (OpenCV)", False),
        ("spot_calibrator.py", "demarcação dos\npolígonos das vagas", False),
    ], ("Vagas calibradas", "JSON gravado pelo\nspot_calibrator.py")),
    ("Inferência e\nmapeamento", "Seção 3.3", [
        ("decode_predictions", "anchors.py: caixas\ncom confiança ≥ 0,30", False),
        ("nms", "anchors.py: supressão\ncom IoU de 0,45", False),
        ("Regra de ocupação", "IoU ≥ 0,30 (eval.py) ou\ncobertura ≥ 0,20", False),
    ], ("Pesos da página", "exportar_rede.py\nconverte o checkpoint")),
    ("Modelo e\ntreinamento", "Seção 3.2", [
        ("YoloLite", "model.py: 13 conv.,\ngrade 26 × 26", True),
        ("YoloLoss", "losses.py: perda\ncom máscara", True),
        ("train.py", "AdamW e âncoras\npor k-means", False),
        ("eval.py", "AP, F1 e testes\nde diagnóstico", False),
    ], ("Checkpoint .pt", "pesos, âncoras e\nstride (train.py)")),
    ("Dados", "Seção 3.1", [
        ("data_prep.py", "PKLot (FiftyOne):\nvagas e clima", False),
        ("external_data.py", "PUCPR+, CARPK e\nCNRPark-EXT", False),
        ("PKLotYoloDataset", "dataset.py: aumento\nde dados e máscara", False),
    ], ("Índice e divisões", "data/*.json\n(data_prep.py)")),
]

BANDA_H, VAO = 1.86, 0.37           # altura de cada camada e vão entre elas
X0, X_ROT, X_COMP, X_FIM = 0.05, 0.25, 2.75, 12.15
X_ARQ0, X_ARQ1 = 12.45, 15.95
CAIXA_H, ESP = 1.42, 0.22


def caixa(ax, x, y, w, h, fc, ec, lw=1.0, estilo="round,pad=0,rounding_size=0.12", ls="-"):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=estilo, fc=fc, ec=ec, lw=lw, ls=ls))


def texto_caixa(ax, x, y, w, h, nome, detalhe, tam_nome=8.2, tam_det=7.2):
    cx = x + w / 2
    ax.text(cx, y + h - 0.32, nome, ha="center", va="center", fontsize=tam_nome, fontweight="bold", color=TINTA)
    ax.text(cx, y + h / 2 - 0.17, detalhe, ha="center", va="center", fontsize=tam_det, color=TINTA,
            linespacing=1.15)


def seta(ax, x, y0, y1):
    ax.add_patch(FancyArrowPatch((x, y0), (x, y1), arrowstyle="-|>", mutation_scale=8, lw=1.0, color=TINTA))


if __name__ == "__main__":
    plt.rcParams["font.family"] = "Times New Roman"
    fig = plt.figure(figsize=(L / 2.54, A / 2.54), dpi=300)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, L)
    ax.set_ylim(0, A)
    ax.axis("off")

    topo = A - 0.05
    # coluna dos arquivos
    caixa(ax, X_ARQ0, 0.05, X_ARQ1 - X_ARQ0, topo - 0.05, "white", "#9A9A9A", lw=0.9, ls=(0, (4, 3)))
    ax.text((X_ARQ0 + X_ARQ1) / 2, topo - 0.2, "Arquivos", ha="center", va="center",
            fontsize=7.6, fontweight="bold", color="#555555")

    centros = []
    for k, (nome, secao, comps, arquivo) in enumerate(CAMADAS):
        y1 = topo - k * (BANDA_H + VAO)
        y0 = y1 - BANDA_H
        caixa(ax, X0, y0, X_FIM - X0, BANDA_H, "white", "#9A9A9A", lw=0.9, ls=(0, (4, 3)))
        dy = 0.2 if "\n" in nome else 0.12
        ax.text(X_ROT, y0 + BANDA_H / 2 + dy, nome, ha="left", va="center", fontsize=8.4, fontweight="bold",
                color=TINTA, linespacing=1.1)
        ax.text(X_ROT, y0 + BANDA_H / 2 - 0.4 + (0.2 - dy), secao, ha="left", va="center", fontsize=7.4, color="#555555")
        n = len(comps)
        w = (X_FIM - 0.15 - X_COMP - ESP * (n - 1)) / n
        yc = y0 + (BANDA_H - CAIXA_H) / 2
        xs = []
        for i, (cn, cd, dest) in enumerate(comps):
            x = X_COMP + i * (w + ESP)
            caixa(ax, x, yc, w, CAIXA_H, AZUL if dest else CINZA, AZUL_BORDA if dest else BORDA, lw=1.1)
            texto_caixa(ax, x, yc, w, CAIXA_H, cn, cd)
            xs.append(x + w / 2)
        centros.append((y0, y1, xs))
        # arquivo da camada
        an, ad = arquivo
        ay0 = y0 + (BANDA_H - CAIXA_H) / 2 - (0.12 if k == 0 else 0)
        ah = CAIXA_H - (0.12 if k == 0 else 0)
        caixa(ax, X_ARQ0 + 0.22, ay0, X_ARQ1 - X_ARQ0 - 0.44, ah, ARQ, ARQ_BORDA, lw=1.0)
        texto_caixa(ax, X_ARQ0 + 0.22, ay0, X_ARQ1 - X_ARQ0 - 0.44, ah, an, ad)

    # setas: a camada de cima usa a de baixo
    meio = (X_COMP + X_FIM) / 2
    for k in range(len(centros) - 1):
        y_baixo_cima = centros[k][0]
        y_topo_baixo = centros[k + 1][1]
        for x in (X_COMP + (meio - X_COMP) / 2, meio + (X_FIM - meio) / 2):
            seta(ax, x, y_baixo_cima + 0.02, y_topo_baixo - 0.02)
        ax.text(meio, (y_baixo_cima + y_topo_baixo) / 2, "usa", ha="center", va="center", fontsize=7.2,
                color="#555555")

    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(SAIDA, dpi=300, facecolor="white")
    print("ok:", SAIDA)
