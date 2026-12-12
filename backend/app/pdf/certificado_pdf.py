"""
PDF do certificado de calibração. Todo o conteúdo vem do que está gravado no
banco, então o arquivo pode ser recriado a qualquer momento.
"""
from decimal import Decimal
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

VERDE = colors.HexColor("#23B449")
VERMELHO = colors.HexColor("#C0392B")
AZUL_MARINHO = colors.HexColor("#27245F")
CINZA = colors.HexColor("#6B6F87")
BORDA = colors.HexColor("#DBDFE6")
FUNDO_ALTERNADO = colors.HexColor("#F5F6F8")


def _fmt(valor):
    if valor is None:
        return "—"
    if isinstance(valor, Decimal):
        valor = float(valor)
    return f"{valor:.2f}".replace(".", ",")


def _tabela_dados(linhas):
    """Pares rótulo/valor lado a lado. As células são Paragraph para quebrar linha em textos longos."""
    styles = getSampleStyleSheet()
    estilo_label = ParagraphStyle(
        "Label", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=9, textColor=CINZA, leading=11
    )
    estilo_valor = ParagraphStyle(
        "Valor", parent=styles["Normal"], fontSize=9, textColor=colors.black, leading=11
    )

    linhas_formatadas = []
    for linha in linhas:
        linha_formatada = []
        for i, texto in enumerate(linha):
            estilo = estilo_label if i % 2 == 0 else estilo_valor
            linha_formatada.append(Paragraph(str(texto), estilo))
        linhas_formatadas.append(linha_formatada)

    tabela = Table(linhas_formatadas, colWidths=[40 * mm, 50 * mm, 34 * mm, 56 * mm])
    tabela.setStyle(
        TableStyle(
            [
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LINEBELOW", (0, -1), (-1, -1), 0.5, BORDA),
            ]
        )
    )
    return tabela


