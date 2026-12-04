/*!
 * Minhas Finanças — conexão com o Supabase (login + leitura/gravação da tabela financas_estado).
 * A biblioteca supabase-js só é baixada quando a sincronização está configurada.
 */
(function () {
  'use strict';
  var SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  var TABLE = 'financas_estado';

  function loadSdk() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = SDK; s.async = true;
      s.onload = resolve;
      s.onerror = function () { var e = new Error('Sem conexão com o Supabase (biblioteca não carregou).'); e.offline = true; reject(e); };
      document.head.appendChild(s);
    });
  }
  function friendly(err) {
    var m = String((err && err.message) || err || '');
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail (o Supabase enviou um link) e tente entrar de novo.';
    if (/already registered|already been registered/i.test(m)) return 'Esse e-mail já tem conta. Use “Entrar”.';
    if (/Password should be at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/relation .* does not exist|Could not find the table|schema cache/i.test(m)) return 'A tabela ainda não existe no Supabase. Rode o arquivo supabase/schema.sql no SQL Editor.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) { return 'Sem conexão com a internet.'; }
    return m || 'Erro desconhecido.';
  }
  function wrap(fn) {
    return function () {
      var args = arguments;
      return fn.apply(null, args).catch(function (e) {
        var out = new Error(friendly(e));
        out.offline = !!(e && e.offline) || /Failed to fetch|NetworkError|Load failed/i.test(String((e && e.message) || ''));
        throw out;
      });
    };
  }

  /** Cria o adapter real. Em testes, window.FinTestAdapter(url, key) o substitui. */
  window.FinCloud = {
    create: function (url, key) {
      if (typeof window.FinTestAdapter === 'function') return window.FinTestAdapter(url, key);
      var sb = null;
      function client() {
        return loadSdk().then(function () {
          if (!sb) sb = window.supabase.createClient(url, key, { auth: { storageKey: 'minhas-financas:sb-auth', persistSession: true, autoRefreshToken: true } });
          return sb;
        });
      }
      function uid() {
        return client().then(function (c) { return c.auth.getUser(); }).then(function (r) {
          if (r.error || !r.data.user) throw new Error('Você precisa entrar na sua conta.');
          return r.data.user.id;
        });
      }
      return {
        session: wrap(function () {
          return client().then(function (c) { return c.auth.getSession(); }).then(function (r) {
            var s = r.data && r.data.session; return s ? { email: s.user.email } : null;
          });
        }),
        signIn: wrap(function (email, pw) {
          return client().then(function (c) { return c.auth.signInWithPassword({ email: email, password: pw }); }).then(function (r) {
            if (r.error) throw r.error; return { email: r.data.user.email };
          });
        }),
        signUp: wrap(function (email, pw) {
          return client().then(function (c) { return c.auth.signUp({ email: email, password: pw }); }).then(function (r) {
            if (r.error) throw r.error;
            return { email: email, needsConfirm: !r.data.session };
          });
        }),
        signOut: wrap(function () { return client().then(function (c) { return c.auth.signOut(); }).then(function () { return true; }); }),
        pull: wrap(function () {
          return client().then(function (c) { return c.from(TABLE).select('data,updated_at').maybeSingle(); }).then(function (r) {
            if (r.error) throw r.error; return r.data || null;
          });
        }),
        push: wrap(function (data, expected) {
          var stamp = new Date().toISOString();
          return uid().then(function (id) {
            return client().then(function (c) {
              if (expected === null) {
                return c.from(TABLE).insert({ user_id: id, data: data, updated_at: stamp }).select('updated_at').then(function (r) {
                  if (r.error && r.error.code === '23505') return { conflict: true };
                  if (r.error) throw r.error;
                  return { updated_at: r.data[0].updated_at };
                });
              }
              return c.from(TABLE).update({ data: data, updated_at: stamp }).eq('user_id', id).eq('updated_at', expected).select('updated_at').then(function (r) {
                if (r.error) throw r.error;
                if (!r.data || !r.data.length) return { conflict: true };
                return { updated_at: r.data[0].updated_at };
              });
            });
          });
        })
      };
    }
  };
})();
