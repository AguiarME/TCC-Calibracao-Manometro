from sqlalchemy import Column, BigInteger, String, DateTime, ForeignKey

from app.database.types import BigIntegerPK
from app.models.base import Base


class Certificado(Base):
    """Registro do PDF gerado para uma calibração (um por calibração)."""

    __tablename__ = "certificados"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    calibracao_id = Column(BigInteger, ForeignKey("calibracoes.id"), nullable=False, unique=True)
    numero = Column(String(50), nullable=False, unique=True)
    caminho_arquivo = Column(String(300), nullable=True)
    data_geracao = Column(DateTime, nullable=True)
