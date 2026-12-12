"""
Status de calibração do instrumento, calculado a partir do histórico.

CALIBRADO: a calibração APROVADA e SINCRONIZADA mais recente tem menos de
365 dias. PENDENTE: nunca calibrado, vencido ou última aprovada inexistente
(uma reprovada não conta). Calibrações ainda PENDENTES no tablet também não.
"""
from datetime import date, timedelta

from sqlalchemy import func

from app.models.calibracao import Calibracao

VALIDADE_DIAS = 365


def calcular_status_calibracao(db, instrumento_ids=None):
    """
    Devolve {instrumento_id: {"status_calibracao", "validade_calibracao"}} só
    para instrumentos com alguma calibração aprovada e sincronizada; quem não
    aparece no dicionário está PENDENTE. `instrumento_ids` restringe o cálculo.
    """
    query = (
        db.query(Calibracao.instrumento_id, func.max(Calibracao.data_calibracao))
        .filter(Calibracao.resultado == "APROVADO", Calibracao.status_sincronizacao == "SINCRONIZADO")
        .group_by(Calibracao.instrumento_id)
    )
    if instrumento_ids is not None:
        query = query.filter(Calibracao.instrumento_id.in_(instrumento_ids))

    hoje = date.today()
    mapa = {}
    for instrumento_id, ultima_data in query.all():
        data_calibracao = ultima_data.date() if hasattr(ultima_data, "date") else ultima_data
        validade = data_calibracao + timedelta(days=VALIDADE_DIAS)
        status = "CALIBRADO" if validade >= hoje else "PENDENTE"
        mapa[instrumento_id] = {"status_calibracao": status, "validade_calibracao": validade}

    return mapa
