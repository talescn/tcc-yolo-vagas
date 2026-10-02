"""Exemplos da seção "Teste você mesmo" da página.

    python pagina_tcc_codigo/scripts/exportar_exemplos.py

- As 3 fotos de teste do UFPR05 já usadas na página (sol, nublado, chuva), nos
  bytes originais do PKLot, em public/exemplos/*.js: a rede lê os pixels delas
  mesmo com o index.html aberto direto do disco, onde imagens de arquivo não
  podem ser lidas por script.
- Um vídeo com o dia 16/03/2013 inteiro do UFPR05 (147 fotos, uma a cada 5 min,
  com nuvens, sol e chuva), escolhido por ter os três climas no mesmo dia. É do
  teste do by_lot: a rede nunca viu essa câmera no treino. H.264 em 720p, CRF 31
  (2,2 MB): nesse nível o acerto nos quadros decodificados fica igual ao das
  fotos originais.
- src/dados/dia.json: vagas do UFPR05 (retângulo envolvente, usado no IoU como em
  eval.py, e o polígono de 4 cantos do PKLot, só para desenhar) e, por quadro, a
  hora, o clima e o rótulo de cada vaga, para a página mostrar o acerto quadro a quadro.
- public/img/ufpr05_dia_capa.jpg: miniatura do vídeo (o quadro mais ocupado).
Precisa do ffmpeg no PATH.
"""
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import torch
import torchvision.transforms.functional as TF
from PIL import Image

APP = Path(__file__).resolve().parents[1]
ROOT = APP.parent / "tcc_yolo"
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)
from model import load_model  # noqa: E402
from anchors import decode_predictions, nms, box_iou, IMG_SIZE  # noqa: E402

FPS = 5
FOTOS = {"sol": "2013-03-22_07_55_02.jpg", "nublado": "2013-04-13_12_35_07.jpg", "chuva": "2013-04-12_17_30_12.jpg"}
DIA = "2013-03-16"
PASTA = APP / "public" / "exemplos"


def recurso(nome, mime, dados, arquivo):
    b64 = base64.b64encode(dados).decode("ascii")
    (PASTA / arquivo).write_text(f'__tccRecurso("{nome}","{mime}","{b64}");\n', encoding="ascii", newline="\n")
    return (PASTA / arquivo).stat().st_size


