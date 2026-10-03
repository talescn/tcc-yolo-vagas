# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## O que é esta pasta

TCC de Ciência da Computação (Unianchieta), em formato de artigo: *Sistema de Detecção e Classificação de Padrões Baseado em Redes Neurais Convolucionais e Análise de Imagens Aéreas: Um Estudo de Caso na Ocupação de Vagas*. Tudo — código, comentários, documentação e conversa com o grupo — é em português.

- `tcc_yolo/` — o código: detector estilo YOLOv2 em PyTorch, **treinado do zero**, que encontra carros no PKLot e decide se cada vaga está livre ou ocupada cruzando as caixas com os polígonos das vagas.
- `Fundamentacao Teorica/` — os `.docx` da Fundamentação: **`… - revisada` é a versão atual** (sem revisões pendentes, editada também pelo usuário no Word); `… - citações narrativas` e a original são versões anteriores. Também `Resumo em áudio - Fundamentação Teórica revisada.m4a` (narração de ~3,5 min com voz sintetizada do macOS, resumindo a Introdução e a Fundamentação da versão revisada), as figuras em `figuras/` (versões antigas em `figuras/versao_anterior/`; `figura3_esquema_yolo.png` é uma alternativa teórica à Figura 3, que hoje usa `figura3_yolo_grade.png`, saída do nosso modelo), os requisitos da entrega (`Requisitos da Fundamentação Teórica.txt`) e `referencias/` (Gonzalez & Woods em PDF, só local).
- `Introducao/` — modelo `.docx` da instituição com a Introdução (`Artigo_Modelo TCC_Anchieta Introdução (3).docx`) e `Feedback Introdução.txt`.
- `Material do Orientador/` — `feedback Definição de Tema.txt`, a aula (`TCC_SLIDES_AulaÚnica.pdf`) e dois TCCs nota 10 usados como referência de estilo (PDFs, ignorados pelo git).
- Raiz — `README.md` (apresentação do repositório no GitHub), este `CLAUDE.md`, `.gitignore` e `.claude/launch.json`.
- `pagina_tcc/` — a página de apresentação. O código-fonte (Vite + React + TypeScript + Tailwind v4 + componentes shadcn/ui (Radix, adaptados em `src/components/ui/`) + Motion + fonte Overpass) fica na raiz da pasta; `npm run build` (dentro de `pagina_tcc/`) gera `site/index.html` (JS, CSS e fonte embutidos) e copia `public/` (`img/`, `modelo/` com os pesos da rede, `exemplos/` com fotos e vídeo da seção "Teste você mesmo"); abre direto no navegador. `.claude/launch.json` serve `pagina_tcc/site` com `python -m http.server 8765` (configuração `pagina-tcc`); `npm run dev` abre o modo de desenvolvimento (configuração `pagina-tcc-dev`, porta 5173). Não edite `site/index.html` à mão: ele é gerado. Os dados reais do modelo exibidos na página ficam em `src/dados/dados.json` e `src/dados/dia.json`.
- Seção "Teste você mesmo": a própria rede roda no navegador (`src/rede/`: WebGPU; sem ele, JavaScript num Web Worker), com a mesma redução para 416 × 416 do PIL. Pesos e exemplos são arquivos `.js` que se registram via `__tccRecurso(...)` e carregam por `<script src>`, porque em `file://` o navegador não deixa ler pixels nem fazer `fetch` de arquivos locais. Se o checkpoint mudar, rode `python pagina_tcc/scripts/exportar_rede.py --vetores <pasta>` e confira com `node --experimental-strip-types pagina_tcc/scripts/testar_rede.ts <pasta>` (tem de dar as mesmas decisões do PyTorch); `scripts/exportar_exemplos.py` refaz fotos, vídeo (precisa do ffmpeg) e `dia.json`.
- `tcc_yolo/brag/` — vídeos gerados pela skill `/brag`; não são código-fonte.
- `tcc_yolo/datasets/` — datasets externos baixados (~4 GB, **fora do git**): `CARPK_devkit/` e `PUCPR+_devkit/` (formato devkit, entrada do `external_data.py`) e o CNRPark-EXT (`FULL_IMAGE_1000x750/` por clima/dia/câmera, `camera1–9.csv` com as vagas e o `.tar` original). Ainda não foram processados (não há `data/index_external.json`).
- Git: repositório `talescn/tcc-yolo-vagas` no GitHub; mudanças entram na `main` por pull request a partir de um branch.

