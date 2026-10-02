# Brag Plan: TCC — versão acadêmica narrada

## What is this app?
A proposta do TCC (Ciência da Computação, Unianchieta): arquitetura de Visão Computacional com CNN treinada do zero que detecta veículos em imagens aéreas e, por IoU com os polígonos das vagas, classifica cada vaga como livre ou ocupada; validação no PKLot.

## The angle
Apresentação de banca em vídeo. Sóbria, com narração em português, estrutura de artigo (Introdução → Estado da arte → Proposta → Funcionamento → Validação → Encerramento), figuras numeradas com legenda e fonte, citações no padrão ABNT vindas da Introdução. Sem visual "futurista": fundo claro de papel, serifa, cores contidas.

## Hook
Slide de título com o título oficial (sem ponto final, conforme o feedback) enquanto o narrador diz o objetivo em uma frase.

## Key moments
- Figura 1: 28 sensores aparecendo nas 28 vagas (abordagem tradicional), citações ALMEIDA et al. (2015) e SHOUP (2006).
- Linha do tempo: filtros manuais → LeNet-5 (1998) → AlexNet (2012) → R-CNN (2014) → Faster R-CNN (2015) → YOLO/SSD (2016).
- Diagrama da proposta: Imagem aérea → CNN (treinada do zero) → Mapeamento espacial (IoU) → Livre/Ocupada.
- Figura 2: detecções reais do modelo + classificação por IoU, sincronizadas com a fala; diagrama IoU = área(A ∩ B) / área(A ∪ B).
- Figura 3: sol / nublado / chuva com a classificação real, e as métricas de validação.

## Outro
"Uma câmera, no lugar de dezenas de sensores." + título + curso/instituição.

## User flow worth showing
Imagem → detecção (CNN) → polígonos das vagas → IoU → livre/ocupada (dados reais do checkpoint `yolo_lite_by_weather_final.pt`, UFPR04, 28/28 vagas corretas).

## Tone
- Preset: `polished` (adaptado a apresentação acadêmica)
- Creative direction: "apresentação de banca de TCC, narrada — sóbria, clara, com cara de artigo científico"
- Interpretation: transições suaves de slide, texto só de apoio à fala, nada de glitch/grade/brilho; o movimento serve para sincronizar figura e narração.

## Format: landscape — 1920x1080
## Duration: 57.2s (a narração define o ritmo; o usuário escolheu ~50s)

## Visual identity
- Papel `#F5F3EE`, tinta `#1C2331`, secundário `#5B6270`, filete `#CFC9BC`, acento azul-marinho `#1F3A5F`
- Ocupada `#C62828` (texto) / `#E53935` (sobre foto) · Livre `#2E7D32` / `#43A047` · Detecção `#1565C0`
- Serifa: EB Garamond (títulos e frases) · Sans: Roboto (rótulos, legendas, citações)

## Share copy (draft)
Nosso TCC em 1 minuto: uma CNN treinada do zero que, com uma única câmera, identifica vagas livres e ocupadas em estacionamentos.

## Voiceover script (Kokoro `pm_alex`, pt-BR, velocidade 1.0)
| Cena | Início | Texto |
|---|---|---|
| Título | 0,6s | Este trabalho propõe um sistema de visão computacional que identifica vagas livres e ocupadas em estacionamentos. |
| Introdução | 8,9s | Hoje, o controle de vagas depende de um sensor físico instalado em cada vaga. |
|  | 14,3s | Uma solução cara de implantar, de manter, e difícil de escalar. |
| Estado da arte | 18,8s | Com redes neurais convolucionais, uma única câmera pode monitorar dezenas de vagas ao mesmo tempo. |
| Proposta | 25,8s | Nossa proposta usa uma rede convolucional treinada do zero, sem modelos pré-treinados. |
| Funcionamento | 31,8s | Primeiro, a rede detecta os veículos na imagem. |
|  | 35,05s | Depois, cada detecção é comparada à área da vaga, pela interseção sobre união. |
|  | 40,0s | Acima do limiar, a vaga está ocupada. Abaixo, está livre. |
| Validação | 44,6s | A validação será feita no conjunto de dados PKLot, sob sol, nuvens e chuva, medindo precisão, recall e tempo de inferência. |
| Encerramento | 53,4s | Uma câmera, no lugar de dezenas de sensores. |

(No arquivo de TTS, "PKLot" foi escrito como "pê cá lót" para a pronúncia.)

## Audio direction
- Role: narração em primeiro plano + trilha discreta
- Music: vol-12 (steady and clean) a 0,12 do início ao fim (já em nível de ducking), fade-in 1,5s e fade-out 2s
- Music cue guidance: não usada; o ritmo é ditado pela fala
- Audio-reactive treatment: nenhum, por escolha (tom acadêmico pede quietude)
- SFX: nenhum (a voz é a camada principal)

## Storyboard
1. Título — 0–8,5s
2. Introdução / o problema — 8,5–18,4s
3. Estado da arte / linha do tempo — 18,4–25,4s
4. Proposta / diagrama — 25,4–31,4s
5. Funcionamento / Figura 2 + IoU — 31,4–44,2s
6. Validação / Figura 3 + métricas — 44,2–53,0s
7. Encerramento — 53,0–57,2s

## Privacy note
Nomes, RAs e e-mails dos autores e do orientador não entram no vídeo.
