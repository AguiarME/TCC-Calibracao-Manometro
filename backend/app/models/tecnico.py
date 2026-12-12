from sqlalchemy import Column, String, DateTime
from sqlalchemy.sql import func

from app.database.types import BigIntegerPK
from app.models.base import Base


class Tecnico(Base):
    """Técnico responsável. Ainda sem login: tecnico_id na calibração é opcional."""

    __tablename__ = "tecnicos"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    nome = Column(String(150), nullable=False)
    identificador = Column(String(50), nullable=True)
    status = Column(String(20), nullable=False, default="ATIVO")
    data_criacao = Column(DateTime, nullable=False, server_default=func.now())
