#!/bin/bash
# Experimentos com caixas de carros reais (CARPK + PUCPR+, ver external_data.py).
# Cada modelo é avaliado no MESMO teste do experimento só com PKLot correspondente.
# 3 workers: com 6, a memória reservada pelos workers estoura o limite do Windows.
set -o pipefail
cd "$(dirname "$0")/.."   # pasta tcc_yolo/, onde quer que o projeto esteja
export PYTHONIOENCODING=utf-8
step() { echo "== $1 ($(date +%H:%M))"; }
fail() { echo "FALHA: $1"; exit 1; }
AUG="--max-zoom 2.5 --rot90 --balance sqrt --workers 3"
SWEEP="--sweep 0.1 0.2 0.3 0.4 0.5"

step "treino v2 ext_pucpr_to_ufpr"
python -u train.py --split ext_pucpr_to_ufpr --epochs 60 $AUG > logs/treino_v2_ext_pucpr_to_ufpr.log 2>&1 || fail "treino ext_pucpr_to_ufpr"
step "eval v2 ext_pucpr_to_ufpr (teste do pucpr_to_ufpr)"
python eval.py --checkpoint checkpoints/yolo_lite_v2_ext_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr $SWEEP > logs/eval_v2_ext_pucpr_to_ufpr.log 2>&1 || fail "eval ext_pucpr_to_ufpr"
step "diagnóstico v2 ext_pucpr_to_ufpr"
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_ext_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr > logs/diag_v2_ext_pucpr_to_ufpr.log 2>&1 || fail "diag ext_pucpr_to_ufpr"

step "treino v2 ext_by_lot"
python -u train.py --split ext_by_lot --epochs 60 $AUG > logs/treino_v2_ext_by_lot.log 2>&1 || fail "treino ext_by_lot"
step "eval v2 ext_by_lot (teste do by_lot)"
python eval.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split by_lot $SWEEP > logs/eval_v2_ext_by_lot.log 2>&1 || fail "eval ext_by_lot"
step "diagnóstico v2 ext_by_lot"
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split by_lot > logs/diag_v2_ext_by_lot.log 2>&1 || fail "diag ext_by_lot"

step "CARPK de teste (estacionamento nunca visto, visão de drone)"
for m in pucpr_to_ufpr by_lot_aug2 ext_pucpr_to_ufpr ext_by_lot; do
  python eval.py --checkpoint checkpoints/yolo_lite_v2_${m}_best.pt --split carpk_test > logs/eval_carpk_${m}.log 2>&1 || fail "carpk $m"
done
step "exemplos visuais (limiares 0,30 / 0,30)"
python logs/gerar_exemplos_ext.py > logs/exemplos_v2_ext.log 2>&1 || fail "exemplos"
step "FIM"
