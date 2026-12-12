# Frontend — Medição antes/depois + carga de dados reais

Interface em HTML/CSS/JS puro (sem framework, sem build).

## ⚠️ Mudou desde a Fase 4: não abra mais o arquivo direto

Até a Fase 4, dava pra abrir o `index.html` direto (`file://...`). A
partir de agora **isso não funciona mais** para testar o PWA: Service
Worker não registra no esquema `file://` — é uma restrição de
segurança do navegador, não um bug daqui.

## Como servir localmente (uma linha, sem instalar nada novo)

O Python que você já tem instalado inclui um servidor de arquivos
estático. No terminal, dentro da pasta `frontend`:

```powershell
python -m http.server 5500
```

Deixe esse terminal rodando (é um servidor separado do `uvicorn` da
API — os dois ficam rodando ao mesmo tempo, em terminais diferentes).

Abra no navegador:
```
http://127.0.0.1:5500/index.html
```

A API precisa continuar rodando também (`python -m uvicorn app.main:app --reload`,
na pasta `backend`, em outro terminal).

## Como testar a instalação (PWA)

1. Com a página aberta em `http://127.0.0.1:5500/index.html`, veja se
   aparece um ícone de instalação na barra de endereço do navegador
   (no Chrome, geralmente um ícone de "computador com uma seta" perto
   da estrela de favoritos), ou vá no menu (⋮) → **"Instalar app"** /
   **"Adicionar à tela inicial"**.
2. Instale. Deve abrir como uma janela própria, sem a barra de
   endereço do navegador, com o ícone do manômetro e o
   nome "Calibração".
3. Abra o **DevTools** (`F12`) → aba **Application** → **Service
   Workers**: deve aparecer um worker registrado e "activated".
4. Ainda em Application → **Manifest**: confira se nome, ícones e
   cores aparecem certos, sem erros em vermelho.

## Como testar a atualização controlada

1. Com o app já instalado/aberto, mude qualquer coisa visível no
   `css/styles.css` (ex: troque uma cor) — isso simula uma nova versão
   sendo publicada.
2. Abra `backend/../frontend/service-worker.js` (ou o equivalente) e
   suba `CACHE_VERSION` de `"v1"` para `"v2"` — sem isso, o navegador
   não percebe que o Service Worker mudou.
3. Recarregue a página normalmente (F5). Depois de alguns segundos,
   deve aparecer a faixa azul-marinho no rodapé: **"Nova versão do
   aplicativo disponível"**, com o botão **"Atualizar agora"**.
4. O conteúdo antigo continua funcionando normalmente até você clicar
   no botão — isso é intencional (não se troca a versão no meio de uma
   calibração em andamento). Ao clicar, a página recarrega já com a
   versão nova.

## Testando em um tablet de verdade

Duas coisas precisam mudar em relação ao teste no computador:

**1. A API precisa aceitar conexões de outros dispositivos.** Por
padrão o `uvicorn` só escuta o próprio computador. Rode assim, na
pasta `backend`:
```powershell
python -m uvicorn app.main:app --reload --host 0.0.0.0
```

**2. Descubra o IP do seu computador na rede Wi-Fi**, ex:
```powershell
ipconfig
```
Procure por "Endereço IPv4" da rede Wi-Fi (algo como `192.168.0.42`).

No tablet (conectado na mesma rede Wi-Fi), abra:
```
http://192.168.0.42:5500/index.html
```
(troque pelo IP real do seu computador). O `js/api.js` já foi ajustado
para detectar esse endereço automaticamente e apontar a API para
`http://192.168.0.42:8000` sozinho — não precisa editar nada.

**Aviso sobre instalação (PWA) no tablet:** o navegador só permite
registrar Service Worker (e portanto instalar o app) em endereços
`https://` ou em `localhost`/`127.0.0.1`. Um IP de rede local como
`192.168.0.42` por `http://` **não conta como seguro**, então o
Service Worker pode não registrar no tablet, mesmo funcionando
perfeitamente no computador. Nesse caso, o app ainda abre e funciona
normalmente no navegador do tablet (sem ser "instalado" como PWA) —
só a instalação/ícone na tela inicial fica indisponível até existir um
endereço HTTPS de verdade (isso normalmente vem do TI/produção, não é
algo para resolver aqui no ambiente de desenvolvimento).

