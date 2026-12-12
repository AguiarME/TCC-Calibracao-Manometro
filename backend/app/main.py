"""
API do sistema de calibração de manômetros.

Variáveis de ambiente:
  DATABASE_URL           banco de dados (padrão: SQLite local de desenvolvimento)
  API_KEY                se definida, exige o cabeçalho X-API-Key em todos os
                         endpoints, exceto os de CAMINHOS_PUBLICOS
  ADMIN_UPLOAD_PASSWORD  senha mestre da carga de CSV (ver api/admin.py)
"""
import os
import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import admin, calibracoes, calibradores, certificados, dashboard, instrumentos, procedimentos
from app.database.connection import IS_SQLITE, engine

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("calibracao")

app = FastAPI(
    title="Sistema de Calibração de Manômetros",
    description="API do sistema de calibração de manômetros",
    version="0.8.0",
)

# CORS aberto: o PWA acessa a API por IP/porta diferentes, a partir do tablet.
# Restringir allow_origins ao endereço real antes de expor a API fora da rede interna.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

API_KEY = os.getenv("API_KEY")
CAMINHOS_PUBLICOS = {"/", "/health", "/docs", "/openapi.json", "/redoc"}


@app.middleware("http")
async def verificar_api_key(request: Request, call_next):
    if API_KEY and request.url.path not in CAMINHOS_PUBLICOS:
        if request.headers.get("X-API-Key") != API_KEY:
            return JSONResponse(
                status_code=401, content={"detail": "Chave de API ausente ou inválida."}
            )
    return await call_next(request)


app.include_router(instrumentos.router)
app.include_router(calibradores.router)
app.include_router(procedimentos.router)
app.include_router(calibracoes.router)
app.include_router(certificados.router)
app.include_router(admin.router)
app.include_router(dashboard.router)


@app.on_event("startup")
def on_startup():
    if IS_SQLITE:
        # SQLite (desenvolvimento): cria as tabelas a partir dos models.
        # No SQL Server as tabelas vêm de database/schema.sql.
        import app.models  # registra todos os models no metadata

        app.models.Base.metadata.create_all(bind=engine)
        logger.info("Modo desenvolvimento: tabelas garantidas em SQLite local (calibracao_dev.db).")
    else:
        logger.info("Conectado ao banco de produção configurado via DATABASE_URL.")

    if API_KEY:
        logger.info("Proteção por API_KEY ativada.")
    else:
        logger.warning("API_KEY não definida — endpoints sem proteção (ok para uso local/dev).")


@app.get("/", tags=["health"])
def raiz():
    return {"status": "ok", "servico": "calibracao-api", "fase": 8}


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}
