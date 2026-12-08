# -*- coding: utf-8 -*-
"""Monta a apresentacao do TCC sobre o template TCC_SLIDES.pptx (Grupo Anchieta).

Uso: python montar_slides.py TCC_SLIDES.pptx saida.pptx pasta_figuras pagina_tcc/public/img artigo.docx

O slide do template tem 1920 pt de largura (26,67 pol.): 36 pt aqui equivalem a 18 pt num slide comum.
Versao de 01/12/2026: fontes maiores para o projetor (corpo 30-36 pt, legendas 24-28 pt), Arial no lugar
da Helvetica Neue do template (que nao existe no Windows) e as mudancas feitas pelo grupo no PowerPoint
(figura da arquitetura ampliada, PKLot com as tres cameras, "F1" no destaque, conclusao em duas colunas).
"""
import copy
import re
import shutil
import sys
import tempfile
import zipfile
from pathlib import Path

from lxml import etree
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION, XL_LABEL_POSITION
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt, Emu

TPL = Path(sys.argv[1])
OUT = Path(sys.argv[2])
FIG = Path(sys.argv[3])          # pasta com as figuras extraidas do artigo + monitor.png
IMG = Path(sys.argv[4])          # pagina_tcc/public/img
DOCX = Path(sys.argv[5])         # artigo (para as referencias)

FONTE = "Arial"                  # existe em qualquer Windows; a do template (Helvetica Neue) nao

AZUL = RGBColor(0x00, 0x43, 0x91)
AMARELO = RGBColor(0xFF, 0xD6, 0x02)
AMARELO_CLARO = RGBColor(0xFF, 0xF3, 0xB8)
PRETO = RGBColor(0x1A, 0x1A, 0x1A)
CINZA = RGBColor(0x4A, 0x4A, 0x4A)   # mais escuro que antes: o projetor lava os cinzas claros
TINTA = RGBColor(0xEC, 0xF2, 0xFA)   # azul bem claro para cartoes
LINHA = RGBColor(0xC9, 0xD6, 0xE8)
VERMELHO = RGBColor(0xD3, 0x2F, 0x2F)
VERDE = RGBColor(0x1F, 0x8A, 0x3E)
BRANCO = RGBColor(0xFF, 0xFF, 0xFF)

L = 1.85            # margem esquerda (igual ao titulo do template)
R = 24.82           # limite direito
CW = R - L          # largura util
TOPO = 3.45         # inicio do conteudo
BASE = 13.35        # fim do conteudo (logo e faixa abaixo)

# tamanhos (pt no slide de 1920 pt)
T_TITULO = 66
T_ROTULO = 26
T_CORPO = 34
T_LEGENDA = 26

prs = Presentation(str(TPL))
layout_titulo = prs.slides[1].slide_layout          # "Title & Bullets"
transicao = prs.slides[1]._element.find(qn("p:transition"))


# ---------------------------------------------------------------- utilitarios
def I(v):
    return Inches(v)


def texto(slide, x, y, w, h, paragrafos, tam=T_CORPO, cor=PRETO, negrito=False,
          alinh=PP_ALIGN.LEFT, ancora=MSO_ANCHOR.TOP, espaco_depois=0, entrelinhas=None,
          margem=0.0, nome=None):
    """paragrafos: lista; cada item e str ou lista de runs (texto, {opcoes})."""
    tb = slide.shapes.add_textbox(I(x), I(y), I(w), I(h))
    if nome:
        tb.name = nome
    tf = tb.text_frame
    tf.word_wrap = True
    tf.auto_size = None
    for lado in ("margin_left", "margin_right", "margin_top", "margin_bottom"):
        setattr(tf, lado, I(margem))
    tf.vertical_anchor = ancora
    if isinstance(paragrafos, str):
        paragrafos = [paragrafos]
    for k, par in enumerate(paragrafos):
        p = tf.paragraphs[0] if k == 0 else tf.add_paragraph()
        p.alignment = alinh
        if espaco_depois:
            p.space_after = Pt(espaco_depois)
        if entrelinhas:
            p.line_spacing = entrelinhas
        runs = [(par, {})] if isinstance(par, str) else par
        for t, op in runs:
            r = p.add_run()
            r.text = t
            f = r.font
            f.size = Pt(op.get("tam", tam))
            f.bold = op.get("negrito", negrito)
            f.italic = op.get("italico", False)
            f.color.rgb = op.get("cor", cor)
            if op.get("link"):
                r.hyperlink.address = op["link"]
                f.color.rgb = op.get("cor", AZUL)
            if op.get("spc"):
                r._r.get_or_add_rPr().set("spc", str(op["spc"]))
    return tb


def caixa(slide, x, y, w, h, cor=TINTA, forma=MSO_SHAPE.ROUNDED_RECTANGLE, linha=None, raio=0.06,
          nome=None):
    s = slide.shapes.add_shape(forma, I(x), I(y), I(w), I(h))
    if nome:
        s.name = nome
    s.fill.solid()
    s.fill.fore_color.rgb = cor
    if linha is None:
        s.line.fill.background()
    else:
        s.line.color.rgb = linha
        s.line.width = Pt(1.5)
    s.shadow.inherit = False
    if forma == MSO_SHAPE.ROUNDED_RECTANGLE:
        s.adjustments[0] = raio
    if s.has_text_frame:
        s.text_frame.text = ""
    return s


def circulo_num(slide, x, y, d, num, cor=AZUL, cor_txt=BRANCO, tam=30):
    c = caixa(slide, x, y, d, d, cor=cor, forma=MSO_SHAPE.OVAL)
    tf = c.text_frame
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = str(num)
    r.font.size = Pt(tam)
    r.font.bold = True
    r.font.color.rgb = cor_txt
    return c


def imagem(slide, caminho, x, y, w=None, h=None, borda=False, nome=None):
    pic = slide.shapes.add_picture(str(caminho), I(x), I(y),
                                   I(w) if w else None, I(h) if h else None)
    if nome:
        pic.name = nome
    if borda:
        pic.line.color.rgb = LINHA
        pic.line.width = Pt(1.5)
    return pic


def legenda(slide, x, y, w, t, h=0.5, alinh=PP_ALIGN.LEFT, tam=T_LEGENDA):
    return texto(slide, x, y, w, h, t, tam=tam, cor=CINZA, alinh=alinh)


def novo_slide(rotulo, titulo, notas):
    s = prs.slides.add_slide(layout_titulo)
    # tira o espaco reservado de texto do layout: o conteudo e montado a mao
    for ph in list(s.placeholders):
        if ph.placeholder_format.idx == 1:
            ph._element.getparent().remove(ph._element)
    t = s.shapes.title
    t.left, t.top, t.width, t.height = I(L), I(1.2), I(CW), I(1.7)
    tf = t.text_frame
    tf.text = titulo
    tf.vertical_anchor = MSO_ANCHOR.TOP
    for p in tf.paragraphs:
        for r in p.runs:
            r.font.size = Pt(T_TITULO)
            r.font.bold = True
    if rotulo:
        texto(s, L, 0.6, CW, 0.6, [[(rotulo.upper(), {"spc": 300})]], tam=T_ROTULO, cor=AZUL,
              negrito=True, nome="Rotulo da secao")
    if transicao is not None:
        s._element.append(copy.deepcopy(transicao))
    s.notes_slide.notes_text_frame.text = notas
    return s


