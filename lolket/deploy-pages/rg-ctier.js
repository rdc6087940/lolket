/* 룽잉닷컴 · 내전 티어 (커뮤니티 설정에서 켠 곳만)
   분석 랩이 올린 model/communities/{cid}/tiers.json 의 라인별 내전 티어를 최고티어에 비율만큼 섞어 "적용 티어"를 만들어요.
     적용 티어 = 최고티어 × (1 − 비율) + 대표 내전 티어 × 비율
     · 임시티어 · 관리자가 직접 고른 티어는 그대로 (이 파일을 부르는 쪽에서 건너뛰어요)
     · 내전 기록이 없으면 최고티어 그대로 + "내전 기록 없음" 표시
   티어 값: 아이언4 = 0, 한 단계마다 +100, 다이아1 = 2700, 마스터 이상 = 2800 + LP
   마스터 · 그마 · 챌 이름은 지금 KR 솔로랭크 LP 컷으로 정해요 (워커 /tier-cuts · 라이엇 그마 · 챌 리그의 최저 LP · 6시간마다)
   ※ worker.js 의 _ct… 함수와 계산이 같아야 해요 */
(function () {
  if (window.RGCT) return;
  var API = 'https://api.roonging.com', BASE = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/model/communities/';
  var B = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'], H = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];
  var R = ['', 'I', 'II', 'III', 'IV'], DIV = { I: 1, II: 2, III: 3, IV: 4, 1: 1, 2: 2, 3: 3, 4: 4 };
  var AB = { IRON: 'I', BRONZE: 'B', SILVER: 'S', GOLD: 'G', PLATINUM: 'P', EMERALD: 'E', DIAMOND: 'D', MASTER: 'M', GRANDMASTER: 'GM', CHALLENGER: 'C' };
  var COL = { IRON: '#7A7A7A', BRONZE: '#C8874A', SILVER: '#A0A8B0', GOLD: '#F0C050', PLATINUM: '#4FC3B5', EMERALD: '#3CB371', DIAMOND: '#4A90D9', MASTER: '#B57BE0', GRANDMASTER: '#CD4545', CHALLENGER: '#F4C874' };
  var LANES = ['탑', '정글', '미드', '원딜', '서폿'];
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var key = function (n, t) { return (String(n || '').trim() + '#' + String(t || '').trim()).toLowerCase(); };

  // "DIAMOND II" · "MASTER 350LP" · {base, div, lp} → { base, div, lp }
  function parse(t, lp) {
    if (!t) return null;
    if (typeof t === 'object') { if (t.base) return t; if (t.lp != null) lp = t.lp; t = t.tier; if (t && typeof t === 'object') return parse(t, lp); }
    var s = String(t || '').replace(/\(임시\)/g, ' ').toUpperCase().trim(), p = s.split(/\s+/);
    if (H.indexOf(p[0]) >= 0) { var m = s.match(/(\d+)/); return { base: p[0], div: 1, lp: m ? +m[1] : (parseInt(lp, 10) || 0) }; }
    if (B.indexOf(p[0]) < 0) return null;
    return { base: p[0], div: DIV[p[1]] || 4, lp: 0 };
  }
  function val(ti) { return H.indexOf(ti.base) >= 0 ? 2800 + Math.max(0, ti.lp || 0) : B.indexOf(ti.base) * 400 + (4 - ti.div) * 100; }
  // 그마 · 챌 LP 컷 (받기 전 · 실패하면 예전 값)
  var CUT = { gm: 500, chal: 1000, at: 0 }, _cutP = null, _cutAt = 0;
  function loadCuts() {
    if (_cutP && Date.now() - _cutAt < 1800000) return _cutP;
    _cutAt = Date.now();
    return (_cutP = fetch(API + '/tier-cuts').then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && +j.gm > 0 && +j.chal > +j.gm) CUT = { gm: +j.gm, chal: +j.chal, at: +j.at || 0 };
      return CUT;
    }).catch(function () { _cutP = null; return CUT; }));
  }
  // 값 → 티어. 마스터 이상 이름은 LP 컷으로 정해요 · cap: 원래 티어 이름보다 높은 이름은 붙이지 않아요
  function fromVal(v, cap) {
    if (v >= 2800) {
      var lp = Math.round(v - 2800), i = lp >= CUT.chal ? 2 : lp >= CUT.gm ? 1 : 0, c = cap ? H.indexOf(cap.base) : 0;
      return { base: H[Math.min(i, Math.max(0, c))], div: 1, lp: lp };
    }
    var k = Math.max(0, Math.min(27, Math.floor(v / 100 + .5)));
    return { base: B[k >> 2], div: 4 - (k & 3), lp: 0 };
  }
  function label(ti) { return !ti ? '' : ti.base + (H.indexOf(ti.base) >= 0 ? ' ' + (ti.lp || 0) + 'LP' : ' ' + R[ti.div]); }
  function short(ti) { return !ti ? '언랭' : AB[ti.base] + (H.indexOf(ti.base) >= 0 ? ' ' + (ti.lp || 0) : ti.div); }

  var _st = {}, _p = {}, _at = {};   // 10분마다 다시 확인
  function index(d) {
    var by = {}, nm = {}, P = (d && d.players) || {}, meta = { k: (d && d.k) || 5, rn: (d && d.rn) || null, peaks: (d && d.peaks) || 0 };
    Object.keys(P).forEach(function (pu) { var x = P[pu]; x.pu = pu; x._meta = meta; by[pu] = x; (x.n || []).forEach(function (n) { if (!nm[n]) nm[n] = x; }); });
    return { by: by, nm: nm };
  }
  function cfgOf(c) { return { on: !!(c && (c.on === true || c.on === 'true')), pct: Math.max(0, Math.min(100, Math.round(+(c && c.pct) || 0))) }; }
  // 커뮤니티 설정 + (켜져 있으면) 내전 티어 파일. 끈 곳은 파일을 받지 않아요
  function load(cid, force) {
    cid = String(cid || ''); if (!cid) return Promise.resolve(null);
    if (_p[cid] && !force && Date.now() - _at[cid] < 600000) return _p[cid];
    _at[cid] = Date.now();
    return (_p[cid] = loadCuts().then(function () { return fetch(API + '/db-public-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'communities_info/' + cid + '/customTier' }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error('설정을 읽지 못했어요');
        var s = cfgOf(j.data); s.by = {}; s.nm = {};
        if (!s.on) return (_st[cid] = s);
        return fetch(BASE + encodeURIComponent(cid) + '/tiers.json?t=' + Math.floor(Date.now() / 300000)).then(function (r) { return r.ok ? r.json() : (r.status === 404 ? null : Promise.reject(new Error('tiers ' + r.status))); })
          .then(function (d) { var x = index(d); s.by = x.by; s.nm = x.nm; s.at = d && d.at; return (_st[cid] = s); });
      }); }).catch(function (e) { console.warn('[내전 티어] 불러오기 실패', e && e.message); delete _p[cid]; return null; }));
  }
  function get(cid) { return _st[String(cid || '')] || null; }
  function find(st, w) { return !st || !w ? null : (w.dl && st.by[w.dl]) || st.nm[key(w.name, w.tag)] || null; }
  function rep(rec) { return rec && rec.l && rec.l[rec.m] ? fromVal(rec.l[rec.m][0], { base: 'CHALLENGER' }) : null; }
  // 최고티어(base)에 대표 내전 티어를 섞기 → null(꺼짐 · 티어 없음) 또는 { ti, base, rec, none, pct }
  function blend(st, w, tier, lp) {
    if (!st || !st.on) return null;
    var b = parse(tier, lp); if (!b) return null;
    var rec = find(st, w), c = rec && rec.l && rec.l[rec.m];
    if (!c) return { ti: b, base: b, rec: null, none: true, pct: st.pct };
    var cap = H.indexOf(b.base) >= H.indexOf(fromVal(c[0], { base: 'CHALLENGER' }).base) ? b : fromVal(c[0], { base: 'CHALLENGER' });
    return { ti: st.pct ? fromVal(val(b) + (c[0] - val(b)) * st.pct / 100, cap) : b, base: b, rec: rec, none: false, pct: st.pct };
  }
  // 멤버 데이터에 저장하는 요약 (내전 카드 표시용)
  function mark(r) { return !r ? null : r.none ? { b: label(r.base), n: 1, p: r.pct } : { b: label(r.base), c: label(rep(r.rec)), l: r.rec.m, p: r.pct }; }
  function tip(mk) {
    if (!mk) return '';
    return mk.n ? '내전 기록이 없어 최고티어를 그대로 써요 (최고 ' + short(parse(mk.b)) + ')'
      : '최고 ' + short(parse(mk.b)) + ' + 내전 ' + short(parse(mk.c)) + ' (' + LANES[mk.l] + ') ' + mk.p + '% 반영';
  }
  function badge(mk) {   // 내전 카드 · 목록에 붙는 작은 표시
    if (!mk) return '';
    return '<span class="rgct-b' + (mk.n ? ' no' : '') + '" title="' + esc(tip(mk)) + '">' + (mk.n ? '내전 기록 없음' : '내전 ' + mk.p + '%') + '</span>';
  }
  // ── 라인 티어 계산 근거 (분석 랩 tiers@2: l[i] = [v, 판, 승, 아래 비율‰, 당기기 전 값] · p = 본인 최고티어 값 · 맨 위 k · rn) ──
  function vlab(v) { var t = fromVal(v, { base: 'CHALLENGER' }); return short(t); }
  function explain(rec, i) {
    var x = rec && rec.l && rec.l[i], M = (rec && rec._meta) || {}, h = '';
    if (!x) return '<b>' + LANES[i] + ' · 언랭</b><p>이 라인으로 한 내전 기록이 없어서 티어를 매기지 않았어요.</p>';
    var t = fromVal(x[0], { base: 'CHALLENGER' }), n = x[1], wr = n ? Math.round(x[2] / n * 100) : 0;
    h += '<b>' + LANES[i] + ' 내전 티어 <em style="color:' + COL[t.base] + '">' + esc(short(t)) + '</em></b>' + (rec.m === i ? '<span class="rgct-tag">대표</span>' : '');
    h += '<p class="rgct-sub">내전 ' + n + '판 · 승률 ' + wr + '%' + (rec.m === i ? ' · 가장 많이 한 라인이라 대표 내전 티어로 써요' : '') + '</p>';
    if (x.length < 5) return h + '<ol><li>AI 가 이 라인의 실력 점수를 매기고 (라인 퍼포먼스 · 승률 · 상대 전력 등을 학습한 점수)</li><li>같은 라인을 하는 멤버들 사이의 순위를 구한 뒤</li><li>커뮤니티 멤버 최고티어 분포에서 같은 순위의 티어로 바꾸고</li><li>판수가 적으면 본인 최고티어 쪽으로 당겨요</li></ol><p class="rgct-sub">자세한 숫자는 다음 분석 결과가 올라오면 보여요.</p>';
    var top = Math.max(1, Math.min(100, Math.round((1000 - x[3]) / 10))), K = M.k || 5, rn = M.rn && M.rn[i];
    h += '<ol>';
    h += '<li><span>AI 라인 실력 점수</span><div>이 라인을 하는 ' + (rn ? rn + '명' : '멤버') + ' 중 <b>상위 ' + top + '%</b></div><small>라인 퍼포먼스 · 승률 · 상대 전력 등을 학습한 점수로 순위를 매겨요</small></li>';
    h += '<li><span>최고티어 분포에 맞추기</span><div>커뮤니티 최고티어 상위 ' + top + '% 위치 = <b>' + esc(vlab(x[4])) + '</b></div><small>최고티어를 아는 멤버 ' + (M.peaks || '?') + '명 기준 · 상위 ' + top + '% 실력 = 최고티어 상위 ' + top + '%</small></li>';
    if (rec.p != null) {
      var wIn = Math.round(n / (n + K) * 100);
      h += '<li><span>판수가 적으면 최고티어 쪽으로</span><div>본인 최고티어 <b>' + esc(vlab(rec.p)) + '</b> · 내전 비중 ' + wIn + '% / 최고티어 비중 ' + (100 - wIn) + '%</div>' +
        '<code>(' + n + '판 × ' + x[4] + ' + ' + K + ' × ' + rec.p + ') ÷ (' + n + ' + ' + K + ') ≈ ' + x[0] + '</code>' +
        '<small>' + K + '판을 최고티어로 한 셈 치고 섞어요 · 판수가 많을수록 내전 실력이 더 많이 반영돼요</small></li>';
    } else h += '<li><span>최고티어 반영 없음</span><div>최고티어를 몰라서 당기지 않고 그대로 써요</div></li>';
    h += '</ol><p class="rgct-sub">= <b style="color:' + COL[t.base] + '">' + esc(label(t)) + '</b> · 값 ' + x[0] + ' (다이아1 = 2700 · 한 디비전 = 100 · 마스터 0LP = 2800, 그 위는 + LP · 그마 ' + CUT.gm + ' · 챌 ' + CUT.chal + 'LP 부터)</p>';
    return h;
  }
  // 라인별 내전 티어 줄 (언랭 라인 포함 · 대표 라인 강조) · 마우스를 올리거나(데스크톱) 누르면(모바일) 계산 근거
  function lanes(rec) {
    return '<span class="rgct-wrap"><span class="rgct-ls">' + LANES.map(function (n, i) {
      var x = rec && rec.l && rec.l[i], t = x ? fromVal(x[0], { base: 'CHALLENGER' }) : null;
      return '<span class="rgct-l' + (x ? '' : ' un') + (rec && rec.m === i ? ' rep' : '') + '" tabindex="0" role="button" aria-label="' + n + ' 내전 티어 계산 근거 보기"><i>' + n + '</i><b' + (t ? ' style="color:' + COL[t.base] + '"' : '') + '>' + esc(short(t)) + '</b><small>' + (x ? x[1] + '판 ' + Math.round(x[2] / x[1] * 100) + '%' : '기록 없음') + '</small><span class="rgct-src" hidden>' + explain(rec, i) + '</span></span>';
    }).join('') + '</span><span class="rgct-hint">' + (HOVER ? '라인에 마우스를 올리면 왜 이 티어인지 나와요' : '라인을 누르면 왜 이 티어인지 나와요') + '</span><span class="rgct-tipbox" role="tooltip" hidden></span></span>';
  }
  // 근거 창 열기 · 닫기 (페이지에 한 번만 연결)
  var HOVER = !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);
  function tipShow(cell, pin) {
    var wrap = cell.closest('.rgct-wrap'), box = wrap && wrap.querySelector('.rgct-tipbox'), src = cell.querySelector('.rgct-src');
    if (!box || !src) return;
    Array.prototype.forEach.call(wrap.querySelectorAll('.rgct-l.on'), function (c) { c.classList.remove('on'); });
    cell.classList.add('on');
    box.innerHTML = '<button type="button" class="rgct-x" aria-label="닫기">✕</button>' + src.innerHTML;
    box.hidden = false; wrap._pin = pin ? cell : null;
  }
  function tipHide(wrap) {
    if (!wrap) return; var box = wrap.querySelector('.rgct-tipbox'); if (box) box.hidden = true;
    Array.prototype.forEach.call(wrap.querySelectorAll('.rgct-l.on'), function (c) { c.classList.remove('on'); }); wrap._pin = null;
  }
  if (!window.__rgctTip) {
    window.__rgctTip = 1;
    document.addEventListener('click', function (e) {
      var t = e.target; if (!t || !t.closest) return;
      if (t.closest('.rgct-x')) return tipHide(t.closest('.rgct-wrap'));
      if (t.closest('.rgct-tipbox')) return;   // 근거 창 안을 누르면 그대로
      var cell = t.closest('.rgct-l'), wrap = cell && cell.closest('.rgct-wrap');
      Array.prototype.forEach.call(document.querySelectorAll('.rgct-wrap'), function (w) { if (w !== wrap && w._pin) tipHide(w); });
      if (!cell || !wrap) return;
      if (wrap._pin === cell) tipHide(wrap); else tipShow(cell, true);
    });
    document.addEventListener('mouseover', function (e) {
      if (!HOVER || !e.target.closest) return;
      var cell = e.target.closest('.rgct-l'), wrap = cell && cell.closest('.rgct-wrap');
      if (wrap && !wrap._pin && !cell.classList.contains('on')) tipShow(cell, false);
    });
    document.addEventListener('mouseout', function (e) {
      if (!HOVER || !e.target.closest) return;
      var wrap = e.target.closest('.rgct-wrap'); if (!wrap || wrap._pin) return;
      if (!e.relatedTarget || !wrap.contains(e.relatedTarget)) tipHide(wrap);
    });
    document.addEventListener('focusin', function (e) { var c = e.target.closest && e.target.closest('.rgct-l'); if (c) tipShow(c, false); });
    document.addEventListener('keydown', function (e) {
      var c = e.target.closest && e.target.closest('.rgct-l'), w = c && c.closest('.rgct-wrap');
      if (!c) return;
      if (e.key === 'Escape') tipHide(w);
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (w._pin === c) tipHide(w); else tipShow(c, true); }
    });
  }
  var css = document.createElement('style');
  css.textContent = '.rgct-b{display:inline-flex;align-items:center;font:700 9px "IBM Plex Sans KR",sans-serif;padding:1px 5px;border-radius:99px;white-space:nowrap;color:#5FEBDA;background:rgba(43,217,197,.12);border:1px solid rgba(43,217,197,.32);cursor:help}' +
    '.rgct-b.no{color:#9AA4B4;background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.16)}' +
    '.rgct-ls{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}' +
    '.rgct-l{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 2px 6px;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);font-family:"IBM Plex Sans KR",sans-serif;min-width:0}' +
    '.rgct-l i{font-style:normal;font-size:10px;font-weight:700;color:#8B95A7}.rgct-l b{font-size:14px;font-weight:800;color:#E9ECF1;white-space:nowrap}.rgct-l small{font-size:9.5px;color:#8B95A7;white-space:nowrap}' +
    '.rgct-l.un b{color:#6E7888;font-size:12px;line-height:19px}.rgct-l.rep{border-color:rgba(43,217,197,.5);background:rgba(43,217,197,.08)}' +
    '.rgct-wrap{position:relative;display:block}.rgct-l{cursor:pointer;transition:border-color .15s,background .15s}.rgct-l:focus-visible{outline:2px solid #2BD9C5;outline-offset:2px}.rgct-l.on{border-color:rgba(240,230,211,.55);background:rgba(240,230,211,.07)}' +
    '.rgct-hint{display:block;margin-top:6px;font:500 10.5px "IBM Plex Sans KR",sans-serif;color:#7E889A}' +
    '.rgct-tipbox[hidden],.rgct-src[hidden]{display:none!important}.rgct-tipbox{display:block;position:relative;margin-top:8px;animation:rgctIn .16s ease both;background:#0E1A2C;border:1px solid rgba(240,230,211,.22);border-radius:12px;padding:11px 13px 10px;box-shadow:0 18px 44px -18px #000;font:500 12px/1.55 "IBM Plex Sans KR",sans-serif;color:#D6DCE6;text-align:left}' +
    '.rgct-tipbox>b{font-size:13px;color:#F0E6D3}.rgct-tipbox>b em{font-style:normal;font-weight:800}.rgct-tag{margin-left:6px;font:800 9px "IBM Plex Sans KR",sans-serif;color:#08231F;background:#2BD9C5;border-radius:99px;padding:1px 6px;vertical-align:2px}' +
    '.rgct-tipbox p{margin:4px 0 0}.rgct-tipbox .rgct-sub{color:#97A1B2;font-size:11.5px}.rgct-tipbox ol{margin:8px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:6px}.rgct-tipbox li span{display:block;font-size:10.5px;font-weight:700;color:#8B95A7}' +
    '.rgct-tipbox li b{color:#F0E6D3}.rgct-tipbox li small{display:block;font-size:10.5px;color:#7E889A}.rgct-tipbox code{display:block;margin:3px 0 1px;font:600 11px ui-monospace,Menlo,Consolas,monospace;color:#9FE8DD;background:rgba(43,217,197,.07);border-radius:6px;padding:3px 7px;overflow-x:auto;white-space:nowrap}' +
    '@keyframes rgctIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.rgct-tipbox{animation:none}}' +
    '.rgct-x{position:absolute;top:6px;right:6px;width:26px;height:26px;border-radius:8px;border:0;background:transparent;color:#8B95A7;font-size:13px;cursor:pointer}.rgct-x:hover{color:#F0E6D3;background:rgba(255,255,255,.06)}' +
    '.rgct-l.rep::after{content:"대표";position:absolute;top:-7px;right:4px;font:800 8.5px "IBM Plex Sans KR",sans-serif;color:#08231F;background:#2BD9C5;border-radius:99px;padding:0 5px;line-height:13px}';
  (document.head || document.documentElement).appendChild(css);
  window.RGCT = { cuts: function () { return CUT; }, loadCuts: loadCuts, load: load, get: get, find: find, blend: blend, parse: parse, val: val, fromVal: fromVal, label: label, short: short, rep: rep, mark: mark, tip: tip, badge: badge, lanes: lanes, LANES: LANES, COL: COL, isHigh: function (b) { return H.indexOf(b) >= 0; } };
})();
