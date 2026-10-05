# Detector YOLO-lite (treinado do zero) para ocupação de vagas — PKLot

Pipeline completo para o TCC: detecta o carro (bounding box) e usa **IoU**
contra os polígonos de vaga do PKLot para classificar **Ocupado/Livre**,
seguindo a metodologia definida na Definição de Tema (pilares 1 e 3).

> **Toda a arquitetura é treinada do zero — nenhum peso pré-treinado é usado**,
> conforme exigência da banca.

## Versão 2: correção da "decoreba" das vagas

O diagnóstico em `diagnostico/diagnostico_memorizacao.py` mostrou que a versão 1
aprendeu a detectar "algo com cara de carro **numa vaga que ela já conhece**":
um carro detectado numa vaga deixava de ser detectado quando era copiado
para um lugar sem vaga (74% → 0,7%). O mAP de 90,66% no `by_weather` media,
em grande parte, memorização da cena (mesmas câmeras e vagas no treino e no
teste); o número honesto de generalização era o `by_lot` (0,29%).

| Causa | Correção (arquivo) |
|---|---|
| Carros fora das vagas anotadas eram ensinados como "não é carro" | loss de no-object só dentro das vagas nos rótulos-proxy (`losses.py`, `dataset.py`) |
| Câmeras fixas + nenhuma augmentation → posição vira atalho | zoom/recorte/translação, flips, cor, blur (`dataset.py`) |
| Rótulo = vaga ocupada, não carro | treino com CARPK / PUCPR+, que têm a caixa de todos os carros (`external_data.py`) |
| Grade 13×13: 44% dos carros do PUCPR descartados por colisão | grade 26×26 + próxima âncora livre (`anchors.py`, `model.py`) |
| Âncoras chutadas (IoU médio 0,33 com os carros) | k-means (IoU) sobre as caixas de treino, salvo no checkpoint (`train.py`) |
| `ignore_iou_thresh` definido e nunca usado | ignore por IoU no no-object (`losses.py`) |
| GT do mAP reconstruído do alvo codificado (perdia carros) | GT das caixas reais; detecções fora das vagas = "don't care" no PKLot (`eval.py`) |
| Sigmoid + BCE com AMP (fp16) saturava e desestabilizou o fim do treino | logits + `BCEWithLogits` em fp32, sem AMP (`model.py`, `losses.py`, `train.py`) |
| Sem validação: checkpoint final escolhido às cegas | validação por dias das câmeras de treino + `*_best.pt` (`train.py`) |

Os checkpoints antigos continuam carregando (`model.load_model` detecta a
versão). O código original está em `_versao_original/`.

O treino separa ~10% dos dias das câmeras de treino para validação e salva
`*_best.pt` (menor loss de validação). **Avalie sempre o `_best.pt`**: ele é
escolhido sem olhar o conjunto de teste. Resultados em `outputs/resultados_v2.md`.

| Experimento (teste nunca visto) | F1 das vagas | Acurácia |
|---|---|---|
| v1 `by_lot` (PUCPR + UFPR04 → UFPR05) | 0,0075 | 41,6% |
| v2 `by_lot` (augmentation ampliada) | 0,977 | 97,3% |
| v2 `pucpr_to_ufpr` (estacionamento novo) | 0,655 | 70,7% |
| **v2 `ext_by_lot`** (+ CARPK + PUCPR+) | **0,984** | **98,1%** |
| **v2 `ext_pucpr_to_ufpr`** (estacionamento novo, + CARPK + PUCPR+) | **0,927** | **92,6%** |
| v2 `ext_by_lot` no CNRPark-EXT (Itália, 9 câmeras, nunca visto) | 0,832 | 84,3% |
| **v2 `ext_pucpr_plus_to_ufpr`** (ablação: só PUCPR+, estacionamento novo; 3 execuções) | **0,944 ± 0,005** | **93,7%** |