Se quiser forçar a instalação no tablet mesmo assim, para fins de
teste, o Chrome tem uma flag de desenvolvedor
(`chrome://flags/#unsafely-treat-insecure-origin-as-secure`) que trata
um endereço específico como seguro. É um contorno só para teste, não
uma solução de produção.

## Fase 6 — o que mudou

- Instrumentos, procedimentos, calibradores e seus pontos agora vêm do
  **IndexedDB local**, não mais direto da API a cada tela. Eles chegam
  lá pela sincronização de dados mestres (automática ao abrir o app,
  se online; manual pelo botão **"Atualizar dados"** na tela inicial).
- **"Salvar calibração"** agora grava só neste tablet (IndexedDB),
  status `PENDENTE`. Não envia mais nada para o servidor sozinho — o
  envio de verdade é a Fase 7. Funciona com ou sem rede.
- **Pendentes** e **Histórico** agora leem do IndexedDB local, não do
  servidor.
- O indicador de status no topo virou "Online" / "Offline — usando
  dados locais" (baseado em `navigator.onLine` + uma checagem real na
  API). Ficar offline deixou de parecer um erro — é um modo de uso
  normal a partir de agora.

## Como testar o fluxo completo offline

1. Sirva o app e a API normalmente (ver seção anterior), com conexão.
2. Abra `http://127.0.0.1:5500/index.html`. Na tela inicial, espere
   aparecer **"Dados atualizados em ..."** (a sincronização automática
   rodou). Se preferir, force com o botão **"Atualizar dados"**.
3. Abra o DevTools (`F12`) → aba **Network** → marque **"Offline"**
   (ou desligue o Wi-Fi de verdade, se estiver testando em outro
   dispositivo).
4. O indicador no topo deve virar **"Offline — usando dados locais"**
   — sem travar nada.
5. Refaça o fluxo inteiro: **Nova calibração** → `PG-034` → confirmar
   → `P001 v3` → `CAL-017` → preencha as 6 medições → **Concluir
   calibração** → **Salvar calibração**. Tudo isso precisa funcionar
   sem nenhuma requisição de rede — porque agora funciona mesmo.
6. Volte para a tela inicial: **"1 calibração(ões) pendente(s)"**.
7. Toque em **Pendentes** — deve aparecer o card com ícone **⟳
   PENDENTE**.
8. **Feche a aba do navegador inteira** (não só volte) e abra de novo
   `http://127.0.0.1:5500/index.html`, ainda offline. A pendência
   precisa continuar lá — é o teste que prova que os dados sobrevivem
   ao fechamento do app (seção 14/32 do documento original).
9. Reative a rede (desmarque "Offline" no DevTools). O indicador volta
   para "Online" sozinho.

## Testando o "primeiro uso" (nunca sincronizado)

Para simular um tablet novo, sem dados ainda: abra o DevTools → aba
**Application** → **IndexedDB** → clique com o botão direito em
`calibracao_app_db` → **Delete database**. Recarregue a página ainda
offline: a busca de instrumento deve mostrar "Nenhum instrumento
sincronizado neste tablet ainda", em vez de travar ou mostrar erro
confuso.

## Fase 7 — o que mudou

- **"Salvar calibração"** continua gravando só localmente (isso não
  muda). Mas agora existe `sincronizarCalibracoesPendentes()`, que
  pega as calibrações `PENDENTE` do IndexedDB e envia de verdade para
  `POST /calibracoes` — o mesmo endpoint da Fase 4. Não existe um
  endpoint separado "de sincronização": reenviar a mesma calibração
  duas vezes não duplica nada, porque o servidor já reconhece o `uuid`
  desde a Fase 4.
