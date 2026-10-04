"""
diagnostico_memorizacao.py
--------------------------
Testes de intervenção para responder: o modelo aprendeu "o que é um carro" ou
decorou "onde ficam as vagas ocupadas" das 3 câmeras fixas do PKLot?

Testes (todos no espaço 416x416, mesmo pré-processamento do treino):
  0) Baseline CEGO: prevê ocupado/livre por vaga usando só a frequência de
     ocupação daquela vaga no treino — sem olhar a imagem.
  1) Recall de referência: carros GT detectados na imagem original.
  2) Carro colado FORA de vaga: recorta um carro e cola num lugar sem vaga.
     Um detector de carros deveria encontrá-lo.
  3) Carro colado em VAGA LIVRE: mesmo recorte, colado numa vaga vazia.
  4) Translação: desloca a imagem inteira; um detector de carros acompanha.
  5) Borrão forte: carros viram manchas. Se o modelo ainda "acha" carros nas
     vagas, está usando o layout/contexto, não a aparência do carro.
  6) Imagem cinza: quantas detecções saem de uma imagem sem conteúdo.

Uso:
    python diagnostico/diagnostico_memorizacao.py \
        --checkpoint checkpoints/yolo_lite_by_weather_final.pt --split by_weather
"""

import argparse
import json
import random
import sys
from collections import defaultdict
from pathlib import Path

import torch
import torch.nn.functional as F
import torchvision.transforms.functional as TF

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from model import load_model  # noqa: E402
from anchors import decode_predictions, nms, box_iou, IMG_SIZE  # noqa: E402
from dataset import PKLotYoloDataset, load_index  # noqa: E402

OUT_DIR = Path(__file__).resolve().parent / "resultados"


def spots_416(meta):
    sx, sy = IMG_SIZE / meta["orig_w"], IMG_SIZE / meta["orig_h"]
    boxes = [[b[0] * sx, b[1] * sy, b[2] * sx, b[3] * sy] for b in (s["bbox"] for s in meta["all_spots"])]
    occ = [s["status"] == "occupied" for s in meta["all_spots"]]
    return torch.tensor(boxes, dtype=torch.float32).reshape(-1, 4), torch.tensor(occ, dtype=torch.bool)


CFG = {}


@torch.no_grad()
def detect(model, img, device, conf):
    pred = model(img.unsqueeze(0).to(device))[0]
    boxes, scores, _ = decode_predictions(pred, conf_thresh=conf, anchors_grid=CFG["anchors_grid"],
                                          stride=CFG["stride"])
    keep = nms(boxes, scores, iou_thresh=0.45)
    return boxes[keep].cpu()


def hit(dets, box, thr):
    if dets.numel() == 0:
        return False
    return box_iou(box.unsqueeze(0), dets)[0].max().item() >= thr


def recall_of(dets, gt, thr):
    if gt.numel() == 0:
        return 0, 0
    if dets.numel() == 0:
        return 0, len(gt)
    return int((box_iou(gt, dets).max(1).values >= thr).sum()), len(gt)


def ib(b):
    return [int(round(v)) for v in b.tolist()]


def paste(img, src_box, dst_box):
    """Recorta a região src_box da imagem e cola (redimensionada) em dst_box."""
    x1, y1, x2, y2 = ib(src_box)
    patch = img[:, y1:y2, x1:x2]
    X1, Y1, X2, Y2 = ib(dst_box)
    if patch.numel() == 0 or X2 <= X1 or Y2 <= Y1:
        return None
    patch = F.interpolate(patch.unsqueeze(0), size=(Y2 - Y1, X2 - X1), mode="bilinear",
                          align_corners=False)[0]
    out = img.clone()
    out[:, Y1:Y2, X1:X2] = patch
    return out


def random_free_location(w, h, all_spots, rng, tries=200):
    """Lugar da imagem que não encosta em nenhuma vaga (IoU == 0)."""
    for _ in range(tries):
        x1 = rng.uniform(0, IMG_SIZE - w)
        y1 = rng.uniform(0, IMG_SIZE - h)
        cand = torch.tensor([x1, y1, x1 + w, y1 + h])
        if all_spots.numel() == 0 or box_iou(cand.unsqueeze(0), all_spots).max().item() == 0:
            return cand
    return None


