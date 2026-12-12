# Backend — Fases 1 a 8

API REST em FastAPI: cadastros base, persistência de calibrações
(idempotente, recalculada no servidor), e geração de certificado PDF.

## Decisão de arquitetura: banco de dados

O ambiente onde este projeto foi gerado não tem acesso a uma instância SQL
Server. Para não travar o desenvolvimento, a conexão é controlada pela
variável de ambiente `DATABASE_URL`:

- **Sem `DATABASE_URL` definida** → usa SQLite local (`calibracao_dev.db`),
  criado automaticamente. **Isso é só para desenvolvimento/teste.**
- **Com `DATABASE_URL` apontando para SQL Server** → usa o SQL Server real,
  com as tabelas de `database/schema.sql`.

O código de negócio (models, endpoints) é o mesmo nos dois casos — só o
tipo de UUID (`app/database/types.py`) trata a diferença entre os dois
bancos. Isso significa que dá pra validar toda a lógica da API agora, e
trocar para SQL Server depois só ajustando uma variável de ambiente,
sem reescrever nada.

## Proteção opcional por API_KEY

Se a variável de ambiente `API_KEY` estiver definida, todo endpoint
(exceto `/`, `/health`, `/docs`, `/openapi.json`, `/redoc`) passa a
exigir o cabeçalho `X-API-Key`. Sem essa variável (uso local/VPN),
nada muda. Isso existe para o cenário de publicar a API fora da rede
interna (ex: Azure) — ver `docs/deploy-azure.md`.

## Senha mestre para carregar dados reais pelo app

