from sqlalchemy import Column, String, Numeric, DateTime
from sqlalchemy.sql import func

from app.database.types import BigIntegerPK
from app.models.base import Base


class Instrumento(Base):
    __tablename__ = "instrumentos"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    tag = Column(String(50), nullable=False, unique=True)
    tipo = Column(String(50), nullable=False, default="MANOMETRO")
    fabricante = Column(String(100), nullable=False)
    modelo = Column(String(100), nullable=False)
    numero_serie = Column(String(100), nullable=False, unique=True)
    faixa_min = Column(Numeric(18, 4), nullable=False)
    faixa_max = Column(Numeric(18, 4), nullable=False)
    unidade = Column(String(20), nullable=False)
    localizacao = Column(String(150), nullable=True)
    status = Column(String(20), nullable=False, default="ATIVO")
    data_criacao = Column(DateTime, nullable=False, server_default=func.now())
