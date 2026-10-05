#!/bin/bash
# Repete os treinos do teste rigoroso (PUCPR -> UFPR04 + UFPR05) com outras sementes,
# para reportar média ± desvio-padrão (item 10 de outputs/resultados_v2.md).
# Ordem de prioridade: se a noite acabar antes, o mais importante já terminou.
# Cada execução: ~75 min de treino + ~10 min de avaliação (UFPR, CNRPark-EXT, CARPK).
# Pode ser rodado de novo: execuções já avaliadas são puladas, e uma falha não para a fila.
set -o pipefail
cd "$(dirname "$0")/.."   # pasta tcc_yolo/, onde quer que o projeto esteja
export PYTHONIOENCODING=utf-8
step() { echo "== $1 ($(date +%H:%M))"; }
W="--workers 3 --val-workers 1"
EXT="--epochs 60 --max-zoom 2.5 --rot90 --balance sqrt $W"
BASE="--epochs 60 --max-zoom 2.5 --rot90 $W"   # como o pucpr_to_ufpr original (uma fonte só)
SWEEP="--sweep 0.1 0.2 0.3 0.4 0.5"

rodar() {  # $1 = split, $2 = semente, $3 = opções de treino
  local tag=$1_s$2 ck=checkpoints/yolo_lite_v2_$1_s$2_best.pt
  if [ -f checkpoints/yolo_lite_v2_${tag}_final.pt ] && [ -f logs/eval_carpk_${tag}.log ]; then
    step "$tag já feito — pulando"; return
  fi
  step "treino $tag"
  timeout 2h python -u train.py --split $1 $3 --seed $2 --tag $tag > logs/treino_v2_$tag.log 2>&1 \
    || { echo "FALHA no treino $tag (seguindo para o próximo)"; return; }
  step "avaliação $tag"
  timeout 30m python eval.py --checkpoint $ck --split pucpr_to_ufpr $SWEEP > logs/eval_v2_$tag.log 2>&1 || echo "FALHA eval $tag"
  timeout 30m python eval.py --checkpoint $ck --split cnrpark_test --by camera > logs/eval_cnrpark_$tag.log 2>&1 || echo "FALHA cnrpark $tag"
  timeout 30m python eval.py --checkpoint $ck --split carpk_test > logs/eval_carpk_$tag.log 2>&1 || echo "FALHA carpk $tag"
  python logs/resumo_sementes.py > logs/resumo_sementes.log 2>&1   # resumo atualizado a cada execução
}

rodar ext_pucpr_plus_to_ufpr 1 "$EXT"
rodar ext_pucpr_plus_to_ufpr 2 "$EXT"
rodar ext_pucpr_to_ufpr 2 "$EXT"
rodar pucpr_to_ufpr 1 "$BASE"
rodar pucpr_to_ufpr 2 "$BASE"
rodar ext_pucpr_carpk_to_ufpr 1 "$EXT"
rodar ext_pucpr_carpk_to_ufpr 2 "$EXT"
step "FIM"
