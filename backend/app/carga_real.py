"""
Carga dos dados reais (instrumentos, calibradores, procedimentos e pontos) a
partir de CSV — ver database/dados_reais/README.md.

Funciona como upsert: registro existente (mesma TAG, código etc.) é atualizado,
novo é criado, nada é apagado; pode rodar quantas vezes precisar. As funções
carregar_* recebem linhas já lidas, então servem tanto ao script quanto ao
upload pelo app (api/admin.py).

Uso:  cd backend && python -m app.carga_real
"""
import csv
import io
from datetime import datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

import app.models as models
from app.database.connection import SessionLocal, engine

CSV_DIR = Path(__file__).resolve().parent.parent.parent / "database" / "dados_reais"

NOMES_ARQUIVOS = [
    "instrumentos.csv",
    "calibradores.csv",
    "procedimentos.csv",
    "pontos_procedimento.csv",
]


class LinhaInvalidaError(Exception):
    pass


def _obrigatorio(linha, coluna, arquivo, numero_linha):
    valor = (linha.get(coluna) or "").strip()
    if not valor:
        raise LinhaInvalidaError(f"{arquivo}, linha {numero_linha}: coluna '{coluna}' está vazia.")
    return valor


def _decimal(linha, coluna, arquivo, numero_linha):
    texto = _obrigatorio(linha, coluna, arquivo, numero_linha)
    try:
        return Decimal(texto.replace(",", "."))
    except InvalidOperation:
        raise LinhaInvalidaError(
            f"{arquivo}, linha {numero_linha}: '{coluna}' = '{texto}' não é um número válido."
        )


def _inteiro(linha, coluna, arquivo, numero_linha):
    texto = _obrigatorio(linha, coluna, arquivo, numero_linha)
    try:
        return int(texto)
    except ValueError:
        raise LinhaInvalidaError(
            f"{arquivo}, linha {numero_linha}: '{coluna}' = '{texto}' não é um número inteiro válido."
        )


def _data(linha, coluna, arquivo, numero_linha):
    texto = _obrigatorio(linha, coluna, arquivo, numero_linha)
    try:
        return datetime.strptime(texto, "%Y-%m-%d").date()
    except ValueError:
        raise LinhaInvalidaError(
            f"{arquivo}, linha {numero_linha}: '{coluna}' = '{texto}' — use o formato AAAA-MM-DD."
        )


