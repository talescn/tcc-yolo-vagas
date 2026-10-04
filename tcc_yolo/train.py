"""
train.py
--------
Loop de treino do YoloLite do zero (sem pesos pré-treinados).

Uso:
    python train.py --split by_lot --epochs 60
    python train.py --split pucpr_to_ufpr --epochs 60      # treina só no PUCPR
    python train.py --split ext_pucpr_to_ufpr --epochs 60 --max-zoom 2.5 --rot90 --balance sqrt
                                                           # + CARPK e PUCPR+ (ver external_data.py)

Mudanças da versão 2 (ver diagnostico/ para a motivação):
  - data augmentation forte (dataset.py, augment=True)
  - loss sem "no-object" fora das vagas anotadas + ignore por IoU (losses.py)
  - loss com BCEWithLogits em fp32 (sem AMP: na GTX 1050 Ti o fp16 não
    acelera e saturava o sigmoid, desestabilizando o fim do treino)
  - âncoras por k-means sobre as caixas de treino, salvas no checkpoint
  - grade 26x26 (stride 16)
  - cada época sorteia --epoch-size imagens: os frames do PKLot são tirados
    a cada 5 min e quase idênticos, então uma "época" completa é redundante
  - validação: ~10% dos DIAS das câmeras de treino (nunca do teste). O
    checkpoint `_best.pt` é o de menor loss de validação — é ele que deve ser
    avaliado, sem espiar o conjunto de teste.
"""

import argparse
import json
import math
import random
import re
import time
from collections import Counter
from pathlib import Path

import torch
from torch.utils.data import DataLoader, RandomSampler, WeightedRandomSampler

from model import YoloLite
from losses import YoloLoss
from dataset import PKLotYoloDataset, collate_fn, load_index, DATA_DIR
from anchors import kmeans_anchors, STRIDE, IMG_SIZE

CKPT_DIR = Path(__file__).parent / "checkpoints"
CKPT_DIR.mkdir(exist_ok=True)
DATE_RE = re.compile(r"(\d{4}-\d{2}-\d{2})")


def split_train_val(filepaths, index_by_path, every=10, seed=0):
    """Separa dias inteiros (por estacionamento) para validação, para que a
    validação não tenha frames quase idênticos aos de treino.

    Imagens externas trazem o grupo no índice (external_data.py): o PUCPR+
    herda o dia da imagem gêmea do PKLot e o CARPK usa o voo. Os grupos do
    PKLot são sorteados como antes (mesma validação dos splits antigos); cada
    fonte externa com ao menos 3 grupos cede 1 a cada `every` para a validação."""
    def group(fp):
        s = index_by_path[fp]
        if "group" in s:
            return tuple(s["group"])
        m = DATE_RE.search(Path(fp).name)
        return (s.get("lot", ""), m.group(1) if m else Path(fp).stem[:4])

    groups = {group(fp) for fp in filepaths}
    pklot_lots = {index_by_path[fp].get("lot", "") for fp in filepaths
                  if index_by_path[fp].get("label_mode", "proxy") == "proxy"}
    base = sorted(g for g in groups if g[0] in pklot_lots)
    random.Random(seed).shuffle(base)
    val_groups = set(base[::every])
    for src in sorted({g[0] for g in groups} - pklot_lots):
        gs = sorted(g for g in groups if g[0] == src)
        if len(gs) >= 3:
            random.Random(seed).shuffle(gs)
            val_groups |= set(gs[::every])
    train = [fp for fp in filepaths if group(fp) not in val_groups]
    val = [fp for fp in filepaths if group(fp) in val_groups]
    return train, val


def make_sampler(files, index_by_path, epoch_size, balance="none"):
    """balance="none": sorteio uniforme por imagem (como nos splits só com PKLot).
    balance="sqrt": cada fonte (estacionamento/dataset) recebe uma fatia da época
    proporcional à raiz do seu número de imagens — fontes pequenas (PUCPR+, 100
    imagens) aparecem mais sem dominar o treino."""
    if balance == "none":
        return RandomSampler(files, replacement=False, num_samples=min(epoch_size, len(files)))
    lots = [index_by_path[fp].get("lot", "") for fp in files]
    count = Counter(lots)
    total = sum(math.sqrt(n) for n in count.values())
    print("Fatia de cada fonte por época:",
          ", ".join(f"{k} {math.sqrt(n) / total:.0%} ({n} imagens)" for k, n in sorted(count.items())))
    weights = [1 / math.sqrt(count[lot]) for lot in lots]
    return WeightedRandomSampler(weights, num_samples=epoch_size, replacement=True)


