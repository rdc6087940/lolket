/* 🎰 룽잉 카지노 · 관리자 설정 (points-admin.js 의 🎰 카지노 탭에서 불러와요)
   - 설정 저장은 서버(op casino-save)가 다시 계산해서 커뮤니티가 손해 보는 설정은 거절해요
   - 여기 계산은 미리보기일 뿐이고, 실제 결과 · 배당은 전부 서버가 정해요 */
(function () {
// ══ 🎰 룽잉 카지노 · 게임 수학 (서버 · 관리자 화면이 같은 식을 써요) ══
//   배당(배율)은 "공정한 확률" 기준으로 정하고 수수료만큼 깎아요 → 확률을 안 건드리면 유저 기대 수익 = -수수료
//   확률 조작(luck · winPct · dealerLuck)은 실제로 나오는 확률만 바꿔요 (배당은 그대로)
//   RTP(환급률) = 유저가 건 돈 1 에 대해 평균적으로 돌려받는 돈 · 1 - RTP = 커뮤니티 기대 이익률
var CASINO_DEF = {
  on: false, minBal: 1000,
  games: {
    bj:    { on: true, maxBet: 1000, feePct: 5, bjPay: '3:2', h17: false, dealerLuck: 0 },
    oe:    { on: true, maxBet: 1000, feePct: 5, winPct: 50 },
    shell: { on: true, maxBet: 1000, feePct: 5, winPct: 33.3 },
    hilo:  { on: true, maxBet: 1000, feePct: 5, luck: 100 },
    dice:  { on: true, maxBet: 1000, feePct: 5, luck: 100 },
    rl:    { on: true, maxBet: 1000, feePct: 0, wheel: 'eu' },   // 🎡 룰렛 (홀짝 대신) · 0 · 00 칸이 카지노 몫이라 수수료 0 이어도 커뮤니티가 이득
  },
};
var CASINO_GAMES = ['bj', 'rl', 'shell', 'hilo', 'dice'];   // ⚪ 홀짝(oe)은 룰렛으로 바뀌었어요 (지난 기록 이름은 그대로 보여줘요)
// ══ 🎡 룰렛 규칙 (서버 · 카지노 화면 · 관리자 화면이 같은 코드를 써요) ══
//   유럽식(eu): 0 하나 · 37칸 / 미국식(us): 0 · 00 · 38칸 (00 은 37 로 적어요)
//   배당은 실제 카지노와 같아요: 1개 35배 · 2개(스플릿) 17배 · 3개(스트리트) 11배 · 4개(코너) 8배 · 5개(미국식 0·00·1·2·3) 6배 · 6개(라인) 5배 · 12개(더즌 · 컬럼) 2배 · 18개(빨강 · 검정 · 홀 · 짝 · 1~18 · 19~36) 1배
//   0 / 00 이 나오면 바깥 베팅(빨강 · 홀 · 더즌 …)은 져요 · 수수료는 딴 돈(배당 부분)에서만 떼요
var RL_RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
var RL_WHEEL = {
  eu: [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26],
  us: [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, 37, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2]
};
function rlName(n) { return n === 37 ? '00' : String(n); }
function rlColor(n) { return n === 0 || n === 37 ? 'g' : RL_RED.indexOf(n) >= 0 ? 'r' : 'b'; }
var _rlCache = {};
// 걸 수 있는 모든 자리 → { 키: { ns: [숫자], o: 배당, t: 종류, nm: 이름 } }
function rlBets(wheel) {
  wheel = wheel === 'us' ? 'us' : 'eu';
  if (_rlCache[wheel]) return _rlCache[wheel];
  var M = {}, us = wheel === 'us';
  function add(t, ns, nm) {
    ns = ns.slice().sort(function (a, b) { return a - b; });
    var k = ns.length === 1 ? 'n' + ns[0] : t + ns.join('-');
    if (!M[k]) M[k] = { ns: ns, o: Math.floor(36 / ns.length) - 1, t: t, nm: nm || ns.map(rlName).join('·') };
  }
  var n, r;
  for (n = 0; n <= 36; n++) add('n', [n]);
  if (us) add('n', [37]);
  for (n = 1; n <= 33; n++) add('s', [n, n + 3]);
  for (n = 1; n <= 36; n++) if (n % 3 !== 0) add('s', [n, n + 1]);
  (us ? [[0, 1], [0, 2], [37, 2], [37, 3], [0, 37]] : [[0, 1], [0, 2], [0, 3]]).forEach(function (x) { add('s', x); });
  for (r = 1; r <= 12; r++) add('t', [3 * r - 2, 3 * r - 1, 3 * r]);
  (us ? [[0, 1, 2], [0, 37, 2], [37, 2, 3]] : [[0, 1, 2], [0, 2, 3]]).forEach(function (x) { add('t', x); });
  for (n = 1; n <= 32; n++) if (n % 3 !== 0) add('c', [n, n + 1, n + 3, n + 4]);
  if (!us) add('c', [0, 1, 2, 3], '0·1·2·3 (첫 4개)');
  if (us) add('f', [0, 37, 1, 2, 3], '0·00·1·2·3 (탑 라인)');
  for (r = 1; r <= 11; r++) add('l', [3 * r - 2, 3 * r - 1, 3 * r, 3 * r + 1, 3 * r + 2, 3 * r + 3]);
  function outside(k, nm, f) { var ns = []; for (var i = 1; i <= 36; i++) if (f(i)) ns.push(i); M[k] = { ns: ns, o: Math.floor(36 / ns.length) - 1, t: 'o', nm: nm }; }
  outside('red', '빨강', function (i) { return RL_RED.indexOf(i) >= 0; });
  outside('black', '검정', function (i) { return RL_RED.indexOf(i) < 0; });
  outside('odd', '홀', function (i) { return i % 2 === 1; });
  outside('even', '짝', function (i) { return i % 2 === 0; });
  outside('low', '1~18', function (i) { return i <= 18; });
  outside('high', '19~36', function (i) { return i >= 19; });
  outside('d1', '1~12', function (i) { return i <= 12; });
  outside('d2', '13~24', function (i) { return i >= 13 && i <= 24; });
  outside('d3', '25~36', function (i) { return i >= 25; });
  outside('k1', '1열 (1·4·7…)', function (i) { return i % 3 === 1; });
  outside('k2', '2열 (2·5·8…)', function (i) { return i % 3 === 2; });
  outside('k3', '3열 (3·6·9…)', function (i) { return i % 3 === 0; });
  _rlCache[wheel] = M;
  return M;
}
// 고른 숫자들 → 그 숫자들을 딱 덮는 자리 키 (없으면 '')
function rlKeyOf(wheel, ns) {
  var M = rlBets(wheel), s = ns.slice().sort(function (a, b) { return a - b; }).join('-');
  for (var k in M) if (M[k].t !== 'o' && M[k].ns.join('-') === s) return k;
  return '';
}
var RL_TYPE = { n: '숫자 1개', s: '스플릿 (2개)', t: '스트리트 (3개)', c: '코너 (4개)', f: '탑 라인 (5개)', l: '라인 (6개)', o: '바깥' };

function casinoNorm(c) {
  c = c || {};
  const num = (v, d, lo, hi) => { const n = Number(v); return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
  const g0 = c.games || {}, out = { on: !!c.on, minBal: Math.round(num(c.minBal, CASINO_DEF.minBal, 0, 1e12)), games: {} };
  CASINO_GAMES.forEach(k => {
    const d = CASINO_DEF.games[k], g = g0[k] || {};
    const o = { on: g.on === undefined ? d.on : !!g.on, maxBet: Math.round(num(g.maxBet, d.maxBet, 1, 1e12)), feePct: Math.round(num(g.feePct, d.feePct, 0, 50) * 10) / 10 };
    // 베팅 최소 금액 · 베팅 단위(이 금액의 배수로만) · 하루 판수 제한(0 = 없음 · 지갑 업그레이드 추가 판수가 더해져요)
    o.step = Math.round(num(g.step, 1, 1, 1e12));
    o.minBet = Math.round(num(g.minBet, 1, 1, 1e12));
    if (o.minBet > o.maxBet) o.minBet = o.maxBet;
    o.day = Math.round(num(g.day, 0, 0, 100000));
    if (k === 'bj') { o.bjPay = g.bjPay === '6:5' ? '6:5' : '3:2'; o.h17 = !!g.h17; o.dealerLuck = Math.round(num(g.dealerLuck, 0, 0, 50)); }
    if (k === 'rl') o.wheel = g.wheel === 'us' ? 'us' : 'eu';
    if (k === 'shell') o.winPct = Math.round(num(g.winPct, 33.3, 1, 99) * 10) / 10;
    if (k === 'hilo' || k === 'dice') o.luck = Math.round(num(g.luck, 100, 10, 200));
    out.games[k] = o;
  });
  return out;
}
// 게임 하나의 기대값 (블랙잭 제외 · 블랙잭은 시뮬레이션)
//   반환: { p: 유저 승률(평균), mult: 이겼을 때 돌려받는 배율(원금 포함), rtp, edge, sd: 1회 결과 표준편차(베팅액 1 기준), note }
function casinoEv(k, g) {
  const f = (g.feePct || 0) / 100;
  if (k === 'rl') {
    // 자리마다 RTP = (덮는 칸 수 / 전체 칸 수) × (1 + 배당 × (1 - 수수료)) · 커뮤니티에 가장 불리한 자리 기준으로 봐요
    const N = g.wheel === 'us' ? 38 : 37, seen = {}, rows = [];
    Object.values(rlBets(g.wheel)).forEach(b => {
      const key = b.t + b.ns.length; if (seen[key]) return; seen[key] = 1;
      const p = b.ns.length / N, mult = 1 + b.o * (1 - f), r = p * mult;
      rows.push({ label: RL_TYPE[b.t] + (b.t === 'o' ? ' ' + b.ns.length + '칸' : ''), fair: p, p, mult, rtp: r, sd: Math.sqrt(Math.max(0, p * mult * mult - r * r)) });
    });
    const best = rows.reduce((a, b) => (b.rtp > a.rtp ? b : a), rows[0]), sdMax = Math.max(...rows.map(r => r.sd));
    return { p: best.p, mult: best.mult, rtp: best.rtp, edge: 1 - best.rtp, sd: sdMax, rows };
  }
  if (k === 'oe' || k === 'shell') {
    const fair = k === 'oe' ? 0.5 : 1 / 3, p = Math.min(0.99, g.winPct / 100), mult = (1 / fair) * (1 - f);
    const rtp = p * mult, sd = Math.sqrt(p * mult * mult - rtp * rtp);
    return { p, mult, rtp, edge: 1 - rtp, sd, fair };
  }
  if (k === 'dice') {
    // 어떤 숫자 · 합을 골라도 RTP 는 같아요 (배당이 확률에 반비례) · 대표값: 숫자 하나 맞히기
    const kk = g.luck / 100, list = [];
    for (let n = 1; n <= 6; n++) list.push({ label: '숫자 ' + n, fair: 1 / 6 });
    const sums = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
    Object.keys(sums).forEach(s => list.push({ label: '합 ' + s, fair: sums[s] / 36 }));
    let rtp = 0, v = 0;
    const rows = list.map(x => { const p = Math.min(1, x.fair * kk), mult = (1 / x.fair) * (1 - f), r = p * mult; return { label: x.label, fair: x.fair, p, mult, rtp: r, sd: Math.sqrt(Math.max(0, p * mult * mult - r * r)) }; });
    rows.forEach(r => { rtp += r.rtp; v += r.sd * r.sd; });
    rtp /= rows.length;
    return { p: rows[0].p, mult: rows[0].mult, rtp, edge: 1 - rtp, sd: Math.sqrt(v / rows.length), rows };
  }
  if (k === 'hilo') {
    // 카드 A(1)~K(13) · 다음 카드가 높을지 낮을지 · 같은 숫자면 무승부(원금 돌려줌) · A · K 에서는 고를 수 없어요(질 수 없거나 이길 수 없음)
    const kk = g.luck / 100, pt = 1 / 13;
    let rtp = 0, v = 0, n = 0;
    for (let c = 1; c <= 13; c++) {
      ['hi', 'lo'].forEach(side => {
        const pw = side === 'hi' ? (13 - c) / 13 : (c - 1) / 13;
        if (pw <= 0 || pw >= 12 / 13) return;   // 무조건 이기거나 비기는 쪽(K에서 낮음 · A에서 높음)도 막아요 (배당이 1배 미만)
        const p = Math.min(1 - pt, pw * kk), mult = (1 - f) * (1 - pt) / pw;
        const r = p * mult + pt, e2 = p * mult * mult + pt;
        rtp += r; v += Math.max(0, e2 - r * r); n++;
      });
    }
    rtp /= n;
    return { p: null, mult: null, rtp, edge: 1 - rtp, sd: Math.sqrt(v / n) };
  }
  return null;
}
// 하이로우 · 주사위 · 홀짝 · 야바위 배율 (서버가 결과를 낼 때 쓰는 값)
function casinoMult(k, g, pick) {
  const f = (g.feePct || 0) / 100;
  if (k === 'oe') return 2 * (1 - f);
  if (k === 'shell') return 3 * (1 - f);
  if (k === 'dice') { const sums = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 }; return pick && pick.sum ? (36 / sums[pick.sum]) * (1 - f) : 6 * (1 - f); }
  if (k === 'hilo') { const c = pick.card, pw = pick.side === 'hi' ? (13 - c) / 13 : (c - 1) / 13; return pw > 0 && pw < 12 / 13 ? (1 - f) * (12 / 13) / pw : 0; }
  return 0;
}
// 블랙잭 시뮬레이션 (무한 덱 근사 · 히트/스탠드만 · 유저는 기본 전략)
function casinoBjSim(g, hands, seed) {
  let s = seed || 12345; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const card = () => { const r = Math.floor(rnd() * 13) + 1; return r > 10 ? 10 : r; };   // 1=A
  const val = (cs) => { let t = 0, a = 0; cs.forEach(c => { t += c; if (c === 1) a++; }); let soft = false; if (a && t + 10 <= 21) { t += 10; soft = true; } return { t, soft }; };
  const f = (g.feePct || 0) / 100, bjm = g.bjPay === '6:5' ? 1.2 : 1.5, luck = (g.dealerLuck || 0) / 100;
  const hitP = (cs, up) => {
    const v = val(cs);
    if (v.soft) return v.t <= 17 || (v.t === 18 && (up >= 9 || up === 1));
    if (v.t <= 11) return true;
    if (v.t === 12) return !(up >= 4 && up <= 6);
    if (v.t <= 16) return !(up >= 2 && up <= 6);
    return false;
  };
  let sum = 0, sum2 = 0;
  for (let i = 0; i < hands; i++) {
    const p = [card(), card()], d = [card(), card()], up = d[0];
    const pv = val(p).t, dv = val(d).t;
    let r;
    if (pv === 21 || dv === 21) r = pv === 21 && dv === 21 ? 0 : pv === 21 ? bjm * (1 - f) : -1;
    else {
      while (hitP(p, up)) p.push(card());
      const pt = val(p).t;
      if (pt > 21) r = -1;
      else {
        for (;;) {
          const v = val(d); if (v.t > 21) break;
          if (v.t > 17 || (v.t === 17 && !(g.h17 && v.soft))) break;
          let c = card();
          if (luck && val(d.concat([c])).t > 21 && rnd() < luck) c = card();   // 딜러 유리 보정: 터질 카드면 한 번 다시 뽑아요
          d.push(c);
        }
        const dt = val(d).t;
        r = dt > 21 || pt > dt ? 1 * (1 - f) : pt === dt ? 0 : -1;
      }
    }
    sum += r; sum2 += r * r;
  }
  const ev = sum / hands, rtp = 1 + ev, sd = Math.sqrt(sum2 / hands - ev * ev);
  return { rtp, edge: -ev, sd, se: sd / Math.sqrt(hands) };
}
  var GAMES = [
    { k: 'bj', ic: '🃏', nm: '블랙잭', d: '21에 가까운 숫자를 만드는 카드 게임 · 히트 / 스탠드 · 룽잉이 딜러' },
    { k: 'rl', ic: '🎡', nm: '룰렛', d: '실제 카지노 룰렛 규칙 그대로 · 숫자 1개 35배 ~ 빨강/검정 · 홀/짝 1배 · 0(00)이 나오면 바깥 베팅은 져요 · 여러 자리에 한 번에 걸어요' },
    { k: 'shell', ic: '🥤', nm: '야바위', d: '컵 3개 중 공이 든 컵을 골라요 · 맞히면 원금의 약 3배' },
    { k: 'hilo', ic: '🂠', nm: '하이로우', d: '다음 카드가 높을지 낮을지 · 확률이 낮은 쪽일수록 배당이 커요 · 같은 숫자는 무승부 · A · K 카드에서는 고를 수 없어요' },
    { k: 'dice', ic: '🎲', nm: '주사위 예측', d: '주사위 1개 숫자(1~6) 또는 2개 합(2~12)을 맞혀요 · 숫자별 확률에 따라 배당 차등' }
  ];
  var KNOB = {
    shell: { f: 'winPct', lb: '유저가 맞힐 확률', unit: '%', min: 1, max: 99, step: 0.1, fair: 33.3, tip: '공정한 확률은 33.3%예요 (컵 3개 중 1개).' },
    hilo: { f: 'luck', lb: '유저 적중 확률 배율', unit: '%', min: 10, max: 200, step: 1, fair: 100, tip: '100% = 실제 카드 확률 그대로예요. 90%면 맞힐 확률이 원래의 0.9배가 돼요.' },
    dice: { f: 'luck', lb: '유저 적중 확률 배율', unit: '%', min: 10, max: 200, step: 1, fair: 100, tip: '100% = 실제 주사위 확률 그대로예요. 모든 숫자 · 합에 똑같이 적용돼요.' },
    bj: { f: 'dealerLuck', lb: '딜러 유리 보정', unit: '%', min: 0, max: 50, step: 1, fair: 0, tip: '딜러가 버스트(22 이상)될 카드를 뽑으면 이 확률로 한 번 다시 뽑아요. 0% = 보정 없음.' }
  };
  var S = null;   // { el, post, toast, unit, cfg, base, canEdit, N, bet, bj:{}, busy }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('ko-KR'); }
  function sgn(n) { n = Math.round(n); return (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ko-KR'); }
  function pc(x, d) { return (x * 100).toFixed(d == null ? 2 : d) + '%'; }
  function erf(x) { var t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
  function Phi(z) { return .5 * (1 + erf(z / Math.SQRT2)); }

  var CSS = [
    '.cz{display:flex;flex-direction:column;gap:12px;--cz-g:#FFD36A;--cz-p:#B98CFF;--cz-bg:#120B1F}',
    '.cz-hero{position:relative;border-radius:16px;overflow:hidden;min-height:190px;display:flex;align-items:flex-end;padding:18px 20px;background:#1A0E2E url(casino-bg-s.webp) center 35%/cover;border:1px solid rgba(185,140,255,.35);box-shadow:0 10px 40px -12px rgba(120,60,220,.55)}',
    '.cz-hero:before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(18,8,34,.05) 0%,rgba(18,8,34,.55) 55%,rgba(12,6,22,.94) 100%)}',
    '.cz-hero:after{content:"";position:absolute;inset:-40%;background:conic-gradient(from 0deg,transparent 0 40%,rgba(255,211,106,.10) 50%,transparent 60% 100%);animation:czSpin 14s linear infinite;pointer-events:none}',
    '@keyframes czSpin{to{transform:rotate(360deg)}}',
    '.cz-hero>*{position:relative;z-index:1}',
    '.cz-hh{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;width:100%}',
    '.cz-hh h3{margin:0;font-size:26px;font-weight:900;letter-spacing:-.5px;background:linear-gradient(90deg,#FFE7A3,#FFD36A 40%,#E9B5FF);-webkit-background-clip:text;background-clip:text;color:transparent;text-shadow:0 2px 18px rgba(255,211,106,.25)}',
    '.cz-hh p{margin:4px 0 0;font-size:12px;color:#D9CCEF}',
    '.cz-hh .sp{flex:1}',
    '.cz-open{display:inline-flex;align-items:center;gap:10px;height:42px;padding:0 16px 0 10px;border-radius:21px;border:1px solid rgba(255,255,255,.2);background:rgba(10,4,20,.6);backdrop-filter:blur(6px);color:#E8E0F5;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;transition:transform .15s,border-color .2s,box-shadow .25s}',
    '.cz-open:hover{transform:translateY(-1px);border-color:rgba(255,211,106,.6)}',
    '.cz-open i{width:40px;height:22px;border-radius:11px;background:rgba(255,255,255,.15);position:relative;transition:background .25s}.cz-open i:after{content:"";position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .25s cubic-bezier(.3,1.5,.5,1)}',
    '.cz-open.on{border-color:rgba(91,227,139,.6);box-shadow:0 0 24px -4px rgba(91,227,139,.55)}.cz-open.on i{background:#3FCB78}.cz-open.on i:after{transform:translateX(18px)}',
    '.cz-pills{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}',
    '.cz-pill{padding:5px 11px;border-radius:14px;background:rgba(10,4,20,.62);border:1px solid rgba(255,255,255,.12);font-size:11.5px;font-weight:700;color:#D9CCEF;backdrop-filter:blur(6px)}.cz-pill b{color:#FFE08A;margin-left:4px}',
    '.cz-row{display:grid;grid-template-columns:1fr 1.4fr;gap:12px}@media(max-width:820px){.cz-row{grid-template-columns:1fr}}',
    '.cz-card{padding:14px 16px;border-radius:14px;background:linear-gradient(180deg,#140D22,#0E0A17);border:1px solid rgba(185,140,255,.16)}',
    '.cz-card h4{margin:0 0 3px;font-size:13.5px;display:flex;align-items:center;gap:6px}.cz-card>p{margin:0 0 10px;font-size:11px;color:#8E84A3;line-height:1.55}',
    '.cz-f{display:flex;flex-wrap:wrap;gap:10px}.cz-f label{display:flex;flex-direction:column;gap:5px;font-size:11px;color:#A99CC2;font-weight:700;flex:1;min-width:130px}',
    '.cz-in{height:36px;border-radius:9px;border:1px solid rgba(185,140,255,.22);background:#0B0713;color:#F2ECFA;padding:0 11px;font-family:inherit;font-size:13.5px;font-weight:700;transition:border-color .2s,box-shadow .2s;width:100%;box-sizing:border-box}',
    '.cz-in:focus{outline:none;border-color:#B98CFF;box-shadow:0 0 0 3px rgba(185,140,255,.18)}.cz-in:disabled{opacity:.5}',
    '.cz-u{position:relative}.cz-u .cz-in{padding-right:40px}.cz-u em{position:absolute;right:11px;top:50%;transform:translateY(-50%);font-style:normal;font-size:11px;color:#7E7394;pointer-events:none}',
    '.cz-games{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:12px}@media(max-width:560px){.cz-games{grid-template-columns:1fr}}',
    '.cz-g{position:relative;border-radius:16px;padding:14px 16px 16px;background:radial-gradient(120% 80% at 0% 0%,rgba(185,140,255,.10),transparent 60%),linear-gradient(180deg,#150E24,#0D0916);border:1px solid rgba(185,140,255,.18);transition:border-color .25s,transform .2s,box-shadow .25s,opacity .25s;animation:czIn .45s cubic-bezier(.2,.8,.2,1) both}',
    '.cz-g:hover{transform:translateY(-2px);box-shadow:0 14px 30px -18px rgba(150,90,255,.7)}',
    '.cz-g.off{opacity:.55}.cz-g.off .cz-gb{filter:grayscale(.7)}',
    '.cz-g.bad{border-color:rgba(255,95,95,.6);box-shadow:0 0 0 1px rgba(255,95,95,.25),0 10px 30px -14px rgba(255,80,80,.6)}',
    '@keyframes czIn{from{opacity:0;transform:translateY(10px)}}',
    '.cz-gh{display:flex;align-items:center;gap:10px}.cz-gi{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:21px;background:linear-gradient(135deg,rgba(255,211,106,.18),rgba(185,140,255,.18));border:1px solid rgba(255,211,106,.25)}',
    '.cz-gh b{font-size:15px}.cz-gh small{display:block;font-size:10.5px;color:#8E84A3;font-weight:500;margin-top:2px;line-height:1.4}.cz-gh .sp{flex:1}',
    '.cz-sw{width:44px;height:24px;border-radius:12px;border:0;background:rgba(255,255,255,.14);position:relative;cursor:pointer;flex-shrink:0;transition:background .25s}.cz-sw:after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .25s cubic-bezier(.3,1.5,.5,1)}',
    '.cz-sw.on{background:linear-gradient(90deg,#9B6BFF,#C68CFF)}.cz-sw.on:after{transform:translateX(20px)}.cz-sw:disabled{cursor:not-allowed;opacity:.5}',
    '.cz-gb{margin-top:12px;display:flex;flex-direction:column;gap:10px}',
    '.cz-knob{padding:10px 12px;border-radius:11px;background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.06)}',
    '.cz-kh{display:flex;align-items:center;gap:8px;font-size:11.5px;font-weight:700;color:#C9BEDD}.cz-kh .sp{flex:1}.cz-kh .cz-u{width:104px;flex-shrink:0}.cz-kh .cz-in{width:100%;height:30px;font-size:13px;text-align:right;padding-right:30px}',
    '.cz-kh .fair{font-size:10.5px;padding:2px 8px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:none;color:#A99CC2;cursor:pointer;font-family:inherit}.cz-kh .fair:hover{color:#fff;border-color:#B98CFF}',
    '.cz-rng{-webkit-appearance:none;appearance:none;width:100%;height:6px;border-radius:3px;margin:12px 0 4px;background:linear-gradient(90deg,var(--a) 0 var(--v),rgba(255,255,255,.1) var(--v) 100%);outline:none}',
    '.cz-rng::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;border-radius:50%;background:#fff;border:3px solid var(--a);box-shadow:0 2px 8px rgba(0,0,0,.5);cursor:pointer;transition:transform .15s}.cz-rng::-webkit-slider-thumb:hover{transform:scale(1.2)}',
    '.cz-rng::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#fff;border:3px solid var(--a);cursor:pointer}',
    '.cz-kt{font-size:10.5px;color:#7E7394;line-height:1.5}.cz-kt b{color:#FFB38A}',
    '.cz-opts{display:flex;gap:6px;flex-wrap:wrap}.cz-opts button{height:28px;padding:0 11px;border-radius:14px;border:1px solid rgba(255,255,255,.14);background:none;color:#A99CC2;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;transition:all .15s}.cz-opts button.on{background:rgba(185,140,255,.2);border-color:#B98CFF;color:#F2ECFA}.cz-opts button:disabled{cursor:not-allowed}',
    '.cz-ev{border-radius:12px;padding:11px 12px;background:#0A0612;border:1px solid rgba(255,255,255,.06)}',
    '.cz-evh{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.cz-evh .big{font-size:22px;font-weight:900;letter-spacing:-.5px;font-variant-numeric:tabular-nums;transition:color .3s}.cz-evh small{font-size:10.5px;color:#7E7394}',
    '.cz-up{color:#5BE38B}.cz-dn{color:#FF7A7A}',
    '.cz-gauge{position:relative;height:10px;border-radius:5px;margin:10px 0 4px;background:linear-gradient(90deg,rgba(255,90,90,.45) 0 33.3%,rgba(255,255,255,.07) 33.3% 100%)}',
    '.cz-gauge i{position:absolute;top:-3px;width:4px;height:16px;border-radius:2px;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.8);transform:translateX(-2px);transition:left .4s cubic-bezier(.2,.8,.2,1)}',
    '.cz-gauge b{position:absolute;top:0;height:10px;border-radius:5px;transition:left .4s,width .4s,background .3s}',
    '.cz-gl{position:relative;height:13px;font-size:9.5px;color:#625877}.cz-gl span{position:absolute;top:0;white-space:nowrap}',
    '.cz-evg{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:9px}.cz-evg div{padding:7px 8px;border-radius:8px;background:rgba(255,255,255,.03)}.cz-evg small{display:block;font-size:9.5px;color:#7E7394;font-weight:700}.cz-evg b{font-size:12.5px;font-variant-numeric:tabular-nums}',
    '.cz-warn{margin-top:8px;padding:7px 10px;border-radius:8px;background:rgba(255,90,90,.1);border:1px solid rgba(255,90,90,.35);color:#FF9C94;font-size:11.5px;font-weight:700;animation:czShake .4s}',
    '@keyframes czShake{25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}',
    '.cz-pay{display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.cz-pay span{padding:3px 7px;border-radius:6px;background:rgba(255,211,106,.07);border:1px solid rgba(255,211,106,.16);font-size:10.5px;color:#E9DDB8;font-variant-numeric:tabular-nums}.cz-pay span b{color:#FFD36A;margin-left:3px}',
    '.cz-bjs{font-size:10px;color:#7E7394;margin-top:4px}.cz-spin{display:inline-block;width:9px;height:9px;border:2px solid #B98CFF;border-right-color:transparent;border-radius:50%;animation:czSpin .7s linear infinite;vertical-align:-1px;margin-right:4px}',
    '.cz-sum{display:flex;flex-direction:column;gap:6px}.cz-sr{display:grid;grid-template-columns:22px 1fr auto auto;gap:8px;align-items:center;font-size:12px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.025)}.cz-sr b{font-variant-numeric:tabular-nums;text-align:right}.cz-sr small{color:#7E7394;font-size:10.5px;text-align:right;min-width:70px}',
    '.cz-sr.tot{background:linear-gradient(90deg,rgba(255,211,106,.12),rgba(185,140,255,.08));border:1px solid rgba(255,211,106,.25);font-weight:800}',
    '.cz-foot{position:sticky;bottom:10px;z-index:3;display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 14px;border-radius:14px;background:rgba(20,12,34,.92);backdrop-filter:blur(10px);border:1px solid rgba(185,140,255,.3);box-shadow:0 14px 40px -10px rgba(0,0,0,.8);transform:translateY(0);transition:transform .3s,opacity .3s}',
    '.cz-foot .sp{flex:1}.cz-foot span{font-size:12px;color:#C9BEDD;font-weight:700}.cz-foot span.bad{color:#FF9C94}',
    '.cz-btn{height:36px;padding:0 16px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);color:#E8E0F5;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;transition:transform .15s,filter .2s,box-shadow .2s}.cz-btn:hover:not(:disabled){transform:translateY(-1px);filter:brightness(1.15)}',
    '.cz-btn.pri{border:0;background:linear-gradient(135deg,#FFD36A,#F5A623);color:#2A1700;box-shadow:0 6px 18px -6px rgba(255,190,60,.7)}.cz-btn:disabled{opacity:.4;cursor:not-allowed}',
    '.cz-ro{padding:9px 12px;border-radius:10px;background:rgba(255,181,71,.08);border:1px solid rgba(255,181,71,.3);color:#FFC977;font-size:12px;font-weight:700}',
    '@media(max-width:560px){.cz-hero{min-height:210px;padding:14px}.cz-hero:before{background:linear-gradient(180deg,rgba(18,8,34,.2) 0%,rgba(14,6,26,.85) 45%,rgba(12,6,22,.97) 100%)}.cz-hh h3{font-size:22px}.cz-hh p{text-shadow:0 1px 4px #000}}',
    '@media (prefers-reduced-motion:reduce){.cz-hero:after,.cz-g{animation:none}}'
  ].join('\n');
  if (!document.getElementById('cz-css')) { var st = document.createElement('style'); st.id = 'cz-css'; st.textContent = CSS; document.head.appendChild(st); }

  function ev(k) {
    var g = S.cfg.games[k];
    if (k === 'bj') return S.bj[key(g)] || null;
    return casinoEv(k, g);
  }
  function key(g) { return [g.feePct, g.bjPay, g.h17 ? 1 : 0, g.dealerLuck].join('|'); }
  var bjT = 0;
  function bjQueue() {
    var g = S.cfg.games.bj, kk = key(g);
    if (S.bj[kk]) return;
    clearTimeout(bjT);
    bjT = setTimeout(function () { S.bj[kk] = casinoBjSim(g, 300000, 7); paint(); }, 180);
  }
  // 손익분기 (커뮤니티 이익이 0이 되는 확률 값)
  function breakEven(k) {
    var g = Object.assign({}, S.cfg.games[k]), kn = KNOB[k];
    if (k === 'shell') return 100 / 3 / (1 - g.feePct / 100);
    var lo = kn.min, hi = kn.max;
    g[kn.f] = hi; if (casinoEv(k, g).edge > 0) return null;
    for (var i = 0; i < 40; i++) { var m = (lo + hi) / 2; g[kn.f] = m; if (casinoEv(k, g).edge > 0) lo = m; else hi = m; }
    return lo;
  }
  function stats(e) {
    var N = S.N, bet = S.bet, mean = N * bet * e.edge, sd = bet * e.sd * Math.sqrt(N);
    return { mean: mean, lo: mean - 1.96 * sd, hi: mean + 1.96 * sd, pLoss: sd > 0 ? Phi(-mean / sd) : (mean < 0 ? 1 : 0), vol: N * bet };
  }
  function gauge(edge) {
    // -10% ~ +20%  (0 은 33.3% 지점)
    var x = Math.max(-10, Math.min(20, edge * 100)), pos = (x + 10) / 30 * 100, z = 100 / 3;
    var col = edge <= 0 ? '#FF5A5A' : edge < .02 ? '#FFB547' : '#5BE38B';
    var l = Math.min(pos, z), w = Math.abs(pos - z);
    return '<div class="cz-gauge"><b style="left:' + l + '%;width:' + w + '%;background:' + col + '"></b><i style="left:' + pos + '%"></i></div><div class="cz-gl"><span style="left:0">◀ 유저 유리</span><span style="left:33.3%;transform:translateX(-50%)">0%</span><span style="right:0">커뮤니티 유리 ▶</span></div>';
  }
  function payH(k) {
    var g = S.cfg.games[k], f = g.feePct / 100;
    if (k === 'rl') return '<div class="cz-pay">' + [[35, '숫자 1개'], [17, '2개'], [11, '3개'], [8, '4개'], [5, '6개'], [2, '더즌 · 컬럼'], [1, '빨강 · 홀 · 1~18 …']].map(function (x) { return '<span>' + x[1] + '<b>' + x[0] + '배 → ×' + (1 + x[0] * (1 - f)).toFixed(2) + '</b></span>'; }).join('') + '</div>';
    if (k === 'shell') return '<div class="cz-pay"><span>맞히면<b>×' + (3 * (1 - f)).toFixed(3) + '</b></span></div>';
    if (k === 'dice') {
      var sums = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 }, h = '<span>숫자 1개<b>×' + (6 * (1 - f)).toFixed(2) + '</b></span>';
      Object.keys(sums).forEach(function (s) { h += '<span>합 ' + s + (s === '7' ? '' : '·' + (14 - s)) + '<b>×' + (36 / sums[s] * (1 - f)).toFixed(2) + '</b></span>'; });
      return '<div class="cz-pay">' + h + '</div>';
    }
    if (k === 'hilo') {
      var h2 = '';
      [[7, 'hi'], [2, 'hi'], [12, 'lo'], [12, 'hi']].forEach(function (x) { h2 += '<span>' + ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][x[0]] + '에서 ' + (x[1] === 'hi' ? '높음' : '낮음') + '<b>×' + casinoMult('hilo', g, { card: x[0], side: x[1] }).toFixed(2) + '</b></span>'; });
      return '<div class="cz-pay">' + h2 + '<span style="background:none;border-color:transparent">같은 숫자 = 원금 반환</span></div>';
    }
    if (k === 'bj') return '<div class="cz-pay"><span>일반 승리<b>×' + (1 + (1 - f)).toFixed(3) + '</b></span><span>블랙잭<b>×' + (1 + (g.bjPay === '6:5' ? 1.2 : 1.5) * (1 - f)).toFixed(3) + '</b></span><span>무승부<b>원금</b></span></div>';
    return '';
  }
  function knobH(k) {
    if (!KNOB[k]) return '';   // 🎡 룰렛은 확률 조작 없이 실제 룰렛 그대로 (휠 종류 · 수수료로 조정)
    var g = S.cfg.games[k], kn = KNOB[k], v = g[kn.f], dis = S.canEdit ? '' : ' disabled';
    var vp = (v - kn.min) / (kn.max - kn.min) * 100, be = k === 'bj' ? null : breakEven(k);
    var e = ev(k), col = !e ? '#B98CFF' : e.edge <= 0 ? '#FF5A5A' : e.edge < .02 ? '#FFB547' : '#B98CFF';
    return '<div class="cz-knob"><div class="cz-kh">🎚️ ' + kn.lb + '<span class="sp"></span>' + (v !== kn.fair ? '<button class="fair" onclick="czSet(\'' + k + '\',\'' + kn.f + '\',' + kn.fair + ')"' + dis + '>기본값</button>' : '') +
      '<div class="cz-u"><input class="cz-in" type="number" step="' + kn.step + '" min="' + kn.min + '" max="' + kn.max + '" value="' + v + '" onchange="czSet(\'' + k + '\',\'' + kn.f + '\',this.value)"' + dis + '><em>' + kn.unit + '</em></div></div>' +
      '<input class="cz-rng" type="range" min="' + kn.min + '" max="' + kn.max + '" step="' + kn.step + '" value="' + v + '" style="--v:' + vp + '%;--a:' + col + '" oninput="czSet(\'' + k + '\',\'' + kn.f + '\',this.value,1)"' + dis + '>' +
      '<div class="cz-kt">' + kn.tip + (be != null ? ' · 손익분기 <b>' + be.toFixed(2) + kn.unit + '</b> (이보다 높으면 커뮤니티 손해)' : '') + '</div></div>';
  }
  function evH(k) {
    var e = ev(k), g = S.cfg.games[k];
    if (!e) return '<div class="cz-ev"><div class="cz-bjs"><span class="cz-spin"></span>블랙잭 30만 판을 시뮬레이션하는 중…</div></div>';
    var s = stats(e), u = esc(S.unit), up = e.edge > 0;
    return '<div class="cz-ev"><div class="cz-evh"><small>커뮤니티 기대 이익률</small><span class="big ' + (up ? 'cz-up' : 'cz-dn') + '">' + (e.edge > 0 ? '+' : '') + pc(e.edge) + '</span><small>유저 환급률(RTP) ' + pc(e.rtp) + '</small></div>' +
      gauge(e.edge) +
      '<div class="cz-evg"><div><small>' + fmt(S.N) + '판 예상 손익</small><b class="' + (s.mean >= 0 ? 'cz-up' : 'cz-dn') + '">' + sgn(s.mean) + ' ' + u + '</b></div>' +
      '<div><small>95% 범위</small><b>' + sgn(s.lo) + ' ~ ' + sgn(s.hi) + '</b></div>' +
      '<div><small>커뮤니티 손해 확률</small><b class="' + (s.pLoss > .3 ? 'cz-dn' : s.pLoss > .05 ? '' : 'cz-up') + '">' + pc(s.pLoss, 1) + '</b></div></div>' +
      (k === 'bj' ? '<div class="cz-bjs">시뮬레이션 30만 판 · 유저는 기본 전략으로 친다고 가정 · 오차 ±' + pc(e.se * 1.96, 2) + '</div>' : '') +
      (g.on && !up ? '<div class="cz-warn">❌ 이 설정이면 오래 할수록 커뮤니티가 손해를 봐요 · 저장할 수 없어요</div>' : (k === 'bj' && g.on && e.edge < .01 ? '<div class="cz-warn">⚠️ 블랙잭은 시뮬레이션 오차가 있어서 기대 이익률 1% 이상만 저장돼요</div>' : '')) +
      '</div>';
  }
  function gameH(G, i) {
    var k = G.k, g = S.cfg.games[k], dis = S.canEdit ? '' : ' disabled', e = ev(k);
    var bad = g.on && e && (k === 'bj' ? e.edge < .01 : e.edge <= 0);
    var h = '<div class="cz-g' + (g.on ? '' : ' off') + (bad ? ' bad' : '') + '" id="cz-g-' + k + '" style="animation-delay:' + (i * 60) + 'ms"><div class="cz-gh"><div class="cz-gi">' + G.ic + '</div><div><b>' + G.nm + '</b><small>' + G.d + '</small></div><span class="sp"></span><button class="cz-sw' + (g.on ? ' on' : '') + '" onclick="czSet(\'' + k + '\',\'on\',' + (!g.on) + ')" aria-pressed="' + g.on + '" title="' + (g.on ? '켜짐' : '꺼짐') + '"' + dis + '></button></div><div class="cz-gb">' +
      '<div class="cz-f"><label>수수료<div class="cz-u"><input class="cz-in" type="number" step="0.1" min="0" max="50" value="' + g.feePct + '" onchange="czSet(\'' + k + '\',\'feePct\',this.value)"' + dis + '><em>%</em></div></label>' +
      '<label>1판 최대 베팅<div class="cz-u"><input class="cz-in" type="number" min="1" step="1" value="' + g.maxBet + '" onchange="czSet(\'' + k + '\',\'maxBet\',this.value)"' + dis + '><em>' + esc(S.unit) + '</em></div></label></div>' +
      '<div class="cz-f"><label>' + (k === 'rl' ? '1판 최소 베팅 (칩 합계)' : '1판 최소 베팅') + '<div class="cz-u"><input class="cz-in" type="number" min="1" step="1" value="' + g.minBet + '" onchange="czSet(\'' + k + '\',\'minBet\',this.value)"' + dis + '><em>' + esc(S.unit) + '</em></div></label>' +
      '<label>' + (k === 'rl' ? '베팅 단위 (칩 하나)' : '베팅 단위') + '<div class="cz-u"><input class="cz-in" type="number" min="1" step="1" value="' + g.step + '" onchange="czSet(\'' + k + '\',\'step\',this.value)"' + dis + '><em>' + esc(S.unit) + '</em></div></label>' +
      '<label>하루 판수 제한<div class="cz-u"><input class="cz-in" type="number" min="0" step="1" value="' + g.day + '" onchange="czSet(\'' + k + '\',\'day\',this.value)"' + dis + '><em>판</em></div></label></div>' +
      '<div class="cz-kt" style="margin-top:-2px">베팅은 <b>' + fmt(g.minBet) + '</b> 이상 · <b>' + fmt(g.step) + '</b> ' + esc(S.unit) + ' 단위' + (g.step > 1 ? ' (' + [0, 1, 2].map(function (i) { var v = Math.ceil(g.minBet / g.step) * g.step + i * g.step; return fmt(v); }).join(', ') + ' …)' : '') + ' · ' + (g.day > 0 ? '하루 <b>' + fmt(g.day) + '판</b> (한국 시간 0시에 다시 채워져요 · 👛 지갑 업그레이드 설정의 "' + ({ bj: '블랙잭', rl: '룰렛', shell: '야바위', hilo: '하이로우', dice: '주사위' })[k] + ' 추가 판수"만큼 더 할 수 있어요)' : '하루 판수 제한 없음 (0)') + '</div>';
    if (k === 'bj') h += '<div class="cz-f"><label>블랙잭 배당<div class="cz-opts"><button class="' + (g.bjPay === '3:2' ? 'on' : '') + '" onclick="czSet(\'bj\',\'bjPay\',\'3:2\')"' + dis + '>3:2 (기본)</button><button class="' + (g.bjPay === '6:5' ? 'on' : '') + '" onclick="czSet(\'bj\',\'bjPay\',\'6:5\')"' + dis + '>6:5 (짠 배당)</button></div></label>' +
      '<label>딜러 소프트 17<div class="cz-opts"><button class="' + (!g.h17 ? 'on' : '') + '" onclick="czSet(\'bj\',\'h17\',false)"' + dis + '>스탠드</button><button class="' + (g.h17 ? 'on' : '') + '" onclick="czSet(\'bj\',\'h17\',true)"' + dis + '>히트 (딜러 유리)</button></div></label></div>';
    if (k === 'rl') h += '<div class="cz-f"><label>휠 종류<div class="cz-opts"><button class="' + (g.wheel !== 'us' ? 'on' : '') + '" onclick="czSet(\'rl\',\'wheel\',\'eu\')"' + dis + '>유럽식 · 0 하나 (37칸)</button><button class="' + (g.wheel === 'us' ? 'on' : '') + '" onclick="czSet(\'rl\',\'wheel\',\'us\')"' + dis + '>미국식 · 0 · 00 (38칸)</button></div></label></div>' +
      '<div class="cz-kt" style="margin-top:-2px">0' + (g.wheel === 'us' ? ' · 00' : '') + ' 칸이 커뮤니티 몫이라 수수료 0% 여도 커뮤니티가 이득이에요 (유럽식 2.70% · 미국식 5.26%) · 수수료는 딴 돈(배당)에서만 떼요</div>';
    h += knobH(k) + payH(k) + evH(k) + '</div></div>';
    return h;
  }
  function sumH() {
    var tot = 0, n = 0, rows = '';
    GAMES.forEach(function (G) {
      var g = S.cfg.games[G.k], e = ev(G.k); if (!e) { rows += '<div class="cz-sr"><span>' + G.ic + '</span><span>' + G.nm + '</span><small>계산 중…</small><b>-</b></div>'; return; }
      var s = stats(e); if (g.on) { tot += s.mean; n++; }
      rows += '<div class="cz-sr" style="' + (g.on ? '' : 'opacity:.45') + '"><span>' + G.ic + '</span><span>' + G.nm + (g.on ? '' : ' <small style="display:inline">(꺼짐)</small>') + '</span><small>' + (e.edge > 0 ? '+' : '') + pc(e.edge) + '</small><b class="' + (s.mean >= 0 ? 'cz-up' : 'cz-dn') + '">' + sgn(s.mean) + '</b></div>';
    });
    rows += '<div class="cz-sr tot"><span>🏦</span><span>켜진 게임 ' + n + '개 · 각 ' + fmt(S.N) + '판</span><small></small><b class="' + (tot >= 0 ? 'cz-up' : 'cz-dn') + '">' + sgn(tot) + ' ' + esc(S.unit) + '</b></div>';
    return rows;
  }
  function dirty() { return JSON.stringify(S.cfg) !== JSON.stringify(S.base); }
  function anyBad() { return GAMES.some(function (G) { var g = S.cfg.games[G.k], e = ev(G.k); return g.on && e && (G.k === 'bj' ? e.edge < .01 : e.edge <= 0); }); }
  function footH() {
    if (!S.canEdit) return '';
    var d = dirty(), b = anyBad();
    return '<div class="cz-foot"><span class="' + (b ? 'bad' : '') + '">' + (b ? '❌ 커뮤니티가 손해 보는 게임이 있어요 · 확인해 주세요' : d ? '✏️ 저장하지 않은 변경이 있어요' : '✅ 저장된 설정이에요') + '</span><span class="sp"></span><button class="cz-btn" onclick="czReset()"' + (d ? '' : ' disabled') + '>되돌리기</button><button class="cz-btn pri" onclick="czSave()"' + (d && !b && !S.busy ? '' : ' disabled') + '>' + (S.busy ? '저장 중…' : '💾 저장') + '</button></div>';
  }
  function avgEdge() {
    var a = 0, n = 0; GAMES.forEach(function (G) { var e = ev(G.k); if (S.cfg.games[G.k].on && e) { a += e.edge; n++; } }); return n ? a / n : 0;
  }
  function render() {
    var c = S.cfg, dis = S.canEdit ? '' : ' disabled', u = esc(S.unit), on = GAMES.filter(function (G) { return c.games[G.k].on; }).length;
    S.el.innerHTML = '<div class="cz">' +
      '<div class="cz-hero"><div style="width:100%"><div class="cz-hh"><div><h3>🎰 룽잉 카지노</h3><p>포인트로 소액 게임을 즐기는 공간 · 오래 할수록 커뮤니티가 조금씩 이득을 보도록 설계돼요</p></div><span class="sp"></span>' +
      '<button class="cz-open' + (c.on ? ' on' : '') + '" onclick="czSetTop(\'on\',' + (!c.on) + ')"' + dis + '><i></i>' + (c.on ? '영업 중' : '문 닫음') + '</button></div>' +
      '<div class="cz-pills" id="cz-pills"></div></div></div>' +
      (S.canEdit ? '' : '<div class="cz-ro">🔒 마스터 관리자나 포인트 경제 권한을 받은 관리자만 바꿀 수 있어요 · 지금은 보기만 가능해요</div>') +
      '<div class="cz-row"><div class="cz-card"><h4>🚪 입장 조건</h4><p>지갑 잔액이 이 금액 이상인 사람만 카지노에 들어올 수 있어요. 0 이면 누구나 들어와요.</p><div class="cz-f"><label>최소 보유 잔액<div class="cz-u"><input class="cz-in" type="number" min="0" step="1" value="' + c.minBal + '" onchange="czSetTop(\'minBal\',this.value)"' + dis + '><em>' + u + '</em></div></label></div>' +
      '<h4 style="margin-top:16px">🧮 예상 손익 계산 기준</h4><p>아래 모든 게임의 예상 손익은 이 기준으로 계산해요 (저장되지 않는 미리보기 값)</p><div class="cz-f"><label>게임마다 판 수<div class="cz-u"><input class="cz-in" type="number" min="1" step="100" value="' + S.N + '" onchange="czCalc(\'N\',this.value)"><em>판</em></div></label><label>평균 베팅액<div class="cz-u"><input class="cz-in" type="number" min="1" step="1" value="' + S.bet + '" onchange="czCalc(\'bet\',this.value)"><em>' + u + '</em></div></label></div></div>' +
      '<div class="cz-card"><h4>🏦 커뮤니티 예상 손익 요약</h4><p>각 게임을 ' + fmt(S.N) + '판씩, 한 판에 평균 ' + fmt(S.bet) + ' ' + u + '씩 걸었을 때의 기대값이에요. 판 수가 많을수록 실제 결과가 기대값에 가까워져요.</p><div class="cz-sum" id="cz-sum"></div></div></div>' +
      '<div class="cz-games" id="cz-games">' + GAMES.map(gameH).join('') + '</div>' +
      '<div id="cz-foot">' + footH() + '</div></div>';
    paint(true);
  }
  // 숫자만 바뀔 때는 카드 전체를 다시 그리지 않고 필요한 부분만 바꿔요 (슬라이더 드래그가 끊기지 않게)
  function paint(first) {
    if (!S || !S.el.isConnected) return;
    var on = GAMES.filter(function (G) { return S.cfg.games[G.k].on; }).length, ae = avgEdge();
    var p = document.getElementById('cz-pills');
    if (p) p.innerHTML = '<span class="cz-pill">켜진 게임<b>' + on + ' / 5</b></span><span class="cz-pill">평균 커뮤니티 이익률<b>' + (ae > 0 ? '+' : '') + pc(ae) + '</b></span><span class="cz-pill">입장 최소 잔액<b>' + fmt(S.cfg.minBal) + ' ' + esc(S.unit) + '</b></span>';
    var sm = document.getElementById('cz-sum'); if (sm) sm.innerHTML = sumH();
    var ft = document.getElementById('cz-foot'); if (ft) ft.innerHTML = footH();
    if (!first) GAMES.forEach(function (G) {
      var el = document.getElementById('cz-g-' + G.k); if (!el) return;
      var g = S.cfg.games[G.k], e = ev(G.k), bad = g.on && e && (G.k === 'bj' ? e.edge < .01 : e.edge <= 0);
      el.classList.toggle('bad', !!bad); el.classList.toggle('off', !g.on);
      var evEl = el.querySelector('.cz-ev'); if (evEl) evEl.outerHTML = evH(G.k);
      var pay = el.querySelector('.cz-pay'); if (pay) pay.outerHTML = payH(G.k);
      var kt = KNOB[G.k] ? el.querySelector('.cz-knob .cz-kt') : null; if (kt) { var tmp = document.createElement('div'); tmp.innerHTML = knobH(G.k); kt.innerHTML = tmp.querySelector('.cz-kt').innerHTML; var r = el.querySelector('.cz-rng'), e2 = ev(G.k); if (r) r.style.setProperty('--a', !e2 ? '#B98CFF' : e2.edge <= 0 ? '#FF5A5A' : e2.edge < .02 ? '#FFB547' : '#B98CFF'); }
    });
  }
  window.czSet = function (k, f, v, live) {
    if (!S.canEdit) return;
    var g = S.cfg.games[k];
    if (f === 'on' || f === 'h17') v = v === true || v === 'true';
    else if (f !== 'bjPay' && f !== 'wheel') v = Number(v);
    g[f] = v;
    var n = casinoNorm(S.cfg); S.cfg.games[k] = n.games[k];
    if (k === 'bj') bjQueue();
    if (live) {
      // 드래그 중: 숫자칸 · 슬라이더 색만 맞추고 나머지는 paint
      var el = document.getElementById('cz-g-' + k), kn = KNOB[k];
      if (el) { var ni = el.querySelector('.cz-kh .cz-in'); if (ni) ni.value = S.cfg.games[k][kn.f]; var r = el.querySelector('.cz-rng'); if (r) r.style.setProperty('--v', ((S.cfg.games[k][kn.f] - kn.min) / (kn.max - kn.min) * 100) + '%'); }
      paint();
    } else render();
  };
  window.czSetTop = function (f, v) {
    if (!S.canEdit) return;
    S.cfg[f] = f === 'on' ? (v === true || v === 'true') : v;
    S.cfg = casinoNorm(S.cfg); render();
  };
  window.czCalc = function (f, v) { S[f] = Math.max(1, Math.min(1e9, Math.round(Number(v) || 1))); render(); };
  window.czReset = function () { S.cfg = JSON.parse(JSON.stringify(S.base)); bjQueue(); render(); };
  window.czSave = async function () {
    if (!S.canEdit || S.busy || anyBad()) return;
    S.busy = true; paint();
    try {
      var j = await S.post({ op: 'casino-save', casino: S.cfg });
      S.cfg = casinoNorm(j.casino); S.base = JSON.parse(JSON.stringify(S.cfg));
      S.toast('🎰 카지노 설정을 저장했어요');
    } catch (e) { S.toast(e.message || '저장하지 못했어요'); }
    S.busy = false; render();
  };
  window.ptCasinoAdmin = async function (el, o) {
    S = { el: el, post: o.post, toast: o.toast, unit: o.unit || '', cfg: null, base: null, canEdit: false, N: 10000, bet: 100, bj: (S && S.bj) || {}, busy: false };
    el.innerHTML = '<div class="cz"><div class="cz-hero"><div class="cz-hh"><div><h3>🎰 룽잉 카지노</h3><p>설정을 불러오는 중…</p></div></div></div></div>';
    try {
      var j = await o.post({ op: 'casino-cfg' });
      S.cfg = casinoNorm(j.casino); S.base = JSON.parse(JSON.stringify(S.cfg)); S.canEdit = !!j.canEdit;
      S.bet = Math.max(1, Math.min(100, S.cfg.games.rl.maxBet));
      bjQueue(); render();
    } catch (e) { el.innerHTML = '<div class="cz-ro">' + esc(e.message || '카지노 설정을 불러오지 못했어요') + '</div>'; }
  };
})();
