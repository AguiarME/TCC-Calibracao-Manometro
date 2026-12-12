-- =====================================================================
-- Dados de exemplo (TESTE) — Fase 1
-- =====================================================================
-- Estes dados são fictícios, criados apenas para validar o fluxo do MVP
-- (1 manômetro, 1 procedimento com 6 pontos, 1 calibrador).
-- Substitua/complemente por dados reais quando integrar.
-- =====================================================================

-- Instrumento de teste
INSERT INTO instrumentos (tag, tipo, fabricante, modelo, numero_serie, faixa_min, faixa_max, unidade, localizacao, status)
VALUES ('PG-034', 'MANOMETRO', 'WIKA', 'Bourdon 213.53', 'SN-TESTE-0001', 0, 10, 'bar', 'Área de Processo - TESTE', 'ATIVO');

-- Calibrador de teste
INSERT INTO calibradores (codigo, fabricante, modelo, numero_serie, certificado_numero, validade, status)
VALUES ('CAL-017', 'Fluke', 'Fluke 719Pro', 'SN-CAL-TESTE-0001', 'CERT-TESTE-2026-001', '2027-01-31', 'ATIVO');

-- Procedimento de teste (versão 3)
INSERT INTO procedimentos (codigo, versao, nome, tipo_instrumento, faixa_min, faixa_max, unidade, status)
VALUES ('P001', 3, 'Calibração de Manômetros 0-10 bar (TESTE)', 'MANOMETRO', 0, 10, 'bar', 'ATIVO');

-- Pontos do procedimento (0, 2, 4, 6, 8, 10 bar; tolerância ±0,10 bar)
INSERT INTO pontos_procedimento (procedimento_id, ordem, valor_nominal, tolerancia)
SELECT id, 1, 0,  0.10 FROM procedimentos WHERE codigo = 'P001' AND versao = 3;
INSERT INTO pontos_procedimento (procedimento_id, ordem, valor_nominal, tolerancia)
SELECT id, 2, 2,  0.10 FROM procedimentos WHERE codigo = 'P001' AND versao = 3;
INSERT INTO pontos_procedimento (procedimento_id, ordem, valor_nominal, tolerancia)
SELECT id, 3, 4,  0.10 FROM procedimentos WHERE codigo = 'P001' AND versao = 3;
INSERT INTO pontos_procedimento (procedimento_id, ordem, valor_nominal, tolerancia)
SELECT id, 4, 6,  0.10 FROM procedimentos WHERE codigo = 'P001' AND versao = 3;
INSERT INTO pontos_procedimento (procedimento_id, ordem, valor_nominal, tolerancia)
SELECT id, 5, 8,  0.10 FROM procedimentos WHERE codigo = 'P001' AND versao = 3;
INSERT INTO pontos_procedimento (procedimento_id, ordem, valor_nominal, tolerancia)
SELECT id, 6, 10, 0.10 FROM procedimentos WHERE codigo = 'P001' AND versao = 3;

-- Técnico de teste (sem login — apenas para já existir referência)
INSERT INTO tecnicos (nome, identificador, status)
VALUES ('Técnico de Teste', 'TESTE-001', 'ATIVO');