def anchors_from_data(ds, k=3, max_boxes=50000):
    """k-means (IoU) nas larguras/alturas dos carros de treino, em px 416,
    já multiplicadas pelo zoom sorteado da augmentation (mesma distribuição
    de tamanhos que a rede vê no treino)."""
    rng = random.Random(0)
    wh = []
    for s in ds.index_by_path.values():
        sx, sy = IMG_SIZE / s["img_w"], IMG_SIZE / s["img_h"]
        wh += [[(x2 - x1) * sx, (y2 - y1) * sy] for x1, y1, x2, y2 in s["car_boxes"]]
    rng.shuffle(wh)
    wh = torch.tensor(wh[:max_boxes])
    zoom = torch.tensor([rng.uniform(0.75, ds.max_zoom) for _ in range(len(wh))])
    if ds.rot90:  # metade das caixas giradas 90° (largura <-> altura)
        flip = torch.rand(len(wh), generator=torch.Generator().manual_seed(0)) < 0.5
        wh[flip] = wh[flip].flip(1)
    return kmeans_anchors(wh * zoom[:, None], k=k)


def run_batch(model, loss_fn, batch, device):
    imgs, targets, masks, metas = batch
    imgs = imgs.to(device, non_blocking=True)
    valid = torch.stack([m["valid_mask"] for m in metas]).to(device)
    gts = [m["gt_boxes_416"] for m in metas]
    return loss_fn(model(imgs, raw=True), targets.to(device), masks.to(device), valid, gts)


@torch.no_grad()
def validate(model, loss_fn, val_dl, device):
    model.eval()
    total = sum(run_batch(model, loss_fn, b, device)[0].item() for b in val_dl)
    model.train()
    return total / max(len(val_dl), 1)


