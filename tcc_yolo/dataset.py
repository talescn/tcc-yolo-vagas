"""
dataset.py
----------
Dataset PyTorch que lê o índice gerado por `data_prep.py` (PKLot) e, se
existir, `external_data.py` (CARPK / PUCPR+), carrega a imagem, redimensiona
para 416x416 (entrada do YoloLite) e reescala as bounding boxes de carro na
mesma proporção. Também guarda os polígonos de vaga ORIGINAIS (em pixels da
imagem original) para o eval.py poder reprojetar as detecções de volta e
fazer o cálculo de IoU espacial (pilar 3 da fundamentação).

Cada amostra do índice tem um `label_mode`:
  - "proxy" (PKLot): as caixas são as vagas ocupadas. Só dentro das vagas
    sabemos se há ou não carro; fora delas a loss de no-object é ignorada.
  - "full" (CARPK, PUCPR+): todos os carros da imagem estão anotados.

Com `augment=True` (treino), cada imagem passa por zoom/recorte aleatório,
translação, variação de proporção, flips e variação de cor. Como as câmeras
do PKLot são fixas, sem isso a posição das vagas vira um atalho para a rede.
"""

import json
import random
from pathlib import Path

import torch
from PIL import Image, ImageFilter
from torch.utils.data import Dataset
import torchvision.transforms as T
import torchvision.transforms.functional as TF

from anchors import encode_targets, IMG_SIZE, GRID_SIZE, ANCHORS_GRID, STRIDE

DATA_DIR = Path(__file__).parent / "data"
EXTERNAL_INDEX = DATA_DIR / "index_external.json"
PAD_COLOR = (114, 114, 114)


def load_index():
    with open(DATA_DIR / "index.json") as f:
        index = json.load(f)
    if EXTERNAL_INDEX.exists():
        with open(EXTERNAL_INDEX) as f:
            index += json.load(f)
    return index


def _boxes(lst):
    return torch.tensor(lst, dtype=torch.float32).reshape(-1, 4)


def _cells_inside(boxes, grid_size):
    """(S, S) bool: células cujo centro cai dentro de alguma caixa (px 416)."""
    stride = IMG_SIZE / grid_size
    c = (torch.arange(grid_size, dtype=torch.float32) + 0.5) * stride
    cy, cx = torch.meshgrid(c, c, indexing="ij")
    if boxes.numel() == 0:
        return torch.zeros(grid_size, grid_size, dtype=torch.bool)
    inside = ((cx[..., None] >= boxes[:, 0]) & (cx[..., None] <= boxes[:, 2]) &
              (cy[..., None] >= boxes[:, 1]) & (cy[..., None] <= boxes[:, 3]))
    return inside.any(-1)


def _cells_of_centers(boxes, grid_size):
    """(S, S) bool: células que contêm o centro de alguma caixa."""
    m = torch.zeros(grid_size, grid_size, dtype=torch.bool)
    stride = IMG_SIZE / grid_size
    for x1, y1, x2, y2 in boxes.tolist():
        gi, gj = int((x1 + x2) / 2 / stride), int((y1 + y2) / 2 / stride)
        if 0 <= gi < grid_size and 0 <= gj < grid_size:
            m[gj, gi] = True
    return m


