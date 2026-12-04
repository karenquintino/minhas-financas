'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const Sy = require('../js/sync.js');

/* "Nuvem" falsa com a mesma regra do Supabase: gravar só se o carimbo esperado ainda for o atual. */
function fakeCloud() {
  let row = null, n = 0;
  return {
    get row() { return row; },
    adapter() {
      return {
        pull: async () => row ? JSON.parse(JSON.stringify(row)) : null,
        push: async (data, expected) => {
          if (expected === null ? row !== null : (!row || row.updated_at !== expected)) return { conflict: true };
          row = { data: JSON.parse(JSON.stringify(data)), updated_at: 'v' + (++n) };
          return { updated_at: row.updated_at };
        }
      };
    }
  };
}
function device(cloud, init) {
  let state = init || C.emptyState(), meta = {}, statuses = [], replaced = 0;
  const eng = Sy.createEngine({
    core: C, adapter: cloud.adapter(),
    getState: () => state, setState: (s) => { state = s; },
    getMeta: () => meta, setMeta: (p) => { meta = Object.assign({}, meta, p); },
    onStatus: (s) => statuses.push(s), beforeReplace: () => { replaced++; }
  });
  return {
    eng, get state() { return state; }, get meta() { return meta; }, statuses, get replaced() { return replaced; },
    edit(y, m, desc, v) { state.years[y] = state.years[y] || {}; const mm = state.years[y][m] || (state.years[y][m] = C.blankMonth()); const r = C.blankRow('rec'); r.desc = desc; r.v = v; mm.rec.push(r); meta = Object.assign({}, meta, { dirty: true }); }
  };
}

test('decide: tabela de decisões', () => {
  const r = { updated_at: 'a' };
  assert.equal(Sy.decide({ remote: null, localHas: false }), 'none');
  assert.equal(Sy.decide({ remote: null, localHas: true }), 'push');
  assert.equal(Sy.decide({ remote: r, lastStamp: null, localHas: false, remoteHas: true }), 'pull');
  assert.equal(Sy.decide({ remote: r, lastStamp: null, localHas: true, remoteHas: false }), 'push');
  assert.equal(Sy.decide({ remote: r, lastStamp: null, localHas: true, remoteHas: true }), 'ask');
  assert.equal(Sy.decide({ remote: r, lastStamp: null, localHas: true, remoteHas: true, same: true }), 'adopt');
  assert.equal(Sy.decide({ remote: r, lastStamp: 'a', dirty: false }), 'none');
  assert.equal(Sy.decide({ remote: r, lastStamp: 'a', dirty: true }), 'push');
  assert.equal(Sy.decide({ remote: r, lastStamp: 'b', dirty: false }), 'pull');
  assert.equal(Sy.decide({ remote: r, lastStamp: 'b', dirty: true }), 'ask');
});

test('aparelho A envia, aparelho B (vazio) recebe', async () => {
  const cloud = fakeCloud(), A = device(cloud), B = device(cloud);
  A.edit('2027', 0, 'Salário', 4500);
  assert.equal((await A.eng.run()).action, 'push');
  assert.equal(A.meta.dirty, false);
  assert.equal((await B.eng.run()).action, 'pull');
  assert.equal(B.state.years['2027'][0].rec[0].v, 4500);
  assert.equal((await B.eng.run()).action, 'none');
});

test('mudança em um aparelho chega ao outro; sem mudança, nada é regravado', async () => {
  const cloud = fakeCloud(), A = device(cloud), B = device(cloud);
  A.edit('2027', 0, 'Salário', 4500); await A.eng.run(); await B.eng.run();
  const stamp = cloud.row.updated_at;
  assert.equal((await A.eng.run()).action, 'none');
  assert.equal(cloud.row.updated_at, stamp);
  B.edit('2027', 1, 'Freela', 300); await B.eng.run();
  assert.equal((await A.eng.run()).action, 'pull');
  assert.equal(A.state.years['2027'][1].rec[0].desc, 'Freela');
});

