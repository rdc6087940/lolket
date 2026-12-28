/* ══ ♟️ 롤토체스 시즌 기록 수집 → GitHub (룽봇 음성 기록 앱의 "롤체 수집" 탭) ══
 *  1) 룽잉닷컴 롤체 랭킹에 등록된 사람 목록을 받아요 (회원 등록 + 마스터가 넣은 계정)
 *  2) 사람마다 라이엇에서 그 시즌(세트)의 판 목록을 가져와요 · GitHub 에 이미 있는 판은 건너뛰고 새 판만
 *  3) 판 요약(등록된 사람 것만) · 사람 목록 · 사이트용 시즌 요약(summary.json)을 GitHub 에 한 번에 커밋해요
 *
 *  GitHub 구조: {base}/{cid}/index.json                       — 있는 시즌 목록 · 지금 시즌
 *               {base}/{cid}/set{N}/meta.json                — 마지막 수집 시각 · 판 수
 *               {base}/{cid}/set{N}/players.json             — 사람별 라이엇 ID · 마지막 판 시각
 *               {base}/{cid}/set{N}/matches/YYYYMM.json      — 판 요약 (달마다 한 파일)
 *               {base}/{cid}/set{N}/summary.json             — 사이트가 읽는 랭킹 요약 (앱이 미리 계산)
 *  라이엇 요청 한도(개발 · 개인 키: 1초 20번 · 2분 100번)에 맞춰 알아서 기다려요
 */
'use strict';
const fs = require('fs');
const path = require('path');

const RIOT_ACC = 'https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/';
const RIOT_IDS = 'https://asia.api.riotgames.com/tft/match/v1/matches/by-puuid/';
const RIOT_MATCH = 'https://asia.api.riotgames.com/tft/match/v1/matches/';
const GH = 'https://api.github.com';
const DU_Q = 1160;          // 더블업
const SOLO_Q = 1100;        // 랭크

// ── 라이엇 요청 한도 (조금 여유 있게: 1초 18번 · 2분 95번) ──
function makeLimiter(limits) {
  const hits = [];
  let pauseUntil = 0;
  return {
    pause(ms) { pauseUntil = Math.max(pauseUntil, Date.now() + ms); },
    async wait(stop) {
      for (;;) {
        if (stop && stop()) throw new Error('멈췄어요');
        const now = Date.now();
        if (now < pauseUntil) { await sleep(Math.min(1000, pauseUntil - now)); continue; }
        while (hits.length && now - hits[0] > 120000) hits.shift();
        let waitMs = 0;
        for (const [n, win] of limits) {
          const inWin = hits.filter(t => now - t < win);
          if (inWin.length >= n) waitMs = Math.max(waitMs, win - (now - inWin[0]) + 30);
        }
        if (!waitMs) { hits.push(now); return; }
        await sleep(Math.min(waitMs, 1000));
      }
    }
  };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64 = s => Buffer.from(s, 'utf8').toString('base64');
const unb64 = s => Buffer.from(s, 'base64').toString('utf8');
const kstMonth = t => { const d = new Date(t + 9 * 3600e3); return '' + d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, '0'); };

