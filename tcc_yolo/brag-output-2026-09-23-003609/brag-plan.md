# Brag Plan: TCC — Detecção de vagas livres e ocupadas com CNNs

## What is this app?
A proposta do TCC (Ciência da Computação, Unianchieta): uma arquitetura de software generalista de Visão Computacional com Redes Neurais Convolucionais **treinadas do zero**, que detecta veículos em imagens aéreas e, cruzando cada detecção com os polígonos das vagas por IoU, classifica cada vaga como **livre** ou **ocupada**. Estudo de caso e validação no dataset PKLot (sol, nublado, chuva).

## The angle
Vídeo demonstrativo da proposta, não um relato de correções. O fio condutor vem da própria Introdução: o controle de vagas "historicamente dependeu de sensores físicos individuais por vaga" (caro de implantar e manter), enquanto uma única câmera pode monitorar dezenas de vagas. O vídeo mostra isso literalmente: 28 sensores somem e uma câmera assume. Depois o sistema funciona na tela, com as detecções reais do modelo do grupo sobre uma imagem real do PKLot.

## Hook (first 2-3 seconds)
Imagem aérea real (PKLot, UFPR04). Sobre cada uma das 28 vagas aparece um sensor, um por um. Manchete: "Hoje: um sensor por vaga." Contador: "28 sensores para 28 vagas".

## Key moments (the middle)
- **A virada:** os 28 sensores se apagam, um visor de câmera enquadra o estacionamento: "E se uma única câmera bastasse?"
- **O sistema funcionando (centro do vídeo):** a imagem vira o painel do sistema e três etapas acendem em sequência:
  1. **Detectar**: a CNN treinada do zero desenha as caixas dos carros (16 detecções reais do checkpoint `yolo_lite_by_weather_final.pt`)
  2. **Mapear**: aparecem os polígonos das 28 vagas (anotação PKLot)
  3. **Classificar**: cada vaga pinta de verde (livre) ou vermelho (ocupada); HUD "12 livres · 16 ocupadas" (resultado real, 28/28 corretas)
- **Como decide:** zoom em duas vagas vizinhas. A vaga com o carro tem IoU 1,00 → ocupada; a vizinha só "encosta" na caixa do carro (interseção destacada), IoU 0,14 → livre. Regra: IoU ≥ 0,3 (limiar do `eval.py`).
- **Validação:** o mesmo estacionamento em três climas (sol, nublado, chuva), com a classificação real do modelo em cada um, e as métricas propostas: matriz de confusão, precisão, recall, mAP, tempo de inferência.

## Outro / punchline
"Uma câmera. Todas as vagas." + título oficial do TCC (sem ponto final, conforme o feedback) + "TCC · Ciência da Computação · Unianchieta".

## User flow worth showing
Imagem da câmera → CNN detecta carros → polígonos das vagas → IoU → vaga livre/ocupada + contagem. É o fluxo do `eval.py`/`live_demo.py`, recriado quadro a quadro com dados reais.

## Tone
- Preset: `polished`
- Creative direction: "demonstração técnica limpa — do problema à solução, com o sistema funcionando na tela"
- Interpretation: poucas palavras por cena e holds longos, transições suaves (a mesma imagem atravessa o vídeo e só muda de enquadramento), sem piada; a seriedade de uma apresentação de banca com acabamento de produto.

## Format: landscape — 1920x1080
## Duration: 25.0s

## Visual identity (from the project)
- Background: `#141414` (HUD do `live_demo.py`)
- Livre: `#00DD40` · Ocupada: `#FF2020` (bordas de vaga em `visualize.py`)
- Detecção de carro: `#00E5FF` (caixa de carro em `visualize.py`)
- Text: `#EDEDE6`, secundário `#A9A9A1`
- Display font: Oswald (títulos, caixa mista)
- Data font: IBM Plex Mono (legendas, contagens, fórmula)
- Strongest visual element: a imagem aérea real sendo pintada de verde/vermelho vaga por vaga

## Share copy (draft)
Nosso TCC: uma CNN treinada do zero que olha um estacionamento pela câmera e diz, vaga por vaga, o que está livre e o que está ocupado. Uma câmera no lugar de um sensor por vaga.

