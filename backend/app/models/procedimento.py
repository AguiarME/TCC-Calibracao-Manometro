from sqlalchemy import Column, BigInteger, Integer, String, Numeric, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.types import BigIntegerPK
from app.models.base import Base


class Procedimento(Base):
    __tablename__ = "procedimentos"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    codigo = Column(String(50), nullable=False)
    versao = Column(Integer, nullable=False)
    nome = Column(String(150), nullable=False)
    tipo_instrumento = Column(String(50), nullable=False, default="MANOMETRO")
    faixa_min = Column(Numeric(18, 4), nullable=False)
    faixa_max = Column(Numeric(18, 4), nullable=False)
    unidade = Column(String(20), nullable=False)
    status = Column(String(20), nullable=False, default="ATIVO")
    data_criacao = Column(DateTime, nullable=False, server_default=func.now())

    pontos = relationship(
        "PontoProcedimento",
        back_populates="procedimento",
        order_by="PontoProcedimento.ordem",
    )


class PontoProcedimento(Base):
    __tablename__ = "pontos_procedimento"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    procedimento_id = Column(BigInteger, ForeignKey("procedimentos.id"), nullable=False)
    ordem = Column(Integer, nullable=False)
    valor_nominal = Column(Numeric(18, 4), nullable=False)
    tolerancia = Column(Numeric(18, 4), nullable=False)

    procedimento = relationship("Procedimento", back_populates="pontos")
