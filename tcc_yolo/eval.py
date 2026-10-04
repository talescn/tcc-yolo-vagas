"""
eval.py
-------
Avalia o detector treinado em duas frentes, conforme a fundamentação do TCC:

1) Detecção pura: mAP (Precisão x Recall em vários limiares de IoU) — mede se
   o modelo acha os carros.
2) Mapeamento espacial (pilar 3): para cada polígono de vaga do PKLot
   (ocupada OU livre), calcula o IoU contra as caixas detectadas e decide
   "Ocupado" se IoU > limiar com alguma detecção, senão "Livre". Compara
   contra o rótulo real da vaga -> matriz de confusão, precisão, recall, F1.

IMPORTANTE: as caixas saem do modelo em escala 416x416 (espaço de entrada).
Os polígonos de vaga do PKLot estão em pixels da imagem ORIGINAL. Este script
reprojeta as detecções de volta pra escala original antes de calcular o IoU
(esse foi o bug encontrado e corrigido na versão anterior do pipeline — aqui
já sai corrigido desde o início).

Uso:
    python eval.py --checkpoint checkpoints/yolo_lite_by_lot_final.pt --split by_lot
"""

import argparse
import json
from pathlib import Path

import torch
from torch.utils.data import DataLoader

from model import load_model
from dataset import PKLotYoloDataset, collate_fn
from anchors import decode_predictions, nms, box_iou, IMG_SIZE

DATA_DIR = Path(__file__).parent / "data"


def rescale_boxes(boxes_416, orig_w, orig_h, img_size=IMG_SIZE):
    """Reprojeta caixas do espaço 416x416 de volta para pixels da imagem original."""
    if boxes_416.numel() == 0:
        return boxes_416
    scale_x = orig_w / img_size
    scale_y = orig_h / img_size
    out = boxes_416.clone()
    out[:, [0, 2]] *= scale_x
    out[:, [1, 3]] *= scale_y
    return out


def compute_map(all_pred_boxes, all_pred_scores, all_gt_boxes, iou_thresh=0.5):
    """mAP simplificado (uma classe só) no limiar de IoU dado.
    all_pred_* e all_gt_boxes são listas (uma entrada por imagem).
    """
    # Achata as predições com um índice de imagem, ordena por score desc.
    flat_preds = []
    for img_idx, (boxes, scores) in enumerate(zip(all_pred_boxes, all_pred_scores)):
        for b, s in zip(boxes, scores):
            flat_preds.append((img_idx, b, s.item()))
    flat_preds.sort(key=lambda t: t[2], reverse=True)

    n_gt_total = sum(len(g) for g in all_gt_boxes)
    matched = [torch.zeros(len(g), dtype=torch.bool) for g in all_gt_boxes]

    tp = torch.zeros(len(flat_preds))
    fp = torch.zeros(len(flat_preds))

    for i, (img_idx, box, _score) in enumerate(flat_preds):
        gt_boxes = all_gt_boxes[img_idx]
        if len(gt_boxes) == 0:
            fp[i] = 1
            continue
        ious = box_iou(box.unsqueeze(0), gt_boxes)[0]
        best_iou, best_j = ious.max(0)
        if best_iou >= iou_thresh and not matched[img_idx][best_j]:
            tp[i] = 1
            matched[img_idx][best_j] = True
        else:
            fp[i] = 1

    tp_cum = torch.cumsum(tp, dim=0)
    fp_cum = torch.cumsum(fp, dim=0)
    recall = tp_cum / max(n_gt_total, 1)
    precision = tp_cum / (tp_cum + fp_cum).clamp(min=1e-9)

    # AP = integral da curva precisão-recall (via interpolação de 11 pontos, simples e didático)
    ap = 0.0
    for t in torch.linspace(0, 1, 11):
        mask = recall >= t
        p = precision[mask].max().item() if mask.any() else 0.0
        ap += p / 11
    return ap, precision, recall


