/* Teste ponta a ponta no navegador real (Playwright). Uso: npm run test:e2e
   Variável SHOTS=1 salva capturas de tela em docs/. */
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require('playwright');
const { createServer } = require('../../scripts/serve.js');

const SHOTS = process.env.SHOTS === '1';
const results = [];
async function step(name, fn) {
  try { await fn(); results.push([true, name]); console.log('  ok  ' + name); }
  catch (e) { results.push([false, name]); console.log('FAIL  ' + name + '\n      ' + (e.message || e).split('\n')[0]); }
}

(async () => {
  const server = createServer();
  await new Promise(r => server.listen(0, r));
  const base = 'http://localhost:' + server.address().port;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, locale: 'pt-BR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const shot = async n => { if (SHOTS) await page.screenshot({ path: path.join(__dirname, '../../docs', n + '.png') }); };
  const txt = sel => page.locator(sel).first().innerText();

  await step('página inicial abre e leva ao app', async () => {
    await page.goto(base + '/');
    assert.match(await page.title(), /Minhas Finanças/);
    await shot('landing');
    await page.click('a.btn.primary.big');
    await page.waitForURL(/app\/index\.html/);
  });

  await step('resumo vazio aparece', async () => {
    await page.waitForSelector('h1');
    assert.match(await txt('h1'), /Resumo/);
    assert.match(await txt('.empty'), /Nenhum lançamento/);
  });

  await step('navega para um mês e adiciona receita', async () => {
    await page.click('a.chip[data-r="mes/janeiro"]');
    await page.waitForSelector('h1:has-text("Janeiro")');
    await page.click('button[data-act="add"][data-sec="rec"]');
    const row = page.locator('.row-rec').first();
    await row.locator('[data-f="desc"]').fill('Salário');
    await row.locator('[data-f="v"]').fill('4.500,00');
    await row.locator('[data-f="v"]').blur();
    assert.match(await txt('#st-rec'), /4\.500,00/);
    assert.match(await txt('#st-saldo'), /4\.500,00/);
  });

  await step('gasto fixo, variável e marcar como paga', async () => {
    await page.click('button[data-act="add"][data-sec="fix"]');
    let row = page.locator('.row-fix').first();
    await row.locator('[data-f="desc"]').fill('Internet e TV');
    await row.locator('[data-f="v"]').fill('150');
    await row.locator('[data-f="cat"]').selectOption('Assinaturas');
    await row.locator('button[data-act="paga"]').click();
    assert.equal(await row.locator('button[data-act="paga"]').getAttribute('aria-pressed'), 'true');
    await page.click('button[data-act="add"][data-sec="vari"]');
    row = page.locator('.row-vari').first();
    await row.locator('[data-f="v"]').fill('80,50');
    await row.locator('[data-f="cat"]').selectOption('Delivery');
    assert.match(await txt('#st-desp'), /230,50/);
    assert.match(await txt('#st-saldo'), /4\.269,50/);
    assert.ok(await page.locator('#cat-chart .donut').count() > 0);
  });

  await step('dinheiro guardado e meta', async () => {
    await page.click('button[data-act="add"][data-sec="sav"]');
    const row = page.locator('.row-sav').first();
    await row.locator('[data-f="obj"]').fill('Viagem');
    await row.locator('[data-f="v"]').fill('500');
    assert.match(await txt('#st-sav'), /500,00/);
    await shot('mes');
    await page.click('a.chip[data-r="metas"]');
    await page.fill('#meta-name', 'Viagem');
    await page.fill('#meta-target', '2000');
    await page.click('#meta-form button[type="submit"]');
    assert.equal(await page.locator('.goal [role="progressbar"]').first().getAttribute('aria-valuenow'), '25');
    await shot('metas');
  });

  await step('categoria nova entra nos selects', async () => {
    await page.click('a.chip[data-r="categorias"]');
    await page.fill('#cat-name', 'Pets');
    await page.click('#cat-form button[type="submit"]');
    assert.ok(await page.locator('.list li', { hasText: 'Pets' }).count() === 1);
    await page.click('a.chip[data-r="mes/fevereiro"]');
    await page.click('button[data-act="add"][data-sec="vari"]');
    const opts = await page.locator('.row-vari select.f-cat option').allInnerTexts();
    assert.ok(opts.includes('Pets'));
  });

  await step('copiar gastos fixos do mês anterior', async () => {
    await page.click('button[data-act="copyfix"]');
    assert.equal(await page.locator('.row-fix [data-f="v"]').first().inputValue(), '150,00');
    await page.click('button[data-act="copyfix"]');
    assert.match(await txt('#toast'), /Nada novo/);
  });

  await step('excluir linha e desfazer', async () => {
    const before = await page.locator('.row-fix').count();
    await page.locator('.row-fix button[data-act="del"]').first().click();
    assert.equal(await page.locator('.row-fix').count(), before - 1);
    await page.click('#toast button[data-act="undo"]');
    assert.equal(await page.locator('.row-fix').count(), before);
  });

  await step('resumo anual soma tudo e tem total guardado', async () => {
    await page.click('a.chip[data-r="resumo"]');
    await page.waitForSelector('h1:has-text("Resumo")');
    const t = await page.locator('.stats').innerText();
    assert.match(t, /4\.500,00/);
    assert.match(t, /380,50/);   // 150 + 80,50 + 150 copiados em fevereiro
    assert.match(t, /500,00/);
    await shot('resumo');
  });

  await step('dados persistem ao recarregar', async () => {
    await page.waitForFunction(() => document.getElementById('status').dataset.state === 'saved');
    await page.reload();
    await page.click('a.chip[data-r="mes/janeiro"]');
    assert.match(await txt('#st-rec'), /4\.500,00/);
    assert.equal(await page.locator('.row-rec [data-f="desc"]').first().inputValue(), 'Salário');
  });

  await step('exporta CSV e backup, e importa o backup', async () => {
    await page.click('a.chip[data-r="dados"]');
    let [d] = await Promise.all([page.waitForEvent('download'), page.click('button[data-act="csv"]')]);
    assert.match(d.suggestedFilename(), /^financas-\d{4}\.csv$/);
    const csv = require('fs').readFileSync(await d.path(), 'utf8');
    assert.match(csv, /Salário/);
    [d] = await Promise.all([page.waitForEvent('download'), page.click('button[data-act="backup"]')]);
    const file = await d.path();
    // apaga tudo
    await page.click('button[data-act="wipe-ask"]');
    await page.click('button[data-act="wipe-do"]');
    await page.click('a.chip[data-r="resumo"]');
    assert.match(await txt('.empty'), /Nenhum lançamento/);
    // restaura
    await page.click('a.chip[data-r="dados"]');
    await page.setInputFiles('#bk-file', file);
    await page.waitForFunction(() => /importados?/.test(document.getElementById('toast').textContent));
    await page.click('a.chip[data-r="mes/janeiro"]');
    assert.match(await txt('#st-rec'), /4\.500,00/);
  });

  await step('backup inválido é recusado sem quebrar', async () => {
    require('fs').writeFileSync('/tmp/ruim.json', '{"oi": 1');
    await page.click('a.chip[data-r="dados"]');
    await page.setInputFiles('#bk-file', '/tmp/ruim.json');
    await page.waitForFunction(() => /não parece um backup/.test(document.getElementById('toast').textContent));
  });

  await step('troca de ano e tema escuro', async () => {
    await page.selectOption('#year', '2028');
    assert.match(await page.title(), /Dados/);
    await page.click('button[data-act="theme"][data-t="dark"]');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    await shot('dados-escuro');
    await page.click('button[data-act="theme"][data-t="light"]');
  });

  await step('entrada maliciosa é escapada (sem XSS)', async () => {
    await page.selectOption('#year', '2027');
    await page.click('a.chip[data-r="mes/marco"]');
    await page.click('button[data-act="add"][data-sec="rec"]');
    await page.locator('.row-rec [data-f="desc"]').first().fill('<img src=x onerror="window.__xss=1">');
    await page.reload();
    await page.waitForSelector('.row-rec');
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    assert.equal(await page.locator('.row-rec [data-f="desc"]').first().inputValue(), '<img src=x onerror="window.__xss=1">');
  });

  await step('dados corrompidos não derrubam o app', async () => {
    await page.evaluate(() => localStorage.setItem('minhas-financas:v2', '{quebrado'));
    await page.reload();
    await page.waitForSelector('h1');
    assert.ok(await page.locator('#banner:not([hidden])').count() === 1);
  });

  await step('celular: sem rolagem horizontal em todas as telas', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    for (const r of ['resumo', 'mes/janeiro', 'metas', 'categorias', 'dados']) {
      await page.goto(base + '/app/index.html#/' + r);
      await page.waitForSelector('h1');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 1, r + ' estoura ' + over + 'px');
    }
    await page.goto(base + '/app/index.html#/mes/janeiro');
    await shot('mobile-mes');
    await page.goto(base + '/');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 1, 'landing estoura');
  });

  await step('rota inexistente cai no 404 e hash inválido no resumo', async () => {
    const r = await page.goto(base + '/nao-existe');
    assert.equal(r.status(), 404);
    await page.goto(base + '/app/index.html#/xyz');
    assert.match(await txt('h1'), /Resumo/);
  });


  await step('app instalável: manifesto, ícones e funciona offline', async () => {
    const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 800 } });
    const pg = await ctx2.newPage();
    pg.on('pageerror', e => errors.push('[pwa] ' + e));
    await pg.goto(base + '/app/index.html');
    const man = await pg.evaluate(async () => { const h = document.querySelector('link[rel=manifest]').href; const r = await fetch(h); return { url: h, j: await r.json() }; });
    assert.equal(man.j.display, 'standalone');
    for (const i of man.j.icons) {
      const st = await pg.evaluate(async u => (await fetch(u)).status, new URL(i.src, man.url).href);
      assert.equal(st, 200, i.src);
    }
    await pg.evaluate(() => navigator.serviceWorker.ready);
    await pg.reload();                                   // já controlado pelo service worker
    await pg.waitForFunction(() => !!navigator.serviceWorker.controller);
    await ctx2.setOffline(true);
    await pg.reload();
    await pg.waitForSelector('h1');
    assert.match(await pg.locator('h1').innerText(), /Resumo/);
    await ctx2.close();
  });

  /* ---------- sincronização entre dois "aparelhos" (nuvem falsa em memória) ---------- */
  const cloudDb = { row: null, n: 0 };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const ANON = 'x.' + b64({ role: 'anon' }) + '.y', SERVICE = 'x.' + b64({ role: 'service_role' }) + '.y';
  async function newDevice() {
    const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'pt-BR' });
    await c.exposeFunction('__dbPull', () => cloudDb.row ? JSON.parse(JSON.stringify(cloudDb.row)) : null);
    await c.exposeFunction('__dbPush', (data, expected) => {
      if (expected === null ? cloudDb.row !== null : (!cloudDb.row || cloudDb.row.updated_at !== expected)) return { conflict: true };
      cloudDb.row = { data, updated_at: 'v' + (++cloudDb.n) };
      return { updated_at: cloudDb.row.updated_at };
    });
    await c.addInitScript(() => {
      window.FinTestAdapter = () => ({
        session: async () => JSON.parse(localStorage.getItem('__sess') || 'null'),
        signIn: async (e, p) => { if (p !== 'senha123') throw new Error('E-mail ou senha incorretos.'); localStorage.setItem('__sess', JSON.stringify({ email: e })); return { email: e }; },
        signUp: async (e) => ({ email: e, needsConfirm: true }),
        signOut: async () => { localStorage.removeItem('__sess'); return true; },
        pull: () => window.__dbPull(),
        push: (d, x) => window.__dbPush(d, x)
      });
    });
    const pg = await c.newPage();
    pg.on('pageerror', e => errors.push('[nuvem] ' + e));
    await pg.goto(base + '/app/index.html#/dados');
    return pg;
  }
  async function connect(pg) {
    await pg.fill('#sy-url', 'https://abcdefgh.supabase.co');
    await pg.fill('#sy-key', ANON);
    await pg.click('#sy-cfg button[type="submit"]');
    await pg.fill('#sy-email', 'karen@exemplo.com');
    await pg.fill('#sy-pw', 'senha123');
    await pg.click('#sy-form button[type="submit"]');
    await pg.waitForSelector('#sync-pill[data-state="ok"]');
  }
  async function addRec(pg, mes, desc, val) {
    await pg.click('a.chip[data-r="mes/' + mes + '"]');
    await pg.click('button[data-act="add"][data-sec="rec"]');
    const row = pg.locator('.row-rec').last();
    await row.locator('[data-f="desc"]').fill(desc);
    await row.locator('[data-f="v"]').fill(String(val));
    await row.locator('[data-f="v"]').blur();
  }
  let A, B;

  await step('nuvem: chave secreta e endereço inválido são recusados', async () => {
    A = await newDevice();
    await A.fill('#sy-url', 'https://exemplo.com'); await A.fill('#sy-key', ANON);
    await A.click('#sy-cfg button[type="submit"]');
    assert.match(await A.locator('.msg-bad').innerText(), /supabase/);
    await A.fill('#sy-url', 'https://abcdefgh.supabase.co'); await A.fill('#sy-key', SERVICE);
    await A.click('#sy-cfg button[type="submit"]');
    assert.match(await A.locator('.msg-bad').innerText(), /secreta|service_role/);
  });

  await step('nuvem: senha errada mostra aviso; senha certa entra e envia os dados', async () => {
    await addRec(A, 'janeiro', 'Salário', 1000);
    await A.click('a.chip[data-r="dados"]');
    await A.fill('#sy-url', 'https://abcdefgh.supabase.co'); await A.fill('#sy-key', ANON);
    await A.click('#sy-cfg button[type="submit"]');
    await A.fill('#sy-email', 'karen@exemplo.com'); await A.fill('#sy-pw', 'errada1');
    await A.click('#sy-form button[type="submit"]');
    await A.waitForSelector('.msg-bad:has-text("incorretos")');
    await A.fill('#sy-pw', 'senha123');
    await A.click('#sy-form button[type="submit"]');
    await A.waitForSelector('#sync-pill[data-state="ok"]');
    assert.ok(cloudDb.row, 'nada foi gravado na nuvem');
    assert.equal(cloudDb.row.data.years[Object.keys(cloudDb.row.data.years)[0]][0].rec[0].v, 1000);
  });

  await step('nuvem: segundo aparelho entra e recebe os dados', async () => {
    B = await newDevice();
    await connect(B);
    await B.click('a.chip[data-r="mes/janeiro"]');
    await B.waitForSelector('h1:has-text("Janeiro")');
    assert.match(await B.locator('#st-rec').innerText(), /1\.000,00/);
  });

  await step('nuvem: mudança no aparelho B chega ao A ao sincronizar', async () => {
    await addRec(B, 'janeiro', 'Freela', 50);
    await B.waitForFunction(() => document.getElementById('sync-pill').dataset.state === 'ok' && JSON.parse(localStorage.getItem('minhas-financas:sync')).dirty === false);
    await A.click('a.chip[data-r="dados"]');
    await A.click('button[data-act="sy-now"]');
    await A.click('a.chip[data-r="mes/janeiro"]');
    await A.waitForFunction(() => { const e = document.getElementById('st-rec'); return !!e && /1\.050,00/.test(e.textContent); });
  });

  await step('nuvem: mudanças nos dois lados geram escolha e "Juntar" preserva tudo', async () => {
    await addRec(A, 'fevereiro', 'Extra A', 10);
    await A.waitForFunction(() => JSON.parse(localStorage.getItem('minhas-financas:sync')).dirty === false);
    await addRec(B, 'marco', 'Extra B', 20);              // B ainda não viu o Extra A
    await B.click('a.chip[data-r="dados"]');
    await B.waitForSelector('.conflict', { timeout: 8000 });
    assert.equal(await B.locator('#sync-pill').getAttribute('data-state'), 'ask');
    await B.click('button[data-act="sy-merge"]');
    await B.waitForSelector('#sync-pill[data-state="ok"]');
    await B.click('a.chip[data-r="mes/fevereiro"]');
    await B.waitForFunction(() => { const e = document.getElementById('st-rec'); return !!e && /10,00/.test(e.textContent); });
    await B.click('a.chip[data-r="mes/marco"]');
    await B.waitForFunction(() => { const e = document.getElementById('st-rec'); return !!e && /20,00/.test(e.textContent); });
    const keep = await B.evaluate(() => localStorage.getItem('minhas-financas:v2:antes-da-nuvem'));
    assert.ok(keep && keep.includes('Extra B'), 'cópia de segurança local não foi guardada');
  });

  await step('nuvem: sair e desligar não apagam os dados do aparelho', async () => {
    await B.click('a.chip[data-r="dados"]');
    await B.click('button[data-act="sy-logout"]');
    await B.waitForSelector('#sy-form');
    await B.click('button[data-act="sy-forget"]');
    await B.waitForSelector('#sy-cfg');
    await B.click('a.chip[data-r="mes/janeiro"]');
    await B.waitForSelector('h1:has-text("Janeiro")');
    assert.match(await B.locator('#st-rec').innerText(), /1\.050,00/);
    await A.context().close(); await B.context().close();
  });

  await step('nenhum erro de JavaScript no console', async () => { assert.deepEqual(errors, []); });

  await browser.close(); server.close();
  const bad = results.filter(r => !r[0]).length;
  console.log('\n' + (results.length - bad) + '/' + results.length + ' passos ok');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
