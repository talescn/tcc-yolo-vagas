"""Figura da matriz de confusão do modelo PKLot + PUCPR+ no estacionamento novo.

Lê a matriz do log da avaliação oficial (1ª execução do ext_pucpr_plus_to_ufpr,
split pucpr_to_ufpr, IoU >= 0,3) e desenha a matriz 2 x 2 com a contagem e a
porcentagem de cada linha (classe real). Sem títulos dentro da imagem: a
legenda fica no artigo.

Uso: python logs/figura_matriz_confusao.py [log] [saida.png]
"""
import ast
import re
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
LOG = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "logs" / "eval_v2_ext_pucpr_plus_to_ufpr.log"
SAIDA = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "outputs" / "figura_matriz_confusao.png"


def ler_matriz(log):
    """Primeira matriz do log: a do conjunto de teste inteiro."""
    for linha in log.read_text(encoding="utf-8").splitlines():
        m = re.match(r"Matriz de confusão: (\{.*\})", linha)
        if m:
            return ast.literal_eval(m.group(1))
    raise SystemExit(f"nenhuma matriz em {log}")


def milhar(n):
    return f"{n:,}".replace(",", ".")


def pct(x):
    return f"{100 * x:.1f}%".replace(".", ",")


if __name__ == "__main__":
    m = ler_matriz(LOG)
    celulas = [[("VP", m["TP"]), ("FN", m["FN"])],
               [("FP", m["FP"]), ("VN", m["TN"])]]
    plt.rcParams["font.family"] = "Times New Roman"
    cmap = LinearSegmentedColormap.from_list("azul", ["#F4F7FB", "#2E5E8E"])

    fig, ax = plt.subplots(figsize=(10.0 / 2.54, 4.9 / 2.54), dpi=300)
    for i, linha in enumerate(celulas):
        total = sum(n for _, n in linha)
        for j, (sigla, n) in enumerate(linha):
            frac = n / total
            ax.add_patch(plt.Rectangle((j, 1 - i), 1, 1, facecolor=cmap(frac), edgecolor="#1A1A1A", lw=0.8))
            cor = "white" if frac > 0.5 else "#1A1A1A"
            ax.text(j + 0.5, 1.5 - i + 0.24, sigla, ha="center", va="center", fontsize=9.5, fontweight="bold", color=cor)
            ax.text(j + 0.5, 1.5 - i - 0.01, milhar(n), ha="center", va="center", fontsize=9.5, color=cor)
            ax.text(j + 0.5, 1.5 - i - 0.25, f"({pct(frac)} da linha)", ha="center", va="center", fontsize=8.5, color=cor)

    ax.set_xlim(0, 2)
    ax.set_ylim(0, 2)
    ax.set_aspect("auto")
    ax.set_xticks([0.5, 1.5], ["Prevista: ocupada", "Prevista: livre"], fontsize=9)
    ax.set_yticks([1.5, 0.5], ["Real: ocupada", "Real: livre"], fontsize=9)
    ax.xaxis.tick_top()
    ax.tick_params(length=0, pad=4)
    for lado in ax.spines.values():
        lado.set_visible(False)
    fig.tight_layout(pad=0.2)
    SAIDA.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(SAIDA, dpi=300, facecolor="white")
    total = sum(m.values())
    print(f"ok: {SAIDA} ({milhar(total)} vagas; VP {m['TP']}, FN {m['FN']}, FP {m['FP']}, VN {m['TN']})")
