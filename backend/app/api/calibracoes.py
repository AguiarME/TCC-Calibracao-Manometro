from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.calibracao import Calibracao
from app.models.instrumento import Instrumento
from app.schemas.calibracao import CalibracaoIn, CalibracaoOut, CalibracaoResumoOut
from app.services.calibracao_service import ValidacaoCalibracaoError, processar_calibracao

router = APIRouter(prefix="/calibracoes", tags=["calibracoes"])


@router.post("", response_model=CalibracaoOut, status_code=status.HTTP_201_CREATED)
def criar_calibracao(payload: CalibracaoIn, db: Session = Depends(get_db)):
    try:
        calibracao = processar_calibracao(db, payload)
    except ValidacaoCalibracaoError as erro:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(erro))
    return calibracao


@router.get("", response_model=list[CalibracaoResumoOut])
def listar_calibracoes(db: Session = Depends(get_db)):
    calibracoes = (
        db.query(Calibracao)
        .order_by(Calibracao.data_calibracao.desc())
        .limit(100)
        .all()
    )

    instrumento_ids = {c.instrumento_id for c in calibracoes}
    tags_por_id = {}
    if instrumento_ids:
        instrumentos = db.query(Instrumento).filter(Instrumento.id.in_(instrumento_ids)).all()
        tags_por_id = {i.id: i.tag for i in instrumentos}

    return [
        CalibracaoResumoOut(
            id=c.id,
            uuid=c.uuid,
            instrumento_id=c.instrumento_id,
            instrumento_tag=tags_por_id.get(c.instrumento_id),
            data_calibracao=c.data_calibracao,
            resultado=c.resultado,
            status_sincronizacao=c.status_sincronizacao,
        )
        for c in calibracoes
    ]


@router.get("/{calibracao_id}", response_model=CalibracaoOut)
def obter_calibracao(calibracao_id: int, db: Session = Depends(get_db)):
    calibracao = db.get(Calibracao, calibracao_id)
    if not calibracao:
        raise HTTPException(status_code=404, detail="Calibração não encontrada")
    return calibracao
