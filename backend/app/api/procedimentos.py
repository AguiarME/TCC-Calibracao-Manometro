from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.procedimento import PontoProcedimento, Procedimento
from app.schemas.procedimento import PontoProcedimentoOut, ProcedimentoOut

router = APIRouter(prefix="/procedimentos", tags=["procedimentos"])


@router.get("", response_model=list[ProcedimentoOut])
def listar_procedimentos(
    tipo_instrumento: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(Procedimento).filter(Procedimento.status == "ATIVO")
    if tipo_instrumento:
        query = query.filter(Procedimento.tipo_instrumento == tipo_instrumento)
    return query.order_by(Procedimento.codigo, Procedimento.versao.desc()).all()


@router.get("/{procedimento_id}", response_model=ProcedimentoOut)
def obter_procedimento(procedimento_id: int, db: Session = Depends(get_db)):
    procedimento = db.get(Procedimento, procedimento_id)
    if not procedimento:
        raise HTTPException(status_code=404, detail="Procedimento não encontrado")
    return procedimento


@router.get("/{procedimento_id}/pontos", response_model=list[PontoProcedimentoOut])
def listar_pontos_procedimento(procedimento_id: int, db: Session = Depends(get_db)):
    procedimento = db.get(Procedimento, procedimento_id)
    if not procedimento:
        raise HTTPException(status_code=404, detail="Procedimento não encontrado")
    return (
        db.query(PontoProcedimento)
        .filter(PontoProcedimento.procedimento_id == procedimento_id)
        .order_by(PontoProcedimento.ordem)
        .all()
    )
