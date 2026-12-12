/**
 * Telas e fluxo do app. Instrumentos, procedimentos, calibradores e pontos são
 * lidos do IndexedDB (js/db.js), que sincronizarDadosMestres() atualiza quando
 * há rede. "Salvar calibração" grava só no IndexedDB (status PENDENTE) e
 * sincronizarCalibracoesPendentes() envia a fila para o servidor.
 *
 * Fluxo: home -> buscar-instrumento -> conferir-instrumento -> selecionar-procedimento
 *        -> selecionar-calibrador -> resumo -> medicoes -> resultado
 * Também a partir da home: pendentes, historico, admin.
 */

const state = {
  instrumentos: [],
  instrumentoSelecionado: null,
  procedimentoSelecionado: null,
  calibradorSelecionado: null,
  pontos: [],
  medicoes: {}, // pontoId -> { valorMedidoAntes, erroAntes, valorMedidoDepois, erroDepois, situacao }
  calibracaoUuid: null,
  dataCalibracao: null,
  contagemResultado: null, // { aprovados, reprovados, resultadoFinal }
  calibracaoSalva: false,
};

function gerarUuid() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  // Sem crypto.randomUUID (página aberta por http fora de localhost).
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const screenHistory = [];

function showScreen(name, { pushHistory = true } = {}) {
  if (pushHistory) {
    const atual = document.querySelector(".screen.is-active");
    if (atual) screenHistory.push(atual.dataset.screen);
  }
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("is-active", el.dataset.screen === name);
  });
}

function voltar() {
  const anterior = screenHistory.pop();
  if (anterior) {
    showScreen(anterior, { pushHistory: false });
  } else {
    showScreen("home", { pushHistory: false });
  }
}

/* Status de conexão: o evento do navegador mais uma checagem real na API.
   Offline é um modo normal de uso, não um erro. */
async function atualizarStatusConexao() {
  const pill = document.getElementById("api-status-pill");
  const label = pill.querySelector(".status-pill__label");

  if (!navigator.onLine) {
    pill.dataset.state = "offline";
    label.textContent = "Offline — usando dados locais";
    return;
  }

  pill.dataset.state = "checando";
  label.textContent = "Verificando conexão…";

  try {
    await Api.checarSaude();
    pill.dataset.state = "ok";
    label.textContent = "Online";
    sincronizarCalibracoesPendentes({ silencioso: true });
  } catch (erro) {
    pill.dataset.state = "offline";
    label.textContent = "Offline — usando dados locais";
  }
}

/* Baixa instrumentos, calibradores, procedimentos e pontos da API e substitui
   a cópia local. Roda ao abrir o app e no botão "Atualizar dados". */
async function sincronizarDadosMestres({ silencioso = false } = {}) {
  const status = document.getElementById("sync-dados-status");

  if (!navigator.onLine) {
    if (!silencioso && status) {
      status.textContent = "Sem conexão — não é possível atualizar os dados agora.";
    }
    return false;
  }

  if (!silencioso && status) {
    status.textContent = "Atualizando dados…";
  }

  try {
    const [instrumentos, calibradores, procedimentos] = await Promise.all([
      Api.buscarInstrumentos(),
      Api.listarCalibradores(),
      Api.listarProcedimentos(),
    ]);

    await DB.substituirTodos("instrumentos", instrumentos);
    await DB.substituirTodos("calibradores", calibradores);
    await DB.substituirTodos("procedimentos", procedimentos);

    const todosPontos = [];
    for (const proc of procedimentos) {
      const pontos = await Api.listarPontosProcedimento(proc.id);
      pontos.forEach((p) => todosPontos.push({ ...p, procedimento_id: proc.id }));
    }
    await DB.substituirTodos("pontos_procedimento", todosPontos);

    await DB.definirMeta("ultima_sincronizacao", new Date().toISOString());
    await atualizarRotuloUltimaSincronizacao();

    if (!silencioso && status) {
      status.textContent = "Dados atualizados.";
    }
    return true;
  } catch (erro) {
    if (!silencioso && status) {
      status.textContent = "Não foi possível atualizar os dados agora.";
    }
    return false;
  }
}

async function atualizarRotuloUltimaSincronizacao() {
  const label = document.getElementById("ultima-sincronizacao-label");
  if (!label) return;
  const valor = await DB.obterMeta("ultima_sincronizacao");
  label.textContent = valor
    ? `Dados atualizados em ${new Date(valor).toLocaleString("pt-BR")}`
    : "Dados ainda não sincronizados neste tablet";
}

async function atualizarContadorPendentes() {
  const label = document.getElementById("pendentes-count-label");
  if (!label) return;
  const pendentes = await DB.obterPorIndice("calibracoes_locais", "por_status", "PENDENTE");
  label.textContent =
    pendentes.length === 0
      ? "Nenhuma calibração pendente"
      : `${pendentes.length} calibração(ões) pendente(s)`;
}

/* Painel da home (GET /dashboard/resumo). É um agregado do servidor, então a
   última resposta fica guardada no IndexedDB para aparecer também offline. */
async function carregarDashboard() {
  const statCalibrados = document.getElementById("dashboard-calibrados");
  const statPendentes = document.getElementById("dashboard-pendentes");
  const ultimasContainer = document.getElementById("dashboard-ultimas");
  if (!statCalibrados) return;

  let resumo = null;
  if (navigator.onLine) {
    try {
      resumo = await Api.obterDashboardResumo();
      await DB.definirMeta("dashboard_resumo", resumo);
    } catch (erro) {
      resumo = await DB.obterMeta("dashboard_resumo");
    }
  } else {
    resumo = await DB.obterMeta("dashboard_resumo");
  }

  ultimasContainer.innerHTML = "";

  if (!resumo) {
    statCalibrados.textContent = "—";
    statPendentes.textContent = "—";
    ultimasContainer.appendChild(
      criarMensagemEstado("Painel ainda não disponível offline neste tablet.")
    );
    return;
  }

  statCalibrados.textContent = resumo.total_calibrados;
  statPendentes.textContent = resumo.total_pendentes;

  if (resumo.ultimas_calibracoes.length === 0) {
    ultimasContainer.appendChild(criarMensagemEstado("Nenhuma calibração sincronizada ainda."));
    return;
  }

  const titulo = document.createElement("p");
  titulo.className = "dashboard-ultimas__titulo";
  titulo.textContent = "Últimas calibrações";
  ultimasContainer.appendChild(titulo);

  resumo.ultimas_calibracoes.slice(0, 5).forEach((c) => {
    const linha = document.createElement("div");
    linha.className = "dashboard-ultimas__item";

    linha.appendChild(criarNameplate(c.instrumento_tag));

    const badge = document.createElement("span");
    badge.className = c.resultado === "REPROVADO" ? "badge badge--danger" : "badge badge--success";
    badge.textContent = c.resultado || "—";
    linha.appendChild(badge);

    const data = document.createElement("span");
    data.className = "dashboard-ultimas__data";
    data.textContent = new Date(c.data_calibracao).toLocaleDateString("pt-BR");
    linha.appendChild(data);

    ultimasContainer.appendChild(linha);
  });
}

