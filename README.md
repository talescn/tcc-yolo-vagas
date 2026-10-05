# Detecção de carros em imagens aéreas e ocupação de vagas (PKLot)

TCC de Ciência da Computação (Unianchieta): **Sistema de Detecção e Classificação de Padrões Baseado em Redes Neurais Convolucionais e Análise de Imagens Aéreas: Um Estudo de Caso na Ocupação de Vagas**.

Um detector estilo YOLOv2, em PyTorch, **treinado do zero** (nenhum peso pré-treinado, exigência da banca), encontra os carros nas fotos do [PKLot](https://web.inf.ufpr.br/vri/databases/parking-lot-database/) e decide se cada vaga está livre ou ocupada cruzando as caixas com os polígonos das vagas (IoU).

## Resultados (teste em imagens nunca vistas)

Limiares fixados antes de olhar o teste: confiança 0,30, NMS 0,45, IoU vaga × carro 0,30. Detalhes em [`tcc_yolo/outputs/resultados_v2.md`](tcc_yolo/outputs/resultados_v2.md).

| Experimento | Treino → Teste | F1 (vagas) | Acurácia | mAP@0,5 |
|---|---|---|---|---|
| v1 `by_lot` | PUCPR + UFPR04 → UFPR05 | 0,0075 | 41,6% | 1,1% |
| v2 `by_lot` (augmentation ampliada) | PUCPR + UFPR04 → UFPR05 | 0,977 | 97,3% | 59,6% |
| v2 `pucpr_to_ufpr` (estacionamento novo) | PUCPR → UFPR04 + UFPR05 | 0,655 | 70,7% | 23,9% |
| **v2 `ext_by_lot`** (+ CARPK + PUCPR+) | PUCPR + UFPR04 (+ ext.) → UFPR05 | **0,984** | **98,1%** | 61,8% |
| **v2 `ext_pucpr_to_ufpr`** (estacionamento novo, + CARPK + PUCPR+) | PUCPR (+ ext.) → UFPR04 + UFPR05 | **0,927** | **92,6%** | 45,9% |
| v2 `ext_by_lot` no [CNRPark-EXT](http://cnrpark.it) (Itália, nunca visto) | PUCPR + UFPR04 (+ ext.) → CNRPark-EXT | 0,832 | 84,3% | — |
| **v2 `ext_pucpr_plus_to_ufpr`** (só PUCPR+, ablação; média de 3 execuções) | PUCPR + PUCPR+ → UFPR04 + UFPR05 | **0,944 ± 0,005** | **93,7%** | 34,9% |

A v1 tinha decorado as vagas das câmeras de treino; a v2 corrige isso (loss de *no-object* só dentro das vagas, augmentation, grade 26 × 26, âncoras por k-means) e passa nos testes de intervenção em `tcc_yolo/diagnostico/`. Treinar também com imagens em que todos os carros estão anotados ([CARPK e PUCPR+](https://lafi.github.io/LPN/)) leva o teste num estacionamento nunca visto de F1 0,655 para 0,927.

## O que há em cada pasta

| Pasta | Conteúdo |
|---|---|
| [`tcc_yolo/`](tcc_yolo/) | O código: modelo, treino, avaliação, diagnóstico de memorização, demo ao vivo. O [README da pasta](tcc_yolo/README.md) explica a arquitetura e como rodar. |
| [`pagina_tcc/`](pagina_tcc/) | Página de apresentação. O código-fonte (Vite + React + TypeScript) fica na raiz da pasta; a versão já compilada, que abre direto no navegador, está em [`pagina_tcc/site/index.html`](pagina_tcc/site/index.html). Inclui a seção "Teste você mesmo", onde a rede roda no navegador. |
| [`Fundamentacao Teorica/`](Fundamentacao%20Teorica/) | Os `.docx` da Fundamentação Teórica, um resumo em áudio da versão revisada (~3,5 min), as figuras (`figuras/`) e os requisitos da entrega. |
| [`Introducao/`](Introducao/) | `.docx` da Introdução e o feedback do orientador. |
| [`Material do Orientador/`](Material%20do%20Orientador/) | Feedback da definição de tema (os 4 tópicos obrigatórios) e, só na máquina local, a aula e os TCCs de referência em PDF. |

## Rodando

```bash
# código (dentro de tcc_yolo/)
pip install -r requirements.txt
python train.py --split by_lot --epochs 60 --max-zoom 2.5 --rot90 --tag by_lot_aug2
python eval.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot

# página (dentro de pagina_tcc/)
npm install
npm run dev      # desenvolvimento
npm run build    # recompila pagina_tcc/site/
```

Os PDFs de terceiros (livros e TCCs de referência) não sobem para o repositório por causa dos direitos autorais.
