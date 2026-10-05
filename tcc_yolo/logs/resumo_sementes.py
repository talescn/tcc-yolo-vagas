"""Junta as repetições de cada configuração (sementes diferentes) e mostra média ± desvio-padrão.

Lê os logs de avaliação de cada execução: logs/eval_v2_<nome>.log (UFPR04 + UFPR05),
logs/eval_cnrpark_<nome>.log e logs/eval_carpk_<nome>.log. Execuções sem log ainda
são ignoradas, então pode rodar a qualquer momento. O desvio é o amostral (n − 1).
"""
import json
import re
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOGS = ROOT / "logs"

CONFIGS = {
    "Só PKLot": "pucpr_to_ufpr",
    "PKLot + CARPK": "ext_pucpr_carpk_to_ufpr",
    "PKLot + PUCPR+": "ext_pucpr_plus_to_ufpr",
    "PKLot + CARPK + PUCPR+": "ext_pucpr_to_ufpr",
}
# a primeira execução de cada configuração não tinha semente fixa; as demais usam --seed 1 e 2
EXECUCOES = ["", "_s1", "_s2"]


def ler(nome):
    txt = lambda f: (LOGS / f).read_text(encoding="utf-8", errors="replace").replace("\r", "\n")
    out = {}
    try:
        t = txt(f"eval_v2_{nome}.log")
        m = re.search(r"Precisão: ([\d.]+) \| Recall: ([\d.]+) \| F1: ([\d.]+) \| Acurácia: ([\d.]+)", t)
        out.update(precisao=float(m[1]), recall=float(m[2]), f1_ufpr=float(m[3]), acuracia=float(m[4]),
                   map_ufpr=float(re.search(r"AP@IoU=0.5: ([\d.]+)", t)[1]))
        t = txt(f"eval_cnrpark_{nome}.log")
        out["f1_cnrpark"] = float(re.search(r"F1: ([\d.]+)", t)[1])
        out["ap_carpk"] = float(re.search(r"AP@IoU=0.5: ([\d.]+)", txt(f"eval_carpk_{nome}.log"))[1])
    except (FileNotFoundError, TypeError):
        return None
    return out


def fmt(vals, pct=False):
    k = 100 if pct else 1
    casas = 1 if pct else 3
    if len(vals) == 1:
        return f"{vals[0] * k:.{casas}f}"
    return f"{statistics.mean(vals) * k:.{casas}f} ± {statistics.stdev(vals) * k:.{casas}f}"


def main():
    resumo = {}
    print("| Treino | n | F1 UFPR | Precisão UFPR (%) | Recall UFPR (%) | F1 CNRPark-EXT | AP CARPK (%) |")
    print("|---|---|---|---|---|---|---|")
    for rotulo, base in CONFIGS.items():
        runs = {base + e: r for e in EXECUCOES if (r := ler(base + e))}
        if not runs:
            continue
        col = lambda k: [r[k] for r in runs.values()]
        resumo[rotulo] = {"execucoes": runs}
        print(f"| {rotulo} | {len(runs)} | {fmt(col('f1_ufpr'))} | {fmt(col('precisao'), True)} | "
              f"{fmt(col('recall'), True)} | {fmt(col('f1_cnrpark'))} | {fmt(col('ap_carpk'), True)} |")
    print("\nValores de cada execução (F1 UFPR / F1 CNRPark-EXT / AP CARPK):")
    for rotulo, d in resumo.items():
        vals = "; ".join(f"{n}: {r['f1_ufpr']:.4f} / {r['f1_cnrpark']:.4f} / {r['ap_carpk'] * 100:.1f}%"
                         for n, r in d["execucoes"].items())
        print(f"- {rotulo}: {vals}")
    out = ROOT / "diagnostico" / "resultados" / "sementes.json"
    out.write_text(json.dumps(resumo, indent=2, ensure_ascii=False))
    print("\nSalvo em", out)


if __name__ == "__main__":
    main()