/* Fila de sincronização: envia cada calibração PENDENTE para POST /calibracoes
   (idempotente por uuid; o servidor recalcula tudo).
   - falha de rede: continua PENDENTE e é tentada de novo depois;
   - 400 do servidor (ex.: calibrador venceu depois do serviço): vira ERRO,
     porque repetir não resolve e alguém precisa olhar. */
let sincronizacaoEmAndamento = false;

async function sincronizarCalibracoesPendentes({ silencioso = false } = {}) {
  if (sincronizacaoEmAndamento) return;
  if (!navigator.onLine) return;

  sincronizacaoEmAndamento = true;
  const status = document.getElementById("sync-fila-status");

  try {
    const pendentes = await DB.obterPorIndice("calibracoes_locais", "por_status", "PENDENTE");

    if (pendentes.length === 0) {
      if (!silencioso && status) status.textContent = "Nenhuma calibração pendente.";
      return;
    }

    let enviadas = 0;
    let comErro = 0;

    for (let i = 0; i < pendentes.length; i++) {
      const registro = pendentes[i];
      if (!silencioso && status) {
        status.textContent = `Enviando ${i + 1} de ${pendentes.length}…`;
      }

      const payload = {
        uuid: registro.uuid,
        instrumento_id: registro.instrumento.id,
        procedimento_id: registro.procedimento.id,
        calibrador_id: registro.calibrador.id,
        data_calibracao: registro.data_calibracao,
        medicoes: registro.medicoes.map((m) => ({
          ponto_procedimento_id: m.ponto_procedimento_id,
          valor_medido_antes: m.valor_medido_antes,
          valor_medido_depois: m.valor_medido_depois,
        })),
      };

      try {
        await Api.salvarCalibracao(payload);
        registro.status_sincronizacao = "SINCRONIZADO";
        registro.data_sincronizacao = new Date().toISOString();
        registro.erro_mensagem = null;
        await DB.salvar("calibracoes_locais", registro);
        enviadas++;
      } catch (erro) {
        registro.tentativas = (registro.tentativas || 0) + 1;
        registro.ultima_tentativa = new Date().toISOString();

        if (erro.status === 400) {
          // Erro de validação de negócio — não adianta tentar de novo sozinho.
          registro.status_sincronizacao = "ERRO";
          registro.erro_mensagem = erro.message;
        } else {
          // Falha de rede/servidor indisponível — mantém PENDENTE.
          registro.erro_mensagem = "Falha de conexão — será tentado novamente.";
        }
        await DB.salvar("calibracoes_locais", registro);
        comErro++;
      }
    }

    if (!silencioso && status) {
      const partes = [];
      if (enviadas > 0) partes.push(`${enviadas} sincronizada(s)`);
      if (comErro > 0) partes.push(`${comErro} com falha`);
      status.textContent = partes.join(" · ") || "Concluído.";
    }

    atualizarContadorPendentes();

    const telaPendentesAtiva = document.querySelector(
      '.screen[data-screen="pendentes"].is-active'
    );
    if (telaPendentesAtiva) {
      renderizarListaPendentes();
    }
  } finally {
    sincronizacaoEmAndamento = false;
  }
}

/* Tela inicial */
function limparCalibracaoEmAndamento() {
  state.instrumentoSelecionado = null;
  state.procedimentoSelecionado = null;
  state.calibradorSelecionado = null;
  state.pontos = [];
  state.medicoes = {};
  state.calibracaoUuid = null;
  state.dataCalibracao = null;
  state.contagemResultado = null;
  state.calibracaoSalva = false;
  screenHistory.length = 0;
}

function irParaHome() {
  limparCalibracaoEmAndamento();
  showScreen("home", { pushHistory: false });
  atualizarStatusConexao();
  atualizarRotuloUltimaSincronizacao();
  atualizarContadorPendentes();
  carregarDashboard();
}

function iniciarNovaCalibracao() {
  // O uuid nasce aqui, no início, e é o identificador definitivo da calibração.
  state.calibracaoUuid = gerarUuid();
  showScreen("buscar-instrumento");
  carregarInstrumentos();
}

/* Chamada pela tela de resultado: vai direto à busca, sem passar pela home,
   porque o comum é calibrar vários instrumentos em sequência. */
function iniciarNovaCalibracaoRapida() {
  limparCalibracaoEmAndamento();
  state.calibracaoUuid = gerarUuid();
  showScreen("buscar-instrumento", { pushHistory: false });
  carregarInstrumentos();
}

/* Buscar e selecionar instrumento */
async function carregarInstrumentos() {
  const lista = document.getElementById("lista-instrumentos");
  lista.innerHTML = "";
  lista.appendChild(criarMensagemEstado("Carregando instrumentos…"));

  try {
    state.instrumentos = await DB.obterTodos("instrumentos");

    if (state.instrumentos.length === 0) {
      lista.innerHTML = "";
      lista.appendChild(
        criarMensagemEstado(
          "Nenhum instrumento sincronizado neste tablet ainda.",
          "Conecte-se à rede e use \"Atualizar dados\" na tela inicial."
        )
      );
      return;
    }

    renderizarListaInstrumentos(state.instrumentos);
  } catch (erro) {
    lista.innerHTML = "";
    lista.appendChild(
      criarMensagemEstado("Não foi possível ler os instrumentos salvos neste tablet.", "", true)
    );
  }
}

function filtrarInstrumentos(termo) {
  const termoNormalizado = termo.trim().toLowerCase();
  if (!termoNormalizado) {
    renderizarListaInstrumentos(state.instrumentos);
    return;
  }
  const filtrados = state.instrumentos.filter(
    (i) =>
      i.tag.toLowerCase().includes(termoNormalizado) ||
      i.numero_serie.toLowerCase().includes(termoNormalizado)
  );
  renderizarListaInstrumentos(filtrados);
}

function renderizarListaInstrumentos(instrumentos) {
  const lista = document.getElementById("lista-instrumentos");
  lista.innerHTML = "";

  if (instrumentos.length === 0) {
    lista.appendChild(
      criarMensagemEstado(
        "Nenhum instrumento encontrado.",
        "Confira a TAG ou o número de série digitado."
      )
    );
    return;
  }

  instrumentos.forEach((instrumento) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "card card-tap";
    card.addEventListener("click", () => selecionarInstrumento(instrumento));

    const main = document.createElement("div");
    main.className = "card__main";

    const titleRow = document.createElement("div");
    titleRow.className = "card__title-row";
    titleRow.appendChild(criarNameplate(instrumento.tag));
    const badge = document.createElement("span");
    badge.className = "badge badge--muted";
    badge.textContent = instrumento.tipo;
    titleRow.appendChild(badge);
    if (instrumento.status_calibracao) {
      titleRow.appendChild(criarBadgeStatusCalibracao(instrumento.status_calibracao));
    }
    main.appendChild(titleRow);

    const meta = document.createElement("div");
    meta.className = "card__meta";
    meta.textContent = `${instrumento.fabricante} · ${instrumento.modelo}`;
    main.appendChild(meta);

    const meta2 = document.createElement("div");
    meta2.className = "card__meta";
    meta2.textContent = `${formatarNumero(instrumento.faixa_min)} a ${formatarNumero(
      instrumento.faixa_max
    )} ${instrumento.unidade}`;
    main.appendChild(meta2);

    card.appendChild(main);

    card.appendChild(criarChevron());

    lista.appendChild(card);
  });
}