- Isso roda sozinho em dois momentos: ao abrir o app (se online) e
  quando a conexão volta (evento `online` do navegador). Também dá
  para forçar na hora com o botão **"Sincronizar agora"**, na tela de
  Pendentes.
- Falha de rede → a calibração continua `PENDENTE`, guarda quantas
  tentativas já foram feitas, e tenta de novo na próxima oportunidade.
  Falha de validação do servidor (ex: um calibrador que venceu depois
  que a calibração foi feita) → vira `ERRO`, porque insistir sozinho
  nunca vai resolver isso.

## Como testar a sincronização

1. Sirva app e API normalmente, ambos online.
2. `F12` → Network → marque **"Offline"**.
3. Conclua e salve uma calibração (fica `PENDENTE` no tablet).
4. Desmarque "Offline" (volta a conexão).
5. Sem fazer mais nada, dentro de alguns segundos o indicador de
   status deve virar "Online" e — automaticamente — a calibração deve
   sincronizar sozinha. Confirme abrindo **Histórico**: o item deve
   aparecer com `✓ SINCRONIZADO`.
6. Confirme também no `/docs` do backend (`GET /calibracoes`) que ela
   chegou no servidor de verdade.

## Como testar o retry manual

1. Repita os passos 1–3 acima (salve uma calibração offline).
2. Ainda offline, vá em **Pendentes** e toque em **"Sincronizar
   agora"** — deve aparecer algo como "0 sincronizada(s) · 1 com
   falha" (porque ainda está offline; o item continua `PENDENTE`, não
   vira erro definitivo).
3. Reative a rede e toque em **"Sincronizar agora"** de novo — agora
   deve dizer "1 sincronizada(s)".

## Como testar o caso de erro definitivo (calibrador vencido depois do fato)

1. Salve uma calibração offline normalmente (fica `PENDENTE`).
2. Sem sincronizar ainda, no **servidor**, vença o calibrador usado
   nela (mesmo comando de sempre, trocando a validade para o passado).