def tabela(slide, x, y, larguras, linhas, alturas, tam=30, tam_cab=30, destaques=None,
           alinh_col=None):
    """linhas[0] e o cabecalho. destaques: {(lin, col): RGBColor} para o texto.
    Uma celula pode ser lista de (texto, {opcoes}) para misturar tamanhos (vira um paragrafo por item)."""
    nl, nc = len(linhas), len(linhas[0])
    shp = slide.shapes.add_table(nl, nc, I(x), I(y), I(sum(larguras)), I(sum(alturas)))
    tb = shp.table
    tb.first_row = True
    tb.horz_banding = False
    for j, w in enumerate(larguras):
        tb.columns[j].width = I(w)
    for i, hh in enumerate(alturas):
        tb.rows[i].height = I(hh)
    for i, lin in enumerate(linhas):
        for j, val in enumerate(lin):
            c = tb.cell(i, j)
            c.fill.solid()
            c.fill.fore_color.rgb = AZUL if i == 0 else (TINTA if i % 2 == 0 else BRANCO)
            c.margin_left = c.margin_right = I(0.18)
            c.margin_top = c.margin_bottom = I(0.05)
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            tf = c.text_frame
            tf.word_wrap = True
            tf.text = ""
            partes = [(val, {})] if isinstance(val, str) else val
            for k, (t, op) in enumerate(partes):
                p = tf.paragraphs[0] if k == 0 else tf.add_paragraph()
                if alinh_col and j < len(alinh_col):
                    p.alignment = alinh_col[j]
                r = p.add_run()
                r.text = t
                r.font.size = Pt(op.get("tam", tam_cab if i == 0 else tam))
                r.font.bold = (i == 0) or (destaques is not None and (i, j) in destaques)
                r.font.color.rgb = op.get("cor", BRANCO if i == 0 else PRETO)
                if destaques and (i, j) in destaques:
                    r.font.color.rgb = destaques[(i, j)]
    return shp


def estilo_grafico(ch, tam=28):
    ch.font.size = Pt(tam)
    ch.font.color.rgb = PRETO
    va = ch.value_axis
    va.has_major_gridlines = True
    va.major_gridlines.format.line.color.rgb = RGBColor(0xDD, 0xDD, 0xDD)
    va.format.line.fill.background()
    va.tick_labels.font.size = Pt(tam - 2)
    va.tick_labels.font.color.rgb = CINZA
    ca = ch.category_axis
    ca.format.line.color.rgb = RGBColor(0xBB, 0xBB, 0xBB)
    ca.tick_labels.font.size = Pt(tam)
    ca.has_major_gridlines = False


def grafico_colunas(slide, x, y, w, h, categorias, series, titulo, vmin, vmax, passo, fmt_eixo,
                    tam_rotulo=28, tam=28, nome=None):
    cd = CategoryChartData()
    cd.categories = categorias
    for nome_s, vals in series:
        cd.add_series(nome_s, vals)
    gf = slide.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, I(x), I(y), I(w), I(h), cd)
    if nome:
        gf.name = nome
    ch = gf.chart
    estilo_grafico(ch, tam)
    ch.has_title = True
    ch.chart_title.text_frame.text = titulo
    run = ch.chart_title.text_frame.paragraphs[0].runs[0]
    run.font.size = Pt(tam + 4)
    run.font.bold = True
    ch.has_legend = True
    ch.legend.position = XL_LEGEND_POSITION.BOTTOM
    ch.legend.include_in_layout = False
    ch.legend.font.size = Pt(tam)
    va = ch.value_axis
    va.minimum_scale = vmin
    va.maximum_scale = vmax
    va.major_unit = passo
    va.tick_labels.number_format = fmt_eixo
    va.tick_labels.number_format_is_linked = False
    pl = ch.plots[0]
    pl.gap_width = 50
    pl.overlap = -5
    for serie, cor in zip(pl.series, [AZUL, AMARELO]):
        serie.format.fill.solid()
        serie.format.fill.fore_color.rgb = cor
    pl.has_data_labels = True
    dl = pl.data_labels
    dl.number_format = "0.000"
    dl.number_format_is_linked = False
    dl.position = XL_LABEL_POSITION.OUTSIDE_END
    dl.font.size = Pt(tam_rotulo)
    dl.font.bold = True
    return gf


def marcadores(tb, recuo=0.42):
    """Transforma os paragrafos de uma caixa de texto em lista com marcador."""
    for p in tb.text_frame.paragraphs:
        pPr = p._p.get_or_add_pPr()
        pPr.set("marL", str(Emu(I(recuo))))
        pPr.set("indent", str(-Emu(I(recuo))))
        # buFont e buChar precisam vir depois de lnSpc/spcAft dentro de pPr
        bu = etree.SubElement(pPr, qn("a:buFont")); bu.set("typeface", FONTE)
        bc = etree.SubElement(pPr, qn("a:buChar")); bc.set("char", "•")


# ---------------------------------------------------------------- referencias do artigo
def referencias_do_artigo():
    x = zipfile.ZipFile(DOCX).read("word/document.xml").decode("utf8")
    ps = re.findall(r"<w:p[ >].*?</w:p>", x, re.S)
    refs, on = [], False
    for p in ps:
        t = "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p))
        if t.startswith("REFERÊNCIAS"):
            on = True
            continue
        if t.startswith("DECLARAÇÃO"):
            break
        if on and t.strip():
            runs = []
            for r in re.findall(r"<w:r[ >].*?</w:r>", p, re.S):
                rt = "".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", r))
                rt = rt.replace("&amp;", "&")
                b = bool(re.search(r"<w:b/>|<w:b w:val=\"(1|true)\"/>", r))
                if runs and runs[-1][1] == b:
                    runs[-1] = (runs[-1][0] + rt, b)
                else:
                    runs.append((rt, b))
            refs.append((t, runs))
    return refs


# ================================================================ slides
# --- remove as telas-modelo 2 a 6 (Introducao ... Referencias); ficam capa, perguntas e encerramento
sld = prs.slides._sldIdLst
ids = list(sld)
for s_id in ids[1:6]:
    prs.part.drop_rel(s_id.rId)
    sld.remove(s_id)

# --- capa
capa = prs.slides[0]
for sh in capa.shapes:
    if sh.is_placeholder and sh.placeholder_format.idx == 1:
        tf = sh.text_frame
        tf.paragraphs[0].runs[0].text = ("Sistema de Detecção e Classificação de Padrões Baseado em Redes Neurais "
                                         "Convolucionais e Análise de Imagens Aéreas: Um Estudo de Caso na Ocupação de Vagas")
        for r in tf.paragraphs[0].runs:
            r.font.size = Pt(40)
        sh.top = I(6.25)
        sh.height = I(2.2)
        tf.word_wrap = True
        bp = tf._txBody.find(qn("a:bodyPr"))
        for ch in list(bp):
            bp.remove(ch)
        etree.SubElement(bp, qn("a:noAutofit"))
    elif sh.name == "Body" and not sh.is_placeholder:
        tf = sh.text_frame
        nomes = ["2302345 – Felipe de Oliveira Soares",
                 "2303056 – Junior Antonio Pereira da Silva",
                 "2302946 – Tales de Campos Noronha",
                 "Orientador: Prof. Clayton Augusto Valdo"]
        ps_ = tf.paragraphs
        for k, p in enumerate(ps_):
            if k < len(nomes):
                p.runs[0].text = nomes[k]
                for r in p.runs[1:]:
                    r.text = ""
                for r in p.runs:
                    r.font.size = Pt(36)
        if len(ps_) > len(nomes):
            for p in ps_[len(nomes):]:
                p._p.getparent().remove(p._p)
        sh.top = I(9.05)