function selecionarInstrumento(instrumento) {
  state.instrumentoSelecionado = instrumento;
  renderizarConferirInstrumento();
  showScreen("conferir-instrumento");
}

function renderizarConferirInstrumento() {
  const container = document.getElementById("conferir-instrumento-dados");
  container.innerHTML = "";
  const i = state.instrumentoSelecionado;

  const card = document.createElement("div");
  card.className = "card";

  const titleRow = document.createElement("div");
  titleRow.className = "card__title-row";
  titleRow.appendChild(criarNameplate(i.tag));
  const badgeStatus = document.createElement("span");
  badgeStatus.className = "badge badge--success";
  badgeStatus.textContent = i.status;
  titleRow.appendChild(badgeStatus);
  if (i.status_calibracao) {
    titleRow.appendChild(criarBadgeStatusCalibracao(i.status_calibracao));
  }
  card.appendChild(titleRow);

  const linhas = [
    ["Fabricante", i.fabricante],
    ["Modelo", i.modelo],
    ["Número de série", i.numero_serie],
    ["Faixa", `${formatarNumero(i.faixa_min)} a ${formatarNumero(i.faixa_max)} ${i.unidade}`],
    ["Localização", i.localizacao || "Não informada"],
  ];

  if (i.validade_calibracao) {
    linhas.push(["Validade da calibração", formatarData(i.validade_calibracao)]);
  }

  linhas.forEach(([rotulo, valor]) => {
    const valorEl = document.createElement("span");
    valorEl.className = "card__meta";
    valorEl.textContent = valor;
    card.appendChild(criarLinhaResumo(rotulo, valorEl));
  });

  container.appendChild(card);

  const botaoEditar = document.createElement("button");
  botaoEditar.type = "button";
  botaoEditar.className = "home__admin-link";
  botaoEditar.textContent = "Editar dados deste instrumento";
  botaoEditar.addEventListener("click", irParaEditarInstrumento);
  container.appendChild(botaoEditar);
}

/* Editar instrumento: grava no servidor (exige rede) e atualiza a cópia local.
   Só corrige instrumentos existentes; não cria novos. */
const CAMPOS_EDICAO_INSTRUMENTO = [
  ["tag", "TAG"],
  ["fabricante", "Fabricante"],
  ["modelo", "Modelo"],
  ["numero_serie", "Número de série"],
  ["faixa_min", "Faixa mínima"],
  ["faixa_max", "Faixa máxima"],
  ["unidade", "Unidade"],
  ["localizacao", "Localização"],
];

function irParaEditarInstrumento() {
  const i = state.instrumentoSelecionado;
  const container = document.getElementById("editar-instrumento-campos");
  container.innerHTML = "";

  CAMPOS_EDICAO_INSTRUMENTO.forEach(([campo, rotulo]) => {
    const label = document.createElement("label");
    label.className = "admin-field-label";
    label.setAttribute("for", `editar-campo-${campo}`);
    label.textContent = rotulo;

    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = campo === "faixa_min" || campo === "faixa_max" ? "decimal" : "text";
    input.id = `editar-campo-${campo}`;
    input.className = "search-input";
    input.value = i[campo] != null ? i[campo] : "";

    container.appendChild(label);
    container.appendChild(input);
  });

  document.getElementById("editar-instrumento-feedback").innerHTML = "";
  showScreen("editar-instrumento");
}

async function salvarEdicaoInstrumento() {
  const botao = document.getElementById("btn-editar-instrumento-salvar");
  const feedback = document.getElementById("editar-instrumento-feedback");
  feedback.innerHTML = "";

  const payload = {};
  CAMPOS_EDICAO_INSTRUMENTO.forEach(([campo]) => {
    const valorBruto = document.getElementById(`editar-campo-${campo}`).value.trim();
    if (campo === "faixa_min" || campo === "faixa_max") {
      const numero = Number(valorBruto.replace(",", "."));
      if (valorBruto !== "" && !Number.isNaN(numero)) payload[campo] = numero;
    } else if (valorBruto !== "") {
      payload[campo] = valorBruto;
    }
  });

  botao.disabled = true;
  botao.textContent = "Salvando…";

  try {
    const atualizado = await Api.atualizarInstrumento(state.instrumentoSelecionado.id, payload);
    await DB.salvar("instrumentos", atualizado);
    state.instrumentoSelecionado = atualizado;

    feedback.appendChild(
      criarFeedbackSalvamento(true, "Instrumento atualizado.", "As mudanças já valem para a próxima seleção de procedimento.")
    );
    renderizarConferirInstrumento();
    showScreen("conferir-instrumento", { pushHistory: false });
  } catch (erro) {
    feedback.appendChild(
      criarFeedbackSalvamento(false, "Não foi possível salvar as alterações.", erro.message || "")
    );
  } finally {
    botao.disabled = false;
    botao.textContent = "Salvar alterações";
  }
}

function confirmarInstrumento() {
  showScreen("selecionar-procedimento");
  carregarProcedimentos();
}

/* Selecionar procedimento */
async function carregarProcedimentos() {
  const lista = document.getElementById("lista-procedimentos");
  lista.innerHTML = "";
  lista.appendChild(criarMensagemEstado("Carregando procedimentos…"));

  const instrumento = state.instrumentoSelecionado;

  try {
    const todos = await DB.obterTodos("procedimentos");
    const compativeis = todos.filter((p) => p.status === "ATIVO" && procedimentoCompativel(p, instrumento));

    if (compativeis.length === 0) {
      lista.innerHTML = "";
      lista.appendChild(
        criarMensagemEstado(
          "Nenhum procedimento compatível encontrado.",
          `Não há procedimento salvo neste tablet que cubra a faixa de ${instrumento.tag}.`
        )
      );
      return;
    }

    lista.innerHTML = "";
    for (const proc of compativeis) {
      const pontos = await DB.obterPorIndice("pontos_procedimento", "por_procedimento", proc.id);
      lista.appendChild(criarCardProcedimento(proc, pontos.length));
    }
  } catch (erro) {
    lista.innerHTML = "";
    lista.appendChild(
      criarMensagemEstado("Não foi possível ler os procedimentos salvos neste tablet.", "", true)
    );
  }
}

