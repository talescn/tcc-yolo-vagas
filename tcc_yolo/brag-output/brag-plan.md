# Brag Plan: YOLO-lite — Ocupação de Vagas (TCC)

## What is this app?
Um detector de carros estilo YOLOv2 (1,4M parâmetros, **treinado do zero**, sem pesos pré-treinados) que olha imagens aéreas do PKLot e, cruzando cada caixa com os polígonos das vagas via IoU, diz se a vaga está **Ocupada** ou **Livre**.

## The angle
O próprio projeto tem um plot twist melhor que qualquer piada: a versão 1 tirou **90,66% de mAP** — e o diagnóstico do grupo provou que ela estava **colando**. Ela não via carros; decorou *onde ficam as vagas* (carro colado fora da vaga: 0,7% detectado; o mesmo carro numa vaga livre: 74%). A versão 2 corrigiu a decoreba e o mesmo teste foi de 0,7% → 75,6%, num estacionamento que o modelo nunca viu.
É um vídeo de "caso de perícia": o número bonito, a acusação, a prova, a correção, a reabilitação. Honestidade científica como flex.

## Hook (first 2-3 seconds)
Foto real de saída do modelo (PUCPR, chuva, caixas vermelhas/verdes) escurecida atrás. Um contador gigante sobe até **90,66%** com a linha "Nosso detector de vagas tirou". O espectador pensa "ok, bom resultado" — e o corte seco seguinte diz que era mentira.

## Key moments (the middle)
- **A acusação:** carimbo vermelho "Ele estava colando." com o subtítulo "Decorou onde ficam as vagas."
- **A prova:** imagem real do diagnóstico (`carro_fora_da_vaga_0.jpg`, v1): zoom na caixa verde do carro colado fora da vaga — nenhuma detecção nela. Duas linhas de laudo: "Carro numa vaga livre → 74%" / "Mesmo carro fora da vaga → 0,7%".
- **A correção (v2):** a grade YOLO desenhada sobre o estacionamento se subdivide de 13×13 para 26×26 enquanto entram 3 fichas reais do README: "Grade 13×13 → 26×26", "Âncoras por k-means", "Augmentation anti-decoreba".
- **A reabilitação:** imagem real do diagnóstico v2 (UFPR05, nunca visto no treino): o carro colado agora ganha caixa de detecção. O número troca **0,7% → 75,6%**; linha de apoio "Recall em estacionamento nunca visto: 96,97%".

## Outro / punchline
"Agora ele vê carros. Não vagas." → cartão final: "YOLO-lite · 1,4M parâmetros · treinado do zero" + "TCC · Detecção de ocupação de vagas com CNNs".

## User flow worth showing
Não é um app web — é um pipeline de visão computacional. O "fluxo de uso" é: imagem aérea entra → modelo desenha caixas de carro → IoU contra os polígonos pinta vagas de vermelho (ocupada) / verde (livre). Esse resultado real (saídas `exemplos_predicoes/` e `diagnostico/resultados/`) é o material central de todas as cenas.

## Tone
- Preset: `cinematic`
- Creative direction: "laudo pericial / true-crime — o caso do modelo que colava na prova"
- Interpretation: fundo escuro de HUD, tipografia condensada grande para as afirmações, monoespaçada para os números do laudo; cortes secos nas viradas (acusação, correção), holds firmes para leitura; o vermelho domina a primeira metade (culpa) e o verde assume a segunda (correção) — a mesma semântica Ocupada/Livre do projeto.

## Format: landscape — 1920x1080
## Duration: 24.8s

## Visual identity (from the project)
- Background: `#141414` (HUD do `live_demo.py`, rgb 20,20,20)
- Accent (culpa / ocupada): `#FF2020` (borda de vaga ocupada em `visualize.py`)
- Accent (correção / livre): `#00DD40` (borda de vaga livre em `visualize.py`)
- Detecção de carro: `#00E5FF` (caixa de carro em `visualize.py`) — só em detalhes pequenos
- Text: off-white quente `#EDEDE6`
- Display font: League Gothic (condensada — manchete de jornal/laudo)
- Body/data font: JetBrains Mono (readouts do laudo, lembra o HUD do OpenCV)
- Strongest visual element: as imagens reais com caixas vermelhas/verdes sobre o estacionamento + a grade YOLO 13×13 → 26×26

## Share copy (draft)
Nosso YOLO treinado do zero tirou 90,66% de mAP. Aí descobrimos que ele estava colando: decorou onde ficam as vagas. Consertamos. Agora ele vê carros.

## Audio direction
- Role: cinematic support
- Music: `happy-beats-business-moves-vol-12-by-ende-dot-app.mp3` (steady and clean, ~110 BPM)
- Music treatment: entra em ~0,35 de volume desde o início, fade-out nos últimos ~1,2s; sem ducking (sem voz)
- Music cue guidance: preset lido (`cues/happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.md`), tempo 109,96 BPM. Strong cues para momentos grandes: **8,74s** (linha "fora da vaga → 0,7%"), **13,11s** (ficha central da v2), **17,47s** (troca 0,7% → 75,6%). Grade de beats para sequências: fichas da v2 em 12,02 / 13,11 / 14,20 (um beat sim, um não ≈1,1s — legível).
- Audio-reactive treatment: sutil; RMS/graves fazem o brilho da grade YOLO de fundo e a vinheta "respirarem". Nada de barras de equalizador.
- SFX posture: moderado e contido; motion-matched
- Audio-coupled moments: contador do hook, carimbo da acusação, clique de "destacar" na prova, fichas da v2 caindo, troca do número, cartão final
- Restraint rule: nenhum SFX por cima de texto sendo lido sem motivo; nada de sons agudos repetidos

