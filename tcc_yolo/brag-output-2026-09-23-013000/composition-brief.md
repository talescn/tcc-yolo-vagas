# Hyperframes Composition Brief: TCC — versão acadêmica narrada

## Objective
Narrated, academic-defense style video presenting the TCC proposal. On-screen copy and narration in Brazilian Portuguese.

## Output
- Composition directory: `brag-output-2026-09-23-013000/composition/`
- Rendered video: `brag-output-2026-09-23-013000/brag.mp4`
- Format: landscape — 1920x1080
- Duration: 57.2 seconds (set by the narration)

## Source Material
- `../Artigo_Modelo TCC_Anchieta Introdução (3).docx` (Introdução + referências), professor feedback files, `README.md`, `eval.py`, `data/index.json`
- Real visuals: PKLot UFPR04 frame; 16 detections + 28 spot classifications from `checkpoints/yolo_lite_by_weather_final.pt` (28/28 correct); three weather tiles (sol/nublado/chuva, each 28/28 correct)
- Official title shown without final period (professor feedback)

## Creative Direction
- Tone preset: polished → academic defense
- Paper background, serif headings (EB Garamond), sans labels (Roboto), navy accent; numbered figures with captions and sources; ABNT-style citations (ALMEIDA et al., 2015; SHOUP, 2006; LECUN; KRIZHEVSKY; GIRSHICK; REN; REDMON; LIU)
- Avoid: futuristic HUD, glitch, grids, glow, author names/e-mails

## Storyboard
See `brag-plan.md` (7 slides, timings aligned to the narration clips).

## Audio
- Narration: Kokoro `pm_alex`, pt-BR, speed 1.0; 10 sentence clips placed on one track `assets/vo/narracao.wav`
- Music: vol-12 at 0.12 (ducked level) with 1.5s fade-in / 2s fade-out
- Audio-reactive: none (deliberate stillness for the academic tone)
- SFX: none

## Hyperframes Instructions
Single paused GSAP timeline keyed to `main`, bundled fonts, `<audio id>` for narration and music, deterministic. `npx hyperframes check` passes.
