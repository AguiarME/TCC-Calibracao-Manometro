"""
Importa todos os modelos para que Base.metadata.create_all() os enxergue
(usado apenas no modo de desenvolvimento com SQLite — ver database/connection.py).
Em produção (SQL Server), as tabelas vêm de database/schema.sql.
"""
from app.models.base import Base  # noqa: F401
from app.models.instrumento import Instrumento  # noqa: F401
from app.models.calibrador import Calibrador  # noqa: F401
from app.models.procedimento import Procedimento, PontoProcedimento  # noqa: F401
from app.models.tecnico import Tecnico  # noqa: F401
from app.models.calibracao import Calibracao, Medicao  # noqa: F401
from app.models.sincronizacao import Sincronizacao  # noqa: F401
from app.models.certificado import Certificado  # noqa: F401
