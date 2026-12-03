'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const S = require('../js/storage.js');

function fakeStorage(opts = {}) {
  const data = new Map(Object.entries(opts.initial || {}));
  return {
    data,
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { if (opts.full) throw new Error('QuotaExceededError'); data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); }
  };
}

test('sem dados salvos começa vazio e disponível', () => {
  const r = S.createStore(fakeStorage(), C).load();
  assert.equal(r.available, true);
  assert.equal(r.migrated, false);
  assert.deepEqual(r.state.years, {});
});

test('salvar e carregar devolve o mesmo estado', () => {
  const st = fakeStorage();
  const store = S.createStore(st, C);
  const state = C.emptyState();
  state.years['2027'] = { 0: C.blankMonth() };
  state.years['2027'][0].rec.push({ id: 'a', d: '', desc: 'Salário', cat: 'Trabalho', v: 100 });
  assert.equal(store.save(state), true);
  assert.deepEqual(S.createStore(st, C).load().state, state);
  assert.ok(store.size() > 0);
});

test('migra o armazenamento do app antigo (ano 2027)', () => {
  const legacy = { 0: { rec: [{ id: 'a', desc: 'Salário', v: 3500 }], fix: [], vari: [], sav: [] } };
  const st = fakeStorage({ initial: { [S.LEGACY_KEY]: JSON.stringify(legacy) } });
  const r = S.createStore(st, C).load();
  assert.equal(r.migrated, true);
  assert.equal(r.state.settings.year, 2027);
  assert.equal(r.state.years['2027'][0].rec[0].v, 3500);
});

test('dado corrompido não derruba o app e é guardado à parte', () => {
  const st = fakeStorage({ initial: { [S.KEY]: '{quebrado' } });
  const r = S.createStore(st, C).load();
  assert.equal(r.corrupted, true);
  assert.deepEqual(r.state.years, {});
  assert.equal(st.getItem(S.KEY + ':corrompido'), '{quebrado');
});

test('armazenamento cheio ou bloqueado: save devolve false e load segue', () => {
  const full = fakeStorage({ full: true });
  const store = S.createStore(full, C);
  assert.equal(store.save(C.emptyState()), false);
  assert.equal(store.load().available, false);
  const none = S.createStore(null, C);
  assert.equal(none.save(C.emptyState()), false);
  const r = none.load();
  assert.equal(r.available, false);
  assert.deepEqual(r.state.years, {});
});

test('clear apaga os dados', () => {
  const st = fakeStorage();
  const store = S.createStore(st, C);
  store.save(C.emptyState());
  assert.equal(store.clear(), true);
  assert.equal(st.getItem(S.KEY), null);
});
