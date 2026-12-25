# Publicar na Vercel

A loja corre na Vercel (TanStack Start + Nitro, preset `vercel` detetado automaticamente).
As funções ficam em Londres (`lhr1`), junto à base de dados Supabase (eu-west-2).

## 1. Criar o projeto

1. Em vercel.com › **Add New › Project**, importe o repositório `Zacasboy/seamless-project-migration`.
2. **Production Branch:** `redesign/dark-luxury-no-lovable` (em Settings › Git, se não aparecer no assistente).
3. O framework é lido de `vercel.json` (`tanstack-start`). Instalação com bun (`bun.lock`); comando de build `vite build`.
4. Antes do primeiro deploy, preencha as variáveis abaixo.

## 2. Variáveis de ambiente (Settings › Environment Variables)

| Variável | Onde é usada | Obrigatória |
|---|---|---|
| `VITE_SUPABASE_URL` | Browser e servidor | Sim |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser e servidor (chave pública) | Sim |
| `SUPABASE_URL` | Servidor (igual a `VITE_SUPABASE_URL`) | Recomendado |
| `SUPABASE_PUBLISHABLE_KEY` | Servidor (igual à anterior) | Recomendado |
| `SUPABASE_SERVICE_ROLE_KEY` | Só servidor: tarefa automática | Para a sincronização diária |
| `CRON_SECRET` | Só servidor: protege `/api/cron/sync-stock` (32+ caracteres aleatórios) | Para a sincronização diária |
| `VITE_SITE_URL` | URLs canónicos e sitemap, ex. `https://pallessiani.pt` | Quando houver domínio |
| `VITE_GA_MEASUREMENT_ID` | Google Analytics 4 (só com consentimento) | Opcional |
| `VITE_CAMPAIGN_IMAGE_URL` | Fotografia do banner (https) | Opcional |
| `CJ_API_KEY`, `PRINTFUL_TOKEN`, `PRINTFUL_STORE_ID`, `BIGBUY_API_KEY`, `BIGBUY_TAXONOMIES`, `BIGBUY_SANDBOX` | Fornecedores por API | Conforme os fornecedores |
| `META_AD_ACCOUNT_ID`, `META_ADS_TOKEN` | Só servidor: anúncios Meta (Facebook + Instagram) em Canais e anúncios. Ver «Ligar a Meta Ads» | Para o gasto dos anúncios |
| `VERCEL_CRON_SCHEDULE` | Frequência da tarefa automática (ver 4) | Só no Pro |

Regras:
- Tudo o que começa por `VITE_` vai para o browser. **Nunca** use `VITE_` em chaves secretas.
- `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `META_ADS_TOKEN` e as chaves dos fornecedores: marcar como **Sensitive** e só no ambiente **Production**.
- Gerar o `CRON_SECRET` no Terminal: `openssl rand -hex 32`.
- Alterar uma variável `VITE_` exige um novo deploy.

## 3. Manter o site privado durante a preparação

Settings › **Deployment Protection** › **Vercel Authentication**: ativar também para Production.
Só quem tem sessão na conta Vercel vê o site, e os motores de busca não o indexam.
Desligar no lançamento.

## 4. Tarefa automática (stock e verificação dos canais)

Definida em `vite.config.ts` e gerada no build: `GET /api/cron/sync-stock`, com
`Authorization: Bearer <CRON_SECRET>` enviado pela Vercel.

- **Hobby:** uma vez por dia (`0 5 * * *`, entre as 5h00 e as 5h59 UTC). Mais do que isso falha no deploy.
- **Pro:** definir `VERCEL_CRON_SCHEDULE` = `*/15 * * * *` e fazer novo deploy.

O checkout confirma sempre no fornecedor a cor, o tamanho e a quantidade; sem resposta do fornecedor, a
encomenda não é aceite. O painel tem «Sincronizar stock agora» e a lista dos artigos por confirmar.

Depois de publicar esta versão, aplicar `supabase/migrations/20261223230000_place_verified_order.sql`
(nunca antes: o código anterior precisa da permissão que ela retira).

## 4b. Ligar a Meta Ads (Facebook + Instagram)

1. Em business.facebook.com › **Definições do negócio › Contas › Contas de anúncios**, copie o ID da conta (`act_123…` ou só os números) para `META_AD_ACCOUNT_ID`.
2. Em **Utilizadores › Utilizadores de sistema**, crie um utilizador de sistema (função Funcionário), atribua-lhe a conta de anúncios com acesso **Ver desempenho** e gere um token com a permissão `ads_read` e validade «Nunca». Guarde-o em `META_ADS_TOKEN` (Sensitive, Production).
3. Faça redeploy e, no painel, abra **Canais e anúncios › Sincronizar Meta Ads**. Depois disso a tarefa diária atualiza os números.

Cada campanha ativa (ou com resultados nos últimos 30 dias) aparece como uma linha da plataforma Meta com gasto, impressões, cliques e compras. Se o token deixar de funcionar, o cartão volta a «Conta não ligada». `META_GRAPH_VERSION` (opcional, por omissão `v26.0`) muda a versão da API.

## 5. Domínio (amen.pt)

1. Na Vercel: Settings › **Domains** › adicionar `pallessiani.pt` e `www.pallessiani.pt`.
2. A Vercel mostra os registos DNS exatos (A para o domínio raiz, CNAME para `www`). Copie-os para a gestão de DNS da amen.pt.
3. Não altere os registos MX: o email continua na amen.pt.
4. Depois de validado, defina `VITE_SITE_URL` e faça novo deploy.

## 6. Supabase Auth

Em Supabase › Authentication › URL Configuration:
- **Site URL:** o domínio final (ou o endereço `*.vercel.app` enquanto não houver domínio).
- **Redirect URLs:** `https://<domínio>/**` e `https://*-<equipa>.vercel.app/**` para os previews.

