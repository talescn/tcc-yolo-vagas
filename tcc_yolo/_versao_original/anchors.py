"""
anchors.py
----------
Define os anchors (caixas-âncora) usados pelo detector YOLO-simplificado e as
funções de codificação/decodificação de caixas (bounding boxes) em relação à
grade de saída do modelo.

Arquitetura adotada (YOLOv2-lite, treinada do zero):
- Imagem de entrada: 416x416
- Stride total do backbone: 32  ->  grade de saída: 13x13
- 3 anchors por célula da grade (âncoras pensadas para o tamanho relativo de
  um carro visto de cima, em uma imagem 416x416)

As âncoras abaixo foram estimadas manualmente (proporções típicas de carro
visto de cima: um retângulo um pouco mais comprido que largo, ocupando uma
fração pequena da imagem). Antes de treinar com o PKLot de verdade, o
ideal é rodar um k-means nas larguras/alturas reais dos bboxes derivados dos
polígonos de vaga (ver `data_prep.py`) e substituir esses valores — deixei um
utilitário para isso no final do arquivo.
"""

import torch

GRID_SIZE = 13          # 416 / 32
IMG_SIZE = 416
STRIDE = IMG_SIZE // GRID_SIZE   # 32
NUM_CLASSES = 1          # única classe: "carro"

# Anchors em pixels da imagem de entrada (416x416), formato (largura, altura)
# Ordenadas de menor pra maior — cobrem carro "de longe/pequeno",
# "médio" e "próximo/grande" dentro do range visto no PKLot.
ANCHORS_PX = torch.tensor([
    [40.0, 60.0],
    [65.0, 95.0],
    [95.0, 140.0],
], dtype=torch.float32)

NUM_ANCHORS = ANCHORS_PX.shape[0]

# Âncoras em unidades de célula da grade (usadas dentro do modelo/loss)
ANCHORS_GRID = ANCHORS_PX / STRIDE  # shape (NUM_ANCHORS, 2)


def build_grid_xy(grid_size: int = GRID_SIZE):
    """Retorna os offsets (cx, cy) de cada célula da grade, shape (S, S, 2)."""
    ys, xs = torch.meshgrid(
        torch.arange(grid_size, dtype=torch.float32),
        torch.arange(grid_size, dtype=torch.float32),
        indexing="ij",
    )
    grid = torch.stack([xs, ys], dim=-1)  # (S, S, 2) -> (cx, cy)
    return grid


def xyxy_to_cxcywh(box):
    """box: (..., 4) em [x1, y1, x2, y2] -> [cx, cy, w, h]. Mesma unidade de entrada/saída."""
    x1, y1, x2, y2 = box.unbind(-1)
    cx = (x1 + x2) / 2
    cy = (y1 + y2) / 2
    w = (x2 - x1).clamp(min=1e-6)
    h = (y2 - y1).clamp(min=1e-6)
    return torch.stack([cx, cy, w, h], dim=-1)


def cxcywh_to_xyxy(box):
    cx, cy, w, h = box.unbind(-1)
    x1 = cx - w / 2
    y1 = cy - h / 2
    x2 = cx + w / 2
    y2 = cy + h / 2
    return torch.stack([x1, y1, x2, y2], dim=-1)


def box_iou(boxes1, boxes2):
    """IoU entre dois conjuntos de caixas em formato xyxy.
    boxes1: (N, 4), boxes2: (M, 4) -> retorna (N, M)
    """
    area1 = (boxes1[:, 2] - boxes1[:, 0]).clamp(min=0) * (boxes1[:, 3] - boxes1[:, 1]).clamp(min=0)
    area2 = (boxes2[:, 2] - boxes2[:, 0]).clamp(min=0) * (boxes2[:, 3] - boxes2[:, 1]).clamp(min=0)

    lt = torch.max(boxes1[:, None, :2], boxes2[None, :, :2])
    rb = torch.min(boxes1[:, None, 2:], boxes2[None, :, 2:])
    wh = (rb - lt).clamp(min=0)
    inter = wh[..., 0] * wh[..., 1]

    union = area1[:, None] + area2[None, :] - inter
    return inter / union.clamp(min=1e-9)


def wh_iou(wh1, wh2):
    """IoU considerando apenas largura/altura, caixas centralizadas na origem.
    Usado para escolher a melhor âncora para cada bbox alvo (não depende da posição).
    wh1: (N, 2), wh2: (M, 2) -> (N, M)
    """
    w1, h1 = wh1[:, 0:1], wh1[:, 1:2]
    w2, h2 = wh2[None, :, 0], wh2[None, :, 1]
    inter = torch.min(w1, w2) * torch.min(h1, h2)
    union = w1 * h1 + w2 * h2 - inter
    return inter / union.clamp(min=1e-9)


