# Resultados da versão 2 — correção da memorização das vagas

Todos os números abaixo foram medidos nesta máquina (GTX 1050 Ti), com
treino do zero, sem pesos pré-treinados. Limiares fixados antes de olhar o
teste: confiança 0,30, NMS 0,45, IoU espacial vaga × carro 0,30. O
checkpoint avaliado é sempre o `*_best.pt`, escolhido pela menor loss de
validação (dias separados das câmeras de treino — nunca imagens de teste).

## Resumo

| Experimento | Treino → Teste | F1 (vagas) | Acurácia | mAP@0.5 |
|---|---|---|---|---|
| v1 `by_lot` | PUCPR + UFPR04 → UFPR05 | 0,0075 | 41,6% | 1,1% |
| v2 `by_lot` (augmentation base) | PUCPR + UFPR04 → UFPR05 | 0,964 | 95,9% | 59,7% |
| **v2 `by_lot` (augmentation ampliada)** | PUCPR + UFPR04 → UFPR05 | **0,977** | **97,3%** | **59,6%** |
| v2 `pucpr_to_ufpr` (augmentation ampliada) | PUCPR → UFPR04 + UFPR05 | 0,655 | 70,7% | 23,9% |
| **v2 `ext_by_lot`** (+ CARPK + PUCPR+) | PUCPR + UFPR04 (+ ext.) → UFPR05 | **0,984** | **98,1%** | **61,8%** |
| **v2 `ext_pucpr_to_ufpr`** (+ CARPK + PUCPR+) | PUCPR (+ ext.) → UFPR04 + UFPR05 | **0,927** | **92,6%** | **45,9%** |
| v2 `ext_by_lot` no CNRPark-EXT | PUCPR + UFPR04 (+ ext.) → CNRPark-EXT (Itália) | 0,832 | 84,3% | —¹ |
| v2 `ext_all_to_cnrpark` | PKLot inteiro (+ ext.) → CNRPark-EXT (Itália) | 0,813 | 82,8% | —¹ |
| **v2 `ext_pucpr_plus_to_ufpr`** (só + PUCPR+; 3 execuções) | PUCPR + PUCPR+ → UFPR04 + UFPR05 | **0,944 ± 0,005** | **93,7%**² | 34,9%² |
| v2 `ext_pucpr_plus_to_ufpr` no CNRPark-EXT (3 execuções) | PUCPR + PUCPR+ → CNRPark-EXT (Itália) | **0,883 ± 0,004** | 88,5%² | —¹ |

¹ No CNRPark-EXT as vagas são quadrados menores que o carro, então o mAP contra
elas não é informativo (item 8).
² Primeira execução. Com 3 execuções, só PKLot dá F1 0,694 ± 0,066 no mesmo
teste e PKLot + CARPK + PUCPR+ dá 0,928 ± 0,004 (item 10.4).

Configuração recomendada: **v2 com augmentation ampliada** (`--max-zoom 2.5
--rot90`) **e caixas de carros reais** (CARPK + PUCPR+, `--balance sqrt`,
item 7). Checkpoints: `checkpoints/yolo_lite_v2_ext_by_lot_best.pt` e
`checkpoints/yolo_lite_v2_ext_pucpr_to_ufpr_best.pt` (os só com PKLot,
`yolo_lite_v2_by_lot_aug2_best.pt` e `yolo_lite_v2_pucpr_to_ufpr_best.pt`,
continuam como comparação).

- O v1 não reconhecia carros: reconhecia "vaga ocupada nas câmeras que já
  conhecia". Num carro copiado para fora de uma vaga, a detecção caía de
  74% para 0,7%.
- O v2 detecta carros em posições que nunca viu. No teste mais rigoroso
  (estacionamento totalmente diferente), o carro fora da vaga é detectado
  **mais** do que dentro de uma vaga livre, e deslocar a imagem não muda o
  resultado. A dependência de posição desapareceu.
- O que sobra no teste rigoroso é **diferença de domínio** (perspectiva,
  vegetação, uma única câmera de treino), não memorização.
- Com caixas de carros reais (CARPK + PUCPR+), o teste rigoroso sobe de F1
  0,655 para **0,927**: os falsos positivos caem 95% e os falsos negativos 73%
  (item 7).
- Num terceiro estacionamento, de outro país (CNRPark-EXT, item 8), o melhor
  modelo chega a F1 0,832 com a regra oficial (IoU ≥ 0,30) e 0,884 com a regra
  de cobertura do `live_demo.py`: boa parte do erro vem da regra de decisão,
  porque as vagas desse dataset são anotadas menores que o carro.
- Ablação com 3 execuções por configuração (item 10): o ganho vem
  principalmente das 125 imagens do PUCPR+ (mesma câmera, todos os carros
  anotados), que levam o teste rigoroso a F1 0,944 ± 0,005 e o CNRPark-EXT a
  0,883 ± 0,004 — acima da combinação com o CARPK (0,928 ± 0,004 e
  0,848 ± 0,018) em todas as execuções. O CARPK sozinho corta os falsos
  positivos, mas piora o CNRPark-EXT. Caixas reais também estabilizam o treino
  (desvio 0,066 só com PKLot contra 0,005 com o PUCPR+).
- Tempo de inferência (item 9): o sistema completo processa 29,6 quadros/s na
  GTX 1050 Ti e 17,9 só na CPU (1,42 M parâmetros, 3,88 GFLOPs por passada).

## 1. Diagnóstico da versão 1 (testes de intervenção)

`diagnostico/diagnostico_memorizacao.py` altera a imagem de teste e observa a
reação do modelo (300 imagens; um carro conta como detectado se IoU ≥ 0,3).