CAPTCHA do login (Cloudflare Turnstile):
1. A chave do site está em `src/components/Turnstile.tsx`. O widget tem de incluir os hostnames da loja.
2. Com esse código já publicado, em Supabase › Authentication › Attack Protection: ativar o CAPTCHA, escolher
   **Turnstile** e colar a Secret Key. Ativar antes de publicar bloqueia os logins com palavra-passe.
3. Para voltar atrás, desligar essa opção. Nos previews (`*.vercel.app` fora do widget) só funciona a entrada com Google.

Palavra-passe: mínimo de 10 caracteres, com maiúsculas, minúsculas, números e símbolos. Ao mudar esta regra no
Supabase, mudar também `src/lib/password.ts`.

## 7. Passar para o Pro

Settings › Billing › Upgrade (necessário quando a loja começar a vender: o Hobby é só para uso pessoal ou não comercial).
Depois: `VERCEL_CRON_SCHEDULE` = `*/15 * * * *` e novo deploy. Projeto, domínio e variáveis ficam iguais.

## Pagamentos com a Stripe

Sem `STRIPE_SECRET_KEY` a loja funciona como antes: regista a encomenda e o pagamento é combinado.

1. Aplicar a migration `20261223160000_order_payments.sql` **antes** de publicar este código.
2. Na Stripe, criar uma chave secreta com permissões limitadas: **Checkout Sessions: Write** e **Charges: Read**.
3. Na Stripe, criar um webhook para `https://pallessiani.pt/api/stripe/webhook` com os eventos
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `checkout.session.async_payment_failed` e `charge.refunded`.
4. Na Vercel (Production, Sensitive): `STRIPE_SECRET_KEY` e `STRIPE_WEBHOOK_SECRET`. Fazer novo deploy.
5. Ativar MB WAY e Multibanco em Stripe › Settings › Payment methods.
6. `STRIPE_TAX=on` só depois de definir a sede e o registo de IVA em Stripe › Tax. Sem a sede, a Stripe recusa o pagamento.
7. A Stripe Tax não calcula a Madeira nem os Açores. Criar duas taxas com IVA incluído em Stripe › Tax rates (22% e 16%)
   e guardar os IDs `txr_...` em `STRIPE_TAX_RATE_MADEIRA` e `STRIPE_TAX_RATE_ACORES`. Os IDs de teste e os reais são diferentes.
   Sem estas variáveis, essas encomendas usam o cálculo automático.

Portes: aplicar `20261223210000_order_shipping_cost.sql` **antes** de publicar o código que os mostra.

### Entregas noutros países da União Europeia

Estão preparadas mas fechadas (o plano agora é EUA e Brasil, ver abaixo). Os portes, o IVA e a abertura de cada país estão na tabela `shipping_countries`;
os portes mudam-se em Painel › Definições. Para abrir, depois do registo IOSS:

1. Juntar **Tax Rates: Write** à chave da Stripe. A loja cria sozinha a taxa de IVA de cada país. A página da
   Stripe não aplica o IOSS a envios de fora da União, por isso não basta registá-lo em Stripe › Tax.
2. Confirmar as taxas de IVA e os portes, e pôr `active = true` nos países a abrir, com uma migration.
3. No mesmo PR, rever as frases que dizem "Portugal" na loja, os portes no carrinho e `DELIVERY_MAX_DAYS`.

### Entregas nos Estados Unidos e no Brasil

EUA abertos desde 25/12/2026 (migration `20261225020000_open_us.sql`). Brasil fechado.

Preparadas mas fechadas, na mesma tabela `shipping_countries`, com IVA 0: a venda não tem IVA português e o
cliente paga os direitos de importação à entrega (o checkout avisa). Sem limite por encomenda. Para abrir:

