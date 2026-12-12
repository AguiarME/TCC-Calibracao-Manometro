"""
Geração e armazenamento do certificado em PDF.

O PDF é gerado logo após uma calibração nova ser aceita (se falhar, a
calibração continua válida) e, sob demanda, em GET /certificados/{uuid}
caso o arquivo não exista. O uuid identifica a calibração porque é o que o
tablet tem à mão antes de o servidor atribuir um id interno.
"""
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from app.models.calibracao import Calibracao, Medicao
from app.models.calibrador import Calibrador
from app.models.certificado import Certificado
from app.models.instrumento import Instrumento
from app.models.procedimento import PontoProcedimento, Procedimento
from app.models.tecnico import Tecnico
from app.pdf.certificado_pdf import gerar_pdf_certificado

logger = logging.getLogger("calibracao")

# backend/storage/certificados/ (fora de app/: são arquivos gerados, não código)
STORAGE_DIR = Path(__file__).resolve().parent.parent.parent / "storage" / "certificados"


class CertificadoNaoEncontradoError(Exception):
    pass


def _numero_certificado(calibracao: Calibracao) -> str:
    ano = calibracao.data_calibracao.year
    return f"CERT-{ano}-{calibracao.id:06d}"


def _gerar_e_persistir(db: Session, calibracao: Calibracao, certificado_existente: Optional[Certificado]) -> Certificado:
    instrumento = db.get(Instrumento, calibracao.instrumento_id)
    procedimento = db.get(Procedimento, calibracao.procedimento_id)
    calibrador = db.get(Calibrador, calibracao.calibrador_id)
    tecnico = db.get(Tecnico, calibracao.tecnico_id) if calibracao.tecnico_id else None
    medicoes = db.query(Medicao).filter(Medicao.calibracao_id == calibracao.id).all()
    pontos = (
        db.query(PontoProcedimento)
        .filter(PontoProcedimento.procedimento_id == procedimento.id)
        .all()
    )
    pontos_por_id = {p.id: p for p in pontos}

    numero = certificado_existente.numero if certificado_existente else _numero_certificado(calibracao)
    caminho = STORAGE_DIR / f"{numero}.pdf"

    conteudo_pdf = gerar_pdf_certificado(
        numero_certificado=numero,
        calibracao=calibracao,
        instrumento=instrumento,
        procedimento=procedimento,
        calibrador=calibrador,
        medicoes=medicoes,
        pontos_por_id=pontos_por_id,
        tecnico=tecnico,
    )

    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    caminho.write_bytes(conteudo_pdf)

    if certificado_existente is None:
        certificado = Certificado(
            calibracao_id=calibracao.id,
            numero=numero,
            caminho_arquivo=str(caminho),
            data_geracao=datetime.now(timezone.utc),
        )
        db.add(certificado)
    else:
        certificado = certificado_existente
        certificado.caminho_arquivo = str(caminho)
        certificado.data_geracao = datetime.now(timezone.utc)

    db.commit()
    db.refresh(certificado)
    return certificado


def gerar_certificado_apos_sincronizacao(db: Session, calibracao: Calibracao) -> None:
    """Gera o PDF de uma calibração recém-criada. Erros são só registrados em log."""
    try:
        _gerar_e_persistir(db, calibracao, certificado_existente=None)
    except Exception:
        logger.exception(
            "Falha ao gerar certificado automaticamente para a calibração uuid=%s "
            "(será gerado sob demanda em GET /certificados/{uuid}).",
            calibracao.uuid,
        )


def obter_ou_gerar_certificado_por_uuid(db: Session, uuid_calibracao) -> Certificado:
    calibracao = db.query(Calibracao).filter(Calibracao.uuid == uuid_calibracao).first()
    if not calibracao:
        raise CertificadoNaoEncontradoError("Calibração não encontrada.")

    certificado = db.query(Certificado).filter(Certificado.calibracao_id == calibracao.id).first()

    if certificado and Path(certificado.caminho_arquivo).exists():
        return certificado

    return _gerar_e_persistir(db, calibracao, certificado_existente=certificado)