capa.notes_slide.notes_text_frame.text = (
    "[0:00 – 0:20] Apresentação do grupo e do orientador.\n"
    "Boa noite. Somos Tales, Felipe e Junior, orientados pelo professor Clayton Valdo. "
    "Nosso trabalho é um sistema que usa uma rede neural convolucional, treinada do zero, "
    "para dizer quais vagas de um estacionamento estão livres ou ocupadas a partir de uma câmera no alto.")

# --- 1. Introducao
s = novo_slide("Introdução", "Uma câmera no lugar de um sensor por vaga",
    "[0:20 – 1:50] ~1 min 30 s\n"
    "Hoje a ocupação de estacionamentos depende de um sensor em cada vaga: laço indutivo, ultrassom ou sensor "
    "magnético. É caro instalar e manter, e sem essa informação o motorista fica rodando atrás de vaga, como "
    "mostra Shoup (2006).\n"
    "Uma câmera no alto cobre dezenas de vagas de uma vez, como nesta foto do PKLot. Mas as soluções com câmera "
    "normalmente usam modelos pré-treinados e placas de vídeo caras, e a cena tem sombra, chuva e carros "
    "escondendo outros.\n"
    "Nosso objetivo: uma arquitetura com rede convolucional treinada do zero — restrição do orientador, nenhum "
    "peso pré-treinado — que detecta os carros e cruza cada carro com o desenho das vagas para decidir livre ou ocupada.")
linhas = [
    ("O problema", "Um sensor por vaga custa caro; sem informação, o motorista roda procurando vaga "
                   "(Shoup, 2006)."),
    ("A lacuna", "Soluções com câmera usam modelos pré-treinados e placas de vídeo caras; a cena tem "
                 "sombra, chuva e oclusão (Amato et al., 2017)."),
    ("O objetivo", "Uma rede neural convolucional treinada do zero que detecta carros e diz se cada vaga "
                   "está livre ou ocupada."),
]
y = TOPO + 0.05
for k, (tit, corpo) in enumerate(linhas):
    circulo_num(s, L, y + 0.05, 1.0, k + 1, cor=AZUL if k < 2 else AMARELO, cor_txt=BRANCO if k < 2 else PRETO,
                tam=34)
    texto(s, L + 1.35, y, 10.9, 0.8, tit, tam=40, negrito=True)
    texto(s, L + 1.35, y + 0.85, 10.9, 2.3, corpo, tam=T_CORPO, entrelinhas=1.0)
    y += 3.3
foto_x, foto_w = 14.55, R - 14.55
foto_h = foto_w * 720 / 1280
imagem(s, IMG / "pucpr_sol.jpg", foto_x, TOPO + 0.1, w=foto_w, nome="Foto do PKLot")
legenda(s, foto_x, TOPO + 0.18 + foto_h, foto_w, "Câmera da PUCPR no PKLot (Almeida et al., 2015)", h=0.5)
caixa(s, foto_x, 10.55, foto_w, BASE - 10.55, cor=AMARELO_CLARO, nome="Restricao")
texto(s, foto_x + 0.4, 10.55, foto_w - 0.8, BASE - 10.55,
      [[("Restrição do projeto: ", {"negrito": True}),
        ("nenhum modelo ou peso pré-treinado; tudo treinado do zero num computador pessoal.", {})]],
      tam=T_CORPO, ancora=MSO_ANCHOR.MIDDLE, entrelinhas=1.0)

# --- 2. Fundamentacao 1
s = novo_slide("Fundamentação teórica", "Como uma rede convolucional encontra carros",
    "[1:50 – 3:05] ~1 min 15 s\n"
    "Uma rede convolucional aprende os próprios filtros a partir dos dados: as primeiras camadas pegam bordas e "
    "texturas, as últimas, partes de objetos (LeCun et al., 1998).\n"
    "Para detectar, usamos a ideia do YOLO: a imagem é dividida numa grade, cada célula prevê caixas e a confiança "
    "de haver um carro, tudo numa única passada pela rede — por isso é rápido. As caixas repetidas são eliminadas "
    "pela supressão de não máximos, a NMS (figura, da esquerda para a direita).\n"
    "Do YOLOv2 vêm as âncoras, calculadas por k-means sobre as caixas de treino. E treinar do zero é viável, como "
    "mostraram He, Girshick e Dollár (2019), desde que haja aumento de dados.")
fw = 14.2
fh = fw * 433 / 1333
fx = (26.667 - fw) / 2
imagem(s, FIG / "image3.png", fx, TOPO - 0.1, w=fw, nome="Figura YOLO")
legenda(s, fx, TOPO - 0.05 + fh, fw,
        "Detecção no estilo YOLO: (a) grade; (b) caixas e confiança; (c) após a supressão de não máximos, "
        "NMS (Redmon et al., 2016)", h=0.9)
cards = [
    ("Convolução", "Filtros aprendidos com os dados detectam bordas, texturas e partes de objetos "
                   "(LeCun et al., 1998)."),
    ("YOLO: uma passada", "A imagem vira uma grade; cada célula prevê caixas e a confiança de haver "
                          "um carro (Redmon et al., 2016)."),
    ("YOLOv2, do zero", "Âncoras por k-means (Redmon; Farhadi, 2017); sem pesos prontos, o aumento de "
                        "dados compensa (He; Girshick; Dollár, 2019)."),
]
cw_ = (CW - 2 * 0.4) / 3
cy, chh = 9.25, BASE - 9.25
for k, (tit, corpo) in enumerate(cards):
    cx = L + k * (cw_ + 0.4)
    caixa(s, cx, cy, cw_, chh)
    texto(s, cx + 0.35, cy + 0.25, cw_ - 0.7, 0.8, tit, tam=38, negrito=True, cor=AZUL)
    texto(s, cx + 0.35, cy + 1.1, cw_ - 0.7, chh - 1.2, corpo, tam=32, entrelinhas=1.0)

# --- 3. Fundamentacao 2
s = novo_slide("Fundamentação teórica", "Da caixa à vaga, e como medir sem se enganar",
    "[3:05 – 4:20] ~1 min 15 s\n"
    "Depois de achar os carros, é preciso cruzar cada caixa com o polígono da vaga. A Interseção sobre União, o IoU, "
    "divide a área em comum pela união. Quando a caixa do carro é bem maior que a vaga, o IoU cai mesmo com a vaga "
    "ocupada; aí a razão de cobertura, que divide só pela área da vaga, tolera essa diferença.\n"
    "O ponto mais importante da teoria para nós: redes profundas podem aprender atalhos (Geirhos et al., 2020). "
    "Numa câmera fixa, a vaga está sempre no mesmo pixel, e a rede pode decorar a posição em vez de aprender o "
    "carro. Só testando em câmeras e estacionamentos novos isso aparece (Torralba; Efros, 2011).\n"
    "Para medir: precisão, revocação e F1 nas vagas, e AP com IoU de 0,5 no detector.")