def linhas_de_arquivo(nome_arquivo):
    """Lê um CSV de database/dados_reais/."""
    caminho = CSV_DIR / nome_arquivo
    if not caminho.exists():
        print(f"  (arquivo {nome_arquivo} não encontrado em {CSV_DIR} — pulando)")
        return []
    with open(caminho, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def linhas_de_texto(conteudo: str):
    """Lê um CSV já em texto (upload pelo app)."""
    return list(csv.DictReader(io.StringIO(conteudo)))


def _gravar(db, modelo, chave, dados):
    """Atualiza o registro que bate com `chave` ou cria um novo. True se criou."""
    existente = db.query(modelo).filter_by(**chave).first()
    if existente:
        for campo, valor in dados.items():
            setattr(existente, campo, valor)
        return False
    db.add(modelo(**dados))
    return True


def carregar_instrumentos(db, linhas):
    criados = atualizados = 0
    erros = []
    for i, linha in enumerate(linhas, start=2):
        try:
            tag = _obrigatorio(linha, "tag", "instrumentos.csv", i)
            dados = dict(
                tag=tag,
                tipo=(linha.get("tipo") or "MANOMETRO").strip(),
                fabricante=_obrigatorio(linha, "fabricante", "instrumentos.csv", i),
                modelo=_obrigatorio(linha, "modelo", "instrumentos.csv", i),
                numero_serie=_obrigatorio(linha, "numero_serie", "instrumentos.csv", i),
                faixa_min=_decimal(linha, "faixa_min", "instrumentos.csv", i),
                faixa_max=_decimal(linha, "faixa_max", "instrumentos.csv", i),
                unidade=_obrigatorio(linha, "unidade", "instrumentos.csv", i),
                localizacao=(linha.get("localizacao") or "").strip() or None,
                status=(linha.get("status") or "ATIVO").strip(),
            )
        except LinhaInvalidaError as erro:
            erros.append(str(erro))
            continue

        if _gravar(db, models.Instrumento, {"tag": tag}, dados):
            criados += 1
        else:
            atualizados += 1

    db.commit()
    return criados, atualizados, erros


def carregar_calibradores(db, linhas):
    criados = atualizados = 0
    erros = []
    for i, linha in enumerate(linhas, start=2):
        try:
            codigo = _obrigatorio(linha, "codigo", "calibradores.csv", i)
            dados = dict(
                codigo=codigo,
                fabricante=_obrigatorio(linha, "fabricante", "calibradores.csv", i),
                modelo=_obrigatorio(linha, "modelo", "calibradores.csv", i),
                numero_serie=_obrigatorio(linha, "numero_serie", "calibradores.csv", i),
                certificado_numero=_obrigatorio(linha, "certificado_numero", "calibradores.csv", i),
                validade=_data(linha, "validade", "calibradores.csv", i),
                status=(linha.get("status") or "ATIVO").strip(),
            )
        except LinhaInvalidaError as erro:
            erros.append(str(erro))
            continue

        if _gravar(db, models.Calibrador, {"codigo": codigo}, dados):
            criados += 1
        else:
            atualizados += 1

    db.commit()
    return criados, atualizados, erros


def carregar_procedimentos(db, linhas):
    criados = atualizados = 0
    erros = []
    for i, linha in enumerate(linhas, start=2):
        try:
            codigo = _obrigatorio(linha, "codigo", "procedimentos.csv", i)
            versao = _inteiro(linha, "versao", "procedimentos.csv", i)
            dados = dict(
                codigo=codigo,
                versao=versao,
                nome=_obrigatorio(linha, "nome", "procedimentos.csv", i),
                tipo_instrumento=(linha.get("tipo_instrumento") or "MANOMETRO").strip(),
                faixa_min=_decimal(linha, "faixa_min", "procedimentos.csv", i),
                faixa_max=_decimal(linha, "faixa_max", "procedimentos.csv", i),
                unidade=_obrigatorio(linha, "unidade", "procedimentos.csv", i),
                status=(linha.get("status") or "ATIVO").strip(),
            )
        except LinhaInvalidaError as erro:
            erros.append(str(erro))
            continue

        if _gravar(db, models.Procedimento, {"codigo": codigo, "versao": versao}, dados):
            criados += 1
        else:
            atualizados += 1

    db.commit()
    return criados, atualizados, erros


def carregar_pontos(db, linhas):
    criados = atualizados = 0
    erros = []
    for i, linha in enumerate(linhas, start=2):
        try:
            proc_codigo = _obrigatorio(linha, "procedimento_codigo", "pontos_procedimento.csv", i)
            proc_versao = _inteiro(linha, "procedimento_versao", "pontos_procedimento.csv", i)
            ordem = _inteiro(linha, "ordem", "pontos_procedimento.csv", i)
            valor_nominal = _decimal(linha, "valor_nominal", "pontos_procedimento.csv", i)
            tolerancia = _decimal(linha, "tolerancia", "pontos_procedimento.csv", i)
        except LinhaInvalidaError as erro:
            erros.append(str(erro))
            continue

        procedimento = (
            db.query(models.Procedimento).filter_by(codigo=proc_codigo, versao=proc_versao).first()
        )
        if not procedimento:
            erros.append(
                f"pontos_procedimento.csv, linha {i}: procedimento {proc_codigo} v{proc_versao} "
                "não encontrado — cadastre-o em procedimentos.csv primeiro."
            )
            continue

        existente = (
            db.query(models.PontoProcedimento)
            .filter_by(procedimento_id=procedimento.id, ordem=ordem)
            .first()
        )
        if existente:
            existente.valor_nominal = valor_nominal
            existente.tolerancia = tolerancia
            atualizados += 1
        else:
            db.add(
                models.PontoProcedimento(
                    procedimento_id=procedimento.id,
                    ordem=ordem,
                    valor_nominal=valor_nominal,
                    tolerancia=tolerancia,
                )
            )
            criados += 1

    db.commit()
    return criados, atualizados, erros


CARREGADORES = {
    "instrumentos.csv": carregar_instrumentos,
    "calibradores.csv": carregar_calibradores,
    "procedimentos.csv": carregar_procedimentos,
    "pontos_procedimento.csv": carregar_pontos,
}


def executar_carga(db, linhas_por_arquivo: dict) -> dict:
    """
    Carrega os arquivos presentes em `linhas_por_arquivo` ({nome: linhas}) e
    devolve {nome: {"criados", "atualizados", "erros"}}. A ordem é fixa porque
    os pontos dependem dos procedimentos já existirem.
    """
    resultado = {}
    for nome in NOMES_ARQUIVOS:
        linhas = linhas_por_arquivo.get(nome)
        if linhas is None:
            continue
        criados, atualizados, erros = CARREGADORES[nome](db, linhas)
        resultado[nome] = {"criados": criados, "atualizados": atualizados, "erros": erros}
    return resultado


def main():
    models.Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        print(f"Lendo CSVs de: {CSV_DIR}\n")
        linhas_por_arquivo = {nome: linhas_de_arquivo(nome) for nome in NOMES_ARQUIVOS}
        resultado = executar_carga(db, linhas_por_arquivo)
    finally:
        db.close()

    todos_erros = []
    for nome, info in resultado.items():
        print(f"{nome}: {info['criados']} criado(s), {info['atualizados']} atualizado(s).")
        todos_erros += info["erros"]

    if todos_erros:
        print(f"\n{len(todos_erros)} linha(s) com problema — não foram carregadas:")
        for erro in todos_erros:
            print(f"  - {erro}")
    else:
        print("\nCarga concluída sem erros.")


if __name__ == "__main__":
    main()
