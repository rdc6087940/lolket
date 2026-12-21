/* 👛 지갑 업그레이드 · 관리자 설정 (points-admin.js 의 👛 지갑 업그레이드 탭에서 불러와요)
   - 저장은 서버(op wup-save)가 수식을 다시 검사해요 · 실제 한도 · 보너스 · 비용 계산도 전부 서버가 해요
   - 여기 계산은 미리보기예요 (서버와 같은 계산 코드) */
(function () {
// ══ 👛 지갑 업그레이드 계산 (서버 · 브라우저 같은 코드) ══
//   설정: { on, maxLv, baseCap, baseCost, f: { cap, cost, match, attend, wm, ach, vc }: 수식, t: { 같은 키: { 레벨: 값 } }: 레벨별 직접 값 }
//   수식에서 쓸 수 있는 것: 레벨(lv) · 기본(base: 최대 금액은 기본 최대 금액, 비용은 기본 비용, 보너스는 0) · 최대레벨
//     + - * / % ^(거듭제곱) · 괄호 · 내림() 올림() 반올림() 최소() 최대() 절대값()  (floor ceil round min max abs 도 돼요)
//   cap(L) = L레벨 지갑의 최대 보유 금액 · cost(L) = L → L+1 업그레이드 비용 · 보너스(L) = L레벨의 그 수입 추가 %
var WUP_CZ = ['cz_bj', 'cz_rl', 'cz_shell', 'cz_hilo', 'cz_dice'];   // 🎰 카지노 하루 추가 판수 (게임별 · 카지노 설정의 하루 판수 제한에 더해져요)
var WUP_KEYS = ['cap', 'cost', 'match', 'attend', 'wm', 'ach', 'vc'].concat(WUP_CZ);
var WUP_BONUS = ['match', 'attend', 'wm', 'ach', 'vc'];
var WUP_NAME = { cap: '최대 보유 금액', cost: '업그레이드 비용', match: '내전 보상', attend: '출석 보상', wm: '주간 미션', ach: '업적 보상', vc: '음성방 보상', cz_bj: '🃏 블랙잭 추가 판수', cz_rl: '🎡 룰렛 추가 판수', cz_shell: '🥤 야바위 추가 판수', cz_hilo: '🔼 하이로우 추가 판수', cz_dice: '🎲 주사위 추가 판수' };
var WUP_DEF = { on: false, maxLv: 20, baseCap: 10000, baseCost: 1000, f: { cap: '기본 * (레벨 + 1) / 2', cost: '기본 * 2 ^ (레벨 - 1)', match: '0', attend: '0', wm: '0', ach: '0', vc: '0', cz_bj: '0', cz_rl: '0', cz_shell: '0', cz_hilo: '0', cz_dice: '0' }, t: {} };
var WUP_FN = { floor: Math.floor, '내림': Math.floor, ceil: Math.ceil, '올림': Math.ceil, round: Math.round, '반올림': Math.round, min: Math.min, '최소': Math.min, max: Math.max, '최대': Math.max, abs: Math.abs, '절대값': Math.abs };
var WUP_VAR = { '레벨': 'lv', lv: 'lv', level: 'lv', L: 'lv', '기본': 'base', base: 'base', B: 'base', '최대레벨': 'maxLv', maxLv: 'maxLv' };
// 수식 → 계산 트리 (eval 없이 직접 읽어요) · 틀리면 { error }
function wupParse(src) {
  var s = String(src == null ? '' : src).replace(/×/g, '*').replace(/÷/g, '/').replace(/[（]/g, '(').replace(/[）]/g, ')').trim();
  if (!s) return { error: '수식이 비어 있어요' };
  if (s.length > 200) return { error: '수식은 200자까지예요' };
  var toks = [], i = 0, m;
  var re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z가-힣_][A-Za-z가-힣_0-9]*)|([-+*/%^(),]))/y;
  while (i < s.length) {
    re.lastIndex = i; m = re.exec(s);
    if (!m) { if (/^\s+$/.test(s.slice(i))) break; return { error: '읽을 수 없는 글자: ' + s.slice(i, i + 6) }; }
    if (m[1] != null) toks.push({ n: +m[1] }); else if (m[2] != null) toks.push({ id: m[2] }); else toks.push({ op: m[3] });
    i = re.lastIndex;
  }
  var p = 0, depth = 0;
  function peek(o) { return toks[p] && toks[p].op === o; }
  function expr() { var a = term(); while (peek('+') || peek('-')) { var o = toks[p++].op; a = { o: o, a: a, b: term() }; } return a; }
  function term() { var a = power(); while (peek('*') || peek('/') || peek('%')) { var o = toks[p++].op; a = { o: o, a: a, b: power() }; } return a; }
  function power() { var a = unary(); if (peek('^')) { p++; return { o: '^', a: a, b: power() }; } return a; }
  function unary() { if (peek('-')) { p++; return { o: 'neg', a: unary() }; } if (peek('+')) { p++; return unary(); } return prim(); }
  function prim() {
    if (++depth > 40) throw new Error('수식이 너무 복잡해요');
    var t = toks[p++];
    if (!t) throw new Error('수식이 중간에 끝났어요');
    if (t.n != null) return { n: t.n };
    if (t.op === '(') { var e = expr(); if (!peek(')')) throw new Error('괄호가 닫히지 않았어요'); p++; return e; }
    if (t.id != null) {
      if (peek('(')) {
        var fn = WUP_FN[t.id] || WUP_FN[t.id.toLowerCase()]; if (!fn) throw new Error('모르는 함수: ' + t.id);
        p++; var args = [];
        if (!peek(')')) { args.push(expr()); while (peek(',')) { p++; args.push(expr()); } }
        if (!peek(')')) throw new Error('함수 괄호가 닫히지 않았어요'); p++;
        if (!args.length) throw new Error(t.id + '() 안에 값을 넣어 주세요');
        return { f: t.id, args: args };
      }
      var v = WUP_VAR[t.id]; if (!v) throw new Error('모르는 이름: ' + t.id + ' (레벨 · 기본 · 최대레벨만 쓸 수 있어요)');
      return { v: v };
    }
    throw new Error('여기에 ' + t.op + ' 가 올 수 없어요');
  }
  try {
    var ast = expr();
    if (p < toks.length) return { error: '수식 끝에 남은 글자가 있어요: ' + (toks[p].op || toks[p].id || toks[p].n) };
    return { ast: ast };
  } catch (e) { return { error: e.message }; }
}
function wupEval(ast, vars) {
  function ev(x) {
    if (x.n != null) return x.n;
    if (x.v) return Number(vars[x.v]) || 0;
    if (x.f) { var fn = WUP_FN[x.f] || WUP_FN[String(x.f).toLowerCase()]; return fn.apply(null, x.args.map(ev)); }
    if (x.o === 'neg') return -ev(x.a);
    var a = ev(x.a), b = ev(x.b);
    switch (x.o) { case '+': return a + b; case '-': return a - b; case '*': return a * b; case '/': return b === 0 ? 0 : a / b; case '%': return b === 0 ? 0 : a % b; case '^': return Math.pow(a, b); }
    return 0;
  }
  var r = ev(ast); return isFinite(r) ? r : 0;
}
// 설정 정리 (서버는 저장할 때 · 브라우저는 보여줄 때) · 틀린 수식이 있으면 errors 에 담아요
function wupNorm(c) {
  c = c && typeof c === 'object' ? c : {};
  var o = { on: !!c.on, maxLv: Math.max(1, Math.min(200, Math.floor(Number(c.maxLv)) || WUP_DEF.maxLv)), baseCap: Math.max(0, Math.min(1e12, Math.floor(Number(c.baseCap)))), baseCost: Math.max(0, Math.min(1e12, Math.floor(Number(c.baseCost)))), f: {}, t: {}, errors: {} };
  if (!isFinite(o.baseCap) || c.baseCap == null) o.baseCap = WUP_DEF.baseCap;
  if (!isFinite(o.baseCost) || c.baseCost == null) o.baseCost = WUP_DEF.baseCost;
  var cf = c.f || {}, ct = c.t || {};
  WUP_KEYS.forEach(function (k) {
    var src = cf[k] == null || String(cf[k]).trim() === '' ? WUP_DEF.f[k] : String(cf[k]).trim().slice(0, 200);
    var pr = wupParse(src);
    if (pr.error) { o.errors[k] = pr.error; o.f[k] = src; } else o.f[k] = src;
    var tab = {}, tk = ct[k] || {};
    Object.keys(tk).forEach(function (lv) { var L = Math.floor(Number(lv)), v = Number(tk[lv]); if (L >= 1 && L <= o.maxLv && isFinite(v) && tk[lv] !== '' && tk[lv] != null) tab[L] = v; });
    if (Object.keys(tab).length) o.t[k] = tab;
  });
  return o;
}
var _wupAstCache = {};
// L레벨의 값 (레벨별 직접 값이 있으면 그 값 · 없으면 수식)
function wupAt(cfg, k, L) {
  L = Math.max(1, Math.min(cfg.maxLv, Math.floor(L) || 1));
  var v;
  if (cfg.t && cfg.t[k] && cfg.t[k][L] != null) v = Number(cfg.t[k][L]);
  else {
    var src = (cfg.f && cfg.f[k]) || WUP_DEF.f[k], pr = _wupAstCache[src] || (_wupAstCache[src] = wupParse(src));
    v = pr.error ? 0 : wupEval(pr.ast, { lv: L, base: k === 'cap' ? cfg.baseCap : k === 'cost' ? cfg.baseCost : 0, maxLv: cfg.maxLv });
  }
  if (k === 'cap' || k === 'cost') return Math.max(0, Math.min(1e15, Math.floor(v)));
  if (WUP_CZ.indexOf(k) >= 0) return Math.max(0, Math.min(10000, Math.floor(v)));   // 카지노 추가 판수 (정수)
  return Math.max(0, Math.min(1000, Math.round(v * 10) / 10));   // 보너스 % (0 ~ 1000 · 소수 한 자리)
}
// 지갑 하나의 지금 상태
function wupState(cfg, w) {
  var lv = Math.max(1, Math.min(cfg.maxLv, Math.floor(Number(w && w.lv)) || 1)), b = {};
  WUP_BONUS.forEach(function (k) { b[k] = wupAt(cfg, k, lv); });
  var cz = {}; WUP_CZ.forEach(function (k) { cz[k.slice(3)] = wupAt(cfg, k, lv); });
  return { cz: cz, lv: lv, max: cfg.maxLv, cap: wupAt(cfg, 'cap', lv), bonus: b, cost: lv < cfg.maxLv ? wupAt(cfg, 'cost', lv) : null, next: lv < cfg.maxLv ? { cz: WUP_CZ.reduce(function (o, k) { o[k.slice(3)] = wupAt(cfg, k, lv + 1); return o; }, {}), cap: wupAt(cfg, 'cap', lv + 1), bonus: WUP_BONUS.reduce(function (o, k) { o[k] = wupAt(cfg, k, lv + 1); return o; }, {}) } : null };
}
  var S = null, OPT = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('ko-KR'); }
  var CSS = '<style id="wupa-css">' +
    '.wupa{display:flex;flex-direction:column;gap:12px}' +
    '.wupa-hero{display:flex;align-items:center;gap:14px;padding:16px;border-radius:14px;background:linear-gradient(135deg,rgba(255,201,77,.12),rgba(43,217,197,.06));border:1px solid rgba(255,201,77,.22)}' +
    '.wupa-hero .ic{width:46px;height:46px;border-radius:13px;display:grid;place-items:center;font-size:24px;background:rgba(255,201,77,.14)}' +
    '.wupa-hero b{display:block;font-size:15px}.wupa-hero small{display:block;font-size:11.5px;color:#9AA4B2;margin-top:3px;line-height:1.55}' +
    '.wupa-sw{margin-left:auto;position:relative;width:54px;height:30px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:#1A212C;cursor:pointer;flex-shrink:0}' +
    '.wupa-sw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#C9D0DA;transition:transform .22s}' +
    '.wupa-sw.on{background:linear-gradient(90deg,#d6a531,#FFC94D);border-color:rgba(255,201,77,.6)}.wupa-sw.on::after{transform:translateX(24px);background:#fff}' +
    '.wupa-sw:disabled{opacity:.5;cursor:default}' +
    '.wupa-fx{display:grid;grid-template-columns:150px minmax(0,1fr);gap:8px 12px;align-items:start}' +
    '.wupa-fx>b{font-size:12.5px;padding-top:9px}.wupa-fx>b small{display:block;color:#7A8594;font-weight:500;font-size:10.5px;margin-top:2px}' +
    '.wupa-fx input{width:100%;box-sizing:border-box;height:36px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:#0A1017;color:#E8EDF3;padding:0 11px;font:600 13px ui-monospace,SFMono-Regular,Menlo,monospace}' +
    '.wupa-fx input.bad{border-color:#E05555;box-shadow:0 0 0 3px rgba(224,85,85,.15)}' +
    '.wupa-fx .msg{font-size:11px;margin-top:4px;color:#7A8594}.wupa-fx .msg.bad{color:#FF8A8A}.wupa-fx .msg.ok{color:#7EE0AE}' +
    '.wupa-help{font-size:11px;color:#8B95A3;line-height:1.75;padding:10px 12px;border-radius:9px;background:rgba(255,255,255,.025);border:1px dashed rgba(255,255,255,.1)}' +
    '.wupa-help code{font:600 11px ui-monospace,Menlo,monospace;color:#FFE08A;background:rgba(255,224,138,.08);padding:1px 5px;border-radius:4px}' +
    '.wupa-ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.wupa-ex button{height:28px;padding:0 10px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);color:#C9D1DC;font-weight:600;font-size:11.5px;font-family:inherit;cursor:pointer}.wupa-ex button:hover{border-color:rgba(255,201,77,.5);color:#FFE08A}' +
    '.wupa-tbl{width:100%;border-collapse:separate;border-spacing:0;font-size:12px}' +
    '.wupa-tbl th{position:sticky;top:0;background:#0E151D;color:#7A8594;font-size:10.5px;font-weight:700;padding:7px 6px;text-align:right;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap;z-index:1}' +
    '.wupa-tbl th:first-child,.wupa-tbl td:first-child{text-align:center;position:sticky;left:0;background:#0E151D;z-index:2}' +
    '.wupa-tbl td{padding:3px 4px;border-bottom:1px solid rgba(255,255,255,.04)}' +
    '.wupa-tbl td:first-child{font-weight:800;color:#FFE08A}' +
    '.wupa-tbl input{width:100%;min-width:74px;box-sizing:border-box;height:28px;border-radius:6px;border:1px solid transparent;background:transparent;color:#C9D1DC;text-align:right;padding:0 6px;font-weight:600;font-size:12px;font-family:inherit}' +
    '.wupa-tbl input:hover{border-color:rgba(255,255,255,.1)}.wupa-tbl input:focus{border-color:rgba(255,201,77,.5);outline:none;background:#0A1017}' +
    '.wupa-tbl input.ov{background:rgba(255,201,77,.1);border-color:rgba(255,201,77,.35);color:#FFE08A}' +
    '.wupa-tw{max-height:420px;overflow:auto;border-radius:10px;border:1px solid rgba(255,255,255,.07)}' +
    '.wupa-leg{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;color:#8B95A3;margin:6px 0 8px}.wupa-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px;background:rgba(255,201,77,.25);border:1px solid rgba(255,201,77,.5)}' +
    '.wupa-bar{position:sticky;bottom:0;display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:12px;background:rgba(14,21,29,.95);border:1px solid rgba(255,255,255,.08);box-shadow:0 -8px 24px -12px rgba(0,0,0,.6)}' +
    '.wupa-bar .st{font-size:11.5px;color:#8B95A3}.wupa-bar .st.dirty{color:#FFE08A}' +
    '.wupa-lv{display:inline-flex;align-items:center;justify-content:center;min-width:42px;height:22px;padding:0 7px;border-radius:999px;font-weight:800;font-size:11px;font-family:inherit;color:#1a1205;background:linear-gradient(135deg,#F4DDA6,#C89C4E)}' +
    '.wupa-ro{font-size:11.5px;color:#FFB4A8;margin-top:6px}' +
    '@media(max-width:700px){.wupa-fx{grid-template-columns:1fr}.wupa-fx>b{padding-top:0}}' +
    '</style>';
  var EX = [
    ['기본값 (레벨마다 한도 절반씩 증가 · 비용 2배)', { cap: '기본 * (레벨 + 1) / 2', cost: '기본 * 2 ^ (레벨 - 1)' }],
    ['내전 보상: 5레벨마다 +5%', { match: '내림(레벨 / 5) * 5' }],
    ['출석 보상: 레벨당 +2%', { attend: '(레벨 - 1) * 2' }],
    ['한도: 레벨당 +기본만큼', { cap: '기본 * 레벨' }],
    ['비용: 레벨² × 기본', { cost: '기본 * 레벨 ^ 2' }]
  ];
  function cfgFromForm() {
    var c = JSON.parse(JSON.stringify(S.cfg));
    return wupNorm(c);
  }
  function dirtyMark() { S.dirty = JSON.stringify(S.cfg) !== S.saved; var st = document.getElementById('wupa-st'); if (st) { st.textContent = S.dirty ? '✏️ 저장하지 않은 변경이 있어요' : '✅ 저장된 설정'; st.className = 'st' + (S.dirty ? ' dirty' : ''); } }
  function table() {
    var c = cfgFromForm(), dis = OPT.canEdit ? '' : ' disabled';
    var h = '<table class="wupa-tbl"><tr><th>Lv</th>' + WUP_KEYS.map(function (k) { return '<th>' + esc(WUP_NAME[k]) + (WUP_BONUS.indexOf(k) >= 0 ? ' %' : WUP_CZ.indexOf(k) >= 0 ? ' (판)' : '') + '</th>'; }).join('') + '</tr>';
    for (var L = 1; L <= c.maxLv; L++) {
      h += '<tr><td>' + L + '</td>' + WUP_KEYS.map(function (k) {
        var ov = c.t[k] && c.t[k][L] != null, v = wupAt(c, k, L);
        if (k === 'cost' && L >= c.maxLv) return '<td style="text-align:right;color:#5d6676;padding-right:10px">최고</td>';
        return '<td><input data-k="' + k + '" data-l="' + L + '" inputmode="decimal" class="' + (ov ? 'ov' : '') + '" value="' + (ov ? c.t[k][L] : '') + '" placeholder="' + (k === 'cap' || k === 'cost' ? fmt(v) : v) + '" title="' + (ov ? '직접 넣은 값 · 지우면 수식 값으로 돌아가요' : '수식 값 · 직접 넣으면 이 레벨만 바꿔요') + '"' + dis + '></td>';
      }).join('') + '</tr>';
    }
    return h + '</table>';
  }
  function draw() {
    var c = S.cfg, dis = OPT.canEdit ? '' : ' disabled', u = esc(OPT.unit || '');
    var errs = wupNorm(c).errors;
    OPT.el.innerHTML = CSS + '<div class="wupa">' +
      '<div class="wupa-hero"><span class="ic">👛</span><div><b>지갑 업그레이드</b><small>지갑은 Lv.1 에서 시작해요 · 레벨마다 최대 보유 금액과 수입 보너스가 정해지고, 유저가 내 지갑에서 비용을 내고 레벨을 올려요<br>보상(내전 · 출석 · 주간 미션 · 업적 · 음성방)은 한도까지만 들어가고, 송금 · 지급은 받는 지갑 한도를 넘으면 안 들어가요 · 카지노는 건 돈은 늘 돌려주고 딴 돈만 한도까지</small></div>' +
        '<button class="wupa-sw' + (c.on ? ' on' : '') + '" type="button" aria-label="지갑 업그레이드 사용" onclick="wupaSet(\'on\', !' + !!c.on + ')"' + dis + '></button></div>' +
      (OPT.canEdit ? '' : '<div class="wupa-ro">🔒 보기만 할 수 있어요 · 바꾸려면 마스터나 포인트 경제 권한이 필요해요</div>') +
      '<div class="pta-c"><h3>📐 기본값</h3><p>수식의 <b>기본</b> 자리에 들어가는 값이에요 (최대 보유 금액 수식 → 기본 최대 보유 금액 · 비용 수식 → 기본 비용)</p>' +
        '<div class="pta-f"><label>최고 레벨<input type="number" min="1" max="200" value="' + c.maxLv + '" onchange="wupaSet(\'maxLv\', this.value)"' + dis + '></label>' +
        '<label>기본 최대 보유 금액 (' + u + ')<input type="number" min="0" value="' + c.baseCap + '" onchange="wupaSet(\'baseCap\', this.value)"' + dis + '></label>' +
        '<label>기본 업그레이드 비용 (' + u + ')<input type="number" min="0" value="' + c.baseCost + '" onchange="wupaSet(\'baseCost\', this.value)"' + dis + '></label></div></div>' +
      '<div class="pta-c"><h3>🧮 레벨별 수식</h3><p>레벨마다 값을 계산하는 식이에요 · 아래 표에서 레벨 하나만 직접 바꿀 수도 있어요 (직접 넣은 값이 수식보다 먼저예요)</p>' +
        '<div class="wupa-fx">' + WUP_KEYS.map(function (k) {
          var sub = k === 'cap' ? 'L레벨 지갑에 둘 수 있는 최대 금액' : k === 'cost' ? 'L → L+1 로 올리는 비용' : WUP_CZ.indexOf(k) >= 0 ? 'L레벨의 하루 추가 판수 · 카지노 하루 판수 제한에 더해져요 (제한 없는 게임엔 안 씀)' : 'L레벨의 추가 수입 %';
          return '<b>' + esc(WUP_NAME[k]) + '<small>' + sub + '</small></b><div><input id="wupa-f-' + k + '" class="' + (errs[k] ? 'bad' : '') + '" value="' + esc(c.f[k]) + '" oninput="wupaF(\'' + k + '\', this)" spellcheck="false" autocomplete="off"' + dis + '><div class="msg ' + (errs[k] ? 'bad' : 'ok') + '" id="wupa-m-' + k + '">' + (errs[k] ? '⚠️ ' + esc(errs[k]) : fxPreview(k)) + '</div></div>';
        }).join('') + '</div>' +
        '<div class="wupa-help" style="margin-top:10px">쓸 수 있는 것: <code>레벨</code> <code>기본</code> <code>최대레벨</code> · <code>+ - * / %</code> · <code>^</code>(거듭제곱) · 괄호 · <code>내림()</code> <code>올림()</code> <code>반올림()</code> <code>최소(a, b)</code> <code>최대(a, b)</code><br>' +
          '예) 최대 금액 = <code>기본 * (레벨 + 1) * 1/2</code> · 내전 보상 5레벨마다 5% = <code>내림(레벨 / 5) * 5</code> · 업그레이드 비용 = <code>기본 * 2 ^ 레벨</code>' +
          (OPT.canEdit ? '<div class="wupa-ex">' + EX.map(function (e, i) { return '<button type="button" onclick="wupaEx(' + i + ')">' + esc(e[0]) + '</button>'; }).join('') + '</div>' : '') + '</div></div>' +
      '<div class="pta-c"><h3>📊 레벨표 미리보기</h3><p>빈 칸 = 수식 값 · 칸에 숫자를 넣으면 그 레벨만 그 값으로 바뀌어요</p>' +
        '<div class="wupa-leg"><span><i></i>직접 넣은 값</span><span>최대 보유 · 비용 단위: ' + u + '</span><span>보너스: 기본 보상에 더해지는 %</span>' + (OPT.canEdit ? '<button class="pta-b" style="height:26px;font-size:11px;margin-left:auto" onclick="wupaClearT()">직접 넣은 값 모두 지우기</button>' : '') + '</div>' +
        '<div class="wupa-tw" id="wupa-tw">' + table() + '</div></div>' +
      lvHtml() +
      (OPT.canEdit ? '<div class="wupa-bar"><span class="st" id="wupa-st"></span><span style="flex:1"></span><button class="pta-b" onclick="wupaReset()">되돌리기</button><button class="pta-b pri" style="min-width:140px" onclick="wupaSave()">설정 저장</button></div>' : '') +
      '</div>';
    var tw = document.getElementById('wupa-tw');
    if (tw) tw.addEventListener('change', function (e) {
      var i = e.target; if (!i.dataset || !i.dataset.k) return;
      var k = i.dataset.k, L = +i.dataset.l, v = i.value.replace(/,/g, '').trim();
      S.cfg.t = S.cfg.t || {}; S.cfg.t[k] = S.cfg.t[k] || {};
      if (v === '' || !isFinite(+v)) delete S.cfg.t[k][L]; else S.cfg.t[k][L] = +v;
      if (!Object.keys(S.cfg.t[k]).length) delete S.cfg.t[k];
      redrawTable();
    });
    dirtyMark();
  }
  function fxPreview(k) {
    var c = cfgFromForm(), L = [1, 2, 3, 5, 10].filter(function (x) { return x <= c.maxLv; });
    if (c.maxLv > 10) L.push(c.maxLv);
    var isB = WUP_BONUS.indexOf(k) >= 0;
    return '✓ ' + L.map(function (x) { var v = wupAt(Object.assign({}, c, { t: {} }), k, x); return 'Lv.' + x + ' ' + (isB ? v + '%' : fmt(v)); }).join(' · ');
  }
  function redrawTable() { var tw = document.getElementById('wupa-tw'); if (tw) { var y = tw.scrollTop, x = tw.scrollLeft; tw.innerHTML = table(); tw.scrollTop = y; tw.scrollLeft = x; } WUP_KEYS.forEach(function (k) { var m = document.getElementById('wupa-m-' + k), e = wupNorm(S.cfg).errors[k]; if (m && !e) m.innerHTML = fxPreview(k); }); dirtyMark(); }
  // ── 멤버 레벨 ──
  function lvHtml() {
    var W = (OPT.wallets || []).slice().sort(function (a, b) { return (b.lv || 1) - (a.lv || 1) || b.bal - a.bal; });
    var cnt = {}; W.forEach(function (w) { var l = w.lv || 1; cnt[l] = (cnt[l] || 0) + 1; });
    var top = W.filter(function (w) { return (w.lv || 1) > 1; }).slice(0, 30);
    return '<div class="pta-c"><h3>👥 멤버 지갑 레벨</h3><p>레벨별 지갑 수 · ' + Object.keys(cnt).sort(function (a, b) { return a - b; }).map(function (l) { return 'Lv.' + l + ' ' + cnt[l] + '개'; }).join(' · ') + '</p>' +
      (OPT.canEdit ? '<div class="pta-fix"><input class="pta-in" id="wupa-q" placeholder="지갑 주인 검색 (소환사 · 디스코드 이름)" oninput="wupaFind(this.value)" style="max-width:none"></div><div id="wupa-sug" style="display:flex;flex-direction:column;gap:4px;margin-top:6px"></div>' : '') +
      (top.length ? '<div class="pta-tw" style="margin-top:8px"><table class="pta-t"><tr><th>소환사</th><th>레벨</th><th class="n">잔액</th></tr>' + top.map(function (w) { return '<tr><td><b>' + esc(w.ln || w.dn || w.did) + '</b></td><td><span class="wupa-lv">Lv.' + (w.lv || 1) + '</span></td><td class="n">' + fmt(w.bal) + '</td></tr>'; }).join('') + '</table></div>' : '<p style="margin-top:8px">아직 업그레이드한 지갑이 없어요</p>') + '</div>';
  }
  window.wupaFind = function (q) {
    var box = document.getElementById('wupa-sug'); q = String(q || '').trim().toLowerCase(); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    var L = (OPT.wallets || []).filter(function (w) { return (w.ln || '').toLowerCase().indexOf(q) >= 0 || (w.dn || '').toLowerCase().indexOf(q) >= 0; }).slice(0, 8);
    box.innerHTML = L.map(function (w) { return '<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.03)"><b style="flex:1;min-width:0;font-size:12.5px">' + esc(w.ln || w.dn) + '</b><span class="wupa-lv">Lv.' + (w.lv || 1) + '</span><input class="pta-in" type="number" min="1" max="' + S.cfg.maxLv + '" value="' + (w.lv || 1) + '" style="width:70px;height:30px" id="wupa-lv-' + w.did + '"><button class="pta-b" style="height:30px" onclick="wupaSetLv(\'' + w.did + '\')">레벨 바꾸기</button></div>'; }).join('') || '<p>찾는 지갑이 없어요</p>';
  };
  window.wupaSetLv = async function (did) {
    var v = +document.getElementById('wupa-lv-' + did).value, w = (OPT.wallets || []).find(function (x) { return x.did === did; });
    if (!confirm((w ? (w.ln || w.dn) : did) + ' 지갑을 Lv.' + v + ' 로 바꿀까요? (비용은 받지 않아요 · 로그에 남아요)')) return;
    try { await OPT.post({ op: 'wup-setlv', did: did, lv: v }); if (w) w.lv = v; OPT.toast('Lv.' + v + ' 로 바꿨어요'); draw(); } catch (e) { OPT.toast(e.message); }
  };
  // ── 수정 ──
  window.wupaSet = function (k, v) {
    if (k === 'on') S.cfg.on = !!v;
    else S.cfg[k] = Math.max(k === 'maxLv' ? 1 : 0, Math.floor(+v) || 0);
    if (k === 'maxLv') S.cfg.maxLv = Math.min(200, S.cfg.maxLv);
    draw();
  };
  window.wupaF = function (k, inp) {
    S.cfg.f[k] = inp.value;
    var pr = wupParse(inp.value), m = document.getElementById('wupa-m-' + k);
    inp.classList.toggle('bad', !!pr.error);
    if (m) { m.className = 'msg ' + (pr.error ? 'bad' : 'ok'); m.innerHTML = pr.error ? '⚠️ ' + esc(pr.error) : fxPreview(k); }
    if (!pr.error) redrawTable(); else dirtyMark();
  };
  window.wupaEx = function (i) { var e = EX[i][1]; Object.keys(e).forEach(function (k) { S.cfg.f[k] = e[k]; }); draw(); OPT.toast('예시 수식을 넣었어요 · 저장해야 적용돼요'); };
  window.wupaClearT = function () { if (!confirm('표에 직접 넣은 값을 모두 지우고 수식 값으로 돌릴까요?')) return; S.cfg.t = {}; draw(); };
  window.wupaReset = function () { S.cfg = JSON.parse(S.saved); draw(); };
  window.wupaSave = async function () {
    var c = wupNorm(S.cfg), bad = Object.keys(c.errors);
    if (bad.length) { OPT.toast('수식을 확인해 주세요: ' + bad.map(function (k) { return WUP_NAME[k]; }).join(', ')); return; }
    if (c.on && !JSON.parse(S.saved).on && !confirm('지갑 업그레이드를 켜면 모든 지갑이 Lv.' + 1 + ' 한도(' + fmt(wupAt(c, 'cap', 1)) + ' ' + (OPT.unit || '') + ')부터 적용돼요.\n이미 더 많이 가진 사람은 잔액은 그대로이고, 한도 아래로 내려갈 때까지 새 수입만 막혀요. 켤까요?')) return;
    delete c.errors;
    try { var j = await OPT.post({ op: 'wup-save', wup: c }); var n = j.wup || c; delete n.errors; S.cfg = n; S.saved = JSON.stringify(n); draw(); OPT.toast('지갑 업그레이드 설정을 저장했어요'); }
    catch (e) { OPT.toast(e.message); }
  };
  window.ptWupAdmin = async function (el, opt) {
    OPT = Object.assign({ el: el }, opt || {});
    el.innerHTML = '<div class="pta-c">불러오는 중…</div>';
    try {
      var j = await OPT.post({ op: 'wup' }), c = j.wup || {}; delete c.errors;
      S = { cfg: c, saved: JSON.stringify(c), dirty: false };
      draw();
    } catch (e) { el.innerHTML = '<div class="pta-c">⚠️ ' + esc(e.message) + '</div>'; }
  };
})();
