"""
analise_regra_ocupacao.py
-------------------------
Separa os erros do mapeamento espacial em duas causas:
  (a) o detector não achou o carro (nenhuma caixa encosta na vaga);
  (b) achou, mas a regra de decisão rejeitou (caixa sobre a vaga com IoU < limiar).

Compara as duas regras da fundamentação (seção 2.3.1), ambas com limiar fixado
antes do teste: IoU vaga × carro >= 0,3 (eval.py) e razão de cobertura
|vaga ∩ carro| / |vaga| >= 0,2 (live_demo.py). As métricas saem por grupo
(câmera, estacionamento ou clima).

Uso:
    python diagnostico/analise_regra_ocupacao.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split cnrpark_test
"""

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

import torch
from torch.utils.data import DataLoader

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from model import load_model  # noqa: E402
from anchors import decode_predictions, nms, box_iou  # noqa: E402
from dataset import PKLotYoloDataset, collate_fn  # noqa: E402
from eval import rescale_boxes, confusion_and_metrics  # noqa: E402


def coverage(spots, dets):
    """(n_vagas, n_det): fração da área de cada vaga coberta por cada detecção."""
    lt = torch.max(spots[:, None, :2], dets[None, :, :2])
    rb = torch.min(spots[:, None, 2:], dets[None, :, 2:])
    inter = (rb - lt).clamp(min=0).prod(-1)
    area = (spots[:, 2:] - spots[:, :2]).prod(-1).clamp(min=1e-6)
    return inter / area[:, None]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--checkpoint", required=True)
    ap.add_argument("--split", default="cnrpark_test")
    ap.add_argument("--by", choices=["lot", "weather", "camera"], default="camera")
    ap.add_argument("--conf", type=float, default=0.3)
    ap.add_argument("--iou", type=float, default=0.3)
    ap.add_argument("--cover", type=float, default=0.2)
    ap.add_argument("--workers", type=int, default=3)
    args = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model, cfg = load_model(args.checkpoint, device)
    ds = PKLotYoloDataset.from_split(args.split, "test")
    dl = DataLoader(ds, batch_size=8, shuffle=False, collate_fn=collate_fn, num_workers=args.workers)

    yt = defaultdict(list)
    yp = {"iou": defaultdict(list), "cover": defaultdict(list)}
    fn_causa = defaultdict(lambda: {"sem_deteccao": 0, "regra_rejeitou": 0})
    with torch.no_grad():
        for imgs, _t, _m, metas in dl:
            preds = model(imgs.to(device))
            for b, meta in enumerate(metas):
                if not meta["all_spots"]:
                    continue
                boxes, scores, _ = decode_predictions(preds[b], conf_thresh=args.conf,
                                                     anchors_grid=cfg["anchors_grid"], stride=cfg["stride"])
                boxes = boxes[nms(boxes, scores, iou_thresh=0.45)].cpu()
                boxes = rescale_boxes(boxes, meta["orig_w"], meta["orig_h"])
                spots = torch.tensor([s["bbox"] for s in meta["all_spots"]], dtype=torch.float32)
                occ = [s["status"] == "occupied" for s in meta["all_spots"]]
                if boxes.numel():
                    best_iou = box_iou(spots, boxes).max(1).values
                    best_cov = coverage(spots, boxes).max(1).values
                else:
                    best_iou = best_cov = torch.zeros(len(spots))
                g = meta[args.by]
                for o, i, c in zip(occ, best_iou.tolist(), best_cov.tolist()):
                    yt[g].append(int(o))
                    yp["iou"][g].append(int(i >= args.iou))
                    yp["cover"][g].append(int(c >= args.cover))
                    if o and i < args.iou:
                        fn_causa[g]["sem_deteccao" if c == 0 else "regra_rejeitou"] += 1

    linhas = []
    for g in sorted(yt) + ["TOTAL"]:
        t = sum(yt.values(), []) if g == "TOTAL" else yt[g]
        mi = confusion_and_metrics(t, sum(yp["iou"].values(), []) if g == "TOTAL" else yp["iou"][g])
        mc = confusion_and_metrics(t, sum(yp["cover"].values(), []) if g == "TOTAL" else yp["cover"][g])
        fc = ({k: sum(fn_causa[x][k] for x in fn_causa) for k in ("sem_deteccao", "regra_rejeitou")}
              if g == "TOTAL" else fn_causa[g])
        linhas.append((g, mi, mc, fc))

    print(f"Checkpoint: {Path(args.checkpoint).name} | split: {args.split} | confiança {args.conf}")
    print(f"| {args.by} | F1 IoU>={args.iou} | recall IoU | F1 cobertura>={args.cover} | recall cobertura | "
          f"precisão cobertura | FN (IoU): sem detecção / regra rejeitou |")
    print("|---|---|---|---|---|---|---|")
    for g, mi, mc, fc in linhas:
        print(f"| {g} | {mi['f1']:.4f} | {mi['recall']:.4f} | {mc['f1']:.4f} | {mc['recall']:.4f} | "
              f"{mc['precision']:.4f} | {fc['sem_deteccao']} / {fc['regra_rejeitou']} |")

    out = ROOT / "diagnostico" / "resultados" / f"regra_ocupacao_{Path(args.checkpoint).stem}_{args.split}_{args.by}.json"
    out.write_text(json.dumps({g: {"iou": mi, "cobertura": mc, "fn_causa": fc} for g, mi, mc, fc in linhas},
                              indent=2, ensure_ascii=False))
    print("Salvo em", out)


if __name__ == "__main__":
    main()
