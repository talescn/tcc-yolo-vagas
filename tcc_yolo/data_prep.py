"""
data_prep.py
------------
Converte as anotações do PKLot (polígono de cada vaga + rótulo ocupado/livre)
em um índice de treino/avaliação para o detector YOLO-lite:

  - Bounding box do "carro" = bounding box do polígono da vaga, SOMENTE quando
    a vaga está marcada como ocupada. É a técnica de "proxy label" descrita na
    metodologia (aproximação honesta: o carro pode não preencher 100% da vaga,
    isso vira um parágrafo de limitação no TCC).
  - Vagas livres NÃO viram bbox de treino do detector (não há carro ali) — mas
    o polígono delas é mantido no índice, porque o eval.py precisa de TODOS os
    polígonos de vaga (ocupadas e livres) para o mapeamento espacial via IoU
    (pilar 3 da fundamentação).
  - Extrai estacionamento (PUCPR/UFPR04/UFPR05) e clima (Sunny/Cloudy/Rainy) a
    partir do path do arquivo, para permitir os splits de generalização.

Gera dois arquivos JSON em ./data/:
  - index.json        -> todas as amostras com boxes de carro + polígonos de vaga
  - splits.json        -> listas de filepaths para cada split (ver `make_splits`)

AJUSTAR AQUI: os nomes de campo abaixo (`FIELD_NAME`, `.detections` vs
`.polylines`, nomes de rótulo "occupied"/"Occupied"/1) devem ser conferidos
contra a saída de `00_inspect_dataset.py` rodando no dataset real.
"""

import json
import os
import re
import random
from pathlib import Path

DATA_DIR = Path(__file__).parent / "data"
DATA_DIR.mkdir(exist_ok=True)

FIELD_NAME = "parking_spaces"
OCCUPIED_LABELS = {"occupied", "Occupied", "1", 1}

LOT_REGEX = re.compile(r"(PUCPR|UFPR04|UFPR05)", re.IGNORECASE)
WEATHER_REGEX = re.compile(r"(Sunny|Cloudy|Rainy)", re.IGNORECASE)


def polygon_to_bbox_px(polygon_norm, img_w, img_h):
    """polygon_norm: lista de (x, y) normalizados [0,1] -> bbox [x1,y1,x2,y2] em pixels."""
    if not polygon_norm:
        return None
    xs = [p[0] * img_w for p in polygon_norm if len(p) >= 2]
    ys = [p[1] * img_h for p in polygon_norm if len(p) >= 2]
    if not xs or not ys:
        return None
    x1, y1, x2, y2 = min(xs), min(ys), max(xs), max(ys)
    if x2 <= x1 or y2 <= y1:
        return None
    return [float(x1), float(y1), float(x2), float(y2)]


def bbox_rel_to_px(bounding_box_rel, img_w, img_h):
    """FiftyOne Detection.bounding_box vem como [x, y, w, h] normalizado (top-left)."""
    x, y, w, h = bounding_box_rel
    return [x * img_w, y * img_h, (x + w) * img_w, (y + h) * img_h]


def extract_lot_weather(sample_or_path):
    lot, weather = None, None
    # Se recebeu o sample do FiftyOne diretamente
    if not isinstance(sample_or_path, str):
        sample = sample_or_path
        if sample.has_field("source") and getattr(sample, "source", None):
            lot = str(getattr(sample, "source")).upper()
        if sample.has_field("weather") and getattr(sample, "weather", None):
            w = getattr(sample, "weather")
            weather = w.label.capitalize() if hasattr(w, "label") else str(w).capitalize()
        filepath = sample.filepath
    else:
        filepath = sample_or_path

    # Fallback para regex no path
    if not lot or lot == "UNKNOWN":
        lot_m = LOT_REGEX.search(filepath)
        lot = lot_m.group(1).upper() if lot_m else "UNKNOWN"
    if not weather or weather == "UNKNOWN":
        weather_m = WEATHER_REGEX.search(filepath)
        weather = weather_m.group(1).capitalize() if weather_m else "UNKNOWN"

    return lot, weather


def build_index_from_fiftyone():
    """Constrói o índice a partir do dataset real (requer fiftyone + huggingface)."""
    import fiftyone as fo
    from fiftyone.utils.huggingface import load_from_hub

    try:
        dataset = fo.load_dataset("Voxel51/PKLot")
    except Exception:
        dataset = load_from_hub("Voxel51/PKLot", overwrite=True, persistent=True)
    index = []
    try:
        from tqdm import tqdm
        iterator = tqdm(dataset, desc="Processando amostras do PKLot")
    except ImportError:
        iterator = dataset

    for sample in iterator:
        img_w = sample.metadata.width if sample.metadata else 1280
        img_h = sample.metadata.height if sample.metadata else 720
        anot = getattr(sample, FIELD_NAME, None)

        car_boxes = []
        all_spots = []  # todas as vagas (para o eval espacial), com status

        detections = getattr(anot, "detections", None) or getattr(anot, "polylines", None) or []
        for det in detections:
            is_occupied = False
            if hasattr(det, "occupancy_status") and det.occupancy_status:
                is_occupied = (det.occupancy_status == "occupied")
            elif hasattr(det, "label") and det.label in OCCUPIED_LABELS:
                is_occupied = True

            status = "occupied" if is_occupied else "empty"

            bbox_px = None
            if hasattr(det, "points") and det.points:  # Polyline
                for candidate_poly in det.points:
                    if candidate_poly:
                        bbox_px = polygon_to_bbox_px(candidate_poly, img_w, img_h)
                        if bbox_px is not None:
                            break
            elif hasattr(det, "bounding_box") and det.bounding_box:  # Detection
                bbox_px = bbox_rel_to_px(det.bounding_box, img_w, img_h)

            if bbox_px is None:
                continue

            all_spots.append({"bbox": bbox_px, "status": status})
            if status == "occupied":
                car_boxes.append(bbox_px)

        lot, weather = extract_lot_weather(sample)
        index.append({
            "filepath": sample.filepath,
            "img_w": img_w,
            "img_h": img_h,
            "lot": lot,
            "weather": weather,
            "car_boxes": car_boxes,
            "all_spots": all_spots,
        })

    return index


