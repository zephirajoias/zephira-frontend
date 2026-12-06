# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Zephira — Frontends (admin + e-commerce)

Repositório com dois apps Next.js 16 (Turbopack) independentes, cada um
com seu `package.json` e `pnpm-lock.yaml` — **não** é um pnpm workspace
de verdade (sem `pnpm-workspace.yaml` na raiz), então rodar comandos
sempre de dentro de `admin/` ou `e-commerce/`:

- `admin/` → `admin.zephirajoias.com.br`
- `e-commerce/` → `www.zephirajoias.com.br` (sem www redireciona pra www)

Os dois consomem a mesma API (repo `zephira-backend`, NestJS, em
`api.zephirajoias.com.br`). Ver `back-end/CLAUDE.md` pra infra e
convenções de dados do backend.

## Comandos (rodar dentro de `admin/` ou `e-commerce/`)

- `pnpm install` — instalar dependências (nunca `npm install`, ver seção
  abaixo).
- `pnpm dev` — servidor de desenvolvimento (Turbopack).
- `pnpm build` — build de produção; é o jeito real de validar uma
  mudança (ver "Jeito de testar mudanças nesse repo" — build limpo pega
  erro de `generateMetadata` que `next dev` não pega).
- `pnpm lint` — ESLint (`eslint-config-next`).
- `pnpm start` — roda o build de produção localmente.
- Não há suíte de testes (sem Jest/Vitest/Playwright configurado) — a
  validação é `pnpm build` + `pnpm lint` + teste manual contra o
  backend.

## Arquitetura

- **App Router, páginas de produto/categoria/busca majoritariamente
  server-side**: o e-commerce busca dados no servidor (`lib/site.ts`,
  `lib/loja.ts`) para evitar viagens em fila do navegador até os EUA
  (ver "Lentidão vem da distância, não do banco"); páginas que exibem
  dados dinâmicos do cliente logado (carrinho, minha-conta) são
  `"use client"`.
- **`LojaContext`** (e-commerce): carregado uma vez no layout raiz a
  partir de `carregarDadosLoja` (configuração pública + árvore de
  categorias); header, rodapé, logo e `ProdutoCard` leem dele em vez de
  fazer fetch próprio.
- **Admin protegido por `middleware.ts`** lendo o cookie
  `zephira_token_admin` (JWT RS256 do backend, 8h); sessão de cliente no
  e-commerce é separada (ver contextos de auth de cada app).
- **Toda a UI é alimentada pela API NestJS** (`back-end/`) — nenhum dos
  dois apps tem banco de dados ou lógica de negócio própria; regras de
  preço, frete, cupom, estoque etc. vivem todas no backend. Ver
  `back-end/CLAUDE.md` para os detalhes (convenção `'S'/'N'`, slug de
  categoria hierárquico, sistema de cupons, etc.) que também se aplicam
  ao que esses apps renderizam.
- **Deploy único**: os três serviços (API, loja, admin) sobem juntos na
  mesma VPS via Docker Compose (ver seção "Deploy" abaixo) — não há
  staging separado.

Hospedagem: desde 2026-09-25 os três (API, loja e admin) rodam na VPS
da loja, em Docker (ver "Deploy"). O domínio sem www ainda aponta pros
projetos Vercel `zephira-frontend-q934` (loja) e `zephira-frontend`
(admin), que redirecionam pro www, e a API antiga ainda está no Render.
Os dois vão ser desligados.

> Este arquivo deve ser mantido atualizado. Sempre que um bug de
> arquitetura, uma instabilidade de infra ou um padrão importante for
> descoberto, registrar aqui.

## `pnpm`, não `npm`

Monorepo pnpm de verdade (`pnpm-lock.yaml`). Rodar `npm install` aqui
quebra a resolução de dependências (peer deps do Next ficam
inconsistentes). Usar sempre `pnpm add`/`pnpm install`.

## admin: toast sempre via `src/lib/toast.ts`, nunca `react-toastify` direto

