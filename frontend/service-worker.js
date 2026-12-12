/* Service Worker: guarda em cache o app shell (HTML, CSS, JS e ícones) para abrir
   offline e permitir a instalação. Requisições à API não são interceptadas.

   Uma versão nova fica em espera até o técnico aceitar o aviso (js/pwa.js), para
   não trocar o app no meio de uma calibração. */

// Aumentar a versão sempre que CSS, JS ou HTML do app mudarem.
const CACHE_VERSION = "v12";
const CACHE_NAME = `calibracao-app-shell-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/config.js",
  "./js/api.js",
  "./js/db.js",
  "./js/app.js",
  "./js/pwa.js",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-192.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/favicon-32.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((chaves) =>
        Promise.all(
          chaves.filter((chave) => chave !== CACHE_NAME).map((chave) => caches.delete(chave))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Enviada por js/pwa.js quando o técnico confirma a atualização.
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Só a própria origem (app shell); a API (outra porta) vai direto pela rede.
  if (url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
