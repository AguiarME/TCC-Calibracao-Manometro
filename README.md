# Sistema de Calibração de Manômetros

PWA para técnicos de instrumentação realizarem calibrações offline em
tablet, com sincronização posterior para SQL Server e geração de
certificado em PDF.

## Infraestrutura (opcional): publicando no Azure

Fora da numeração de fases: se a rede do tablet não alcançar o
servidor local/VM (problema real de topologia de rede industrial,
não do app), `docs/deploy-azure.md` tem o passo a passo completo para
publicar a API no Azure App Service + Azure SQL Database, com HTTPS
público e uma chave de API mínima (`API_KEY`) protegendo os endpoints
contra acesso público não autorizado — resolve o acesso do tablet e,
de quebra, a limitação de instalação do PWA via IP de rede local.

## Status atual: **Fase 9 em andamento** (testes reais) + evoluções pós-MVP

Todas as fases de desenvolvimento (1 a 8) estão concluídas — instalação,
banco, API, telas, offline, sincronização e certificado já validados
manualmente ao longo do desenvolvimento, inclusive com um tablet real
acessando o servidor via VPN corporativa. Falta agora o roteiro
estruturado de testes de aceite: **`docs/fase9-testes.md`**.

### Evoluções pedidas depois do MVP original

- **Medição antes/depois**: o laudo de calibração registra duas
  leituras por ponto — "antes" (como o instrumento foi encontrado) e
  "depois" (como foi deixado, após o ajuste). O resultado
  (aprovado/reprovado) considera só a leitura de depois; a de antes é
  registro/rastreabilidade. Isso mudou o schema (`medicoes` agora tem
  `valor_medido_antes`/`erro_antes` e `valor_medido_depois`/`erro_depois`),
  a API, a tela de medições (dois campos por ponto) e o certificado PDF
  (tabela com as duas leituras).
- **Carga de dados reais**: `database/dados_reais/` (CSVs) +
  `backend/app/carga_real.py` — carrega os ativos reais no
  banco (SQLite por enquanto; SQL Server quando existir, mesmo script)
  sem depender do seed de teste fictício.
- Em standby, a pedido do usuário: navegação mais enxuta nas telas, e
  cadastro de calibradores/instrumentos direto no app (hoje só têm um
  calibrador em uso, não é urgente).

Entregue na Fase 1:
- Estrutura completa do projeto (`frontend/`, `backend/`, `database/`, `docs/`)
- Schema SQL Server (`database/schema.sql`) com as entidades combinadas
- Dados de exemplo (`database/seed.sql`)
- API FastAPI com endpoints de leitura de instrumentos/calibradores/procedimentos

Entregue na Fase 2:
- Telas de seleção (inicial, buscar/confirmar instrumento, procedimento,
  calibrador, resumo), identidade visual aplicada

Entregue na Fase 3:
- Tela de medições, cálculo de erro/tolerância/situação em tempo real,
  resultado final não editável

Entregue na Fase 4:
- `POST /calibracoes` (idempotente por UUID, recalcula tudo no
  servidor), `GET /calibracoes` (histórico no servidor)

Entregue na Fase 5:
- `manifest.json` + ícones, Service Worker cacheando o
  app shell, atualização controlada, detecção automática do endereço
  da API (preparando teste em outro dispositivo na rede)

Entregue na Fase 6:
- `js/db.js`: IndexedDB nativo (sem biblioteca externa)
- Dados mestres sincronizados do servidor para o tablet (automático e
  sob demanda)
- Todas as telas de seleção lendo do IndexedDB — app funciona sem rede
- "Salvar calibração" grava localmente (`calibracoes_locais`, status
  `PENDENTE`), com snapshot para rastreabilidade
- Telas Pendentes e Histórico lendo do IndexedDB local

Entregue na Fase 7:
- `sincronizarCalibracoesPendentes()`: envia as calibrações `PENDENTE`
  para `POST /calibracoes` (reaproveitando o endpoint idempotente da
  Fase 4 — sem endpoint duplicado)
- Roda sozinha ao abrir o app e quando a conexão volta; também dá pra
  forçar pelo botão "Sincronizar agora" na tela de Pendentes
- Retry automático em falha de rede (mantém `PENDENTE`, guarda
  tentativas); falha de validação do servidor vira `ERRO` (não fica
  tentando pra sempre — precisa de atenção humana)

Entregue na Fase 8:
- `GET /certificados/{uuid}`: gera o PDF do certificado automaticamente
  assim que uma calibração é processada com sucesso, e regenera sob
  demanda se o arquivo tiver sido perdido — o banco de dados tem tudo
  que é necessário para recriá-lo a qualquer momento, sempre
- Certificado com dados do instrumento, procedimento, calibrador,
  tabela de medições (erro/tolerância/resultado por ponto, coloridos)
  e o resultado final em destaque
- No Histórico, botão "Ver certificado (PDF)" para calibrações já
  sincronizadas

Também descoberto neste ponto do projeto (de uma sessão em paralelo):
uma exploração do caminho de publicação na Azure (`docs/deploy-azure.md`,
proteção opcional por `API_KEY`, `frontend/js/config.js` para apontar
o frontend a uma API publicada em domínio separado) — desligada por
padrão, não interfere no uso local/VPN.

Ainda não implementado:
- Nada de código pendente do MVP original. O que falta é executar e
  registrar o resultado do roteiro de testes em `docs/fase9-testes.md`
  — perda de conexão, fechamento do app, reinicialização do tablet,
  múltiplas calibrações offline, queda de rede durante sincronização,
  duplicidade, dados inválidos, calibrador vencido, procedimento
  incompatível, e rastreabilidade ponta a ponta.

## Identidade visual

Paleta própria do projeto:
verde (`#8DC93C` → `#23B449`) + azul-marinho (`#27245F`).
Detalhes e tokens em `docs/identidade-visual.md`, aplicados em
`frontend/css/styles.css` desde a Fase 2. O ícone do PWA (um mostrador de
manômetro, sobre fundo azul-marinho) fica em
`frontend/assets/icons/`.

## Estrutura

```text
calibracao-app/
├── frontend/        # PWA (Fases 2, 5, 6)
├── backend/          # API FastAPI (Fase 1 em diante)
├── database/          # schema.sql + seed.sql (SQL Server)
└── docs/               # decisões de arquitetura e identidade visual
```
