from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.services.certificado_service import (
    CertificadoNaoEncontradoError,
    obter_ou_gerar_certificado_por_uuid,
)

router = APIRouter(prefix="/certificados", tags=["certificados"])


@router.get("/{uuid_calibracao}")
def obter_certificado(uuid_calibracao: UUID, db: Session = Depends(get_db)):
    """PDF do certificado da calibração (uuid do tablet); gera na hora se o arquivo não existir."""
    try:
        certificado = obter_ou_gerar_certificado_por_uuid(db, uuid_calibracao)
    except CertificadoNaoEncontradoError as erro:
        raise HTTPException(status_code=404, detail=str(erro))

    return FileResponse(
        certificado.caminho_arquivo,
        media_type="application/pdf",
        filename=f"{certificado.numero}.pdf",
    )