3. Reative a rede e sincronize (automático ou pelo botão).
4. Essa calibração específica deve virar `⚠ ERRO`, com a mensagem do
   servidor visível no card (algo como "Calibrador CAL-017 com
   certificado vencido em ..."). Ela não deve ficar tentando de novo
   sozinha.

## Fase 8 — o que mudou

- No **Histórico**, qualquer calibração já `✓ SINCRONIZADO` ganha um
  botão **"Ver certificado (PDF)"**. Ele busca o arquivo via `fetch`
  (não um link comum) e abre em nova aba — isso é necessário para
  funcionar corretamente também quando a API estiver protegida por
  `API_KEY` (cenário de publicação fora da rede interna, ex: Azure —
  ver `docs/deploy-azure.md`), já que navegação direta de link não
  envia cabeçalhos customizados.
- Calibrações `PENDENTE` ou `ERRO` não têm esse botão — o certificado
  só existe depois que o servidor processa a calibração de verdade.
- Certificado exige conexão (ele mora só no servidor, nunca no
  IndexedDB) — se estiver offline, o botão mostra um aviso claro em
  vez de travar.

## Como testar o certificado

1. Com tudo online, conclua e salve uma calibração até ela aparecer
   `✓ SINCRONIZADO` no Histórico (sincronização automática ou pelo
   botão, como de costume).
2. Toque em **"Ver certificado (PDF)"** — deve abrir uma nova aba com
   o PDF: dados do instrumento, procedimento, calibrador, a tabela de
   medições (cada linha com o resultado em verde/vermelho), e um
   carimbo grande com o resultado final.
3. Teste também com uma calibração `PENDENTE` (offline) — o botão não
   deve aparecer até ela sincronizar.

## Medição antes/depois — o que mudou

- A tela de medições agora tem **dois campos por ponto**: "Antes" (como
  o instrumento foi encontrado) e "Depois" (como foi deixado após o
  ajuste/calibração).
- O resultado (aprovado/reprovado) considera **só** a leitura de
  Depois. A de Antes aparece no resultado do ponto só como referência
  ("Erro antes ... · depois ..."), nunca reprova nada sozinha.
- Os dois campos precisam estar preenchidos para o botão "Concluir
  calibração" liberar — mesmo que "Antes" não afete o resultado, ele é
  parte obrigatória do registro (é isso que sai no laudo).
- O certificado PDF agora tem uma tabela com as duas leituras lado a
  lado, cada ponto com nominal, antes, erro antes, depois, erro
  depois, tolerância e resultado.

## Como testar

1. Refaça o fluxo até a tela de medições.
2. Em cada ponto, preencha primeiro só "Antes" — o botão "Concluir
   calibração" deve continuar desabilitado.
3. Preencha "Depois" também — aí sim o badge (aprovado/reprovado)
   aparece, baseado só nesse valor.
4. Teste um caso onde "Antes" está fora da tolerância mas "Depois"
   está dentro — o ponto deve aparecer `APROVADO` mesmo assim.
5. Conclua, salve, sincronize, e abra o certificado no Histórico — a
   tabela de medições deve mostrar as duas colunas corretamente.

## Fluxo funcional (herdado das fases anteriores)

1. **Nova calibração** → abre a busca de instrumento.
2. Digite `PG-034` (ou deixe em branco para ver a lista toda) → toque
   no card do instrumento.
3. Confira os dados → **Confirmar instrumento**.
4. Deve aparecer o procedimento `P001 v3` (mesma unidade do
   instrumento, `bar`) → toque nele.
5. Deve aparecer o calibrador `CAL-017`, disponível (não vencido) →
   toque nele.
6. Tela de resumo com os três itens selecionados → **Continuar para
   medições** → preencha os 6 pontos → **Concluir calibração** → tela
   de resultado → **Salvar calibração** → confirma no **Histórico**.

## Testando o bloqueio de calibrador vencido

Não temos ainda tela de cadastro (isso é fora do escopo do MVP — os
cadastros vêm de dados mestres sincronizados). Para testar o bloqueio
agora, edite manualmente a validade no banco de teste do servidor:

```powershell
cd backend
python -c "from app.database.connection import SessionLocal; from app.models.calibrador import Calibrador; db = SessionLocal(); c = db.query(Calibrador).filter_by(codigo='CAL-017').first(); c.validade = '2020-01-01'; db.commit(); print('validade alterada para', c.validade)"
```

Isso muda o dado no **servidor** — mas a partir da Fase 6 o app lê do
IndexedDB local, que só é atualizado quando sincroniza. Então, com o
app **online**, toque em **"Atualizar dados"** na tela inicial antes
de refazer o fluxo (ou recarregue a página, que sincroniza sozinha ao
abrir). Só depois disso refaça o fluxo até a tela de calibrador: o
card deve aparecer bloqueado (borda vermelha), com o motivo
"Certificado vencido em 01/01/2020", e não deve ser possível tocar
nele para avançar.

Para reverter, rode o mesmo comando trocando a data para
`'2027-01-31'`.

## Notas de arquitetura desta fase

- `js/db.js` é a única fonte de dados para as telas de seleção
  (instrumentos/procedimentos/calibradores/pontos). `js/api.js` só é
  usado para sincronizar esses dados mestres e checar conectividade.
- O indicador de status no topo combina `navigator.onLine` com uma
  checagem real em `GET /health` — não é simulado.
- A filtragem de procedimentos compatíveis usa `tipo_instrumento` +
  `unidade` (ambos no cliente agora, já que os dados vêm do
  IndexedDB). Não filtra por faixa exata — a faixa é exibida para o
  técnico confirmar visualmente.
- O snapshot salvo em `calibracoes_locais` (instrumento/procedimento/
  calibrador) é uma cópia independente do momento da calibração — se
  o cadastro mudar depois numa sincronização, esse registro não é
  alterado retroativamente (rastreabilidade — seção 22 do documento
  original).
- Sem framework de propósito, por enquanto: a complexidade ainda não
  justifica React (ver seção 3 do prompt original). Reavaliar se a
  Fase 7 (fila de sincronização com retry) trouxer estado difícil de
  gerenciar manualmente.
