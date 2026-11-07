# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## O que é esta pasta

TCC de Ciência da Computação (Unianchieta), em formato de artigo: *Sistema de Detecção e Classificação de Padrões Baseado em Redes Neurais Convolucionais e Análise de Imagens Aéreas: Um Estudo de Caso na Ocupação de Vagas*. Tudo — código, comentários, documentação e conversa com o grupo — é em português.

- `tcc_yolo/` — o código: detector estilo YOLOv2 em PyTorch, **treinado do zero**, que encontra carros no PKLot e decide se cada vaga está livre ou ocupada cruzando as caixas com os polígonos das vagas.
- `Fundamentacao Teorica/` — os `.docx` da Fundamentação: **`… - revisada` é a versão atual** (sem revisões pendentes, editada também pelo usuário no Word); `… - citações narrativas` e a original são versões anteriores. Também `Resumo em áudio - Fundamentação Teórica revisada.m4a` (narração de ~3,5 min com voz sintetizada do macOS, resumindo a Introdução e a Fundamentação da versão revisada), as figuras em `figuras/` (versões antigas em `figuras/versao_anterior/`; `figura3_esquema_yolo.png` é uma alternativa teórica à Figura 3, que hoje usa `figura3_yolo_grade.png`, saída do nosso modelo), os requisitos da entrega (`Requisitos da Fundamentação Teórica.txt`) e `referencias/` (Gonzalez & Woods em PDF, só local).
- `Resultados e Discussao/` — `Artigo_Modelo TCC_Anchieta Resultados e Discussão.docx`: versão atual do artigo: cópia da Fundamentação revisada com a seção 3 escrita (rascunho de 12/10/2026, refeito em 04/11/2026 com o feedback da Fundamentação, nota 9,5, em `Feedback da 4. Fundamentação Teórica.txt`; as correções valem para o artigo todo, inclusive a Fundamentação). Págs. 11–18 (~7,4 págs.): 3.1 bases e preparação, 3.2 modelo e treinamento, 3.3 inferência e mapeamento espacial, 3.4 interface de execução (a página web, com captura de tela), 3.5 resultados: 3.5.1 diagnóstico da memorização, 3.5.2 generalização (Tabela 5 com média ± desvio de 3 execuções), 3.5.3 clima, tempo de inferência e regra de ocupação. Figuras 7–10 (`tcc_yolo/outputs/figura_arquitetura_sistema.png`, `figura_interface_web.png`, `figura_comparacao_ufpr04.png` e `diagnostico/resultados/regra_ocupacao_cnrpark_camera1_ext_pucpr_plus_to_ufpr.jpg`) e Tabelas 3–8; +3 referências conferidas (Paszke et al., 2019; Loshchilov; Hutter, 2017; Welch, 1947). O modelo citado na matriz de confusão e por clima é a 1ª execução do `ext_pucpr_plus_to_ufpr`. A seção 4 ainda é o texto-modelo. Edite o próprio `.docx` (o script que o gerou não está no repositório).
- `Roteiro da Banca/roteiro_banca.html` — roteiro de estudo do grupo (história, conceitos, sistema, números, apresentação, 33 perguntas com sorteio), publicado em https://claude.ai/artifact/KyJhxsKGZvmpgCLBHAGBv1. HTML 100% ASCII (acentos como entidades) e imagens embutidas; `.claude/launch.json` serve a pasta na configuração `roteiro-banca` (porta 8766). Ao mudar resultados, atualize também o roteiro.
- `Introducao/` — modelo `.docx` da instituição com a Introdução (`Artigo_Modelo TCC_Anchieta Introdução (3).docx`) e `Feedback Introdução.txt`.
- `Material do Orientador/` — `feedback Definição de Tema.txt`, a aula (`TCC_SLIDES_AulaÚnica.pdf`) e dois TCCs nota 10 usados como referência de estilo (PDFs, ignorados pelo git).
- Raiz — `README.md` (apresentação do repositório no GitHub), este `CLAUDE.md`, `.gitignore` e `.claude/launch.json`.
- `pagina_tcc/` — a página de apresentação. O código-fonte (Vite + React + TypeScript + Tailwind v4 + componentes shadcn/ui (Radix, adaptados em `src/components/ui/`) + Motion + fonte Overpass) fica na raiz da pasta; `npm run build` (dentro de `pagina_tcc/`) gera `site/index.html` (JS, CSS e fonte embutidos) e copia `public/` (`img/`, `modelo/` com os pesos da rede, `exemplos/` com fotos e vídeo da seção "Teste você mesmo"); abre direto no navegador. `.claude/launch.json` serve `pagina_tcc/site` com `python -m http.server 8765` (configuração `pagina-tcc`); `npm run dev` abre o modo de desenvolvimento (configuração `pagina-tcc-dev`, porta 5173). Não edite `site/index.html` à mão: ele é gerado. Os dados reais do modelo exibidos na página ficam em `src/dados/dados.json` e `src/dados/dia.json`.
- Seção "Teste você mesmo": a própria rede roda no navegador (`src/rede/`: WebGPU; sem ele, JavaScript num Web Worker), com a mesma redução para 416 × 416 do PIL. Pesos e exemplos são arquivos `.js` que se registram via `__tccRecurso(...)` e carregam por `<script src>`, porque em `file://` o navegador não deixa ler pixels nem fazer `fetch` de arquivos locais. Se o checkpoint mudar, rode `python pagina_tcc/scripts/exportar_rede.py --vetores <pasta>` e confira com `node --experimental-strip-types pagina_tcc/scripts/testar_rede.ts <pasta>` (tem de dar as mesmas decisões do PyTorch); `scripts/exportar_exemplos.py` refaz fotos, vídeo (precisa do ffmpeg) e `dia.json`.
- `tcc_yolo/brag/` — vídeos gerados pela skill `/brag`; não são código-fonte.
- `tcc_yolo/datasets/` — datasets externos baixados (~4 GB, ignorados pelo git): `CARPK_devkit/` e `PUCPR+_devkit/` (formato devkit, já importados em `data/index_external.json` por `external_data.py`) e o CNRPark-EXT (`FULL_IMAGE_1000x750/` por clima/dia/câmera, `camera1–9.csv` com as vagas em coordenadas 2592×1944 e o `.tar` original). O CNRPark-EXT entra só como teste (`--cnrpark`, split `cnrpark_test`); a ocupação vem de `datasets/CNRPark+EXT.csv` (baixado em 04/10/2026, releases de `github.com/fabiocarrara/deep-parking`). Suas vagas são quadrados menores que o carro, não polígonos. O `.tar` original já foi extraído e só ocupa espaço.
- Git: repositório `talescn/tcc-yolo-vagas` no GitHub; mudanças entram na `main` por pull request a partir de um branch. `tcc_yolo/checkpoints/`, `tcc_yolo/data/` e o build `pagina_tcc/site/` **são versionados** (depois de `npm run build`, o `site/` também entra no commit); PDFs ficam fora pelo `.gitignore`. `tcc_yolo/datasets/` está no `.gitignore`; mesmo assim, adicione arquivos pelo nome, nunca com `git add -A`/`git add .`.