```bash
# Configuração recomendada: augmentation ampliada (zoom até 2.5x + rotação 90°)
python train.py --split by_lot --epochs 60 --max-zoom 2.5 --rot90 --tag by_lot_aug2
python eval.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot --sweep 0.1 0.2 0.3 0.4 0.5
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot

# Teste rigoroso: UFPR04 e UFPR05 são o MESMO estacionamento (4º e 5º andar).
# Este split treina só no PUCPR e testa nos dois UFPR.
python data_prep.py --add-splits      # cria o split pucpr_to_ufpr no splits.json
python train.py --split pucpr_to_ufpr --epochs 60 --max-zoom 2.5 --rot90
python eval.py --checkpoint checkpoints/yolo_lite_v2_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr

# Com carros reais (CARPK + PUCPR+, download em https://lafi.github.io/LPN/, em datasets/)
python external_data.py --carpk datasets/CARPK_devkit --pucpr-plus datasets/PUCPR+_devkit
python train.py --split ext_pucpr_to_ufpr --epochs 60 --max-zoom 2.5 --rot90 --balance sqrt --workers 3
python eval.py --checkpoint checkpoints/yolo_lite_v2_ext_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr
python train.py --split ext_by_lot --epochs 60 --max-zoom 2.5 --rot90 --balance sqrt --workers 3
python eval.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split by_lot
python eval.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split carpk_test   # só detecção (drone)
python eval.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split cnrpark_test --by camera   # 3º estacionamento
# ou tudo de uma vez (treinos, avaliações, diagnóstico, CARPK e figuras):
bash logs/pipeline_ext.sh
bash logs/pipeline_cnr.sh      # CNRPark-EXT (precisa do CNRPark+EXT.csv em datasets/)
```

Os splits externos usam o **mesmo teste** dos splits só com PKLot (`ext_pucpr_to_ufpr`
↔ `pucpr_to_ufpr`, `ext_by_lot` ↔ `by_lot`). O PUCPR+ são as mesmas imagens do
PUCPR do PKLot com todos os carros anotados; o CARPK de teste nunca entra no treino.
`--balance sqrt` dá a cada fonte uma fatia da época proporcional à raiz do seu tamanho.
Com muitos programas abertos ou o disco C: cheio, 6 workers estouram a memória
reservável do Windows (cada um reserva ~1,3–2 GB): use `--workers 3 --val-workers 0`.
`diagnostico/analise_regra_ocupacao.py` compara a regra IoU ≥ 0,3 com a de
cobertura ≥ 0,2 e separa os erros em "não detectou" e "a regra rejeitou".
`diagnostico/tempo_inferencia.py` mede o tempo de cada etapa (leitura, redução,
rede, NMS, decisão das vagas) na GPU e na CPU: 29,6 quadros/s na GTX 1050 Ti e
17,9 só na CPU.

## Por que YOLO (e não SSD) e por que do zero

- O pilar 1 da fundamentação cita YOLO/SSD como referência de arquitetura de
  detecção. Aqui implementamos uma versão **simplificada estilo YOLOv2**
  (backbone "Darknet-lite" + 3 anchors por célula, grade 26×26 na v2), viável de
  treinar do zero no prazo de um TCC.
- O Transfer Learning (pilar 2) entra só na **fundamentação teórica** — a
  implementação real treina do zero, e a comparação teoria-vs-prática é
  material de discussão no texto.

## Estrutura dos arquivos

| Arquivo | O que faz |
|---|---|
| `anchors.py` | Âncoras (k-means), grade 26×26, encode/decode de caixas, IoU, NMS |
| `model.py` | Backbone Darknet-lite + cabeça YOLO (1,4M parâmetros) |
| `losses.py` | Loss YOLOv2-style (coord + objectness + no-object + classe) |
| `00_inspect_dataset.py` | Roda primeiro no PKLot real p/ conferir nomes de campos |
| `data_prep.py` | Converte polígonos de vaga → bbox de carro (proxy label) + splits |
| `dataset.py` | Dataset/DataLoader PyTorch (resize 416×416, encode dos alvos) |
| `train.py` | Loop de treino |
| `eval.py` | mAP da detecção + matriz de confusão do mapeamento espacial |
| `external_data.py` | Importa CARPK / PUCPR+ (carros reais) e CNRPark-EXT (só teste) e cria os splits externos |
| `diagnostico/diagnostico_memorizacao.py` | Testes de intervenção: o modelo reconhece carro ou decorou a vaga? |