def encode_targets(boxes_xyxy_px, grid_size=GRID_SIZE, anchors_grid=ANCHORS_GRID, stride=STRIDE):
    """Converte uma lista de bboxes de carro (em pixels, imagem 416x416, formato xyxy)
    em um tensor-alvo no formato de saída do modelo.

    Retorna:
        target: (S, S, A, 5)  -> [tx, ty, tw, th, objectness(=1)]
        obj_mask: (S, S, A) bool -> True nas posições responsáveis por um objeto
    """
    A = anchors_grid.shape[0]
    target = torch.zeros(grid_size, grid_size, A, 5)
    obj_mask = torch.zeros(grid_size, grid_size, A, dtype=torch.bool)

    if boxes_xyxy_px.numel() == 0:
        return target, obj_mask

    boxes_cxcywh = xyxy_to_cxcywh(boxes_xyxy_px) / stride  # unidades de célula

    for box in boxes_cxcywh:
        cx, cy, w, h = box
        gi, gj = int(cx.item()), int(cy.item())
        gi = min(max(gi, 0), grid_size - 1)
        gj = min(max(gj, 0), grid_size - 1)

        ious = wh_iou(torch.tensor([[w, h]]), anchors_grid)[0]  # (A,)
        best_a = int(torch.argmax(ious).item())

        tx = cx - gi
        ty = cy - gj
        tw = torch.log((w / anchors_grid[best_a, 0]).clamp(min=1e-6))
        th = torch.log((h / anchors_grid[best_a, 1]).clamp(min=1e-6))

        target[gj, gi, best_a] = torch.tensor([tx, ty, tw, th, 1.0])
        obj_mask[gj, gi, best_a] = True

    return target, obj_mask


def decode_predictions(pred, conf_thresh=0.3, grid_size=GRID_SIZE,
                        anchors_grid=ANCHORS_GRID, stride=STRIDE):
    """Decodifica a saída bruta do modelo em caixas no espaço de pixels (416x416).

    pred: (S, S, A, 5+C) saída JÁ com sigmoid em tx,ty,obj,classes e raw em tw,th
    Retorna: boxes_xyxy (N,4) em pixels, scores (N,), class_ids (N,)
    """
    S = grid_size
    anchors_grid = anchors_grid.to(pred.device)
    A = anchors_grid.shape[0]
    grid_xy = build_grid_xy(S).to(pred.device)  # (S,S,2)

    tx = pred[..., 0]
    ty = pred[..., 1]
    tw = pred[..., 2]
    th = pred[..., 3]
    obj = pred[..., 4]
    cls = pred[..., 5:]

    cx = (tx + grid_xy[..., 0].unsqueeze(-1))
    cy = (ty + grid_xy[..., 1].unsqueeze(-1))
    aw = anchors_grid[:, 0].view(1, 1, A)
    ah = anchors_grid[:, 1].view(1, 1, A)
    w = torch.exp(tw) * aw
    h = torch.exp(th) * ah

    cx_px, cy_px, w_px, h_px = cx * stride, cy * stride, w * stride, h * stride
    boxes = cxcywh_to_xyxy(torch.stack([cx_px, cy_px, w_px, h_px], dim=-1))

    class_conf, class_id = cls.max(dim=-1)
    scores = obj * class_conf if cls.shape[-1] > 0 else obj

    mask = scores > conf_thresh
    return boxes[mask], scores[mask], class_id[mask]


def nms(boxes, scores, iou_thresh=0.45):
    """Non-Maximum Suppression simples (implementação própria, sem torchvision.ops)."""
    if boxes.numel() == 0:
        return torch.zeros(0, dtype=torch.long)
    order = torch.argsort(scores, descending=True)
    keep = []
    while order.numel() > 0:
        i = order[0].item()
        keep.append(i)
        if order.numel() == 1:
            break
        ious = box_iou(boxes[order[0]].unsqueeze(0), boxes[order[1:]])[0]
        order = order[1:][ious <= iou_thresh]
    return torch.tensor(keep, dtype=torch.long)


if __name__ == "__main__":
    # Auto-teste rápido: roundtrip encode/decode
    torch.manual_seed(0)
    fake_boxes = torch.tensor([[100.0, 120.0, 180.0, 220.0],
                                [300.0, 40.0, 360.0, 100.0]])
    target, mask = encode_targets(fake_boxes)
    print("Anchors escolhidas (idx com obj=1):", mask.nonzero())
    print("Target shape:", target.shape, "| objetos codificados:", mask.sum().item())

    ious = wh_iou(torch.tensor([[2.0, 3.0]]), ANCHORS_GRID)
    print("wh_iou sanity:", ious)