test('os dois mudaram: pede escolha e NÃO sobrescreve nada', async () => {
  const cloud = fakeCloud(), A = device(cloud), B = device(cloud);
  A.edit('2027', 0, 'Salário', 4500); await A.eng.run(); await B.eng.run();
  A.edit('2027', 0, 'Extra A', 100); await A.eng.run();
  B.edit('2027', 0, 'Extra B', 200);
  const before = JSON.stringify(cloud.row.data);
  assert.equal((await B.eng.run()).action, 'ask');
  assert.equal(JSON.stringify(cloud.row.data), before);
  assert.equal(B.state.years['2027'][0].rec.some(r => r.desc === 'Extra B'), true);
});

test('resolver: nuvem / este aparelho / juntar', async () => {
  const mk = async () => {
    const cloud = fakeCloud(), A = device(cloud), B = device(cloud);
    A.edit('2027', 0, 'Salário', 4500); await A.eng.run(); await B.eng.run();
    A.edit('2027', 0, 'Extra A', 100); await A.eng.run();
    B.edit('2027', 5, 'Extra B', 200);
    await B.eng.run();
    return { cloud, A, B };
  };
  let x = await mk(); await x.B.eng.resolve('cloud');
  assert.equal(x.B.state.years['2027'][5], undefined);
  assert.equal(x.B.replaced, 1);
  assert.equal(x.B.meta.dirty, false);

  x = await mk(); await x.B.eng.resolve('local');
  assert.equal(x.cloud.row.data.years['2027'][5].rec[0].desc, 'Extra B');
  assert.equal(x.cloud.row.data.years['2027'][0].rec.some(r => r.desc === 'Extra A'), false);

  x = await mk(); await x.B.eng.resolve('merge');
  const d = x.cloud.row.data.years['2027'];
  assert.ok(d[5] && d[0].rec.some(r => r.desc === 'Extra A'));   // mês 5 do B + mês 0 da nuvem
  assert.equal(x.B.meta.dirty, false);
});

test('primeira ligação com dados iguais nos dois lados: só adota o carimbo', async () => {
  const cloud = fakeCloud(), A = device(cloud);
  A.edit('2027', 0, 'Salário', 4500); await A.eng.run();
  const B = device(cloud, JSON.parse(JSON.stringify(A.state)));
  assert.equal((await B.eng.run()).action, 'adopt');
  assert.equal(B.meta.lastStamp, cloud.row.updated_at);
});

test('rede caindo mantém o "sujo" e tenta de novo depois', async () => {
  const cloud = fakeCloud(); const A = device(cloud);
  let down = true; const real = cloud.adapter();
  const eng = Sy.createEngine({
    core: C, adapter: { pull: async () => { if (down) { const e = new Error('Failed to fetch'); throw e; } return real.pull(); }, push: real.push },
    getState: () => A.state, setState: () => {}, getMeta: () => A.meta, setMeta: () => {}, onStatus: () => {}
  });
  A.edit('2027', 0, 'Salário', 4500);
  assert.equal((await eng.run()).action, 'offline');
  assert.equal(A.meta.dirty, true);
});

test('chaves: recusa service_role e endereço errado', () => {
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const jwt = role => 'x.' + b64({ role }) + '.y';
  assert.match(Sy.keyProblem(jwt('service_role')), /secreta|service_role/);
  assert.equal(Sy.keyProblem(jwt('anon')), '');
  assert.match(Sy.keyProblem('sb_secret_abc'), /secreta/);
  assert.equal(Sy.keyProblem('sb_publishable_abc'), '');
  assert.match(Sy.keyProblem(''), /Cole/);
  assert.equal(Sy.urlProblem('https://abcdefgh.supabase.co'), '');
  assert.match(Sy.urlProblem('https://exemplo.com'), /supabase/);
  assert.match(Sy.urlProblem('http://abcdefgh.supabase.co'), /supabase/);
});

test('tema e ano não viajam para a nuvem', () => {
  const s = C.emptyState(); s.settings.theme = 'dark'; s.settings.year = 2030;
  const r = Sy.toRemote(s);
  assert.equal(r.settings.theme, undefined);
  const local = C.emptyState(); local.settings.theme = 'light';
  assert.equal(Sy.applyRemote(C, local, r).settings.theme, 'light');
});
