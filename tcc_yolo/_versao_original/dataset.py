"""
dataset.py
----------
Dataset PyTorch que lê o índice gerado por `data_prep.py`, carrega a imagem,
redimensiona para 416x416 (entrada do YoloLite) e reescala as bounding boxes
de carro na mesma proporção. Também guarda os polígonos de vaga ORIGINAIS
(em pixels da imagem original) para o eval.py poder reprojetar as detecções
de volta e fazer o cálculo de IoU espacial (pilar 3 da fundamentação).
"""

import json
from pathlib import Path

import torch
from PIL import Image
from torch.utils.data import Dataset
import torchvision.transforms.functional as TF

from anchors import encode_targets, IMG_SIZE

DATA_DIR = Path(__file__).parent / "data"


class PKLotYoloDataset(Dataset):
    def __init__(self, filepaths, index_by_path, img_size=IMG_SIZE):
        self.filepaths = filepaths
        self.index_by_path = index_by_path
        self.img_size = img_size

    @classmethod
    def from_split(cls, split_name="by_lot", subset="train"):
        with open(DATA_DIR / "index.json") as f:
            index = json.load(f)
        with open(DATA_DIR / "splits.json") as f:
            splits = json.load(f)

        index_by_path = {s["filepath"]: s for s in index}
        filepaths = splits[split_name][subset]
        return cls(filepaths, index_by_path)

    def __len__(self):
        return len(self.filepaths)

    def __getitem__(self, idx):
        fp = self.filepaths[idx]
        sample = self.index_by_path[fp]

        img = Image.open(fp).convert("RGB")
        orig_w, orig_h = sample["img_w"], sample["img_h"]
        img_resized = img.resize((self.img_size, self.img_size))
        img_tensor = TF.to_tensor(img_resized)

        scale_x = self.img_size / orig_w
        scale_y = self.img_size / orig_h

        boxes_px = []
        for (x1, y1, x2, y2) in sample["car_boxes"]:
            boxes_px.append([x1 * scale_x, y1 * scale_y, x2 * scale_x, y2 * scale_y])
        boxes_px = torch.tensor(boxes_px, dtype=torch.float32) if boxes_px else torch.zeros(0, 4)

        target, obj_mask = encode_targets(boxes_px)

        meta = {
            "filepath": fp,
            "orig_w": orig_w,
            "orig_h": orig_h,
            "all_spots": sample["all_spots"],  # polígonos originais, para o eval.py
            "lot": sample.get("lot", "PKLot"),
            "weather": sample.get("weather", ""),
        }
        return img_tensor, target, obj_mask, meta


def collate_fn(batch):
    imgs, targets, masks, metas = zip(*batch)
    imgs = torch.stack(imgs)
    targets = torch.stack(targets)
    masks = torch.stack(masks)
    return imgs, targets, masks, list(metas)


if __name__ == "__main__":
    # Auto-teste: precisa que data_prep.py --synthetic já tenha rodado
    from torch.utils.data import DataLoader

    ds = PKLotYoloDataset.from_split("by_lot", "train")
    print(f"Dataset (train, split by_lot): {len(ds)} amostras")

    img, target, obj_mask, meta = ds[0]
    print("img:", img.shape, "| target:", target.shape, "| obj_mask soma:", obj_mask.sum().item())
    print("num spots no meta:", len(meta["all_spots"]))

    dl = DataLoader(ds, batch_size=4, shuffle=True, collate_fn=collate_fn)
    batch = next(iter(dl))
    imgs, targets, masks, metas = batch
    print("Batch -> imgs:", imgs.shape, "targets:", targets.shape, "masks:", masks.shape)
    print("OK: dataset e dataloader funcionando.")
