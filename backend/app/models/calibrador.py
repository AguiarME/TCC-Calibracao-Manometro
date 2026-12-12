from sqlalchemy import Column, String, Date, DateTime
from sqlalchemy.sql import func

from app.database.types import BigIntegerPK
from app.models.base import Base


class Calibrador(Base):
    __tablename__ = "calibradores"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    codigo = Column(String(50), nullable=False, unique=True)
    fabricante = Column(String(100), nullable=False)
    modelo = Column(String(100), nullable=False)
    numero_serie = Column(String(100), nullable=False)
    certificado_numero = Column(String(100), nullable=False)
    validade = Column(Date, nullable=False)
    status = Column(String(20), nullable=False, default="ATIVO")
    data_criacao = Column(DateTime, nullable=False, server_default=func.now())
