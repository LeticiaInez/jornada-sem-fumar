# Minha Jornada Sem Fumar

App web (PWA) para acompanhar a jornada de parar de fumar: marcos, benefícios de saúde por fase, economia acumulada, check-ins diários de humor e registro de recaídas. Login por conta (nome + login + senha) com dados salvos localmente por conta, no navegador.

---

## Estrutura de pastas

```
/
├── index.html            # ponto de entrada do app
├── favicon.ico            # favicon multi-resolução (16/32/48px)
├── manifest.json           # manifesto do PWA (nome, cores, ícones)
├── sw.js                    # service worker (cache/offline)
├── vercel.json               # headers de cache para deploy na Vercel
├── netlify.toml                # config + headers de cache para deploy na Netlify
├── css/
│   └── style.css              # todo o CSS do app (extraído do HTML)
├── js/
│   └── app.js                  # toda a lógica do app (extraído do HTML)
└── icons/
    ├── favicon-16x16.png
    ├── favicon-32x32.png
    ├── icon-192.png              # ícone PWA (Android/desktop)
    ├── icon-512.png               # ícone PWA (Android/desktop, alta resolução)
    ├── icon-maskable-512.png       # ícone adaptativo (Android, "maskable")
    ├── apple-touch-icon.png         # ícone para "Adicionar à Tela de Início" no iPhone
    └── og-image.png                  # imagem de preview ao compartilhar o link (WhatsApp etc.)
```

Todos os caminhos no `index.html`, `manifest.json` e `sw.js` são **absolutos** (começam com `/`), pensados para o projeto ser publicado na **raiz** do domínio — que é como Vercel e Netlify publicam por padrão.

---

## O que foi feito nesta etapa de preparação para produção

- **HTML, CSS e JS separados**: o que antes era um único arquivo `.html` com tudo embutido agora é `index.html` + `css/style.css` + `js/app.js`. Nenhuma regra de negócio, texto ou comportamento foi alterado — é puramente uma reorganização de onde o código mora.
- **Carregamento otimizado**:
  - `css/style.css` é carregado normalmente no `<head>` (arquivo único, pequeno, evita "flash" de conteúdo sem estilo).
  - `js/app.js` é carregado com o atributo `defer`, então o navegador baixa o script em paralelo ao HTML sem travar a renderização da página, e só executa depois que o DOM terminou de ser processado.
  - Headers de cache configurados (`vercel.json` / `netlify.toml`, ver seção própria abaixo) para que ícones e favicon fiquem em cache por bastante tempo (carregamento quase instantâneo em visitas futuras), enquanto `index.html`, `manifest.json` e `sw.js` nunca ficam presos em cache antigo.
- **Favicon**: `favicon.ico` (multi-resolução) na raiz + versões PNG (`16x16`, `32x32`) referenciadas no `<head>`.
- **Metadados de compartilhamento (Open Graph)**: tags `og:title`, `og:description`, `og:image`, `og:url` no `<head>`, usadas pelo WhatsApp (e Facebook, Telegram, LinkedIn) para montar o card de preview quando alguém compartilha o link do app. Inclui uma imagem própria (`icons/og-image.png`, 1200×630px, tamanho recomendado para esse tipo de preview).
- **Manifest do PWA**: mantido e ajustado para caminhos absolutos — nome, cor de tema, ícones (incluindo versão "maskable" para Android) e modo `standalone`.
- **Preparado para Vercel e Netlify**: arquivos de configuração de cache/deploy para as duas plataformas (detalhes abaixo).

---

## ⚠️ Passo obrigatório antes do deploy: seu domínio

As tags de Open Graph (`og:image`, `og:url`) e as de Twitter Card **exigem URLs absolutas com domínio real** — não funcionam com caminho relativo, porque o WhatsApp (e afins) busca a imagem a partir do link compartilhado, fora do contexto do seu site.

No `index.html`, troque todas as ocorrências de `https://SEU-DOMINIO.com` pela URL final do projeto **depois** de saber qual vai ser (ex: `https://minha-jornada.vercel.app` ou um domínio próprio):

```html
<meta property="og:image" content="https://SEU-DOMINIO.com/icons/og-image.png">
<meta property="og:url" content="https://SEU-DOMINIO.com/">
<meta name="twitter:image" content="https://SEU-DOMINIO.com/icons/og-image.png">
```

