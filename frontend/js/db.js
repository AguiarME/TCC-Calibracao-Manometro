/* Armazenamento local em IndexedDB nativo (sem biblioteca, para não depender de CDN).
   - instrumentos, calibradores, procedimentos, pontos_procedimento: cópia do servidor,
     atualizada por sincronizarDadosMestres() (app.js); é daqui que as telas leem.
   - calibracoes_locais: calibrações feitas neste tablet (PENDENTE, SINCRONIZADO ou ERRO).
   - meta: valores avulsos (data da última sincronização, cache do painel). */

const DB_NOME = "calibracao_app_db";
const DB_VERSAO = 1;

let dbPromise = null;

function abrirBanco() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NOME, DB_VERSAO);

    req.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains("instrumentos")) {
        db.createObjectStore("instrumentos", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("calibradores")) {
        db.createObjectStore("calibradores", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("procedimentos")) {
        db.createObjectStore("procedimentos", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("pontos_procedimento")) {
        const store = db.createObjectStore("pontos_procedimento", { keyPath: "id" });
        store.createIndex("por_procedimento", "procedimento_id", { unique: false });
      }
      if (!db.objectStoreNames.contains("calibracoes_locais")) {
        const store = db.createObjectStore("calibracoes_locais", { keyPath: "uuid" });
        store.createIndex("por_status", "status_sincronizacao", { unique: false });
      }
      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "chave" });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  return dbPromise;
}

function comStore(nomeStore, modo, executor) {
  return abrirBanco().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(nomeStore, modo);
        const store = tx.objectStore(nomeStore);
        let resultado;

        Promise.resolve(executor(store))
          .then((r) => {
            resultado = r;
          })
          .catch(reject);

        tx.oncomplete = () => resolve(resultado);
        tx.onerror = () => reject(tx.error);
      })
  );
}

function promisificarRequest(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const DB = {
  /** Substitui todo o conteúdo de um "dado mestre" pelo que veio do servidor. */
  substituirTodos(nomeStore, itens) {
    return comStore(nomeStore, "readwrite", async (store) => {
      await promisificarRequest(store.clear());
      for (const item of itens) {
        store.put(item);
      }
    });
  },

  obterTodos(nomeStore) {
    return comStore(nomeStore, "readonly", (store) => promisificarRequest(store.getAll()));
  },

  obterPorIndice(nomeStore, nomeIndice, valor) {
    return comStore(nomeStore, "readonly", (store) =>
      promisificarRequest(store.index(nomeIndice).getAll(valor))
    );
  },

  obterPorChave(nomeStore, chave) {
    return comStore(nomeStore, "readonly", (store) => promisificarRequest(store.get(chave)));
  },

  salvar(nomeStore, item) {
    return comStore(nomeStore, "readwrite", (store) => store.put(item));
  },

  definirMeta(chave, valor) {
    return comStore("meta", "readwrite", (store) => store.put({ chave, valor }));
  },

  async obterMeta(chave) {
    const registro = await DB.obterPorChave("meta", chave);
    return registro ? registro.valor : null;
  },
};