function createTftCollector(opt) {
  // opt: { riotKey, ghToken, repo:'owner/name', branch, base, cids:[...], api, cacheDir, log(level,msg), onProgress(obj), fetchFn }
  const F = opt.fetchFn || fetch;
  const log = (lv, m) => { try { opt.log && opt.log(lv, m); } catch (e) {} };
  const prog = (o) => { try { opt.onProgress && opt.onProgress(o); } catch (e) {} };
  const lim = makeLimiter([[18, 1000], [95, 120000]]);
  let stopFlag = false;
  const stop = () => stopFlag;
  const repo = String(opt.repo || '').trim(), branch = opt.branch || 'main', base = String(opt.base || 'tft-data').replace(/^\/+|\/+$/g, '');
  const api = String(opt.api || 'https://api.roonging.com').replace(/\/+$/, '');
  const cacheDir = opt.cacheDir; fs.mkdirSync(cacheDir, { recursive: true });
  const puuFile = path.join(cacheDir, 'puuid-cache.json');
  let puuCache = {}; try { puuCache = JSON.parse(fs.readFileSync(puuFile, 'utf8')); } catch (e) {}
  const keyTag = String(opt.riotKey || '').slice(-6);

  // ── 라이엇 ──
  async function riot(url) {
    for (let i = 0; i < 6; i++) {
      await lim.wait(stop);
      let r;
      try { r = await F(url, { headers: { 'X-Riot-Token': opt.riotKey } }); } catch (e) { await sleep(3000); continue; }
      if (r.status === 429) { const ra = +(r.headers.get('retry-after') || 10); lim.pause(ra * 1000 + 500); log('warn', `⏳ 라이엇 요청 한도 · ${ra}초 기다려요`); continue; }
      if (r.status === 401 || r.status === 403) throw Object.assign(new Error('라이엇 API 키가 틀렸거나 만료됐어요 (개발용 키는 24시간마다 바꿔야 해요)'), { fatal: true });
      if (r.status === 404) return null;
      if (r.status >= 500) { await sleep(2000 * (i + 1)); continue; }
      if (!r.ok) throw new Error('라이엇 오류 ' + r.status);
      return await r.json();
    }
    throw new Error('라이엇 서버가 계속 응답하지 않아요');
  }
  async function puuidOf(riotId) {
    const ck = keyTag + '|' + riotId.toLowerCase();
    if (puuCache[ck]) return puuCache[ck];
    const k = riotId.lastIndexOf('#'); if (k < 1) return null;
    const a = await riot(RIOT_ACC + encodeURIComponent(riotId.slice(0, k)) + '/' + encodeURIComponent(riotId.slice(k + 1)));
    if (!a || !a.puuid) return null;
    puuCache[ck] = a.puuid; try { fs.writeFileSync(puuFile, JSON.stringify(puuCache)); } catch (e) {}
    return a.puuid;
  }

  // ── GitHub ──
  async function gh(method, p, body) {
    const r = await F(GH + p, { method, headers: { Authorization: 'Bearer ' + opt.ghToken, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'roongbot-voice', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 404) return null;
    if (r.status === 401) throw Object.assign(new Error('GitHub 토큰이 틀렸거나 만료됐어요'), { fatal: true });
    if (r.status === 403 || r.status === 422) { const t = await r.text(); throw Object.assign(new Error('GitHub 권한 · 요청 오류 (' + r.status + ') ' + t.slice(0, 160)), { fatal: r.status === 403 }); }
    if (!r.ok) throw new Error('GitHub 오류 ' + r.status);
    return r.status === 204 ? {} : await r.json();
  }
  // 저장소의 base 폴더 아래 파일 목록 (경로 → blob sha) · 한 번에
  async function remoteTree() {
    const ref = await gh('GET', `/repos/${repo}/git/ref/heads/${branch}`);
    if (!ref) throw Object.assign(new Error(`GitHub 저장소 ${repo} 의 ${branch} 브랜치를 찾지 못했어요`), { fatal: true });
    const head = ref.object.sha, cm = await gh('GET', `/repos/${repo}/git/commits/${head}`);
    const tr = await gh('GET', `/repos/${repo}/git/trees/${cm.tree.sha}?recursive=1`);
    const files = {};
    (tr && tr.tree || []).forEach(e => { if (e.type === 'blob' && e.path.startsWith(base + '/')) files[e.path] = e.sha; });
    return { head, treeSha: cm.tree.sha, files, truncated: !!(tr && tr.truncated) };
  }
  // 파일 내용 (로컬에 sha 로 캐시 → 바뀐 파일만 내려받아요)
  async function readBlob(p, sha) {
    const cf = path.join(cacheDir, 'blob-' + sha + '.json');
    try { return JSON.parse(fs.readFileSync(cf, 'utf8')); } catch (e) {}
    const b = await gh('GET', `/repos/${repo}/git/blobs/${sha}`);
    const txt = unb64(b.content.replace(/\n/g, ''));
    try { fs.writeFileSync(cf, txt); } catch (e) {}
    return JSON.parse(txt);
  }
  async function commit(rt, changes, msg) {
    const entries = [];
    for (const [p, obj] of Object.entries(changes)) {
      const blob = await gh('POST', `/repos/${repo}/git/blobs`, { content: b64(JSON.stringify(obj)), encoding: 'base64' });
      entries.push({ path: p, mode: '100644', type: 'blob', sha: blob.sha });
    }
    const tree = await gh('POST', `/repos/${repo}/git/trees`, { base_tree: rt.treeSha, tree: entries });
    const cm = await gh('POST', `/repos/${repo}/git/commits`, { message: msg, tree: tree.sha, parents: [rt.head] });
    await gh('PATCH', `/repos/${repo}/git/refs/heads/${branch}`, { sha: cm.sha, force: false });
    return cm.sha;
  }

  // ── 판 요약: 등록된 사람 것만 (더블업은 팀 등수 · 깐부) ──
  function summarizeMatch(m, puuToKey) {
    const i = m.info || {}, ps = i.participants || [];
    const out = { t: i.game_datetime || 0, q: i.queue_id || 0, set: i.tft_set_number || 0, p: {} };
    let teamRank = null;
    if (out.q === DU_Q) {
      const best = {};
      ps.forEach(p => { const g = p.partner_group_id; if (g == null) return; best[g] = Math.min(best[g] || 9, p.placement); });
      const order = Object.keys(best).sort((a, b) => best[a] - best[b]);
      teamRank = {}; order.forEach((g, k) => { teamRank[g] = k + 1; });
    }
    ps.forEach(p => {
      const key = puuToKey[p.puuid]; if (!key) return;
      const o = { pl: p.placement, lv: p.level, rd: p.last_round, gd: p.gold_left, dm: p.total_damage_to_players, el: p.players_eliminated,
        tr: (p.traits || []).filter(t => t.tier_current > 0 && (t.style || 0) >= 1).sort((a, b) => (b.style || 0) - (a.style || 0) || b.num_units - a.num_units).slice(0, 4).map(t => [t.name, t.num_units, t.style || 0]),
        un: (p.units || []).map(u => [u.character_id, u.tier || 1, (u.itemNames || u.items || []).length]) };
      if (teamRank && p.partner_group_id != null) {
        o.tp = teamRank[p.partner_group_id];
        const mate = ps.find(x => x !== p && x.partner_group_id === p.partner_group_id);
        if (mate) { o.pt = mate.riotIdGameName ? mate.riotIdGameName + '#' + (mate.riotIdTagline || '') : ''; o.ptk = puuToKey[mate.puuid] || ''; }
      }
      out.p[key] = o;
    });
    return out;
  }

  // ── 사이트용 시즌 요약 ──
  function buildSummary(setN, players, matches) {
    const P = {}, pairs = {};
    const ensure = k => P[k] || (P[k] = { solo: { n: 0, s: 0, t4: 0, w: 0 }, du: { n: 0, s: 0, t2: 0, w: 0 }, all: 0, tr: {}, un: {}, pals: {}, g: [] });
    const ids = Object.keys(matches).sort((a, b) => matches[b].t - matches[a].t);
    ids.forEach(mid => {
      const m = matches[mid];
      Object.entries(m.p).forEach(([k, o]) => {
        if (!players[k]) return; const x = ensure(k); x.all++;
        if (m.q === SOLO_Q) { x.solo.n++; x.solo.s += o.pl; if (o.pl <= 4) x.solo.t4++; if (o.pl === 1) x.solo.w++; }
        if (m.q === DU_Q && o.tp) {
          x.du.n++; x.du.s += o.tp; if (o.tp <= 2) x.du.t2++; if (o.tp === 1) x.du.w++;
          const pn = o.ptk && players[o.ptk] ? 'k:' + o.ptk : 'n:' + (o.pt || '?');
          const pal = x.pals[pn] || (x.pals[pn] = [0, 0, 0]); pal[0]++; pal[1] += o.tp; if (o.tp === 1) pal[2]++;
          // 팀: 두 사람 다 등록됐으면 한 번만, 아니면 등록한 사람 + 이름
          const a = 'k:' + k, b = pn; const pk = a < b ? a + '|' + b : b + '|' + a;
          const seen = pairs[pk] || (pairs[pk] = { a: a < b ? a : b, b: a < b ? b : a, n: 0, s: 0, w: 0, last: 0, mids: {} });
          if (!seen.mids[mid]) { seen.mids[mid] = 1; seen.n++; seen.s += o.tp; if (o.tp === 1) seen.w++; seen.last = Math.max(seen.last, m.t); }
        }
        (o.tr || []).forEach(t => { if (t[2] >= 2) { const c = x.tr[t[0]] || (x.tr[t[0]] = 0); x.tr[t[0]] = c + 1; } });
        (o.un || []).forEach(u => { const c = x.un[u[0]] || (x.un[u[0]] = [0, 0]); c[0]++; c[1] = Math.max(c[1], u[1]); });
        if (x.g.length < 40) x.g.push([mid, m.t, m.q, o.pl, o.tp || 0, o.lv || 0, o.pt || '', (o.tr || []).slice(0, 2).map(t => t[0]), (o.un || []).slice().sort((p, q) => q[1] - p[1] || q[2] - p[2]).slice(0, 4).map(u => [u[0], u[1]])]);
      });
    });
    const r1 = v => Math.round(v * 100) / 100;
    const outP = {};
    Object.entries(P).forEach(([k, x]) => {
      outP[k] = {
        ln: players[k].ln, tn: players[k].tn || '', all: x.all,
        solo: x.solo.n ? { n: x.solo.n, avg: r1(x.solo.s / x.solo.n), t4: Math.round(x.solo.t4 / x.solo.n * 100), w: x.solo.w } : null,
        du: x.du.n ? { n: x.du.n, avg: r1(x.du.s / x.du.n), t2: Math.round(x.du.t2 / x.du.n * 100), w: x.du.w } : null,
        tr: Object.entries(x.tr).sort((a, b) => b[1] - a[1]).slice(0, 6),
        un: Object.entries(x.un).sort((a, b) => b[1][0] - a[1][0]).slice(0, 6).map(([c, v]) => [c, v[0], v[1]]),
        pals: Object.entries(x.pals).sort((a, b) => b[1][0] - a[1][0]).slice(0, 5).map(([pn, v]) => [pn, v[0], r1(v[1] / v[0]), v[2]]),
        g: x.g
      };
    });
    const outPairs = Object.values(pairs).filter(p => p.n >= 1).map(p => ({ a: p.a, b: p.b, n: p.n, avg: r1(p.s / p.n), w: p.w, last: p.last }))
      .sort((a, b) => b.n - a.n || a.avg - b.avg).slice(0, 300);
    return { v: 1, set: setN, at: Date.now(), matches: ids.length, players: outP, pairs: outPairs };
  }

  // ── 한 커뮤니티 수집 ──
  async function collectCid(cid, wantSet, full) {
    prog({ cid, stage: '등록된 사람 불러오는 중' });
    let bj = null;
    try { const br = await F(api + '/tft', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cid, op: 'board' }) }); bj = await br.json().catch(() => null); }
    catch (e) { throw new Error('룽잉닷컴에 연결하지 못했어요 · 인터넷 연결을 확인해 주세요'); }
    if (!bj || !bj.ok) throw new Error('룽잉닷컴 롤체 랭킹을 불러오지 못했어요 (' + cid + ')');
    const board = bj.board || {};
    const people = Object.entries(board).map(([k, r]) => ({ key: k, ln: r.ln || '', tn: r.tn || '', rid: (r.tn || r.ln || '').trim() })).filter(x => /#/.test(x.rid));
    if (!people.length) { log('info', `♟️ ${cid}: 랭킹에 등록된 사람이 없어요`); return { added: 0 }; }

    prog({ cid, stage: 'GitHub 기록 확인 중' });
    const rt = await remoteTree();
    const root = `${base}/${cid}`;
    const idxPath = `${root}/index.json`;
    const index = rt.files[idxPath] ? await readBlob(idxPath, rt.files[idxPath]) : { sets: [], current: 0 };

    // 라이엇 ID → PUUID (이 앱의 키 기준)
    const puuToKey = {}, keyPuu = {};
    for (let i = 0; i < people.length; i++) {
      if (stopFlag) throw new Error('멈췄어요');
      const x = people[i]; prog({ cid, stage: `라이엇 계정 확인 ${i + 1}/${people.length}`, pct: i / people.length * 0.1 });
      try { const pu = await puuidOf(x.rid); if (pu) { puuToKey[pu] = x.key; keyPuu[x.key] = pu; } else log('warn', `⚠️ ${x.rid} 계정을 라이엇에서 찾지 못했어요`); }
      catch (e) { if (e.fatal) throw e; log('warn', `⚠️ ${x.rid} · ${e.message}`); }
    }
    // 시즌(세트): 자동이면 가장 최근 판의 세트
    let setN = +wantSet || 0;
    if (!setN) {
      for (const x of people) {
        const pu = keyPuu[x.key]; if (!pu) continue;
        const ids = await riot(RIOT_IDS + pu + '/ids?start=0&count=1');
        if (ids && ids[0]) { const m = await riot(RIOT_MATCH + ids[0]); if (m && m.info) { setN = m.info.tft_set_number || 0; break; } }
      }
      if (!setN) setN = index.current || 0;
      if (!setN) throw new Error('지금 시즌(세트)을 알아내지 못했어요 · 시즌 번호를 직접 골라 주세요');
    }
    const sroot = `${root}/set${setN}`;
    // 이미 있는 판 (달별 파일 전부 · 로컬 캐시)
    const matches = {}, monthFiles = {};
    for (const [p, sha] of Object.entries(rt.files)) {
      const mm = p.match(new RegExp('^' + sroot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/matches/(\\d{6})\\.json$')); if (!mm) continue;
      const data = await readBlob(p, sha); monthFiles[mm[1]] = data; Object.assign(matches, data);
    }
    const plPath = `${sroot}/players.json`;
    const players = rt.files[plPath] ? await readBlob(plPath, rt.files[plPath]) : {};
    people.forEach(x => { players[x.key] = Object.assign(players[x.key] || {}, { ln: x.ln, tn: x.tn }); });
    Object.keys(players).forEach(k => { if (!board[k]) delete players[k]; });   // 랭킹에서 빠진 사람은 목록에서도 빼요 (판 기록은 남겨요)
    // 이미 있는 판에도 지금 등록된 사람 키가 빠졌으면(새로 등록) 다시 받아야 하니, 사람마다 "이미 받은 판" = 그 사람 키가 들어 있는 판
    const haveFor = {}; Object.entries(matches).forEach(([mid, m]) => Object.keys(m.p).forEach(k => { (haveFor[k] = haveFor[k] || new Set()).add(mid); }));

    // 사람마다 새 판 찾기
    const want = new Map();   // matchId → 필요한 이유
    let pi = 0;
    for (const x of people) {
      pi++; if (stopFlag) throw new Error('멈췄어요');
      const pu = keyPuu[x.key]; if (!pu) continue;
      prog({ cid, stage: `판 목록 ${pi}/${people.length} · ${x.rid}`, pct: 0.1 + pi / people.length * 0.3 });
      const last = !full && players[x.key].last ? Math.floor(players[x.key].last / 1000) - 60 : 0;
      let start = 0, done = false;
      while (!done && start < 1000) {
        const ids = await riot(RIOT_IDS + pu + `/ids?start=${start}&count=20` + (last ? `&startTime=${last}` : ''));
        if (!ids || !ids.length) break;
        for (const mid of ids) {
          if (haveFor[x.key] && haveFor[x.key].has(mid)) { if (!full) { done = true; break; } continue; }
          if (matches[mid]) { // 다른 사람 때문에 이미 받은 판 · 이 사람 기록만 빠졌어요 → 다시 받아서 채워요
            if (matches[mid].set < setN) { done = true; break; }
            want.set(mid, 1); continue;
          }
          want.set(mid, 1);
        }
        // 세트 경계 확인: 이 페이지 마지막 판이 이전 세트면 그만
        const tail = ids[ids.length - 1];
        if (!done && !matches[tail]) {
          const m = await riot(RIOT_MATCH + tail);
          if (m && m.info) { matches['__probe_' + tail] = m; if ((m.info.tft_set_number || 0) < setN) done = true; }
        } else if (!done && matches[tail] && matches[tail].set < setN) done = true;
        if (ids.length < 20) break;
        start += 20;
      }
    }
    // 판 상세 받기 (같은 판은 한 번만)
    const list = [...want.keys()];
    let added = 0, k2 = 0;
    for (const mid of list) {
      k2++; if (stopFlag) break;
      prog({ cid, stage: `판 받는 중 ${k2}/${list.length}`, pct: 0.4 + k2 / Math.max(1, list.length) * 0.5 });
      let m = matches['__probe_' + mid];
      if (!m) { try { m = await riot(RIOT_MATCH + mid); } catch (e) { if (e.fatal) throw e; log('warn', `⚠️ 판 ${mid} · ${e.message}`); continue; } }
      if (!m || !m.info) continue;
      if ((m.info.tft_set_number || 0) !== setN) continue;
      const sm = summarizeMatch(m, puuToKey);
      if (!Object.keys(sm.p).length) continue;
      matches[mid] = matches[mid] ? Object.assign(matches[mid], { p: Object.assign(matches[mid].p, sm.p) }) : sm;
      added++;
      if (added % 200 === 0) log('info', `♟️ ${cid}: ${added}판 받았어요 · 계속 받는 중`);
    }
    Object.keys(matches).forEach(k => { if (k.startsWith('__probe_')) delete matches[k]; });
    // 사람별 마지막 판 시각
    Object.entries(matches).forEach(([mid, m]) => Object.keys(m.p).forEach(k => { if (players[k]) players[k].last = Math.max(players[k].last || 0, m.t); }));
    if (!added && rt.files[`${sroot}/summary.json`] && !full) {
      log('info', `♟️ ${cid} · 시즌 ${setN}: 새 판이 없어요`);
      prog({ cid, stage: '새 판 없음', pct: 1 });
      return { added: 0, set: setN };
    }
    // 바뀐 달 파일만 다시 써요
    const byMonth = {};
    Object.entries(matches).forEach(([mid, m]) => { const mo = kstMonth(m.t); (byMonth[mo] = byMonth[mo] || {})[mid] = m; });
    const changes = {};
    Object.entries(byMonth).forEach(([mo, obj]) => { if (JSON.stringify(obj) !== JSON.stringify(monthFiles[mo] || null)) changes[`${sroot}/matches/${mo}.json`] = obj; });
    changes[plPath] = players;
    const summary = buildSummary(setN, players, matches);
    changes[`${sroot}/summary.json`] = summary;
    changes[`${sroot}/meta.json`] = { set: setN, at: Date.now(), matches: Object.keys(matches).length, players: Object.keys(players).length };
    if (index.sets.indexOf(setN) < 0) index.sets.push(setN);
    index.sets.sort((a, b) => b - a); index.current = Math.max(index.current || 0, setN); index.at = Date.now();
    changes[idxPath] = index;
    prog({ cid, stage: 'GitHub 에 올리는 중', pct: 0.95 });
    let tries = 0;
    for (;;) {
      try { const rt2 = tries ? await remoteTree() : rt; await commit(rt2, changes, `♟️ TFT ${cid} 시즌 ${setN} · 새 판 ${added}개`); break; }
      catch (e) { if (e.fatal || ++tries > 2) throw e; await sleep(2000); }
    }
    log('ok', `✅ ♟️ ${cid} · 시즌 ${setN}: 새 판 ${added}개 올렸어요 (전체 ${summary.matches}판 · ${Object.keys(players).length}명)`);
    prog({ cid, stage: '완료', pct: 1 });
    return { added, set: setN, total: summary.matches };
  }

  async function run(o) {
    stopFlag = false;
    if (!opt.riotKey) throw new Error('라이엇 API 키를 넣어 주세요');
    if (!opt.ghToken) throw new Error('GitHub 토큰을 넣어 주세요');
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('GitHub 저장소를 "주인/이름" 형식으로 넣어 주세요');
    const cids = (opt.cids || []).filter(c => /^[A-Za-z0-9_-]{1,80}$/.test(c));
    if (!cids.length) throw new Error('커뮤니티 ID를 넣어 주세요');
    const res = {};
    for (const cid of cids) {
      if (stopFlag) break;
      try { res[cid] = await collectCid(cid, o && o.set, o && o.full); }
      catch (e) { res[cid] = { error: e.message }; log('err', `❌ ♟️ ${cid}: ${e.message}`); if (e.fatal) throw e; }
    }
    return res;
  }
  return { run, stop: () => { stopFlag = true; }, _t: { summarizeMatch, buildSummary } };
}

module.exports = { createTftCollector };
