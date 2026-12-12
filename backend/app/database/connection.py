"""
Conexão com o banco, definida por DATABASE_URL.

  Produção:     mssql+pyodbc://usuario:senha@servidor/CalibracaoDB?driver=ODBC+Driver+17+for+SQL+Server
  Desenvolvimento (variável ausente): SQLite em backend/calibracao_dev.db

Models e endpoints só usam tipos portáveis (ver database/types.py), então
trocar de banco não exige mudar código.
"""
import os

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

DEFAULT_SQLITE_URL = "sqlite:///./calibracao_dev.db"

DATABASE_URL = os.getenv("DATABASE_URL", DEFAULT_SQLITE_URL)
IS_SQLITE = DATABASE_URL.startswith("sqlite")

connect_args = {"check_same_thread": False} if IS_SQLITE else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def get_db():
    """Uma sessão por request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
