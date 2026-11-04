"""Figura: por que a regra de IoU falha na câmera 1 do CNRPark-EXT.

Ciano = carro detectado (confiança 0,30); vermelho = vaga ocupada pela regra
IoU >= 0,3; amarelo = vaga ocupada que a regra marcou como livre; verde = livre.
O número em cada vaga é o maior IoU com uma detecção.

Uso: python logs/figura_camera1_regra.py [checkpoint [foto]]   (padrão: ext_by_lot)
Figura 9 do artigo: ... ext_pucpr_plus_to_ufpr_best.pt 2015-11-16_1440.jpg
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import torch  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

from model import load_model  # noqa: E402
from anchors import decode_predictions, nms, box_iou  # noqa: E402
from dataset import PKLotYoloDataset  # noqa: E402
from eval import rescale_boxes  # noqa: E402

if __name__ == "__main__":
    device = "cuda" if torch.cuda.is_available() else "cpu"
    ck = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "checkpoints" / "yolo_lite_v2_ext_by_lot_best.pt"
    model, cfg = load_model(ck, device)
    ds = PKLotYoloDataset.from_split("cnrpark_test", "test")
    cam1 = [i for i, f in enumerate(ds.filepaths) if "camera1" in f and "SUNNY" not in f]
    foto = sys.argv[2] if len(sys.argv) > 2 else None   # ex.: 2015-11-16_1440.jpg
    idx = next(i for i in cam1 if ds.filepaths[i].endswith(foto)) if foto else cam1[40]
    img, _, _, meta = ds[idx]
    with torch.no_grad():
        p = model(img[None].to(device))[0]
    b, s, _ = decode_predictions(p, conf_thresh=0.3, anchors_grid=cfg["anchors_grid"], stride=cfg["stride"])
    b = rescale_boxes(b[nms(b, s, 0.45)].cpu(), meta["orig_w"], meta["orig_h"])

    im = Image.open(meta["filepath"]).convert("RGB")
    d = ImageDraw.Draw(im)
    for x in b.tolist():
        d.rectangle(x, outline=(0, 229, 255), width=1)
    spots = torch.tensor([sp["bbox"] for sp in meta["all_spots"]])
    iou = box_iou(spots, b).max(1).values if b.numel() else torch.zeros(len(spots))
    for sp, v in zip(meta["all_spots"], iou.tolist()):
        col = (255, 40, 40) if v >= 0.3 else ((255, 200, 0) if sp["status"] == "occupied" else (0, 220, 60))
        d.rectangle(sp["bbox"], outline=col, width=2)
        d.text((sp["bbox"][0] + 2, sp["bbox"][1] + 2), f"{v:.2f}", fill=col)
    sufixo = "" if len(sys.argv) == 1 else "_" + ck.stem.replace("yolo_lite_v2_", "").replace("_best", "")
    out = ROOT / "diagnostico" / "resultados" / f"regra_ocupacao_cnrpark_camera1{sufixo}.jpg"
    im.save(out, quality=90)
    print(Path(meta["filepath"]).name, f"{len(b)} detecções ->", out)
