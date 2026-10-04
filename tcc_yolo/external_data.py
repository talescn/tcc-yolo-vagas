"""
external_data.py
----------------
Importa datasets com caixas de CARROS REAIS (não vagas) para o índice de treino:

  - CARPK   (Hsieh et al., ICCV 2017): 1.448 imagens de drone (~40 m de
            altura) de 4 estacionamentos, ~90 mil carros. O devkit já separa
            treino (3 estacionamentos, 6 voos) e teste (o estacionamento TPZ).
  - PUCPR+  (mesmo artigo): 125 imagens do PUCPR do PKLot re-anotadas com a
            caixa de TODOS os carros (inclusive os fora das vagas). São os
            mesmos arquivos do PKLot — cada uma é ligada à sua "gêmea" no
            index.json, para herdar clima/dia e cair no mesmo grupo de validação.
  Download oficial (formulário de licença): https://lafi.github.io/LPN/
  - CNRPark-EXT (Amato et al., 2017): 9 câmeras de um estacionamento na
            Itália (Pisa), 3 climas — só para TESTE, como terceiro
            estacionamento nunca visto. As fotos (CNR-EXT_FULL_IMAGE_1000x750.tar)
            não trazem a ocupação; ela vem do CNRPark+EXT.csv (http://cnrpark.it).

Formatos aceitos:
  1) devkit oficial:  <pasta>/.../Images/*.png|jpg  +  Annotations/*.txt
     (uma linha por carro: "x1 y1 x2 y2 classe")  +  ImageSets/{train,test}.txt
  2) COCO JSON:       --coco anotacoes.json --images pasta_das_imagens --name NOME

Gera data/index_external.json (label_mode = "full") e acrescenta em
data/splits.json (o CARPK de teste nunca entra no treino):
  - ext_pucpr_to_ufpr : PUCPR + PUCPR+ + CARPK -> UFPR04 + UFPR05
                        (comparável ao pucpr_to_ufpr: mesmo teste)
  - ext_by_lot        : PUCPR + UFPR04 + PUCPR+ + CARPK -> UFPR05
                        (comparável ao by_lot)
  - ext_pucpr_carpk_to_ufpr / ext_pucpr_plus_to_ufpr : ablação do ext_pucpr_to_ufpr,
                        só com o CARPK ou só com o PUCPR+ (mesmo teste)
  - carpk_test        : só teste — estacionamento TPZ do CARPK (detecção pura)
  - cnrpark_test      : só teste — CNRPark-EXT (ocupação das vagas)
  - ext_all_to_cnrpark: PUCPR + UFPR04 + UFPR05 + PUCPR+ + CARPK -> CNRPark-EXT
                        (todos os dados rotulados; teste num estacionamento de outro país)

Uso:
    python external_data.py --carpk datasets/CARPK_devkit --pucpr-plus datasets/PUCPR+_devkit                             --cnrpark datasets --cnrpark-labels datasets/CNRPark+EXT.csv
    python train.py --split ext_pucpr_to_ufpr --epochs 60 --max-zoom 2.5 --rot90 --balance sqrt
"""

import argparse
import csv
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image

from dataset import DATA_DIR, EXTERNAL_INDEX

DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")
CARPK_SEQ_RE = re.compile(r"^(\d{8}_[A-Za-z0-9]+)_\d+$")  # 20160524_GF1_00026 -> voo 20160524_GF1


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
        e = _entry(img_path, w, h, boxes, source, subset_of.get(img_path.stem, "train"))
        m = CARPK_SEQ_RE.match(img_path.stem)
        if m:
            e["group"] = [source, m.group(1)]
        entries.append(e)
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


CNR_PATCH_RE = re.compile(r"(SUNNY|OVERCAST|RAINY)/(\d{4}-\d{2}-\d{2})/camera(\d)/"
                          r"\w_\d{4}-\d{2}-\d{2}_(\d{2})\.(\d{2})_C0?\d+_(\d+)\.jpg")
CNR_WEATHER = {"SUNNY": "Sunny", "OVERCAST": "Cloudy", "RAINY": "Rainy"}


def _cnr_labels(labels_path):
    """Lê o rótulo (0 = livre, 1 = ocupada) de cada recorte de vaga, seja do
    CNRPark+EXT.csv (colunas image_url e occupancy), seja de uma lista
    LABELS/*.txt do zip de recortes ("<caminho> <rótulo>"). Devolve
    {(clima, data, câmera, HHMM): {id_da_vaga: rótulo}}."""
    labels = {}
    with open(labels_path, newline="") as f:
        rows = list(csv.reader(f, delimiter="," if str(labels_path).endswith(".csv") else " "))
    header = [c.strip().lower() for c in rows[0]]
    occ_col = header.index("occupancy") if "occupancy" in header else -1
    for row in rows:
        m = next((CNR_PATCH_RE.search(c.replace("\\", "/")) for c in row if CNR_PATCH_RE.search(c.replace("\\", "/"))), None)
        if not m or row[occ_col].strip() not in ("0", "1"):
            continue
        weather, date, cam, hh, mm, slot = m.groups()
        labels.setdefault((weather, date, cam, hh + mm), {})[slot] = int(row[occ_col])
    return labels