O admin tinha ~20 arquivos (modais, páginas) importando `toast` de
`react-toastify` direto — achado ao gerar um grafo de conhecimento do
repo com o Graphify (2026-11-09), que mostrou `react-toastify` como
"ponte" entre quase todas as comunidades do admin só por estar espalhado
assim, sem nenhuma relação de negócio real. Centralizado em
`admin/src/lib/toast.ts` (`toast.success/error/warn/info`, mesma
assinatura de sempre — só troca o import), pra configurar tema/duração/
posição num lugar só no futuro. `admin/src/app/layout.tsx` continua
importando `ToastContainer` e o CSS (`react-toastify/dist/ReactToastify.css`)
direto — é o único ponto de montagem, não precisa passar pelo helper.
Loja (e-commerce) não usa `react-toastify`.

## admin: `src/lib/api.ts` — NUNCA fixar `Content-Type` na instância axios

Bug real que já custou duas rodadas de investigação: se a instância do
axios tiver `Content-Type: application/json` como header padrão, o
próprio axios (não é frontend "esquecendo" de configurar nada — é
comportamento documentado do `lib/defaults/index.js` do axios) deixa de
detectar `FormData` sozinho e **converte o FormData pra JSON**, perdendo
qualquer arquivo anexado (`files` vira `{}`). Isso quebrou upload de
imagem de produto/categoria por meses sem ninguém entender o motivo real
(o sintoma parecia "arquivo não chega", não "virou JSON").

A instância atual (`api.ts`) não fixa `Content-Type` de propósito. Se
algum dia alguém adicionar `headers: { "Content-Type": "application/json" }`
no `axios.create(...)`, todo upload de arquivo quebra de novo. Se for
necessário mesmo assim, cada chamada que manda `FormData` precisa
explicitamente `headers: { "Content-Type": undefined }` pra anular o
padrão da instância.

Também tem timeout de 60s configurado nessa instância — não é
capricho, é pra cobrir o cold-start do Render (ver abaixo) sem deixar a
tela presa em "Processando..." pra sempre sem feedback.

## admin: erro do axios chega sem corpo e sem `Authorization`

`admin/src/lib/api.ts` tem um interceptor de resposta que, em todo erro,
apaga `error.config.data` e o cabeçalho `Authorization`. Motivo: dezenas
de telas fazem `console.error(error)`, e o erro do axios leva a
requisição inteira — a senha no login, na troca de senha e no cadastro
de admin, e o token em todas as outras. Não remover esse interceptor, e
não logar `payload`/formulário inteiro em tela que tenha senha.

## Checkout: `CD_SERVICO_FRETE` é obrigatório

O backend recusa checkout sem `CD_SERVICO_FRETE` (0 = retirada) e ignora
qualquer valor de frete vindo do navegador: o preço mostrado no carrinho
é só exibição, quem cobra é o servidor. Se a SuperFrete estiver fora do
ar, um pedido de entrega volta 503 com a mensagem pronta em `message`
(o carrinho já mostra `err.body.message`).

Outras recusas do checkout que chegam do mesmo jeito (400 com `message`,
desde 2026-11-14): produto desativado ou sem estoque, e cupom que deixa o
total abaixo de R$ 1,00 (cupom de 100% com retirada). No admin, mudar o
status de um pedido que outra pessoa (ou o webhook) acabou de mudar volta
409 com a mensagem pedindo pra atualizar a página.

## Foto do item no detalhe do pedido

O modal de pedido do admin (`PedidoDetalheModal.tsx`) e o detalhe em Minha
Conta mostram uma miniatura (`next/image`, quadrado vazio se `DS_URL_FOTO`
for nulo) ao lado de cada item. O campo vem do back-end (ver
`back-end/CLAUDE.md`, "Foto do item no detalhe do pedido").

## ESLint (admin e e-commerce)

`npx eslint` dentro de cada app. Não passa ainda (2026-11-14): admin com
41 erros e 20 avisos, e-commerce com 11 erros e 7 avisos. Não há erro de
fim de linha aqui (os apps não usam Prettier no lint). O que sobra:

- `no-explicit-any`: 36 no admin (telas de inventário e
  `settings_geral`), 9 na loja (todos em `src/lib/api.ts`).
- `react-hooks/set-state-in-effect`: 5 no admin, 2 na loja
  (`AuthContext`, `CartContext`). Mexe em comportamento de tela: corrigir
  um a um, testando.
