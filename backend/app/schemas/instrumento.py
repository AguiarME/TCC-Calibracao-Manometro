from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict


class InstrumentoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tag: str
    tipo: str
    fabricante: str
    modelo: str
    numero_serie: str
    faixa_min: Decimal
    faixa_max: Decimal
    unidade: str
    localizacao: Optional[str]
    status: str
    data_criacao: datetime

    # Calculados do histórico (services/status_calibracao_service.py); não são colunas.
    status_calibracao: str = "PENDENTE"
    validade_calibracao: Optional[date] = None


class InstrumentoUpdate(BaseModel):
    """Atualização parcial (PUT /instrumentos/{id}): só os campos enviados mudam."""

    tag: Optional[str] = None
    tipo: Optional[str] = None
    fabricante: Optional[str] = None
    modelo: Optional[str] = None
    numero_serie: Optional[str] = None
    faixa_min: Optional[Decimal] = None
    faixa_max: Optional[Decimal] = None
    unidade: Optional[str] = None
    localizacao: Optional[str] = None
    status: Optional[str] = None