## Restrições do projeto (vêm do orientador)

- **Proibido usar modelos ou pesos pré-treinados** — tudo é treinado do zero. Transfer Learning aparece só como teoria no texto.
- Os 4 tópicos obrigatórios da Fundamentação estão em `Material do Orientador/feedback Definição de Tema.txt` (CNNs/detecção, generalização/transfer learning, IoU caixa × polígono, métricas com PKLot).
- As correções pedidas em um feedback descontam nota se não aparecerem na entrega seguinte.

## Comandos (dentro de `tcc_yolo/`)

Ambiente: Windows + Git Bash, Python 3.12, GTX 1050 Ti (4 GB). Use `export PYTHONIOENCODING=utf-8` para a saída em português não quebrar.

```bash
# Autotestes de cada módulo (não há suíte de testes; cada arquivo testa a si mesmo)
python anchors.py && python model.py && python losses.py
python dataset.py            # salva amostras aumentadas em outputs/amostras_augment/

# Teste rápido de ponta a ponta do treino (apague os checkpoints *_smoketest_* depois)
python train.py --split by_lot --epochs 2 --epoch-size 160 --val-images 64 --tag smoketest

# Configuração recomendada (augmentation ampliada)
python train.py --split by_lot --epochs 60 --max-zoom 2.5 --rot90 --tag by_lot_aug2
python eval.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot --sweep 0.1 0.2 0.3 0.4 0.5
python diagnostico/diagnostico_memorizacao.py --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt --split by_lot

# Dados
python data_prep.py --add-splits   # só acrescenta o split pucpr_to_ufpr ao splits.json
python external_data.py --carpk datasets/CARPK_devkit --pucpr-plus datasets/PUCPR+_devkit   # gera data/index_external.json
```

Cuidados:
- `python data_prep.py` (sem flags) baixa o PKLot via FiftyOne e **reescreve** `data/index.json` e `data/splits.json`; `--synthetic` também os sobrescreve com dados falsos.
- No Windows os `DataLoader` com `num_workers>0` só funcionam em scripts salvos em arquivo com `if __name__ == "__main__":` — rodar Python via stdin (`python - <<EOF`) trava os workers.
- `requirements.txt` está incompleto: o código também usa `opencv-python` (`live_demo.py`, `spot_calibrator.py`), `matplotlib` (`visualize.py`) e `tqdm` (opcional).
- Um treino de 60 épocas leva ~65–75 min nesta GPU. Treine em fp32: o AMP não acelera na 1050 Ti e já desestabilizou um treino.

## Arquitetura do código

O fluxo atravessa vários arquivos e depende de convenções compartilhadas:

- **Índice e splits** (`data/`): `data_prep.py` gera `index.json` (uma entrada por imagem: `car_boxes`, `all_spots` com bbox+status, `lot`, `weather`) e `splits.json`. `external_data.py` gera `index_external.json` com `label_mode="full"`; `dataset.load_index()` junta os dois.
- **Rótulo-proxy**: no PKLot a "caixa do carro" é a caixa da vaga ocupada (`label_mode="proxy"`). Por isso `dataset.py` produz uma `valid_mask` (células dentro de vagas anotadas) e `losses.py` só aplica a loss de *no-object* dentro dela — fora das vagas não se sabe se há carro. Para dados `full`, a máscara é a imagem inteira.
- **Configuração no checkpoint**: grade 26×26 (stride 16), âncoras calculadas por k-means em `train.py` e salvas no `.pt` (`anchors_px`, `stride`). Sempre carregue com `model.load_model()`, que devolve `(modelo, cfg)` e também reconhece checkpoints v1 (stride 32, âncoras antigas). Passe `cfg["anchors_grid"]`/`cfg["stride"]` para `decode_predictions`.
- **Logits vs probabilidades**: `model(x, raw=True)` devolve logits para a loss (`BCEWithLogits`); `model(x)` devolve sigmoid aplicada, que é o que `anchors.decode_predictions` espera.
- **`meta` do dataset**: `__getitem__` devolve `(img, target, obj_mask, meta)`; `meta` carrega `gt_boxes_416`, `spots_416`, `valid_mask`, `label_mode` e os polígonos originais — `train.py`, `eval.py` e o diagnóstico dependem dessas chaves.
- **Avaliação** (`eval.py`): AP de 11 pontos (VOC 2007) com IoU 0,5 no espaço 416×416, com detecções fora de vagas tratadas como *don't care* em imagens proxy; mapeamento de ocupação por IoU entre a caixa da vaga e a detecção reprojetada (≥ 0,3); métricas por estacionamento e `--sweep` de limiares.
- **Câmera nova**: `spot_calibrator.py` grava polígonos das vagas em JSON; `live_demo.py` decide ocupação pela fração da área da vaga coberta pela caixa (≥ 0,2), não por IoU.

