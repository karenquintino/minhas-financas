/*!
 * Minhas Finanças — interface do aplicativo (rotas, telas e eventos).
 * Rotas por hash: #/resumo  #/mes/janeiro  #/metas  #/categorias  #/dados
 */
(function () {
  'use strict';
  var C = window.FinCore, Ch = window.FinCharts;
  var esc = C.esc;

  /* ---------- estado e armazenamento ---------- */
  var storage = null;
  try { storage = window.localStorage; } catch (e) { storage = null; }
  var store = window.FinStore.createStore(storage, C);
  var boot = store.load();
  var S = boot.state;
  var storageOK = boot.available;
  var year = S.settings.year || new Date().getFullYear();

  var $main = document.getElementById('main'), $nav = document.getElementById('nav'), $year = document.getElementById('year');
  var $theme = document.getElementById('theme'), $status = document.getElementById('status'), $toast = document.getElementById('toast');
  var $banner = document.getElementById('banner'), $bannerText = document.getElementById('banner-text');

  function yd(y) { var k = String(y === undefined ? year : y); return S.years[k] || (S.years[k] = {}); }
  function getM(i, y) { var d = yd(y); return d[i] || (d[i] = C.blankMonth()); }

  var STATUS = { saved: 'Salvo', saving: 'Salvando…', error: 'Não salvou' };
  var saveTimer = null, dirty = false;
  function setStatus(s) { $status.dataset.state = s; $status.textContent = STATUS[s]; }
  function touch() {
    dirty = true; setStatus('saving');
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 350);
  }
  function flush() {
    clearTimeout(saveTimer);
    if (!dirty) return;
    var ok = store.save(S);
    dirty = !ok; storageOK = ok;
    setStatus(ok ? 'saved' : 'error');
    showBanner(ok ? '' : 'Não foi possível salvar neste navegador (armazenamento bloqueado ou cheio). Em Dados, use “Salvar backup” para não perder o que você digitou.');
  }
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  function showBanner(msg, info) {
    $bannerText.textContent = msg;
    $banner.hidden = !msg;
    $banner.classList.toggle('info', !!info);
  }

  /* ---------- tema ---------- */
  var THEME_LABEL = { auto: 'Tema: automático', light: 'Tema: claro', dark: 'Tema: escuro' };
  function applyTheme() {
    var t = S.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    $theme.textContent = THEME_LABEL[t];
  }
  $theme.addEventListener('click', function () {
    var order = ['auto', 'light', 'dark'];
    S.settings.theme = order[(order.indexOf(S.settings.theme) + 1) % 3];
    applyTheme(); touch(); if (route.name === 'dados') render();
  });

  /* ---------- ano ---------- */
  function buildYears() {
    var min = 2024, max = Math.max(2035, year);
    Object.keys(S.years).forEach(function (k) { min = Math.min(min, +k); max = Math.max(max, +k); });
    var h = '';
    for (var y = min; y <= max; y++) h += '<option value="' + y + '"' + (y === year ? ' selected' : '') + '>' + y + '</option>';
    $year.innerHTML = h;
  }
  $year.addEventListener('change', function () {
    year = +$year.value; S.settings.year = year; touch(); render(true);
  });

  /* ---------- toast ---------- */
  var toastTimer = null, undo = null;
  function toast(msg, withUndo) {
    $toast.innerHTML = '<span>' + esc(msg) + '</span>' + (withUndo ? '<button type="button" data-act="undo">Desfazer</button>' : '');
    $toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $toast.hidden = true; undo = null; }, withUndo ? 7000 : 4000);
  }
  $toast.addEventListener('click', function (e) {
    if (!(e.target.dataset && e.target.dataset.act === 'undo') || !undo) return;
    var u = undo; undo = null;
    var arr = getM(u.i, u.year)[u.sec];
    arr.splice(Math.min(u.idx, arr.length), 0, u.row);
    touch(); $toast.hidden = true;
    if (route.name === 'mes' && route.i === u.i && year === u.year) render(true);
  });

  /* ---------- rotas ---------- */
  var route = { name: 'resumo' };
  function parseRoute() {
    var parts = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')).split('/');
    if (parts[0] === 'mes') {
      var i = C.SLUGS.indexOf(parts[1]);
      if (i > -1) return { name: 'mes', i: i };
    }
    if (['metas', 'categorias', 'dados'].indexOf(parts[0]) > -1) return { name: parts[0] };
    return { name: 'resumo' };
  }
  function link(hash, label, extra) { return '<a class="chip' + (extra || '') + '" href="#/' + hash + '" data-r="' + hash + '">' + label + '</a>'; }
  function buildNav() {
    var h = link('resumo', 'Resumo');
    for (var i = 0; i < 12; i++) h += link('mes/' + C.SLUGS[i], C.CURTO[i]);
    h += link('metas', 'Metas', ' sep') + link('categorias', 'Categorias') + link('dados', 'Dados');
    $nav.innerHTML = h;
  }
  function markNav() {
    var key = route.name === 'mes' ? 'mes/' + C.SLUGS[route.i] : route.name;
    var chips = $nav.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      var on = chips[i].dataset.r === key;
      if (on) { chips[i].setAttribute('aria-current', 'page'); $nav.scrollLeft = chips[i].offsetLeft - $nav.clientWidth / 2 + chips[i].clientWidth / 2; }
      else chips[i].removeAttribute('aria-current');
    }
  }

  /* ---------- peças de tela ---------- */
  function stat(label, id, cls) { return '<div class="stat ' + (cls || '') + '" id="' + id + '-box"><div class="l">' + label + '</div><div class="v" id="' + id + '"></div></div>'; }
  function setTxt(id, t) { var e = document.getElementById(id); if (e) e.textContent = t; }
  function catOptions(sel) {
    var list = S.settings.cats.slice();
    if (sel && list.indexOf(sel) < 0) list.push(sel);
    return list.map(function (c) { return '<option' + (c === sel ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
  }
  function donutFor(totals, emptyMsg) {
    var ordered = C.orderedCats(S.settings.cats, totals);
    var items = ordered.map(function (x, k) { return { cat: x.cat, v: x.v, color: Ch.color(k) }; })
      .filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; });
    return Ch.donut(items, emptyMsg);
  }

  var DEL = '<button type="button" class="del f-del" data-act="del" aria-label="Excluir linha">×</button>';
  function rowHTML(sec, r) {
    var id = esc(r.id), v = esc(C.inputNum(r.v)), open = '<div class="row row-' + sec + '" data-sec="' + sec + '" data-id="' + id + '">';
    if (sec === 'rec') {
      return open +
        '<input class="f-desc" data-f="desc" aria-label="Descrição" placeholder="Descrição (ex.: Salário)" maxlength="120" value="' + esc(r.desc) + '">' +
        '<input class="f-val val" data-f="v" inputmode="decimal" aria-label="Valor" placeholder="0,00" value="' + v + '">' +
        '<input class="f-date" type="date" data-f="d" aria-label="Data" value="' + esc(r.d) + '">' +
        '<input class="f-cat" data-f="cat" list="dl-rec" aria-label="Categoria" placeholder="Categoria (ex.: Trabalho)" maxlength="40" value="' + esc(r.cat) + '">' + DEL + '</div>';
    }
    if (sec === 'sav') {
      return open +
        '<input class="f-obj" data-f="obj" aria-label="Objetivo" placeholder="Objetivo (ex.: Viagem)" maxlength="120" value="' + esc(r.obj) + '">' +
        '<input class="f-val val" data-f="v" inputmode="decimal" aria-label="Valor guardado" placeholder="0,00" value="' + v + '">' +
        '<input class="f-obs" data-f="obs" aria-label="Observação" placeholder="Observação" maxlength="200" value="' + esc(r.obs) + '">' + DEL + '</div>';
    }
    return open +
      '<input class="f-desc" data-f="desc" aria-label="Descrição" placeholder="Descrição (ex.: ' + (sec === 'fix' ? 'Aluguel' : 'Mercado') + ')" maxlength="120" value="' + esc(r.desc) + '">' +
      '<input class="f-val val" data-f="v" inputmode="decimal" aria-label="Valor" placeholder="0,00" value="' + v + '">' +
      '<input class="f-date" type="date" data-f="d" aria-label="Data" value="' + esc(r.d) + '">' +
      '<select class="f-cat" data-f="cat" aria-label="Categoria">' + catOptions(r.cat) + '</select>' +
      '<button type="button" class="paga f-paga" data-act="paga" aria-pressed="' + (r.paga ? 'true' : 'false') + '">' + (r.paga ? 'Paga' : 'A pagar') + '</button>' + DEL + '</div>';
  }
  function section(sec, title, dot, rows, emptyMsg, extraBtn, cls) {
    return '<section class="sec ' + (cls || '') + '" aria-labelledby="h-' + sec + '"><div class="sec-h"><h2 id="h-' + sec + '"><i class="dot ' + dot + '"></i>' + title + '</h2>' +
      '<span class="sub" id="sub-' + sec + '"></span>' + (extraBtn || '') +
      '<button type="button" class="add" data-act="add" data-sec="' + sec + '">+ Adicionar</button></div>' +
      '<div class="rows" id="rows-' + sec + '">' + (rows.length ? rows.map(function (r) { return rowHTML(sec, r); }).join('') : '<p class="empty">' + emptyMsg + '</p>') + '</div></section>';
  }

  /* ---------- tela: mês ---------- */
  function monthPage(i) {
    var m = getM(i);
    var pager = '<div class="pager">' +
      (i > 0 ? '<a class="btn sm" href="#/mes/' + C.SLUGS[i - 1] + '">‹ ' + C.CURTO[i - 1] + '</a>' : '') +
      (i < 11 ? '<a class="btn sm" href="#/mes/' + C.SLUGS[i + 1] + '">' + C.CURTO[i + 1] + ' ›</a>' : '') + '</div>';
    var copyBtn = '<button type="button" class="add alt" data-act="copyfix">Copiar do mês anterior</button>';
    return '<div class="phead"><h1>' + C.MESES[i] + ' <span>' + year + '</span></h1>' + pager + '</div>' +
      '<div class="stats">' + stat('Receitas', 'st-rec') + stat('Despesas', 'st-desp') + stat('Saldo', 'st-saldo') + stat('Guardado', 'st-sav') + '</div>' +
      '<datalist id="dl-rec">' + C.REC_SUGGESTIONS.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>' +
      section('rec', 'Receitas', 'd-rec', m.rec, 'Nenhuma receita ainda. Toque em Adicionar para registrar o que entrou.') +
      section('fix', 'Gastos fixos', 'd-fix', m.fix, 'Nenhum gasto fixo. Toque em Adicionar (aluguel, internet, mensalidades).', copyBtn) +
      section('vari', 'Gastos variáveis', 'd-var', m.vari, 'Nenhum gasto variável ainda. Delivery, compras online e outros entram aqui.') +
      '<section class="sec" aria-labelledby="h-cat"><div class="sec-h"><h2 id="h-cat"><i class="dot d-cat"></i>Gastos por categoria</h2></div><div id="cat-chart"></div></section>' +
      section('sav', 'Guardando dinheiro', 'd-sav', m.sav, 'Nenhum objetivo ainda. Toque em Adicionar (viagem, reserva de emergência).', '', 'save');
  }
  function updateComputed() {
    if (route.name !== 'mes') return;
    var t = C.monthTotals(getM(route.i));
    setTxt('st-rec', C.fmtBRL(t.rec)); setTxt('st-desp', C.fmtBRL(t.desp)); setTxt('st-saldo', C.fmtBRL(t.saldo)); setTxt('st-sav', C.fmtBRL(t.sav));
    var box = document.getElementById('st-saldo-box');
    if (box) { box.classList.toggle('neg', t.saldo < 0); box.classList.toggle('pos', t.saldo > 0); }
    setTxt('sub-rec', C.fmtBRL(t.rec)); setTxt('sub-fix', C.fmtBRL(t.fix)); setTxt('sub-vari', C.fmtBRL(t.vari)); setTxt('sub-sav', C.fmtBRL(t.sav));
    var ch = document.getElementById('cat-chart');
    if (ch) ch.innerHTML = donutFor(t.cats);
  }

  /* ---------- tela: resumo anual ---------- */
  function summaryPage() {
    var y = C.yearTotals(yd()), rows = '';
    for (var i = 0; i < 12; i++) {
      var t = y.months[i];
      rows += '<tr><td><a href="#/mes/' + C.SLUGS[i] + '">' + C.MESES[i] + '</a></td><td>' + esc(C.fmtPlain(t.rec)) + '</td><td>' + esc(C.fmtPlain(t.desp)) + '</td><td class="' + (t.saldo < 0 ? 'neg-t' : '') + '">' + esc(C.fmtPlain(t.saldo)) + '</td><td>' + esc(C.fmtPlain(t.sav)) + '</td></tr>';
    }
    var any = y.rec || y.desp || y.sav;
    var hint = any ? '' : '<p class="empty" style="margin-bottom:18px">Nenhum lançamento em ' + year + ' ainda. Abra um mês e toque em <b>+ Adicionar</b> para começar.</p>';
    return '<div class="phead"><h1>Resumo de <span>' + year + '</span></h1></div>' + hint +
      '<div class="stats">' +
      '<div class="stat"><div class="l">Receitas</div><div class="v">' + esc(C.fmtBRL(y.rec)) + '</div></div>' +
      '<div class="stat"><div class="l">Despesas</div><div class="v">' + esc(C.fmtBRL(y.desp)) + '</div></div>' +
      '<div class="stat wide ' + (y.saldo < 0 ? 'neg' : '') + '"><div class="l">Saldo do ano</div><div class="v">' + esc(C.fmtBRL(y.saldo)) + '</div></div>' +
      '<div class="stat big"><div class="l">Total guardado no ano</div><div class="v">' + esc(C.fmtBRL(y.sav)) + '</div></div></div>' +
      '<div class="two"><section class="sec"><div class="sec-h"><h2><i class="dot d-rec"></i>Receitas x despesas por mês</h2></div>' +
      Ch.bars(y.months.map(function (t) { return t.rec; }), y.months.map(function (t) { return t.desp; })) + '</section>' +
      '<section class="sec"><div class="sec-h"><h2><i class="dot d-cat"></i>Gastos por categoria no ano</h2></div>' + donutFor(y.cats) + '</section></div>' +
      '<section class="sec"><div class="sec-h"><h2><i class="dot d-var"></i>Mês a mês</h2></div><div class="tbl-wrap"><table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th><th>Saldo</th><th>Guardado</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td>Total</td><td>' + esc(C.fmtPlain(y.rec)) + '</td><td>' + esc(C.fmtPlain(y.desp)) + '</td><td>' + esc(C.fmtPlain(y.saldo)) + '</td><td>' + esc(C.fmtPlain(y.sav)) + '</td></tr></tfoot></table></div>' +
      '<p class="note">Valores em reais (R$). Toque em um mês para preencher.</p></section>';
  }

  /* ---------- tela: metas ---------- */
  function goalCard(g) {
    var prog = g.pct === null
      ? '<p class="hint">Defina o valor da meta para acompanhar o progresso.</p>'
      : '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + g.pct + '" aria-label="Progresso da meta ' + esc(g.name) + '"><i style="width:' + g.pct + '%"></i></div>';
    return '<article class="goal" data-key="' + esc(g.key) + '"><div class="goal-top"><h2>' + esc(g.name) + '</h2>' + (g.pct === null ? '' : '<span class="pct">' + g.pct + '%</span>') + '</div>' + prog +
      '<dl class="nums"><div><dt>Em ' + year + '</dt><dd>' + esc(C.fmtBRL(g.savedYear)) + '</dd></div><div><dt>Acumulado</dt><dd>' + esc(C.fmtBRL(g.savedTotal)) + '</dd></div>' +
      '<div><dt><label for="t-' + esc(g.key) + '">Meta (R$)</label></dt><dd><input id="t-' + esc(g.key) + '" data-act="target" data-name="' + esc(g.name) + '" inputmode="decimal" placeholder="0,00" value="' + esc(C.inputNum(g.target)) + '"></dd></div></dl>' +
      (g.configured ? '<div><button type="button" class="btn sm danger" data-act="meta-del" data-key="' + esc(g.key) + '">Remover meta</button></div>' : '') + '</article>';
  }
  function goalsPage() {
    var goals = C.goalsSummary(S, year);
    var total = goals.reduce(function (a, g) { return a + g.savedYear; }, 0);
    return '<div class="phead"><h1>Metas e <span>dinheiro guardado</span></h1></div>' +
      '<p class="lead">Cada objetivo é somado a partir de “Guardando dinheiro” nos meses, pelo nome. O progresso usa o total acumulado de todos os anos.</p>' +
      '<div class="stats"><div class="stat big"><div class="l">Guardado em ' + year + '</div><div class="v">' + esc(C.fmtBRL(C.round2(total))) + '</div></div></div>' +
      '<form class="form" id="meta-form" autocomplete="off"><label>Nome da meta<input id="meta-name" maxlength="60" placeholder="Ex.: Viagem" required></label>' +
      '<label>Valor da meta (R$)<input id="meta-target" inputmode="decimal" placeholder="Ex.: 5000"></label><button class="btn primary" type="submit">Adicionar meta</button></form>' +
      (goals.length ? '<div class="goals">' + goals.map(goalCard).join('') + '</div>' : '<p class="empty">Nenhuma meta ainda. Cadastre uma acima ou registre valores em “Guardando dinheiro” nos meses.</p>');
  }

  /* ---------- tela: categorias ---------- */
  function categoriesPage() {
    var y = C.yearTotals(yd()), ordered = C.orderedCats(S.settings.cats, y.cats);
    var li = ordered.map(function (x, k) {
      var removable = S.settings.cats.indexOf(x.cat) > -1 && x.cat.toLowerCase() !== 'outros';
      return '<li><i style="background:' + Ch.color(k) + '"></i><span>' + esc(x.cat) + (S.settings.cats.indexOf(x.cat) < 0 ? ' <small class="hint">(removida)</small>' : '') + '</span><b>' + esc(C.fmtBRL(x.v)) + '</b>' +
        (removable ? '<button type="button" class="x" data-act="cat-del" data-cat="' + esc(x.cat) + '" aria-label="Remover categoria ' + esc(x.cat) + '">×</button>' : '<span></span>') + '</li>';
    }).join('');
    return '<div class="phead"><h1><span>Categorias</span> de gastos</h1></div>' +
      '<p class="lead">As categorias aparecem nos gastos fixos e variáveis e nos gráficos. Os valores abaixo são os gastos de ' + year + '. “Outros” não pode ser removida.</p>' +
      '<form class="form" id="cat-form" autocomplete="off"><label>Nova categoria<input id="cat-name" maxlength="40" placeholder="Ex.: Pets" required></label><button class="btn primary" type="submit">Adicionar categoria</button></form>' +
      '<ul class="list">' + li + '</ul>' +
      '<p class="note">Remover uma categoria não apaga lançamentos: os que já a usam continuam com o nome antigo nos totais.</p>';
  }

  /* ---------- tela: dados ---------- */
  var wipeAsk = false;
  function dataPage() {
    var kb = Math.max(1, Math.round(store.size() / 1024));
    var yearsN = Object.keys(S.years).length;
    var themes = [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(function (t) {
      return '<button type="button" data-act="theme" data-t="' + t[0] + '" aria-pressed="' + (S.settings.theme === t[0]) + '">' + t[1] + '</button>';
    }).join('');
    var wipe = wipeAsk
      ? '<p><b>Tem certeza?</b> Isso apaga todos os anos, categorias e metas deste navegador e não pode ser desfeito.</p><div class="acts"><button type="button" class="btn danger solid" data-act="wipe-do">Sim, apagar tudo</button><button type="button" class="btn" data-act="wipe-cancel">Cancelar</button></div>'
      : '<p>Apaga todos os dados guardados neste navegador. Faça um backup antes.</p><div class="acts"><button type="button" class="btn danger" data-act="wipe-ask">Apagar todos os dados</button></div>';
    return '<div class="phead"><h1><span>Dados</span> e ajustes</h1></div>' +
      '<p class="lead">Tudo fica salvo neste navegador, neste aparelho. Nada é enviado para a internet. Guarde backups para não perder seus dados.</p>' +
      '<div class="cards">' +
      '<section class="card"><h2>Backup</h2><p>Salva todos os anos, categorias e metas em um arquivo. Ao abrir um backup, os meses dele substituem os meses iguais que já existem.</p><div class="acts"><button type="button" class="btn primary" data-act="backup">Salvar backup</button><button type="button" class="btn" data-act="restore">Abrir backup</button></div><input type="file" id="bk-file" accept=".json,application/json" hidden></section>' +
      '<section class="card"><h2>Planilha (CSV)</h2><p>Exporta os lançamentos de ' + year + ' para abrir no Excel, LibreOffice ou Google Planilhas.</p><div class="acts"><button type="button" class="btn" data-act="csv">Baixar CSV de ' + year + '</button><button type="button" class="btn" data-act="print">Imprimir / PDF</button></div></section>' +
      '<section class="card"><h2>Aparência</h2><p>Escolha claro, escuro ou deixe seguir o sistema.</p><div class="seg" role="group" aria-label="Tema">' + themes + '</div></section>' +
      '<section class="card"><h2>Neste navegador</h2><p>' + yearsN + (yearsN === 1 ? ' ano com dados' : ' anos com dados') + ' · cerca de ' + kb + ' KB usados.' + (storageOK ? '' : ' O armazenamento está indisponível.') + '</p></section>' +
      '<section class="card warn"><h2>Apagar tudo</h2>' + wipe + '</section></div>';
  }

  /* ---------- exibir ---------- */
  var TITLES = { resumo: 'Resumo', metas: 'Metas', categorias: 'Categorias', dados: 'Dados' };
  function render(keepScroll) {
    buildYears();
    var html;
    if (route.name === 'mes') html = monthPage(route.i);
    else if (route.name === 'metas') html = goalsPage();
    else if (route.name === 'categorias') html = categoriesPage();
    else if (route.name === 'dados') html = dataPage();
    else html = summaryPage();
    var y = window.pageYOffset;
    $main.innerHTML = (route.name === 'resumo' || route.name === 'mes') ? html : '<div class="narrow">' + html + '</div>';
    markNav(); updateComputed();
    document.title = (route.name === 'mes' ? C.MESES[route.i] + ' ' + year : TITLES[route.name] + (route.name === 'resumo' ? ' ' + year : '')) + ' · Minhas Finanças';
    if (keepScroll === true) window.scrollTo(0, y);
  }
  function go() {
    route = parseRoute(); wipeAsk = false; render();
    window.scrollTo(0, 0);
    try { $main.focus({ preventScroll: true }); } catch (e) { /* navegador antigo */ }
  }
  window.addEventListener('hashchange', go);

  /* ---------- edição de linhas ---------- */
  function findRow(el) {
    var rowEl = el.closest ? el.closest('.row') : null;
    if (!rowEl || route.name !== 'mes') return null;
    var arr = getM(route.i)[rowEl.dataset.sec];
    if (!arr) return null;
    for (var k = 0; k < arr.length; k++) if (arr[k].id === rowEl.dataset.id) return { row: arr[k], arr: arr, idx: k, sec: rowEl.dataset.sec };
    return null;
  }
  function onEdit(e) {
    var t = e.target, f = t.dataset && t.dataset.f;
    if (!f) return;
    var hit = findRow(t);
    if (!hit) return;
    if (f === 'v') hit.row.v = C.parseMoney(t.value);
    else if (f === 'd') hit.row.d = /^\d{4}-\d{2}-\d{2}$/.test(t.value) ? t.value : '';
    else hit.row[f] = t.value;
    touch(); updateComputed();
  }
  $main.addEventListener('input', onEdit);
  $main.addEventListener('change', function (e) {
    onEdit(e);
    var t = e.target;
    if (t.dataset && t.dataset.act === 'target') setTarget(t);
  });
  $main.addEventListener('focusout', function (e) {
    var t = e.target;
    if (t.dataset && t.dataset.f === 'v') { var hit = findRow(t); if (hit) t.value = C.inputNum(hit.row.v); }
    if (t.dataset && t.dataset.act === 'target') t.value = C.inputNum(C.parseMoney(t.value));
  });

  /* ---------- metas e categorias ---------- */
  function upsertMeta(name, target) {
    name = String(name).trim();
    var k = name.toLowerCase(), list = S.settings.metas;
    for (var j = 0; j < list.length; j++) if (list[j].name.toLowerCase() === k) { list[j].target = target; return; }
    list.push({ id: C.uid(), name: name, target: target });
  }
  function setTarget(input) {
    var v = C.parseMoney(input.value), name = input.dataset.name;
    if (v !== null && v <= 0) v = null;
    var exists = S.settings.metas.some(function (m) { return m.name.toLowerCase() === name.toLowerCase(); });
    if (!exists && v === null) return;
    upsertMeta(name, v); touch(); render(true);
  }
  $main.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.id === 'meta-form') {
      var name = document.getElementById('meta-name').value.trim();
      if (!name) return;
      var v = C.parseMoney(document.getElementById('meta-target').value);
      upsertMeta(name, v !== null && v > 0 ? v : null); touch(); render(true); toast('Meta salva.');
    } else if (e.target.id === 'cat-form') {
      var c = document.getElementById('cat-name').value.trim().slice(0, 40);
      if (!c) return;
      var has = S.settings.cats.some(function (x) { return x.toLowerCase() === c.toLowerCase(); });
      if (has) { toast('Essa categoria já existe.'); return; }
      S.settings.cats.splice(Math.max(0, S.settings.cats.length - 1), 0, c);  // antes de "Outros"
      touch(); render(true); toast('Categoria adicionada.');
    }
  });

  /* ---------- arquivos ---------- */
  function download(name, text, type) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function importFile(file) {
    var fr = new FileReader();
    fr.onload = function () {
      try {
        var inc = C.parseBackup(String(fr.result));
        var r = C.mergeState(S, inc);
        r.state.settings.theme = S.settings.theme; r.state.settings.year = S.settings.year;
        S = r.state; touch(); flush(); render(true);
        toast('Backup carregado: ' + r.months + (r.months === 1 ? ' mês importado.' : ' meses importados.'));
      } catch (err) { toast('Esse arquivo não parece um backup deste aplicativo.'); }
    };
    fr.onerror = function () { toast('Não foi possível ler o arquivo.'); };
    fr.readAsText(file);
  }

  /* ---------- cliques ---------- */
  $main.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!btn || btn.tagName === 'INPUT') return;
    var act = btn.dataset.act;
    if (act === 'add') {
      var sec = btn.dataset.sec, r = C.blankRow(sec);
      getM(route.i)[sec].push(r); touch(); render(true);
      var first = $main.querySelector('[data-id="' + r.id + '"] input');
      if (first) first.focus();
    } else if (act === 'del') {
      var hit = findRow(btn);
      if (!hit) return;
      hit.arr.splice(hit.idx, 1);
      undo = { year: year, i: route.i, sec: hit.sec, idx: hit.idx, row: hit.row };
      touch(); render(true); toast('Linha removida.', true);
    } else if (act === 'paga') {
      var h2 = findRow(btn);
      if (!h2) return;
      h2.row.paga = !h2.row.paga;
      btn.setAttribute('aria-pressed', h2.row.paga ? 'true' : 'false');
      btn.textContent = h2.row.paga ? 'Paga' : 'A pagar';
      touch();
    } else if (act === 'copyfix') {
      var prevM, prevLabel;
      if (route.i > 0) { prevM = yd()[route.i - 1]; prevLabel = C.MESES[route.i - 1]; }
      else { prevM = (S.years[String(year - 1)] || {})[11]; prevLabel = 'Dezembro de ' + (year - 1); }
      if (!prevM) { toast('O mês anterior ainda não tem lançamentos.'); return; }
      var filled = C.fillFixedValues(prevM, getM(route.i));
      var add = C.fixedToCopy(prevM, getM(route.i));
      if (!add.length && filled) { touch(); render(true); toast(filled + (filled === 1 ? ' valor preenchido' : ' valores preenchidos') + ' com os de ' + prevLabel + '.'); return; }
      if (!add.length) { toast('Nada novo para copiar de ' + prevLabel + '.'); return; }
      add.forEach(function (x) { getM(route.i).fix.push(x); });
      touch(); render(true); toast((add.length + filled) + (add.length + filled === 1 ? ' gasto fixo copiado' : ' gastos fixos copiados') + ' de ' + prevLabel + '.');
    } else if (act === 'meta-del') {
      S.settings.metas = S.settings.metas.filter(function (m) { return m.name.toLowerCase() !== btn.dataset.key; });
      touch(); render(true); toast('Meta removida. Os valores guardados continuam nos meses.');
    } else if (act === 'cat-del') {
      var cat = btn.dataset.cat;
      S.settings.cats = S.settings.cats.filter(function (x) { return x !== cat; });
      touch(); render(true); toast('Categoria removida.');
    } else if (act === 'theme') {
      S.settings.theme = btn.dataset.t; applyTheme(); touch(); render(true);
    } else if (act === 'backup') {
      flush();
      download('backup-minhas-financas.json', JSON.stringify(C.makeBackup(S), null, 1), 'application/json');
      toast('Backup salvo na sua pasta de Downloads.');
    } else if (act === 'restore') {
      document.getElementById('bk-file').click();
    } else if (act === 'csv') {
      download('financas-' + year + '.csv', '﻿' + C.toCSV(S, year), 'text/csv;charset=utf-8');
      toast('Planilha de ' + year + ' baixada.');
    } else if (act === 'print') {
      window.print();
    } else if (act === 'wipe-ask') { wipeAsk = true; render(true); }
    else if (act === 'wipe-cancel') { wipeAsk = false; render(true); }
    else if (act === 'wipe-do') {
      store.clear(); S = C.emptyState(); year = new Date().getFullYear(); wipeAsk = false;
      dirty = false; applyTheme(); setStatus('saved'); render(true); toast('Todos os dados foram apagados.');
    }
  });
  $main.addEventListener('change', function (e) {
    if (e.target.id === 'bk-file') {
      var f = e.target.files && e.target.files[0];
      if (f) importFile(f);
      e.target.value = '';
    }
  });

  /* ---------- início ---------- */
  applyTheme();
  buildNav();
  if (!boot.available) showBanner('Seu navegador está bloqueando o armazenamento: dá para usar o app, mas nada fica salvo ao fechar. Em Dados, use “Salvar backup”.');
  else if (boot.corrupted) showBanner('Os dados salvos estavam danificados e foram guardados à parte. O app abriu vazio. Se você tiver um backup, abra-o em Dados.', true);
  else if (boot.migrated) showBanner('Seus dados do aplicativo anterior foram trazidos para o ano 2027.', true);
  if (boot.migrated) { year = 2027; touch(); }
  setStatus(boot.available ? 'saved' : 'error');
  go();
})();
