#!/bin/bash
# Ablação das caixas de carros reais no teste rigoroso (PUCPR -> UFPR04 + UFPR05):
#   ext_pucpr_carpk_to_ufpr — PUCPR + CARPK (sem PUCPR+)
#   ext_pucpr_plus_to_ufpr  — PUCPR + PUCPR+ (sem CARPK)
# e uma repetição do ext_pucpr_to_ufpr com outra semente, para medir a variação
# entre execuções. Mesmos hiperparâmetros do item 7 de outputs/resultados_v2.md.
set -o pipefail
cd "$(dirname "$0")/.."   # pasta tcc_yolo/, onde quer que o projeto esteja
export PYTHONIOENCODING=utf-8
step() { echo "== $1 ($(date +%H:%M))"; }
fail() { echo "FALHA: $1"; exit 1; }
TREINO="--epochs 60 --max-zoom 2.5 --rot90 --balance sqrt --workers 3 --val-workers 1"
SWEEP="--sweep 0.1 0.2 0.3 0.4 0.5"

avaliar() {  # $1 = nome do checkpoint (sem prefixo/sufixo)
  local CK=checkpoints/yolo_lite_v2_$1_best.pt
  python eval.py --checkpoint $CK --split pucpr_to_ufpr $SWEEP > logs/eval_v2_$1.log 2>&1 || fail "eval $1"
  python eval.py --checkpoint $CK --split cnrpark_test --by camera > logs/eval_cnrpark_$1.log 2>&1 || fail "cnrpark $1"
  python eval.py --checkpoint $CK --split carpk_test > logs/eval_carpk_$1.log 2>&1 || fail "carpk $1"
}

step "treino ext_pucpr_carpk_to_ufpr (PUCPR + CARPK)"
python -u train.py --split ext_pucpr_carpk_to_ufpr $TREINO > logs/treino_v2_ext_pucpr_carpk_to_ufpr.log 2>&1 || fail "treino carpk"
step "avaliação ext_pucpr_carpk_to_ufpr"
avaliar ext_pucpr_carpk_to_ufpr

step "treino ext_pucpr_plus_to_ufpr (PUCPR + PUCPR+)"
python -u train.py --split ext_pucpr_plus_to_ufpr $TREINO > logs/treino_v2_ext_pucpr_plus_to_ufpr.log 2>&1 || fail "treino plus"
step "avaliação ext_pucpr_plus_to_ufpr"
avaliar ext_pucpr_plus_to_ufpr

step "treino ext_pucpr_to_ufpr, semente 1 (repetição)"
python -u train.py --split ext_pucpr_to_ufpr $TREINO --seed 1 --tag ext_pucpr_to_ufpr_s1 > logs/treino_v2_ext_pucpr_to_ufpr_s1.log 2>&1 || fail "treino s1"
step "avaliação ext_pucpr_to_ufpr_s1"
avaliar ext_pucpr_to_ufpr_s1

step "diagnóstico de memorização da ablação"
for m in ext_pucpr_carpk_to_ufpr ext_pucpr_plus_to_ufpr ext_pucpr_to_ufpr_s1; do
  python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_${m}_best.pt --split pucpr_to_ufpr \
    > logs/diag_v2_${m}.log 2>&1 || fail "diag $m"
done
step "FIM"
