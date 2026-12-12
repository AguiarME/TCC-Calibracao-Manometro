# Fase 9 — Testes reais (critério de aceite do MVP)

Este é o "exame final" do projeto — a lista de testes que o documento
original definiu como critério de sucesso (seção 32) antes de
considerar o MVP pronto. Diferente das fases anteriores, aqui não se
escreve código novo (a menos que um teste revele um bug) — o objetivo
é *provar*, com o app rodando de verdade, que ele aguenta os
imprevistos do uso real.

Ambiente sugerido: API e frontend rodando na VM (`<IP-DO-SERVIDOR>`),
tablet conectado via VPN corporativa — igual ao que já validamos.

Marque cada item conforme for testando. Se algum falhar, anote o que
aconteceu — isso vira um bug a corrigir antes de fechar o MVP, não um
motivo para pular o teste.

---

## 1. Ciclo offline completo (o teste mais importante)

- [ ] Abrir o app no tablet com rede.
- [ ] Desligar a rede do tablet por completo (modo avião, ou
      desconectar da VPN).
- [ ] Selecionar um manômetro previamente sincronizado.
- [ ] Selecionar o procedimento.
- [ ] Selecionar o calibrador.
- [ ] Registrar todas as medições.
- [ ] Obter o resultado (aprovado/reprovado calculado em tela).
- [ ] Salvar a calibração — deve confirmar "salva neste tablet",
      status `PENDENTE`.
- [ ] **Fechar completamente o navegador/aba** (não só minimizar).
- [ ] Abrir de novo, ainda offline.
- [ ] Verificar que a calibração continua em Pendentes/Histórico —
      **nada pode ter se perdido**.
- [ ] Realizar mais 2 ou 3 calibrações offline, do mesmo jeito.
- [ ] Reconectar o tablet à rede/VPN.
- [ ] Verificar que a sincronização acontece sozinha (ou usar
      "Sincronizar agora").
- [ ] Conferir no `/docs` do backend (`GET /calibracoes`) que todas
      chegaram no servidor.
- [ ] Abrir o certificado de cada uma no Histórico e conferir os PDFs.

## 2. Reinicialização do tablet

- [ ] Com pelo menos uma calibração `PENDENTE` salva, reiniciar o
      tablet de verdade (não só fechar o navegador).
- [ ] Abrir o app de novo depois de religar.
- [ ] Confirmar que a pendência continua lá.

## 3. Queda de rede durante a sincronização

- [ ] Com uma calibração `PENDENTE`, reconectar a rede e, assim que a
      sincronização começar (ou logo antes de tocar "Sincronizar
      agora"), derrubar a rede de propósito no meio do processo.
- [ ] Confirmar que a calibração **não fica em estado inconsistente**:
      ou ficou `PENDENTE` (não sincronizou, vai tentar de novo depois)
      ou `SINCRONIZADO` (chegou antes de cair) — nunca duplicada, nunca
      corrompida.
- [ ] Reconectar e confirmar que sincroniza normalmente depois.

## 4. Duplicidade (idempotência)

- [ ] Depois que uma calibração já sincronizou (`SINCRONIZADO`), forçar
      o reenvio manualmente: no `/docs` do backend, chamar
      `POST /calibracoes` de novo com o **mesmo uuid** e os mesmos
      dados.
- [ ] Confirmar que o servidor **não cria um segundo registro** —
      `GET /calibracoes` continua mostrando só uma entrada para
      aquele uuid.

## 5. Dados inválidos / calibrador vencido / procedimento incompatível

- [ ] Vencer a validade de um calibrador (editar no banco, como já
      fizemos antes) e confirmar que, depois de sincronizar os dados
      mestres, ele aparece bloqueado na seleção — não dá pra prosseguir
      com ele.
- [ ] Tentar (via `/docs`) enviar uma calibração com um
      `ponto_procedimento_id` que não pertence ao procedimento
      informado — o servidor deve rejeitar com erro 400 claro, não
      aceitar silenciosamente.
- [ ] Tentar enviar uma calibração para um calibrador vencido
      diretamente na API (contornando a tela) — o servidor precisa
      recusar mesmo assim (a validação de negócio não pode depender só
      da interface bloquear).

## 6. Múltiplas calibrações offline em sequência

- [ ] Sem religar a rede em nenhum momento, fazer 5+ calibrações
      seguidas no mesmo tablet, incluindo pelo menos uma reprovada de
      propósito (medir fora da tolerância).
- [ ] Confirmar que todas ficam listadas corretamente em Pendentes,
      com o resultado certo (aprovado/reprovado) mostrado mesmo antes
      de sincronizar.

## 7. Rastreabilidade ponta a ponta

Escolha uma calibração já com certificado gerado e confirme que dá
para responder, sem ambiguidade:

- [ ] Qual instrumento foi calibrado (TAG, fabricante, modelo, nº de
      série)?
- [ ] Qual procedimento e qual versão dele foram usados?
- [ ] Quais eram as tolerâncias daquele procedimento?
- [ ] Qual calibrador foi usado e qual o número do certificado dele?
- [ ] Quais foram as medições originais, ponto a ponto?
- [ ] Quando a calibração foi realizada?

Tudo isso precisa estar tanto no PDF quanto recuperável no banco.

---

## Resultado deste roteiro

Quando todos os itens acima passarem, o critério de sucesso do
documento original (seção 32) está cumprido: o técnico consegue
realizar uma calibração completa sem rede, e o sistema sincroniza
depois sem perda, duplicidade ou alteração das informações originais.