def load_cnrpark(root, labels_path):
    """CNRPark-EXT (Amato et al., 2017): 9 câmeras de um estacionamento na
    Itália, fotos 1000x750 em FULL_IMAGE_1000x750/<CLIMA>/<DATA>/camera<N>/.
    As vagas vêm de camera<N>.csv (X, Y, W, H na resolução 2592x1944) e são
    quadrados centrados na vaga, não polígonos. Entra como "proxy" e só para
    teste: as caixas de carro são as vagas ocupadas, como no PKLot."""
    root = Path(root)
    full = _find_dir(root, "FULL_IMAGE_1000x750")
    slots = {}
    for f in sorted(root.rglob("camera*.csv")):
        cam = re.search(r"camera(\d)", f.name).group(1)
        slots[cam] = {r["SlotId"]: [float(r[k]) for k in ("X", "Y", "W", "H")]
                      for r in csv.DictReader(open(f, newline=""))}
    labels = _cnr_labels(labels_path)

    entries, missing = [], 0
    for img_path in sorted(full.rglob("*.jpg")):
        weather, date, cam_dir = img_path.parts[-4:-1]
        cam = cam_dir.replace("camera", "")
        hhmm = img_path.stem.split("_")[-1]
        lab = labels.get((weather, date, cam, hhmm))
        if not lab:
            missing += 1
            continue
        w, h = Image.open(img_path).size
        s = w / 2592
        spots = [{"bbox": [x * s, y * s, (x + bw) * s, (y + bh) * s],
                  "status": "occupied" if lab[sid] else "empty"}
                 for sid, (x, y, bw, bh) in slots[cam].items() if sid in lab]
        if not spots:
            missing += 1
            continue
        e = _entry(img_path, w, h, [sp["bbox"] for sp in spots if sp["status"] == "occupied"],
                   "CNRPark-EXT", "test")
        e.update(label_mode="proxy", weather=CNR_WEATHER[weather], all_spots=spots,
                 camera=f"camera{cam}", group=["CNRPark-EXT", date])
        entries.append(e)
    if missing:
        print(f"  [aviso] CNRPark-EXT: {missing} fotos sem rótulos de vaga foram ignoradas")
    return entries


def _entry(path, w, h, boxes, source, subset):
    return {"filepath": str(Path(path).resolve()), "img_w": w, "img_h": h,
            "lot": source, "weather": "", "car_boxes": boxes, "all_spots": [],
            "label_mode": "full", "subset": subset}


def _thumb(path):
    im = Image.open(path)
    im.draft("L", (160, 90))
    return np.asarray(im.convert("L").resize((64, 36)), dtype=np.float32)


def link_pklot_twins(entries, pklot, lot="PUCPR", max_diff=1.0):
    """Liga cada imagem do PUCPR+ ao arquivo idêntico do PKLot (diferença média
    de pixels < max_diff numa miniatura 64x36). A imagem passa a herdar clima,
    dia e grupo de validação da gêmea, e guarda as vagas dela (all_spots) para
    permitir o mapeamento espacial também nessas imagens."""
    cands = [s for s in pklot if s["lot"] == lot]
    print(f"Procurando as gêmeas do PUCPR+ entre {len(cands)} imagens do {lot} no PKLot...")
    thumbs = np.stack([_thumb(s["filepath"]) for s in cands])
    for e in entries:
        d = np.abs(thumbs - _thumb(e["filepath"])).mean((1, 2))
        j = int(d.argmin())
        if d[j] >= max_diff:
            print(f"  [aviso] {Path(e['filepath']).name}: sem gêmea no PKLot (diferença {d[j]:.1f})")
            continue
        twin = cands[j]
        e["twin"] = twin["filepath"]
        e["weather"] = twin["weather"]
        e["all_spots"] = twin["all_spots"]
        e["group"] = [lot, DATE_RE.search(Path(twin["filepath"]).name).group(1)]
    print(f"  {sum('twin' in e for e in entries)}/{len(entries)} imagens ligadas ao PKLot")


