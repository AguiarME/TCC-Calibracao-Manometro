-- =====================================================================
-- Sistema de Calibração de Manômetros — Schema SQL Server (Fase 1)
-- =====================================================================
-- Convenções:
--   - Chaves primárias: BIGINT IDENTITY (id técnico interno)
--   - UUID de calibração: gerado no TABLET, nunca no servidor
--     (garante idempotência de sincronização)
--   - Nada é apagado; status controla o ciclo de vida
--   - Datas em UTC (DATETIME2)
-- =====================================================================

IF DB_ID('CalibracaoDB') IS NULL
BEGIN
    -- Ajuste o nome do banco conforme o ambiente.
    PRINT 'Crie o banco CalibracaoDB antes de rodar este script, ou remova este bloco.';
END
GO

-- =====================================================================
-- instrumentos
-- =====================================================================
CREATE TABLE instrumentos (
    id              BIGINT IDENTITY(1,1) PRIMARY KEY,
    tag             NVARCHAR(50)  NOT NULL,
    tipo            NVARCHAR(50)  NOT NULL DEFAULT 'MANOMETRO', -- preparado p/ expansão futura
    fabricante      NVARCHAR(100) NOT NULL,
    modelo          NVARCHAR(100) NOT NULL,
    numero_serie    NVARCHAR(100) NOT NULL,
    faixa_min       DECIMAL(18,4) NOT NULL,
    faixa_max       DECIMAL(18,4) NOT NULL,
    unidade         NVARCHAR(20)  NOT NULL,
    localizacao     NVARCHAR(150) NULL,
    status          NVARCHAR(20)  NOT NULL DEFAULT 'ATIVO', -- ATIVO, INATIVO
    data_criacao    DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),

    CONSTRAINT UQ_instrumentos_tag UNIQUE (tag),
    CONSTRAINT UQ_instrumentos_numero_serie UNIQUE (numero_serie),
    CONSTRAINT CK_instrumentos_status CHECK (status IN ('ATIVO','INATIVO')),
    CONSTRAINT CK_instrumentos_faixa CHECK (faixa_max > faixa_min)
);
GO

CREATE INDEX IX_instrumentos_tag ON instrumentos (tag);
CREATE INDEX IX_instrumentos_numero_serie ON instrumentos (numero_serie);
GO

-- =====================================================================
-- calibradores
-- =====================================================================
CREATE TABLE calibradores (
    id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
    codigo              NVARCHAR(50)  NOT NULL,
    fabricante          NVARCHAR(100) NOT NULL,
    modelo              NVARCHAR(100) NOT NULL,
    numero_serie        NVARCHAR(100) NOT NULL,
    certificado_numero  NVARCHAR(100) NOT NULL,
    validade            DATE          NOT NULL,
    status              NVARCHAR(20)  NOT NULL DEFAULT 'ATIVO', -- ATIVO, INATIVO, VENCIDO
    data_criacao        DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),

    CONSTRAINT UQ_calibradores_codigo UNIQUE (codigo),
    CONSTRAINT CK_calibradores_status CHECK (status IN ('ATIVO','INATIVO','VENCIDO'))
);
GO

-- =====================================================================
-- procedimentos  (com versionamento — nunca editar em cima, só nova versão)
-- =====================================================================
CREATE TABLE procedimentos (
    id                BIGINT IDENTITY(1,1) PRIMARY KEY,
    codigo            NVARCHAR(50)  NOT NULL,       -- ex: P001
    versao            INT           NOT NULL,       -- ex: 3
    nome              NVARCHAR(150) NOT NULL,
    tipo_instrumento  NVARCHAR(50)  NOT NULL DEFAULT 'MANOMETRO',
    faixa_min         DECIMAL(18,4) NOT NULL,
    faixa_max         DECIMAL(18,4) NOT NULL,
    unidade           NVARCHAR(20)  NOT NULL,
    status            NVARCHAR(20)  NOT NULL DEFAULT 'ATIVO', -- ATIVO, OBSOLETO
    data_criacao      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),

    CONSTRAINT UQ_procedimentos_codigo_versao UNIQUE (codigo, versao),
    CONSTRAINT CK_procedimentos_status CHECK (status IN ('ATIVO','OBSOLETO'))
);
GO

