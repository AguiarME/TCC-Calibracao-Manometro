from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.calibracao import Calibracao
from app.models.instrumento import Instrumento
from app.schemas.dashboard import DashboardResumoOut, UltimaCalibracaoOut
from app.services.status_calibracao_service import calcular_status_calibracao

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/resumo", response_model=DashboardResumoOut)
def resumo(db: Session = Depends(get_db)):
    """Instrumentos ativos calibrados x pendentes e as 10 últimas calibrações sincronizadas."""
    instrumentos = db.query(Instrumento).filter(Instrumento.status == "ATIVO").all()
    mapa_status = calcular_status_calibracao(db, [i.id for i in instrumentos])

    total = len(instrumentos)
    calibrados = sum(
        1 for i in instrumentos if mapa_status.get(i.id, {}).get("status_calibracao") == "CALIBRADO"
    )

    ultimas = (
        db.query(Calibracao, Instrumento.tag)
        .join(Instrumento, Instrumento.id == Calibracao.instrumento_id)
        .filter(Calibracao.status_sincronizacao == "SINCRONIZADO")
        .order_by(Calibracao.data_calibracao.desc())
        .limit(10)
        .all()
    )

    return DashboardResumoOut(
        total_instrumentos=total,
        total_calibrados=calibrados,
        total_pendentes=total - calibrados,
        ultimas_calibracoes=[
            UltimaCalibracaoOut(
                instrumento_tag=tag,
                data_calibracao=calibracao.data_calibracao,
                resultado=calibracao.resultado,
                uuid=calibracao.uuid,
            )
            for calibracao, tag in ultimas
        ],
    )