fw = 12.4
fh = fw * 800 / 1686
imagem(s, FIG / "image5.png", L, TOPO - 0.1, w=fw, nome="Figura IoU e cobertura")
legenda(s, L, TOPO - 0.05 + fh, fw,
        "(a) IoU entre caixas; (b) razão de cobertura da vaga (Berg et al., 2008; Everingham et al., 2010)",
        h=0.9)
caixa(s, L, 10.45, fw, BASE - 10.45, cor=AMARELO_CLARO)
texto(s, L + 0.4, 10.45, fw - 0.8, BASE - 10.45,
      [[("Regra de ocupação: ", {"negrito": True}),
        ("a vaga fica ocupada quando o IoU ou a cobertura com algum carro passa de um limiar.", {})]],
      tam=32, ancora=MSO_ANCHOR.MIDDLE, entrelinhas=1.0)
rx, rw = L + fw + 0.5, R - (L + fw + 0.5)
blocos = [
    ("Generalização", [
        [("Redes podem aprender ", {}), ("atalhos", {"negrito": True}),
         (", como a posição fixa das vagas, em vez do carro (Geirhos et al., 2020).", {})],
        "Só câmeras e estacionamentos novos revelam isso (Torralba; Efros, 2011)."]),
    ("Métricas", [
        "Vagas: precisão, revocação e F1 (Sokolova; Lapalme, 2009).",
        [("F1 = 2 · P · R / (P + R)", {"negrito": True, "cor": AZUL})],
        "Detector: AP com IoU ≥ 0,5 (Everingham et al., 2010)."]),
]
by = TOPO - 0.1
bh = [4.75, BASE - TOPO + 0.1 - 4.75 - 0.35]
for k, (tit, pars) in enumerate(blocos):
    caixa(s, rx, by, rw, bh[k])
    texto(s, rx + 0.4, by + 0.25, rw - 0.8, 0.8, tit, tam=38, negrito=True, cor=AZUL)
    texto(s, rx + 0.4, by + 1.1, rw - 0.8, bh[k] - 1.2, pars, tam=31, espaco_depois=10, entrelinhas=1.0)
    by += bh[k] + 0.35

# --- 4. Arquitetura (figura ampliada pelo grupo em 30/11)
s = novo_slide("Resultados · Arquitetura", "Um sistema em quatro camadas",
    "[4:20 – 5:40] ~1 min 20 s\n"
    "Este é o modelo conceitual do sistema, em quatro camadas, cada uma apoiada na de baixo. "
    "Dados: data_prep.py e external_data.py importam as bases e geram o índice. "
    "Modelo e treinamento: a rede YoloLite e a perda YoloLoss, treinadas pelo train.py, geram o arquivo de pesos. "
    "Inferência e mapeamento: decode_predictions e nms viram caixas, e a regra de ocupação decide cada vaga. "
    "Interface: a página web, o live_demo.py e o spot_calibrator.py. As camadas conversam por arquivos, à direita.\n"
    "A rede é pequena: 1,4 milhão de parâmetros, 11 convoluções, entrada 416 × 416 e grade 26 × 26 com três "
    "âncoras. Cada treino leva cerca de 75 minutos numa GTX 1050 Ti.")
imagem(s, FIG / "image7.png", 2.16, 2.45, w=21.28, h=11.77, nome="Figura arquitetura")
legenda(s, 2.34, 14.12, 16.9, "Arquitetura em camadas e os arquivos que ligam uma camada à outra", h=0.5,
        tam=24)

# --- 5. Bases e protocolo
s = novo_slide("Resultados · Dados e protocolo", "Testar sempre em imagens que a rede não viu",
    "[5:40 – 6:50] ~1 min 10 s\n"
    "Base principal: o PKLot, 12.416 fotos de três câmeras. Ele só anota as vagas, então usamos a caixa da vaga "
    "ocupada como se fosse a caixa do carro — o rótulo-proxy. Para ter fotos com todos os carros anotados, "
    "entram o PUCPR+ e o CARPK (fotos de drone); o CNRPark-EXT, de nove câmeras na Itália, é só teste.\n"
    "Três cenários de generalização crescente, nunca com imagem de teste no treino: câmera nova, estacionamento "
    "novo e outro país. E os limiares foram fixados antes de qualquer teste, para não escolher o número olhando "
    "o resultado.")
tabela(s, L, TOPO - 0.1, [5.75, 2.55, 8.05, CW - 16.35],
       [["Base", "Imagens", "Anotação", "Uso"],
        [[("PKLot", {}), ("UFPR04 + PUCPR + UFPR05", {"tam": 24, "cor": CINZA})],
         "12.416", "Estado de cada vaga (rótulo-proxy)", "Treino e teste"],
        ["PUCPR+", "125", "Caixa de todos os carros (16.861)", "Treino"],
        ["CARPK", "1.448", "Caixa de todos os carros (89.774)", "Treino (989) e teste (459)"],
        ["CNRPark-EXT", "4.081", "Estado de cada vaga (144.965)", "Apenas teste"]],
       [0.72, 1.05, 0.72, 0.72, 0.72], tam=30, tam_cab=30,
       alinh_col=[PP_ALIGN.LEFT, PP_ALIGN.RIGHT, PP_ALIGN.LEFT, PP_ALIGN.LEFT])
legenda(s, L, TOPO + 3.95, CW, "Bases utilizadas (Almeida et al., 2015; Amato et al., 2017; Hsieh; Lin; Hsu, 2017)",
        tam=24)
texto(s, L, 8.05, CW, 0.7, "Três cenários de generalização crescente", tam=36, negrito=True)
cen = [("Câmera nova", "Treino: PUCPR + UFPR04", "Teste: UFPR05", "166.080 vagas"),
       ("Estacionamento novo", "Treino: PUCPR", "Teste: UFPR04 + UFPR05", "264.556 vagas"),
       ("Outro país", "Treino: os mesmos modelos", "Teste: CNRPark-EXT (Itália)", "144.965 vagas")]
gap = 0.8
cw_ = (CW - 2 * gap) / 3
cy, chh = 8.8, 3.05
for k, (t1, t2, t3, t4) in enumerate(cen):
    cx = L + k * (cw_ + gap)
    caixa(s, cx, cy, cw_, chh)
    circulo_num(s, cx + 0.3, cy + 0.25, 0.8, k + 1, tam=28)
    texto(s, cx + 1.3, cy + 0.27, cw_ - 1.45, 0.75, t1, tam=32, negrito=True, cor=AZUL)
    texto(s, cx + 0.3, cy + 1.2, cw_ - 0.5, 1.8, [t2, t3, [(t4, {"negrito": True})]], tam=29, entrelinhas=1.0)
    if k < 2:
        a = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, I(cx + cw_ + 0.12), I(cy + chh / 2 - 0.3), I(gap - 0.24), I(0.6))
        a.fill.solid(); a.fill.fore_color.rgb = AMARELO; a.line.fill.background()
caixa(s, L, 12.05, CW, BASE - 12.05, cor=AMARELO_CLARO)
texto(s, L + 0.4, 12.05, CW - 0.8, BASE - 12.05,
      [[("Limiares fixados antes do teste: ", {"negrito": True}),
        ("confiança 0,30 · NMS 0,45 · IoU vaga × carro 0,30. Pesos escolhidos pela validação, "
         "nunca pelo teste.", {})]], tam=29, ancora=MSO_ANCHOR.MIDDLE)

