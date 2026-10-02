"""
model.py
--------
Detector estilo YOLO, IMPLEMENTADO E TREINADO DO ZERO (sem pesos pré-treinados),
conforme exigência da banca.

Backbone: "Darknet-lite" — uma sequência reduzida de blocos Conv-BN-LeakyReLU
com max-pooling, inspirada na Darknet original do YOLOv1/v2, mas com bem menos
camadas e canais (viável de treinar do zero com os dados do PKLot no prazo do
TCC).

Entrada: (B, 3, 416, 416)
Saída:   (B, S, S, A, 5+C) com S=13, A=3 anchors, C=1 classe (carro)
  - 5 = [tx, ty, tw, th, objectness]
  - tx, ty, objectness, class-probs já passam por sigmoid (feito no forward)
  - tw, th ficam em espaço log (raw), decodificados em anchors.py
"""

import torch
import torch.nn as nn

from anchors import GRID_SIZE, NUM_ANCHORS, NUM_CLASSES


def conv_bn_leaky(in_ch, out_ch, kernel_size=3, stride=1):
    padding = kernel_size // 2
    return nn.Sequential(
        nn.Conv2d(in_ch, out_ch, kernel_size, stride=stride, padding=padding, bias=False),
        nn.BatchNorm2d(out_ch),
        nn.LeakyReLU(0.1, inplace=True),
    )


class DarknetLiteBackbone(nn.Module):
    """Reduz 416x416 -> 13x13 (stride 32) através de 5 max-pools."""

    def __init__(self):
        super().__init__()
        self.stage1 = nn.Sequential(
            conv_bn_leaky(3, 16),
            nn.MaxPool2d(2, 2),   # 416 -> 208
        )
        self.stage2 = nn.Sequential(
            conv_bn_leaky(16, 32),
            nn.MaxPool2d(2, 2),   # 208 -> 104
        )
        self.stage3 = nn.Sequential(
            conv_bn_leaky(32, 64),
            conv_bn_leaky(64, 32, kernel_size=1),
            conv_bn_leaky(32, 64),
            nn.MaxPool2d(2, 2),   # 104 -> 52
        )
        self.stage4 = nn.Sequential(
            conv_bn_leaky(64, 128),
            conv_bn_leaky(128, 64, kernel_size=1),
            conv_bn_leaky(64, 128),
            nn.MaxPool2d(2, 2),   # 52 -> 26
        )
        self.stage5 = nn.Sequential(
            conv_bn_leaky(128, 256),
            conv_bn_leaky(256, 128, kernel_size=1),
            conv_bn_leaky(128, 256),
            nn.MaxPool2d(2, 2),   # 26 -> 13
        )

    def forward(self, x):
        x = self.stage1(x)
        x = self.stage2(x)
        x = self.stage3(x)
        x = self.stage4(x)
        x = self.stage5(x)
        return x  # (B, 256, 13, 13)


class YoloLite(nn.Module):
    def __init__(self, num_anchors=NUM_ANCHORS, num_classes=NUM_CLASSES):
        super().__init__()
        self.num_anchors = num_anchors
        self.num_classes = num_classes
        self.out_ch = num_anchors * (5 + num_classes)

        self.backbone = DarknetLiteBackbone()
        self.head = nn.Sequential(
            conv_bn_leaky(256, 256),
            nn.Conv2d(256, self.out_ch, kernel_size=1),  # camada final, SEM ativação
        )

    def forward(self, x):
        feat = self.backbone(x)               # (B, 256, S, S)
        raw = self.head(feat)                 # (B, A*(5+C), S, S)

        B, _, S, _ = raw.shape
        raw = raw.view(B, self.num_anchors, 5 + self.num_classes, S, S)
        raw = raw.permute(0, 3, 4, 1, 2).contiguous()  # (B, S, S, A, 5+C)

        tx = torch.sigmoid(raw[..., 0])
        ty = torch.sigmoid(raw[..., 1])
        tw = raw[..., 2]                      # raw (log-space), sem ativação
        th = raw[..., 3]                      # raw (log-space), sem ativação
        obj = torch.sigmoid(raw[..., 4])
        cls = torch.sigmoid(raw[..., 5:]) if self.num_classes > 0 else raw[..., 5:]

        out = torch.cat([
            tx.unsqueeze(-1), ty.unsqueeze(-1),
            tw.unsqueeze(-1), th.unsqueeze(-1),
            obj.unsqueeze(-1), cls,
        ], dim=-1)
        return out  # (B, S, S, A, 5+C)


if __name__ == "__main__":
    model = YoloLite()
    n_params = sum(p.numel() for p in model.parameters())
    print(f"Parametros treinaveis: {n_params:,}")

    x = torch.randn(2, 3, 416, 416)
    y = model(x)
    print("Output shape:", y.shape)
    assert y.shape == (2, GRID_SIZE, GRID_SIZE, NUM_ANCHORS, 5 + NUM_CLASSES), "Shape incompativel com anchors.py!"
    print("Shapes batem com anchors.py (S=%d, A=%d, C=%d). OK." % (GRID_SIZE, NUM_ANCHORS, NUM_CLASSES))
    print("tx/ty/obj/cls range:", y[..., 0].min().item(), y[..., 0].max().item(),
          "| obj:", y[..., 4].min().item(), y[..., 4].max().item())
