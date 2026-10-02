# Tabela Consolidada de Resultados dos Experimentos (TCC)

### Deteccao de Veiculos e Mapeamento de Ocupacao no PKLot

| Metrica de Avaliacao | Experimento 1: `by_weather` (Robustez Climatica) | Experimento 2: `by_lot` (Generalizacao Espacial) |
| :--- | :---: | :---: |
| **mAP @ IoU 0.5 (Deteccao)** | **90,66%** | **0,29%** |
| **Precisao (Vagas Ocupadas)** | **99,33%** | **99,73%** |
| **Recall (Sensibilidade)** | **57,38%** | **0,38%** |
| **F1-Score** | **0,7274** | **0,0075** |
| **Acuracia Global** | **72,43%** | **41,56%** |
| **Verdadeiros Positivos (TP)** | 36.458 | 368 |
| **Verdadeiros Negativos (TN)** | 35.330 | 68.653 |
| **Falsos Positivos (FP)** | 246 | 1 |
| **Falsos Negativos (FN)** | 27.078 | 97.058 |
| **Total de Vagas Avaliadas** | 99.112 | 166.080 |

---
### Sintese da Discussao Metodologica

1. **Robustez Climatica (`by_weather`):**
   - O detector convolucional treinado do zero demonstrou alta capacidade de generalizacao para variacoes intempericas (sol, chuva, nublado), atingindo **90,66% de mAP** e **99,33% de precisao**. Quase nao ha falsos alarmes (apenas 246 FP em quase 100 mil avaliacoes).
2. **Generalizacao Espacial (`by_lot`):**
   - No cenario de holdout espacial completo (estacionamento nao visto durante o treino), o mAP foi de **0,29%**. Isso evidencia empiricamente que, em modelos treinados do zero em conjuntos com cameras estaticas, os filtros aprendem dependencias de localizacao/perspectiva especifica da cena em vez de caracteristicas universais de veiculos, justificando a importancia da discussao sobre Transfer Learning (Pilar 2 da fundamentacao teorica).