/* Compatível = mesmo tipo e unidade, e a faixa do procedimento cobre a do
   instrumento. Instrumento sem faixa máxima (0 ou vazia) pula a checagem de
   faixa e vê todos os procedimentos do mesmo tipo e unidade. */
function procedimentoCompativel(procedimento, instrumento) {
  const mesmoTipo =
    normalizarComparacao(procedimento.tipo_instrumento) === normalizarComparacao(instrumento.tipo);
  const mesmaUnidade =
    normalizarComparacao(procedimento.unidade) === normalizarComparacao(instrumento.unidade);
  if (!mesmoTipo || !mesmaUnidade) return false;

  const instrumentoSemFaixaMax = !instrumento.faixa_max || Number(instrumento.faixa_max) === 0;
  if (instrumentoSemFaixaMax) return true;

  const cobreMinimo = Number(procedimento.faixa_min) <= Number(instrumento.faixa_min);
  const cobreMaximo = Number(procedimento.faixa_max) >= Number(instrumento.faixa_max);
  return cobreMinimo && cobreMaximo;
}

function criarCardProcedimento(procedimento, quantidadePontos) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "card card-tap";
  card.addEventListener("click", () => selecionarProcedimento(procedimento));

  const main = document.createElement("div");
  main.className = "card__main";

  const titleRow = document.createElement("div");
  titleRow.className = "card__title-row";
  titleRow.appendChild(criarNameplate(`${procedimento.codigo} v${procedimento.versao}`));
  main.appendChild(titleRow);

  const nome = document.createElement("div");
  nome.className = "card__name";
  nome.textContent = procedimento.nome;
  main.appendChild(nome);

  const meta = document.createElement("div");
  meta.className = "card__meta";
  meta.textContent = `${formatarNumero(procedimento.faixa_min)} a ${formatarNumero(
    procedimento.faixa_max
  )} ${procedimento.unidade} · ${quantidadePontos} pontos de calibração`;
  main.appendChild(meta);

  card.appendChild(main);

  card.appendChild(criarChevron());

  return card;
}

function selecionarProcedimento(procedimento) {
  state.procedimentoSelecionado = procedimento;
  showScreen("selecionar-calibrador");
  carregarCalibradores();
}

/* Selecionar calibrador */
async function carregarCalibradores() {
  const lista = document.getElementById("lista-calibradores");
  lista.innerHTML = "";
  lista.appendChild(criarMensagemEstado("Carregando calibradores…"));

  try {
    const calibradores = await DB.obterTodos("calibradores");
    lista.innerHTML = "";

    if (calibradores.length === 0) {
      lista.appendChild(
        criarMensagemEstado(
          "Nenhum calibrador sincronizado neste tablet ainda.",
          "Conecte-se à rede e use \"Atualizar dados\" na tela inicial."
        )
      );
      return;
    }

    calibradores.forEach((cal) => lista.appendChild(criarCardCalibrador(cal)));
  } catch (erro) {
    lista.innerHTML = "";
    lista.appendChild(
      criarMensagemEstado("Não foi possível ler os calibradores salvos neste tablet.", "", true)
    );
  }
}

function avaliarCalibrador(calibrador) {
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const validade = new Date(calibrador.validade + "T00:00:00");
  const vencido = validade < hoje;

  if (calibrador.status !== "ATIVO") {
    return { bloqueado: true, motivo: `Calibrador ${calibrador.status.toLowerCase()}.` };
  }
  if (vencido) {
    return {
      bloqueado: true,
      motivo: `Certificado vencido em ${formatarData(calibrador.validade)}.`,
    };
  }
  return { bloqueado: false, motivo: null };
}

function criarCardCalibrador(calibrador) {
  const avaliacao = avaliarCalibrador(calibrador);

  const card = document.createElement("button");
  card.type = "button";
  card.className = "card card-tap" + (avaliacao.bloqueado ? " is-blocked" : "");
  if (avaliacao.bloqueado) {
    card.setAttribute("aria-disabled", "true");
  } else {
    card.addEventListener("click", () => selecionarCalibrador(calibrador));
  }

  const main = document.createElement("div");
  main.className = "card__main";

  const titleRow = document.createElement("div");
  titleRow.className = "card__title-row";
  titleRow.appendChild(criarNameplate(calibrador.codigo));
  const badge = document.createElement("span");
  badge.className = avaliacao.bloqueado ? "badge badge--danger" : "badge badge--success";
  badge.textContent = avaliacao.bloqueado ? "Bloqueado" : "Disponível";
  titleRow.appendChild(badge);
  main.appendChild(titleRow);

  const nome = document.createElement("div");
  nome.className = "card__name";
  nome.textContent = `${calibrador.fabricante} ${calibrador.modelo}`;
  main.appendChild(nome);

  const meta = document.createElement("div");
  meta.className = "card__meta";
  meta.textContent = `Certificado ${calibrador.certificado_numero} · válido até ${formatarData(
    calibrador.validade
  )}`;
  main.appendChild(meta);

  if (avaliacao.bloqueado) {
    const motivo = document.createElement("div");
    motivo.className = "card__reason";
    motivo.textContent = avaliacao.motivo;
    main.appendChild(motivo);
  }

  card.appendChild(main);

  if (!avaliacao.bloqueado) {
    card.appendChild(criarChevron());
  }

  return card;
}

function selecionarCalibrador(calibrador) {
  state.calibradorSelecionado = calibrador;
  renderizarResumo();
  showScreen("resumo");
}

/* Medições: o erro e a situação são calculados em tela; só "Salvar calibração" grava. */
async function irParaMedicoes() {
  showScreen("medicoes");
  const lista = document.getElementById("lista-medicoes");
  lista.innerHTML = "";
  lista.appendChild(criarMensagemEstado("Carregando pontos do procedimento…"));

  document.getElementById("medicoes-subtitulo").textContent =
    `${state.procedimentoSelecionado.codigo} v${state.procedimentoSelecionado.versao} · registre antes e depois em cada ponto`;

  try {
    const pontos = await DB.obterPorIndice(
      "pontos_procedimento",
      "por_procedimento",
      state.procedimentoSelecionado.id
    );
    state.pontos = pontos.slice().sort((a, b) => a.ordem - b.ordem);
    state.medicoes = {};
    state.pontos.forEach((p) => {
      state.medicoes[p.id] = {
        valorMedidoAntes: null,
        erroAntes: null,
        valorMedidoDepois: null,
        erroDepois: null,
        situacao: "INCOMPLETO",
      };
    });
    renderizarListaMedicoes();
    atualizarBotaoConcluir();
  } catch (erro) {
    lista.innerHTML = "";
    lista.appendChild(
      criarMensagemEstado("Não foi possível ler os pontos deste procedimento.", "", true)
    );
  }
}