| Teste | v1 (`by_weather`) | v2 `by_lot` (aug. base) | v2 `by_lot` (aug. ampliada) | v2 `pucpr_to_ufpr` |
|---|---|---|---|---|
| Recall na imagem original | 58,2% | 93,9% | 96,3% | 53,0% |
| Carro (já detectado) colado **fora de vaga** | **0,7%** (2/268) | **71,8%** (178/248) | **84,7%** (210/248) | **76,2%** (157/206) |
| O mesmo carro colado numa **vaga livre** | 74,2% (178/240) | 94,5% (172/182) | 96,2% (175/182) | 62,2% (92/148) |
| Recall com a imagem deslocada 40 px | **24,5%** | **95,8%** | **97,2%** | **50,5%** |
| Detecções numa imagem cinza | 0 | 0 | 0 | 0 |

Leitura: no v1, o mesmo carro some quando sai da vaga, e deslocar a imagem
derruba o recall — o modelo dependia da posição. No v2 essas duas quedas
somem. (O v1 `by_lot` não aparece na tabela porque quase não detecta nada no
UFPR05 — recall 0,38% — e o teste precisa de carros detectados na imagem
original.)

### Por que o v1 decorava

1. **Rótulo-proxy**: a "caixa do carro" era a caixa da vaga ocupada. Todo carro
   fora das vagas anotadas (corredores, fileiras não anotadas do PUCPR) era
   ensinado como "não é carro" pela loss de no-object.
2. **Câmeras fixas sem augmentation**: as vagas ficam nos mesmos pixels em
   100% das imagens de PUCPR e UFPR05 — a posição vira atalho.
3. **Split `by_weather` vaza**: treino e teste têm as mesmas câmeras e vagas,
   com fotos tiradas a minutos de distância. Os 90,66% de mAP mediam, em
   grande parte, memorização da cena, não generalização.
4. Problemas técnicos: grade 13×13 descartava 44% dos carros do PUCPR por
   colisão; âncoras com IoU médio de 0,33 com os carros reais.

## 2. Experimento principal — `by_lot` (PUCPR + UFPR04 → UFPR05)

Mesmo protocolo de avaliação para as duas versões (4.152 imagens, 166.080 vagas).

| Métrica | v1 | v2 |
|---|---|---|
| mAP@0.5 (detecção) | 1,09%¹ | **59,71%** |
| Precisão (vagas ocupadas) | 99,73% | 99,00% |
| Recall | 0,38% | **93,96%** |
| F1 | 0,0075 | **0,9642** |
| Acurácia | 41,56% | **95,90%** |
| TP / TN | 368 / 68.653 | 91.545 / 67.732 |
| FP / FN | 1 / 97.058 | 922 / 5.881 |

¹ O TCC reportava 0,29% com o protocolo antigo, que reconstruía o GT a
partir do alvo codificado (perdendo carros por colisão). As métricas das
vagas do v1 são idênticas às da tabela original.

Sensibilidade ao limiar de confiança (análise — o resultado oficial é o de 0,30):

| conf | Precisão | Recall | F1 | Acurácia |
|---|---|---|---|---|
| 0,10 | 0,9826 | 0,9755 | 0,9791 | 0,9755 |
| 0,20 | 0,9877 | 0,9582 | 0,9727 | 0,9685 |
| **0,30** | **0,9900** | **0,9396** | **0,9642** | **0,9590** |
| 0,40 | 0,9916 | 0,9178 | 0,9533 | 0,9473 |
| 0,50 | 0,9928 | 0,8929 | 0,9402 | 0,9334 |

**Atenção:** UFPR04 e UFPR05 são o **mesmo estacionamento** fotografado do 4º e
do 5º andar do mesmo prédio. O `by_lot` mede generalização para um **ângulo de
câmera novo**, não para um estacionamento novo. Por isso existe o experimento
seguinte.

## 3. Experimento rigoroso — `pucpr_to_ufpr` (PUCPR → UFPR04 + UFPR05)

Treina com uma única câmera de um estacionamento (PUCPR) e testa em outro
estacionamento, de outra universidade (7.943 imagens, 264.556 vagas).
Augmentation geométrica ampliada: zoom até 2,5× e rotações de 90°, porque os
carros do UFPR aparecem cerca de 2× maiores e em outra orientação. Essa
escala pode ser estimada pelo tamanho das vagas marcadas na calibração da
câmera nova (`spot_calibrator.py`), sem nenhum rótulo de ocupação — a escolha
não usa os rótulos de teste.

| Métrica | Total | UFPR04 | UFPR05 |
|---|---|---|---|
| Precisão | 90,82% | 92,54% | 90,44% |
| Recall | 51,21% | 29,08% | 61,68% |
| F1 | **0,6549** | 0,4426 | 0,7334 |
| Acurácia | **70,72%** | 65,71% | 73,70% |
| mAP@0.5 | 23,85% | — | — |

Baseline "cego" (prevê pela frequência de ocupação de cada vaga no treino,
sem olhar a imagem): 45,8% de acurácia.

Sensibilidade ao limiar de confiança:

| conf | Precisão | Recall | F1 | Acurácia |
|---|---|---|---|---|
| 0,10 | 0,8639 | 0,7643 | 0,8110 | 0,8068 |
| 0,20 | 0,8885 | 0,6196 | 0,7301 | 0,7515 |
| **0,30** | **0,9082** | **0,5121** | **0,6549** | **0,7072** |
| 0,40 | 0,9270 | 0,4216 | 0,5796 | 0,6682 |
| 0,50 | 0,9434 | 0,3418 | 0,5018 | 0,6318 |

Em outro domínio o modelo fica menos confiante: o limiar de 0,30 escolhido a
priori é conservador aqui (F1 0,81 com 0,10). Escolher o limiar olhando o
teste seria viés; o correto é calibrá-lo com algumas imagens rotuladas da
câmera nova.

Análise de erros (ver `diagnostico/resultados/exemplos_yolo_lite_v2_pucpr_to_ufpr_best_pucpr_to_ufpr/`):

