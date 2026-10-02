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
| **v2 `pucpr_to_ufpr`** (augmentation ampliada) | PUCPR → UFPR04 + UFPR05 | **0,655** | **70,7%** | **23,9%** |

Configuração recomendada: **v2 com augmentation ampliada** (`--max-zoom 2.5
--rot90`). Checkpoints: `checkpoints/yolo_lite_v2_by_lot_aug2_best.pt` e
`checkpoints/yolo_lite_v2_pucpr_to_ufpr_best.pt`.

- O v1 não reconhecia carros: reconhecia "vaga ocupada nas câmeras que já
  conhecia". Num carro copiado para fora de uma vaga, a detecção caía de
  74% para 0,7%.
- O v2 detecta carros em posições que nunca viu. No teste mais rigoroso
  (estacionamento totalmente diferente), o carro fora da vaga é detectado
  **mais** do que dentro de uma vaga livre, e deslocar a imagem não muda o
  resultado. A dependência de posição desapareceu.
- O que sobra no teste rigoroso é **diferença de domínio** (perspectiva,
  vegetação, uma única câmera de treino), não memorização.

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

## 4. `by_lot` com a augmentation ampliada (configuração recomendada)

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
- **Próximo passo**: treinar com caixas de carros reais (CARPK + PUCPR+,
  <https://lafi.github.io/LPN/>). Isso ataca as duas fontes de erro que
  sobram: dá exemplos negativos em toda a imagem (árvores inclusive) e mais
  pontos de vista. O código já está pronto (`external_data.py`, splits
  `ext_holdout_ufpr` e `ext_plus_ufpr04`).

## 6. Como reproduzir

```bash
python train.py --split by_lot --epochs 60 --max-zoom 2.5 --rot90 --tag by_lot_aug2
python train.py --split pucpr_to_ufpr --epochs 60 --max-zoom 2.5 --rot90
python eval.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot --sweep 0.1 0.2 0.3 0.4 0.5
python eval.py --checkpoint checkpoints/yolo_lite_v2_pucpr_to_ufpr_best.pt --split pucpr_to_ufpr --sweep 0.1 0.2 0.3 0.4 0.5
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot
python logs/gerar_exemplos_v2.py
```

(O `by_lot` com augmentation base é `python train.py --split by_lot --epochs 60`,
que gera `yolo_lite_v2_by_lot_best.pt`.)

Logs completos em `logs/`.
