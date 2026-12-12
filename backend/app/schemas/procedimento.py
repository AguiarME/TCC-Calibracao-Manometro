from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class PontoProcedimentoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    ordem: int
    valor_nominal: Decimal
    tolerancia: Decimal


class ProcedimentoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    codigo: str
    versao: int
    nome: str
    tipo_instrumento: str
    faixa_min: Decimal
    faixa_max: Decimal
    unidade: str
    status: str
    data_criacao: datetime


class ProcedimentoComPontosOut(ProcedimentoOut):
    pontos: list[PontoProcedimentoOut] = []
