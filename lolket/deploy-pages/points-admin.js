/* ══ 💰 포인트 경제 (index 관리자 메뉴) ══
 *  일반 관리자: 경제 현황 · 전체 흐름 로그 조회 / 마스터: + 화폐 이름 · 단위 · 수수료 · 출석 보상 설정, 지급 · 회수
 *  window.ptAdminOpen()
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com/points';
  var CSS = [
    ".pta-ov{position:fixed;inset:0;z-index:9700;background:#070B10;overflow-y:auto;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3}",
    ".pta{max-width:1240px;margin:0 auto;padding:18px 16px 60px;display:flex;flex-direction:column;gap:14px}",
    ".pta-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.pta-top h2{margin:0;font-size:20px}.pta-top h2 em{font-style:normal;color:#FFD34D}.pta-top .sp{flex:1}",
    ".pta-b{height:32px;padding:0 13px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}.pta-b:hover{background:rgba(255,255,255,.09)}.pta-b.pri{background:linear-gradient(135deg,#FFD34D,#F0A030);color:#1A1205;border:0}.pta-b.dn{color:#FF8A8A;border-color:rgba(255,138,138,.4)}.pta-b:disabled{opacity:.5}",
    ".pta-note{font-size:11.5px;color:#7A8594}",
    ".pta-kpi{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}",
    ".pta-k{padding:12px 14px;border-radius:10px;background:#0E151D;border:1px solid rgba(255,255,255,.07)}.pta-k small{display:block;font-size:11px;color:#8B95A3;font-weight:700}.pta-k b{display:block;font-size:22px;margin-top:4px;font-variant-numeric:tabular-nums}.pta-k span{font-size:11px;color:#7A8594}.pta-k .up{color:#5BE38B}.pta-k .dn{color:#FF8A8A}",
    ".pta-adv{display:flex;flex-direction:column;gap:6px}.pta-a{display:flex;gap:10px;padding:11px 14px;border-radius:10px;font-size:13px;line-height:1.6;border:1px solid}.pta-a i{font-style:normal;font-size:16px}.pta-a b{display:block}",
    ".pta-a.hi{background:rgba(255,107,107,.08);border-color:rgba(255,107,107,.35)}.pta-a.md{background:rgba(255,181,71,.07);border-color:rgba(255,181,71,.3)}.pta-a.ok{background:rgba(91,227,139,.06);border-color:rgba(91,227,139,.25)}.pta-a.in{background:rgba(90,176,255,.06);border-color:rgba(90,176,255,.25)}",
    ".pta-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:10px}",
    ".pta-c{padding:14px;border-radius:12px;background:#0E151D;border:1px solid rgba(255,255,255,.07)}.pta-c h3{margin:0 0 4px;font-size:13.5px}.pta-c p{margin:0 0 8px;font-size:11px;color:#7A8594}",
    ".pta-c svg{width:100%;height:auto;display:block}.pta-c svg text{font-family:'IBM Plex Sans KR',sans-serif}",
    ".pta-lg{display:flex;gap:12px;font-size:11px;color:#A6B0BD;margin-top:4px}.pta-lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}",
    ".pta-t{width:100%;border-collapse:collapse;font-size:12.5px}.pta-t th{color:#7A8594;font-size:10.5px;font-weight:700;text-align:left;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap}.pta-t td{padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.04);white-space:nowrap}.pta-t td.n{text-align:right;font-variant-numeric:tabular-nums}.pta-t th.n{text-align:right}",
    ".pta-tw{overflow-x:auto}",
    ".pta-chips{display:flex;gap:4px;flex-wrap:wrap;align-items:center}.pta-chips button{height:26px;padding:0 10px;border-radius:13px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#8B95A3;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer}.pta-chips button.on{background:#FFD34D;color:#1A1205;border-color:#FFD34D}",
    ".pta-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;align-items:end}.pta-f label{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#8B95A3;font-weight:700}",
    ".pta-f input,.pta-f select,.pta-in{height:34px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:#0A1017;color:#E8EDF3;padding:0 10px;font-family:inherit;font-size:13px}",
    ".pta-f input:disabled{opacity:.45;cursor:not-allowed;border-style:dashed}",
    ".pta-sel{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.pta-sel span{display:inline-flex;gap:4px;align-items:center;padding:3px 8px;border-radius:12px;background:rgba(255,211,77,.12);border:1px solid rgba(255,211,77,.35);font-size:11.5px}.pta-sel span button{background:none;border:0;color:#FF8A8A;cursor:pointer}",
    ".pta-sug{max-height:160px;overflow-y:auto;border-radius:8px;background:#0A1017;display:flex;flex-direction:column}.pta-sug button{text-align:left;padding:6px 10px;background:none;border:0;border-bottom:1px solid rgba(255,255,255,.05);color:#C9D1DC;font-family:inherit;font-size:12px;cursor:pointer}.pta-sug button:hover{background:rgba(255,211,77,.08)}",
    ".pta-p{color:#5BE38B}.pta-m{color:#FF8A8A}.pta-dim{color:#6B7684}",
    ".pta-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9990;padding:9px 16px;border-radius:9px;background:#0E151D;border:1px solid rgba(255,213,74,.45);color:#FFE08A;font-size:13px;font-weight:800}",
    "@media(max-width:640px){.pta-g{grid-template-columns:1fr}}"
  ].join('\n');
  if (!document.getElementById('pta-css')) { var st = document.createElement('style'); st.id = 'pta-css'; st.textContent = CSS; document.head.appendChild(st); }

  function needShop(cb) { if (window.ptShopEmbed) return cb(); var s = document.createElement('script'); s.src = 'points-shop.js?v=1'; s.onload = cb; s.onerror = function () { alert('상점을 불러오지 못했어요. 새로고침해 주세요.'); }; document.head.appendChild(s); }
  var A = { view: 'econ', cid: '', d: null, cfg: null, master: false, mgr: false, admins: null, logs: [], next: null, more: false, filt: 'all', did: '', sel: [] };
  var KIND = { buy: ['🛍️', '상점 구매'], refund: ['↩️', '상점 환불'], shopitem: ['📦', '상품 변경'], shopcfg: ['🛍️', '상점 설정'], create: ['🎉', '지갑 생성'], grant: ['🎁', '지급'], revoke: ['↩️', '회수'], attend: ['📅', '출석'], send: ['💸', '송금'], cfg: ['⚙️', '설정 변경'], perm: ['🔑', '권한 변경'] };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('ko-KR'); }
  function pct(v, d) { return (Math.round(v * 1000) / 10).toFixed(d == null ? 1 : d) + '%'; }
  function tk() { return typeof _sessionToken !== 'undefined' ? _sessionToken : ''; }
  function toast(m) { var d = document.createElement('div'); d.className = 'pta-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2500); }
  async function post(b) {
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: A.cid, token: tk() }, b)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) throw new Error(j.error || ('오류 ' + r.status));
    return j;
  }
  function dayKey(ms) { return new Date(ms + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); }

  // ── 경제 지표 계산 ──
  function calc() {
    var e = A.d, W = e.wallets, now = Date.now(), N = 30;
    var S = W.reduce(function (s, w) { return s + w.bal; }, 0);
    var days = [];
    for (var i = N - 1; i >= 0; i--) { var k = dayKey(now - i * 86400e3), v = e.days[k] || {}; days.push({ k: k, mint: v.mint || 0, burn: v.burn || 0, vol: v.vol || 0, tx: v.tx || 0, att: v.att || 0, shop: v.shop || 0 }); }
    // 하루 끝 유통량을 오늘부터 거꾸로 계산
    var sup = S; for (var j = N - 1; j >= 0; j--) { days[j].sup = Math.max(0, sup); sup = sup - days[j].mint + days[j].burn; }
    var S0 = Math.max(0, sup);   // 30일 전 유통량
    var sum = function (f, from) { return days.slice(from || 0).reduce(function (s, d) { return s + d[f]; }, 0); };
    var sh30 = sum('shop'), m30 = sum('mint'), b30 = sum('burn'), v30 = sum('vol'), t30 = sum('tx'), a30 = sum('att');
    var m7 = sum('mint', N - 7), b7 = sum('burn', N - 7), v7 = sum('vol', N - 7);
    var avgS = days.reduce(function (s, d) { return s + d.sup; }, 0) / N;
    var bals = W.map(function (w) { return w.bal; }).sort(function (a, b) { return a - b; }), n = bals.length;
    var gini = 0; if (n && S > 0) { var c = 0; bals.forEach(function (b, i) { c += (2 * (i + 1) - n - 1) * b; }); gini = c / (n * S); }
    var topN = Math.max(1, Math.ceil(n * 0.1)), top10 = S > 0 ? bals.slice(-topN).reduce(function (s, b) { return s + b; }, 0) / S : 0;
    var med = n ? (n % 2 ? bals[(n - 1) / 2] : (bals[n / 2 - 1] + bals[n / 2]) / 2) : 0;
    var act7 = W.filter(function (w) { return w.lastTx && now - w.lastTx < 7 * 86400e3; }).length;
    var holders = W.filter(function (w) { return w.bal > 0; }).length;
    return { sh30: sh30, S: S, S0: S0, days: days, m30: m30, b30: b30, v30: v30, t30: t30, a30: a30, m7: m7, b7: b7, v7: v7, avgS: avgS, vel: avgS > 0 ? v30 / avgS : 0, net30: S0 > 0 ? (m30 - b30) / S0 : (m30 > 0 ? 1 : 0), gini: gini, top10: top10, med: med, act7: act7, holders: holders, n: n };
  }
  // ── 조언: 인플레이션 · 디플레이션 · 쏠림 · 유통 정체 ──
  function advice(c) {
    var o = [], cfg = A.cfg, u = cfg.unit;
    if (!c.n) return [['in', 'ℹ️', '아직 지갑이 없어요', '회원들이 stats 페이지나 마이페이지에서 지갑을 만들면 여기서 경제 흐름을 볼 수 있어요.']];
    if (c.S === 0 && c.m30 === 0) o.push(['in', 'ℹ️', '아직 발행된 화폐가 없어요', '마스터가 지급하거나 출석 보상을 켜면 화폐가 생겨요. 처음에는 소액부터 시작해 흐름을 보는 걸 추천해요.']);
    if (c.S0 === 0 && c.m30 > 0) o.push(['in', '🌱', '최근 30일 안에 시작한 경제예요', '30일 전에는 유통량이 0이라 증가율로 판단하기 일러요. 한 달쯤 쌓이면 인플레이션 · 디플레이션 판단이 정확해져요.']);
    else if (c.net30 > 0.3) o.push(['hi', '🔥', '인플레이션 위험: 30일 동안 유통량이 ' + pct(c.net30, 0) + ' 늘었어요', '발행(' + fmt(c.m30) + ' ' + u + ')이 소각(' + fmt(c.b30) + ')보다 훨씬 많아요. 화폐 가치가 떨어질 수 있어요. 출석 보상을 줄이거나, 송금 수수료(소각)를 올리거나, 나중에 상점 같은 사용처를 만들어 화폐가 빠져나가게 해 주세요.']);
    else if (c.net30 > 0.1) o.push(['md', '📈', '완만한 인플레이션: 30일 유통량 +' + pct(c.net30, 0), '지금은 괜찮지만 이 속도가 계속되면 화폐가 흔해져요. 사용처(소각)가 생기기 전까지 발행 속도를 지켜봐 주세요.']);
    if (c.S0 > 0 && c.net30 < -0.1) o.push(['hi', '🧊', '디플레이션 위험: 30일 동안 유통량이 ' + pct(-c.net30, 0) + ' 줄었어요', '소각(' + fmt(c.b30) + ')이 발행(' + fmt(c.m30) + ')보다 많아요. 화폐가 귀해져서 회원들이 쓰지 않고 모으기만 할 수 있어요. 수수료를 낮추거나 출석 보상 · 이벤트 지급으로 공급을 늘려 주세요.']);
    if (c.S > 0 && c.vel < 0.05 && c.n >= 5) o.push(['md', '🐢', '유통이 멈춰 있어요: 30일 회전율 ' + c.vel.toFixed(2) + '회', '화폐가 지갑에만 머물러 있어요 (사실상 디플레이션 효과). 송금할 이유(이벤트 · 내기 · 상점)가 생기면 회전율이 올라가요.']);
    else if (c.vel > 3) o.push(['md', '⚡', '유통이 매우 빨라요: 30일 회전율 ' + c.vel.toFixed(1) + '회', '같은 돈이 자주 오가요. 수수료가 있다면 소각도 빨라지니 유통량이 줄어드는지 함께 봐 주세요.']);
    if (c.gini > 0.6 && c.n >= 5) o.push(['md', '⚖️', '쏠림이 커요: 지니계수 ' + c.gini.toFixed(2) + ' · 상위 10%가 ' + pct(c.top10, 0) + ' 보유', '일부 회원에게 화폐가 몰려 있어요. 새 회원 · 적게 가진 회원에게 돌아가는 보상(출석 · 참여 보상)을 늘리면 분배가 고르게 돼요.']);
    if (c.m30 > 0 && c.a30 > 0 && cfg.attend.on) { var attShare = (c.a30 * cfg.attend.amt) / c.m30; if (attShare > 0.7) o.push(['in', '📅', '발행의 ' + pct(attShare, 0) + '가 출석 보상이에요', '출석만으로 화폐가 늘고 있어요. 출석 금액을 조절하면 인플레이션 속도를 쉽게 조절할 수 있어요.']); }
    if (c.n >= 5 && c.act7 / c.n < 0.2) o.push(['in', '💤', '최근 7일 거래한 지갑이 ' + c.act7 + '개(' + pct(c.act7 / c.n, 0) + ')뿐이에요', '지갑은 있지만 쓰는 사람이 적어요. 출석 보상이나 이벤트로 지갑을 열어 볼 이유를 만들어 주세요.']);
    if (!o.length) o.push(['ok', '✅', '경제가 안정적이에요', '발행과 소각의 균형, 유통 속도, 분배가 모두 무난한 범위예요.']);
    return o;
  }

  // ── 그래프 (SVG) ──
  function barMirror(days) {
    var W = 560, H = 190, pl = 40, pb = 24, pt = 10, w = (W - pl - 8) / days.length;
    var mx = Math.max(1, Math.max.apply(null, days.map(function (d) { return Math.max(d.mint, d.burn); })));
    var mid = pt + (H - pt - pb) / 2, sc = (H - pt - pb) / 2 / mx, h = '';
    [mx, mx / 2, 0, -mx / 2, -mx].forEach(function (v) { var y = mid - v * sc; h += '<line x1="' + pl + '" x2="' + (W - 8) + '" y1="' + y + '" y2="' + y + '" stroke="rgba(255,255,255,' + (v === 0 ? .25 : .06) + ')"/><text x="' + (pl - 5) + '" y="' + (y + 3) + '" fill="#6B7684" font-size="9" text-anchor="end">' + fmt(Math.abs(v)) + '</text>'; });
    days.forEach(function (d, i) {
      var x = pl + i * w + 1.5, bw = Math.max(2, w - 3);
      if (d.mint) h += '<rect x="' + x + '" y="' + (mid - d.mint * sc) + '" width="' + bw + '" height="' + (d.mint * sc) + '" rx="2" fill="#5BE38B"><title>' + d.k.slice(4, 6) + '/' + d.k.slice(6) + ' 발행 ' + fmt(d.mint) + '</title></rect>';
      if (d.burn) h += '<rect x="' + x + '" y="' + mid + '" width="' + bw + '" height="' + (d.burn * sc) + '" rx="2" fill="#FF6B6B"><title>' + d.k.slice(4, 6) + '/' + d.k.slice(6) + ' 소각 · 회수 ' + fmt(d.burn) + '</title></rect>';
      if (i % 5 === 0 || i === days.length - 1) h += '<text x="' + (x + bw / 2) + '" y="' + (H - 6) + '" fill="#6B7684" font-size="9" text-anchor="middle">' + (+d.k.slice(4, 6)) + '/' + (+d.k.slice(6)) + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '">' + h + '</svg>';
  }
  function line(days, f, col) {
    var W = 560, H = 170, pl = 46, pb = 24, pt = 12, vals = days.map(function (d) { return d[f]; });
    var mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals); if (mx === mn) { mx += 1; mn = Math.max(0, mn - 1); }
    var X = function (i) { return pl + i / (days.length - 1) * (W - pl - 10); }, Y = function (v) { return pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb); };
    var h = '';
    [mn, (mn + mx) / 2, mx].forEach(function (v) { h += '<line x1="' + pl + '" x2="' + (W - 10) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="rgba(255,255,255,.06)"/><text x="' + (pl - 5) + '" y="' + (Y(v) + 3) + '" fill="#6B7684" font-size="9" text-anchor="end">' + fmt(v) + '</text>'; });
    var p = vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join('');
    h += '<path d="' + p + 'L' + X(vals.length - 1) + ' ' + (H - pb) + 'L' + pl + ' ' + (H - pb) + 'Z" fill="' + col + '" opacity=".12"/><path d="' + p + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>';
    days.forEach(function (d, i) { h += '<circle cx="' + X(i) + '" cy="' + Y(vals[i]) + '" r="7" fill="transparent"><title>' + (+d.k.slice(4, 6)) + '/' + (+d.k.slice(6)) + ' · ' + fmt(vals[i]) + '</title></circle>'; if (i % 5 === 0 || i === days.length - 1) h += '<text x="' + X(i) + '" y="' + (H - 6) + '" fill="#6B7684" font-size="9" text-anchor="middle">' + (+d.k.slice(4, 6)) + '/' + (+d.k.slice(6)) + '</text>'; });
    h += '<circle cx="' + X(vals.length - 1) + '" cy="' + Y(vals[vals.length - 1]) + '" r="4" fill="' + col + '" stroke="#0E151D" stroke-width="2"/>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '">' + h + '</svg>';
  }
  function dist(W) {
    var B = [[0, 0, '0'], [1, 99, '1~99'], [100, 499, '100~499'], [500, 999, '500~999'], [1000, 4999, '1천~5천'], [5000, 19999, '5천~2만'], [20000, Infinity, '2만+']];
    var cnt = B.map(function (b) { return W.filter(function (w) { return w.bal >= b[0] && w.bal <= b[1]; }).length; });
    var Wd = 560, H = 170, pl = 30, pb = 26, pt = 10, mx = Math.max(1, Math.max.apply(null, cnt)), bw = (Wd - pl - 10) / B.length, h = '';
    cnt.forEach(function (c, i) { var hh = c / mx * (H - pt - pb), x = pl + i * bw + 6; h += '<rect x="' + x + '" y="' + (H - pb - hh) + '" width="' + (bw - 12) + '" height="' + hh + '" rx="3" fill="#FFD34D" opacity="' + (.45 + .55 * c / mx) + '"><title>' + B[i][2] + ' · ' + c + '명</title></rect><text x="' + (x + (bw - 12) / 2) + '" y="' + (H - pb - hh - 4) + '" fill="#E8EDF3" font-size="10" font-weight="700" text-anchor="middle">' + (c || '') + '</text><text x="' + (x + (bw - 12) / 2) + '" y="' + (H - 8) + '" fill="#8B95A3" font-size="9.5" text-anchor="middle">' + B[i][2] + '</text>'; });
    return '<svg viewBox="0 0 ' + Wd + ' ' + H + '">' + h + '</svg>';
  }

  // ── 화면 ──
  function render() {
    var ov = document.getElementById('pta-ov'); if (!ov) return;
    if (!A.d) { ov.innerHTML = '<div class="pta"><div class="pta-top"><h2>💰 포인트 경제</h2><span class="sp"></span><button class="pta-b" onclick="ptAdminClose()">닫기</button></div><div class="pta-note">' + (A.err ? esc(A.err) : '불러오는 중…') + '</div></div>'; return; }
    var tabsH = '<div class="pta-chips" style="gap:6px"><button class="' + (A.view === 'econ' ? 'on' : '') + '" onclick="ptAdminView(\'econ\')">📊 경제 · 로그</button><button class="' + (A.view === 'shop' ? 'on' : '') + '" onclick="ptAdminView(\'shop\')">🛍️ 상점 관리</button></div>';
    if (A.view === 'shop') {
      ov.innerHTML = '<div class="pta"><div class="pta-top"><h2>💰 포인트 경제 <em>' + esc(A.cfg.name) + ' (' + esc(A.cfg.unit) + ')</em></h2><span class="sp"></span><button class="pta-b" onclick="ptAdminClose()">닫기</button></div>' + tabsH + '<div id="pta-shop"></div></div>';
      var el = document.getElementById('pta-shop');
      needShop(function () { window.ptShopAdmin(el, A.cid); });
      return;
    }
    var c = calc(), cfg = A.cfg, u = esc(cfg.unit);
    var kpi = [
      ['유통량', fmt(c.S) + ' ' + u, '30일 전 ' + fmt(c.S0) + (c.S0 ? ' · ' + (c.S >= c.S0 ? '<span class="up">+' : '<span class="dn">') + pct(c.net30, 1) + '</span>' : '')],
      ['지갑', fmt(c.n) + '개', '잔액 있는 지갑 ' + c.holders + ' · 7일 활성 ' + c.act7],
      ['30일 발행', '<span class="up">+' + fmt(c.m30) + '</span>', '최근 7일 +' + fmt(c.m7) + ' · 출석 ' + fmt(c.a30) + '회'],
      ['30일 소각 · 회수', '<span class="dn">-' + fmt(c.b30) + '</span>', '최근 7일 -' + fmt(c.b7) + ' · 그중 상점 ' + fmt(c.sh30)],
      ['30일 송금량', fmt(c.v30) + ' ' + u, '거래 ' + fmt(c.t30) + '건 · 7일 ' + fmt(c.v7)],
      ['유통 속도 (30일 회전율)', c.vel.toFixed(2) + '회', '송금량 ÷ 평균 유통량'],
      ['분배 (지니계수)', c.gini.toFixed(2), '0 고름 ↔ 1 쏠림 · 상위 10% ' + pct(c.top10, 0)],
      ['중간값 잔액', fmt(c.med) + ' ' + u, '평균 ' + fmt(c.n ? c.S / c.n : 0)]
    ];
    var top = A.d.wallets.slice().sort(function (a, b) { return b.bal - a.bal; }).slice(0, 10);
    var h = '<div class="pta"><div class="pta-top"><h2>💰 포인트 경제 <em>' + esc(cfg.name) + ' (' + u + ')</em></h2><span class="pta-note">' + new Date(A.d.at).toLocaleString('ko-KR') + ' 기준 · 5분 캐시</span><span class="sp"></span><button class="pta-b" onclick="ptAdminReload()">↻ 새로고침</button><button class="pta-b" onclick="ptAdminClose()">닫기</button></div>' +
      tabsH + '<div class="pta-kpi">' + kpi.map(function (k) { return '<div class="pta-k"><small>' + k[0] + '</small><b>' + k[1] + '</b><span>' + k[2] + '</span></div>'; }).join('') + '</div>' +
      '<div class="pta-c"><h3>🧭 경제 진단 · 조언</h3><p>최근 30일 발행 · 소각 · 송금 · 분배를 보고 자동으로 판단해요</p><div class="pta-adv">' + advice(c).map(function (a) { return '<div class="pta-a ' + a[0] + '"><i>' + a[1] + '</i><div><b>' + esc(a[2]) + '</b>' + esc(a[3]) + '</div></div>'; }).join('') + '</div></div>' +
      '<div class="pta-g">' +
        '<div class="pta-c"><h3>발행 · 소각 (최근 30일)</h3><p>위: 새로 생긴 화폐(지급 · 출석) / 아래: 사라진 화폐(회수 · 수수료)</p>' + barMirror(c.days) + '<div class="pta-lg"><span><i style="background:#5BE38B"></i>발행</span><span><i style="background:#FF6B6B"></i>소각 · 회수</span></div></div>' +
        '<div class="pta-c"><h3>유통량 변화 (최근 30일)</h3><p>하루가 끝날 때 전체 지갑 잔액 합계</p>' + line(c.days, 'sup', '#FFD34D') + '</div>' +
        '<div class="pta-c"><h3>송금량 (최근 30일)</h3><p>회원끼리 오간 금액 (수수료 제외)</p>' + line(c.days, 'vol', '#5AB0FF') + '</div>' +
        '<div class="pta-c"><h3>잔액 분포</h3><p>지갑을 잔액 구간별로 센 것</p>' + dist(A.d.wallets) + '</div>' +
      '</div>' +
      '<div class="pta-c"><h3>🏦 많이 가진 지갑 TOP 10</h3><div class="pta-tw"><table class="pta-t"><tr><th>#</th><th>소환사</th><th>디스코드</th><th class="n">잔액</th><th class="n">비중</th><th class="n">받은 합계</th><th class="n">쓴 합계</th><th class="n">거래</th><th>마지막 거래</th></tr>' +
        (top.length ? top.map(function (w, i) { return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(w.ln) + '</b></td><td class="pta-dim">' + esc(w.dn) + '</td><td class="n"><b>' + fmt(w.bal) + '</b></td><td class="n">' + (c.S ? pct(w.bal / c.S, 1) : '-') + '</td><td class="n pta-p">' + fmt(w.inS) + '</td><td class="n pta-m">' + fmt(w.outS) + '</td><td class="n">' + w.n + '</td><td class="pta-dim">' + (w.lastTx ? new Date(w.lastTx).toLocaleDateString('ko-KR') : '-') + '</td></tr>'; }).join('') : '<tr><td colspan="9" class="pta-dim">지갑이 없어요</td></tr>') + '</table></div></div>' +
      (A.master || A.mgr ? masterHtml() : '<div class="pta-note">🔒 일반 관리자는 조회만 할 수 있어요. 지급 · 회수와 설정은 마스터 관리자나 마스터에게 포인트 경제 권한을 받은 관리자만 할 수 있어요.</div>') +
      (A.master ? permHtml() : '') +
      logHtml() + '</div>';
    ov.innerHTML = h;
  }
  function masterHtml() {
    var cfg = A.cfg;
    var who = A.master ? '마스터' : '포인트 경제 권한', lock = A.master ? '' : ' disabled title="화폐 이름 · 단위는 마스터만 바꿀 수 있어요"';
    return '<div class="pta-c"><h3>⚙️ 화폐 설정 (' + who + ')</h3><p>바꾸면 바로 적용되고 로그에 남아요' + (A.master ? '' : ' · 화폐 이름 · 단위는 마스터만 바꿀 수 있어요') + '</p><div class="pta-f">' +
      '<label>화폐 이름<input id="pta-name" maxlength="20" value="' + esc(cfg.name) + '"' + lock + '></label>' +
      '<label>화폐 단위<input id="pta-unit" maxlength="8" value="' + esc(cfg.unit) + '"' + lock + '></label>' +
      '<label>송금 수수료 % (소각)<input id="pta-fee" type="number" min="0" max="50" step="0.5" value="' + cfg.feePct + '"></label>' +
      '<label>출석 보상<select id="pta-aon"><option value="0">끄기</option><option value="1"' + (cfg.attend.on ? ' selected' : '') + '>켜기</option></select></label>' +
      '<label>출석 보상 금액<input id="pta-aamt" type="number" min="0" value="' + cfg.attend.amt + '"></label>' +
      '<button class="pta-b pri" onclick="ptAdminCfg()">설정 저장</button></div></div>' +
      '<div class="pta-c"><h3>🎁 지급 · ↩️ 회수 (' + who + ')</h3><p>여러 명을 골라 한 번에 할 수 있어요 · 회수는 그 사람 잔액까지만 · 사유는 로그에 남아요</p>' +
      '<input class="pta-in" style="width:100%" placeholder="지갑 주인 검색 (소환사 · 디스코드 이름)" oninput="ptAdminFind(this.value)"><div class="pta-sug" id="pta-sug"></div>' +
      '<div class="pta-sel">' + A.sel.map(function (d) { var w = A.d.wallets.find(function (x) { return x.did === d; }); return '<span>' + esc(w ? w.ln : d) + '<button onclick="ptAdminUnsel(\'' + d + '\')">✕</button></span>'; }).join('') + (A.sel.length ? '' : '<span class="pta-dim" style="background:none;border:0">아직 고른 사람이 없어요</span>') + '</div>' +
      '<div class="pta-f"><label>금액<input id="pta-amt" type="number" min="1"></label><label style="grid-column:span 2">사유 (필수)<input id="pta-memo" maxlength="80" placeholder="예: 12월 내전 MVP 보상"></label>' +
      '<button class="pta-b pri" onclick="ptAdminGrant(\'grant\')">🎁 지급</button><button class="pta-b dn" onclick="ptAdminGrant(\'revoke\')">↩️ 회수</button></div></div>';
  }
  // 🔑 권한 관리 (마스터만): 이 커뮤니티 일반 관리자에게 포인트 경제 권한 주기 / 빼기
  function permHtml() {
    var L = A.admins;
    return '<div class="pta-c"><h3>🔑 포인트 경제 권한 (마스터)</h3><p>권한을 받은 일반 관리자는 이 커뮤니티에서 지급 · 회수와 송금 수수료 · 출석 보상 설정을 할 수 있어요 (화폐 이름 · 단위는 마스터만) · 바꾸면 로그에 남아요</p>' +
      (L == null ? '<div class="pta-note">불러오는 중…</div>' : !L.length ? '<div class="pta-note">이 커뮤니티에 일반 관리자 계정이 없어요</div>' :
      '<div class="pta-tw"><table class="pta-t"><tr><th>닉네임</th><th>아이디</th><th>권한</th><th></th></tr>' + L.map(function (a) {
        return '<tr><td><b>' + (a.nickname ? esc(a.nickname) : '<span class="pta-dim">닉네임 미설정</span>') + '</b></td><td class="pta-dim">' + esc(a.id) + '</td><td>' + (a.granted ? '<span class="pta-p">✓ 있음</span>' : '<span class="pta-dim">없음</span>') + '</td>' +
          '<td><button class="pta-b' + (a.granted ? ' dn' : ' pri') + '" onclick="ptAdminPerm(\'' + esc(a.id) + '\',' + (a.granted ? 'false' : 'true') + ')">' + (a.granted ? '권한 빼기' : '권한 주기') + '</button></td></tr>';
      }).join('') + '</table></div>') + '</div>';
  }
  window.ptAdminPerm = async function (id, on) {
    if (!confirm(id + ' 관리자에게 포인트 경제 권한을 ' + (on ? '줄까요?' : '뺄까요?'))) return;
    try { await post({ op: 'mgr-set', id: id, on: on }); toast(on ? '권한을 줬어요' : '권한을 뺐어요'); A.admins = (await post({ op: 'mgr-list' })).admins; render(); loadLogs(true); } catch (e) { toast(e.message); }
  };
  function logHtml() {
    var types = [['all', '전체'], ['grant', '지급'], ['revoke', '회수'], ['attend', '출석'], ['send', '송금'], ['buy', '상점 구매'], ['refund', '환불'], ['create', '지갑 생성'], ['cfg', '설정'], ['shopitem', '상품'], ['perm', '권한']];
    var L = A.logs.filter(function (x) { return A.filt === 'all' || x.k === A.filt; }), u = esc(A.cfg.unit);
    return '<div class="pta-c"><h3>📜 화폐 흐름 로그</h3><p>모든 발행 · 소각 · 송금 · 설정 변경이 시간순으로 남아요</p>' +
      '<div class="pta-chips">' + types.map(function (t) { return '<button class="' + (A.filt === t[0] ? 'on' : '') + '" onclick="ptAdminFilt(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') +
        '<select class="pta-in" style="height:28px;margin-left:8px" onchange="ptAdminLogDid(this.value)"><option value="">모든 지갑</option>' + A.d.wallets.slice().sort(function (a, b) { return a.ln.localeCompare(b.ln); }).map(function (w) { return '<option value="' + w.did + '"' + (A.did === w.did ? ' selected' : '') + '>' + esc(w.ln) + '</option>'; }).join('') + '</select></div>' +
      '<div class="pta-tw"><table class="pta-t"><tr><th>시각</th><th>종류</th><th>보낸 쪽</th><th>받는 쪽</th><th class="n">금액</th><th class="n">수수료</th><th>처리</th><th>메모 · 사유</th></tr>' +
      (L.length ? L.map(function (x) {
        var k = KIND[x.k] || ['•', x.k];
        var src = x.k === 'grant' || x.k === 'attend' ? '<span class="pta-p">발행</span>' : x.fn ? esc(x.fn) : '-';
        var dst = x.k === 'revoke' ? '<span class="pta-m">소각</span>' : x.k === 'buy' ? '<span class="pta-m">상점</span>' : x.tn ? esc(x.tn) : '-';
        if (x.k === 'refund') src = '<span class="pta-p">상점 환불</span>';
        return '<tr><td class="pta-dim">' + new Date(x.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</td><td>' + k[0] + ' ' + k[1] + '</td><td>' + src + '</td><td>' + dst + '</td><td class="n"><b>' + (x.a ? fmt(x.a) + ' ' + u : '-') + '</b></td><td class="n pta-m">' + (x.f ? fmt(x.f) : '') + '</td><td class="pta-dim">' + esc(x.by || (x.k === 'send' || x.k === 'attend' || x.k === 'create' ? '본인' : '')) + '</td><td>' + esc(x.m || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="pta-dim">' + (A.logLoading ? '불러오는 중…' : '기록이 없어요') + '</td></tr>') + '</table></div>' +
      (A.more ? '<div style="text-align:center;margin-top:8px"><button class="pta-b" onclick="ptAdminMore()">더 보기</button></div>' : '') + '</div>';
  }
  async function loadAll() {
    A.d = null; A.err = ''; render();
    try { var j = await post({ op: 'econ' }); A.d = j.econ; A.cfg = j.cfg; A.master = !!j.isMaster; A.mgr = !!j.isMgr; } catch (e) { A.err = e.message; render(); return; }
    render();
    if (A.master) { try { A.admins = (await post({ op: 'mgr-list' })).admins; } catch (e) { A.admins = []; } render(); }
    await loadLogs(true);
  }
  async function loadLogs(reset) {
    if (reset) { A.logs = []; A.next = null; }
    A.logLoading = true;
    try { var j = await post({ op: 'log', did: A.did || undefined, before: reset ? undefined : A.next }); A.logs = A.logs.concat(j.list); A.next = j.next; A.more = j.more; } catch (e) { toast(e.message); }
    A.logLoading = false; render();
  }
  window.ptAdminOpen = function () {
    A.cid = window._currentCommunityId || ''; A.sel = []; A.did = ''; A.filt = 'all';
    if (!A.cid) { alert('커뮤니티를 먼저 골라 주세요'); return; }
    var ov = document.getElementById('pta-ov'); if (!ov) { ov = document.createElement('div'); ov.id = 'pta-ov'; ov.className = 'pta-ov'; document.body.appendChild(ov); }
    document.body.style.overflow = 'hidden';
    loadAll();
  };
  window.ptAdminClose = function () { var ov = document.getElementById('pta-ov'); if (ov) ov.remove(); document.body.style.overflow = ''; };
  window.ptAdminReload = loadAll;
  window.ptAdminView = function (v) { A.view = v; render(); };
  window.ptAdminFilt = function (f) { A.filt = f; render(); };
  window.ptAdminLogDid = function (d) { A.did = d; loadLogs(true); };
  window.ptAdminMore = function () { loadLogs(false); };
  window.ptAdminFind = function (q) {
    q = String(q || '').trim().toLowerCase(); var box = document.getElementById('pta-sug'); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    var L = A.d.wallets.filter(function (w) { return A.sel.indexOf(w.did) < 0 && ((w.ln || '').toLowerCase().indexOf(q) >= 0 || (w.dn || '').toLowerCase().indexOf(q) >= 0); }).slice(0, 20);
    box.innerHTML = L.map(function (w) { return '<button type="button" onclick="ptAdminSel(\'' + w.did + '\')">' + esc(w.ln) + ' <span class="pta-dim">@' + esc(w.dn) + ' · ' + fmt(w.bal) + ' ' + esc(A.cfg.unit) + '</span></button>'; }).join('') || '<button disabled>찾는 지갑이 없어요</button>';
  };
  function keepForm(fn) { var a = document.getElementById('pta-amt'), m = document.getElementById('pta-memo'), va = a ? a.value : '', vm = m ? m.value : ''; fn(); render(); a = document.getElementById('pta-amt'); m = document.getElementById('pta-memo'); if (a) a.value = va; if (m) m.value = vm; }
  window.ptAdminSel = function (d) { keepForm(function () { if (A.sel.indexOf(d) < 0) A.sel.push(d); }); };
  window.ptAdminUnsel = function (d) { keepForm(function () { A.sel = A.sel.filter(function (x) { return x !== d; }); }); };
  window.ptAdminCfg = async function () {
    var c = { name: document.getElementById('pta-name').value, unit: document.getElementById('pta-unit').value, feePct: +document.getElementById('pta-fee').value || 0, attend: { on: document.getElementById('pta-aon').value === '1', amt: +document.getElementById('pta-aamt').value || 0 } };
    try { var j = await post({ op: 'cfg-save', cfg: c }); A.cfg = Object.assign(A.cfg, j.cfg); toast('화폐 설정을 저장했어요'); render(); loadLogs(true); } catch (e) { toast(e.message); }
  };
  window.ptAdminGrant = async function (op) {
    var amt = Math.floor(+document.getElementById('pta-amt').value || 0), memo = document.getElementById('pta-memo').value.trim();
    if (!A.sel.length) return toast('대상을 골라 주세요');
    if (amt < 1) return toast('금액을 넣어 주세요');
    if (!memo) return toast('사유를 적어 주세요');
    if (!confirm(A.sel.length + '명에게 ' + fmt(amt) + ' ' + A.cfg.unit + '을(를) ' + (op === 'grant' ? '지급' : '회수') + '할까요?')) return;
    try {
      var j = await post({ op: op, dids: A.sel, amt: amt, memo: memo });
      toast((op === 'grant' ? '지급' : '회수') + ' 완료 ' + j.done.length + '명' + (j.fail.length ? ' · 실패 ' + j.fail.length + '명' : ''));
      A.sel = []; loadAll();
    } catch (e) { toast(e.message); }
  };
})();
