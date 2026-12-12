"""
Regras para registrar uma calibração recebida do tablet.

O servidor é a autoridade: recebe só as leituras de cada ponto e recalcula
erro, tolerância e resultado a partir do procedimento gravado no banco.
"""
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.calibracao import Calibracao, Medicao
from app.models.calibrador import Calibrador
from app.models.instrumento import Instrumento
from app.models.procedimento import PontoProcedimento, Procedimento
from app.models.sincronizacao import Sincronizacao
from app.schemas.calibracao import CalibracaoIn
from app.services.certificado_service import gerar_certificado_apos_sincronizacao


class ValidacaoCalibracaoError(Exception):
    """Erro de validação de negócio — vira HTTP 400 no endpoint."""


def obter_calibracao_existente(db: Session, uuid_calibracao):
    return db.query(Calibracao).filter(Calibracao.uuid == uuid_calibracao).first()


def _validar_instrumento(db: Session, instrumento_id: int) -> Instrumento:
    instrumento = db.get(Instrumento, instrumento_id)
    if not instrumento:
        raise ValidacaoCalibracaoError("Instrumento não encontrado.")
    if instrumento.status != "ATIVO":
        raise ValidacaoCalibracaoError("Instrumento inativo.")
    return instrumento


def _validar_procedimento(db: Session, procedimento_id: int) -> Procedimento:
    procedimento = db.get(Procedimento, procedimento_id)
    if not procedimento:
        raise ValidacaoCalibracaoError("Procedimento não encontrado.")
    if procedimento.status != "ATIVO":
        raise ValidacaoCalibracaoError("Procedimento obsoleto — não pode ser usado em novas calibrações.")
    return procedimento


def _validar_calibrador(db: Session, calibrador_id: int) -> Calibrador:
    calibrador = db.get(Calibrador, calibrador_id)
    if not calibrador:
        raise ValidacaoCalibracaoError("Calibrador não encontrado.")
    if calibrador.status != "ATIVO":
        raise ValidacaoCalibracaoError(f"Calibrador {calibrador.codigo} inativo.")
    if calibrador.validade < date.today():
        raise ValidacaoCalibracaoError(
            f"Calibrador {calibrador.codigo} com certificado vencido em "
            f"{calibrador.validade.strftime('%d/%m/%Y')}."
        )
    return calibrador


def _validar_e_obter_pontos(db: Session, procedimento_id: int, medicoes_in):
    pontos = (
        db.query(PontoProcedimento)
        .filter(PontoProcedimento.procedimento_id == procedimento_id)
        .all()
    )
    pontos_por_id = {p.id: p for p in pontos}

    ids_enviados = {m.ponto_procedimento_id for m in medicoes_in}
    ids_esperados = set(pontos_por_id.keys())

    if ids_enviados != ids_esperados:
        raise ValidacaoCalibracaoError(
            "As medições enviadas não correspondem aos pontos do procedimento "
            "(faltando, sobrando ou de outro procedimento/versão)."
        )

    return pontos_por_id


def _calcular_medicao(ponto: PontoProcedimento, valor_medido_antes: Decimal, valor_medido_depois: Decimal):
    """Só a leitura "depois" decide APROVADO/REPROVADO; a "antes" é registro."""
    nominal = ponto.valor_nominal
    tolerancia = ponto.tolerancia
    erro_antes = valor_medido_antes - nominal
    erro_depois = valor_medido_depois - nominal
    resultado = "APROVADO" if abs(erro_depois) <= tolerancia else "REPROVADO"
    return erro_antes, erro_depois, resultado


def processar_calibracao(db: Session, payload: CalibracaoIn) -> Calibracao:
    """
    Idempotente pelo uuid: se a calibração já existe, devolve a existente e
    registra a tentativa como DUPLICADO no log de sincronizações.
    """
    existente = obter_calibracao_existente(db, payload.uuid)
    if existente:
        db.add(
            Sincronizacao(
                uuid=payload.uuid,
                status="DUPLICADO",
                data_sincronizacao=datetime.now(timezone.utc),
            )
        )
        db.commit()
        return existente

    try:
        _validar_instrumento(db, payload.instrumento_id)
        procedimento = _validar_procedimento(db, payload.procedimento_id)
        _validar_calibrador(db, payload.calibrador_id)
        pontos_por_id = _validar_e_obter_pontos(db, procedimento.id, payload.medicoes)
    except ValidacaoCalibracaoError as erro:
        db.add(
            Sincronizacao(
                uuid=payload.uuid,
                status="ERRO",
                mensagem_erro=str(erro),
                data_sincronizacao=datetime.now(timezone.utc),
            )
        )
        db.commit()
        raise

    calibracao = Calibracao(
        uuid=payload.uuid,
        instrumento_id=payload.instrumento_id,
        tecnico_id=payload.tecnico_id,
        procedimento_id=payload.procedimento_id,
        calibrador_id=payload.calibrador_id,
        data_calibracao=payload.data_calibracao,
        status="CONCLUIDA",
        # Aceita aqui, a calibração já está sincronizada (vem direto ou da fila do tablet).
        status_sincronizacao="SINCRONIZADO",
        data_sincronizacao=datetime.now(timezone.utc),
    )
    db.add(calibracao)
    db.flush()  # garante calibracao.id antes de criar as medições

    algum_reprovado = False
    for medicao_in in payload.medicoes:
        ponto = pontos_por_id[medicao_in.ponto_procedimento_id]
        erro_antes, erro_depois, resultado_ponto = _calcular_medicao(
            ponto, medicao_in.valor_medido_antes, medicao_in.valor_medido_depois
        )
        if resultado_ponto == "REPROVADO":
            algum_reprovado = True

        db.add(
            Medicao(
                calibracao_id=calibracao.id,
                ponto_procedimento_id=ponto.id,
                valor_nominal=ponto.valor_nominal,
                valor_medido_antes=medicao_in.valor_medido_antes,
                erro_antes=erro_antes,
                valor_medido_depois=medicao_in.valor_medido_depois,
                erro_depois=erro_depois,
                tolerancia=ponto.tolerancia,
                resultado=resultado_ponto,
            )
        )

    calibracao.resultado = "REPROVADO" if algum_reprovado else "APROVADO"

    db.add(
        Sincronizacao(
            uuid=payload.uuid,
            status="PROCESSADO",
            data_sincronizacao=datetime.now(timezone.utc),
        )
    )

    db.commit()
    db.refresh(calibracao)

    # Se o PDF falhar, a calibração continua válida; ele é gerado depois, sob
    # demanda, em GET /certificados/{uuid}.
    gerar_certificado_apos_sincronizacao(db, calibracao)

    return calibracao