- Avisos: `no-unused-vars` (13 no admin), `no-img-element` (5 em cada),
  fonte carregada fora do `_document`.

## admin: sessão (`middleware.ts`)

O login grava o token no cookie `zephira_token_admin` (e no
`localStorage`). O token vale 8h (backend) e o cookie também dura 8h
(`LoginForm.tsx`): mantenha os dois iguais. Token vencido ou ilegível: o
middleware apaga **esse** cookie e deixa a pessoa no `/login`. Já existiu
um laço infinito aqui (set/2026): o middleware apagava um cookie de outro
nome, o vencido ficava e o `/login` redirecionava pro `/login`
("muitos redirecionamentos" no Safari). Pra testar, mande um JWT com `exp`
no passado no cookie e confira que `/login` responde 200.

## Variação com foto própria (cor) na página do produto

`Produto.tsx` monta a galeria em duas camadas: `fotosDaVariacao` (fotos
com `CD_VARIACAO` igual à variação escolhida) e `fotosGerais` (as sem
`CD_VARIACAO`). Mostra as da variação se existirem, senão as gerais. Ao
trocar de variação, `imagemAtiva` volta pra 0 (senão o índice podia
sobrar de uma galeria maior pra uma menor). O carrinho usa a foto que
estava na tela (`imagens[0]`), não sempre a primeira foto geral.

## Navegação por categoria é hierárquica

`/categoria/[pai]/[filho]` (ex: `/categoria/colares/aco`). O slug do
filho **não é único sozinho** (várias categorias-pai têm um filho
"aco"/"ouro"/"prata"), então a página sempre manda os dois segmentos pro
backend (`?subcategoria=`), nunca só o primeiro. Ver
`e-commerce/src/app/categoria/[...slug]/page.tsx` e a nota equivalente
em `back-end/CLAUDE.md`.

O menu (`Header.tsx`, `MENU_ESTRUTURA`) usa slugs "bonitos" fixos no
código (brincos, colares, pulseiras, aneis, conjuntos, tornozeleiras) —
esses têm que bater exatamente com o `DS_SLUG` das categorias de topo no
banco. Se alguém criar uma categoria de topo nova pelo admin, o slug
gerado automaticamente (kebab-case do nome) pode não bater com o que o
menu espera — checar os dois lados ao adicionar categoria nova.

## Favicon/Logo da loja

Configurável em Configurações Gerais no admin (upload de verdade, não é
mockup). Os dois layouts (`admin/src/app/layout.tsx`,
`e-commerce/src/app/layout.tsx`) buscam a URL via `generateMetadata`
(fetch em `GET /configuracoes/publicas`, sem auth, com timeout curto e
fallback pro ícone padrão — não deixar isso travar o build/carregamento
se o backend estiver fora do ar).

**Env vars obrigatórias pro build não quebrar**:
`NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` no admin
(usadas também pelo fluxo de "esqueci minha senha", que fala direto com
o Supabase Auth pelo SDK, sem passar pelo backend). Se faltar no Vercel,
o `lib/supabase.ts` cai num placeholder pra não derrubar o build
inteiro, mas a funcionalidade de verdade (favicon dinâmico, reset de
senha) fica quebrada até configurar de verdade no Vercel → Settings →
Environment Variables.

## Imagem de produto: usar `next/image`, não `<img>`

Categoria, home e detalhe do produto usam `next/image` (lazy loading +
redimensionamento automático pro tamanho exibido + cache). O domínio do
Supabase Storage precisa estar em `images.remotePatterns` no
`next.config.ts` do e-commerce — se aparecer imagem quebrada depois de
trocar a URL do bucket/projeto Supabase, checar isso primeiro.

## Desconto no Pix é só visual, não mexe no checkout

`VL_DESCONTO_PIX_PERCENTUAL` (admin → Configurações Gerais) aparece ao
lado do preço no card de produto (`ProdutoCard.tsx`) e na página do
produto (`produto/[slug]/Produto.tsx`), mesmo lugar do "Nx sem juros" —
via `precoComDescontoPix` em `lib/formato.ts`. É só informativo: não
recalcula `VL_TOTAL`, não manda nada diferente no checkout. O checkout
continua indo pro Mercado Pago (Checkout Pro, redireciona pra página
deles) exatamente como sempre — ver `back-end/CLAUDE.md`, seção
"Desconto no Pix (visual)", que também explica por que não dá pra
simplesmente "tornar isso real" sem repensar o checkout inteiro (saber o
método de pagamento antes de gerar a preferência). Vazio/0 desliga a
linha, mesmo padrão de `VL_BRINDE_MINIMO`.