def evaluate_spatial_mapping(pred_boxes_orig, all_spots, iou_thresh=0.3):
    """Para uma imagem: dado as caixas detectadas (pixels, imagem original) e
    a lista de vagas (bbox + status real), decide ocupado/livre por IoU e
    retorna (y_true, y_pred) para essa imagem (1=ocupado, 0=livre).
    """
    y_true, y_pred = [], []
    if len(all_spots) == 0:
        return y_true, y_pred

    spot_boxes = torch.tensor([s["bbox"] for s in all_spots], dtype=torch.float32)
    if pred_boxes_orig.numel() > 0:
        ious = box_iou(spot_boxes, pred_boxes_orig)  # (n_spots, n_pred)
        best_iou_per_spot, _ = ious.max(dim=1)
    else:
        best_iou_per_spot = torch.zeros(len(all_spots))

    for spot, iou in zip(all_spots, best_iou_per_spot):
        y_true.append(1 if spot["status"] == "occupied" else 0)
        y_pred.append(1 if iou.item() >= iou_thresh else 0)
    return y_true, y_pred


def confusion_and_metrics(y_true, y_pred):
    tp = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 1)
    tn = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 0)
    fp = sum(1 for t, p in zip(y_true, y_pred) if t == 0 and p == 1)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t == 1 and p == 0)

    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
    acc = (tp + tn) / max(len(y_true), 1)

    return {
        "confusion_matrix": {"TP": tp, "TN": tn, "FP": fp, "FN": fn},
        "precision": precision, "recall": recall, "f1": f1, "accuracy": acc,
    }


def print_metrics(title, m):
    print(title)
    print("Matriz de confusão:", m["confusion_matrix"])
    print(f"Precisão: {m['precision']:.4f} | Recall: {m['recall']:.4f} | "
          f"F1: {m['f1']:.4f} | Acurácia: {m['accuracy']:.4f}")