def blind_baseline(split):
    """Prevê cada vaga pela taxa de ocupação dela no treino (chave = lote + bbox)."""
    data = ROOT / "data"
    index = {s["filepath"]: s for s in load_index()}  # PKLot + externos (CNRPark-EXT)
    splits = json.load(open(data / "splits.json"))[split]

    def key(s, sp):
        return (s["lot"], tuple(round(v) for v in sp["bbox"]))

    freq = defaultdict(lambda: [0, 0])
    for fp in splits["train"]:
        s = index[fp]
        for sp in s["all_spots"]:
            f = freq[key(s, sp)]
            f[0] += sp["status"] == "occupied"
            f[1] += 1

    correct = total = unseen = 0
    for fp in splits["test"]:
        s = index[fp]
        for sp in s["all_spots"]:
            k = key(s, sp)
            if k in freq:
                pred = freq[k][0] / freq[k][1] >= 0.5
            else:
                unseen += 1
                pred = False
            correct += pred == (sp["status"] == "occupied")
            total += 1
    return {"acuracia": correct / max(total, 1), "vagas_avaliadas": total,
            "vagas_nunca_vistas_no_treino": unseen}


def save_example(img, dets, highlight, path):
    from PIL import ImageDraw
    pil = TF.to_pil_image(img.clamp(0, 1))
    d = ImageDraw.Draw(pil)
    for b in dets.tolist():
        d.rectangle(b, outline=(255, 40, 40), width=2)
    if highlight is not None:
        d.rectangle(highlight.tolist(), outline=(40, 255, 40), width=2)
    pil.resize((832, 832)).save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--checkpoint", default=str(ROOT / "checkpoints/yolo_lite_by_weather_final.pt"))
    ap.add_argument("--split", default="by_weather")
    ap.add_argument("--n-images", type=int, default=300)
    ap.add_argument("--conf", type=float, default=0.3)
    ap.add_argument("--iou", type=float, default=0.3, help="IoU p/ considerar que o carro foi achado")
    ap.add_argument("--shift", type=int, default=40, help="deslocamento em px (espaço 416)")
    args = ap.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model, cfg = load_model(args.checkpoint, device)
    CFG.update(cfg)

    ds = PKLotYoloDataset.from_split(args.split, "test")
    rng = random.Random(0)
    ids = sorted(rng.sample(range(len(ds)), min(args.n_images, len(ds))))

    OUT_DIR.mkdir(exist_ok=True)
    ck = Path(args.checkpoint).stem
    ex_dir = OUT_DIR / f"exemplos_{ck}_{args.split}"
    ex_dir.mkdir(exist_ok=True)

    c = defaultdict(int)
    per_lot = defaultdict(lambda: defaultdict(int))
    saved = defaultdict(int)

    for n, i in enumerate(ids):
        img, _t, _m, meta = ds[i]
        spots, occ = spots_416(meta)
        gt = spots[occ]
        empty = spots[~occ]
        lot = meta["lot"]

        # 1) referência
        dets = detect(model, img, device, args.conf)
        h_, t_ = recall_of(dets, gt, args.iou)
        c["orig_hit"] += h_; c["orig_tot"] += t_
        per_lot[lot]["orig_hit"] += h_; per_lot[lot]["orig_tot"] += t_

        # só usa como "doador" carros que o modelo DETECTA na imagem original:
        # assim, se sumirem depois de mudar de lugar, o problema é o lugar.
        donors = [b for b in gt if hit(dets, b, args.iou)]
        if donors:
            src = rng.choice(donors)
            w, h = (src[2] - src[0]).item(), (src[3] - src[1]).item()

            # 2) carro colado fora de vaga
            loc = random_free_location(w, h, spots, rng)
            if loc is not None:
                im2 = paste(img, src, loc)
                if im2 is not None:
                    d2 = detect(model, im2, device, args.conf)
                    ok = hit(d2, loc, args.iou)
                    c["fora_hit"] += ok; c["fora_tot"] += 1
                    per_lot[lot]["fora_hit"] += ok; per_lot[lot]["fora_tot"] += 1
                    if saved["fora"] < 6:
                        save_example(im2, d2, loc, ex_dir / f"carro_fora_da_vaga_{saved['fora']}.jpg")
                        saved["fora"] += 1

            # 3) carro colado numa vaga livre
            if len(empty):
                dst = empty[rng.randrange(len(empty))]
                im3 = paste(img, src, dst)
                if im3 is not None:
                    d3 = detect(model, im3, device, args.conf)
                    ok = hit(d3, dst, args.iou)
                    c["vaga_hit"] += ok; c["vaga_tot"] += 1
                    per_lot[lot]["vaga_hit"] += ok; per_lot[lot]["vaga_tot"] += 1
                    if saved["vaga"] < 6:
                        save_example(im3, d3, dst, ex_dir / f"carro_em_vaga_livre_{saved['vaga']}.jpg")
                        saved["vaga"] += 1

        # 4) translação (desloca imagem para a direita/baixo, completa com preto)
        s = args.shift
        im4 = torch.zeros_like(img)
        im4[:, s:, s:] = img[:, :-s, :-s]
        gt4 = gt + s
        gt4 = gt4[(gt4[:, 2] <= IMG_SIZE) & (gt4[:, 3] <= IMG_SIZE)]
        d4 = detect(model, im4, device, args.conf)
        h_, t_ = recall_of(d4, gt4, args.iou)
        c["shift_hit"] += h_; c["shift_tot"] += t_
        if saved["shift"] < 3:
            save_example(im4, d4, None, ex_dir / f"imagem_deslocada_{saved['shift']}.jpg")
            saved["shift"] += 1

        # 5) borrão forte
        im5 = TF.gaussian_blur(img, kernel_size=41, sigma=10.0)
        d5 = detect(model, im5, device, args.conf)
        h_, t_ = recall_of(d5, gt, args.iou)
        c["blur_hit"] += h_; c["blur_tot"] += t_
        c["blur_dets"] += len(d5)
        if saved["blur"] < 3:
            save_example(im5, d5, None, ex_dir / f"imagem_borrada_{saved['blur']}.jpg")
            saved["blur"] += 1

        if (n + 1) % 50 == 0:
            print(f"  {n + 1}/{len(ids)} imagens")

    # 6) imagem cinza
    gray = torch.full((3, IMG_SIZE, IMG_SIZE), 0.45)
    c["cinza_dets"] = len(detect(model, gray, device, args.conf))

    pct = lambda a, b: 100.0 * c[a] / max(c[b], 1)  # noqa: E731
    res = {
        "checkpoint": Path(args.checkpoint).name,
        "split": args.split,
        "imagens": len(ids),
        "0_baseline_cego_sem_olhar_imagem": blind_baseline(args.split),
        "1_recall_original_%": pct("orig_hit", "orig_tot"),
        "2_carro_colado_FORA_de_vaga_detectado_%": pct("fora_hit", "fora_tot"),
        "3_carro_colado_em_VAGA_LIVRE_detectado_%": pct("vaga_hit", "vaga_tot"),
        f"4_recall_imagem_deslocada_{args.shift}px_%": pct("shift_hit", "shift_tot"),
        "5_recall_imagem_borrada_%": pct("blur_hit", "blur_tot"),
        "5_deteccoes_por_imagem_borrada": c["blur_dets"] / len(ids),
        "6_deteccoes_em_imagem_cinza": c["cinza_dets"],
        "por_estacionamento": {
            lot: {
                "recall_original_%": 100 * v["orig_hit"] / max(v["orig_tot"], 1),
                "fora_de_vaga_%": 100 * v["fora_hit"] / max(v["fora_tot"], 1),
                "vaga_livre_%": 100 * v["vaga_hit"] / max(v["vaga_tot"], 1),
            } for lot, v in per_lot.items()
        },
        "contagens": dict(c),
    }
    out = OUT_DIR / f"resultado_{ck}_{args.split}.json"
    out.write_text(json.dumps(res, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(res, indent=2, ensure_ascii=False))
    print(f"\nSalvo em {out} (exemplos em {ex_dir})")


if __name__ == "__main__":
    main()
