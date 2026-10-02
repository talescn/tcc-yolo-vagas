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

from model import YoloLite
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


def evaluate(checkpoint_path, split="by_lot", conf_thresh=0.3, nms_iou=0.45,
             map_iou_thresh=0.5, spatial_iou_thresh=0.3, device=None):
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")

    ckpt = torch.load(checkpoint_path, map_location=device)
    model = YoloLite().to(device)
    model.load_state_dict(ckpt["model_state"])
    model.eval()

    test_ds = PKLotYoloDataset.from_split(split, "test")
    test_dl = DataLoader(test_ds, batch_size=8, shuffle=False, collate_fn=collate_fn)
    print(f"Avaliando {len(test_ds)} imagens do split '{split}' (holdout de teste).")

    all_pred_boxes_416, all_pred_scores, all_gt_boxes_416 = [], [], []
    y_true_all, y_pred_all = [], []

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
                boxes, scores, _cls = decode_predictions(preds[b], conf_thresh=conf_thresh)
                keep = nms(boxes, scores, iou_thresh=nms_iou)
                boxes, scores = boxes[keep].cpu(), scores[keep].cpu()

                # GT em 416x416 (para o mAP, que é calculado na mesma escala das predicoes)
                gt_boxes_416 = []
                m = masks[b]
                t = targets[b]
                # reconstroi caixas GT em pixels 416 a partir do target codificado
                from anchors import ANCHORS_GRID, STRIDE, build_grid_xy, cxcywh_to_xyxy
                grid_xy = build_grid_xy(t.shape[0])
                idxs = m.nonzero(as_tuple=False)
                for (gj, gi, ga) in idxs:
                    tx, ty, tw, th, _ = t[gj, gi, ga]
                    cx = (tx + gi) * STRIDE
                    cy = (ty + gj) * STRIDE
                    w = torch.exp(tw) * ANCHORS_GRID[ga, 0] * STRIDE
                    h = torch.exp(th) * ANCHORS_GRID[ga, 1] * STRIDE
                    gt_boxes_416.append(cxcywh_to_xyxy(torch.tensor([cx, cy, w, h])))
                gt_boxes_416 = torch.stack(gt_boxes_416) if gt_boxes_416 else torch.zeros(0, 4)

                all_pred_boxes_416.append(boxes)
                all_pred_scores.append(scores)
                all_gt_boxes_416.append(gt_boxes_416)

                # Reprojeta pra imagem original e faz o mapeamento espacial (pilar 3)
                meta = metas[b]
                boxes_orig = rescale_boxes(boxes, meta["orig_w"], meta["orig_h"])
                yt, yp = evaluate_spatial_mapping(boxes_orig, meta["all_spots"],
                                                    iou_thresh=spatial_iou_thresh)
                y_true_all.extend(yt)
                y_pred_all.extend(yp)

    ap, precision_curve, recall_curve = compute_map(
        all_pred_boxes_416, all_pred_scores, all_gt_boxes_416, iou_thresh=map_iou_thresh
    )
    print(f"\n=== Detecção (espaço 416x416) ===")
    print(f"AP@IoU={map_iou_thresh}: {ap:.4f}")

    spatial_metrics = confusion_and_metrics(y_true_all, y_pred_all)
    print(f"\n=== Mapeamento espacial Ocupado/Livre (IoU >= {spatial_iou_thresh}) ===")
    print("Matriz de confusão:", spatial_metrics["confusion_matrix"])
    print(f"Precisão: {spatial_metrics['precision']:.4f} | "
          f"Recall: {spatial_metrics['recall']:.4f} | "
          f"F1: {spatial_metrics['f1']:.4f} | "
          f"Acurácia: {spatial_metrics['accuracy']:.4f}")

    return {"AP": ap, "spatial": spatial_metrics}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--split", choices=["by_lot", "by_weather"], default="by_lot")
    parser.add_argument("--conf-thresh", type=float, default=0.3)
    parser.add_argument("--spatial-iou-thresh", type=float, default=0.3)
    args = parser.parse_args()

    evaluate(args.checkpoint, split=args.split, conf_thresh=args.conf_thresh,
              spatial_iou_thresh=args.spatial_iou_thresh)