- **Falsos negativos**: carros vistos em diagonal ou de lado (a câmera do
  UFPR04 é bem oblíqua; a do PUCPR é quase vertical).
- **Falsos positivos em árvores e vegetação**: efeito colateral da correção
  da loss. Com rótulo-proxy, a rede só recebe "não é carro" dentro das
  vagas (asfalto), então nunca aprende que árvore não é carro.

## 4. `by_lot` com a augmentation ampliada

Mesmo split do item 2, agora com zoom até 2,5× e rotações de 90° (a mesma
configuração do item 3). Melhor checkpoint pela validação: época 34.

| Métrica | v2 aug. base | **v2 aug. ampliada** |
|---|---|---|
| mAP@0.5 | 59,71% | 59,57% |
| Precisão | 99,00% | **99,24%** |
| Recall | 93,96% | **96,18%** |
| F1 | 0,9642 | **0,9768** |
| Acurácia | 95,90% | **97,32%** |
| TP / TN | 91.545 / 67.732 | 93.700 / 67.937 |
| FP / FN | 922 / 5.881 | 717 / 3.726 |

Sensibilidade ao limiar de confiança:

| conf | Precisão | Recall | F1 | Acurácia |
|---|---|---|---|---|
| 0,10 | 0,9850 | 0,9845 | 0,9848 | 0,9821 |
| 0,20 | 0,9898 | 0,9737 | 0,9817 | 0,9787 |
| **0,30** | **0,9924** | **0,9618** | **0,9768** | **0,9732** |
| 0,40 | 0,9939 | 0,9473 | 0,9701 | 0,9657 |
| 0,50 | 0,9947 | 0,9289 | 0,9607 | 0,9554 |

A variedade geométrica melhorou todas as métricas das vagas e, principalmente,
a detecção de carros fora das vagas (71,8% → 84,7%). Isso mostra que
augmentation é a principal ferramenta contra a memorização quando se treina
do zero com câmeras fixas.

Figuras (limiares iguais aos da avaliação: confiança 0,30, IoU 0,30;
vermelho = vaga classificada como ocupada, verde = livre, ciano = carro
detectado):
`outputs/exemplos_predicoes_v2_by_lot/` e `outputs/exemplos_predicoes_v2_pucpr_to_ufpr/`.

## 5. Notas metodológicas para o texto do TCC

- **Métrica honesta**: o `by_weather` usa as mesmas câmeras e vagas no treino
  e no teste; ele mede robustez ao clima **dentro da mesma cena**, não
  generalização. A generalização é medida pelo `by_lot` (ângulo novo) e pelo
  `pucpr_to_ufpr` (estacionamento novo).
- **Rótulo-proxy**: as caixas de treino e o GT do mAP são as caixas das vagas
  ocupadas, não dos carros. O mAP@0.5 exige IoU ≥ 0,5 contra a caixa da vaga,
  por isso fica bem abaixo da acurácia das vagas. No PKLot, detecções fora de
  qualquer vaga são tratadas como "não avaliável" no mAP: não há GT para
  julgá-las.
- **Seleção sem espiar o teste**: validação por dias inteiros das câmeras de
  treino; limiares fixados a priori; tabelas de sensibilidade reportadas como
  análise.
- **Estabilidade numérica**: uma primeira execução com precisão mista (fp16)
  ficou instável depois da época ~54. A saída sigmoid saturava, e a BCE ficava
  com gradiente zero ou infinito. Corrigido com logits + `BCEWithLogits` em
  fp32. Nesta GPU (Pascal), o fp16 não dá ganho de velocidade.