## Restrições do projeto (vêm do orientador)

- **Proibido usar modelos ou pesos pré-treinados** — tudo é treinado do zero. Transfer Learning aparece só como teoria no texto.
- Os 4 tópicos obrigatórios da Fundamentação estão em `Material do Orientador/feedback Definição de Tema.txt` (CNNs/detecção, generalização/transfer learning, IoU caixa × polígono, métricas com PKLot).
- As correções pedidas em um feedback descontam nota se não aparecerem na entrega seguinte.

## Comandos (dentro de `tcc_yolo/`)

Ambiente: Windows + Git Bash, Python 3.12, GTX 1050 Ti (4 GB). Use `export PYTHONIOENCODING=utf-8` para a saída em português não quebrar.

O projeto fica no SSD, em `T:\claude\tcc_yolo` (desde 04/10/2026; antes em `C:\Users\Tales\Downloads\tcc_yolo`). Na raiz do `T:` só o administrador cria pastas; `T:\claude` tem controle total para o usuário. Os índices `data/*.json` guardam caminhos absolutos: se o projeto mudar de pasta, rode de novo o `external_data.py` com todas as fontes (as imagens do PKLot continuam no cache do fiftyone, em `C:\Users\Tales\fiftyone`).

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
python external_data.py --carpk datasets/CARPK_devkit --pucpr-plus datasets/PUCPR+_devkit   # gera data/index_external.json + splits externos
#   + --cnrpark datasets --cnrpark-labels datasets/CNRPark+EXT.csv (o índice é reescrito a cada execução: passe todas as fontes)

