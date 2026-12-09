/* ══ ♟️ 롤토체스 랭킹 (stats 페이지 · 롤 전적과 따로) ══
 *  전적 표 ↔ 롤토체스 표 전환 · 디스코드 로그인 + 소환사 계정 등록한 사람이 롤토체스 계정을 올려요
 *  데이터: 워커 /tft (DB tft/{cid}/board) · 표는 이 브라우저에 5분 캐시 · 챔피언/시너지 이름은 라이엇 Data Dragon
 */
(function () {
  'use strict';
  var API = (typeof WORKER_URL !== 'undefined' ? WORKER_URL : 'https://api.roonging.com') + '/tft';
  var DD = 'https://ddragon.leagueoflegends.com';
  var TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER', 'DIAMOND', 'EMERALD', 'PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'IRON'];
  var TKO = { CHALLENGER: '챌린저', GRANDMASTER: '그랜드마스터', MASTER: '마스터', DIAMOND: '다이아몬드', EMERALD: '에메랄드', PLATINUM: '플래티넘', GOLD: '골드', SILVER: '실버', BRONZE: '브론즈', IRON: '아이언' };
  var TCOL = { CHALLENGER: '#F4C874', GRANDMASTER: '#E8474F', MASTER: '#B05BE0', DIAMOND: '#6E8BFF', EMERALD: '#2FC28A', PLATINUM: '#4FB9B0', GOLD: '#D9A94A', SILVER: '#9FB0BF', BRONZE: '#B07650', IRON: '#7A7A80' };
  var TURBO = { ORANGE: ['하이퍼', '#FF8A3D'], PURPLE: ['보라', '#B78BFF'], BLUE: ['파랑', '#4FA3FF'], GREEN: ['초록', '#5BD38B'], GRAY: ['회색', '#9AA3AE'] };
  var QN = { 1100: '랭크', 1090: '일반', 1130: '초고속', 1160: '더블업', 1110: '튜토리얼', 1220: '이벤트' };
  var TF_CSS = "\nbody.tft-on #table-body-wrap,body.tft-on .filter-bar,body.tft-on #mobile-card-list,body.tft-on #mobile-sort-bar,body.tft-on #pagination{display:none!important}\n#tft-switch-row{display:flex;justify-content:flex-end;padding:.5rem .75rem 0}\n#tft-switch-btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 14px;border-radius:15px;border:1px solid rgba(255,196,0,.45);background:linear-gradient(135deg,rgba(255,196,0,.14),rgba(255,120,60,.1));color:#FFD34D;font-family:'IBM Plex Sans KR',sans-serif;font-size:12px;font-weight:800;cursor:pointer;transition:transform .15s,box-shadow .15s}\n#tft-switch-btn:hover{transform:translateY(-1px);box-shadow:0 4px 14px rgba(255,196,0,.18)}\n#tft-switch-btn.on{border-color:rgba(10,200,185,.5);background:rgba(10,200,185,.1);color:#5CE1D4}\n.tf-top{display:flex;align-items:center;gap:10px;padding:2px 2px 4px}\n.tf-back{height:32px;padding:0 14px;border-radius:7px;border:1px solid rgba(57,255,106,.45);background:rgba(57,255,106,.08);color:#5CFF85;font-family:'VT323','Consolas',monospace;font-size:18px;cursor:pointer;letter-spacing:.5px}\n.tf-back:hover{background:rgba(57,255,106,.16)}\n.tf-cm{font-size:13px;font-weight:800;color:#C9D1DC}\n.tf-me{margin-left:auto;font-size:11.5px;color:#7289da;font-weight:700}\n.tf{max-width:1600px;margin:0 auto;padding:.75rem;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3;display:flex;flex-direction:column;gap:10px}\n.tf-head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap;padding:16px 18px;border-radius:12px;background:radial-gradient(120% 160% at 0% 0%,rgba(255,196,0,.14),transparent 55%),linear-gradient(160deg,#141A22,#0D1218);border:1px solid rgba(255,196,0,.2)}\n.tf-ttl b{display:block;font-size:18px;color:#FFD34D;letter-spacing:.3px}\n.tf-ttl span{font-size:11.5px;color:#8B95A3}\n.tf-acts{display:flex;gap:6px;flex-wrap:wrap}\n.tf-b{height:32px;padding:0 13px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}\n.tf-b:hover:not(:disabled){background:rgba(255,255,255,.09)}\n.tf-b:disabled{opacity:.5;cursor:default}\n.tf-b.pri{background:linear-gradient(135deg,#FFD34D,#F0A030);color:#1A1205;border:0}\n.tf-b.dn{color:#FF8A8A}.tf-b.ghost{background:transparent}.tf-b.wide{width:100%;height:38px}\n.tf-sort{display:flex;gap:5px;align-items:center;flex-wrap:wrap}\n.tf-sort button{height:28px;padding:0 11px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:transparent;color:#8B95A3;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer}\n.tf-sort button.on{background:#FFD34D;color:#1A1205;border-color:#FFD34D}\n.tf-at{margin-left:auto;font-size:11px;color:#6B7684}\n.tf-tw{overflow-x:auto;border:1px solid rgba(255,255,255,.07);border-radius:10px}\n.tf-t{width:100%;border-collapse:collapse;font-size:12.5px;min-width:1180px}\n.tf-t th{position:sticky;top:0;background:#0E141B;color:#6B7684;font-size:10.5px;font-weight:700;letter-spacing:.5px;padding:8px 8px;text-align:center;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap}\n.tf-t th.l,.tf-t td.l{text-align:left}\n.tf-t td{padding:8px;text-align:center;border-bottom:1px solid rgba(255,255,255,.04);white-space:nowrap;vertical-align:middle}\n.tf-t tr:hover td{background:rgba(255,255,255,.025)}\n.tf-t tr.me td{background:rgba(255,211,77,.06)}\n.tf-t tr.top1 td:first-child{box-shadow:inset 3px 0 #F4C874}.tf-t tr.top2 td:first-child{box-shadow:inset 3px 0 #C9D1DC}.tf-t tr.top3 td:first-child{box-shadow:inset 3px 0 #C98A5A}\n.tf-t td.rk{font-weight:900;color:#8B95A3;font-size:13px;width:36px}\n.tf-nm b{display:block;font-size:13px}\n.tf-nm small{display:block;font-size:10.5px;color:#C9A0FF}\n.tf-nm em{font-style:normal;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:4px;background:#FFD34D;color:#1A1205;margin-top:2px;display:inline-block}\n.tf-tier{display:flex;align-items:center;gap:8px}\n.tf-em{width:34px;height:34px;object-fit:contain;filter:drop-shadow(0 0 6px color-mix(in srgb,var(--tc,#888) 45%,transparent))}\n.tf-em.ph{display:inline-grid;place-items:center;border-radius:50%;background:rgba(255,255,255,.05);color:#6B7684;font-weight:900}\n.tf-tier b{display:block;font-size:13px;color:var(--tc,#ccc)}\n.tf-tier small{font-size:11px;color:#A6B0BD}\n.tf-tier small em{font-style:normal;font-weight:800;margin-left:3px}.tf-tier em.up{color:#5BE38B}.tf-tier em.dn{color:#FF6B6B}\n.tf-tier.un b{color:#6B7684}\n.tf-u{font-size:10px;color:#6B7684;margin-left:1px}\n.tf-gs{display:flex;gap:3px}\n.tf-gs i{font-style:normal;display:inline-grid;place-items:center;width:20px;height:22px;border-radius:5px;font-size:11px;font-weight:900;color:#0B0F14}\n.tf-gs i.p1{background:#F4C874}.tf-gs i.p2{background:#C9D1DC}.tf-gs i.p3{background:#C98A5A}.tf-gs i.p4{background:#5CC8A0}\n.tf-gs i.p5,.tf-gs i.p6{background:#3A4452;color:#C9D1DC}.tf-gs i.p7,.tf-gs i.p8{background:#2A2F38;color:#8B95A3}\n.tf-gs i.nr{opacity:.55;outline:1px dashed rgba(255,255,255,.35);outline-offset:-1px}\n.tf-avg{font-size:14px}.tf-avg.g{color:#5BE38B}.tf-avg.o{color:#FFD34D}.tf-avg.b{color:#FF8A8A}\n.tf-bar{position:relative;width:70px;height:18px;border-radius:9px;background:rgba(255,255,255,.05);overflow:hidden;margin:0 auto}\n.tf-bar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,rgba(92,200,160,.35),rgba(92,200,160,.75))}\n.tf-bar span{position:relative;font-size:11px;font-weight:800;line-height:18px}\n.tf-w{color:#F4C874;font-size:14px}\n.tf-trs{display:flex;flex-direction:column;gap:3px}\n.tf-tr{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700}\n.tf-tr img{width:18px;height:18px;filter:brightness(1.6)}\n.tf-tr small{color:#6B7684;font-weight:600}\n.tf-un{display:flex;align-items:center;gap:6px}\n.tf-un img,.tf-un .ph{width:30px;height:30px;border-radius:6px;object-fit:cover;border:2px solid #555;background:#111}\n.tf-un.c1 img{border-color:#9AA3AE}.tf-un.c2 img{border-color:#2FC28A}.tf-un.c3 img{border-color:#4FA3FF}.tf-un.c4 img{border-color:#C46BFF}.tf-un.c5 img{border-color:#F4C874}\n.tf-un b{display:block;font-size:12px}.tf-un small{font-size:10px;color:#F4C874}\n.tf-md{display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;color:#A6B0BD}\n.tf-tt{display:flex;flex-wrap:wrap;gap:3px;max-width:220px;white-space:normal}\n.tf-tt span{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08)}\n.tf-dim{color:#6B7684;font-size:11px}\n.tf-empty{padding:40px;text-align:center;color:#8B95A3;border:1px dashed rgba(255,255,255,.12);border-radius:12px;line-height:1.8;font-size:13px}\n.tf-empty b{display:block;color:#E8EDF3;font-size:15px}\n.tf-mo{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:16px}\n.tf-mo.on{display:flex}\n.tf-mb{width:min(420px,100%);background:#0F151C;border:1px solid rgba(255,211,77,.3);border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:10px;color:#E8EDF3;font-family:'IBM Plex Sans KR',sans-serif}\n.tf-mt{font-size:16px;color:#FFD34D}\n.tf-mb p{margin:0;font-size:13px;line-height:1.6;color:#C9D1DC}\n.tf-sm{font-size:11.5px!important;color:#8B95A3!important}\n.tf-or{text-align:center;font-size:11px;color:#6B7684;margin:4px 0}\n.tf-in{display:flex;gap:6px}\n.tf-in input{flex:1;min-width:0;height:34px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:#141B24;color:#E8EDF3;font-family:inherit;font-size:13px}\n.tf-msg{font-size:12px;color:#5CE1D4;min-height:16px}.tf-msg.err{color:#FF8A8A}\n.tf-toast{position:fixed;left:50%;bottom:30px;transform:translateX(-50%);z-index:9999;padding:9px 16px;border-radius:8px;background:#0F151C;border:1px solid rgba(255,211,77,.4);color:#E8EDF3;font-size:12.5px;font-weight:700}\n@media (max-width:640px){.tf{padding:.5rem}.tf-head{padding:12px}.tf-at{display:none}}\n";
  if (!document.getElementById('tf-css')) { var _st = document.createElement('style'); _st.id = 'tf-css'; _st.textContent = TF_CSS; document.head.appendChild(_st); }
  var TFX_CSS = "\n.tfx{position:fixed;inset:0;z-index:99990;pointer-events:all;overflow:hidden;font-family:'Press Start 2P','DungGeunMo','Galmuri11',monospace}\n.tfx-g{position:absolute;inset:0;display:grid;grid-template-columns:repeat(var(--c),1fr);grid-template-rows:repeat(var(--r),1fr)}\n.tfx-g i{display:block;background:var(--bg);transform:scale(0);animation:tfxIn .26s steps(4) forwards,tfxOut .26s steps(4) forwards;animation-delay:var(--d),calc(var(--d) + var(--hold))}\n.tfx-g i:nth-child(7n){background:var(--a1)}.tfx-g i:nth-child(11n){background:var(--a2)}.tfx-g i:nth-child(13n){background:var(--a3)}\n@keyframes tfxIn{to{transform:scale(1.02)}}\n@keyframes tfxOut{from{transform:scale(1.02)}to{transform:scale(0)}}\n.tfx-c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;opacity:0;animation:tfxShow var(--txt) steps(1) forwards;animation-delay:var(--td);text-align:center;color:#fff;\n  background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 2px,transparent 2px 4px)}\n@keyframes tfxShow{0%{opacity:1}100%{opacity:0}}\n.tfx-p{font-size:12px;letter-spacing:3px;color:var(--a2);text-shadow:2px 2px 0 #000}\n.tfx-t{font-size:clamp(28px,7vw,72px);line-height:1.1;color:var(--a1);text-shadow:4px 4px 0 #000,-2px 0 0 var(--a3),2px 0 0 var(--a2);animation:tfxPop .5s steps(5) both,tfxGl 1.2s steps(2) infinite .5s}\n@keyframes tfxPop{0%{transform:scale(3);opacity:0}60%{transform:scale(.9);opacity:1}100%{transform:scale(1)}}\n@keyframes tfxGl{0%,92%{transform:none}94%{transform:translate(-4px,1px) skewX(-8deg)}97%{transform:translate(3px,-1px)}}\n.tfx-k{font-family:'IBM Plex Sans KR',sans-serif;font-weight:900;font-size:clamp(14px,2.4vw,22px);color:#fff;text-shadow:2px 2px 0 #000;letter-spacing:2px}\n.tfx-s{font-size:12px;color:#fff;animation:tfxBl .32s steps(1) infinite;text-shadow:2px 2px 0 #000}\n@keyframes tfxBl{50%{opacity:0}}\n.tfx-hp{display:flex;gap:6px}.tfx-hp b{width:18px;height:18px;background:var(--a1);box-shadow:3px 3px 0 #000;animation:tfxHp .9s steps(3) both}\n.tfx-hp b:nth-child(2){animation-delay:.08s}.tfx-hp b:nth-child(3){animation-delay:.16s}.tfx-hp b:nth-child(4){animation-delay:.24s}.tfx-hp b:nth-child(5){animation-delay:.32s}.tfx-hp b:nth-child(6){animation-delay:.4s}.tfx-hp b:nth-child(7){animation-delay:.48s}.tfx-hp b:nth-child(8){animation-delay:.56s}\n@keyframes tfxHp{from{transform:translateY(-30px);opacity:0}to{transform:none;opacity:1}}\n@media (prefers-reduced-motion:reduce){.tfx-g i{animation-duration:.01s}.tfx-t{animation:none}.tfx-s{animation:none}}\n";
  if (!document.getElementById('tfx-css')) { var _s2 = document.createElement('style'); _s2.id = 'tfx-css'; _s2.textContent = TFX_CSS; document.head.appendChild(_s2); var _lf = document.createElement('link'); _lf.rel = 'stylesheet'; _lf.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap'; document.head.appendChild(_lf); }
  var T = { board: null, at: 0, dd: null, loading: false, on: false, sort: 'tier', busy: false };
  var LSK = function () { return 'tft_board_' + (typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''); };
  var CACHE_MS = 5 * 60 * 1000, COOL = 3600 * 1000;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cid() { return typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''; }
  function me() { return typeof _discordUser !== 'undefined' && _discordUser ? String(_discordUser.id) : ''; }
  function dtoken() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken && j.user && String(j.user.id) === me()) t = j.dtoken; } catch (e) {} }
    return t;
  }
  async function post(body) {
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: cid() }, body)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { var er = new Error(j.error || ('오류 ' + r.status)); er.j = j; throw er; }
    return j;
  }

  // ── 고정 데이터 (시너지 · 유닛 이름과 아이콘) — Data Dragon, 하루 캐시 ──
  function norm(s) { return String(s || '').replace(/^(TFT\d*_|DA_|Set\d+_)/i, '').replace(/\d+/g, '').replace(/_?(UniqueTrait|Trait)$/i, '').toLowerCase().replace(/[^a-z]/g, ''); }
  async function loadDD() {
    if (T.dd) return T.dd;
    try { var c = JSON.parse(localStorage.getItem('tft_dd') || 'null'); if (c && Date.now() - c.at < 86400000) return (T.dd = c); } catch (e) {}
    var dd = { v: '', tr: {}, un: {}, at: Date.now() };
    try {
      var vs = await (await fetch(DD + '/api/versions.json')).json(); dd.v = vs[0];
      var a = await Promise.all([fetch(DD + '/cdn/' + dd.v + '/data/ko_KR/tft-trait.json').then(function (r) { return r.json(); }), fetch(DD + '/cdn/' + dd.v + '/data/ko_KR/tft-champion.json').then(function (r) { return r.json(); })]);
      Object.values(a[0].data || {}).forEach(function (t) { dd.tr[norm(t.id)] = [t.name, t.image && t.image.full]; });
      Object.values(a[1].data || {}).forEach(function (u) { dd.un[norm(u.id)] = [u.name, u.image && (u.image.icon || u.image.full), u.cost || u.tier || 0]; });
      try { localStorage.setItem('tft_dd', JSON.stringify(dd)); } catch (e) {}
    } catch (e) {}
    return (T.dd = dd);
  }
  function trInfo(api) { var x = T.dd && T.dd.tr[norm(api)]; return { name: x ? x[0] : String(api).replace(/^(TFT\d*_|DA_)/i, '').replace(/\d+$/, ''), icon: x && x[1] ? DD + '/cdn/' + T.dd.v + '/img/tft-trait/' + x[1] : '' }; }
  function unInfo(api) { var x = T.dd && T.dd.un[norm(api)]; return { name: x ? x[0] : String(api).replace(/^(TFT\d*_|DA_)/i, '').replace(/\d+/g, '').replace(/_/g, ' '), icon: x && x[1] ? DD + '/cdn/' + T.dd.v + '/img/tft-champion/' + x[1] : '', cost: x ? x[2] : 0 }; }
  function emblem(t) { var n = t ? t.charAt(0) + t.slice(1).toLowerCase() : ''; return n && T.dd && T.dd.v ? DD + '/cdn/' + T.dd.v + '/img/tft-regalia/' + n + '.png' : ''; }

  // ── 표 데이터 ──
  async function loadBoard(force) {
    if (!force) {
      try { var c = JSON.parse(localStorage.getItem(LSK()) || 'null'); if (c && Date.now() - c.at < CACHE_MS) { T.board = c.board; T.at = c.at; return; } } catch (e) {}
    }
    var j = await post({ op: 'board' });
    T.board = j.board || {}; T.at = Date.now();
    try { localStorage.setItem(LSK(), JSON.stringify({ at: T.at, board: T.board })); } catch (e) {}
  }
  function putRow(did, row) {
    if (!T.board) T.board = {};
    if (row) T.board[did] = row; else delete T.board[did];
    try { localStorage.setItem(LSK(), JSON.stringify({ at: T.at || Date.now(), board: T.board })); } catch (e) {}
  }
  function score(r) {
    if (!r || !r.t) return -1; var i = TIERS.indexOf(r.t); if (i < 0) return -1;
    var ti = 9 - i, div = { I: 4, II: 3, III: 2, IV: 1 }[r.d] || 4;
    return ti >= 7 ? 2800 + (r.lp || 0) : ti * 400 + (div - 1) * 100 + (r.lp || 0);
  }
  function rows() {
    var L = Object.keys(T.board || {}).map(function (k) { return Object.assign({ did: k }, T.board[k]); });
    var key = T.sort;
    L.sort(function (a, b) {
      if (key === 'avg') return ((a.s && a.s.avg) || 9) - ((b.s && b.s.avg) || 9) || score(b.r) - score(a.r);
      if (key === 't4') return ((b.s && b.s.t4) || 0) - ((a.s && a.s.t4) || 0) || score(b.r) - score(a.r);
      if (key === 'w') return ((b.s && b.s.w) || 0) - ((a.s && a.s.w) || 0) || score(b.r) - score(a.r);
      return score(b.r) - score(a.r) || ((a.s && a.s.avg) || 9) - ((b.s && b.s.avg) || 9);
    });
    return L;
  }
  // 칭호: 표 안에서 1등인 사람에게 (최근 판이 5판 이상인 사람만)
  function titles(L) {
    var out = {}, el = L.filter(function (r) { return r.s && r.s.n >= 5; });
    var give = function (k, ic, name, desc, better) {
      if (!el.length) return; var best = el.slice().sort(function (a, b) { return better(a.s[k], b.s[k]); })[0];
      if (!best || !best.s[k]) return; (out[best.did] = out[best.did] || []).push([ic, name, desc]);
    };
    give('dm', '💥', '딜량왕', '플레이어에게 준 피해 평균 1위', function (a, b) { return b - a; });
    give('el', '🗡️', '학살자', '탈락시킨 플레이어 평균 1위', function (a, b) { return b - a; });
    give('gd', '💰', '저축왕', '끝날 때 남은 골드 평균 1위', function (a, b) { return b - a; });
    give('lv', '📈', '레벨업 중독', '마지막 레벨 평균 1위', function (a, b) { return b - a; });
    give('rd', '🛡️', '끈질긴 생존', '버틴 라운드 평균 1위', function (a, b) { return b - a; });
    give('avg', '🎯', '순방 장인', '최근 평균 등수 1위', function (a, b) { return a - b; });
    L.forEach(function (r) {
      var g = r.g || [], st = 0; for (var i = 0; i < g.length && g[i][0] <= 4; i++) st++;
      var lo = 0; for (var j = 0; j < g.length && g[j][0] >= 7; j++) lo++;
      if (st >= 3) (out[r.did] = out[r.did] || []).unshift(['🔥', st + '연속 순방', '최근 ' + st + '판 연속 4등 안']);
      if (lo >= 3) (out[r.did] = out[r.did] || []).push(['🧊', lo + '연속 7~8등', '최근 ' + lo + '판 연속 7~8등']);
    });
    return out;
  }
  function ago(t) { if (!t) return '-'; var m = Math.floor((Date.now() - t) / 60000); if (m < 1) return '방금'; if (m < 60) return m + '분 전'; var h = Math.floor(m / 60); if (h < 24) return h + '시간 전'; return Math.floor(h / 24) + '일 전'; }

  // ── 화면 ──
  function headHtml() {
    var mine = me() && T.board && T.board[me()], cd = mine && mine.up ? mine.up + COOL - Date.now() : 0;
    var btns = !me() ? '<button class="tf-b pri" onclick="tftLogin()">디스코드 로그인하고 내 롤체 등록</button>'
      : !mine ? '<button class="tf-b pri" onclick="tftRegOpen()">＋ 내 롤토체스 계정 등록</button>'
      : '<button class="tf-b pri" id="tf-up" onclick="tftRefresh()"' + (cd > 0 ? ' disabled' : '') + '>' + (cd > 0 ? '↻ ' + Math.ceil(cd / 60000) + '분 뒤 갱신 가능' : '↻ 내 정보 갱신') + '</button><button class="tf-b" onclick="tftRegOpen(true)">계정 바꾸기</button><button class="tf-b dn" onclick="tftRemove()">등록 해제</button>';
    var srt = [['tier', '티어순'], ['avg', '평균 등수순'], ['t4', '순방률순'], ['w', '1등 많은 순']];
    var cname = (document.title || '').split(/[|·\-]/)[0].trim();
    return '<div class="tf-top"><button class="tf-back" onclick="tftSwitch()">◀ 롤 전적으로</button><span class="tf-cm">' + esc(cname) + '</span><span class="tf-me">' + (me() && typeof _discordUser !== 'undefined' ? esc(_discordUser.displayName || _discordUser.username || '') : '') + '</span></div>' +
      '<div class="tf-head"><div class="tf-ttl"><b>♟️ 롤토체스 랭킹</b><span>등록한 회원 ' + Object.keys(T.board || {}).length + '명 · 최근 10판 기준 · 갱신은 1시간에 한 번</span></div>' +
      '<div class="tf-acts">' + btns + '</div></div>' +
      '<div class="tf-sort">' + srt.map(function (s) { return '<button class="' + (T.sort === s[0] ? 'on' : '') + '" onclick="tftSort(\'' + s[0] + '\')">' + s[1] + '</button>'; }).join('') + '<span class="tf-at">표 ' + ago(T.at) + ' 기준</span></div>';
  }
  function tierCell(r) {
    if (!r.r) return '<div class="tf-tier un"><span class="tf-em ph">?</span><div><b>언랭</b><small>랭크 기록 없음</small></div></div>';
    var em = emblem(r.r.t), col = TCOL[r.r.t] || '#aaa', high = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].indexOf(r.r.t) >= 0;
    var dl = typeof r.dl === 'number' && r.dl !== 0 ? '<em class="' + (r.dl > 0 ? 'up' : 'dn') + '">' + (r.dl > 0 ? '▲' : '▼') + Math.abs(r.dl) + '</em>' : '';
    return '<div class="tf-tier" style="--tc:' + col + '">' + (em ? '<img class="tf-em" src="' + em + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="tf-em ph"></span>') +
      '<div><b>' + TKO[r.r.t] + (high ? '' : ' ' + r.r.d) + '</b><small>' + r.r.lp + ' LP ' + dl + '</small></div></div>';
  }
  function gamesCell(r) {
    var g = r.g || []; if (!g.length) return '<span class="tf-dim">최근 기록 없음</span>';
    return '<div class="tf-gs">' + g.map(function (x) { return '<i class="p' + x[0] + (x[1] === 1100 ? '' : ' nr') + '" title="' + (QN[x[1]] || '기타') + ' · ' + x[0] + '등 · ' + new Date(x[2]).toLocaleDateString('ko-KR') + '">' + x[0] + '</i>'; }).join('') + '</div>';
  }
  function trCell(r) {
    var t = r.tr || []; if (!t.length) return '<span class="tf-dim">-</span>';
    return '<div class="tf-trs">' + t.slice(0, 2).map(function (x) { var i = trInfo(x[0]); return '<span class="tf-tr" title="최근 10판 중 ' + x[1] + '판">' + (i.icon ? '<img src="' + i.icon + '" alt="" onerror="this.remove()">' : '') + esc(i.name) + '<small>×' + x[1] + '</small></span>'; }).join('') + '</div>';
  }
  function unCell(r) {
    var u = (r.un || [])[0]; if (!u) return '<span class="tf-dim">-</span>';
    var i = unInfo(u[0]);
    return '<div class="tf-un c' + (i.cost || 0) + '" title="' + esc(i.name) + ' · 최근 10판 중 ' + u[1] + '판 · 최고 ' + u[2] + '성">' + (i.icon ? '<img src="' + i.icon + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="ph"></span>') + '<span><b>' + esc(i.name) + '</b><small>' + '★'.repeat(Math.min(3, u[2] || 1)) + ' · ' + u[1] + '판</small></span></div>';
  }
  function modeCell(r) {
    var o = [];
    if (r.du && r.du.t) o.push('<span title="더블업">👥 ' + TKO[r.du.t].slice(0, 2) + (['MASTER', 'GRANDMASTER', 'CHALLENGER'].indexOf(r.du.t) >= 0 ? '' : ' ' + r.du.d) + '</span>');
    if (r.tb && r.tb.t) { var tb = TURBO[r.tb.t] || [r.tb.t, '#aaa']; o.push('<span title="초고속 모드 ' + r.tb.r + '점" style="color:' + tb[1] + '">⚡ ' + tb[0] + '</span>'); }
    return o.length ? '<div class="tf-md">' + o.join('') + '</div>' : '<span class="tf-dim">-</span>';
  }
  function tableHtml() {
    var L = rows(), ti = titles(L);
    if (!L.length) return '<div class="tf-empty"><b>아직 등록한 회원이 없어요</b>디스코드 로그인하고 첫 번째로 롤토체스 계정을 등록해 보세요</div>';
    var h = '<div class="tf-tw"><table class="tf-t"><thead><tr><th>#</th><th class="l">소환사</th><th class="l">랭크 티어</th><th>판수</th><th class="l">최근 10판</th><th>평균 등수</th><th>순방률</th><th>1등</th><th class="l">주력 시너지</th><th class="l">최애 유닛</th><th class="l">다른 모드</th><th class="l">칭호</th><th>갱신</th></tr></thead><tbody>';
    L.forEach(function (r, i) {
      var s = r.s || {}, mine = r.did === me(), games = r.r ? (r.r.w || 0) + (r.r.l || 0) : 0;
      var avgCls = s.avg ? (s.avg <= 3.5 ? 'g' : s.avg <= 4.5 ? 'o' : 'b') : '';
      h += '<tr class="' + (mine ? 'me' : '') + (i < 3 && r.r ? ' top' + (i + 1) : '') + '">' +
        '<td class="rk">' + (i < 3 && r.r ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</td>' +
        '<td class="l"><div class="tf-nm"><b>' + esc(r.ln || '') + '</b>' + (r.tn ? '<small title="롤토체스는 다른 계정으로 등록했어요">♟️ ' + esc(r.tn) + '</small>' : '') + (mine ? '<em>나</em>' : '') + '</div></td>' +
        '<td class="l">' + tierCell(r) + '</td>' +
        '<td>' + (games ? games + '<small class="tf-u">판</small>' : '-') + '</td>' +
        '<td class="l">' + gamesCell(r) + '</td>' +
        '<td><b class="tf-avg ' + avgCls + '">' + (s.avg || '-') + '</b></td>' +
        '<td>' + (s.n ? '<div class="tf-bar"><i style="width:' + s.t4 + '%"></i><span>' + s.t4 + '%</span></div>' : '-') + '</td>' +
        '<td>' + (s.n ? (s.w ? '<b class="tf-w">' + s.w + '</b>' : '0') : '-') + '</td>' +
        '<td class="l">' + trCell(r) + '</td>' +
        '<td class="l">' + unCell(r) + '</td>' +
        '<td class="l">' + modeCell(r) + '</td>' +
        '<td class="l"><div class="tf-tt">' + (ti[r.did] || []).map(function (x) { return '<span title="' + esc(x[2]) + '">' + x[0] + ' ' + esc(x[1]) + '</span>'; }).join('') + '</div></td>' +
        '<td class="tf-dim">' + ago(r.up) + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }
  function draw() {
    var el = document.getElementById('tft-view'); if (!el) return;
    if (T.loading && !T.board) { el.innerHTML = '<div class="tf"><div class="tf-empty">롤토체스 랭킹을 불러오는 중…</div></div>'; return; }
    if (T.err && !T.board) { el.innerHTML = '<div class="tf"><div class="tf-empty"><b>불러오지 못했어요</b>' + esc(T.err) + '<br><button class="tf-b" onclick="tftReload()">다시 시도</button></div></div>'; return; }
    el.innerHTML = '<div class="tf">' + headHtml() + tableHtml() + '</div>' + modalHtml();
  }
  // 등록 창
  function modalHtml() { return '<div class="tf-mo" id="tf-mo" onclick="if(event.target===this)tftRegClose()"><div class="tf-mb" id="tf-mb"></div></div>'; }
  window.tftRegOpen = function (change) {
    var lk = typeof _discordLinkData !== 'undefined' ? _discordLinkData : null;
    if (!lk) { alert('먼저 이 커뮤니티에 소환사 계정을 등록해 주세요.\n디스코드 내전 포스트의 "🎮 소환사 계정 등록" 버튼으로 할 수 있어요.'); return; }
    var mb = document.getElementById('tf-mb'), mo = document.getElementById('tf-mo'); if (!mb) return;
    var ln = lk.riotName + '#' + lk.riotTag;
    mb.innerHTML = '<b class="tf-mt">♟️ 롤토체스 계정 ' + (change ? '바꾸기' : '등록') + '</b>' +
      '<p>연동된 소환사 계정 <b>' + esc(ln) + '</b>으로 등록할까요?</p>' +
      '<button class="tf-b pri wide" onclick="tftReg(false)">' + esc(ln) + ' 으로 등록</button>' +
      '<div class="tf-or">또는 다른 계정</div>' +
      '<p class="tf-sm">롤토체스를 다른 계정으로 한다면 그 계정을 넣어 주세요. 표에는 <b>' + esc(ln) + '</b> 이름이 나오고, 롤토체스 정보만 그 계정 것으로 보여요.</p>' +
      '<div class="tf-in"><input id="tf-rid" placeholder="이름#태그 (예: 롤체장인#KR1)" onkeydown="if(event.key===\'Enter\')tftReg(true)"><button class="tf-b" onclick="tftReg(true)">이 계정으로 등록</button></div>' +
      '<div class="tf-msg" id="tf-msg"></div>' + (change ? '<p class="tf-sm">계정을 바꾸는 것도 갱신처럼 1시간에 한 번만 할 수 있어요.</p>' : '') +
      '<button class="tf-b ghost wide" onclick="tftRegClose()">닫기</button>';
    mo.classList.add('on');
  };
  window.tftRegClose = function () { var mo = document.getElementById('tf-mo'); if (mo) mo.classList.remove('on'); };
  function needToken() {
    var t = dtoken(); if (t) return t;
    if (confirm('롤토체스 등록을 하려면 디스코드에 다시 로그인해야 해요. 로그인할까요?')) window.tftLogin();
    return null;
  }
  window.tftLogin = function () { try { sessionStorage.setItem('tft_after_login', '1'); } catch (e) {} if (typeof discordHeaderLogin === 'function') discordHeaderLogin(); };
  window.tftReg = async function (other) {
    var t = needToken(); if (!t || T.busy) return;
    var body = { op: 'register', dtoken: t, other: !!other }, msg = document.getElementById('tf-msg');
    if (other) {
      var v = (document.getElementById('tf-rid').value || '').trim(), k = v.lastIndexOf('#');
      if (k < 1) { msg.textContent = '이름#태그 형식으로 넣어 주세요'; return; }
      body.name = v.slice(0, k).trim(); body.tag = v.slice(k + 1).trim();
    }
    T.busy = true; msg.className = 'tf-msg'; msg.textContent = '롤토체스 정보를 불러오는 중… (10초 정도 걸려요)';
    try { var j = await post(body); putRow(j.did, j.row); window.tftRegClose(); draw(); toastT('등록했어요!'); }
    catch (e) { msg.className = 'tf-msg err'; msg.textContent = e.message; if (e.j && e.j.relogin) { try { sessionStorage.removeItem('discord_dtoken'); } catch (x) {} } }
    T.busy = false;
  };
  window.tftRefresh = async function () {
    var t = needToken(); if (!t || T.busy) return; var b = document.getElementById('tf-up');
    T.busy = true; if (b) { b.disabled = true; b.textContent = '갱신 중…'; }
    try { var j = await post({ op: 'refresh', dtoken: t }); putRow(j.did, j.row); toastT('갱신했어요'); }
    catch (e) { if (e.j && e.j.row) putRow(me(), e.j.row); toastT(e.message); }
    T.busy = false; draw();
  };
  window.tftRemove = async function () {
    if (!confirm('롤토체스 랭킹에서 내 정보를 지울까요?')) return; var t = needToken(); if (!t) return;
    try { await post({ op: 'remove', dtoken: t }); putRow(me(), null); draw(); toastT('등록을 해제했어요'); } catch (e) { toastT(e.message); }
  };
  window.tftSort = function (k) { T.sort = k; draw(); };
  window.tftReload = function () { T.err = ''; open(true); };
  function toastT(m) { if (typeof toast === 'function') { try { toast(m); return; } catch (e) {} } var d = document.createElement('div'); d.className = 'tf-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }

  // ── 전환 ──
  async function open(force) {
    T.loading = true; draw();
    try { await Promise.all([loadBoard(force), loadDD()]); T.err = ''; } catch (e) { T.err = e.message; }
    T.loading = false; draw();
  }
  window.tftSetMode = function (on) {
    T.on = !!on;
    document.body.classList.toggle('tft-on', T.on);   // 전적 표 · 필터 · 페이지 번호를 CSS로 숨겨요
    var v = document.getElementById('tft-view'), sw = document.getElementById('tft-switch-btn');
    // 롤토체스 화면은 페이지 맨 바깥으로 옮겨서, 나머지(헤더 · 탭 · 필터 · 전적 표)를 전부 가려도 이것만 보이게
    if (v && v.parentNode !== document.body) document.body.appendChild(v);
    if (v) v.style.display = on ? '' : 'none';
    if (sw) { sw.classList.toggle('on', T.on); sw.innerHTML = on ? '⚔️ 롤 전적으로 돌아가기' : '♟️ 롤토체스 랭킹 보기'; }
    if (on) open(false);
  };
  // ── 아케이드풍 전환 화면: 픽셀 타일이 화면을 덮고 → "TFT MODE" → 타일이 걷히면 바뀐 화면 ──
  var _fx = false;
  function arcade(toTft, mid) {
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cols = window.innerWidth < 640 ? 8 : 16, rws = window.innerWidth < 640 ? 14 : 9, hold = reduce ? 200 : 1500, span = (cols + rws) * 18 + 260, td = reduce ? 0 : Math.max(0, span - 300);
    var pal = toTft ? ['#120A24', '#FFD34D', '#FF5DA2', '#3DE3FF'] : ['#04141A', '#0AC8B9', '#C8AA6E', '#FF4E5E'];
    var o = document.createElement('div'); o.className = 'tfx';
    o.style.cssText = '--c:' + cols + ';--r:' + rws + ';--bg:' + pal[0] + ';--a1:' + pal[1] + ';--a2:' + pal[2] + ';--a3:' + pal[3] + ';--hold:' + hold + 'ms;--td:' + td + 'ms;--txt:' + (hold + 60 - td) + 'ms';
    var tiles = '';
    for (var y = 0; y < rws; y++) for (var x = 0; x < cols; x++) {
      var d = toTft ? (x + y) * 18 : ((cols - 1 - x) + y) * 18;   // 대각선으로 쓸어 덮어요 (돌아갈 땐 반대 방향)
      tiles += '<i style="--d:' + (reduce ? 0 : d) + 'ms"></i>';
    }
    o.innerHTML = '<div class="tfx-g">' + tiles + '</div><div class="tfx-c">' +
      '<div class="tfx-p">' + (toTft ? 'PLAYER 2 HAS ENTERED' : 'CONTINUE?') + '</div>' +
      '<div class="tfx-t">' + (toTft ? 'TFT<br>MODE' : 'LOL<br>MODE') + '</div>' +
      '<div class="tfx-k">' + (toTft ? '♟️ 롤토체스 랭킹' : '⚔️ 롤 전적') + '</div>' +
      (toTft ? '<div class="tfx-hp"><b></b><b></b><b></b><b></b><b></b><b></b><b></b><b></b></div>' : '') +
      '<div class="tfx-s">' + (toTft ? '▶ PRESS START' : '▶ INSERT COIN') + '</div></div>';
    document.body.appendChild(o);
    setTimeout(mid, reduce ? 50 : span);                      // 다 덮였을 때 화면을 바꿔요
    setTimeout(function () { o.remove(); _fx = false; }, (reduce ? 300 : span + hold + 300));
  }
  window.tftToggle = function () {
    if (_fx) return; _fx = true;
    var to = !T.on;
    arcade(to, function () { window.tftSetMode(to); window.scrollTo(0, 0); });
  };
  window.tftIsOn = function () { return T.on; };
  // 로그인하고 돌아오면 등록 창을 바로 열어요
  window.tftAfterLogin = function () {
    var f = null; try { f = sessionStorage.getItem('tft_after_login'); sessionStorage.removeItem('tft_after_login'); } catch (e) {}
    if (f) { window.tftSetMode(true); setTimeout(function () { if (typeof _discordLinkData !== 'undefined' && _discordLinkData) window.tftRegOpen(); }, 1500); }
  };
})();
