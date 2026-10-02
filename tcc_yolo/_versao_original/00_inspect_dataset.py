"""
00_inspect_dataset.py
----------------------
RODE ESTE SCRIPT PRIMEIRO, com o dataset real do PKLot, antes de treinar.

Ele carrega o PKLot do Hugging Face via FiftyOne e imprime a estrutura de um
sample (nomes dos campos de anotação, formato do polígono/bbox, valores
possíveis do rótulo de ocupação, e os metadados de estacionamento/clima).

Por quê isso importa: a estrutura exata de campos do FiftyOne pode variar
por versão da lib e de como o dataset foi publicado. O `data_prep.py` e o
`dataset.py` têm comentários "AJUSTAR AQUI" nos pontos que dependem do que
este script imprimir. Rode isto e ajuste antes de seguir.

Uso:
    pip install -U fiftyone
    python 00_inspect_dataset.py
"""

import fiftyone as fo
from fiftyone.utils.huggingface import load_from_hub


def main():
    try:
        dataset = fo.load_dataset("Voxel51/PKLot")
        print("Dataset 'Voxel51/PKLot' carregado do banco local.")
    except Exception:
        print("Baixando/carregando PKLot do Hugging Face (pode demorar na 1a vez)...")
        dataset = load_from_hub("Voxel51/PKLot", overwrite=True, persistent=True)

    print("\n=== Info geral do dataset ===")
    print(dataset)

    print("\n=== Schema completo (nomes dos campos) ===")
    print(dataset.get_field_schema())

    sample = dataset.first()
    print("\n=== Primeiro sample (repr completo) ===")
    print(sample)

    print("\n=== Metadados do sample (tags, filepath, campos custom) ===")
    print("filepath:", sample.filepath)
    print("tags:", sample.tags)

    # Tenta localizar o campo de detecções/polígonos de vaga automaticamente.
    # AJUSTAR AQUI se o nome do campo não for nenhum destes:
    candidatos = ["parking_spaces", "ground_truth", "detections", "polylines", "segmentations"]
    campo_encontrado = None
    for c in candidatos:
        if sample.has_field(c) and getattr(sample, c) is not None:
            campo_encontrado = c
            break

    if campo_encontrado is None:
        print("\n[ATENCAO] Nenhum campo candidato padrao encontrado.")
        print("Veja o schema acima e identifique manualmente o campo de anotacoes.")
        return

    print(f"\n=== Campo de anotação encontrado: '{campo_encontrado}' ===")
    anot_field = getattr(sample, campo_encontrado)
    print(type(anot_field))

    # detections / polylines geralmente têm uma lista .detections ou .polylines
    lista = None
    for attr in ["detections", "polylines"]:
        if hasattr(anot_field, attr):
            lista = getattr(anot_field, attr)
            print(f"  -> lista encontrada em .{attr}, quantidade: {len(lista)}")
            break

    if lista:
        primeiro = lista[0]
        print("\n  Primeira anotação (repr):")
        print(" ", primeiro)
        print("\n  Campos disponíveis nessa anotação:")
        for f in primeiro._data.keys() if hasattr(primeiro, "_data") else []:
            print("   -", f, "=", getattr(primeiro, f, None))

        # rótulos únicos de ocupação (occupied/empty, ou 0/1, etc.) - AJUSTAR
        labels = set()
        occupancy_statuses = set()
        for det in lista:
            if hasattr(det, "label"):
                labels.add(det.label)
            if hasattr(det, "occupancy_status"):
                occupancy_statuses.add(det.occupancy_status)
        print("\n  Rótulos únicos encontrados no campo .label:", labels)
        print("  Status únicos encontrados em .occupancy_status:", occupancy_statuses)

    # Metadados de estacionamento / clima (podem estar em sample ou em tags)
    print("\n=== Procurando metadados de estacionamento/clima ===")
    for campo in ["parking_lot", "lot", "location", "weather", "condition", "source", "date"]:
        if sample.has_field(campo):
            val = getattr(sample, campo)
            if hasattr(val, "label"):
                val = val.label
            print(f"  campo '{campo}':", val)
    print("  tags do sample (pode conter estacionamento/clima):", sample.tags)
    print("  filepath (muitas vezes o nome do arquivo/pasta indica PUC/UFPR04/UFPR05 e Sunny/Cloudy/Rainy):")
    print(" ", sample.filepath)

    print("\n=== FIM. Use essas informações para ajustar data_prep.py e dataset.py ===")


if __name__ == "__main__":
    main()