function renderizarListaMedicoes() {
  const lista = document.getElementById("lista-medicoes");
  lista.innerHTML = "";

  state.pontos.forEach((ponto) => {
    const card = document.createElement("div");
    card.className = "measurement-card";

    const header = document.createElement("div");
    header.className = "measurement-card__header";

    const ordem = document.createElement("span");
    ordem.className = "measurement-card__ordem";
    ordem.textContent = `Ponto ${ponto.ordem}`;
    header.appendChild(ordem);

    header.appendChild(
      criarNameplate(`Nominal ${formatarNumeroBR(ponto.valor_nominal)}`)
    );
    card.appendChild(header);

    const linhaInputs = document.createElement("div");
    linhaInputs.className = "measurement-input-pair";

    const campoAntes = document.createElement("div");
    campoAntes.className = "measurement-input-group";
    const labelAntes = document.createElement("label");
    labelAntes.className = "measurement-input-label";
    labelAntes.textContent = "Antes";
    const inputAntes = document.createElement("input");
    inputAntes.type = "text";
    inputAntes.inputMode = "decimal";
    inputAntes.placeholder = "Como encontrado";
    inputAntes.className = "measurement-input";
    inputAntes.setAttribute("aria-label", `Valor medido antes, ponto ${ponto.ordem}`);
    inputAntes.addEventListener("input", (ev) => processarMedicao(ponto, "antes", ev.target.value));
    campoAntes.appendChild(labelAntes);
    campoAntes.appendChild(inputAntes);

    const campoDepois = document.createElement("div");
    campoDepois.className = "measurement-input-group";
    const labelDepois = document.createElement("label");
    labelDepois.className = "measurement-input-label";
    labelDepois.textContent = "Depois";
    const inputDepois = document.createElement("input");
    inputDepois.type = "text";
    inputDepois.inputMode = "decimal";
    inputDepois.placeholder = "Como deixado";
    inputDepois.className = "measurement-input";
    inputDepois.setAttribute("aria-label", `Valor medido depois, ponto ${ponto.ordem}`);
    inputDepois.addEventListener("input", (ev) => processarMedicao(ponto, "depois", ev.target.value));
    campoDepois.appendChild(labelDepois);
    campoDepois.appendChild(inputDepois);

    linhaInputs.appendChild(campoAntes);
    linhaInputs.appendChild(campoDepois);
    card.appendChild(linhaInputs);

    const result = document.createElement("div");
    result.className = "measurement-result";
    result.id = `resultado-ponto-${ponto.id}`;
    result.appendChild(criarConteudoResultadoPonto(ponto, state.medicoes[ponto.id]));
    card.appendChild(result);

    lista.appendChild(card);
  });
}

function processarMedicao(ponto, momento, valorTexto) {
  const normalizado = valorTexto.trim().replace(",", ".");
  const valor = normalizado === "" ? NaN : Number(normalizado);
  const medicaoAtual = state.medicoes[ponto.id];

  if (momento === "antes") {
    medicaoAtual.valorMedidoAntes = Number.isNaN(valor) ? null : valor;
    medicaoAtual.erroAntes = Number.isNaN(valor) ? null : valor - Number(ponto.valor_nominal);
  } else {
    medicaoAtual.valorMedidoDepois = Number.isNaN(valor) ? null : valor;
    medicaoAtual.erroDepois = Number.isNaN(valor) ? null : valor - Number(ponto.valor_nominal);
  }

  // A situação depende só da leitura de "depois"; a de "antes" é registro.
  if (medicaoAtual.valorMedidoAntes === null || medicaoAtual.valorMedidoDepois === null) {
    medicaoAtual.situacao = "INCOMPLETO";
  } else {
    const dentroTolerancia = Math.abs(medicaoAtual.erroDepois) <= Number(ponto.tolerancia) + 1e-9;
    medicaoAtual.situacao = dentroTolerancia ? "APROVADO" : "REPROVADO";
  }

  const resultEl = document.getElementById(`resultado-ponto-${ponto.id}`);
  resultEl.innerHTML = "";
  resultEl.appendChild(criarConteudoResultadoPonto(ponto, medicaoAtual));

  atualizarBotaoConcluir();
}

function criarConteudoResultadoPonto(ponto, medicao) {
  const frag = document.createDocumentFragment();

  const erroSpan = document.createElement("span");
  erroSpan.className = "measurement-result__erro";
  if (medicao.erroDepois === null) {
    erroSpan.textContent = `Tolerância ±${formatarNumeroBR(ponto.tolerancia)}`;
  } else {
    const erroAntesTexto =
      medicao.erroAntes === null ? "—" : formatarErroBR(medicao.erroAntes);
    erroSpan.textContent =
      `Erro antes ${erroAntesTexto} · depois ${formatarErroBR(medicao.erroDepois)} ` +
      `(tol. ±${formatarNumeroBR(ponto.tolerancia)})`;
  }
  frag.appendChild(erroSpan);

  const badge = document.createElement("span");
  const classePorSituacao = {
    APROVADO: "badge badge--success",
    REPROVADO: "badge badge--danger",
    INCOMPLETO: "badge badge--muted",
  };
  badge.className = classePorSituacao[medicao.situacao];
  badge.textContent = medicao.situacao;
  frag.appendChild(badge);

  return frag;
}

function todasMedicoesCompletas() {
  return state.pontos.every((p) => state.medicoes[p.id].situacao !== "INCOMPLETO");
}

function atualizarBotaoConcluir() {
  document.getElementById("btn-concluir-calibracao").disabled = !todasMedicoesCompletas();
}

function concluirCalibracao() {
  const situacoes = state.pontos.map((p) => state.medicoes[p.id].situacao);
  const aprovados = situacoes.filter((s) => s === "APROVADO").length;
  const reprovados = situacoes.filter((s) => s === "REPROVADO").length;
  const resultadoFinal = reprovados > 0 ? "REPROVADO" : "APROVADO";

  state.dataCalibracao = new Date().toISOString();
  state.contagemResultado = { aprovados, reprovados, resultadoFinal };
  state.calibracaoSalva = false;

  renderizarResultado(state.contagemResultado);
  document.getElementById("resultado-salvar-feedback").innerHTML = "";
  const btnSalvar = document.getElementById("btn-salvar-calibracao");
  btnSalvar.disabled = false;
  btnSalvar.textContent = "Salvar calibração";
  showScreen("resultado");
}