def evaluate(checkpoint_path, split="by_lot", conf_thresh=0.3, nms_iou=0.45,
             map_iou_thresh=0.5, spatial_iou_thresh=0.3, sweep=None, workers=3, by="lot", device=None):
    """sweep: lista de limiares de confiança para a tabela de sensibilidade
    (análise de sensibilidade — o limiar padrão continua fixado a priori).
    workers: cada worker do DataLoader reserva ~2 GB de memória no Windows.
    by: agrupamento das métricas parciais — "lot", "weather" ou "camera"."""
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")

    model, cfg = load_model(checkpoint_path, device)

    test_ds = PKLotYoloDataset.from_split(split, "test")
    test_dl = DataLoader(test_ds, batch_size=8, shuffle=False, collate_fn=collate_fn, num_workers=workers)
    print(f"Avaliando {len(test_ds)} imagens do split '{split}' (holdout de teste).")

    # Decodifica no menor limiar pedido; limiares maiores são filtros sobre
    # o mesmo resultado (o NMS só suprime caixas por outras de score maior).
    conf_min = min([conf_thresh] + list(sweep or []))
    all_pred_boxes_416, all_pred_scores, all_gt_boxes_416 = [], [], []
    per_image = []  # (caixas na imagem original, scores, vagas, grupo — ver `by`)

    try:
        from tqdm import tqdm
        pbar = tqdm(test_dl, desc=f"Avaliando split '{split}'")
    except ImportError:
        pbar = test_dl

    with torch.no_grad():
        for imgs, targets, masks, metas in pbar:
            imgs = imgs.to(device)
            preds = model(imgs)  # (B, S, S, A, 5+C)

            for b in range(imgs.shape[0]):
                boxes, scores, _cls = decode_predictions(preds[b], conf_thresh=conf_min,
                                                          anchors_grid=cfg["anchors_grid"],
                                                          stride=cfg["stride"])
                keep = nms(boxes, scores, iou_thresh=nms_iou)
                boxes, scores = boxes[keep].cpu(), scores[keep].cpu()
                meta = metas[b]
                per_image.append((rescale_boxes(boxes, meta["orig_w"], meta["orig_h"]), scores,
                                  meta["all_spots"], meta[by]))
                above = scores > conf_thresh
                boxes, scores = boxes[above], scores[above]

                # GT em 416x416 (para o mAP, que é calculado na mesma escala das predições).
                # Vem das caixas reais, não do target codificado (que pode perder carros).
                gt_boxes_416 = metas[b]["gt_boxes_416"]

                # Rótulo-proxy (PKLot): só as vagas são anotadas. Uma detecção cujo
                # centro não está em nenhuma vaga não tem como ser julgada, então
                # fica fora do mAP (região "don't care"), em vez de contar como FP.
                boxes_map, scores_map = boxes, scores
                spots = metas[b]["spots_416"]
                if metas[b]["label_mode"] == "proxy" and boxes.numel() and spots.numel():
                    c = (boxes[:, :2] + boxes[:, 2:]) / 2
                    inside = ((c[:, None, 0] >= spots[:, 0]) & (c[:, None, 0] <= spots[:, 2]) &
                              (c[:, None, 1] >= spots[:, 1]) & (c[:, None, 1] <= spots[:, 3])).any(1)
                    boxes_map, scores_map = boxes[inside], scores[inside]

                all_pred_boxes_416.append(boxes_map)
                all_pred_scores.append(scores_map)
                all_gt_boxes_416.append(gt_boxes_416)

    ap, precision_curve, recall_curve = compute_map(
        all_pred_boxes_416, all_pred_scores, all_gt_boxes_416, iou_thresh=map_iou_thresh
    )
    print(f"\n=== Detecção (espaço 416x416) ===")
    print(f"AP@IoU={map_iou_thresh}: {ap:.4f}")

    # Mapeamento espacial (pilar 3): caixas reprojetadas x vagas, por grupo (`by`)
    def spatial(conf):
        by_lot = {}
        for boxes_orig, scores, spots, lot in per_image:
            yt, yp = evaluate_spatial_mapping(boxes_orig[scores > conf], spots,
                                              iou_thresh=spatial_iou_thresh)
            t, p = by_lot.setdefault(lot, ([], []))
            t.extend(yt)
            p.extend(yp)
        y_true = [v for t, _ in by_lot.values() for v in t]
        y_pred = [v for _, p in by_lot.values() for v in p]
        return (confusion_and_metrics(y_true, y_pred),
                {lot: confusion_and_metrics(t, p) for lot, (t, p) in sorted(by_lot.items())})

    spatial_metrics, per_lot = spatial(conf_thresh)
    if not any(spots for _, _, spots, _ in per_image):  # ex.: CARPK — só detecção pura
        print("\n(sem vagas anotadas neste split: mapeamento espacial não se aplica)")
        return {"AP": ap}
    print_metrics(f"\n=== Mapeamento espacial Ocupado/Livre (IoU >= {spatial_iou_thresh}) ===",
                  spatial_metrics)
    if len(per_lot) > 1:
        for lot, m in per_lot.items():
            print_metrics(f"\n--- {lot} ---", m)

    if sweep:
        print(f"\n=== Sensibilidade ao limiar de confiança (IoU espacial >= {spatial_iou_thresh}) ===")
        print("| conf | Precisão | Recall | F1 | Acurácia |\n|---|---|---|---|---|")
        for t in sorted(sweep):
            m, _ = spatial(t)
            print(f"| {t:.2f} | {m['precision']:.4f} | {m['recall']:.4f} | {m['f1']:.4f} | {m['accuracy']:.4f} |")

    return {"AP": ap, "spatial": spatial_metrics, "per_lot": per_lot}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--split", default="by_lot",
                        help="by_lot | by_weather | pucpr_to_ufpr | ext_pucpr_to_ufpr | ext_by_lot | carpk_test | cnrpark_test")
    parser.add_argument("--conf-thresh", type=float, default=0.3)
    parser.add_argument("--spatial-iou-thresh", type=float, default=0.3)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--by", choices=["lot", "weather", "camera"], default="lot",
                        help="agrupa as métricas parciais por estacionamento, clima ou câmera")
    parser.add_argument("--sweep", type=float, nargs="*",
                        help="limiares de confiança para a tabela de sensibilidade, ex.: 0.1 0.2 0.3 0.5")
    args = parser.parse_args()

    evaluate(args.checkpoint, split=args.split, conf_thresh=args.conf_thresh,
              spatial_iou_thresh=args.spatial_iou_thresh, sweep=args.sweep, workers=args.workers, by=args.by)
