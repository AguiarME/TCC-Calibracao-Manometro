/* Configuração de implantação. Com os dois valores em null, js/api.js descobre o
   endereço da API pelo host da página (VM, tablet, uso local).

   Com a API publicada em outro endereço (ex.: Azure), preencha:
     const API_BASE_URL_OVERRIDE = "https://calibracao-api-exemplo.azurewebsites.net";
     const API_KEY = "mesma chave da variável API_KEY do backend";

   Não commitar a API_KEY real no repositório. */
const API_BASE_URL_OVERRIDE = null;
const API_KEY = null;