/* Salvar calibração: grava no IndexedDB como PENDENTE, com ou sem rede. */
async function salvarCalibracao() {
  const btnSalvar = document.getElementById("btn-salvar-calibracao");
  const feedback = document.getElementById("resultado-salvar-feedback");
  feedback.innerHTML = "";
  btnSalvar.disabled = true;
  btnSalvar.textContent = "Salvando…";

  const i = state.instrumentoSelecionado;
  const proc = state.procedimentoSelecionado;
  const cal = state.calibradorSelecionado;

  const registro = {
    uuid: state.calibracaoUuid,
    data_criacao: new Date().toISOString(), // quando foi salvo neste tablet
    data_calibracao: state.dataCalibracao, // quando a calibração foi realizada
    status_sincronizacao: "PENDENTE",
    tentativas: 0,
    ultima_tentativa: null,
    erro_mensagem: null,
    resultado: state.contagemResultado.resultadoFinal,
    // Cópia dos cadastros no momento do serviço: se o instrumento for editado
    // depois, o registro mostra o que foi realmente usado.
    instrumento: { ...i },
    procedimento: { ...proc },
    calibrador: { ...cal },
    medicoes: state.pontos.map((p) => ({
      ponto_procedimento_id: p.id,
      ordem: p.ordem,
      valor_nominal: p.valor_nominal,
      tolerancia: p.tolerancia,
      valor_medido_antes: state.medicoes[p.id].valorMedidoAntes,
      erro_antes: state.medicoes[p.id].erroAntes,
      valor_medido_depois: state.medicoes[p.id].valorMedidoDepois,
      erro_depois: state.medicoes[p.id].erroDepois,
      resultado: state.medicoes[p.id].situacao,
    })),
  };

  try {
    await DB.salvar("calibracoes_locais", registro);
    state.calibracaoSalva = true;
    feedback.appendChild(
      criarFeedbackSalvamento(
        true,
        "Calibração salva",
        "Esta calibração está armazenada neste tablet e será enviada ao " +
          "servidor quando houver conexão. Status: PENDENTE."
      )
    );
    btnSalvar.textContent = "Calibração salva neste tablet";
    btnSalvar.disabled = true;
    atualizarContadorPendentes();
  } catch (erro) {
    feedback.appendChild(
      criarFeedbackSalvamento(
        false,
        "Não foi possível salvar a calibração neste tablet.",
        erro && erro.message ? erro.message : ""
      )
    );
    btnSalvar.textContent = "Tentar salvar novamente";
    btnSalvar.disabled = false;
  }
}

function criarFeedbackSalvamento(sucesso, titulo, detalhe) {
  const div = document.createElement("div");
  div.className = "save-feedback " + (sucesso ? "save-feedback--sucesso" : "save-feedback--erro");
  const t = document.createElement("div");
  t.className = "save-feedback__title";
  t.textContent = titulo;
  div.appendChild(t);
  if (detalhe) {
    const d = document.createElement("div");
    d.textContent = detalhe;
    div.appendChild(d);
  }
  return div;
}

function renderizarResultado({ aprovados, reprovados, resultadoFinal }) {
  const container = document.getElementById("resultado-dados");
  container.innerHTML = "";

  container.appendChild(criarCardResumoCalibracao());

  const counts = document.createElement("div");
  counts.className = "result-counts";
  [
    ["Pontos", state.pontos.length],
    ["Aprovados", aprovados],
    ["Reprovados", reprovados],
  ].forEach(([label, valor]) => {
    const item = document.createElement("div");
    const v = document.createElement("div");
    v.className = "result-count__value";
    v.textContent = valor;
    const l = document.createElement("div");
    l.className = "result-count__label";
    l.textContent = label;
    item.appendChild(v);
    item.appendChild(l);
    counts.appendChild(item);
  });
  container.appendChild(counts);

  const panel = document.createElement("div");
  panel.className = `result-panel result-panel--${resultadoFinal}`;
  const panelLabel = document.createElement("div");
  panelLabel.className = "result-panel__label";
  panelLabel.textContent = "Resultado final";
  const panelValue = document.createElement("div");
  panelValue.className = "result-panel__value";
  panelValue.textContent = resultadoFinal;
  panel.appendChild(panelLabel);
  panel.appendChild(panelValue);
  container.appendChild(panel);
}

/* Pendentes e histórico (lidos do IndexedDB; pendentes = ainda não sincronizadas) */
async function obterCalibracoesLocais() {
  const todas = await DB.obterTodos("calibracoes_locais");
  return todas.sort((a, b) => new Date(b.data_criacao) - new Date(a.data_criacao));
}

async function irParaPendentes() {
  showScreen("pendentes");
  const status = document.getElementById("sync-fila-status");
  if (status) status.textContent = "";
  await renderizarListaPendentes();
}

async function renderizarListaPendentes() {
  const lista = document.getElementById("lista-pendentes");
  lista.innerHTML = "";
  lista.appendChild(criarMensagemEstado("Carregando pendentes…"));

  try {
    const todas = await obterCalibracoesLocais();
    const pendentes = todas.filter((c) => c.status_sincronizacao !== "SINCRONIZADO");
    lista.innerHTML = "";

    if (pendentes.length === 0) {
      lista.appendChild(
        criarMensagemEstado(
          "Nenhuma calibração pendente.",
          "Tudo que foi salvo neste tablet já está sincronizado."
        )
      );
      return;
    }

    pendentes.forEach((c) => lista.appendChild(criarCardCalibracaoLocal(c)));
  } catch (erro) {
    lista.innerHTML = "";
    lista.appendChild(criarMensagemEstado("Não foi possível ler as pendências.", "", true));
  }
}

async function irParaHistorico() {
  showScreen("historico");
  const lista = document.getElementById("lista-historico");
  lista.innerHTML = "";
  lista.appendChild(criarMensagemEstado("Carregando histórico…"));

  try {
    const calibracoes = await obterCalibracoesLocais();
    lista.innerHTML = "";

    if (calibracoes.length === 0) {
      lista.appendChild(
        criarMensagemEstado(
          "Nenhuma calibração registrada ainda neste tablet.",
          "Conclua e salve uma calibração para ela aparecer aqui."
        )
      );
      return;
    }

    calibracoes.forEach((c) => lista.appendChild(criarCardCalibracaoLocal(c)));
  } catch (erro) {
    lista.innerHTML = "";
    lista.appendChild(criarMensagemEstado("Não foi possível carregar o histórico.", "", true));
  }
}

/* Admin: carga de CSV pelo app. Exige rede e a senha mestre, conferida no servidor. */

// Cabeçalhos dos modelos de CSV: devem bater com backend/app/carga_real.py.
// Gerados no navegador para funcionar também com a página aberta por file://.
const MODELOS_CSV = {
  instrumentos:
    "tag,tipo,fabricante,modelo,numero_serie,faixa_min,faixa_max,unidade,localizacao,status\n" +
    "PG-101,MANOMETRO,WIKA,232.50,SN-2024-8871,0,16,bar,Linha 3 - Compressor,ATIVO\n",
  calibradores:
    "codigo,fabricante,modelo,numero_serie,certificado_numero,validade,status\n" +
    "CAL-002,Fluke,719Pro 30G,SN-CAL-0099,RBC-2026-04512,2027-06-30,ATIVO\n",
  procedimentos:
    "codigo,versao,nome,tipo_instrumento,faixa_min,faixa_max,unidade,status\n" +
    "P002,1,Calibração de Manômetros 0-16 bar,MANOMETRO,0,16,bar,ATIVO\n",
  pontos_procedimento:
    "procedimento_codigo,procedimento_versao,ordem,valor_nominal,tolerancia\n" +
    "P002,1,1,0,0.15\nP002,1,2,4,0.15\nP002,1,3,8,0.15\nP002,1,4,12,0.15\nP002,1,5,16,0.15\n",
};

