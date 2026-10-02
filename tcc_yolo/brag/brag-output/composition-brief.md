# Hyperframes Composition Brief: YOLO-lite — Ocupação de Vagas (TCC)

## Objective
Create a short launch-style brag video for the TCC project "YOLO-lite para ocupação de vagas (PKLot)". On-screen copy in Brazilian Portuguese.

## Output
- Composition directory: `brag-output/composition/`
- Rendered video: `brag-output/brag.mp4`
- Format: landscape — 1920x1080
- Duration: 24.8 seconds

## Source Material
- Project root: `tcc_yolo/`
- Primary files read: `README.md`, `outputs/tabela_resultados.md`, `USO_CAMERA_NOVA.md`, `diagnostico/resultados/*.json`, `model.py`, `anchors.py`, `visualize.py`, `live_demo.py`, `logs/treino_v2_by_lot.log`
- Product name: YOLO-lite (TCC — Detecção de ocupação de vagas com CNNs)
- Tagline / strongest claim: "Agora ele vê carros. Não vagas."
- Key visuals to show (real model outputs, copied into `composition/assets/img/`):
  - `outputs/exemplos_predicoes/exemplo_01_PUCPR_Rainy.jpg` (v1 output, hook)
  - `diagnostico/resultados/exemplos_yolo_lite_by_weather_final_by_weather/carro_fora_da_vaga_0.jpg` (v1 misses pasted car; green = pasted car, red = detections)
  - `outputs/amostras_augment/amostra_2.jpg` (v2 augmentation sample)
  - `diagnostico/resultados/exemplos_yolo_lite_v2_by_lot_ep10_by_lot/carro_fora_da_vaga_0.jpg` (v2 detects pasted car on unseen lot)
  - `outputs/exemplos_predicoes/exemplo_06_UFPR05_Rainy.jpg` (outro background)
- Copy that must appear verbatim:
  - "90,66%" / "mAP@0.5 · YOLO treinado do zero · PKLot"
  - "Ele estava colando." / "Decorou onde ficam as vagas."
  - "Carro numa vaga livre → 74%" / "Mesmo carro fora da vaga → 0,7%"
  - "Grade 13×13 → 26×26" / "Âncoras por k-means" / "Augmentation anti-decoreba"
  - "0,7% → 75,6%" / "Recall em estacionamento nunca visto: 96,97%"
  - "Agora ele vê carros. Não vagas."
  - "1,4M parâmetros · treinado do zero · PKLot"

## Creative Direction
- Tone preset: cinematic
- Creative direction: laudo pericial / true-crime — o caso do modelo que colava na prova
- Interpretation: dark HUD field, big condensed claims, monospace case-file readouts; hard cuts on the twist and on the fix; firm reading holds. Red owns the first half (guilt / "Ocupada"), green owns the second half (fix / "Livre").
- Angle: v1 scored 90,66% mAP but the team's own diagnostic proved it memorised spot positions (car pasted outside a spot: 0,7% detected vs 74% inside a free spot). v2 fixed it (26×26 grid, k-means anchors, augmentation, loss masking) and the same test jumped to 75,6% on a parking lot it never saw.
- Hook: counter climbs to 90,66% over a real model output.
- Outro / punchline: "Agora ele vê carros. Não vagas." → end card.
- Avoid: generic SaaS language, abstract filler, equalizer visuals, inventing metrics not in the project.

## Visual Identity
- Background: `#141414` (live_demo HUD)
- Text: `#EDEDE6`
- Accent guilt / occupied: `#FF2020`
- Accent fix / free: `#00DD40`
- Detection detail: `#00E5FF` (small labels only)
- Display font: League Gothic (bundled, 400 only)
- Data font: JetBrains Mono (bundled, 400/700)
- Visual references: red/green spot boxes, pasted-car green highlight, YOLO grid 13×13 → 26×26

## Storyboard
See `brag-output/brag-plan.md`.
1. O número bonito — 0.00–3.27 — counter to 90,66% over real output
2. A acusação — 3.27–6.00 — red stamp "Ele estava colando."
3. A prova — 6.00–10.93 — v1 diagnostic image zoom + 2 evidence lines
4. A correção — 10.93–15.29 — grid 13→26 over augmentation sample + 3 fix chips
5. A reabilitação — 15.29–19.66 — v2 diagnostic zoom + 0,7% → 75,6%
6. Punchline / end card — 19.66–24.80

## Audio
- Audio role: cinematic support
- Audio arc: steady bed from 0; impacts on accusation and evidence; soft drops on the fix chips; bell on 75,6% and on the end card; music fades over the last ~1.2s.
- Music: `assets/music/happy-beats-business-moves-vol-12-by-ende-dot-app.mp3`, volume 0.35
- Music cue guidance: bundled preset `assets/music/cues/happy-beats-business-moves-vol-12-by-ende-dot-app.music-cues.json` (109.96 BPM). Strong locks: 8.74s, 13.11s, 17.47s. Chip beat-grid: 12.02 / 13.11 / 14.20.
- Audio-reactive treatment: subtle; bass/RMS modulates background grid glow and vignette only.
- SFX selection guidance: impactSoft for reveals, glitch_002 + impactSoft_heavy for the stamp, click for highlight, drop_00x per chip, impactBell_heavy for success/end card. Volumes 0.55–0.8.
- Audio files: copied into `composition/assets/`.

## Hyperframes Instructions
Follow hyperframes-core / animation / creative / cli conventions (single paused GSAP timeline keyed to the root id, `data-*` timing, `class="clip"`, bundled fonts, `<audio id>` elements, no Math.random / Date). Run `npx hyperframes check` before render.
