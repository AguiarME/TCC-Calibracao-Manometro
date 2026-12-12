"""
Dados de TESTE para o SQLite de desenvolvimento (equivalente ao database/seed.sql,
que é T-SQL). Nunca usar em produção.

Uso (a partir de backend/):  python -m app.seed_dev
"""
from datetime import date

import app.models as models
from app.database.connection import SessionLocal, engine, IS_SQLITE


def seed():
    if not IS_SQLITE:
        print("DATABASE_URL aponta para um banco que não é SQLite — abortando "
              "para não rodar dados de teste em um banco real.")
        return

    models.Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(models.Instrumento).count() > 0:
            print("Banco de desenvolvimento já contém dados. Nada a fazer.")
            return

        instrumento = models.Instrumento(
            tag="PG-034",
            tipo="MANOMETRO",
            fabricante="WIKA",
            modelo="Bourdon 213.53",
            numero_serie="SN-TESTE-0001",
            faixa_min=0,
            faixa_max=10,
            unidade="bar",
            localizacao="Área de Processo - TESTE",
            status="ATIVO",
        )
        calibrador = models.Calibrador(
            codigo="CAL-017",
            fabricante="Fluke",
            modelo="Fluke 719Pro",
            numero_serie="SN-CAL-TESTE-0001",
            certificado_numero="CERT-TESTE-2026-001",
            validade=date(2027, 1, 31),
            status="ATIVO",
        )
        procedimento = models.Procedimento(
            codigo="P001",
            versao=3,
            nome="Calibração de Manômetros 0-10 bar (TESTE)",
            tipo_instrumento="MANOMETRO",
            faixa_min=0,
            faixa_max=10,
            unidade="bar",
            status="ATIVO",
        )
        tecnico = models.Tecnico(
            nome="Técnico de Teste",
            identificador="TESTE-001",
            status="ATIVO",
        )

        db.add_all([instrumento, calibrador, procedimento, tecnico])
        db.flush()  # garante procedimento.id antes de criar os pontos

        pontos_nominais = [0, 2, 4, 6, 8, 10]
        for ordem, nominal in enumerate(pontos_nominais, start=1):
            db.add(
                models.PontoProcedimento(
                    procedimento_id=procedimento.id,
                    ordem=ordem,
                    valor_nominal=nominal,
                    tolerancia=0.10,
                )
            )

        db.commit()
        print("Dados de teste inseridos com sucesso no banco de desenvolvimento.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