## Storyboard

### Scene 1 — O número bonito — 0.00–3.27s (3.27s)
Fundo: `exemplo_01_PUCPR_Rainy.jpg` (saída real da v1) escurecida, leve push-in. Texto: "Nosso detector de vagas tirou" (mono, pequeno) e **90,66%** (League Gothic, gigante) contando de 0 → 90,66. Legenda mono: "mAP@0.5 · YOLO treinado do zero · PKLot".
Sequential/interaction: contador sobe em ~1,1s e segura ≥1,5s.
Audio intent: confiança, "parece bom demais".
Audio-coupled idea: impacto suave quando o número assenta.
Music: entra limpa.
Transition mood: hard → Scene 2

### Scene 2 — A acusação — 3.27–6.00s (2.73s)
Corte seco para o fundo escuro. Um glitch rápido no número; carimbo vermelho **"Ele estava colando."** (League Gothic). Abaixo, mono: "Decorou onde ficam as vagas."
Sequential/interaction: carimbo bate (escala 1.3 → 1, leve rotação), subtítulo entra 0,4s depois; hold ≥1,6s.
Audio intent: queda, "ops".
Audio-coupled idea: glitch curto + impacto pesado no carimbo.
Transition mood: hard → Scene 3

### Scene 3 — A prova — 6.00–10.93s (4.93s)
Split: à esquerda a imagem real `diagnostico/.../yolo_lite_by_weather_final.../carro_fora_da_vaga_0.jpg` (v1). Câmera faz zoom na caixa verde (o carro colado fora da vaga) com rótulo "NÃO DETECTADO". À direita, título "O teste" e duas linhas de laudo:
1. "Carro numa vaga livre → 74%"
2. "Mesmo carro fora da vaga → 0,7%" (em vermelho)
Sequential/interaction: linha 1 em ~7,4s, linha 2 em 8,74s (strong cue); ambas seguram até o fim da cena.
Audio intent: evidência, tensão.
Audio-coupled idea: clique de "destaque" quando a caixa verde acende; impacto na linha 0,7%.
Transition mood: hard → Scene 4

### Scene 4 — A correção (v2) — 10.93–15.29s (4.36s)
Fundo: amostra de augmentation real (`outputs/amostras_augment/amostra_2.jpg`) com a grade YOLO 13×13 desenhada por cima. Título "Versão 2: sem decoreba" (verde). Três fichas entram uma a uma:
1. "Grade 13×13 → 26×26" (a grade de fundo se subdivide nesse momento)
2. "Âncoras por k-means"
3. "Augmentation anti-decoreba"
Sequential/interaction: fichas em 12,02 / 13,11 / 14,20 (beat-grid, a cada ~1,1s), conjunto completo segura até o corte.
Audio intent: conserto metódico.
Audio-coupled idea: "drop" suave em cada ficha.
Transition mood: clean → Scene 5

### Scene 5 — A reabilitação — 15.29–19.66s (4.37s)
Split espelhado: imagem real `diagnostico/.../yolo_lite_v2_by_lot_ep10.../carro_fora_da_vaga_0.jpg` (UFPR05). Zoom no carro colado, agora dentro de uma caixa de detecção, rótulo "DETECTADO". À direita, rótulo mono "carro fora da vaga" e o número grande trocando **0,7% → 75,6%** (verde). Linha de apoio: "Recall em estacionamento nunca visto: 96,97%". Rodapé mono pequeno: "diagnóstico v2 · época 10 · UFPR05, fora do treino".
Sequential/interaction: número troca em 17,47s (strong cue), linha de apoio 0,6s depois; hold ≥1,5s.
Audio intent: virada positiva.
Audio-coupled idea: sino de sucesso quando 75,6% assenta.
Transition mood: soft → Scene 6

### Scene 6 — Punchline e assinatura — 19.66–24.80s (5.14s)
**"Agora ele vê carros. Não vagas."** (League Gothic, "carros" em verde, "vagas" riscado em vermelho) — hold ~2s. Em 21,84s entra o cartão final: "YOLO-lite" + mono "1,4M parâmetros · treinado do zero · PKLot" + "TCC · Detecção de ocupação de vagas com CNNs". Fundo: `exemplo_06_UFPR05_Rainy.jpg` muito escurecido.
Sequential/interaction: punchline → cartão; música faz fade nos últimos ~1,2s.
Audio intent: fechamento confiante.
Audio-coupled idea: sino grave no cartão final.

**Music mood for this video:** cinematic
**Audio summary:** trilha limpa e constante do início ao fim; impactos marcam a acusação e a prova, gotas suaves marcam a correção, e um sino fecha a reabilitação e o cartão final antes do fade.

## Privacy note
Nenhum nome de pessoa, e-mail, caminho local ou segredo entra no vídeo. As imagens são do dataset público PKLot (estacionamentos PUCPR/UFPR) já processadas pelo modelo.
