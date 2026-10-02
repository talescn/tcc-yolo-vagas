"""
external_data.py
----------------
Importa datasets com caixas de CARROS REAIS (não vagas) para o índice de treino:

  - CARPK   (Hsieh et al., ICCV 2017): ~90 mil carros, imagens de drone.
  - PUCPR+  (mesmo artigo): as imagens do PUCPR do PKLot re-anotadas com a
            caixa de TODOS os carros (inclusive os fora das vagas).
  Download oficial (formulário de licença): https://lafi.github.io/LPN/

Formatos aceitos:
  1) devkit oficial:  <pasta>/.../Images/*.png|jpg  +  Annotations/*.txt
     (uma linha por carro: "x1 y1 x2 y2 classe")  +  ImageSets/{train,test}.txt
  2) COCO JSON:       --coco anotacoes.json --images pasta_das_imagens --name NOME

Gera data/index_external.json (label_mode = "full") e acrescenta em
data/splits.json:
  - ext_holdout_ufpr : treina só nos externos, testa em UFPR04 + UFPR05
                       (estacionamentos que o modelo nunca viu)
  - ext_plus_ufpr04  : externos + UFPR04 (proxy), testa em UFPR05
                       (comparável direto com o split by_lot)

Uso:
    python external_data.py --carpk C:/dados/CARPK_devkit --pucpr-plus C:/dados/PUCPR+_devkit
    python train.py --split ext_holdout_ufpr --epochs 60
"""

import argparse
import json
from pathlib import Path

from PIL import Image

from dataset import DATA_DIR, EXTERNAL_INDEX


def _find_dir(root, name):
    hits = [p for p in Path(root).rglob(name) if p.is_dir()]
    if not hits:
        raise FileNotFoundError(f"Pasta '{name}' não encontrada dentro de {root}")
    return hits[0]


def load_devkit(root, source):
    images_dir = _find_dir(root, "Images")
    ann_dir = images_dir.parent / "Annotations"
    sets_dir = images_dir.parent / "ImageSets"
    subset_of = {}
    for subset in ("train", "test"):
        f = sets_dir / f"{subset}.txt"
        if f.exists():
            for name in f.read_text().split():
                subset_of[name] = subset

    entries = []
    for img_path in sorted(p for p in images_dir.iterdir() if p.suffix.lower() in {".png", ".jpg", ".jpeg"}):
        ann = ann_dir / f"{img_path.stem}.txt"
        boxes = []
        if ann.exists():
            for line in ann.read_text().splitlines():
                parts = line.replace(",", " ").split()
                if len(parts) >= 4:
                    x1, y1, x2, y2 = map(float, parts[:4])
                    if x2 > x1 and y2 > y1:
                        boxes.append([x1, y1, x2, y2])
        w, h = Image.open(img_path).size
        entries.append(_entry(img_path, w, h, boxes, source, subset_of.get(img_path.stem, "train")))
    return entries


def load_coco(json_path, images_dir, source):
    coco = json.loads(Path(json_path).read_text())
    boxes_of = {}
    for a in coco["annotations"]:
        x, y, w, h = a["bbox"]
        boxes_of.setdefault(a["image_id"], []).append([x, y, x + w, y + h])
    entries = []
    for im in coco["images"]:
        p = Path(images_dir) / im["file_name"]
        if p.exists():
            entries.append(_entry(p, im["width"], im["height"], boxes_of.get(im["id"], []), source, "train"))
    return entries


def _entry(path, w, h, boxes, source, subset):
    return {"filepath": str(Path(path).resolve()), "img_w": w, "img_h": h,
            "lot": source, "weather": "", "car_boxes": boxes, "all_spots": [],
            "label_mode": "full", "subset": subset}


def add_external_splits(external):
    with open(DATA_DIR / "index.json") as f:
        pklot = json.load(f)
    with open(DATA_DIR / "splits.json") as f:
        splits = json.load(f)

    ext = [e["filepath"] for e in external]
    ufpr04 = [s["filepath"] for s in pklot if s["lot"] == "UFPR04"]
    ufpr05 = [s["filepath"] for s in pklot if s["lot"] == "UFPR05"]
    splits["ext_holdout_ufpr"] = {"mode": "external", "holdout": "UFPR04+UFPR05",
                                  "train": ext, "test": ufpr04 + ufpr05}
    splits["ext_plus_ufpr04"] = {"mode": "external", "holdout": "UFPR05",
                                 "train": ext + ufpr04, "test": ufpr05}
    with open(DATA_DIR / "splits.json", "w") as f:
        json.dump(splits, f)
    for k in ("ext_holdout_ufpr", "ext_plus_ufpr04"):
        print(f"Split {k:18s} -> treino: {len(splits[k]['train'])} | teste: {len(splits[k]['test'])}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--carpk", help="pasta do CARPK_devkit")
    ap.add_argument("--pucpr-plus", help="pasta do PUCPR+_devkit")
    ap.add_argument("--coco", help="anotações COCO JSON (alternativa ao devkit)")
    ap.add_argument("--images", help="pasta das imagens do --coco")
    ap.add_argument("--name", default="COCO", help="nome da fonte do --coco")
    args = ap.parse_args()

    external = []
    if args.carpk:
        external += load_devkit(args.carpk, "CARPK")
    if args.pucpr_plus:
        external += load_devkit(args.pucpr_plus, "PUCPR+")
    if args.coco:
        external += load_coco(args.coco, args.images, args.name)
    if not external:
        ap.error("informe --carpk, --pucpr-plus e/ou --coco")

    with open(EXTERNAL_INDEX, "w") as f:
        json.dump(external, f)
    for src in sorted({e["lot"] for e in external}):
        es = [e for e in external if e["lot"] == src]
        print(f"{src}: {len(es)} imagens, {sum(len(e['car_boxes']) for e in es)} carros")
    print(f"Índice externo salvo em {EXTERNAL_INDEX}")
    add_external_splits(external)


if __name__ == "__main__":
    main()
