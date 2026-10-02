"""
visualize.py
------------
Gera os graficos, tabelas e exemplos visuais das predicoes para incluir
diretamente na monografia / artigo do TCC.

Gera em ./outputs/:
  1. comparativo_metricas.png  -> Grafico de barras comparando os dois experimentos
  2. matrizes_confusao.png     -> Heatmap visual das matrizes de confusao
  3. exemplos_predicoes/       -> Imagens de teste com os bboxes desenhados
  4. tabela_resultados.md      -> Tabela formatada em Markdown/LaTeX para o texto

Uso:
    python visualize.py
"""

import json
from pathlib import Path
import torch
from PIL import Image, ImageDraw, ImageFont
import matplotlib.pyplot as plt
import numpy as np

from model import load_model
from dataset import PKLotYoloDataset, collate_fn
from torch.utils.data import DataLoader
from anchors import decode_predictions, nms, IMG_SIZE
from eval import rescale_boxes

OUTPUTS_DIR = Path(__file__).parent / "outputs"
PREDS_DIR = OUTPUTS_DIR / "exemplos_predicoes"
OUTPUTS_DIR.mkdir(exist_ok=True)
PREDS_DIR.mkdir(exist_ok=True)

# Resultados consolidados dos experimentos
METRICS_DATA = {
    "Robustez Climatica (by_weather)": {
        "mAP@0.5": 0.9066,
        "Precisao": 0.9933,
        "Recall": 0.5738,
        "F1-Score": 0.7274,
        "Acuracia": 0.7243,
        "TP": 36458, "TN": 35330, "FP": 246, "FN": 27078,
    },
    "Generalizacao Espacial (by_lot)": {
        "mAP@0.5": 0.0029,
        "Precisao": 0.9973,
        "Recall": 0.0038,
        "F1-Score": 0.0075,
        "Acuracia": 0.4156,
        "TP": 368, "TN": 68653, "FP": 1, "FN": 97058,
    }
}


def plot_metrics_comparison():
    """Gera grafico de barras comparando as metricas principais dos dois modelos."""
    labels = ["mAP@0.5", "Precisao", "Recall", "F1-Score", "Acuracia"]
    weather_vals = [METRICS_DATA["Robustez Climatica (by_weather)"][m] * 100 for m in labels]
    lot_vals = [METRICS_DATA["Generalizacao Espacial (by_lot)"][m] * 100 for m in labels]

    x = np.arange(len(labels))
    width = 0.35

    plt.figure(figsize=(10, 6))
    bars1 = plt.bar(x - width/2, weather_vals, width, label="by_weather (Robustez Climatica)", color="#2b5c8f")
    bars2 = plt.bar(x + width/2, lot_vals, width, label="by_lot (Generalizacao Espacial)", color="#c44e52")

    plt.ylabel("Desempenho (%)", fontsize=12)
    plt.title("Comparativo de Desempenho entre os Cenarios do TCC", fontsize=14, fontweight="bold", pad=15)
    plt.xticks(x, labels, fontsize=11)
    plt.ylim(0, 110)
    plt.grid(axis="y", linestyle="--", alpha=0.7)
    plt.legend(fontsize=11)

    for bar in bars1:
        yval = bar.get_height()
        plt.text(bar.get_x() + bar.get_width()/2, yval + 1.5, f"{yval:.1f}%", ha="center", va="bottom", fontsize=9, fontweight="bold")
    for bar in bars2:
        yval = bar.get_height()
        plt.text(bar.get_x() + bar.get_width()/2, yval + 1.5, f"{yval:.1f}%", ha="center", va="bottom", fontsize=9, fontweight="bold")

    plt.tight_layout()
    out_path = OUTPUTS_DIR / "comparativo_metricas.png"
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f"Grafico comparativo salvo em: {out_path}")


