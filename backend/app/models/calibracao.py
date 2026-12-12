from sqlalchemy import Column, BigInteger, String, Numeric, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database.types import GUID, BigIntegerPK
from app.models.base import Base


class Calibracao(Base):
    __tablename__ = "calibracoes"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    uuid = Column(GUID(), nullable=False, unique=True)  # gerado no tablet — base da idempotência
    instrumento_id = Column(BigInteger, ForeignKey("instrumentos.id"), nullable=False)
    tecnico_id = Column(BigInteger, ForeignKey("tecnicos.id"), nullable=True)
    procedimento_id = Column(BigInteger, ForeignKey("procedimentos.id"), nullable=False)
    calibrador_id = Column(BigInteger, ForeignKey("calibradores.id"), nullable=False)
    data_calibracao = Column(DateTime, nullable=False)
    resultado = Column(String(20), nullable=True)  # APROVADO / REPROVADO — calculado no servidor
    status = Column(String(20), nullable=False, default="CONCLUIDA")
    status_sincronizacao = Column(String(20), nullable=False, default="PENDENTE")
    data_criacao = Column(DateTime, nullable=False, server_default=func.now())
    data_sincronizacao = Column(DateTime, nullable=True)

    medicoes = relationship("Medicao", back_populates="calibracao")


class Medicao(Base):
    __tablename__ = "medicoes"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    calibracao_id = Column(BigInteger, ForeignKey("calibracoes.id"), nullable=False)
    ponto_procedimento_id = Column(BigInteger, ForeignKey("pontos_procedimento.id"), nullable=False)
    valor_nominal = Column(Numeric(18, 4), nullable=False)
    # Leitura "como encontrado" — só registro/rastreabilidade, não afeta o resultado.
    valor_medido_antes = Column(Numeric(18, 4), nullable=False)
    erro_antes = Column(Numeric(18, 4), nullable=False)
    # Leitura "como deixado" — é esta que determina o resultado.
    valor_medido_depois = Column(Numeric(18, 4), nullable=False)
    erro_depois = Column(Numeric(18, 4), nullable=False)  # sempre recalculado no servidor
    tolerancia = Column(Numeric(18, 4), nullable=False)
    resultado = Column(String(20), nullable=False)  # APROVADO / REPROVADO — baseado só em erro_depois

    calibracao = relationship("Calibracao", back_populates="medicoes")
