'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');

const norm = (s) => s.replace(/ /g, ' ');

test('parseMoney entende formatos brasileiros e internacionais', () => {
  assert.equal(C.parseMoney('1.234,50'), 1234.5);
  assert.equal(C.parseMoney('1234,5'), 1234.5);
  assert.equal(C.parseMoney('1234.50'), 1234.5);
  assert.equal(C.parseMoney('R$ 80'), 80);
  assert.equal(C.parseMoney('1.500'), 1500);
  assert.equal(C.parseMoney('-25,90'), -25.9);
  assert.equal(C.parseMoney(''), null);
  assert.equal(C.parseMoney('abc'), null);
  assert.equal(C.parseMoney('-'), null);
  assert.equal(C.parseMoney(12.345), 12.35);
  assert.equal(C.parseMoney(NaN), null);
});

test('formatação em reais e campo de texto', () => {
  assert.equal(norm(C.fmtBRL(1234.5)), 'R$ 1.234,50');
  assert.equal(norm(C.fmtBRL(0)), 'R$ 0,00');
  assert.equal(C.fmtPlain(3500), '3.500,00');
  assert.equal(C.inputNum(80.5), '80,50');
  assert.equal(C.inputNum(null), '');
});

test('esc impede HTML injetado', () => {
  assert.equal(C.esc('<img src=x onerror="a()">&\''), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
});

test('mês novo traz Internet e TV e as duas metas iniciais', () => {
  const m = C.blankMonth();
  assert.equal(m.fix.length, 1);
  assert.equal(m.fix[0].desc, 'Internet e TV');
  assert.equal(m.fix[0].cat, 'Assinaturas');
  assert.deepEqual(m.sav.map((r) => r.obj), ['Viagem', 'Reserva de emergência']);
  assert.deepEqual(m.rec, []);
  assert.deepEqual(m.vari, []);
});

test('normalização descarta lixo e limita tamanhos', () => {
  const r = C.normRow('vari', { id: 'a b<>', d: '2027-13', desc: 'x'.repeat(500), cat: '', v: 'texto', paga: 1 });
  assert.equal(r.id, 'ab');
  assert.equal(r.d, '2027-13'.match(/^\d{4}-\d{2}-\d{2}$/) ? '2027-13' : '');
  assert.equal(r.desc.length, 120);
  assert.equal(r.cat, 'Outros');
  assert.equal(r.v, null);
  assert.equal(r.paga, true);
  const m = C.normMonth(null);
  assert.deepEqual(Object.keys(m).sort(), ['fix', 'rec', 'sav', 'vari']);
});

test('configurações: categorias únicas, "Outros" sempre presente, metas válidas', () => {
  const s = C.normSettings({ cats: ['Casa', 'casa', ' Pets ', ''], metas: [{ name: 'Viagem', target: 5000 }, { name: 'viagem', target: 1 }, { name: 'X', target: -3 }], theme: 'xyz', year: 1999 });
  assert.deepEqual(s.cats, ['Casa', 'Pets', 'Outros']);
  assert.equal(s.metas.length, 2);
  assert.equal(s.metas[0].target, 5000);
  assert.equal(s.metas[1].target, null);
  assert.equal(s.theme, 'auto');
  assert.equal(s.year, null);
  assert.deepEqual(C.normSettings(null).cats, C.DEFAULT_CATS);
  assert.ok(C.DEFAULT_CATS.includes('Delivery') && C.DEFAULT_CATS.includes('Compras online'));
});

function sample() {
  const st = C.emptyState();
  const jan = C.blankMonth();
  jan.rec.push({ id: 'r1', d: '', desc: 'Salário', cat: 'Trabalho', v: 3500 }, { id: 'r2', d: '', desc: 'Freela', cat: 'Extra', v: 400 });
  jan.fix[0].v = 150;
  jan.fix.push({ id: 'f2', d: '', desc: 'Aluguel', cat: 'Moradia', v: 1200, paga: false });
  jan.vari.push({ id: 'v1', d: '', desc: 'iFood', cat: 'Delivery', v: 80.5, paga: true }, { id: 'v2', d: '', desc: 'Vestido', cat: 'Compras online', v: 220, paga: true });
  jan.sav[0].v = 300; jan.sav[1].v = 200;
  const fev = C.blankMonth();
  fev.rec.push({ id: 'r3', d: '', desc: 'Salário', cat: 'Trabalho', v: 3500 });
  fev.vari.push({ id: 'v3', d: '', desc: 'Mercado', cat: 'Alimentação', v: 600, paga: true });
  fev.sav[0].v = 250;
  st.years['2027'] = { 0: jan, 1: fev };
  return st;
}

test('totais do mês', () => {
  const t = C.monthTotals(sample().years['2027'][0]);
  assert.equal(t.rec, 3900);
  assert.equal(t.fix, 1350);
  assert.equal(t.vari, 300.5);
  assert.equal(t.desp, 1650.5);
  assert.equal(t.saldo, 2249.5);
  assert.equal(t.sav, 500);
  assert.equal(t.cats.Delivery, 80.5);
  assert.equal(t.cats['Compras online'], 220);
  assert.equal(t.cats.Assinaturas, 150);
  assert.equal(t.cats.Moradia, 1200);
});

test('mês inexistente conta zero', () => {
  const t = C.monthTotals(undefined);
  assert.equal(t.rec + t.desp + t.sav + t.saldo, 0);
});

test('totais do ano somam os 12 meses e as categorias', () => {
  const y = C.yearTotals(sample().years['2027']);
  assert.equal(y.months.length, 12);
  assert.equal(y.rec, 7400);
  assert.equal(y.desp, 2250.5);
  assert.equal(y.saldo, 5149.5);
  assert.equal(y.sav, 750);
  assert.equal(y.cats.Alimentação, 600);
});

test('somas de centavos não acumulam erro de ponto flutuante', () => {
  const rows = [0.1, 0.2, 0.3].map((v, i) => ({ id: String(i), v }));
  assert.equal(C.sum(rows), 0.6);
});

test('categorias antigas com gasto continuam aparecendo', () => {
  const list = C.orderedCats(['Moradia', 'Outros'], { Moradia: 10, Pets: 5, Zerada: 0 });
  assert.deepEqual(list.map((x) => x.cat), ['Moradia', 'Outros', 'Pets']);
});

test('metas somam todos os anos e calculam o progresso', () => {
  const st = sample();
  st.years['2028'] = { 0: C.blankMonth() };
  st.years['2028'][0].sav[0].v = 100;
  st.settings.metas.push({ id: 'm1', name: 'viagem', target: 1000 });
  const g = C.goalsSummary(st, 2027);
  const viagem = g.find((x) => x.key === 'viagem');
  assert.equal(viagem.name, 'viagem');
  assert.equal(viagem.savedYear, 550);
  assert.equal(viagem.savedTotal, 650);
  assert.equal(viagem.pct, 65);
  assert.equal(viagem.configured, true);
  const res = g.find((x) => x.key === 'reserva de emergência');
  assert.equal(res.savedTotal, 200);
  assert.equal(res.pct, null);
});

test('progresso da meta não passa de 100%', () => {
  const st = sample();
  st.settings.metas.push({ id: 'm1', name: 'Viagem', target: 100 });
  assert.equal(C.goalsSummary(st, 2027).find((x) => x.key === 'viagem').pct, 100);
});

test('copiar fixos do mês anterior não duplica o que já existe', () => {
  const prev = C.blankMonth();
  prev.fix.push({ id: 'a', d: '2027-01-05', desc: 'Aluguel', cat: 'Moradia', v: 1200, paga: true });
  prev.fix.push({ id: 'b', d: '', desc: '   ', cat: 'Outros', v: 5, paga: false });
  const cur = C.blankMonth();
  const rows = C.fixedToCopy(prev, cur);
  assert.deepEqual(rows.map((r) => r.desc), ['Aluguel']);
  assert.equal(rows[0].v, 1200);
  assert.equal(rows[0].paga, false);
  assert.equal(rows[0].d, '');
  assert.notEqual(rows[0].id, 'a');
  cur.fix.push(rows[0]);
  assert.equal(C.fixedToCopy(prev, cur).length, 0);
});

test('backup: ida e volta preserva os dados', () => {
  const st = sample();
  const back = C.parseBackup(JSON.stringify(C.makeBackup(st)));
  assert.deepEqual(back.years, st.years);
  assert.deepEqual(back.settings.cats, st.settings.cats);
});

test('backup do app antigo de arquivo único é aceito', () => {
  const old = { app: 'minhas-financas', ano: 2027, meses: { 5: { rec: [{ id: 'z', desc: 'Teste', v: 123.45 }], fix: [], vari: [], sav: [] } } };
  const st = C.parseBackup(JSON.stringify(old));
  assert.equal(st.years['2027'][5].rec[0].v, 123.45);
  assert.equal(st.years['2027'][5].rec[0].desc, 'Teste');
});

test('backup inválido lança erro', () => {
  assert.throws(() => C.parseBackup('isso nao e json'), /formato/);
  assert.throws(() => C.parseBackup('{"a":1}'), /formato/);
  assert.throws(() => C.parseBackup('null'), /formato/);
});

test('importar junta: meses do backup substituem, o resto fica', () => {
  const cur = sample();
  const inc = C.emptyState();
  inc.years['2027'] = { 1: C.blankMonth() };
  inc.years['2027'][1].rec.push({ id: 'n', d: '', desc: 'Novo', cat: '', v: 9 });
  inc.years['2026'] = { 11: C.blankMonth() };
  inc.settings.cats.push('Pets');
  inc.settings.metas.push({ id: 'q', name: 'Carro', target: 30000 });
  const r = C.mergeState(cur, inc);
  assert.equal(r.months, 2);
  assert.equal(r.state.years['2027'][0].rec.length, 2);          // janeiro intacto
  assert.equal(r.state.years['2027'][1].rec[0].desc, 'Novo');    // fevereiro substituído
  assert.ok(r.state.years['2026'][11]);
  assert.ok(r.state.settings.cats.includes('Pets'));
  assert.equal(r.state.settings.metas.find((m) => m.name === 'Carro').target, 30000);
  assert.equal(cur.years['2027'][1].rec[0].desc, 'Salário');     // original não foi alterado
});

test('formato antigo é reconhecido e migrado para o ano 2027', () => {
  assert.equal(C.looksLegacy({ 0: {}, 11: {} }), true);
  assert.equal(C.looksLegacy({ version: 2, years: {} }), false);
  assert.equal(C.looksLegacy({}), false);
  assert.equal(C.looksLegacy([]), false);
  const st = C.fromLegacy({ 0: { rec: [{ id: 'a', v: 1 }] } }, 2027);
  assert.equal(st.years['2027'][0].rec[0].v, 1);
});

test('estado corrompido vira estado válido', () => {
  const st = C.normState({ settings: 5, years: { abc: {}, 2027: { 3: 'x', 99: {} } } });
  assert.deepEqual(Object.keys(st.years), ['2027']);
  assert.deepEqual(st.years['2027'][3], C.normMonth('x'));
  assert.equal(st.years['2027'][99], undefined);
});

test('CSV: separador ;, vírgula decimal, aspas e proteção contra fórmula', () => {
  const st = C.emptyState();
  const m = C.blankMonth();
  m.fix[0].v = 150;
  m.vari.push({ id: 'x', d: '2027-01-10', desc: '=SOMA(A1)', cat: 'Outros', v: 10.5, paga: true });
  m.vari.push({ id: 'y', d: '', desc: 'Pizza; "grande"', cat: 'Delivery', v: 60, paga: false });
  m.rec.push({ id: 'z', d: '', desc: 'Salário', cat: 'Trabalho', v: 3500 });
  m.sav[0].v = 300;
  st.years['2027'] = { 0: m };
  const csv = C.toCSV(st, 2027);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'Ano;Mês;Seção;Data;Descrição;Categoria;Valor;Situação');
  assert.ok(lines.includes('2027;Janeiro;Receita;;Salário;Trabalho;3500,00;'));
  assert.ok(lines.includes('2027;Janeiro;Gasto fixo;;Internet e TV;Assinaturas;150,00;A pagar'));
  assert.ok(lines.includes("2027;Janeiro;Gasto variável;2027-01-10;'=SOMA(A1);Outros;10,50;Paga"));
  assert.ok(lines.includes('2027;Janeiro;Gasto variável;;"Pizza; ""grande""";Delivery;60,00;A pagar'));
  assert.ok(lines.includes('2027;Janeiro;Guardado;;Viagem;;300,00;'));
  assert.ok(!csv.includes('Reserva de emergência'), 'linhas vazias não são exportadas');
});

test('eixo dos gráficos usa passos redondos', () => {
  assert.equal(C.niceMax(0), 100);
  assert.equal(C.niceMax(3900), 4000);
  assert.equal(C.niceMax(12000), 20000);
  assert.equal(C.niceMax(87000), 100000);
  assert.equal(C.compact(1300), '1,3 mil');
  assert.equal(C.compact(500), '500');
});

test('monthHasData diferencia mês padrão de mês preenchido', () => {
  assert.equal(C.monthHasData(C.blankMonth()), false);
  assert.equal(C.monthHasData(undefined), false);
  const m = C.blankMonth(); m.sav[0].v = 10;
  assert.equal(C.monthHasData(m), true);
});

test('fillFixedValues preenche gasto fixo pré-cadastrado sem valor', () => {
  const prev = C.blankMonth(); prev.fix[0].v = 150;
  const cur = C.blankMonth();
  assert.equal(C.fillFixedValues(prev, cur), 1);
  assert.equal(cur.fix[0].v, 150);
  assert.equal(C.fillFixedValues(prev, cur), 0);   // já preenchido: não mexe
});
