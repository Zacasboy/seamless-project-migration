# Plano de recuperação — Pallessiani

O que fazer quando algo corre mal. Guarde também uma cópia fora do repositório (por exemplo, no gestor de palavras-passe).

## 1. Cópias de segurança da base de dados

O plano grátis do Supabase não faz backups. A cópia é feita pelo GitHub todas as noites, pela tarefa `.github/workflows/backup-db.yml`.

- **O que inclui:** papéis, estrutura e dados de todas as tabelas. Isto abrange os produtos, as encomendas, os clientes (incluindo as contas de acesso), as definições e o diário dos agentes.
- **O que não inclui:** os ficheiros guardados no Storage (recortes e imagens de conjuntos). Esses podem ser gerados de novo a partir das fotografias originais, que ficam nos fornecedores.
- **Onde fica:** GitHub → repositório → Actions → "Backup da base de dados" → execução → *Artifacts*. Cada cópia dura 30 dias.
- **Encriptação:** AES-256 com a palavra-passe `BACKUP_PASSPHRASE`. **Sem essa palavra-passe, a cópia não se abre.** Guarde-a num gestor de palavras-passe.

### Configurar (uma vez)

1. No Supabase, abra o projeto pallessiani → **Connect** → copie o endereço **Session pooler** (o direto não funciona no GitHub). Substitua `[YOUR-PASSWORD]` pela palavra-passe da base de dados. Se não a souber, crie uma nova em Database → Settings.
2. No GitHub, abra o repositório → Settings → Secrets and variables → Actions → **New repository secret** e crie:
   - `SUPABASE_DB_URL` = o endereço do passo 1
   - `BACKUP_PASSPHRASE` = uma palavra-passe longa (24+ caracteres), gerada pelo gestor de palavras-passe
3. Em Actions → "Backup da base de dados" → **Run workflow**, para testar. Deve terminar a verde, com um ficheiro `.tar.gz.gpg`.

### Restaurar

Precisa do Supabase CLI, de `psql` e de `gpg`.

1. Descarregue o ficheiro da cópia (Actions → execução → Artifacts). Vem dentro de um `.zip`.
2. Abra-o:
   ```
   unzip pallessiani-db-*.zip
   gpg -d pallessiani-db-*.tar.gz.gpg | tar xzf -   # pede a BACKUP_PASSPHRASE
   ```
3. Crie um projeto Supabase novo (ou use o atual, se estiver vazio) e copie o endereço de ligação.
4. Restaure:
   ```
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file backup/roles.sql --file backup/schema.sql \
     --command 'SET session_replication_role = replica' \
     --file backup/data.sql --dbname "ENDEREÇO_DO_PROJETO"
   ```
5. Se o projeto for novo, atualize na Vercel `SUPABASE_URL`, `VITE_SUPABASE_URL`, as chaves públicas e a `SUPABASE_SERVICE_ROLE_KEY`. Depois faça Redeploy.
6. As definições de autenticação (fornecedores de login, URLs de redireção, modelos de email) não vão na cópia e têm de ser repostas à mão no Supabase.

## 2. Perdeu o telemóvel da verificação em dois passos

O painel exige um código da app de autenticação. Se perder o telemóvel:

1. Entre no Supabase (supabase.com) com a sua conta, que é independente da da loja.
2. Abra SQL Editor e veja o seu fator:
   ```sql
   select f.id, f.friendly_name, u.email from auth.mfa_factors f join auth.users u on u.id = f.user_id;
   ```
3. Apague o fator do seu email:
   ```sql
   delete from auth.mfa_factors where id = 'ID_DO_PASSO_2';
   ```
4. Entre no painel: vai pedir para configurar a verificação de novo, com um telemóvel novo.

Recomendação: na configuração, guarde também a "chave" (texto por baixo do QR) no gestor de palavras-passe. Muitos gestores (1Password, Bitwarden) geram os mesmos códigos.

## 3. Conta de administrador comprometida

1. No Supabase → Authentication → Users: escolha o utilizador → **Reset password** e termine as sessões (*Sign out user*).
2. Apague os fatores de dois passos dessa conta (secção 2) e configure-os de novo.
3. Na Vercel, por precaução, rode os segredos: `CRON_SECRET`, as chaves dos fornecedores e a `SUPABASE_SERVICE_ROLE_KEY` (no Supabase → Settings → API, gerar uma nova).
4. Veja o diário dos agentes (Painel → Agentes) e as encomendas recentes à procura de alterações estranhas.

## 4. A loja está em baixo

1. Vercel → projeto pallessiani → Deployments: se a última versão falhou, use **Instant Rollback** para a anterior que estava a funcionar.
2. Supabase → página do projeto: se estiver em pausa (plano grátis sem atividade), carregue em **Restore**.
3. Estado dos serviços: vercel-status.com e status.supabase.com.

## 5. Contactos e acessos a guardar

- Conta Vercel, conta Supabase, conta GitHub (todas com verificação em dois passos).
- `BACKUP_PASSPHRASE` e a chave da verificação em dois passos do painel, no gestor de palavras-passe.