def train(split="by_lot", epochs=60, batch_size=16, lr=1e-3, epoch_size=4000,
          workers=6, val_images=600, max_zoom=1.6, rot90=False, balance="none", tag=None, device=None,
          val_workers=None, seed=None):
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")
    if seed is not None:  # sorteio das imagens, augmentation e pesos iniciais
        random.seed(seed)
        torch.manual_seed(seed)
    print(f"Usando device: {device}")
    name = f"yolo_lite_v2_{tag or split}"

    with open(DATA_DIR / "splits.json") as f:
        split_files = json.load(f)[split]["train"]
    index_by_path = {s["filepath"]: s for s in load_index()}
    train_files, val_files = split_train_val(split_files, index_by_path)
    val_files = sorted(random.Random(0).sample(val_files, min(val_images, len(val_files))))

    train_ds = PKLotYoloDataset(train_files, index_by_path, augment=True, max_zoom=max_zoom, rot90=rot90)
    print(f"Augmentation: zoom 0.75–{max_zoom}x, rotação 90°: {'sim' if rot90 else 'não'}")
    anchors_px = anchors_from_data(train_ds)
    anchors_grid = anchors_px / STRIDE
    print("Âncoras (k-means, px 416):", [[round(v, 1) for v in a] for a in anchors_px.tolist()])
    train_ds.anchors_grid = anchors_grid
    val_ds = PKLotYoloDataset(val_files, index_by_path, augment=False, anchors_grid=anchors_grid)

    sampler = make_sampler(train_files, index_by_path, epoch_size, balance)
    train_dl = DataLoader(train_ds, batch_size=batch_size, sampler=sampler, collate_fn=collate_fn,
                          num_workers=workers, persistent_workers=workers > 0,
                          pin_memory=device == "cuda", drop_last=True)
    if val_workers is None:
        val_workers = min(workers, 2)
    val_dl = DataLoader(val_ds, batch_size=batch_size, shuffle=False, collate_fn=collate_fn,
                        num_workers=val_workers, persistent_workers=val_workers > 0)

    model = YoloLite(num_anchors=len(anchors_px), stride=STRIDE).to(device)
    loss_fn = YoloLoss(anchors_grid=anchors_grid.to(device), stride=STRIDE)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=5e-4)
    steps = epochs * len(train_dl)
    warmup = min(500, steps // 10)
    scheduler = torch.optim.lr_scheduler.LambdaLR(
        optimizer, lambda i: (i + 1) / warmup if i < warmup
        else 0.02 + 0.98 * 0.5 * (1 + math.cos(math.pi * (i - warmup) / max(steps - warmup, 1))))

    print(f"Treinando: {len(train_ds)} imagens de treino + {len(val_ds)} de validação "
          f"({len(split_files)} no split), {len(train_dl)} batches/época "
          f"({epoch_size} imagens sorteadas), {epochs} épocas.")

    def save(path, epoch, val_loss):
        torch.save({"model_state": model.state_dict(), "epoch": epoch, "split": split,
                    "val_loss": val_loss, "anchors_px": anchors_px.tolist(), "stride": STRIDE,
                    "max_zoom": max_zoom, "rot90": rot90, "balance": balance, "seed": seed, "version": 2}, path)

    history, best = [], float("inf")
    for epoch in range(1, epochs + 1):
        model.train()
        epoch_loss = 0.0
        t0 = time.time()

        for batch in train_dl:
            loss, parts = run_batch(model, loss_fn, batch, device)
            if not torch.isfinite(loss):
                print("  [aviso] loss não finita — batch ignorado", flush=True)
                continue
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 10.0)
            optimizer.step()
            scheduler.step()
            epoch_loss += loss.item()

        avg_loss = epoch_loss / max(len(train_dl), 1)
        val_loss = validate(model, loss_fn, val_dl, device)
        history.append((avg_loss, val_loss))
        mark = ""
        if val_loss < best:
            best = val_loss
            save(CKPT_DIR / f"{name}_best.pt", epoch, val_loss)
            mark = "  <- melhor"
        print(f"Época {epoch:3d}/{epochs} | loss treino: {avg_loss:.4f} | loss val: {val_loss:.4f} | "
              f"lr {scheduler.get_last_lr()[0]:.2e} | {time.time() - t0:.0f}s{mark}", flush=True)

        if epoch % 10 == 0 or epoch == epochs:
            save(CKPT_DIR / f"{name}_ep{epoch}.pt", epoch, val_loss)

    final_path = CKPT_DIR / f"{name}_final.pt"
    save(final_path, epochs, history[-1][1])
    print(f"Treino concluído. Melhor val: {best:.4f} -> {CKPT_DIR / (name + '_best.pt')}")
    return history


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--split", default="by_lot",
                        help="by_lot | by_weather | pucpr_to_ufpr | ext_pucpr_to_ufpr | ext_by_lot")
    parser.add_argument("--epochs", type=int, default=60)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--epoch-size", type=int, default=4000)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--val-workers", type=int,
                        help="workers da validação (padrão: min(workers, 2)); cada um reserva ~1,3 GB no Windows")
    parser.add_argument("--val-images", type=int, default=600)
    parser.add_argument("--max-zoom", type=float, default=1.6,
                        help="zoom máximo da augmentation (2.5 cobre câmeras mais baixas)")
    parser.add_argument("--rot90", action="store_true", help="rotações aleatórias de 90°")
    parser.add_argument("--balance", choices=["none", "sqrt"], default="none",
                        help="sorteio por fonte: none = uniforme por imagem; sqrt = fatia ∝ raiz do tamanho")
    parser.add_argument("--tag", help="sufixo do nome do checkpoint (padrão: nome do split)")
    parser.add_argument("--seed", type=int,
                        help="semente aleatória (repetir um treino com outra semente mede a variação entre execuções)")
    args = parser.parse_args()

    train(split=args.split, epochs=args.epochs, batch_size=args.batch_size, lr=args.lr,
          epoch_size=args.epoch_size, workers=args.workers, val_workers=args.val_workers,
          val_images=args.val_images,
          max_zoom=args.max_zoom, rot90=args.rot90, balance=args.balance, tag=args.tag, seed=args.seed)
