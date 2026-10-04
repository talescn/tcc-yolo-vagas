#!/bin/bash
# Experimentos com augmentation geométrica ampliada (zoom até 2.5x + rotação 90°).
set -o pipefail
cd "$(dirname "$0")/.."   # pasta tcc_yolo/, onde quer que o projeto esteja
export PYTHONIOENCODING=utf-8
step() { echo "== $1 ($(date +%H:%M))"; }
fail() { echo "FALHA: $1"; exit 1; }
AUG="--max-zoom 2.5 --rot90"

step "treino v2 pucpr_to_ufpr (aug ampliada)"
python -u train.py --split pucpr_to_ufpr --epochs 60 $AUG > logs/treino_v2_pucpr_to_ufpr.log 2>&1 || fail "treino pucpr_to_ufpr"
step "eval v2 pucpr_to_ufpr"
python eval.py --checkpoint checkpoints/yolo_lite_v2_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr > logs/eval_v2_pucpr_to_ufpr.log 2>&1 || fail "eval pucpr_to_ufpr"
step "diagnóstico v2 pucpr_to_ufpr"
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr > logs/diag_v2_pucpr_to_ufpr.log 2>&1 || fail "diag pucpr_to_ufpr"
step "treino v2 by_lot (aug ampliada)"
python -u train.py --split by_lot --epochs 60 $AUG --tag by_lot_aug2 > logs/treino_v2_by_lot_aug2.log 2>&1 || fail "treino by_lot_aug2"
step "eval v2 by_lot_aug2"
python eval.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot > logs/eval_v2_by_lot_aug2.log 2>&1 || fail "eval by_lot_aug2"
step "diagnóstico v2 by_lot_aug2"
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot > logs/diag_v2_by_lot_aug2.log 2>&1 || fail "diag by_lot_aug2"
step "exemplos visuais"
python -c "
from visualize import generate_prediction_samples as g
g(n_samples=6, ckpt_path='checkpoints/yolo_lite_v2_by_lot_best.pt', split='by_lot', out_dir='outputs/exemplos_predicoes_v2_by_lot', seed=0)
g(n_samples=6, ckpt_path='checkpoints/yolo_lite_v2_by_lot_aug2_best.pt', split='by_lot', out_dir='outputs/exemplos_predicoes_v2_by_lot_aug2', seed=0)
g(n_samples=6, ckpt_path='checkpoints/yolo_lite_v2_pucpr_to_ufpr_best.pt', split='pucpr_to_ufpr', out_dir='outputs/exemplos_predicoes_v2_pucpr_to_ufpr', seed=0)
" > logs/exemplos_v2.log 2>&1 || fail "exemplos"
step "FIM"