class PKLotYoloDataset(Dataset):
    def __init__(self, filepaths, index_by_path, img_size=IMG_SIZE, augment=False,
                 anchors_grid=ANCHORS_GRID, stride=STRIDE, max_zoom=1.6, rot90=False):
        """max_zoom: zoom máximo do recorte aleatório. Câmeras mais baixas veem
        carros maiores; ampliar a faixa (ex.: 2.5) cobre essas escalas.
        rot90: rotações aleatórias de 90° — carros em qualquer orientação."""
        self.filepaths = filepaths
        self.index_by_path = {fp: index_by_path[fp] for fp in filepaths}
        self.img_size = img_size
        self.augment = augment
        self.anchors_grid = anchors_grid
        self.stride = stride
        self.grid_size = img_size // stride
        self.max_zoom = max_zoom
        self.rot90 = rot90
        self.color = T.ColorJitter(brightness=0.4, contrast=0.4, saturation=0.5, hue=0.05)

    @classmethod
    def from_split(cls, split_name="by_lot", subset="train", **kwargs):
        with open(DATA_DIR / "splits.json") as f:
            splits = json.load(f)
        index_by_path = {s["filepath"]: s for s in load_index()}
        filepaths = splits[split_name][subset]
        return cls(filepaths, index_by_path, **kwargs)

    def __len__(self):
        return len(self.filepaths)

    def _random_window(self, W, H, s):
        """Janela de recorte (x0, y0, x1, y1) em px da imagem: zoom s,
        proporção ±20% e translação que pode sair um pouco da imagem."""
        r = 2 ** random.uniform(-0.3, 0.3)
        cw, ch = W / s * r, H / s / r
        lo_x, hi_x = sorted((-0.15 * cw, W - 0.85 * cw))
        lo_y, hi_y = sorted((-0.15 * ch, H - 0.85 * ch))
        x0, y0 = random.uniform(lo_x, hi_x), random.uniform(lo_y, hi_y)
        return x0, y0, x0 + cw, y0 + ch

    def __getitem__(self, idx):
        fp = self.filepaths[idx]
        sample = self.index_by_path[fp]
        orig_w, orig_h = sample["img_w"], sample["img_h"]
        S = self.img_size

        img = Image.open(fp)
        zoom = random.uniform(0.75, self.max_zoom) if self.augment else 1.0
        if self.augment and zoom <= 1.3:
            img.draft("RGB", (orig_w // 2, orig_h // 2))  # decodifica JPEG em 1/2 — mais rápido
        img = img.convert("RGB")
        f = img.size[0] / orig_w

        cars = _boxes(sample["car_boxes"]) * f
        spots = _boxes([s["bbox"] for s in sample["all_spots"]]) * f

        if self.augment:
            x0, y0, x1, y1 = self._random_window(*img.size, zoom)
            img = img.transform((S, S), Image.EXTENT, (x0, y0, x1, y1),
                                resample=Image.BILINEAR, fillcolor=PAD_COLOR)
        else:
            x0, y0, x1, y1 = 0, 0, img.size[0], img.size[1]
            img = img.resize((S, S))

        scale = torch.tensor([S / (x1 - x0), S / (y1 - y0)] * 2)
        offset = torch.tensor([x0, y0] * 2)
        cars = (cars - offset) * scale
        spots = (spots - offset) * scale

        if self.augment:
            if random.random() < 0.5:
                img = TF.hflip(img)
                cars[:, [0, 2]] = S - cars[:, [2, 0]]
                spots[:, [0, 2]] = S - spots[:, [2, 0]]
            if random.random() < 0.3:
                img = TF.vflip(img)
                cars[:, [1, 3]] = S - cars[:, [3, 1]]
                spots[:, [1, 3]] = S - spots[:, [3, 1]]
            if self.rot90 and random.random() < 0.5:
                # 90° anti-horário: (x, y) -> (y, S - x)
                img = img.transpose(Image.ROTATE_90)
                cars = torch.stack([cars[:, 1], S - cars[:, 2], cars[:, 3], S - cars[:, 0]], dim=1)
                spots = torch.stack([spots[:, 1], S - spots[:, 2], spots[:, 3], S - spots[:, 0]], dim=1)
            img = self.color(img)
            if random.random() < 0.1:
                img = TF.to_grayscale(img, num_output_channels=3)
            if random.random() < 0.15:
                img = img.filter(ImageFilter.GaussianBlur(random.uniform(0.3, 1.2)))

        # Carros cortados pela borda: mantém se >= 40% da caixa ficou visível,
        # senão vira "ignorar" (nem positivo nem negativo).
        area = (cars[:, 2] - cars[:, 0]) * (cars[:, 3] - cars[:, 1])
        clipped = cars.clamp(0, S)
        vis = (clipped[:, 2] - clipped[:, 0]).clamp(min=0) * (clipped[:, 3] - clipped[:, 1]).clamp(min=0)
        keep = (vis >= 0.4 * area.clamp(min=1e-6)) & ((clipped[:, 2:] - clipped[:, :2]) >= 2).all(1)
        gt, ignored = clipped[keep], clipped[~keep & (vis > 0)]

        G = self.grid_size
        if sample.get("label_mode", "proxy") == "full":
            valid = torch.ones(G, G, dtype=torch.bool)
        else:
            valid = _cells_inside(spots, G) | _cells_of_centers(spots, G)
        if ignored.numel():
            valid &= ~_cells_inside(ignored, G)

        img_tensor = TF.to_tensor(img)
        target, obj_mask = encode_targets(gt, G, self.anchors_grid, self.stride)

        meta = {
            "filepath": fp,
            "orig_w": orig_w,
            "orig_h": orig_h,
            "all_spots": sample["all_spots"],  # polígonos originais, para o eval.py
            "lot": sample.get("lot", "PKLot"),
            "camera": sample.get("camera", sample.get("lot", "PKLot")),
            "weather": sample.get("weather", ""),
            "label_mode": sample.get("label_mode", "proxy"),
            "spots_416": spots,
            "gt_boxes_416": torch.cat([gt, ignored]) if ignored.numel() else gt,
            "valid_mask": valid,
        }
        return img_tensor, target, obj_mask, meta


def collate_fn(batch):
    imgs, targets, masks, metas = zip(*batch)
    imgs = torch.stack(imgs)
    targets = torch.stack(targets)
    masks = torch.stack(masks)
    return imgs, targets, masks, list(metas)


if __name__ == "__main__":
    # Auto-teste: salva algumas amostras aumentadas com as caixas desenhadas
    from PIL import ImageDraw

    ds = PKLotYoloDataset.from_split("by_lot", "train", augment=True, max_zoom=2.5, rot90=True)
    print(f"Dataset (train, split by_lot): {len(ds)} amostras")
    out = Path(__file__).parent / "outputs" / "amostras_augment"
    out.mkdir(parents=True, exist_ok=True)
    random.seed(1)
    for k in range(6):
        img, target, obj_mask, meta = ds[random.randrange(len(ds))]
        pil = TF.to_pil_image(img)
        d = ImageDraw.Draw(pil)
        stride = IMG_SIZE / GRID_SIZE
        for j, i in meta["valid_mask"].nonzero().tolist():
            d.point(((i + 0.5) * stride, (j + 0.5) * stride), fill=(0, 255, 255))
        for b in meta["gt_boxes_416"].tolist():
            d.rectangle(b, outline=(255, 40, 40))
        pil.resize((832, 832)).save(out / f"amostra_{k}.jpg")
        print(f"{meta['lot']}: {int(obj_mask.sum())} carros codificados de "
              f"{len(meta['gt_boxes_416'])} | células válidas: {int(meta['valid_mask'].sum())}")
    print("Amostras salvas em", out)