O endpoint `POST /admin/carga-dados-reais` (usado pelo link "Carregar
dados reais (admin)" na tela inicial do frontend) exige uma senha,
conferida no servidor — nunca no navegador. Variável de ambiente:

```bash
export ADMIN_UPLOAD_PASSWORD="sua-senha-aqui"
```

Sem essa variável definida, o upload pelo app fica desabilitado (o
servidor responde 503); não existe senha padrão no código. No Windows
(PowerShell), antes de subir a API: `$env:ADMIN_UPLOAD_PASSWORD="sua-senha"`.
Isso não é login de usuário (o documento original pede para não ter
login) — é só uma trava para essa ação administrativa específica, sem
contas nem sessões.

## Instalação offline (VM sem acesso à internet)

Se você estiver rodando em uma máquina sem internet: baixe os pacotes
como arquivos `.whl` em uma máquina COM internet primeiro, ajustando
`--python-version`/`--abi` para a versão de Python da máquina de
destino (ex: `3.13`/`cp313`, ou `3.9`/`cp39`):

```powershell
python -m pip download -r requirements.txt -d wheels_offline --platform win_amd64 --python-version 3.13 --implementation cp --abi cp313 --only-binary=:all:
```

Copie a pasta `wheels_offline` para a VM (rede/RDP/pendrive) e instale
sem tocar na internet:

```powershell
python -m pip install --no-index --find-links=wheels_offline -r requirements.txt
```

`greenlet`, `pyodbc` e `reportlab` ficaram sem versão fixa de propósito
no `requirements.txt` — uma versão exata já quebrou ao mudar de Python
3.9 para 3.13 por falta de wheel pronto. Se algum outro pacote falhar
especificamente, o erro do pip mostra as versões disponíveis; ajuste o
`requirements.txt` para uma delas.

A extensão Python do VS Code também precisa ser instalada offline:
baixe o `.vsix` em marketplace.visualstudio.com/items?itemName=ms-python.python
numa máquina com internet, copie para a VM, e no VS Code use
Extensões → "..." → **"Install from VSIX..."**.

## Como rodar (desenvolvimento local, com SQLite)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# popula o banco de desenvolvimento com os dados de teste
python -m app.seed_dev

# sobe a API
uvicorn app.main:app --reload
```

A API sobe em `http://localhost:8000`.
Documentação automática (Swagger): `http://localhost:8000/docs`.

Para aceitar conexões de outros dispositivos (tablet, outra máquina na
rede/VPN), use `--host 0.0.0.0` em vez do padrão.

## Como rodar apontando para o SQL Server real

```bash
export DATABASE_URL="mssql+pyodbc://usuario:senha@servidor/CalibracaoDB?driver=ODBC+Driver+17+for+SQL+Server"
```

Antes disso, rode manualmente no SQL Server:

```bash
sqlcmd -S servidor -d CalibracaoDB -i ../database/schema.sql
sqlcmd -S servidor -d CalibracaoDB -i ../database/seed.sql   # opcional, dados de teste
```

Requer o driver ODBC do SQL Server instalado no sistema operacional
(não é um pacote Python — é um driver do SO).

## Como testar

Com a API rodando (SQLite ou SQL Server), verifique os cadastros base:

```bash
curl http://localhost:8000/health

curl http://localhost:8000/instrumentos
curl "http://localhost:8000/instrumentos?busca=PG-034"
curl http://localhost:8000/instrumentos/1

curl http://localhost:8000/calibradores
curl http://localhost:8000/procedimentos
curl http://localhost:8000/procedimentos/1/pontos
```

Esperado: o instrumento `PG-034`, o calibrador `CAL-017` e o procedimento
`P001 v3` (com 6 pontos, 0 a 10 bar) — os mesmos dados de
`database/seed.sql`.

### Testando `POST /calibracoes` e o certificado (Fases 4 e 8)

Pelo `/docs`, em `POST /calibracoes`, envie um corpo como:

```json
{
  "uuid": "11111111-1111-1111-1111-111111111111",
  "instrumento_id": 1,
  "procedimento_id": 1,
  "calibrador_id": 1,
  "data_calibracao": "2026-08-24T10:00:00",
  "medicoes": [
    {"ponto_procedimento_id": 1, "valor_medido_antes": 0.05, "valor_medido_depois": 0.02},
    {"ponto_procedimento_id": 2, "valor_medido_antes": 2.10, "valor_medido_depois": 2.03},
    {"ponto_procedimento_id": 3, "valor_medido_antes": 4.15, "valor_medido_depois": 4.01},
    {"ponto_procedimento_id": 4, "valor_medido_antes": 6.08, "valor_medido_depois": 6.03},
    {"ponto_procedimento_id": 5, "valor_medido_antes": 8.20, "valor_medido_depois": 8.02},
    {"ponto_procedimento_id": 6, "valor_medido_antes": 10.09, "valor_medido_depois": 10.03}
  ]
}
```

(os `ponto_procedimento_id` são os `id` retornados por
`GET /procedimentos/1/pontos` — confira antes, podem não ser 1–6 exatos
dependendo de quantas vezes o banco de teste foi recriado.)

Deve responder `201` com `resultado: "APROVADO"`. Reenviar o mesmo
`uuid` de novo deve retornar o mesmo registro, sem criar duplicata
(idempotência).

Depois, abra no navegador:
```
http://localhost:8000/certificados/11111111-1111-1111-1111-111111111111
```
Deve baixar/exibir um PDF com os dados da calibração. O arquivo também
fica salvo em `backend/storage/certificados/`.

## Estrutura

```text
backend/
├── app/
│   ├── main.py                # app FastAPI, monta os routers, proteção API_KEY opcional
│   ├── api/                   # endpoints (1 arquivo por recurso)
│   ├── models/                # SQLAlchemy ORM (espelha database/schema.sql)
│   ├── schemas/                # Pydantic (formato de entrada/saída da API)
│   ├── database/
│   │   ├── connection.py      # engine/sessão, escolhe SQLite ou SQL Server
│   │   └── types.py           # tipo GUID e chave primária portáveis entre os dois bancos
│   ├── services/
│   │   ├── calibracao_service.py    # validação + recálculo servidor-side + idempotência (Fase 4)
│   │   └── certificado_service.py   # gera/regenera o PDF sob demanda (Fase 8)
│   ├── pdf/
│   │   └── certificado_pdf.py       # layout do certificado (reportlab)
│   └── seed_dev.py            # popula o SQLite de desenvolvimento
├── storage/certificados/      # PDFs gerados (não versionado — ver .gitignore)
└── requirements.txt
```

## O que NÃO está implementado ainda (de propósito)

- Qualquer coisa de frontend/PWA/offline (isso é responsabilidade do
  `frontend/` — ver `frontend/README.md`)
- Testes automatizados de ponta a ponta (Fase 9)