## Cupom de desconto no carrinho (e-commerce)

Campo "Cupom de desconto" no Resumo do carrinho (`carrinho/page.tsx`):
chama `POST /loja/cupons/validar` (sem precisar estar logado) com
`{ DS_CODIGO, VL_SUBTOTAL }` e mostra o desconto/frete grátis antes de
pagar. Isso é só preview — o backend confere tudo de novo no checkout
(`DS_CODIGO_PROMOCIONAL` no body de `/loja/pedidos/checkout`) e é lá que
o uso do cupom é de fato contabilizado. Cadastro/edição de cupons já
existia no admin inteiro (Promoções), só faltava esse campo no carrinho
pro cliente usar (2026-11-13). Ver `back-end/CLAUDE.md`, seção "Cupom de
desconto no carrinho".

## Banner do topo (carrossel): a caixa segue a foto, não o contrário

`BannerCarousel.tsx` tinha altura fixa em `px` por breakpoint
(`h-[400px] md:h-[500px] lg:h-[650px]`) com `object-cover` — cortava as
laterais da foto no celular porque a imagem é larga (desenhada pro
desktop) e o celular é estreito, chegando a cortar texto do banner
(reportado 2026-11-11: "BLACK FRIDAY" virava "ACK DAY" no celular).
Trocado pra `aspectRatio` lido do `naturalWidth`/`naturalHeight` da
própria foto no `onLoad` (a caixa muda de tamanho pra caber a foto
inteira, nunca corta), com os pixels antigos virando `max-height` — só
entra em ação se alguém subir uma foto desproporcionalmente alta. Não
cria imagem diferente por tela: é a mesma foto, só sem forçar um
recorte que ela não foi desenhada pra levar.

## Preview de link e Google (e-commerce)

As páginas de produto e categoria são `"use client"` e não podem exportar
metadados. Título, descrição e foto do preview (WhatsApp, Instagram,
Google) ficam no `layout.tsx` de cada segmento (`produto/[slug]`,
`categoria/[...slug]`), que roda no servidor. `sitemap.ts` e `robots.ts`
ficam em `src/app`. Tudo busca a API por `lib/site.ts`
(`buscarNoServidor`), que tem timeout de 4s e volta `null` em qualquer
falha, pra o preview nunca derrubar a página. O sitemap é
`force-dynamic`: gerado no build, ele saía vazio.

## Lentidão vem da distância, não do banco

A VPS fica nos EUA (Nova York, perto do Supabase, 10 ms). Cada ida e volta
do navegador no Brasil custa ~0,45s, mesmo num `/health` que não toca no
banco. Por isso a regra é **poucas viagens em fila**: a categoria busca a
1ª página no servidor (`categoria/[...slug]/page.tsx` → `Listagem.tsx`,
que recebe `inicial`) em vez de carregar a página e só depois pedir a
lista. A loja fala com a API pelo endereço público (0,18s de dentro da
VPS). Tela nova: buscar no servidor sempre que der.

## Dados da loja no servidor (e-commerce)

O layout raiz busca a configuração pública e a árvore de categorias
(`lib/loja.ts` → `carregarDadosLoja`) e entrega pelo `LojaContext`. Header
(menu vem das categorias, com nome no plural em `NOME_NO_MENU`), rodapé,
logo e `ProdutoCard` leem daí, sem pedido extra à API. Home, categoria,
produto, busca e páginas institucionais são montadas no servidor. Campo
comercial que não vier da API (frete grátis, parcelas, CNPJ) **não
aparece**: a loja nunca inventa um valor. Parcelas "sem juros" (3x por
padrão, parcela mínima R$ 10) só são verdade se a conta do Mercado Pago
tiver o parcelamento sem juros ligado.

`buscarNoServidor` (`lib/site.ts`) usa timeout de 15s durante o build e 4s
em produção: com 4s no build a home já saiu vazia uma vez.