def add_external_splits(external, pklot):
    with open(DATA_DIR / "splits.json") as f:
        splits = json.load(f)

    def lot(name):
        return [s["filepath"] for s in pklot if s["lot"] == name]

    # O PUCPR+ inteiro vai para o treino: as 125 imagens já estão no PUCPR do
    # PKLot, que é treino em todos os splits — o "teste" do devkit não seria inédito.
    ext_train = [e["filepath"] for e in external if e["subset"] == "train" or e["lot"] == "PUCPR+"]
    carpk_test = [e["filepath"] for e in external if e["lot"] == "CARPK" and e["subset"] == "test"]
    pucpr, ufpr04, ufpr05 = lot("PUCPR"), lot("UFPR04"), lot("UFPR05")

    carpk_train = [f for f in ext_train if "CARPK" in f]
    plus = [e["filepath"] for e in external if e["lot"] == "PUCPR+"]
    new = {
        "ext_pucpr_to_ufpr": {"mode": "external", "holdout": "UFPR04+UFPR05",
                              "train": pucpr + ext_train, "test": ufpr04 + ufpr05},
        # ablação: qual das duas fontes de caixas reais explica o ganho?
        "ext_pucpr_carpk_to_ufpr": {"mode": "external", "holdout": "UFPR04+UFPR05",
                                    "train": pucpr + carpk_train, "test": ufpr04 + ufpr05},
        "ext_pucpr_plus_to_ufpr": {"mode": "external", "holdout": "UFPR04+UFPR05",
                                   "train": pucpr + plus, "test": ufpr04 + ufpr05},
        "ext_by_lot": {"mode": "external", "holdout": "UFPR05",
                       "train": pucpr + ufpr04 + ext_train, "test": ufpr05},
    }
    if carpk_test:
        new["carpk_test"] = {"mode": "external", "holdout": "CARPK (TPZ)",
                             "train": [], "test": carpk_test}
    cnr = [e["filepath"] for e in external if e["lot"] == "CNRPark-EXT"]
    if cnr:
        new["cnrpark_test"] = {"mode": "external", "holdout": "CNRPark-EXT",
                               "train": [], "test": cnr}
        new["ext_all_to_cnrpark"] = {"mode": "external", "holdout": "CNRPark-EXT",
                                     "train": pucpr + ufpr04 + ufpr05 + ext_train, "test": cnr}
    for old in ("ext_holdout_ufpr", "ext_plus_ufpr04"):  # nomes da primeira versão
        splits.pop(old, None)
    splits.update(new)
    with open(DATA_DIR / "splits.json", "w") as f:
        json.dump(splits, f)
    for k, v in new.items():
        print(f"Split {k:24s} -> treino: {len(v['train'])} | teste: {len(v['test'])}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--carpk", help="pasta do CARPK_devkit")
    ap.add_argument("--pucpr-plus", help="pasta do PUCPR+_devkit")
    ap.add_argument("--cnrpark", help="pasta com FULL_IMAGE_1000x750/ e camera1..9.csv do CNRPark-EXT")
    ap.add_argument("--cnrpark-labels", help="CNRPark+EXT.csv (ou LABELS/all.txt do zip de recortes)")
    ap.add_argument("--coco", help="anotações COCO JSON (alternativa ao devkit)")
    ap.add_argument("--images", help="pasta das imagens do --coco")
    ap.add_argument("--name", default="COCO", help="nome da fonte do --coco")
    args = ap.parse_args()

    with open(DATA_DIR / "index.json") as f:
        pklot = json.load(f)

    external = []
    if args.carpk:
        external += load_devkit(args.carpk, "CARPK")
    if args.pucpr_plus:
        plus = load_devkit(args.pucpr_plus, "PUCPR+")
        link_pklot_twins(plus, pklot)
        external += plus
    if args.cnrpark:
        if not args.cnrpark_labels:
            ap.error("--cnrpark precisa de --cnrpark-labels (as fotos não trazem a ocupação)")
        external += load_cnrpark(args.cnrpark, args.cnrpark_labels)
    if args.coco:
        external += load_coco(args.coco, args.images, args.name)
    if not external:
        ap.error("informe --carpk, --pucpr-plus, --cnrpark e/ou --coco")

    with open(EXTERNAL_INDEX, "w") as f:
        json.dump(external, f)
    for src in sorted({e["lot"] for e in external}):
        es = [e for e in external if e["lot"] == src]
        for sub in ("train", "test"):
            s = [e for e in es if e["subset"] == sub]
            if s:
                print(f"{src} ({sub}): {len(s)} imagens, {sum(len(e['car_boxes']) for e in s)} carros")
    print(f"Índice externo salvo em {EXTERNAL_INDEX}")
    add_external_splits(external, pklot)


if __name__ == "__main__":
    main()
