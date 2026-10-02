"""
anchors.py
----------
Define os anchors (caixas-âncora) usados pelo detector YOLO-simplificado e as
funções de codificação/decodificação de caixas (bounding boxes) em relação à
grade de saída do modelo.

Arquitetura adotada (YOLOv2-lite, treinada do zero):
- Imagem de entrada: 416x416
- Stride total do backbone: 16  ->  grade de saída: 26x26
  (a versão 1 usava stride 32 / grade 13x13; com carros de ~15x30 px no
  PUCPR, 44% das caixas colidiam na mesma célula e eram descartadas)
- 3 anchors por célula, estimados por k-means (IoU) sobre as caixas reais
  de treino — ver `kmeans_anchors`. O valor efetivamente usado fica salvo
  dentro de cada checkpoint.
"""

import torch

IMG_SIZE = 416
STRIDE = 16
GRID_SIZE = IMG_SIZE // STRIDE   # 26
NUM_CLASSES = 1          # única classe: "carro"

# Anchors padrão em pixels 416x416 (largura, altura), obtidos por k-means
# sobre os car_boxes do PKLot. O train.py recalcula para os dados de treino.
ANCHORS_PX = torch.tensor([
    [13.3, 26.6],
    [17.2, 33.5],
    [35.1, 44.5],
], dtype=torch.float32)

# Configuração da versão 1 (checkpoints antigos, sem "anchors_px" salvo)
LEGACY_STRIDE = 32
LEGACY_ANCHORS_PX = torch.tensor([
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


def kmeans_anchors(wh, k=3, iters=100, seed=0):
    """k-means com distância 1 - IoU (como no YOLOv2) sobre larguras/alturas.
    wh: (N, 2) em pixels -> (k, 2) ordenado por área."""
    g = torch.Generator().manual_seed(seed)
    centers = wh[torch.randperm(len(wh), generator=g)[:k]].clone()
    for _ in range(iters):
        assign = wh_iou(wh, centers).argmax(1)
        new = torch.stack([
            wh[assign == j].median(0).values if (assign == j).any() else centers[j]
            for j in range(k)
        ])
        if torch.allclose(new, centers):
            break
        centers = new
    return centers[centers.prod(1).argsort()]


def encode_targets(boxes_xyxy_px, grid_size=GRID_SIZE, anchors_grid=ANCHORS_GRID, stride=STRIDE):
    """Converte uma lista de bboxes de carro (em pixels, imagem 416x416, formato xyxy)
    em um tensor-alvo no formato de saída do modelo.

    Se a (célula, âncora) preferida já estiver ocupada por outro carro, usa a
    próxima âncora livre daquela célula em vez de descartar o carro.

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
        cx, cy, w, h = box.tolist()
        gi = min(max(int(cx), 0), grid_size - 1)
        gj = min(max(int(cy), 0), grid_size - 1)

        ious = wh_iou(torch.tensor([[w, h]]), anchors_grid)[0]  # (A,)
        free = [a for a in ious.argsort(descending=True).tolist() if not obj_mask[gj, gi, a]]
        if not free:
            continue
        a = free[0]

        tw = torch.log(torch.tensor(w / anchors_grid[a, 0].item()).clamp(min=1e-6))
        th = torch.log(torch.tensor(h / anchors_grid[a, 1].item()).clamp(min=1e-6))
        target[gj, gi, a] = torch.tensor([cx - gi, cy - gj, tw.item(), th.item(), 1.0])
        obj_mask[gj, gi, a] = True

    return target, obj_mask


def decode_boxes(pred, anchors_grid=ANCHORS_GRID, stride=STRIDE):
    """pred: (..., S, S, A, 5+C) -> caixas xyxy em pixels 416x416, shape (..., S, S, A, 4)."""
    S = pred.shape[-3]
    anchors_grid = anchors_grid.to(pred.device)
    A = anchors_grid.shape[0]
    grid_xy = build_grid_xy(S).to(pred.device)

    cx = pred[..., 0] + grid_xy[..., 0].unsqueeze(-1)
    cy = pred[..., 1] + grid_xy[..., 1].unsqueeze(-1)
    w = torch.exp(pred[..., 2].clamp(max=6)) * anchors_grid[:, 0].view(1, 1, A)
    h = torch.exp(pred[..., 3].clamp(max=6)) * anchors_grid[:, 1].view(1, 1, A)
    return cxcywh_to_xyxy(torch.stack([cx, cy, w, h], dim=-1) * stride)


def decode_predictions(pred, conf_thresh=0.3, grid_size=None,
                        anchors_grid=ANCHORS_GRID, stride=STRIDE):
    """Decodifica a saída bruta do modelo em caixas no espaço de pixels (416x416).

    pred: (S, S, A, 5+C) saída JÁ com sigmoid em tx,ty,obj,classes e raw em tw,th
    Retorna: boxes_xyxy (N,4) em pixels, scores (N,), class_ids (N,)
    """
    boxes = decode_boxes(pred, anchors_grid, stride)
    obj = pred[..., 4]
    cls = pred[..., 5:]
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
    fake_boxes = torch.tensor([[100.0, 120.0, 118.0, 150.0],
                                [104.0, 122.0, 120.0, 152.0],   # colide com a primeira
                                [300.0, 40.0, 330.0, 80.0]])
    target, mask = encode_targets(fake_boxes)
    print("Objetos codificados:", mask.sum().item(), "de", len(fake_boxes))
    assert mask.sum().item() == 3, "colisão deveria usar a próxima âncora"
    pred = torch.zeros(GRID_SIZE, GRID_SIZE, NUM_ANCHORS, 6)
    pred[..., :4] = target[..., :4]
    pred[..., 4] = mask.float()
    pred[..., 5] = 1.0
    boxes, scores, _ = decode_predictions(pred, conf_thresh=0.5)
    print("Roundtrip IoU:", box_iou(fake_boxes, boxes).max(1).values)
    print("k-means sanity:", kmeans_anchors(torch.rand(500, 2) * 50 + 5))
