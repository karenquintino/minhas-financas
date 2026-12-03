/*!
 * Minhas Finanças — núcleo de regras (sem acesso ao DOM).
 * Funciona no navegador (window.FinCore) e no Node (require), para ser testado.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.FinCore = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  var CURTO = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var SLUGS = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var DEFAULT_CATS = ['Moradia', 'Alimentação', 'Delivery', 'Compras online', 'Transporte',
    'Saúde', 'Beleza', 'Lazer', 'Educação', 'Assinaturas', 'Outros'];
  var REC_SUGGESTIONS = ['Salário', 'Freelance', 'Vendas', 'Rendimentos', 'Outros'];
  var SCHEMA_VERSION = 2;
  var MAX_ROWS = 500;
  var MAX_CATS = 60;

  /* ---------- utilitários ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3); }
  function round2(n) { return Math.round(n * 100) / 100; }
  function clean(s, max) { return String(s == null ? '' : s).slice(0, max || 120); }
  function safeId(s) { return clean(s, 40).replace(/[^\w-]/g, ''); }
  function normDate(d) { d = String(d || ''); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }

  /** "1.234,50" | "1234,5" | "1234.50" | "R$ 80" -> número (2 casas) ou null. */
  function parseMoney(s) {
    if (typeof s === 'number') return isFinite(s) ? round2(s) : null;
    s = String(s == null ? '' : s).trim().replace(/[^\d,.\-]/g, '');
    if (!s || s === '-') return null;
    if (s.indexOf(',') > -1) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    var n = parseFloat(s);
    return isFinite(n) ? round2(n) : null;
  }
  var brl = null;
  function fmtBRL(n) {
    if (!brl) brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
    return brl.format(n || 0);
  }
  var plainF = null;
  function fmtPlain(n) {
    if (!plainF) plainF = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return plainF.format(n || 0);
  }
  /** Valor para dentro de um campo de texto: 1234.5 -> "1234,50". */
  function inputNum(n) { return (n === null || n === undefined) ? '' : n.toFixed(2).replace('.', ','); }

  /* ---------- modelo ---------- */
  function blankRow(sec) {
    if (sec === 'rec') return { id: uid(), d: '', desc: '', cat: '', v: null };
    if (sec === 'sav') return { id: uid(), obj: '', obs: '', v: null };
    return { id: uid(), d: '', desc: '', cat: 'Outros', v: null, paga: false };
  }
  function blankMonth() {
    var f = blankRow('fix'); f.desc = 'Internet e TV'; f.cat = 'Assinaturas';
    var a = blankRow('sav'); a.obj = 'Viagem';
    var b = blankRow('sav'); b.obj = 'Reserva de emergência';
    return { rec: [], fix: [f], vari: [], sav: [a, b] };
  }
  function normRow(sec, r) {
    r = r && typeof r === 'object' ? r : {};
    var o = { id: safeId(r.id) || uid(), v: (typeof r.v === 'number' && isFinite(r.v)) ? round2(r.v) : null };
    if (sec === 'rec') { o.d = normDate(r.d); o.desc = clean(r.desc); o.cat = clean(r.cat, 40); }
    else if (sec === 'sav') { o.obj = clean(r.obj); o.obs = clean(r.obs, 200); }
    else { o.d = normDate(r.d); o.desc = clean(r.desc); o.cat = clean(r.cat, 40) || 'Outros'; o.paga = !!r.paga; }
    return o;
  }
  function normMonth(m) {
    m = m && typeof m === 'object' ? m : {};
    var out = {};
    ['rec', 'fix', 'vari', 'sav'].forEach(function (sec) {
      out[sec] = (Array.isArray(m[sec]) ? m[sec] : []).slice(0, MAX_ROWS).map(function (r) { return normRow(sec, r); });
    });
    return out;
  }
  function normYear(y) {
    var out = {};
    if (!y || typeof y !== 'object') return out;
    for (var i = 0; i < 12; i++) if (y[i] || y[String(i)]) out[i] = normMonth(y[i] || y[String(i)]);
    return out;
  }
  function normSettings(s) {
    s = s && typeof s === 'object' ? s : {};
    var seen = {}, cats = [];
    (Array.isArray(s.cats) ? s.cats : []).forEach(function (c) {
      c = clean(c, 40).trim();
      var k = c.toLowerCase();
      if (c && !seen[k] && cats.length < MAX_CATS) { seen[k] = 1; cats.push(c); }
    });
    if (!cats.length) cats = DEFAULT_CATS.slice();
    if (!seen['outros'] && cats.map(function (c) { return c.toLowerCase(); }).indexOf('outros') < 0) cats.push('Outros');
    var seenM = {}, metas = [];
    (Array.isArray(s.metas) ? s.metas : []).forEach(function (m) {
      if (!m || typeof m !== 'object') return;
      var name = clean(m.name, 60).trim(), k = name.toLowerCase();
      if (!name || seenM[k]) return;
      seenM[k] = 1;
      var t = (typeof m.target === 'number' && isFinite(m.target) && m.target > 0) ? round2(m.target) : null;
      metas.push({ id: safeId(m.id) || uid(), name: name, target: t });
    });
    var y = parseInt(s.year, 10);
    return {
      cats: cats,
      metas: metas,
      theme: (s.theme === 'light' || s.theme === 'dark') ? s.theme : 'auto',
      year: (y >= 2000 && y <= 2100) ? y : null
    };
  }
  function normState(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var st = { version: SCHEMA_VERSION, settings: normSettings(raw.settings), years: {} };
    var ys = raw.years && typeof raw.years === 'object' ? raw.years : {};
    Object.keys(ys).forEach(function (k) { if (/^\d{4}$/.test(k)) st.years[k] = normYear(ys[k]); });
    return st;
  }
  function emptyState() { return normState(null); }

  /* ---------- migração e backup ---------- */
  /** Formato da primeira versão (um único ano): { "0": {rec,fix,vari,sav}, ... }. */
  function looksLegacy(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o) || o.version) return false;
    var keys = Object.keys(o);
    return keys.length > 0 && keys.every(function (k) { return /^\d{1,2}$/.test(k); });
  }
  function fromLegacy(o, year) {
    var st = emptyState();
    st.years[String(year)] = normYear(o);
    return st;
  }
  function makeBackup(state) {
    return {
      app: 'minhas-financas', version: SCHEMA_VERSION, salvoEm: new Date().toISOString(),
      settings: state.settings, years: state.years
    };
  }
  /** Lê o texto de um backup (formato atual ou o do app antigo de arquivo único). */
  function parseBackup(text) {
    var o;
    try { o = JSON.parse(text); } catch (e) { throw new Error('formato'); }
    if (!o || typeof o !== 'object') throw new Error('formato');
    if (o.years && typeof o.years === 'object') return normState(o);
    if (o.meses && typeof o.meses === 'object') {
      var ano = parseInt(o.ano, 10);
      return fromLegacy(o.meses, (ano >= 2000 && ano <= 2100) ? ano : 2027);
    }
    throw new Error('formato');
  }
  /** Junta um backup ao que já existe: meses do backup substituem os de mesmo ano/mês. */
  function mergeState(cur, inc) {
    var out = JSON.parse(JSON.stringify(normState(cur)));
    var months = 0;
    Object.keys(inc.years).forEach(function (y) {
      out.years[y] = out.years[y] || {};
      Object.keys(inc.years[y]).forEach(function (m) { out.years[y][m] = inc.years[y][m]; months++; });
    });
    var have = out.settings.cats.map(function (c) { return c.toLowerCase(); });
    inc.settings.cats.forEach(function (c) { if (have.indexOf(c.toLowerCase()) < 0) { out.settings.cats.push(c); have.push(c.toLowerCase()); } });
    inc.settings.metas.forEach(function (m) {
      var hit = null;
      out.settings.metas.forEach(function (x) { if (x.name.toLowerCase() === m.name.toLowerCase()) hit = x; });
      if (hit) { if (m.target) hit.target = m.target; } else out.settings.metas.push(m);
    });
    return { state: out, months: months };
  }

  /* ---------- totais ---------- */
  function sum(rows) { var t = 0; (rows || []).forEach(function (r) { t += r.v || 0; }); return round2(t); }
  function catTotals(m) {
    var t = {};
    if (!m) return t;
    m.fix.concat(m.vari).forEach(function (r) { var c = r.cat || 'Outros'; t[c] = round2((t[c] || 0) + (r.v || 0)); });
    return t;
  }
  function monthTotals(m) {
    if (!m) return { rec: 0, fix: 0, vari: 0, desp: 0, saldo: 0, sav: 0, cats: {} };
    var rec = sum(m.rec), fix = sum(m.fix), vari = sum(m.vari), desp = round2(fix + vari);
    return { rec: rec, fix: fix, vari: vari, desp: desp, saldo: round2(rec - desp), sav: sum(m.sav), cats: catTotals(m) };
  }
  function yearTotals(yearData) {
    var y = { rec: 0, desp: 0, saldo: 0, sav: 0, months: [], cats: {} };
    for (var i = 0; i < 12; i++) {
      var t = monthTotals(yearData && yearData[i]);
      y.months.push(t);
      y.rec += t.rec; y.desp += t.desp; y.sav += t.sav;
      Object.keys(t.cats).forEach(function (c) { y.cats[c] = round2((y.cats[c] || 0) + t.cats[c]); });
    }
    y.rec = round2(y.rec); y.desp = round2(y.desp); y.sav = round2(y.sav);
    y.saldo = round2(y.rec - y.desp);
    return y;
  }
  /** Categorias da lista do usuário + categorias antigas que ainda têm gasto. */
  function orderedCats(settingsCats, totalsMap) {
    var list = settingsCats.slice();
    Object.keys(totalsMap).forEach(function (k) { if (list.indexOf(k) < 0 && totalsMap[k]) list.push(k); });
    return list.map(function (c) { return { cat: c, v: totalsMap[c] || 0 }; });
  }
  function monthHasData(m) {
    if (!m) return false;
    return m.rec.length > 0 || m.vari.length > 0 || m.fix.length > 1 || sum(m.fix) !== 0 || sum(m.sav) !== 0;
  }

  /** Metas = nomes em "Guardando dinheiro" + metas cadastradas; soma de todos os anos. */
  function goalsSummary(state, year) {
    var map = {}, order = [];
    function slot(name) {
      var n = String(name || '').trim(), k = n.toLowerCase();
      if (!k) return null;
      if (!map[k]) { map[k] = { key: k, name: n, target: null, savedYear: 0, savedTotal: 0, configured: false, id: null }; order.push(k); }
      return map[k];
    }
    state.settings.metas.forEach(function (m) {
      var g = slot(m.name); g.name = m.name; g.target = m.target; g.configured = true; g.id = m.id;
    });
    Object.keys(state.years).forEach(function (y) {
      var yd = state.years[y];
      Object.keys(yd).forEach(function (mi) {
        yd[mi].sav.forEach(function (r) {
          var g = slot(r.obj);
          if (!g) return;
          g.savedTotal += r.v || 0;
          if (String(y) === String(year)) g.savedYear += r.v || 0;
        });
      });
    });
    return order.map(function (k) {
      var g = map[k];
      g.savedYear = round2(g.savedYear); g.savedTotal = round2(g.savedTotal);
      g.pct = g.target > 0 ? Math.max(0, Math.min(100, Math.round(g.savedTotal / g.target * 100))) : null;
      return g;
    });
  }

  /** Gastos fixos do mês anterior que ainda não existem no mês atual (mesmo nome). */
  function fixedToCopy(prev, cur) {
    var have = {};
    cur.fix.forEach(function (r) { if (r.desc) have[r.desc.trim().toLowerCase()] = 1; });
    return prev.fix.filter(function (r) { return r.desc && r.desc.trim() && !have[r.desc.trim().toLowerCase()]; })
      .map(function (r) { return { id: uid(), d: '', desc: r.desc, cat: r.cat, v: r.v, paga: false }; });
  }

  /* Preenche o valor de gastos fixos que já existem no mês mas estão sem valor
     (ex.: "Internet e TV" pré-cadastrado) com o valor do mês anterior. Devolve quantos. */
  function fillFixedValues(prev, cur) {
    var by = {}, n = 0;
    prev.fix.forEach(function (r) { if (r.desc && r.v !== null) by[r.desc.trim().toLowerCase()] = r; });
    cur.fix.forEach(function (r) {
      var k = r.desc && r.desc.trim().toLowerCase();
      if (k && r.v === null && by[k]) { r.v = by[k].v; if (!r.cat) r.cat = by[k].cat; n++; }
    });
    return n;
  }

  /* ---------- exportação CSV (Excel brasileiro: ; e vírgula decimal) ---------- */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;           // evita fórmula ao abrir no Excel
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(state, year) {
    var rows = [['Ano', 'Mês', 'Seção', 'Data', 'Descrição', 'Categoria', 'Valor', 'Situação']];
    var yd = state.years[String(year)] || {};
    var names = { rec: 'Receita', fix: 'Gasto fixo', vari: 'Gasto variável', sav: 'Guardado' };
    for (var i = 0; i < 12; i++) {
      var m = yd[i];
      if (!m) continue;
      ['rec', 'fix', 'vari', 'sav'].forEach(function (sec) {
        m[sec].forEach(function (r) {
          if (r.v === null) return;                       // linha sem valor não entra na exportação
          var isSav = sec === 'sav';
          rows.push([year, MESES[i], names[sec], isSav ? '' : r.d, isSav ? r.obj : r.desc,
            isSav ? (r.obs || '') : r.cat, r.v === null ? '' : inputNum(r.v),
            (sec === 'fix' || sec === 'vari') ? (r.paga ? 'Paga' : 'A pagar') : '']);
        });
      });
    }
    return rows.map(function (r) { return r.map(csvCell).join(';'); }).join('\r\n') + '\r\n';
  }

  /* ---------- eixo dos gráficos ---------- */
  function niceMax(mx) {
    if (!(mx > 0)) return 100;
    var raw = mx / 4, e = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var steps = [1, 2, 2.5, 5, 10], step = 10 * e;
    for (var i = 0; i < steps.length; i++) { if (steps[i] * e >= raw) { step = steps[i] * e; break; } }
    return step * 4;
  }
  function compact(v) {
    if (v >= 1000) return (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return String(Math.round(v));
  }

  return {
    MESES: MESES, CURTO: CURTO, SLUGS: SLUGS, DEFAULT_CATS: DEFAULT_CATS, REC_SUGGESTIONS: REC_SUGGESTIONS,
    SCHEMA_VERSION: SCHEMA_VERSION,
    esc: esc, uid: uid, round2: round2, parseMoney: parseMoney, fmtBRL: fmtBRL, fmtPlain: fmtPlain, inputNum: inputNum,
    blankRow: blankRow, blankMonth: blankMonth, normRow: normRow, normMonth: normMonth, normYear: normYear,
    normSettings: normSettings, normState: normState, emptyState: emptyState,
    looksLegacy: looksLegacy, fromLegacy: fromLegacy, makeBackup: makeBackup, parseBackup: parseBackup, mergeState: mergeState,
    sum: sum, catTotals: catTotals, monthTotals: monthTotals, yearTotals: yearTotals, orderedCats: orderedCats,
    monthHasData: monthHasData, goalsSummary: goalsSummary, fixedToCopy: fixedToCopy, fillFixedValues: fillFixedValues,
    toCSV: toCSV, niceMax: niceMax, compact: compact
  };
});
