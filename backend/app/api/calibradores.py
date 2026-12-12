from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.calibrador import Calibrador
from app.schemas.calibrador import CalibradorOut

router = APIRouter(prefix="/calibradores", tags=["calibradores"])


@router.get("", response_model=list[CalibradorOut])
def listar_calibradores(db: Session = Depends(get_db)):
    return (
        db.query(Calibrador)
        .filter(Calibrador.status == "ATIVO")
        .order_by(Calibrador.codigo)
        .all()
    )


@router.get("/{calibrador_id}", response_model=CalibradorOut)
def obter_calibrador(calibrador_id: int, db: Session = Depends(get_db)):
    calibrador = db.get(Calibrador, calibrador_id)
    if not calibrador:
        raise HTTPException(status_code=404, detail="Calibrador não encontrado")
    return calibrador
