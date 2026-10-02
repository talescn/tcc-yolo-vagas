"""
train.py
--------
Loop de treino do YoloLite do zero (sem pesos pré-treinados).

Uso:
    python train.py --split by_lot --epochs 60 --batch-size 16
    python train.py --split by_weather --epochs 60
"""

import argparse
import time
from pathlib import Path

import torch
from torch.utils.data import DataLoader

from model import YoloLite
from losses import YoloLoss
from dataset import PKLotYoloDataset, collate_fn

CKPT_DIR = Path(__file__).parent / "checkpoints"
CKPT_DIR.mkdir(exist_ok=True)


def train(split="by_lot", epochs=60, batch_size=16, lr=1e-3, device=None):
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Usando device: {device}")

    train_ds = PKLotYoloDataset.from_split(split, "train")
    train_dl = DataLoader(train_ds, batch_size=batch_size, shuffle=True,
                           collate_fn=collate_fn, num_workers=0)

    model = YoloLite().to(device)
    loss_fn = YoloLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=lr)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs)

    print(f"Treinando {len(train_ds)} imagens, {len(train_dl)} batches/época, {epochs} épocas.")

    history = []
    for epoch in range(1, epochs + 1):
        model.train()
        epoch_loss = 0.0
        t0 = time.time()

        try:
            from tqdm import tqdm
            pbar = tqdm(train_dl, desc=f"Época {epoch:2d}/{epochs}")
        except ImportError:
            pbar = train_dl

        for imgs, targets, masks, _meta in pbar:
            imgs, targets, masks = imgs.to(device), targets.to(device), masks.to(device)

            pred = model(imgs)
            loss, parts = loss_fn(pred, targets, masks)

            optimizer.zero_grad()
            loss.backward()
            optimizer.step()

            loss_val = loss.item()
            epoch_loss += loss_val
            if hasattr(pbar, "set_postfix"):
                pbar.set_postfix(loss=f"{loss_val:.4f}")

        scheduler.step()
        avg_loss = epoch_loss / max(len(train_dl), 1)
        dt = time.time() - t0
        history.append(avg_loss)
        print(f"Época {epoch:3d}/{epochs} concluída | loss médio: {avg_loss:.4f} | {dt:.1f}s")

        if epoch % 10 == 0 or epoch == epochs:
            ckpt_path = CKPT_DIR / f"yolo_lite_{split}_ep{epoch}.pt"
            torch.save({"model_state": model.state_dict(), "epoch": epoch, "split": split}, ckpt_path)
            print(f"  -> checkpoint salvo em {ckpt_path}")

    final_path = CKPT_DIR / f"yolo_lite_{split}_final.pt"
    torch.save({"model_state": model.state_dict(), "epoch": epochs, "split": split}, final_path)
    print(f"Treino concluído. Checkpoint final: {final_path}")
    return history


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", choices=["by_lot", "by_weather"], default="by_lot")
    parser.add_argument("--epochs", type=int, default=60)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-3)
    args = parser.parse_args()

    train(split=args.split, epochs=args.epochs, batch_size=args.batch_size, lr=args.lr)
