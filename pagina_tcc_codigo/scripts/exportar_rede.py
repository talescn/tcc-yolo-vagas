"""Exporta a rede para a seção "Teste você mesmo" da página (public/modelo/rede.js).

Rode de novo sempre que o checkpoint mudar:

    python pagina_tcc_codigo/scripts/exportar_rede.py [--checkpoint ...] [--vetores PASTA]

- Funde cada BatchNorm na convolução anterior (mesma conta, uma camada a menos).
- Grava os pesos em float16 num arquivo JS que se registra com
  __tccRecurso("rede", manifesto, base64): a página o carrega por <script src>,
  o que funciona até com o index.html aberto direto do disco.
- Confere, nas 3 fotos de exemplo e nas 147 do dia do vídeo, que os pesos em
  float16 não mudam nenhuma decisão de vaga (limiares oficiais 0,30 / 0,45 / 0,30).
- Com --vetores, salva entradas 416 x 416 e saídas do PyTorch para o teste do
  motor JS (scripts/testar_rede.ts).
"""
import argparse
import base64
import json
import os
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import torchvision.transforms.functional as TF
from PIL import Image

APP = Path(__file__).resolve().parents[1]
ROOT = APP.parent / "tcc_yolo"
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)

from model import load_model  # noqa: E402
from anchors import decode_predictions, nms, box_iou, IMG_SIZE  # noqa: E402

EXEMPLOS = {"sol": "2013-03-22_07_55_02.jpg", "nublado": "2013-04-13_12_35_07.jpg", "chuva": "2013-04-12_17_30_12.jpg"}
DIA = "2013-03-16"


def camadas_fundidas(model):
    """[(peso OIHW, viés, leaky, pool)] na ordem da rede, com a BatchNorm fundida."""
    camadas = []
    b = model.backbone
    for m in [*b.stage1, *b.stage2, *b.stage3, *b.stage4, *b.stage5, *model.head]:
        if isinstance(m, nn.Sequential):  # conv_bn_leaky
            conv, bn, act = m
            assert conv.bias is None and conv.stride == (1, 1) and act.negative_slope == 0.1
            escala = bn.weight.data / torch.sqrt(bn.running_var + bn.eps)
            camadas.append({"w": conv.weight.data * escala[:, None, None, None],
                            "b": bn.bias.data - bn.running_mean * escala, "leaky": True, "pool": False})
        elif isinstance(m, nn.MaxPool2d):
            assert m.kernel_size == 2 and m.stride == 2
            camadas[-1]["pool"] = True
        elif isinstance(m, nn.Conv2d):  # camada final, com viés e sem ativação
            camadas.append({"w": m.weight.data, "b": m.bias.data, "leaky": False, "pool": False})
        elif not isinstance(m, nn.Identity):
            raise TypeError(m)
    return camadas


