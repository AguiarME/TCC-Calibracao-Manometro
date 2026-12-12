/* Cliente da API. As telas de seleção leem do IndexedDB (js/db.js); este arquivo
   só checa a conexão, baixa os dados mestres e envia calibrações e edições. */

// A API fica no mesmo host de onde a página foi aberta, na porta 8000 (ou em
// 127.0.0.1 se aberta por file://). Assim o tablet acessa pelo IP do servidor
// sem editar código. API_BASE_URL_OVERRIDE (js/config.js) tem prioridade, para
// quando API e frontend ficam em endereços diferentes.
const API_BASE_URL =
  typeof API_BASE_URL_OVERRIDE !== "undefined" && API_BASE_URL_OVERRIDE
    ? API_BASE_URL_OVERRIDE
    : (() => {
        const host = window.location.hostname || "127.0.0.1";
        return `http://${host}:8000`;
      })();

function cabecalhosPadrao(extras = {}) {
  const cabecalhos = { ...extras };
  if (typeof API_KEY !== "undefined" && API_KEY) {
    cabecalhos["X-API-Key"] = API_KEY;
  }
  return cabecalhos;
}

async function apiGet(path) {
  const resp = await fetch(`${API_BASE_URL}${path}`, {
    headers: cabecalhosPadrao({ Accept: "application/json" }),
  });
  if (!resp.ok) {
    const erro = new Error(`Falha na requisição: ${resp.status}`);
    erro.status = resp.status;
    throw erro;
  }
  return resp.json();
}

async function apiEnviar(metodo, path, body) {
  const resp = await fetch(`${API_BASE_URL}${path}`, {
    method: metodo,
    headers: cabecalhosPadrao({ Accept: "application/json", "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  const dados = await resp.json().catch(() => null);
  if (!resp.ok) {
    const detalhe = dados && dados.detail ? dados.detail : `Falha na requisição: ${resp.status}`;
    const erro = new Error(detalhe);
    erro.status = resp.status;
    throw erro;
  }
  return dados;
}

const Api = {
  async checarSaude() {
    await apiGet("/health");
    return true;
  },

  async buscarInstrumentos() {
    return apiGet("/instrumentos");
  },

  async obterDashboardResumo() {
    return apiGet("/dashboard/resumo");
  },

  async atualizarInstrumento(id, payload) {
    return apiEnviar("PUT", `/instrumentos/${id}`, payload);
  },

  async listarProcedimentos(tipoInstrumento) {
    const query = tipoInstrumento
      ? `?tipo_instrumento=${encodeURIComponent(tipoInstrumento)}`
      : "";
    return apiGet(`/procedimentos${query}`);
  },

  async listarPontosProcedimento(procedimentoId) {
    return apiGet(`/procedimentos/${procedimentoId}/pontos`);
  },

  async listarCalibradores() {
    return apiGet("/calibradores");
  },

  /** O servidor recalcula tudo e ignora reenvios do mesmo uuid. */
  async salvarCalibracao(payload) {
    return apiEnviar("POST", "/calibracoes", payload);
  },
};