def plot_confusion_matrices():
    """Gera visualizacao das matrizes de confusao lado a lado."""
    fig, axes = plt.subplots(1, 2, figsize=(14, 5))

    for ax, (name, data) in zip(axes, METRICS_DATA.items()):
        matrix = np.array([
            [data["TP"], data["FN"]],
            [data["FP"], data["TN"]]
        ])
        total = matrix.sum()
        pct = matrix / total * 100

        im = ax.imshow(matrix, cmap="Blues", interpolation="nearest")
        ax.set_title(f"Matriz de Confusao\n{name}", fontsize=12, fontweight="bold")

        labels = [["TP", "FN"], ["FP", "TN"]]
        for i in range(2):
            for j in range(2):
                val = matrix[i, j]
                p = pct[i, j]
                color = "white" if matrix[i, j] > matrix.max() / 2 else "black"
                ax.text(j, i, f"{labels[i][j]}\n{val:,}\n({p:.1f}%)",
                        ha="center", va="center", color=color, fontsize=11, fontweight="bold")

        ax.set_xticks([0, 1])
        ax.set_yticks([0, 1])
        ax.set_xticklabels(["Pred: Ocupada", "Pred: Livre"], fontsize=11)
        ax.set_yticklabels(["Real: Ocupada", "Real: Livre"], fontsize=11)

    plt.tight_layout()
    out_path = OUTPUTS_DIR / "matrizes_confusao.png"
    plt.savefig(out_path, dpi=300)
    plt.close()
    print(f"Matrizes de confusao salvas em: {out_path}")


def generate_prediction_samples(n_samples=5, conf_thresh=0.20, spatial_iou_thresh=0.20,
                                ckpt_path=None, split="by_weather", out_dir=PREDS_DIR, seed=None):
    """Gera imagens reais com as vagas (Vermelho=Ocupada, Verde=Livre) e carros detectados."""
    device = "cuda" if torch.cuda.is_available() else "cpu"
    ckpt_path = Path(ckpt_path or Path(__file__).parent / "checkpoints" / "yolo_lite_by_weather_final.pt")
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    if seed is not None:
        torch.manual_seed(seed)
    if not ckpt_path.exists():
        print(f"Aviso: {ckpt_path} nao encontrado. Pulando geracao de imagens.")
        return

    model, cfg = load_model(ckpt_path, device)

    test_ds = PKLotYoloDataset.from_split(split, "test")
    test_dl = DataLoader(test_ds, batch_size=1, shuffle=True, collate_fn=collate_fn)

    print(f"Gerando {n_samples} exemplos visuais com vagas e carros mapeados...")
    count = 0
    with torch.no_grad():
        for imgs, targets, masks, metas in test_dl:
            if count >= n_samples:
                break
            meta = metas[0]
            img_path = meta["filepath"]
            if not Path(img_path).exists():
                continue

            pred = model(imgs.to(device))[0]
            boxes, scores, _cls = decode_predictions(pred, conf_thresh=conf_thresh,
                                                      anchors_grid=cfg["anchors_grid"], stride=cfg["stride"])
            keep = nms(boxes, scores, iou_thresh=0.45)
            boxes, scores = boxes[keep].cpu(), scores[keep].cpu()

            orig_w, orig_h = meta["orig_w"], meta["orig_h"]
            boxes_orig = rescale_boxes(boxes, orig_w, orig_h)

            im = Image.open(img_path).convert("RGB")
            draw = ImageDraw.Draw(im)

            # === CAMADA 1: Desenha carros detectados PRIMEIRO (ficam por baixo) ===
            for box, score in zip(boxes_orig, scores):
                x1, y1, x2, y2 = [int(v) for v in box.tolist()]
                draw.rectangle([x1, y1, x2, y2], outline="#00E5FF", width=1)
                draw.text((x1 + 3, max(0, y1 - 12)), f"Carro {score.item():.2f}", fill="#00E5FF")

            # === CAMADA 2: Desenha vagas POR CIMA (Verde = Livre, Vermelho = Ocupada) ===
            all_spots = meta.get("all_spots", [])
            occ_count, free_count = 0, 0
            if len(all_spots) > 0:
                from eval import box_iou
                spot_boxes = torch.tensor([s["bbox"] for s in all_spots], dtype=torch.float32)
                if boxes_orig.numel() > 0:
                    ious = box_iou(spot_boxes, boxes_orig)
                    best_iou_per_spot, _ = ious.max(dim=1)
                else:
                    best_iou_per_spot = torch.zeros(len(all_spots))

                # Overlay semi-transparente via PIL
                from PIL import ImageDraw as ID2
                overlay = Image.new("RGBA", im.size, (0, 0, 0, 0))
                draw_ov = ID2.Draw(overlay)

                for spot, iou_val in zip(all_spots, best_iou_per_spot):
                    sx1, sy1, sx2, sy2 = [int(v) for v in spot["bbox"]]
                    is_occ = (iou_val.item() >= spatial_iou_thresh)
                    if is_occ:
                        occ_count += 1
                        color_fill = (255, 32, 32, 50)   # Vermelho translucido
                        color_border = "#FF2020"
                    else:
                        free_count += 1
                        color_fill = (0, 221, 64, 50)    # Verde translucido
                        color_border = "#00DD40"
                    draw_ov.rectangle([sx1, sy1, sx2, sy2], fill=color_fill)
                    draw.rectangle([sx1, sy1, sx2, sy2], outline=color_border, width=2)

                # Compõe o overlay translucido
                im = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
                draw = ImageDraw.Draw(im)  # recria o draw sobre a imagem composta

            lot = meta.get("lot", "Lot")
            weather = meta.get("weather", "Weather")
            out_file = out_dir / f"exemplo_{count+1:02d}_{lot}_{weather}.jpg"
            im.save(out_file, quality=90)
            print(f"  -> Salvo: {out_file.name} (Vagas: {len(all_spots)} | Ocupadas: {occ_count} | Livres: {free_count} | Carros detectados: {len(boxes_orig)})")
            count += 1


