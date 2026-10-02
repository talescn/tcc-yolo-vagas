# Detector YOLO-lite (treinado do zero) para ocupação de vagas — PKLot

Pipeline completo para o TCC: detecta o carro (bounding box) e usa **IoU**
contra os polígonos de vaga do PKLot para classificar **Ocupado/Livre**,
seguindo a metodologia definida na Definição de Tema (pilares 1 e 3).

> **Toda a arquitetura é treinada do zero — nenhum peso pré-treinado é usado**,
> conforme exigência da banca.

## Por que YOLO (e não SSD) e por que do zero

- O pilar 1 da fundamentação cita YOLO/SSD como referência de arquitetura de
  detecção. Aqui implementamos uma versão **simplificada estilo YOLOv2**
  (backbone "Darknet-lite" + 3 anchors por célula, grade 13×13), viável de
  treinar do zero no prazo de um TCC.
- O Transfer Learning (pilar 2) entra só na **fundamentação teórica** — a
  implementação real treina do zero, e a comparação teoria-vs-prática é
  material de discussão no texto.

## Estrutura dos arquivos

| Arquivo | O que faz |
|---|---|
| `anchors.py` | Define os 3 anchors, grade 13×13, encode/decode de caixas, IoU, NMS |
| `model.py` | Backbone Darknet-lite + cabeça YOLO (1,4M parâmetros) |
| `losses.py` | Loss YOLOv2-style (coord + objectness + no-object + classe) |
| `00_inspect_dataset.py` | Roda primeiro no PKLot real p/ conferir nomes de campos |
| `data_prep.py` | Converte polígonos de vaga → bbox de carro (proxy label) + splits |
| `dataset.py` | Dataset/DataLoader PyTorch (resize 416×416, encode dos alvos) |
| `train.py` | Loop de treino |
| `eval.py` | mAP da detecção + matriz de confusão do mapeamento espacial |

## O que eu (Claude) já testei de verdade

Cada peça foi executada com dados reais de tensor (não só escrita e assumida
correta):

1. **`anchors.py`** — roundtrip de `encode_targets`, `wh_iou`, grid — shapes e
   valores conferem.
2. **`model.py`** — forward real com `torch.randn`, saída `(B, 13, 13, 3, 6)`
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