Dica prática: faça o primeiro deploy, copie a URL gerada pela Vercel/Netlify, atualize essas três linhas, e faça um novo deploy (ou commit) com o valor correto.

---

## Pré-requisito: HTTPS

Duas partes do app dependem de "contexto seguro" do navegador (HTTPS ou `localhost`):
- **Login com senha** (usa `crypto.subtle` para gerar o hash da senha).
- **PWA / service worker** (instalação e funcionamento offline).

Isso não é um problema para produção: **Vercel e Netlify fornecem HTTPS automaticamente** em qualquer deploy, inclusive nos domínios gratuitos (`*.vercel.app`, `*.netlify.app`). Só é uma limitação se alguém tentar abrir o `index.html` direto do computador (`file://`) — nesse caso, o próprio app já mostra um aviso explicando o motivo.

---

## Deploy na Vercel

1. Suba esta pasta para um repositório Git (GitHub, GitLab ou Bitbucket) — ou use a CLI da Vercel diretamente.
2. Em [vercel.com](https://vercel.com), clique em **Add New → Project** e selecione o repositório.
3. Em **Framework Preset**, escolha **Other** (é um site estático puro, sem build).
4. **Build Command**: deixe em branco. **Output Directory**: deixe como `.` (raiz).
5. Clique em **Deploy**.
6. O `vercel.json` incluído já configura os headers de cache automaticamente — nenhuma configuração extra é necessária.
7. Depois do primeiro deploy, siga o passo "seu domínio" acima e atualize as tags Open Graph com a URL gerada.

**Via CLI** (alternativa):
```bash
npm i -g vercel
vercel --prod
```

---

## Deploy na Netlify

1. Suba esta pasta para um repositório Git, ou arraste a pasta direto na área de deploy manual da Netlify ("Deploys" → arrastar pasta).
2. Se for via Git: em [app.netlify.com](https://app.netlify.com), **Add new site → Import an existing project**, selecione o repositório.
3. **Build command**: deixe em branco. **Publish directory**: `.` (o `netlify.toml` incluído já define isso via `[build] publish = "."`, então normalmente nem precisa preencher manualmente).
4. Clique em **Deploy site**.
5. Os headers de cache do `netlify.toml` são aplicados automaticamente.
6. Depois do primeiro deploy, atualize as tags Open Graph com a URL gerada pela Netlify (passo "seu domínio" acima).

---

## Testando localmente antes do deploy

Como o app usa `fetch`/service worker/caminhos absolutos, **não abra o `index.html` direto no navegador** (`file://`) para testar — use um servidor local simples:

```bash
# Python (já vem instalado na maioria dos sistemas)
python3 -m http.server 8000

# ou, com Node.js instalado:
npx serve .
```

Depois acesse `http://localhost:8000`. Como `localhost` conta como "contexto seguro", login e PWA funcionam normalmente aí, mesmo sem HTTPS.

---

## Atualizando o app depois do deploy

Sempre que `index.html`, `css/style.css` ou `js/app.js` forem alterados, **aumente a versão do cache em `sw.js`**:

```js
const CACHE_NAME = 'jornada-sem-fumar-v2'; // trocar para 'v3', 'v4', etc.
```

Sem esse passo, quem já tem o app instalado/visitado pode continuar vendo a versão antiga por um tempo, porque o service worker serve a versão em cache primeiro.

---

## Instalação no celular

**Android (Chrome)**: banner "Adicionar à tela inicial" aparece automaticamente, ou menu **⋮ → Instalar app**.

**iPhone (Safari)**: não há instalação automática — abra o site no Safari, toque no ícone de compartilhar (quadrado com seta para cima) e depois em **"Adicionar à Tela de Início"**.

---

## O que funciona offline

O service worker guarda em cache o "shell" do app (HTML, CSS, JS, manifest e ícones), permitindo abrir o app sem internet. Os dados da jornada (conta, check-ins, recaídas, configurações) ficam no `localStorage` do navegador — já funcionam offline por natureza, com ou sem service worker. Isso **não é sincronização entre aparelhos**: cada navegador/dispositivo mantém seus próprios dados localmente, como já era antes desta etapa.

---

## O que não foi alterado

Nenhuma regra de negócio, texto, cálculo, fluxo de login/conta, exportação/importação de dados ou tratamento de erros existente foi modificado nesta etapa. As mudanças descritas neste README são exclusivamente de organização de arquivos, performance de carregamento e metadados para deploy/compartilhamento.
