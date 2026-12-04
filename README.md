# Minhas Finanças

Site e aplicativo de controle financeiro pessoal: receitas, gastos fixos e variáveis, dinheiro guardado, metas e gráficos de janeiro a dezembro. Funciona 100% no navegador — **sem servidor próprio e sem dependências**. Os dados ficam no `localStorage` do seu navegador e, se você quiser, **sincronizam entre aparelhos** pelo seu próprio projeto no [Supabase](https://supabase.com) (opcional).

![Mês](docs/mes.png)

## Recursos

- **Página inicial** (`index.html`) e **aplicativo** (`app/index.html`), responsivos (celular e computador), tema claro/escuro/automático.
- **Resumo anual**: receitas, despesas, saldo, **total guardado no ano**, gráfico receitas × despesas por mês, gastos por categoria no ano e tabela mês a mês.
- **12 meses** (Jan–Dez) com Receitas, Gastos fixos, Gastos variáveis e Guardando dinheiro; saldo e gráfico de categorias por mês.
- Gastos fixos já vêm com **Internet e TV**; **Copiar do mês anterior** traz/preenche os fixos; marcar **Paga / A pagar**.
- Categorias editáveis (inclui **Delivery** e **Compras online**).
- **Metas** (ex.: Viagem, Reserva de emergência) com barra de progresso.
- **Backup** em JSON (salvar/abrir), **exportar CSV** (Excel BR: `;` e vírgula decimal) e **imprimir/PDF**.
- Salvamento automático, **desfazer** ao excluir, navegação por teclado e leitores de tela, escapamento contra XSS.
- **Sincronização opcional (Supabase)**: login por e-mail e senha, dados iguais no celular e no computador, proteção contra sobrescrever mudanças (se os dois lados mudaram, você escolhe: juntar, usar a nuvem ou usar este aparelho). Veja [supabase/LEIA-ME.md](supabase/LEIA-ME.md).
- **Instalável** (PWA): botão Instalar do Chrome/Edge, ícone R$ no atalho, janela própria e abre sem internet.
- Troca de ano (2024–2035). Dados do app anterior (`minhas-financas-2027-v1`) são migrados automaticamente.

## Como usar (localmente)

Requer apenas um navegador. Duas opções:

1. **Abrir direto**: dê dois cliques em `index.html` (ou `app/index.html`). Funciona, mas alguns navegadores tratam cada arquivo aberto assim como um "site" separado; para um uso mais seguro dos dados, prefira a opção 2.
2. **Servidor local** (Node.js 18+):
   ```bash
   npm start            # http://localhost:8080
   node scripts/serve.js 3000   # outra porta
   ```

> Os dados pertencem ao endereço em que você abre (ex.: `localhost:8080` e o GitHub Pages guardam dados separados). Use **Dados → Salvar backup** para levar de um lugar para outro.

## Estrutura

```
index.html          página inicial
404.html            página de erro
app/index.html      o aplicativo
js/core.js          regras: parse/format de dinheiro, totais, backup, CSV (testado)
js/storage.js       persistência localStorage, migração e dados corrompidos (testado)
manifest.webmanifest + sw.js   app instalável (ícone, janela própria, abre offline)
js/charts.js        gráficos SVG (rosca e barras)
js/sync.js          lógica de sincronização (testada, independe do Supabase)
js/cloud.js         conexão com o Supabase (login e tabela)
supabase/           schema.sql e LEIA-ME.md (passo a passo)
js/app.js           telas, rotas (#/resumo, #/mes/janeiro, #/metas, #/categorias, #/dados) e eventos
css/                base (tokens/tema), app, site
scripts/serve.js    servidor estático sem dependências
tests/              testes unitários (node:test) e ponta a ponta (Playwright)
.github/workflows/  CI e publicação no GitHub Pages
```

## Testes

```bash
npm test                 # unitários, sem instalar nada (Node 18+)
npm install              # só para o e2e: instala o Playwright
npx playwright install chromium
npm run test:e2e         # abre o site num navegador real e testa os fluxos
SHOTS=1 npm run test:e2e # também salva capturas em docs/
```

## Publicar no GitHub

```bash
git init -b main
git add .
git commit -m "Minhas Finanças"
git remote add origin https://github.com/SEU-USUARIO/minhas-financas.git
git push -u origin main
```

Depois, no repositório: **Settings → Pages → Build and deployment → Source: GitHub Actions**. A cada push em `main` o workflow `pages.yml` publica o site em `https://SEU-USUARIO.github.io/minhas-financas/`. O workflow `ci.yml` roda os testes.

Todos os caminhos são relativos, então funciona em qualquer subpasta.

## Privacidade

Sem a sincronização ligada, nada é enviado para a internet (a única requisição externa é a fonte do Google Fonts, com fallback para fontes do sistema). Com ela ligada, os dados vão para o **seu** projeto no Supabase, protegidos por login e por regras de linha (RLS): só você lê e grava. Use apenas a chave `anon`/`publishable`, nunca a `service_role` (o app recusa).

> No GitHub Pages, todos os seus sites em `SEU-USUARIO.github.io` compartilham o mesmo armazenamento do navegador. Não publique ali código de terceiros em que você não confie. Limpar os dados do navegador apaga seus lançamentos — faça backups.

## Licença

MIT — veja [LICENSE](LICENSE).
