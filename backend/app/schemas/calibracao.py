from datetime import datetime
from decimal import Decimal
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class MedicaoIn(BaseModel):
    """
    Leituras de um ponto: "antes" (como encontrado) e "depois" (como deixado).
    Nominal, tolerância, erro e resultado nunca vêm do cliente; o servidor os
    recalcula a partir do procedimento (services/calibracao_service.py).
    """

    ponto_procedimento_id: int
    valor_medido_antes: Decimal
    valor_medido_depois: Decimal


class CalibracaoIn(BaseModel):
    """Calibração enviada pelo tablet. O uuid é gerado lá e garante a idempotência."""

    uuid: UUID
    instrumento_id: int
    procedimento_id: int
    calibrador_id: int
    tecnico_id: Optional[int] = None
    data_calibracao: datetime
    medicoes: List[MedicaoIn] = Field(min_length=1)


class MedicaoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ponto_procedimento_id: int
    valor_nominal: Decimal
    valor_medido_antes: Decimal
    erro_antes: Decimal
    valor_medido_depois: Decimal
    erro_depois: Decimal
    tolerancia: Decimal
    resultado: str


class CalibracaoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    uuid: UUID
    instrumento_id: int
    procedimento_id: int
    calibrador_id: int
    tecnico_id: Optional[int]
    data_calibracao: datetime
    resultado: Optional[str]
    status: str
    status_sincronizacao: str
    data_criacao: datetime
    data_sincronizacao: Optional[datetime]
    medicoes: List[MedicaoOut] = []


class CalibracaoResumoOut(BaseModel):
    """Formato enxuto da listagem de histórico."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    uuid: UUID
    instrumento_id: int
    instrumento_tag: Optional[str] = None
    data_calibracao: datetime
    resultado: Optional[str]
    status_sincronizacao: str
