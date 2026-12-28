/* 룽잉닷컴 · 내전 티어 (커뮤니티 설정에서 켠 곳만)
   분석 랩이 올린 model/communities/{cid}/tiers.json 의 라인별 내전 티어를 최고티어에 비율만큼 섞어 "적용 티어"를 만들어요.
     적용 티어 = 최고티어 × (1 − 비율) + 대표 내전 티어 × 비율
     · 임시티어 · 관리자가 직접 고른 티어는 그대로 (이 파일을 부르는 쪽에서 건너뛰어요)
     · 내전 기록이 없으면 최고티어 그대로 + "내전 기록 없음" 표시
   티어 값: 아이언4 = 0, 한 단계마다 +100, 다이아1 = 2700, 마스터 이상 = 2800 + LP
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
  // 값 → 티어. 마스터 이상 이름은 LP 로 정해요 (그마 500 · 챌 1000) · cap: 원래 티어 이름보다 높은 이름은 붙이지 않아요
  function fromVal(v, cap) {
    if (v >= 2800) {
      var lp = Math.round(v - 2800), i = lp >= 1000 ? 2 : lp >= 500 ? 1 : 0, c = cap ? H.indexOf(cap.base) : 0;
      return { base: H[Math.min(i, Math.max(0, c))], div: 1, lp: lp };
    }
    var k = Math.max(0, Math.min(27, Math.floor(v / 100 + .5)));
    return { base: B[k >> 2], div: 4 - (k & 3), lp: 0 };
  }
  function label(ti) { return !ti ? '' : ti.base + (H.indexOf(ti.base) >= 0 ? ' ' + (ti.lp || 0) + 'LP' : ' ' + R[ti.div]); }
  function short(ti) { return !ti ? '언랭' : AB[ti.base] + (H.indexOf(ti.base) >= 0 ? ' ' + (ti.lp || 0) : ti.div); }

  var _st = {}, _p = {}, _at = {};   // 10분마다 다시 확인
  function index(d) {
    var by = {}, nm = {}, P = (d && d.players) || {};
    Object.keys(P).forEach(function (pu) { var x = P[pu]; x.pu = pu; by[pu] = x; (x.n || []).forEach(function (n) { if (!nm[n]) nm[n] = x; }); });
    return { by: by, nm: nm };
  }
  function cfgOf(c) { return { on: !!(c && (c.on === true || c.on === 'true')), pct: Math.max(0, Math.min(100, Math.round(+(c && c.pct) || 0))) }; }
  // 커뮤니티 설정 + (켜져 있으면) 내전 티어 파일. 끈 곳은 파일을 받지 않아요
  function load(cid, force) {
    cid = String(cid || ''); if (!cid) return Promise.resolve(null);
    if (_p[cid] && !force && Date.now() - _at[cid] < 600000) return _p[cid];
    _at[cid] = Date.now();
    return (_p[cid] = fetch(API + '/db-public-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: 'communities_info/' + cid + '/customTier' }) })
      .then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error('설정을 읽지 못했어요');
        var s = cfgOf(j.data); s.by = {}; s.nm = {};
        if (!s.on) return (_st[cid] = s);
        return fetch(BASE + encodeURIComponent(cid) + '/tiers.json?t=' + Math.floor(Date.now() / 300000)).then(function (r) { return r.ok ? r.json() : (r.status === 404 ? null : Promise.reject(new Error('tiers ' + r.status))); })
          .then(function (d) { var x = index(d); s.by = x.by; s.nm = x.nm; s.at = d && d.at; return (_st[cid] = s); });
      }).catch(function (e) { console.warn('[내전 티어] 불러오기 실패', e && e.message); delete _p[cid]; return null; }));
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
  // 라인별 내전 티어 줄 (언랭 라인 포함 · 대표 라인 강조)
  function lanes(rec) {
    return '<span class="rgct-ls">' + LANES.map(function (n, i) {
      var x = rec && rec.l && rec.l[i], t = x ? fromVal(x[0], { base: 'CHALLENGER' }) : null;
      return '<span class="rgct-l' + (x ? '' : ' un') + (rec && rec.m === i ? ' rep' : '') + '"><i>' + n + '</i><b' + (t ? ' style="color:' + COL[t.base] + '"' : '') + '>' + esc(short(t)) + '</b><small>' + (x ? x[1] + '판 ' + Math.round(x[2] / x[1] * 100) + '%' : '기록 없음') + '</small></span>';
    }).join('') + '</span>';
  }
  var css = document.createElement('style');
  css.textContent = '.rgct-b{display:inline-flex;align-items:center;font:700 9px "IBM Plex Sans KR",sans-serif;padding:1px 5px;border-radius:99px;white-space:nowrap;color:#5FEBDA;background:rgba(43,217,197,.12);border:1px solid rgba(43,217,197,.32);cursor:help}' +
    '.rgct-b.no{color:#9AA4B4;background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.16)}' +
    '.rgct-ls{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}' +
    '.rgct-l{position:relative;display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 2px 6px;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);font-family:"IBM Plex Sans KR",sans-serif;min-width:0}' +
    '.rgct-l i{font-style:normal;font-size:10px;font-weight:700;color:#8B95A7}.rgct-l b{font-size:14px;font-weight:800;color:#E9ECF1;white-space:nowrap}.rgct-l small{font-size:9.5px;color:#8B95A7;white-space:nowrap}' +
    '.rgct-l.un b{color:#6E7888;font-size:12px;line-height:19px}.rgct-l.rep{border-color:rgba(43,217,197,.5);background:rgba(43,217,197,.08)}' +
    '.rgct-l.rep::after{content:"대표";position:absolute;top:-7px;right:4px;font:800 8.5px "IBM Plex Sans KR",sans-serif;color:#08231F;background:#2BD9C5;border-radius:99px;padding:0 5px;line-height:13px}';
  (document.head || document.documentElement).appendChild(css);
  window.RGCT = { load: load, get: get, find: find, blend: blend, parse: parse, val: val, fromVal: fromVal, label: label, short: short, rep: rep, mark: mark, tip: tip, badge: badge, lanes: lanes, LANES: LANES, COL: COL, isHigh: function (b) { return H.indexOf(b) >= 0; } };
})();
