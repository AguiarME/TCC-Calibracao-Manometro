# Dados reais — carga via CSV

Preencha estes 4 arquivos com os dados reais dos seus ativos e rode o
script de carga (veja o final deste arquivo). Isso funciona tanto com
o SQLite de desenvolvimento quanto, no futuro, com o SQL Server real —
é o mesmo `DATABASE_URL` de sempre.

Pode rodar o script quantas vezes quiser: se um instrumento/calibrador/
procedimento já existir (mesma TAG, código, etc.), ele **atualiza** os
dados; se não existir, **cria**. Nada é apagado.

## `instrumentos.csv`

| Coluna | Obrigatório | Exemplo |
|---|---|---|
| `tag` | sim | `PG-101` |
| `tipo` | não (padrão `MANOMETRO`) | `MANOMETRO` |
| `fabricante` | sim | `WIKA` |
| `modelo` | sim | `232.50` |
| `numero_serie` | sim | `SN-2024-8871` |
| `faixa_min` | sim | `0` |
| `faixa_max` | sim | `16` |
| `unidade` | sim | `bar` |
| `localizacao` | não | `Linha 3 - Compressor` |
| `status` | não (padrão `ATIVO`) | `ATIVO` |

## `calibradores.csv`

| Coluna | Obrigatório | Exemplo |
|---|---|---|
| `codigo` | sim | `CAL-002` |
| `fabricante` | sim | `Fluke` |
| `modelo` | sim | `719Pro 30G` |
| `numero_serie` | sim | `SN-CAL-0099` |
| `certificado_numero` | sim | `RBC-2026-04512` |
| `validade` | sim (`AAAA-MM-DD`) | `2027-06-30` |
| `status` | não (padrão `ATIVO`) | `ATIVO` |

## `procedimentos.csv`

| Coluna | Obrigatório | Exemplo |
|---|---|---|
| `codigo` | sim | `P002` |
| `versao` | sim (número inteiro) | `1` |
| `nome` | sim | `Calibração de Manômetros 0-16 bar` |
| `tipo_instrumento` | não (padrão `MANOMETRO`) | `MANOMETRO` |
| `faixa_min` | sim | `0` |
| `faixa_max` | sim | `16` |
| `unidade` | sim | `bar` |
| `status` | não (padrão `ATIVO`) | `ATIVO` |

## `pontos_procedimento.csv`

Um procedimento tem vários pontos — uma linha por ponto.

| Coluna | Obrigatório | Exemplo |
|---|---|---|
| `procedimento_codigo` | sim | `P002` |
| `procedimento_versao` | sim | `1` |
| `ordem` | sim | `1` |
| `valor_nominal` | sim | `0` |
| `tolerancia` | sim | `0.15` |

`procedimento_codigo` + `procedimento_versao` precisam bater com uma
linha de `procedimentos.csv`.

## Como rodar a carga

**Opção 1 — pelo terminal:**

```powershell
cd backend
python -m app.carga_real
```

A saída mostra quantos registros foram criados e quantos foram
atualizados em cada tabela. Se algum CSV tiver uma linha com dado
faltando ou inválido (ex: `validade` num formato errado), o script
avisa exatamente qual linha e qual arquivo, e não trava o resto —
processa o que der certo e reporta o que precisa de correção no fim.

**Opção 2 — direto pelo app:** na tela inicial, o link discreto
"Carregar dados reais (admin)" abre uma tela onde você escolhe os
arquivos CSV (não precisa ser exatamente esta pasta — qualquer CSV no
mesmo formato) e envia, pedindo uma senha mestre antes (configurada no
servidor via `ADMIN_UPLOAD_PASSWORD` — ver `backend/README.md`). Essa
opção exige conexão com a API (ela envia os arquivos para o servidor).
