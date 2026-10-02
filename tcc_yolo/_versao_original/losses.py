"""
losses.py
---------
Loss estilo YOLOv2: soma ponderada de
  1) erro de coordenadas (cx, cy) só nas células/anchors responsáveis por um objeto
  2) erro de largura/altura (em espaço log) só nas células/anchors responsáveis
  3) erro de "objectness" (tem objeto?) nas posições responsáveis (alvo = 1)
  4) erro de "no-object" nas posições SEM objeto (alvo = 0), com peso menor
     (lambda_noobj) para não deixar a rede simplesmente prever "sem carro" o
     tempo todo (grande desbalanceamento: a maioria das ~169 células*3 anchors
     não contém carro)
  5) erro de classe (aqui é praticamente trivial: 1 classe só = "carro")
"""

import torch
import torch.nn as nn

from anchors import box_iou, cxcywh_to_xyxy, build_grid_xy, ANCHORS_GRID, STRIDE


class YoloLoss(nn.Module):
    def __init__(self, lambda_coord=5.0, lambda_noobj=0.5,
                 anchors_grid=ANCHORS_GRID, stride=STRIDE, ignore_iou_thresh=0.5):
        super().__init__()
        self.lambda_coord = lambda_coord
        self.lambda_noobj = lambda_noobj
        self.anchors_grid = anchors_grid
        self.stride = stride
        self.ignore_iou_thresh = ignore_iou_thresh
        self.mse = nn.MSELoss(reduction="sum")
        self.bce = nn.BCELoss(reduction="sum")

    def forward(self, pred, target, obj_mask):
        """
        pred:     (B, S, S, A, 5+C)  saída do modelo (já com sigmoid onde cabe)
        target:   (B, S, S, A, 5)    [tx, ty, tw, th, 1] nas posições com objeto
        obj_mask: (B, S, S, A) bool  True onde há objeto responsável
        """
        B = pred.shape[0]
        noobj_mask = ~obj_mask

        # --- 1) coordenadas (cx, cy) ---
        coord_xy_loss = self.mse(
            pred[..., 0][obj_mask], target[..., 0][obj_mask]
        ) + self.mse(
            pred[..., 1][obj_mask], target[..., 1][obj_mask]
        )

        # --- 2) largura/altura (espaço log) ---
        coord_wh_loss = self.mse(
            pred[..., 2][obj_mask], target[..., 2][obj_mask]
        ) + self.mse(
            pred[..., 3][obj_mask], target[..., 3][obj_mask]
        )

        # --- 3) objectness onde HÁ objeto (alvo = 1) ---
        obj_loss = self.bce(pred[..., 4][obj_mask], target[..., 4][obj_mask])

        # --- 4) objectness onde NÃO há objeto (alvo = 0) ---
        noobj_loss = self.bce(
            pred[..., 4][noobj_mask], torch.zeros_like(pred[..., 4][noobj_mask])
        )

        # --- 5) classe (BCE por classe; com 1 classe só, alvo = 1 nas posições com objeto) ---
        num_classes = pred.shape[-1] - 5
        if num_classes > 0 and obj_mask.sum() > 0:
            class_target = torch.ones_like(pred[..., 5:][obj_mask])
            class_loss = self.bce(pred[..., 5:][obj_mask], class_target)
        else:
            class_loss = torch.tensor(0.0, device=pred.device)

        total = (
            self.lambda_coord * (coord_xy_loss + coord_wh_loss)
            + obj_loss
            + self.lambda_noobj * noobj_loss
            + class_loss
        ) / max(B, 1)

        parts = {
            "coord_xy": coord_xy_loss.item() / max(B, 1),
            "coord_wh": coord_wh_loss.item() / max(B, 1),
            "obj": obj_loss.item() / max(B, 1),
            "noobj": noobj_loss.item() / max(B, 1),
            "class": class_loss.item() / max(B, 1) if isinstance(class_loss, torch.Tensor) else class_loss,
            "total": total.item(),
        }
        return total, parts


if __name__ == "__main__":
    torch.manual_seed(0)
    from model import YoloLite
    from anchors import encode_targets, GRID_SIZE, NUM_ANCHORS, NUM_CLASSES

    model = YoloLite()
    loss_fn = YoloLoss()

    x = torch.randn(4, 3, 416, 416)
    pred = model(x)

    targets, masks = [], []
    for _ in range(4):
        n_boxes = torch.randint(1, 4, (1,)).item()
        boxes = torch.rand(n_boxes, 4) * 416
        boxes = boxes.sort(dim=-1)[0]  # garante x1<x2, y1<y2 de forma grosseira
        boxes = torch.stack([boxes[:, 0], boxes[:, 1], boxes[:, 2] + 20, boxes[:, 3] + 20], dim=-1)
        boxes = boxes.clamp(0, 415)
        t, m = encode_targets(boxes)
        targets.append(t)
        masks.append(m)
    target = torch.stack(targets)
    obj_mask = torch.stack(masks)

    loss, parts = loss_fn(pred, target, obj_mask)
    print("Loss total:", loss.item())
    print("Partes:", parts)

    loss.backward()
    grad_norm = sum(p.grad.abs().sum().item() for p in model.parameters() if p.grad is not None)
    print("Soma abs dos gradientes (deve ser > 0):", grad_norm)
    assert grad_norm > 0, "Gradiente nao esta fluindo!"
    print("OK: loss computada e gradiente flui corretamente.")
