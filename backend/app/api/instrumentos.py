from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.models.instrumento import Instrumento
from app.schemas.instrumento import InstrumentoOut, InstrumentoUpdate
from app.services.status_calibracao_service import calcular_status_calibracao

router = APIRouter(prefix="/instrumentos", tags=["instrumentos"])


def _com_status_calibracao(instrumento: Instrumento, mapa_status: dict) -> InstrumentoOut:
    info = mapa_status.get(instrumento.id, {})
    return InstrumentoOut.model_validate(instrumento).model_copy(
        update={
            "status_calibracao": info.get("status_calibracao", "PENDENTE"),
            "validade_calibracao": info.get("validade_calibracao"),
        }
    )


@router.get("", response_model=list[InstrumentoOut])
def listar_instrumentos(
    busca: Optional[str] = Query(
        default=None,
        description="Filtra por TAG ou número de série",
    ),
    db: Session = Depends(get_db),
):
    query = db.query(Instrumento).filter(Instrumento.status == "ATIVO")
    if busca:
        termo = f"%{busca.strip()}%"
        query = query.filter(
            or_(Instrumento.tag.ilike(termo), Instrumento.numero_serie.ilike(termo))
        )
    instrumentos = query.order_by(Instrumento.tag).all()

    mapa_status = calcular_status_calibracao(db, [i.id for i in instrumentos])
    return [_com_status_calibracao(i, mapa_status) for i in instrumentos]


@router.get("/{instrumento_id}", response_model=InstrumentoOut)
def obter_instrumento(instrumento_id: int, db: Session = Depends(get_db)):
    instrumento = db.get(Instrumento, instrumento_id)
    if not instrumento:
        raise HTTPException(status_code=404, detail="Instrumento não encontrado")
    mapa_status = calcular_status_calibracao(db, [instrumento_id])
    return _com_status_calibracao(instrumento, mapa_status)


@router.put("/{instrumento_id}", response_model=InstrumentoOut)
def atualizar_instrumento(instrumento_id: int, payload: InstrumentoUpdate, db: Session = Depends(get_db)):
    """
    Atualiza só os campos enviados. Calibrações já feitas não mudam: o tablet
    guarda uma cópia do instrumento no momento do serviço.
    """
    instrumento = db.get(Instrumento, instrumento_id)
    if not instrumento:
        raise HTTPException(status_code=404, detail="Instrumento não encontrado")

    dados = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not dados:
        raise HTTPException(status_code=400, detail="Nenhum campo para atualizar foi enviado.")

    if "faixa_min" in dados and "faixa_max" in dados and dados["faixa_max"] <= dados["faixa_min"]:
        raise HTTPException(status_code=400, detail="faixa_max precisa ser maior que faixa_min.")

    for campo, valor in dados.items():
        setattr(instrumento, campo, valor)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Já existe outro instrumento com essa TAG ou número de série.",
        )

    db.refresh(instrumento)
    mapa_status = calcular_status_calibracao(db, [instrumento_id])
    return _com_status_calibracao(instrumento, mapa_status)