# --- 6. O resultado que enganou
s = novo_slide("Resultados · Diagnóstico", "Um resultado bom demais para ser verdade",
    "[6:50 – 7:50] ~1 min\n"
    "A primeira versão parecia ótima: 90,66% de mAP. Mas o teste era nas mesmas câmeras do treino, só que em dias "
    "com outro clima. Quando levamos para uma câmera que a rede nunca viu, a revocação das vagas ocupadas caiu para "
    "0,38%: ela praticamente não achava carro nenhum.\n"
    "A rede não tinha aprendido o que é um carro; tinha decorado onde ficam as vagas das câmeras de treino. É o "
    "aprendizado por atalhos da Fundamentação, acontecendo no nosso próprio modelo.")
cw_ = 10.2
for k, (val, cor, tit, sub) in enumerate([
        ("90,66%", AZUL, "mAP da primeira versão", "treino e teste nas mesmas câmeras, em dias com outro clima"),
        ("0,38%", VERMELHO, "revocação das vagas ocupadas", "a mesma versão, numa câmera fora do treino")]):
    cx = L if k == 0 else R - cw_
    caixa(s, cx, TOPO, cw_, 6.55)
    texto(s, cx, TOPO + 0.3, cw_, 2.6, val, tam=150, negrito=True, cor=cor, alinh=PP_ALIGN.CENTER)
    texto(s, cx + 0.4, TOPO + 3.15, cw_ - 0.8, 0.85, tit, tam=40, negrito=True, alinh=PP_ALIGN.CENTER)
    texto(s, cx + 0.5, TOPO + 4.15, cw_ - 1.0, 2.2, sub, tam=33, cor=CINZA, alinh=PP_ALIGN.CENTER,
          entrelinhas=1.0)
a = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, I(L + cw_ + 0.45), I(TOPO + 2.6), I(CW - 2 * cw_ - 0.9), I(1.1))
a.fill.solid(); a.fill.fore_color.rgb = AMARELO; a.line.fill.background()
caixa(s, L, 10.3, CW, BASE - 10.3, cor=AMARELO_CLARO)
texto(s, L + 0.5, 10.3, CW - 1.0, BASE - 10.3,
      [[("A rede não aprendeu o que é um carro: ", {"negrito": True}),
        ("decorou onde ficam as vagas das câmeras de treino — o aprendizado por atalhos de "
         "Geirhos et al. (2020).", {})]], tam=37, ancora=MSO_ANCHOR.MIDDLE, entrelinhas=1.0)

# --- 7. Diagnostico e correcoes
s = novo_slide("Resultados · Diagnóstico", "Testes de intervenção revelaram o atalho",
    "[7:50 – 9:10] ~1 min 20 s\n"
    "Para provar a memorização, criamos testes de intervenção: mexemos na foto e vemos se a rede reage. Copiamos "
    "um carro já detectado para fora de uma vaga: a primeira versão só o achava em 0,7% das vezes. Deslocar a foto "
    "inteira em 40 pixels derrubava a revocação de 58% para 24%. Se a rede reconhecesse carros, nada disso importaria.\n"
    "Encontramos quatro causas, à direita, e corrigimos cada uma. Depois disso o carro fora da vaga passa a ser "
    "achado em 85% das vezes, o deslocamento não muda nada, e o F1 na câmera nova sai de 0,0075 para 0,977.\n"
    "[Transição] Agora vamos mostrar o sistema funcionando.")
tw = 14.6
tabela(s, L, TOPO - 0.1, [7.4, 2.4, 2.4, 2.4],
       [["Teste", "Primeira versão", "Final, só PKLot", "Final + PUCPR+"],
        ["Revocação na foto original", "58,2%", "96,3%", "93,0%"],
        ["Carro copiado fora da vaga", "0,7%", "84,7%", "94,2%"],
        ["Carro copiado numa vaga livre", "74,2%", "96,2%", "94,0%"],
        ["Foto deslocada 40 pixels", "24,5%", "97,2%", "92,4%"]],
       [1.1, 0.8, 0.8, 0.8, 0.8], tam=30, tam_cab=27,
       destaques={(2, 1): VERMELHO, (4, 1): VERMELHO, (2, 2): VERDE, (4, 2): VERDE},
       alinh_col=[PP_ALIGN.LEFT, PP_ALIGN.CENTER, PP_ALIGN.CENTER, PP_ALIGN.CENTER])
legenda(s, L, TOPO + 4.4, tw, "Primeira versão: câmeras de treino; versões finais: câmera e estacionamento novos",
        h=0.9, tam=24)
caixa(s, L, 9.45, tw, BASE - 9.45)
texto(s, L + 0.5, 9.65, tw - 1.0, 0.7, "F1 na câmera nova, depois das correções", tam=32, cor=CINZA)
texto(s, L + 0.5, 10.45, tw - 1.0, 2.6,
      [[("F1  ", {"cor": PRETO, "tam": 64}), ("0,0075", {"cor": VERMELHO}), ("  →  ", {"cor": CINZA}),
        ("0,977", {"cor": VERDE})]],
      tam=88, negrito=True, ancora=MSO_ANCHOR.MIDDLE)
rx = L + tw + 0.6
rw = R - rx
texto(s, rx, TOPO - 0.1, rw, 0.8, "Causas e correções", tam=38, negrito=True)
causas = [("Rótulo-proxy ensinava que carro fora da vaga “não é carro”",
           "máscara: só penaliza dentro das vagas"),
          ("Câmeras fixas, sem aumento de dados",
           "zoom, translação, rotação e cor"),
          ("Grade 13 × 13 perdia 44% dos carros",
           "grade 26 × 26 e novas âncoras"),
          ("Pesos escolhidos sem validação",
           "dias de validação separados")]
yy = TOPO + 0.9
alt = [2.5, 2.15, 2.15, 2.0]
for k, (c1, c2) in enumerate(causas):
    circulo_num(s, rx, yy + 0.05, 0.75, k + 1, tam=26)
    texto(s, rx + 1.0, yy, rw - 1.0, alt[k],
          [[(c1, {"negrito": True})], [("→ " + c2, {"cor": AZUL})]], tam=29, espaco_depois=4, entrelinhas=1.0)
    yy += alt[k]

# --- 8. Demonstracao
LINK_APP = "https://claude.ai/artifact/EuZxdAKhWDkceNZcpvHeN5"
s = novo_slide("Demonstração ao vivo", "Monitor de Vagas: o sistema funcionando",
    "[9:10 – 11:40] ~2 min 30 s — DEMONSTRAÇÃO\n"
    "Clique na imagem ou no botão para abrir o aplicativo (link: " + LINK_APP + "). "
    "Reserva sem internet: abrir pagina_tcc/sistema_site/index.html com dois cliques.\n"
    "Roteiro: 1) Monitor com a câmera UFPR05 nublado: carros em azul, vagas livres em verde e ocupadas em vermelho, "
    "taxa de ocupação. 2) Trocar para o exemplo de sol ou chuva. 3) Mostrar a conferência com o PKLot (39 de 40). "
    "4) Painel geral: todas as câmeras analisadas pela mesma rede. 5) Voltar aos slides.\n"
    "Frase-chave: a rede roda no próprio navegador, na placa de vídeo ou no processador; nada sai do computador.\n"
    "Roteiro completo, com tempo e fala de cada passo, no último slide da apresentação.")
