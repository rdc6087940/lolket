/* 📱 룽잉닷컴 앱 알림 설정 (전적 페이지 메뉴 → 🔔 알림 설정 · 앱으로 열었을 때만 보여요)
 *  - 알림은 기본으로 전부 꺼져 있어요. 켠 것만 보내요.
 *  - 본인 확인은 디스코드 로그인(dtoken) · 켜는 순간 이 기기의 알림 권한을 물어보고 구독해요
 *  - 서버: /push-key · /push-sub · /push-prefs · /push-test (worker.js)
 */
(function () {
  if (window.RGPush) return;
  var API = 'https://api.roonging.com';
  var standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  var supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  var S = { prefs: {}, devices: 0, key: null, busy: false };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function cid() { try { return typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''; } catch (e) { return ''; } }
  function cname() {
    var el = document.getElementById('mm-cname') || document.getElementById('server-name');
    var t = el ? (el.textContent || '').replace(/\s*전적\s*$/, '').trim() : '';
    return t && t !== '메뉴' && !/^[—\-–·\s]*$/.test(t) ? t : '이 커뮤니티';
  }
  function myId() { try { var u = (typeof _discordUser !== 'undefined' && _discordUser) || JSON.parse(sessionStorage.getItem('discord_user') || 'null'); return u ? String(u.id) : ''; } catch (e) { return ''; } }
  function dtoken() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken && j.user && String(j.user.id) === myId()) t = j.dtoken; } catch (e) {} }
    return t;
  }
  async function call(path, body) {
    var r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ dtoken: dtoken() }, body || {})) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.ok) { var e = new Error(j.error || ('오류 ' + r.status)); e.relogin = !!j.relogin; throw e; }
    return j;
  }
  function b64uToU8(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var r = atob(s), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }

  var ITEMS = [
    { k: 'new', ic: '🆕', t: function () { return esc(cname()) + ' 새 내전 모집'; }, d: '이 커뮤니티에 새 내전 모집이 열리면 알려 줘요' },
    { k: 'full', ic: '✅', t: function () { return '내 내전 인원 다 참'; }, d: '내가 참가한 내전 인원이 다 차면 알려 줘요' },
    { k: 'start', ic: '⚔️', t: function () { return '내 내전 시작'; }, d: '내가 참가한 내전이 시작되면 알려 줘요' },
    { k: 'pts', ic: '🪙', t: function () { return '포인트 받음'; }, d: '포인트를 송금받거나 지급받으면 알려 줘요' },
    { k: 'notice', ic: '📢', t: function () { return '룽잉닷컴 공지'; }, d: '중요한 공지가 올라오면 알려 줘요' },
  ];
  function isOn(k) { return k === 'new' ? !!(S.prefs.new && S.prefs.new[cid()]) : S.prefs[k] === true; }

  var css = '' +
    '.rgn-ov{position:fixed;inset:0;z-index:100050;background:rgba(4,6,12,.62);display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .25s}' +
    '.rgn-ov.on{opacity:1}' +
    '.rgn-sh{width:100%;max-width:480px;max-height:88vh;overflow-y:auto;margin:0 8px calc(8px + env(safe-area-inset-bottom,0px));border-radius:20px;background:#121823;border:1px solid rgba(255,255,255,.08);color:#E8ECF3;font:14px/1.5 "IBM Plex Sans KR",system-ui,-apple-system,sans-serif;padding:18px 16px 14px;transform:translateY(30px);transition:transform .35s cubic-bezier(.2,.9,.25,1.1);box-shadow:0 -10px 40px rgba(0,0,0,.45)}' +
    '.rgn-ov.on .rgn-sh{transform:none}' +
    '.rgn-hd{display:flex;align-items:center;gap:10px;margin-bottom:4px}.rgn-hd b{font-size:17px;flex:1}' +
    '.rgn-x{width:32px;height:32px;border-radius:50%;border:0;background:rgba(255,255,255,.07);color:#AEB6C4;font-size:18px;cursor:pointer}' +
    '.rgn-sub{font-size:12px;color:#8A93A3;margin-bottom:12px}' +
    '.rgn-it{display:flex;align-items:center;gap:12px;padding:12px 10px;border-radius:12px;background:rgba(255,255,255,.035);margin-bottom:6px}' +
    '.rgn-it .ic{font-size:20px;width:28px;text-align:center;flex-shrink:0}.rgn-it .tx{flex:1;min-width:0}.rgn-it .tx b{display:block;font-size:14px}.rgn-it .tx small{display:block;font-size:11.5px;color:#8A93A3}' +
    '.rgn-sw{position:relative;width:46px;height:26px;flex-shrink:0;border-radius:99px;border:0;background:#2A3242;cursor:pointer;transition:background .2s}' +
    '.rgn-sw i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.4)}' +
    '.rgn-sw.on{background:#2BD9C5}.rgn-sw.on i{transform:translateX(20px)}.rgn-sw:disabled{opacity:.5}' +
    '.rgn-note{font-size:12px;color:#AEB6C4;background:rgba(255,200,80,.08);border:1px solid rgba(255,200,80,.25);border-radius:10px;padding:9px 11px;margin-bottom:10px;line-height:1.6}' +
    '.rgn-ft{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:11.5px;color:#8A93A3}' +
    '.rgn-btn{height:38px;padding:0 14px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#E8ECF3;font-weight:600;font-size:13px;font-family:inherit;cursor:pointer}' +
    '.rgn-btn.pri{background:#5865F2;border-color:#5865F2;color:#fff}' +
    /* ⏰ 알림 받는 시간 */
    '.rgn-tw{margin:12px 0 6px;padding:12px;border-radius:14px;background:rgba(255,255,255,.035)}' +
    '.rgn-tw-h{display:flex;align-items:center;gap:12px}.rgn-tw-h .ic{font-size:20px;width:28px;text-align:center}.rgn-tw-h .tx{flex:1;min-width:0}.rgn-tw-h .tx b{display:block;font-size:14px}.rgn-tw-h .tx small{display:block;font-size:11.5px;color:#8A93A3}' +
    '.rgn-tw-b{display:flex;gap:14px;align-items:center;margin-top:12px}' +
    '.rgn-ring{flex:0 0 112px;width:112px;height:112px}.rgn-ring text{font:700 8.5px system-ui,sans-serif;fill:#6F7A8B}.rgn-ring .now{fill:#FFD166}' +
    '.rgn-tw-f{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}' +
    '.rgn-tw-f label{display:flex;align-items:center;gap:8px;font-size:12px;color:#AEB6C4;font-weight:700}' +
    '.rgn-tw-f label span{width:26px;flex-shrink:0}' +
    '.rgn-tw-f select{flex:1;min-width:0;height:36px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:#0C111A;color:#E8ECF3;font:600 13px inherit;font-family:inherit;padding:0 8px}' +
    '.rgn-tw-f select:disabled{opacity:.5}' +
    '.rgn-tw-sum{font-size:12.5px;line-height:1.5;color:#E8ECF3}.rgn-tw-sum em{font-style:normal;color:#2BD9C5;font-weight:800}.rgn-tw-sum small{display:block;color:#8A93A3;font-size:11px}' +
    '.rgn-tw-q{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}' +
    '.rgn-tw-q button{height:30px;padding:0 11px;border-radius:99px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#C9D1DC;font:600 12px inherit;font-family:inherit;cursor:pointer}' +
    '.rgn-tw-q button.on{border-color:#2BD9C5;color:#2BD9C5;background:rgba(43,217,197,.1)}.rgn-tw-q button:disabled{opacity:.5}' +
    '@media (max-width:360px){.rgn-ring{flex-basis:92px;width:92px;height:92px}}' +
    '@media (prefers-reduced-motion:reduce){.rgn-ov,.rgn-sh,.rgn-sw,.rgn-sw i{transition:none}}';
  function addCss() { if (document.getElementById('rgn-css')) return; var s = document.createElement('style'); s.id = 'rgn-css'; s.textContent = css; document.head.appendChild(s); }

  var ov = null;
  function close() { if (!ov) return; var o = ov; ov = null; o.classList.remove('on'); setTimeout(function () { o.remove(); }, 260); }
  function shell(inner) {
    addCss();
    if (!ov) {
      ov = document.createElement('div'); ov.className = 'rgn-ov';
      ov.addEventListener('click', function (e) { if (e.target === ov || (e.target.closest && e.target.closest('.rgn-x'))) close(); });
      document.body.appendChild(ov);
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (ov) ov.classList.add('on'); }); });
    }
    ov.innerHTML = '<div class="rgn-sh" role="dialog" aria-modal="true" aria-label="알림 설정"><div class="rgn-hd"><span style="font-size:20px">🔔</span><b>알림 설정</b><button type="button" class="rgn-x" aria-label="닫기">✕</button></div>' + inner + '</div>';
  }
  // ⏰ 알림 받는 시간 (분 · 한국 시간) — a > b 면 자정을 넘어 다음 날까지
  function tLabel(m) { m = ((m % 1440) + 1440) % 1440; var h = Math.floor(m / 60), mm = m % 60; return (h < 12 ? '오전 ' : '오후 ') + (h % 12 === 0 ? 12 : h % 12) + ':' + (mm < 10 ? '0' : '') + mm; }
  function tOpts(sel) { var h = ''; for (var m = 0; m < 1440; m += 30) h += '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + tLabel(m) + '</option>'; return h; }
  function winOf() { var w = S.prefs && S.prefs.win; return w && w.a !== w.b ? { a: +w.a, b: +w.b } : null; }
  var PRESETS = [['하루 종일', null], ['낮 10시 ~ 밤 8시', { a: 600, b: 1200 }], ['밤 8시 ~ 아침 6시', { a: 1200, b: 360 }], ['아침 8시 ~ 자정', { a: 480, b: 0 }]];
  function ring(w) {
    // 24시간 원: 켜진 시간만 칠해요 (자정을 넘으면 한 바퀴를 지나 이어져요)
    var R = 44, C = 56, L = 2 * Math.PI * R, arc = '';
    if (w) { var len = ((w.b - w.a) + 1440) % 1440; arc = '<circle cx="' + C + '" cy="' + C + '" r="' + R + '" fill="none" stroke="#2BD9C5" stroke-width="12" stroke-linecap="butt" stroke-dasharray="' + (L * len / 1440).toFixed(2) + ' ' + L.toFixed(2) + '" transform="rotate(' + (w.a / 1440 * 360 - 90).toFixed(2) + ' ' + C + ' ' + C + ')"/>'; }
    else arc = '<circle cx="' + C + '" cy="' + C + '" r="' + R + '" fill="none" stroke="#2BD9C5" stroke-width="12"/>';
    var d = new Date(Date.now() + 9 * 3600e3), nm = d.getUTCHours() * 60 + d.getUTCMinutes(), na = nm / 1440 * 2 * Math.PI - Math.PI / 2;
    var lab = [[0, '0시'], [6, '6시'], [12, '12시'], [18, '18시']].map(function (x) { var t = x[0] / 24 * 2 * Math.PI - Math.PI / 2, r = 27; return '<text x="' + (C + Math.cos(t) * r).toFixed(1) + '" y="' + (C + Math.sin(t) * r + 3).toFixed(1) + '" text-anchor="middle">' + x[1] + '</text>'; }).join('');
    return '<svg class="rgn-ring" viewBox="0 0 112 112" role="img" aria-label="알림 받는 시간 24시간 표시">' +
      '<circle cx="' + C + '" cy="' + C + '" r="' + R + '" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="12"/>' + arc + lab +
      '<circle class="now" cx="' + (C + Math.cos(na) * R).toFixed(1) + '" cy="' + (C + Math.sin(na) * R).toFixed(1) + '" r="4" stroke="#121823" stroke-width="2"><title>지금</title></circle></svg>';
  }
  function winHtml(dis) {
    var w = winOf(), a = w ? w.a : 600, b = w ? w.b : 1200, len = ((b - a) + 1440) % 1440, over = w && w.a > w.b;
    var sum = w ? '<em>' + tLabel(w.a) + '</em> 부터 <em>' + (over ? '다음 날 ' : '') + tLabel(w.b) + '</em> 까지<small>하루 ' + (len / 60) + '시간 · 이 시간 밖의 알림은 보내지 않아요</small>' : '<em>하루 종일</em> 알림을 받아요<small>시간을 정하면 그 시간에만 알림이 와요</small>';
    var q = PRESETS.map(function (p, i) { var on = p[1] ? (w && w.a === p[1].a && w.b === p[1].b) : !w; return '<button type="button" class="' + (on ? 'on' : '') + '" data-pi="' + i + '"' + dis + '>' + p[0] + '</button>'; }).join('');
    return '<div class="rgn-tw"><div class="rgn-tw-h"><span class="ic">⏰</span><div class="tx"><b>알림 받는 시간</b><small>켜 둔 알림을 이 시간에만 받아요 · 자정을 넘겨도 돼요</small></div>' +
      '<button type="button" class="rgn-sw' + (w ? ' on' : '') + '" id="rgn-tw-sw" role="switch" aria-checked="' + !!w + '" aria-label="알림 받는 시간 정하기"' + dis + '><i></i></button></div>' +
      '<div class="rgn-tw-b">' + ring(w) + '<div class="rgn-tw-f">' +
      '<label><span>시작</span><select id="rgn-tw-a"' + (w ? dis : ' disabled') + '>' + tOpts(a) + '</select></label>' +
      '<label><span>끝</span><select id="rgn-tw-b"' + (w ? dis : ' disabled') + '>' + tOpts(b) + '</select></label>' +
      '<div class="rgn-tw-sum">' + sum + '</div></div></div><div class="rgn-tw-q">' + q + '</div></div>';
  }
  async function setWin(w) {
    if (S.busy) return;
    if (w && w.a === w.b) { draw('⚠️ 시작과 끝 시간이 같을 수 없어요'); return; }
    var old = S.prefs.win; S.prefs.win = w; S.busy = true; draw();
    try { var j = await call('/push-prefs', { op: 'set', prefs: { win: w }, cid: cid() }); S.prefs = j.prefs || {}; S.busy = false; draw(); }
    catch (e) { S.prefs.win = old; S.busy = false; if (e.relogin) { needLogin(); return; } draw('⚠️ ' + esc(e.message)); }
  }
  function draw(msg) {
    var perm = supported ? Notification.permission : 'unsupported';
    var note = '';
    if (!supported) note = '이 기기에서는 앱 알림을 받을 수 없어요. 아이폰은 iOS 16.4 이상에서 <b>홈 화면에 추가한 앱</b>으로 열어야 해요.';
    else if (perm === 'denied') note = '이 기기에서 룽잉닷컴 알림이 <b>차단</b>돼 있어요. 휴대폰 <b>설정 → 알림 → 룽잉닷컴</b>에서 허용한 뒤 다시 켜 주세요.';
    else if (!S.key) note = '알림 기능을 준비하는 중이에요. 잠시 뒤 다시 열어 주세요.';
    var dis = (!supported || perm === 'denied' || !S.key || S.busy) ? ' disabled' : '';
    var rows = ITEMS.filter(function (it) { return it.k !== 'new' || cid(); }).map(function (it) {
      return '<div class="rgn-it"><span class="ic">' + it.ic + '</span><div class="tx"><b>' + it.t() + '</b><small>' + it.d + '</small></div>' +
        '<button type="button" class="rgn-sw' + (isOn(it.k) ? ' on' : '') + '" data-k="' + it.k + '" role="switch" aria-checked="' + isOn(it.k) + '"' + dis + '><i></i></button></div>';
    }).join('');
    shell('<div class="rgn-sub">켜 둔 알림만 이 휴대폰으로 보내 드려요 · 처음에는 모두 꺼져 있어요</div>' +
      (note ? '<div class="rgn-note">' + note + '</div>' : '') + (msg ? '<div class="rgn-note">' + msg + '</div>' : '') + rows +
      winHtml(dis) + '<div class="rgn-ft"><span style="flex:1">' + (S.devices ? '알림 받는 기기 ' + S.devices + '대' : '아직 알림 받는 기기가 없어요') + '</span>' +
      '<button type="button" class="rgn-btn" id="rgn-test"' + (S.devices && !S.busy ? '' : ' disabled') + '>테스트 알림</button></div>');
    ov.querySelectorAll('.rgn-sw[data-k]').forEach(function (b) { b.addEventListener('click', function () { toggle(b.getAttribute('data-k')); }); });
    var tb = ov.querySelector('#rgn-test'); if (tb) tb.addEventListener('click', test);
    var tsw = ov.querySelector('#rgn-tw-sw'); if (tsw) tsw.addEventListener('click', function () { setWin(winOf() ? null : { a: +ov.querySelector('#rgn-tw-a').value, b: +ov.querySelector('#rgn-tw-b').value }); });
    ['#rgn-tw-a', '#rgn-tw-b'].forEach(function (id) { var el = ov.querySelector(id); if (el) el.addEventListener('change', function () { setWin({ a: +ov.querySelector('#rgn-tw-a').value, b: +ov.querySelector('#rgn-tw-b').value }); }); });
    ov.querySelectorAll('.rgn-tw-q button').forEach(function (b) { b.addEventListener('click', function () { var p = PRESETS[+b.getAttribute('data-pi')]; setWin(p[1] ? { a: p[1].a, b: p[1].b } : null); }); });
  }
  function needLogin() {
    shell('<div class="rgn-sub">알림을 받을 사람을 확인해야 해서 디스코드 로그인이 필요해요.</div>' +
      '<button type="button" class="rgn-btn pri" id="rgn-login" style="width:100%">디스코드로 로그인</button>');
    ov.querySelector('#rgn-login').addEventListener('click', function () { close(); try { discordHeaderLogin(); } catch (e) {} });
  }
  async function ensureSub() {
    var reg = await navigator.serviceWorker.ready;
    var sub = await reg.pushManager.getSubscription();
    if (!sub) {
      var p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (p !== 'granted') throw new Error(p === 'denied' ? '알림이 차단됐어요. 휴대폰 설정에서 룽잉닷컴 알림을 허용해 주세요' : '알림 권한을 허용해야 받을 수 있어요');
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8(S.key) });
    }
    await call('/push-sub', { sub: sub.toJSON(), ua: (navigator.userAgent || '').replace(/^.*?\(([^;)]+).*$/, '$1') });
    return sub;
  }
  async function toggle(k) {
    if (S.busy) return;
    var on = !isOn(k);
    S.busy = true; draw();
    try {
      if (on) await ensureSub();
      var p = {}; p[k] = on;
      var j = await call('/push-prefs', { op: 'set', prefs: p, cid: cid() });
      S.prefs = j.prefs || {};
      var g = await call('/push-prefs', { op: 'get' }); S.devices = g.devices || 0;
      S.busy = false; draw();
    } catch (e) {
      S.busy = false;
      if (e.relogin) { needLogin(); return; }
      draw('⚠️ ' + esc(e.message));
    }
  }
  async function test() {
    if (S.busy) return;
    S.busy = true; draw();
    try { var j = await call('/push-test', {}); S.busy = false; draw(j.sent ? '✅ 테스트 알림을 보냈어요. 잠시 뒤 휴대폰 알림을 확인해 주세요' : '알림을 보내지 못했어요. 알림을 한 번 껐다 켜 주세요'); }
    catch (e) { S.busy = false; draw('⚠️ ' + esc(e.message)); }
  }
  async function open() {
    if (!myId() || !dtoken()) { needLogin(); return; }
    shell('<div class="rgn-sub">불러오는 중…</div>');
    try {
      var k = await fetch(API + '/push-key').then(function (r) { return r.json(); }).catch(function () { return {}; });
      S.key = k && k.key || null;
      var j = await call('/push-prefs', { op: 'get' });
      S.prefs = j.prefs || {}; S.devices = j.devices || 0;
      // 이미 허용한 기기면 구독 정보를 새로 맞춰 둬요 (브라우저가 바꿨을 수 있어서)
      if (supported && S.key && Notification.permission === 'granted') { try { await ensureSub(); var g = await call('/push-prefs', { op: 'get' }); S.devices = g.devices || 0; } catch (e) {} }
      draw();
    } catch (e) {
      if (e.relogin) { needLogin(); return; }
      shell('<div class="rgn-note">⚠️ ' + esc(e.message) + '</div>');
    }
  }
  window.RGPush = { open: open, standalone: standalone };
  // 앱으로 열었을 때만 메뉴에 '알림 설정'을 보여 줘요
  function showMenu() { if (!standalone) return; document.querySelectorAll('[data-rg-push]').forEach(function (el) { el.style.display = ''; }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showMenu); else showMenu();
})();
