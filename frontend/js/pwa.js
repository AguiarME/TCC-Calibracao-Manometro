/* Registra o Service Worker e mostra o aviso de nova versão. Só funciona servido
   por http(s); com file:// o navegador não registra (ver frontend/README.md). */

function registrarServiceWorker() {
  if (!("serviceWorker" in navigator)) {
    console.warn("Este navegador não suporta Service Worker — PWA não instalável.");
    return;
  }
  if (window.location.protocol === "file:") {
    console.warn(
      "Aberto via file:// — Service Worker não registra nesse esquema. " +
        "Sirva a pasta frontend/ por um servidor local (ver README)."
    );
    return;
  }

  navigator.serviceWorker
    .register("./service-worker.js")
    .then((registro) => {
      registro.addEventListener("updatefound", () => {
        const novoWorker = registro.installing;
        if (!novoWorker) return;

        novoWorker.addEventListener("statechange", () => {
          const jaTinhaControlador = Boolean(navigator.serviceWorker.controller);
          if (novoWorker.state === "installed" && jaTinhaControlador) {
            mostrarAvisoAtualizacao(registro);
          }
        });
      });
    })
    .catch((erro) => {
      console.error("Falha ao registrar o Service Worker:", erro);
    });

  // Recarrega uma vez quando o novo Service Worker assume o controle.
  let jaRecarregou = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (jaRecarregou) return;
    jaRecarregou = true;
    window.location.reload();
  });
}

function mostrarAvisoAtualizacao(registro) {
  const banner = document.getElementById("update-banner");
  const botao = document.getElementById("btn-atualizar-app");
  if (!banner || !botao) return;

  banner.hidden = false;
  botao.addEventListener(
    "click",
    () => {
      if (registro.waiting) {
        registro.waiting.postMessage("SKIP_WAITING");
      }
      banner.hidden = true;
    },
    { once: true }
  );
}

document.addEventListener("DOMContentLoaded", registrarServiceWorker);