1. Guardar os portes em Painel › Definições, depois de ver o custo no fornecedor.
2. Pôr `active = true` no país com uma migration. No mesmo PR, rever as frases que dizem "Portugal", os portes
   no carrinho, `DELIVERY_MAX_DAYS` e os termos (direitos de importação a cargo do cliente).
3. Brasil: antes de abrir, juntar o CPF de quem recebe, que a alfândega exige.

Enquanto a proteção da Vercel cobrir o domínio, o webhook da Stripe fica bloqueado (401). Nessa fase o estado
é atualizado quando o cliente regressa à loja; o Multibanco só é confirmado com o webhook a funcionar.

A chave pública (`pk_...`) não é usada, porque o cliente paga na página da Stripe.

## Email de envio e número de seguimento

Em **Painel › Encomendas**, ao passar uma encomenda a «Enviada» indicam-se a transportadora e o número de
seguimento. O cliente recebe um email e vê o seguimento em **A minha conta**. Sem `SMTP_PASSWORD` tudo é guardado
na mesma, mas o email não sai e o painel avisa.

1. Aplicar a migration `20261223220000_order_tracking.sql` **antes** de publicar este código.
2. Na conta Google `contacto.pallessiani@gmail.com`, ativar a verificação em dois passos e criar uma
   palavra-passe de aplicação em https://myaccount.google.com/apppasswords.
3. Na Vercel (Production, Sensitive): `SMTP_PASSWORD` com essa palavra-passe. Fazer novo deploy.

Emails ao cliente:
- **Compra confirmada:** automático, quando a Stripe confirma o pagamento. Só artigos e dados do cliente.
- **Em processamento:** ao passar a encomenda a «Confirmada». Número, valores, transportadora (se já houver) e as
  condições da compra exigidas pelo Decreto-Lei n.º 24/2014, art. 6.º.
- **Enviada:** ao passar a «Enviada». Se o de processamento não tiver saído, leva também as condições.

Os dois primeiros precisam da migration `20261224000000_order_emails.sql`, aplicada **antes** de publicar.

O Gmail permite cerca de 500 emails por dia. Para outro serviço: `SMTP_HOST`, `SMTP_PORT` (465 ou 587),
`SMTP_USER` e, se o remetente for diferente do email de contacto, `EMAIL_FROM`.

## Devoluções

O cliente pede a devolução em **A minha conta**, dentro da encomenda; o pedido aparece em **Painel › Encomendas**,
no filtro «Devoluções». Aplicar `20261223234500_return_requests.sql` **antes** de publicar este código.

Os vídeos ficam no espaço privado `return-evidence` do Supabase, com 50 MB por ficheiro. O plano Free dá 1 GB no total,
partilhado com as imagens da loja. O prazo de 14 dias conta a partir do momento em que a encomenda passa a «Entregue».

## Testar o build da Vercel localmente

```bash
NITRO_PRESET=vercel bun run build
cat .vercel/output/config.json   # deve listar o cron
```


## Agentes do painel

Em **Painel → Agentes** há duas camadas:

- **Rotinas automáticas (sem IA, sem custo):** limpam nomes e descrições, arrumam cores e tamanhos, preenchem categoria, género, tipo, meta title/description e texto alternativo, e arquivam coleções vazias e rascunhos antigos. Correm todos os dias (`/api/cron/agents/regras`) e logo a seguir a cada importação. Não traduzem nomes nem descrições (escolha da língua nas definições) e não inventam dados. Só precisam de `SUPABASE_SERVICE_ROLE_KEY`.
- **Agentes de IA** (Catálogo e SEO, Marca, Conteúdo, Concorrência): escrevem, revêem e analisam. Ficam à espera até haver `ANTHROPIC_API_KEY`.

- Variáveis na Vercel (Production, Sensitive): `ANTHROPIC_API_KEY` (console.anthropic.com → API Keys), `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`. Opcional: `ANTHROPIC_MODEL`.
- Base de dados: `supabase/migrations/20261117020000_agents.sql`.
- Agendamento: a Vercel chama `/api/cron/agents/<agente>` uma vez por dia; a frequência escolhida no painel decide se o agente trabalha nesse dia.
- Cada execução dura até ~4 minutos (`maxDuration` 300 s) e faz no máximo 30 alterações. Todas ficam no diário e podem ser desfeitas.
- Pesquisa na web: desligada por omissão. Para ligar, `AGENTS_WEB_SEARCH=on` na Vercel e redeploy (e ativar a pesquisa na web na Console da Anthropic, se pedido). Sem ela, o agente de Concorrência fica parado e os outros trabalham só com os dados da loja.
- Os agentes nunca alteram preços, não criam nem apagam produtos (arquivam) e a mudança de tema é sempre proposta.
