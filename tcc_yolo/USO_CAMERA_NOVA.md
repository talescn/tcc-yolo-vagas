# Usar o sistema em uma câmera nova

O operador configura apenas as vagas; não há anotações nem retreino do novo
estacionamento. Fixe a câmera antes da calibração, pois mover ou alterar muito
o enquadramento exige marcar as vagas novamente.

```powershell
# 0 é a webcam. Também aceita video.mp4, foto.jpg ou uma URL RTSP.
python spot_calibrator.py --source 0 --output vagas_estacionamento.json

python live_demo.py --source 0 --spots vagas_estacionamento.json `
  --checkpoint checkpoints/yolo_lite_v2_by_lot_aug2_best.pt
```

Na tela de calibração, clique nos vértices de uma vaga e pressione `N` para
concluí-la. Use `U` para desfazer o último vértice, `R` para remover a última
vaga e `S` para salvar. O arquivo JSON preserva polígonos, não apenas
retângulos. A demonstração redimensiona esses polígonos se a resolução mudar.

Uma vaga é classificada como ocupada quando a caixa de um veículo cobre ao
menos 20% de sua área. Esse limiar pode ser ajustado em `live_demo.py` na
variável `spatial_iou_thresh`.

Importante: essa calibração resolve a parte espacial. O checkpoint da versão 2
(`yolo_lite_v2_by_lot_aug2_best.pt`) foi corrigido para reconhecer carros e não
a posição das vagas do PKLot (ver `outputs/resultados_v2.md`). Em um
estacionamento totalmente novo, o desempenho cai (F1 0,65 no teste
PUCPR → UFPR), principalmente por falsos positivos em vegetação e carros vistos
de lado. A etapa seguinte é treinar com caixas de carros reais (CARPK + PUCPR+,
`external_data.py`) e, se possível, rotular algumas imagens da câmera nova para
calibrar o limiar de confiança.
