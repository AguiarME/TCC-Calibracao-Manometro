from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class CalibradorOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    codigo: str
    fabricante: str
    modelo: str
    numero_serie: str
    certificado_numero: str
    validade: date
    status: str
    data_criacao: datetime