sw_ = 14.4
sh_ = sw_ * 1350 / 2400
pic = imagem(s, FIG / "monitor.png", L, TOPO - 0.1, w=sw_, borda=True, nome="Captura do Monitor de Vagas")
pic.click_action.hyperlink.address = LINK_APP
legenda(s, L, TOPO + sh_ + 0.05, sw_,
        "A rede roda no próprio navegador: fotos e vídeos não saem do computador", h=0.9, tam=28)
rx = L + sw_ + 0.6
rw = R - rx
texto(s, rx, TOPO - 0.1, rw, 0.8, "O que vamos mostrar", tam=38, negrito=True)
passos = ["Escolher uma câmera ou foto",
          "A rede acha os carros (azul)",
          "Vagas livres (verde) e ocupadas (vermelho)",
          "Conferência com o PKLot",
          "Painel com todas as câmeras"]
alt = [1.25, 1.25, 1.75, 1.25, 1.25]
yy = TOPO + 0.95
for k, p_ in enumerate(passos):
    circulo_num(s, rx, yy, 0.75, k + 1, tam=26)
    texto(s, rx + 1.0, yy - 0.02, rw - 1.0, alt[k], p_, tam=32, entrelinhas=1.0)
    yy += alt[k]
btn = caixa(s, rx, 11.9, rw, 1.35, cor=AMARELO, raio=0.2, nome="Botao abrir aplicativo")
btn.click_action.hyperlink.address = LINK_APP
tf = btn.text_frame
tf.vertical_anchor = MSO_ANCHOR.MIDDLE
p = tf.paragraphs[0]
p.alignment = PP_ALIGN.CENTER
r = p.add_run(); r.text = "Abrir o aplicativo  ▸"
r.font.size = Pt(36); r.font.bold = True; r.font.color.rgb = PRETO

# --- 9. Generalizacao
s = novo_slide("Resultados · Generalização", "Poucas fotos certas valem mais que muitas",
    "[11:40 – 13:10] ~1 min 30 s\n"
    "Cada configuração foi treinada três vezes com sementes diferentes; as barras são a média do F1. "
    "Só com o PKLot, o F1 no estacionamento novo fica em 0,694: a revocação é de 55%, muitos carros vistos de lado "
    "não são detectados.\n"
    "Acrescentar só 125 fotos do PUCPR+, 2,7% do treino, mas com todos os carros anotados e na mesma vista oblíqua, "
    "leva a 0,944 — e a 0,883 no CNRPark-EXT, os melhores nos dois cenários. As fotos de drone do CARPK, tiradas de "
    "cima, ajudam menos e pioram o CNRPark-EXT: dado de outro ponto de vista vale menos que pouco dado do domínio "
    "certo (Torralba; Efros, 2011).\n"
    "As diferenças são consistentes: nenhuma execução de uma configuração se sobrepõe à outra. Na foto, à esquerda "
    "o modelo só com PKLot perde as fileiras do fundo; à direita, com PUCPR+, elas aparecem ocupadas.")
gw = 13.6
grafico_colunas(s, L - 0.2, TOPO - 0.2, gw, BASE - TOPO + 0.2,
                ["Só PKLot", "+ CARPK", "+ PUCPR+", "+ CARPK + PUCPR+"],
                [("Estacionamento novo", (0.694, 0.826, 0.944, 0.928)),
                 ("CNRPark-EXT (outro país)", (0.785, 0.717, 0.883, 0.848))],
                "F1 médio de 3 execuções", 0.5, 1.0, 0.1, "0.0", tam=28, tam_rotulo=26,
                nome="Grafico F1 por configuracao")
rx = L + gw + 0.3
rw = R - rx
texto(s, rx, TOPO - 0.15, rw, 1.6, "125 fotos", tam=96, negrito=True, cor=AZUL)
texto(s, rx, TOPO + 1.5, rw, 2.0,
      "do PUCPR+ (2,7% do treino), com todos os carros anotados e na mesma vista das câmeras",
      tam=32, entrelinhas=1.0)
texto(s, rx, TOPO + 3.65, rw, 1.6,
      [[("F1 no estacionamento novo:", {"cor": CINZA, "negrito": False, "tam": 30})],
       [("0,694 → 0,944", {})]], tam=48, negrito=True)
fw = rw
fh = fw * 583 / 1890
imagem(s, FIG / "image9.png", rx, BASE - fh - 0.6, w=fw, nome="Figura UFPR04 comparacao")
legenda(s, rx, BASE - 0.55, fw, "UFPR04: vermelho = ocupada, verde = livre", h=0.55)
texto(s, L, BASE - 0.05, gw, 0.5, "No eixo, o que se soma ao PKLot no treino", tam=22, cor=CINZA,
      alinh=PP_ALIGN.CENTER)

# --- 10. Matriz de confusao e clima
s = novo_slide("Resultados · Modelo final", "264.556 vagas classificadas, F1 de 0,941",
    "[13:10 – 14:10] ~1 min\n"
    "Esta é a matriz de confusão do modelo com PKLot e PUCPR+ no estacionamento novo, primeira execução, com "
    "264.556 vagas. O erro mais comum é vaga ocupada dada como livre: 11.087 falsos negativos, contra 5.582 "
    "falsos positivos. Precisão de 96,0%, revocação de 92,3%, F1 de 0,941.\n"
    "Por clima, o F1 fica acima de 0,92 com sol, nuvens ou chuva. O sol forte é o caso mais difícil nos dois "
    "conjuntos, provavelmente pelas sombras que escondem parte dos carros. Só com o PKLot, o F1 variava de 0,62 a 0,74.")
fw = 12.6
fh = fw * 578 / 1181
imagem(s, FIG / "image10.png", L, TOPO - 0.1, w=fw, nome="Figura matriz de confusao")
legenda(s, L, TOPO - 0.05 + fh, fw, "Matriz de confusão no estacionamento novo (PKLot + PUCPR+, 1ª execução)",
        tam=24)
met = [("96,0%", "precisão"), ("92,3%", "revocação"), ("0,941", "F1"), ("93,7%", "acurácia")]
mw = (fw - 3 * 0.3) / 4
my = 10.25
for k, (v, lab) in enumerate(met):
    mx = L + k * (mw + 0.3)
    caixa(s, mx, my, mw, BASE - my)
    texto(s, mx, my + 0.35, mw, 1.3, v, tam=62, negrito=True, cor=AZUL, alinh=PP_ALIGN.CENTER)
    texto(s, mx, my + 1.85, mw, 0.8, lab, tam=32, cor=PRETO, alinh=PP_ALIGN.CENTER)
rx = L + fw + 0.6
rw = R - rx
grafico_colunas(s, rx - 0.15, TOPO - 0.2, rw + 0.15, 6.85, ["Nublado", "Chuvoso", "Ensolarado"],
                [("Estacionamento novo", (0.965, 0.964, 0.926)), ("CNRPark-EXT", (0.905, 0.887, 0.867))],
                "F1 por condição climática", 0.8, 1.0, 0.05, "0.00", tam=26, tam_rotulo=24,
                nome="Grafico F1 por clima")