Carrinho: só é esvaziado em `/minha-conta?pedido=...` (volta do Mercado
Pago), não antes de ir pagar. `clearCart` apaga também o `localStorage`.

## CEP preenche o endereço sozinho (ViaCEP)

`carrinho/page.tsx`, formulário de novo endereço: ao digitar 8 dígitos
no CEP (ou sair do campo), chama `https://viacep.com.br/ws/<cep>/json/`
direto do navegador (sem chave, sem passar pelo backend) e preenche
logradouro/bairro/cidade/UF. Número e complemento continuam manuais —
o ViaCEP não sabe essa parte. CEP não encontrado (`{"erro": true}`)
mostra "CEP não encontrado."; falha de rede não trava o formulário, só
deixa o cliente preencher na mão. Esse é o único formulário de endereço
novo da loja (`minha-conta/page.tsx` só lista/apaga endereço já
cadastrado) — se um segundo formulário de endereço aparecer, replicar o
mesmo padrão.

## Cold start do Render — sempre tratar timeout na UI

O backend dorme depois de ~15min sem uso; primeiro request pode levar
60-100s+. Qualquer tela nova que chama a API e tem estado de
"carregando" precisa: (1) timeout configurado (a instância `api.ts` do
admin já tem, 60s), (2) alguma mensagem avisando que pode demorar, em
vez de deixar parecendo travado. Já aconteceu de um admin real achar que
o sistema tinha quebrado por causa disso.

## Jeito de testar mudanças nesse repo

- `rm -rf .next && npx next build` em cada app antes de considerar a
  mudança pronta — os dois têm páginas que rodam fetch em build time
  (`generateMetadata`), então um build limpo pega erro que um
  `next dev` não pegaria.
- Pra simular o comportamento do Vercel com env var faltando, renomear
  `.env.local` temporariamente, rodar o build, devolver o nome.
- Upload de arquivo (produto, categoria, logo/favicon) só é validado de
  verdade testando contra o backend rodando (local ou Render) — ver
  `back-end/CLAUDE.md` pra como gerar um JWT de admin sem senha real.

## Deploy (VPS da loja, em Docker)

- `docker-compose.yml` na raiz deste repo sobe `loja` (`127.0.0.1:3000`)
  e `admin` (`127.0.0.1:3002`). Na VPS o repo fica em
  `/opt/zephira/front-end`, com um `.env` que só existe lá
  (`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_API_BASE_URL`,
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). Essas
  variáveis entram no JavaScript **no build**; mudar e só reiniciar o
  container não tem efeito, tem que rodar `docker compose build` de novo.
- `output: "standalone"` só liga com `NEXT_STANDALONE=1`, que o
  `Dockerfile` define. No Windows o standalone quebra criando links
  simbólicos (`EPERM: operation not permitted, symlink`), então o build
  local e o da Vercel continuam no modo normal.
- O workflow `.github/workflows/deploy.yml` faz `docker build` dos dois
  apps em todo push. O deploy por SSH só roda com a variável de
  repositório `DEPLOY_ENABLED=true` e os secrets `VPS_HOST`, `VPS_USER`,
  `VPS_SSH_KEY`. `docker compose up -d --wait` só termina quando os
  healthchecks passam (loja `/`, admin `/login`).
- **Compilar um app de cada vez** (`docker compose build loja`, depois
  `admin`). O `docker compose build` sem nome compila os dois juntos, e em
  set/2026 isso falhou na VPS (exit 1 no `pnpm build`) por falta de
  memória; sozinho, o mesmo build passou.
- nginx e HTTPS (certbot) da VPS: ver `back-end/CLAUDE.md`, "Deploy".
- Deploy manual, na VPS:
  ```bash
  cd /opt/zephira/front-end && git pull --ff-only
  docker compose build loja && docker compose build admin
  docker compose up -d --wait
  ```

## Histórico de mudanças relevantes

- **2026-09-24** — Análise completa do projeto.
- **2026-09-25** — Loja e admin empacotados em Docker (Next standalone) e
  publicados na VPS da loja, ao lado da API.
