# Sincronizar o Minhas Finanças entre aparelhos (Supabase)

É opcional e grátis. Leva uns 10 minutos, uma vez só. Depois, em cada aparelho, basta entrar com e-mail e senha.

## 1. Crie (ou use) um projeto no Supabase
- Entre em [supabase.com](https://supabase.com) → **Dashboard**.
- Você pode **usar um projeto que já tem** (por exemplo o do Meu Planner): a tabela do Minhas Finanças é separada e não mexe nas outras. Ou clique em **New project** (o plano gratuito permite 2).

## 2. Crie a tabela
1. No menu da esquerda, abra **SQL Editor** → **New query**.
2. Abra o arquivo `supabase/schema.sql` deste projeto, copie **todo** o conteúdo e cole na consulta.
3. Clique em **Run**. Deve aparecer "Success. No rows returned".

Isso cria a tabela `financas_estado` com **RLS** ligado: cada pessoa só enxerga a própria linha.

## 3. Pegue o endereço e a chave
1. Menu esquerdo → **Project Settings** (engrenagem) → **API** (ou **API Keys**).
2. Copie o **Project URL** (parece com `https://abcdefgh.supabase.co`).
3. Copie a chave **anon public** (ou **publishable**).
   **Nunca use a `service_role` / `secret`**: ela dá acesso a tudo. O app recusa essas chaves.

## 4. Login por e-mail e senha
- Menu esquerdo → **Authentication** → **Providers** → confirme que **Email** está ligado.
- Por padrão o Supabase pede **confirmação de e-mail** ao criar conta. Se você já tem uma conta nesse projeto (do Meu Planner, por exemplo, com e-mail e senha), pode usar a mesma. Se o seu login lá é só pelo GitHub, crie uma conta nova com e-mail e senha no app.

## 5. Ligue no app
1. Abra o app → **Dados** → cartão **Sincronizar entre aparelhos**.
2. Cole o **endereço** e a **chave anon** e clique em **Salvar**.
3. Digite e-mail e senha e clique em **Criar conta** (confirme o e-mail, se pedir) e depois **Entrar**.
4. O aviso no topo muda para **Sincronizado**.

## 6. Nos outros aparelhos
Abra o mesmo site, vá em **Dados**, cole o mesmo endereço e a mesma chave e **Entre** com o mesmo e-mail e senha. Os dados aparecem.

## Como funciona
- Cada alteração sobe sozinha em poucos segundos; ao abrir ou voltar para o app, ele busca o que mudou.
- Se você alterar em dois aparelhos antes de sincronizar, **nada é sobrescrito**: o app mostra "Escolha uma versão" com **Juntar os dois**, **Usar a nuvem** ou **Usar este aparelho**. Antes de trocar, uma cópia dos dados do aparelho é guardada.
- Sem internet, você continua usando; as mudanças sobem quando a conexão voltar.
- Tema e ano escolhido não são sincronizados (são de cada aparelho).
- **Desligar nuvem** remove o endereço e a chave deste aparelho; seus dados continuam aqui e na nuvem.

## Problemas comuns
| Mensagem | O que fazer |
|---|---|
| "A tabela ainda não existe" | Rode o `schema.sql` (passo 2). |
| "E-mail ou senha incorretos" | Confira; ou use "Criar conta". |
| "Confirme seu e-mail" | Abra o e-mail do Supabase e clique no link; depois **Entrar**. |
| "Essa é uma chave secreta" | Use a chave **anon / publishable**. |
| "Sem conexão com o Supabase" | Verifique a internet e se o endereço está certo. |
