from sqlalchemy import Column, String, DateTime
from sqlalchemy.sql import func

from app.database.types import GUID
from app.database.types import BigIntegerPK
from app.models.base import Base


class Sincronizacao(Base):
    """Log de auditoria de cada tentativa de sincronização recebida."""

    __tablename__ = "sincronizacoes"

    id = Column(BigIntegerPK, primary_key=True, autoincrement=True)
    uuid = Column(GUID(), nullable=False)  # uuid da calibração
    data_criacao = Column(DateTime, nullable=False, server_default=func.now())
    data_sincronizacao = Column(DateTime, nullable=True)
    status = Column(String(20), nullable=False)  # RECEBIDO, PROCESSADO, ERRO, DUPLICADO
    hash = Column(String(64), nullable=True)
    mensagem_erro = Column(String(500), nullable=True)