function baixarModeloCsv(nomeModelo) {
  const conteudo = MODELOS_CSV[nomeModelo];
  if (!conteudo) return;

  // O BOM no início faz o Excel abrir o CSV como UTF-8 (sem acentos quebrados).
  const blob = new Blob(["\ufeff" + conteudo], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${nomeModelo}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function irParaAdmin() {
  document.getElementById("admin-senha").value = "";
  ["instrumentos", "calibradores", "procedimentos", "pontos"].forEach((nome) => {
    document.getElementById(`admin-arquivo-${nome}`).value = "";
  });
  document.getElementById("admin-resultado").innerHTML = "";
  showScreen("admin");
}

async function enviarCargaAdmin() {
  const botao = document.getElementById("btn-admin-enviar");
  const resultadoEl = document.getElementById("admin-resultado");
  resultadoEl.innerHTML = "";

  const senha = document.getElementById("admin-senha").value;
  if (!senha) {
    resultadoEl.appendChild(criarFeedbackSalvamento(false, "Digite a senha mestre.", ""));
    return;
  }

  const camposArquivo = {
    instrumentos: document.getElementById("admin-arquivo-instrumentos").files[0],
    calibradores: document.getElementById("admin-arquivo-calibradores").files[0],
    procedimentos: document.getElementById("admin-arquivo-procedimentos").files[0],
    pontos_procedimento: document.getElementById("admin-arquivo-pontos").files[0],
  };

  const algumArquivo = Object.values(camposArquivo).some((f) => f);
  if (!algumArquivo) {
    resultadoEl.appendChild(
      criarFeedbackSalvamento(false, "Selecione pelo menos um arquivo CSV.", "")
    );
    return;
  }

  const formData = new FormData();
  formData.append("senha", senha);
  Object.entries(camposArquivo).forEach(([campo, arquivo]) => {
    if (arquivo) formData.append(campo, arquivo);
  });

  botao.disabled = true;
  botao.textContent = "Enviando…";

  try {
    const resp = await fetch(`${API_BASE_URL}/admin/carga-dados-reais`, {
      method: "POST",
      headers: cabecalhosPadrao(), // sem Content-Type: o navegador define o boundary do multipart
      body: formData,
    });
    const dados = await resp.json().catch(() => null);

    if (!resp.ok) {
      const detalhe = dados && dados.detail ? dados.detail : `Servidor respondeu ${resp.status}`;
      resultadoEl.appendChild(criarFeedbackSalvamento(false, "Não foi possível carregar os dados.", detalhe));
      return;
    }

    renderizarResultadoAdmin(dados);

    // Traz os dados novos para o IndexedDB, que é de onde as telas de seleção leem.
    await sincronizarDadosMestres({ silencioso: true });
  } catch (erro) {
    resultadoEl.appendChild(
      criarFeedbackSalvamento(false, "Falha de conexão ao enviar os arquivos.", erro.message || "")
    );
  } finally {
    botao.disabled = false;
    botao.textContent = "Enviar";
  }
}

function renderizarResultadoAdmin(resultadoPorArquivo) {
  const container = document.getElementById("admin-resultado");
  container.innerHTML = "";

  const nomesAmigaveis = {
    "instrumentos.csv": "Instrumentos",
    "calibradores.csv": "Calibradores",
    "procedimentos.csv": "Procedimentos",
    "pontos_procedimento.csv": "Pontos de procedimento",
  };

  const arquivos = Object.keys(resultadoPorArquivo);
  if (arquivos.length === 0) {
    container.appendChild(criarMensagemEstado("Nenhum arquivo processado."));
    return;
  }

  arquivos.forEach((nomeArquivo) => {
    const info = resultadoPorArquivo[nomeArquivo];
    const card = document.createElement("div");
    card.className = "card";

    const titulo = document.createElement("div");
    titulo.className = "card__name";
    titulo.textContent = nomesAmigaveis[nomeArquivo] || nomeArquivo;
    card.appendChild(titulo);

    const meta = document.createElement("div");
    meta.className = "card__meta";
    meta.textContent = `${info.criados} criado(s) · ${info.atualizados} atualizado(s)`;
    card.appendChild(meta);

    if (info.erros && info.erros.length > 0) {
      info.erros.forEach((mensagemErro) => {
        const linhaErro = document.createElement("div");
        linhaErro.className = "card__reason";
        linhaErro.textContent = mensagemErro;
        card.appendChild(linhaErro);
      });
    }

    container.appendChild(card);
  });
}

const ICONE_POR_STATUS_SYNC = {
  SINCRONIZADO: "✓",
  PENDENTE: "⟳",
  ERRO: "⚠",
};

const CLASSE_BADGE_POR_STATUS_SYNC = {
  SINCRONIZADO: "badge badge--success",
  PENDENTE: "badge badge--warning",
  ERRO: "badge badge--danger",
};

function criarCardCalibracaoLocal(calibracao) {
  const card = document.createElement("div");
  card.className = "card";

  const titleRow = document.createElement("div");
  titleRow.className = "card__title-row";
  titleRow.appendChild(criarNameplate(calibracao.instrumento.tag));

  const badgeResultado = document.createElement("span");
  badgeResultado.className =
    calibracao.resultado === "REPROVADO" ? "badge badge--danger" : "badge badge--success";
  badgeResultado.textContent = calibracao.resultado || "—";
  titleRow.appendChild(badgeResultado);

  const badgeSync = document.createElement("span");
  badgeSync.className = CLASSE_BADGE_POR_STATUS_SYNC[calibracao.status_sincronizacao];
  badgeSync.textContent = `${ICONE_POR_STATUS_SYNC[calibracao.status_sincronizacao]} ${calibracao.status_sincronizacao}`;
  titleRow.appendChild(badgeSync);

  card.appendChild(titleRow);

  const meta = document.createElement("div");
  meta.className = "card__meta";
  meta.textContent = `${calibracao.procedimento.codigo} v${calibracao.procedimento.versao} · ${new Date(
    calibracao.data_calibracao
  ).toLocaleString("pt-BR")}`;
  card.appendChild(meta);

  if (calibracao.status_sincronizacao !== "SINCRONIZADO" && calibracao.tentativas > 0) {
    const tentativas = document.createElement("div");
    tentativas.className = "card__meta";
    tentativas.textContent = `${calibracao.tentativas} tentativa(s) · última em ${new Date(
      calibracao.ultima_tentativa
    ).toLocaleString("pt-BR")}`;
    card.appendChild(tentativas);
  }

  if (calibracao.status_sincronizacao === "ERRO" && calibracao.erro_mensagem) {
    const motivo = document.createElement("div");
    motivo.className = "card__reason";
    motivo.textContent = calibracao.erro_mensagem;
    card.appendChild(motivo);
  }

  if (calibracao.status_sincronizacao === "SINCRONIZADO") {
    const botaoCertificado = document.createElement("button");
    botaoCertificado.type = "button";
    botaoCertificado.className = "card__certificado-link";
    botaoCertificado.textContent = "Ver certificado (PDF) ↗";
    botaoCertificado.addEventListener("click", () => abrirCertificado(calibracao.uuid, botaoCertificado));
    card.appendChild(botaoCertificado);
  }

  return card;
}

/* Card com instrumento, procedimento e calibrador escolhidos (resumo e resultado). */
function criarCardResumoCalibracao() {
  const card = document.createElement("div");
  card.className = "card";
  card.appendChild(criarLinhaResumo("Instrumento", criarNameplate(state.instrumentoSelecionado.tag)));
  card.appendChild(
    criarLinhaResumo(
      "Procedimento",
      criarNameplate(`${state.procedimentoSelecionado.codigo} v${state.procedimentoSelecionado.versao}`)
    )
  );
  card.appendChild(criarLinhaResumo("Calibrador", criarNameplate(state.calibradorSelecionado.codigo)));
  return card;
}

function renderizarResumo() {
  const container = document.getElementById("resumo-dados");
  container.innerHTML = "";
  container.appendChild(criarCardResumoCalibracao());
}

/* Auxiliares */

function criarLinhaResumo(rotulo, conteudo) {
  const linha = document.createElement("div");
  linha.className = "summary-row";
  const rotuloEl = document.createElement("span");
  rotuloEl.className = "summary-row__label";
  rotuloEl.textContent = rotulo;
  linha.appendChild(rotuloEl);
  linha.appendChild(conteudo);
  return linha;
}

function criarChevron() {
  const chevron = document.createElement("span");
  chevron.className = "card__chevron";
  chevron.setAttribute("aria-hidden", "true");
  chevron.textContent = "›";
  return chevron;
}

/* Abre o certificado com fetch (e não com um link) para enviar o X-API-Key,
   quando configurado em js/config.js. */
async function abrirCertificado(uuid, botao) {
  const textoOriginal = botao.textContent;
  botao.textContent = "Abrindo…";
  botao.disabled = true;

  try {
    const resp = await fetch(`${API_BASE_URL}/certificados/${uuid}`, {
      headers: cabecalhosPadrao(),
    });
    if (!resp.ok) {
      throw new Error(`Servidor respondeu ${resp.status}`);
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener");
  } catch (erro) {
    alert(
      "Não foi possível abrir o certificado. " +
        (navigator.onLine
          ? "Verifique se a API está acessível."
          : "Certificados exigem conexão — não ficam salvos no tablet.")
    );
  } finally {
    botao.textContent = textoOriginal;
    botao.disabled = false;
  }
}

function criarBadgeStatusCalibracao(statusCalibracao) {
  const el = document.createElement("span");
  el.className = statusCalibracao === "CALIBRADO" ? "badge badge--success" : "badge badge--warning";
  el.textContent = statusCalibracao;
  return el;
}

function criarNameplate(texto) {
  const el = document.createElement("span");
  el.className = "nameplate";
  el.textContent = texto;
  return el;
}

function criarMensagemEstado(titulo, detalhe = "", erro = false) {
  const div = document.createElement("div");
  div.className = "state-msg" + (erro ? " state-msg--error" : "");
  const t = document.createElement("div");
  t.className = "state-msg__title";
  t.textContent = titulo;
  div.appendChild(t);
  if (detalhe) {
    const d = document.createElement("div");
    d.textContent = detalhe;
    div.appendChild(d);
  }
  return div;
}

function formatarNumero(valor) {
  const numero = Number(valor);
  return Number.isInteger(numero) ? String(numero) : numero.toFixed(2);
}

function formatarNumeroBR(valor) {
  return Number(valor).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatarErroBR(valor) {
  const sinal = valor > 0 ? "+" : "";
  return sinal + formatarNumeroBR(valor);
}

// Ignora maiúsculas e espaços nas pontas ("Bar", "bar ") ao comparar texto de CSV/digitação.
function normalizarComparacao(texto) {
  return (texto || "").toString().trim().toUpperCase();
}

function formatarData(isoDate) {
  const [ano, mes, dia] = isoDate.split("-");
  return `${dia}/${mes}/${ano}`;
}

/* Inicialização */
document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("btn-nova-calibracao").addEventListener("click", iniciarNovaCalibracao);

  document
    .getElementById("campo-busca-instrumento")
    .addEventListener("input", (ev) => filtrarInstrumentos(ev.target.value));

  document
    .getElementById("btn-confirmar-instrumento")
    .addEventListener("click", confirmarInstrumento);

  document
    .getElementById("btn-editar-instrumento-salvar")
    .addEventListener("click", salvarEdicaoInstrumento);

  document
    .getElementById("btn-nova-calibracao-resultado")
    .addEventListener("click", iniciarNovaCalibracaoRapida);

  document
    .getElementById("btn-continuar-medicoes")
    .addEventListener("click", irParaMedicoes);

  document
    .getElementById("btn-concluir-calibracao")
    .addEventListener("click", concluirCalibracao);

  document.getElementById("btn-salvar-calibracao").addEventListener("click", salvarCalibracao);

  document.getElementById("btn-historico").addEventListener("click", irParaHistorico);

  document.getElementById("btn-admin").addEventListener("click", irParaAdmin);
  document.getElementById("btn-admin-enviar").addEventListener("click", enviarCargaAdmin);

  document.querySelectorAll(".admin-download-link").forEach((btn) => {
    btn.addEventListener("click", () => baixarModeloCsv(btn.dataset.modelo));
  });
  document.getElementById("btn-pendentes").addEventListener("click", irParaPendentes);

  document
    .getElementById("btn-sincronizar-agora")
    .addEventListener("click", () => sincronizarCalibracoesPendentes({ silencioso: false }));

  document
    .getElementById("btn-atualizar-dados")
    .addEventListener("click", () => sincronizarDadosMestres({ silencioso: false }));

  document.querySelectorAll("[data-action='voltar']").forEach((btn) => {
    btn.addEventListener("click", voltar);
  });

  document.querySelectorAll("[data-action='home']").forEach((btn) => {
    btn.addEventListener("click", irParaHome);
  });

  window.addEventListener("online", atualizarStatusConexao);
  window.addEventListener("offline", atualizarStatusConexao);

  irParaHome();
  // Atualiza os dados mestres ao abrir; se estiver offline, não avisa nada.
  sincronizarDadosMestres({ silencioso: true });
});