## Protocolo experimental (não quebre)

- **Splits**: `by_lot` (PUCPR+UFPR04 → UFPR05), `pucpr_to_ufpr` (PUCPR → UFPR04+UFPR05, o teste rigoroso), `by_weather` (holdout Rainy). UFPR04 e UFPR05 são o **mesmo estacionamento** fotografado de andares diferentes; `by_weather` usa as mesmas câmeras no treino e no teste e mede memorização, não generalização.
- Avalie sempre o `*_best.pt` (escolhido pela loss de validação em dias separados das câmeras de treino). Limiares oficiais fixados a priori: confiança 0,3, NMS 0,45, IoU espacial 0,3 — o `--sweep` é só análise de sensibilidade; não escolha limiar olhando o teste.
- Resultados consolidados em `tcc_yolo/outputs/resultados_v2.md`; logs completos em `tcc_yolo/logs/`; testes de memorização em `tcc_yolo/diagnostico/resultados/`. O código da versão 1 está em `tcc_yolo/_versao_original/`.

## Escrita do artigo

- Estrutura do artigo (máx. 18 páginas): Resumo, 1. Introdução, 2. Fundamentação Teórica (7–8 páginas), 3. Resultados e Discussão, 4. Conclusões, Referências (página nova, ordem alfabética).
- **A Introdução está finalizada: não altere.** A Fundamentação tem as seções 2.1–2.4 (os 4 tópicos do orientador; a 2.5 de tecnologias complementares foi removida a pedido do usuário) e deve ser **só teoria**: decisões do grupo, limiares adotados, números e saídas do nosso modelo vão para os Resultados.
- Formatação do modelo: A4, margens 2 cm, Times New Roman 12, espaçamento simples, corpo justificado; legenda **acima** de figuras e tabelas no formato "**Figura N**. Descrição (Fonte, ano)" — só a referência entre parênteses, sem "elaboração própria, com base em" ou "adaptado de". Uma linha em branco antes da legenda e outra entre a legenda e a figura/tabela; figuras não ocupam a largura toda (hoje 11–16 cm).
- Regra de ocupação no texto: IoU e razão de cobertura aparecem como teoria; nos Resultados, a avaliação oficial é IoU ≥ 0,3 (`eval.py`) e a cobertura ≥ 0,2 é a do `live_demo.py`.
- Citações no padrão dos TCCs nota 10: "(Autor; Autor, ano)", "(Autor et al., ano)", "Autor e Autor (ano)"; **todo parágrafo da Fundamentação precisa de citação**, e toda citação precisa de referência (e vice-versa).
- Referências NBR 6023: título da fonte em negrito, com DOI/"Disponível em"/"Acesso em", alinhadas à esquerda e separadas por uma linha. Nunca invente referência — confira na Crossref/arXiv e marque com [VERIFICAR] o que não der para confirmar.
- CARPK, PUCPR+ e CNRPark-EXT já estão em `tcc_yolo/datasets/`, mas ainda não foram usados em treino nem avaliação: não os descreva no texto como usados no trabalho até haver resultados.
- O `.docx` da Fundamentação foi gerado por scripts que não estão nesta pasta; para mudanças, edite o próprio `.docx` (confira se não há `~$…` aberto no Word e se o arquivo não mudou desde a última leitura). Não há mais marcadores `[FIGURA …]` nem `[VERIFICAR …]` no texto.
