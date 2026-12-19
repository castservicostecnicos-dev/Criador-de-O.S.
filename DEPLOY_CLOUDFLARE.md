# Guia de Publicação no Cloudflare — Relatório Técnico ALVO

Este projeto está pronto para ser publicado gratuitamente no **Cloudflare Pages** com banco de dados **Cloudflare D1** e API em **Pages Functions** (pasta `functions/`).

---

## 1. Pré-requisitos

- Conta gratuita na [Cloudflare](https://dash.cloudflare.com/)
- Node.js 20 ou superior instalado no computador
- Instalar dependências do projeto:

```bash
npm install
```

Faça login na sua conta Cloudflare pelo Wrangler:

```bash
npx wrangler login
```

---

## 2. Criar o banco de dados Cloudflare D1

Execute o comando abaixo para criar o banco D1:

```bash
npx wrangler d1 create alvo-relatorios-db
```

O terminal vai exibir um trecho parecido com este:

```toml
[[d1_databases]]
binding = "DB"
database_name = "alvo-relatorios-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Abra o arquivo `wrangler.toml` na raiz do projeto e substitua `SUBSTITUA_PELO_SEU_DATABASE_ID` pelo `database_id` retornado acima.

---

## 3. Executar as migrações (schema) e o seed inicial (31 postos)

### No banco D1 de produção (remoto):

```bash
npx wrangler d1 execute alvo-relatorios-db --remote --file=./db/schema.sql
npx wrangler d1 execute alvo-relatorios-db --remote --file=./db/seed.sql
```

### Confira se os 31 postos foram inseridos:

```bash
npx wrangler d1 execute alvo-relatorios-db --remote --command="SELECT COUNT(*) AS total FROM condominios;"
```

O resultado esperado é `total: 31`.

### Já tinha um banco D1 criado antes do modo multiempresa?
Execute apenas a migração incremental (ela preserva todos os seus dados e vincula os registros antigos à empresa `emp-alvo`):

```bash
npx wrangler d1 execute alvo-relatorios-db --remote --file=./db/migration_multiempresa.sql
```

### (Opcional) Testar localmente com Wrangler:

```bash
npx wrangler d1 execute alvo-relatorios-db --local --file=./db/schema.sql
npx wrangler d1 execute alvo-relatorios-db --local --file=./db/seed.sql
```

---

## 4. Configurar a senha da equipe e segredo de sessão

Nunca escreva senhas reais dentro do código ou do `wrangler.toml`. Configure como **Secrets** no Cloudflare Pages:

### Opção A — Via painel da Cloudflare (recomendado)
1. Acesse **Cloudflare Dashboard → Workers & Pages**.
2. Abra o seu projeto `relatorio-tecnico-alvo`.
3. Vá em **Settings → Environment variables**.
4. Em **Production** (e **Preview**, se desejar), adicione:
   - `APP_PASSWORD` → marque **Encrypt** e informe a senha simples da equipe.
   - `SESSION_SECRET` → marque **Encrypt** e informe uma frase aleatória longa (ex.: 32+ caracteres).

### Opção B — Via linha de comando (Wrangler)

```bash
npx wrangler pages secret put APP_PASSWORD
npx wrangler pages secret put SESSION_SECRET
```

> **Dica de segurança:** O `APP_PASSWORD` tem prioridade total sobre qualquer senha temporária. Depois de criar/alterar a variável no painel, faça um novo deploy para aplicar.

---

## 5. Conectar o binding D1 ao projeto Cloudflare Pages

1. No painel da Cloudflare, vá em **Workers & Pages → relatorio-tecnico-alvo → Settings → Functions**.
2. Em **D1 database bindings**, clique em **Add binding**.
3. Preencha exatamente:
   - **Variable name:** `DB`
   - **D1 database:** `alvo-relatorios-db`
4. Clique em **Save**.

---

## 6. Gerar o build e publicar no Cloudflare Pages

### Opção A — Deploy direto via Wrangler CLI

```bash
npm run build
npx wrangler pages deploy dist --project-name=relatorio-tecnico-alvo
```

### Opção B — Deploy automático via GitHub
1. Suba o projeto para um repositório no GitHub.
2. Na Cloudflare, vá em **Workers & Pages → Create → Pages → Connect to Git**.
3. Selecione o repositório e configure:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Salve e publique. As rotas da pasta `functions/api/` serão publicadas automaticamente como Pages Functions.
5. Em seguida, conecte o binding **`DB`** (passo 5) e defina **`APP_PASSWORD`** e **`SESSION_SECRET`** (passo 4).

---

## 7. Estrutura de arquivos do projeto

```text
├── db/
│   ├── schema.sql           # Tabelas: condominios, equipe, relatorios, app_config
│   └── seed.sql             # Os 31 postos/condomínios iniciais (síndico/zelador em branco)
├── functions/               # API Cloudflare Pages Functions (D1)
│   ├── _lib/                # Auth Web Crypto, validação, CSRF e helpers HTTP
│   └── api/
│       ├── auth/            # status, login, setup, logout
│       ├── condominios/     # CRUD + PATCH acompanhante
│       ├── equipe/          # CRUD de técnicos e ajudantes
│       ├── relatorios/      # Listagem, criação (idempotente) e exclusão
│       └── sync.ts          # Sincronização em lote da fila offline
├── public/                  # Ícones PWA (SVG, 192px, 512px, maskable, apple-touch-icon)
├── src/                     # Frontend React + Tailwind + jsPDF + IndexedDB offline
├── server.ts                # Servidor local Express + SQLite para desenvolvimento/preview
├── wrangler.toml            # Configuração Cloudflare Pages + D1 binding
└── DEPLOY_CLOUDFLARE.md     # Este guia
```

---

## 8. Como instalar no celular (PWA)

### Android (Chrome)
1. Abra o link `https://seu-projeto.pages.dev`.
2. Digite a senha da equipe uma única vez.
3. Toque no botão **Instalar App** no topo (ou menu `⋮` → **Instalar aplicativo**).

### iPhone / iPad (Safari)
1. Abra o link `https://seu-projeto.pages.dev` no Safari.
2. Digite a senha da equipe uma única vez.
3. Toque em **Instalar** no topo ou no ícone **Compartilhar → Adicionar à Tela de Início**.

O aplicativo abre sem barra de navegador, funciona **offline no local do serviço** (salva relatórios e edições em IndexedDB) e sincroniza automaticamente com o Cloudflare D1 assim que a internet voltar.

---

## 9. Verificação de segurança aplicada

- Senha da equipe verificada somente no servidor (`APP_PASSWORD`), nunca exposta no frontend.
- Consultas SQL 100% parametrizadas no D1 e no SQLite local.
- Sessão protegida por token HMAC em memória e cookie `HttpOnly; Secure; SameSite=None; Partitioned` com proteção CSRF (`X-Requested-With`).
- Fotos comprimidas no celular (JPEG até 1024px) para manter PDFs e registros no D1 leves e rápidos.
