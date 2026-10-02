"""
live_demo.py
------------
Visualizador em TEMPO REAL do sistema de monitoramento de vagas.
Aplica a rede neural YOLO-Lite nos frames do PKLot, calcula o IoU
espacial contra cada vaga e exibe na tela com interface interativa.

Controles no teclado:
  [ESPACO]  : Pausar / Reproduzir em tempo real
  [D] / [->]: Avancar um frame
  [A] / [<-]: Voltar um frame
  [+] / [-] : Ajustar limiar de confianca da deteccao (0.05 a 0.80)
  [C]       : Alternar exibicao dos boxes dos carros detectados
  [Q] / [ESC]: Sair
"""

import argparse
import json
import time
from pathlib import Path
import cv2
import numpy as np
import torch

from model import load_model
from dataset import PKLotYoloDataset
from anchors import decode_predictions, nms
from eval import rescale_boxes, box_iou


def draw_hud(frame, info_dict):
    """Desenha um painel superior semi-transparente com as estatisticas em tempo real."""
    h, w = frame.shape[:2]
    overlay = frame.copy()
    hud_h = 75
    cv2.rectangle(overlay, (0, 0), (w, hud_h), (20, 20, 20), -1)
    cv2.addWeighted(overlay, 0.75, frame, 0.25, 0, frame)

    # Linha 1: Informacoes de Vagas e Ocupacao
    lot = info_dict.get("lot", "PKLot")
    weather = info_dict.get("weather", "")
    total = info_dict.get("total_spots", 0)
    livres = info_dict.get("free_spots", 0)
    ocupadas = info_dict.get("occ_spots", 0)
    taxa = (ocupadas / total * 100) if total > 0 else 0

    txt_vagas = f"VAGAS: {total} | LIVRES: {livres} | OCUPADAS: {ocupadas} ({taxa:.1f}%)"
    cv2.putText(frame, txt_vagas, (15, 28), cv2.FONT_HERSHEY_DUPLEX, 0.75, (255, 255, 255), 2)

    # Indicador visual rapido de vagas livres (verde)
    cv2.putText(frame, f"[LIVRES: {livres}]", (w - 220, 28), cv2.FONT_HERSHEY_DUPLEX, 0.75, (0, 255, 100), 2)

    # Linha 2: Desempenho e Parametros
    fps = info_dict.get("fps", 0)
    ms = info_dict.get("ms", 0)
    conf = info_dict.get("conf", 0.3)
    cars = info_dict.get("cars", 0)
    status_play = "PAUSADO" if info_dict.get("paused", False) else "AO VIVO"
    color_status = (0, 200, 255) if info_dict.get("paused", False) else (0, 255, 0)

    txt_det = (f"STATUS: {status_play} | Carros: {cars} | "
               f"GPU: {ms:.1f}ms ({fps:.0f} FPS) | Confianca: {conf:.2f} (+/-) | "
               f"Local: {lot} ({weather})")
    cv2.putText(frame, txt_det, (15, 60), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (200, 200, 200), 1)

    # Rodape com atalhos de controle
    cv2.putText(frame, "[ESPACO] Play/Pause | [D] Proximo | [A] Anterior | [C] Ver Carros | [+/-] Sensibilidade | [Q] Sair",
                (15, h - 12), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (240, 240, 240), 1)


def load_calibrated_spots(path, frame_w, frame_h):
    """Carrega os polígonos marcados pelo operador e ajusta a resolução."""
    with open(path, encoding="utf-8") as file:
        config = json.load(file)
    sx, sy = frame_w / config["image_width"], frame_h / config["image_height"]
    return [np.asarray([[round(x * sx), round(y * sy)] for x, y in polygon], dtype=np.float32)
            for polygon in config["spots"]]


def polygon_overlap(spot_polygon, car_box):
    """Retorna a fração da área da vaga coberta pela caixa de um carro."""
    x1, y1, x2, y2 = car_box.tolist()
    car_polygon = np.asarray([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], dtype=np.float32)
    intersection, _ = cv2.intersectConvexConvex(spot_polygon, car_polygon)
    area = cv2.contourArea(spot_polygon)
    return float(intersection / area) if area > 0 else 0.0


def open_custom_source(source):
    path = Path(source)
    if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".bmp"}:
        frame = cv2.imread(str(path))
        if frame is None:
            raise ValueError(f"Não foi possível abrir a imagem: {source}")
        return None, frame
    cap = cv2.VideoCapture(int(source) if source.isdigit() else source)
    ok, frame = cap.read()
    if not ok:
        cap.release()
        raise ValueError(f"Não foi possível obter um frame da fonte: {source}")
    return cap, frame