caixa(s, rx, my, rw, BASE - my, cor=AMARELO_CLARO)
texto(s, rx + 0.4, my, rw - 0.8, BASE - my,
      [[("Sol forte é o mais difícil: ", {"negrito": True}),
        ("as sombras escondem parte dos carros. Mesmo assim, F1 acima de 0,92.", {})]],
      tam=32, ancora=MSO_ANCHOR.MIDDLE, entrelinhas=1.0)

# --- 11. Uso real: tempo e regra
s = novo_slide("Resultados · Uso real", "Tempo real, e uma regra que depende da vaga",
    "[14:10 – 15:25] ~1 min 15 s\n"
    "Tempo: o sistema completo analisa uma foto em 33,8 ms com a GTX 1050 Ti, quase 30 quadros por segundo; a rede "
    "em si é só 7,2 ms, o resto é ler e reduzir a imagem e o NMS. Só no processador, 55,9 ms, 17,9 quadros por "
    "segundo. Como um carro leva segundos para entrar na vaga, uma foto por segundo já bastaria.\n"
    "Regra: na câmera 1 do CNRPark-EXT a revocação foi de só 29%. A ferramenta de análise mostrou que em 85% das "
    "vagas perdidas havia um carro detectado em cima: o problema era a regra. Lá as vagas são quadrados menores que o "
    "carro, e o IoU fica abaixo de 0,30. Com a cobertura de 0,20 o F1 da câmera sobe de 0,447 para 0,852, mas no "
    "PKLot, com vagas justas, a precisão cai de 96,0% para 87,4%. Nenhuma regra vence sempre; por isso a "
    "calibração das vagas faz parte do uso.")
lw = 9.4
for k, (v, unid, l1, l2) in enumerate([
        ("29,6", "quadros/s", "33,8 ms por foto com GPU", "GTX 1050 Ti (a rede: 7,2 ms)"),
        ("17,9", "quadros/s", "55,9 ms por foto só com CPU", "Core i5-9400F")]):
    cy = TOPO - 0.1 + k * 3.65
    caixa(s, L, cy, lw, 3.4)
    texto(s, L + 0.4, cy + 0.15, lw - 0.8, 1.6,
          [[(v, {"tam": 90, "cor": AZUL}), ("  " + unid, {"tam": 32, "cor": AZUL})]], negrito=True)
    texto(s, L + 0.4, cy + 1.85, lw - 0.8, 1.45, [[(l1, {"negrito": True})], l2], tam=29, cor=PRETO,
          entrelinhas=1.0)
caixa(s, L, TOPO + 7.25, lw, BASE - TOPO - 7.25, cor=AMARELO_CLARO)
texto(s, L + 0.4, TOPO + 7.25, lw - 0.8, BASE - TOPO - 7.25,
      "Um carro leva segundos para entrar na vaga: 1 foto por segundo já basta.",
      tam=31, ancora=MSO_ANCHOR.MIDDLE, entrelinhas=1.0)
rx = L + lw + 0.6
rw = R - rx
fw = 7.4
fh = fw * 750 / 1000
imagem(s, FIG / "image11.png", rx, TOPO - 0.1, w=fw, nome="Figura CNRPark camera 1")
legenda(s, rx, TOPO - 0.05 + fh, fw, "Câmera 1 do CNRPark-EXT: IoU de cada vaga", h=0.5, tam=24)
tx = rx + fw + 0.4
texto(s, tx, TOPO - 0.1, R - tx, 5.6,
      [[("Vagas menores que o carro", {"negrito": True, "cor": AZUL})],
       "Em 85% das vagas perdidas havia carro detectado: o IoU ficava abaixo de 0,30."],
      tam=30, espaco_depois=10, entrelinhas=1.0)
tabela(s, rx, TOPO + fh + 0.65, [5.6, 3.5, rw - 9.1],
       [["Regra", "F1 câmera 1", "Precisão PKLot"],
        ["IoU ≥ 0,30", "0,447", "96,0%"],
        ["Cobertura ≥ 0,20", "0,852", "87,4%"]],
       [0.78, 0.75, 0.75], tam=30, tam_cab=28,
       destaques={(1, 1): VERMELHO, (2, 1): VERDE, (1, 2): VERDE, (2, 2): VERMELHO},
       alinh_col=[PP_ALIGN.LEFT, PP_ALIGN.CENTER, PP_ALIGN.CENTER])
texto(s, rx, BASE - 1.05, rw, 1.05,
      [[("Nenhuma regra vence sempre: ", {"negrito": True}), ("depende de como as vagas foram demarcadas.", {})]],
      tam=30, ancora=MSO_ANCHOR.BOTTOM, entrelinhas=1.0)

# --- 12. Conclusao (duas colunas, como o grupo deixou em 30/11)
s = novo_slide("Conclusão", "Objetivo atendido",
    "[15:25 – 16:45] ~1 min 20 s\n"
    "O objetivo da Introdução foi atendido: construímos a arquitetura, treinada do zero, e ela funciona em imagens "
    "que nunca viu — 0,984 numa câmera nova, 0,944 num estacionamento novo e 0,883 em outro país — em tempo real, "
    "sem hardware caro, e com uma interface que dispensa comandos.\n"
    "O que aprendemos: o primeiro resultado bom era memorização, e só o teste em câmeras novas mostrou isso; poucas "
    "fotos bem anotadas na perspectiva certa valeram mais que muitas de outro domínio; e a regra de ocupação precisa "
    "acompanhar a demarcação das vagas.\n"
    "Limites e próximos passos: não avaliamos à noite, as vagas são demarcadas à mão, e validamos só carros em "
    "estacionamentos. Fechamento: uma rede pequena, treinada do zero num computador pessoal, é alternativa viável e "
    "barata aos sensores por vaga. Obrigado.")
cols = [("O que entregamos", [
            "Rede no estilo YOLOv2 treinada do zero, com 1,4 milhão de parâmetros",
            "F1 de 0,984 em câmera nova, 0,944 em estacionamento novo e 0,883 em outro país",
            "29,6 quadros/s com GPU de entrada; 17,9 só com o processador",
            "Interface web, sem nenhum comando"]),
        ("Descobertas", [
            "Testar nas mesmas câmeras escondia a memorização",
            "125 fotos bem anotadas na mesma perspectiva valeram mais que 989 fotos de drone",
            "A regra de ocupação deve seguir a demarcação das vagas"])]
cw_ = (CW - 0.5) / 2
cy, chh = TOPO - 0.1, 7.05
for k, (tit, itens) in enumerate(cols):
    cx = L + k * (cw_ + 0.5)
    caixa(s, cx, cy, cw_, chh)
    circulo_num(s, cx + 0.4, cy + 0.3, 0.85, k + 1, tam=30)
    texto(s, cx + 1.5, cy + 0.32, cw_ - 1.8, 0.85, tit, tam=40, negrito=True, cor=AZUL)
    tb = texto(s, cx + 0.4, cy + 1.45, cw_ - 0.8, chh - 1.6, itens, tam=36, espaco_depois=16, entrelinhas=1.0)
    marcadores(tb)
caixa(s, L, 10.6, CW, BASE - 10.6, cor=AMARELO_CLARO)
texto(s, L + 0.6, 10.6, CW - 1.2, BASE - 10.6,
      "Uma rede pequena, treinada do zero num computador pessoal, é uma alternativa viável e barata aos sensores "
      "instalados em cada vaga.", tam=38, negrito=True, ancora=MSO_ANCHOR.MIDDLE, entrelinhas=1.0)

