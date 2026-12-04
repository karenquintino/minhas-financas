/*!
 * Minhas Finanças — lógica de sincronização (independe do Supabase).
 * O "adapter" (login + ler/gravar a nuvem) é injetado, então tudo aqui é testável no Node.
 *
 * Regra: a nuvem guarda UMA cópia por usuária. Cada aparelho lembra o carimbo (updated_at)
 * da última versão que viu. Gravar só é aceito se a nuvem ainda estiver naquele carimbo
 * (controle otimista). Se os dois lados mudaram, nada é sobrescrito: a pessoa escolhe.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.FinSync = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** O que vai para a nuvem: lançamentos, categorias e metas. Tema e ano ficam em cada aparelho. */
  function toRemote(state) {
    return { app: 'minhas-financas', settings: { cats: state.settings.cats, metas: state.settings.metas }, years: state.years };
  }
  function applyRemote(core, state, data) {
    var ns = core.normState(data);
    var st = JSON.parse(JSON.stringify(state));
    st.settings.cats = ns.settings.cats;
    st.settings.metas = ns.settings.metas;
    st.years = ns.years;
    return st;
  }
  function hasData(core, state) {
    if (state.settings.metas.length) return true;
    return Object.keys(state.years).some(function (y) {
      return Object.keys(state.years[y]).some(function (m) { return core.monthHasData(state.years[y][m]); });
    });
  }
  function canon(core, data) { return JSON.stringify(toRemote(core.normState(data))); }

  /** Decide o que fazer. Devolve: none | push | pull | ask | adopt */
  function decide(x) {
    if (!x.remote) return x.localHas ? 'push' : 'none';
    if (!x.lastStamp) {
      if (!x.localHas) return x.remoteHas ? 'pull' : 'none';
      if (!x.remoteHas) return 'push';
      return x.same ? 'adopt' : 'ask';
    }
    if (x.remote.updated_at === x.lastStamp) return x.dirty ? 'push' : 'none';
    return x.dirty ? 'ask' : 'pull';
  }

  /** Chave "anon"/public é segura no navegador; "service_role" dá acesso total e jamais pode ficar aqui. */
  function keyProblem(key) {
    key = String(key || '').trim();
    if (!key) return 'Cole a chave anon (public).';
    if (/^sb_secret_/.test(key)) return 'Essa é uma chave secreta. Use somente a chave anon / publishable.';
    var parts = key.split('.');
    if (parts.length === 3) {
      try {
        var b = parts[1].replace(/-/g, '+').replace(/_/g, '/');
        var json = typeof atob === 'function' ? atob(b) : Buffer.from(b, 'base64').toString('utf8');
        var role = JSON.parse(json).role;
        if (role === 'service_role') return 'Essa é a chave service_role (secreta). Use somente a chave anon / public.';
      } catch (e) { /* não é JWT legível: deixa passar */ }
    }
    return '';
  }
  function urlProblem(url) {
    url = String(url || '').trim();
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(url)) return 'O endereço deve ser parecido com https://abcdefgh.supabase.co';
    return '';
  }

  /**
   * Motor. opts: core, adapter{pull,push}, getState, setState(state, motivo), getMeta, setMeta(patch),
   * onStatus(status, info), beforeReplace().
   * status: ok | busy | offline | ask | error
   */
  function createEngine(o) {
    var core = o.core, ad = o.adapter, busy = false, again = false;
    function status(s, info) { if (o.onStatus) o.onStatus(s, info || null); }
    function localHas() { return hasData(core, o.getState()); }
    function pushNow(remote) {
      return ad.push(toRemote(o.getState()), remote ? remote.updated_at : null).then(function (res) {
        if (res && res.conflict) return { conflict: true };
        o.setMeta({ lastStamp: res.updated_at, dirty: false });
        return { done: true };
      });
    }
    function failure(e) {
      var offline = e && (e.offline || (typeof navigator !== 'undefined' && navigator.onLine === false) || /fetch|network|failed/i.test(String(e.message || e)));
      status(offline ? 'offline' : 'error', String((e && e.message) || e));
      return { action: offline ? 'offline' : 'error' };
    }
    function run(depth) {
      depth = depth || 0;
      if (busy) { again = true; return Promise.resolve({ action: 'busy' }); }
      busy = true; status('busy');
      return ad.pull().then(function (remote) {
        var m = o.getMeta() || {};
        var remoteHas = !!(remote && remote.data && hasData(core, core.normState(remote.data)));
        var same = !!(remote && remote.data) && canon(core, remote.data) === canon(core, toRemote(o.getState()));
        var act = decide({ localHas: localHas(), dirty: !!m.dirty, remote: remote, remoteHas: remoteHas, lastStamp: m.lastStamp || null, same: same });
        if (act === 'none') { status('ok'); return { action: 'none' }; }
        if (act === 'adopt') { o.setMeta({ lastStamp: remote.updated_at, dirty: false }); status('ok'); return { action: 'adopt' }; }
        if (act === 'pull') {
          o.setState(applyRemote(core, o.getState(), remote.data), 'pull');
          o.setMeta({ lastStamp: remote.updated_at, dirty: false });
          status('ok'); return { action: 'pull' };
        }
        if (act === 'ask') { status('ask'); return { action: 'ask' }; }
        return pushNow(remote).then(function (r) {
          if (r.conflict) {
            if (depth >= 2) { status('error', 'A nuvem mudou várias vezes seguidas. Tente de novo.'); return { action: 'error' }; }
            busy = false; return run(depth + 1);
          }
          status('ok'); return { action: 'push' };
        });
      }).catch(failure).then(function (r) {
        busy = false;
        if (again) { again = false; return run(0); }
        return r;
      });
    }
    /** choice: cloud | local | merge — chamado depois de status "ask". */
    function resolve(choice) {
      busy = true; status('busy');
      return ad.pull().then(function (remote) {
        if (choice === 'local') return pushNow(remote);
        if (!remote || !remote.data) return pushNow(remote);
        if (o.beforeReplace) o.beforeReplace();
        if (choice === 'cloud') {
          o.setState(applyRemote(core, o.getState(), remote.data), 'pull');
          o.setMeta({ lastStamp: remote.updated_at, dirty: false });
          return { done: true };
        }
        var merged = core.mergeState(o.getState(), core.normState(remote.data)).state;
        o.setState(merged, 'merge');
        o.setMeta({ dirty: true });
        return pushNow(remote);
      }).then(function (r) {
        busy = false;
        if (r && r.conflict) return run(0);
        status('ok'); return { action: choice };
      }).catch(function (e) { busy = false; return failure(e); });
    }
    return { run: function () { return run(0); }, resolve: resolve, isBusy: function () { return busy; } };
  }

  return { toRemote: toRemote, applyRemote: applyRemote, hasData: hasData, decide: decide, keyProblem: keyProblem, urlProblem: urlProblem, createEngine: createEngine };
});
