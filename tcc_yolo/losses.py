"""
losses.py
---------
Loss estilo YOLOv2: soma ponderada de
  1) erro de coordenadas (cx, cy) só nas células/anchors responsáveis por um objeto
  2) erro de largura/altura (em espaço log) só nas células/anchors responsáveis
  3) erro de "objectness" (tem objeto?) nas posições responsáveis (alvo = 1)
  4) erro de "no-object" nas posições SEM objeto (alvo = 0), com peso menor
     (lambda_noobj) para não deixar a rede simplesmente prever "sem carro" o
     tempo todo (grande desbalanceamento: a maioria das células*anchors
     não contém carro)
  5) erro de classe (aqui é praticamente trivial: 1 classe só = "carro")

A loss recebe os LOGITS do modelo (`model(x, raw=True)`) e usa
BCEWithLogits em fp32. Aplicar sigmoid e depois BCE (versão anterior) cria
regiões em que a probabilidade satura em 0 ou 1: a loss fica alta e o
gradiente vira zero ou infinito, o que desestabilizou o fim do treino.

O termo 4 só é aplicado onde sabemos que NÃO há carro:
  - `valid_mask` (S, S): nos rótulos-proxy do PKLot só as vagas são anotadas.
    Um carro no corredor não tem rótulo, e a versão 1 o ensinava como "não é
    carro". Agora fora das vagas a loss de no-object é ignorada.
  - ignore por IoU (YOLOv2): predições cuja caixa já cobre um carro real com
    IoU > ignore_iou_thresh não são punidas por não serem a "responsável".
"""

import torch
import torch.nn as nn

from anchors import box_iou, decode_boxes, ANCHORS_GRID, STRIDE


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
        self.bce = nn.BCEWithLogitsLoss(reduction="sum")

    def forward(self, logits, target, obj_mask, valid_mask=None, gt_boxes=None):
        """
        logits:     (B, S, S, A, 5+C)  saída de model(x, raw=True), sem ativação
        target:     (B, S, S, A, 5)    [tx, ty, tw, th, 1] nas posições com objeto
        obj_mask:   (B, S, S, A) bool  True onde há objeto responsável
        valid_mask: (B, S, S) bool     onde o "no-object" pode ser aplicado (None = tudo)
        gt_boxes:   lista de B tensores (N_i, 4) xyxy em px 416 — para o ignore por IoU
        """
        B = logits.shape[0]
        logits = logits.float()
        xy = torch.sigmoid(logits[..., 0:2])
        noobj_mask = ~obj_mask
        if valid_mask is not None:
            noobj_mask = noobj_mask & valid_mask.unsqueeze(-1)
        if gt_boxes is not None and self.ignore_iou_thresh < 1:
            with torch.no_grad():
                boxes = decode_boxes(torch.cat([xy, logits[..., 2:4]], dim=-1),
                                     self.anchors_grid, self.stride)
                for b, gt in enumerate(gt_boxes):
                    if gt is None or gt.numel() == 0:
                        continue
                    best = box_iou(boxes[b].reshape(-1, 4), gt.to(logits.device)).max(1).values
                    noobj_mask[b] &= (best <= self.ignore_iou_thresh).view(noobj_mask.shape[1:])

        # --- 1) coordenadas (cx, cy) ---
        coord_xy_loss = self.mse(xy[obj_mask], target[..., 0:2][obj_mask])

        # --- 2) largura/altura (espaço log) ---
        coord_wh_loss = self.mse(logits[..., 2:4][obj_mask], target[..., 2:4][obj_mask])

        # --- 3) objectness onde HÁ objeto (alvo = 1) ---
        obj_loss = self.bce(logits[..., 4][obj_mask], target[..., 4][obj_mask])

        # --- 4) objectness onde NÃO há objeto (alvo = 0) ---
        noobj_logits = logits[..., 4][noobj_mask]
        noobj_loss = self.bce(noobj_logits, torch.zeros_like(noobj_logits))

        # --- 5) classe (BCE por classe; com 1 classe só, alvo = 1 nas posições com objeto) ---
        num_classes = logits.shape[-1] - 5
        if num_classes > 0 and obj_mask.sum() > 0:
            cls_logits = logits[..., 5:][obj_mask]
            class_loss = self.bce(cls_logits, torch.ones_like(cls_logits))
        else:
            class_loss = torch.tensor(0.0, device=logits.device)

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
            "class": class_loss.item() / max(B, 1),
            "total": total.item(),
        }
        return total, parts


if __name__ == "__main__":
    torch.manual_seed(0)
    from model import YoloLite
    from anchors import encode_targets, GRID_SIZE

    model = YoloLite()
    loss_fn = YoloLoss()

    x = torch.randn(4, 3, 416, 416)
    logits = model(x, raw=True)

    targets, masks, gts = [], [], []
    for _ in range(4):
        n_boxes = torch.randint(1, 4, (1,)).item()
        xy = torch.rand(n_boxes, 2) * 380
        boxes = torch.cat([xy, xy + torch.rand(n_boxes, 2) * 30 + 10], dim=1)
        t, m = encode_targets(boxes)
        targets.append(t)
        masks.append(m)
        gts.append(boxes)
    target = torch.stack(targets)
    obj_mask = torch.stack(masks)
    valid = torch.zeros(4, GRID_SIZE, GRID_SIZE, dtype=torch.bool)
    valid[:, :13] = True

    loss, parts = loss_fn(logits, target, obj_mask, valid, gts)
    loss_all, parts_all = loss_fn(logits, target, obj_mask)
    print("Loss total:", loss.item(), "| sem máscaras:", loss_all.item())
    print("Partes:", parts)
    assert parts["noobj"] < parts_all["noobj"], "valid_mask deveria reduzir o no-object"

    # Estabilidade: logit extremo e errado deve dar loss finita e gradiente não nulo
    z = torch.tensor([40.0], requires_grad=True)
    nn.BCEWithLogitsLoss()(z, torch.zeros(1)).backward()
    assert torch.isfinite(z.grad).all() and z.grad.abs().item() > 0.5, "gradiente saturado"

    loss.backward()
    grad_norm = sum(p.grad.abs().sum().item() for p in model.parameters() if p.grad is not None)
    print("Soma abs dos gradientes (deve ser > 0):", grad_norm)
    assert grad_norm > 0, "Gradiente nao esta fluindo!"
    print("OK: loss computada e gradiente flui corretamente.")