# --- Referencias: TODAS as do artigo (pedido do grupo em 01/12), no formato e na ordem do artigo.
# Distribuidas pelos slides pela altura estimada de cada uma (Arial 26 pt ~ 150 caracteres por linha).
refs = referencias_do_artigo()
assert len(refs) >= 40, len(refs)
ALTURA_UTIL = BASE - TOPO + 0.35       # polegadas disponiveis para a lista
POR_LINHA, LINHA, ESPACO = 150, 0.43, 0.20


def altura_ref(t):
    return -(-len(t) // POR_LINHA) * LINHA + ESPACO


partes, atual, alt = [], [], 0.0
for r in refs:
    h = altura_ref(r[0])
    if atual and alt + h > ALTURA_UTIL:
        partes.append(atual)
        atual, alt = [], 0.0
    atual.append(r)
    alt += h
partes.append(atual)
for k, grupo in enumerate(partes):
    s = novo_slide(None, "Referências (%d/%d)" % (k + 1, len(partes)),
                   ("Todas as %d referências do artigo, na ordem alfabética do artigo. Passar rápido: "
                    "não é para ler." % len(refs)) if k == 0 else "Continuação das referências.")
    pars = [[(t, {"negrito": b}) for t, b in runs] for _, runs in grupo]
    texto(s, L, TOPO - 0.45, CW, BASE - TOPO + 0.45, pars, tam=26, espaco_depois=14, entrelinhas=1.0)

# --- move perguntas e encerramento para o fim
ids = list(sld)
for s_id in ids[1:3]:
    sld.remove(s_id)
    sld.append(s_id)
perg = prs.slides[len(prs.slides) - 2]
perg.notes_slide.notes_text_frame.text = "[~16:45 – 18:00] Perguntas da banca."

# --- Ultimo slide (pedido do grupo em 08/12): roteiro da demonstracao do Monitor de Vagas, para quem
# apresenta. Os 2 min 30 s do slide 9 (de 9:10 a 11:40 na fala), com o que fazer e o que falar.
s = novo_slide("Apoio · demonstração ao vivo", "Roteiro da demonstração (2 min 30 s)",
    "Slide de apoio para quem apresenta: não faz parte da fala. Use na hora da demonstração (slide 9) ou no ensaio.\n"
    "Combinem antes quem clica e quem fala. Ensaiem com cronômetro: se passar de 2:30, pulem o passo 3.\n"
    "Se a banca perguntar qual modelo roda no Monitor: o do cenário câmera nova, treinado só com PKLot "
    "(PUCPR + UFPR04, F1 0,977 no UFPR05). As fotos de exemplo são do UFPR05, que esse modelo nunca viu no treino.")
CINZA_T = {"tam": 21, "cor": CINZA}
linhas_demo = [
    ["Tempo", "Na tela", "O que falar"],
    [[("0:00 – 0:15", {}), ("slide: 9:10", CINZA_T)],
     "Clicar na imagem ou em \"Abrir o aplicativo\"; tecla F para tela cheia",
     "\"Este é o Monitor de Vagas: o sistema como o usuário final o usaria.\""],
    [[("0:15 – 0:55", {}), ("slide: 9:25", CINZA_T)],
     "Exemplos · câmera UFPR05 → Nublado",
     "\"Em azul, os carros que a rede encontrou; em verde, vagas livres; em vermelho, ocupadas. "
     "À direita, livres, ocupadas e a taxa de ocupação.\""],
    [[("0:55 – 1:20", {}), ("slide: 10:05", CINZA_T)],
     "Trocar para Sol e depois Chuva",
     "\"A mesma rede, em outro clima. O sol é o caso mais difícil: as sombras escondem parte dos carros.\""],
    [[("1:20 – 1:45", {}), ("slide: 10:30", CINZA_T)],
     "Voltar ao Nublado e apontar o quadro Conferência",
     "\"Comparamos com a anotação manual do PKLot: 39 de 40 vagas iguais nesta foto.\" (ler o número da tela)"],
    [[("1:45 – 2:15", {}), ("slide: 10:55", CINZA_T)],
     "Barra lateral → Painel geral",
     "\"Todas as câmeras do estacionamento, analisadas uma por vez pela mesma rede, com o total de vagas. "
     "A câmera RTSP aparece sem conexão: o navegador não abre RTSP direto.\""],
    [[("2:15 – 2:30", {}), ("slide: 11:25", CINZA_T)],
     "Esc para sair da tela cheia; Alt+Tab para os slides",
     "\"A rede roda no próprio navegador, na placa de vídeo ou no processador: nada sai do computador.\""],
]
tabela(s, L, TOPO - 0.15, [3.2, 7.0, CW - 10.2], linhas_demo, [0.65, 1.15, 1.3, 1.15, 1.3, 1.45, 1.15],
       tam=25, tam_cab=25, alinh_col=[PP_ALIGN.LEFT, PP_ALIGN.LEFT, PP_ALIGN.LEFT])
caixa(s, L, 12.2, CW, BASE - 12.2 + 0.1, cor=AMARELO_CLARO, nome="Plano B")
texto(s, L + 0.4, 12.2, CW - 0.8, BASE - 12.2 + 0.1,
      [[("Se der errado: ", {"negrito": True}),
        ("sem internet, abrir pagina_tcc/sistema_site/index.html com dois cliques; se travar, seguir o roteiro "
         "com a captura do slide 9; passou de 2:30, pular o passo 3.", {})]],
      tam=25, ancora=MSO_ANCHOR.MIDDLE, entrelinhas=1.0)

# renomeia as partes na ordem final (as telas novas colidiam com slide7/slide8 do template)
from pptx.opc.packuri import PackURI
for k, sl in enumerate(prs.slides):
    sl.part.partname = PackURI("/ppt/slides/tmp_slide%d.xml" % (k + 1))
for k, sl in enumerate(prs.slides):
    sl.part.partname = PackURI("/ppt/slides/slide%d.xml" % (k + 1))
    if sl.has_notes_slide:
        sl.notes_slide.part.partname = PackURI("/ppt/notesSlides/tmp_notesSlide%d.xml" % (k + 1))
for k, sl in enumerate(prs.slides):
    if sl.has_notes_slide:
        sl.notes_slide.part.partname = PackURI("/ppt/notesSlides/notesSlide%d.xml" % (k + 1))

OUT.parent.mkdir(parents=True, exist_ok=True)
prs.save(str(OUT))


# --- troca a fonte do template (Helvetica Neue, ausente no Windows) por Arial em todas as partes XML
def trocar_fonte(caminho):
    tmp = Path(tempfile.mkdtemp()) / "deck.pptx"
    with zipfile.ZipFile(caminho) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            dados = zin.read(item.filename)
            if item.filename.endswith(".xml"):
                t = dados.decode("utf8")
                t = re.sub(r'typeface="Helvetica Neue[^"]*"', 'typeface="%s"' % FONTE, t)
                dados = t.encode("utf8")
            zout.writestr(item, dados)
    shutil.move(str(tmp), str(caminho))


trocar_fonte(OUT)
print("ok", len(prs.slides), "slides ->", OUT)