def gerar_pdf_certificado(
    *,
    numero_certificado,
    calibracao,
    instrumento,
    procedimento,
    calibrador,
    medicoes,
    pontos_por_id,
    tecnico=None,
) -> bytes:
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        title=f"Certificado {numero_certificado}",
    )

    styles = getSampleStyleSheet()
    titulo_style = ParagraphStyle(
        "TituloCertificado", parent=styles["Title"], textColor=AZUL_MARINHO, fontSize=18, spaceAfter=4
    )
    subtitulo_style = ParagraphStyle(
        "Subtitulo", parent=styles["Normal"], textColor=CINZA, fontSize=10, spaceAfter=14
    )
    secao_style = ParagraphStyle(
        "Secao", parent=styles["Heading2"], textColor=AZUL_MARINHO, fontSize=12, spaceBefore=14, spaceAfter=6
    )

    story = [
        Paragraph("CERTIFICADO DE CALIBRAÇÃO", titulo_style),
        Paragraph(f"Nº {numero_certificado}  ·  UUID {calibracao.uuid}", subtitulo_style),
    ]

    story.append(Paragraph("Instrumento", secao_style))
    story.append(
        _tabela_dados(
            [
                ["TAG", instrumento.tag, "Fabricante", instrumento.fabricante],
                ["Modelo", instrumento.modelo, "Nº de série", instrumento.numero_serie],
                [
                    "Faixa",
                    f"{_fmt(instrumento.faixa_min)} a {_fmt(instrumento.faixa_max)} {instrumento.unidade}",
                    "Localização",
                    instrumento.localizacao or "—",
                ],
            ]
        )
    )

    story.append(Paragraph("Procedimento", secao_style))
    story.append(
        _tabela_dados(
            [["Código", f"{procedimento.codigo} (versão {procedimento.versao})", "Nome", procedimento.nome]]
        )
    )

    story.append(Paragraph("Calibrador utilizado", secao_style))
    story.append(
        _tabela_dados(
            [
                ["Código", calibrador.codigo, "Fabricante / Modelo", f"{calibrador.fabricante} {calibrador.modelo}"],
                [
                    "Certificado do calibrador",
                    calibrador.certificado_numero,
                    "Validade",
                    calibrador.validade.strftime("%d/%m/%Y"),
                ],
            ]
        )
    )

    story.append(Paragraph("Execução", secao_style))
    responsavel = tecnico.nome if tecnico else "Não identificado (sem login neste MVP)"
    story.append(
        _tabela_dados(
            [
                [
                    "Data da calibração",
                    calibracao.data_calibracao.strftime("%d/%m/%Y %H:%M"),
                    "Responsável",
                    responsavel,
                ]
            ]
        )
    )

    story.append(Paragraph("Medições", secao_style))
    story.append(
        Paragraph(
            "\"Antes\" = como o instrumento foi encontrado (antes do ajuste). "
            "\"Depois\" = como foi deixado após a calibração — é esta leitura que determina o resultado.",
            ParagraphStyle("NotaMedicoes", parent=styles["Normal"], textColor=CINZA, fontSize=8, spaceAfter=6),
        )
    )
    medicoes_ordenadas = sorted(medicoes, key=lambda m: pontos_por_id[m.ponto_procedimento_id].ordem)
    linhas = [["Ponto", "Nominal", "Antes", "Erro Ant.", "Depois", "Erro Dep.", "Toler.", "Result."]]
    for m in medicoes_ordenadas:
        linhas.append(
            [
                str(pontos_por_id[m.ponto_procedimento_id].ordem),
                f"{_fmt(m.valor_nominal)} {procedimento.unidade}",
                f"{_fmt(m.valor_medido_antes)} {procedimento.unidade}",
                _fmt(m.erro_antes),
                f"{_fmt(m.valor_medido_depois)} {procedimento.unidade}",
                _fmt(m.erro_depois),
                f"±{_fmt(m.tolerancia)}",
                m.resultado,
            ]
        )

    tabela_medicoes = Table(
        linhas,
        colWidths=[12 * mm, 22 * mm, 22 * mm, 18 * mm, 22 * mm, 18 * mm, 18 * mm, 22 * mm],
    )
    estilo = [
        ("BACKGROUND", (0, 0), (-1, 0), AZUL_MARINHO),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("GRID", (0, 0), (-1, -1), 0.5, BORDA),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, FUNDO_ALTERNADO]),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]
    # Só "Depois" (coluna 5) e "Result." (coluna 7) são coloridas; "Antes" é só registro.
    for i, m in enumerate(medicoes_ordenadas, start=1):
        cor = VERDE if m.resultado == "APROVADO" else VERMELHO
        estilo.append(("TEXTCOLOR", (5, i), (5, i), cor))
        estilo.append(("FONTNAME", (5, i), (5, i), "Helvetica-Bold"))
        estilo.append(("TEXTCOLOR", (7, i), (7, i), cor))
        estilo.append(("FONTNAME", (7, i), (7, i), "Helvetica-Bold"))
    tabela_medicoes.setStyle(TableStyle(estilo))
    story.append(tabela_medicoes)

    story.append(Spacer(1, 16))
    cor_resultado = VERDE if calibracao.resultado == "APROVADO" else VERMELHO
    resultado_style = ParagraphStyle(
        "Resultado",
        parent=styles["Title"],
        textColor=cor_resultado,
        fontSize=20,
        alignment=1,
        borderColor=cor_resultado,
        borderWidth=1.5,
        borderPadding=10,
    )
    story.append(Paragraph(f"RESULTADO FINAL: {calibracao.resultado}", resultado_style))

    story.append(Spacer(1, 20))
    rodape_style = ParagraphStyle("Rodape", parent=styles["Normal"], textColor=CINZA, fontSize=8)
    story.append(
        Paragraph(
            "Certificado gerado automaticamente a partir dos dados registrados no sistema de "
            "calibração. A rastreabilidade completa (calibração, instrumento, procedimento, "
            "calibrador e medições originais) é preservada no banco de dados.",
            rodape_style,
        )
    )

    doc.build(story)
    return buffer.getvalue()
