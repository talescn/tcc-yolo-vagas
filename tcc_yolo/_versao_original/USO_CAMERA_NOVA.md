# Usar o sistema em uma câmera nova

O operador configura apenas as vagas; não há anotações nem retreino do novo
estacionamento. Fixe a câmera antes da calibração, pois mover ou alterar muito
o enquadramento exige marcar as vagas novamente.

```powershell
# 0 é a webcam. Também aceita video.mp4, foto.jpg ou uma URL RTSP.
python spot_calibrator.py --source 0 --output vagas_estacionamento.json

python live_demo.py --source 0 --spots vagas_estacionamento.json `
  --checkpoint checkpoints/yolo_lite_by_weather_final.pt
```

Na tela de calibração, clique nos vértices de uma vaga e pressione `N` para
concluí-la. Use `U` para desfazer o último vértice, `R` para remover a última
vaga e `S` para salvar. O arquivo JSON preserva polígonos, não apenas
retângulos. A demonstração redimensiona esses polígonos se a resolução mudar.

Uma vaga é classificada como ocupada quando a caixa de um veículo cobre ao
menos 20% de sua área. Esse limiar pode ser ajustado em `live_demo.py` na
variável `spatial_iou_thresh`.

Importante: essa calibração resolve a parte espacial. Para provar que o modelo
reconhece veículos, e não a posição de vagas do PKLot, a etapa seguinte é
substituir os rótulos-proxy (caixas de vagas ocupadas) por anotações reais de
carros e avaliar em estacionamentos inteiramente ausentes do treino.
