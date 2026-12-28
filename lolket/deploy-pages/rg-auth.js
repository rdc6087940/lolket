/* 🔒 권한이 필요한 서버 주소에 로그인 정보를 자동으로 붙이고, 로그인이 만료됐으면 한 번 다시 로그인해요.
   어떤 주소에 권한이 필요한지는 worker.js 의 _GATE 표와 같아요. 비밀번호는 저장하지 않고 '기기 기억 토큰'(r1.…)만 써요. */
(function () {
  if (window.__rgAuth) return; window.__rgAuth = 1;
  var API = 'https://api.roonging.com', orig = window.fetch.bind(window);
  var NEED = /^\/(match-(forum-(post|move|title|buttons|mention)|result-card|promo|voice-check)|send-captain-codes|notify-(cut-members|waitlist|waitlist-batch)|review-dm|season-(write|delete|snapshot|rename|cache-clear)|donation-write|scout-(targets|allow|categories)-write|solo-rank-stats-write|row-effect-write|temp-tier-write|discord-notify|nickname-history-write|peak-tiers-write|discord-send|db-write|monitor-status|monitor-action)$/;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k) || ''; if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return ''; }
  var stats = /^\/stats(\.html)?\/?$/.test(location.pathname);
  function tok() {
    if (stats) return window._statsAdminToken || ls('sa_token') || ls('injeong_session_token');
    return (window._getSessionToken && window._getSessionToken()) || ls('injeong_session_token');
  }
  // 예전에 저장된 비밀번호 원문 → 한 번 로그인해서 토큰으로 바꾸고 지워요
  async function login(idK, pwK, tokK, master) {
    var id = ls(idK), pw = ls(pwK); if (!id || !pw) return false;
    try {
      var r = await orig(API + '/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, pw: pw, type: master ? 'master' : 'admin' }) });
      var j = await r.json();
      if (j.ok && j.token) { if (j.remember) ls(pwK, j.remember); else if (pw.indexOf('r1.') !== 0) ls(pwK, null); ls(tokK, j.token); return j; }
      if (r.status === 401) ls(pwK, null);
    } catch (e) {}
    return false;
  }
  var busy = null;
  function again() {
    if (busy) return busy;
    busy = (async function () {
      if (window._amHost) return false;
      if (stats && ls('sa_id') && ls('sa_pw')) {
        var j = await login('sa_id', 'sa_pw', 'sa_token', ls('sa_role') === 'master');
        if (j) { window._statsAdminToken = j.token; if (j.remember) { window._statsAdminPw = j.remember; if (j.role === 'master') { window._statsMasterToken = 'master:' + ls('sa_id') + ':' + j.remember; ls('sa_master_token', window._statsMasterToken); } } return true; }
      }
      if (window._tryRelogin) return window._tryRelogin();
      return !!(await login('injeong_login_id', 'injeong_pw_hash', 'injeong_session_token', ls('injeong_is_master') === '1'));
    })().then(function (v) { busy = null; return v; }, function () { busy = null; return false; });
    return busy;
  }
  window.RGAuth = { again: again, login: login };
  window.fetch = function (u, o) {
    var p = typeof u === 'string' && u.indexOf(API + '/') === 0 ? u.slice(API.length).split('?')[0] : '';
    if (!p || !NEED.test(p) || !o || String(o.method).toUpperCase() !== 'POST' || (o.headers && typeof Headers !== 'undefined' && o.headers instanceof Headers)) return orig(u, o);
    var had = !!(o.headers && o.headers['X-Session-Token']);
    if (p === '/db-write' && had) return orig(u, o);
    var go = function () { var h = Object.assign({}, o.headers), t = tok(); if (t && !had) h['X-Session-Token'] = t; else if (t && had) h['X-Session-Token'] = t; return orig(u, Object.assign({}, o, { headers: h })); };
    return go().then(function (r) {
      if (r.status !== 403) return r;
      return r.clone().json().then(function (j) { return !!(j && (j.needLogin || (p === '/db-write' && /권한/.test(j.error || '')))); }, function () { return false; })
        .then(function (n) { return n ? again() : false; }).then(function (ok) { return ok ? go() : r; });
    });
  };
  // 저장돼 있는 비밀번호 원문 정리
  [['injeong_login_id', 'injeong_pw_hash', 'injeong_session_token', ls('injeong_is_master') === '1'], ['sa_id', 'sa_pw', 'sa_token', ls('sa_role') === 'master']].forEach(function (a) {
    var pw = ls(a[1]); if (!pw || pw.indexOf('r1.') === 0) return;
    login(a[0], a[1], a[2], a[3]).then(function (j) {
      if (!j || a[0] !== 'sa_id' || !j.remember) return;
      window._statsAdminPw = j.remember; window._statsAdminToken = j.token;
      if (j.role === 'master') { window._statsMasterToken = 'master:' + ls('sa_id') + ':' + j.remember; ls('sa_master_token', window._statsMasterToken); }
    });
  });
  try { sessionStorage.removeItem('rk_master_pw'); } catch (e) {}
})();
