"""
tempo_inferencia.py
-------------------
Mede o tempo de inferência do sistema completo, como numa câmera ao vivo
(uma foto por vez), separando cada etapa — o objetivo do TCC pede "a precisão
e o tempo de inferência da arquitetura proposta":

  1. leitura   — abrir e decodificar a foto (JPEG/PNG) do disco
  2. pré       — reduzir para 416x416 e converter em tensor (já no dispositivo)
  3. rede      — forward do YoloLite
  4. pós       — trazer a saída para a CPU, decodificar as caixas e aplicar o NMS
                 (o NMS é um laço em Python: na GPU, cada passo sincroniza e fica lento)
  5. ocupação  — reprojetar as caixas e decidir cada vaga (IoU >= 0,3)

Também mede a vazão da rede em lote (imagens/s), o número de parâmetros e as
operações (GFLOPs) de uma passada, e o pico de memória da GPU. As fotos são lidas
uma vez antes da medição, para a leitura não depender do cache do disco (numa
câmera ao vivo o quadro já chega na memória).

Uso:
    python diagnostico/tempo_inferencia.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split by_lot
"""

import argparse
import json
import platform
import statistics
import sys
import time
from pathlib import Path

import torch
import torchvision.transforms.functional as TF
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from model import load_model  # noqa: E402
from anchors import decode_predictions, nms, box_iou, IMG_SIZE  # noqa: E402
from dataset import load_index, DATA_DIR  # noqa: E402
from eval import rescale_boxes  # noqa: E402


