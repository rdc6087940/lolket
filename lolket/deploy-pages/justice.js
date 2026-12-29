/* ══ ⚖️ 사법부 — 커뮤니티 주의 · 경고 · 추방 관리 (court.html) ══
 *  보기: 마스터 · 사법 관리자 · 커뮤니티 설정의 '사법부 조회 역할'을 가진 디스코드 유저
 *  관리: 마스터 · 사법 관리자 — 모든 계산과 권한 확인은 서버(/justice)가 해요
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com';
  var CSS = [
    ".jc,.jc *,.jc-ov,.jc-ov *{box-sizing:border-box}",
    ".jc{max-width:1180px;margin:0 auto;padding:18px 18px 80px;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3}",
    ".jc-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}.jc-top h1{margin:0;font-size:20px;font-weight:800}.jc-top h1 em{font-style:normal;font-size:13px;color:#A78BFA;margin-left:6px}.jc-top .sp{flex:1}",
    ".jc-b{height:34px;padding:0 13px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap}.jc-b:hover{border-color:rgba(167,139,250,.55);color:#E4DBFF}.jc-b:disabled{opacity:.45;cursor:default}",
    ".jc-b.pri{background:linear-gradient(135deg,#8B5CF6,#6D28D9);border:0;color:#fff}.jc-b.dn{border-color:rgba(255,107,107,.45);color:#FF9A9A}.jc-b.ok{border-color:rgba(91,227,139,.45);color:#7FF0A8}.jc-b.sm{height:28px;padding:0 10px;font-size:11.5px}",
    ".jc-tabs{display:flex;gap:4px;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:14px;overflow-x:auto}.jc-tabs button{height:38px;padding:0 14px;border:0;border-bottom:2px solid transparent;background:none;color:#8B95A3;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap}.jc-tabs button.on{color:#E4DBFF;border-bottom-color:#8B5CF6}",
    ".jc-kpi{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin-bottom:12px}.jc-k{padding:12px 14px;border-radius:12px;background:#0E151D;border:1px solid rgba(255,255,255,.07);cursor:pointer;text-align:left;font-family:inherit;color:inherit}.jc-k.on{border-color:rgba(167,139,250,.6);background:rgba(139,92,246,.1)}.jc-k small{display:block;font-size:11px;color:#8B95A3;font-weight:700}.jc-k b{font-size:22px;font-weight:900}",
    ".jc-c{background:#0E151D;border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:16px 18px;margin-bottom:12px}.jc-c h3{margin:0 0 4px;font-size:14.5px;font-weight:800}.jc-c > p{margin:0 0 12px;font-size:12px;color:#8B95A3;line-height:1.6}",
    ".jc-in{height:36px;border-radius:8px;border:1px solid rgba(255,255,255,.13);background:#0A1017;color:#E8EDF3;padding:0 11px;font-family:inherit;font-size:13px;outline:none;width:100%}.jc-in:focus{border-color:#8B5CF6}textarea.jc-in{height:auto;min-height:70px;padding:9px 11px;resize:vertical;line-height:1.55}",
    ".jc-row{display:grid;grid-template-columns:minmax(180px,1.4fr) 1fr 1fr 1.2fr 90px;gap:10px;align-items:center;padding:11px 12px;border-bottom:1px solid rgba(255,255,255,.05);cursor:pointer}.jc-row:hover{background:rgba(139,92,246,.06)}.jc-row.h{cursor:default;font-size:11px;color:#6B7684;font-weight:800;padding:6px 12px}.jc-row.h:hover{background:none}",
    ".jc-nm b{display:block;font-size:13.5px}.jc-nm small{font-size:11px;color:#7A8594}",
    ".jc-bd{display:inline-flex;align-items:center;gap:3px;padding:2px 9px;border-radius:12px;font-size:11.5px;font-weight:800;white-space:nowrap;margin:1px 3px 1px 0}",
    ".jc-bd.c{background:rgba(240,178,50,.12);color:#F5C86A;border:1px solid rgba(240,178,50,.35)}.jc-bd.w{background:rgba(224,80,80,.12);color:#FF9A9A;border:1px solid rgba(224,80,80,.4)}.jc-bd.z{background:rgba(255,255,255,.04);color:#6B7684;border:1px solid rgba(255,255,255,.08)}.jc-bd.mb{background:rgba(155,89,182,.14);color:#D3A6F0;border:1px solid rgba(155,89,182,.45)}",
    ".jc-st{display:inline-block;padding:3px 10px;border-radius:12px;font-size:11.5px;font-weight:800}.jc-st.clean{background:rgba(91,227,139,.1);color:#7FF0A8}.jc-st.active{background:rgba(240,178,50,.12);color:#F5C86A}.jc-st.ready{background:rgba(255,107,107,.16);color:#FF8A8A;animation:jcPulse 1.6s ease infinite}.jc-st.banned{background:#3B0D0D;color:#FF6B6B;border:1px solid rgba(255,107,107,.5)}",
    "@keyframes jcPulse{50%{box-shadow:0 0 0 4px rgba(255,107,107,.12)}}@media (prefers-reduced-motion:reduce){.jc-st.ready{animation:none}}",
    ".jc-g{font-size:11.5px;color:#A3ACBA;line-height:1.5}.jc-dim{color:#6B7684}.jc-p{color:#7FF0A8}.jc-m{color:#FF9A9A}",
    ".jc-chips{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px}",
    ".jc-empty{padding:36px 10px;text-align:center;color:#8B95A3;font-size:13px;line-height:1.7}",
    ".jc-ov{position:fixed;inset:0;z-index:9000;background:rgba(2,5,9,.75);backdrop-filter:blur(3px);display:flex;align-items:flex-start;justify-content:center;padding:40px 14px;overflow-y:auto}",
    ".jc-md{width:min(760px,100%);background:#0E151D;border:1px solid rgba(167,139,250,.3);border-radius:16px;padding:20px 22px;box-shadow:0 24px 60px rgba(0,0,0,.6);animation:jcIn .25s cubic-bezier(.2,.8,.2,1) both}@keyframes jcIn{from{opacity:0;transform:translateY(12px)}}",
    ".jc-md h2{margin:0;font-size:18px}.jc-md .x{margin-left:auto;background:none;border:0;color:#8B95A3;font-size:22px;cursor:pointer}",
    ".jc-pen{padding:11px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.07);background:#0A1017;margin-bottom:7px}.jc-pen.off{opacity:.55}.jc-pen .hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.jc-pen .hd .sp{flex:1}.jc-pen .bd{font-size:12.5px;line-height:1.6;margin-top:6px;white-space:pre-wrap;word-break:break-word}.jc-pen small{font-size:11px;color:#7A8594}",
    ".jc-tl{border-left:2px solid rgba(167,139,250,.25);margin-left:6px;padding-left:14px}.jc-tl div{position:relative;padding:5px 0;font-size:12px;line-height:1.5}.jc-tl div::before{content:'';position:absolute;left:-19px;top:11px;width:8px;height:8px;border-radius:50%;background:#8B5CF6}.jc-tl div.rs::before{background:#3A4352}.jc-tl small{color:#7A8594;margin-right:6px}",
    ".jc-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}.jc-f label{display:flex;flex-direction:column;gap:5px;font-size:11.5px;font-weight:700;color:#A3ACBA}.jc-f label small{font-weight:500;color:#6B7684}",
    ".jc-seg{display:flex;gap:4px;padding:3px;border-radius:10px;background:#0A1017;border:1px solid rgba(255,255,255,.07);margin-bottom:10px;flex-wrap:wrap}.jc-seg button{flex:1;min-width:110px;height:32px;border:0;border-radius:8px;background:none;color:#8B95A3;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer}.jc-seg button.on{background:rgba(139,92,246,.18);color:#E4DBFF}",
    ".jc-res{display:flex;flex-direction:column;gap:4px;max-height:240px;overflow-y:auto;margin-top:8px}.jc-res button{display:flex;align-items:center;gap:8px;text-align:left;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.06);background:#0A1017;color:#E8EDF3;font-family:inherit;font-size:12.5px;cursor:pointer}.jc-res button:hover{border-color:rgba(167,139,250,.45)}",
    ".jc-tgt{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;border:1px solid rgba(167,139,250,.4);background:rgba(139,92,246,.08);margin-top:10px}",
    ".jc-kind{display:flex;gap:8px}.jc-kind button{flex:1;height:52px;border-radius:12px;border:2px solid rgba(255,255,255,.08);background:#0A1017;color:#C9D1DC;font-family:inherit;font-size:15px;font-weight:900;cursor:pointer}.jc-kind button.c.on{border-color:#F0B232;background:rgba(240,178,50,.1);color:#F5C86A}.jc-kind button.w.on{border-color:#E05050;background:rgba(224,80,80,.1);color:#FF9A9A}.jc-kind button.mb.on{border-color:#9B59B6;background:rgba(155,89,182,.12);color:#D3A6F0}.jc-kind button.eb.on{border-color:#1ABC9C;background:rgba(26,188,156,.1);color:#7FE0C8}.jc-kind{flex-wrap:wrap}.jc-kind button{min-width:118px}.jc-kind button.jb.on{border-color:#E6A23C;background:rgba(230,162,60,.1);color:#F5CB86}.jc-bd.jb{background:rgba(230,162,60,.12);color:#F5CB86;border:1px solid rgba(230,162,60,.42)}.jc-mbd.jb{background:rgba(230,162,60,.06);border-color:rgba(230,162,60,.3)}.jc-mbd.jb #jc-mbend b{color:#F5CB86}.jc-mbd.jb .jc-mbq .jc-b.on{border-color:#E6A23C;color:#F5CB86;background:rgba(230,162,60,.12)}.jc-bd.eb{background:rgba(26,188,156,.12);color:#7FE0C8;border:1px solid rgba(26,188,156,.42)}.jc-mbd.eb{background:rgba(26,188,156,.06);border-color:rgba(26,188,156,.3)}.jc-mbd.eb #jc-mbend b{color:#7FE0C8}.jc-mbd.eb .jc-mbq .jc-b.on{border-color:#1ABC9C;color:#7FE0C8;background:rgba(26,188,156,.12)}"
    ,".jc-mbd{margin:0 0 12px;padding:12px 14px;border-radius:12px;background:rgba(155,89,182,.07);border:1px solid rgba(155,89,182,.3);display:flex;flex-direction:column;gap:8px}.jc-mbd label{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px;font-weight:800}.jc-mbd label span{display:flex;align-items:center;gap:6px;font-weight:700}.jc-mbd .jc-in{width:90px;text-align:center}"
    ,".jc-mbq{display:flex;gap:6px;flex-wrap:wrap}.jc-mbq .jc-b.on{border-color:#9B59B6;color:#D3A6F0;background:rgba(155,89,182,.14)}#jc-mbend b{color:#D3A6F0}",
    ".jc-refs{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.jc-refs span{display:inline-flex;gap:5px;align-items:center;padding:3px 9px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);font-size:11.5px}.jc-refs span button{background:none;border:0;color:#FF9A9A;cursor:pointer;padding:0}",
    ".jc-t{width:100%;border-collapse:collapse;font-size:12px}.jc-t th{text-align:left;color:#6B7684;font-weight:800;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.07);white-space:nowrap}.jc-t td{padding:8px;border-bottom:1px solid rgba(255,255,255,.04);vertical-align:top}",
    ".jc-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9900;padding:10px 16px;border-radius:10px;background:#0E151D;border:1px solid rgba(167,139,250,.5);color:#E4DBFF;font-size:13px;font-weight:800;font-family:'IBM Plex Sans KR',sans-serif;max-width:90vw}",
    ".jc-load{padding:50px 0;text-align:center;color:#A78BFA;font-size:13px;font-weight:700}.jc-load i{display:inline-block;width:30px;height:30px;border-radius:50%;border:3px solid rgba(167,139,250,.2);border-top-color:#A78BFA;animation:jcSpin .8s linear infinite;margin-bottom:10px}@keyframes jcSpin{to{transform:rotate(360deg)}}",
    "@media(max-width:760px){.jc-kpi{grid-template-columns:repeat(3,1fr)}.jc-row{grid-template-columns:1fr 1fr;row-gap:4px}.jc-row.h{display:none}.jc-row > :nth-child(4),.jc-row > :nth-child(5){font-size:11px}}"
  ].join('\n');
  if (!document.getElementById('jc-css')) { var st = document.createElement('style'); st.id = 'jc-css'; st.textContent = CSS; document.head.appendChild(st); }

  var J = { cid: '', me: null, cfg: null, list: null, filt: 'all', q: '', tab: 'list', log: [], logMore: false, admins: null, g: null };
  var ST = { clean: '클린', active: '처분 중', ready: '추방 조건 충족', banned: '추방' };
  var KO = { c: '주의', w: '경고', mb: '내전 금지', eb: '경제활동 금지', jb: '임티부 활동 중지' };
  var KI = { c: '⚠️ 주의', w: '🚨 경고', mb: '🚫 내전 금지', eb: '💸 경제활동 금지', jb: '🧑‍⚖️ 임티부 활동 중지' };
  var TIMED = { mb: 1, eb: 1, jb: 1 };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dt(t, y) { if (!t) return '-'; var d = new Date(t); return (y ? d.getFullYear() + '.' : '') + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function toast(m) { var d = document.createElement('div'); d.className = 'jc-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function tok() { try { return localStorage.getItem('injeong_session_token') || ''; } catch (e) { return ''; } }
  function dtok() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken) t = j.dtoken; } catch (e) {} }
    return t;
  }
  async function post(b) {
    var r = await fetch(API + '/justice', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok() }, body: JSON.stringify(Object.assign({ cid: J.cid, token: tok(), dtoken: dtok() }, b)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { var er = new Error(j.error || ('오류 ' + r.status)); er.j = j; throw er; }
    return j;
  }
  function root() { return document.getElementById('jc-root'); }
  function nm(u) { return u.riotName ? esc(u.riotName) + '<span class="jc-dim">#' + esc(u.riotTag) + '</span>' : '<span class="jc-dim">소환사 연동 없음</span>'; }
  function badges(u) { return '<span class="jc-bd ' + (u.c ? 'c' : 'z') + '">⚠️ 주의 ' + u.c + '/' + u.cToW + '</span><span class="jc-bd ' + (u.w ? 'w' : 'z') + '">🚨 경고 ' + u.w + '/' + u.wToB + '</span>' + (u.mbUntil > Date.now() ? '<span class="jc-bd mb" title="이 기간에는 디스코드에서 내전에 참가할 수 없어요">🚫 내전 금지 ~' + dt(u.mbUntil) + '</span>' : '') + (u.ebUntil > Date.now() ? '<span class="jc-bd eb" title="이 기간에는 송금 · 상점 구매 · 지갑 업그레이드 · 카지노를 할 수 없고, 보상은 끝난 뒤 지급돼요">💸 경제활동 금지 ~' + dt(u.ebUntil) + '</span>' : '') + (u.jbUntil > Date.now() ? '<span class="jc-bd jb" title="이 기간에는 임시티어부 배심원으로 토의를 보거나 의견을 낼 수 없어요">🧑‍⚖️ 임티부 활동 중지 ~' + dt(u.jbUntil) + '</span>' : ''); }
  function games(u) {
    if (u.st === 'banned') return '<span class="jc-dim">추방 · 계산 멈춤</span>';
    if (!u.anchor) return '<span class="jc-dim">' + (u.c + u.w ? '판수 차감 대상 없음' : '-') + '</span>';
    return '쌓인 <b>' + u.avail + '판</b> · 다음 차감까지 <b>' + Math.max(0, u.nextCost - u.avail) + '판</b><br><span class="jc-dim">' + dt(u.anchor) + '부터 셈</span>';
  }

  // ══ 첫 화면 ══
  async function boot() {
    root().innerHTML = '<div class="jc"><div class="jc-load"><i></i><br>사법부 여는 중…</div></div>';
    try { J.me = await post({ op: 'me' }); } catch (e) { root().innerHTML = '<div class="jc"><div class="jc-empty">⚠️ ' + esc(e.message) + '</div></div>'; return; }
    if (J.me.cname) { document.title = '사법부 · ' + J.me.cname; try { localStorage.setItem('pt_cname_' + J.cid, J.me.cname); } catch (e) {} }
    if (!J.me.canView) return gate();
    J.cfg = J.me.cfg;
    await loadList();
  }
  function gate() {
    var m = J.me, h = '<div class="jc"><div class="jc-c" style="max-width:520px;margin:60px auto;text-align:center;padding:30px 24px"><div style="font-size:40px">⚖️</div><h3 style="font-size:18px;margin:8px 0">' + esc(m.cname || '') + ' 사법부</h3>';
    if (m.why === 'login') h += '<p style="font-size:13px;line-height:1.7;color:#A3ACBA">사법부는 <b>조회 역할을 받은 디스코드 유저</b>와 사법 관리자만 볼 수 있어요.<br>디스코드로 로그인하면 역할을 확인해요.</p><button class="jc-b pri" style="height:42px;padding:0 22px" onclick="jcLogin()">디스코드로 로그인</button>';
    else h += '<p style="font-size:13px;line-height:1.7;color:#A3ACBA">' + (m.discord ? '<b>' + esc(m.discord.name || m.discord.did) + '</b> 디스코드 계정에 ' : '') + '사법부를 볼 수 있는 역할이 없어요.<br>커뮤니티 운영진에게 문의해 주세요.</p>' + (m.discord ? '<button class="jc-b" onclick="jcLogin()">다른 디스코드 계정으로 로그인</button>' : '<button class="jc-b pri" onclick="jcLogin()">디스코드로 로그인</button>');
    root().innerHTML = h + '<div style="margin-top:14px"><a href="/" style="color:#A78BFA;font-size:12px">룽잉닷컴 홈으로</a></div></div></div>';
  }
  // 디스코드 로그인은 홈의 로그인 흐름을 써요 (끝나면 이 페이지로 돌아와요)
  window.jcLogin = async function () {
    try {
      var a = new Uint8Array(24); crypto.getRandomValues(a); var n = Array.from(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      var r = await fetch(API + '/discord-oauth-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ communityId: null, puuId: null, redirectUri: location.origin + '/', nonce: n }) });
      var j = await r.json(); if (!j.ok || !j.url) throw new Error(j.error || '로그인 주소를 만들지 못했어요');
      localStorage.setItem('rg_dc_login_pending', JSON.stringify({ n: n, ts: Date.now() }));
      localStorage.setItem('rg_after_login', JSON.stringify({ url: location.href, ts: Date.now() }));
      location.href = j.url;
    } catch (e) { toast('디스코드 로그인 오류: ' + e.message); }
  };
  async function loadList() {
    try { var j = await post({ op: 'list' }); J.list = j.list; J.cfg = j.cfg; J.manage = j.canManage; J.grant = j.canGrant || j.canManage; } catch (e) { toast(e.message); J.list = J.list || []; }
    render();
  }
  window.jcReload = function () { J.list = null; render(); loadList(); };
  window.jcTab = function (t) { J.tab = t; render(); if (t === 'log') loadLog(true); if (t === 'set' && J.me.isMaster && !J.admins) loadAdmins(); };
  window.jcFilt = function (f) { J.filt = f; render(); };
  window.jcQ = function (v) { J.q = v; var b = document.getElementById('jc-rows'); if (b) b.innerHTML = rows(); };

  function render() {
    var m = J.me, L = J.list, man = J.manage, gr = J.grant;
    var cnt = { all: 0, active: 0, ready: 0, banned: 0, clean: 0 }; (L || []).forEach(function (u) { cnt.all++; cnt[u.st] = (cnt[u.st] || 0) + 1; });
    var tabs = [['list', '📋 현황']].concat(gr ? [['grant', '➕ 처분 등록']] : [], man ? [['log', '📜 관리 로그'], ['set', '⚙️ 설정']] : []);
    var h = '<div class="jc"><div class="jc-top"><h1>⚖️ 사법부<em>' + esc(m.cname || '') + '</em></h1><span class="sp"></span>' +
      (man ? '<button class="jc-b" id="jc-upall" onclick="jcUpdateAll(this)">🔄 전체 업데이트</button>' : '') +
      '<button class="jc-b" onclick="jcReload()">↻ 새로고침</button>' +
      (m.discord ? '<span class="jc-g">🎮 ' + esc(m.discord.name || m.discord.did) + '</span>' : '') + '</div>' +
      '<div class="jc-tabs">' + tabs.map(function (t) { return '<button class="' + (J.tab === t[0] ? 'on' : '') + '" onclick="jcTab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>';
    if (J.tab === 'grant' && gr) h += grantHtml();
    else if (J.tab === 'log' && man) h += logHtml();
    else if (J.tab === 'set' && man) h += setHtml();
    else {
      if (!L) h += '<div class="jc-load"><i></i><br>불러오는 중…</div>';
      else {
        h += '<div class="jc-kpi">' + [['all', '전체 기록'], ['active', '처분 중'], ['ready', '추방 조건 충족'], ['banned', '추방'], ['clean', '클린']].map(function (k) { return '<button class="jc-k' + (J.filt === k[0] ? ' on' : '') + '" onclick="jcFilt(\'' + k[0] + '\')"><small>' + k[1] + '</small><b' + (k[0] === 'ready' && cnt.ready ? ' class="jc-m"' : '') + '>' + (cnt[k[0]] || 0) + '</b></button>'; }).join('') + '</div>' +
          '<div class="jc-c" style="padding:12px 6px 6px"><div style="padding:0 8px 10px"><input class="jc-in" placeholder="소환사 · 디스코드 이름 · 디스코드 ID 찾기" value="' + esc(J.q) + '" oninput="jcQ(this.value)"></div>' +
          '<div class="jc-row h"><span>유저</span><span>주의 · 경고</span><span>상태</span><span>판수</span><span>업데이트</span></div><div id="jc-rows">' + rows() + '</div></div>' +
          '<div class="jc-g" style="padding:0 4px">기준 · 주의 <b>' + J.cfg.cToW + '회</b> → 경고 · 경고 <b>' + J.cfg.wToB + '회</b> → 추방 조건 · 판수 차감 주의 ' + (J.cfg.gC ? J.cfg.gC + '판' : '없음') + ' / 경고 ' + (J.cfg.gW ? J.cfg.gW + '판' : '없음') + ' · 자동 소멸 주의 ' + (J.cfg.dC ? J.cfg.dC + '일' : '없음') + ' / 경고 ' + (J.cfg.dW ? J.cfg.dW + '일' : '없음') + '</div>';
      }
    }
    root().innerHTML = h + '</div>';
  }
  function rows() {
    var q = String(J.q || '').trim().toLowerCase();
    var R = { ready: 0, banned: 1, active: 2, clean: 3 };
    var L = (J.list || []).filter(function (u) { return (J.filt === 'all' || u.st === J.filt) && (!q || (u.riotName + '#' + u.riotTag + ' ' + u.dn + ' ' + u.did).toLowerCase().indexOf(q) >= 0); })
      .sort(function (a, b) { return (R[a.st] - R[b.st]) || (b.w - a.w) || (b.c - a.c) || (b.last - a.last); });
    if (!L.length) return '<div class="jc-empty">' + ((J.list || []).length ? '조건에 맞는 유저가 없어요' : '아직 사법부 기록이 없어요') + '</div>';
    return L.map(function (u) {
      return '<div class="jc-row" onclick="jcUser(\'' + u.did + '\')"><div class="jc-nm"><b>' + nm(u) + '</b><small>🎮 ' + esc(u.dn || u.did) + (u.bans ? ' · 추방 이력 ' + u.bans + '회' : '') + '</small></div>' +
        '<div>' + badges(u) + '</div><div><span class="jc-st ' + u.st + '">' + ST[u.st] + '</span></div><div class="jc-g">' + games(u) + '</div><div class="jc-g jc-dim">' + (u.upAt ? dt(u.upAt) : '-') + '</div></div>';
    }).join('');
  }
  window.jcUpdateAll = async function (btn) {
    btn.disabled = true; btn.textContent = '업데이트 중…';
    try { var j = await post({ op: 'update' }); toast('전체 ' + j.n + '명 업데이트 · 바뀐 처분 ' + j.changed + '건'); await loadList(); }
    catch (e) { toast(e.message); btn.disabled = false; btn.textContent = '🔄 전체 업데이트'; }
  };

  // ══ 유저 상세 (현재 처분 · 범죄 이력) ══
  window.jcUser = async function (did) {
    var ov = document.getElementById('jc-ov'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'jc-ov'; ov.className = 'jc-ov'; ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    ov.innerHTML = '<div class="jc-md"><div class="jc-load"><i></i><br>범죄 이력 불러오는 중…</div></div>'; document.body.appendChild(ov);
    try { var j = await post({ op: 'user', did: did }); J.cur = j; drawUser(); } catch (e) { ov.remove(); toast(e.message); }
  };
  function drawUser() {
    var ov = document.getElementById('jc-ov'); if (!ov || !J.cur) return;
    var u = J.cur.user, man = J.cur.canManage, gr = J.cur.canGrant || man, cfg = J.cur.cfg, H = J.cur.hist || [];
    var on = u.pens.filter(function (p) { return p.st === 'on'; }), off = u.pens.filter(function (p) { return p.st !== 'on'; });
    var WHY = { games: '내전 판수', expire: '기간 소멸', admin: '관리자 차감', convert: '경고로 전환', ban: '추방' };
    var pen = function (p) {
      var d = TIMED[p.k] ? 0 : p.k === 'w' ? cfg.dW : cfg.dC;
      var refs = (p.refs || []).map(function (r) { return esc(r.name || r.text || ''); }).filter(Boolean).join(', ');
      return '<div class="jc-pen' + (p.st === 'on' ? '' : ' off') + '"><div class="hd"><span class="jc-bd ' + p.k + '">' + KI[p.k] + '</span><small>' + dt(p.t, 1) + ' · 처리 ' + esc(p.by || '-') + (TIMED[p.k] ? ' · <b>' + (p.days ? p.days + '일 · ' : '') + dt(p.until, 1) + '까지</b> ' + (p.k === 'eb' ? '송금 · 구매 · 카지노 · 업그레이드 불가 (보상은 끝난 뒤 지급)' : p.k === 'jb' ? '임시티어부 배심원 활동 불가' : '내전 참가 불가') : p.noG ? ' · 판수 차감 없음' : '') + (p.st === 'on' && d ? ' · ' + dt(p.t + d * 864e5) + ' 소멸 예정' : '') + '</small><span class="sp"></span>' +
        (p.st === 'on' ? (man && u.st !== 'banned' ? '<button class="jc-b sm ok" onclick="jcRemove(\'' + p.id + '\')">차감</button>' : '') : '<small class="jc-p">✅ 차감 · ' + (WHY[p.offWhy] || p.offWhy || '') + ' · ' + dt(p.offAt) + (p.offBy ? ' · ' + esc(p.offBy) : '') + (p.offMemo ? ' · ' + esc(p.offMemo) : '') + '</small>') + '</div>' +
        '<div class="bd"><b>사유</b> ' + esc(p.why || '-') + (p.inc ? '\n<b>사건</b> ' + esc(p.inc) : '') + (refs ? '\n<b>관련</b> ' + refs : '') + '</div></div>';
    };
    ov.innerHTML = '<div class="jc-md"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2>' + nm(u) + '</h2><span class="jc-st ' + u.st + '">' + ST[u.st] + '</span><button class="x" onclick="document.getElementById(\'jc-ov\').remove()">✕</button></div>' +
      '<div class="jc-g" style="margin:6px 0 12px">🎮 ' + esc(u.dn || '-') + ' · 디스코드 ID ' + esc(u.did) + (u.puuid ? '<br>PUUID <span class="jc-dim" style="word-break:break-all">' + esc(u.puuid) + '</span>' : '') + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">' + badges(u) + '<span class="jc-g">' + games(u) + '</span></div>' +
      (u.st === 'banned' && u.ban ? '<div class="jc-pen" style="border-color:rgba(255,107,107,.5)"><b class="jc-m">⛔ 추방</b> <small>' + dt(u.ban.t, 1) + ' · ' + esc(u.ban.by) + '</small><div class="bd">' + esc(u.ban.m || '') + '</div></div>' : '') +
      (man ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">' +
        '<button class="jc-b sm" onclick="jcUpOne(this)">🔄 업데이트</button>' +
        (u.st !== 'banned' ? '<button class="jc-b sm" onclick="jcGrantFor()">➕ 처분 주기</button><button class="jc-b sm dn" onclick="jcBan()">' + (u.st === 'ready' ? '⛔ 추방 (조건 충족)' : '⛔ 추방 (직권)') + '</button>' : '<button class="jc-b sm ok" onclick="jcPardon()">🕊️ 특사 (추방 취소)</button>') +
        (!u.riotName ? '<button class="jc-b sm" onclick="jcLinkAsk()">🔗 소환사 연결</button>' : '') + '</div>' : (gr && u.st !== 'banned' ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px"><button class="jc-b sm" onclick="jcGrantFor()">➕ 처분 주기</button>' + (!u.riotName ? '<button class="jc-b sm" onclick="jcLinkAsk()">🔗 소환사 연결</button>' : '') + '</div>' : '')) +
      '<h3 style="font-size:13.5px;margin:4px 0 8px">지금 받은 처분 ' + on.length + '개</h3>' + (on.length ? on.map(pen).join('') : '<div class="jc-g jc-dim" style="margin-bottom:10px">없어요</div>') +
      (off.length ? '<details style="margin:6px 0 12px"><summary class="jc-g" style="cursor:pointer">차감된 처분 ' + off.length + '개</summary><div style="margin-top:8px">' + off.map(pen).join('') + '</div></details>' : '') +
      '<h3 style="font-size:13.5px;margin:12px 0 8px">📜 범죄 이력</h3><div class="jc-tl">' + (H.length ? H.map(function (h) { return '<div class="' + (h.k === 'reset' ? 'rs jc-dim' : '') + '"><small>' + dt(h.t, 1) + '</small>' + esc(h.m || h.k) + ' <span class="jc-dim">· ' + esc(h.by || '') + '</span></div>'; }).join('') : '<div class="jc-dim">이력이 없어요</div>') + '</div></div>';
  }
  async function refreshCur(j) { if (j && j.user) toast('반영했어요'); try { J.cur = await post({ op: 'user', did: J.cur.user.did }); drawUser(); } catch (e) {} loadList(); }
  window.jcUpOne = async function (btn) { btn.disabled = true; try { var j = await post({ op: 'update', did: J.cur.user.did }); toast(j.changed ? '업데이트 · 바뀐 처분 ' + j.changed + '건' : '업데이트 · 바뀐 것은 없어요'); refreshCur(); } catch (e) { toast(e.message); btn.disabled = false; } };
  window.jcRemove = async function (pid) {
    var memo = prompt('차감 사유를 적어 주세요 (로그에 남아요)'); if (memo == null) return; memo = memo.trim(); if (!memo) return toast('사유를 적어 주세요');
    try { await post({ op: 'remove', did: J.cur.user.did, pid: pid, memo: memo }); toast('차감했어요'); refreshCur(); } catch (e) { toast(e.message); }
  };
  window.jcBan = async function () {
    var u = J.cur.user, memo = prompt((u.st === 'ready' ? '추방 조건을 충족한 유저예요.\n' : '추방 조건을 충족하지 않았지만 직권으로 추방해요.\n') + '추방 사유를 적어 주세요 (디스코드 · 롤 puuid 가 영구 보관돼요)'); if (memo == null) return; memo = memo.trim(); if (!memo) return toast('사유를 적어 주세요');
    try { await post({ op: 'ban', did: u.did, memo: memo }); toast('추방 처리했어요'); refreshCur(); } catch (e) { toast(e.message); }
  };
  window.jcPardon = async function () {
    var memo = prompt('특사 사유를 적어 주세요 (추방 이력은 그대로 남아요)'); if (memo == null) return; memo = memo.trim(); if (!memo) return toast('사유를 적어 주세요');
    try { await post({ op: 'pardon', did: J.cur.user.did, memo: memo }); toast('특사로 추방을 취소했어요'); refreshCur(); } catch (e) { toast(e.message); }
  };
  window.jcLinkAsk = async function () {
    var u = J.cur.user, v = prompt('연결할 소환사 닉네임#태그 (stats 계정 연동까지 같이 돼요)'); if (!v) return;
    var i = v.lastIndexOf('#'); if (i <= 0) return toast('닉네임#태그 꼴로 넣어 주세요');
    try { var j = await post({ op: 'link', did: u.did, dn: u.dn, name: v.slice(0, i).trim(), tag: v.slice(i + 1).trim() }); toast('🔗 ' + j.prof.riotName + '#' + j.prof.riotTag + ' 연결했어요'); refreshCur(); } catch (e) { toast(e.message); }
  };
  window.jcGrantFor = function () {
    var u = J.cur.user; document.getElementById('jc-ov').remove();
    J.g = gNew(); J.g.tgt = { did: u.did, dn: u.dn, riotName: u.riotName, riotTag: u.riotTag, puuid: u.puuid };
    J.tab = 'grant'; render();
  };

  // ══ 처분 등록 ══
  function gNew() { return { mode: 'sum', q: '', res: null, tgt: null, k: 'c', days: 3, why: '', inc: '', refs: [], noG: false, rq: '', rres: null, busy: false }; }
  function grantHtml() {
    var g = J.g || (J.g = gNew()), t = g.tgt;
    var h = '<div class="jc-c"><h3>1. 누구에게</h3><p>소환사 닉네임으로 찾는 게 기본이에요. 소환사 연동이 안 된 유저는 디스코드 멤버 검색이나 디스코드 유저 ID로 넣어 주세요.</p>' +
      '<div class="jc-seg">' + [['sum', '🔎 소환사 검색'], ['dc', '👥 디스코드 멤버'], ['id', '🆔 디스코드 ID']].map(function (m) { return '<button class="' + (g.mode === m[0] ? 'on' : '') + '" onclick="jcGMode(\'' + m[0] + '\')">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<div style="display:flex;gap:6px"><input class="jc-in" id="jc-gq" placeholder="' + (g.mode === 'sum' ? '소환사 닉네임 · 디스코드 이름 (stats 에 연동된 유저)' : g.mode === 'dc' ? '디스코드 서버 멤버 이름 (앞글자부터)' : '디스코드 유저 ID (숫자)') + '" value="' + esc(g.q) + '" onkeydown="if(event.key===\'Enter\')jcGFind()"><button class="jc-b pri" onclick="jcGFind()">찾기</button></div>' +
      '<div class="jc-res" id="jc-gres">' + resHtml(g.res, 'jcGPick') + '</div>';
    if (t) {
      h += '<div class="jc-tgt"><div class="jc-nm"><b>' + nm(t) + '</b><small>🎮 ' + esc(t.dn || '-') + ' · ' + esc(t.did) + '</small></div><span style="flex:1"></span>' +
        (t.has ? '<span class="jc-bd c">이미 기록 있음</span>' : '') + '<button class="jc-b sm" onclick="jcGPick(-1)">✕</button></div>';
      if (!t.riotName) h += '<div class="jc-c" style="margin:10px 0 0;padding:12px 14px;background:#0A1017"><b style="font-size:12.5px">🔗 소환사 연동이 안 된 디스코드 유저예요</b><p style="margin:4px 0 8px;font-size:11.5px">소환사를 연결하면 stats 계정 연동까지 같이 되고, puuid 로 닉네임이 바뀌어도 찾을 수 있어요 · stats 에 없는 소환사도 라이엇에서 확인해요. 연결 없이 등록해도 돼요.</p>' +
        '<div style="display:flex;gap:6px"><input class="jc-in" id="jc-glink" placeholder="닉네임#태그 (예: Hide on bush#KR1)" onkeydown="if(event.key===\'Enter\')jcGLink()"><button class="jc-b" onclick="jcGLink()">연결</button></div></div>';
    }
    h += '</div><div class="jc-c"><h3>2. 처분</h3><div class="jc-kind" style="margin:8px 0 12px"><button class="c' + (g.k === 'c' ? ' on' : '') + '" onclick="jcGK(\'c\')">⚠️ 주의</button><button class="w' + (g.k === 'w' ? ' on' : '') + '" onclick="jcGK(\'w\')">🚨 경고</button><button class="mb' + (g.k === 'mb' ? ' on' : '') + '" onclick="jcGK(\'mb\')">🚫 내전 금지</button><button class="eb' + (g.k === 'eb' ? ' on' : '') + '" onclick="jcGK(\'eb\')">💸 경제활동 금지</button><button class="jb' + (g.k === 'jb' ? ' on' : '') + '" onclick="jcGK(\'jb\')">🧑‍⚖️ 임티부 활동 중지</button></div>' +
      (TIMED[g.k] ? '<div class="jc-mbd' + (g.k === 'eb' ? ' eb' : g.k === 'jb' ? ' jb' : '') + '"><label>' + KO[g.k] + ' 기간<span><input class="jc-in" id="jc-gdays" type="number" min="1" max="365" value="' + (g.days || 3) + '" oninput="J_g(\'days\',this.value);jcMbEnd()"> 일</span></label>' +
        '<div class="jc-mbq">' + [1, 3, 7, 14, 30].map(function (n) { return '<button type="button" class="jc-b sm' + (+g.days === n ? ' on' : '') + '" onclick="jcMbDays(' + n + ')">' + n + '일</button>'; }).join('') + '</div>' +
        '<div class="jc-g" id="jc-mbend"></div><div class="jc-g jc-dim">' + (g.k === 'jb' ? '이 기간 동안 임시티어부 배심원 자격이 멈춰요 · 토의를 보거나 의견을 내거나 고칠 수 없어요 (배심원 명단에서는 빠지지 않아요). 주의 · 경고 개수에는 들어가지 않고, 기간이 끝나면 저절로 풀려요 (관리자가 먼저 차감할 수도 있어요).' : g.k === 'eb' ? '이 기간 동안 포인트 송금(보내기 · 받기) · 상점 구매 · 지갑 업그레이드 · 카지노 · 라인 변경 비용 · 자율 내전 개설 비용을 쓸 수 없어요. 그동안 들어오는 보상(출석 · 내전 · 음성방 · 미션 · 업적 · 시작 자금)은 보류했다가 금지가 끝나면 한 번에 지급해요. 주의 · 경고 개수에는 들어가지 않고, 기간이 끝나면 저절로 풀려요 (관리자가 먼저 차감할 수도 있어요).' : '이 기간 동안 디스코드에서 내전 참가 버튼 · 라인 참가 · /내전참가 를 눌러도 막혀요. 주의 · 경고 개수에는 들어가지 않고, 기간이 끝나면 저절로 풀려요 (관리자가 먼저 차감할 수도 있어요).') + '</div></div>' : '') +
      '<div class="jc-f" style="grid-template-columns:1fr"><label>사유 (필수)<textarea class="jc-in" id="jc-gwhy" maxlength="500" placeholder="예: 내전 중 상대 팀원에게 욕설" oninput="J_g(\'why\',this.value)">' + esc(g.why) + '</textarea></label>' +
      '<label>사건 정보 <small>(언제 · 어느 내전 · 증거 링크 등)</small><textarea class="jc-in" id="jc-ginc" maxlength="1000" oninput="J_g(\'inc\',this.value)">' + esc(g.inc) + '</textarea></label></div>' +
      '<div style="margin-top:10px"><label class="jc-g" style="font-weight:700">관련된 사람 <span class="jc-dim">(소환사 연동된 디스코드 유저를 찾거나, 글자로 적어요)</span></label>' +
      '<div style="display:flex;gap:6px;margin-top:5px"><input class="jc-in" id="jc-grq" placeholder="소환사 · 디스코드 이름으로 찾기 또는 그냥 글자" value="' + esc(g.rq) + '" onkeydown="if(event.key===\'Enter\')jcRFind()"><button class="jc-b" onclick="jcRFind()">찾기</button><button class="jc-b" onclick="jcRText()">글자로 추가</button></div>' +
      '<div class="jc-res" id="jc-grres">' + resHtml(g.rres, 'jcRPick') + '</div>' +
      '<div class="jc-refs">' + g.refs.map(function (r, i) { return '<span>' + (r.did ? '🎮 ' : '📝 ') + esc(r.name || r.text) + '<button onclick="jcRDel(' + i + ')">✕</button></span>'; }).join('') + '</div></div>' +
      (TIMED[g.k] ? '' : '<label style="display:flex;align-items:center;gap:8px;margin-top:14px;font-size:12.5px;cursor:pointer"><input type="checkbox"' + (g.noG ? ' checked' : '') + ' onchange="J_g(\'noG\',this.checked)" style="accent-color:#8B5CF6;width:16px;height:16px"> 내전 판수로 차감되지 않는 ' + KO[g.k] + ' <span class="jc-dim">(기간 소멸 · 관리자 차감으로만 지워져요)</span></label>') +
      '<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="jc-b pri" style="height:42px;min-width:180px" onclick="jcGrant(this)"' + (t ? '' : ' disabled') + '>' + KI[g.k] + ' 주기</button></div></div>';
    return h;
  }
  function resHtml(L, fn) {
    if (L == null) return '';
    if (L.err) return '<div class="jc-g jc-m" style="padding:6px">' + esc(L.err) + '</div>';
    if (!L.length) return '<div class="jc-g jc-dim" style="padding:6px">찾는 유저가 없어요</div>';
    return L.map(function (x, i) { return '<button type="button" onclick="' + fn + '(' + i + ')"><b>' + (x.riotName ? esc(x.riotName) + '<span class="jc-dim">#' + esc(x.riotTag) + '</span>' : '<span class="jc-dim">소환사 없음</span>') + '</b><span class="jc-dim">🎮 ' + esc(x.dn || x.un || '') + (x.un && x.un !== x.dn ? ' (@' + esc(x.un) + ')' : '') + '</span>' + (x.notIn ? '<span class="jc-bd z">서버에 없음</span>' : '') + (x.has ? '<span class="jc-bd c">기록 있음</span>' : '') + '</button>'; }).join('');
  }
  window.J_g = function (k, v) { J.g[k] = v; if (k === 'noG') return; };
  window.jcGMode = function (m) { J.g.mode = m; J.g.res = null; J.g.q = ''; render(); var q = document.getElementById('jc-gq'); if (q) q.focus(); };
  window.jcGK = function (k) { syncG(); J.g.k = k; render(); if (TIMED[k]) jcMbEnd(); };
  window.jcMbDays = function (n) { syncG(); J.g.days = n; render(); jcMbEnd(); };
  window.jcMbEnd = function () { var el = document.getElementById('jc-mbend'), n = Math.floor(+J.g.days); if (!el) return; el.innerHTML = n >= 1 && n <= 365 ? '지금부터 <b>' + dt(Date.now() + n * 864e5, 1) + '</b>까지 ' + (J.g.k === 'jb' ? '중지돼요' : '금지돼요') : '<span class="jc-m">1 ~ 365일로 넣어 주세요</span>'; };
  function syncG() { var a = document.getElementById('jc-gwhy'), b = document.getElementById('jc-ginc'), c = document.getElementById('jc-grq'); if (a) J.g.why = a.value; if (b) J.g.inc = b.value; if (c) J.g.rq = c.value; var dEl = document.getElementById('jc-gdays'); if (dEl) J.g.days = dEl.value; }
  window.jcGFind = async function () {
    syncG(); var g = J.g, q = (document.getElementById('jc-gq').value || '').trim(); g.q = q; if (!q) return;
    var box = document.getElementById('jc-gres'); if (box) box.innerHTML = '<div class="jc-g" style="padding:6px">찾는 중…</div>';
    try { var j = await post(g.mode === 'sum' ? { op: 'find', q: q } : g.mode === 'dc' ? { op: 'dc-search', q: q } : { op: 'dc-user', did: q }); g.res = j.list; }
    catch (e) { g.res = { err: e.message }; }
    if (g.mode === 'id' && g.res && g.res.length === 1) return window.jcGPick(0);
    if (box) box.innerHTML = resHtml(g.res, 'jcGPick');
  };
  window.jcGPick = function (i) { syncG(); J.g.tgt = i < 0 ? null : J.g.res[i]; J.g.res = null; render(); };
  window.jcGLink = async function () {
    var t = J.g.tgt, v = (document.getElementById('jc-glink').value || '').trim(), i = v.lastIndexOf('#');
    if (i <= 0) return toast('닉네임#태그 꼴로 넣어 주세요');
    syncG();
    try { var j = await post({ op: 'link', did: t.did, dn: t.dn, name: v.slice(0, i).trim(), tag: v.slice(i + 1).trim() }); t.riotName = j.prof.riotName; t.riotTag = j.prof.riotTag; t.puuid = j.prof.puuid; toast('🔗 연결했어요 (stats 계정 연동 포함)'); render(); }
    catch (e) { toast(e.message); }
  };
  window.jcRFind = async function () {
    syncG(); var q = J.g.rq.trim(); if (!q) return;
    try { var j = await post({ op: 'find', q: q }); J.g.rres = j.list; } catch (e) { J.g.rres = { err: e.message }; }
    document.getElementById('jc-grres').innerHTML = resHtml(J.g.rres, 'jcRPick');
  };
  window.jcRPick = function (i) { syncG(); var x = J.g.rres[i]; if (!J.g.refs.some(function (r) { return r.did === x.did; })) J.g.refs.push({ did: x.did, name: x.riotName ? x.riotName + '#' + x.riotTag : x.dn }); J.g.rres = null; J.g.rq = ''; render(); };
  window.jcRText = function () { syncG(); var v = J.g.rq.trim(); if (!v) return toast('글자를 적어 주세요'); J.g.refs.push({ text: v.slice(0, 100) }); J.g.rq = ''; J.g.rres = null; render(); };
  window.jcRDel = function (i) { syncG(); J.g.refs.splice(i, 1); render(); };
  window.jcGrant = async function (btn) {
    syncG(); var g = J.g, t = g.tgt;
    if (!t) return toast('대상을 골라 주세요');
    if (!g.why.trim()) return toast('사유를 적어 주세요');
    var dd = Math.floor(+g.days);
    if (TIMED[g.k] && !(dd >= 1 && dd <= 365)) return toast(KO[g.k] + ' 기간은 1 ~ 365일로 넣어 주세요');
    if (!confirm((t.riotName ? t.riotName + '#' + t.riotTag : (t.dn || t.did)) + ' 님에게 ' + (TIMED[g.k] ? KO[g.k] + ' ' + dd + '일 (' + dt(Date.now() + dd * 864e5, 1) + '까지)을 줄까요?' : KO[g.k] + '를 줄까요?' + (g.noG ? '\n(판수로 차감되지 않는 ' + KO[g.k] + ')' : '')))) return;
    btn.disabled = true;
    try {
      var j = await post({ op: 'grant', did: t.did, dn: t.dn || '', k: g.k, days: TIMED[g.k] ? dd : undefined, why: g.why.trim(), inc: g.inc.trim(), refs: g.refs, noG: !!g.noG });
      toast((TIMED[g.k] ? KI[g.k] + ' ' + dd + '일을 줬어요' + (j.noWallet ? ' (아직 지갑이 없어요 · 지갑을 만들면 바로 적용돼요)' : '') : KO[g.k] + '를 줬어요') + ' · ' + '주의 ' + j.user.c + '/' + j.user.cToW + ' · 경고 ' + j.user.w + '/' + j.user.wToB + (j.noCh ? ' · 알림 채널이 설정돼 있지 않아요' : (j.posted ? ' · 디스코드에 알렸어요' : '')));
      var did = t.did; J.g = gNew(); J.tab = 'list'; await loadList(); window.jcUser(did);
    } catch (e) { toast(e.message); btn.disabled = false; }
  };

  // ══ 관리 로그 ══
  var LK = { grant: '처분', off: '차감', convert: '경고 전환', ready: '추방 조건', unready: '추방 조건 해제', ban: '추방', pardon: '특사', cfg: '설정', perm: '권한', link: '소환사 연결', update: '전체 업데이트', panel: '디스코드' };
  async function loadLog(reset) {
    try { var j = await post({ op: 'log', before: reset ? undefined : (J.log.length ? J.log[J.log.length - 1].id : undefined) }); J.log = (reset ? [] : J.log).concat(j.list); J.logMore = j.more; } catch (e) { toast(e.message); }
    if (J.tab === 'log') render();
  }
  window.jcLogMore = function () { loadLog(false); };
  function logHtml() {
    return '<div class="jc-c"><h3>📜 관리 로그</h3><p>어떤 관리자가 언제 무엇을 했는지 (처분 · 차감 · 추방 · 특사 · 설정 · 권한) 모두 남아요</p><div style="overflow-x:auto"><table class="jc-t"><tr><th>시각</th><th>종류</th><th>대상</th><th>내용</th><th>처리</th></tr>' +
      (J.log.length ? J.log.map(function (x) {
        return '<tr><td class="jc-dim" style="white-space:nowrap">' + dt(x.t, 1) + '</td><td style="white-space:nowrap">' + (x.pk ? '<span class="jc-bd ' + x.pk + '">' + KO[x.pk] + '</span>' : '') + esc(LK[x.k] || x.k) + '</td><td>' + (x.did ? '<a href="#" style="color:#C4B5FD" onclick="jcUser(\'' + esc(x.did) + '\');return false">' + esc(x.name || x.did) + '</a>' : '-') + '</td><td>' + esc(x.m || '') + '</td><td style="white-space:nowrap">' + esc(x.by || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="5" class="jc-dim">기록이 없어요</td></tr>') + '</table></div>' +
      (J.logMore ? '<div style="text-align:center;margin-top:10px"><button class="jc-b" onclick="jcLogMore()">더 보기</button></div>' : '') + '</div>';
  }

  // ══ 설정 ══
  function setHtml() {
    var c = J.cfg, n = function (id, lb, v, hint) { return '<label>' + lb + '<input class="jc-in" type="number" min="0" id="jc-' + id + '" value="' + v + '"><small>' + hint + '</small></label>'; };
    return '<div class="jc-c"><h3>⚙️ 처분 기준</h3><p>바꾸면 다음 업데이트부터 적용되고 관리 로그에 남아요 · 0 은 "안 함"이에요</p><div class="jc-f">' +
      n('cToW', '주의 → 경고 전환', c.cToW, '주의가 이만큼 쌓이면 경고 1회로') + n('wToB', '경고 → 추방 조건 충족', c.wToB, '경고가 이만큼 쌓이면 추방 조건 충족') +
      n('gC', '주의 1회 차감 판수', c.gC, '내전 이만큼마다 주의 1회 차감 · 0=판수 차감 없음') + n('gW', '경고 1회 차감 판수', c.gW, '경고가 먼저 차감돼요 · 0=판수 차감 없음') +
      n('dC', '주의 자동 소멸 (일)', c.dC, '받은 뒤 이 일수가 지나면 소멸 · 0=소멸 없음') + n('dW', '경고 자동 소멸 (일)', c.dW, '0=소멸 없음') + '</div>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="jc-b pri" onclick="jcCfgSave(this)">기준 저장</button></div></div>' +
      '<div class="jc-c"><h3>🤖 디스코드 · 나의 범죄 기록</h3><p>커뮤니티 설정의 "나의 범죄 기록 채널 ID"에 룽봇 메시지를 올려요. 유저는 그 메시지의 버튼으로 내 범죄 기록을 보고 <b>나의 범죄 업데이트</b>(5분에 한 번)로 판수 · 기한을 반영할 수 있어요. 기준을 바꾼 뒤 다시 누르면 안내 문구도 바뀌어요.<br>주의 · 경고 알림은 커뮤니티 설정의 "주의 · 경고 알림 채널 ID"로 올라가요.</p>' +
      '<button class="jc-b" onclick="jcPanel(this)">디스코드에 올리기 · 고치기</button></div>' +
      (J.me.isMaster ? '<div class="jc-c"><h3>👑 사법 관리자 권한 (마스터)</h3><p>권한을 받은 관리자만 처분 · 차감 · 추방 · 특사 · 설정을 할 수 있어요</p><div id="jc-adm">' + admHtml() + '</div></div>' : '');
  }
  window.jcCfgSave = async function (btn) {
    var c = {}; ['cToW', 'wToB', 'gC', 'gW', 'dC', 'dW'].forEach(function (k) { c[k] = +document.getElementById('jc-' + k).value || 0; });
    if (c.cToW < 1 || c.wToB < 1) return toast('전환 · 추방 조건 횟수는 1 이상이어야 해요');
    btn.disabled = true;
    try { var j = await post({ op: 'cfg-save', cfg: c }); J.cfg = j.cfg; toast(j.same ? '바뀐 게 없어요' : '기준을 저장했어요'); render(); } catch (e) { toast(e.message); btn.disabled = false; }
  };
  window.jcPanel = async function (btn) { btn.disabled = true; try { var j = await post({ op: 'panel' }); toast(j.created ? '디스코드에 올렸어요' : '디스코드 메시지를 고쳤어요'); } catch (e) { toast(e.message); } btn.disabled = false; };
  async function loadAdmins() { try { J.admins = (await post({ op: 'mgr-list' })).admins; } catch (e) { J.admins = []; toast(e.message); } var b = document.getElementById('jc-adm'); if (b) b.innerHTML = admHtml(); }
  function admHtml() {
    if (!J.admins) return '<div class="jc-g">불러오는 중…</div>';
    if (!J.admins.length) return '<div class="jc-g jc-dim">이 커뮤니티 관리자가 없어요</div>';
    return '<table class="jc-t"><tr><th>관리자</th><th>아이디</th><th>사법 관리자</th><th></th></tr>' + J.admins.map(function (a) {
      return '<tr><td><b>' + esc(a.nickname || '-') + '</b></td><td class="jc-dim">' + esc(a.id) + '</td><td>' + (a.granted ? '<span class="jc-p">✓ 있음</span>' : '<span class="jc-dim">없음</span>') + '</td><td><button class="jc-b sm' + (a.granted ? ' dn' : ' pri') + '" onclick="jcPerm(\'' + esc(a.id) + '\',' + !a.granted + ')">' + (a.granted ? '권한 빼기' : '권한 주기') + '</button></td></tr>';
    }).join('') + '</table>';
  }
  window.jcPerm = async function (id, on) {
    try { J.admins = (await post({ op: 'mgr-set', id: id, on: on })).admins; toast(on ? '사법 관리자 권한을 줬어요' : '권한을 뺐어요'); document.getElementById('jc-adm').innerHTML = admHtml(); } catch (e) { toast(e.message); }
  };

  window.jcOpen = function (cid) { J.cid = cid; boot(); };
})();