def main(checkpoint=None, source=None, spots_path=None):
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"Iniciando visualizador em tempo real (Dispositivo: {device})...")

    ckpt_path = Path(checkpoint) if checkpoint else Path(__file__).parent / "checkpoints" / "yolo_lite_v2_by_lot_aug2_best.pt"
    if not ckpt_path.exists():
        print(f"Erro: Checkpoint {ckpt_path} nao encontrado!")
        return

    # Carrega modelo
    model, cfg = load_model(ckpt_path, device)

    dataset, cap, static_frame, calibrated_spots, current_frame = None, None, None, None, None
    if source:
        if not spots_path:
            raise ValueError("Para uma fonte externa, informe --spots vagas.json.")
        cap, first_frame = open_custom_source(source)
        static_frame = first_frame if cap is None else None
        current_frame = first_frame
        calibrated_spots = load_calibrated_spots(spots_path, first_frame.shape[1], first_frame.shape[0])
        print(f"Fonte externa carregada com {len(calibrated_spots)} vagas calibradas.")
    else:
        dataset = PKLotYoloDataset.from_split("by_weather", "test")
        print(f"Dataset carregado: {len(dataset)} frames disponiveis para reproducao.")

    # Parametros interativos
    conf_thresh = 0.20        # Limiar de deteccao de carro (ajustavel em tempo real)
    spatial_iou_thresh = 0.20 # IoU para considerar vaga ocupada
    show_car_boxes = True
    paused = False
    current_idx = 0
    total_frames = len(dataset) if dataset else 1

    win_name = "Monitoramento Inteligente de Vagas em Tempo Real - TCC"
    cv2.namedWindow(win_name, cv2.WINDOW_NORMAL)
    cv2.resizeWindow(win_name, 1280, 720)

    t_prev = time.time()

    while True:
        if dataset:
            img_tensor, _targets, _masks, meta = dataset[current_idx]
            frame = cv2.imread(meta["filepath"])
            if frame is None:
                current_idx = (current_idx + 1) % total_frames
                continue
        else:
            if cap is not None and not paused:
                ok, frame = cap.read()
                if not ok:
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                    ok, frame = cap.read()
                if ok:
                    current_frame = frame
                else:
                    frame = current_frame.copy()
            else:
                frame = static_frame.copy() if static_frame is not None else current_frame.copy()
            if frame is None:
                continue
            img_tensor = torch.from_numpy(cv2.cvtColor(cv2.resize(frame, (416, 416)), cv2.COLOR_BGR2RGB)).permute(2, 0, 1).float() / 255
            meta = {"lot": "Camera calibrada", "weather": "", "all_spots": []}

        orig_h, orig_w = frame.shape[:2]

        # Inferência na GPU
        t_start = time.time()
        with torch.no_grad():
            pred = model(img_tensor.unsqueeze(0).to(device))[0]
            boxes, scores, _cls = decode_predictions(pred, conf_thresh=conf_thresh,
                                                      anchors_grid=cfg["anchors_grid"], stride=cfg["stride"])
            keep = nms(boxes, scores, iou_thresh=0.45)
            boxes, scores = boxes[keep].cpu(), scores[keep].cpu()

        t_infer = (time.time() - t_start) * 1000.0  # milissegundos
        fps = 1000.0 / max(t_infer, 1.0)

        # Reprojeta caixas de carros para a resolucao original da camera
        boxes_orig = rescale_boxes(boxes, orig_w, orig_h)

        # Mapeamento espacial das vagas (IoU entre cada vaga e os carros detectados)
        all_spots = meta.get("all_spots", [])
        occ_spots = 0
        free_spots = 0

        # Calcula IoU entre vagas e carros
        best_iou_per_spot = torch.zeros(len(all_spots)) if len(all_spots) > 0 else torch.zeros(0)
        if calibrated_spots is None and len(all_spots) > 0:
            spot_boxes = torch.tensor([s["bbox"] for s in all_spots], dtype=torch.float32)
            if boxes_orig.numel() > 0:
                ious = box_iou(spot_boxes, boxes_orig)  # (n_spots, n_cars)
                best_iou_per_spot, _ = ious.max(dim=1)

        # === CAMADA 1: Desenha os carros detectados PRIMEIRO (ficam por baixo) ===
        if show_car_boxes and boxes_orig.numel() > 0:
            for box, score in zip(boxes_orig, scores):
                bx1, by1, bx2, by2 = [int(v) for v in box.tolist()]
                cv2.rectangle(frame, (bx1, by1), (bx2, by2), (255, 220, 0), 1)
                lbl = f"{score.item():.2f}"
                cv2.putText(frame, lbl, (bx1, max(15, by1 - 5)),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 220, 0), 1)

        # === CAMADA 2: Desenha as vagas POR CIMA (sempre visiveis) ===
        if calibrated_spots is not None:
            overlay = frame.copy()
            for polygon in calibrated_spots:
                coverage = max((polygon_overlap(polygon, box) for box in boxes_orig), default=0.0)
                is_occupied = coverage >= spatial_iou_thresh
                color = (40, 40, 220) if is_occupied else (0, 220, 50)
                if is_occupied:
                    occ_spots += 1
                else:
                    free_spots += 1
                points = polygon.astype(np.int32)
                cv2.fillPoly(overlay, [points], color)
                cv2.polylines(frame, [points], True, color, 2)
            cv2.addWeighted(overlay, 0.25, frame, 0.75, 0, frame)
        elif len(all_spots) > 0:
            # Overlay semi-transparente para as vagas
            overlay = frame.copy()
            for spot, iou_val in zip(all_spots, best_iou_per_spot):
                x1, y1, x2, y2 = [int(v) for v in spot["bbox"]]
                is_occupied = (iou_val.item() >= spatial_iou_thresh)

                if is_occupied:
                    occ_spots += 1
                    color = (40, 40, 220)   # Vermelho (BGR)
                else:
                    free_spots += 1
                    color = (0, 220, 50)    # Verde (BGR)

                # Preenchimento semi-transparente
                cv2.rectangle(overlay, (x1, y1), (x2, y2), color, -1)
                # Borda solida
                cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)

            # Aplica transparencia (30% preenchimento + 70% imagem original)
            cv2.addWeighted(overlay, 0.25, frame, 0.75, 0, frame)

        # Desenha o painel de informacoes (HUD)
        info = {
            "total_spots": len(calibrated_spots) if calibrated_spots is not None else len(all_spots),
            "free_spots": free_spots,
            "occ_spots": occ_spots,
            "cars": len(boxes_orig),
            "ms": t_infer,
            "fps": fps,
            "conf": conf_thresh,
            "paused": paused,
            "lot": meta.get("lot", "PKLot"),
            "weather": meta.get("weather", ""),
        }
        draw_hud(frame, info)

        cv2.imshow(win_name, frame)

        # Controle de tempo / FPS
        delay = 0 if paused else 100  # 100ms = ~10 FPS no modo continuo
        key = cv2.waitKey(delay) & 0xFF

        if key == ord('q') or key == 27:  # Q ou ESC
            break
        elif key == 32:  # ESPACO
            paused = not paused
        elif key == ord('d') or key == 83:  # D ou Seta Direita
            current_idx = (current_idx + 1) % total_frames
        elif key == ord('a') or key == 81:  # A ou Seta Esquerda
            current_idx = (current_idx - 1 + total_frames) % total_frames
        elif key == ord('+') or key == ord('='):
            conf_thresh = min(0.85, conf_thresh + 0.05)
            print(f"Limiar de confianca aumentado para: {conf_thresh:.2f}")
        elif key == ord('-') or key == ord('_'):
            conf_thresh = max(0.05, conf_thresh - 0.05)
            print(f"Limiar de confianca reduzido para: {conf_thresh:.2f}")
        elif key == ord('c') or key == ord('C'):
            show_car_boxes = not show_car_boxes
        else:
            if not paused:
                current_idx = (current_idx + 1) % total_frames

    if cap is not None:
        cap.release()
    cv2.destroyAllWindows()
    print("Visualizador encerrado.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Demonstra o detector em PKLot ou em uma câmera calibrada.")
    parser.add_argument("--checkpoint", help="Checkpoint do YOLO-Lite.")
    parser.add_argument("--source", help="Webcam, vídeo, imagem ou stream RTSP de uma nova câmera.")
    parser.add_argument("--spots", help="JSON gerado por spot_calibrator.py; obrigatório com --source.")
    args = parser.parse_args()
    main(checkpoint=args.checkpoint, source=args.source, spots_path=args.spots)