def gflops(model, device):
    """Operações de ponto flutuante de uma passada 416x416 (2 por multiplicação-soma)."""
    total = 0

    def hook(m, _inp, out):
        nonlocal total
        k = m.kernel_size[0] * m.kernel_size[1] * (m.in_channels // m.groups)
        total += 2 * k * out.numel()

    hs = [m.register_forward_hook(hook) for m in model.modules() if isinstance(m, torch.nn.Conv2d)]
    with torch.no_grad():
        model(torch.zeros(1, 3, IMG_SIZE, IMG_SIZE, device=device))
    for h in hs:
        h.remove()
    return total / 1e9


def sync(device):
    if device == "cuda":
        torch.cuda.synchronize()


def medir(model, cfg, amostras, device, conf=0.3, iou_vaga=0.3, aquecimento=10):
    etapas = {k: [] for k in ("leitura", "pre", "rede", "pos", "ocupacao", "total")}
    for i, s in enumerate(amostras):
        t0 = time.perf_counter()
        img = Image.open(s["filepath"]).convert("RGB")
        t1 = time.perf_counter()
        x = TF.to_tensor(img.resize((IMG_SIZE, IMG_SIZE)))[None].to(device)
        sync(device)
        t2 = time.perf_counter()
        with torch.no_grad():
            pred = model(x)[0]
        sync(device)
        t3 = time.perf_counter()
        boxes, scores, _ = decode_predictions(pred.cpu(), conf_thresh=conf, anchors_grid=cfg["anchors_grid"].cpu(),
                                              stride=cfg["stride"])
        boxes = boxes[nms(boxes, scores, iou_thresh=0.45)]
        t4 = time.perf_counter()
        spots = torch.tensor([v["bbox"] for v in s["all_spots"]], dtype=torch.float32).reshape(-1, 4)
        caixas = rescale_boxes(boxes, s["img_w"], s["img_h"])
        if caixas.numel() and spots.numel():
            ocupada = box_iou(spots, caixas).max(1).values >= iou_vaga
        else:
            ocupada = torch.zeros(len(spots), dtype=torch.bool)
        _ = ocupada.tolist()
        t5 = time.perf_counter()
        if i >= aquecimento:
            for k, (a, b) in zip(("leitura", "pre", "rede", "pos", "ocupacao", "total"),
                                 ((t0, t1), (t1, t2), (t2, t3), (t3, t4), (t4, t5), (t0, t5))):
                etapas[k].append((b - a) * 1000)
    return {k: {"media_ms": statistics.mean(v), "mediana_ms": statistics.median(v),
                "p95_ms": sorted(v)[int(0.95 * (len(v) - 1))]} for k, v in etapas.items()}


def vazao_lote(model, device, lote, repeticoes=20):
    x = torch.rand(lote, 3, IMG_SIZE, IMG_SIZE, device=device)
    with torch.no_grad():
        for _ in range(3):
            model(x)
        sync(device)
        t0 = time.perf_counter()
        for _ in range(repeticoes):
            model(x)
        sync(device)
    return lote * repeticoes / (time.perf_counter() - t0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--checkpoint", default=str(ROOT / "checkpoints" / "yolo_lite_v2_ext_by_lot_best.pt"))
    ap.add_argument("--split", default="by_lot", help="as fotos de teste deste split são usadas na medição")
    ap.add_argument("--n-gpu", type=int, default=300)
    ap.add_argument("--n-cpu", type=int, default=100)
    ap.add_argument("--threads", type=int, default=0, help="threads da CPU (0 = padrão do PyTorch)")
    args = ap.parse_args()

    if args.threads:
        torch.set_num_threads(args.threads)
    splits = json.load(open(DATA_DIR / "splits.json"))
    index = {s["filepath"]: s for s in load_index()}
    teste = splits[args.split]["test"]
    passo = max(1, len(teste) // max(args.n_gpu, args.n_cpu))
    amostras = [index[f] for f in teste[::passo]]
    for s in amostras:  # aquece o cache do disco
        Path(s["filepath"]).read_bytes()

    resultado = {"checkpoint": Path(args.checkpoint).name, "split": args.split,
                 "foto": f"{amostras[0]['img_w']}x{amostras[0]['img_h']}",
                 "processador": platform.processor(), "threads_cpu": torch.get_num_threads(),
                 "pytorch": torch.__version__}
    dispositivos = (["cuda"] if torch.cuda.is_available() else []) + ["cpu"]
    for dev in dispositivos:
        model, cfg = load_model(args.checkpoint, dev)
        model.eval()
        if dev == "cuda":
            resultado["gpu"] = torch.cuda.get_device_name(0)
            torch.cuda.reset_peak_memory_stats()
        n = args.n_gpu if dev == "cuda" else args.n_cpu
        r = {"etapas": medir(model, cfg, amostras[:n], dev), "fotos_medidas": n - 10}
        r["fps_ponta_a_ponta"] = 1000 / r["etapas"]["total"]["media_ms"]
        r["vazao_rede_img_s"] = {str(b): vazao_lote(model, dev, b) for b in ((1, 8, 16) if dev == "cuda" else (1, 8))}
        if dev == "cuda":
            r["pico_memoria_gpu_mb"] = torch.cuda.max_memory_allocated() / 2**20
        resultado[dev] = r
    model, _ = load_model(args.checkpoint, "cpu")
    resultado["parametros"] = sum(p.numel() for p in model.parameters())
    resultado["gflops_por_passada"] = gflops(model, "cpu")

    print(f"Checkpoint: {resultado['checkpoint']} | fotos {resultado['foto']} do teste '{args.split}'")
    print(f"Parâmetros: {resultado['parametros']:,} | {resultado['gflops_por_passada']:.2f} GFLOPs por passada 416x416")
    print(f"CPU: {resultado['processador']} ({resultado['threads_cpu']} threads) | GPU: {resultado.get('gpu', '-')}")
    print("\n| Etapa (ms por foto, média / p95) | " + " | ".join(d.upper() for d in dispositivos) + " |")
    print("|---|" + "---|" * len(dispositivos))
    nomes = {"leitura": "Leitura da foto", "pre": "Redução 416x416 + tensor", "rede": "Rede (forward)",
             "pos": "Decodificação + NMS", "ocupacao": "Decisão das vagas (IoU)", "total": "**Total**"}
    for k, nome in nomes.items():
        print(f"| {nome} | " + " | ".join(
            f"{resultado[d]['etapas'][k]['media_ms']:.1f} / {resultado[d]['etapas'][k]['p95_ms']:.1f}"
            for d in dispositivos) + " |")
    print("| **Quadros por segundo** | " + " | ".join(f"{resultado[d]['fps_ponta_a_ponta']:.1f}" for d in dispositivos) + " |")
    for d in dispositivos:
        v = ", ".join(f"lote {b}: {x:.0f} img/s" for b, x in resultado[d]["vazao_rede_img_s"].items())
        print(f"Vazão só da rede ({d}): {v}")
    if "cuda" in resultado:
        print(f"Pico de memória da GPU: {resultado['cuda']['pico_memoria_gpu_mb']:.0f} MB")

    out = ROOT / "diagnostico" / "resultados" / f"tempo_inferencia_{Path(args.checkpoint).stem}.json"
    out.write_text(json.dumps(resultado, indent=2, ensure_ascii=False))
    print("Salvo em", out)


if __name__ == "__main__":
    main()
