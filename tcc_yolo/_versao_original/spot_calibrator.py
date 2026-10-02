"""Calibra vagas uma vez para uma câmera nova.

Exemplo: python spot_calibrator.py --source 0 --output vagas.json
Clique nos vértices de uma vaga e pressione N para concluí-la.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np

HELP = "Clique: vertice | N: concluir | U: desfazer | R: remover vaga | S: salvar | Q: sair"


def open_source(source):
    path = Path(source)
    if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp"}:
        frame = cv2.imread(str(path))
        if frame is None:
            raise ValueError(f"Não foi possível abrir a imagem: {source}")
        return frame, None
    cap = cv2.VideoCapture(int(source) if source.isdigit() else source)
    ok, frame = cap.read()
    if not ok or frame is None:
        cap.release()
        raise ValueError(f"Não foi possível obter um frame da fonte: {source}")
    return frame, cap


def calibrate(source, output):
    frame, cap = open_source(source)
    height, width = frame.shape[:2]
    spots, current = [], []
    window = "Calibrar vagas"
    cv2.namedWindow(window, cv2.WINDOW_NORMAL)
    cv2.resizeWindow(window, 1280, 720)

    def on_mouse(event, x, y, _flags, _param):
        if event == cv2.EVENT_LBUTTONDOWN:
            current.append([int(x), int(y)])

    cv2.setMouseCallback(window, on_mouse)
    print(HELP)
    while True:
        canvas = frame.copy()
        for index, polygon in enumerate(spots, start=1):
            points = np.array(polygon, dtype=np.int32)
            cv2.polylines(canvas, [points], True, (0, 220, 50), 2)
            cv2.putText(canvas, str(index), tuple(points.mean(axis=0).astype(int)), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 220, 50), 2)
        if current:
            points = np.array(current, dtype=np.int32)
            cv2.polylines(canvas, [points], False, (0, 210, 255), 2)
            for point in current:
                cv2.circle(canvas, tuple(point), 4, (0, 210, 255), -1)
        cv2.rectangle(canvas, (0, 0), (width, 34), (20, 20, 20), -1)
        cv2.putText(canvas, f"Vagas: {len(spots)} | pontos atuais: {len(current)} | {HELP}", (10, 23), cv2.FONT_HERSHEY_SIMPLEX, 0.48, (255, 255, 255), 1)
        cv2.imshow(window, canvas)
        key = cv2.waitKey(20) & 0xFF
        if key in (ord("n"), ord("N")):
            if len(current) >= 3:
                spots.append(current.copy())
                current.clear()
            else:
                print("Uma vaga precisa de pelo menos 3 vértices.")
        elif key in (ord("u"), ord("U")) and current:
            current.pop()
        elif key in (ord("r"), ord("R")) and spots:
            spots.pop()
        elif key in (ord("s"), ord("S")):
            if current:
                print("Conclua ou desfaça os pontos da vaga atual antes de salvar.")
                continue
            payload = {"version": 1, "image_width": width, "image_height": height, "spots": spots}
            output_path = Path(output)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
            print(f"Configuração salva: {output_path.resolve()} ({len(spots)} vagas)")
            break
        elif key in (ord("q"), ord("Q"), 27):
            print("Calibração cancelada; nenhum arquivo foi salvo.")
            break
    if cap is not None:
        cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Marca polígonos de vagas em um frame de referência.")
    parser.add_argument("--source", required=True, help="Webcam, vídeo, imagem ou URL RTSP.")
    parser.add_argument("--output", default="vagas.json", help="Arquivo JSON de saída.")
    args = parser.parse_args()
    calibrate(args.source, args.output)