-- =====================================================================
-- pontos_procedimento
-- =====================================================================
CREATE TABLE pontos_procedimento (
    id               BIGINT IDENTITY(1,1) PRIMARY KEY,
    procedimento_id  BIGINT        NOT NULL,
    ordem            INT           NOT NULL,
    valor_nominal    DECIMAL(18,4) NOT NULL,
    tolerancia       DECIMAL(18,4) NOT NULL, -- tolerância absoluta (+/-), na mesma unidade do procedimento

    CONSTRAINT FK_pontos_procedimento_procedimento
        FOREIGN KEY (procedimento_id) REFERENCES procedimentos(id),
    CONSTRAINT UQ_pontos_procedimento_ordem UNIQUE (procedimento_id, ordem)
);
GO

-- =====================================================================
-- tecnicos  (estrutura preparada; sem login neste MVP)
-- =====================================================================
CREATE TABLE tecnicos (
    id            BIGINT IDENTITY(1,1) PRIMARY KEY,
    nome          NVARCHAR(150) NOT NULL,
    identificador NVARCHAR(50)  NULL,  -- reservado p/ estratégia futura (crachá, matrícula, etc.)
    status        NVARCHAR(20)  NOT NULL DEFAULT 'ATIVO',
    data_criacao  DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),

    CONSTRAINT CK_tecnicos_status CHECK (status IN ('ATIVO','INATIVO'))
);
GO

-- =====================================================================
-- calibracoes
-- =====================================================================
CREATE TABLE calibracoes (
    id                    BIGINT IDENTITY(1,1) PRIMARY KEY,
    uuid                  UNIQUEIDENTIFIER NOT NULL, -- gerado no TABLET
    instrumento_id        BIGINT        NOT NULL,
    tecnico_id            BIGINT        NULL,        -- sem login: pode vir nulo por enquanto
    procedimento_id       BIGINT        NOT NULL,
    calibrador_id         BIGINT        NOT NULL,
    data_calibracao       DATETIME2     NOT NULL,    -- momento real da calibração (definido no tablet)
    resultado             NVARCHAR(20)  NULL,         -- APROVADO, REPROVADO (calculado, nunca editado manualmente)
    status                NVARCHAR(20)  NOT NULL DEFAULT 'CONCLUIDA', -- CONCLUIDA (ciclo de vida da calibração em si)
    status_sincronizacao  NVARCHAR(20)  NOT NULL DEFAULT 'PENDENTE',  -- PENDENTE, SINCRONIZADO, ERRO
    data_criacao          DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(), -- quando chegou no servidor
    data_sincronizacao    DATETIME2     NULL,

    CONSTRAINT UQ_calibracoes_uuid UNIQUE (uuid), -- pilar da idempotência
    CONSTRAINT FK_calibracoes_instrumento  FOREIGN KEY (instrumento_id)  REFERENCES instrumentos(id),
    CONSTRAINT FK_calibracoes_tecnico      FOREIGN KEY (tecnico_id)      REFERENCES tecnicos(id),
    CONSTRAINT FK_calibracoes_procedimento FOREIGN KEY (procedimento_id) REFERENCES procedimentos(id),
    CONSTRAINT FK_calibracoes_calibrador   FOREIGN KEY (calibrador_id)   REFERENCES calibradores(id),
    CONSTRAINT CK_calibracoes_resultado CHECK (resultado IN ('APROVADO','REPROVADO') OR resultado IS NULL),
    CONSTRAINT CK_calibracoes_status_sync CHECK (status_sincronizacao IN ('PENDENTE','SINCRONIZADO','ERRO'))
);
GO

