// ===================================================================
// SERVICE WORKER — Minha Jornada Sem Fumar
// ---------------------------------------------------------------
// Responsável por deixar o "shell" do app (HTML, CSS, JS, manifest e
// ícones) disponível offline. Os DADOS da jornada (conta, check-ins,
// recaídas, configurações) ficam salvos no localStorage do navegador,
// que já funciona offline por natureza — este service worker não mexe
// nisso, apenas garante que o próprio aplicativo (a interface) abra
// mesmo sem conexão, para que seus dados já salvos possam ser
// consultados.
//
// IMPORTANTE: sempre que os arquivos do app forem atualizados (nova
// versão do index.html, style.css, app.js etc.), aumente o número em
// CACHE_NAME abaixo (ex: 'v2' -> 'v3'). Isso faz o service worker
// descartar o cache antigo e buscar as versões novas dos arquivos.
// ===================================================================

const CACHE_NAME = 'jornada-sem-fumar-v2';

// Caminhos absolutos (a partir da raiz do site). Precisam bater com a
// estrutura de pastas real do projeto em produção — ver README.md.
const ASSETS_TO_CACHE = [
  '/',
  '/index.html',
  '/css/style.css',
  '/js/app.js',
  '/manifest.json',
  '/favicon.ico',
  '/icons/favicon-16x16.png',
  '/icons/favicon-32x32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/og-image.png'
];

// ---- Instalação: baixa e guarda em cache os arquivos essenciais do app ----
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  // Ativa este service worker imediatamente, sem esperar todas as abas fecharem
  self.skipWaiting();
});

// ---- Ativação: remove caches de versões antigas do app ----
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// ---- Interceptação de requisições ----
// Estratégia "stale-while-revalidate": responde imediatamente com a
// versão em cache (se existir) para o app abrir rápido e funcionar
// offline, e ao mesmo tempo busca a versão mais recente na rede em
// segundo plano para manter o cache atualizado da próxima vez.
self.addEventListener('fetch', (event) => {
  // Só interceptamos GET — não faz sentido cachear POST/PUT/DELETE etc.
  if (event.request.method !== 'GET') return;

  // Ignora requisições para outras origens (ex: CDNs externos), deixando
  // o navegador tratar normalmente.
  if (new URL(event.request.url).origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const networkFetch = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => {
          // Sem rede e sem cache para esta URL específica: se for uma
          // navegação (ex: usuário abrindo o app), devolve o index.html
          // salvo em cache como alternativa, para o app abrir mesmo assim.
          if (event.request.mode === 'navigate') {
            return caches.match('/index.html');
          }
          return undefined;
        });

      // Responde com o cache na hora, se existir; senão espera a rede.
      return cachedResponse || networkFetch;
    })
  );
});