- **2026-09-25** — DNS de `www`, `admin` e `api` trocado pra VPS. O
  cold start do Render deixou de afetar a produção.
- **2026-09-25** — Categoria abre com os produtos já na página (busca no servidor).
- **2026-09-26** — Loja montada no servidor (produto com dados
  estruturados), menu das categorias, busca, card único
  com parcelas, páginas institucionais, carrinho só esvazia depois do
  pagamento, zoom liberado. Admin sem `alert()` e sem telas de exemplo.
- **2026-09-26** — Banner, "Navegue por Categorias" e "Combinações
  Perfeitas" da home voltaram às fotos e categorias originais, a pedido da
  loja. Visual da vitrine é decisão da loja: não trocar sem pedir.
- **2026-09-29** — Corrigido o laço de redirecionamento do admin com a
  sessão vencida; cookie do admin passa a durar 8h, como o token.
- **2026-09-29** — Promoção por peça: "de R$ X por R$ Y" e selo de
  desconto na loja; campo de preço promocional no admin.
- **2026-10-16** — Variação com foto própria (ex: cada cor do brinco):
  a galeria do produto troca pra essas fotos quando escolhida.
- **2026-10-27** — "Adicionar Variação" deixa marcar vários tamanhos de
  uma vez (antes fechava depois de adicionar um só).
- **2026-11-04** — Páginas institucionais (Sobre, Como Comprar, Trocas,
  Garantia, FAQ, Fale Conosco) e a foto das categorias da home passam a
  ser editáveis no admin, sem precisar mexer em código.
- **2026-11-05** — "Garantia de 1 ano" (texto fixo na barra de avisos do
  topo) removido a pedido da loja. Banner do topo, as 2 fotos de
  "Combinações Perfeitas" e o texto do rodapé da home passam a ser
  editáveis em admin → Configurações Gerais → "Imagens da Home" (antes
  fixos no código, fotos de banco de imagem — ver
  `back-end/CLAUDE.md`, seção "Imagens da home e texto do rodapé"). A
  foto do banner estava quebrada (Unsplash fora do ar) e foi trocada
  por uma foto de reserva que funciona. Visual da home continua sendo
  escolha da loja — só a infraestrutura de deixar editável é técnica.
- **2026-11-05** — Banner do topo vira carrossel: várias fotos, cada uma
  com link próprio opcional (categoria, produto, página). Componente
  `e-commerce/src/components/BannerCarousel.tsx` (cliente, gira sozinho
  a cada 6s, fade entre fotos, bolinhas de navegação). No admin, a lista
  de banners (`settings_geral/page.tsx`) é gerida à parte do resto do
  formulário — adicionar/remover/reordenar chama a API na hora, não
  espera o "Salvar" geral.
- **2026-11-09** — Grafo de conhecimento do repo gerado com o Graphify
  (admin + e-commerce, e um separado em `back-end/`) — ferramenta de
  dev, não vira parte do site. Achado nele: toast do admin centralizado
  em `admin/src/lib/toast.ts` (ver seção própria), substituindo ~20
  imports diretos de `react-toastify`.
- **2026-11-11** — Desconto no Pix (visual, não mexe em checkout) ao
  lado do preço do produto. Banner do topo corrigido: a caixa agora
  segue a proporção real da foto em vez de forçar um recorte fixo (ver
  seções próprias).
- **2026-11-13** — Campo de cupom no carrinho; histórico de pedidos em
  Minha Conta abre o detalhe do pedido; interceptor do axios do admin
  tira senha/token dos erros (ver seção própria).
- **2026-11-14** — `.editorconfig` na raiz; lint levantado nos dois apps
  (ver "ESLint"); dois erros pequenos de lint corrigidos no admin. As
  mudanças de checkout/webhook/cupom desse dia são todas no back-end.

## Colar personalizável (2026-12-03)

Admin: `CampoPersonalizavel` nos modais de novo/editar produto; o detalhe do
pedido mostra corrente, frase e link da foto. Loja: `Personalizacao.tsx` na
página do produto; cada personalização é uma linha própria no carrinho
(`chaveDoItem`, não `CD_VARIACAO`). Com envio pelo WhatsApp, Minha Conta
mostra o link com o número da loja. Regras no CLAUDE.md do back-end.
