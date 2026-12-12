from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel


class UltimaCalibracaoOut(BaseModel):
    instrumento_tag: str
    data_calibracao: datetime
    resultado: Optional[str]
    uuid: UUID


class DashboardResumoOut(BaseModel):
    total_instrumentos: int
    total_calibrados: int
    total_pendentes: int
    ultimas_calibracoes: List[UltimaCalibracaoOut]