## Audio direction
- Role: warm bed, sparse professional accents
- Music: `happy-beats-business-moves-vol-12-by-ende-dot-app.mp3` (steady and clean)
- Music treatment: volume ~0,32 desde o início, fade-out no último ~1,2s
- Music cue guidance: preset lido (109,96 BPM). Strong cues: 8,74s (etapa 02 Mapear), 10,93s (etapa 03 Classificar), 18,56s (primeiro clima), 22,93s (título oficial). Beat-grid para os três climas: 18,56 / 19,10 / 19,66 (rótulos de uma palavra, legíveis a cada beat).
- Audio-reactive treatment: sutil; graves/RMS fazem a grade de fundo e o brilho respirarem nas áreas escuras. Nada de visualizador.
- SFX posture: esparso e suave (drops e cliques de baixo risco de agudos; um sino só no final)
- Audio-coupled moments: sensores aparecendo, câmera "ligando", cada etapa do pipeline, regra do IoU, primeiro clima, frase final
- Restraint rule: nada de impacto pesado; nenhum som repetido em cascata

## Storyboard

### Scene 1 — Um sensor por vaga — 0.00–3.82s
Imagem UFPR04 em tela cheia, escurecida. Manchete no topo: "Hoje: um sensor por vaga." 28 sensores surgem nas vagas (cascata ~1s). Canto inferior direito: "28" grande + "sensores para 28 vagas" + "caro de instalar e de manter".
Sequential/interaction: sensores um a um; contagem entra depois que todos aparecem; hold ≥1,8s.
Audio intent: constatação calma. Audio-coupled idea: um drop suave no início da cascata.
Transition mood: soft → Scene 2

### Scene 2 — Uma câmera — 3.82–6.00s
Sensores se apagam em cascata reversa; visor de câmera (cantos, "REC", "CAM 01") enquadra a cena. Manchete: "E se uma única câmera bastasse?"
Audio-coupled idea: clique de câmera.
Transition mood: soft → Scene 3

### Scene 3 — O sistema funcionando — 6.00–14.20s
A imagem encolhe para um painel à direita (continuidade). Coluna à esquerda com 3 etapas (01 Detectar / 02 Mapear / 03 Classificar), cada uma com uma frase curta. Etapa 01 (6,56s): caixas ciano dos carros aparecem. Etapa 02 (8,74s, strong cue): polígonos tracejados das 28 vagas. Etapa 03 (10,93s, strong cue): vagas pintam verde/vermelho; HUD "12 livres · 16 ocupadas · 28 vagas". Legenda: "UFPR04 · PKLot · detecções reais do modelo".
Audio-coupled idea: um som suave por etapa.
Transition mood: clean → Scene 4

### Scene 4 — Como decide: IoU — 14.20–18.02s
Zoom da imagem em duas vagas vizinhas. Esquerda: "Como decide", "IoU = interseção ÷ união", "IoU ≥ 0,3 → ocupada". Etiquetas nas vagas: "OCUPADA · IoU 1,00" e "LIVRE · IoU 0,14" com a interseção destacada.
Audio-coupled idea: um toque quente quando a regra aparece.
Transition mood: soft → Scene 5

### Scene 5 — Validação no PKLot — 18.02–21.84s
"Validado no PKLot" + "Mesmo estacionamento, três climas." Três quadros entram no beat (Sol / Nublado / Chuva) com as contagens reais. Linha de métricas propostas: Matriz de confusão · Precisão · Recall · mAP · Tempo de inferência.
Audio-coupled idea: drop no primeiro quadro.
Transition mood: soft → Scene 6

### Scene 6 — Uma câmera. Todas as vagas. — 21.84–25.00s
Fundo: estacionamento classificado, bem escuro. "TCC · Ciência da Computação · Unianchieta" / **"Uma câmera. Todas as vagas."** / título oficial completo, sem ponto final.
Audio-coupled idea: sino suave na frase final; música faz fade.

**Music mood for this video:** polished
**Audio summary:** trilha limpa e constante; acentos suaves marcam cada etapa do sistema e um único sino fecha a assinatura.

## Privacy note
Nomes, RAs e e-mails dos autores e do orientador que estão no documento **não** entram no vídeo. Imagens: dataset público PKLot.
