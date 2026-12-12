# Publicando a API no Azure

Isso resolve dois problemas de uma vez: o tablet passa a acessar a API
por um endereço público (`https://...azurewebsites.net`), sem depender
de a rede do tablet enxergar a rede da VM/notebook; e, por ser HTTPS
de verdade, o Service Worker volta a poder registrar em qualquer
dispositivo — inclusive resolvendo a limitação de instalação do PWA
que tínhamos na Fase 5/6 ao testar via IP de rede local.

**Custo:** os recursos abaixo (App Service B1 + Azure SQL Basic) têm
custo mensal. Confirme com sua assinatura/créditos antes de criar.

**Pré-requisito:** Azure CLI (`az`) instalado e logado
(`az login`).

---

## 1. Criar o grupo de recursos

```powershell
az group create --name rg-calibracao --location brazilsouth
```

## 2. Criar o Azure SQL (banco central)

Escolha um nome de servidor único globalmente e uma senha forte:

```powershell
az sql server create `
  --name calibracao-sql-SEUNOME `
  --resource-group rg-calibracao `
  --location brazilsouth `
  --admin-user calibradmin `
  --admin-password "SUA_SENHA_FORTE_AQUI"

az sql db create `
  --resource-group rg-calibracao `
  --server calibracao-sql-SEUNOME `
  --name CalibracaoDB `
  --service-objective Basic

# Permite que serviços do Azure (o App Service) acessem este SQL Server
az sql server firewall-rule create `
  --resource-group rg-calibracao `
  --server calibracao-sql-SEUNOME `
  --name AllowAzureServices `
  --start-ip-address 0.0.0.0 `
  --end-ip-address 0.0.0.0

# Permite que VOCÊ acesse para rodar o schema.sql (troque pelo seu IP público)
az sql server firewall-rule create `
  --resource-group rg-calibracao `
  --server calibracao-sql-SEUNOME `
  --name MeuIP `
  --start-ip-address SEU_IP_PUBLICO `
  --end-ip-address SEU_IP_PUBLICO
```

Para descobrir seu IP público: acesse `https://ifconfig.me` no
navegador.

## 3. Rodar o schema e o seed no Azure SQL

Mais simples sem instalar nada: no [Portal do
Azure](https://portal.azure.com), abra o banco `CalibracaoDB` criado →
menu **"Query editor (preview)"** → faça login com o usuário/senha do
passo 2 → cole o conteúdo de `database/schema.sql` e execute → depois
cole `database/seed.sql` e execute.

## 4. Criar o App Service (a API em si)

```powershell
az appservice plan create `
  --name plan-calibracao `
  --resource-group rg-calibracao `
  --sku B1 `
  --is-linux

az webapp create `
  --name calibracao-api-SEUNOME `
  --resource-group rg-calibracao `
  --plan plan-calibracao `
  --runtime "PYTHON:3.13"

az webapp config set `
  --name calibracao-api-SEUNOME `
  --resource-group rg-calibracao `
  --startup-file "python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"
```

## 5. Configurar as variáveis de ambiente da API

```powershell
az webapp config appsettings set `
  --name calibracao-api-SEUNOME `
  --resource-group rg-calibracao `
  --settings `
    DATABASE_URL="mssql+pyodbc://calibradmin:SUA_SENHA_FORTE_AQUI@calibracao-sql-SEUNOME.database.windows.net/CalibracaoDB?driver=ODBC+Driver+18+for+SQL+Server&Encrypt=yes" `
    API_KEY="escolha-uma-chave-secreta-qualquer-aqui" `
    SCM_DO_BUILD_DURING_DEPLOYMENT="true"
```

Guarde o valor de `API_KEY` — ele vai também em
`frontend/js/config.js` (passo 7).

## 6. Enviar o código do backend

A partir de dentro da pasta `backend` (é isso que faz o
`requirements.txt` cair na raiz do que é enviado):

```powershell
cd backend
az webapp up `
  --name calibracao-api-SEUNOME `
  --resource-group rg-calibracao `
  --plan plan-calibracao `
  --runtime "PYTHON:3.13"
```

Isso empacota e envia a pasta atual. Pode levar alguns minutos na
primeira vez (o Azure instala as dependências do `requirements.txt`
do lado de lá — dessa vez COM internet, então sem o problema dos
wheels offline).

## 7. Apontar o frontend para a API publicada

Edite `frontend/js/config.js`:

```js
const API_BASE_URL_OVERRIDE = "https://calibracao-api-SEUNOME.azurewebsites.net";
const API_KEY = "a-mesma-chave-do-passo-5";
```

## 8. Testar

```
https://calibracao-api-SEUNOME.azurewebsites.net/docs
```

Deve abrir a documentação normalmente (sem exigir chave — `/docs` está
na lista de caminhos públicos). Teste `GET /instrumentos` — como esse
endpoint JÁ exige a `API_KEY`, testando pelo `/docs` ele vai falhar
com 401 (o Swagger não manda o cabeçalho automaticamente). Isso é
esperado; é a proteção funcionando. Para testar de verdade, use o
próprio frontend (que já manda o cabeçalho, configurado no passo 7).

Sirva o frontend normalmente (`python -m http.server 5500`, local ou
na VM) e abra no tablet — agora funcionando por internet, de qualquer
rede, sem depender de a VM e o tablet estarem na mesma rede.

## Depois de confirmar que funciona

- Rode `python -m app.seed_dev`? **Não** — isso é só para SQLite local.
  O Azure SQL já foi populado no passo 3, direto via `schema.sql` e
  `seed.sql`.
- Se quiser reforçar a segurança depois: troque `allow_origins=["*"]`
  no CORS (`app/main.py`) pelo domínio real do frontend, uma vez que
  ele também esteja publicado em um endereço fixo.
