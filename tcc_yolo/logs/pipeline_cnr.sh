#!/bin/bash
# CNRPark-EXT como terceiro estacionamento de teste (9 câmeras, Itália) e o modelo
# treinado com todos os dados rotulados (PKLot inteiro + PUCPR+ + CARPK).
# Workers: o disco C: quase cheio impede o Windows de crescer o arquivo de paginação,
# e cada worker reserva ~1,3 GB. 3 de treino + 0 de validação foi o mais rápido que
# ainda deixa ~2 GB de folga (medido em 04/10/2026).
set -o pipefail
cd "$(dirname "$0")/.."   # pasta tcc_yolo/, onde quer que o projeto esteja
export PYTHONIOENCODING=utf-8
step() { echo "== $1 ($(date +%H:%M))"; }
fail() { echo "FALHA: $1"; exit 1; }
SWEEP="--sweep 0.1 0.2 0.3 0.4 0.5"

step "CNRPark-EXT com os modelos já treinados"
for m in pucpr_to_ufpr by_lot_aug2 ext_pucpr_to_ufpr ext_by_lot; do
  python eval.py --checkpoint checkpoints/yolo_lite_v2_${m}_best.pt --split cnrpark_test --by camera $SWEEP \
    > logs/eval_cnrpark_${m}.log 2>&1 || fail "cnrpark $m"
done

step "treino v2 ext_all_to_cnrpark"
python -u train.py --split ext_all_to_cnrpark --epochs 60 --max-zoom 2.5 --rot90 --balance sqrt \
  --workers 3 --val-workers 0 > logs/treino_v2_ext_all_to_cnrpark.log 2>&1 || fail "treino ext_all_to_cnrpark"
step "eval v2 ext_all_to_cnrpark"
CK=checkpoints/yolo_lite_v2_ext_all_to_cnrpark_best.pt
python eval.py --checkpoint $CK --split cnrpark_test --by camera $SWEEP > logs/eval_cnrpark_ext_all_to_cnrpark.log 2>&1 || fail "eval cnrpark"
python eval.py --checkpoint $CK --split cnrpark_test --by weather > logs/eval_cnrpark_ext_all_to_cnrpark_clima.log 2>&1 || fail "eval cnrpark clima"
python eval.py --checkpoint $CK --split carpk_test > logs/eval_carpk_ext_all_to_cnrpark.log 2>&1 || fail "eval carpk"
step "diagnóstico no CNRPark-EXT"
for m in ext_by_lot ext_all_to_cnrpark; do
  python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_${m}_best.pt --split cnrpark_test \
    > logs/diag_v2_${m}_cnrpark.log 2>&1 || fail "diag $m"
done
step "exemplos visuais (limiares 0,30 / 0,30)"
python logs/gerar_exemplos_ext.py > logs/exemplos_v2_ext.log 2>&1 || fail "exemplos"
step "FIM"
