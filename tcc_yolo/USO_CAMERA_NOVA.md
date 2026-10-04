# Usar o sistema em uma câmera nova

O operador configura apenas as vagas; não há anotações nem retreino do novo
estacionamento. Fixe a câmera antes da calibração, pois mover ou alterar muito
o enquadramento exige marcar as vagas novamente.

```powershell
# 0 é a webcam. Também aceita video.mp4, foto.jpg ou uma URL RTSP.
python spot_calibrator.py --source 0 --output vagas_estacionamento.json

python live_demo.py --source 0 --spots vagas_estacionamento.json `
  --checkpoint checkpoints/yolo_lite_v2_ext_by_lot_best.pt
```

Na tela de calibração, clique nos vértices de uma vaga e pressione `N` para
concluí-la. Use `U` para desfazer o último vértice, `R` para remover a última
vaga e `S` para salvar. O arquivo JSON preserva polígonos, não apenas
retângulos. A demonstração redimensiona esses polígonos se a resolução mudar.

Uma vaga é classificada como ocupada quando a caixa de um veículo cobre ao
menos 20% de sua área. Esse limiar pode ser ajustado em `live_demo.py` na
variável `spatial_iou_thresh`.

Importante: essa calibração resolve a parte espacial. O checkpoint
recomendado (`yolo_lite_v2_ext_by_lot_best.pt`) foi treinado no PKLot e em
imagens com todos os carros anotados (CARPK e PUCPR+), reconhece carros e não a
posição das vagas (ver `outputs/resultados_v2.md`). No teste num
estacionamento totalmente novo (PUCPR → UFPR), o treino com essas imagens levou
o F1 de 0,65 para 0,93 e quase zerou os falsos positivos em vegetação. Se for
possível, rotule algumas imagens da câmera nova para conferir o limiar de
confiança.
