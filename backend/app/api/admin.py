"""
Carga de dados mestres (CSV) pelo próprio app.

A senha mestre é conferida aqui, no servidor, e nunca vai para o navegador.
Vem só da variável de ambiente ADMIN_UPLOAD_PASSWORD; sem ela, o upload fica
desabilitado. Não é login de usuário: protege só esta ação.
"""
import os
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.carga_real import NOMES_ARQUIVOS, executar_carga, linhas_de_texto
from app.database.connection import get_db

router = APIRouter(prefix="/admin", tags=["admin"])

ADMIN_UPLOAD_PASSWORD = os.getenv("ADMIN_UPLOAD_PASSWORD")


def _verificar_senha(senha: str):
    if not ADMIN_UPLOAD_PASSWORD:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Upload desabilitado: ADMIN_UPLOAD_PASSWORD não está definida no servidor.",
        )
    if senha != ADMIN_UPLOAD_PASSWORD:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Senha mestre incorreta."
        )


@router.post("/carga-dados-reais")
async def carga_dados_reais(
    senha: str = Form(...),
    instrumentos: Optional[UploadFile] = File(None),
    calibradores: Optional[UploadFile] = File(None),
    procedimentos: Optional[UploadFile] = File(None),
    pontos_procedimento: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
):
    """Recebe até 4 CSVs (formato de database/dados_reais/) e aplica a mesma carga de app/carga_real.py."""
    _verificar_senha(senha)

    arquivos_enviados = {
        "instrumentos.csv": instrumentos,
        "calibradores.csv": calibradores,
        "procedimentos.csv": procedimentos,
        "pontos_procedimento.csv": pontos_procedimento,
    }

    if all(arquivo is None for arquivo in arquivos_enviados.values()):
        raise HTTPException(status_code=400, detail="Envie pelo menos um arquivo CSV.")

    linhas_por_arquivo = {}
    for nome in NOMES_ARQUIVOS:
        arquivo = arquivos_enviados[nome]
        if arquivo is None:
            continue
        conteudo_bytes = await arquivo.read()
        try:
            conteudo_texto = conteudo_bytes.decode("utf-8-sig")
        except UnicodeDecodeError:
            raise HTTPException(
                status_code=400,
                detail=f"{nome}: não foi possível ler o arquivo como texto (CSV UTF-8 esperado).",
            )
        linhas_por_arquivo[nome] = linhas_de_texto(conteudo_texto)

    resultado = executar_carga(db, linhas_por_arquivo)
    return resultado