## O que eu (Claude) já testei de verdade

Cada peça foi executada com dados reais de tensor (não só escrita e assumida
correta):

1. **`anchors.py`** — roundtrip de `encode_targets`, `wh_iou`, grid — shapes e
   valores conferem.
2. **`model.py`** — forward real com `torch.randn`, saída `(B, 26, 26, 3, 6)` na v2 (`(B, 13, 13, 3, 6)` na v1)
   batendo exatamente com o que `anchors.py` espera.
3. **`losses.py`** — batch sintético com boxes aleatórias, `loss.backward()`
   roda e os gradientes fluem (soma dos gradientes > 0).
4. **`data_prep.py --synthetic`** — gera um índice fake (40 imagens, vagas
   aleatórias) e os splits por estacionamento/clima saem com o tamanho certo.
5. **`dataset.py`** — carrega o índice sintético, monta um batch real via
   `DataLoader`, shapes batem com o esperado pelo modelo/loss.
6. **`train.py`** — treinei 2 épocas de ponta a ponta nos dados sintéticos: a
   loss cai de forma consistente (178 → 116), sem erros.
7. **`eval.py`** — rodei sobre o checkpoint gerado: AP saiu 0 (esperado, são
   só 2 épocas em ruído puro — não há sinal visual real pra aprender), mas a
   matriz de confusão do mapeamento IoU calculou corretamente (54 TN, 69 FN,
   0 FP, 0 TP — coerente com um modelo que ainda não detecta nada acima do
   limiar de confiança).

Não tentei baixar o PKLot real aqui porque `huggingface.co` não está liberado
neste ambiente de rede. É por isso que existe o modo `--synthetic`: ele prova
que o **código roda sem erro de ponta a ponta**; o que falta é rodar com os
dados de verdade, na sua máquina.

## Como rodar com o PKLot de verdade

```bash
pip install -r requirements.txt

# 1) Confira os nomes exatos dos campos do dataset (schema pode variar por versão)
python 00_inspect_dataset.py
# -> ajuste os comentários "AJUSTAR AQUI" em data_prep.py conforme a saída

# 2) Gere o índice de anotações + splits de generalização
python data_prep.py
#   (isso baixa o PKLot via fiftyone na primeira vez — pode demorar)

# 3) Treine
python train.py --split by_lot --epochs 60 --batch-size 16
# ou, para testar robustez climática:
python train.py --split by_weather --epochs 60

# 4) Avalie
python eval.py --checkpoint checkpoints/yolo_lite_by_lot_final.pt --split by_lot
python eval.py --checkpoint checkpoints/yolo_lite_by_weather_final.pt --split by_weather
```

Para validar rapidamente que tudo roda antes de baixar o dataset real:

```bash
python data_prep.py --synthetic
python train.py --split by_lot --epochs 2 --batch-size 4
python eval.py --checkpoint checkpoints/yolo_lite_by_lot_final.pt --split by_lot
```

## Pontos de atenção / limitações a documentar no TCC

- **Proxy label**: a bbox do "carro" usada no treino é o bbox do polígono da
  vaga ocupada, não uma anotação real do veículo. É uma aproximação honesta —
  vale um parágrafo de limitação metodológica.
- **Risco de "decorar" a posição da vaga**: como as câmeras do PKLot são
  fixas, o detector pode aprender posições de vaga em vez de reconhecer
  carro de fato. Os splits por estacionamento (`by_lot`) e por clima
  (`by_weather`) existem justamente para medir isso — se o AP cair muito no
  holdout, é evidência desse efeito, e vale discutir nos resultados.
- **Hiperparâmetros dos anchors** (`ANCHORS_PX` em `anchors.py`) foram
  estimados manualmente. Idealmente, depois de rodar `data_prep.py` com dados
  reais, vale recalculá-los com k-means sobre as larguras/alturas reais dos
  `car_boxes` do `index.json` gerado — isso melhora a convergência e é um
  detalhe metodológico citável.
- `conf_thresh`, `nms_iou` e `spatial_iou_thresh` (em `eval.py`) são
  hiperparâmetros de avaliação — vale reportar uma tabela variando esses
  valores, é conteúdo natural pra seção de resultados.