# Configuração atual (caixas de carros reais): treinos, avaliações, diagnóstico, CARPK e figuras (~3 h)
bash logs/pipeline_ext.sh
bash logs/pipeline_cnr.sh   # CNRPark-EXT: avalia os modelos, treina ext_all_to_cnrpark (~1,5 h)
python diagnostico/analise_regra_ocupacao.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt --split cnrpark_test --by camera
python diagnostico/tempo_inferencia.py --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt   # ms por etapa e quadros/s (GPU e CPU); rode com a GPU livre
bash logs/pipeline_ablacao.sh   # ablação CARPK × PUCPR+ e repetição com outra semente (--seed)
```

Cuidados:
- `python data_prep.py` (sem flags) baixa o PKLot via FiftyOne e **reescreve** `data/index.json` e `data/splits.json`; `--synthetic` também os sobrescreve com dados falsos.
- No Windows os `DataLoader` com `num_workers>0` só funcionam em scripts salvos em arquivo com `if __name__ == "__main__":` — rodar Python via stdin (`python - <<EOF`) trava os workers.
- `requirements.txt` está incompleto: o código também usa `opencv-python` (`live_demo.py`, `spot_calibrator.py`), `matplotlib` (`visualize.py`) e `tqdm` (opcional).
- Um treino de 60 épocas leva ~65–75 min nesta GPU. Treine em fp32: o AMP não acelera na 1050 Ti e já desestabilizou um treino.
- Use `--workers 3 --val-workers 1` no treino (o `eval.py` já usa 3). O treino é limitado pela GPU (~0,29 s por lote de 16): 6 workers quase não aceleram. Cada worker do `DataLoader` reserva ~1,3–2 GB de memória comprometida no Windows; quando o limite estoura, o treino trava, dá `MemoryError`, erro 1455 ("arquivo de paginação muito pequeno") ou OOM na GPU com VRAM livre. Desde 04/10/2026 o arquivo de paginação fica no `T:` (antes, no `C:` quase cheio, ele não crescia e derrubou treinos). Confira a folga com `(Get-CimInstance Win32_OperatingSystem).FreeVirtualMemory`.

## Arquitetura do código

O fluxo atravessa vários arquivos e depende de convenções compartilhadas:

- **Índice e splits** (`data/`): `data_prep.py` gera `index.json` (uma entrada por imagem: `car_boxes`, `all_spots` com bbox+status, `lot`, `weather`) e `splits.json`. `external_data.py` gera `index_external.json` (CARPK e PUCPR+ com `label_mode="full"`; CNRPark-EXT como `proxy`, só teste); `dataset.load_index()` junta os dois. As 125 imagens do PUCPR+ são os mesmos arquivos do PUCPR do PKLot: cada entrada guarda `twin` e herda clima, vagas e `group` (dia) da gêmea.
- **Validação e sorteio** (`train.py`): `split_train_val` separa dias inteiros do PKLot como antes (validação idêntica à dos splits antigos); entradas com `group` (PUCPR+ → dia da gêmea, CARPK → voo) seguem o grupo, e cada fonte externa com ≥ 3 grupos cede 1 a cada 10 para a validação. `--balance sqrt` usa `WeightedRandomSampler` com fatia por fonte ∝ √(nº de imagens).
- **Rótulo-proxy**: no PKLot a "caixa do carro" é a caixa da vaga ocupada (`label_mode="proxy"`). Por isso `dataset.py` produz uma `valid_mask` (células dentro de vagas anotadas) e `losses.py` só aplica a loss de *no-object* dentro dela — fora das vagas não se sabe se há carro. Para dados `full`, a máscara é a imagem inteira.
- **Configuração no checkpoint**: grade 26×26 (stride 16), âncoras calculadas por k-means em `train.py` e salvas no `.pt` (`anchors_px`, `stride`). Sempre carregue com `model.load_model()`, que devolve `(modelo, cfg)` e também reconhece checkpoints v1 (stride 32, âncoras antigas). Passe `cfg["anchors_grid"]`/`cfg["stride"]` para `decode_predictions`.
- **Logits vs probabilidades**: `model(x, raw=True)` devolve logits para a loss (`BCEWithLogits`); `model(x)` devolve sigmoid aplicada, que é o que `anchors.decode_predictions` espera.
- **`meta` do dataset**: `__getitem__` devolve `(img, target, obj_mask, meta)`; `meta` carrega `gt_boxes_416`, `spots_416`, `valid_mask`, `label_mode` e os polígonos originais — `train.py`, `eval.py` e o diagnóstico dependem dessas chaves.
- **Avaliação** (`eval.py`): AP de 11 pontos (VOC 2007) com IoU 0,5 no espaço 416×416, com detecções fora de vagas tratadas como *don't care* em imagens proxy; mapeamento de ocupação por IoU entre a caixa da vaga e a detecção reprojetada (≥ 0,3); métricas por estacionamento e `--sweep` de limiares.
- **Câmera nova**: `spot_calibrator.py` grava polígonos das vagas em JSON; `live_demo.py` decide ocupação pela fração da área da vaga coberta pela caixa (≥ 0,2), não por IoU.

## Protocolo experimental (não quebre)

- **Splits**: `by_lot` (PUCPR+UFPR04 → UFPR05), `pucpr_to_ufpr` (PUCPR → UFPR04+UFPR05, o teste rigoroso), `by_weather` (holdout Rainy). UFPR04 e UFPR05 são o **mesmo estacionamento** fotografado de andares diferentes; `by_weather` usa as mesmas câmeras no treino e no teste e mede memorização, não generalização.
- **Splits externos**: `ext_pucpr_carpk_to_ufpr` e `ext_pucpr_plus_to_ufpr` são a ablação do `ext_pucpr_to_ufpr` (só uma das fontes). `ext_pucpr_to_ufpr` e `ext_by_lot` acrescentam PUCPR+ (todo) e o treino do CARPK aos splits acima; avalie-os com `--split pucpr_to_ufpr` / `--split by_lot` (mesmo teste). `ext_all_to_cnrpark` treina com o PKLot inteiro + externos. `carpk_test` (459 imagens do estacionamento TPZ, nunca treinado) mede só detecção (AP com caixas reais); `cnrpark_test` (4.081 fotos, 9 câmeras) mede ocupação — use `eval.py --by camera|weather` para as parciais.
- **Resultados atuais** (limiares oficiais): `ext_pucpr_to_ufpr` F1 0,927 (era 0,655 só com PKLot), `ext_by_lot` F1 0,984 (era 0,977); AP no CARPK de teste 70,4% / 67,3%. No CNRPark-EXT: `ext_by_lot` F1 0,832 (0,884 com a regra de cobertura ≥ 0,2), `ext_all_to_cnrpark` 0,813 — mais PKLot não ajudou; a câmera 1 falha pela regra de IoU (vagas anotadas menores que o carro), não pelo detector. Ablação com 3 execuções por configuração (item 10, `logs/resumo_sementes.py`): PUCPR + PUCPR+ dá F1 0,944 ± 0,005 no UFPR e 0,883 ± 0,004 no CNRPark-EXT (o melhor nos dois); com CARPK também, 0,928 ± 0,004 / 0,848 ± 0,018; só PUCPR + CARPK, 0,826 ± 0,022 / 0,717 ± 0,020; só PKLot, 0,694 ± 0,066 / 0,785 ± 0,022. Execuções extras se chamam `<split>_s1`/`_s2` (`--seed`). Diferenças menores que ~0,02 entre treinos únicos não são conclusivas. Tempo de inferência (`ext_by_lot`, item 9): 33,8 ms por foto com GPU (29,6 quadros/s; a rede é 7,2 ms) e 55,9 ms só na CPU (17,9 quadros/s). Os checkpoints recomendados agora são `yolo_lite_v2_ext_by_lot_best.pt` e `yolo_lite_v2_ext_pucpr_to_ufpr_best.pt`; `live_demo.py` já usa o `ext_by_lot` por padrão; a rede da página ainda usa o `by_lot_aug2`.
- Avalie sempre o `*_best.pt` (escolhido pela loss de validação em dias separados das câmeras de treino). Limiares oficiais fixados a priori: confiança 0,3, NMS 0,45, IoU espacial 0,3 — o `--sweep` é só análise de sensibilidade; não escolha limiar olhando o teste.
- Resultados consolidados em `tcc_yolo/outputs/resultados_v2.md`; logs completos em `tcc_yolo/logs/`; testes de memorização em `tcc_yolo/diagnostico/resultados/`. O código da versão 1 está em `tcc_yolo/_versao_original/`.

## Escrita do artigo

- Estrutura do artigo (máx. 18 páginas): Resumo, 1. Introdução, 2. Fundamentação Teórica (7–8 páginas), 3. Resultados e Discussão, 4. Conclusões, Referências (página nova, ordem alfabética).
- Agenda (slides): Fundamentação 03/10, **Resultados 07/11**, Conclusão e Resumo 21/11, revisão e pré-banca 23–28/11, entrega pré-banca 04/12, banca 07–11/12, entrega final 18/12. Os slides e a instrução da etapa no portal pedem Resultados com 7 a 8 páginas, começando por um modelo conceitual da arquitetura, depois cada parte ligada ao código (classes, funções, configurações, telas) e fechando com testes e métricas; a instrução exige ainda interface amigável de execução, sem comandos via console, figura da arquitetura, subcapítulos que a detalhem e um subcapítulo final de resultados. Conclusão ~1 página e sem citação; Resumo com no mínimo 300 palavras, num parágrafo. Isso conflita com o limite de 18 páginas (o artigo vai a 19 págs. até as Conclusões, ainda com texto-modelo, e 25 com as referências e a declaração de IA) — decisão do grupo/orientador. Nos TCCs nota 10, figuras próprias dos Resultados têm legenda sem fonte entre parênteses.
- **A Introdução está finalizada: não altere.** A Fundamentação tem as seções 2.1–2.4 (os 4 tópicos do orientador; a 2.5 de tecnologias complementares foi removida a pedido do usuário) e deve ser **só teoria**: decisões do grupo, limiares adotados, números e saídas do nosso modelo vão para os Resultados.
- Formatação do modelo: A4, margens 2 cm, Times New Roman 12, espaçamento simples, corpo justificado; legenda **acima** de figuras e tabelas no formato "**Figura N**. Descrição (Fonte, ano)" — só a referência entre parênteses, sem "elaboração própria, com base em" ou "adaptado de". **Legenda colada na figura/tabela: nenhuma linha em branco entre elas e espaço depois da legenda zerado** (feedback da Fundamentação, 28/10/2026; continua a linha em branco antes da legenda). **Sem itálico para destacar palavras estrangeiras** (mesmo feedback; vale também para nomes de arquivos e funções); itálico só em variáveis matemáticas. Figuras não ocupam a largura toda (hoje 11–16,5 cm).
- Regra de ocupação no texto: IoU e razão de cobertura aparecem como teoria; nos Resultados, a avaliação oficial é IoU ≥ 0,3 (`eval.py`) e a cobertura ≥ 0,2 é a do `live_demo.py`.
- **Citações sempre narrativas no corpo do artigo**, com verbos variados: "apresentado por Almeida et al. (2015)", "conforme Fawcett (2006)", "Hsieh, Lin e Hsu (2017)"; nunca só "(Autor, ano)", nem em células de tabela. Fonte entre parênteses só nas legendas, como "(Autor et al., ano; Autor; Autor, ano)". É regra do grupo (pedido de 24/09/2026, a mesma forma que levou 9,5), não de feedback escrito: o modelo aceita as duas formas. Com "et al.", verbo no plural. **Todo parágrafo da Fundamentação precisa de citação**, e toda citação precisa de referência (e vice-versa).
- Paginação: o artigo tem pouca folga. Na seção 3, a Tabela 8 cabe na p. 17 com 1 mm de folga: uma linha a mais antes dela a empurra de página e abre um buraco de 7–8 cm. Por causa da paginação, o parágrafo do PUCPR+ vem antes da Tabela 5 e a 3.5.3 traz o tempo de inferência antes da regra de ocupação. Depois de editar o texto, confira as páginas com o Word.
- PKLot: 12.416 fotos na distribuição usada (`Voxel51/PKLot`, nada foi descartado pelo código), uma a menos que as 12.417 do artigo original; o texto explica isso na Seção 3.1. O nome adotado no artigo é CNRPark-EXT.
- Referências NBR 6023: título da fonte em negrito, com DOI/"Disponível em"/"Acesso em", alinhadas à esquerda e separadas por uma linha. Nunca invente referência — confira na Crossref/arXiv e marque com [VERIFICAR] o que não der para confirmar.
- CARPK, PUCPR+ (treino e teste) e CNRPark-EXT (só teste) já têm resultados (itens 7 e 8 de `outputs/resultados_v2.md`) e podem aparecer nos Resultados; na Fundamentação, só como teoria.
- O `.docx` da Fundamentação foi gerado por scripts que não estão nesta pasta; para mudanças, edite o próprio `.docx` (confira se não há `~$…` aberto no Word e se o arquivo não mudou desde a última leitura). Não há mais marcadores `[FIGURA …]` nem `[VERIFICAR …]` no texto.