def build_synthetic_index(n_samples=40, img_w=1280, img_h=720, seed=0):
    """Gera um índice sintético (imagens/boxes fake) para testar o pipeline de
    ponta a ponta sem depender de acesso ao Hugging Face (ex.: ambiente sem
    rede liberada). NÃO usar para o resultado final do TCC — só para
    validar que o código roda sem erro antes de treinar com o PKLot de verdade.
    """
    rng = random.Random(seed)
    lots = ["PUCPR", "UFPR04", "UFPR05"]
    weathers = ["Sunny", "Cloudy", "Rainy"]
    synth_dir = DATA_DIR / "synthetic_images"
    synth_dir.mkdir(exist_ok=True)

    from PIL import Image
    index = []
    for i in range(n_samples):
        lot = lots[i % len(lots)]
        weather = weathers[(i // len(lots)) % len(weathers)]
        fname = synth_dir / f"{lot}_{weather}_{i:03d}.jpg"
        if not fname.exists():
            Image.new("RGB", (img_w, img_h),
                      (rng.randint(0, 255), rng.randint(0, 255), rng.randint(0, 255))).save(fname)

        n_spots = rng.randint(6, 12)
        all_spots, car_boxes = [], []
        for s in range(n_spots):
            x1 = rng.uniform(0, img_w - 120)
            y1 = rng.uniform(0, img_h - 90)
            w, h = rng.uniform(60, 100), rng.uniform(50, 80)
            bbox = [x1, y1, x1 + w, y1 + h]
            occupied = rng.random() < 0.5
            status = "occupied" if occupied else "empty"
            all_spots.append({"bbox": bbox, "status": status})
            if occupied:
                car_boxes.append(bbox)

        index.append({
            "filepath": str(fname),
            "img_w": img_w, "img_h": img_h,
            "lot": lot, "weather": weather,
            "car_boxes": car_boxes,
            "all_spots": all_spots,
        })
    return index


def make_splits(index, mode="by_lot", holdout="UFPR05"):
    """
    mode="by_lot":     treina em 2 estacionamentos, testa no 3o (generalizacao espacial)
    mode="by_weather":  treina em 2 climas, testa no 3o (robustez climatica)
    """
    key = "lot" if mode == "by_lot" else "weather"
    train = [s["filepath"] for s in index if s[key] != holdout]
    test = [s["filepath"] for s in index if s[key] == holdout]
    return {"mode": mode, "holdout": holdout, "train": train, "test": test}


def make_pucpr_to_ufpr(index):
    """UFPR04 e UFPR05 são o MESMO estacionamento visto do 4º e do 5º andar.
    Este split é o teste rigoroso de estacionamento nunca visto: treina só no
    PUCPR e testa nos dois UFPR."""
    return {"mode": "by_lot", "holdout": "UFPR04+UFPR05",
            "train": [s["filepath"] for s in index if s["lot"] == "PUCPR"],
            "test": [s["filepath"] for s in index if s["lot"] in ("UFPR04", "UFPR05")]}


def add_split_pucpr_to_ufpr():
    """Acrescenta o split pucpr_to_ufpr ao splits.json existente (sem baixar nada)."""
    with open(DATA_DIR / "index.json") as f:
        index = json.load(f)
    with open(DATA_DIR / "splits.json") as f:
        splits = json.load(f)
    splits["pucpr_to_ufpr"] = make_pucpr_to_ufpr(index)
    with open(DATA_DIR / "splits.json", "w") as f:
        json.dump(splits, f)
    print("Split pucpr_to_ufpr -> treino:", len(splits["pucpr_to_ufpr"]["train"]),
          "| teste:", len(splits["pucpr_to_ufpr"]["test"]))


def main(use_synthetic=False):
    if use_synthetic:
        print("[AVISO] Gerando índice SINTÉTICO — apenas para testar o pipeline.")
        index = build_synthetic_index()
    else:
        print("Construindo índice a partir do PKLot real (fiftyone + huggingface)...")
        index = build_index_from_fiftyone()

    with open(DATA_DIR / "index.json", "w") as f:
        json.dump(index, f)
    print(f"Índice salvo: {len(index)} imagens -> {DATA_DIR / 'index.json'}")

    splits_lot = make_splits(index, mode="by_lot", holdout="UFPR05")
    splits_weather = make_splits(index, mode="by_weather", holdout="Rainy")
    with open(DATA_DIR / "splits.json", "w") as f:
        json.dump({"by_lot": splits_lot, "by_weather": splits_weather,
                   "pucpr_to_ufpr": make_pucpr_to_ufpr(index)}, f)

    print("Split por estacionamento -> treino:", len(splits_lot["train"]),
          "| teste:", len(splits_lot["test"]))
    print("Split por clima         -> treino:", len(splits_weather["train"]),
          "| teste:", len(splits_weather["test"]))


if __name__ == "__main__":
    import sys
    # Uso: python data_prep.py            -> tenta o PKLot real
    #      python data_prep.py --synthetic -> gera dados fake para teste do pipeline
    #      python data_prep.py --add-splits -> só acrescenta pucpr_to_ufpr ao splits.json
    if "--add-splits" in sys.argv:
        add_split_pucpr_to_ufpr()
    else:
        main(use_synthetic="--synthetic" in sys.argv)
