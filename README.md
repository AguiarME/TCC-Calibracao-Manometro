# Sistema de Calibração de Manômetros

Aplicativo web progressivo (PWA) para técnicos de instrumentação calibrarem
manômetros em campo, em um tablet, **mesmo sem conexão de rede**. As
calibrações ficam guardadas no próprio dispositivo e são enviadas ao servidor
automaticamente quando a conexão volta. O servidor valida, recalcula e
registra tudo, e gera o certificado de calibração em PDF.

> Projeto desenvolvido como Trabalho de Conclusão de Curso em Engenharia de
> Software (UNINTER). Todos os dados de exemplo deste repositório são
> fictícios.

## Problema

Calibrações de manômetros costumam ser feitas em áreas industriais onde a rede
é instável ou inexistente, e os registros em papel ou planilha são sujeitos a
erros de cálculo, perda de dados e falta de rastreabilidade. O sistema busca
resolver isso com registro digital offline, cálculo automático do erro e da
situação (aprovado/reprovado) e certificado gerado a partir dos dados
validados.

## Funcionalidades

- Busca de instrumentos por TAG ou número de série.
- Seleção do procedimento de calibração, filtrado pela compatibilidade com a
  faixa de medição do instrumento.
- Seleção do calibrador, com bloqueio de calibradores vencidos.
- Duas leituras por ponto de medição: **antes** (como o instrumento foi
  encontrado) e **depois** (após o ajuste). Apenas a leitura de depois define
  o resultado; a de antes fica registrada para rastreabilidade.
- Cálculo de erro, tolerância e situação por ponto, em tempo real, e resultado
  final não editável.
- Funcionamento offline: dados mestres e calibrações pendentes ficam no
  IndexedDB do tablet.
- Sincronização automática e idempotente (identificador único por calibração),
  com nova tentativa em falhas de rede.
- Recálculo completo no servidor, que não confia nos valores enviados pelo
  cliente.
- Certificado em PDF com dados do instrumento, procedimento, calibrador,
  leituras antes/depois, erro, tolerância e resultado por ponto.
- Situação do instrumento calculada: *calibrado* somente se a última calibração
  foi aprovada, sincronizada e tem menos de 365 dias; caso contrário,
  *pendente*.
- Painel inicial com resumo, edição de dados do instrumento e carga de dados
  por arquivos CSV (protegida por senha administrativa).

## Tecnologias

| Camada | Tecnologias |
|---|---|
| Frontend | HTML, CSS e JavaScript puros; IndexedDB; Service Worker; Web App Manifest |
| Backend | Python, FastAPI, SQLAlchemy 2, Pydantic v2, ReportLab |
| Banco de dados | SQLite (desenvolvimento) e SQL Server (produção prevista), selecionados por `DATABASE_URL` |

O frontend não usa bibliotecas externas nem depende de internet para
funcionar.

## Arquitetura

```text
 Tablet (PWA)                                   Servidor
┌──────────────────────────┐                   ┌─────────────────────────────┐
│ Interface (HTML/CSS/JS)  │                   │ API REST (FastAPI)          │
│ Service Worker (cache)   │   HTTP / JSON     │  ├─ validação e recálculo   │
│ IndexedDB                │ ────────────────▶ │  ├─ idempotência por UUID   │
│  ├─ dados mestres        │  sincronização    │  ├─ geração do PDF          │
│  └─ calibrações locais   │ ◀──────────────── │  └─ SQLAlchemy ─▶ SQLite /  │
│     (PENDENTE → SINCR.)  │   dados mestres   │                   SQL Server│
└──────────────────────────┘                   └─────────────────────────────┘
```

Decisões principais:

- **Offline-first:** a interface lê e grava no IndexedDB; a rede só é usada
  para sincronizar.
- **Idempotência:** cada calibração tem um UUID gerado no tablet. Reenvios não
  duplicam registros.
- **Servidor como fonte da verdade:** erros, resultado e situação são
  recalculados no backend, e calibrações com calibrador vencido são rejeitadas.
- **Banco intercambiável:** o mesmo código roda em SQLite e SQL Server; só
  muda a variável `DATABASE_URL`.

## Como executar

Pré-requisitos: Python 3.9 ou superior e um navegador moderno.

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

python -m app.seed_dev           # popula o banco local com dados fictícios
uvicorn app.main:app --reload
```

A API sobe em `http://localhost:8000` e a documentação interativa (Swagger)
em `http://localhost:8000/docs`.

### 2. Frontend

Em outro terminal:

```bash
cd frontend
python -m http.server 5500
```

Abra `http://127.0.0.1:5500/index.html`. O endereço da API é detectado
automaticamente a partir do endereço da página.

### Variáveis de ambiente

| Variável | Função |
|---|---|
| `DATABASE_URL` | Banco a usar. Sem ela, usa SQLite local. |
| `ADMIN_UPLOAD_PASSWORD` | Senha para a carga de dados por CSV. Sem ela, o recurso fica desabilitado (HTTP 503). |
| `API_KEY` | Se definida, exige o cabeçalho `X-API-Key` nos endpoints. Opcional. |

Instalação sem internet, uso com SQL Server, acesso pelo tablet e demais
detalhes estão em [`backend/README.md`](backend/README.md) e
[`frontend/README.md`](frontend/README.md).

## Principais endpoints

| Método | Rota | Descrição |
|---|---|---|
| GET | `/instrumentos`, `/calibradores`, `/procedimentos` | Cadastros (com busca e filtros) |
| PUT | `/instrumentos/{id}` | Edição de dados do instrumento |
| POST | `/calibracoes` | Registra uma calibração (idempotente por UUID) |
| GET | `/calibracoes` | Histórico no servidor |
| GET | `/certificados/{uuid}` | Certificado em PDF |
| GET | `/dashboard/resumo` | Resumo do painel inicial |
| POST | `/admin/carga-dados-reais` | Carga de dados por CSV (senha administrativa) |

## Estrutura do repositório

```text
.
├── frontend/   PWA: interface, IndexedDB, Service Worker e manifest
├── backend/    API FastAPI (api, models, schemas, services, pdf)
├── database/   Script SQL Server (schema.sql), dados de exemplo e instruções dos CSVs
└── docs/       Roteiro de testes, identidade visual e publicação na nuvem
```

## Testes

O roteiro de testes de aceite está em
[`docs/fase9-testes.md`](docs/fase9-testes.md) e cobre perda de conexão,
fechamento do app, várias calibrações offline, queda de rede durante a
sincronização, duplicidade, dados inválidos, calibrador vencido, procedimento
incompatível e rastreabilidade ponta a ponta.

## Documentação adicional

- [`docs/identidade-visual.md`](docs/identidade-visual.md): paleta e tokens de
  design.
- [`docs/deploy-azure.md`](docs/deploy-azure.md): publicação opcional da API
  em nuvem, com chave de API.
- [`database/dados_reais/README.md`](database/dados_reais/README.md): formato
  dos CSVs para carga de dados.

## Autoria

Maria Aguiar. Orientador: *(preencher)*.