def main():
    PASTA.mkdir(parents=True, exist_ok=True)
    index = {s["filepath"]: s for s in json.load(open(ROOT / "data/index.json"))}
    teste = json.load(open(ROOT / "data/splits.json"))["by_lot"]["test"]
    ufpr05 = {Path(fp).name: fp for fp in teste if index[fp]["lot"] == "UFPR05"}

    for nome, arq in FOTOS.items():
        tam = recurso(f"ufpr05-{nome}", "image/jpeg", Path(ufpr05[arq]).read_bytes(), f"ufpr05_{nome}.js")
        print(f"foto {nome}: {tam // 1024} KB")

    # em ordem cronológica: pelo nome do arquivo (o caminho completo mistura as pastas do PKLot)
    dia = sorted((fp for n, fp in ufpr05.items() if n.startswith(DIA)), key=lambda fp: Path(fp).name)
    vagas = [sp["bbox"] for sp in index[dia[0]]["all_spots"]]
    assert all([sp["bbox"] for sp in index[fp]["all_spots"]] == vagas for fp in dia)

    tmp = Path(tempfile.mkdtemp())
    try:
        for i, fp in enumerate(dia):
            shutil.copy(fp, tmp / f"q{i:03d}.jpg")
        video = tmp / "dia.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(tmp / "q%03d.jpg"),
                        "-c:v", "libx264", "-preset", "veryslow", "-tune", "film", "-crf", "31", "-profile:v", "high",
                        "-level", "4.0", "-pix_fmt", "yuv420p", "-g", str(FPS * 2), "-movflags", "+faststart", "-an",
                        str(video)], check=True)
        tam = recurso("ufpr05-dia", "video/mp4", video.read_bytes(), "ufpr05_dia.js")
        print(f"vídeo: {len(dia)} quadros, {video.stat().st_size // 1024} KB ({tam // 1024} KB em JS)")

        # confere: acerto da rede nas fotos originais x nos quadros decodificados do vídeo
        dev = "cuda" if torch.cuda.is_available() else "cpu"
        model, cfg = load_model(ROOT / "checkpoints/yolo_lite_v2_by_lot_aug2_best.pt", dev)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(video), str(tmp / "d%03d.png")], check=True)
        quadros = sorted(tmp.glob("d*.png"))
        assert len(quadros) == len(dia), (len(quadros), len(dia))
        v = torch.tensor(vagas, dtype=torch.float32)

        @torch.no_grad()
        def decisoes(pil):
            x = TF.to_tensor(pil.resize((IMG_SIZE, IMG_SIZE))).unsqueeze(0).to(dev)
            b, sc, _ = decode_predictions(model(x)[0], conf_thresh=0.3, anchors_grid=cfg["anchors_grid"], stride=cfg["stride"])
            b = b[nms(b, sc, 0.45)].cpu().clone()
            b[:, [0, 2]] *= pil.size[0] / IMG_SIZE
            b[:, [1, 3]] *= pil.size[1] / IMG_SIZE
            return ((box_iou(v, b).max(1).values if b.numel() else torch.zeros(len(v))) >= 0.3).int().tolist()

        certas_orig = certas_video = 0
        for fp, q in zip(dia, quadros):
            rot = [int(sp["status"] == "occupied") for sp in index[fp]["all_spots"]]
            certas_orig += sum(a == b for a, b in zip(decisoes(Image.open(fp).convert("RGB")), rot))
            certas_video += sum(a == b for a, b in zip(decisoes(Image.open(q).convert("RGB")), rot))
        n = len(dia) * len(vagas)
        print(f"acerto nas fotos originais: {certas_orig / n:.4f} | nos quadros do vídeo: {certas_video / n:.4f}")
    finally:
        shutil.rmtree(tmp)

    ocup = [sum(sp["status"] == "occupied" for sp in index[fp]["all_spots"]) for fp in dia]
    capa = dia[max(range(len(dia)), key=lambda i: ocup[i])]
    Image.open(capa).convert("RGB").resize((640, 360), Image.LANCZOS).save(
        APP / "public" / "img" / "ufpr05_dia_capa.jpg", quality=78, optimize=True, progressive=True)

    # polígonos das vagas: vêm do samples.json do FiftyOne, ao lado das fotos do PKLot;
    # as 40 vagas do UFPR05 são as mesmas em todas as fotos, na ordem do índice
    samples = Path(dia[0]).parents[2] / "samples.json"
    amostras = {Path(a["filepath"]).name: a for a in json.load(open(samples, encoding="utf-8"))["samples"]}
    conjuntos = {json.dumps([pl["points"][0] for pl in amostras[Path(fp).name]["parking_spaces"]["polylines"]])
                 for fp in dia + [ufpr05[a] for a in FOTOS.values()]}
    assert len(conjuntos) == 1, "as vagas do UFPR05 mudaram entre as fotos"
    poligonos = [[[round(x * 1280, 1), round(y * 720, 1)] for x, y in pts] for pts in json.loads(conjuntos.pop())]
    for pol, b in zip(poligonos, vagas):
        xs, ys = [x for x, _ in pol], [y for _, y in pol]
        assert abs(min(xs) - b[0]) < 1 and abs(min(ys) - b[1]) < 1 and abs(max(xs) - b[2]) < 1 and abs(max(ys) - b[3]) < 1

    clima = {"Sunny": "sol", "Cloudy": "nublado", "Rainy": "chuva"}
    (APP / "src" / "dados" / "dia.json").write_text(json.dumps(
        {"data": DIA, "fps": FPS, "largura": 1280, "altura": 720,
         "vagas": [[int(round(c)) for c in b] for b in vagas], "poligonos": poligonos,
         "quadros": [{"hora": ":".join(Path(fp).stem.split("_")[1:3]), "clima": clima[index[fp]["weather"]],
                      "rotulos": "".join("1" if sp["status"] == "occupied" else "0" for sp in index[fp]["all_spots"])}
                     for fp in dia]},
        ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    main()