def rede_fundida(x, camadas, pesos):
    for c, (w, b) in zip(camadas, pesos):
        x = F.conv2d(x, w, b, padding=w.shape[-1] // 2)
        if c["leaky"]:
            x = F.leaky_relu(x, 0.1)
        if c["pool"]:
            x = F.max_pool2d(x, 2, 2)
    return x  # (B, 18, 26, 26), logits


def como_modelo(bruta):
    """Mesmo pós-processamento do forward(raw=False)."""
    B, _, S, _ = bruta.shape
    r = bruta.view(B, 3, 6, S, S).permute(0, 3, 4, 1, 2)
    return torch.cat([torch.sigmoid(r[..., :2]), r[..., 2:4], torch.sigmoid(r[..., 4:])], -1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--checkpoint", default=str(ROOT / "checkpoints/yolo_lite_v2_by_lot_aug2_best.pt"))
    ap.add_argument("--vetores", help="pasta para os vetores de teste do motor JS")
    args = ap.parse_args()

    ckpt = Path(args.checkpoint)
    bruto = torch.load(ckpt, map_location="cpu")
    model, cfg = load_model(ckpt, "cpu")
    model.double()  # referência em float64
    camadas = camadas_fundidas(model)
    pesos64 = [(c["w"], c["b"]) for c in camadas]
    pesos16 = [(w.half().double(), b.half().double()) for w, b in pesos64]
    maior = max(float(t.abs().max()) for par in pesos64 for t in par)
    assert maior < 60000, "peso fora do alcance do float16"

    index = {s["filepath"]: s for s in json.load(open(ROOT / "data/index.json"))}
    teste = json.load(open(ROOT / "data/splits.json"))["by_lot"]["test"]
    ufpr05 = {Path(fp).name: fp for fp in teste if index[fp]["lot"] == "UFPR05"}
    dia = sorted((fp for n, fp in ufpr05.items() if n.startswith(DIA)), key=lambda fp: Path(fp).name)
    fotos = [(k, ufpr05[v]) for k, v in EXEMPLOS.items()] + [(Path(fp).stem, fp) for fp in dia]

    def decisoes(pred, s, W, H):
        caixas, scores, _ = decode_predictions(pred, conf_thresh=0.30, anchors_grid=cfg["anchors_grid"].double(),
                                               stride=cfg["stride"])
        keep = nms(caixas, scores, iou_thresh=0.45)
        caixas, scores = caixas[keep].clone(), scores[keep]
        caixas[:, [0, 2]] *= W / IMG_SIZE
        caixas[:, [1, 3]] *= H / IMG_SIZE
        vagas = torch.tensor([sp["bbox"] for sp in s["all_spots"]], dtype=torch.float64)
        melhor = box_iou(vagas, caixas).max(1).values if caixas.numel() else torch.zeros(len(vagas))
        return caixas, scores, (melhor >= 0.30).int().tolist()

    vetores = Path(args.vetores) if args.vetores else None
    if vetores:
        vetores.mkdir(parents=True, exist_ok=True)
    muda, total = 0, 0
    with torch.no_grad():
        for nome, fp in fotos:
            pil = Image.open(fp).convert("RGB")
            W, H = pil.size
            x = TF.to_tensor(pil.resize((IMG_SIZE, IMG_SIZE))).unsqueeze(0).double()
            s = index[fp]
            _, _, d_ref = decisoes(model(x)[0], s, W, H)
            _, _, d_16 = decisoes(como_modelo(rede_fundida(x.float().double(), camadas, pesos16))[0], s, W, H)
            muda += sum(a != b for a, b in zip(d_ref, d_16))
            total += len(d_ref)
            if vetores and nome in EXEMPLOS:
                caixas, scores, dec = decisoes(model(x)[0], s, W, H)
                x.float().numpy().astype("<f4").tofile(vetores / f"entrada_{nome}.bin")
                np.asarray(pil, dtype=np.uint8).tofile(vetores / f"rgb_{nome}.bin")
                np.asarray(pil.resize((IMG_SIZE, IMG_SIZE)), dtype=np.uint8).tofile(vetores / f"pil416_{nome}.bin")
                model(x, raw=True).permute(0, 3, 4, 1, 2).reshape(1, 18, 26, 26).float().numpy() \
                    .astype("<f4").tofile(vetores / f"saida_{nome}.bin")
                json.dump({"W": W, "H": H, "caixas": caixas.tolist(), "scores": scores.tolist(),
                           "vagas": [sp["bbox"] for sp in s["all_spots"]], "decisoes": dec,
                           "rotulos": [int(sp["status"] == "occupied") for sp in s["all_spots"]]},
                          open(vetores / f"deteccoes_{nome}.json", "w"))
    print(f"decisões de vaga que mudam com os pesos em float16: {muda} de {total}")
    assert muda == 0, "os pesos em float16 mudaram decisões; confira antes de publicar"

    partes, desc = [], []
    for c in camadas:
        w, b = c["w"].float(), c["b"].float()
        desc.append({"ent": w.shape[1], "sai": w.shape[0], "k": w.shape[2], "leaky": c["leaky"], "pool": c["pool"]})
        partes += [w.half().numpy().astype("<f2").ravel(), b.half().numpy().astype("<f2").ravel()]
    dados = np.concatenate(partes)
    manifesto = {
        "checkpoint": ckpt.name, "epoca": bruto["epoch"], "entrada": IMG_SIZE, "stride": cfg["stride"],
        "grade": IMG_SIZE // cfg["stride"], "ancoras": [[round(float(v), 4) for v in a] for a in bruto["anchors_px"]],
        "camadas": desc, "valores": int(dados.size),
    }
    destino = APP / "public" / "modelo" / "rede.js"
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(
        "// Pesos da rede do TCC (treinada do zero), BatchNorm fundida, float16. Gerado por scripts/exportar_rede.py; não edite.\n"
        f"__tccRecurso(\"rede\",{json.dumps(manifesto, separators=(',', ':'))},"
        f"\"{base64.b64encode(dados.tobytes()).decode('ascii')}\");\n",
        encoding="utf-8", newline="\n")
    print(f"{destino}: {dados.size:,} valores, {destino.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
