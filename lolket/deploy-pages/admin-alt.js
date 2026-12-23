/* 🧬 부계 조사 (admin) — 본계와 의심 계정의 게임 시간이 겹치는지 + 손버릇(점멸 키 · 액티브 아이템 칸 등)을 비교해요
 *   데이터: /acct-check (lookup all:true → 모든 게임 모드 매치 ID, matches → 판 요약 · 타임라인 없이)
 *   판정의 핵심: 한 사람은 두 게임을 동시에 할 수 없어요.
 *     · 같은 판에 둘 다 있었다 → 다른 사람
 *     · 둘이 자주 게임하는 시간대가 같은데도 게임 시간이 거의 안 겹친다 → 같은 사람일 정황
 *     · 우연히 겹칠 만큼(아래 '날짜 밀기' 기준) 겹친다 → 관련 없는 계정
 *   '우연히 겹칠 만큼'은 의심 계정의 게임을 하루 단위로 앞뒤로 밀어 본 뒤 겹치는 비율의 평균으로 잡아요.
 *   (시간대 습관은 그대로 두고 날짜만 섞는 방식이라, 둘 다 저녁에만 하는 경우도 공정하게 비교돼요)
 */
(function () {
  const ALT = { run: 0, data: {} };
  window.ALT = ALT;
  const $ = id => document.getElementById(id);
  const E = s => acEsc(s);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const MIN = 60000;

  function prog(t, done, total, wait) {
    const el = $('alt-prog'); if (!el) return;
    el.style.display = 'block';
    el.innerHTML = '<div class="ac-prog-t"><span>' + E(t) + '</span><b>' + (total ? done + ' / ' + total : '') + '</b></div><div class="ac-bar"><i style="width:' + (total ? Math.round(done / total * 100) : 5) + '%"></i></div>' + (wait ? '<div class="ac-prog-w">라이엇 API 호출 한도에 걸려서 ' + wait + '초 기다리는 중이에요… (자동으로 이어서 받아요)</div>' : '');
  }
  async function waitRetry(run, s, label, done, total) { for (; s > 0; s--) { if (run !== ALT.run) return false; prog(label, done, total, s); await sleep(1000); } return true; }

  // 한 계정 전적 전부 받기
  // win: { start, end } (ms) 을 주면 그 기간 경기만 받아요
  ALT.memo = ALT.memo || {};   // puuid → { matchId: 요약 } (이번 화면에서 받은 경기는 다시 요청하지 않아요)
  async function fetchAccount(run, riotId, count, label, win) {
    let acc;
    const wq = win ? { start: Math.floor(win.start / 1000), end: Math.ceil(win.end / 1000) } : {};
    for (;;) {
      try { acc = await acCall(Object.assign({ action: 'lookup', count, all: true }, wq, isPuuid(riotId) ? { puuid: riotId } : { riotId })); break; }
      catch (e) { if (!e.retry) throw new Error(riotId + ' · ' + e.message); if (!(await waitRetry(run, e.retry, label + ' 계정 찾는 중…', 0, 0))) return null; }
    }
    if (run !== ALT.run) return null;
    const ids = acc.ids.slice(), got = [];
    const mm = ALT.memo[acc.account.puuid] = ALT.memo[acc.account.puuid] || {};
    let queue = ids.filter(id => { if (mm[id]) { got.push(mm[id]); return false; } return true; });
    while (queue.length) {
      if (run !== ALT.run) return null;
      const batch = queue.splice(0, 8);
      prog(label + ' 전적 받는 중…', got.length, ids.length);
      let j;
      try { j = await acCall({ action: 'matches', puuid: acc.account.puuid, ids: batch, timeline: false }); }
      catch (e) { if (e.retry) { queue = batch.concat(queue); if (!(await waitRetry(run, e.retry, label + ' 전적 받는 중…', got.length, ids.length))) return null; continue; } throw e; }
      (j.items || []).forEach(g => { got.push(g); mm[g.id] = g; });
      if (j.pending && j.pending.length) { queue = j.pending.concat(queue); if (!(await waitRetry(run, j.retryAfter || 10, label + ' 전적 받는 중…', got.length, ids.length))) return null; }
    }
    return { riotId, acc, games: prep(got), win: win || null, capped: ids.length >= count };
  }

  // 닉네임#태그 대신 PUUID 를 넣으면 그걸로 바로 찾아요 (삭제된 계정 · 이름을 모르는 계정)
  const isPuuid = x => x.indexOf('#') < 0 && /^[A-Za-z0-9_-]{40,100}$/.test(x);
  const shortPu = p => String(p).slice(0, 8) + '…';
  function prep(raw) {
    const dd = AC.dd;
    return raw.filter(g => g && g.t).map(g => {
      const dur = (g.dur || 0) * 1000;
      const end = g.end || (g.t + dur);
      const st = g.end ? g.end - dur : g.t;
      const x = Object.assign({}, g, { _s: st, _e: end });
      x._flash = g.s1 === 4 ? 'D' : g.s2 === 4 ? 'F' : null;
      const it = (g.items || []).slice(0, 6);
      x._acts = []; it.forEach((id, i) => { if (id && dd.items[id] && dd.items[id].active) x._acts.push(i + 1); });
      const cw = it.indexOf(2055); x._cw = cw >= 0 ? cw + 1 : null;
      const bi = it.findIndex(id => id && dd.items[id] && dd.items[id].boots); x._boot = bi >= 0 ? bi + 1 : null;
      x._ok = !g.remake && g.dur >= 300;     // 손버릇 비교용 (다시하기 · 5분 안 된 판 빼고)
      return x;
    }).sort((a, b) => a._s - b._s);
  }

  // ── 시간 비교 ──
  const OVL = 60 * 1000;          // 1분 넘게 겹쳐야 '동시에 게임'으로 봐요 (기록 시각 오차 감안)
  const SWITCH = 15 * MIN;        // 한쪽 게임이 끝나고 15분 안에 다른 계정 게임 시작 = 계정 바꿔 가며 하기
  function overlapStats(M, S, shift) {
    // M: 본계 판들(정렬), S: 의심 계정 판들. shift(ms) 만큼 S 를 옮겨서 계산
    const lo = M[0]._s, hi = M[M.length - 1]._e;
    let elig = 0, ov = 0, sw = 0, j0 = 0;
    for (const g of S) {
      const s = g._s + shift, e = g._e + shift;
      if (e < lo || s > hi) continue;
      elig++;
      while (j0 < M.length && M[j0]._e < s - SWITCH) j0++;
      let hit = false, near = false;
      for (let j = j0; j < M.length && M[j]._s < e + SWITCH; j++) {
        const m = M[j];
        const o = Math.min(e, m._e) - Math.max(s, m._s);
        if (o > OVL) { hit = true; break; }
        if ((s >= m._e && s - m._e <= SWITCH) || (m._s >= e && m._s - e <= SWITCH)) near = true;
      }
      if (hit) ov++; else if (near) sw++;
    }
    return { elig, ov, sw };
  }
  function timeAnalysis(M, S) {
    const real = overlapStats(M, S, 0);
    const sameIds = {}; M.forEach(g => { sameIds[g.id] = 1; });
    const same = S.filter(g => sameIds[g.id]);
    const sims = [];
    for (let k = -21; k <= 21; k++) { if (!k) continue; const r = overlapStats(M, S, k * 86400000); if (r.elig >= 5) sims.push(r); }
    const rate = r => r.elig ? r.ov / r.elig : 0, srate = r => r.elig ? r.sw / r.elig : 0;
    const expRate = sims.length ? sims.reduce((a, r) => a + rate(r), 0) / sims.length : null;
    const expSw = sims.length ? sims.reduce((a, r) => a + srate(r), 0) / sims.length : null;
    // 밀어 본 경우 중 실제보다 겹침이 같거나 적은 비율 (낮을수록 '우연'으로 보기 어려워요)
    const pLow = sims.length ? sims.filter(r => rate(r) <= rate(real)).length / sims.length : null;
    // 실제로 동시에 게임한 판 목록 (같은 판은 빼고) — 근거로 보여 줘요
    const ovl = [];
    let j0 = 0;
    for (const g of S) {
      if (sameIds[g.id]) continue;
      while (j0 < M.length && M[j0]._e < g._s) j0++;
      for (let j = j0; j < M.length && M[j]._s < g._e; j++) {
        const m = M[j], o = Math.min(g._e, m._e) - Math.max(g._s, m._s);
        if (o > OVL) ovl.push({ s: g, m, min: Math.round(o / MIN) });
      }
    }
    return { real, same, ovl, expRate, expSw, pLow, sims: sims.length, obsRate: rate(real), obsSw: srate(real), expCount: expRate != null ? expRate * real.elig : null };
  }

  // ── 손버릇 비교 ──
  function hist(arr, n) { const h = new Array(n).fill(0); arr.forEach(v => { if (v >= 1 && v <= n) h[v - 1]++; }); return h; }
  function sim(a, b) { const sa = a.reduce((x, y) => x + y, 0), sb = b.reduce((x, y) => x + y, 0); if (!sa || !sb) return null; let tv = 0; a.forEach((v, i) => { tv += Math.abs(v / sa - b[i] / sb); }); return 1 - tv / 2; }
  function cos(a, b) { const ks = new Set(Object.keys(a).concat(Object.keys(b))); let d = 0, na = 0, nb = 0; ks.forEach(k => { const x = a[k] || 0, y = b[k] || 0; d += x * y; na += x * x; nb += y * y; }); return na && nb ? d / Math.sqrt(na * nb) : null; }
  function cnt(arr) { const o = {}; arr.forEach(k => { if (k != null && k !== '') o[k] = (o[k] || 0) + 1; }); return o; }
  function habits(gs) {
    const ok = gs.filter(g => g._ok);
    const fl = ok.filter(g => g._flash);
    const acts = []; ok.forEach(g => g._acts.forEach(x => acts.push(x)));
    return {
      n: ok.length,
      flashN: fl.length, flashD: fl.length ? fl.filter(g => g._flash === 'D').length / fl.length : null,
      acts: hist(acts, 6), actN: acts.length,
      cw: hist(ok.map(g => g._cw).filter(Boolean), 6), cwN: ok.filter(g => g._cw).length,
      boot: hist(ok.map(g => g._boot).filter(Boolean), 6), bootN: ok.filter(g => g._boot).length,
      champ: cnt(ok.map(g => g.champ)),
      pos: cnt(ok.filter(g => g.pos).map(g => g.pos)),
      hour: hist(gs.map(g => acHour(g._s) + 1), 24),
      mates: (() => { const o = {}; gs.forEach(g => (g.mates || []).forEach(m => { if (!m.p) return; const r = o[m.p] = o[m.p] || { n: 0, name: m.n }; r.n++; })); return o; })(),
    };
  }
  const pct = v => v == null ? '—' : Math.round(v * 100) + '%';
  const topSlot = h => { const mx = Math.max.apply(null, h); return mx ? (h.indexOf(mx) + 1) + '번 칸' : '—'; };

  function compare(main, sus) {
    const M = main.games, S = sus.games;
    const T = timeAnalysis(M, S);
    const hm = main.h || (main.h = habits(M)), hs = habits(S);
    const ev = []; let score = 0, timeOk = false;
    const add = (pts, sev, title, desc) => { score += pts; ev.push({ pts, sev, title, desc }); };
    let verdict;
    // 1) 같은 판
    const mpu = main.acc.account.puuid, spu = sus.acc.account.puuid;
    const together = S.filter(g => (g.mates || []).some(m => m.p === mpu)).length;
    if (T.same.length) {
      verdict = { k: 'diff', t: '다른 사람', d: '두 계정이 같은 판에 ' + T.same.length + '번 함께 있었어요. 한 사람이 동시에 두 계정으로 할 수는 없어요.' };
      add(-10, 'minus', '같은 판에 함께 있음 · ' + T.same.length + '판', (together ? '같은 팀 ' + together + '판 · ' : '') + '예: ' + T.same.slice(0, 3).map(g => acFmtT(g._s)).join(', '));
    }
    // 2) 동시에 게임 — 한 사람은 두 게임을 동시에 못 하니, 확실히 겹친 판이 있으면 부계 정황은 거의 끝이에요
    //    · 5분 넘게 겹친 판 2판 이상 → '다른 사람 (동시에 게임)'
    //    · 5분 넘게 겹친 판 1판 → 크게 깎고 '판단 어려움' 위로는 안 올려요 (튕김 · 탈주 판일 수 있어서 그 판을 직접 확인)
    //    · 1~5분만 겹친 판 → 기록 오차(앞 게임 끝나자마자 다음 게임 로딩 등)일 수 있어서 조금만 깎아요
    const STRONG = 5;
    const ovStrong = T.ovl.filter(o => o.min >= STRONG), ovShort = T.ovl.filter(o => o.min < STRONG);
    const ovDesc = list => list.slice(0, 6).map(o => '<span class="alt-ov">' + acFmtT(o.s._s) + ' · 의심 ' + E(acChampName(o.s.champ)) + ' ↔ 본계 ' + E(acChampName(o.m.champ)) + ' · <b>' + o.min + '분</b> 겹침</span>').join('') + (list.length > 6 ? '<span class="alt-ov">외 ' + (list.length - 6) + '판</span>' : '');
    let capV2 = false;
    if (!verdict && ovStrong.length >= 2) {
      verdict = { k: 'diff', t: '다른 사람 (동시에 게임)', d: '두 계정이 동시에 게임한 판이 ' + ovStrong.length + '판 있어요. 한 사람이 두 게임을 동시에 할 수는 없어요.' };
      add(-10, 'minus', '동시에 게임함 · ' + ovStrong.length + '판 (5분 넘게 겹침)', ovDesc(ovStrong));
    } else if (ovStrong.length === 1) {
      capV2 = true;
      add(-4, 'minus', '동시에 게임한 판이 1판 있어요', ovDesc(ovStrong) + '그 판에서 한쪽이 일찍 튕겼거나 나간 게 아니라면 다른 사람이에요. 그 판을 직접 확인해 주세요.');
    }
    if (ovShort.length) add(-Math.min(2, ovShort.length), 'minus', '잠깐 겹친 판 · ' + ovShort.length + '판 (5분 미만)', ovDesc(ovShort) + '앞 게임이 끝나자마자 다음 게임을 잡은 기록 오차일 수도 있어요.');
    // 3) 게임 시간이 안 겹치는 정도 (우연과 비교)
    const R = T.real;
    if (R.elig < 8 || T.expRate == null) {
      add(0, 'info', '게임 시간 비교가 어려워요', '두 계정이 같은 기간에 한 판이 ' + R.elig + '판뿐이에요. 분석 판수를 늘리거나, 최근에 둘 다 게임한 계정인지 확인해 주세요.');
    } else {
      timeOk = true;
      const exp = T.expCount, obs = R.ov;
      const desc = '같은 기간 의심 계정 ' + R.elig + '판 중 본계 게임과 시간이 겹친 판 <b>' + obs + '판</b> (' + pct(T.obsRate) + ') · 서로 상관없는 두 사람이라면 보통 <b>' + exp.toFixed(1) + '판</b> (' + pct(T.expRate) + ') 정도 겹쳐요.';
      if (ovStrong.length) ev.push({ pts: 0, sev: 'info', title: '우연과 비교', desc });
      else if (exp < 2) add(0, 'info', '게임 시간이 원래 잘 안 겹치는 조합이에요', desc + ' 기준 자체가 작아서 겹침이 없는 것만으로는 판단하기 어려워요.');
      else if (obs === 0 && exp >= 3) add(3, 'plus', '게임 시간이 한 번도 안 겹쳐요', desc);
      else if (obs / exp <= 0.25) add(2, 'plus', '게임 시간이 거의 안 겹쳐요', desc);
      else if (obs / exp <= 0.5) add(1, 'plus', '게임 시간이 우연보다 덜 겹쳐요', desc);
      else add(0, 'info', '우연과 비교', desc);
      // 번갈아 하기
      if (R.sw >= 3 && T.expSw != null && T.obsSw >= Math.max(0.04, T.expSw * 2)) add(1, 'plus', '계정을 바꿔 가며 이어서 한 정황 · ' + R.sw + '번', '한 계정 게임이 끝나고 15분 안에 다른 계정 게임이 시작된 경우예요. 우연이라면 ' + (T.expSw * R.elig).toFixed(1) + '번 정도예요.');
    }
    // 3) 점멸 키
    if (hm.flashN >= 5 && hs.flashN >= 5) {
      const dm = hm.flashD, ds = hs.flashD, side = v => v >= 0.8 ? 'D' : v <= 0.2 ? 'F' : null;
      const a = side(dm), b = side(ds);
      const d = '본계 D ' + pct(dm) + ' (' + hm.flashN + '판) · 의심 계정 D ' + pct(ds) + ' (' + hs.flashN + '판)';
      if (a && b && a === b) add(1, 'plus', '점멸 키가 같아요 (' + a + ')', d);
      else if (a && b) add(-2, 'minus', '점멸 키가 달라요 (본계 ' + a + ' · 의심 ' + b + ')', d + ' · 점멸 키는 잘 안 바뀌는 습관이에요.');
      else add(0, 'info', '점멸 키를 섞어 써요', d);
    } else add(0, 'info', '점멸 키 비교 불가', '점멸을 든 판이 적어요 (본계 ' + hm.flashN + ' · 의심 ' + hs.flashN + ')');
    // 4) 액티브 아이템 칸
    const slotEv = (name, hA, nA, hB, nB, w, minN) => {
      if (nA < minN || nB < minN) { add(0, 'info', name + ' 비교 불가', '표본이 적어요 (본계 ' + nA + ' · 의심 ' + nB + ')'); return; }
      const s = sim(hA, hB), d = '본계 주로 ' + topSlot(hA) + ' · 의심 계정 주로 ' + topSlot(hB) + ' · 분포 일치 ' + pct(s);
      if (s >= 0.75) add(w, 'plus', name + '가 비슷해요', d);
      else if (s <= 0.35) add(-w, 'minus', name + '가 달라요', d);
      else add(0, 'info', name + '는 반반이에요', d);
    };
    slotEv('액티브 아이템 칸 위치', hm.acts, hm.actN, hs.acts, hs.actN, 1, 5);
    slotEv('제어 와드 칸 위치', hm.cw, hm.cwN, hs.cw, hs.cwN, 0.5, 5);
    slotEv('신발 칸 위치', hm.boot, hm.bootN, hs.boot, hs.bootN, 0.5, 8);
    // 5) 함께 하는 사람
    const common = Object.keys(hm.mates).filter(p => p !== spu && p !== mpu && hs.mates[p] && hm.mates[p].n >= 2 && hs.mates[p].n >= 2)
      .map(p => ({ name: hm.mates[p].name || hs.mates[p].name, a: hm.mates[p].n, b: hs.mates[p].n })).sort((x, y) => (y.a + y.b) - (x.a + x.b));
    if (common.length >= 4) add(1.5, 'plus', '같이 게임하는 사람이 겹쳐요 · ' + common.length + '명', common.slice(0, 5).map(c => E(c.name) + ' (' + c.a + '/' + c.b + ')').join(', '));
    else if (common.length >= 2) add(1, 'plus', '같이 게임하는 사람이 겹쳐요 · ' + common.length + '명', common.map(c => E(c.name) + ' (' + c.a + '/' + c.b + ')').join(', '));
    // 6) 참고: 챔피언 · 라인 · 시간대
    const cc = cos(hm.champ, hs.champ), pc = cos(hm.pos, hs.pos), hc = cos(Object.assign({}, hm.hour), Object.assign({}, hs.hour));
    if (cc != null && cc >= 0.5) add(0.5, 'plus', '주로 하는 챔피언이 비슷해요', '챔피언 분포 유사도 ' + pct(cc));
    else if (cc != null) add(0, 'info', '챔피언 분포 유사도 ' + pct(cc), '부계는 일부러 다른 챔피언을 하기도 해서 점수에 크게 넣지 않아요.');
    if (hc != null && hc >= 0.85) add(0.5, 'plus', '게임하는 시간대가 비슷해요', '시간대 분포 유사도 ' + pct(hc));
    else if (hc != null && hc <= 0.4) add(-0.5, 'minus', '게임하는 시간대가 달라요', '시간대 분포 유사도 ' + pct(hc));
    if (pc != null) ev.push({ pts: 0, sev: 'info', title: '라인 분포 유사도 ' + pct(pc), desc: '참고용이에요.' });

    if (!verdict) {
      let k, t;
      if (score >= 4 && timeOk) { k = 'v4'; t = '부계 정황 강함'; }
      else if (score >= 2) { k = 'v3'; t = '부계 정황 있음'; }
      else if (score <= -2) { k = 'v1'; t = '관련 없어 보여요'; }
      else { k = 'v2'; t = '판단 어려움'; }
      if (capV2 && (k === 'v4' || k === 'v3')) { k = 'v2'; t = '판단 어려움'; }
      verdict = { k, t, d: capV2 ? '동시에 게임한 판이 1판 있어서 부계 정황은 낮췄어요. 그 판을 확인해 주세요.' : timeOk ? '' : '게임 시간 비교가 안 돼서 손버릇만으로 본 결과예요.' };
    }
    return { main, sus, T, hm, hs, ev, score, verdict, common };
  }

  // ── 화면 ──
  function accLine(a) {
    const lg = (a.acc.leagues || []).find(l => l.q === 'RANKED_SOLO_5x5');
    const g = a.games, span = g.length ? acFmtT(g[0]._s).split(' ')[0] + ' ~ ' + acFmtT(g[g.length - 1]._s).split(' ')[0] : '';
    const nm = a.acc.account.name ? E(a.acc.account.name) + '<small>#' + E(a.acc.account.tag) + '</small>' : (a.acc.gone ? '삭제된 계정' : '이름 없음') + '<small>' + E(shortPu(a.acc.account.puuid)) + '</small>';
    return '<b>' + nm + (a.acc.gone ? ' <em class="alt-gone">라이엇 계정 정보 없음</em>' : '') + '</b><span>' + (lg ? lg.tier + ' ' + lg.rank + ' · ' : '') + 'Lv.' + ((a.acc.summoner && a.acc.summoner.level) || '?') + ' · ' + g.length + '판 (' + span + ')</span>';
  }
  function slotBar(h, tag) {
    const sum = h.reduce((a, b) => a + b, 0) || 1;
    return '<div class="alt-slots" title="' + tag + '">' + h.map((v, i) => '<i style="--a:' + (v / sum).toFixed(3) + '"><em>' + (i + 1) + '</em></i>').join('') + '</div>';
  }
  function dayChart(main, sus) {
    // 둘 다 게임한 날 최근 10일: 24시간 막대 (본계 금색 · 의심 파랑 · 겹침 빨강)
    const dm = {}, ds = {};
    main.games.forEach(g => { (dm[acDay(g._s)] = dm[acDay(g._s)] || []).push(g); });
    sus.games.forEach(g => { (ds[acDay(g._s)] = ds[acDay(g._s)] || []).push(g); });
    const days = Object.keys(ds).filter(k => dm[k]).sort().reverse().slice(0, 10);
    if (!days.length) return '<div class="ac-empty">둘 다 게임한 날이 없어요</div>';
    // 게임한 시간대만 크게 보이게: 이 날들에 게임한 시각(한국 시간)의 처음~끝으로 범위를 잡아요 (자정을 넘긴 판은 24시 이후로 이어 그려요)
    const shown = []; days.forEach(k => { dm[k].concat(ds[k]).forEach(g => shown.push(g)); });
    const dayMin = (g, t) => (t + 9 * 3600000 - Date.parse(acDay(g._s) + 'T00:00:00Z')) / 60000;
    let lo = Math.min.apply(null, shown.map(g => dayMin(g, g._s))), hi = Math.max.apply(null, shown.map(g => dayMin(g, g._e)));
    lo = Math.max(0, Math.floor(lo / 60) * 60 - 60); hi = Math.min(48 * 60, Math.ceil(hi / 60) * 60 + 30);
    if (hi - lo < 360) { const c = (hi + lo) / 2; lo = Math.max(0, c - 180); hi = lo + 360; }
    const W = 720, rowH = 26, L = 64, H = days.length * rowH + 22, X = m => L + (m - lo) / (hi - lo) * (W - L - 6);
    let s = '<svg class="ac-svg" viewBox="0 0 ' + W + ' ' + H + '">';
    const step = (hi - lo) > 12 * 60 ? 180 : (hi - lo) > 6 * 60 ? 120 : 60;
    for (let m = Math.ceil(lo / step) * step; m <= hi; m += step) { const xx = X(m); s += '<line class="ac-grid" x1="' + xx + '" x2="' + xx + '" y1="0" y2="' + (H - 18) + '"/><text class="ac-tk" x="' + xx + '" y="' + (H - 4) + '" text-anchor="middle">' + ((m / 60) % 24) + '시</text>'; }
    days.forEach((k, i) => {
      const y = i * rowH + 3;
      s += '<text class="ac-tk" x="0" y="' + (y + 15) + '">' + acFmtDay(k) + '</text>';
      const seg = (g, yy, cls) => { const a = X(dayMin(g, g._s)), b = X(dayMin(g, g._e)); return '<rect class="' + cls + '" x="' + a.toFixed(1) + '" y="' + yy + '" width="' + Math.max(2, b - a).toFixed(1) + '" height="9" rx="2"><title>' + E(acChampName(g.champ)) + ' · ' + acFmtT(g._s) + ' (' + Math.round(g.dur / 60) + '분)</title></rect>'; };
      dm[k].forEach(g => { s += seg(g, y, 'alt-m'); });
      ds[k].forEach(g => {
        const hit = dm[k].concat(dm[acDay(g._e)] || []).some(m => Math.min(g._e, m._e) - Math.max(g._s, m._s) > OVL);
        s += seg(g, y + 11, hit ? 'alt-x' : 'alt-s');
      });
    });
    return s + '</svg><div class="alt-leg"><span><i class="alt-m"></i>본계</span><span><i class="alt-s"></i>의심 계정</span><span><i class="alt-x"></i>동시에 게임 (겹침)</span></div>';
  }
  // 비교 범위 요약: 어떤 기간을, 몇 판으로 비교했는지 (증거로 남길 때 같이 적어 두세요)
  function scope(main, r) {
    const M = main.games, S = r.sus.games, d = g => acFmtT(g).split(' ')[0];
    const lo = Math.max(M[0]._s, S[0]._s), hi = Math.min(M[M.length - 1]._e, S[S.length - 1]._e);
    const days = {}, dm = {}, wk = {}, wm = {};
    S.forEach(g => { days[acDay(g._s)] = 1; wk[Math.floor((g._s + 9 * 3600000 - 3 * 86400000) / 604800000)] = 1; });
    M.forEach(g => { dm[acDay(g._s)] = 1; wm[Math.floor((g._s + 9 * 3600000 - 3 * 86400000) / 604800000)] = 1; });
    const bothD = Object.keys(days).filter(k => dm[k]).length, bothW = Object.keys(wk).filter(k => wm[k]).length;
    const yr = t => new Date(t + 9 * 3600000).getUTCFullYear() + '.';
    return '<div class="alt-scope"><b>비교 범위</b> 의심 계정 ' + yr(S[0]._s) + d(S[0]._s) + ' ~ ' + yr(S[S.length - 1]._s) + d(S[S.length - 1]._s) + ' <em>' + S.length + '판</em> · ' +
      '본계 ' + (main.win ? '같은 기간(앞뒤 7일) ' : '') + yr(M[0]._s) + d(M[0]._s) + ' ~ ' + yr(M[M.length - 1]._s) + d(M[M.length - 1]._s) + ' <em>' + M.length + '판</em>' +
      ' · 겹치는 기간 ' + (hi > lo ? Math.round((hi - lo) / 86400000) + '일' : '없음') + ' · 둘 다 게임한 날 <em>' + bothD + '일</em> · 둘 다 게임한 주 <em>' + bothW + '주</em>' +
      (main.capped ? '<span class="alt-warn">본계가 이 기간에 판수 한도만큼 받혀서, 기간 앞부분이 빠졌을 수 있어요. 판수를 늘려 주세요.</span>' : '') +
      (r.sus.capped ? '<span class="alt-warn">의심 계정이 판수 한도만큼 받혀서, 더 예전 활동이 있을 수 있어요.</span>' : '') + '</div>';
  }
  // 주별 활동: 위 = 본계 판수, 아래 = 의심 계정 판수 (빨강 = 본계와 동시에 한 판). 활동 시기 전체에서 겹침이 있는지 한눈에 봐요
  function weekChart(main, sus) {
    const M = main.games, S = sus.games;
    const wkOf = t => Math.floor((t + 9 * 3600000 - 3 * 86400000) / 604800000);   // 월요일 시작 주
    const lo = Math.min(wkOf(M[0]._s), wkOf(S[0]._s)), hi = Math.max(wkOf(M[M.length - 1]._s), wkOf(S[S.length - 1]._s));
    const n = Math.min(400, hi - lo + 1), base = hi - n + 1;
    const cm = new Array(n).fill(0), cs = new Array(n).fill(0), cx = new Array(n).fill(0);
    M.forEach(g => { const i = wkOf(g._s) - base; if (i >= 0) cm[i]++; });
    let j0 = 0;
    S.forEach(g => {
      const i = wkOf(g._s) - base; if (i < 0) return;
      cs[i]++;
      while (j0 < M.length && M[j0]._e < g._s) j0++;
      for (let j = j0; j < M.length && M[j]._s < g._e; j++) if (Math.min(g._e, M[j]._e) - Math.max(g._s, M[j]._s) > OVL) { cx[i]++; break; }
    });
    const mx = Math.max(1, Math.max.apply(null, cm), Math.max.apply(null, cs));
    const W = 720, H = 150, mid = 70, L = 30, bw = (W - L - 4) / n, sc = 58 / mx;
    let s = '<div class="alt-wk-t">📈 주별 활동 <small>위 본계 · 아래 의심 계정 · 빨강은 본계와 동시에 한 판</small></div><svg class="ac-svg" viewBox="0 0 ' + W + ' ' + H + '">';
    s += '<line class="ac-axis0" x1="' + L + '" x2="' + W + '" y1="' + mid + '" y2="' + mid + '"/>';
    s += '<text class="ac-tk" x="0" y="' + (mid - 44) + '">본계</text><text class="ac-tk" x="0" y="' + (mid + 52) + '">의심</text>';
    let lastMo = '';
    for (let i = 0; i < n; i++) {
      const x = L + i * bw, w = Math.max(1, bw - (bw > 4 ? 1 : 0));
      const t0 = (base + i) * 604800000 + 3 * 86400000 - 9 * 3600000;
      const dt = new Date(t0 + 9 * 3600000), mo = dt.getUTCFullYear() + '.' + (dt.getUTCMonth() + 1);
      if (mo !== lastMo) { s += '<line class="ac-sep" x1="' + x + '" x2="' + x + '" y1="4" y2="' + (H - 16) + '"/><text class="ac-tk" x="' + (x + 2) + '" y="' + (H - 3) + '">' + (lastMo && mo.split('.')[0] === lastMo.split('.')[0] ? mo.split('.')[1] + '월' : mo) + '</text>'; lastMo = mo; }
      const tip = '<title>' + acFmtT(t0).split(' ')[0] + ' 주 · 본계 ' + cm[i] + '판 · 의심 ' + cs[i] + '판' + (cx[i] ? ' · 동시에 ' + cx[i] + '판' : '') + '</title>';
      if (cm[i]) s += '<rect class="alt-m" x="' + x.toFixed(1) + '" y="' + (mid - cm[i] * sc - 1).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (cm[i] * sc).toFixed(1) + '">' + tip + '</rect>';
      if (cs[i]) {
        s += '<rect class="alt-s" x="' + x.toFixed(1) + '" y="' + (mid + 1) + '" width="' + w.toFixed(1) + '" height="' + (cs[i] * sc).toFixed(1) + '">' + tip + '</rect>';
        if (cx[i]) s += '<rect class="alt-x" x="' + x.toFixed(1) + '" y="' + (mid + 1) + '" width="' + w.toFixed(1) + '" height="' + (cx[i] * sc).toFixed(1) + '">' + tip + '</rect>';
      }
    }
    return s + '</svg>';
  }
  function card(main, r) {
    const v = r.verdict, s = r.sus;
    const evs = r.ev.map(e => '<div class="alt-ev ' + e.sev + '"><span class="alt-pt">' + (e.sev === 'plus' ? '부계 ▲' : e.sev === 'minus' ? '다른 사람 ▼' : '참고') + '</span><div><b>' + e.title + '</b><p>' + e.desc + '</p></div></div>').join('');
    const hm = r.hm, hs = r.hs;
    const row = (name, a, b) => '<tr><th>' + name + '</th><td>' + a + '</td><td>' + b + '</td></tr>';
    const tbl = '<table class="alt-tbl"><thead><tr><th></th><th>본계</th><th>의심 계정</th></tr></thead><tbody>' +
      row('점멸 D 비율', pct(hm.flashD) + ' <small>(' + hm.flashN + '판)</small>', pct(hs.flashD) + ' <small>(' + hs.flashN + '판)</small>') +
      row('액티브 아이템 칸', slotBar(hm.acts, '본계') + '<small>' + hm.actN + '개</small>', slotBar(hs.acts, '의심') + '<small>' + hs.actN + '개</small>') +
      row('제어 와드 칸', slotBar(hm.cw, '본계') + '<small>' + hm.cwN + '판</small>', slotBar(hs.cw, '의심') + '<small>' + hs.cwN + '판</small>') +
      row('신발 칸', slotBar(hm.boot, '본계') + '<small>' + hm.bootN + '판</small>', slotBar(hs.boot, '의심') + '<small>' + hs.bootN + '판</small>') +
      row('많이 한 챔피언', top3(hm.champ), top3(hs.champ)) +
      '</tbody></table>';
    return '<div class="alt-card">' +
      '<div class="alt-head"><div class="ac-acc">' + accLine(s) + '</div><div class="alt-vd ' + v.k + '"><b>' + E(v.t) + '</b><span>점수 ' + (Math.round(r.score * 10) / 10) + '</span></div></div>' +
      (v.d ? '<div class="alt-vdd">' + E(v.d) + '</div>' : '') +
      '<div class="alt-evs">' + evs + '</div>' +
      scope(main, r) +
      '<div class="ac-chart alt-wk">' + weekChart(main, s) + '</div>' +
      '<details class="alt-more"><summary>📅 둘 다 게임한 날 시간표 (최근 10일) · 🖐 손버릇 비교</summary>' + '<div class="ac-chart" style="margin-top:8px">' + dayChart(main, s) + '</div>' + tbl + '</details>' +
      '</div>';
  }
  function top3(o) { return Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, 3).map(k => acChampIcon(k, 20) + '<small>' + o[k] + '</small>').join(' ') || '—'; }

  function render() {
    const D = ALT.data; if (!D.main) return;
    const out = $('alt-out');
    const sv = D.saved;
    const bar = '<div class="alt-savebar">' + (sv
      ? '<span class="alt-svtag">📁 저장된 조사</span><span>' + acFmtT(sv.at) + (sv.by ? ' · ' + E(sv.by) : '') + (sv.memo ? ' · ' + E(sv.memo) : '') + '</span><span style="flex:1"></span><button class="btn-sm" onclick="altCloseSaved()">닫기</button>'
      : '<span>조사 끝 · ' + acFmtT(D.at || Date.now()) + '</span><span style="flex:1"></span>' + (D.savedId ? '<span class="alt-svok">✅ 저장했어요</span>' : '<button class="btn-sm btn-gold" id="alt-save-btn" onclick="altSave()">💾 이 조사 저장</button>')) + '</div>';
    out.innerHTML = bar + '<div class="alt-main"><span class="alt-tag">본계</span><div class="ac-acc">' + accLine(D.main) + '</div></div>' +
      D.res.map(r => card(r.main, r)).join('') +
      '<div class="ac-note">판정은 정황일 뿐이에요. 같은 PC방 · 가족처럼 한 자리에서 번갈아 하는 다른 사람도 시간이 안 겹칠 수 있고, 점멸 키 · 아이템 칸은 사람마다 겹치기도 해요. 제재 전에는 커뮤니티 기록 · 디스코드 활동과 같이 확인해 주세요.</div>';
  }

  window.altStart = async function () {
    const mainId = $('alt-main').value.trim();
    const sus = $('alt-sus').value.split(/\n|,/).map(x => x.trim()).filter(Boolean);
    if (!mainId || (mainId.indexOf('#') < 1 && !isPuuid(mainId))) return toast('본계를 닉네임#태그 또는 PUUID 로 넣어 주세요', 'err');
    if (!sus.length) return toast('의심 계정을 한 개 이상 넣어 주세요', 'err');
    if (sus.length > 5) return toast('의심 계정은 한 번에 5개까지예요', 'err');
    const bad = sus.find(x => x.indexOf('#') < 1 && !isPuuid(x)); if (bad) return toast('닉네임#태그도 PUUID 도 아니에요: ' + bad, 'err');
    const count = parseInt($('alt-count').value, 10) || 100;
    const mainCount = parseInt($('alt-mcount').value, 10) || 500;
    const useWin = $('alt-win').checked;
    const run = ++ALT.run;
    $('alt-go').disabled = true; $('alt-stop').style.display = ''; $('alt-out').innerHTML = '';
    try { localStorage.setItem('adm_alt_last', JSON.stringify({ m: mainId, s: sus })); } catch (e) {}
    try {
      prog('기본 데이터 불러오는 중…', 0, 0);
      await acLoadDD();
      // 활동 기간 맞추기(기본): 의심 계정 전적을 먼저 받고, 본계는 '의심 계정이 활동한 기간(앞뒤 7일)' 경기만 받아요
      //   → 의심 계정이 오래전에 삭제됐어도 본계의 그 시기 전적과 맞대 볼 수 있어요
      let main0 = null;
      if (!useWin) { main0 = await fetchAccount(run, mainId, mainCount, '본계'); if (!main0) return; if (!main0.games.length) throw new Error('본계 전적이 없어요'); }
      const res = [];
      for (let i = 0; i < sus.length; i++) {
        const lb = '의심 계정 ' + (i + 1) + '/' + sus.length;
        const a = await fetchAccount(run, sus[i], count, lb);
        if (!a) return;
        if (!a.games.length) { toast((a.acc.gone ? '삭제된 계정 ' + shortPu(sus[i]) + ' · 경기 목록은 받았지만 경기 안에서 이 계정을 찾지 못했어요' : sus[i] + ' 전적이 없어요'), 'err'); continue; }
        let main = main0;
        if (useWin) {
          const g = a.games, win = { start: g[0]._s - 7 * 86400000, end: Math.min(Date.now(), g[g.length - 1]._e + 7 * 86400000) };
          main = await fetchAccount(run, mainId, mainCount, lb + ' 활동 기간의 본계', win);
          if (!main) return;
          if (!main.games.length) { toast(sus[i] + ' 활동 기간(' + acFmtT(win.start).split(' ')[0] + ' ~ ' + acFmtT(win.end).split(' ')[0] + ')에 본계 전적이 없어요', 'err'); continue; }
        }
        if (a.acc.account.puuid === main.acc.account.puuid) { toast(sus[i] + ' 는 본계와 같은 계정이에요', 'err'); continue; }
        res.push(compare(main, a));
      }
      if (!res.length) throw new Error('비교할 수 있는 계정이 없어요');
      const main = res[0].main;
      const rank = { diff: 0, v1: 1, v2: 2, v3: 3, v4: 4 };
      res.sort((x, y) => (rank[y.verdict.k] - rank[x.verdict.k]) || (y.score - x.score));
      ALT.data = { main, res, at: Date.now(), mainId, opts: { count, mainCount, useWin } };
      $('alt-prog').style.display = 'none';
      render();
      try { admRunLog('🧬 부계 조사', true, mainId + ' vs ' + sus.length + '개 계정'); } catch (e) {}
    } catch (e) { prog('실패: ' + e.message, 0, 0); toast(e.message, 'err'); }
    finally { if (run === ALT.run) { $('alt-go').disabled = false; $('alt-stop').style.display = 'none'; } }
  };
  window.altStop = function () { ALT.run++; $('alt-go').disabled = false; $('alt-stop').style.display = 'none'; prog('중지했어요', 0, 0); };
  // ══ 💾 조사 저장 · 다시 보기 ══
  //   라이엇에서 받은 원본 대신 화면을 다시 그리는 데 필요한 것만 저장해요 (판마다 시작 · 끝 시각 · 챔피언, 근거 카드, 손버릇 요약)
  //   → 다시 열 때 라이엇 호출 없이 그때 결과 그대로 보여요
  const packG = gs => gs.map(g => [Math.round(g._s / 1000), Math.round(g._e / 1000), g.champ || '']);
  const unpackG = a => (a || []).map(x => ({ _s: x[0] * 1000, _e: x[1] * 1000, champ: x[2] || '', dur: x[1] - x[0] }));
  const packAcc = a => ({ account: a.account, summoner: a.summoner || null, leagues: a.leagues || [], gone: !!a.gone });
  const packH = h => { const o = Object.assign({}, h); delete o.mates; return o; };
  const fixH = h => { h = h || {}; ['acts', 'cw', 'boot'].forEach(k => { const a = h[k] || []; h[k] = [0, 1, 2, 3, 4, 5].map(i => a[i] || 0); }); const hr = h.hour || []; h.hour = Array.from({ length: 24 }, (_, i) => hr[i] || 0); h.champ = h.champ || {}; h.pos = h.pos || {}; ['flashN', 'actN', 'cwN', 'bootN', 'n'].forEach(k => { h[k] = h[k] || 0; }); if (h.flashD === undefined) h.flashD = null; return h; };
  const accName = a => a.acc.account.name ? a.acc.account.name + '#' + a.acc.account.tag : (a.acc.gone ? '삭제된 계정 ' : '') + shortPu(a.acc.account.puuid);
  function pack(D) {
    return {
      v: 1, at: D.at || Date.now(), mainId: D.mainId || '', opts: D.opts || {}, mainLabel: accName(D.main),
      res: D.res.map(r => ({
        label: accName(r.sus),
        main: { acc: packAcc(r.main.acc), win: r.main.win || null, capped: !!r.main.capped, g: packG(r.main.games) },
        sus: { riotId: r.sus.riotId, acc: packAcc(r.sus.acc), capped: !!r.sus.capped, g: packG(r.sus.games) },
        ev: r.ev, score: r.score, verdict: r.verdict, hm: packH(r.hm), hs: packH(r.hs),
      })),
    };
  }
  function unpack(rep) {
    const res = (rep.res || []).map(r => ({
      main: { acc: r.main.acc, win: r.main.win || null, capped: !!r.main.capped, games: unpackG(r.main.g) },
      sus: { riotId: r.sus.riotId, acc: r.sus.acc, capped: !!r.sus.capped, games: unpackG(r.sus.g) },
      ev: r.ev || [], score: r.score || 0, verdict: r.verdict || { k: 'v2', t: '판단 어려움' }, hm: fixH(r.hm), hs: fixH(r.hs),
    })).filter(r => r.main.games.length && r.sus.games.length);
    res.forEach(r => { ['main', 'sus'].forEach(k => { const a = r[k].acc; a.account = a.account || {}; a.leagues = a.leagues || []; }); });
    return { main: res[0] && res[0].main, res, at: rep.at, mainId: rep.mainId, opts: rep.opts };
  }
  window.altSave = async function () {
    const D = ALT.data; if (!D || !D.res || !D.res.length || D.saved) return;
    const memo = prompt('메모를 남길까요? (비워도 돼요 · 예: OO 커뮤니티 신고 건)', '');
    if (memo === null) return;
    const b = $('alt-save-btn'); if (b) { b.disabled = true; b.textContent = '⏳ 저장 중…'; }
    try {
      const j = await acCall({ action: 'alt-save', report: pack(D), memo });
      D.savedId = j.id; render(); toast('✅ 조사를 저장했어요'); altList();
      try { admRunLog('💾 부계 조사 저장', true, D.mainId + (memo ? ' · ' + memo : '')); } catch (e) {}
    } catch (e) { toast('❌ ' + e.message, 'err'); if (b) { b.disabled = false; b.textContent = '💾 이 조사 저장'; } }
  };
  ALT.list = [];
  window.altList = async function () {
    const box = $('alt-saved-list'); if (!box) return;
    box.innerHTML = '<div class="spinner"></div>';
    try { const j = await acCall({ action: 'alt-list' }); ALT.list = j.items || []; }
    catch (e) { box.innerHTML = '<div class="ac-empty">저장된 조사를 불러오지 못했어요 · ' + E(e.message) + '</div>'; return; }
    altListRender();
  };
  window.altListRender = function () {
    const box = $('alt-saved-list'); if (!box) return;
    const q = norm(($('alt-saved-q') || {}).value || '');
    const items = ALT.list.filter(it => !q || norm(it.main + ' ' + (it.memo || '') + ' ' + (it.sus || []).map(x => x.n).join(' ')).indexOf(q) >= 0);
    $('alt-saved-n').textContent = ALT.list.length ? ALT.list.length + '건' : '';
    if (!items.length) { box.innerHTML = '<div class="ac-empty">' + (ALT.list.length ? '검색 결과가 없어요' : '아직 저장한 조사가 없어요. 조사가 끝나면 결과 위의 💾 버튼으로 저장할 수 있어요.') + '</div>'; return; }
    box.innerHTML = items.map(it => '<div class="alt-sv">' +
      '<div class="alt-sv-h"><b>' + E(it.main) + '</b><small>' + acFmtT(it.at) + (it.by ? ' · ' + E(it.by) : '') + '</small></div>' +
      '<div class="alt-sv-s">' + (it.sus || []).map(x => '<span class="alt-chip ' + E(x.k) + '">' + E(x.n) + ' · ' + E(x.v) + '</span>').join('') + '</div>' +
      '<div class="alt-sv-m">' + (it.memo ? E(it.memo) : '<span style="opacity:.5">메모 없음</span>') + '</div>' +
      '<div class="alt-sv-a"><button class="btn-sm btn-gold" onclick="altOpen(\'' + it.id + '\')">열기</button><button class="btn-sm" onclick="altMemo(\'' + it.id + '\')">메모</button><button class="btn-sm btn-danger" onclick="altDel(\'' + it.id + '\')">삭제</button></div></div>').join('');
  };
  window.altOpen = async function (id) {
    ALT.run++;
    $('alt-go').disabled = false; $('alt-stop').style.display = 'none'; $('alt-prog').style.display = 'none';
    $('alt-out').innerHTML = '<div class="spinner"></div>';
    try {
      await acLoadDD();
      const j = await acCall({ action: 'alt-load', id });
      const D = unpack(j.report);
      if (!D.res.length) throw new Error('저장된 내용이 비어 있어요');
      const meta = j.meta || {};
      D.saved = { id, at: meta.at || j.report.at, by: meta.by || '', memo: meta.memo || '' };
      ALT.data = D; render();
      $('alt-out').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { $('alt-out').innerHTML = ''; toast('❌ ' + e.message, 'err'); }
  };
  window.altCloseSaved = function () { ALT.data = {}; $('alt-out').innerHTML = ''; };
  window.altMemo = async function (id) {
    const it = ALT.list.find(x => x.id === id); if (!it) return;
    const memo = prompt('메모', it.memo || ''); if (memo === null) return;
    try { await acCall({ action: 'alt-memo', id, memo }); it.memo = memo.slice(0, 200); altListRender(); if (ALT.data.saved && ALT.data.saved.id === id) { ALT.data.saved.memo = it.memo; render(); } toast('메모를 바꿨어요'); }
    catch (e) { toast('❌ ' + e.message, 'err'); }
  };
  window.altDel = async function (id) {
    const it = ALT.list.find(x => x.id === id); if (!it) return;
    if (!confirm('「' + it.main + '」 조사(' + acFmtT(it.at) + ')를 지울까요?\n지우면 되돌릴 수 없어요.')) return;
    try { await acCall({ action: 'alt-del', id }); ALT.list = ALT.list.filter(x => x.id !== id); altListRender(); if (ALT.data.saved && ALT.data.saved.id === id) altCloseSaved(); toast('지웠어요'); }
    catch (e) { toast('❌ ' + e.message, 'err'); }
  };
  window._altPack = pack; window._altUnpack = unpack;


  // ══ 🖥️ PC 검사 ══
  //   검사 링크 만들기 → 의심 유저가 방송으로 /pc-check 를 열고 롤 Logs 폴더를 골라요 → 그 PC에서 로그인한 계정 · 티어 · 게임 대조 결과
  const PC = { items: [] };
  const pcBase = () => (/roonging\.com$/.test(location.hostname) ? 'https://roonging.com' : location.origin);
  const pcLink = (sid, k, view) => pcBase() + '/pc-check?s=' + encodeURIComponent(sid) + '&k=' + encodeURIComponent(k) + (view ? '&view=1' : '');
  window.pcNew = async function () {
    const expect = ($('pc-expect').value || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean);
    if (expect.some(x => x.indexOf('#') < 1)) { toast('등록 계정은 닉네임#태그 형식으로 넣어 주세요'); return; }
    try {
      const j = await acCall({ action: 'pc-new', expect, memo: $('pc-memo').value || '' });
      const url = pcLink(j.sid, j.k);
      try { await navigator.clipboard.writeText(url); toast('🖥️ 검사 링크를 만들고 복사했어요 · 검사 코드 ' + j.code); } catch (e) { toast('검사 링크를 만들었어요 · 검사 코드 ' + j.code); }
      $('pc-memo').value = '';
      await pcList();
    } catch (e) { toast(e.message); }
  };
  window.pcList = async function () {
    const el = $('pc-list'); if (!el) return;
    el.innerHTML = '<div class="ac-empty">불러오는 중…</div>';
    try { const j = await acCall({ action: 'pc-list' }); PC.items = j.items || []; } catch (e) { el.innerHTML = '<div class="ac-empty">' + esc(e.message) + '</div>'; return; }
    if (!PC.items.length) { el.innerHTML = '<div class="ac-empty">아직 만든 검사가 없어요</div>'; return; }
    const ST = { new: ['⏳ 검사 전', '#8A95A8'], sub: ['🔄 확인 중', '#F0C661'], done: ['✅ 검사 완료', '#35E08A'] };
    el.innerHTML = PC.items.map(x => {
      const st = ST[x.st] || ST.new, old = x.st === 'new' && Date.now() > (x.exp || 0);
      const names = (x.names || []).map((n, i) => esc(n) + (x.tiers && x.tiers[i] ? ' <small style="opacity:.7">(' + esc(x.tiers[i]) + ')</small>' : '')).join(' · ');
      return '<div class="pc-row" style="display:flex;flex-direction:row;text-align:left;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--border);border-radius:6px;margin-top:6px">' +
        '<b style="font-family:monospace;font-size:16px;letter-spacing:2px;color:#F0C661">' + esc(x.code || '') + '</b>' +
        '<span style="color:' + st[1] + ';font-weight:700;font-size:12px">' + (old ? '⌛ 기간 지남' : st[0]) + (x.n > 1 ? ' · ' + x.n + '번째 제출' : '') + '</span>' +
        '<span style="flex:1;min-width:200px;font-size:12.5px">' + (x.expect && x.expect.length ? '등록 <b>' + esc(x.expect.join(', ')) + '</b>' : '등록 계정 없음') + (x.accN ? ' → 이 PC 계정 <b>' + x.accN + '개</b>: ' + names : '') + (x.memo ? '<br><small style="color:var(--text-muted)">📝 ' + esc(x.memo) + '</small>' : '') + '</span>' +
        '<small style="color:var(--text-muted)">' + new Date(x.at).toLocaleString('ko-KR') + (x.by ? ' · ' + esc(x.by) : '') + '</small>' +
        '<button class="btn-sm" onclick="pcCopy(\'' + x.sid + '\')">🔗 링크 복사</button>' +
        '<button class="btn-sm" onclick="pcView(\'' + x.sid + '\')">👀 결과 보기</button>' +
        (x.accN ? '<button class="btn-sm" onclick="pcToAlt(\'' + x.sid + '\')">🧬 부계 조사로</button>' : '') +
        '<button class="btn-sm" onclick="pcDel(\'' + x.sid + '\')">🗑️</button></div>';
    }).join('');
  };
  async function pcGet(sid) { const j = await acCall({ action: 'pc-get', sid }); return j.check; }
  window.pcCopy = async function (sid) { try { const c = await pcGet(sid); await navigator.clipboard.writeText(pcLink(sid, c.k)); toast('검사 링크를 복사했어요 · 검사 코드 ' + c.code); } catch (e) { toast(e.message || '복사하지 못했어요'); } };
  window.pcView = async function (sid) { const w = window.open('about:blank', '_blank'); try { const c = await pcGet(sid); if (w) w.location = pcLink(sid, c.k, true); } catch (e) { if (w) w.close(); toast(e.message); } };
  window.pcToAlt = async function (sid) {
    try {
      const c = await pcGet(sid), S = c.sum, V = (c.vr && c.vr.acc) || {}; if (!S) { toast('아직 검사 결과가 없어요'); return; }
      const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase(), ex = (c.expect || []).map(norm);
      const nm = a => { const v = V[a.raw]; return v && v.name ? v.name + '#' + v.tag : a.n + '#' + a.t; };
      const reg = S.acc.filter(a => ex.indexOf(norm(a.n + '#' + a.t)) >= 0 || ex.indexOf(norm(nm(a))) >= 0);
      const others = S.acc.filter(a => reg.indexOf(a) < 0 && !(V[a.raw] && V[a.raw].st === 'gone'));
      $('alt-main').value = (c.expect && c.expect[0]) || (reg[0] ? nm(reg[0]) : '');
      $('alt-sus').value = others.slice(0, 5).map(nm).join('\n');
      if (others.length > 5) toast('의심 계정은 5개까지라 앞의 5개만 넣었어요');
      else toast('본계 · 의심 계정 칸에 넣었어요 · 조사 시작을 눌러 주세요');
      $('alt-main').scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) { toast(e.message); }
  };
  window.pcDel = async function (sid) { if (!confirm('이 PC 검사를 지울까요? 결과도 함께 지워져요')) return; try { await acCall({ action: 'pc-del', sid }); pcList(); } catch (e) { toast(e.message); } };

  // ══ 📮 분석 의뢰 (홍보 페이지 /consult 의 의뢰 폼으로 들어와요) ══
  const CR = { items: [], f: 'open' };
  const CR_TY = { user: '유저 조사', doom: '멸망전 부캐·티어 검증', ops: '커뮤니티 운영 분석', consult: '운영 컨설팅' };
  const CR_ST = { new: '🆕 새 의뢰', doing: '🔧 진행 중', done: '✅ 완료', hold: '⏸️ 보류' };
  function crBadge() { const n = CR.items.filter(x => x.st === 'new').length, b = $('cr-nb'); if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; } }
  window.crCount = async function () { try { const j = await acCall({ action: 'cr-list' }); CR.items = j.items || []; crBadge(); } catch (e) {} };
  window.crLoad = async function () {
    const el = $('cr-list'); if (!el) return;
    if (!CR.items.length) el.innerHTML = '<div class="ac-empty">불러오는 중…</div>';
    try { const j = await acCall({ action: 'cr-list' }); CR.items = j.items || []; } catch (e) { el.innerHTML = '<div class="ac-empty">' + esc(e.message) + '</div>'; return; }
    crBadge(); crRender();
  };
  window.crFilter = function (f) { CR.f = f; crRender(); };
  // ══ 🔔 어드민 알림 설정 (시스템 설정 탭) ══
  const AP = { kinds: {}, off: {} };
  function apPaint(j) {
    AP.kinds = j.kinds || {}; AP.off = j.off || {};
    const ids = j.notify || [], on = ids.filter(x => x.dev > 0).length;
    $('ap-ids').value = ids.map(x => x.did).join('\n');
    $('ap-devs').innerHTML = ids.map(x => '<div>' + (x.dev ? '✅' : '⚠️') + ' <code>' + esc(x.did) + '</code> · ' + (x.dev ? '알림 기기 ' + x.dev + '대' : '앱 알림을 켠 기기가 없어요') + '</div>').join('');
    $('ap-kinds').innerHTML = Object.keys(AP.kinds).map(k => '<label style="display:flex;gap:8px;align-items:center;font-size:13px;cursor:pointer"><input type="checkbox" data-ak="' + k + '"' + (AP.off[k] ? '' : ' checked') + '> ' + esc(AP.kinds[k]) + '</label>').join('');
    $('ap-st').textContent = !j.ready ? '⚠️ 앱 알림 키(VAPID)가 없어서 못 보내요' : !ids.length ? '꺼짐 · 디스코드 ID 를 넣어 주세요' : '켜짐 · ' + ids.length + '명 (기기 있는 사람 ' + on + '명)';
  }
  window.apLoad = async function () { if (!$('ap-box')) return; try { apPaint(await acCall({ action: 'ap-cfg' })); } catch (e) { $('ap-st').textContent = e.message; } };
  window.apSave = async function () {
    const ids = ($('ap-ids').value || '').split(/[\s,]+/).filter(Boolean), off = {};
    document.querySelectorAll('#ap-kinds input[data-ak]').forEach(c => { if (!c.checked) off[c.dataset.ak] = true; });
    try { apPaint(await acCall({ action: 'ap-cfg', notify: ids, off })); toast('어드민 알림 설정을 저장했어요'); } catch (e) { toast(e.message); }
  };
  window.apTest = async function () { try { const j = await acCall({ action: 'ap-test' }); toast('🔔 테스트 알림을 보냈어요 (' + j.sent + '대)'); } catch (e) { toast(e.message); } };
  window.crRender = function () {
    const el = $('cr-list'), fl = $('cr-filt'); if (!el) return;
    const cnt = { open: 0, new: 0, doing: 0, done: 0, hold: 0, all: CR.items.length };
    CR.items.forEach(x => { cnt[x.st] = (cnt[x.st] || 0) + 1; if (x.st === 'new' || x.st === 'doing') cnt.open++; });
    fl.innerHTML = [['open', '처리할 것'], ['new', '새 의뢰'], ['doing', '진행 중'], ['done', '완료'], ['hold', '보류'], ['all', '전체']].map(f => '<button class="' + (CR.f === f[0] ? 'on' : '') + '" onclick="crFilter(\'' + f[0] + '\')">' + f[1] + ' ' + (cnt[f[0]] || 0) + '</button>').join('');
    const q = ($('cr-q').value || '').trim().toLowerCase();
    const list = CR.items.filter(x => CR.f === 'all' || (CR.f === 'open' ? (x.st === 'new' || x.st === 'doing') : x.st === CR.f))
      .filter(x => !q || [x.comm, x.contact, x.msg, x.targets, x.no, x.memo].join(' ').toLowerCase().indexOf(q) >= 0);
    if (!list.length) { el.innerHTML = '<div class="ac-empty">' + (CR.items.length ? '해당하는 의뢰가 없어요' : '아직 들어온 의뢰가 없어요') + '</div>'; return; }
    el.innerHTML = list.map(x => '<div class="cr-card ' + (x.st || '') + '">' +
      '<div class="cr-top"><span class="cr-no">' + esc(x.no || '') + '</span><b>' + esc(x.comm) + '</b>' + (x.types || []).map(t => '<span class="cr-ty">' + (CR_TY[t] || esc(t)) + '</span>').join('') +
        '<small style="margin-left:auto;color:var(--text-muted)">' + new Date(x.at).toLocaleString('ko-KR') + '</small></div>' +
      '<div style="font-size:13px">💬 연락처 <b>' + esc(x.contact) + '</b> <button class="btn-sm" onclick="crCopy(\'' + x.id + '\')">복사</button></div>' +
      '<div class="cr-msg">' + esc(x.msg) + '</div>' +
      (x.targets ? '<div><small style="color:var(--text-muted)">대상 계정</small><div class="cr-tg">' + esc(x.targets) + '</div></div>' : '') +
      '<div class="cr-act"><select class="form-input" style="width:auto" onchange="crSet(\'' + x.id + '\', this.value)">' + Object.keys(CR_ST).map(k => '<option value="' + k + '"' + (x.st === k ? ' selected' : '') + '>' + CR_ST[k] + '</option>').join('') + '</select>' +
        '<textarea class="form-input" id="crm-' + x.id + '" placeholder="관리자 메모 (의뢰한 사람에게는 안 보여요)">' + esc(x.memo || '') + '</textarea>' +
        '<button class="btn-sm" onclick="crMemo(\'' + x.id + '\')">메모 저장</button><button class="btn-sm" onclick="crDel(\'' + x.id + '\')">🗑️</button></div>' +
      (x.upAt ? '<small style="color:var(--text-muted)">' + new Date(x.upAt).toLocaleString('ko-KR') + ' · ' + esc(x.upBy || '') + ' 수정</small>' : '') +
      '</div>').join('');
  };
  const crOf = id => CR.items.find(x => x.id === id);
  window.crCopy = async function (id) { const x = crOf(id); try { await navigator.clipboard.writeText(x.contact); toast('연락처를 복사했어요'); } catch (e) { toast(x.contact); } };
  window.crSet = async function (id, st) { try { await acCall({ action: 'cr-set', id, st }); const x = crOf(id); if (x) { x.st = st; x.upAt = Date.now(); } crBadge(); crRender(); toast('상태를 바꿨어요'); } catch (e) { toast(e.message); } };
  window.crMemo = async function (id) { const v = $('crm-' + id).value; try { await acCall({ action: 'cr-set', id, memo: v }); const x = crOf(id); if (x) x.memo = v; toast('메모를 저장했어요'); } catch (e) { toast(e.message); } };
  window.crDel = async function (id) { if (!confirm('이 의뢰를 지울까요?')) return; try { await acCall({ action: 'cr-del', id }); CR.items = CR.items.filter(x => x.id !== id); crBadge(); crRender(); } catch (e) { toast(e.message); } };

  window.altInit = function () {
    if (!ALT._listed) { ALT._listed = true; altList(); try { pcList(); } catch (e) {} }
    if ($('alt-main').value) return;
    try { const l = JSON.parse(localStorage.getItem('adm_alt_last') || 'null'); if (l) { $('alt-main').value = l.m || ''; $('alt-sus').value = (l.s || []).join('\n'); } } catch (e) {}
  };
  // ══ 🔎 삭제된 계정 PUUID 찾기 ══
  //   같이 게임했던 계정의 전적(모든 모드 · 사용자 설정 게임 포함)에서 함께 플레이한 사람들의 PUUID 와 '그 판 당시 이름'을 모아요.
  //   그다음 라이엇에 지금도 있는 계정인지 물어서, 없으면(404) 삭제된 계정으로 표시해요.
  const FD = { run: 0, rows: [], q: '' };
  window.ALT_FD = FD;
  function fprog(t, done, total, wait) {
    const el = $('fd-prog'); if (!el) return; el.style.display = 'block';
    el.innerHTML = '<div class="ac-prog-t"><span>' + E(t) + '</span><b>' + (total ? done + ' / ' + total : '') + '</b></div><div class="ac-bar"><i style="width:' + (total ? Math.round(done / total * 100) : 5) + '%"></i></div>' + (wait ? '<div class="ac-prog-w">라이엇 API 호출 한도에 걸려서 ' + wait + '초 기다리는 중이에요…</div>' : '');
  }
  async function fwait(run, s, label, d, t) { for (; s > 0; s--) { if (run !== FD.run) return false; fprog(label, d, t, s); await sleep(1000); } return true; }
  const norm = x => String(x || '').toLowerCase().replace(/\s+/g, '');
  window.fdStart = async function () {
    const src = $('fd-src').value.trim();
    if (!src || (src.indexOf('#') < 1 && !isPuuid(src))) return toast('같이 게임했던 계정을 닉네임#태그 또는 PUUID 로 넣어 주세요', 'err');
    const count = parseInt($('fd-count').value, 10) || 100;
    const run = ++FD.run;
    $('fd-go').disabled = true; $('fd-stop').style.display = ''; $('fd-out').innerHTML = '';
    try {
      let acc;
      for (;;) { try { acc = await acCall(Object.assign({ action: 'lookup', count, all: true }, isPuuid(src) ? { puuid: src } : { riotId: src })); break; }
        catch (e) { if (!e.retry) throw e; if (!(await fwait(run, e.retry, '계정 찾는 중…', 0, 0))) return; } }
      const me = acc.account.puuid, ids = acc.ids.slice(), got = [];
      let queue = ids.slice();
      while (queue.length) {
        if (run !== FD.run) return;
        const batch = queue.splice(0, 10);
        fprog('함께한 사람 명단 모으는 중…', got.length, ids.length);
        let j;
        try { j = await acCall({ action: 'roster', ids: batch }); }
        catch (e) { if (e.retry) { queue = batch.concat(queue); if (!(await fwait(run, e.retry, '명단 모으는 중…', got.length, ids.length))) return; continue; } throw e; }
        (j.items || []).forEach(g => got.push(g));
        if (j.pending && j.pending.length) { queue = j.pending.concat(queue); if (!(await fwait(run, j.retryAfter || 10, '명단 모으는 중…', got.length, ids.length))) return; }
      }
      // 사람별로 모으기
      const by = {};
      got.forEach(g => {
        const mine = (g.ps || []).find(x => x.p === me); const myTeam = mine ? mine.t : null;
        (g.ps || []).forEach(x => {
          if (!x.p || x.p === me || /^BOT/i.test(x.p) || x.p.length < 40) return;
          const r = by[x.p] = by[x.p] || { p: x.p, n: 0, ally: 0, foe: 0, first: g.t, last: g.t, names: {}, champs: {}, custom: 0 };
          r.n++; if (myTeam != null && x.t === myTeam) r.ally++; else r.foe++;
          if (g.q === 0) r.custom++;
          r.first = Math.min(r.first, g.t); r.last = Math.max(r.last, g.t);
          const nm = x.n ? x.n + (x.g ? '#' + x.g : '') : '';
          if (nm) { const o = r.names[nm] = r.names[nm] || { c: 0, t: 0 }; o.c++; o.t = Math.max(o.t, g.t); }
          if (x.c) r.champs[x.c] = (r.champs[x.c] || 0) + 1;
        });
      });
      FD.src = acc; FD.games = got.length;
      FD.rows = Object.values(by).sort((a, b) => b.n - a.n || b.last - a.last);
      $('fd-prog').style.display = 'none';
      fdRender();
      // 자주 함께한 사람부터 + 이름 검색에 맞는 사람은 먼저 지금 상태 확인
      await fdCheck(run, fdTargets(30));
    } catch (e) { fprog('실패: ' + e.message, 0, 0); toast(e.message, 'err'); }
    finally { if (run === FD.run) { $('fd-go').disabled = false; $('fd-stop').style.display = 'none'; } }
  };
  window.fdStop = function () { FD.run++; $('fd-go').disabled = false; $('fd-stop').style.display = 'none'; const el = $('fd-prog'); if (el && el.style.display !== 'none') fprog('중지했어요', 0, 0); };
  function fdMatch(r, q) { if (!q) return true; return Object.keys(r.names).some(n => norm(n).indexOf(q) >= 0) || norm(r.p).indexOf(q) === 0 || (r.cur && norm(r.cur).indexOf(q) >= 0); }
  function fdFiltered() {
    const q = norm($('fd-q').value), onlyGone = $('fd-gone').checked;
    return FD.rows.filter(r => fdMatch(r, q) && (!onlyGone || r.st === 'gone'));
  }
  function fdTargets(n) { return fdFiltered().filter(r => !r.st || r.st === 'err').slice(0, n).map(r => r.p); }
  async function fdCheck(run, pus) {
    let queue = pus.slice(), done = 0;
    while (queue.length) {
      if (run !== FD.run) return;
      const batch = queue.splice(0, 15);
      let j;
      try { j = await acCall({ action: 'alive', puuids: batch }); }
      catch (e) { if (e.retry) { queue = batch.concat(queue); for (let s = e.retry; s > 0; s--) { if (run !== FD.run) return; await sleep(1000); } continue; } toast(e.message, 'err'); return; }
      (j.items || []).forEach(x => { const r = FD.rows.find(y => y.p === x.p); if (r) { r.st = x.st; r.cur = x.n ? x.n + '#' + x.g : ''; } });
      done += (j.items || []).length;
      if (j.pending && j.pending.length) { queue = j.pending.concat(queue); for (let s = j.retryAfter || 10; s > 0; s--) { if (run !== FD.run) return; await sleep(1000); } }
      fdRender();
    }
  }
  window.fdCheckMore = async function () {
    const t = fdTargets(60); if (!t.length) return toast('지금 목록에서 확인할 사람이 없어요');
    const run = FD.run; const b = $('fd-more'); if (b) { b.disabled = true; b.textContent = '⏳ 확인 중…'; }
    await fdCheck(run, t);
    if (b) { b.disabled = false; }
    fdRender();
  };
  window.fdRender = function () {
    const out = $('fd-out'); if (!out || !FD.src) return;
    const rows = fdFiltered(), shown = rows.slice(0, 200);
    const gone = FD.rows.filter(r => r.st === 'gone').length, unchecked = rows.filter(r => !r.st).length;
    const st = r => r.st === 'gone' ? '<span class="fd-st gone">삭제된 계정</span>' : r.st === 'alive' ? '<span class="fd-st alive">있음</span><small>' + E(r.cur || '') + '</small>' : r.st === 'err' ? '<span class="fd-st">확인 실패</span>' : '<span class="fd-st">확인 전</span>';
    const names = r => { const ks = Object.keys(r.names).sort((a, b) => r.names[b].t - r.names[a].t); return ks.length ? ks.slice(0, 3).map((k, i) => i ? '<small>' + E(k) + '</small>' : '<b>' + E(k) + '</b>').join('') : '<b class="fd-noname">(이름 기록 없음)</b>'; };
    const top = o => Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, 3).map(k => acChampIcon(k, 18)).join('');
    out.innerHTML = '<div class="fd-sum">' + E((FD.src.account.name || '') + (FD.src.account.tag ? '#' + FD.src.account.tag : '')) + ' 의 ' + FD.games + '판에서 함께한 사람 <b>' + FD.rows.length + '명</b> · 삭제된 계정 <b class="fd-g">' + gone + '명</b>' +
      (unchecked ? ' · <button class="btn-sm" id="fd-more" onclick="fdCheckMore()">이 목록에서 확인 안 한 ' + Math.min(60, unchecked) + '명 상태 확인</button>' : '') + '</div>' +
      (rows.length ? '<div class="fd-tbl-w"><table class="fd-tbl"><thead><tr><th>그 판 당시 이름</th><th>함께한 판</th><th>마지막</th><th>챔피언</th><th>지금 상태</th><th></th></tr></thead><tbody>' +
        shown.map(r => '<tr class="' + (r.st === 'gone' ? 'is-gone' : '') + '"><td class="fd-nm">' + names(r) + '<code title="' + E(r.p) + '">' + E(shortPu(r.p)) + '</code></td>' +
          '<td>' + r.n + '판<small>같은 팀 ' + r.ally + ' · 상대 ' + r.foe + (r.custom ? ' · 사용자 설정 ' + r.custom : '') + '</small></td>' +
          '<td>' + acFmtT(r.last).split(' ')[0] + '<small>처음 ' + acFmtT(r.first).split(' ')[0] + '</small></td><td>' + top(r.champs) + '</td><td>' + st(r) + '</td>' +
          '<td class="fd-act"><button class="btn-sm" onclick="fdCopy(\'' + r.p + '\')">PUUID 복사</button><button class="btn-sm btn-gold" onclick="fdUse(\'' + r.p + '\',\'sus\')">의심 계정에</button><button class="btn-sm" onclick="fdUse(\'' + r.p + '\',\'main\')">본계로</button></td></tr>').join('') +
        '</tbody></table></div>' + (rows.length > shown.length ? '<div class="ac-note">' + rows.length + '명 중 200명까지 보여요. 이름으로 좁혀 보세요.</div>' : '')
        : '<div class="ac-empty">조건에 맞는 사람이 없어요</div>');
  };
  window.fdCopy = function (p) { (navigator.clipboard ? navigator.clipboard.writeText(p) : Promise.reject()).then(() => toast('PUUID 를 복사했어요')).catch(() => prompt('PUUID', p)); };
  window.fdUse = function (p, where) {
    if (where === 'main') $('alt-main').value = p;
    else { const cur = $('alt-sus').value.split(/\n/).map(x => x.trim()).filter(Boolean); if (cur.indexOf(p) < 0) cur.push(p); $('alt-sus').value = cur.slice(0, 5).join('\n'); if (cur.length > 5) toast('의심 계정은 5개까지라 앞의 5개만 넣었어요', 'err'); }
    toast(where === 'main' ? '본계 칸에 넣었어요' : '의심 계정 칸에 넣었어요');
    $('alt-main').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  // 테스트 · 디버그용
  window._altCompare = compare; window._altPrep = prep;
})();
