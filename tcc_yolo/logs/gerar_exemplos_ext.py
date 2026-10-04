"""Gera as figuras de exemplo dos modelos com caixas de carros reais (CARPK + PUCPR+)
com os MESMOS limiares da avaliação (0,30 / 0,30)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from visualize import generate_prediction_samples as g  # noqa: E402

if __name__ == "__main__":
    kw = dict(n_samples=6, conf_thresh=0.3, spatial_iou_thresh=0.3, seed=0)
    g(ckpt_path="checkpoints/yolo_lite_v2_ext_pucpr_to_ufpr_best.pt", split="pucpr_to_ufpr",
      out_dir="outputs/exemplos_predicoes_v2_ext_pucpr_to_ufpr", **kw)
    g(ckpt_path="checkpoints/yolo_lite_v2_ext_by_lot_best.pt", split="by_lot",
      out_dir="outputs/exemplos_predicoes_v2_ext_by_lot", **kw)
    if Path("checkpoints/yolo_lite_v2_ext_all_to_cnrpark_best.pt").exists():
        g(ckpt_path="checkpoints/yolo_lite_v2_ext_all_to_cnrpark_best.pt", split="cnrpark_test",
          out_dir="outputs/exemplos_predicoes_v2_ext_all_to_cnrpark", **kw)
