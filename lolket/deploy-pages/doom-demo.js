// ══ 멸망전 체험 모드 (가이드 전용) ══
//   doom?demo=admin|captain|newcap|player|guest&seed=empty|teams|scrims|mine|rejected
//   실제 서버 대신 이 파일의 가짜 데이터로 움직이고, 디스코드에서 일어날 일(포스트 · DM · 스레드)은
//   가이드 페이지에 postMessage 로 알려 줘요. 진짜 디스코드 · DB 에는 아무것도 보내지 않아요.
(function () {
  var q = new URLSearchParams(location.search);
  var ROLE = q.get('demo') || 'admin', SEED = q.get('seed') || 'teams';
  var LANES = ['top', 'jg', 'mid', 'bot', 'sup'];
  var KO = { top: '탑', jg: '정글', mid: '미드', bot: '원딜', sup: '서폿' };
  var EN = { top: 'TOP', jg: 'JGL', mid: 'MID', bot: 'BOT', sup: 'SUP' };
  var clone = function (x) { return JSON.parse(JSON.stringify(x)); };
  var r2 = function (n) { return Math.round((Number(n) || 0) * 100) / 100; };
  var now = Date.now(), H = 3600000, D = 86400000;
  window.confirm = function () { return true; };   // 체험 중에는 확인 창 없이 바로 진행

  // ── 점수표 (화면의 티어 보정 미리보기와 같은 규칙) ──
  var TABLE = [];
  [[0, 199, 40], [200, 399, 42], [400, 699, 44], [700, 999, 46], [1000, 9999, 48]].forEach(function (r) { TABLE.push({ tier: 'MASTER+', minLp: r[0], maxLp: r[1], top: r[2], jg: r[2] + 0.5, mid: r[2] + 1, bot: r[2], sup: r[2] - 1 }); });
  [['DIAMOND', 37], ['EMERALD', 32], ['PLATINUM', 27], ['GOLD', 22]].forEach(function (t) { [1, 2, 3, 4].forEach(function (d) { var b = t[1] - (d - 1); TABLE.push({ tier: t[0], div: d, top: b, jg: b + 0.5, mid: b + 1, bot: b, sup: b - 1 }); }); });
  var HIGH = ['MASTER', 'GRANDMASTER', 'CHALLENGER'], TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER', 'DIAMOND', 'EMERALD', 'PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'IRON'];
  function parseTier(s) {
    s = String(s || '').toUpperCase().trim(); if (!s) return null;
    var p = s.split(/\s+/); if (TIERS.indexOf(p[0]) < 0) return null;
    var DV = { I: 1, II: 2, III: 3, IV: 4 }, m = s.match(/(\d+)\s*LP/);
    return { base: p[0], div: p[1] && DV[p[1]] ? DV[p[1]] : 4, lp: m ? parseInt(m[1], 10) : 0 };
  }
  function scoreOf(tier, l) {
    var ti = parseTier(tier); if (!ti) return null;
    var row = HIGH.indexOf(ti.base) >= 0 ? TABLE.find(function (r) { return r.tier === 'MASTER+' && ti.lp >= r.minLp && ti.lp <= r.maxLp; })
      : (TABLE.find(function (r) { return r.tier === ti.base && r.div === ti.div; }) || TABLE.filter(function (r) { return r.tier === 'GOLD'; }).pop());
    return row ? r2(row[l]) : null;
  }

  // ── 가짜 커뮤니티 멤버 ──
  var NAMES = ['하늘바람', '루나틱', '쿠키몬', '데스노트', '블루문', '레드썬', '은하수', '새벽별', '검은고양이', '붉은여우', '청룡', '백호', '현무', '주작', '태풍의눈',
    '폭풍전야', '미드장인', '정글러버', '원딜왕', '서폿요정', '탑신병자', '칼바람', '칼날비', '달빛기사', '별빛소녀', '초코칩', '바닐라', '민트초코', '라떼', '에스프레소'];
  var TIERLIST = ['MASTER 320LP', 'DIAMOND I', 'DIAMOND II', 'EMERALD I', 'DIAMOND III', 'EMERALD II', 'MASTER 120LP', 'DIAMOND IV', 'EMERALD III', 'PLATINUM I'];
  var POOL = NAMES.map(function (n, i) {
    var dcOn = i % 7 !== 5, tier = TIERLIST[i % TIERLIST.length], sc = {};
    LANES.forEach(function (l) { sc[l] = scoreOf(tier, l); });
    return { did: dcOn ? String(900000 + i) : 'dl:demo' + i, dc: dcOn, name: n, tag: 'KR' + (1 + i % 3), dlPuuid: 'demo' + i, riotPuuid: dcOn ? 'rp' + i : null,
      mainLane: dcOn ? LANES[i % 5] : '', subLanes: [], discordName: dcOn ? n.toLowerCase() : '', tier: tier, src: i % 4 === 0 ? 'temp' : 'peak', scores: sc };
  });
  var VIPS = [];
  function P(name) { return POOL.find(function (p) { return p.name === name; }); }
  function mem(p, l) { return { did: p.did, dc: p.dc, name: p.name, tag: p.tag, dlPuuid: p.dlPuuid, tier: p.tier, src: p.src, score: p.scores[l] }; }
  function mkTeam(id, name, color, cap, names, st, extra) {
    var members = {}, tot = 0;
    LANES.forEach(function (l, i) { members[l] = mem(P(names[i]), l); tot += members[l].score || 0; });
    var c = P(cap);
    return Object.assign({ id: id, name: name, color: color, captain: { did: c.did, name: c.name }, members: members, base: r2(tot), bonus: 0, bonusNote: '', memo: '', total: r2(tot), status: st, createdAt: now - 5 * D }, extra || {});
  }

  // ── 시나리오 ──
  var USERS = { admin: { did: '800001', name: '운영자' }, captain: P('하늘바람'), newcap: P('청룡'), player: P('은하수'), guest: P('은하수') };
  var st = { dooms: {}, teams: {}, scrims: {}, logged: ROLE !== 'guest' };
  var ROLES = [{ id: 'r1', name: '팀장', color: 0xE2BE6A }, { id: 'r2', name: '멸망전 참가자', color: 0x5865F2 }, { id: 'r3', name: '운영진', color: 0xE06C75 }];
  var CHANNELS = [{ id: 'c1', name: '스크림-모집' }, { id: 'c2', name: '내전-공지' }], TEXTS = [{ id: 't1', name: '스크림-매칭' }, { id: 't2', name: '일반' }];
  function baseDoom(status) {
    return { id: 'd1', name: '겨울 멸망전', desc: '12월 한 달 동안 진행하는 멸망전이에요.\n팀 합계 점수 200점 이하 · 매주 토요일 본선', startDate: '2026-12-01', endDate: '2026-12-31',
      status: status, appTerms: ['매주 토요일 저녁 9시 본선에 참여할 수 있어요', '디스코드 음성 채널에 들어올 수 있어요', '팀이 정해지면 끝까지 함께해요 (중도 이탈 금지)'], entryTerms: '1. 참가비 1만 원을 본선 전날까지 입금해 주세요.\n2. 최종 출전이 확정되면 팀원을 바꿀 수 없어요.\n3. 본선 당일 10분 이상 지각하면 몰수패예요.\n4. 비매너 · 대리 적발 시 실격 처리돼요.', scrimRoleIds: ['r1'], scrimRoleNames: ['팀장'], scrimChannelId: 'c1', scrimChannelName: '스크림-모집', matchChannelId: 't1', matchChannelName: '스크림-매칭', voiceCategoryId: 'k1', voiceCategoryName: '멸망전 팀 음성', scrimVoiceCategoryId: 'k2', scrimVoiceCategoryName: '음성 채널', createdAt: now - 7 * D };
  }
  var T = {};
  function seedTeams(withPending) {
    T.blue = mkTeam('tb', '블루 드래곤', '#4FA8FF', '하늘바람', ['하늘바람', '블루문', '미드장인', '원딜왕', '서폿요정'], 'approved');
    T.red = mkTeam('tr', '레드 피닉스', '#FF6B7A', '루나틱', ['탑신병자', '루나틱', '레드썬', '붉은여우', '별빛소녀'], 'approved');
    T.green = mkTeam('tg', '그린 터틀', '#3CE085', '쿠키몬', ['현무', '새벽별', '쿠키몬', '칼날비', '초코칩'], withPending ? 'pending' : 'approved',
      withPending ? { memo: '정글 새벽별 최고티어가 실제로는 다이아1이에요.\n특수룰로 서폿 +2점 받기로 했어요.' } : {});
    T.purple = mkTeam('tp', '퍼플 레인', '#B07CF0', '데스노트', ['태풍의눈', '데스노트', '달빛기사', '칼바람', '바닐라'], withPending ? 'pending' : 'approved');
    st.teams.d1 = {}; [T.blue, T.red, T.green, T.purple].forEach(function (t) { st.teams.d1[t.id] = t; });
  }
  function scrimOf(id, team, name, startIn, subs, range) {
    var roster = {}, tot = 0;
    LANES.forEach(function (l) { var o = team.members[l], sd = subs && subs[l]; roster[l] = sd ? Object.assign(mem(P(sd), l), { sub: true, orig: o }) : clone(o); tot += roster[l].score || 0; });
    return { id: id, doomId: 'd1', name: name, desc: '3판 2선승 · 토너먼트 드래프트로 진행해요.', note: '정시 시작 · 디스코드 음성 필수', recruitStart: now - D, recruitEnd: now + 2 * D, startAt: now + startIn * D + 12 * H,
      minScore: range[0], maxScore: range[1], teamId: team.id, teamName: team.name, teamColor: team.color, captain: team.captain, roster: roster, base: r2(tot), bonus: 0, total: r2(tot),
      status: 'open', threadId: 'th_' + id, apps: { teams: {}, solo: {} }, createdAt: now - D };
  }
  function teamApp(team, subs) {
    var roster = {}, tot = 0;
    LANES.forEach(function (l) { var o = team.members[l], sd = subs && subs[l]; roster[l] = sd ? Object.assign(mem(P(sd), l), { sub: true, orig: o }) : clone(o); tot += roster[l].score || 0; });
    return { id: team.id, teamId: team.id, teamName: team.name, teamColor: team.color, captain: team.captain, roster: roster, base: r2(tot), bonus: 0, total: r2(tot), at: now - 3 * H };
  }
  function soloApp(name, l) { return Object.assign(mem(P(name), l), { at: now - 2 * H }); }
  if (SEED !== 'empty') {
    st.dooms.d1 = baseDoom(SEED === 'scrims' || SEED === 'mine' ? 'running' : 'open');
    if (q.get('st')) st.dooms.d1.status = q.get('st');   // 체험: 상태 지정 (예: confirmed)
    seedTeams(SEED === 'teams');
    if (q.get('st')) Object.values(st.teams.d1 || {}).forEach(function (t) { if ((t.status || 'approved') === 'approved') t.entry = 'confirmed'; });   // 체험: 팀 확정 단계면 수락된 팀을 최종 출전 확정으로
    if (SEED === 'info') st.dooms.d1.info = {
      schedule: [{ when: '11/26 ~ 12/4', what: '팀 구성 기간' }, { when: '12/4 23:59까지', what: '팀 명단 제출', note: '16팀 선착순 · 계정 인증도 12/4까지 함께 완료' }, { when: '12/5 ~ 12/11 | 12/14 ~ 12/18', what: '스크림 기간' },
        { when: '12/12', what: '16강', main: true }, { when: '12/13', what: '8강', main: true }, { when: '12/19', what: '4강', main: true }, { when: '12/20', what: '결승', main: true }],
      mainTime: '21시', scheduleNote: '경기는 무조건 21시에 시작해요.\n※ 경기 일정은 팀 수에 따라 변경될 수 있으며, 시간은 동일합니다.',
      prizes: [{ rank: 1, label: '우승', amount: '100만원' }, { rank: 2, label: '준우승', amount: '40만원' }, { rank: 0, label: '⚙️ 운영비', amount: '20만원', note: '경매내전 상품으로 사용' }], prizeNote: '16팀 기준 · 팀 수에 따라 변동',
      rules: ['팀원 5명 + 교체 인원 모두 디스코드 서버에 들어와 있어야 해요', '12/4까지 계정 인증을 마쳐야 해요', '팀 합계 점수가 제한을 넘으면 참가할 수 없어요'],
      sponsors: [{ target: '우승팀', item: '스킨 1350원씩 지급', cond: '팀원 전원', by: '벡스와럭스' }, { target: '우승팀', item: '맥도날드 빅맥세트', cond: '팀원 전원', by: '김태환' }, { target: '우승팀', item: '배민 3만원', cond: '랜덤 1인', anon: true },
        { target: '준우승팀', item: '편의점 3000원 쿠폰', by: '현냥' }, { target: '준우승팀', item: '1350원 스킨', cond: '마지막 판 딥롤 기준 ACE', by: '빠 더' }] };
    if (SEED === 'entry') { st.teams.d1.tr.entry = 'requested'; st.teams.d1.tr.entryReqAt = now - H; st.teams.d1.tg.entry = 'requested'; st.teams.d1.tg.entryReqAt = now - 2 * H; }
    if (SEED === 'rejected') { var mine = mkTeam('tm', '골드 타이거', '#E8C26A', '청룡', ['청룡', '백호', '주작', '정글러버', '민트초코'], 'rejected', { rejectReason: '팀 합계 점수가 200점을 넘어요. 한 명을 바꿔서 다시 신청해 주세요.' }); st.teams.d1.tm = mine; }
    if (SEED === 'scrims' || SEED === 'mine') {
      st.scrims.d1 = {};
      var s1 = scrimOf('s1', T.red, '금요일 밤 스크림', 3, null, [165, 185]);
      s1.apps.teams.tg = teamApp(T.green, null);
      [['폭풍전야', 'top'], ['정글러버', 'jg'], ['라떼', 'mid'], ['에스프레소', 'bot'], ['민트초코', 'sup'], ['검은고양이', 'jg']].forEach(function (x) { (s1.apps.solo[x[1]] = s1.apps.solo[x[1]] || {})[P(x[0]).did] = soloApp(x[0], x[1]); });
      st.scrims.d1.s1 = s1;
      if (SEED === 'mine') {
        var s2 = scrimOf('s2', T.blue, '블루 드래곤 연습 스크림', 2, { mid: '백호' }, [160, 200]);
        s2.apps.teams.tp = teamApp(T.purple, { bot: '칼날비' });
        [['폭풍전야', 'top'], ['청룡', 'top'], ['정글러버', 'jg'], ['검은고양이', 'jg'], ['라떼', 'mid'], ['에스프레소', 'bot'], ['주작', 'bot'], ['민트초코', 'sup']].forEach(function (x) { (s2.apps.solo[x[1]] = s2.apps.solo[x[1]] || {})[P(x[0]).did] = soloApp(x[0], x[1]); });
        st.scrims.d1.s2 = s2;
      }
    }
  }
  var isAdmin = ROLE === 'admin';
  // ── 팀 확정 이후: 대진표 · 관전 라운지 (worker.js 와 같은 규칙) ──
  var NOLINK = q.get('nolink') === '1', LINKED = !NOLINK;
  // 자유 배치(flow) 대진: 칸마다 "어디서 오는 팀인지"(src)를 적어 두면 결과에 따라 실제 팀을 채워요
  //   src = { t:'team', id } 팀 직접 · { t:'win'|'lose', m: 경기ID } 그 경기 승자/패자 · { t:'box', b: 박스ID, k: 칸 번호 } · { t:'none' } 미정
  //   결과가 이미 나온 경기의 팀은 건드리지 않아요 (배팅 정산 보호)
  function flowResolve(br) {
    var M = {}, B = {};
    ((br && br.stages) || []).forEach(function (st) {
      if (!st) return;
      (st.rounds || []).forEach(function (r) { (r || []).forEach(function (m) { if (m && m.id) M[m.id] = m; }); });
      (st.matches || []).forEach(function (m) { if (m && m.id) M[m.id] = m; });
      (st.boxes || []).forEach(function (b) { if (b && b.id) B[b.id] = b; });
    });
    var val = function (s, d) {
      if (!s || d > 40) return null;
      if (s.t === 'team') return s.id || null;
      if (s.t === 'win' || s.t === 'lose') {
        var m = M[s.m]; if (!m || (m.winner !== 'a' && m.winner !== 'b')) return null;
        return m[s.t === 'win' ? m.winner : (m.winner === 'a' ? 'b' : 'a')] || null;
      }
      if (s.t === 'box') { var b = B[s.b]; return b ? val((b.slots || [])[s.k], d + 1) : null; }
      return null;
    };
    for (var pass = 0; pass < 16; pass++) {
      var ch = false;
      Object.keys(M).forEach(function (id) {
        var m = M[id]; if (!m.src || m.winner) return;
        ['a', 'b'].forEach(function (k) { var v = val(m.src[k], 0); if ((m[k] || null) !== v) { m[k] = v; ch = true; } });
      });
      if (!ch) break;
    }
    Object.keys(B).forEach(function (id) { var b = B[id]; b.teams = (b.slots || []).map(function (s) { return val(s, 0) || 0; }); });
    return br;
  }
  var LG = { bracket: { stages: [] }, wallets: {}, bets: {}, log: {}, cheers: [], picks: {}, preds: {} };
  // 다른 관전객들 (체험용)
  [['900003', '쿠키몬', 4200], ['900010', '청룡', 15800], ['900011', '백호', 9100], ['900012', '현무', 12300], ['900015', '미드장인', 6600]].forEach(function (x) { LG.wallets[x[0]] = { name: x[1], tag: 'KR1', bal: x[2], joinedAt: now, won: 0, lost: 0 }; });
  function lgAll() { var out = []; LG.bracket.stages.forEach(function (st) { (st.rounds || []).forEach(function (r, ri) { r.forEach(function (m, mi) { out.push({ m: m, st: st, ri: ri, mi: mi }); }); }); (st.matches || []).forEach(function (m, mi) { out.push({ m: m, st: st, ri: -1, mi: mi }); }); }); return out; }
  function lgSettle(mid, w) {
    var bs = LG.bets[mid] || {}; if (bs._settled) return bs._settled;
    var L = Object.keys(bs).filter(function (k) { return k !== '_settled'; }).map(function (k) { return [k, bs[k]]; });
    var pa = 0, pb = 0; L.forEach(function (x) { if (x[1].side === 'a') pa += x[1].amt; else pb += x[1].amt; });
    var T = pa + pb, pw = w === 'a' ? pa : pb;
    L.forEach(function (x) { var wl = LG.wallets[x[0]]; if (!wl) return; var pay = pw === 0 ? x[1].amt : x[1].side === w ? Math.floor(x[1].amt * T / pw) : 0; wl.bal += pay; if (pay > x[1].amt) wl.won += pay - x[1].amt; if (!pay) wl.lost += x[1].amt; });
    bs._settled = { at: Date.now(), winner: w, pa: pa, pb: pb }; LG.bets[mid] = bs; return bs._settled;
  }
  function lgSeedBets(m) {   // 다른 사람들이 걸어 둔 것처럼
    if (LG.bets[m.id]) return; var b = {};
    b['900003'] = { side: 'a', amt: 1500, name: '쿠키몬' }; b['900010'] = { side: 'a', amt: 4000, name: '청룡' }; b['900011'] = { side: 'b', amt: 1200, name: '백호' };
    LG.bets[m.id] = b;
  }
  function me() { return st.logged ? USERS[ROLE] : null; }

  // ── 디스코드 쪽 소식 (가이드 페이지가 받아서 디스코드 화면처럼 그려요) ──
  function emit(ev) { try { if (window.parent && window.parent !== window) window.parent.postMessage({ doomDemo: ev }, '*'); } catch (e) {} }
  function fmt(ms) { var d = new Date(ms), W = '일월화수목금토'; return (d.getMonth() + 1) + '.' + d.getDate() + '(' + W[d.getDay()] + ') ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function line(l, m) { return '`' + EN[l] + '` **' + m.name + '** · ' + (m.tier || '티어 없음') + ' · ' + m.score + '점' + (m.sub && m.orig ? ' 🔁 교체 (원래 ' + m.orig.name + ')' : ''); }
  function post(s) {
    var d = st.dooms.d1, L = [];
    L.push('⚔️ **' + s.name + '** · ' + d.name + ' · **' + (s.status === 'ended' ? '🏁 종료' : s.status === 'matched' ? '✅ 성사' : '🟢 모집 중') + '**');
    L.push('🛡️ **' + s.teamName + '** (' + s.total + '점) · 팀장 ' + s.captain.name);
    L.push('⏰ 시작: **' + fmt(s.startAt) + '**');
    if (s.minScore !== '' || s.maxScore !== '') L.push('🎯 상대 합계 점수: ' + (s.minScore === '' ? '제한 없음' : s.minScore) + ' ~ ' + (s.maxScore === '' ? '제한 없음' : s.maxScore));
    if (s.note) L.push('⚠️ ' + s.note);
    L.push(''); LANES.forEach(function (l) { L.push(line(l, s.roster[l])); });
    if ((s.status === 'matched' || s.status === 'ended') && s.match) { L.push('', '✅ **성사 — ' + s.teamName + ' vs ' + s.match.name + '**'); LANES.forEach(function (l) { L.push(line(l, s.match.roster[l])); }); }
    else {
      var ts = Object.values(s.apps.teams || {}); L.push('', '👥 **팀 신청 ' + ts.length + '팀**'); ts.forEach(function (t) { L.push('• ' + t.teamName + ' (' + t.total + '점)'); });
      L.push('🙋 **개인 신청**'); LANES.forEach(function (l) { var xs = Object.values((s.apps.solo || {})[l] || {}); L.push('`' + EN[l] + '` ' + (xs.length ? xs.map(function (x) { return x.name + '(' + x.score + ')'; }).join(', ') : '—')); });
    }
    var closed = s.status !== 'open';
    return { kind: 'post', id: s.id, title: '⚔️ ' + s.name + ' · ' + s.teamName, content: L.join('\n'),
      buttons: [[{ label: '🎮 소환사 계정 등록', style: 2, id: 'register' }, { label: '👑 팀 스크림 신청(팀장전용)', style: 1, id: 'sc_team:' + s.id, disabled: closed }, { label: '🌐 웹에서 보기', style: 5, link: '#/d/d1/scrims/' + s.id }],
        LANES.map(function (l) { return { label: KO[l] + '(개인)', style: 3, id: 'sc_solo:' + s.id + ':' + l, disabled: closed }; }),
        [{ label: '❌ 개인 신청 취소', style: 4, id: 'sc_leave:' + s.id, disabled: closed }]] };
  }
  function emitPosts() { Object.values((st.scrims.d1) || {}).forEach(function (s) { emit(post(s)); }); }

  // ── 가짜 API (worker.js /doom 과 같은 모양으로 돌려줘요) ──
  function err(m) { var e = new Error(m); throw e; }
  function teamsOf(id) { return Object.values(st.teams[id] || {}); }
  function stOf(t) { return t.status || 'approved'; }
  function capOf(d) {
    var u = me(); if (!u) return { ok: false, team: null, reason: '디스코드 로그인이 필요해요' };
    var team = teamsOf(d.id).find(function (t) { return stOf(t) === 'approved' && t.captain && t.captain.did === u.did; }) || null;
    var roleOk = ROLE === 'captain' || ROLE === 'newcap';
    if (!roleOk) return { ok: false, team: team, reason: '팀장만 가능합니다' };
    if (!team) return { ok: false, team: null, reason: '팀장만 가능합니다 (이 멸망전에 수락된 내 팀이 없어요)' };
    return { ok: true, team: team, reason: '' };
  }
  function roster(team, subs) {
    var ro = {}, tot = 0, seen = {};
    LANES.forEach(function (l) { var o = team.members[l], sd = subs && subs[l]; var m = sd && sd !== o.did ? Object.assign(mem(POOL.find(function (p) { return p.did === sd; }), l), { sub: true, orig: clone(o) }) : clone(o); if (seen[m.did]) err(m.name + ' 님이 두 라인에 들어가 있어요'); seen[m.did] = 1; ro[l] = m; tot += m.score || 0; });
    var b = Number(team.bonus) || 0; return { roster: ro, base: r2(tot), bonus: b, total: r2(tot + b) };
  }
  function rangeErr(s, t) { if (s.minScore !== '' && s.minScore != null && t < s.minScore) return '합계 ' + t + '점이 최소 ' + s.minScore + '점보다 낮아요'; if (s.maxScore !== '' && s.maxScore != null && t > s.maxScore) return '합계 ' + t + '점이 최대 ' + s.maxScore + '점을 넘어요'; return ''; }
  var A = {
    list: function () { return { dooms: Object.values(st.dooms).map(function (d) { var ts = teamsOf(d.id); return Object.assign({}, d, { teamCount: ts.filter(function (t) { return stOf(t) === 'approved'; }).length, pendingCount: ts.filter(function (t) { return stOf(t) === 'pending'; }).length }); }), communityName: '데모 커뮤니티', isAdmin: isAdmin }; },
    get: function (b) { var d = st.dooms[b.doomId]; if (!d) err('없는 멸망전이에요'); var u = me(); return { doom: clone(d), teams: clone(teamsOf(d.id).filter(function (t) { return stOf(t) !== 'rejected' || isAdmin || (u && t.captain.did === u.did); })), isAdmin: isAdmin, isMaster: isAdmin }; },
    me: function (b) { var u = me(); if (!u) return { user: null }; var d = st.dooms[b.doomId]; var cap = d ? capOf(d) : null; return { user: { did: u.did, name: u.name }, profile: LINKED ? { name: u.name, tag: u.tag || '' } : null, canCreate: true, reason: '', isAdmin: isAdmin, scrim: cap ? { ok: cap.ok, teamId: cap.team ? cap.team.id : null, reason: cap.reason } : null }; },
    pool: function () { return { pool: clone(POOL), table: clone(TABLE) }; },
    'vip-list': function (b) { if (!isAdmin) err('마스터 관리자만 VIP 권한을 줄 수 있어요'); return { vips: VIPS.slice() }; },
    'vip-set': function (b) { if (!isAdmin) err('마스터 관리자만 VIP 권한을 줄 수 있어요'); VIPS = VIPS.filter(function (v) { return v.did !== b.did; }); if (b.on) VIPS.push({ did: b.did, name: b.name, at: Date.now() }); return { vips: VIPS.slice() }; },
    'link-summoner': function (b) { if (!me()) err('디스코드 로그인이 필요해요'); if (LINKED) err('이미 등록돼 있어요'); if (!b.name || !b.tag) err('닉네임#태그를 입력해 주세요'); if (!b.mainLane) err('주 라인을 골라 주세요'); LINKED = true; return { profile: { name: b.name, tag: b.tag } }; },
    'bracket-get': function () { return { bracket: clone(LG.bracket) }; },
    'bracket-save': function (b) {
      if (!isAdmin) err('관리자만 대진표를 편집할 수 있어요');
      var old = {}; lgAll().forEach(function (e) { old[e.m.id] = e.m; });
      var br = clone(b.bracket || { stages: [] });
      br.stages.forEach(function (st) { var fix = function (m) { var o = old[m.id] || {}; m.winner = o.winner || null; m.score = o.score || ''; }; (st.rounds || []).forEach(function (r) { r.forEach(fix); }); (st.matches || []).forEach(fix); });
      flowResolve(br); LG.bracket = br; lgAll().forEach(function (e) { if (e.m.a && e.m.b) lgSeedBets(e.m); }); return { bracket: clone(br) };
    },
    'match-result': function (b) {
      if (!isAdmin) err('관리자만 결과를 입력할 수 있어요');
      var e = lgAll().find(function (x) { return x.m.id === b.matchId; }); if (!e) err('없는 경기예요');
      var m = e.m, w = b.winner === 'a' || b.winner === 'b' ? b.winner : null, se = (LG.bets[m.id] || {})._settled;
      if (se && w !== se.winner) err('이미 배팅 정산이 끝난 경기라 승자를 바꿀 수 없어요');
      var prevW = m.winner ? m[m.winner] : null; m.winner = w; m.score = String(b.score || '');
      if (e.st.type === 'tournament' && e.ri >= 0) { var nr = e.st.rounds[e.ri + 1]; if (nr && nr[Math.floor(e.mi / 2)]) { var nx = nr[Math.floor(e.mi / 2)], sl = e.mi % 2 ? 'b' : 'a'; if (!nx.winner && (!nx[sl] || nx[sl] === prevW)) nx[sl] = w ? m[w] : null; } }
      flowResolve(LG.bracket); lgAll().forEach(function (x) { if (x.m.a && x.m.b) lgSeedBets(x.m); });
      return { bracket: clone(LG.bracket), settled: w ? lgSettle(m.id, w) : null };
    },
    lounge: function (b) {
      var u = me(), d = st.dooms[b.doomId], did = u ? u.did : '';
      var wl = Object.keys(LG.wallets).map(function (k) { var w = LG.wallets[k]; return { did: k, name: w.name, tag: w.tag, bal: w.bal, won: w.won, lost: w.lost }; });
      var pools = {}; Object.keys(LG.bets).forEach(function (mid) { var bs = LG.bets[mid], pa = 0, pb = 0, na = 0, nb = 0, mine = null; Object.keys(bs).forEach(function (k) { if (k === '_settled') return; var v = bs[k]; if (v.side === 'a') { pa += v.amt; na++; } else { pb += v.amt; nb++; } if (k === did) mine = { side: v.side, amt: v.amt }; }); pools[mid] = { pa: pa, pb: pb, na: na, nb: nb, mine: mine, settled: bs._settled || null }; });
      var staked = 0; Object.keys(pools).forEach(function (k) { var p = pools[k]; if (p.mine && !p.settled) staked += p.mine.amt; });
      var tally = {}, cc = {}; Object.keys(LG.preds).forEach(function (k) { tally[LG.preds[k]] = (tally[LG.preds[k]] || 0) + 1; }); Object.keys(LG.picks).forEach(function (k) { cc[LG.picks[k]] = (cc[LG.picks[k]] || 0) + 1; });
      var started = lgAll().some(function (e) { return e.m.at && e.m.at <= Date.now(); }), myW = LG.wallets[did];
      return { linked: !!u && LINKED, user: u ? { did: u.did, name: u.name } : null, profile: u && LINKED ? { name: u.name, tag: u.tag || '' } : null, betStart: d.betStart != null ? +d.betStart : 10000,
        wallet: myW ? { bal: myW.bal, won: myW.won, lost: myW.lost, staked: staked } : null,
        rank: wl.slice().sort(function (x, y) { return y.bal - x.bal; }).slice(0, 5).map(function (x) { return { name: x.name, bal: x.bal, me: x.did === did }; }),
        pools: pools, bracket: clone(LG.bracket), cheers: LG.cheers.slice(-80).map(function (c) { return { name: c.name, team: c.team, msg: c.msg, at: c.at, me: c.did === did }; }),
        myCheer: LG.picks[did] || null, cheerCount: cc, predict: { mine: LG.preds[did] || null, tally: tally, total: Object.keys(LG.preds).length, locked: started || d.status !== 'confirmed' },
        wallets: isAdmin ? wl.sort(function (x, y) { return y.bal - x.bal; }) : undefined, isMaster: isAdmin, isAdmin: isAdmin };
    },
    'bet-join': function (b) { var u = me(); if (!u || !LINKED) err('디스코드 로그인과 소환사 계정 등록이 필요해요'); if (!LG.wallets[u.did]) LG.wallets[u.did] = { name: u.name, tag: u.tag || '', bal: st.dooms[b.doomId].betStart != null ? +st.dooms[b.doomId].betStart : 10000, joinedAt: Date.now(), won: 0, lost: 0 }; return { wallet: clone(LG.wallets[u.did]) }; },
    'bet-place': function (b) {
      var u = me(); if (!u || !LINKED) err('디스코드 로그인과 소환사 계정 등록이 필요해요'); var w = LG.wallets[u.did]; if (!w) err('먼저 "배팅 참여하기"를 눌러 주세요');
      var e = lgAll().find(function (x) { return x.m.id === b.matchId; }); if (!e) err('없는 경기예요'); var m = e.m, amt = Math.floor(+b.amt);
      if (!m.a || !m.b) err('두 팀이 정해진 경기만 배팅할 수 있어요'); if (m.winner) err('이미 끝난 경기예요'); if (!m.at) err('경기 시작 시간이 정해지면 배팅할 수 있어요');
      if (Date.now() > m.at - 3 * H) err('배팅은 경기 시작 3시간 전까지만 할 수 있어요'); if (!(amt >= 1)) err('배팅 금액을 확인해 주세요'); if (amt > w.bal) err('보유 금액보다 많이 걸 수 없어요');
      var bs = LG.bets[m.id] = LG.bets[m.id] || {}, pv = bs[u.did]; if (pv && pv.side !== b.side) err('이미 다른 팀에 걸었어요. 같은 팀에만 더 걸 수 있어요');
      bs[u.did] = { side: b.side, amt: (pv ? pv.amt : 0) + amt, name: u.name, at: Date.now() }; w.bal -= amt;
      (LG.log[m.id] = LG.log[m.id] || []).push({ did: u.did, name: u.name, side: b.side, amt: amt, at: Date.now() }); return { wallet: clone(w) };
    },
    'bet-log': function (b) {
      var u = me(), bs = LG.bets[b.matchId] || {}, did = u ? u.did : '';
      var bet = Object.keys(bs).filter(function (k) { return k !== '_settled'; }).map(function (k) { var v = bs[k]; return { name: v.name, side: v.side, amt: v.amt, at: v.at || 0, me: k === did }; });
      var log = (LG.log[b.matchId] || []).map(function (x) { return { name: x.name, side: x.side, amt: x.amt, at: x.at, me: x.did === did }; });
      if (!log.length) log = bet.map(function (x, i) { return { name: x.name, side: x.side, amt: x.amt, at: x.at || Date.now() - (i + 1) * 1800000, me: x.me }; });
      return { log: log.sort(function (a, c) { return c.at - a.at; }), bettors: bet.sort(function (a, c) { return c.amt - a.amt; }) };
    },
    'cheer-pick': function (b) { var u = me(); if (!u || !LINKED) err('디스코드 로그인과 소환사 계정 등록이 필요해요'); LG.picks[u.did] = b.teamId; return { teamId: b.teamId }; },
    'cheer-send': function (b) { var u = me(); if (!u || !LINKED) err('디스코드 로그인과 소환사 계정 등록이 필요해요'); if (!LG.picks[u.did]) err('먼저 "팀 응원하기"로 응원할 팀을 골라 주세요'); var msg = String(b.msg || '').trim().slice(0, 120); if (!msg) err('응원 메시지를 입력해 주세요'); LG.cheers.push({ did: u.did, name: u.name, team: LG.picks[u.did], msg: msg, at: Date.now() }); return {}; },
    predict: function (b) { var u = me(); if (!u || !LINKED) err('디스코드 로그인과 소환사 계정 등록이 필요해요'); if (st.dooms[b.doomId].status !== 'confirmed' || lgAll().some(function (e) { return e.m.at && e.m.at <= Date.now(); })) err('첫 경기가 시작돼서 우승 팀 예측이 마감됐어요'); LG.preds[u.did] = b.teamId; return { teamId: b.teamId }; },
    'wallet-adjust': function (b) { if (!isAdmin) err('마스터 관리자만 조정할 수 있어요'); var w = LG.wallets[b.did]; if (!w) err('배팅에 참여하지 않은 사람이에요'); w.bal = Math.max(0, Math.round(+b.bal || 0)); return { wallet: clone(w) }; },
    'pool-add': function (b) {
      var same = POOL.find(function (p) { return p.dlPuuid === b.dlPuuid || (String(p.name).toLowerCase() === String(b.name).toLowerCase() && String(p.tag).toLowerCase() === String(b.tag).toLowerCase()); });
      if (same) return { member: clone(same), existed: true };
      var m = { did: 'dl:' + b.dlPuuid, dc: false, manual: true, name: b.name, tag: b.tag, dlPuuid: b.dlPuuid, riotPuuid: null, mainLane: '', subLanes: [], icon: null, discordName: '', tier: '', src: null, scores: {}, tried: true };
      POOL.push(m); return { member: clone(m) };
    },
    // 참가 신청서 (팀원 구하기)
    'apps-list': function (b) {
      if (!st.apps) {
        st.apps = {}; st.favs = {};
        [['폭풍전야', ['top', 'jg'], 0, '탑 정글 둘 다 자신 있어요! 저녁 9시 이후 가능'], ['미드장인', ['mid'], 2, '미드만 해요. 주말 풀참'], ['원딜왕', ['bot', 'mid'], 0, ''],
         ['서폿요정', ['sup'], 1.5, '이니시 서폿 장인 · 콜 잘 들어요'], ['검은고양이', ['jg'], 0, '정글 갱 좋아합니다'], ['하늘바람', ['top'], 0, '이미 팀장이지만 신청서도 써 봐요']].forEach(function (x, i) {
          var u = P(x[0]); if (!u || !u.dc) return;
          st.apps[u.did] = { did: u.did, name: u.name, tag: u.tag, dlPuuid: u.dlPuuid, dcName: u.discordName, avatar: null, tier: u.tier, lanes: x[1], adv: x[2], comment: x[3], at: Date.now() - (i + 1) * 3600e3, upAt: Date.now() - (i + 1) * 3600e3 };
        });
      }
      var u = me();
      var list = Object.values(st.apps).map(function (a) { var sc = {}; LANES.forEach(function (l) { sc[l] = scoreOf(a.tier, l); }); return Object.assign(clone(a), { scores: sc }); })
        .sort(function (x, y) { return (y.upAt || 0) - (x.upAt || 0); });
      return { apps: list, favs: u ? Object.keys((st.favs || {})[u.did] || {}) : [] };
    },
    'app-save': function (b) {
      var u = me();
      if (b.forDid && isAdmin) { var pp = POOL.find(function (x) { return x.did === b.forDid; }); if (!pp) throw new Error('커뮤니티에 등록된 소환사가 아니에요'); u = pp; }
      else { if (!u) throw new Error('디스코드 로그인이 필요해요'); var tm = (st.dooms[b.doomId] || {}).appTerms || []; if (tm.length && !((b.agreed || []).length === tm.length && b.agreed.every(Boolean))) throw new Error('참가 조건을 모두 확인해 주세요'); }
      if (!parseTier(b.tier)) throw new Error('최고 티어를 골라 주세요');
      var lanes = LANES.filter(function (l) { return (b.lanes || []).indexOf(l) >= 0; }); if (!lanes.length) throw new Error('희망 라인을 하나 이상 골라 주세요');
      var prev = (st.apps || {})[u.did];
      st.apps = st.apps || {};
      st.apps[u.did] = { did: u.did, byAdmin: !!(b.forDid && isAdmin) || null, name: u.name, tag: u.tag || '', dlPuuid: u.dlPuuid || null, dcName: u.discordName || u.name, avatar: null, tier: b.tier, lanes: lanes, adv: Math.max(-50, Math.min(50, Number(b.adv) || 0)), comment: String(b.comment || '').slice(0, 300), at: prev ? prev.at : Date.now(), upAt: Date.now() };
      return { app: clone(st.apps[u.did]) };
    },
    'app-delete': function (b) { var u = me(); var k = isAdmin && b.did ? b.did : (u && u.did); if (st.apps) delete st.apps[k]; return {}; },
    'app-fav': function (b) { var u = me(); if (!u) throw new Error('디스코드 로그인이 필요해요'); st.favs = st.favs || {}; var f = st.favs[u.did] = st.favs[u.did] || {}; if (b.on) f[b.did] = true; else delete f[b.did]; return {}; },
    'refresh-cur': function () { return {}; },
    'admin-meta': function () { return { roles: ROLES, channels: CHANNELS, texts: TEXTS, cats: [{ id: 'k1', name: '멸망전 팀 음성' }, { id: 'k2', name: '음성 채널' }] }; },
    'team-voice': function (b) {
      var d = st.dooms[b.doomId], t = st.teams[b.doomId][b.team.id];
      if (!d.voiceCategoryId) err('멸망전 설정에서 "팀 음성 채팅방 카테고리"를 먼저 골라 달라고 관리자에게 알려 주세요');
      var granted = [], missing = [];
      LANES.forEach(function (l) { var m = t.members && t.members[l]; if (!m) return; if (/^\d+$/.test(String(m.did)) || /^u/.test(String(m.did))) granted.push(m.name + '#' + (m.tag || '')); else missing.push({ name: m.name + '#' + (m.tag || ''), why: 'nodc' }); });
      var created = !t.voice; t.voice = { id: 'v_' + t.id, name: '🔊 ' + t.name, at: Date.now() };
      return { voice: clone(t.voice), created: created, url: '', granted: granted, missing: missing };
    },
    save: function (b) { var x = b.doom || {}; if (!String(x.name || '').trim()) err('멸망전 이름을 입력해 주세요'); var id = x.id || 'd1'; var prev = st.dooms[id] || {}; st.dooms[id] = Object.assign({}, prev, clone(x), { id: id, createdAt: prev.createdAt || Date.now() }); if (!st.teams[id]) st.teams[id] = {}; return { doom: clone(st.dooms[id]) }; },
    delete: function (b) { delete st.dooms[b.doomId]; delete st.teams[b.doomId]; return {}; },
    'team-save': function (b) {
      var d = st.dooms[b.doomId], t = b.team || {}, u = me(), prev = t.id ? st.teams[d.id][t.id] : null;
      if (!String(t.name || '').trim()) err('팀 이름을 입력해 주세요');
      var members = {}, tot = 0;
      LANES.forEach(function (l) {
        var p = POOL.find(function (x) { return x.did === String((t.lanes || {})[l] || ''); }); if (!p) err('5개 라인을 모두 채워 주세요');
        var m = mem(p, l); var aj = isAdmin && t.adj && t.adj[l];
        if (aj) m = Object.assign(m, { tier: aj, src: 'adj', score: scoreOf(aj, l), adj: true, origTier: p.tier, origScore: p.scores[l] });
        else if (!isAdmin && prev && prev.members[l] && prev.members[l].adj && prev.members[l].did === p.did) m = prev.members[l];
        members[l] = m; tot += m.score || 0;
      });
      var bonus = isAdmin ? r2(t.bonus) : (prev ? prev.bonus || 0 : 0);
      var id = prev ? prev.id : 't' + Date.now().toString(36);
      st.teams[d.id][id] = { id: id, name: t.name, color: t.color, captain: prev ? prev.captain : (u ? { did: u.did, name: u.name } : { did: '', name: '관리자' }), members: members, base: r2(tot), bonus: bonus,
        bonusNote: isAdmin ? (t.bonusNote || '') : (prev ? prev.bonusNote || '' : ''), entry: prev ? prev.entry || null : null, entryNote: prev ? prev.entryNote || null : null, memo: isAdmin ? (prev ? prev.memo || '' : '') : (t.memo || ''), total: r2(tot + bonus), status: isAdmin ? (prev ? stOf(prev) : 'approved') : 'pending', createdAt: prev ? prev.createdAt : Date.now() };
      return { team: clone(st.teams[d.id][id]) };
    },
    'team-delete': function (b) { delete st.teams[b.doomId][b.team.id]; return {}; },
    'team-caps': function (b) {
      if (!isAdmin) err('관리자만 팀장을 지정할 수 있어요');
      var t = st.teams[b.doomId][b.team.id]; if (!t) err('없는 팀이에요');
      if (t.captain && t.captain.did === b.did) err('대표 팀장이에요 · 대표 팀장은 "팀장 넘기기"로 바꿔 주세요');
      var co = t.coCaptains || {};
      if (b.on) { var m = Object.keys(t.members || {}).map(function (l) { return t.members[l]; }).find(function (x) { return x && String(x.did) === String(b.did); }); if (!m) err('디스코드 연동된 팀원 중에서 골라 주세요'); co[b.did] = { did: String(b.did), name: m.name, at: Date.now() }; }
      else delete co[b.did];
      t.coCaptains = Object.keys(co).length ? co : null;
      return { team: clone(t), role: t.status === 'approved' ? { done: 1, fail: 0, kept: 0, names: ['스크림 개설'] } : null };
    },
    'team-review': function (b) {
      var t = st.teams[b.doomId][b.team.id], ok = b.decision === 'approve';
      t.status = ok ? 'approved' : 'rejected'; t.rejectReason = ok ? null : String(b.reason || '').trim();
      emit({ kind: 'dm', to: t.captain.name, content: ok ? '✅ **' + st.dooms[b.doomId].name + '** 멸망전 팀 신청이 **수락**됐어요!\n\n🛡️ 팀: **' + t.name + '** (합계 ' + t.total + '점)'
        : '❌ **' + st.dooms[b.doomId].name + '** 멸망전 팀 신청이 **거절**됐어요.\n\n🛡️ 팀: **' + t.name + '**' + (t.rejectReason ? '\n📝 사유: ' + t.rejectReason : '') + '\n\n팀을 고쳐서 다시 신청할 수 있어요.', buttons: [[{ label: '멸망전 페이지 열기', style: 5, link: '#/d/' + b.doomId }]] });
      return { team: clone(t), dm: true };
    },
    'entry-request': function (b) {
      var t = st.teams[b.doomId][b.team.id], u = me();
      if (!u || !(t.captain.did === u.did || (t.coCaptains && t.coCaptains[u.did]))) err('팀장만 요청할 수 있어요'); if (b.agree !== true) err('주의사항에 동의해 주세요');
      t.entry = 'requested'; t.entryReqAt = Date.now(); t.entryNote = null; return {};
    },
    'ad-save': function (b) { var L = (b.ad || []).slice(0, 8); st.dooms[b.doomId].ovAd = L.length ? L : null; return { ad: L }; },
    'og-save': function (b) { st.dooms[b.doomId].ogImage = b.ogImage || null; return { ogImage: b.ogImage || null }; },
    'info-save': function (b) { var d = st.dooms[b.doomId]; d.info = clone(b.info || {}); d.info.updatedAt = Date.now(); return { info: clone(d.info) }; },
    'entry-review': function (b) {
      var t = st.teams[b.doomId][b.team.id], d = st.dooms[b.doomId];
      if (b.decision === 'approve') { t.entry = 'confirmed'; t.entryAt = Date.now(); t.entryNote = null; }
      else if (b.decision === 'reject') { t.entry = null; t.entryNote = String(b.reason || '').trim() || null; }
      else { t.entry = null; t.entryNote = null; }
      if (b.decision !== 'revoke') emit({ kind: 'dm', to: t.captain.name, content: b.decision === 'approve' ? '🏆 **' + d.name + '** — **' + t.name + '** 팀의 **최종 출전이 확정**됐어요!'
        : '❌ **' + d.name + '** — **' + t.name + '** 팀의 최종 출전 확정 요청이 반려됐어요.' + (t.entryNote ? '\n📝 사유: ' + t.entryNote : '') + '\n조건을 확인한 뒤 다시 요청할 수 있어요.' });
      return { dm: b.decision !== 'revoke' };
    },
    'scrim-list': function (b) { return { scrims: clone(Object.values((st.scrims[b.doomId]) || {})) }; },
    'scrim-save': function (b) {
      var d = st.dooms[b.doomId], x = b.scrim || {}, s = b.scrimId ? st.scrims[d.id][b.scrimId] : null, team;
      if (s) team = st.teams[d.id][s.teamId]; else if (isAdmin && x.teamId) team = st.teams[d.id][x.teamId]; else { var cap = capOf(d); if (!cap.ok) err(cap.reason); team = cap.team; }
      if (!String(x.name || '').trim()) err('스크림 이름을 입력해 주세요'); if (!x.startAt) err('스크림 시작 시간을 정해 주세요');
      var R = roster(team, x.subs), id = s ? s.id : 's' + Date.now().toString(36);
      var num = function (v) { return v === '' || v == null || !isFinite(Number(v)) ? '' : r2(v); };
      st.scrims[d.id] = st.scrims[d.id] || {};
      st.scrims[d.id][id] = Object.assign(s || { apps: { teams: {}, solo: {} }, status: 'open', createdAt: Date.now(), threadId: 'th_' + id }, { id: id, doomId: d.id, name: x.name, desc: x.desc || '', note: x.note || '', recruitStart: x.recruitStart, recruitEnd: x.recruitEnd, startAt: x.startAt,
        minScore: num(x.minScore), maxScore: num(x.maxScore), teamId: team.id, teamName: team.name, teamColor: team.color, captain: team.captain, roster: R.roster, base: R.base, bonus: R.bonus, total: R.total });
      var p = post(st.scrims[d.id][id]); p.fresh = !s; emit(p);
      return { scrim: clone(st.scrims[d.id][id]), posted: true };
    },
    'scrim-cancel': function (b) { var s = st.scrims[b.doomId][b.scrimId]; if (s.status !== 'open') err('모집 중인 스크림만 취소할 수 있어요'); s.status = 'canceled'; s.canceledAt = Date.now(); emit(post(s)); return {}; },
    'scrim-reopen': function (b) { var s = st.scrims[b.doomId][b.scrimId]; if (s.status !== 'canceled') err('모집이 취소된 스크림만 다시 모집할 수 있어요'); s.status = 'open'; delete s.canceledAt; emit(post(s)); return {}; },
    'team-logo': function (b) { var t = st.teams[b.doomId][b.teamId]; if (!t) err('없는 팀이에요'); t.logo = b.logo || null; return { logo: t.logo }; },
    'scrim-delete': function (b) { if (!isAdmin) err('스크림 삭제는 관리자만 할 수 있어요'); delete st.scrims[b.doomId][b.scrimId]; emit({ kind: 'post-delete', id: b.scrimId }); return {}; },
    'scrim-solo': function (b) { return soloApply(b.scrimId, b.lane); },
    'scrim-solo-leave': function (b) { var s = st.scrims.d1[b.scrimId], u = me(); LANES.forEach(function (l) { if (s.apps.solo[l]) delete s.apps.solo[l][u.did]; }); emit(post(s)); return {}; },
    'scrim-team-apply': function (b) {
      var d = st.dooms[b.doomId], s = st.scrims[d.id][b.scrimId], cap = capOf(d); if (!cap.ok) err(cap.reason); if (cap.team.id === s.teamId) err('내 팀이 연 스크림이에요');
      var R = roster(cap.team, b.subs), re = rangeErr(s, R.total); if (re) err('스크림 점수 조건에 맞지 않아요 — ' + re);
      var again = !!s.apps.teams[cap.team.id];
      s.apps.teams[cap.team.id] = { id: cap.team.id, teamId: cap.team.id, teamName: cap.team.name, teamColor: cap.team.color, captain: cap.team.captain, roster: R.roster, base: R.base, bonus: R.bonus, total: R.total, at: Date.now() };
      emit(post(s)); return { app: clone(s.apps.teams[cap.team.id]), again: again };
    },
    'scrim-team-cancel': function (b) { var d = st.dooms[b.doomId], s = st.scrims[d.id][b.scrimId], cap = capOf(d); delete s.apps.teams[cap.team.id]; emit(post(s)); return {}; },
    'scrim-rooms': function (b) {
      var s = st.scrims[b.doomId][b.scrimId], d = st.dooms[b.doomId];
      if (s.status !== 'matched') err('성사된 스크림에서만 방을 만들 수 있어요');
      if (!d.scrimVoiceCategoryId) err('멸망전 설정에서 "스크림 음성 채팅방 카테고리"를 먼저 골라 달라고 관리자에게 알려 주세요');
      s.rooms = [{ key: 'sep', id: 'r0', name: '══════ [스크림] ' + s.teamName + ' vs ' + s.match.name + ' ══════', url: '' }, { key: 'lobby', id: 'r1', name: '[스크림] ' + s.teamName + ' vs ' + s.match.name + ' 대기실', url: '' }, { key: 'host', id: 'r2', name: s.teamName, url: '' }, { key: 'opp', id: 'r3', name: s.match.name, url: '' }];
      return { rooms: clone(s.rooms) };
    },
    'scrim-end': function (b) { var s = st.scrims[b.doomId][b.scrimId]; if (s.status !== 'matched') err('성사된 스크림만 종료할 수 있어요'); var n = (s.rooms || []).length; s.status = 'ended'; s.endedAt = Date.now(); s.rooms = null; return { deleted: n }; },
    'scrim-match': function (b) {
      var s = st.scrims[b.doomId][b.scrimId], match;
      if (b.type === 'team') { var a = s.apps.teams[b.appId]; match = { type: 'team', name: a.teamName, color: a.teamColor, captain: a.captain, roster: a.roster, total: a.total }; }
      else { var ro = {}, tot = 0; LANES.forEach(function (l) { var x = s.apps.solo[l] && s.apps.solo[l][b.picks[l]]; if (!x) err(KO[l] + ' 신청자를 골라 주세요'); ro[l] = x; tot += x.score || 0; }); tot = r2(tot); var re = rangeErr(s, tot); if (re) err('스크림 점수 조건에 맞지 않아요 — ' + re); match = { type: 'solo', name: b.name || '개인 연합팀', color: '#B07CF0', captain: null, roster: ro, total: tot }; }
      match.at = Date.now(); match.threadId = 'pt_' + s.id; s.status = 'matched'; s.match = match;
      var head = '✅ **스크림 성사!** — ' + st.dooms.d1.name + '\n⚔️ **' + s.name + '** · ' + s.teamName + ' vs ' + match.name + '\n⏰ 시작: **' + fmt(s.startAt) + '**';
      var btn = [[{ label: '스크림 보기', style: 5, link: '#/d/d1/scrims/' + s.id }, { label: '비공개 스레드', style: 5, thread: true }]];
      var targets = match.type === 'team' ? [{ to: match.captain.name, text: head + '\n\n👑 **' + match.name + '** 팀의 스크림 신청이 성사됐어요.' }]
        : LANES.map(function (l) { return { to: match.roster[l].name, text: head + '\n\n🙋 개인 신청이 뽑혔어요 — **' + KO[l] + '** · ' + match.roster[l].name }; });
      emit({ kind: 'thread', name: '🔒 ' + s.name + ' · ' + s.teamName + ' vs ' + match.name, content: '⚔️ **' + s.name + '** 스크림이 성사됐어요!\n⏰ 시작: **' + fmt(s.startAt) + '**\n\n**' + s.teamName + '**\n' + LANES.map(function (l) { return line(l, s.roster[l]); }).join('\n') + '\n\n**' + match.name + '**\n' + LANES.map(function (l) { return line(l, match.roster[l]); }).join('\n'),
        members: LANES.map(function (l) { return s.roster[l].name; }).concat(LANES.map(function (l) { return match.roster[l].name; })) });
      targets.forEach(function (t) { emit({ kind: 'dm', to: t.to, content: t.text, buttons: btn }); });
      emit(post(s));
      return { sent: targets.length, total: targets.length, threadId: match.threadId };
    },
  };
  function soloApply(sid, lane) {
    var s = st.scrims.d1[sid], u = me(); if (!u) err('디스코드 로그인이 필요해요');
    if (s.status !== 'open') err('이미 성사된 스크림이에요');
    if (Object.values(s.roster).some(function (m) { return m.did === u.did; })) err('상대 팀(이 스크림을 연 팀) 로스터에 있어서 개인 신청은 할 수 없어요');
    var moved = ''; LANES.forEach(function (l) { if (l !== lane && s.apps.solo[l] && s.apps.solo[l][u.did]) { delete s.apps.solo[l][u.did]; moved = l; } });
    (s.apps.solo[lane] = s.apps.solo[lane] || {})[u.did] = Object.assign(mem(u, lane), { at: Date.now() });
    emit(post(s)); return { moved: moved };
  }

  window.DOOM_DEMO = {
    role: ROLE, seed: SEED,
    discord: function () { var u = me(); return u ? { dtoken: 'demo', user: { id: u.did, displayName: u.name } } : null; },
    login: function () { st.logged = true; emit({ kind: 'login', name: USERS[ROLE].name }); },
    api: async function (action, body) {
      await new Promise(function (r) { setTimeout(r, 120); });   // 실제처럼 살짝 기다려요
      var f = A[action] || (window.__DOOM_DEMO_EXT && window.__DOOM_DEMO_EXT[action]); if (!f) throw new Error('체험 모드에서 쓸 수 없는 기능이에요');
      return Object.assign({ ok: true }, f(body || {}));
    },
    // 가이드의 디스코드 화면에서 누른 버튼
    discordClick: function (id) {
      var p = id.split(':');
      try {
        if (p[0] === 'register') return { content: '🎮 **소환사 계정 등록**\n라이엇 ID(닉네임#태그)와 주 라인을 입력하면 등록돼요. 등록하면 멸망전 팀 신청 · 스크림 신청에 바로 쓸 수 있어요.' };
        if (p[0] === 'sc_solo') { var r = soloApply(p[1], p[2]), u = me(), s = st.scrims.d1[p[1]]; return { content: '✅ **' + s.name + '** 스크림에 **' + KO[p[2]] + '(개인)**으로 신청했어요.' + (r.moved ? ' (' + KO[r.moved] + ' 신청은 옮겼어요)' : '') + '\n' + u.name + ' · ' + u.tier + ' · ' + u.scores[p[2]] + '점\n성사되면 디스코드 DM으로 알려 드려요.' }; }
        if (p[0] === 'sc_leave') { A['scrim-solo-leave']({ scrimId: p[1] }); return { content: '✅ 개인 신청을 취소했어요.' }; }
        if (p[0] === 'sc_team') { var cap = capOf(st.dooms.d1); if (!cap.ok) return { content: '❌ ' + cap.reason }; return { content: '👑 **' + cap.team.name + '** 팀으로 신청하는 페이지예요.\n교체할 인원을 정한 뒤 **스크림 신청하기**를 눌러 주세요.', buttons: [[{ label: '팀 스크림 신청 열기', style: 5, link: '#/d/d1/scrims/' + p[1] + '/apply' }]] }; }
      } catch (e) { return { content: '❌ ' + e.message }; }
      return { content: '' };
    },
    // 가이드에서 다른 사람이 한 일처럼 꾸며요 (예: 관리자가 내 팀을 수락)
    sim: function (what) {
      if (what === 'approve-mine') { var u = me(), t = teamsOf('d1').find(function (x) { return x.captain.did === u.did; }); if (t) { var isA = isAdmin; isAdmin = true; A['team-review']({ doomId: 'd1', team: { id: t.id }, decision: 'approve' }); isAdmin = isA; } }
      if (what === 'posts') emitPosts();
      if (what === 'entry-approve-mine') { var u2 = me(), t2 = teamsOf('d1').find(function (x) { return x.captain.did === u2.did; }); if (t2) A['entry-review']({ doomId: 'd1', team: { id: t2.id }, decision: 'approve' }); }
    },
    posts: function () { return Object.values(st.scrims.d1 || {}).map(post); },
  };
})();