- **Caixas de carros reais**: o treino com CARPK + PUCPR+
  (<https://lafi.github.io/LPN/>) atacou as duas fontes de erro que sobravam
  — exemplos negativos em toda a imagem (árvores inclusive) e mais pontos de
  vista. Resultados no item 7.

## 6. Como reproduzir

```bash
python train.py --split by_lot --epochs 60 --max-zoom 2.5 --rot90 --tag by_lot_aug2
python train.py --split pucpr_to_ufpr --epochs 60 --max-zoom 2.5 --rot90
python eval.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot --sweep 0.1 0.2 0.3 0.4 0.5
python eval.py --checkpoint checkpoints/yolo_lite_v2_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr --sweep 0.1 0.2 0.3 0.4 0.5
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot
python logs/gerar_exemplos_v2.py

# Item 7 (caixas de carros reais): importar os datasets e rodar o pipeline
python external_data.py --carpk datasets/CARPK_devkit --pucpr-plus datasets/PUCPR+_devkit \
    --cnrpark datasets --cnrpark-labels datasets/CNRPark+EXT.csv
bash logs/pipeline_ext.sh
# Item 8 (CNRPark-EXT): avaliações, modelo com todos os dados, diagnóstico e figuras
bash logs/pipeline_cnr.sh
python diagnostico/analise_regra_ocupacao.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split cnrpark_test --by camera
python logs/figura_camera1_regra.py
```

(O `by_lot` com augmentation base é `python train.py --split by_lot --epochs 60`,
que gera `yolo_lite_v2_by_lot_best.pt`.)

Logs completos em `logs/`.

## 7. Caixas de carros reais — CARPK + PUCPR+ (`ext_pucpr_to_ufpr` e `ext_by_lot`)

`external_data.py` importa dois datasets com a caixa de **todos** os carros
(`label_mode="full"`: a loss de no-object vale na imagem inteira):

- **PUCPR+** (Hsieh; Lin; Hsu, 2017): 125 imagens do PUCPR re-anotadas, ~16,9
  mil carros. São os **mesmos arquivos** do PKLot (conferido pixel a pixel);
  cada uma é ligada à gêmea no `index.json` e herda o dia dela, para cair do
  mesmo lado da separação treino/validação. Todas entram no treino (o PUCPR já
  é treino em todos os splits).
- **CARPK** (mesmo artigo): fotos de drone a ~40 m de 4 estacionamentos. Treino
  = as 989 imagens do conjunto de treino do devkit (6 voos, 42,3 mil carros; 1
  voo separado para validação). As 459 imagens de teste (estacionamento TPZ,
  47,5 mil carros) **nunca** entram no treino: viram o split `carpk_test`.

Como o PUCPR+ tem só 100–125 imagens, cada fonte recebe uma fatia da época
proporcional à raiz do seu tamanho (`--balance sqrt`): no `ext_pucpr_to_ufpr`,
PUCPR 62%, CARPK 27%, PUCPR+ 10%. Demais hiperparâmetros iguais aos itens 3 e 4
(60 épocas, zoom até 2,5×, rotações de 90°, limiares 0,30 / 0,45 / 0,30). Cada
modelo é avaliado no **mesmo teste** do experimento só com PKLot equivalente.

### 7.1 Estacionamento novo — PUCPR (+ externos) → UFPR04 + UFPR05

Melhor checkpoint pela validação: época 55. Teste: 7.943 imagens, 264.556 vagas.

| Métrica | `pucpr_to_ufpr` (só PKLot) | **`ext_pucpr_to_ufpr`** |
|---|---|---|
| mAP@0.5 | 23,85% | **45,92%** |
| Precisão | 90,82% | **99,70%** |
| Recall | 51,21% | **86,65%** |
| F1 | 0,6549 | **0,9272** |
| Acurácia | 70,72% | **92,62%** |
| TP / TN | 73.499 / 113.604 | 124.360 / 120.669 |
| FP / FN | 7.433 / 70.020 | **368 / 19.159** |
| F1 UFPR04 / UFPR05 | 0,4426 / 0,7334 | **0,9188 / 0,9311** |

Sensibilidade ao limiar de confiança:

| conf | Precisão | Recall | F1 | Acurácia |
|---|---|---|---|---|
| 0,10 | 0,9935 | 0,9393 | 0,9656 | 0,9637 |
| 0,20 | 0,9961 | 0,9026 | 0,9471 | 0,9453 |
| **0,30** | **0,9970** | **0,8665** | **0,9272** | **0,9262** |
| 0,40 | 0,9975 | 0,8265 | 0,9040 | 0,9047 |
| 0,50 | 0,9979 | 0,7794 | 0,8752 | 0,8795 |

- Os **falsos positivos caíram 95%** (7.433 → 368): com todos os carros
  anotados, a rede finalmente recebe "não é carro" em árvores, gramado e
  calçadas — a fonte de erro apontada no item 3.
- Os **falsos negativos caíram 73%**: o CARPK mostra carros em todas as
  orientações, inclusive na diagonal, que era o erro típico no UFPR04
  (F1 0,44 → 0,92).
- O modelo ficou mais bem calibrado: o limiar fixado a priori (0,30) já dá
  F1 0,93; antes, só com 0,10 o F1 chegava a 0,81.

### 7.2 Câmera nova — PUCPR + UFPR04 (+ externos) → UFPR05

Melhor checkpoint pela validação: época 48. Teste: 4.152 imagens, 166.080 vagas.

| Métrica | `by_lot_aug2` (só PKLot) | **`ext_by_lot`** |
|---|---|---|
| mAP@0.5 | 59,57% | **61,76%** |
| Precisão | 99,24% | **99,34%** |
| Recall | 96,18% | **97,40%** |
| F1 | 0,9768 | **0,9836** |
| Acurácia | 97,32% | **98,09%** |
| TP / TN | 93.700 / 67.937 | 94.892 / 68.020 |
| FP / FN | 717 / 3.726 | 634 / 2.534 |

Sensibilidade ao limiar de confiança:

| conf | Precisão | Recall | F1 | Acurácia |
|---|---|---|---|---|
| 0,10 | 0,9848 | 0,9923 | 0,9885 | 0,9865 |
| 0,20 | 0,9908 | 0,9844 | 0,9876 | 0,9855 |
| **0,30** | **0,9934** | **0,9740** | **0,9836** | **0,9809** |
| 0,40 | 0,9946 | 0,9602 | 0,9771 | 0,9736 |
| 0,50 | 0,9956 | 0,9418 | 0,9679 | 0,9634 |

Aqui o ganho é menor porque o UFPR04 (mesmo estacionamento do teste, outro
andar) já está no treino: sobra pouco erro para corrigir.

### 7.3 Teste de memorização

| Teste | `pucpr_to_ufpr` | **`ext_pucpr_to_ufpr`** | `by_lot_aug2` | **`ext_by_lot`** |
|---|---|---|---|---|
| Recall na imagem original | 53,0% | **86,8%** | 96,3% | **97,3%** |
| Carro colado **fora de vaga** | 76,2% (157/206) | 74,9% (155/207) | 84,7% (210/248) | 81,9% (203/248) |
| Carro colado em **vaga livre** | 62,2% (92/148) | **83,2%** (124/149) | 96,2% (175/182) | 94,0% (171/182) |
| Recall com a imagem deslocada 40 px | 50,5% | **87,4%** | 97,2% | 96,9% |
| Detecções por imagem **borrada** (σ = 10; o certo é 0) | 2,61 | **0,02** | 3,26 | **0,007** |

O deslocamento de 40 px não muda o recall (86,8% → 87,4%): não há dependência
de posição. O teste da imagem borrada até os carros virarem manchas mostra
outro vício dos modelos treinados só com rótulo-proxy: eles "veem" cerca de 3
carros por imagem nas manchas. Com caixas reais, isso desaparece.

### 7.4 Detecção pura no CARPK de teste (estacionamento TPZ, visão de drone)

GT = caixas reais de todos os carros (459 imagens, 47.500 carros); não há vagas
anotadas, então só o AP@0,5 se aplica.

| Modelo | Viu CARPK no treino? | AP@0.5 |
|---|---|---|
| `pucpr_to_ufpr` | não | 37,41% |
| `by_lot_aug2` | não | 51,53% |
| `ext_pucpr_to_ufpr` | sim (outros estacionamentos) | **70,35%** |
| `ext_by_lot` | sim (outros estacionamentos) | 67,34% |

Os modelos treinados só com câmeras oblíquas do PKLot já acham parte dos
carros vistos de cima (37–52%), sinal de que aprenderam a forma do carro. Os
modelos com CARPK veem o mesmo tipo de imagem (drone, mesma altura) em outros
estacionamentos, por isso o AP sobe para ~70%.

Ressalvas para o texto:
- O mAP no UFPR continua medido contra as caixas das **vagas** (rótulo-proxy).
  Os modelos novos desenham a caixa do **carro**, que difere da vaga, então o
  mAP no UFPR subestima a detecção; a medida limpa de detecção é o AP no CARPK.
- O CNRPark-EXT (9 câmeras, Itália) entra como terceiro estacionamento de
  teste no item 8.

Figuras: `outputs/exemplos_predicoes_v2_ext_pucpr_to_ufpr/` e
`outputs/exemplos_predicoes_v2_ext_by_lot/` (mesmas cores do item 4).

## 8. Terceiro estacionamento — CNRPark-EXT (Itália, 9 câmeras)

O CNRPark-EXT (Amato et al., 2017) é um estacionamento da área de pesquisa do
CNR em Pisa, fotografado por 9 câmeras com ângulos bem diferentes dos do PKLot,
com sol, nublado e chuva. Entra **só como teste** (split `cnrpark_test`):
nenhum modelo treinou com ele.

- 4.081 fotos 1000×750 com rótulo (197 sem rótulo foram ignoradas), 144.965
  vagas, 54,7% ocupadas (marcar tudo como ocupado daria 54,7% de acurácia).
  Sol: 1.780 fotos; nublado: 1.244; chuva: 1.057.
- A ocupação vem do `CNRPark+EXT.csv` (http://cnrpark.it, licença ODbL); as
  vagas, de `camera1–9.csv`. **As vagas são quadrados** (a região de recorte
  usada pelos autores), menores que o carro e nem sempre centrados nele — não
  polígonos como no PKLot. O mAP aqui é medido contra esses quadrados e não
  significa muito; o que vale é a ocupação.

### 8.1 Os modelos no CNRPark-EXT (regra oficial: IoU ≥ 0,30, confiança 0,30)

| Modelo | Treino | Precisão | Recall | **F1** | Acurácia | mAP@0.5 |
|---|---|---|---|---|---|---|
| `pucpr_to_ufpr` | PUCPR | 99,16% | 63,66% | 0,7754 | 79,83% | 34,01% |
| `by_lot_aug2` | PUCPR + UFPR04 | 99,35% | 63,77% | 0,7768 | 79,96% | 33,48% |
| `ext_pucpr_to_ufpr` | PUCPR + PUCPR+ + CARPK | 99,79% | 70,82% | 0,8284 | 83,96% | 56,88% |
| **`ext_by_lot`** | PUCPR + UFPR04 + PUCPR+ + CARPK | 99,78% | 71,41% | **0,8324** | **84,28%** | 55,57% |
| `ext_all_to_cnrpark` | PKLot inteiro + PUCPR+ + CARPK | 99,58% | 68,74% | 0,8133 | 82,75% | 46,81% |

- As caixas de carros reais ajudam também num estacionamento de outro país:
  F1 +0,05 e falsos positivos de ~400 para ~120.
- Quase todo o erro é de **vaga ocupada marcada como livre** (precisão de 99,6–99,8%).
- **Mais PKLot não ajudou**: o `ext_all_to_cnrpark` (que também viu o UFPR05)
  ficou um pouco abaixo do `ext_by_lot`. Com 5 fontes no `--balance sqrt`, as
  imagens com caixas reais caíram de 24% para 18% de cada época, e as âncoras
  do k-means ficaram maiores (menor âncora 23×34 px contra 22×25 px). Como cada
  configuração foi treinada uma vez só, diferenças de ~0,02 no F1 podem ser
  variação entre execuções; o que dá para afirmar é que acrescentar o terceiro
  conjunto de câmeras do PKLot não trouxe ganho no CNRPark-EXT.

Treino do `ext_all_to_cnrpark`: 11.882 imagens de treino + 600 de validação
(dias do PKLot e um voo do CARPK), fatias PUCPR 28%, UFPR04 27%, UFPR05 27%,
CARPK 13%, PUCPR+ 5%; melhor época 56; AP no CARPK de teste 69,91%. Workers:
3 de treino e 0 de validação (ver nota de memória no fim).

Por câmera (F1, regra IoU ≥ 0,30):

| Câmera | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| `pucpr_to_ufpr` | 0,301 | 0,742 | 0,761 | 0,851 | 0,827 | 0,836 | 0,810 | 0,841 | 0,783 |
| `ext_by_lot` | **0,229** | 0,765 | 0,852 | 0,922 | 0,869 | 0,902 | 0,856 | 0,906 | 0,883 |
| `ext_all_to_cnrpark` | **0,217** | 0,749 | 0,825 | 0,919 | 0,859 | 0,868 | 0,833 | 0,908 | 0,816 |

### 8.2 Regra de ocupação: IoU × razão de cobertura

A câmera 1 tem recall de 12–19% em todos os modelos. `diagnostico/analise_regra_ocupacao.py`
separa cada vaga ocupada perdida em "nenhuma detecção encosta na vaga" e
"há detecção sobre a vaga, mas o IoU ficou abaixo de 0,30", e compara com a
regra de cobertura |vaga ∩ carro| / |vaga| ≥ 0,20 — a regra que o
`live_demo.py` já usava, fixada antes destes testes (fundamentação, 2.3.1).

| Teste (modelo) | F1 IoU ≥ 0,30 | F1 cobertura ≥ 0,20 | Precisão cobertura | Vagas perdidas pelo IoU: sem detecção / regra rejeitou |
|---|---|---|---|---|
| CNRPark-EXT, câmera 1 (`ext_by_lot`) | 0,229 | **0,839** | 87,9% | 1.449 / **6.654** |
| CNRPark-EXT, total (`ext_by_lot`) | 0,832 | **0,884** | 96,8% | 10.785 / 11.882 |
| CNRPark-EXT, total (`ext_all_to_cnrpark`) | 0,813 | **0,873** | 95,9% | 12.222 / 12.561 |
| UFPR04 + UFPR05 (`ext_pucpr_to_ufpr`) | 0,927 | 0,931 | 95,2% | 5.180 / 13.979 |
| UFPR05 (`ext_by_lot`) | **0,984** | 0,968 | 95,0% | 271 / 2.263 |

![Câmera 1](../diagnostico/resultados/regra_ocupacao_cnrpark_camera1.jpg)

Na câmera 1 o detector **acha** os carros (caixas ciano), mas os quadrados de
vaga do CNRPark são bem menores que o carro: o IoU fica em 0,13–0,26 e a vaga
sai como livre (amarelo). Leitura para o texto:

- O IoU penaliza a diferença de tamanho entre a caixa do carro e a anotação da
  vaga; a cobertura não. Quando a vaga é anotada menor que o carro (CNRPark),
  a cobertura recupera o recall (F1 0,83 → 0,88).
- Quando as vagas são polígonos justos em fileiras densas (PKLot), a cobertura
  troca precisão por recall — a caixa de um carro invade a vaga vizinha — e o
  F1 fica igual ou cai (0,984 → 0,968 no UFPR05).
- Não existe regra melhor em geral: a escolha depende de como as vagas foram
  anotadas, o que reforça a calibração por câmera. A regra oficial continua
  sendo IoU ≥ 0,30 (fixada a priori); a cobertura entra como análise.

### 8.3 Clima no CNRPark-EXT (`ext_all_to_cnrpark`)

| Clima | Fotos | F1 IoU ≥ 0,30 | F1 cobertura ≥ 0,20 | Vagas perdidas: sem detecção / regra rejeitou |
|---|---|---|---|---|
| Nublado | 1.244 | 0,869 | 0,918 | 2.177 / 3.144 |
| Chuva | 1.057 | 0,854 | 0,909 | 1.914 / 2.788 |
| **Sol** | 1.780 | **0,754** | **0,823** | **8.131** / 6.629 |

No sol, a maioria das vagas perdidas não tem nenhuma detecção: sombras duras
e reflexos atrapalham o detector, ao contrário do PKLot, em que sol e nublado
ficam parecidos.

### 8.4 Teste de memorização no CNRPark-EXT

| Teste | `ext_by_lot` | `ext_all_to_cnrpark` |
|---|---|---|
| Recall na imagem original | 71,7% | 68,5% |
| Carro colado **fora de vaga** | 73,1% (198/271) | 67,9% (182/268) |
| Carro colado em **vaga livre** | 78,1% (178/228) | 81,6% (186/228) |
| Recall com a imagem deslocada 40 px | 69,7% | 66,2% |
| Detecções por imagem borrada | 0,013 | 0,107 |

Num estacionamento que nenhum modelo viu, o carro fora da vaga é detectado
quase tanto quanto dentro, e deslocar a imagem muda pouco o recall: não há
posição de vaga para decorar.

Figuras: `outputs/exemplos_predicoes_v2_ext_all_to_cnrpark/` (limiares 0,30 / 0,30).
Os erros visíveis são carros grandes cortados pela borda da foto, carros escuros
na sombra e, raramente, motos detectadas como carro.

**Nota de memória (Windows):** com o disco C: quase cheio (5,8 GB livres), o
arquivo de paginação não cresce e o limite de memória comprometida fica baixo;
cada worker do `DataLoader` reserva ~1,3 GB. 4 workers de treino deram
`MemoryError`; 3 de treino + 0 de validação (`--val-workers 0`) rodaram com
~2 GB de folga, a ~76 s por época.

## 9. Tempo de inferência

O objetivo do TCC pede validar "a precisão e o tempo de inferência da
arquitetura proposta". `diagnostico/tempo_inferencia.py` mede o sistema
completo como numa câmera ao vivo — uma foto por vez — separando cada etapa
(290 fotos 1280×720 do UFPR05 na GPU, 90 na CPU, depois de 10 de aquecimento;
fotos já lidas uma vez, como um quadro que chega da câmera na memória).

Máquina: Intel Core i5-9400F (6 núcleos), GTX 1050 Ti 4 GB, PyTorch 2.14 (CUDA 12.6).
Modelo: `ext_by_lot` — 1.419.490 parâmetros, 3,88 GFLOPs por passada 416×416.

| Etapa (ms por foto, média / p95) | GPU (GTX 1050 Ti) | Só CPU (i5-9400F) |
|---|---|---|
| Leitura da foto (JPEG) | 6,3 / 7,0 | 6,1 / 6,5 |
| Redução para 416×416 + tensor | 9,8 / 11,3 | 8,3 / 8,9 |
| Rede (forward) | 7,2 / 19,1 | 33,3 / 40,7 |
| Decodificação + NMS | 9,9 / 19,5 | 7,7 / 18,2 |
| Decisão das vagas (IoU) | 0,6 / 0,9 | 0,4 / 0,6 |
| **Total** | **33,8 / 44,6** | **55,9 / 72,0** |
| **Quadros por segundo** | **29,6** | **17,9** |

- Vazão só da rede na GPU: 108 imagens/s (lote 1), 253 (lote 8), 279 (lote 16);
  na CPU, ~30 imagens/s. Pico de memória da GPU na inferência: 377 MB.
- Com GPU, a rede é só ~20% do tempo: o resto é leitura, redução da imagem e
  NMS, todos na CPU. O NMS é implementação própria em Python (laço com uma
  caixa por vez); a decodificação e o NMS rodam na CPU porque, na GPU, cada
  passo do laço sincroniza e o tempo triplica.
- Para monitorar vagas basta bem menos que 1 quadro por segundo (um carro leva
  segundos para entrar ou sair): mesmo sem GPU, o sistema tem folga de mais de
  10× e caberia em hardware mais simples.
- A p95 da rede na GPU (19 ms) é bem maior que a média (7 ms) porque a placa
  também desenha a tela do Windows; os números são de uma máquina de uso
  pessoal, não de um servidor dedicado.

```bash
python diagnostico/tempo_inferencia.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split by_lot
```

## 10. Ablação: CARPK × PUCPR+ e variação entre execuções

Quais das caixas de carros reais explicam o salto do item 7? Três treinos novos
no teste rigoroso (PUCPR → UFPR04 + UFPR05), com os mesmos hiperparâmetros do
item 7 (60 épocas, zoom até 2,5×, rotações de 90°, `--balance sqrt`, limiares
0,30 / 0,45 / 0,30):

- `ext_pucpr_carpk_to_ufpr` — PUCPR + CARPK (fatias: PUCPR 70%, CARPK 30%; melhor época 54);
- `ext_pucpr_plus_to_ufpr` — PUCPR + PUCPR+ (PUCPR 86%, PUCPR+ 14%; melhor época 56);
- `ext_pucpr_to_ufpr_s1` — repetição do `ext_pucpr_to_ufpr` com outra semente
  (`--seed 1`; melhor época 53), para medir quanto o resultado varia de um
  treino para outro com a mesma configuração.

Depois, cada uma das quatro configurações (só PKLot, + CARPK, + PUCPR+, ambos)
foi repetida até somar **3 execuções**; a tabela de média ± desvio está em 10.4.
As tabelas 10.1–10.3 detalham a primeira execução de cada uma.

### 10.1 Estacionamento novo (UFPR04 + UFPR05, 264.556 vagas)

| Modelo | Caixas reais | Precisão | Recall | **F1** | Acurácia | FP | FN | F1 UFPR04 / UFPR05 | mAP@0.5 |
|---|---|---|---|---|---|---|---|---|---|
| `pucpr_to_ufpr` | — | 90,82% | 51,21% | 0,6549 | 70,72% | 7.433 | 70.020 | 0,443 / 0,733 | 23,85% |
| `ext_pucpr_carpk_to_ufpr` | CARPK | 99,64% | 71,66% | 0,8336 | 84,48% | 372 | 40.675 | 0,813 / 0,843 | 42,30% |
| **`ext_pucpr_plus_to_ufpr`** | PUCPR+ | 95,96% | **92,27%** | **0,9408** | **93,70%** | 5.582 | **11.087** | **0,938 / 0,942** | 34,94% |
| `ext_pucpr_to_ufpr` (semente original) | ambos | **99,70%** | 86,65% | 0,9272 | 92,62% | **368** | 19.159 | 0,919 / 0,931 | 45,92% |
| `ext_pucpr_to_ufpr_s1` (semente 1) | ambos | 99,14% | 87,94% | 0,9321 | 93,05% | 1.096 | 17.303 | 0,926 / 0,935 | 46,69% |

### 10.2 CNRPark-EXT (Itália) e CARPK de teste (drone)

| Modelo | CNRPark F1, IoU ≥ 0,30 | CNRPark F1, cobertura ≥ 0,20 | Câmera 1, F1 IoU | CARPK AP@0.5 |
|---|---|---|---|---|
| `pucpr_to_ufpr` | 0,775 | 0,838 | 0,301 | 37,41% |
| `ext_pucpr_carpk_to_ufpr` | 0,724 | 0,776 | 0,250 | 69,62% |
| **`ext_pucpr_plus_to_ufpr`** | **0,883** | **0,920** | **0,447** | 55,75% |
| `ext_pucpr_to_ufpr` (semente original) | 0,828 | 0,881 | 0,316 | **70,35%** |
| `ext_pucpr_to_ufpr_s1` (semente 1) | 0,864 | 0,907 | 0,360 | 69,89% |

### 10.3 Teste de memorização (300 imagens do UFPR)

| Teste | Só PKLot | + CARPK | **+ PUCPR+** | Ambos (original) | Ambos (semente 1) |
|---|---|---|---|---|---|
| Recall na imagem original | 53,0% | 71,0% | **93,0%** | 86,8% | 88,9% |
| Carro colado **fora de vaga** | 76,2% (157/206) | 70,5% (146/207) | **94,2%** (195/207) | 74,9% (155/207) | 80,3% (167/208) |
| Carro colado em **vaga livre** | 62,2% (92/148) | 61,7% (92/149) | **94,0%** (140/149) | 83,2% (124/149) | 86,0% (129/150) |
| Recall com a imagem deslocada 40 px | 50,5% | 69,0% | **92,4%** | 87,4% | 87,9% |
| Detecções por imagem borrada (o certo é 0) | 2,61 | 0,02 | 0,15 | 0,02 | 0,00 |

### 10.4 Três execuções por configuração (média ± desvio-padrão)

Cada configuração foi treinada mais duas vezes, com `--seed 1` e `--seed 2`
(`logs/pipeline_sementes.sh`, ~9,5 h na noite de 04 para 05/10/2026; a primeira
execução de cada uma não tinha semente fixa). Mesmo protocolo, mesmos testes,
limiares fixados a priori. Desvio-padrão amostral (n − 1), n = 3.

| Treino | F1 UFPR04 + UFPR05 | Precisão UFPR | Recall UFPR | F1 CNRPark-EXT | AP CARPK |
|---|---|---|---|---|---|
| Só PKLot | 0,694 ± 0,066 | 94,1 ± 3,4% | 55,3 ± 8,6% | 0,785 ± 0,022 | 40,5 ± 4,2% |
| PKLot + CARPK | 0,826 ± 0,022 | **99,7 ± 0,0%** | 70,5 ± 3,2% | 0,717 ± 0,020 | 70,1 ± 0,4% |
| **PKLot + PUCPR+** | **0,944 ± 0,005** | 97,4 ± 1,3% | **91,7 ± 0,5%** | **0,883 ± 0,004** | 54,9 ± 1,1% |
| PKLot + CARPK + PUCPR+ | 0,928 ± 0,004 | 99,5 ± 0,3% | 87,0 ± 0,9% | 0,848 ± 0,018 | **70,3 ± 0,3%** |

Cada execução (F1 UFPR / F1 CNRPark-EXT / AP CARPK):

| Treino | Sem semente fixa | `--seed 1` | `--seed 2` |
|---|---|---|---|
| Só PKLot | 0,655 / 0,775 / 37,4% | 0,658 / 0,770 / 38,7% | 0,770 / 0,810 / 45,3% |
| PKLot + CARPK | 0,834 / 0,724 / 69,6% | 0,801 / 0,732 / 70,5% | 0,843 / 0,694 / 70,3% |
| PKLot + PUCPR+ | 0,941 / 0,883 / 55,8% | 0,943 / 0,880 / 53,7% | 0,950 / 0,887 / 55,4% |
| PKLot + CARPK + PUCPR+ | 0,927 / 0,828 / 70,3% | 0,932 / 0,864 / 69,9% | 0,925 / 0,850 / 70,6% |

Comparações (teste t de Welch, n = 3 por grupo; com tão poucas execuções o
p-valor é só indicativo — o dado mais forte é que, em todas elas, **nenhuma
execução de um grupo se sobrepõe às do outro**):

| Comparação | Diferença no F1 UFPR | Diferença no F1 CNRPark-EXT |
|---|---|---|
| + PUCPR+ × + CARPK + PUCPR+ | +0,016 (p = 0,010) | +0,036 (p = 0,071) |
| + PUCPR+ × só PKLot | +0,250 (p = 0,022) | +0,098 (p = 0,014) |
| + CARPK + PUCPR+ × só PKLot | +0,234 (p = 0,025) | +0,063 (p = 0,019) |
| + CARPK × só PKLot | +0,132 (p = 0,062) | **−0,068** (p = 0,016) |

### 10.5 Leitura

- **O PUCPR+ explica a maior parte do ganho — agora com 3 execuções.** São só
  125 imagens (2,7% do treino), mas da mesma câmera oblíqua e com **todos** os
  carros anotados, inclusive fora das vagas. A rede aprende o carro inteiro
  visto de lado: F1 0,944 ± 0,005 no estacionamento novo e 0,883 ± 0,004 no
  CNRPark-EXT, os melhores resultados do trabalho nos dois testes; o carro
  colado fora da vaga é achado em 94% das vezes (contra 70–80% nos outros).
  As três execuções com PUCPR+ ficaram acima das três combinadas nos dois testes.
- **Caixas reais também estabilizam o treino.** Só com o rótulo-proxy, o F1
  no UFPR variou de 0,655 a 0,770 entre execuções (desvio 0,066); com o PUCPR+,
  de 0,941 a 0,950 (desvio 0,005). Sem exemplos de "não é carro" fora das
  vagas, cada treino chega a uma calibração diferente; com eles, o resultado
  quase não depende da semente.
- **O CARPK sozinho corta falsos positivos, mas piora o CNRPark-EXT.** A
  precisão vai a 99,7% em todas as execuções, mas o recall fica em ~70% e o F1
  no CNRPark-EXT cai para 0,717 ± 0,020 — abaixo do modelo só com PKLot nas
  três execuções. As imagens de drone mostram o carro de cima, um ponto de
  vista diferente das câmeras oblíquas, e a rede pequena (1,4 M parâmetros)
  fica menos confiante nos carros vistos de lado. O ganho do CARPK aparece no
  próprio CARPK (AP 40% → 70%).
- **Combinados**, os dois dão a maior precisão e o melhor AP no CARPK, mas
  recall menor e F1 menor que só com o PUCPR+ nos dois estacionamentos.
- **Diferenças de um treino só** precisam ser lidas com esse desvio em mente:
  a diferença entre `ext_by_lot` (0,832) e `ext_all_to_cnrpark` (0,813) no
  CNRPark-EXT (item 8) é menor que a variação de 0,018 da configuração combinada.
- **Conclusão prática:** para câmeras oblíquas fixas, o dado que mais rende é
  um punhado de imagens **do mesmo tipo de vista** com todos os carros
  anotados — mais que milhares de imagens de outro ponto de vista. Isso
  sustenta a recomendação de anotar ~100 imagens completas de uma câmera nova.
  Os detalhes por execução (FP, FN, memorização, regra de cobertura) das
  tabelas 10.1–10.3 são da primeira execução de cada configuração.

```bash
bash logs/pipeline_ablacao.sh    # 3 treinos + avaliações + diagnóstico (~4,5 h)
bash logs/pipeline_sementes.sh   # +2 sementes de cada configuração (~9,5 h; retoma de onde parou)
python logs/resumo_sementes.py   # tabela de média ± desvio a partir dos logs
python diagnostico/analise_regra_ocupacao.py --checkpoint checkpoints/yolo_lite_v2_ext_pucpr_plus_to_ufpr_best.pt --split cnrpark_test --by camera
```
