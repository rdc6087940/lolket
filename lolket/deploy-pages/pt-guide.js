/* ══ 💰 포인트 받는 법 · 현황 (stats.html · 처음 열 때 불러와요) ══
 *  - 지금 받을 수 있는 것: 출석 · 달성한 주간 미션 · 바로 받는 업적 (디스코드 로그인 + 소환사 연동 시)
 *  - 이번 주 포인트 미션 진행도
 *  - 이 커뮤니티의 포인트 받는 방법: 열려 있으면 조건과 금액, 닫혀 있으면 "현재 [커뮤니티]에서 닫아놓았어요"
 *  포인트를 직접 주고받지는 않아요 · 받기 버튼은 기존 지갑 · 주간 미션 · 업적 창을 열어요 (화폐는 서버가 처리)
 */
(function () {
  'use strict';
  var API = (typeof WORKER_URL !== 'undefined' ? WORKER_URL : 'https://api.roonging.com');
  var CSS = [
    '.pg{position:fixed;inset:0;z-index:9300;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(3,6,10,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;transition:opacity .25s}',
    '.pg.on{opacity:1}',
    '.pg-box{position:relative;width:100%;max-width:640px;max-height:calc(100vh - 3rem);display:flex;flex-direction:column;overflow:hidden;border-radius:22px;font-family:"IBM Plex Sans KR",sans-serif;color:#E9ECF1;background:radial-gradient(120% 60% at 100% 0%,rgba(255,196,0,.13),transparent 60%),radial-gradient(90% 50% at 0% 100%,rgba(43,217,197,.08),transparent 60%),#0B1017;border:1px solid rgba(255,211,77,.22);box-shadow:0 40px 100px -30px rgba(0,0,0,.95),inset 0 1px 0 rgba(255,255,255,.06);transform:translateY(18px) scale(.97);transition:transform .45s cubic-bezier(.16,1,.3,1)}',
    '.pg.on .pg-box{transform:none}',
    '.pg-x{position:absolute;top:14px;right:14px;z-index:3;width:34px;height:34px;border-radius:11px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#C9D1DC;font-size:18px;cursor:pointer;transition:background .15s,transform .15s}',
    '.pg-x:hover{background:rgba(255,255,255,.12);transform:rotate(90deg)}',
    /* 히어로 */
    '.pg-hero{position:relative;flex-shrink:0;display:flex;align-items:center;gap:16px;padding:22px 60px 18px 22px;overflow:hidden}',
    '.pg-hero:after{content:"";position:absolute;left:22px;right:22px;bottom:0;height:1px;background:linear-gradient(90deg,transparent,rgba(255,211,77,.35),transparent)}',
    '.pg-coin{position:relative;flex-shrink:0;width:62px;height:62px;perspective:400px}',
    '.pg-coin i{position:absolute;inset:0;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:28px;font-weight:900;color:#5A3A00;background:radial-gradient(circle at 32% 28%,#FFF3B8,#FFD34D 38%,#E39A1C 72%,#A86400);box-shadow:inset 0 -4px 8px rgba(120,60,0,.45),inset 0 3px 6px rgba(255,255,255,.6),0 10px 28px -8px rgba(255,190,40,.8);animation:pgSpin 4.2s cubic-bezier(.45,0,.55,1) infinite}',
    '.pg-coin:after{content:"";position:absolute;left:8px;right:8px;bottom:-10px;height:8px;border-radius:50%;background:rgba(255,190,40,.28);filter:blur(4px);animation:pgShadow 4.2s ease-in-out infinite}',
    '@keyframes pgSpin{0%,100%{transform:rotateY(0) translateY(0)}20%{transform:rotateY(-28deg) translateY(-5px)}40%{transform:rotateY(22deg) translateY(-2px)}60%{transform:rotateY(0) translateY(0)}}',
    '@keyframes pgShadow{0%,50%,100%{transform:scaleX(1);opacity:1}25%{transform:scaleX(.7);opacity:.6}}',
    '.pg-spark{position:absolute;width:6px;height:6px;border-radius:50%;background:#FFE58A;box-shadow:0 0 10px #FFD34D;opacity:0;animation:pgSpark 2.6s ease-in-out infinite}',
    '@keyframes pgSpark{0%{opacity:0;transform:scale(.2) translateY(0)}30%{opacity:1}100%{opacity:0;transform:scale(1) translateY(-26px)}}',
    '.pg-hi{flex:1;min-width:0}',
    '.pg-hi small{display:block;font-size:11.5px;font-weight:700;color:#C9A55A;letter-spacing:.3px}',
    '.pg-hi h3{margin:2px 0 0;font-size:21px;font-weight:800;letter-spacing:-.3px;background:linear-gradient(90deg,#FFF1C4,#FFD34D 45%,#FFB547);-webkit-background-clip:text;background-clip:text;color:transparent}',
    '.pg-bal{display:inline-flex;align-items:baseline;gap:5px;margin-top:7px;padding:5px 12px;border-radius:999px;background:rgba(255,211,77,.1);border:1px solid rgba(255,211,77,.3);font-size:12px;font-weight:700;color:#FFE08A}',
    '.pg-bal b{font-size:17px;font-weight:900;font-variant-numeric:tabular-nums;color:#FFF1C4}',
    '.pg-bal.no{background:rgba(255,255,255,.04);border-color:rgba(255,255,255,.12);color:#A3ACBA;cursor:pointer}',
    /* 본문 */
    '.pg-body{flex:1;min-height:0;overflow-y:auto;padding:16px 20px 22px;display:flex;flex-direction:column;gap:18px;scrollbar-width:thin;scrollbar-color:rgba(255,211,77,.35) transparent}',
    '.pg-body::-webkit-scrollbar{width:8px}.pg-body::-webkit-scrollbar-thumb{background:rgba(255,211,77,.3);border-radius:8px}',
    '.pg-sh{display:flex;align-items:center;gap:8px;margin:0 0 9px;font-size:13.5px;font-weight:800}',
    '.pg-sh em{font-style:normal;font-size:11px;font-weight:800;padding:2px 8px;border-radius:999px;background:rgba(255,211,77,.15);color:#FFD34D}',
    '.pg-sh small{margin-left:auto;font-size:11px;font-weight:600;color:#6E7888}',
    '.pg-in{animation:pgUp .5s cubic-bezier(.16,1,.3,1) both}',
    '@keyframes pgUp{from{opacity:0;transform:translateY(12px)}}',
    /* 지금 받을 수 있어요 */
    '.pg-now{display:flex;flex-direction:column;gap:7px}',
    '.pg-it{position:relative;display:flex;align-items:center;gap:12px;padding:11px 12px;border-radius:14px;background:linear-gradient(90deg,rgba(255,211,77,.12),rgba(255,211,77,.03));border:1px solid rgba(255,211,77,.3);overflow:hidden}',
    '.pg-it:before{content:"";position:absolute;top:0;bottom:0;width:40%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.12),transparent);transform:translateX(-160%) skewX(-18deg);animation:pgShine 3.6s ease-in-out infinite}',
    '@keyframes pgShine{0%,55%{transform:translateX(-160%) skewX(-18deg)}100%{transform:translateX(360%) skewX(-18deg)}}',
    '.pg-it .ic{flex-shrink:0;width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:20px;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.08);overflow:hidden}',
    '.pg-it .ic img{width:100%;height:100%;object-fit:cover}',
    '.pg-it .tx{flex:1;min-width:0}.pg-it .tx b{display:block;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pg-it .tx span{display:block;font-size:11.5px;color:#A3ACBA;margin-top:1px}',
    '.pg-amt{flex-shrink:0;font-size:12.5px;font-weight:900;color:#FFE08A;white-space:nowrap}',
    '.pg-go{position:relative;flex-shrink:0;height:34px;padding:0 14px;border-radius:10px;border:0;background:linear-gradient(180deg,#FFE08A,#F2A93B);color:#2A1700;font:800 12.5px "IBM Plex Sans KR",sans-serif;cursor:pointer;box-shadow:0 6px 18px -8px rgba(255,190,40,.9);animation:pgBob 2.2s ease-in-out infinite;transition:filter .15s,transform .15s}',
    '.pg-go:hover{filter:brightness(1.07)}.pg-go:active{transform:scale(.95)}.pg-go:disabled{filter:saturate(.3);animation:none;cursor:default}',
    '@keyframes pgBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}',
    '.pg-empty{padding:16px;border-radius:14px;text-align:center;font-size:12.5px;line-height:1.6;color:#8B95A3;background:rgba(255,255,255,.03);border:1px dashed rgba(255,255,255,.1)}',
    '.pg-note{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:rgba(88,101,242,.1);border:1px solid rgba(88,101,242,.35);font-size:12.5px;line-height:1.55;color:#C9CEFF}',
    '.pg-note span{flex:1}.pg-note button{flex-shrink:0;height:34px;padding:0 13px;border-radius:10px;border:0;background:#5865F2;color:#fff;font:800 12px "IBM Plex Sans KR",sans-serif;cursor:pointer}',
    '.pg-note.gold{background:rgba(255,211,77,.08);border-color:rgba(255,211,77,.3);color:#FFE08A}.pg-note.gold button{background:linear-gradient(180deg,#FFE08A,#F2A93B);color:#2A1700}',
    /* 이번 주 진행 */
    '.pg-prog{display:grid;grid-template-columns:1fr 1fr;gap:7px}',
    '.pg-pr{padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07)}',
    '.pg-pr .t{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700}.pg-pr .t b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pg-pr .t em{font-style:normal;font-size:11px;color:#FFE08A;font-weight:800}',
    '.pg-pr .bar{margin-top:7px;height:6px;border-radius:4px;background:rgba(255,255,255,.07);overflow:hidden}.pg-pr .bar u{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(90deg,#2BD9C5,#FFD34D);transition:width 1.1s cubic-bezier(.16,1,.3,1)}',
    '.pg-pr small{display:block;margin-top:5px;font-size:10.5px;color:#6E7888;font-variant-numeric:tabular-nums}',
    /* 받는 방법 카드 */
    '.pg-ways{display:grid;grid-template-columns:1fr 1fr;gap:9px}',
    '.pg-w{position:relative;padding:14px 14px 13px;border-radius:16px;background:linear-gradient(180deg,#131A23,#0E141B);border:1px solid rgba(255,255,255,.08);overflow:hidden;transition:transform .25s cubic-bezier(.2,.8,.2,1),border-color .25s,box-shadow .25s}',
    '.pg-w.open{border-color:color-mix(in srgb,var(--wc) 45%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--wc) 12%,transparent)}',
    '.pg-w.open:before{content:"";position:absolute;inset:-1px;border-radius:16px;padding:1px;background:conic-gradient(from var(--pga,0deg),transparent 0 70%,var(--wc) 85%,transparent 100%);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:pgRot 4s linear infinite;opacity:.9;pointer-events:none}',
    '@property --pga{syntax:"<angle>";inherits:false;initial-value:0deg}',
    '@keyframes pgRot{to{--pga:360deg}}',
    '.pg-w.open:hover{transform:translateY(-3px);box-shadow:0 14px 30px -16px var(--wc)}',
    '.pg-w .hd{display:flex;align-items:center;gap:9px}',
    '.pg-w .ic{width:36px;height:36px;border-radius:11px;display:grid;place-items:center;font-size:18px;background:color-mix(in srgb,var(--wc) 16%,transparent);border:1px solid color-mix(in srgb,var(--wc) 35%,transparent)}',
    '.pg-w.open .ic{animation:pgPop 2.8s ease-in-out infinite}',
    '@keyframes pgPop{0%,100%{transform:scale(1) rotate(0)}10%{transform:scale(1.12) rotate(-8deg)}20%{transform:scale(1) rotate(0)}}',
    '.pg-w .hd b{flex:1;font-size:13.5px}',
    '.pg-st{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:999px}',
    '.pg-w.open .pg-st{color:#7FF0CF;background:rgba(43,217,197,.12)}.pg-w.open .pg-st i{width:6px;height:6px;border-radius:50%;background:#2BD9C5;animation:pgDot 1.6s infinite}',
    '@keyframes pgDot{0%{box-shadow:0 0 0 0 rgba(43,217,197,.7)}70%{box-shadow:0 0 0 7px rgba(43,217,197,0)}100%{box-shadow:0 0 0 0 rgba(43,217,197,0)}}',
    '.pg-w .big{margin-top:10px;font-size:19px;font-weight:900;letter-spacing:-.3px;color:var(--wc);font-variant-numeric:tabular-nums}',
    '.pg-w .big small{font-size:11.5px;font-weight:700;color:#A3ACBA;margin-left:3px}',
    '.pg-w .ds{margin-top:4px;font-size:11.5px;line-height:1.55;color:#A3ACBA}',
    '.pg-w .lk{margin-top:9px;height:30px;padding:0 11px;border-radius:9px;border:1px solid color-mix(in srgb,var(--wc) 40%,transparent);background:color-mix(in srgb,var(--wc) 10%,transparent);color:var(--wc);font:800 11.5px "IBM Plex Sans KR",sans-serif;cursor:pointer;transition:background .15s}',
    '.pg-w .lk:hover{background:color-mix(in srgb,var(--wc) 20%,transparent)}',
    '.pg-w.shut{filter:saturate(.15);opacity:.72}',
    '.pg-w.shut .pg-st{color:#8B95A3;background:rgba(255,255,255,.06)}',
    '.pg-w.shut .cl{margin-top:10px;display:flex;align-items:center;gap:7px;padding:9px 10px;border-radius:10px;background:rgba(0,0,0,.22);font-size:11.5px;line-height:1.5;color:#C9D1DC}',
    '.pg-w.shut .cl:before{content:"🔒";font-size:13px}',
    '.pg-sk{height:64px;border-radius:14px;background:linear-gradient(90deg,rgba(255,255,255,.03),rgba(255,255,255,.07),rgba(255,255,255,.03));background-size:200% 100%;animation:pgSk 1.2s linear infinite}',
    '@keyframes pgSk{from{background-position:200% 0}to{background-position:-200% 0}}',
    '@media(max-width:600px){.pg{padding:0;align-items:flex-end}.pg-box{max-width:none;max-height:92vh;border-radius:22px 22px 0 0;transform:translateY(100%)}.pg.on .pg-box{transform:none}.pg-hero{padding:20px 56px 16px 18px}.pg-coin{width:52px;height:52px}.pg-coin i{font-size:24px}.pg-hi h3{font-size:19px}.pg-body{padding:14px 14px 24px}.pg-ways,.pg-prog{grid-template-columns:1fr}.pg-it{padding:10px}.pg-it .ic{width:36px;height:36px}}',
    '@media(prefers-reduced-motion:reduce){.pg *,.pg-box{animation:none!important;transition:none!important}}'
  ].join('\n');
  if (!document.getElementById('pg-css')) { var st = document.createElement('style'); st.id = 'pg-css'; st.textContent = CSS; document.head.appendChild(st); }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function cname() { var e = document.getElementById('server-name'); var t = e ? String(e.textContent || '').replace(/\s*전적\s*$/, '').trim() : ''; return t || '이 커뮤니티'; }
  function cid() { return typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''; }
  function dtoken() { return typeof _wmDtoken === 'function' ? _wmDtoken() : null; }
  function loggedIn() { return typeof _discordUser !== 'undefined' && _discordUser && _discordUser.id; }
  async function pts(body) {
    var r = await fetch(API + '/points', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: cid() }, body)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    return j;
  }
  async function postJ(path, body) { var r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }

  // ── 창 ──
  function pop() {
    var p = document.getElementById('pg-pop');
    if (p) return p;
    p = document.createElement('div'); p.id = 'pg-pop'; p.className = 'pg';
    p.innerHTML = '<div class="pg-box" role="dialog" aria-modal="true" aria-label="포인트 받는 법"><button class="pg-x" aria-label="닫기" onclick="closePtGuide()">×</button>' +
      '<div class="pg-hero" id="pg-hero"></div><div class="pg-body" id="pg-body"></div></div>';
    p.addEventListener('click', function (e) { if (e.target === p) window.closePtGuide(); });
    document.body.appendChild(p);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && p.style.display === 'flex') window.closePtGuide(); });
    return p;
  }
  window.closePtGuide = function () {
    var p = document.getElementById('pg-pop'); if (!p || p.style.display === 'none') return;
    p.classList.remove('on'); clearTimeout(p._t); p._t = setTimeout(function () { p.style.display = 'none'; }, 260); document.body.style.overflow = '';
  };
  function go(fn) { window.closePtGuide(); setTimeout(fn, 180); }
  window._pgGo = function (k, id) {
    if (k === 'wallet') go(function () { if (typeof openPtWallet === 'function') openPtWallet(); });
    else if (k === 'wm') go(function () { if (typeof openMyWeeklyMission === 'function') openMyWeeklyMission(); });
    else if (k === 'ach') go(function () { if (typeof openAchievementsPopup === 'function') openAchievementsPopup(); });
    else if (k === 'casino') location.href = 'casino.html?cid=' + encodeURIComponent(cid());
    else if (k === 'login') { try { sessionStorage.setItem('pg_open_after_login', '1'); } catch (e) {} if (typeof discordHeaderLogin === 'function') discordHeaderLogin(); }
    else if (k === 'achget' && id) {
      var b = document.querySelector('[data-pgach="' + id + '"]'); if (b) { b.disabled = true; b.textContent = '받는 중…'; }
      Promise.resolve(typeof _claimAchievement === 'function' ? _claimAchievement(id) : null).finally(function () { setTimeout(function () { window.openPtGuide(true); }, 700); });
    }
  };

  // ── 데이터 ──
  var unit = '';
  async function load() {
    var D = { cfg: null, casino: null, missions: [], achs: [], me: null, member: null, collected: [], val: null };
    var tasks = [
      pts({ op: 'cfg', withCasino: true }).then(function (j) { D.cfg = j && j.cfg; D.casino = j && j.casino; }),
      (typeof _wmLoadConfig === 'function' ? _wmLoadConfig() : Promise.resolve([])).then(function (m) { D.missions = m || []; }).catch(function () {}),
      (typeof _achListLoaded !== 'undefined' && !_achListLoaded && typeof loadAchievementList === 'function' ? loadAchievementList() : Promise.resolve()).catch(function () {})
    ];
    if (loggedIn() && dtoken()) tasks.push(pts({ op: 'me', dtoken: dtoken() }).then(function (j) { if (j && j.ok) D.me = j; }).catch(function () {}));
    await Promise.all(tasks);
    D.achs = (typeof _achievementList !== 'undefined' && _achievementList) || [];
    unit = (D.cfg && D.cfg.unit) || '';
    // 내 멤버 (전적의 내 계정) → 주간 미션 진행 · 업적 보유
    var pid = typeof _getMyPuuId === 'function' ? _getMyPuuId() : null;
    D.member = pid && typeof allData !== 'undefined' && allData ? allData.find(function (m) { return m.puu_id === pid; }) : null;
    if (D.member && loggedIn()) {
      if (typeof _memberAchievements !== 'undefined' && (!_memberAchievements || !Object.keys(_memberAchievements).length) && typeof loadMemberAchievementsAll === 'function') { try { await loadMemberAchievementsAll(); } catch (e) {} }
      if (D.missions.length) {
        try {
          var puu = D.member.puu_id, count = typeof _calcWeeklyCountFromCache === 'function' ? _calcWeeklyCountFromCache(puu) : null;
          var needOther = D.missions.some(function (m) { return m.kind !== 'games'; });
          var res = await Promise.all([
            postJ('/weekly-mission-rewards-read', { communityId: cid() }),
            needOther ? postJ('/weekly-mission-progress', { communityId: cid(), puuId: puu }).catch(function () { return null; }) : null,
            count === null ? postJ('/member-analysis-read', { communityId: cid(), puuId: puu, mode: 'custom' }).catch(function () { return null; }) : null
          ]);
          if (count === null) { var a = res[2]; count = a && a.ok && a.data && a.data.meta && a.data.meta.weeklyTs >= (typeof _getMondayTs === 'function' ? _getMondayTs() : 0) ? (a.data.meta.weeklyCount || 0) : 0; }
          D.collected = (res[0] && res[0].ok && res[0].data && res[0].data[puu]) || [];
          var P = res[1] && res[1].ok ? res[1].progress : null;
          D.val = function (m) {
            if (m.kind === 'games') return count || 0;
            if (!P) return null;
            if (m.kind === 'lane') return (P.lane && P.lane[m.param]) || 0;
            if (m.kind === 'type') return (P.type && P.type[m.param]) || 0;
            if (m.kind === 'clean') return P.pen ? 0 : (P.games || 0);
            if (m.kind === 'czplay' || m.kind === 'czwin') return (P[m.kind] && P[m.kind][m.param || 'all']) || 0;
            return P[m.kind] || 0;
          };
        } catch (e) {}
      }
    }
    return D;
  }

  // ── 그리기 ──
  function heroHtml(D) {
    var c = D.cfg || {}, w = D.me && D.me.wallet;
    var sp = [[8, 14, 0], [52, 6, .7], [46, 50, 1.4], [4, 44, 2]].map(function (x) { return '<span class="pg-spark" style="left:' + x[0] + 'px;top:' + x[1] + 'px;animation-delay:' + x[2] + 's"></span>'; }).join('');
    var bal = !loggedIn() ? '' : w ? '<span class="pg-bal">내 지갑 <b id="pg-balv" data-v="' + (w.bal || 0) + '">0</b> ' + esc(c.unit || '') + '</span>'
      : '<span class="pg-bal no" onclick="_pgGo(\'wallet\')">🪙 아직 지갑이 없어요 · 만들기 ›</span>';
    return '<div class="pg-coin"><i>' + esc(String(c.unit || '₩').slice(0, 2)) + '</i>' + sp + '</div>' +
      '<div class="pg-hi"><small>' + esc(cname()) + ' · ' + esc(c.name || '포인트') + '</small><h3>포인트 받는 법</h3>' + bal + '</div>';
  }
  function countUp(el) {
    if (!el) return; var to = +el.getAttribute('data-v') || 0, t0 = performance.now(), dur = 900;
    (function step(t) { var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(Math.round(to * e)); if (k < 1) requestAnimationFrame(step); })(t0);
  }
  var WM_I = { games: '🎮', wins: '🏆', host: '🎙️', lane: '🧭', type: '🗂️', dcjoin: '💬', attend: '📅', send: '💸', buy: '🛍️', bet: '🎲', bethit: '🎯', clean: '🕊️', czplay: '🎰', czwin: '🃏' };
  function mLabel(m) { return m.label || (typeof _wmAuto === 'function' ? _wmAuto(m) : m.kind + ' ' + m.threshold); }
  function nowHtml(D) {
    var cn = esc(cname());
    if (!loggedIn()) return '<div class="pg-note"><span>디스코드로 로그인하면 <b>지금 받을 수 있는 포인트</b>와 이번 주 진행 상황도 보여드려요</span><button onclick="_pgGo(\'login\')">로그인</button></div>';
    var c = D.cfg || {}, w = D.me && D.me.wallet, items = [], d = 0;
    var it = function (ic, title, sub, amt, btn) { items.push('<div class="pg-it pg-in" style="animation-delay:' + (120 + d++ * 70) + 'ms"><div class="ic">' + ic + '</div><div class="tx"><b>' + title + '</b><span>' + sub + '</span></div>' + (amt ? '<span class="pg-amt">' + amt + '</span>' : '') + btn + '</div>'); };
    // 출석
    if (c.attend && c.attend.on && c.attend.amt > 0 && w && !w.frz && w.lastAtt !== (D.me && D.me.today)) it('📅', '오늘 출석 보상', '지갑에서 출석 버튼을 눌러요', '+' + fmt(c.attend.amt) + ' ' + esc(unit), '<button class="pg-go" onclick="_pgGo(\'wallet\')">받기</button>');
    // 달성한 주간 미션
    if (D.val) D.missions.forEach(function (m) {
      var v = D.val(m), done = typeof _wmClaimed === 'function' && _wmClaimed(D.collected, m);
      if (!done && v != null && v >= m.threshold) it(esc(m.emoji || WM_I[m.kind] || '🎯'), esc(mLabel(m)), '이번 주 주간 미션 달성', m.ptsOn && m.pts > 0 ? '+' + fmt(m.pts) + ' ' + esc(unit) : '리워드', '<button class="pg-go" onclick="_pgGo(\'wm\')">받기</button>');
    });
    // 바로 받는 업적 (아직 없는 것)
    var pid = D.member && D.member.puu_id, mine = pid && typeof _memberAchievements !== 'undefined' && _memberAchievements ? _memberAchievements[pid] || {} : null;
    if (mine) D.achs.filter(function (a) { return (a.grantType || 'instant') === 'instant' && !mine[a.id]; }).slice(0, 8).forEach(function (a) {
      var ic = a.imageUrl ? '<img src="' + esc(a.imageUrl) + '" alt="">' : esc(a.icon || '🏆');
      it(ic, esc(a.title || a.id), '업적 · 누르면 바로 받아요', a.ptsOn && a.pts > 0 ? '+' + fmt(a.pts) + ' ' + esc(unit) : '', '<button class="pg-go" data-pgach="' + esc(a.id) + '" onclick="_pgGo(\'achget\',\'' + esc(a.id) + '\')">받기</button>');
    });
    var h = '<div class="pg-sec pg-in" style="animation-delay:60ms"><div class="pg-sh">✨ 지금 받을 수 있어요' + (items.length ? '<em>' + items.length + '</em>' : '') + '</div>';
    if (!w) h += '<div class="pg-note gold" style="margin-bottom:7px"><span>포인트는 <b>지갑</b>으로 들어와요. 먼저 지갑을 만들어 주세요</span><button onclick="_pgGo(\'wallet\')">지갑 만들기</button></div>';
    if (!D.member) h += '<div class="pg-note gold" style="margin-bottom:7px"><span>이 커뮤니티 전적에서 내 소환사를 찾지 못했어요. 소환사 계정을 연동하면 미션 · 업적도 확인해 드려요</span></div>';
    h += items.length ? '<div class="pg-now">' + items.join('') + '</div>' : '<div class="pg-empty">지금 바로 받을 수 있는 건 없어요<br>아래 방법으로 ' + cn + '의 ' + esc(c.name || '포인트') + '를 모아 보세요 ✨</div>';
    return h + '</div>';
  }
  function progHtml(D) {
    if (!D.val) return '';
    var L = D.missions.filter(function (m) { return m.ptsOn && m.pts > 0 && !(typeof _wmClaimed === 'function' && _wmClaimed(D.collected, m)); })
      .map(function (m) { var v = D.val(m); return { m: m, v: v, p: v == null ? 0 : Math.min(1, v / m.threshold) }; }).filter(function (x) { return x.v != null && x.p < 1; })
      .sort(function (a, b) { return b.p - a.p; }).slice(0, 4);
    if (!L.length) return '';
    return '<div class="pg-sec pg-in" style="animation-delay:180ms"><div class="pg-sh">🎯 이번 주 포인트 미션 진행<small>' + (typeof _wmFmtLeft === 'function' ? '초기화까지 ' + esc(_wmFmtLeft()) : '') + '</small></div><div class="pg-prog">' +
      L.map(function (x) { return '<div class="pg-pr"><div class="t"><span>' + esc(x.m.emoji || WM_I[x.m.kind] || '🎯') + '</span><b>' + esc(mLabel(x.m)) + '</b><em>+' + fmt(x.m.pts) + '</em></div><div class="bar"><u data-w="' + Math.round(x.p * 100) + '"></u></div><small>' + fmt(x.v) + ' / ' + fmt(x.m.threshold) + '</small></div>'; }).join('') + '</div></div>';
  }
  function waysHtml(D) {
    var c = D.cfg || {}, cn = esc(cname()), u = esc(unit), W = [];
    var shut = '현재 ' + cn + '에서 닫아놓았어요';
    var at = c.attend || {}, mt = c.match || {}, vc = c.vc || {};
    W.push({ ic: '📅', t: '출석 보상', col: '#FFD34D', on: !!(at.on && at.amt > 0), big: '+' + fmt(at.amt) + '<small>' + u + ' / 하루</small>', ds: '지갑에서 하루에 한 번 출석 버튼을 누르면 받아요', lk: ['wallet', '지갑 열기'] });
    var mParts = []; if (mt.win > 0) mParts.push('승 +' + fmt(mt.win)); if (mt.lose > 0) mParts.push('패 +' + fmt(mt.lose)); if (mt.host > 0) mParts.push('진행 +' + fmt(mt.host));
    W.push({ ic: '⚔️', t: '내전 보상', col: '#FF8A5B', on: !!(mt.on && mParts.length), big: mParts.join(' · ') + '<small>' + u + ' / 판</small>', ds: '내전 결과가 정해지면 판마다 지갑으로 들어와요 · 진행자는 진행 보상도 받아요' });
    var wmP = D.missions.filter(function (m) { return m.ptsOn && m.pts > 0; }), wmSum = wmP.reduce(function (s, m) { return s + (+m.pts || 0); }, 0);
    W.push({ ic: '🎯', t: '주간 미션', col: '#2BD9C5', on: wmP.length > 0, big: '최대 +' + fmt(wmSum) + '<small>' + u + ' / 주</small>', ds: '포인트 보상이 걸린 미션 ' + wmP.length + '개 · 매주 월요일 0시에 새로 시작해요', lk: ['wm', '주간 미션 보기'] });
    var acP = D.achs.filter(function (a) { return a.ptsOn && a.pts > 0; }), acMax = acP.reduce(function (s, a) { return Math.max(s, +a.pts || 0); }, 0);
    W.push({ ic: '🏆', t: '업적 보상', col: '#F59E0B', on: acP.length > 0, big: '최대 +' + fmt(acMax) + '<small>' + u + ' / 업적</small>', ds: '포인트가 걸린 업적 ' + acP.length + '개 · 업적을 받으면 지갑으로 들어와요', lk: ['ach', '업적 보기'] });
    W.push({ ic: '🎙️', t: '음성방 보상', col: '#8B9BFF', on: !!(vc.on && vc.amt > 0), big: '+' + fmt(vc.amt) + '<small>' + u + ' / ' + fmt(vc.min || 10) + '분</small>', ds: '디스코드 음성방에 함께 있던 시간만큼 6시간마다 들어와요' + (vc.cap > 0 ? ' · 하루 최대 ' + fmt(vc.cap) + ' ' + u : '') + ' · 혼자 있거나 헤드셋 음소거 중인 시간은 빼요' });
    W.push({ ic: '💸', t: '송금 받기', col: '#5BD38B', on: c.sendOn !== false, big: '멤버끼리<small>주고받기</small>', ds: '다른 멤버가 내 지갑으로 보내 줄 수 있어요' + (c.feePct > 0 ? ' · 보낼 때 수수료 ' + c.feePct + '%' : '') });
    if (D.casino) W.push({ ic: '🎰', t: '카지노', col: '#FF6FB1', on: !!D.casino.on, big: '운에 맡기기<small>늘거나 줄어요</small>', ds: '블랙잭 · 홀짝 · 하이로우 같은 게임으로 늘릴 수 있어요 · 잃을 수도 있어요', lk: ['casino', '카지노 가기'] });
    var nOn = W.filter(function (w) { return w.on; }).length;
    W.sort(function (a, b) { return (b.on ? 1 : 0) - (a.on ? 1 : 0); });
    return '<div class="pg-sec pg-in" style="animation-delay:240ms"><div class="pg-sh">🪙 ' + cn + '에서 포인트 모으는 방법<em>' + nOn + '개 열림</em></div><div class="pg-ways">' +
      W.map(function (w, i) {
        return '<div class="pg-w pg-in ' + (w.on ? 'open' : 'shut') + '" style="--wc:' + w.col + ';animation-delay:' + (300 + i * 70) + 'ms"><div class="hd"><span class="ic">' + w.ic + '</span><b>' + w.t + '</b><span class="pg-st">' + (w.on ? '<i></i>열림' : '닫힘') + '</span></div>' +
          (w.on ? '<div class="big">' + w.big + '</div><div class="ds">' + w.ds + '</div>' + (w.lk ? '<button class="lk" onclick="_pgGo(\'' + w.lk[0] + '\')">' + w.lk[1] + ' ›</button>' : '') : '<div class="cl">' + shut + '</div>') + '</div>';
      }).join('') + '</div></div>';
  }
  function skel() { return '<div class="pg-sk"></div><div class="pg-sk" style="height:110px"></div><div class="pg-ways"><div class="pg-sk" style="height:120px"></div><div class="pg-sk" style="height:120px"></div></div>'; }

  window.openPtGuide = async function (keep) {
    var p = pop(), hero = document.getElementById('pg-hero'), body = document.getElementById('pg-body');
    if (!keep || p.style.display !== 'flex') {
      clearTimeout(p._t); p.style.display = 'flex'; p.classList.remove('on'); void p.offsetWidth;
      requestAnimationFrame(function () { p.classList.add('on'); });
      document.body.style.overflow = 'hidden';
      hero.innerHTML = heroHtml({}); body.innerHTML = skel();
    }
    var D;
    try { D = await load(); } catch (e) { body.innerHTML = '<div class="pg-empty">불러오지 못했어요 · 잠시 뒤 다시 열어 주세요</div>'; return; }
    if (!D.cfg) { body.innerHTML = '<div class="pg-empty">포인트 정보를 불러오지 못했어요 · 잠시 뒤 다시 열어 주세요</div>'; return; }
    hero.innerHTML = heroHtml(D);
    body.innerHTML = nowHtml(D) + progHtml(D) + waysHtml(D);
    countUp(document.getElementById('pg-balv'));
    setTimeout(function () { body.querySelectorAll('.pg-pr .bar u').forEach(function (u) { u.style.width = u.getAttribute('data-w') + '%'; }); }, 350);
  };
})();
