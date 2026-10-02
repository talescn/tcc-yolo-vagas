# Hyperframes Composition Brief: TCC — Detecção de vagas livres e ocupadas com CNNs

## Objective
Demonstrative launch-style video of the TCC proposal (not the v1/v2 fix story). On-screen copy in Brazilian Portuguese.

## Output
- Composition directory: `brag-output-2026-09-23-003609/composition/`
- Rendered video: `brag-output-2026-09-23-003609/brag.mp4`
- Format: landscape — 1920x1080
- Duration: 25.0 seconds

## Source Material
- Project root: `tcc_yolo/`
- Primary files read: `../Artigo_Modelo TCC_Anchieta Introdução (3).docx` (Introdução + referências), `../feedback Definição de Tema.txt`, `../Feedback Introdução.txt`, `README.md`, `USO_CAMERA_NOVA.md`, `eval.py`, `visualize.py`, `live_demo.py`, `data/index.json`
- Product: TCC "Sistema de Detecção e Classificação de Padrões Baseado em Redes Neurais Convolucionais e Análise de Imagens Aéreas: Um Estudo de Caso na Ocupação de Vagas" (title shown WITHOUT final period, per professor feedback)
- Key visuals (real, copied into `composition/assets/img/`):
  - `demo_ufpr04.jpg` — raw PKLot frame (UFPR04, sunny, 1280×720)
  - `assets/demo-data.js` — 28 spot boxes (PKLot annotation) + 16 real detections from `checkpoints/yolo_lite_by_weather_final.pt` (conf 0.3, NMS 0.45) + per-spot best IoU; 28/28 spots correct (12 livres, 16 ocupadas)
  - `tile_sol.jpg`, `tile_nublado.jpg`, `tile_chuva.jpg` — same lot in three weathers with the model's real classification baked in (all 28/28 correct)
- Copy that must appear:
  - "Hoje: um sensor por vaga." / "sensores para 28 vagas" / "caro de instalar e de manter"
  - "E se uma única câmera bastasse?"
  - 01 Detectar / 02 Mapear / 03 Classificar
  - "IoU = interseção ÷ união" / "IoU ≥ 0,3 → ocupada"
  - "Validado no PKLot" / Matriz de confusão · Precisão · Recall · mAP · Tempo de inferência
  - "Uma câmera. Todas as vagas."

## Creative Direction
- Tone preset: polished
- Creative direction: demonstração técnica limpa — do problema à solução, com o sistema funcionando na tela
- Hook: 28 sensors pop onto the 28 spots of a real aerial frame
- Outro: "Uma câmera. Todas as vagas." + official title
- Avoid: generic SaaS language, invented metrics/results, author names/e-mails

## Visual Identity
- Background `#141414`, text `#EDEDE6`, muted `#A9A9A1`
- Livre `#00DD40`, Ocupada `#FF2020`, Detecção `#00E5FF`
- Display: Oswald (bundled) · Data: IBM Plex Mono (bundled)
- One persistent image "stage" (image + SVG overlays in image-pixel coordinates, non-scaling strokes) that re-frames: full-bleed → panel → IoU zoom.

## Storyboard
See `brag-plan.md`. Scenes: 0–3.82 sensores · 3.82–6.00 câmera · 6.00–14.20 pipeline · 14.20–18.02 IoU · 18.02–21.84 validação · 21.84–25.00 assinatura.

## Audio
- Music: `assets/music/happy-beats-business-moves-vol-12-by-ende-dot-app.mp3`, vol 0.32, fade-out 1.2s
- Cue preset: `assets/music/cues/happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.json`; locks at 8.74, 10.93, 18.56, 22.93
- Audio-reactive: subtle, background grid/glow only
- SFX: soft drops/clicks per pipeline step, bong on the IoU rule, one bell on the closing line

## Hyperframes Instructions
Single paused GSAP timeline keyed to root id `main`, `data-*` timing, bundled fonts, `<audio id>` per clip, deterministic (no Math.random/Date). `npx hyperframes check` must pass before render.
