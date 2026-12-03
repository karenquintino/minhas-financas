/*!
 * Minhas Finanças — leitura e gravação no navegador (localStorage).
 * Recebe o "storage" por parâmetro, então pode ser testado no Node com um falso.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.FinStore = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KEY = 'minhas-financas:v2';
  var LEGACY_KEY = 'minhas-financas-2027-v1';   // app de arquivo único (um ano só)

  function createStore(storage, core) {
    function get(k) { try { return storage ? storage.getItem(k) : null; } catch (e) { return null; } }
    function available() {
      if (!storage) return false;
      try {
        var probe = KEY + ':teste';
        storage.setItem(probe, '1'); storage.removeItem(probe);
        return true;
      } catch (e) { return false; }
    }

    /** { state, available, migrated, corrupted } — nunca lança erro. */
    function load() {
      var raw = get(KEY), st = null, migrated = false, corrupted = false;
      if (raw) {
        try { st = core.normState(JSON.parse(raw)); }
        catch (e) {
          corrupted = true;
          try { storage.setItem(KEY + ':corrompido', raw); } catch (e2) { /* sem espaço: segue */ }
        }
      }
      if (!st) {
        var old = get(LEGACY_KEY);
        if (old) {
          try {
            var o = JSON.parse(old);
            if (core.looksLegacy(o)) { st = core.fromLegacy(o, 2027); st.settings.year = 2027; migrated = true; }
          } catch (e3) { /* ignora */ }
        }
      }
      return { state: st || core.emptyState(), available: available(), migrated: migrated, corrupted: corrupted };
    }
    function save(state) {
      try { storage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; }
    }
    function clear() { try { storage.removeItem(KEY); return true; } catch (e) { return false; } }
    function size() { var r = get(KEY); return r ? r.length : 0; }

    return { load: load, save: save, clear: clear, size: size, KEY: KEY };
  }

  return { createStore: createStore, KEY: KEY, LEGACY_KEY: LEGACY_KEY };
});