def generate_markdown_report():
    """Gera tabela formatada em Markdown pronta para colar na monografia."""
    md_content = """# Tabela Consolidada de Resultados dos Experimentos (TCC)

### Deteccao de Veiculos e Mapeamento de Ocupacao no PKLot

| Metrica de Avaliacao | Experimento 1: `by_weather` (Robustez Climatica) | Experimento 2: `by_lot` (Generalizacao Espacial) |
| :--- | :---: | :---: |
| **mAP @ IoU 0.5 (Deteccao)** | **90,66%** | **0,29%** |
| **Precisao (Vagas Ocupadas)** | **99,33%** | **99,73%** |
| **Recall (Sensibilidade)** | **57,38%** | **0,38%** |
| **F1-Score** | **0,7274** | **0,0075** |
| **Acuracia Global** | **72,43%** | **41,56%** |
| **Verdadeiros Positivos (TP)** | 36.458 | 368 |
| **Verdadeiros Negativos (TN)** | 35.330 | 68.653 |
| **Falsos Positivos (FP)** | 246 | 1 |
| **Falsos Negativos (FN)** | 27.078 | 97.058 |
| **Total de Vagas Avaliadas** | 99.112 | 166.080 |

---
### Sintese da Discussao Metodologica

1. **Robustez Climatica (`by_weather`):**
   - O detector convolucional treinado do zero demonstrou alta capacidade de generalizacao para variacoes intempericas (sol, chuva, nublado), atingindo **90,66% de mAP** e **99,33% de precisao**. Quase nao ha falsos alarmes (apenas 246 FP em quase 100 mil avaliacoes).
2. **Generalizacao Espacial (`by_lot`):**
   - No cenario de holdout espacial completo (estacionamento nao visto durante o treino), o mAP foi de **0,29%**. Isso evidencia empiricamente que, em modelos treinados do zero em conjuntos com cameras estaticas, os filtros aprendem dependencias de localizacao/perspectiva especifica da cena em vez de caracteristicas universais de veiculos, justificando a importancia da discussao sobre Transfer Learning (Pilar 2 da fundamentacao teorica).
"""
    report_file = OUTPUTS_DIR / "tabela_resultados.md"
    with open(report_file, "w", encoding="utf-8") as f:
        f.write(md_content)
    print(f"Relatorio e tabela Markdown salvos em: {report_file}")


def main():
    print("=== Gerando Artefatos Visuais para a Monografia / Artigo do TCC ===")
    plot_metrics_comparison()
    plot_confusion_matrices()
    generate_prediction_samples(n_samples=6)
    generate_markdown_report()
    print("\nTodos os artefatos foram gerados com sucesso na pasta ./outputs/")


if __name__ == "__main__":
    main()