CREATE INDEX IX_calibracoes_status_sync ON calibracoes (status_sincronizacao);
CREATE INDEX IX_calibracoes_instrumento ON calibracoes (instrumento_id);
GO

-- =====================================================================
-- medicoes
-- =====================================================================
CREATE TABLE medicoes (
    id                     BIGINT IDENTITY(1,1) PRIMARY KEY,
    calibracao_id          BIGINT        NOT NULL,
    ponto_procedimento_id  BIGINT        NOT NULL,
    valor_nominal          DECIMAL(18,4) NOT NULL, -- copiado no momento da calibração (histórico imutável)
    -- Leitura "como encontrado" (antes de qualquer ajuste no instrumento).
    -- Só para registro/rastreabilidade — NÃO entra no cálculo de aprovado/reprovado.
    valor_medido_antes     DECIMAL(18,4) NOT NULL,
    erro_antes             DECIMAL(18,4) NOT NULL,
    -- Leitura "como deixado" (depois do ajuste/calibração) — é ESTA que determina o resultado.
    valor_medido_depois    DECIMAL(18,4) NOT NULL,
    erro_depois            DECIMAL(18,4) NOT NULL, -- recalculado no servidor, nunca confiado do tablet
    tolerancia              DECIMAL(18,4) NOT NULL, -- copiada no momento da calibração
    resultado              NVARCHAR(20)  NOT NULL, -- APROVADO, REPROVADO — baseado só em erro_depois

    CONSTRAINT FK_medicoes_calibracao FOREIGN KEY (calibracao_id) REFERENCES calibracoes(id),
    CONSTRAINT FK_medicoes_ponto FOREIGN KEY (ponto_procedimento_id) REFERENCES pontos_procedimento(id),
    CONSTRAINT CK_medicoes_resultado CHECK (resultado IN ('APROVADO','REPROVADO'))
);
GO

CREATE INDEX IX_medicoes_calibracao ON medicoes (calibracao_id);
GO

-- =====================================================================
-- sincronizacoes  (log de tentativas — auditoria do processo de sync)
-- =====================================================================
CREATE TABLE sincronizacoes (
    id                BIGINT IDENTITY(1,1) PRIMARY KEY,
    uuid              UNIQUEIDENTIFIER NOT NULL, -- uuid da calibração
    data_criacao      DATETIME2     NOT NULL DEFAULT SYSUTCDATETIME(),
    data_sincronizacao DATETIME2    NULL,
    status            NVARCHAR(20)  NOT NULL, -- RECEBIDO, PROCESSADO, ERRO, DUPLICADO
    hash              NVARCHAR(64)  NULL,     -- hash do payload recebido (detectar reenvio idêntico)
    mensagem_erro     NVARCHAR(500) NULL,

    CONSTRAINT CK_sincronizacoes_status CHECK (status IN ('RECEBIDO','PROCESSADO','ERRO','DUPLICADO'))
);
GO

CREATE INDEX IX_sincronizacoes_uuid ON sincronizacoes (uuid);
GO

-- =====================================================================
-- certificados (referenciado na Fase 8 — criado aqui só a estrutura mínima
-- para já existir o relacionamento; geração do PDF vem depois)
-- =====================================================================
CREATE TABLE certificados (
    id              BIGINT IDENTITY(1,1) PRIMARY KEY,
    calibracao_id   BIGINT        NOT NULL,
    numero          NVARCHAR(50)  NOT NULL,
    caminho_arquivo NVARCHAR(300) NULL,
    data_geracao    DATETIME2     NULL,

    CONSTRAINT FK_certificados_calibracao FOREIGN KEY (calibracao_id) REFERENCES calibracoes(id),
    CONSTRAINT UQ_certificados_calibracao UNIQUE (calibracao_id),
    CONSTRAINT UQ_certificados_numero UNIQUE (numero)
);
GO
