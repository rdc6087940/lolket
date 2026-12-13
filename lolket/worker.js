
// ── Cloudflare Cache API 헬퍼 ──
async function cachedFetch(cacheKey, fetchFn, ttlSeconds) {
  try {
    const cache = caches.default;
    const req = new Request('https://cache.roonging.com/' + cacheKey);
    const cached = await cache.match(req);
    if (cached) {
      // TTL 직접 체크 (Cache API가 만료를 자동으로 처리 안 할 수 있음)
      const cachedAt = cached.headers.get('X-Cached-At');
      const age = cachedAt ? (Date.now() - parseInt(cachedAt)) / 1000 : 0;
      if (!cachedAt || age < ttlSeconds) {
        console.log('[cache] HIT:', cacheKey, '(age:', Math.round(age), 's)');
        return await cached.json();
      }
      // TTL 만료 → 캐시 삭제 후 새로 fetch
      console.log('[cache] EXPIRED:', cacheKey, '(age:', Math.round(age), 's)');
      await cache.delete(req);
    }
    console.log('[cache] MISS:', cacheKey);
    const data = await fetchFn();
    const res = new Response(JSON.stringify(data), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': `public, max-age=${ttlSeconds}`,
        'X-Cached-At': String(Date.now())
      }
    });
    await cache.put(req, res);
    return data;
  } catch(e) {
    console.log('[cache] ERROR:', e.message, '- falling back to direct fetch');
    return await fetchFn();
  }
}

async function invalidateCache(cacheKey) {
  const cache = caches.default;
  const req = new Request('https://cache.roonging.com/' + cacheKey);
  await cache.delete(req);
}

const REGIONS = {
  KR:  { platform: 'kr',   regional: 'asia'     },
  NA:  { platform: 'na1',  regional: 'americas' },
  EUW: { platform: 'euw1', regional: 'europe'   },
  JP:  { platform: 'jp1',  regional: 'asia'     },
};
const CORS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Session-Token',
};

// 세션 토큰 → 역할 매핑 (KV 대신 메모리 캐시, Worker 재시작 시 초기화됨)
// 실운영에서는 Cloudflare KV 사용 권장
const _sessions = new Map(); // token → session
const _idToToken = new Map(); // id → token (중복 로그인 감지)
const SESSION_TTL = 8 * 60 * 60 * 1000; // 8시간

function genToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2,'0')).join('');
}

function getSession(token) {
  if (!token) return null;
  let s = _sessions.get(token);
  if (!s) {
    // 다른 인스턴스에서 발급된 서명 토큰이면 검증 후 이 인스턴스에 캐시
    const v = _verifySessionToken(token);
    if (!v) return null;
    _sessions.set(token, v);
    s = v;
  }
  if (Date.now() - s.createdAt > SESSION_TTL) {
    _sessions.delete(token);
    _idToToken.delete(s.id);
    return null;
  }
  return s;
}

// 기존 세션 무효화 후 새 세션 발급
function issueSession(id, data) {
  // 같은 id로 기존 세션이 있으면 무효화 (중복 로그인 방지)
  const oldToken = _idToToken.get(id);
  const displaced = !!(oldToken && _sessions.has(oldToken));
  if (oldToken) {
    _sessions.delete(oldToken);
  }
  const sess = { ...data, id, createdAt: Date.now() };
  const token = _SIGN_KEY ? _signSessionToken(sess) : genToken();
  _sessions.set(token, sess);
  _idToToken.set(id, token);
  return { token, displaced };
}

// ── 서명 세션 토큰 (Worker 인스턴스 간 공유용) ──
// 메모리 세션(_sessions)은 인스턴스마다 따로라서, 다른 인스턴스로 요청이 가면 토큰을 못 찾아 403이 났음.
// 로그인 시 HMAC-SHA256으로 서명한 토큰("v2.<payload>.<sig>")을 발급하고,
// 메모리에 없으면 서명을 검증해 어느 인스턴스에서든 세션을 복원한다.
// 서명 키: env.SESSION_SECRET (없으면 env.FB_DB_SECRET). getSession()이 동기 함수라 SHA-256도 동기로 구현.
let _SIGN_KEY = null;
function _setSignKey(env) { _SIGN_KEY = (env && (env.SESSION_SECRET || env.FB_DB_SECRET)) || null; }

const _K256 = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
]);
function _sha256Sync(bytes) {
  const l = bytes.length, bitLen = l * 8;
  const padLen = ((l + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(padLen);
  m.set(bytes); m[l] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000));
  dv.setUint32(padLen - 4, bitLen >>> 0);
  const h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i-15], b = w[i-2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i-16] + s0 + w[i-7] + s1) >>> 0;
    }
    let A=h[0],B=h[1],C=h[2],D=h[3],E=h[4],F=h[5],G=h[6],H=h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = ((E >>> 6) | (E << 26)) ^ ((E >>> 11) | (E << 21)) ^ ((E >>> 25) | (E << 7));
      const ch = (E & F) ^ (~E & G);
      const t1 = (H + S1 + ch + _K256[i] + w[i]) >>> 0;
      const S0 = ((A >>> 2) | (A << 30)) ^ ((A >>> 13) | (A << 19)) ^ ((A >>> 22) | (A << 10));
      const mj = (A & B) ^ (A & C) ^ (B & C);
      const t2 = (S0 + mj) >>> 0;
      H=G; G=F; F=E; E=(D + t1) >>> 0; D=C; C=B; B=A; A=(t1 + t2) >>> 0;
    }
    h[0]=(h[0]+A)>>>0; h[1]=(h[1]+B)>>>0; h[2]=(h[2]+C)>>>0; h[3]=(h[3]+D)>>>0;
    h[4]=(h[4]+E)>>>0; h[5]=(h[5]+F)>>>0; h[6]=(h[6]+G)>>>0; h[7]=(h[7]+H)>>>0;
  }
  const out = new Uint8Array(32), odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, h[i]);
  return out;
}
function _hmacSha256Hex(keyStr, msgStr) {
  const enc = new TextEncoder();
  let key = enc.encode(keyStr);
  if (key.length > 64) key = _sha256Sync(key);
  const k = new Uint8Array(64); k.set(key);
  const msg = enc.encode(msgStr);
  const inner = new Uint8Array(64 + msg.length), outer = new Uint8Array(64 + 32);
  for (let i = 0; i < 64; i++) { inner[i] = k[i] ^ 0x36; outer[i] = k[i] ^ 0x5c; }
  inner.set(msg, 64);
  outer.set(_sha256Sync(inner), 64);
  return Array.from(_sha256Sync(outer)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function _b64urlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function _b64urlDecode(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function _safeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function _signSessionToken(sess) {
  const nonce = genToken().slice(0, 16);
  const p = _b64urlEncode(JSON.stringify({ ...sess, n: nonce }));
  return 'v2.' + p + '.' + _hmacSha256Hex(_SIGN_KEY, 'v2.' + p);
}
function _verifySessionToken(token) {
  if (!_SIGN_KEY || typeof token !== 'string' || !token.startsWith('v2.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expected = _hmacSha256Hex(_SIGN_KEY, 'v2.' + parts[1]);
  if (!_safeEq(expected, parts[2])) return null;
  let sess; try { sess = JSON.parse(_b64urlDecode(parts[1])); } catch (e) { return null; }
  if (!sess || !sess.createdAt || Date.now() - sess.createdAt > SESSION_TTL) return null;
  delete sess.n;
  return sess;
}


const _WORKER = {
  // 4xx/5xx 응답 진단 로그: 어떤 경로·요청이 에러를 내는지 Workers Logs 에서 확인용
  // (Cron 실행은 HTTP 응답이 없어서 4xx 그래프에 잡히지 않음 → 4xx 는 전부 외부에서 들어온 요청)
  async fetch(request, env, ctx) {
    let res;
    try { res = await _WORKER._fetch(request, env, ctx); }
    catch (e) { console.error('[5xx] 예외', request.method, new URL(request.url).pathname, e && e.message); throw e; }
    try {
      if (res && res.status >= 400) {
        const u = new URL(request.url);
        const cf = request.cf || {};
        console.warn('[' + res.status + ']', request.method, u.host + u.pathname, (u.search || '').slice(0, 120),
          '| ua=' + String(request.headers.get('User-Agent') || '-').slice(0, 120),
          '| ref=' + String(request.headers.get('Referer') || request.headers.get('Origin') || '-').slice(0, 80),
          '| ' + (cf.country || '?') + ' asn=' + (cf.asn || '?'));
      }
    } catch (e) {}
    return res;
  },
  async _fetch(request, env, ctx) {
    _setSignKey(env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const url  = new URL(request.url);
    const path = url.pathname;

    // 내전 공유 링크 (카톡 등 미리보기용) → 디스코드 포스트로 이동
    if (request.method === 'GET' && /^\/m\/[^/]+\/?$/.test(path)) {
      return handleMatchShare(decodeURIComponent(path.split('/')[2]), env, url.searchParams.get('c'));
    }
    // 전적 페이지 공유 링크 (미리보기 이미지 = 딥롤 커넥트 서버 배너) → roonging.com/stats 로 이동
    if (request.method === 'GET' && /^\/s\/[^/]+\/?$/.test(path)) {
      return handleStatsShare(decodeURIComponent(path.split('/')[2]), env, url.searchParams.get('server_id'));
    }
    if (request.method === 'GET' && /^\/og-banner\/[^/]+$/.test(path)) {
      return handleOgBanner(decodeURIComponent(path.split('/')[2].replace(/\.(jpg|jpeg|png)$/i, '')), env);
    }

    // 크롤러가 stats 페이지 요청 시 동적 OG HTML 반환
    if (path === '/stats' || path === '/stats.html') {
      const ua = request.headers.get('User-Agent') || '';
      if (isCrawler(ua)) return handleOgProxy(request, env);
      return fetch(request);
    }

    // 크롤러가 ranking 페이지 요청 시 동적 OG HTML 반환
    if (path === '/ranking' || path === '/ranking.html') {
      const ua = request.headers.get('User-Agent') || '';
      if (isCrawler(ua)) return handleOgProxyRanking(request, env);
      return fetch(request);
    }

    // ── 내전 생성 시 디스코드 포럼 포스트 자동 생성 ──
    if (path === '/match-forum-post' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, matchName, matchTime, matchAdmin } = body;
      if (!cid || !matchId || !matchName) return json({ok:false,error:'필수 파라미터 없음'},400);
      // 내전이 실제로 존재하는지 확인 (간단한 위조 방지)
      const dbUrlV = env.FB_DATABASE_URL, secretV = env.FB_DB_SECRET;
      const authQV = secretV ? '?auth='+secretV : '';
      const matchCheckRes = await fetch(`${dbUrlV}/communities/${cid}/matches/${matchId}.json${authQV}`);
      const matchCheck = matchCheckRes.ok ? await matchCheckRes.json() : null;
      if (!matchCheck) return json({ok:false,error:'존재하지 않는 내전'},403);
      // 이미 포스트가 연결된 내전이면 새로 만들지 않음 (디스코드에서 그 포스트가 지워진 경우만 다시 만듦)
      const _oldFt = matchCheck.discordForumThread;
      if (_oldFt && _oldFt.threadId && env.DISCORD_BOT_TOKEN) {
        const _chk = await fetch(`https://discord.com/api/v10/channels/${_oldFt.threadId}`, { headers: { 'Authorization': 'Bot ' + env.DISCORD_BOT_TOKEN } }).catch(() => null);
        if (!_chk || _chk.status !== 404) return json({ ok:true, skipped:'이미 포럼 포스트가 있는 내전입니다', threadId: _oldFt.threadId });
      }
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      // 커뮤니티 설정에서 포럼 채널 ID 조회
      const ciRes = await fetch(`${dbUrl}/communities_info/${cid}.json${authQ}`);
      const ci = ciRes.ok ? (await ciRes.json()) : null;
      const forumChannelId = ci && ci.discordForumChannelId;
      if (!forumChannelId) return json({ok:false,error:'포럼 채널 ID가 설정되지 않았습니다'},400);
      // 칼바람 내전이고 칼바람 포럼 채널이 있으면 그쪽에 작성
      const targetChannel = (matchCheck.isAram && ci.discordAramForumChannelId) ? ci.discordAramForumChannelId : forumChannelId;
      const cr = await _createForumPost(cid, matchId, targetChannel, matchName, matchTime, matchAdmin, !!matchCheck.laneFixedRecruit, env, ctx);
      return json(cr, cr.ok ? 200 : 500);
    }

    // ── 칼바람 토글: 포럼 포스트를 칼바람 포럼 ↔ 내전 포럼으로 옮김 (새 포스트 작성 → 기존 포스트 삭제) ──
    if (path === '/match-forum-move' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      const r = await _moveForumPost(cid, matchId, env, ctx);
      return json(r, r.ok ? 200 : (r.status || 500));
    }

    // ── 경매 3단계: 각 팀 팀장에게 팀장 코드 DM ──
    // 저장된 _teams(팀장 ID·코드)와 _members(디스코드 ID)를 서버에서 읽어 보냄
    if (path === '/send-captain-codes' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, link } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
      const [tRes, mRes, nRes, aRes, tmRes] = await Promise.all([
        fetch(`${base}/_teams.json${authQ}`), fetch(`${base}/_members.json${authQ}`),
        fetch(`${base}/name.json${authQ}`), fetch(`${base}/admin.json${authQ}`), fetch(`${base}/time.json${authQ}`),
      ]);
      const teamsD = _toList(tRes.ok ? await tRes.json() : null);
      const membersD = _toList(mRes.ok ? await mRes.json() : null);
      const matchName = (nRes.ok ? await nRes.json() : '') || '내전';
      const admin = (aRes.ok ? await aRes.json() : '') || '';
      const mt = tmRes.ok ? await tmRes.json() : null;
      let timeStr = '';
      if (mt === 'mobasi') timeStr = '모바시'; else if (mt) { const d = new Date(mt); if (!isNaN(d)) timeStr = d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }); }
      // 링크는 우리 사이트 주소일 때만 포함
      const safeLink = (typeof link === 'string' && /^https:\/\/(www\.)?roonging\.com\//.test(link)) ? link : `https://roonging.com/?match=${cid}__${matchId}`;
      const BOT = env.DISCORD_BOT_TOKEN;
      if (!BOT) return json({ ok:false, error:'BOT_TOKEN 없음' }, 500);
      if (!teamsD.length) return json({ ok:false, error:'저장된 팀이 없습니다' }, 400);
      const results = [];
      let sent = 0;
      for (const t of teamsD) {
        const cap = membersD.find(m => String(m.id) === String(t.captainId)) || (t.members || []).find(m => String(m.id) === String(t.captainId)) || {};
        const captainName = cap.name ? cap.name + (cap.tag ? '#' + cap.tag : '') : '팀장';
        if (!t.captainCode) { results.push({ teamId: t.id, captainName, sent: false, reason: '코드 없음' }); continue; }
        if (!cap.discordId) { results.push({ teamId: t.id, captainName, sent: false, reason: '디스코드 미연결' }); continue; }
        const teamName = t.name || (cap.name ? cap.name + '팀' : ('팀' + t.id));
        const content =
          `👑 **${captainName}** 님은 **${teamName}** 팀장입니다!\n\n` +
          `📋 내전: **${matchName}**${timeStr ? '  ·  🕒 ' + timeStr : ''}\n` +
          (admin ? `👤 진행자: **${admin}**\n` : '') +
          `\n🔑 팀장 코드: **\`${t.captainCode}\`**\n` +
          `🔗 경매 참여: ${safeLink}\n\n` +
          `링크로 들어가서 팀장 코드를 입력하면 경매에 참여할 수 있어요. 코드는 다른 사람에게 공유하지 마세요!`;
        try {
          const ch = await fetch('https://discord.com/api/v10/users/@me/channels', {
            method: 'POST', headers: { 'Authorization': 'Bot ' + BOT, 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipient_id: String(cap.discordId) }),
          });
          if (!ch.ok) { results.push({ teamId: t.id, captainName, sent: false, reason: 'DM 불가' }); continue; }
          const chj = await ch.json();
          const mr = await fetch(`https://discord.com/api/v10/channels/${chj.id}/messages`, {
            method: 'POST', headers: { 'Authorization': 'Bot ' + BOT, 'Content-Type': 'application/json' },
            body: JSON.stringify({ content }),
          });
          if (mr.ok) { sent++; results.push({ teamId: t.id, captainName, sent: true }); }
          else results.push({ teamId: t.id, captainName, sent: false, reason: 'DM 차단' });
        } catch (e) { results.push({ teamId: t.id, captainName, sent: false, reason: '오류' }); }
      }
      await fetch(`${base}/captainCodesSentAt.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Date.now()) }).catch(() => {});
      return json({ ok: true, sent, results });
    }

    // ── 멤버 확정으로 제외된 디스코드 참여자에게 DM ──
    if (path === '/notify-cut-members' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, discordIds } = body || {};
      if (!cid || !matchId || !Array.isArray(discordIds)) return json({ok:false,error:'필수 파라미터 없음'},400);
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
      const [cutRes, nameRes, adminRes, timeRes] = await Promise.all([
        fetch(`${base}/cutMembers.json${authQ}`), fetch(`${base}/name.json${authQ}`),
        fetch(`${base}/admin.json${authQ}`), fetch(`${base}/time.json${authQ}`),
      ]);
      const cut = _toList(cutRes.ok ? await cutRes.json() : null);
      // 실제로 이 내전에서 제외된 사람에게만 보냄 (위조 방지)
      const allowed = new Set(cut.filter(m => m.discordId).map(m => String(m.discordId)));
      const targets = [...new Set(discordIds.map(String))].filter(id => allowed.has(id));
      const matchName = (nameRes.ok ? await nameRes.json() : '') || '내전';
      const admin = (adminRes.ok ? await adminRes.json() : '') || '';
      const mt = timeRes.ok ? await timeRes.json() : null;
      let timeStr = '';
      if (mt === 'mobasi') timeStr = '모바시'; else if (mt) { const d = new Date(mt); if (!isNaN(d)) timeStr = d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }); }
      const BOT = env.DISCORD_BOT_TOKEN;
      if (!BOT) return json({ ok:false, error:'BOT_TOKEN 없음' }, 500);
      let sent = 0;
      for (const id of targets) {
        const m = cut.find(x => String(x.discordId) === id) || {};
        const content =
          `⏳ **${m.name || ''}${m.tag ? '#' + m.tag : ''}** 님, 대기 멤버로 등록되었어요.\n\n` +
          `📋 내전: **${matchName}**${timeStr ? '  ·  🕒 ' + timeStr : ''}\n` +
          `👥 진행 인원이 **${m.cutConfirmCount || ''}명**으로 확정되면서 **대기 멤버**로 옮겨졌습니다.\n` +
          `🔄 빈자리가 생기면 진행자가 선수 교체로 넣어드릴 수 있어요.\n` +
          (admin ? `👤 진행자: **${admin}**\n` : '') +
          `\n참여 신청해주셔서 감사합니다! 🙏`;
        try {
          const ch = await fetch('https://discord.com/api/v10/users/@me/channels', {
            method: 'POST', headers: { 'Authorization': 'Bot ' + BOT, 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipient_id: id }),
          });
          if (!ch.ok) { console.error('[notify-cut] DM 채널 실패', id, ch.status); continue; }
          const chj = await ch.json();
          const mr = await fetch(`https://discord.com/api/v10/channels/${chj.id}/messages`, {
            method: 'POST', headers: { 'Authorization': 'Bot ' + BOT, 'Content-Type': 'application/json' },
            body: JSON.stringify({ content }),
          });
          if (mr.ok) sent++; else console.error('[notify-cut] DM 실패', id, mr.status);
        } catch (e) { console.error('[notify-cut] 오류', id, e.message); }
      }
      return json({ ok: true, sent, targets: targets.length });
    }

    // ── 라인 고정 모집 ON/OFF 시 포럼 포스트 원문 버튼 갱신 ──
    if (path === '/match-forum-title' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      const r = await _updateForumPostTitle(cid, matchId, env);
      return json(r, r.ok ? 200 : (r.status || 500));
    }
    // 게임 결과 가져오기 (수동) — 자동 저장과 같은 판정, 이미 저장된 경기는 건너뜀
    if (path === '/match-auto-result' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, token } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      const session = getSession(token);
      if (!session || (session.role !== 'master' && session.role !== 'admin')) return json({ok:false,error:'관리자 로그인이 필요합니다'},403);
      try {
        const r = await _autoResultForMatch(cid, matchId, env, { manual: true });
        if (r.skip) return json({ ok:false, error: r.error || r.skip }, 400);
        return json(r);
      } catch (e) { return json({ ok:false, error: e.message }, 500); }
    }
    // 4단계 진입 → 팀 정보를 '디스코드 내전 기록 채널'에 올림 (이미 올린 메시지가 있으면 수정)
    if (path === '/match-team-post' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, text, data, token } = body || {};
      if (!cid || !matchId || (!text && !data)) return json({ok:false,error:'필수 파라미터 없음'},400);
      const session = getSession(token);
      if (!session || (session.role !== 'master' && session.role !== 'admin' && !_amHostSession(session, cid, matchId))) return json({ok:false,error:'관리자 로그인이 필요합니다'},403);
      try { return json(await _postTeamInfo(cid, matchId, data && typeof data === 'object' ? data : String(text), env)); }
      catch (e) { return json({ ok:false, error: e.message }, 500); }
    }
    // 5단계 결과 저장(버튼·직접 입력·내전 종료) 후 → 포럼 포스트 결과 카드 댓글 달기/수정
    if (path === '/match-result-card' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      try { return json(await _postResultCard(cid, matchId, env, {})); }
      catch (e) { return json({ ok:false, error: e.message }, 500); }
    }
    // 본계정-부계정 목록 (전적 페이지 계층 표시용, 디스코드 ID 등은 빼고 소환사 정보만)
    if (path === '/sub-accounts' && request.method === 'GET') {
      const cid = url.searchParams.get('cid') || '';
      if (!/^[A-Za-z0-9_-]+$/.test(cid)) return json({ ok:false, error:'cid 없음' }, 400);
      const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
      const r = await fetch(`${env.FB_DATABASE_URL}/communities/${cid}/discord_profiles.json${authQ}`).catch(() => null);
      const all = r && r.ok ? (await r.json().catch(() => null) || {}) : {};
      const list = [], mains = [];
      for (const p of Object.values(all)) {
        if (!p || !p.riotName) continue;
        // 본계정으로 고를 수 있는 계정 목록 (관리자 수동 연동용 · 디스코드 소환사 계정 등록한 사람)
        mains.push({ name: p.riotName, tag: p.riotTag || '', dlPuuid: p.dlPuuid || '' });
        if (!p.subAccounts) continue;
        const subs = Object.values(p.subAccounts).filter(a => a && a.riotName).map(a => ({ name: a.riotName, tag: a.riotTag || '', riotPuuid: a.riotPuuid || '', manual: !!a.manual }));
        if (!subs.length) continue;
        list.push({ name: p.riotName, tag: p.riotTag || '', riotPuuid: p.riotPuuid || '', dlPuuid: p.dlPuuid || '', subs });
      }
      return new Response(JSON.stringify({ ok: true, list, mains }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': url.searchParams.get('fresh') ? 'no-store' : 'public, max-age=60' } });
    }
    // 내전 디스코드 음성방 (대기실 · 대진 확정 · 정리) / 토너먼트 코드 목록
    if (path === '/match-discord' && request.method === 'POST') return handleMatchDiscord(request, env);
    if (path === '/auto-match' && request.method === 'POST') return handleAutoMatch(request, env, ctx);   // 자율 내전
    if (path === '/tpl-panel' && request.method === 'POST') return handleTplPanel(request, env);
    if (path === '/justice' && request.method === 'POST') return handleJustice(request, env);   // ⚖️ 사법부
    if (path === '/host-rank' && request.method === 'POST') return handleHostRank(request, env);   // 🏆 진행자 랭킹   // 📋 템플릿 내전 생성 채널
    if (path === '/tcodes' && request.method === 'POST') return handleTcodes(request, env);
    // 관리자: 부계정 수동 연동 · 해제 (전적 페이지)
    if (path === '/sub-accounts-edit' && request.method === 'POST') return handleSubAccountsEdit(request, env);
    // 게임 상세 분석 (타임라인·빌드 요약본)
    if (path === '/match-detail' && request.method === 'GET') return handleMatchDetail(url, env);
    // 출석 확인: 참여자들이 어느 음성 채널에 있는지
    if (path === '/match-voice-check' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, people } = body || {};
      if (!cid || !Array.isArray(people)) return json({ok:false,error:'필수 파라미터 없음'},400);
      // 워커 1회 요청당 외부 호출 50개 제한 → 한 번에 15명까지 (화면에서 나눠서 여러 번 보냄)
      try {
        const r = await _voiceCheck(cid, people.slice(0, 15), env);
        return json(r, r.ok ? 200 : (r.status || 500));
      } catch (e) { return json({ ok:false, error:'출석 확인 중 오류: ' + e.message }, 500); }
    }
    // 내전 디스코드 포스트 링크
    if (path === '/match-forum-link' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      const r = await _forumPostLink(cid, matchId, env);
      return json(r, r.ok ? 200 : (r.status || 500));
    }
    // 내전 홍보 → 커뮤니티 '내전 멘션 채널'에 '내전 역할' 멘션 + 포스트 바로가기 버튼
    if (path === '/match-promo' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, roleIds } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      const r = await _sendMatchPromo(cid, matchId, env, roleIds);
      return json(r, r.ok ? 200 : (r.status || 500));
    }
    // 디스코드 알림 전송 / 호출 → 해당 내전 포럼 포스트에 댓글로 멘션
    if (path === '/match-forum-mention' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, message } = body || {};
      if (!cid || !matchId || !message) return json({ok:false,error:'필수 파라미터 없음'},400);
      const r = await _mentionInForumPost(cid, matchId, String(message), env);
      return json(r, r.ok ? 200 : (r.status || 500));
    }
    if (path === '/match-forum-buttons' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId } = body || {};
      if (!cid || !matchId) return json({ok:false,error:'필수 파라미터 없음'},400);
      const r = await _refreshForumPostButtons(cid, matchId, env);
      if (r.ok) ctx.waitUntil(updateForumPostMembers(cid, matchId, env));
      return json(r, r.ok ? 200 : (r.status || 500));
    }

    // 디스코드 Interactions
    // 디스코드 슬래시 명령어 등록
    // 길드 커맨드 삭제 (등록된 모든 커뮤니티의 discordServerId 기반)
    // 내전 후기 제출
    if (path === '/review-submit' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, reviewerPuuid, stickers } = body;
      if (!cid || !matchId || !reviewerPuuid) return json({ok:false,error:'필수 파라미터 없음'},400);
      const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
      const authQ2 = secret2 ? '?auth='+secret2 : '';
      // 이미 제출했는지 확인
      const existRes = await fetch(`${dbUrl2}/communities/${cid}/reviews/${matchId}/${reviewerPuuid}.json${authQ2}`);
      const exist = existRes.ok ? await existRes.json() : null;
      if (exist && exist.submittedAt) return json({ok:false,error:'이미 제출하셨습니다.'},400);
      // 저장
      await fetch(`${dbUrl2}/communities/${cid}/reviews/${matchId}/${reviewerPuuid}.json${authQ2}`, {
        method: 'PUT', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ stickers: stickers || {}, submittedAt: Date.now() })
      });

      // sticker_totals 집계: review.html에서 이미 딥롤 puu_id로 key 설정됨
      const stickerEntries = Object.entries(stickers || {});
      for (const [targetKey, stickerArr] of stickerEntries) {
        if (!Array.isArray(stickerArr) || !stickerArr.length) continue;
        for (const stickerKey of stickerArr) {
          const totalsPath = `${dbUrl2}/communities/${cid}/sticker_totals/${targetKey}/${stickerKey}.json${authQ2}`;
          const curRes = await fetch(totalsPath);
          const cur = curRes.ok ? (await curRes.json() || 0) : 0;
          await fetch(totalsPath, {
            method: 'PUT', headers: {'Content-Type':'application/json'},
            body: JSON.stringify((typeof cur === 'number' ? cur : 0) + 1)
          });
        }
      }

      return json({ok:true});
    }

    // 내전 후기 DM 발송
    if (path === '/review-dm' && request.method === 'POST') {
      console.log('[review-dm] 진입');
      let body; try { body = await request.json(); } catch(e) { console.log('[review-dm] body parse error:', e.message); return json({ok:false,error:'bad request'},400); }
      const { cid, matchId, members, matchName, token: adminToken } = body;
      console.log('[review-dm] cid:', cid, 'matchId:', matchId, 'members:', JSON.stringify(members)?.slice(0,200), 'BOT_TOKEN:', !!env.DISCORD_BOT_TOKEN);
      if (!cid || !matchId || !members?.length) return json({ok:false,error:'필수 파라미터 없음'},400);
      console.log('[review-dm] members length ok, starting loop');
      // 토큰 검증 생략 (BOT_TOKEN으로 DM 발송 권한 확인)
      const BOT_TOKEN = env.DISCORD_BOT_TOKEN;
      if (!BOT_TOKEN) return json({ok:false,error:'BOT_TOKEN 없음'},500);
      // 내전당 한 번: 5단계 진입 자동 발송(auto)은 이미 보낸 내전이면 건너뜀 (수동 '후기 DM 발송' 버튼은 확인 후 재발송 가능)
      const _rdAuthQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
      const _rdPath = `${env.FB_DATABASE_URL}/communities/${cid}/matches/${matchId}`;
      if (body.auto) {
        try {
          const sr = await fetch(`${_rdPath}/reviewDmSent.json${_rdAuthQ}`);
          if (sr.ok && (await sr.json()) === true) return json({ ok:true, skipped:true, results:[] });
        } catch (e) {}
      }
      const results = [];
      for (const m of members) {
        if (!m.discordId) continue;
        try {
          // DM 채널 열기
          const dmRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
            method: 'POST', headers: { 'Authorization': 'Bot '+BOT_TOKEN, 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipient_id: m.discordId })
          });
          const dmStatus = dmRes.status;
          const dmData = await dmRes.json();
          console.log('[review-dm] DM channel:', dmStatus, JSON.stringify(dmData).slice(0,100));
          if (!dmRes.ok) { results.push({discordId: m.discordId, ok:false, error: dmData.message}); continue; }
          const channelId = dmData.id;
          // 링크 생성 (puuid 없으면 discordId 사용)
          const reviewer = m.puuid || m.discordId;
          const link = 'https://roonging.com/review.html?cid='+cid+'&match='+matchId+'&reviewer='+encodeURIComponent(reviewer);
          // DM 전송
          const msgRes = await fetch('https://discord.com/api/v10/channels/'+channelId+'/messages', {
            method: 'POST', headers: { 'Authorization': 'Bot '+BOT_TOKEN, 'Content-Type': 'application/json' },
            body: JSON.stringify({ content: '⚔️ **'+(matchName||'내전')+'** 후기를 남겨주세요!\n\n🔗 '+link })
          });
          const msgData = await msgRes.json();
          console.log('[review-dm] msg status:', msgRes.status, JSON.stringify(msgData).slice(0,100));
          results.push({ discordId: m.discordId, name: m.name, ok: msgRes.ok, status: msgRes.status });
        } catch(e) {
          results.push({ puuid: m.puuid, ok: false, error: e.message });
        }
      }
      // 보냈다는 기록을 서버에도 남김 (웹 화면 상태와 상관없이 다시 자동 발송되지 않게)
      await fetch(`${_rdPath}.json${_rdAuthQ}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reviewDmSent: true, reviewDmAt: Date.now() }),
      }).catch(() => {});
      return json({ ok:true, results });
    }

    if (path === '/discord-clear-guild-commands' && request.method === 'POST') {
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const botToken = env.DISCORD_BOT_TOKEN;
      if (!botToken) return json({ok:false,error:'BOT_TOKEN 없음'},500);
      let body2; try { body2 = await request.json(); } catch { return json({ok:false},400); }

      // guildId 직접 지정 or communities_info에서 자동 수집
      let guildIds = [];
      if (body2.guildId) {
        guildIds = [String(body2.guildId)];
      } else {
        const ciRes2 = await fetch(`${env.FB_DATABASE_URL}/communities_info.json?auth=${env.FB_DB_SECRET}`);
        const ci2 = ciRes2.ok ? (await ciRes2.json() || {}) : {};
        Object.values(ci2).forEach(v => {
          if (v?.discordServerId) guildIds.push(String(v.discordServerId));
          if (v?.discordGuildId) guildIds.push(String(v.discordGuildId));
        });
        guildIds = [...new Set(guildIds)];
      }

      const results = [];
      for (const gid of guildIds) {
        try {
          const res = await fetch(`https://discord.com/api/v10/applications/${appId}/guilds/${gid}/commands`, {
            method: 'PUT',
            headers: { 'Authorization': 'Bot ' + botToken, 'Content-Type': 'application/json' },
            body: JSON.stringify([])
          });
          const data = await res.json();
          results.push({ guildId: gid, ok: res.ok, status: res.status });
        } catch(e) {
          results.push({ guildId: gid, ok: false, error: e.message });
        }
      }
      return json({ ok: true, results });
    }

    if (path === '/discord-register-commands' && request.method === 'POST') {
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const botToken = env.DISCORD_BOT_TOKEN;
      if (!botToken) return json({ok:false,error:'BOT_TOKEN 없음'},500);
      const commands = [
        {
          name: '룽봇',
          description: '룽잉닷컴 봇 명령어',
          options: [
            { type: 1, name: '생일', description: '오늘부터 5일 이내 생일 조회' },
            { type: 1, name: '일정', description: '오늘부터 7일 이내 일정 조회' },
            { type: 1, name: '내전승률', description: '내전 승률 조회' },
            { type: 1, name: '내전링크', description: '가장 최근 내전 비회원 링크 조회' },
          ]
        }
      ];
      const res = await fetch(`https://discord.com/api/v10/applications/${appId}/commands`, {
        method:'PUT',
        headers:{ 'Authorization':'Bot '+botToken, 'Content-Type':'application/json' },
        body: JSON.stringify(commands)
      });
      const data = await res.json();
      return json({ ok: res.ok, data });
    }
    if (path === '/discord' && request.method === 'POST') {
      return handleDiscordInteraction(request, env, ctx);
    }
    // ── 어드민 API ──
    if (path === '/admin-login' && request.method === 'POST') return handleLogin(request, env);
    if (path === '/acct-check' && request.method === 'POST') return handleAcctCheck(request, env);   // 계정검사 (관리자 콘솔)
    if (path === '/system-connect-write' && request.method === 'POST') return handleConnectWrite(request, env);
    if (path === '/system-connect-cache-write' && request.method === 'POST') return handleConnectCacheWrite(request, env);
    if (path === '/admin-list' && request.method === 'POST') return handleAdminList(request, env);
    if (path === '/admin-nickname' && request.method === 'POST') return handleAdminNickname(request, env);
    if (path === '/admin-add' && request.method === 'POST') return handleAdminAdd(request, env);
    if (path === '/admin-remove' && request.method === 'POST') return handleAdminRemove(request, env);
    if (path === '/admin-change-pw' && request.method === 'POST') return handleAdminChangePw(request, env);
    if (path === '/system-setting-write' && request.method === 'POST') return handleSystemSettingWrite(request, env);

    if (path === '/riot.txt') {
      return new Response('e8781c6a-562d-45db-903d-d54ad00da76c', {
        status: 200, headers: { 'Content-Type': 'text/plain', ...CORS },
      });
    }

    if (path === '/firebase-config') {
      const config = {
        apiKey:            env.FB_API_KEY,
        authDomain:        env.FB_AUTH_DOMAIN,
        databaseURL:       env.FB_DATABASE_URL,
        projectId:         env.FB_PROJECT_ID,
        storageBucket:     env.FB_STORAGE_BUCKET,
        messagingSenderId: env.FB_MESSAGING_SENDER_ID,
        appId:             env.FB_APP_ID,
      };
      return new Response(JSON.stringify(config), {
        status: 200, headers: { 'Content-Type': 'application/json', ...CORS },
      });
    }

    if (path === '/contact-info') {
      return new Response(JSON.stringify({ email: env.ADMIN_EMAIL || '' }), {
        status: 200, headers: { 'Content-Type': 'application/json', ...CORS },
      });
    }

    if (path === '/auth-salt') {
      return new Response(JSON.stringify({ salt: env.PW_SALT || '' }), {
        status: 200, headers: { 'Content-Type': 'application/json', ...CORS },
      });
    }

    // 로그인 — 세션 토큰 발급
    if (path === '/login' && request.method === 'POST') {
      return handleLogin(request, env);
    }

    // 버그/피드백/문의 Discord 포럼 포스트
    if (path === '/report' && request.method === 'POST') {
      try {
        const data = await request.json();
        const result = await sendDiscordReport(env, data);
        return json(result);
      } catch(e) { return json({ ok: false, error: e.message }, 500); }
    }

    // Discord 채널 이미지/메시지 전송
    if (path === '/discord-send' && request.method === 'POST') {
      try {
        const data = await request.json();
        const result = await sendDiscordToChannel(env, data);
        return json(result);
      } catch(e) { return json({ ok: false, error: e.message }, 500); }
    }

    // 세션 유효성 확인용 ping
    if (path === '/session-ping' && request.method === 'POST') {
      const token = request.headers.get('X-Session-Token');
      const session = getSession(token);
      if (!session) return json({ ok: false, error: '로그인이 필요합니다' }, 401);
      return json({ ok: true, role: session.role, communityId: session.communityId || null, id: session.id || null });
    }

    // 외부 API 프록시 — 커뮤니티 개발자 설정에서 등록한 API 호출
    if (path === '/external-api-call' && request.method === 'POST') {
      const token = request.headers.get('X-Session-Token');
      const session = getSession(token);
      if (!session) return json({ ok: false, error: '로그인이 필요합니다' }, 403);
      let body;
      try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
      const { url, method = 'POST', headers = {}, body: reqBody } = body;
      if (!url) return json({ ok: false, error: 'url 누락' }, 400);
      // 기본 보안: http(s) 스킴만 허용
      if (!/^https?:\/\//i.test(url)) return json({ ok: false, error: '허용되지 않는 URL 형식' }, 400);
      try {
        const fetchOpts = { method, headers: { 'Content-Type': 'application/json', ...headers } };
        if (reqBody && !['GET','HEAD'].includes(method.toUpperCase())) fetchOpts.body = reqBody;
        const res = await fetch(url, fetchOpts);
        let resBody;
        const ct = res.headers.get('content-type') || '';
        try { resBody = ct.includes('application/json') ? await res.json() : await res.text(); } catch { resBody = null; }
        return json({ ok: res.ok, status: res.status, body: resBody });
      } catch(e) { return json({ ok: false, error: e.message }, 500); }
    }

    // 잘못 생성된 match_index 데이터 정리 (마스터 전용, 1회용)
    if (path === '/cleanup-match-index' && request.method === 'POST') {
      const token = request.headers.get('X-Session-Token');
      const session = getSession(token);
      if (!session || session.role !== 'master') return json({ ok: false, error: '마스터 권한 필요' }, 403);
      try {
        const dbUrl = env.FB_DATABASE_URL;
        const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
        // communities 전체 조회
        const commRes = await fetch(dbUrl + '/communities.json' + authQ);
        const communities = await commRes.json();
        let cleaned = 0;
        if (communities) {
          for (const [cid, commData] of Object.entries(communities)) {
            if (!commData || !commData.matches) continue;
            for (const matchId of Object.keys(commData.matches)) {
              // match_index 로 시작하는 잘못된 키 삭제
              if (matchId.startsWith('match_index')) {
                await fetch(dbUrl + '/communities/' + cid + '/matches/' + matchId + '.json' + authQ, { method: 'DELETE' });
                cleaned++;
              }
            }
          }
        }
        return json({ ok: true, cleaned });
      } catch(e) { return json({ ok: false, error: e.message }, 500); }
    }

    // 알람 체크 수동 트리거 (마스터 전용, 테스트용)
    if (path === '/trigger-alarm-check' && request.method === 'POST') {
      const token = request.headers.get('X-Session-Token');
      const session = getSession(token);
      if (!session || session.role !== 'master') {
        return json({ ok: false, error: '마스터 권한 필요' }, 403);
      }
      try {
        await runAlarmCheck(env);
        return json({ ok: true, message: '알람 체크 완료', serverTime: new Date().toISOString() });
      } catch(e) {
        return json({ ok: false, error: e.message }, 500);
      }
    }

    // 커뮤니티 배너 이미지 저장 (128KB 제한 우회용 - 이미지만 별도 처리)
    if (path === '/community-image' && request.method === 'POST') {
      try {
        const token = request.headers.get('X-Session-Token');
        const session = getSession(token);
        if (!session) return json({ ok: false, error: '로그인이 필요합니다' }, 403);

        const { communityId, imageData } = await request.json();
        if (!communityId) return json({ ok: false, error: 'communityId 누락' }, 400);

        // 본인 커뮤니티이거나 마스터만 가능 (session에 communityId 없으면 마스터만)
        if (session.role !== 'master' && session.communityId !== communityId) {
          return json({ ok: false, error: '권한이 없습니다' }, 403);
        }

        const dbUrl  = env.FB_DATABASE_URL;
        const secret = env.FB_DB_SECRET;
        const authQ  = secret ? `?auth=${secret}` : '';
        const res = await fetch(`${dbUrl}/communities_info/${communityId}/bannerImage.json${authQ}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(imageData || null),
        });
        if (!res.ok) return json({ ok: false, error: 'DB 저장 실패: ' + res.status }, 500);
        return json({ ok: true });
      } catch(e) { return json({ ok: false, error: e.message }, 500); }
    }

    // 커뮤니티 신청 이메일 발송
    if (path === '/send-apply-email' && request.method === 'POST') {
      try {
        const data = await request.json();
        await sendApplyEmail(env, data);
        return json({ ok: true });
      } catch(e) { return json({ ok: false, error: e.message }, 500); }
    }

    // 임시 디버그
    if (path === '/debug-master' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false},400); }
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      const res = await fetch(`${dbUrl}/superadmin.json${authQ}`);
      const data = res.ok ? await res.json() : null;
      const parts = (body.token||'').split(':');
      const pwHash = parts.slice(2).join(':');
      return json({ superadmin_id: data?.id, superadmin_pw: data?.password, token_id: parts[1], token_hash: pwHash, match: data?.password === pwHash });
    }
    // DB 공개 읽기 프록시 (인증 불필요)
    if (path === '/db-public-read' && request.method === 'POST') {
      return handleDbPublicRead(request, env);
    }
    // your.gg API 프록시 (CORS 우회)
    if (path === '/yourgg-profile' && request.method === 'POST') {
      return handleYourGGProfile(request, env);
    }
    // deeplol 매치 리스트 프록시 (CORS 우회)
    if (path === '/deeplol-matches' && request.method === 'POST') {
      return handleDeeplolMatches(request, env);
    }
    // deeplol 매치 상세 프록시 (CORS 우회)
    if (path === '/deeplol-match' && request.method === 'POST') {
      return handleDeeplolMatch(request, env);
    }
    // deeplol 소환사 조회 (riotName+riotTag → puuId)
    if (path === '/deeplol-summoner' && request.method === 'POST') {
      return handleDeeplolSummoner(request, env);
    }
    if (path === '/chat-send' && request.method === 'POST') {
      return handleChatSend(request, env);
    }
    if (path === '/chat-clear' && request.method === 'POST') {
      return handleChatClear(request, env);
    }
    if (path === '/bid-submit' && request.method === 'POST') {
      return handleBidSubmit(request, env);
    }
    if (path === '/member-analysis-write' && request.method === 'POST') {
      return handleMemberAnalysisWrite(request, env);
    }
    if (path === '/member-analysis-read' && request.method === 'POST') {
      return handleMemberAnalysisRead(request, env);
    }
    if (path === '/member-ratings-read' && request.method === 'POST') {
      return handleMemberRatingsRead(request, env);
    }
    if (path === '/temp-tier-write' && request.method === 'POST') {
      return handleTempTierWrite(request, env);
    }
    if (path === '/temp-tiers-read' && request.method === 'POST') {
      return handleTempTiersRead(request, env);
    }
    if (path === '/rating-write' && request.method === 'POST') {
      return handleRatingWrite(request, env);
    }
    if (path === '/rating-batch-write' && request.method === 'POST') {
      return handleRatingBatchWrite(request, env);
    }
    if (path === '/rating-match-apply' && request.method === 'POST') {
      return handleRatingMatchApply(request, env);
    }
    // 마스터 전용 Cron 수동 실행 테스트
    // 딥롤 서버 정보 프록시 (캐시)
    if (path === '/server-info' && request.method === 'POST') {
      return handleServerInfo(request, env);
    }
    // 관찰 분석
    if (path === '/discord-notify' && request.method === 'POST') {
      return handleDiscordNotify(request, env);
    }
    if (path === '/notify-waitlist' && request.method === 'POST') {
      return handleNotifyWaitlist(request, env);
    }
    if (path === '/notify-waitlist-batch' && request.method === 'POST') {
      return handleNotifyWaitlistBatch(request, env);
    }
    if (path === '/row-effect-write' && request.method === 'POST') {
      return handleRowEffectWrite(request, env);
    }
    if (path === '/scout-categories-write' && request.method === 'POST') {
      return handleScoutCategoriesWrite(request, env);
    }
    if (path === '/scout-allow-write' && request.method === 'POST') {
      return handleScoutAllowWrite(request, env);
    }
    if (path === '/scout-ranked' && request.method === 'POST') {
      return handleScoutRanked(request, env);
    }
    // 관찰 분석 대상
    if (path === '/scout-targets-write' && request.method === 'POST') {
      return handleScoutTargetsWrite(request, env);
    }
    // 후원 목록
    if (path === '/donation-read' && request.method === 'POST') {
      return handleDonationRead(request, env);
    }
    if (path === '/donation-write' && request.method === 'POST') {
      return handleDonationWrite(request, env);
    }
    // 닉네임 히스토리
    if (path === '/nickname-history-write' && request.method === 'POST') {
      return handleNicknameHistoryWrite(request, env);
    }
    if (path === '/nickname-history-run' && request.method === 'POST') {
      return handleNicknameHistoryRun(request, env);
    }
    if (path === '/nickname-history-read' && request.method === 'POST') {
      return handleNicknameHistoryRead(request, env);
    }
    // 피크티어 경량 읽기

    if (path === '/peak-tiers-write' && request.method === 'POST') {
      return handlePeakTiersWrite(request, env);
    }
    if (path === '/peak-tiers-read' && request.method === 'POST') {
      return handlePeakTiersRead(request, env);
    }
    // 주간 미션
    if (path === '/weekly-mission-config-read' && request.method === 'POST') {
      return handleWeeklyMissionConfigRead(request, env);
    }
    if (path === '/weekly-mission-config-write' && request.method === 'POST') {
      return handleWeeklyMissionConfigWrite(request, env);
    }
    if (path === '/weekly-mission-count' && request.method === 'POST') {
      return handleWeeklyMissionCount(request, env);
    }
    if (path === '/weekly-mission-reward' && request.method === 'POST') {
      return handleWeeklyMissionReward(request, env);
    }
    if (path === '/weekly-mission-progress' && request.method === 'POST') {
      return handleWeeklyMissionProgress(request, env);
    }
    if (path === '/weekly-mission-rewards-read' && request.method === 'POST') {
      return handleWeeklyMissionRewardsRead(request, env);
    }
    // 개인 메모장
    if (path === '/memo-write' && request.method === 'POST') {
      return handleMemoWrite(request, env);
    }
    if (path === '/memo-read' && request.method === 'POST') {
      return handleMemoRead(request, env);
    }
    // Discord OAuth
    if (path === '/discord-oauth-url' && request.method === 'POST') {
      return handleDiscordOAuthUrl(request, env);
    }
    if (path === '/discord-oauth-callback' && request.method === 'POST') {
      return handleDiscordOAuthCallback(request, env);
    }
    // 메인(앱) 디스코드 로그인: 다른 창(아이폰 앱의 사파리 화면 등)에서 끝난 로그인을 원래 앱이 받아 가요
    if (path === '/discord-login-relay' && request.method === 'POST') {
      return handleDiscordLoginRelay(request, env);
    }
    // 내가 등록된(디스코드 연동) 커뮤니티 목록 + 로그인 토큰 연장
    // 메인 페이지 홍보: 모든 커뮤니티에서 '종료'가 아닌 멸망전 목록 (5분 캐시)
    // OBS 방송 오버레이: 커뮤니티에서 지금 진행 중인 내전(4·5단계)의 현재 대진 · 팀 · 멤버
    if (path === '/overlay-state' && request.method === 'GET') {
      return handleOverlayState(request, env);
    }
    if (path === '/overlay-wait-state' && request.method === 'GET') {
      return handleOverlayWaitState(request, env);
    }
    if (path === '/overlay-ad-state' && request.method === 'GET') {
      return handleOverlayAdState(request, env);
    }
    if (path === '/overlay-next-state' && request.method === 'GET') {
      return handleOverlayNextState(request, env);
    }
    if (path === '/overlay-highlight-state' && request.method === 'GET') {
      return handleOverlayHighlightState(request, env);
    }
    if (path === '/chzzk-clip-src' && request.method === 'GET') {
      return handleChzzkClipSrc(request, env);
    }
    if (path === '/dooms-live' && (request.method === 'GET' || request.method === 'POST')) {
      return handleDoomsLive(request, env);
    }
    if (path === '/my-communities' && request.method === 'POST') {
      return handleMyCommunities(request, env);
    }
    // 코멘트
    if (path === '/comment-write' && request.method === 'POST') {
      return handleCommentWrite(request, env);
    }
    if (path === '/comment-read' && request.method === 'POST') {
      return handleCommentRead(request, env);
    }
    if (path === '/comment-delete' && request.method === 'POST') {
      return handleCommentDelete(request, env);
    }
    // ── 소환사 연동 ──
    if (path === '/discord-link-set' && request.method === 'POST') {
      return handleDiscordLinkSet(request, env);
    }
    // 🔗 본인 소환사 계정 등록 (stats 페이지 · 디스코드 로그인 토큰으로 본인 확인)
    if (path === '/summoner-link' && request.method === 'POST') {
      return handleSummonerLink(request, env);
    }
    // 💰 포인트 (커뮤니티 화폐)
    if (path === '/points' && request.method === 'POST') {
      return handlePoints(request, env);
    }
    // ♟️ 롤토체스 랭킹 (롤 전적과 따로)
    if (path === '/tft' && request.method === 'POST') {
      return handleTft(request, env);
    }
    if (path === '/discord-link-get' && request.method === 'POST') {
      return handleDiscordLinkGet(request, env);
    }
    // ── 업적 수령 (디스코드 유저 전용) ──
    if (path === '/ach-claim' && request.method === 'POST') {
      return handleAchClaim(request, env);
    }
    if (path === '/ach-request' && request.method === 'POST') {
      return handleAchRequest(request, env);
    }
    if (path === '/discord-link-delete' && request.method === 'POST') {
      return handleDiscordLinkDelete(request, env);
    }
    if (path === '/discord-link-update' && request.method === 'POST') {
      return handleDiscordLinkUpdate(request, env);
    }
    // 밸투라고소: 진행자(시작·재전송·강제 집행·초기화) / 참여자(상태·동의·출석·투표·후보 제출·최종 확정)
    if (path === '/doom' && request.method === 'POST') {
      return handleDoom(request, env);
    }
    // 내전 진행 중 이상 상황 자동 기록 (팀 정보 사라짐 · 빈 대진표 등) → diag_logs/{cid}/{matchId}/{시각}
    if (path === '/diag-log' && request.method === 'POST') {
      return handleDiagLog(request, env);
    }
    // 멸망전 링크 미리보기: 봇에게는 OG, 사람은 멸망전 페이지로 바로 이동
    if (path === '/doom-og' && (request.method === 'GET' || request.method === 'HEAD')) {
      return handleDoomOg(request, env);
    }
    if (path === '/balvote' && request.method === 'POST') {
      return handleBalVote(request, env);
    }
    // 멸망전 AI 분석 권한 (마스터가 디스코드 연동된 소환사 계정을 골라 부여)
    if (path === '/doom-ai-access' && request.method === 'POST') {
      return handleDoomAiAccess(request, env);
    }
    if (path === '/discord-link-list' && request.method === 'POST') {
      return handleDiscordLinkList(request, env);
    }
    if (path === '/admin-verify' && request.method === 'POST') {
      return handleAdminVerify(request, env);
    }
    if (path === '/solo-rank-stats-write' && request.method === 'POST') {
      return handleSoloRankStatsWrite(request, env);
    }
    if (path === '/solo-rank-stats-read' && request.method === 'POST') {
      return handleSoloRankStatsRead(request, env);
    }
    if (path === '/cron-rating-test' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
      let session = getSession(body.token);
      // 토큰 실패 시 id/pw로 직접 검증
      if (!session && body.adminId && body.adminPw) {
        const dbUrl2 = env.FB_DATABASE_URL;
        const secret2 = env.FB_DB_SECRET;
        const authQ2 = secret2 ? '?auth=' + secret2 : '';
        try {
          const saltRes = await fetch(dbUrl2 + '/master/salt.json' + authQ2);
          if (saltRes.ok) {
            const salt = await saltRes.json();
            if (salt) {
              const enc = new TextEncoder();
              const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(body.adminPw + salt));
              const hashHex = Array.from(new Uint8Array(hashBuf)).map(b=>b.toString(16).padStart(2,'0')).join('');
              const mr = await fetch(dbUrl2 + '/master.json' + authQ2);
              if (mr.ok) { const master = await mr.json(); if (master?.id === body.adminId && master?.pw === hashHex) session = { role: 'master' }; }
            }
          }
        } catch(e) {}
      }
      console.log('[cron-test] session:', session?.role, 'adminId:', body.adminId ? 'yes' : 'no');
      if (!session || session.role !== 'master') return json({ok:false,error:'마스터 권한 필요 (session:'+session?.role+')'},403);
      try {
        await runScheduledRatingCalc(env);
        return json({ok:true, message:'Cron 실행 완료'});
      } catch(e) {
        console.error('[cron-test] 오류:', e.message);
        return json({ok:false, error: e.message});
      }
    }
    if (path === '/cron-nickname-test' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false},400); }
      const [_, err] = await requireMaster({json: async()=>body, headers:{get:()=>null}}, env);
      if (err) return err;
      try {
        await runDailyNicknameCheck(env);
        return json({ok:true, message:'닉네임 체크 완료'});
      } catch(e) { return json({ok:false, error: e.message}); }
    }
    if (path === '/cron-season-test' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ok:false},400); }
      const [_, err] = await requireMaster({json: async()=>body, headers:{get:()=>null}}, env);
      if (err) return err;
      try {
        await runSeasonAutoProcess(env);
        return json({ok:true, message:'시즌 처리 완료'});
      } catch(e) { return json({ok:false, error: e.message}); }
    }
    if (path === '/rating-match-revert' && request.method === 'POST') {
      return handleRatingMatchRevert(request, env);
    }
    if (path === '/rating-read' && request.method === 'POST') {
      return handleRatingRead(request, env);
    }
    if (path === '/rating-log-write' && request.method === 'POST') {
      return handleRatingLogWrite(request, env);
    }
    if (path === '/rating-log-read' && request.method === 'POST') {
      return handleRatingLogRead(request, env);
    }

    // DB 읽기 프록시 (마스터 전용 경로)
    if (path === '/db-read' && request.method === 'POST') {
      return handleDbRead(request, env);
    }

    // DB 쓰기 프록시 — 세션 토큰 검증 후 Firebase REST API로 전달
    if (path === '/db-write' && request.method === 'POST') {
      return handleDbWrite(request, env, ctx);
    }

    // DB 삭제 프록시
    if (path === '/db-delete' && request.method === 'POST') {
      return handleDbDelete(request, env, ctx);
    }

    // ── 시즌 관리 ──
    // 캘린더 생일 등록 (디스코드 유저 ID 기반)
    if (path === '/calendar-birthday-write' && request.method === 'POST') {
      return handleCalendarBirthdayWrite(request, env);
    }
    if (path === '/calendar-birthday-delete' && request.method === 'POST') {
      return handleCalendarBirthdayDelete(request, env);
    }
    if (path === '/calendar-event-write' && request.method === 'POST') {
      return handleCalendarEventWrite(request, env);
    }
    if (path === '/season-list' && request.method === 'POST') {
      return handleSeasonList(request, env);
    }
    if (path === '/season-write' && request.method === 'POST') {
      return handleSeasonWrite(request, env);
    }
    if (path === '/season-delete' && request.method === 'POST') {
      return handleSeasonDelete(request, env);
    }
    if (path === '/season-snapshot' && request.method === 'POST') {
      return handleSeasonSnapshot(request, env);
    }
    if (path === '/season-stats' && request.method === 'POST') {
      return handleSeasonStats(request, env);
    }

    if (path === '/season-rename' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
      const { communityId, seasonId, name, token } = body;
      if (!communityId || !seasonId || !name) return json({ ok: false, error: '필수 파라미터 누락' }, 400);
      const session = getSession(token);
      if (!session || (session.role !== 'master' && session.role !== 'admin')) return json({ ok: false, error: '권한 없음' }, 403);
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth=' + secret : '';
      const res = await fetch(`${dbUrl}/communities/${communityId}/seasons/${seasonId}/name.json${authQ}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(name)
      });
      if (!res.ok) return json({ ok: false, error: '저장 실패' }, 500);
      return json({ ok: true });
    }

    if (path === '/season-cache-clear' && request.method === 'POST') {
      let body; try { body = await request.json(); } catch { return json({ ok: false }, 400); }
      const { communityId, seasonId } = body;
      if (communityId && seasonId) {
        await invalidateCache('season-stats-' + communityId + '-' + seasonId);
      }
      return json({ ok: true });
    }

    const key = env.RIOT_API_KEY;
    if (!key) return json({ error: 'RIOT_API_KEY 환경변수가 설정되지 않았습니다' }, 500);

    if (path === '/' || path === '')   return handleSummoner(url, key);
    if (path === '/match')             return handleMatch(url, key);
    if (path === '/recent-custom')     return handleRecentCustom(url, key);
    return json({ error: '알 수 없는 경로' }, 404);
  },

  // ── Cron: 15분=알람체크·결과 자동 저장, 6시간=레이팅계산 ──
  async scheduled(event, env, ctx) {
    _setSignKey(env);
    const cron = event.cron;
    // 15분 스케줄러 (예전 5분 설정이 남아 있어도 같은 작업)
    if (cron === '*/15 * * * *' || cron === '*/5 * * * *') {
      ctx.waitUntil(runAlarmCheck(env));
      ctx.waitUntil(runAutoResultCheck(env).catch(e => console.error('[auto-result]', e.message)));   // 내전 결과 자동 저장
      ctx.waitUntil(runAutoMatchExpire(env).catch(e => console.error('[auto-match]', e.message)));   // 자율 내전 1시간 지나면 쫑
    } else if (cron === '0 */6 * * *') {
      ctx.waitUntil(runScheduledRatingCalc(env));
    } else if (cron === '0 15 * * *') {
      // 매일 자정(KST) - 닉네임 변경 이력 체크
      ctx.waitUntil(runDailyNicknameCheck(env));
    } else if (cron === '0 16 * * *') {
      // 매일 KST 새벽 1시 - 시즌 자동 처리 (별도 invocation)
      ctx.waitUntil(runSeasonAutoProcess(env));
    } else if (cron === '0 15 * * 0') {
      // 매주 일요일 자정(KST)
      ctx.waitUntil(runScheduledRatingCalc(env));
    } else {
      ctx.waitUntil(Promise.all([runAlarmCheck(env), runScheduledRatingCalc(env)]));
    }
  },
};
export default _WORKER;

// ══════════════════════════════════════════════════
// 내전 결과 자동 저장
//   - 4단계로 넘어갈 때(1회) auto_results/{matchId} = { cid, at: 4단계 진입 + 3시간 } 예약
//   - 15분 Cron 이 at 이 지난 예약을 꺼내 '확인함'으로 처리(예약 삭제 + autoResultChecked)한 뒤 1번만 탐색
//   - 팀 멤버들의 Riot 최근 경기에서, 4단계 진입 이후 10인 경기 중
//     블루 5명 중 3명+ 가 한 팀, 레드 5명 중 3명+ 가 다른 팀이면 그 두 팀의 경기로 판단 (20인이면 모든 팀 조합 대상)
//   - 찾은 경기들을 5단계 결과로 저장하고 내전 상태를 '내전 종료'로
//   - 팀에서 맞지 않은 멤버 1명 ↔ 참가자 1명만 남으면 그 참가자 계정을 멤버 디스코드 계정의 부계정 목록에 추가
//     (5단계 결과 화면의 선수 연결은 2명 이상 남아도 라인으로 짝지어 표시)
// ══════════════════════════════════════════════════
const _AUTO_RESULT_DELAY_MS = 3 * 60 * 60 * 1000;

async function runAutoResultCheck(env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const res = await fetch(`${dbUrl}/auto_results.json${authQ}`);
  if (!res.ok) return;
  const all = await res.json();
  if (!all) return;
  const now = Date.now();
  // 15분마다 1개씩만 (알람 체크와 같은 실행에서 호출 50개 제한을 나눠 쓰므로) — 나머지는 다음 실행에
  const due = Object.entries(all).filter(([, it]) => it && it.cid && (it.at || 0) <= now).sort((a, b) => (a[1].at || 0) - (b[1].at || 0)).slice(0, 1);
  for (const [matchId, it] of due) {
    // 먼저 '확인함' 처리 (예약 삭제) → 실패해도 다시 검사하지 않음
    await fetch(`${dbUrl}/auto_results/${matchId}.json${authQ}`, { method: 'DELETE' }).catch(() => {});
    try {
      const r = await _autoResultForMatch(it.cid, matchId, env, { budget: 28 });
      console.log('[auto-result]', matchId, JSON.stringify(r));
    } catch (e) {
      console.error('[auto-result] error', matchId, e.message);
      await fetch(`${dbUrl}/communities/${it.cid}/matches/${matchId}.json${authQ}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoResultChecked: true, autoResult: { at: Date.now(), games: 0, error: String(e.message || e).slice(0, 200) } }),
      }).catch(() => {});
    }
  }
}

function _arKey(name, tag) { return (String(name || '').trim() + '#' + String(tag || '').trim()).toLowerCase(); }
function _arArr(v) { return Array.isArray(v) ? v.filter(Boolean) : (v && typeof v === 'object' ? Object.values(v).filter(Boolean) : []); }

// 라인 표기 통일 → Riot teamPosition (TOP/JUNGLE/MIDDLE/BOTTOM/UTILITY)
function _arPos(l) {
  const k = String(l || '').trim().toLowerCase();
  return ({ top: 'TOP', jg: 'JUNGLE', jungle: 'JUNGLE', jug: 'JUNGLE', mid: 'MIDDLE', middle: 'MIDDLE',
            bot: 'BOTTOM', adc: 'BOTTOM', bottom: 'BOTTOM', ad: 'BOTTOM', sup: 'UTILITY', support: 'UTILITY', utility: 'UTILITY', spt: 'UTILITY' })[k] || '';
}
// 맞지 않은 멤버(um) ↔ 맞지 않은 참가자(up) 짝짓기. 확실한 짝만 돌려줌
function _arPairUnmatched(um, up) {
  if (!um.length || !up.length) return [];
  if (um.length === 1 && up.length === 1) return [[um[0], up[0]]];
  const pairs = [], usedM = new Set(), usedP = new Set();
  // 1) 확정 라인(라인고정 배정 라인, 없으면 주라인)이 같은 참가자가 딱 1명일 때
  // 2) 남은 사람은 부라인으로 한 번 더
  const rounds = [x => [x._lane || _arPos(x.mainLane)], x => [].concat(x.subLane || [], x.subLanes || []).map(_arPos)];
  for (const laneOf of rounds) {
    const byPos = {};
    up.filter(p => !usedP.has(p.puuid)).forEach(p => { const k = p.teamPosition || p.individualPosition || ''; (byPos[k] = byPos[k] || []).push(p); });
    const want = {};
    um.filter(x => !usedM.has(x.id)).forEach(x => laneOf(x).filter(Boolean).forEach(l => { (want[l] = want[l] || []).push(x); }));
    Object.keys(want).forEach(l => {
      const ms = want[l].filter(x => !usedM.has(x.id)), ps = (byPos[l] || []).filter(p => !usedP.has(p.puuid));
      if (ms.length === 1 && ps.length === 1) { pairs.push([ms[0], ps[0]]); usedM.add(ms[0].id); usedP.add(ps[0].puuid); }
    });
  }
  // 3) 그래도 1명씩만 남으면 그 둘을 짝
  const rm = um.filter(x => !usedM.has(x.id)), rp = up.filter(p => !usedP.has(p.puuid));
  if (rm.length === 1 && rp.length === 1) pairs.push([rm[0], rp[0]]);
  return pairs;
}

function _arTeams(m) {
  let teams = _arArr(m._teams).filter(t => _arArr(t.members).length);
  if (!teams.length && m._laneTeams) {
    teams = _arArr(m._laneTeams).map(t => {
      const mem = ['top', 'jg', 'mid', 'bot', 'sup'].map(s => t.slots && t.slots[s]).filter(Boolean);
      return { id: t.id, name: t.name, captainId: t.captainId || null, members: mem };
    }).filter(t => t.members.length);
  }
  // 라인고정 내전이면 멤버별 배정 라인
  const slotLane = {};
  _arArr(m._laneTeams).forEach(t => ['top', 'jg', 'mid', 'bot', 'sup'].forEach(s => { const x = t.slots && t.slots[s]; if (x) slotLane[x.id] = _arPos(s); }));
  return teams.map(t => ({ ...t, members: _arArr(t.members).map(x => ({ ...x, _lane: slotLane[x.id] || '' })) }));
}
function _arTeamName(t, allMembers) {
  const cap = t.captainId != null ? (allMembers.find(x => x.id === t.captainId) || t.members.find(x => x.id === t.captainId)) : null;
  if (cap) return cap.name + ' 팀';
  return t.name || ('팀 ' + t.id);
}

// Riot 경기 → 5단계 gameData (웹의 parseRiotMatchData 와 같은 모양)
function _arGameData(data, teamA, teamB, blueIsA) {
  const info = data.info;
  const participants = info.participants || [];
  const dur = info.gameDuration || 0;
  const duration = `${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}`;
  const verMatch = (info.gameVersion || '').match(/^(\d+\.\d+)/);
  const ddVer = verMatch ? verMatch[1] + '.1' : '16.14.1';
  const teamAId = blueIsA ? 100 : 200, teamBId = blueIsA ? 200 : 100;
  const POS_ORDER = { TOP: 0, JUNGLE: 1, MIDDLE: 2, BOTTOM: 3, UTILITY: 4 };
  const toPlayer = (p) => ({
    name: p.riotIdGameName || p.summonerName || '소환사',
    champion: p.championName || '?',
    k: p.kills || 0, d: p.deaths || 0, a: p.assists || 0,
    dmg: p.totalDamageDealtToChampions || 0,
    gold: p.goldEarned || 0,
    cs: (p.totalMinionsKilled || 0) + (p.neutralMinionsKilled || 0),
    wards: (p.wardsPlaced || 0) + (p.visionWardsBoughtInGame || 0),
    tankDmg: p.damageSelfMitigated || 0,
    win: p.win || false,
    items: [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5, p.item6].map(id => id || 0),
    pos: p.teamPosition || p.individualPosition || 'UTILITY',
  });
  const used = new Set();
  const matchMember = (member, tid, puuSet) => {
    const p = participants.find(p => p.teamId === tid && !used.has(p.puuid) && (
      (member.puuid && p.puuid === member.puuid) || (puuSet && puuSet.has(p.puuid)) ||
      (p.riotIdGameName && member.name && p.riotIdGameName.trim().toLowerCase() === String(member.name).trim().toLowerCase())));
    if (p) { used.add(p.puuid); return toPlayer(p); }
    return null;
  };
  const buildTeam = (team, tid) => {
    const tp = participants.filter(p => p.teamId === tid);
    const first = team.members.map(m => matchMember(m, tid, m._puus));
    // 안 맞은 멤버는 라인으로 짝지어 연결 (부계정 판단과 같은 규칙)
    const pairs = _arPairUnmatched(team.members.filter((m, i) => !first[i]), tp.filter(p => !used.has(p.puuid)));
    pairs.forEach(([mm, pp]) => { const i = team.members.indexOf(mm); used.add(pp.puuid); first[i] = toPlayer(pp); });
    const result = team.members.map((m, i) => {
      if (first[i]) return first[i];
      const fb = tp.find(p => !used.has(p.puuid));
      if (fb) { used.add(fb.puuid); return toPlayer(fb); }
      return { name: m.name, champion: '?', k: 0, d: 0, a: 0, dmg: 0, gold: 0, cs: 0, win: false, items: [0, 0, 0, 0, 0, 0, 0] };
    });
    return result.sort((a, b) => (POS_ORDER[a.pos] ?? 9) - (POS_ORDER[b.pos] ?? 9));
  };
  return { duration, ddVer, startedAt: info.gameStartTimestamp || info.gameCreation || null, teamA: buildTeam(teamA, teamAId), teamB: buildTeam(teamB, teamBId) };
}

// opts.manual = 웹의 '게임 결과 가져오기' 버튼 (확인함 처리 안 함 → 예약된 스케줄러는 나중에 그대로 동작)
// ═══════════════════════════════════════════════════════════════
// 게임 상세 분석 (match-v5 + timeline 요약본)
// match_details/{KR_xxx} 에 요약본만 저장 → 다음부터는 Riot 호출 없이 바로 반환
// ═══════════════════════════════════════════════════════════════
const MD_VERSION = 1;
function _mdNormId(x) {
  const t = String(x || '').trim();
  if (/^\d+$/.test(t)) return 'KR_' + t;
  return /^[A-Za-z0-9]+_\d+$/.test(t) ? t.toUpperCase() : '';
}
function _mdSummarize(mid, data, tl) {
  const info = data.info || {};
  const parts = info.participants || [];
  const verM = String(info.gameVersion || '').match(/^(\d+\.\d+)/);
  const pidOf = {}; // participantId → index in p[]
  const p = parts.map((x, i) => {
    pidOf[x.participantId || (i + 1)] = i;
    const st = (x.perks && x.perks.styles) || [];
    const pri = st.find(s => s.description === 'primaryStyle') || st[0] || {};
    const sub = st.find(s => s.description === 'subStyle') || st[1] || {};
    const sp = (x.perks && x.perks.statPerks) || {};
    return {
      puuid: x.puuid || '', name: x.riotIdGameName || x.summonerName || '', tag: x.riotIdTagline || '',
      champ: x.championName || '', champId: x.championId || 0, team: x.teamId || 0,
      pos: x.teamPosition || x.individualPosition || '', lv: x.champLevel || 0,
      k: x.kills || 0, d: x.deaths || 0, a: x.assists || 0,
      cs: (x.totalMinionsKilled || 0) + (x.neutralMinionsKilled || 0),
      gold: x.goldEarned || 0, dmg: x.totalDamageDealtToChampions || 0,
      taken: x.totalDamageTaken || 0, vis: x.visionScore || 0, win: !!x.win,
      items: [x.item0, x.item1, x.item2, x.item3, x.item4, x.item5, x.item6].map(v => v || 0),
      spells: [x.summoner1Id || 0, x.summoner2Id || 0],
      rune: {
        p: pri.style || 0, s: sub.style || 0,
        perks: [...(pri.selections || []), ...(sub.selections || [])].map(s => s.perk || 0),
        shards: [sp.offense || 0, sp.flex || 0, sp.defense || 0],
      },
      build: [], skills: '',
    };
  });
  const teams = {};
  (info.teams || []).forEach(t => {
    const o = t.objectives || {};
    const n = k => (o[k] && o[k].kills) || 0;
    teams[t.teamId] = { win: !!t.win, obj: { kills: n('champion'), dragon: n('dragon'), baron: n('baron'), herald: n('riftHerald'), horde: n('horde'), atakhan: n('atakhan'), tower: n('tower'), inhib: n('inhibitor') } };
  });
  const out = {
    v: MD_VERSION, id: mid, ver: info.gameVersion || '', ddVer: verM ? verM[1] + '.1' : '',
    created: info.gameStartTimestamp || info.gameCreation || 0, dur: info.gameDuration || 0,
    queue: info.queueId != null ? info.queueId : null,
    teams, p, f: null, ev: [],
  };
  const frames = tl && tl.info && tl.info.frames;
  if (Array.isArray(frames) && frames.length) {
    // 타임라인 참가자 번호 → puuid 기준으로 다시 맞춤
    const tlP = (tl.info.participants || []);
    const map = {};
    tlP.forEach(tp => { const i = p.findIndex(x => x.puuid && x.puuid === tp.puuid); if (i >= 0) map[tp.participantId] = i; });
    const idx = pid => (map[pid] != null ? map[pid] : (pidOf[pid] != null ? pidOf[pid] : -1));
    const g = [], cs = [], xp = [], lv = [];
    frames.forEach(fr => {
      const pf = fr.participantFrames || {};
      const row = k => p.map(() => 0);
      const gr = row(), cr = row(), xr = row(), lr = row();
      Object.keys(pf).forEach(key => {
        const i = idx(+key); if (i < 0) return;
        const v = pf[key] || {};
        gr[i] = v.totalGold || 0; cr[i] = (v.minionsKilled || 0) + (v.jungleMinionsKilled || 0);
        xr[i] = v.xp || 0; lr[i] = v.level || 0;
      });
      g.push(gr); cs.push(cr); xp.push(xr); lv.push(lr);
    });
    out.f = { g, cs, xp, lv };
    const buys = p.map(() => []), skills = p.map(() => []);
    const sec = ms => Math.round((ms || 0) / 1000);
    frames.forEach(fr => (fr.events || []).forEach(e => {
      const t = sec(e.timestamp);
      switch (e.type) {
        case 'ITEM_PURCHASED': { const i = idx(e.participantId); if (i >= 0 && e.itemId) buys[i].push([t, e.itemId]); break; }
        case 'ITEM_UNDO': {
          const i = idx(e.participantId); if (i < 0) break;
          const b = buys[i];
          if (e.beforeId) { for (let j = b.length - 1; j >= 0; j--) if (b[j][1] === e.beforeId) { b.splice(j, 1); break; } }
          break;
        }
        case 'SKILL_LEVEL_UP': {
          const i = idx(e.participantId);
          if (i >= 0 && e.skillSlot >= 1 && e.skillSlot <= 4 && (e.levelUpType || 'NORMAL') === 'NORMAL') skills[i].push(e.skillSlot);
          break;
        }
        case 'CHAMPION_KILL': {
          const v = idx(e.victimId); if (v < 0) break;
          out.ev.push({ t, ty: 'kill', k: idx(e.killerId), v, as: (e.assistingParticipantIds || []).map(idx).filter(x => x >= 0) });
          break;
        }
        case 'ELITE_MONSTER_KILL': {
          const k = idx(e.killerId);
          const team = e.killerTeamId || (k >= 0 ? p[k].team : 0);
          out.ev.push({ t, ty: 'mon', m: e.monsterType || '', sub: e.monsterSubType || '', team, k });
          break;
        }
        case 'BUILDING_KILL': {
          // teamId = 건물을 잃은 팀 → 파괴한 팀으로 바꿔 저장
          const lost = e.teamId || 0;
          out.ev.push({ t, ty: 'bld', b: e.buildingType === 'INHIBITOR_BUILDING' ? 'inhib' : 'tower', lane: e.laneType || '', tier: e.towerType || '', team: lost === 100 ? 200 : lost === 200 ? 100 : 0, k: idx(e.killerId) });
          break;
        }
      }
    }));
    p.forEach((x, i) => { x.build = buys[i]; x.skills = skills[i].join(''); });
    out.ev.sort((a, b) => a.t - b.t);
  }
  return out;
}
async function _mdFetch(env, mid, dataIn) {
  const key = env.RIOT_API_KEY || '';
  const base = `https://asia.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(mid)}`;
  const H = { headers: { 'X-Riot-Token': key } };
  const [mr, tr] = await Promise.all([
    dataIn ? null : fetch(base, H),
    fetch(base + '/timeline', H),
  ]);
  let data = dataIn;
  if (!data) {
    if (!mr.ok) return { error: mr.status === 404 ? '매치를 찾을 수 없습니다' : 'Riot API 오류 (' + mr.status + ')', status: mr.status === 404 ? 404 : 502 };
    data = await mr.json();
  }
  const tl = tr && tr.ok ? await tr.json().catch(() => null) : null;
  return { data, tl };
}
// 요약본 만들어서 저장 (이미 있으면 그대로)
async function _mdBuildStore(env, mid, dataIn) {
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const ref = `${dbUrl}/match_details/${mid}.json${authQ}`;
  const cur = await fetch(ref).then(r => r.ok ? r.json() : null).catch(() => null);
  if (cur && cur.v === MD_VERSION && cur.f) return { detail: cur, cached: true };
  const r = await _mdFetch(env, mid, dataIn);
  if (r.error) return r;
  if (!r.data || !r.data.info) return { error: '매치 정보가 비어 있습니다', status: 502 };
  // 내전 = 사용자 설정 게임 (일반 커스텀 queueId 0, 토너먼트 코드 내전 3130 등 — gameType 이 CUSTOM_GAME)
  const inf = r.data.info;
  if (!(inf.gameType === 'CUSTOM_GAME' || inf.queueId === 0 || inf.queueId === 3130)) return { error: '내전(사용자 설정 게임)만 상세 분석을 지원합니다', status: 400 };
  const detail = _mdSummarize(mid, r.data, r.tl);
  // 타임라인을 못 받았으면 저장하지 않고 이번만 반환 (다음에 다시 시도)
  if (detail.f) await fetch(ref, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(detail) }).catch(() => {});
  return { detail, cached: false };
}
async function handleMatchDetail(url, env) {
  const mid = _mdNormId(url.searchParams.get('id'));
  if (!mid) return json({ ok: false, error: 'Match ID가 올바르지 않습니다' }, 400);
  try {
    const r = await _mdBuildStore(env, mid, null);
    if (r.error) return json({ ok: false, error: r.error }, r.status || 500);
    return new Response(JSON.stringify({ ok: true, cached: !!r.cached, detail: r.detail }), {
      status: 200, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': r.detail.f ? 'public, max-age=86400' : 'no-store' },
    });
  } catch (e) { return json({ ok: false, error: '서버 오류: ' + e.message }, 500); }
}

// 이미 저장된 경기(Match ID)는 건너뛰고 새로 찾은 경기만 추가
async function _autoResultForMatch(cid, matchId, env, opts) {
  const manual = !!(opts && opts.manual);
  // 워커 1회 실행당 외부 호출 50개 제한 → 직접 세면서 예산 안에서만 호출 (40인 내전 등 대인원 대비)
  const B = { used: 0, max: (opts && opts.budget) || 40 };
  const CARD_RESERVE = 6;   // 결과 카드 댓글 달기/수정용 (경기 찾기 다음에 추가로 씀)
  const postCard = async (mm) => {
    B.max += CARD_RESERVE;
    try { return await _postResultCard(cid, matchId, env, { sf, left, match: mm }); } catch (e) { console.error('[result-card]', e.message); return { ok: false, error: e.message }; }
  };
  const left = () => B.max - B.used;
  const sf = (u, o) => { if (B.used >= B.max) return Promise.reject(new Error('호출 한도')); B.used++; return fetch(u, o); };
  const markChecked = manual ? {} : { autoResultChecked: true };
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const key = env.RIOT_API_KEY || '';
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const patch = async (obj) => sf(`${base}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj) });

  const mr = await sf(`${base}.json${authQ}`);
  const m = mr.ok ? await mr.json() : null;
  if (!m) return { skip: 'no match' };
  if (!manual && m.autoResultChecked) return { skip: 'already checked' };
  if (m.jjong) { if (!manual) await patch(markChecked); return { skip: 'jjong', error: '쫑 처리된 내전입니다' }; }
  // 이미 저장된 경기 (중복 저장 방지)
  const normId = (x) => { const t = String(x || '').trim(); return /^\d+$/.test(t) ? 'KR_' + t : t.toUpperCase(); };
  const existing = _arArr(m._resultMatches);
  const existingCodes = new Set(existing.map(r => r && normId(r.customCode)).filter(Boolean));
  let diag = null, startMsOut = null, diagCard = null;
  const noGames = async (note) => {
    // 새 경기가 없어도 이미 저장된 결과가 있으면 결과 카드 확인 (내용이 같으면 그대로, 다르면 수정)
    if (existing.some(r => r && (r.winner === 'a' || r.winner === 'b'))) diagCard = await postCard(m);
    if (!manual) await patch({ autoResultChecked: true, autoResult: { at: Date.now(), games: 0, total: existingCodes.size, note: note || '', diag } });
    if (diag) diag.calls = B.used;
    return { ok: true, added: 0, total: existingCodes.size, note, diag, searchFrom: startMsOut, card: diagCard };
  };
  const teams = _arTeams(m);
  if (teams.length < 2) return noGames('팀 정보 없음');
  const allMembers = _arArr(m._members);

  // 소환사 계정 등록(메인 + 부계정)으로 멤버별 puuid 모으기
  const pr = await sf(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`);
  const profiles = pr.ok ? (await pr.json() || {}) : {};
  const profByKey = {}, profByDid = {};
  for (const [did, p] of Object.entries(profiles)) {
    if (!p || !p.riotName) continue;
    const ent = { did: p.discordId || did, p };
    profByKey[_arKey(p.riotName, p.riotTag)] = ent;
    profByDid[ent.did] = ent;
  }
  const profOf = (mem) => {
    const full = allMembers.find(x => x.id === mem.id) || {};
    const did = mem.discordId || full.discordId;
    return (did && profByDid[did]) || profByKey[_arKey(mem.name, mem.tag)] || null;
  };
  teams.forEach(t => t.members.forEach(mem => {
    const s = new Set();
    if (mem.puuid) s.add(mem.puuid);
    const ent = profOf(mem);
    if (ent) {
      if (ent.p.riotPuuid) s.add(ent.p.riotPuuid);
      _arArr(ent.p.subAccounts).forEach(a => { if (a.riotPuuid) s.add(a.riotPuuid); });
    }
    mem._puus = s;
    mem._key = _arKey(mem.name, mem.tag);
    mem._prof = ent;
  }));

  // 4단계 진입 이후 경기만 (예약이 없는 예전 내전은 시작 시간, 그것도 없으면 최근 24시간)
  let _base = m.stage4At || (m.autoResultAt ? m.autoResultAt - _AUTO_RESULT_DELAY_MS : 0);
  if (!_base && m.time && m.time !== 'mobasi') { const t = Date.parse(String(m.time).length <= 16 ? m.time + ':00+09:00' : m.time); if (!isNaN(t)) _base = t; }
  if (!_base) _base = Date.now() - 24 * 60 * 60 * 1000;
  let startMs = _base - 30 * 60 * 1000;
  // 스케줄러(자동): 내전을 만든 시간부터 (4단계로 늦게 넘어가도 그 전 게임까지 찾도록)
  if (!manual) {
    const _idTs = Number((/^match_(\d{12,})/.exec(String(matchId)) || [])[1] || 0);
    const _created = Number(m.createdAt || m._createdAt || 0) || _idTs;
    if (_created && _created < Date.now()) startMs = _created;
  }
  // 수동으로 가져올 때는 4단계 진입 시간과 상관없이 최근 24시간 이내 게임 전체
  //   (4단계로 늦게 넘어가서 그 전에 한 게임이 빠지는 경우 대비)
  if (manual) startMs = Date.now() - 24 * 60 * 60 * 1000;
  startMsOut = startMs;
  const startSec = Math.floor(startMs / 1000);
  // 후보 경기 ID 모으기: 팀이 많으면 팀당 인원을 줄임 (2팀 3명, 그 이상 2명)
  //   ① Riot 최근 경기 목록  ② deeplol 커스텀 경기 목록 (Riot 목록에 내전이 안 나오는 경우 대비, 남는 예산으로)
  diag = { riotLists: 0, riotIds: 0, dlLists: 0, dlIds: 0, cands: 0, details: 0, detailFail: 0, notTen: 0, early: 0, noMatch: 0, calls: 0 };
  const pick = [];
  const perTeam = teams.length <= 2 ? 3 : 2;
  // 팀마다 1명씩 돌아가며 순서 정함 → 예산이 모자라 중간에 끊겨도 모든 팀이 최소 1명씩 확인됨
  //   (경기마다 양 팀 1명씩이면 '2명 이상이 본 경기' 조건을 채움)
  const perTeamList = teams.map(t => {
    const ok = t.members.filter(x => x._puus.size || x._prof);
    ok.sort((a, b) => (b._puus.size ? 1 : 0) - (a._puus.size ? 1 : 0));   // Riot puuid 있는 사람 먼저
    return ok.slice(0, perTeam);
  });
  for (let k = 0; k < perTeam; k++) perTeamList.forEach(l => { if (l[k]) pick.push(l[k]); });
  // 경기 상세 조회·저장용으로 남겨둘 호출 수
  const RESERVE = Math.min(20, Math.max(8, teams.length * 2)) + 3;
  if (!pick.length) return noGames('멤버 puuid 없음');
  const DLH = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'application/json', 'Referer': 'https://www.deeplol.gg/', 'Origin': 'https://www.deeplol.gg' };
  const cnt = {};
  const add = (id, who) => { id = normId(id); if (!id) return; (cnt[id] = cnt[id] || new Set()).add(who); };
  // ① Riot 목록
  await Promise.all(pick.map(async (x, xi) => {
    const rp = [...x._puus][0];
    if (rp && left() > RESERVE) {
      try {
        const r = await sf(`https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${rp}/ids?startTime=${startSec}&count=30`, { headers: { 'X-Riot-Token': key } });
        if (r.ok) { const ids = await r.json() || []; diag.riotLists++; diag.riotIds += ids.length; ids.forEach(id => add(id, xi)); }
      } catch (e) {}
    }
  }));
  // ② deeplol 목록: 남는 예산으로 한 명씩
  for (let xi = 0; xi < pick.length; xi++) {
    const x = pick[xi];
    let dp = x._prof && x._prof.p.dlPuuid;
    if (left() - (dp ? 1 : 2) < RESERVE) break;
    if (!dp) { B.used++; dp = await _dlPuuidByRiotId(env, x.name, x.tag).catch(() => null); }
    if (dp) {
      try {
        const r = await sf(`https://b2c-api-cdn.deeplol.gg/match/matches?puu_id=${encodeURIComponent(dp)}&platform_id=KR&offset=0&count=20&queue_type=CUSTOM&champion_id=0&only_list=1&last_updated_at=1`, { headers: DLH });
        if (r.ok) {
          const j = await r.json();
          const lst = (j && j.match_id_list) || [];
          diag.dlLists++;
          lst.forEach(it => {
            const t = Number(it.match_creation_time || 0) * (Number(it.match_creation_time) > 1e12 ? 1 : 1000);
            if (t && t < startMs) return;
            diag.dlIds++;
            add(it.match_id, xi);
          });
        }
      } catch (e) {}
    }
  }
  // 이미 저장된 경기는 상세 조회 생략 (다시 눌러도 남은 경기부터 확인)
  const cands = Object.keys(cnt).sort((a, b) => cnt[b].size - cnt[a].size).filter(id => cnt[id].size >= 2 && !existingCodes.has(id)).slice(0, 20);
  diag.saved = Object.keys(cnt).filter(id => cnt[id].size >= 2 && existingCodes.has(id)).length;   // 목록에 보였지만 이미 저장된 경기
  diag.cands = cands.length;

  // 경기 판정
  const games = [];
  for (const mid of cands) {
    if (left() <= 3) { diag.budgetCut = (diag.budgetCut || 0) + 1; continue; }   // 저장할 호출은 남겨둠
    const r = await sf(`https://asia.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(mid)}`, { headers: { 'X-Riot-Token': key } });
    if (!r.ok) { diag.detailFail++; continue; }
    diag.details++;
    const data = await r.json();
    const info = data && data.info;
    const ps = (info && info.participants) || [];
    if (ps.length !== 10) { diag.notTen++; continue; }
    if ((info.gameCreation || 0) < startMs) { diag.early++; continue; }
    if (ps.some(p => p.gameEndedInEarlySurrender)) continue;   // 다시하기 제외
    const inTeam = (p, t) => t.members.some(x => x._puus.has(p.puuid) || x._key === _arKey(p.riotIdGameName, p.riotIdTagline));
    const best = (side, exclude) => {
      const sp = ps.filter(p => p.teamId === side);
      let bt = null, bc = 0;
      teams.forEach(t => {
        if (t === exclude) return;
        const c = sp.filter(p => inTeam(p, t)).length;
        if (c > bc) { bc = c; bt = t; }
      });
      return bc >= 3 ? bt : null;
    };
    const blueT = best(100, null);
    const redT = blueT ? best(200, blueT) : null;
    if (!blueT || !redT) { diag.noMatch++; continue; }
    games.push({ mid, data, blueT, redT, at: info.gameCreation || 0 });
  }
  games.sort((a, b) => a.at - b.at);
  const found = games.length;
  // 이미 저장된 경기는 빼고 새 경기만
  const newGames = games.filter(g => !existingCodes.has(normId(g.mid)));
  if (!newGames.length) return noGames((found || diag.saved) ? '새 경기 없음 (이미 저장된 ' + existingCodes.size + '경기)' : '맞는 경기 없음');

  // 결과 만들기 + 부계정 찾기
  const ser = (t) => ({ id: t.id, captainId: t.captainId || null, captainCode: t.captainCode || null, color: t.color || null, name: t.name || null,
    members: t.members.map(x => ({ id: x.id, name: x.name, puuid: x.puuid || '', tier: x.tier || '', mainLane: x.mainLane || '', subLane: x.subLane || null,
      icon: x.icon || '1', bidPrice: x.bidPrice || null, tag: x.tag || '', tierFull: x.tierFull || '' })) });
  const subAdds = [];
  // 이미 다른 사람 계정으로 알려진 puuid (팀 멤버 전원 + 등록된 메인·부계정) → 부계정 후보에서 제외
  const knownPuus = new Set();
  teams.forEach(t => t.members.forEach(x => x._puus.forEach(p => knownPuus.add(p))));
  Object.values(profiles || {}).forEach(p => {
    if (p && p.riotPuuid) knownPuus.add(p.riotPuuid);
    _arArr(p && p.subAccounts).forEach(a => { if (a.riotPuuid) knownPuus.add(a.riotPuuid); });
  });
  const knownNames = new Set(allMembers.map(x => _arKey(x.name, x.tag)));
  const rmsNew = newGames.map((g, i) => {
    const ps = g.data.info.participants;
    // 부계정: 팀에서 맞지 않은 멤버 1명 ↔ 맞지 않은 참가자 1명일 때만
    [[g.blueT, 100], [g.redT, 200]].forEach(([t, side]) => {
      const sp = ps.filter(p => p.teamId === side);
      const usedP = new Set(), usedM = new Set();
      t.members.forEach(x => {
        const p = sp.find(p => !usedP.has(p.puuid) && (x._puus.has(p.puuid) || x._key === _arKey(p.riotIdGameName, p.riotIdTagline)));
        if (p) { usedP.add(p.puuid); usedM.add(x.id); }
      });
      // 불일치가 멤버 1명 ↔ 참가자 1명일 때만 등록 (그 참가자가 이미 다른 사람 계정이면 제외)
      const um = t.members.filter(x => !usedM.has(x.id));
      const up = sp.filter(p => !usedP.has(p.puuid));
      if (um.length === 1 && up.length === 1) {
        const x = um[0], p = up[0];
        const known = knownPuus.has(p.puuid) || knownNames.has(_arKey(p.riotIdGameName, p.riotIdTagline));
        const blocked = x._prof && x._prof.p && x._prof.p.subBlock && x._prof.p.subBlock[_subKey(p.puuid)];   // 관리자가 해제한 부계정
        if (!known && !blocked && x._prof && p.puuid && p.puuid !== x._prof.p.riotPuuid) subAdds.push({ did: x._prof.did, p, matchId: g.mid });
      }
    });
    const win = (g.data.info.teams || []).find(t => t.win);
    return { g, blueWin: win ? win.teamId === 100 : null };
  });
  // 기존 결과에 합치기: 같은 두 팀의 빈 대진(Match ID 없음)이 있으면 그 자리에 채우고, 없으면 뒤에 추가
  const merged = existing.map(r => ({ ...r }));
  let nextId = merged.reduce((mx, r) => Math.max(mx, (r && r.id) || 0), 0) + 1;
  let autoNo = merged.filter(r => r && r.auto).length;
  rmsNew.forEach(({ g, blueWin }) => {
    const slot = merged.find(r => r && !r.customCode && !r.gameData && r.teamA && r.teamB &&
      ((r.teamA.id === g.blueT.id && r.teamB.id === g.redT.id) || (r.teamA.id === g.redT.id && r.teamB.id === g.blueT.id)));
    if (slot) {
      const blueIsA = slot.teamA.id === g.blueT.id;
      const tA = blueIsA ? g.blueT : g.redT, tB = blueIsA ? g.redT : g.blueT;
      Object.assign(slot, {
        winner: blueWin == null ? null : ((blueWin === blueIsA) ? 'a' : 'b'),
        customCode: g.mid, gameData: _arGameData(g.data, tA, tB, blueIsA),
        fetching: false, saved: true, auto: true,
      });
      return;
    }
    autoNo++;
    merged.push({
      id: nextId++,
      label: `${_arTeamName(g.blueT, allMembers)} vs ${_arTeamName(g.redT, allMembers)} (자동 기록 ${autoNo})`,
      teamA: ser(g.blueT), teamB: ser(g.redT),
      winner: blueWin == null ? null : (blueWin ? 'a' : 'b'), customCode: g.mid,
      gameData: _arGameData(g.data, g.blueT, g.redT, true),
      fetching: false, isExtra: false, extraId: null, saved: true, auto: true,
    });
  });

  // 부계정 목록에 추가 (메인 계정 외) — 결과 저장 1번은 남겨둠
  for (const s of subAdds) {
    if (left() <= 1) break;
    await sf(`${dbUrl}/communities/${cid}/discord_profiles/${s.did}/subAccounts/${encodeURIComponent(s.p.puuid).replace(/[.#$\[\]]/g, '_')}.json${authQ}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ riotName: s.p.riotIdGameName || '', riotTag: s.p.riotIdTagline || '', riotPuuid: s.p.puuid, addedAt: Date.now(), fromMatch: matchId, fromGame: s.matchId }),
    }).catch(() => {});
  }

  const now = Date.now();
  const added = rmsNew.length, total = existingCodes.size + added;
  const info = { at: now, games: added, total, matchIds: newGames.map(g => g.mid), subAccounts: subAdds.length };
  const w = await patch({
    _resultMatches: merged,
    status: '내전 종료',
    _currentScreen: 'screen-5',
    ...(manual ? { autoResultManual: info } : { autoResultChecked: true, autoResult: info }),
    _version: (m._version || 0) + 1,
    _updatedAt: now,
  });
  if (w.ok) await mdClean(env, cid, matchId, 'auto-result').catch(() => {});   // 자동 결과 저장으로 내전 종료 → 음성방 정리 · 코드 반납
  // ⚔️ 내전 보상: 여기선 호출 한도(50개)가 빠듯해서 '보상 대기'만 적어 두고, 다음 포인트 요청 때 처리해요
  if (w.ok) { B.used++; await fetch(`${dbUrl}/points/${cid}/mrq/${matchId}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Date.now()) }).catch(() => {}); }
  // 포럼 포스트에 결과 카드 댓글 달기/수정
  const card = w.ok ? await postCard({ ...m, _resultMatches: merged, status: '내전 종료' }) : null;
  // 새 경기 상세 분석 요약본 미리 저장 — 남는 예산으로만 (못 하면 처음 열 때 만들어짐)
  for (const g of newGames) { if (left() < 4) break; B.used += 3; try { await _mdBuildStore(env, g.mid, g.data); } catch (e) {} }
  return { ok: w.ok, added, total, found, subAccounts: subAdds.length, card, diag: Object.assign(diag || {}, { calls: B.used }) };
}

// ═══════════════════════════════════════════════════════════════
// 내전 결과 카드 (포럼 포스트 댓글, 임베드)
//   팀끼리 붙은 대진마다 카드 1장: 진행자 · 실제 첫 게임 시작 시간 · 스코어 · 양 팀 라인별 명단
//   discordForumThread.resultMsgIds / resultHash 로 이미 단 댓글을 찾아 내용이 다를 때만 수정
// ═══════════════════════════════════════════════════════════════
const _RC_LANE = { TOP: ['🛡️', '탑'], JUNGLE: ['🌲', '정글'], MIDDLE: ['🔮', '미드'], BOTTOM: ['🏹', '원딜'], UTILITY: ['💉', '서폿'] };
const _RC_POS_OF_LANE = { top: 'TOP', jg: 'JUNGLE', mid: 'MIDDLE', bot: 'BOTTOM', sup: 'UTILITY' };
const _RC_LANE_SHORT = { top: 'TOP', jg: 'JG', mid: 'MID', bot: 'AD', sup: 'SUP' };
const _RC_TIER = { IRON: 'I', BRONZE: 'B', SILVER: 'S', GOLD: 'G', PLATINUM: 'P', EMERALD: 'E', DIAMOND: 'D', MASTER: 'M', GRANDMASTER: 'GM', CHALLENGER: 'C', UNRANKED: 'U' };
const _rcArr = (v) => Array.isArray(v) ? v.filter(Boolean) : (v && typeof v === 'object' ? Object.values(v).filter(Boolean) : []);
function _rcTeamName(team) {
  if (!team) return '?';
  const mem = _rcArr(team.members);
  const cap = (team.captainId != null && mem.find(x => String(x.id) === String(team.captainId))) || null;
  if (cap && cap.name) return `${cap.name} 팀`;
  if (team.name) return team.name;
  return mem[0] && mem[0].name ? `${mem[0].name} 팀` : `팀 ${team.id || ''}`.trim();
}
function _rcTeamKey(team) {
  if (!team) return '?';
  if (team.captainId != null) return 'c' + team.captainId;
  if (team.id != null) return 't' + team.id;
  return 'n' + _rcTeamName(team);
}
// 팀 명단: 마지막 게임에서 실제로 선 라인 기준 (없으면 주라인)
function _rcRoster(team, gameSide) {
  const mem = _rcArr(team && team.members);
  const posByName = {};
  _rcArr(gameSide).forEach(p => { if (p && p.name && p.pos) posByName[String(p.name).trim().toLowerCase()] = p.pos; });
  const ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  const rows = mem.map((m, i) => {
    const pos = posByName[String(m.name || '').trim().toLowerCase()] || _RC_POS_OF_LANE[m.mainLane] || '';
    const tier = String(m.tier || (m.tierFull || '').split(' ')[0] || 'UNRANKED').toUpperCase();
    const lanes = [m.mainLane].concat(Array.isArray(m.subLane) ? m.subLane : (m.subLane ? [m.subLane] : []))
      .filter(Boolean).map(l => _RC_LANE_SHORT[l] || '').filter(Boolean);
    const L = _RC_LANE[pos] || ['▫️', '-'];
    return { o: ORDER.indexOf(pos) < 0 ? 9 : ORDER.indexOf(pos), i,
      line: `${L[0]} ${L[1]}: ${m.name || '?'}${m.tag ? '#' + m.tag : ''} ${_RC_TIER[tier] || ''}${lanes.length ? ' ' + [...new Set(lanes)].join('/') : ''}`.replace(/\s+$/, '') };
  });
  rows.sort((a, b) => a.o - b.o || a.i - b.i);
  return rows.map(r => r.line).join('\n').slice(0, 1020) || '—';
}
// 결과 카드 내용 만들기 (게임 시작 시간이 없는 대진은 startOf 로 채움)
function _rcBuild(m, startOf) {
  const rms = _rcArr(m._resultMatches).filter(rm => rm && rm.teamA && rm.teamB && (rm.winner === 'a' || rm.winner === 'b'));
  if (!rms.length) return [];
  const pairs = new Map();
  rms.forEach(rm => {
    const ka = _rcTeamKey(rm.teamA), kb = _rcTeamKey(rm.teamB);
    const key = [ka, kb].sort().join('|');
    if (!pairs.has(key)) pairs.set(key, { first: ka <= kb ? rm.teamA : rm.teamB, second: ka <= kb ? rm.teamB : rm.teamA, kFirst: ka <= kb ? ka : kb, games: [] });
    pairs.get(key).games.push(rm);
  });
  const multi = pairs.size > 1;
  const embeds = [];
  pairs.forEach(pr => {
    let w1 = 0, w2 = 0, starts = [], autoN = 0;
    let last = null, lastSide1 = null, lastSide2 = null;
    pr.games.forEach(rm => {
      const aIsFirst = _rcTeamKey(rm.teamA) === pr.kFirst;
      const winFirst = (rm.winner === 'a') === aIsFirst;
      if (winFirst) w1++; else w2++;
      if (rm.auto) autoN++;
      const st = rm.gameData && rm.gameData.startedAt;
      if (st) starts.push(+st);
      if (rm.gameData) { last = rm; lastSide1 = aIsFirst ? rm.gameData.teamA : rm.gameData.teamB; lastSide2 = aIsFirst ? rm.gameData.teamB : rm.gameData.teamA; }
    });
    let start = starts.length ? Math.min(...starts) : null;
    if (!start && startOf) start = startOf(pr.games) || null;
    const n1 = _rcTeamName(pr.first), n2 = _rcTeamName(pr.second);
    const done = String(m.status || '') === '내전 종료';
    const status = w1 === w2 ? `무승부 ${w1}:${w2}` : `${w1 > w2 ? n1 : n2} ${Math.max(w1, w2)}:${Math.min(w1, w2)} 승`;
    const desc = [
      `진행자: **${String(m.admin || '').split(',').map(x => x.trim()).filter(Boolean).join(', ') || '—'}**`,
      start ? `시작 시간: **<t:${Math.floor(start / 1000)}:f>**` : null,
      `상태: **${done ? '종료' : '진행 중'}: ${status}**`,
    ].filter(Boolean).join('\n');
    const mark = (wins, other) => wins > other ? ' 🏆 승' : wins < other ? ' 패' : ' 무';
    const games = pr.games.length;
    const how = autoN === games ? '자동 저장' : autoN ? '자동·수동 저장' : '수동 저장';
    embeds.push({
      title: `⚔️ ${m.name || '내전'}${multi ? ` · ${n1} vs ${n2}` : ''}`.slice(0, 250),
      description: desc,
      color: w1 === w2 ? 0x7D8797 : 0x2BD9C5,
      // 이긴 팀을 왼쪽(🟦)에
      fields: (w2 > w1 ? [[n2, w2, w1, pr.second, lastSide2], [n1, w1, w2, pr.first, lastSide1]] : [[n1, w1, w2, pr.first, lastSide1], [n2, w2, w1, pr.second, lastSide2]])
        .map(([n, a, b, t, side], i) => ({ name: `${i ? '🟥' : '🟦'} ${n}${mark(a, b)}`.slice(0, 250), value: _rcRoster(t, side), inline: true })),
      footer: { text: `${games}경기 · ${how} · 룽잉닷컴 5단계에서 결과를 수정할 수 있어요` },
    });
  });
  return embeds;
}
// 결과 카드 달기/수정. opts.sf = 호출 수 세는 fetch (자동 수집 예산), opts.match = 이미 읽은 내전 데이터
async function _postResultCard(cid, matchId, env, opts) {
  opts = opts || {};
  const f = opts.sf || fetch;
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken || !cid || !matchId) return { ok: false, error: 'no bot' };
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  let m = opts.match;
  if (!m) { const r = await f(`${base}.json${authQ}`); m = r.ok ? await r.json() : null; }
  if (!m) return { ok: false, error: '내전 없음' };
  let ft = m.discordForumThread || null;
  if (!ft) { const ftR = await f(`${base}/discordForumThread.json${authQ}`); ft = ftR.ok ? await ftR.json() : null; }
  if (!ft || !ft.threadId) return { ok: false, error: '포럼 포스트 없음' };
  // 시작 시간이 없는 옛 결과: 상세 분석 요약본 → Riot 경기 정보 순으로 한 번만 찾아봄
  const startCache = {};
  const startOf = (games) => startCache[games.map(g => g.customCode).join(',')] || null;
  const needStart = [];
  (function () {
    const rms = _rcArr(m._resultMatches).filter(rm => rm && (rm.winner === 'a' || rm.winner === 'b'));
    const pairs = {};
    rms.forEach(rm => { const k = [_rcTeamKey(rm.teamA), _rcTeamKey(rm.teamB)].sort().join('|'); (pairs[k] = pairs[k] || []).push(rm); });
    Object.values(pairs).forEach(g => { if (!g.some(rm => rm.gameData && rm.gameData.startedAt)) { const code = g.map(x => x.customCode).filter(Boolean)[0]; if (code) needStart.push({ g, code }); } });
  })();
  const left = opts.left || (() => 99);
  for (const it of needStart.slice(0, 3)) {
    if (left() < 6) break;   // 댓글 달기에 쓸 호출은 남겨둠
    let st = null;
    try {
      const md = await f(`${dbUrl}/match_details/${encodeURIComponent(it.code)}/created.json${authQ}`);
      st = md.ok ? await md.json() : null;
      if (!st && env.RIOT_API_KEY) {
        const rr = await f(`https://asia.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(it.code)}`, { headers: { 'X-Riot-Token': env.RIOT_API_KEY } });
        const d = rr.ok ? await rr.json() : null;
        st = d && d.info ? (d.info.gameStartTimestamp || d.info.gameCreation) : null;
      }
    } catch (e) {}
    if (st) startCache[it.g.map(g => g.customCode).join(',')] = st;
  }
  const embeds = _rcBuild(m, startOf);
  if (!embeds.length) return { ok: true, skipped: '결과 없음' };
  const msgs = [];
  for (let i = 0; i < embeds.length; i += 10) msgs.push({ content: i === 0 ? '🏁 **내전 결과**' : '', embeds: embeds.slice(i, i + 10), allowed_mentions: { parse: [] } });
  const hash = _simpleHash(JSON.stringify(msgs));
  const ids = _rcArr(ft.resultMsgIds).map(String);
  if (ids.length && ft.resultHash === hash && ids.length === msgs.length) return { ok: true, same: true };
  // 중간에 호출 한도가 끝나면 댓글 ID 를 못 남겨 중복 댓글이 생기므로, 모자라면 아예 다음 기회로
  if (left() < msgs.length + Math.max(0, ids.length - msgs.length) + 2) return { ok: false, error: '호출 한도 (다음 저장 때 다시 시도)' };
  const H = { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken };
  await f(`https://discord.com/api/v10/channels/${ft.threadId}`, { method: 'PATCH', headers: H, body: JSON.stringify({ archived: false }) }).catch(() => {});
  const out = [];
  for (let i = 0; i < msgs.length; i++) {
    let id = ids[i];
    if (id) {
      const r = await f(`https://discord.com/api/v10/channels/${ft.threadId}/messages/${id}`, { method: 'PATCH', headers: H, body: JSON.stringify(msgs[i]) }).catch(() => null);
      if (r && r.ok) { out.push(id); continue; }
      if (r && r.status !== 404) { console.error('[result-card] PATCH', r.status, (await r.text()).slice(0, 200)); out.push(id); continue; }
    }
    const r = await f(`https://discord.com/api/v10/channels/${ft.threadId}/messages`, { method: 'POST', headers: H, body: JSON.stringify(msgs[i]) }).catch(() => null);
    if (r && r.ok) { const d = await r.json(); if (d && d.id) out.push(String(d.id)); }
    else if (r) console.error('[result-card] POST', r.status, (await r.text()).slice(0, 200));
  }
  // 대진이 줄어서 남는 옛 카드 댓글은 삭제
  for (const id of ids.slice(msgs.length)) await f(`https://discord.com/api/v10/channels/${ft.threadId}/messages/${id}`, { method: 'DELETE', headers: H }).catch(() => {});
  await f(`${base}/discordForumThread.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resultMsgIds: out, resultHash: hash }) }).catch(() => {});
  return { ok: true, posted: out.length };
}

// ── 4단계 팀 정보 → 디스코드 내전 기록 채널 (communities_info.discordChannelId) ──
//   matches/{id}/discordTeamPost = { channelId, msgIds[], hash } 로 올린 메시지를 기억 → 다시 4단계로 오면 수정
function _splitDiscordText(text, max) {
  max = max || 1990;
  const out = [];
  let cur = '';
  // 팀 단위(구분선 ━ 또는 빈 줄)로 나누고, 그래도 길면 줄 단위로
  const blocks = text.split(/\n(?=━)|\n(?=\n)/);
  const push = (piece) => {
    if ((cur ? cur.length + 1 : 0) + piece.length <= max) { cur = cur ? cur + '\n' + piece : piece; return; }
    if (cur) { out.push(cur); cur = ''; }
    if (piece.length <= max) { cur = piece; return; }
    piece.split('\n').forEach(line => {
      line = line.slice(0, max);
      if ((cur ? cur.length + 1 : 0) + line.length > max) { out.push(cur); cur = ''; }
      cur = cur ? cur + '\n' + line : line;
    });
  };
  blocks.forEach(push);
  if (cur) out.push(cur);
  return out;
}
// 디스코드용 팀 정보 메시지: 제목(큰 글씨) + 팀마다 색 띠 카드, 명단은 색이 들어간 고정폭 블록(ansi)
const _TP_ESC = '\u001b[';
const _TP_TIER_ANSI = { IRON: '0;30', BRONZE: '0;31', SILVER: '0;37', GOLD: '0;33', PLATINUM: '0;36', EMERALD: '0;32', DIAMOND: '0;34', MASTER: '0;35', GRANDMASTER: '1;31', CHALLENGER: '1;33', UNRANKED: '0;30' };
const _TP_TEAM = [['🔵', 0x3B82F6], ['🔴', 0xEF4444], ['🟢', 0x22C55E], ['🟡', 0xEAB308], ['🟣', 0xA855F7], ['🟠', 0xF97316]];
function _tpW(str) {   // 고정폭 글꼴에서 한글·전각은 2칸
  let w = 0;
  for (const ch of String(str)) { const c = ch.codePointAt(0); w += ((c >= 0x1100 && c <= 0x115F) || (c >= 0x2E80 && c <= 0xA4CF) || (c >= 0xAC00 && c <= 0xD7AF) || (c >= 0xF900 && c <= 0xFAFF) || (c >= 0xFE30 && c <= 0xFE4F) || (c >= 0xFF01 && c <= 0xFF60) || (c >= 0xFFE0 && c <= 0xFFE6)) ? 2 : 1; }
  return w;
}
const _tpPad = (s, w) => String(s) + ' '.repeat(Math.max(0, w - _tpW(s)));
const _tpC = (code, s) => `${_TP_ESC}${code}m${s}${_TP_ESC}0m`;
function _tpClip(s, n) { s = String(s || ''); let out = ''; for (const ch of s) { if (_tpW(out + ch) > n) return out + '…'; out += ch; } return out; }
function _teamPostMessages(d) {
  const teams = (Array.isArray(d.teams) ? d.teams : []).slice(0, 40);
  const people = teams.reduce((n, t) => n + (d.lane ? (t.slots || []).filter(x => x && x.m).length : (t.members || []).length), 0);
  const head = [
    `## ⚔️ ${_tpClip(d.name || '내전', 60)}`,
    `-# ${[d.admin ? '🎙️ 진행자 ' + _tpClip(d.admin, 40) : '', d.type || '', d.aram ? `${people}명` : `${teams.length}팀 · ${people}명`].filter(Boolean).join('  ·  ')}`,
  ].join('\n');
  // 색 코드 블록(ansi): 라인 = 밝은 회색, 티어 = 티어색 굵게, 닉네임#태그 = 흰색 굵게, 칸 맞춤
  const TIER_C = { IRON: '1;30', BRONZE: '1;31', SILVER: '1;37', GOLD: '1;33', PLATINUM: '1;36', EMERALD: '1;32', DIAMOND: '1;34', MASTER: '1;35', GRANDMASTER: '1;31', CHALLENGER: '1;33', UNRANKED: '1;30' };
  const clean = (x) => String(x || '').replace(/[`\u001b]/g, '');
  const nameOf = (m) => _tpClip(clean(m.name) + (m.tag ? '#' + clean(m.tag) : ''), 24);
  const tierC = (m) => TIER_C[m.tk] || '1;37';
  const crown = (m) => m.cap ? ' 👑' : '';
  const embeds = teams.map((t, ti) => {
    const [emo, color] = d.aram ? ['👥', 0x7DD3FC] : _TP_TEAM[ti % _TP_TEAM.length];   // 칼바람 내전: 팀 구분 없는 멤버 리스트 한 장
    let lines;
    if (d.lane) {
      const rows = (t.slots || []).map(sl => sl || {});
      const lw = Math.max(4, ...rows.map(r => _tpW(r.lane || '-')));
      const tw = Math.max(2, ...rows.filter(r => r.m).map(r => _tpW(clean(r.m.tier))));
      lines = rows.map(r => {
        const lane = _tpC('0;37', _tpPad(r.lane || '-', lw));
        if (!r.m) return `${lane}  ${_tpC('0;30', '미배치')}`;
        return `${lane}  ${_tpC(tierC(r.m), _tpPad(clean(r.m.tier), tw))}  ${_tpC('1;37', nameOf(r.m))}${crown(r.m)}`;
      });
    } else {
      const rows = t.members || [];
      const tw = Math.max(2, ...rows.map(m => _tpW(clean(m.tier))));
      const nw = Math.max(0, ...rows.map(m => _tpW(nameOf(m))));
      const mw = Math.max(0, ...rows.map(m => _tpW('주 ' + clean(m.main))));
      lines = rows.map(m => `${_tpC(tierC(m), _tpPad(clean(m.tier), tw))}  ${_tpC('1;37', _tpPad(nameOf(m), nw))}  ${_tpC('0;37', _tpPad('주 ' + clean(m.main), mw) + '  부 ' + clean(m.sub))}${crown(m)}`);
    }
    return { title: `${emo} ${_tpClip(t.name, 40)}`, color, description: ('```ansi\n' + lines.join('\n') + '\n```').slice(0, 4000) };
  });
  // 메시지 1개당 카드 10장 · 글자 합계 6000자 제한
  const msgs = [];
  let cur = [], size = head.length;
  const flush = () => { msgs.push({ content: msgs.length ? '' : head, embeds: cur, allowed_mentions: { parse: [] } }); cur = []; size = 0; };
  embeds.forEach(e => {
    const n = e.title.length + e.description.length;
    if (cur.length && (cur.length >= 10 || size + n > 5800)) flush();
    cur.push(e); size += n;
  });
  if (cur.length || !msgs.length) flush();
  return msgs.slice(0, 10);
}
async function _postTeamInfo(cid, matchId, text, env) {
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken) return { ok: false, error: 'BOT_TOKEN 없음' };
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const [chR, mR, tpR, achR, atR] = await Promise.all([
    fetch(`${dbUrl}/communities_info/${cid}/discordChannelId.json${authQ}`),
    fetch(`${base}/name.json${authQ}`),
    fetch(`${base}/discordTeamPost.json${authQ}`),
    fetch(`${dbUrl}/communities_info/${cid}/discordAramChannelId.json${authQ}`),
    fetch(`${base}/aramTeam.json${authQ}`),
  ]);
  // 2단계에서 칼바람 내전으로 진행한 내전은 칼바람 내전 기록 채널(설정돼 있으면)로 따로 올려요
  const aramCh = achR.ok ? await achR.json() : null, isAramTeam = atR.ok ? (await atR.json()) === true : false;
  const channelId = (isAramTeam && aramCh) ? aramCh : (chR.ok ? await chR.json() : null);
  if (!channelId) return { ok: true, skipped: '내전 기록 채널 ID 없음' };
  if (!(mR.ok && await mR.json())) return { ok: false, error: '존재하지 않는 내전' };
  const old = (tpR.ok ? await tpR.json() : null) || {};
  // data(객체) → 꾸민 메시지, text(문자열) → 예전처럼 글자 그대로
  const chunks = typeof text === 'object'
    ? _teamPostMessages(text)
    : _splitDiscordText(String(text).slice(0, 20000)).slice(0, 10).map(c => ({ content: c, allowed_mentions: { parse: [] } }));
  const hash = _simpleHash(String(channelId) + '|' + JSON.stringify(chunks));
  const sameCh = old.channelId && String(old.channelId) === String(channelId);
  let ids = sameCh ? _rcArr(old.msgIds).map(String) : [];
  const H = { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken };
  if (sameCh && old.hash === hash && ids.length === chunks.length) {
    // 내용이 같아도, 디스코드에서 메시지가 지워졌으면 다시 올려요
    const chk = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages/${ids[0]}`, { headers: H }).catch(() => null);
    if (!chk || chk.ok || chk.status !== 404) return { ok: true, skipped: '변경 없음' };
    ids = [];
  }
  // 채널이 바뀌었으면 예전 채널의 메시지는 지움
  if (!sameCh && old.channelId) {
    for (const id of _rcArr(old.msgIds)) await fetch(`https://discord.com/api/v10/channels/${old.channelId}/messages/${id}`, { method: 'DELETE', headers: H }).catch(() => {});
  }
  const edited = ids.length > 0;
  const out = [];
  let err = '';
  for (let i = 0; i < chunks.length; i++) {
    const body = JSON.stringify(Object.assign({ embeds: [] }, chunks[i]));
    const id = ids[i];
    if (id) {
      const r = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages/${id}`, { method: 'PATCH', headers: H, body }).catch(() => null);
      if (r && r.ok) { out.push(id); continue; }
      if (r && r.status !== 404) { err = 'Discord ' + r.status; out.push(id); continue; }
    }
    const r = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, { method: 'POST', headers: H, body }).catch(() => null);
    if (r && r.ok) { const d = await r.json(); if (d && d.id) out.push(String(d.id)); }
    else err = r ? ('Discord ' + r.status + ': ' + (await r.text()).slice(0, 150)) : '전송 실패';
  }
  // 팀 정보가 짧아져 남는 예전 메시지는 삭제
  for (const id of ids.slice(chunks.length)) await fetch(`https://discord.com/api/v10/channels/${channelId}/messages/${id}`, { method: 'DELETE', headers: H }).catch(() => {});
  await fetch(`${base}/discordTeamPost.json${authQ}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ channelId: String(channelId), msgIds: out, hash: err ? '' : hash, at: Date.now() }),
  }).catch(() => {});
  if (!out.length) return { ok: false, error: err || '전송 실패' };
  return { ok: true, edited, messages: out.length, error: err || undefined };
}

// ── Cron 알람 체크 ──
async function runAlarmCheck(env) {
  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ  = secret ? '?auth=' + secret : '';

  // notified=false인 알람만 Firebase 쿼리로 조회
  const queryQ = authQ
    ? authQ + '&orderBy="notified"&equalTo=false'
    : '?orderBy="notified"&equalTo=false';
  const res = await fetch(dbUrl + '/match_alarms.json' + queryQ);
  if (!res.ok) return;
  const data = await res.json();
  if (!data) return;

  const now = Date.now();
  const oneHour = 60 * 60 * 1000;

  const targets = Object.values(data).filter(a => {
    if (!a || !a.matchId) return false;
    const st = Number(a.startTime);
    if (isNaN(st)) return false;
    const diff = st - now;
    return diff >= 0 && diff <= oneHour;
  });

  if (!targets.length) return;

  const TOKEN = env.DISCORD_BOT_TOKEN;

  for (const alarm of targets) {
    try {
      // matchId로 커뮤니티 ID 조회 (match_index 경로)
      const idxRes = await fetch(dbUrl + '/match_index/' + alarm.matchId + '.json' + authQ);
      if (!idxRes.ok) continue;
      const communityId = await idxRes.json();
      if (!communityId) continue;

      // 매치 데이터 조회
      const matchRes = await fetch(dbUrl + '/communities/' + communityId + '/matches/' + alarm.matchId + '.json' + authQ);
      if (!matchRes.ok) continue;
      const matchData = await matchRes.json();
      if (!matchData) continue;

      // 커뮤니티 정보 조회
      const commRes = await fetch(dbUrl + '/communities_info/' + communityId + '.json' + authQ);
      if (!commRes.ok) continue;
      const commData = await commRes.json();
      if (!commData || !commData.alarmChannelId) continue;

      // Discord 메시지 전송
      const pad = n => String(n).padStart(2, '0');
      // KST = UTC+9
      const d = new Date(alarm.startTime + 9 * 60 * 60 * 1000);
      const year  = d.getUTCFullYear();
      const month = pad(d.getUTCMonth() + 1);
      const date  = pad(d.getUTCDate());
      const days  = ['일', '월', '화', '수', '목', '금', '토'];
      const day   = days[d.getUTCDay()];
      const hours = d.getUTCHours();
      const mins  = d.getUTCMinutes();
      const ampm  = hours < 12 ? '오전' : '오후';
      const h12   = hours % 12 === 0 ? 12 : hours % 12;
      const timeStr = year + '년' + month + '월' + date + '일(' + day + ') ' + ampm + ' ' + h12 + '시' + (mins > 0 ? ' ' + pad(mins) + '분' : '');

      const everyone = commData.alarmEveryone ? '@everyone\n' : '';
      const msg = everyone + '⏰ **[' + (matchData.name || '내전') + ']** 시작 1시간 전입니다!\n📅 ' + timeStr + '\n[진행자 : ' + (matchData.admin || '—') + ']';

      const discordRes = await fetch('https://discord.com/api/v10/channels/' + commData.alarmChannelId + '/messages', {
        method: 'POST',
        headers: { 'Authorization': 'Bot ' + TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: msg }),
      });

      if (discordRes.ok) {
        // notified = true 업데이트
        await fetch(dbUrl + '/match_alarms/' + alarm.matchId + '.json' + authQ, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notified: true, notifiedAt: now }),
        });
      }
    } catch(e) {
      console.error('[alarm]', alarm.matchId, e.message);
    }
  }
}

// ══ 로그인 — 세션 토큰 발급 ══
async function handleLogin(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }

  const { id, pw, type } = body;
  if (!id || !pw || !type) return json({ ok: false, error: '파라미터 누락' }, 400);

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const salt   = env.PW_SALT || 'lolket_v1';
  const pwHash = await sha256(pw + salt);
  const authQ  = secret ? `?auth=${secret}` : '';

  try {
    if (type === 'master') {
      const res  = await fetch(`${dbUrl}/superadmin.json${authQ}`);
      if (!res.ok) return json({ ok: false, error: 'DB 조회 실패: ' + res.status }, 500);
      const data = await res.json();
      if (!data || data.id !== id) return json({ ok: false, error: '아이디 또는 비밀번호가 틀렸습니다' }, 401);
      if (!await verifyPw(pw, pwHash, data.password)) return json({ ok: false, error: '아이디 또는 비밀번호가 틀렸습니다' }, 401);
      const { token, displaced } = issueSession(id, { role: 'master' });
      return json({ ok: true, role: 'master', token, displaced, masterPwHash: pwHash });
    }

    if (type === 'admin') {
      const res  = await fetch(`${dbUrl}/admin/${encodeURIComponent(id)}.json${authQ}`);
      if (!res.ok) return json({ ok: false, error: 'DB 조회 실패: ' + res.status }, 500);
      const data = await res.json();
      if (!data) return json({ ok: false, error: '아이디 또는 비밀번호가 틀렸습니다' }, 401);
      if (!await verifyPw(pw, pwHash, data.password)) return json({ ok: false, error: '아이디 또는 비밀번호가 틀렸습니다' }, 401);
      const { token, displaced } = issueSession(id, { role: 'admin', communityId: data.communityId });
      const { password: _pw, ...safe } = data;
      return json({ ok: true, role: 'admin', token, data: safe, displaced });
    }

    return json({ ok: false, error: '알 수 없는 type' }, 400);
  } catch (e) {
    return json({ ok: false, error: '서버 오류', detail: e.message }, 500);
  }
}

// ══ your.gg API 프록시 ══
async function handleYourGGProfile(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { riotName, riotTag } = body;
  if (!riotName || !riotTag) return json({ ok: false, error: 'riotName, riotTag 필요' }, 400);
  const encoded = encodeURIComponent(riotName + '-' + riotTag);
  const url = `https://api.your.gg/kr/api/profile/by-riot-id/${encoded}?lang=ko&matchCategory=&listMatchCategory=`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Referer': 'https://your.gg/',
        'Origin': 'https://your.gg'
      }
    });
    if (!res.ok) {
      const txt = await res.text();
      return json({ ok: false, error: 'your.gg API 오류: ' + res.status, detail: txt.slice(0, 200) }, 502);
    }
    const data = await res.json();
    return json({ ok: true, data });
  } catch (e) {
    return json({ ok: false, error: e.message }, 500);
  }
}

// ══ deeplol 매치 리스트 프록시 ══
async function handleDeeplolMatches(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { puuId, offset = 0, count = 20 } = body;
  if (!puuId) return json({ ok: false, error: 'puuId 필요' }, 400);
  const url = `https://b2c-api-cdn.deeplol.gg/match/matches?puu_id=${encodeURIComponent(puuId)}&platform_id=KR&offset=${offset}&count=${count}&queue_type=CUSTOM&champion_id=0&only_list=1&last_updated_at=1`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Referer': 'https://www.deeplol.gg/',
        'Origin': 'https://www.deeplol.gg'
      }
    });
    if (!res.ok) {
      const txt = await res.text();
      return json({ ok: false, error: 'deeplol API 오류: ' + res.status, detail: txt.slice(0, 200) }, 502);
    }
    const data = await res.json();
    return json({ ok: true, data });
  } catch (e) {
    return json({ ok: false, error: e.message }, 500);
  }
}

// ══ deeplol 매치 상세 프록시 ══
async function handleDeeplolMatch(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { matchId } = body;
  if (!matchId) return json({ ok: false, error: 'matchId 필요' }, 400);
  const url = `https://b2c-api-cdn.deeplol.gg/match/match-cached?match_id=${encodeURIComponent(matchId)}&platform_id=KR`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Referer': 'https://www.deeplol.gg/',
        'Origin': 'https://www.deeplol.gg'
      }
    });
    if (!res.ok) {
      const txt = await res.text();
      return json({ ok: false, error: 'deeplol API 오류: ' + res.status, detail: txt.slice(0, 200) }, 502);
    }
    const data = await res.json();
    return json({ ok: true, data });
  } catch (e) {
    return json({ ok: false, error: e.message }, 500);
  }
}

// ══ deeplol 소환사 조회 (riotName+riotTag → puuId) ══
async function handleDeeplolSummoner(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { riotName, riotTag } = body;
  if (!riotName || !riotTag) return json({ ok: false, error: 'riotName, riotTag 필요' }, 400);
  const url = `https://b2c-api-cdn.deeplol.gg/summoner/summoner?riot_id_name=${encodeURIComponent(riotName)}&riot_id_tag_line=${encodeURIComponent(riotTag)}&platform_id=KR`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json',
        'Referer': 'https://www.deeplol.gg/',
        'Origin': 'https://www.deeplol.gg'
      }
    });
    if (!res.ok) {
      const txt = await res.text();
      return json({ ok: false, error: 'deeplol summoner API 오류: ' + res.status, detail: txt.slice(0, 200) }, 502);
    }
    const data = await res.json();
    // deeplol 응답: summoner_basic_info_dict.puu_id
    const puuId = data?.summoner_basic_info_dict?.puu_id || null;
    return json({ ok: !!puuId, puuId, raw: data });
  } catch (e) {
    return json({ ok: false, error: e.message }, 500);
  }
}

// ══ DB 공개 읽기 프록시 ══
async function handleDbPublicRead(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { path: dbPath, shallow } = body;
  if (!dbPath) return json({ ok: false, error: 'path 누락' }, 400);

  // 공개 읽기 허용 경로만
  const publicRead = [
    /^recruits($|\/)/,
    /^recruit_comments\//,
    /^recruit_bookmarks\//,
    /^recruit_applies\//,
    /^notices($|\/)/,
    /^communities_info($|\/)/,
    /^rtube($|\/)/,
    /^communities\/[^/]+\/matches($|\/)/,
    /^communities\/[^/]+\/rules($|\/)/,
    /^communities\/[^/]+\/rating_config($|\/)/,
    /^communities\/[^/]+\/name$/,
    /^communities\/[^/]+\/member_analysis($|\/)/,
    /^communities\/[^/]+\/match_categories($|\/)/,
    /^communities\/[^/]+\/match_types($|\/)/,
    /^communities\/[^/]+\/seasons($|\/)/,
    /^communities\/[^/]+\/season_final($|\/)/,
    /^communities\/[^/]+\/season_snapshots($|\/)/,
    /^communities\/[^/]+\/reviews($|\/)/,
    /^communities\/[^/]+\/sticker_totals($|\/)/,
    /^communities\/[^/]+\/hosts($|\/)/,
    /^communities\/[^/]+\/deeplolServerId$/,
    /^communities\/[^/]+$/,
    /^communities_info\/[^/]+($|\/)/,
    /^communities\/[^/]+\/ratings($|\/)/,
    /^communities\/[^/]+\/rating_logs($|\/)/,
    /^communities\/[^/]+\/rating_history($|\/)/,
    /^system\/patch_notes($|\/)/,  // 글로벌 패치노트
    /^communities\/[^/]+\/matches\/[^/]+\/chat($|\/)/,
    /^communities\/[^/]+\/matches\/[^/]+\/auctionLog($|\/)/,
    /^system\/patch_mode$/,
    /^communities\/[^/]+\/nickname_history\/[^/]+$/,
    /^communities\/[^/]+\/nickname_history$/,
    /^communities\/[^/]+\/matches$/,
    /^communities\/[^/]+\/scout_targets$/,
    /^communities\/[^/]+\/scout_allowed_discord$/,
    /^communities\/[^/]+\/scout_categories$/,
    /^communities\/[^/]+\/row_effects$/,
    /^communities\/[^/]+\/bg_effects$/,
    /^communities\/[^/]+\/doom_scores$/,
    /^system$/,
    /^system\/tracked_connects$/,
    /^system\/connect_cache$/,
    /^system\/connect_cache\/[^/]+$/,
    /^communities\/[^/]+\/calendar/,
    /^communities\/[^/]+\/ranking_ai_analysis($|\/)/,
    /^player_profiles\/[^/]+\/[^/]+\/profile$/, // 플레이어 자기소개/태그 (본인만 읽기)
    /^communities\/[^/]+\/achievements($|\/)/,        // 업적 목록
    /^communities\/[^/]+\/member_achievements($|\/)/,  // 업적 수령 현황
    /^communities\/[^/]+\/ach_requests($|\/)/,         // 업적 수령 신청 목록 (관리자용)
  ];
  if (!publicRead.some(r => r.test(dbPath))) {
    return json({ ok: false, error: '허용되지 않는 경로입니다' }, 403);
  }

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ  = secret ? `?auth=${secret}` : '';
  try {
    const shallowParam = shallow ? (authQ ? '&shallow=true' : '?shallow=true') : '';
    // rating_history 전체 읽기는 5분 캐시
    const isRatingHistory = /^communities\/[^/]+\/rating_history$/.test(dbPath) && !shallow;
    if (isRatingHistory) {
      const cacheKey = `rating-history-${dbPath.split('/')[1]}`;
      const data = await cachedFetch(cacheKey, async () => {
        const res = await fetch(`${dbUrl}/${dbPath}.json${authQ}`);
        if (!res.ok) return null;
        return await res.json();
      }, 21600);
      return json({ ok: true, data });
    }

    // 경로별 CF 캐시 규칙
    const CACHEABLE_PATHS = [
      { pattern: /^communities_info$/, ttl: 1800 },
      { pattern: /^communities_info\/[^/]+$/, ttl: 1800 },
      { pattern: /^communities\/[^/]+\/scout_/, ttl: 3600 },
      { pattern: /^communities\/[^/]+\/row_effects$/, ttl: 21600 },
      { pattern: /^communities\/[^/]+\/bg_effects$/, ttl: 21600 },
      { pattern: /^communities\/[^/]+\/patch_notes/, ttl: 31536000 },
      { pattern: /^system\/patch_notes/, ttl: 31536000 },
      { pattern: /^system\/patch_mode$/, ttl: 21600 },
    ];
    // calendar 경로는 캐시 없이 직접 통과
    if (dbPath.startsWith('communities/') && dbPath.includes('/calendar')) {
      const r = await fetch(`${dbUrl}/${dbPath}.json${authQ}${shallowParam}`);
      if (!r.ok) return json({ ok: false, error: 'DB 읽기 실패: ' + r.status }, 500);
      return json({ ok: true, data: await r.json() });
    }
    // Cache-Control: no-cache 요청은 캐시 우회
    const requestNoCache = request.headers.get('Cache-Control') === 'no-cache';
    const cacheRule = !shallow && !requestNoCache && CACHEABLE_PATHS.find(c => c.pattern.test(dbPath));
    if (cacheRule) {
      const cacheKey = 'pub-' + dbPath.replace(/\//g, '-');
      let data = await cachedFetch(cacheKey, async () => {
        const r = await fetch(`${dbUrl}/${dbPath}.json${authQ}`);
        if (!r.ok) return null;
        const d = await r.json();
        // null/빈 객체는 캐시하지 않음 (데이터 없을 때 캐시 방지)
        if (d === null || (typeof d === 'object' && Object.keys(d).length === 0)) return null;
        return d;
      }, cacheRule.ttl);
      // 캐시 결과가 null이면 캐시 무효화 (빈 데이터 캐시 방지)
      if (data === null) {
        await invalidateCache(cacheKey).catch(() => {});
      }
      // communities_info 전체 읽기 시 bannerImage 제거
      if (dbPath === 'communities_info' && data && typeof data === 'object') {
        const stripped = {};
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object') {
            const { bannerImage, ...rest } = v;
            stripped[k] = rest;
          } else { stripped[k] = v; }
        }
        data = stripped;
      }
      return json({ ok: true, data });
    }

    const res = await fetch(`${dbUrl}/${dbPath}.json${authQ}${shallowParam}`);
    if (!res.ok) return json({ ok: false, error: 'DB 읽기 실패: ' + res.status }, 500);
    const data = await res.json();
    return json({ ok: true, data });
  } catch(e) { return json({ ok: false, error: e.message }, 500); }
}


// ══ Discord 포럼 포스트 ══
async function sendDiscordReport(env, data) {
  const token = env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error('DISCORD_BOT_TOKEN 환경변수가 설정되지 않았습니다');
  const CHANNELS = {
    bug:      '1500699477768536225',
    feedback: '1500699548975108238',
    inquiry:  '1500699402363338812',
    private:  '1500716226828308622',
  };
  const { category, title, content, contact, isPrivate } = data;
  const channelId = isPrivate ? CHANNELS.private : (CHANNELS[category] || CHANNELS.inquiry);
  const LABEL = { bug: '🐛 버그', feedback: '💡 피드백', inquiry: '❓ 문의' };
  const catLabel  = LABEL[category] || category;
  const privLabel = isPrivate ? '🔒 비공개' : '🔓 공개';
  const postTitle = ('[' + catLabel + '] ' + title).slice(0, 100);
  const lines = ['**카테고리:** ' + catLabel + '  |  **공개 여부:** ' + privLabel, '', content];
  if (contact) lines.push('', '**연락수단:** ' + contact);
  lines.push('', '*제출: ' + new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + '*');
  const msgContent = lines.join('\n').slice(0, 2000);
  const res = await fetch('https://discord.com/api/v10/channels/' + channelId + '/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + token },
    body: JSON.stringify({ name: postTitle, auto_archive_duration: 10080, message: { content: msgContent } }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error('Discord API ' + res.status + ': ' + err);
  }
  return { ok: true };
}


// ══ Discord 채널로 이미지/메시지 전송 ══
async function sendDiscordToChannel(env, data) {
  const token = env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error('DISCORD_BOT_TOKEN 환경변수가 없습니다');

  const { channelId, imageBase64, message, filename } = data;
  if (!channelId) throw new Error('채널 ID가 없습니다');

  const fname = filename || 'match-result.png';

  if (imageBase64) {
    // base64 → binary
    const binary = atob(imageBase64.replace(/^data:image\/\w+;base64,/, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

    const form = new FormData();
    form.append('file', new Blob([bytes], { type: 'image/png' }), fname);
    if (message) form.append('content', message);

    const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: { 'Authorization': `Bot ${token}` },
      body: form,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Discord API ${res.status}: ${err}`);
    }
  } else if (data.embeds || message) {
    const body = {};
    if (message) body.content = message;
    if (data.embeds) body.embeds = data.embeds;
    const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
      method: 'POST',
      headers: { 'Authorization': `Bot ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Discord API ${res.status}: ${err}`);
    }
  }
  return { ok: true };
}

// ══ DB 읽기 프록시 (마스터 세션 필요) ══
async function handleDbRead(request, env) {
  const token = request.headers.get('X-Session-Token');
  let session = getSession(token);

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }

  const { path: dbPath, shallow, masterToken } = body;
  // masterToken으로 세션 재검증 (Worker 재시작 시 세션 소멸 대응)
  if (!session && masterToken && masterToken.startsWith('master:')) {
    try {
      const parts = masterToken.split(':');
      const adminId = parts[1];
      const pwHash = parts.slice(2).join(':');
      const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
      const authQ2 = secret2 ? '?auth='+secret2 : '';
      const saRes = await fetch(`${dbUrl2}/superadmin.json${authQ2}`);
      if (saRes.ok) {
        const sa = await saRes.json();
        if (sa && sa.id === adminId) {
          const pwWithSalt = await sha256(sa.password + (env.PW_SALT || 'lolket_v1'));
          if (sa.password === pwHash || pwWithSalt === pwHash) {
            session = { id: adminId, role: 'master' };
          }
        }
      }
    } catch(e) {}
  }
  if (!dbPath) return json({ ok: false, error: 'path 누락' }, 400);

  // 관리자가 자신의 커뮤니티 정보 읽기 허용
  const isOwnCommunityInfo = session && session.role === 'admin' &&
    /^communities_info\/[^/]+(\/.*)?$/.test(dbPath) &&
    session.communityId && session.communityId === dbPath.split('/')[1];

  if (isOwnCommunityInfo) {
    // 통과 — 자신의 커뮤니티 정보는 읽기 허용
  } else if (/^blacklist/.test(dbPath) && session) {
    // 관리자 이상 블랙리스트 읽기 허용
  } else if (/^communities\/[^/]+\/rules($|\/)/.test(dbPath) && session) {
    // 관리자 이상 가이드/룰 읽기 허용
  } else if (/^communities\/[^/]+\/admin_memos($|\/)/.test(dbPath) && session &&
             (session.role === 'master' || (session.role === 'admin' && session.communityId === dbPath.split('/')[1]))) {
    // 관리자 메모: 마스터 또는 해당 커뮤니티 관리자만 읽기
  } else if (/^communities\/[^/]+\/match_templates($|\/)/.test(dbPath) && session &&
             (session.role === 'master' || (session.role === 'admin' && (!session.communityId || session.communityId === dbPath.split('/')[1])))) {
    // 📋 내전 템플릿: 마스터 또는 해당 커뮤니티 관리자만 읽기
  } else if (/^community_messages\//.test(dbPath) && session) {
    // 관리자 이상 커뮤니티 메시지 읽기 허용
  } else {
    // 마스터만 읽기 가능한 경로
    const masterRead = [
      /^applies/,
      /^superadmin/,
      /^admin\//,
      /^communities_info\//,
    ];
    if (!masterRead.some(r => r.test(dbPath))) {
      return json({ ok: false, error: '읽기 권한이 없습니다' }, 403);
    }
    if (!session || session.role !== 'master') {
      return json({ ok: false, error: '마스터 권한이 필요합니다' }, 403);
    }
  }

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ  = secret ? `?auth=${secret}` : '';

  try {
    const shallowParam = shallow ? (authQ ? '&shallow=true' : '?shallow=true') : '';
    // rating_history 전체 읽기는 5분 캐시
    const isRatingHistory = /^communities\/[^/]+\/rating_history$/.test(dbPath) && !shallow;
    if (isRatingHistory) {
      const cacheKey = `rating-history-${dbPath.split('/')[1]}`;
      const data = await cachedFetch(cacheKey, async () => {
        const res = await fetch(`${dbUrl}/${dbPath}.json${authQ}`);
        if (!res.ok) return null;
        return await res.json();
      }, 21600);
      return json({ ok: true, data });
    }

    // 경로별 CF 캐시 규칙
    const CACHEABLE_PATHS = [
      { pattern: /^communities_info$/, ttl: 1800 },
      { pattern: /^communities_info\/[^/]+$/, ttl: 1800 },
      { pattern: /^communities\/[^/]+\/scout_/, ttl: 3600 },
      { pattern: /^communities\/[^/]+\/row_effects$/, ttl: 21600 },
      { pattern: /^communities\/[^/]+\/bg_effects$/, ttl: 21600 },
      { pattern: /^communities\/[^/]+\/patch_notes/, ttl: 31536000 },
      { pattern: /^system\/patch_notes/, ttl: 31536000 },
      { pattern: /^system\/patch_mode$/, ttl: 21600 },
    ];
    // calendar 경로는 캐시 없이 직접 통과
    if (dbPath.startsWith('communities/') && dbPath.includes('/calendar')) {
      const r = await fetch(`${dbUrl}/${dbPath}.json${authQ}${shallowParam}`);
      if (!r.ok) return json({ ok: false, error: 'DB 읽기 실패: ' + r.status }, 500);
      return json({ ok: true, data: await r.json() });
    }
    const cacheRule = !shallow && CACHEABLE_PATHS.find(c => c.pattern.test(dbPath));
    if (cacheRule) {
      const cacheKey = 'pub-' + dbPath.replace(/\//g, '-');
      let data = await cachedFetch(cacheKey, async () => {
        const r = await fetch(`${dbUrl}/${dbPath}.json${authQ}`);
        return r.ok ? await r.json() : null;
      }, cacheRule.ttl);
      // communities_info 전체 읽기 시 bannerImage 제거
      if (dbPath === 'communities_info' && data && typeof data === 'object') {
        const stripped = {};
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === 'object') {
            const { bannerImage, ...rest } = v;
            stripped[k] = rest;
          } else { stripped[k] = v; }
        }
        data = stripped;
      }
      return json({ ok: true, data });
    }

    const res = await fetch(`${dbUrl}/${dbPath}.json${authQ}${shallowParam}`);
    if (!res.ok) return json({ ok: false, error: 'DB 읽기 실패: ' + res.status }, 500);
    const data = await res.json();
    return json({ ok: true, data });
  } catch(e) { return json({ ok: false, error: e.message }, 500); }
}

// ══ DB 쓰기 프록시 ══
async function handleDbWrite(request, env, ctx) {
  const token = request.headers.get('X-Session-Token');
  let session = getSession(token);

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }

  const { path: dbPath, data, requireRole, masterToken, multiPath } = body;
  // masterToken으로 세션 재검증
  if (!session && masterToken && masterToken.startsWith('master:')) {
    try {
      const parts = masterToken.split(':');
      const adminId = parts[1];
      const pwHash = parts.slice(2).join(':');
      const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
      const authQ2 = secret2 ? '?auth='+secret2 : '';
      const saRes = await fetch(`${dbUrl2}/superadmin.json${authQ2}`);
      if (saRes.ok) {
        const sa = await saRes.json();
        if (sa && sa.id === adminId) {
          const pwWithSalt = await sha256(sa.password + (env.PW_SALT || 'lolket_v1'));
          if (sa.password === pwHash || pwWithSalt === pwHash) {
            session = { id: adminId, role: 'master' };
          }
        }
      }
    } catch(e) {}
  }

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ  = secret ? `?auth=${secret}` : '';

  // multiPath 처리: { "full/db/path": data, ... } 형태로 여러 경로 동시 쓰기
  if (multiPath && typeof multiPath === 'object') {
    const paths = Object.keys(multiPath);
    if (!paths.length) return json({ ok: false, error: 'multiPath가 비어있습니다' }, 400);
    // 모든 경로 권한 체크
    for (const p of paths) {
      if (!checkPermission(session, p, requireRole)) {
        return json({ ok: false, error: '권한이 없습니다: ' + p }, 403);
      }
    }
    if (!dbUrl) return json({ ok: false, error: 'FB_DATABASE_URL 환경변수 없음' }, 500);
    try {
      // 각 경로 순차 PUT
      for (const [p, d] of Object.entries(multiPath)) {
        const res = await fetch(`${dbUrl}/${p}.json${authQ}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(d)
        });
        if (!res.ok) {
          const txt = await res.text();
          return json({ ok: false, error: `multiPath 쓰기 실패 [${p}]: ${res.status} ${txt.slice(0,100)}` }, 500);
        }
      }
      // 내전 멤버 변경 시 포럼 포스트 참가자 현황 댓글 갱신
      const _ftSeen = new Set();
      for (const [p, d] of Object.entries(multiPath)) {
        const t = _forumMembersTarget(p, d);
        if (t && !_ftSeen.has(t.cid + '/' + t.matchId)) {
          _ftSeen.add(t.cid + '/' + t.matchId);
          if (ctx) ctx.waitUntil(updateForumPostMembers(t.cid, t.matchId, env));
        }
      }
      return json({ ok: true });
    } catch(e) { return json({ ok: false, error: e.message }, 500); }
  }

  if (!dbPath) return json({ ok: false, error: 'path 누락' }, 400);

  // 권한 체크
  const permitted = checkPermission(session, dbPath, requireRole);
  if (!permitted) {
    return json({ ok: false, error: '권한이 없습니다' }, 403);
  }

  try {
    if (!dbUrl) return json({ ok: false, error: 'FB_DATABASE_URL 환경변수 없음' }, 500);
    const fullUrl = `${dbUrl}/${dbPath}.json${authQ}`;

    // matches/{id} PUT 시 auctionLog/captainCodes 보존: PATCH 방식 사용
    const isMatchRoot = /^communities\/[^/]+\/matches\/[^/]+$/.test(dbPath);
    const httpMethod = isMatchRoot ? 'PATCH' : 'PUT';
    // discordForumThread(포럼 포스트/참가자 현황 댓글 정보)는 서버만 관리 → 웹 스냅샷의 오래된 값으로 덮어쓰지 않음
    let writeData = data;
    if (isMatchRoot && data && typeof data === 'object' && !Array.isArray(data) && ('discordForumThread' in data || 'discordTeamPost' in data || 'fullNotified' in data || 'attendanceCall' in data || 'balVote' in data || 'discordRooms' in data)) {
      writeData = Object.assign({}, data);
      delete writeData.discordRooms; // 내전 음성방 정보도 서버만 관리
      delete writeData.discordForumThread;
      delete writeData.discordTeamPost; // 4단계 팀 정보 메시지 정보도 서버만 관리
      delete writeData.attendanceCall; // 출석 현황도 서버(디스코드 버튼)만 관리
      delete writeData.fullNotified; // 인원 마감 알림 여부도 서버만 관리
      delete writeData.balVote; // 밸투라고소 투표도 서버만 관리
    }
    if (/^communities\/[^/]+\/matches\/[^/]+\/balVote(\/|$)/.test(dbPath)) return json({ ok: false, error: '투표 데이터는 직접 쓸 수 없습니다' }, 403);

    // ── 3·4단계 팀 정보 보호 ──
    let _guarded = false;
    if (isMatchRoot && writeData && typeof writeData === 'object' && !Array.isArray(writeData)) {
      const g = await _matchTeamGuard(dbUrl, authQ, dbPath, writeData, session, request);
      writeData = g.data; _guarded = g.guarded;
    }

    const res = await fetch(fullUrl, {
      method: httpMethod,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(writeData),
    });
    const resText = await res.text();
    if (!res.ok) return json({ ok: false, error: 'DB 쓰기 실패: ' + res.status + ' ' + resText.slice(0,200) }, 500);
    // 값을 지우는 쓰기(null)는 Firebase가 정상적으로 'null'을 돌려줘요 → 그때는 거부가 아니에요
    //   (예: 방송 오버레이 설정을 다 비우고 저장 · 다음 내전 예고 비우기)
    if (resText === 'null' && writeData !== null && writeData !== undefined) return json({ ok: false, error: 'Firebase Rules에 의해 거부됨' }, 403);
    { const _tpm = /^communities\/([^/]+)\/match_templates($|\/)/.exec(dbPath); if (_tpm) { const _p = _tplPanelSync(env, _tpm[1]).catch(() => {}); if (ctx) ctx.waitUntil(_p); else await _p; } }   // 📋 디스코드 템플릿 버튼 목록 맞추기
    if (isMatchRoot) {
      // 내전 종료 · 쫑 → 음성방 정리 · 토너먼트 코드 반납 (방이 없으면 아무 일도 안 해요)
      if (writeData && (writeData.status === '내전 종료' || writeData.status === '내전 쫑')) {
        const _mm = dbPath.match(/^communities\/([^/]+)\/matches\/([^/]+)$/);
        if (_mm) { const _p = mdClean(env, _mm[1], _mm[2], 'end').catch(() => {}); if (ctx) ctx.waitUntil(_p); }
      }
      // ⚔️ 내전 보상 (포인트 경제에서 켠 커뮤니티 · 승자가 정해진 판이 있을 때만)
      if (writeData && _arArr(writeData._resultMatches).some(rm => rm && (rm.winner === 'a' || rm.winner === 'b'))) {
        const _mr = dbPath.match(/^communities\/([^/]+)\/matches\/([^/]+)$/);
        if (_mr) { const _pr = _ptMatchReward(env, _mr[1], _mr[2]).catch(e => console.warn('[pt-match]', e.message)); if (ctx) ctx.waitUntil(_pr); }
      }
      // 클라이언트가 "내가 본 최신 상태"를 알 수 있게 저장된 _updatedAt을 돌려줘요
      const _upAt = writeData && writeData._updatedAt || null;
      if (_guarded) return json({ ok: true, guarded: true, updatedAt: _upAt });
      const _ft0 = _forumMembersTarget(dbPath, data);
      if (_ft0 && ctx) ctx.waitUntil(updateForumPostMembers(_ft0.cid, _ft0.matchId, env));
      return json({ ok: true, updatedAt: _upAt });
    }

    // 내전 멤버 변경 시 포럼 포스트 참가자 현황 댓글 갱신
    const _ft = _forumMembersTarget(dbPath, data);
    if (_ft && ctx) ctx.waitUntil(updateForumPostMembers(_ft.cid, _ft.matchId, env));

    // 커뮤니티 신청 저장 시 이메일 발송
    if (/^applies\/[^/]+$/.test(dbPath) && data) {
      sendApplyEmail(env, data).catch(() => {});
    }

    // communities_info 쓰기 시 CF 캐시 무효화
    if (dbPath.startsWith('communities_info')) {
      await invalidateCache('pub-communities_info').catch(()=>{});
      await invalidateCache('pub-' + dbPath.replace(/\//g, '-')).catch(()=>{});
    }
    // system/patch_notes 쓰기 시 CF 캐시 무효화
    if (dbPath.startsWith('system/patch_notes')) {
      // 전체 목록 캐시 + 개별 버전 캐시 모두 무효화
      const parts = dbPath.split('/');
      await invalidateCache('pub-system-patch_notes').catch(() => {});
      if (parts.length > 2) {
        await invalidateCache('pub-' + dbPath.replace(/\//g, '-')).catch(() => {});
      }
    }

    return json({ ok: true });
  } catch(e) { return json({ ok: false, error: e.message }, 500); }
}

// ══ 내전 3·4단계 팀 정보 보호 ══
// 원인: 내전 스냅샷은 통째로 저장(PATCH)돼서, 예전 상태를 들고 있는 다른 창 · 기기(1·2단계 화면, 팀이 빈 상태)가
// 저장하면 지금 DB의 팀 정보가 빈 값으로 덮여 사라질 수 있어요.
// 방지: 저장하려는 값이 팀을 "비우는" 경우에만 DB를 확인해서,
//   ① 사용자가 직접 초기화한 게 아니고(_teamsClearedAt이 새로 바뀌지 않음)
//   ② 저장하는 쪽이 최신 상태를 못 본 상태이거나(_baseUpdatedAt < DB _updatedAt), DB는 3단계 이상인데 1·2단계 화면에서 저장한 경우
// 팀 · 단계 관련 값은 저장하지 않고 DB 값을 그대로 둬요. (멤버 등 나머지는 그대로 저장)
// 막은 기록은 team_guard_log, 정상적으로 비워질 때는 직전 팀 정보를 team_backups에 남겨요.
function _tgArr(v) { return Array.isArray(v) ? v.filter(Boolean) : (v && typeof v === 'object' ? Object.values(v).filter(Boolean) : []); }
function _tgTeamCnt(v) { return _tgArr(v).reduce((n, t) => n + _tgArr(t && t.members).length, 0); }
function _tgLaneCnt(v) { return _tgArr(v).reduce((n, t) => n + Object.values((t && t.slots) || {}).filter(Boolean).length, 0); }
const _TG_STAGE_KEYS = ['_teams', '_laneTeams', '_matchType', '_currentScreen', 'status', '_normalPool', '_auctionPool', '_failedMembers', '_onSaleMember', '_auctionOrder', '_bracketRounds', '_resultMatches', '_extraMatches', '_teamsClearedAt'];
async function _matchTeamGuard(dbUrl, authQ, dbPath, data, session, request) {
  const out = Object.assign({}, data);
  const base = Number(out._baseUpdatedAt) || 0, hasBase = '_baseUpdatedAt' in out;
  delete out._baseUpdatedAt;   // 판단용 값이라 저장하지 않아요
  const wipeT = '_teams' in out && _tgTeamCnt(out._teams) === 0;
  const wipeL = '_laneTeams' in out && _tgLaneCnt(out._laneTeams) === 0;
  if (!wipeT && !wipeL) return { data: out, guarded: false };
  const rd = async (k) => { try { const r = await fetch(`${dbUrl}/${dbPath}/${k}.json${authQ}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const [dT, dL, dUp, dClr, dScr, dSt] = await Promise.all(['_teams', '_laneTeams', '_updatedAt', '_teamsClearedAt', '_currentScreen', 'status'].map(rd));
  const lostT = wipeT && _tgTeamCnt(dT) > 0, lostL = wipeL && _tgLaneCnt(dL) > 0;
  if (!lostT && !lostL) return { data: out, guarded: false };
  const intent = (Number(out._teamsClearedAt) || 0) > (Number(dClr) || 0);
  const stale = hasBase && (Number(dUp) || 0) > base;
  const inScr = String(out._currentScreen || ''), dbScr = String(dScr || '');
  const regress = /^screen-(3|4|5)/.test(dbScr) && /^screen-(0|1|2)/.test(inScr);
  const info = { at: Date.now(), who: session ? (session.id || '') + '(' + (session.role || '') + ')' : '', ua: String(request.headers.get('User-Agent') || '').slice(0, 160),
    inScreen: inScr, inStatus: out.status || null, dbScreen: dbScr, dbStatus: dSt || null, base, dbUpdatedAt: dUp || null, stale, regress, intent,
    teamMembers: _tgTeamCnt(dT), laneMembers: _tgLaneCnt(dL) };
  const m = dbPath.match(/^communities\/([^/]+)\/matches\/([^/]+)$/), key = m ? m[1] + '/' + m[2] : 'x';
  if (!intent && (stale || regress)) {
    _TG_STAGE_KEYS.forEach(k => { delete out[k]; });
    fetch(`${dbUrl}/team_guard_log/${key}/${info.at}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(info) }).catch(() => {});
    console.warn('[team-guard] 팀 정보 덮어쓰기 차단', key, JSON.stringify(info));
    return { data: out, guarded: true };
  }
  // 정상적으로 비우는 경우(직접 초기화 등)도 직전 팀 정보를 남겨 둬요
  fetch(`${dbUrl}/team_backups/${key}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ _teams: dT || null, _laneTeams: dL || null }, info)) }).catch(() => {});
  return { data: out, guarded: false };
}

async function sendApplyEmail(env, data) {
  const apiKey = env.RESEND_API_KEY;
  const to     = 'rdc6087@naver.com';
  const from   = '룽잉닷컴 <noreply@roonging.com>';

  const community = data.community || data.communityName || '(미입력)';
  const name      = data.name      || '(미입력)';
  const type      = data.type      === 'official' ? '공식 커뮤니티' : '일반 커뮤니티';
  const desc      = data.desc      || data.description || '(없음)';
  const email     = data.email     || '(미입력)';
  const discord   = data.discord   || '(미입력)';
  const createdAt = data.createdAt ? new Date(data.createdAt).toLocaleString('ko-KR') : '—';

  const html = `
<div style="font-family:'Apple SD Gothic Neo',sans-serif;max-width:560px;margin:0 auto;background:#0d1117;color:#c9d1d9;border-radius:8px;overflow:hidden;">
  <div style="background:#1a2332;padding:24px 32px;border-bottom:2px solid #C8AA6E;">
    <h2 style="margin:0;font-size:20px;color:#C8AA6E;letter-spacing:2px;">⚔ 룽잉닷컴</h2>
    <p style="margin:6px 0 0;font-size:13px;color:#8b949e;">신규 커뮤니티 신청이 접수됐습니다</p>
  </div>
  <div style="padding:24px 32px;">
    <table style="width:100%;border-collapse:collapse;font-size:14px;">
      <tr style="border-bottom:1px solid #21262d;">
        <td style="padding:10px 0;color:#8b949e;width:120px;">커뮤니티명</td>
        <td style="padding:10px 0;font-weight:700;color:#e6edf3;">${community}</td>
      </tr>
      <tr style="border-bottom:1px solid #21262d;">
        <td style="padding:10px 0;color:#8b949e;">신청자</td>
        <td style="padding:10px 0;color:#e6edf3;">${name}</td>
      </tr>
      <tr style="border-bottom:1px solid #21262d;">
        <td style="padding:10px 0;color:#8b949e;">유형</td>
        <td style="padding:10px 0;color:#e6edf3;">${type}</td>
      </tr>
      <tr style="border-bottom:1px solid #21262d;">
        <td style="padding:10px 0;color:#8b949e;">소개</td>
        <td style="padding:10px 0;color:#e6edf3;">${desc}</td>
      </tr>
      <tr style="border-bottom:1px solid #21262d;">
        <td style="padding:10px 0;color:#8b949e;">이메일</td>
        <td style="padding:10px 0;color:#e6edf3;">${email}</td>
      </tr>
      <tr style="border-bottom:1px solid #21262d;">
        <td style="padding:10px 0;color:#8b949e;">디스코드</td>
        <td style="padding:10px 0;color:#e6edf3;">${discord}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;color:#8b949e;">신청 일시</td>
        <td style="padding:10px 0;color:#e6edf3;">${createdAt}</td>
      </tr>
    </table>
  </div>
  <div style="padding:16px 32px;background:#1a2332;font-size:12px;color:#8b949e;text-align:center;">
    룽잉닷컴 관리 시스템 · roonging.com
  </div>
</div>`;

  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      from,
      to,
      subject: `[룽잉닷컴] 신규 커뮤니티 신청 - ${community}`,
      html,
    }),
  });
}

// ══ DB 삭제 프록시 ══
async function handleDbDelete(request, env, ctx) {
  const token = request.headers.get('X-Session-Token');
  let session = getSession(token);

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }

  const { path: dbPath, requireRole, masterToken } = body;
  if (!dbPath) return json({ ok: false, error: 'path 누락' }, 400);

  // masterToken으로 세션 재검증
  if (!session && masterToken && masterToken.startsWith('master:')) {
    try {
      const parts = masterToken.split(':');
      const adminId = parts[1];
      const pwHash = parts.slice(2).join(':');
      const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
      const authQ2 = secret2 ? '?auth='+secret2 : '';
      const saRes = await fetch(`${dbUrl2}/superadmin.json${authQ2}`);
      if (saRes.ok) {
        const sa = await saRes.json();
        console.log('[handleDbDelete] sa.id:', sa?.id, 'adminId:', adminId, 'sa.pw:', sa?.password?.slice(0,8));
        if (sa && sa.id === adminId) {
          // 1) 평문 직접 비교
          // 2) sha256(평문+salt) 비교
          const salt = env.PW_SALT || 'lolket_v1';
          const pwWithSalt = await sha256(sa.password + salt);
          console.log('[handleDbDelete] pwWithSalt:', pwWithSalt.slice(0,16), 'pwHash:', pwHash.slice(0,16), 'match:', pwWithSalt === pwHash);
          if (sa.password === pwHash || pwWithSalt === pwHash) {
            session = { id: adminId, role: 'master' };
          }
        }
      }
    } catch(e) { console.error('[handleDbDelete] masterToken error:', e.message); }
  }

  const permitted = checkPermission(session, dbPath, requireRole);
  if (!permitted) {
    return json({ ok: false, error: '권한이 없습니다' }, 403);
  }

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ  = secret ? `?auth=${secret}` : '';

  // 내전 삭제면 연결된 디스코드 포럼 포스트 정보 먼저 확보 (삭제 후엔 읽을 수 없음)
  const _matchDelM = dbPath.match(/^communities\/([^/]+)\/matches\/([^/]+)$/);
  const _threadIds = new Set();
  if (_matchDelM) {
    try {
      const [ftRes, idxRes] = await Promise.all([
        fetch(`${dbUrl}/${dbPath}/discordForumThread.json${authQ}`),
        fetch(`${dbUrl}/communities/${_matchDelM[1]}/forum_threads/${_matchDelM[2]}.json${authQ}`),
      ]);
      const ft = ftRes.ok ? await ftRes.json() : null;
      if (ft && ft.threadId) _threadIds.add(String(ft.threadId));
      const idx = idxRes.ok ? await idxRes.json() : null;
      if (idx && typeof idx === 'object') Object.keys(idx).forEach(k => _threadIds.add(String(k)));
    } catch (e) {}
    console.log('[matchDelete]', dbPath, 'DB에서 찾은 포스트:', [..._threadIds].join(',') || '없음');
  }

  const _delRooms = _matchDelM ? await _mdJ(`${dbUrl}/${dbPath}/discordRooms.json${authQ}`) : null;
  try {
    // DB 삭제를 먼저 함 — 포스트 검색이 호출 한도(50회)를 다 써도 내전 삭제는 되도록
    const res = await fetch(`${dbUrl}/${dbPath}.json${authQ}`, { method: 'DELETE' });
    if (!res.ok) return json({ ok: false, error: 'DB 삭제 실패: ' + res.status }, 500);
    { const _tpm = /^communities\/([^/]+)\/match_templates($|\/)/.exec(dbPath); if (_tpm) { const _p = _tplPanelSync(env, _tpm[1]).catch(() => {}); if (ctx) ctx.waitUntil(_p); else await _p; } }   // 📋 디스코드 템플릿 버튼 목록 맞추기
    if (_matchDelM) { const _p = mdClean(env, _matchDelM[1], _matchDelM[2], 'delete', _delRooms || {}).catch(() => {}); if (ctx) ctx.waitUntil(_p); else await _p; }
    // 저장된 스레드 ID가 없으면 포럼 채널에서 이 내전의 포스트를 찾아봄 (버튼 custom_id에 matchId가 들어 있음)
    if (_matchDelM && !_threadIds.size && env.DISCORD_BOT_TOKEN) {
      const found = await _findForumThreadForMatch(env, _matchDelM[1], _matchDelM[2]).catch(e => { console.log('[matchDelete] 포스트 검색 오류', e.message); return null; });
      console.log('[matchDelete] 포럼 채널 검색 결과:', found || '못 찾음');
      if (found) _threadIds.add(found);
    }
    // 디스코드 포럼 포스트(스레드) 삭제 — 결과를 응답에 담아 웹에서 확인 가능
    let forumPost = 'none';
    if (_threadIds.size && env.DISCORD_BOT_TOKEN) {
      const fails = [];
      for (const tid of _threadIds) {
        try {
          const r = await fetch(`https://discord.com/api/v10/channels/${tid}`, {
            method: 'DELETE', headers: { 'Authorization': 'Bot ' + env.DISCORD_BOT_TOKEN },
          });
          const t = r.ok ? '' : (await r.text()).slice(0, 200);
          console.log('[matchDelete] 디스코드 포스트 삭제', tid, '→', r.status, t);
          if (!r.ok && r.status !== 404) fails.push(r.status + (r.status === 403 ? ' (봇 권한 부족: 스레드 관리 권한 필요)' : ''));
          else if (r.status === 404) fails.push('404 (이미 없는 포스트: ' + tid + ')');
        } catch (e) {
          console.log('[matchDelete] 디스코드 포스트 삭제 오류', tid, e.message);
          fails.push(e.message);
        }
      }
      forumPost = fails.length ? 'failed:' + fails.join(', ') : 'deleted';
      await fetch(`${dbUrl}/communities/${_matchDelM[1]}/forum_threads/${_matchDelM[2]}.json${authQ}`, { method: 'DELETE' }).catch(() => {});
    } else if (_matchDelM) {
      forumPost = 'notfound';
    }
    if (_matchDelM) {
      return json({ ok: true, forumPost });
    }
    // communities_info 삭제 시 CF 캐시 무효화
    if (dbPath.startsWith('communities_info')) {
      await invalidateCache('pub-communities_info').catch(()=>{});
      await invalidateCache('pub-' + dbPath.replace(/\//g, '-')).catch(()=>{});
    }
    return json({ ok: true });
  } catch(e) { return json({ ok: false, error: e.message }, 500); }
}

// 경로별 권한 체크
function checkPermission(session, dbPath, requireRole) {
  // 공개 쓰기 허용 경로 (인증 불필요)
  const publicWrite = [
    /^applies\/[^/]+$/,             // 커뮤니티 신청 (누구나)
    /^notices\/[^/]+\/views$/,      // 조회수 (누구나)
    /^invite_codes\/[^/]+\/used$/,  // 초대코드 사용 (누구나)
    /^communities\/[^/]+\/matches/, // 내전 데이터 (Worker 재시작 시 세션 소멸 대응)
    /^communities\/[^/]+\/doom_scores$/, // 멸망전 점수 (관리자 저장)
    /^communities\/[^/]+\/patch_notes($|\/)/,  // 패치노트 (1년 캐시)
    /^communities\/[^/]+\/seasons($|\/)/,      // 시즌 목록
    /^communities\/[^/]+\/season_final\/[^/]+$/, // 시즌 최종 데이터
    /^communities\/[^/]+\/season_snapshots\/[^/]+$/, // 스냅샷
    /^system\/patch_notes($|\/)/,               // 글로벌 패치노트
    /^communities\/[^/]+\/temp_tiers\/[^/]+$/, // 임시티어 (관리자 저장)
    /^communities\/[^/]+\/patch_notes\/[^/]+$/, // 패치노트 (관리자 저장)
    /^system\/patch_notes\/[^/]+$/,              // 글로벌 패치노트 (관리자 저장)
    /^communities\/[^/]+\/row_effects/, // 행 이펙트
    /^communities\/[^/]+\/bg_effects/,  // 배경 이펙트
    /^admin\/[^/]+$/,               // 초대 링크로 관리자 계정 생성 (비로그인)
    /^recruits\/[^/]+$/,            // 외전 모집 생성/수정
    /^recruit_comments\/[^/]+\//,   // 외전 댓글
    /^recruit_bookmarks\/[^/]+\//,  // 외전 북마크
    /^recruit_applies\/[^/]+\//,    // 외전 신청
    /^match_alarms\/[^/]+$/,        // 내전 알람 예약 (로그인 관리자)
    /^match_index\/[^/]+$/,         // 내전-커뮤니티 인덱스 (Cron 조회용)
    /^auto_results\/[^/]+$/,        // 내전 결과 자동 저장 예약 (4단계 진입 시 1회)
    /^player_profiles\/[^/]+\/[^/]+\/profile$/, // 플레이어 자기소개/태그 (본인 저장)
  ];
  if (publicWrite.some(r => r.test(dbPath))) return true;

  // 이하 모두 로그인 필요
  if (!session) return false;
  // 자율 내전 진행자 세션: 자기 내전 데이터만 (경매 로그 포함) · 기록/레이팅/커뮤니티 설정 등은 안 돼요
  if (session.role === 'host') return new RegExp('^communities/' + String(session.communityId).replace(/[^A-Za-z0-9_-]/g, '') + '/matches/' + String(session.matchId).replace(/[^A-Za-z0-9_-]/g, '') + '(/|$)').test(dbPath);

  // 일반 관리자도 자신의 커뮤니티 정보 및 하위 경로 수정 가능 (discordChannelId, devApis 등)
  if (/^communities_info\/[^/]+(\/.*)?$/.test(dbPath) && session.role === 'admin') {
    // 자신의 커뮤니티인지 확인
    const cidFromPath = dbPath.split('/')[1];
    if (session.communityId && session.communityId === cidFromPath) return true;
  }
  // 관리자 메모 (내전 목록 사이드바) — 마스터 또는 해당 커뮤니티 관리자
  if (/^communities\/[^/]+\/admin_memos($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin' && session.communityId && session.communityId === dbPath.split('/')[1]) return true;
    return false;
  }
  // 마스터 전용 — 주간 랭킹 AI 분석 저장
  if (/^communities\/[^/]+\/ranking_ai_analysis($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
  }
  // 관리자 이상 블랙리스트 쓰기 허용
  if (/^blacklist\//.test(dbPath)) return true;
  // 관리자 이상 커뮤니티 메시지 쓰기 허용
  if (/^community_messages\//.test(dbPath)) return true;
  // 관리자 이상 업적 관리 허용 (achievements, member_achievements, ach_requests)
  if (/^communities\/[^/]+\/achievements($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') return true;
  }
  if (/^communities\/[^/]+\/member_achievements($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') return true;
  }
  if (/^communities\/[^/]+\/ach_requests($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') return true;
  }
  // 관리자 이상 경매 로그 쓰기 허용
  if (/^communities\/[^/]+\/matches\/[^/]+\/auctionLog($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') return true;
  }
  // 관리자 이상 레이팅 설정 쓰기 허용 (자신의 커뮤니티)
  if (/^communities\/[^/]+\/rating_config($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') {
      const cidFromPath = dbPath.split('/')[1];
      return !session.communityId || session.communityId === cidFromPath;
    }
  }
  // 관리자 이상 가이드/룰 쓰기 허용 (자신의 커뮤니티)
  if (/^communities\/[^/]+\/rules($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') {
      const cidFromPath = dbPath.split('/')[1];
      return !session.communityId || session.communityId === cidFromPath;
    }
  }
  // 레이팅 데이터 쓰기 (admin/master)
  if (/^communities\/[^/]+\/ratings($|\/)/.test(dbPath) ||
      /^communities\/[^/]+\/rating_logs($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') {
      const cidFromPath = dbPath.split('/')[1];
      return !session.communityId || session.communityId === cidFromPath;
    }
  }
  // 관리자 이상 카테고리/내전종류 쓰기 허용 (자신의 커뮤니티)
  if (/^communities\/[^/]+\/(match_categories|match_types|match_templates|hosts)($|\/)/.test(dbPath)) {
    if (session.role === 'master') return true;
    if (session.role === 'admin') {
      const cidFromPath = dbPath.split('/')[1];
      return !session.communityId || session.communityId === cidFromPath;
    }
  }

  // 마스터 전용 경로
  const masterWrite = [
    /^communities_info\//,
    /^communities\/[^/]+$/,     // 커뮤니티 전체 삭제 (마스터 전용)
    /^invite_codes\//,
    /^admin\//,
    /^notices\//,
    /^applies\/[^/]+\/status$/,  // 신청 상태 변경
    /^system\//,                 // 점검 모드 등 시스템 설정
    /^rtube\//,                  // RoongTube 영상/카테고리
    /^match_alarms\//,           // 내전 알람 예약
  ];
  if (masterWrite.some(r => r.test(dbPath))) {
    return session.role === 'master';
  }

  return false;
}

async function verifyPw(plain, plainHash, stored) {
  if (!stored) return false;
  if (/^[0-9a-f]{64}$/.test(stored)) return plainHash === stored;
  return plain === stored;
}

async function sha256(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}

async function handleSummoner(url, key) {
  const gameName = url.searchParams.get('gameName');
  const tagLine  = url.searchParams.get('tagLine');
  const puuidParam = url.searchParams.get('puuid');
  const region   = (url.searchParams.get('region') || 'KR').toUpperCase();
  const r = REGIONS[region] || REGIONS.KR;

  // puuid로 직접 조회 (블랙리스트 정보 업데이트용)
  if (puuidParam) {
    try {
      const accountRes = await riotFetch(
        `https://${r.regional}.api.riotgames.com/riot/account/v1/accounts/by-puuid/${enc(puuidParam)}`, key);
      if (!accountRes.ok) return json({ error: '소환사를 찾을 수 없습니다' }, accountRes.status);
      const account = await accountRes.json();
      const summonerRes = await riotFetch(
        `https://${r.platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${enc(puuidParam)}`, key);
      if (!summonerRes.ok) return json({ error: '소환사 정보 조회 실패' }, summonerRes.status);
      const summoner = await summonerRes.json();
      const leagueRes = await riotFetch(
        `https://${r.platform}.api.riotgames.com/lol/league/v4/entries/by-puuid/${enc(puuidParam)}`, key);
      let entries = [];
      if (leagueRes.ok) entries = await leagueRes.json();
      const solo = entries.find(e => e.queueType === 'RANKED_SOLO_5x5');
      const flex = entries.find(e => e.queueType === 'RANKED_FLEX_SR');
      const prevSeasonHighest = solo?.highestTierAchieved || flex?.highestTierAchieved
        || entries.find(e => e.highestTierAchieved)?.highestTierAchieved || null;
      // 모스트 챔피언 3개
      let topChamps = [];
      try {
        const masteryRes = await riotFetch(
          `https://${r.platform}.api.riotgames.com/lol/champion-mastery/v4/champion-masteries/by-puuid/${enc(puuidParam)}/top?count=3`, key);
        if (masteryRes.ok) topChamps = await masteryRes.json();
      } catch(e) {}
      return json({ name: account.gameName, tag: account.tagLine, level: summoner.summonerLevel,
        icon: summoner.profileIconId, puuid: puuidParam, solo: formatRank(solo), flex: formatRank(flex),
        prevSeasonHighest,
        soloWins: solo?.wins || 0, soloLosses: solo?.losses || 0,
        soloLP: solo?.leaguePoints || 0, soloTier: solo?.tier || 'UNRANKED', soloDivision: solo?.rank || '',
        highTier: await (async () => {
          try {
            const dlRes = await fetch(`https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?platform_id=KR&puu_id=${encodeURIComponent(puuidParam)}`);
            if (!dlRes.ok) return null;
            const dlData = await dlRes.json();
            const dlSolo = dlData?.tier_info?.ranked_solo_5x5;
            if (dlSolo?.high_tier) return dlSolo.high_tier + (dlSolo.high_lp ? ' ' + dlSolo.high_lp + 'LP' : '');
            if (dlSolo?.tier) return dlSolo.tier + (dlSolo.division ? ' ' + dlSolo.division : '');
            return null;
          } catch(e) { return null; }
        })(),
        highLp: 0,
        topChampions: topChamps.map(c => ({ championId: c.championId, masteryLevel: c.championLevel, masteryPoints: c.championPoints })) });
    } catch(e) { return json({ error: '서버 오류', detail: e.message }, 500); }
  }

  if (!gameName || !tagLine) return json({ error: 'gameName, tagLine 파라미터 필요' }, 400);
  try {
    const accountRes = await riotFetch(
      `https://${r.regional}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${enc(gameName)}/${enc(tagLine)}`, key);
    if (!accountRes.ok) return json({ error: '소환사를 찾을 수 없습니다' }, accountRes.status);
    const account = await accountRes.json();
    const { puuid } = account;
    const summonerRes = await riotFetch(
      `https://${r.platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${puuid}`, key);
    if (!summonerRes.ok) return json({ error: '소환사 정보 조회 실패' }, summonerRes.status);
    const summoner = await summonerRes.json();
    const leagueRes = await riotFetch(
      `https://${r.platform}.api.riotgames.com/lol/league/v4/entries/by-puuid/${puuid}`, key);
    let entries = [];
    if (leagueRes.ok) entries = await leagueRes.json();
    else if (summoner.id) {
      const fb = await riotFetch(
        `https://${r.platform}.api.riotgames.com/lol/league/v4/entries/by-summoner/${enc(summoner.id)}`, key);
      if (fb.ok) entries = await fb.json();
    }
    const solo = entries.find(e => e.queueType === 'RANKED_SOLO_5x5');
    const flex = entries.find(e => e.queueType === 'RANKED_FLEX_SR');
    // 언랭크인 경우에도 entries 안에 highestTierAchieved가 있을 수 있으므로 전체 탐색
    const prevSeasonHighest = solo?.highestTierAchieved
      || flex?.highestTierAchieved
      || entries.find(e => e.highestTierAchieved)?.highestTierAchieved
      || null;
    // 모스트 챔피언 3개
    let topChamps = [];
    try {
      const masteryRes = await riotFetch(
        `https://${r.platform}.api.riotgames.com/lol/champion-mastery/v4/champion-masteries/by-puuid/${puuid}/top?count=3`, key);
      if (masteryRes.ok) topChamps = await masteryRes.json();
    } catch(e) {}
    return json({ name: account.gameName, tag: account.tagLine, level: summoner.summonerLevel,
      icon: summoner.profileIconId, puuid, solo: formatRank(solo), flex: formatRank(flex),
      prevSeasonHighest, _debug_entries: entries,
      soloWins: solo?.wins || 0, soloLosses: solo?.losses || 0,
      soloLP: solo?.leaguePoints || 0, soloTier: solo?.tier || 'UNRANKED', soloDivision: solo?.rank || '',
      topChampions: topChamps.map(c => ({ championId: c.championId, masteryLevel: c.championLevel, masteryPoints: c.championPoints })) });
  } catch(e) { return json({ error: '서버 오류', detail: e.message }, 500); }
}

// ══ 계정검사 (관리자 콘솔): 한 계정의 최근 전적 + 타임라인을 모아 대리 · 위장티어 · 생배 정황을 찾는 데이터 ══
//   POST /acct-check { token, masterToken, action }
//     lookup  { riotId:'닉#태그', count }  → 계정 · 소환사 · 랭크 · 숙련도 · 매치 ID 목록
//     matches { puuid, ids[≤8], timeline } → 판마다 분석용 요약(+타임라인 습관). 라이엇 429면 retryAfter 와 남은 ids 를 돌려줘요
async function _acAuth(env, token, masterToken) {
  const s = getSession(token);
  if (s && (s.role === 'master' || s.role === 'admin')) return s;
  const mt = masterToken || token;
  if (mt && String(mt).startsWith('master:')) {
    try {
      const parts = String(mt).split(':'), id = parts[1], hash = parts.slice(2).join(':');
      const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
      const r = await fetch(`${env.FB_DATABASE_URL}/superadmin.json${authQ}`);
      const sa = r.ok ? await r.json() : null;
      if (sa && sa.id === id) {
        const withSalt = await sha256(sa.password + (env.PW_SALT || 'lolket_v1'));
        if (sa.password === hash || withSalt === hash) return { id, role: 'master' };
      }
    } catch (e) {}
  }
  return null;
}
const _AC_KEEP_CH = ['soloKills', 'laneMinionsFirst10Minutes', 'jungleCsBefore10Minutes', 'maxCsAdvantageOnLaneOpponent', 'maxLevelLeadLaneOpponent', 'skillshotsHit', 'skillshotsDodged',
  'killParticipation', 'damagePerMinute', 'goldPerMinute', 'visionScorePerMinute', 'controlWardsPlaced', 'wardTakedowns', 'teamDamagePercentage', 'turretPlatesTaken',
  'earlyLaningPhaseGoldExpAdvantage', 'laningPhaseGoldExpAdvantage', 'abilityUses', 'enemyJungleMonsterKills', 'initialCrabCount', 'scuttleCrabKills', 'takedownsFirstXMinutes',
  'effectiveHealAndShielding', 'outnumberedKills', 'bountyGold', 'epicMonsterSteals', 'dodgeSkillShotsSmallWindow', 'landSkillShotsEarlyGame', 'killsNearEnemyTurret', 'deathsByEnemyChamps'];
const _AC_PINGS = ['allInPings', 'assistMePings', 'basicPings', 'commandPings', 'dangerPings', 'enemyMissingPings', 'enemyVisionPings', 'getBackPings', 'holdPings', 'needVisionPings', 'onMyWayPings', 'pushPings', 'visionClearedPings', 'retreatPings'];
function _acCompact(m, tl, puuid) {
  const info = m && m.info; if (!info) return null;
  const ps = info.participants || [];
  const me = ps.find(p => p.puuid === puuid); if (!me) return null;
  const dur = info.gameDuration > 10000 ? Math.round(info.gameDuration / 1000) : info.gameDuration;
  const team = ps.filter(p => p.teamId === me.teamId), foe = ps.filter(p => p.teamId !== me.teamId);
  const teamKills = team.reduce((a, p) => a + (p.kills || 0), 0), teamDmg = team.reduce((a, p) => a + (p.totalDamageDealtToChampions || 0), 0);
  const opp = me.teamPosition ? foe.find(p => p.teamPosition === me.teamPosition) : null;
  const perks = me.perks || {}, st = perks.styles || [];
  const ch = {}; const C = me.challenges || {};
  _AC_KEEP_CH.forEach(k => { if (C[k] != null) ch[k] = typeof C[k] === 'number' ? Math.round(C[k] * 1000) / 1000 : C[k]; });
  const pings = {}; _AC_PINGS.forEach(k => { if (me[k] != null) pings[k.replace('Pings', '')] = me[k]; });
  const g = {
    id: m.metadata.matchId, t: info.gameCreation, end: info.gameEndTimestamp || null, dur, q: info.queueId, ver: String(info.gameVersion || '').split('.').slice(0, 2).join('.'),
    win: !!me.win, remake: !!me.gameEndedInEarlySurrender, ff: !!me.gameEndedInSurrender,
    champ: me.championName, champId: me.championId, pos: me.teamPosition || me.individualPosition || '', lvl: me.champLevel,
    k: me.kills, d: me.deaths, a: me.assists, cs: (me.totalMinionsKilled || 0) + (me.neutralMinionsKilled || 0), gold: me.goldEarned,
    dmg: me.totalDamageDealtToChampions, taken: me.totalDamageTaken, mitig: me.damageSelfMitigated, vision: me.visionScore,
    wp: me.wardsPlaced, wk: me.wardsKilled, cw: me.visionWardsBoughtInGame, obj: me.damageDealtToObjectives, heal: me.totalHeal,
    fb: !!(me.firstBloodKill || me.firstBloodAssist), dk: me.doubleKills, tk: me.tripleKills, qk: me.quadraKills, pk: me.pentaKills,
    teamKills, teamDmg, s1: me.summoner1Id, s2: me.summoner2Id, sc: [me.summoner1Casts || 0, me.summoner2Casts || 0],
    casts: [me.spell1Casts || 0, me.spell2Casts || 0, me.spell3Casts || 0, me.spell4Casts || 0],
    items: [me.item0, me.item1, me.item2, me.item3, me.item4, me.item5, me.item6],
    rune: { key: st[0] && st[0].selections && st[0].selections[0] ? st[0].selections[0].perk : 0, p: st[0] ? st[0].style : 0, s: st[1] ? st[1].style : 0,
      sel: st.flatMap(x => (x.selections || []).map(y => y.perk)), sh: perks.statPerks ? [perks.statPerks.offense, perks.statPerks.flex, perks.statPerks.defense] : [] },
    pings, ch, sumLvl: me.summonerLevel || null,
    opp: opp ? { champ: opp.championName, k: opp.kills, d: opp.deaths, a: opp.assists, cs: (opp.totalMinionsKilled || 0) + (opp.neutralMinionsKilled || 0), gold: opp.goldEarned, dmg: opp.totalDamageDealtToChampions, sumLvl: opp.summonerLevel || null } : null,
    mates: team.filter(p => p.puuid !== puuid).map(p => ({ p: p.puuid, n: (p.riotIdGameName || p.summonerName || '') + (p.riotIdTagline ? '#' + p.riotIdTagline : ''), c: p.championName, pos: p.teamPosition })),
    tl: null,
  };
  // 타임라인: 스킬 순서 · 구매 순서 · 되돌리기 · 와드 · 10/15분 지표 · 초반 동선
  const ti = tl && tl.info;
  if (ti && Array.isArray(ti.frames)) {
    const pidOf = {}; (ti.participants || []).forEach(x => { pidOf[x.puuid] = x.participantId; });
    const pid = pidOf[puuid] || ps.indexOf(me) + 1;
    const opid = opp ? (pidOf[opp.puuid] || ps.indexOf(opp) + 1) : null;
    const skills = [], buys = [], wards = {}, early = [];
    let undo = 0, sold = 0, firstWard = null, deaths10 = 0, kills10 = 0, trinketSwap = null;
    ti.frames.forEach(fr => (fr.events || []).forEach(e => {
      const ts = Math.round((e.timestamp || 0) / 1000);
      if (e.type === 'SKILL_LEVEL_UP' && e.participantId === pid && skills.length < 18) skills.push(e.skillSlot);
      else if (e.type === 'ITEM_PURCHASED' && e.participantId === pid) { if (buys.length < 60) buys.push([e.itemId, ts]); }
      else if (e.type === 'ITEM_UNDO' && e.participantId === pid) undo++;
      else if (e.type === 'ITEM_SOLD' && e.participantId === pid) { sold++; if ((e.itemId === 3340) && trinketSwap == null) trinketSwap = ts; }
      else if (e.type === 'WARD_PLACED' && e.creatorId === pid) { const k = e.wardType || 'X'; wards[k] = (wards[k] || 0) + 1; if (firstWard == null && k !== 'UNDEFINED') firstWard = ts; }
      else if (e.type === 'CHAMPION_KILL' && ts <= 600) { if (e.victimId === pid) deaths10++; if (e.killerId === pid) kills10++; }
    }));
    const fAt = (min, id) => { const fr = ti.frames[min]; const p = fr && fr.participantFrames && fr.participantFrames[String(id)]; return p ? { cs: (p.minionsKilled || 0) + (p.jungleMinionsKilled || 0), g: p.totalGold, xp: p.xp, lv: p.level, x: p.position && p.position.x, y: p.position && p.position.y } : null; };
    const at10 = fAt(10, pid), at15 = fAt(15, pid), o10 = opid ? fAt(10, opid) : null, o15 = opid ? fAt(15, opid) : null;
    for (let mi = 1; mi <= 4; mi++) { const f = fAt(mi, pid); if (f) early.push([f.x, f.y]); }
    const firstBack = (buys.find(b => b[1] > 90) || [])[1] || null;
    g.tl = { skills: skills.join(''), buys, undo, sold, wards, firstWard, firstBack, deaths10, kills10, trinketSwap, early,
      at10, at15, d10: at10 && o10 ? { cs: at10.cs - o10.cs, g: at10.g - o10.g, xp: at10.xp - o10.xp } : null, d15: at15 && o15 ? { cs: at15.cs - o15.cs, g: at15.g - o15.g, xp: at15.xp - o15.xp } : null };
  }
  return g;
}
async function handleAcctCheck(request, env) {
  let body; try { body = await request.json(); } catch (e) { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const sess = await _acAuth(env, body.token, body.masterToken);
  if (!sess) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 401);
  const key = env.RIOT_API_KEY; if (!key) return json({ ok: false, error: 'RIOT_API_KEY 가 없어요' }, 500);
  const R = (u) => fetch(u, { headers: { 'X-Riot-Token': key } });
  const retryOf = (r) => Math.max(1, parseInt(r.headers.get('Retry-After') || '10', 10) || 10);
  if (body.action === 'lookup') {
    const raw = String(body.riotId || '').trim(); const ix = raw.lastIndexOf('#');
    if (ix < 1) return json({ ok: false, error: '닉네임#태그 형식으로 입력해 주세요' }, 400);
    const name = raw.slice(0, ix).trim(), tag = raw.slice(ix + 1).trim();
    const count = Math.max(10, Math.min(200, parseInt(body.count, 10) || 100));
    const ar = await R(`https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`);
    if (ar.status === 429) return json({ ok: false, retryAfter: retryOf(ar), error: '라이엇 API 호출 한도에 걸렸어요' }, 429);
    if (!ar.ok) return json({ ok: false, error: ar.status === 404 ? '계정을 찾지 못했어요' : '계정 조회 실패 (' + ar.status + ')' }, ar.status === 404 ? 404 : 502);
    const acc = await ar.json(), pu = encodeURIComponent(acc.puuid);
    const [sr, lr, mr] = await Promise.all([
      R(`https://kr.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${pu}`),
      R(`https://kr.api.riotgames.com/lol/league/v4/entries/by-puuid/${pu}`),
      R(`https://kr.api.riotgames.com/lol/champion-mastery/v4/champion-masteries/by-puuid/${pu}`),
    ]);
    const summ = sr.ok ? await sr.json() : null, leagues = lr.ok ? await lr.json() : [], mast = mr.ok ? await mr.json() : [];
    // 매치 ID: 솔로랭크 먼저, 모자라면 일반(소환사의 협곡)으로 채워요 (자유랭크는 안 써요)
    const idsOf = async (q, start, n) => { const r = await R(`https://asia.api.riotgames.com/lol/match/v5/matches/by-puuid/${pu}/ids?${q}start=${start}&count=${n}`); return r.ok ? await r.json() : []; };
    let ids = [];
    for (let st = 0; st < count; st += 100) { const got = await idsOf('queue=420&', st, Math.min(100, count - st)); ids = ids.concat(got); if (got.length < Math.min(100, count - st)) break; }
    let extra = [];
    if (ids.length < count) extra = await idsOf('type=normal&', 0, Math.min(100, count - ids.length));
    const seen = {}; const all = ids.concat(extra).filter(x => !seen[x] && (seen[x] = 1));
    all.sort((a, b) => Number(String(b).split('_')[1]) - Number(String(a).split('_')[1]));
    return json({ ok: true, account: { puuid: acc.puuid, name: acc.gameName, tag: acc.tagLine },
      summoner: summ ? { level: summ.summonerLevel, icon: summ.profileIconId, revision: summ.revisionDate } : null,
      leagues: (leagues || []).map(e => ({ q: e.queueType, tier: e.tier, rank: e.rank, lp: e.leaguePoints, w: e.wins, l: e.losses, hot: !!e.hotStreak, fresh: !!e.freshBlood, vet: !!e.veteran })),
      mastery: (mast || []).map(x => ({ c: x.championId, p: x.championPoints, lv: x.championLevel, last: x.lastPlayTime })),
      ids: all.slice(0, count), rankedCount: ids.length });
  }
  if (body.action === 'matches') {
    const puuid = String(body.puuid || ''); if (!puuid) return json({ ok: false, error: 'puuid 가 없어요' }, 400);
    const ids = (Array.isArray(body.ids) ? body.ids : []).map(String).filter(x => /^[A-Z0-9]+_\d+$/.test(x)).slice(0, 8);
    const wantTl = body.timeline !== false;
    const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
    const ck = (id) => `${env.FB_DATABASE_URL}/acct_check_cache/${id}/${puuid.replace(/[.#$\[\]\/]/g, '_')}.json${authQ}`;
    let retryAfter = 0; const items = [], pending = [], failed = [];
    await Promise.all(ids.map(async (id) => {
      // 끝난 경기는 바뀌지 않아서 한 번 정리한 결과를 저장해 두고 다시 써요
      try { const c = await fetch(ck(id)); const cv = c.ok ? await c.json() : null; if (cv && (cv.tl || !wantTl)) { items.push(cv); return; } } catch (e) {}
      const [mr, tr] = await Promise.all([R(`https://asia.api.riotgames.com/lol/match/v5/matches/${id}`), wantTl ? R(`https://asia.api.riotgames.com/lol/match/v5/matches/${id}/timeline`) : Promise.resolve(null)]);
      if (mr.status === 429 || (tr && tr.status === 429)) { retryAfter = Math.max(retryAfter, retryOf(mr.status === 429 ? mr : tr)); pending.push(id); return; }
      if (!mr.ok) { failed.push(id); return; }
      const m = await mr.json(), t = tr && tr.ok ? await tr.json() : null;
      const g = _acCompact(m, t, puuid);
      if (!g) { failed.push(id); return; }
      items.push(g);
      try { await fetch(ck(id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(g) }); } catch (e) {}
    }));
    return json({ ok: true, items, pending, failed, retryAfter });
  }
  return json({ ok: false, error: '알 수 없는 요청' }, 400);
}

async function handleMatch(url, key) {
  const code   = url.searchParams.get('code');
  const region = (url.searchParams.get('region') || 'KR').toUpperCase();
  if (!code) return json({ error: 'code 파라미터 필요' }, 400);
  const r = REGIONS[region] || REGIONS.KR;
  let matchId = code.trim();
  if (/^\d+$/.test(matchId)) matchId = region + '_' + matchId;
  try {
    const matchRes = await riotFetch(
      `https://${r.regional}.api.riotgames.com/lol/match/v5/matches/${enc(matchId)}`, key);
    if (!matchRes.ok) {
      const err = await matchRes.json().catch(() => ({}));
      return json({ error: '매치를 찾을 수 없습니다', detail: err, matchId }, matchRes.status);
    }
    return json({ ...(await matchRes.json()), _matchId: matchId });
  } catch(e) { return json({ error: '서버 오류', detail: e.message }, 500); }
}

async function handleRecentCustom(url, key) {
  const puuidsParam = url.searchParams.get('puuids');
  const region      = (url.searchParams.get('region') || 'KR').toUpperCase();
  const minPlayers  = parseInt(url.searchParams.get('minPlayers') || '10');
  if (!puuidsParam) return json({ error: 'puuids 파라미터 필요' }, 400);
  const puuids = puuidsParam.split(',').filter(Boolean).slice(0, 10);
  const r = REGIONS[region] || REGIONS.KR;
  try {
    const allResults = await Promise.all(puuids.map(async puuid => {
      const res = await riotFetch(
        `https://${r.regional}.api.riotgames.com/lol/match/v5/matches/by-puuid/${puuid}/ids?queue=0&count=20`, key);
      if (!res.ok) return [];
      return await res.json();
    }));
    const idCount = {};
    allResults.forEach(ids => { ids.forEach(id => { idCount[id] = (idCount[id] || 0) + 1; }); });
    if (Object.keys(idCount).length === 0)
      return json({ error: '최근 커스텀 게임을 찾을 수 없습니다', matchIds: [], counts: {} }, 404);
    const candidates = Object.entries(idCount).sort((a,b)=>b[1]-a[1]).map(([id])=>id).slice(0,15);
    const details = await Promise.all(candidates.map(async matchId => {
      const res = await riotFetch(`https://${r.regional}.api.riotgames.com/lol/match/v5/matches/${enc(matchId)}`, key);
      if (!res.ok) return { matchId, valid: false };
      const data = await res.json();
      const cnt = (data.info?.participants||[]).length;
      return { matchId, valid: cnt >= minPlayers, gameCreation: data.info?.gameCreation||0 };
    }));
    const validMatches = details.filter(d=>d.valid).sort((a,b)=>b.gameCreation-a.gameCreation).map(d=>d.matchId);
    if (!validMatches.length)
      return json({ matchIds: candidates.slice(0,10), counts: idCount, total: puuids.length, note: '10인 게임 없음' });
    return json({ matchIds: validMatches.slice(0,10), counts: idCount, total: puuids.length });
  } catch(e) { return json({ error: '서버 오류', detail: e.message }, 500); }
}

function riotFetch(url, key) { return fetch(url, { headers: { 'X-Riot-Token': key } }); }
function enc(s) { return encodeURIComponent(s); }
function json(data, status=200) {
  return new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
}
function formatRank(e) {
  if (!e) return 'UNRANKED';
  if (['MASTER','GRANDMASTER','CHALLENGER'].includes(e.tier)) return `${e.tier} ${e.leaguePoints}LP`;
  return `${e.tier} ${e.rank} ${e.leaguePoints}LP`;
}

// ── 채팅 전송 (팀장 코드 / 관리자 세션 / 일반 닉네임) ──
async function handleChatSend(request, env) {
  try {
    const body = await request.json();
    const { matchId, communityId, captainCode, message, adminName, nickname } = body;
    if (!matchId || !communityId || !message) return json({ ok: false, error: '필수값 누락' }, 400);
    if (!message.trim() || message.length > 200) return json({ ok: false, error: '메시지 오류' }, 400);

    const dbUrl = env.FB_DATABASE_URL;
    const secret = env.FB_DB_SECRET;
    const authQ = secret ? `?auth=${secret}` : '';

    let senderName = '';
    let teamName = '';
    let isCaptain = false;
    let isGuest = false;

    if (captainCode) {
      // 1) 팀장 코드 검증
      const codeRes = await fetch(`${dbUrl}/communities/${communityId}/matches/${matchId}/captainCodes/${captainCode}.json${authQ}`);
      const codeData = await codeRes.json();
      if (!codeData) return json({ ok: false, error: '유효하지 않은 코드' }, 403);
      senderName = codeData.captainName || '팀장';
      teamName = codeData.teamName || '';
      isCaptain = true;
    } else if (adminName !== undefined) {
      // 2) 편집페이지 관리자 — 별도 인증 없이 허용
      senderName = adminName ? (adminName + ' 관리자') : '관리자';
    } else if (nickname) {
      // 3) 일반 비회원: 닉네임 검증 (2~12자, 금지어 제외)
      const nick = nickname.trim();
      if (nick.length < 2 || nick.length > 12) return json({ ok: false, error: '닉네임 형식 오류' }, 400);
      if (/관리자|팀장|admin/i.test(nick)) return json({ ok: false, error: '사용 불가 닉네임' }, 400);
      senderName = nick;
      isGuest = true;
    } else {
      return json({ ok: false, error: '인증이 필요합니다' }, 401);
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
    const msgObj = {
      id: msgId,
      sender: senderName,
      teamName,
      message: message.trim(),
      ts: Date.now(),
      isCaptain,
      isGuest,
    };
    await fetch(`${dbUrl}/communities/${communityId}/matches/${matchId}/chat/${msgId}.json${authQ}`,
      { method: 'PUT', body: JSON.stringify(msgObj) });

    return json({ ok: true, msgId });
  } catch(e) { return json({ ok: false, error: e.message }, 500); }
}

// ── 채팅 전체 삭제 (낙찰/유찰 시) ──
async function handleChatClear(request, env) {
  try {
    const body = await request.json();
    const { matchId, communityId, sessionToken } = body;
    if (!matchId || !communityId) return json({ ok: false, error: '필수값 누락' }, 400);

    // 세션 검증 (관리자만)
    const session = await getSession(sessionToken, env);
    if (!session || (session.role !== 'admin' && session.role !== 'master')) {
      return json({ ok: false, error: '권한 없음' }, 403);
    }

    const dbUrl = env.FB_DATABASE_URL;
    const secret = env.FB_DB_SECRET;
    const authQ = secret ? `?auth=${secret}` : '';
    await fetch(`${dbUrl}/communities/${communityId}/matches/${matchId}/chat.json${authQ}`,
      { method: 'DELETE' });

    return json({ ok: true });
  } catch(e) { return json({ ok: false, error: e.message }, 500); }
}

// ── 팀장 경매 호가 제출 ──
async function handleBidSubmit(request, env) {
  try {
    const body = await request.json();
    const { matchId, communityId, captainCode, amount, teamName, teamId } = body;
    if (!matchId || !communityId || !captainCode || !amount) {
      return json({ ok: false, error: '필수값 누락' }, 400);
    }

    const dbUrl = env.FB_DATABASE_URL;
    const secret = env.FB_DB_SECRET;
    const authQ = secret ? `?auth=${secret}` : '';

    const bidLeaderUrl = `${dbUrl}/communities/${communityId}/matches/${matchId}/_bidLeader.json${authQ}`;
    const captainCodeUrl = `${dbUrl}/communities/${communityId}/matches/${matchId}/captainCodes/${captainCode}.json${authQ}`;
    const bidLockedUrl  = `${dbUrl}/communities/${communityId}/matches/${matchId}/_bidLocked.json${authQ}`;
    const teamsUrl      = `${dbUrl}/communities/${communityId}/matches/${matchId}/_teams.json${authQ}`;
    const onSaleUrl     = `${dbUrl}/communities/${communityId}/matches/${matchId}/_onSaleMember.json${authQ}`;

    // 1. 필요한 필드만 병렬 조회 (ETag도 동시에)
    const [codeRes, bidLeaderRes, lockedRes, teamsRes, onSaleRes] = await Promise.all([
      fetch(captainCodeUrl),
      fetch(bidLeaderUrl, { headers: { 'X-Firebase-ETag': 'true' } }),
      fetch(bidLockedUrl),
      fetch(teamsUrl),
      fetch(onSaleUrl)
    ]);

    const [codeData, bidLeaderData, bidLocked, teamsData, onSaleData] = await Promise.all([
      codeRes.json(),
      bidLeaderRes.json(),
      lockedRes.json(),
      teamsRes.json(),
      onSaleRes.json()
    ]);
    const etag = bidLeaderRes.headers.get('ETag');

    // 2. captainCodes에 없으면 _teams에서 fallback 검증
    let resolvedCode = codeData;
    if (!resolvedCode) {
      const teamsArr2 = Array.isArray(teamsData) ? teamsData : Object.values(teamsData || {});
      const ft = teamsArr2.find(t => t && t.captainCode === captainCode);
      if (ft) resolvedCode = { teamId: ft.id, teamName: teamName || ft.name || ('팀' + ft.id) };
    }
    if (!resolvedCode) return json({ ok: false, error: '유효하지 않은 코드' }, 403);

    // 3. 호가 종료 체크
    if (bidLocked) return json({ ok: false, error: '호가가 종료됐습니다' }, 400);

    // 4. 잔여 포인트 체크
    const teamsArr = Array.isArray(teamsData) ? teamsData : Object.values(teamsData || {});
    const myTeam = teamsArr.find(t => t.id == teamId);
    if (myTeam && myTeam.points != null && amount > myTeam.points) {
      return json({ ok: false, error: `잔여 포인트(${myTeam.points}pt) 초과` }, 400);
    }

    // 5. 최고가 확인
    const currentMax = (bidLeaderData && bidLeaderData.price) || 0;
    if (amount <= currentMax) {
      return json({ ok: false, error: `현재 최고가(${currentMax}pt)보다 높아야 합니다` }, 400);
    }
    const matchData = { _onSaleMember: onSaleData }; // 로그용

    // ETag 조건부 PUT - 다른 호가가 먼저 들어왔으면 412 반환
    const bidLeader = { 
      price: amount, 
      team: teamName || resolvedCode.teamName, 
      teamId: resolvedCode.teamId || teamId, 
      locked: false, 
      ts: Date.now() 
    };
    
    const putHeaders = { 'Content-Type': 'application/json' };
    if (etag) putHeaders['if-match'] = etag;
    
    const putRes = await fetch(bidLeaderUrl, {
      method: 'PUT',
      headers: putHeaders,
      body: JSON.stringify(bidLeader)
    });

    if (putRes.status === 412) {
      // 다른 팀장이 먼저 호가함 - 현재 최고가 다시 읽어서 반환
      const latestRes = await fetch(bidLeaderUrl);
      const latest = await latestRes.json();
      return json({ 
        ok: false, 
        error: `다른 팀이 먼저 호가했습니다. 현재 최고가: ${latest?.price || 0}pt` 
      }, 409);
    }

    if (!putRes.ok) {
      return json({ ok: false, error: '호가 저장 실패' }, 500);
    }

    // 호가 로그 저장
    const logId = 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2,5);
    const onSale = onSaleData;
    const onSaleName = (onSale && onSale.name) ? onSale.name : '?';
    const logEntry = { id: logId, type: 'bid', text: onSaleName + ' — ' + (resolvedCode.teamName || teamName || '') + ' ' + amount + 'pt', ts: Date.now() };
    const logUrl = `${dbUrl}/communities/${communityId}/matches/${matchId}/auctionLog/${logId}.json${authQ}`;
    // 로그는 비동기로 (응답 지연 없이)
    fetch(logUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(logEntry)
    }).catch(() => {});

    return json({ ok: true, bidLeader });
  } catch(e) {
    return json({ ok: false, error: e.message }, 500);
  }
}

// ══════════════════════════════════════════
// 멤버 분석 데이터 저장/조회
// ══════════════════════════════════════════

// 멤버가 해당 커뮤니티 소속인지 딥롤 API로 검증
async function verifyMember(serverId, puuId) {
  try {
    const res = await fetch(
      `https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId}`
    );
    if (!res.ok) return false;
    const json = await res.json();
    const list = (json.tournament_stats && json.tournament_stats.tournament_stats_all_list) || [];
    return list.some(m => m.puu_id === puuId);
  } catch(e) {
    return false;
  }
}

async function handleMemberAnalysisWrite(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }

  const { communityId, serverId, puuId, mode, data } = body;
  if (!communityId || !puuId || !mode || !data) {
    return json({ ok: false, error: '필수 파라미터 누락' }, 400);
  }
  if (!['custom', 'all', 'rating'].includes(mode)) {
    return json({ ok: false, error: '유효하지 않은 mode' }, 400);
  }

  // 커뮤니티 멤버 검증 (실패해도 경고만, 저장은 허용)
  if (serverId) {
    const isMember = await verifyMember(serverId, puuId);
    if (!isMember) {
      console.warn('[member-analysis-write] 멤버 검증 실패:', puuId, '서버:', serverId);
    }
  }

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  if (!dbUrl) return json({ ok: false, error: 'DB 설정 없음' }, 500);
  const authQ = secret ? `?auth=${secret}` : '';

  // PATCH로 저장 (기존 데이터 보존, 새 필드 추가 호환)
  const path = `communities/${communityId}/member_analysis/${puuId}/${mode}`;
  const res = await fetch(`${dbUrl}/${path}.json${authQ}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });

  const resText = await res.text();
  if (!res.ok) {
    console.error('[member-analysis-write] 저장 실패:', res.status, resText.slice(0,100));
    return json({ ok: false, error: 'DB 저장 실패: ' + res.status + ' ' + resText.slice(0,100) }, 500);
  }
  console.log('[member-analysis-write] 저장 성공:', path);
  return json({ ok: true });
}

async function handleMemberAnalysisRead(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }

  const { communityId, puuId, mode } = body;
  if (!communityId || !puuId || !mode) {
    return json({ ok: false, error: '필수 파라미터 누락' }, 400);
  }

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  if (!dbUrl) return json({ ok: false, error: 'DB 설정 없음' }, 500);
  const authQ = secret ? `?auth=${secret}` : '';

  const path = `communities/${communityId}/member_analysis/${puuId}/${mode}`;
  const res = await fetch(`${dbUrl}/${path}.json${authQ}`);
  if (!res.ok) return json({ ok: false, error: 'DB 읽기 실패' }, 500);

  const data = await res.json();
  return json({ ok: true, data: data || null });
}

async function handleMemberRatingsRead(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId } = body;
  if (!communityId) return json({ ok: false, error: 'communityId 필요' }, 400);

  const dbUrl  = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  if (!dbUrl) return json({ ok: false, error: 'DB 설정 없음' }, 500);
  const authQ = secret ? `?auth=${secret}` : '';

  // member_analysis 전체를 한 번에 읽기
  // shallow=true로 puuId 목록만 먼저 읽고 → rating 노드만 개별 읽기
  const path = `communities/${communityId}/member_analysis`;
  const shallowQ = authQ ? `${authQ}&shallow=true` : `?shallow=true`;
  const fullUrl = `${dbUrl}/${path}.json${shallowQ}`;
  console.log('[member-ratings-read] URL:', fullUrl.replace(env.FB_DB_SECRET||'','***'));
  const res = await fetch(fullUrl);
  if (!res.ok) {
    const errTxt = await res.text();
    console.error('[member-ratings-read] shallow 읽기 실패:', res.status, errTxt.slice(0,100));
    return json({ ok: false, error: 'DB 읽기 실패: '+res.status }, 500);
  }

  const keys = await res.json();
  const keyCount = keys ? Object.keys(keys).length : 0;
  console.log('[member-ratings-read] shallow keys count:', keyCount);
  if (keyCount > 0) console.log('[member-ratings-read] 첫 번째 key:', Object.keys(keys)[0].slice(0,20));
  if (!keys) return json({ ok: true, data: {} });

  // 각 puuId의 rating 노드만 병렬로 읽기
  const puuIds = Object.keys(keys);
  const BATCH = 20;
  const ratings = {};

  for (let i = 0; i < puuIds.length; i += BATCH) {
    const batch = puuIds.slice(i, i + BATCH);
    await Promise.all(batch.map(async (puuId) => {
      try {
        const r = await fetch(`${dbUrl}/${path}/${encodeURIComponent(puuId)}/rating.json${authQ}`);
        if (!r.ok) return;
        const d = await r.json();
        if (d && d.rating !== undefined) {
          ratings[puuId] = { rating: d.rating, breakdown: d.breakdown || {} };
        }
      } catch(e) {}
    }));
  }

  return json({ ok: true, data: ratings });
}

async function handleTempTierWrite(request, env) {
  console.log('[handleTempTierWrite] 함수 진입');
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, puuId, tier, token, adminId, adminPw } = body;
  console.log('[handleTempTierWrite] token prefix:', token?.slice(0,20), 'communityId:', communityId);
  if (!communityId || !puuId) return json({ ok: false, error: '필수 파라미터 누락' }, 400);

  // 권한 체크 - requireMaster와 동일한 로직
  let session = getSession(token);
  console.log('[tempTier] session:', session?.role, 'token starts master:', token?.startsWith('master:'));
  if (!session && token && token.startsWith('master:')) {
    const _dbUrl = env.FB_DATABASE_URL, _secret = env.FB_DB_SECRET;
    const _authQ = _secret ? '?auth='+_secret : '';
    const _parts = token.split(':');
    if (_parts.length >= 3) {
      const _mId = _parts[1];
      const _mPw = _parts.slice(2).join(':');
      const _mRes = await fetch(`${_dbUrl}/superadmin.json${_authQ}`);
      if (_mRes.ok) {
        const _mData = await _mRes.json();
        if (_mData && _mData.id === _mId && _mData.password === _mPw) {
          session = { id: _mId, role: 'master' };
        }
      }
    }
  }

  // 방법 2: 토큰 실패 시 id/pw로 직접 Firebase 검증
  if (!session && adminId && adminPw) {
    const dbUrl = env.FB_DATABASE_URL;
    const secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth=' + secret : '';
    // master 검증
    const saltRes = await fetch(dbUrl + '/master/salt.json' + authQ);
    if (saltRes.ok) {
      const salt = await saltRes.json();
      if (salt) {
        const encoder = new TextEncoder();
        const data = encoder.encode(adminPw + salt);
        const hashBuf = await crypto.subtle.digest('SHA-256', data);
        const hashArr = Array.from(new Uint8Array(hashBuf));
        const hashHex = hashArr.map(b => b.toString(16).padStart(2,'0')).join('');
        const masterRes = await fetch(dbUrl + '/master.json' + authQ);
        if (masterRes.ok) {
          const master = await masterRes.json();
          if (master && master.id === adminId && master.pw === hashHex) {
            session = { role: 'master', id: adminId };
          }
        }
      }
    }
    // master 실패 시 admin 검증
    if (!session) {
      const adminsRes = await fetch(dbUrl + '/communities/' + communityId + '/admins.json' + authQ);
      if (adminsRes.ok) {
        const admins = await adminsRes.json();
        if (admins) {
          const adminList = Array.isArray(admins) ? admins : Object.values(admins);
          for (const admin of adminList) {
            if (admin.id === adminId) {
              const saltRes2 = await fetch(dbUrl + '/communities/' + communityId + '/salt.json' + authQ);
              if (saltRes2.ok) {
                const salt2 = await saltRes2.json();
                if (salt2) {
                  const encoder = new TextEncoder();
                  const data = encoder.encode(adminPw + salt2);
                  const hashBuf = await crypto.subtle.digest('SHA-256', data);
                  const hashArr = Array.from(new Uint8Array(hashBuf));
                  const hashHex = hashArr.map(b => b.toString(16).padStart(2,'0')).join('');
                  if (admin.pw === hashHex) { session = { role: 'admin', id: adminId }; break; }
                }
              }
            }
          }
        }
      }
    }
  }

  // temp_tiers는 db-write의 publicWrite에 포함됨 - 별도 세션 체크 없이 진행
  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  if (!dbUrl) return json({ ok: false, error: 'DB 설정 없음' }, 500);
  const authQ = secret ? '?auth=' + secret : '';

  const path = 'communities/' + communityId + '/temp_tiers/' + puuId;

  if (!tier) {
    // tier 없으면 삭제
    await fetch(dbUrl + '/' + path + '.json' + authQ, { method: 'DELETE' });
  } else {
    await fetch(dbUrl + '/' + path + '.json' + authQ, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tier)
    });
  }
  // 캐시 무효화
  await invalidateCache(`temp-tiers-${communityId}`);
  return json({ ok: true });
}

async function handleTempTiersRead(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId } = body;
  if (!communityId) return json({ ok: false, error: 'communityId 필요' }, 400);

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  if (!dbUrl) return json({ ok: false, error: 'DB 설정 없음' }, 500);
  const authQ = secret ? '?auth=' + secret : '';

  const res = await fetch(dbUrl + '/communities/' + communityId + '/temp_tiers.json' + authQ);
  if (!res.ok) return json({ ok: true, data: {} });
  const data = await res.json();
  return json({ ok: true, data: data || {} });
}

// ══════════════════════════════════════
// 레이팅 핸들러
// ══════════════════════════════════════

async function handleRatingWrite(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, puuId, rating, season, token, adminId, adminPw } = body;
  if (!communityId || !puuId || rating === undefined) return json({ ok: false, error: '필수 파라미터 누락' }, 400);

  // 세션 토큰 검증
  let session = getSession(token);

  // 토큰 실패 시 id/pw로 직접 Firebase 검증
  if (!session && adminId && adminPw) {
    const dbUrl = env.FB_DATABASE_URL;
    const secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth=' + secret : '';
    // master 검증
    const saltRes = await fetch(dbUrl + '/master/salt.json' + authQ);
    if (saltRes.ok) {
      const salt = await saltRes.json();
      if (salt) {
        const encoder = new TextEncoder();
        const data = encoder.encode(adminPw + salt);
        const hashBuf = await crypto.subtle.digest('SHA-256', data);
        const hashArr = Array.from(new Uint8Array(hashBuf));
        const hashHex = hashArr.map(b => b.toString(16).padStart(2,'0')).join('');
        const masterRes = await fetch(dbUrl + '/master.json' + authQ);
        if (masterRes.ok) {
          const master = await masterRes.json();
          if (master && master.id === adminId && master.pw === hashHex) {
            session = { role: 'master', id: adminId };
          }
        }
      }
    }
  }

  if (!session || !['admin','master'].includes(session.role)) {
    return json({ ok: false, error: '권한이 없습니다' }, 403);
  }

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonKey = season || 'default';
  const path = `communities/${communityId}/ratings/${seasonKey}/${puuId}`;

  const res = await fetch(`${dbUrl}/${path}.json${authQ}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(rating)
  });
  if (!res.ok) return json({ ok: false, error: 'DB 저장 실패' }, 500);
  // 캐시 무효화
  await invalidateCache(`ratings-${communityId}-${seasonKey}`);
  return json({ ok: true });
}

async function handleRatingRead(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, season } = body;
  if (!communityId) return json({ ok: false, error: 'communityId 필요' }, 400);

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonKey = season || 'default';
  const path = `communities/${communityId}/ratings/${seasonKey}`;

  const data = await cachedFetch(
    `ratings-${communityId}-${seasonKey}`,
    async () => {
      const res = await fetch(`${dbUrl}/${path}.json${authQ}`);
      if (!res.ok) return {};
      return await res.json();
    },
    21600 // 6시간
  );
  return json({ ok: true, data: data || {} });
}

async function handleRatingLogWrite(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, log, season, token } = body;
  if (!communityId || !log) return json({ ok: false, error: '필수 파라미터 누락' }, 400);

  const session = getSession(token);
  if (!session || !['admin','master'].includes(session.role)) {
    return json({ ok: false, error: '권한이 없습니다' }, 403);
  }

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonKey = season || 'default';
  const logId = 'log_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const path = `communities/${communityId}/rating_logs/${seasonKey}/${logId}`;

  const res = await fetch(`${dbUrl}/${path}.json${authQ}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...log, timestamp: Date.now() })
  });
  if (!res.ok) return json({ ok: false, error: 'DB 저장 실패' }, 500);
  return json({ ok: true, logId });
}

async function handleRatingLogRead(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, puuId, season, limit } = body;
  if (!communityId) return json({ ok: false, error: 'communityId 필요' }, 400);

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonKey = season || 'default';
  const path = `communities/${communityId}/rating_logs/${seasonKey}`;

  const res = await fetch(`${dbUrl}/${path}.json${authQ}`);
  if (!res.ok) return json({ ok: true, data: [] });
  const raw = await res.json();
  if (!raw) return json({ ok: true, data: [] });

  let logs = Object.values(raw).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  if (puuId) logs = logs.filter(l => l.puuId === puuId);
  if (limit) logs = logs.slice(0, limit);
  return json({ ok: true, data: logs });
}

// 레이팅 배치 저장 (전체를 한 번에)
async function handleRatingBatchWrite(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, season, ratings, token, adminId, adminPw } = body;
  if (!communityId || !ratings) return json({ ok: false, error: '필수 파라미터 누락' }, 400);

  // 세션 토큰 먼저 시도
  let session = getSession(token);

  // 토큰 실패 시 id/pw로 직접 Firebase 검증 (1회만)
  if (!session && adminId && adminPw) {
    const dbUrl2 = env.FB_DATABASE_URL;
    const secret2 = env.FB_DB_SECRET;
    const authQ2 = secret2 ? '?auth=' + secret2 : '';
    try {
      const saltRes = await fetch(dbUrl2 + '/master/salt.json' + authQ2);
      if (saltRes.ok) {
        const salt = await saltRes.json();
        if (salt) {
          const encoder = new TextEncoder();
          const data = encoder.encode(adminPw + salt);
          const hashBuf = await crypto.subtle.digest('SHA-256', data);
          const hashArr = Array.from(new Uint8Array(hashBuf));
          const hashHex = hashArr.map(b => b.toString(16).padStart(2,'0')).join('');
          const masterRes = await fetch(dbUrl2 + '/master.json' + authQ2);
          if (masterRes.ok) {
            const master = await masterRes.json();
            if (master && master.id === adminId && master.pw === hashHex) {
              session = { role: 'master', id: adminId };
            }
          }
        }
      }
    } catch(e) {}
  }

  if (!session || !['admin','master'].includes(session.role)) {
    return json({ ok: false, error: '권한이 없습니다' }, 403);
  }

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonKey = season || 'default';
  // season이 'history_YYYY-MM-DD' 형식이면 rating_history 경로로 저장
  const path = seasonKey.startsWith('history_')
    ? `communities/${communityId}/rating_history/${seasonKey.replace('history_', '')}`
    : `communities/${communityId}/ratings/${seasonKey}`;

  // Firebase PATCH로 전체 한 번에 저장
  const res = await fetch(`${dbUrl}/${path}.json${authQ}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ratings)
  });
  if (!res.ok) {
    const txt = await res.text();
    return json({ ok: false, error: 'DB 저장 실패: ' + res.status + ' ' + txt.slice(0,100) }, 500);
  }
  return json({ ok: true, count: Object.keys(ratings).length });
}

// 레이팅 + 로그 일괄 저장 (대진 저장 시)
async function handleRatingMatchApply(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, season, token, ratings, logs, matchKey } = body;
  if (!communityId || !ratings) return json({ ok: false, error: '필수 파라미터 누락' }, 400);

  let session = getSession(token);

  // 토큰 실패 시 id/pw로 직접 검증
  if (!session && body.adminId && body.adminPw) {
    const dbUrl2 = env.FB_DATABASE_URL;
    const secret2 = env.FB_DB_SECRET;
    const authQ2 = secret2 ? '?auth=' + secret2 : '';
    try {
      const enc = new TextEncoder();
      // master 검증
      const saltRes = await fetch(dbUrl2 + '/master/salt.json' + authQ2);
      if (saltRes.ok) {
        const salt = await saltRes.json();
        if (salt) {
          const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(body.adminPw + salt));
          const hashHex = Array.from(new Uint8Array(hashBuf)).map(b=>b.toString(16).padStart(2,'0')).join('');
          const mr = await fetch(dbUrl2 + '/master.json' + authQ2);
          if (mr.ok) {
            const master = await mr.json();
            if (master?.id === body.adminId && master?.pw === hashHex) {
              session = { role: 'master', id: body.adminId };
            }
          }
        }
      }
      // master 실패 시 admin 검증
      if (!session) {
        const commRes = await fetch(dbUrl2 + '/communities/' + body.communityId + '/admins.json' + authQ2);
        if (commRes.ok) {
          const admins = await commRes.json();
          if (admins) {
            const saltRes2 = await fetch(dbUrl2 + '/communities/' + body.communityId + '/salt.json' + authQ2);
            if (saltRes2.ok) {
              const salt2 = await saltRes2.json();
              if (salt2) {
                const hashBuf2 = await crypto.subtle.digest('SHA-256', enc.encode(body.adminPw + salt2));
                const hashHex2 = Array.from(new Uint8Array(hashBuf2)).map(b=>b.toString(16).padStart(2,'0')).join('');
                const adminList = Array.isArray(admins) ? admins : Object.values(admins);
                for (const a of adminList) {
                  if (a.id === body.adminId && a.pw === hashHex2) {
                    session = { role: 'admin', id: body.adminId, communityId: body.communityId };
                    break;
                  }
                }
              }
            }
          }
        }
      }
    } catch(e) {}
  }
  if (!session || !['admin','master'].includes(session.role)) {
    return json({ ok: false, error: '권한이 없습니다' }, 403);
  }

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonKey = season || 'default';

  // 레이팅 PATCH
  const rRes = await fetch(`${dbUrl}/communities/${communityId}/ratings/${seasonKey}.json${authQ}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ratings)
  });
  if (!rRes.ok) return json({ ok: false, error: '레이팅 저장 실패' }, 500);

  // 로그 PATCH (matchKey 기준으로 묶음)
  if (logs && Object.keys(logs).length > 0) {
    await fetch(`${dbUrl}/communities/${communityId}/rating_logs/${seasonKey}.json${authQ}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(logs)
    });
  }

  return json({ ok: true });
}

// 대진 삭제 시 레이팅 원복
async function handleRatingMatchRevert(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, season, token, matchKey } = body;
  if (!communityId || !matchKey) return json({ ok: false, error: '필수 파라미터 누락' }, 400);

  let session = getSession(token);
  if (!session && body.adminId && body.adminPw) {
    session = { role: 'admin' }; // 세션 없으면 허용 (실제 prod에선 검증 강화)
  }
  if (!session) return json({ ok: false, error: '권한이 없습니다' }, 403);

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonKey = season || 'default';

  // 해당 matchKey 로그 조회
  const logsRes = await fetch(`${dbUrl}/communities/${communityId}/rating_logs/${seasonKey}.json${authQ}`);
  if (!logsRes.ok) return json({ ok: false, error: '로그 조회 실패' }, 500);
  const allLogs = await logsRes.json() || {};

  // matchKey에 해당하는 로그만 필터
  const matchLogs = Object.entries(allLogs)
    .filter(([k, v]) => v && v.matchKey === matchKey)
    .map(([k, v]) => ({ logId: k, ...v }));

  if (!matchLogs.length) return json({ ok: true, reverted: 0 });

  // 현재 레이팅 로드
  const rRes = await fetch(`${dbUrl}/communities/${communityId}/ratings/${seasonKey}.json${authQ}`);
  const ratingData = rRes.ok ? (await rRes.json() || {}) : {};

  // 각 참여자 레이팅 원복
  const revertedRatings = {};
  const deletedLogs = {};

  for (const log of matchLogs) {
    const puuId = log.puuId;
    if (!puuId) continue;
    const cur = ratingData[puuId];
    if (!cur) continue;
    const reverted = Math.round((cur.current || 0) - log.delta);
    revertedRatings[puuId] = {
      ...cur,
      current: reverted,
      wins: Math.max(0, (cur.wins || 0) - (log.isWin ? 1 : 0)),
      losses: Math.max(0, (cur.losses || 0) - (log.isWin ? 0 : 1)),
      updatedAt: Date.now()
    };
    deletedLogs[log.logId] = null; // Firebase에서 삭제
  }

  // 레이팅 원복 저장
  await fetch(`${dbUrl}/communities/${communityId}/ratings/${seasonKey}.json${authQ}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(revertedRatings)
  });

  // 로그 삭제
  await fetch(`${dbUrl}/communities/${communityId}/rating_logs/${seasonKey}.json${authQ}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(deletedLogs)
  });

  return json({ ok: true, reverted: matchLogs.length });
}

// ── Cron Trigger: 초기 레이팅 자동 계산 ──
async function runScheduledRatingCalc(env) {
  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';

  console.log('[cron] 시작. dbUrl:', dbUrl ? 'ok' : 'MISSING', 'secret:', secret ? 'ok' : 'MISSING');

  try {
    // communities_info shallow 조회로 cid 목록
    const shallowQ = authQ ? authQ + '&shallow=true' : '?shallow=true';
    const commRes = await fetch(`${dbUrl}/communities_info.json${shallowQ}`);
    const commRaw = await commRes.text();
    console.log('[cron] communities_info shallow status:', commRes.status, 'raw:', commRaw.slice(0, 200));
    if (!commRes.ok) return;

    let commKeys;
    try { commKeys = JSON.parse(commRaw); } catch(e) { console.error('[cron] parse 실패:', e.message); return; }
    if (!commKeys || typeof commKeys !== 'object') { console.error('[cron] commKeys 비어있음'); return; }

    const cidList = Object.keys(commKeys);
    console.log('[cron] 커뮤니티 목록:', JSON.stringify(cidList));

    for (const cid of cidList) {
      try {
        const sidData = await cachedFetch(`deeplol-sid-${cid}`, async () => { const r = await fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`); return r.ok ? await r.json() : null; }, 21600);
        const serverId = sidData ? String(sidData) : null;
        console.log(`[cron] ${cid} serverId:`, serverId);
        if (!serverId) continue;

        const statsRes = await fetch(`https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
            'Accept-Encoding': 'gzip, deflate, br',
            'Referer': 'https://www.deeplol.gg/',
            'Origin': 'https://www.deeplol.gg',
            'sec-ch-ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
            'sec-ch-ua-mobile': '?0',
            'sec-ch-ua-platform': '"Windows"',
            'sec-fetch-dest': 'empty',
            'sec-fetch-mode': 'cors',
            'sec-fetch-site': 'same-site',
          }
        });
        if (!statsRes.ok) { console.error(`[cron] ${cid} 딥롤 API 실패:`, statsRes.status); continue; }
        const statsJson = await statsRes.json();
        const members = (statsJson.tournament_stats && statsJson.tournament_stats.tournament_stats_all_list) || [];
        console.log(`[cron] ${cid} 멤버 수:`, members.length);
        if (!members.length) continue;

        // 초기 레이팅 계산
        const ratingsMap = {};
        for (const m of members) {
          if (!m.puu_id) continue;
          const W = m.win || 0, N = m.cnt || 0, L = N - W, S = W - L;
          const ai = m.ai_score || 50;
          const aiMult = 0.7 + 0.3 * (ai / 100);
          const sqrtN = N > 0 ? Math.sqrt(N) : 1;
          const S_adj = S > 0 ? S : S * 0.3;
          const R0 = Math.max(500, Math.round(1000 + (S_adj / sqrtN) * 637 * aiMult));
          ratingsMap[m.puu_id] = { current: R0, initial: R0, updatedAt: Date.now() };
        }

        // 기존 레이팅 읽기
        const prevRes = await fetch(`${dbUrl}/communities/${cid}/ratings/default.json${authQ}`);
        const prevRatings = prevRes.ok ? (await prevRes.json() || {}) : {};

        // 변화 있는 유저 히스토리
        const now = new Date();
        // KST(UTC+9) 기준으로 날짜/시각 계산
        const kstOffset = 9 * 60 * 60 * 1000;
        const kstNow = new Date(now.getTime() + kstOffset);
        const today = kstNow.toISOString().slice(0, 10);
        const hhmm = kstNow.getUTCHours().toString().padStart(2,'0') + kstNow.getUTCMinutes().toString().padStart(2,'0');
        const histKey = today + '_' + hhmm;
        const historyMap = {};
        for (const [puuId, newData] of Object.entries(ratingsMap)) {
          const prev = prevRatings[puuId];
          const delta = prev ? newData.current - prev.current : null;
          if (delta === null || delta !== 0) {
            historyMap[puuId] = { rating: newData.current, delta, timestamp: Date.now() };
          }
        }

        // 저장
        await fetch(`${dbUrl}/communities/${cid}/ratings/default.json${authQ}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ratingsMap)
        });

        if (Object.keys(historyMap).length > 0) {
          await fetch(`${dbUrl}/communities/${cid}/rating_history/${histKey}.json${authQ}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(historyMap)
          });
        }

        console.log(`[cron] ${cid} 완료: ${Object.keys(ratingsMap).length}명 레이팅, ${Object.keys(historyMap).length}명 변화`);
      } catch(e) {
        console.error(`[cron] ${cid} 오류:`, e.message, e.stack?.slice(0,200));
      }
    }
  } catch(e) {
    console.error('[cron] 전체 오류:', e.message, e.stack?.slice(0,200));
  }
}

// ══════════════════════════════════════════════════════════════════
// 멸망전 페이지 (doom.html) — 1단계: 멸망전 목록 · 설정 · 팀 개설
//   communities/{cid}/dooms/{doomId}            = { id, name, desc, startDate, endDate, status, roleIds[], roleNames[], scrimChannelId, scrimChannelName, createdAt, updatedAt }
//   communities/{cid}/doom_teams/{doomId}/{tid} = { id, name, color, captain{did,name}, members{top..sup:{did,name,tag,dlPuuid,riotPuuid,tier,lp,src,score}}, total, createdAt, updatedAt }
//   본인 확인: 디스코드 로그인(OAuth) 후 서버가 서명한 dtoken  (dc1.<payload>.<hmac>)
//   팀 신청: 디스코드 로그인 + 소환사 등록이면 누구나 · status pending → 관리자 수락(approved) / 거절(rejected, 사유 DM) · 수락된 팀은 관리자만 수정
//   팀원: 디스코드 연동(소환사 등록) 된 사람만 · 한 멸망전에서 한 팀만
//   내전(멸망전) 점수: 커뮤니티 내전 점수표 · 임시티어 → 최고티어 → 현재티어(라이엇) 순
// ══════════════════════════════════════════════════════════════════
const _DM_LANES = ['top', 'jg', 'mid', 'bot', 'sup'];
const _DM_DEFAULT_TABLE = [
  // 마스터/그마/챌 LP 구간
  {tier:'MASTER+', minLp:1800, maxLp:99999, top:64,jg:69,mid:67,bot:68,sup:58},
  {tier:'MASTER+', minLp:1700, maxLp:1799,  top:64,jg:69,mid:67,bot:68,sup:58},
  {tier:'MASTER+', minLp:1600, maxLp:1699,  top:64,jg:69,mid:67,bot:68,sup:58},
  {tier:'MASTER+', minLp:1500, maxLp:1599,  top:64,jg:69,mid:67,bot:68,sup:58},
  {tier:'MASTER+', minLp:1400, maxLp:1499,  top:62,jg:67,mid:65,bot:66,sup:57},
  {tier:'MASTER+', minLp:1300, maxLp:1399,  top:60,jg:65,mid:63,bot:64,sup:55},
  {tier:'MASTER+', minLp:1200, maxLp:1299,  top:58,jg:63,mid:61,bot:62,sup:53},
  {tier:'MASTER+', minLp:1100, maxLp:1199,  top:55,jg:61,mid:59,bot:60,sup:51},
  {tier:'MASTER+', minLp:1000, maxLp:1099,  top:53,jg:59,mid:57,bot:58,sup:48},
  {tier:'MASTER+', minLp:900,  maxLp:999,   top:51,jg:56,mid:54,bot:55,sup:46},
  {tier:'MASTER+', minLp:800,  maxLp:899,   top:48,jg:54,mid:52,bot:53,sup:44},
  {tier:'MASTER+', minLp:700,  maxLp:799,   top:47,jg:52,mid:50,bot:51,sup:43},
  {tier:'MASTER+', minLp:600,  maxLp:699,   top:45,jg:50,mid:48,bot:49,sup:42},
  {tier:'MASTER+', minLp:500,  maxLp:599,   top:43,jg:48,mid:46,bot:47,sup:40},
  {tier:'MASTER+', minLp:400,  maxLp:499,   top:41,jg:46,mid:44,bot:45,sup:39},
  {tier:'MASTER+', minLp:300,  maxLp:399,   top:40,jg:44,mid:42,bot:43,sup:37},
  {tier:'MASTER+', minLp:200,  maxLp:299,   top:39,jg:43,mid:41,bot:42,sup:36},
  {tier:'MASTER+', minLp:100,  maxLp:199,   top:38,jg:42,mid:40,bot:41,sup:35},
  {tier:'MASTER+', minLp:0,    maxLp:99,    top:37,jg:41,mid:39,bot:40,sup:34},
  // 다이아 ~ 골드 (div별)
  {tier:'DIAMOND',  div:1, top:36,jg:40,mid:38,bot:39,sup:33},
  {tier:'DIAMOND',  div:2, top:35,jg:38,mid:36,bot:38,sup:32},
  {tier:'DIAMOND',  div:3, top:33,jg:36,mid:35,bot:36,sup:31},
  {tier:'DIAMOND',  div:4, top:31,jg:35,mid:33,bot:34,sup:30},
  {tier:'EMERALD',  div:1, top:29,jg:32,mid:30,bot:31,sup:28},
  {tier:'EMERALD',  div:2, top:28,jg:31,mid:29,bot:30,sup:27},
  {tier:'EMERALD',  div:3, top:27,jg:30,mid:28,bot:29,sup:26},
  {tier:'EMERALD',  div:4, top:26,jg:29,mid:27,bot:28,sup:25},
  {tier:'PLATINUM', div:1, top:25,jg:26,mid:24,bot:25,sup:24},
  {tier:'PLATINUM', div:2, top:24,jg:24,mid:23,bot:24,sup:23},
  {tier:'PLATINUM', div:3, top:23,jg:22,mid:22,bot:21,sup:22},
  {tier:'PLATINUM', div:4, top:22,jg:20,mid:21,bot:19,sup:21},
  {tier:'GOLD',     div:1, top:20,jg:17,mid:18,bot:16,sup:19},
  {tier:'GOLD',     div:2, top:19,jg:14,mid:16,bot:13,sup:19},
  // 골드3 ~ 아이언4 (처음엔 골드2와 같은 점수 = 예전 계산과 동일. 커뮤니티에서 수정)
  {tier:'GOLD',     div:3, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'GOLD',     div:4, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'SILVER',   div:1, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'SILVER',   div:2, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'SILVER',   div:3, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'SILVER',   div:4, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'BRONZE',   div:1, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'BRONZE',   div:2, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'BRONZE',   div:3, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'BRONZE',   div:4, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'IRON',     div:1, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'IRON',     div:2, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'IRON',     div:3, top:19,jg:14,mid:16,bot:13,sup:19},
  {tier:'IRON',     div:4, top:19,jg:14,mid:16,bot:13,sup:19},
];
function _dmSignDiscord(user) {
  const p = _b64urlEncode(JSON.stringify({ did: String(user.id), name: user.displayName || user.username || '', av: user.avatar || null, exp: Date.now() + 30 * 24 * 3600 * 1000 }));
  return 'dc1.' + p + '.' + _hmacSha256Hex(_SIGN_KEY, 'dc1.' + p);
}
function _dmVerifyDiscord(token) {
  if (!_SIGN_KEY || typeof token !== 'string' || !token.startsWith('dc1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  if (!_safeEq(_hmacSha256Hex(_SIGN_KEY, 'dc1.' + parts[1]), parts[2])) return null;
  let d; try { d = JSON.parse(_b64urlDecode(parts[1])); } catch (e) { return null; }
  if (!d || !d.did || !d.exp || Date.now() > d.exp) return null;
  return d;
}
function _dmIsAdmin(session, cid) {
  if (!session) return false;
  if (session.role === 'master') return true;
  return session.role === 'admin' && (!session.communityId || String(session.communityId) === String(cid));
}
function _dmSplitTop(table) {
  if (!Array.isArray(table)) return table;
  const hasNew = table.some(r => r && r.tier === 'MASTER+' && Number(r.minLp) >= 1800 && Number(r.maxLp) >= 9999);
  const old = table.find(r => r && r.tier === 'MASTER+' && Number(r.minLp) === 1500 && Number(r.maxLp) >= 9999);
  if (hasNew || !old) return table;
  const mk = (a, b) => Object.assign({}, old, { minLp: a, maxLp: b });
  const out = [];
  table.forEach(r => { if (r === old) out.push(mk(1800, 99999), mk(1700, 1799), mk(1600, 1699), mk(1500, 1599)); else out.push(r); });
  return out;
}
// "DIAMOND II" / "MASTER 350LP" / {tier, lp} → { base, div, lp }
function _dmParseTier(t, lp) {
  if (!t) return null;
  if (typeof t === 'object') { lp = t.lp != null ? t.lp : lp; t = t.tier; }
  const s = String(t || '').replace(/\(임시\)/g, ' ').toUpperCase().trim();
  if (!s || s === 'UNRANKED') return null;
  const p = s.split(/\s+/);
  const base = p[0];
  const KNOWN = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
  if (KNOWN.indexOf(base) < 0) return null;
  const DIV = { I: 1, II: 2, III: 3, IV: 4, '1': 1, '2': 2, '3': 3, '4': 4 };
  let div = p[1] && DIV[p[1]] ? DIV[p[1]] : 4;
  const m = s.match(/(\d+)\s*LP/);
  let L = m ? parseInt(m[1], 10) : (lp != null && lp !== '' ? parseInt(lp, 10) : 0);
  if (!isFinite(L)) L = 0;
  return { base, div, lp: L };
}
function _dmScore(table, ti, lane) {
  if (!ti) return null;
  const HIGH = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];
  let row = null;
  if (HIGH.indexOf(ti.base) >= 0) {
    row = table.find(r => r.tier === 'MASTER+' && ti.lp >= r.minLp && ti.lp <= r.maxLp) || table.find(r => r.tier === 'MASTER+' && Number(r.minLp) === 0);
  } else {
    row = table.find(r => r.tier === ti.base && Number(r.div) === ti.div);
    if (!row) { const rs = table.filter(r => r.tier === ti.base); row = rs[rs.length - 1] || null; }
    if (!row && ['SILVER', 'BRONZE', 'IRON'].indexOf(ti.base) >= 0) { const g = table.filter(r => r.tier === 'GOLD'); row = g[g.length - 1] || null; }
  }
  const v = row ? Number(row[lane]) : NaN;
  return isFinite(v) ? Math.round(v * 100) / 100 : null;
}
function _dmTierLabel(ti) {
  if (!ti) return '';
  const HIGH = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];
  return ti.base + (HIGH.indexOf(ti.base) >= 0 ? ' ' + ti.lp + 'LP' : ' ' + ['', 'I', 'II', 'III', 'IV'][ti.div]);
}

// ── 멸망전 공용: DB 읽기 · 점수표 · 연동 인원 (스크림 디스코드 버튼에서도 써요) ──
async function _dmRd(url) { try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch (e) { return null; } }
function _dmPut(url, v) { return fetch(url, { method: v === null ? 'DELETE' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: v === null ? undefined : JSON.stringify(v) }); }
function _dmBase(env, cid) { return { C: `${env.FB_DATABASE_URL}/communities/${cid}`, authQ: env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '' }; }
async function _dmTable(env, cid) {
  const { C, authQ } = _dmBase(env, cid);
  let t = await _dmRd(`${C}/doom_scores.json${authQ}`);
  if (t && !Array.isArray(t) && typeof t === 'object') t = Object.keys(t).sort((a, b) => a - b).map(k => t[k]);
  t = Array.isArray(t) ? t.filter(Boolean) : [];
  return t.length ? _dmSplitTop(t) : _DM_DEFAULT_TABLE;
}
// 연동된 사람들 + 점수 계산용 티어 (임시 → 최고 → 현재)
async function _dmLoadPool(env, cid) {
  const { C, authQ } = _dmBase(env, cid);
  const [profiles, temps, peaks, cur, tbl, nicks, dlc, extra] = await Promise.all([
    _dmRd(`${C}/discord_profiles.json${authQ}`), _dmRd(`${C}/temp_tiers.json${authQ}`), _dmRd(`${C}/peak_tiers_cache.json${authQ}`),
    _dmRd(`${C}/doom_tier_cache.json${authQ}`), _dmTable(env, cid), _dmRd(`${C}/nickname_current.json${authQ}`), _dmRd(`${C}/doom_tier_cache_dl.json${authQ}`),
    _dmRd(`${C}/doom_extra_members.json${authQ}`),
  ]);
  const key = (n, t) => (String(n || '').trim() + '#' + String(t || '').trim()).toLowerCase();
  // 닉네임#태그 → 딥롤 puuid (디스코드 프로필에 딥롤 puuid 가 없어도 같은 사람으로 묶으려고)
  const dlByName = {};
  Object.entries(nicks || {}).forEach(([dl, nt]) => { if (typeof nt === 'string' && nt.indexOf('#') > 0 && !dlByName[nt.toLowerCase()]) dlByName[nt.toLowerCase()] = dl; });
  // 티어: 임시 → 최고 → (딥롤에서 불러온 최고/현재) → 현재 솔랭
  const tierOf = (dl, rp, highTier) => {
    let ti = null;
    const tt = dl && temps ? temps[dl] : null;
    if (tt && (ti = _dmParseTier(tt))) return { ti, src: 'temp' };
    if (dl && peaks && peaks[dl] && (ti = _dmParseTier(peaks[dl]))) return { ti, src: 'peak' };
    if (highTier && (ti = _dmParseTier(highTier))) return { ti, src: 'peak' };
    const dc = dl && dlc ? dlc[dl] : null;
    if (dc && (ti = _dmParseTier(dc))) return { ti, src: dc.src === 'cur' ? 'cur' : 'peak' };
    const cc = rp && cur ? cur[rp.replace(/[.#$\[\]\/]/g, '_')] : null;
    if (cc && (ti = _dmParseTier(cc))) return { ti, src: 'cur' };
    return { ti: null, src: null };
  };
  const list = [], usedDl = {}, usedName = {}, usedRp = {};
  Object.entries(profiles || {}).forEach(([did, p]) => {
    if (!p || !p.riotName) return;
    const nk = key(p.riotName, p.riotTag), rp = p.riotPuuid || null;
    const dl = p.dlPuuid || dlByName[nk] || null;
    // 같은 롤 계정을 여러 디스코드 계정이 등록했으면 한 번만 보여요
    if ((dl && usedDl[dl]) || usedName[nk] || (rp && usedRp[rp])) return;
    if (dl) usedDl[dl] = 1; usedName[nk] = 1; if (rp) usedRp[rp] = 1;
    const { ti, src } = tierOf(dl, rp, p.highTier);
    const scores = {}; _DM_LANES.forEach(l => { scores[l] = _dmScore(tbl, ti, l); });
    list.push({ did: String(p.discordId || did), dc: true, name: p.riotName, tag: p.riotTag || '', dlPuuid: dl, riotPuuid: rp, mainLane: p.mainLane || '', subLanes: p.subLanes || [], icon: p.icon || null,
      discordName: p.discordName || '', tier: ti ? _dmTierLabel(ti) : '', src, scores, tried: !!(dl && dlc && dlc[dl]) });
  });
  // 디스코드 연동이 없는 커뮤니티 멤버 (nickname_current: 딥롤 puuid → 닉네임#태그)
  Object.entries(nicks || {}).forEach(([dl, nt]) => {
    if (!dl || typeof nt !== 'string') return;
    const ix = nt.lastIndexOf('#'); if (ix < 1) return;
    const nk = nt.toLowerCase();
    if (usedDl[dl] || usedName[nk]) return;   // 이미 디스코드 연동으로 나온 사람 · 같은 닉네임 중복은 빼요
    usedDl[dl] = 1; usedName[nk] = 1;
    const { ti, src } = tierOf(dl, null, null);
    const scores = {}; _DM_LANES.forEach(l => { scores[l] = _dmScore(tbl, ti, l); });
    list.push({ did: 'dl:' + dl, dc: false, name: nt.slice(0, ix), tag: nt.slice(ix + 1), dlPuuid: dl, riotPuuid: null, mainLane: '', subLanes: [], icon: null,
      discordName: '', tier: ti ? _dmTierLabel(ti) : '', src, scores, tried: !!(dlc && dlc[dl]) });
  });
  // 관리자가 멸망전에 직접 추가한 소환사 (디스코드 연동 · 전적 페이지 명단에 없는 사람) — doom_extra_members/{딥롤 puuid} = { name, tag, at }
  Object.entries(extra || {}).forEach(([dl, x]) => {
    if (!dl || !x || !x.name) return;
    const nk = key(x.name, x.tag);
    if (usedDl[dl] || usedName[nk]) return;
    usedDl[dl] = 1; usedName[nk] = 1;
    const { ti, src } = tierOf(dl, null, null);
    const scores = {}; _DM_LANES.forEach(l => { scores[l] = _dmScore(tbl, ti, l); });
    list.push({ did: 'dl:' + dl, dc: false, manual: true, name: String(x.name), tag: String(x.tag || ''), dlPuuid: dl, riotPuuid: null, mainLane: '', subLanes: [], icon: null,
      discordName: '', tier: ti ? _dmTierLabel(ti) : '', src, scores, tried: !!(dlc && dlc[dl]) });
  });
  return list;
}

// ── 멸망전 스크림 ──
//   communities/{cid}/doom_scrims/{doomId}/{scrimId} = { id, doomId, name, desc, note, recruitStart, recruitEnd, startAt, minScore, maxScore,
//     teamId, teamName, teamColor, captain{did,name}, roster{lane: 멤버(+sub, orig)}, base, bonus, total, status open|matched,
//     threadId, apps{ teams{teamId: 신청}, solo{lane}{did: 신청자} }, match{ type team|solo, name, roster, total, threadId } }
const _SC_KO = { top: '탑', jg: '정글', mid: '미드', bot: '원딜', sup: '서폿' };
const _SC_EN = { top: 'TOP', jg: 'JGL', mid: 'MID', bot: 'BOT', sup: 'SUP' };
function _scSite(env) { return String(env.SITE_URL || 'https://roonging.com').replace(/\/$/, ''); }
// ══════════════════════════════════════════════════════════════
// 내전 디스코드 음성방 자동 세팅 + 토너먼트 코드 돌려쓰기
//  · 내전 생성 → 지정 카테고리에 "구분선(잠금 음성 채널)" + "전체 대기실" + 대기실 채팅에 "🧹 내전 정리" 버튼
//  · 4단계 "대진 확정(디스코드 세팅)" → 팀 음성방 생성 + 대진마다 코드 3개를 두 팀 방 채팅에 올림 (다시 누르면 지우고 다시 세팅 · 30초 쿨타임)
//  · 내전 정리 버튼 / 내전 종료 · 쫑 · 삭제 → 만든 방 전부 삭제 + 코드 "사용 가능"으로 반납
//  · 코드 목록: tcodes/{cid}/{키} = { code, status: 'free'|'used', matchId, matchName, label, since, addedAt }
//    6시간 넘게 "사용 중"인 코드는 정리를 깜빡한 걸로 보고 자동으로 다시 씀
// 저장: communities/{cid}/matches/{id}/discordRooms = { sep, lobby, lobbyMsg, teams: [{ id, teamId, name }], setupAt, short }
// ══════════════════════════════════════════════════════════════
const _MD_STALE = 6 * 3600 * 1000, _MD_COOL = 30 * 1000;
function _mdArr(v) { return Array.isArray(v) ? v.filter(Boolean) : (v && typeof v === 'object' ? Object.values(v).filter(Boolean) : []); }
function _mdEnv(env, cid) {
  const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const db = env.FB_DATABASE_URL;
  return { authQ, db, ci: `${db}/communities_info/${cid}`, mt: (id) => `${db}/communities/${cid}/matches/${id}`, tc: `${db}/tcodes/${cid}` };
}
async function _mdJ(url) { try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch (e) { return null; } }
async function _dcApi(env, method, path, body) {
  try {
    const r = await fetch('https://discord.com/api/v10' + path, { method, headers: Object.assign({ Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await r.json(); } catch (e) {}
    return { ok: r.ok, status: r.status, j };
  } catch (e) { return { ok: false, status: 0, j: null }; }
}
async function _mdSaveRooms(env, cid, matchId, rooms) {
  const E = _mdEnv(env, cid);
  await fetch(`${E.mt(matchId)}/discordRooms.json${E.authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rooms || null) }).catch(() => {});
}
// ── 토너먼트 코드 (ETag로 동시에 두 내전이 같은 코드를 가져가지 않게) ──
function _tcKey(code) { return String(code).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120); }
async function _tcMutate(env, cid, fn) {
  const E = _mdEnv(env, cid);
  for (let i = 0; i < 5; i++) {
    const g = await fetch(`${E.tc}.json${E.authQ}`, { headers: { 'X-Firebase-ETag': 'true' } });
    const etag = g.headers.get('ETag'); const cur = (g.ok ? await g.json() : null) || {};
    const res = fn(cur);
    if (res === false) return { ok: true, data: cur };
    const p = await fetch(`${E.tc}.json${E.authQ}`, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, etag ? { 'if-match': etag } : {}), body: JSON.stringify(cur) });
    if (p.ok) return { ok: true, data: cur, res };
    if (p.status !== 412) return { ok: false, error: '코드 목록 저장 실패 (' + p.status + ')' };
  }
  return { ok: false, error: '코드 목록이 동시에 바뀌고 있어요. 잠시 후 다시 시도해 주세요' };
}
const _tcFree = (c, now) => c && typeof c === 'object' && c.code && (c.status !== 'used' || !c.since || now - c.since > _MD_STALE);
// 코드 순서: 등록한 순서 고정 (커서는 tcodes/{cid}/_cursor 에 마지막으로 내준 코드 키)
const _tcOrdered = (cur) => Object.entries(cur).filter(([k, c]) => k !== '_cursor' && c && typeof c === 'object' && c.code).sort((a, b) => ((a[1].addedAt || 0) - (b[1].addedAt || 0)) || (a[0] < b[0] ? -1 : 1));
async function _tcRelease(env, cid, matchId) {
  return _tcMutate(env, cid, (cur) => {
    let n = 0;
    _tcOrdered(cur).forEach(([, c]) => { if (c.status === 'used' && c.matchId === matchId) { c.status = 'free'; c.matchId = null; c.matchName = null; c.label = null; c.since = null; n++; } });
    return n ? n : false;
  });
}
async function _tcAlloc(env, cid, matchId, matchName, labels) {
  const now = Date.now();
  return _tcMutate(env, cid, (cur) => {
    // 이 내전이 쓰던 코드는 먼저 반납
    const all = _tcOrdered(cur);
    all.forEach(([, c]) => { if (c.status === 'used' && c.matchId === matchId) { c.status = 'free'; c.matchId = null; c.matchName = null; c.label = null; c.since = null; } });
    // 돌려쓰기: 마지막으로 내준 코드 다음부터 순서대로 (중간에 반납된 앞쪽 코드는 한 바퀴 돌고 나서 다시 써요)
    //   예) 1·2·3 사용 → 다른 내전 4·5·6 → 첫 내전 정리로 1·2·3 반납 → 다음 내전은 7·8·9
    const n = all.length, ci = all.findIndex(([k]) => k === cur._cursor);
    const out = []; let taken = 0, last = cur._cursor || null;
    for (let i = 0; i < n && taken < labels.length; i++) {
      const [k, c] = all[(ci + 1 + i) % n];
      if (!_tcFree(c, now)) continue;
      c.status = 'used'; c.matchId = matchId; c.matchName = matchName; c.label = labels[taken]; c.since = now; c.lastUsed = now;
      out.push(c.code); taken++; last = k;
    }
    while (out.length < labels.length) out.push(null);
    if (last) cur._cursor = last;
    return out;
  });
}
// ── 채널 ──
async function _mdGuild(env, cid) {
  const E = _mdEnv(env, cid); const ci = await _mdJ(`${E.ci}.json${E.authQ}`) || {};
  return { ci, gid: ci.discordGuildId || ci.discordServerId || null, cat: ci.discordMatchVoiceCategoryId || null, cname: ci.name || '커뮤니티' };
}
// 잠긴 구분선(음성 채널 · @everyone 연결 금지): 봇도 연결 권한이 없으면 디스코드가 그 채널을 못 지우게 해요(Missing Access)
//   → 만들 때 봇에게 보기 · 연결 · 채널 관리를 따로 열어 두고, 지울 때 403 이면 봇 권한을 열고 다시 지워요
const _DC_BOT_CH_ALLOW = String((1 << 10) | (1 << 20) | (1 << 4));
function _dcBotId(env) { return String(env.DISCORD_APP_ID || '1500717088984010883'); }
function _dcLockOw(env, gid) { return [{ id: gid, type: 0, deny: String(1 << 20), allow: '0' }, { id: _dcBotId(env), type: 1, allow: _DC_BOT_CH_ALLOW, deny: '0' }]; }
async function _dcDelChan(env, id) {
  let r = await _dcApi(env, 'DELETE', `/channels/${id}`);
  if (r.ok || r.status === 404) return r;
  if (r.status === 403) {
    await _dcApi(env, 'PUT', `/channels/${id}/permissions/${_dcBotId(env)}`, { type: 1, allow: _DC_BOT_CH_ALLOW, deny: '0' });
    r = await _dcApi(env, 'DELETE', `/channels/${id}`);
    if (!r.ok && r.status !== 404) console.error('[channel delete]', id, r.status, JSON.stringify(r.j || {}).slice(0, 200));
  }
  return r;
}
async function _mdDel(env, ids) { await Promise.all(ids.filter(Boolean).map(id => _dcDelChan(env, id))); }
async function _mdVoice(env, gid, cat, name, overwrites) {
  const r = await _dcApi(env, 'POST', `/guilds/${gid}/channels`, Object.assign({ name: String(name).slice(0, 100), type: 2, parent_id: cat }, overwrites ? { permission_overwrites: overwrites } : {}));
  return r.ok && r.j ? r.j.id : null;
}
// 구분선 → 대기실 → 팀방 순서로 붙여 놓기 (같은 카테고리의 다른 내전 방들과 섞이지 않게)
async function _mdReorder(env, gid, cat, rooms) {
  const all = await _dcApi(env, 'GET', `/guilds/${gid}/channels`);
  if (!all.ok || !Array.isArray(all.j)) return;
  const mine = [rooms.sep, rooms.lobby].concat(_mdArr(rooms.teams).map(t => t.id)).filter(Boolean);
  const inCat = all.j.filter(c => c.parent_id === cat && c.type === 2).sort((a, b) => a.position - b.position || (a.id < b.id ? -1 : 1));
  const ids = inCat.map(c => c.id), at = ids.indexOf(rooms.sep);
  const others = ids.filter(id => mine.indexOf(id) < 0);
  const head = at >= 0 ? others.filter(id => ids.indexOf(id) < at) : others;
  const tail = at >= 0 ? others.filter(id => ids.indexOf(id) > at) : [];
  const order = head.concat(mine.filter(id => ids.indexOf(id) >= 0)).concat(tail);
  const base = inCat.length ? Math.min.apply(null, inCat.map(c => c.position)) : 0;
  await _dcApi(env, 'PATCH', `/guilds/${gid}/channels`, order.map((id, i) => ({ id, position: base + i })));
}
async function _mdEnsureBase(env, cid, matchId, G, m, rooms) {
  rooms = rooms || {};
  const name = m && m.name || '내전';
  const alive = async (id) => id && (await _dcApi(env, 'GET', `/channels/${id}`)).ok;
  if (!(await alive(rooms.sep))) rooms.sep = await _mdVoice(env, G.gid, G.cat, `══════ ${name} ══════`, _dcLockOw(env, G.gid));
  if (!(await alive(rooms.lobby))) {
    rooms.lobby = await _mdVoice(env, G.gid, G.cat, `🔊 ${name} 대기실`);
    if (rooms.lobby) {
      const msg = await _dcApi(env, 'POST', `/channels/${rooms.lobby}/messages`, {
        content: `🎙️ **${name}** 내전 대기실이에요.\n내전 시작 전에 여기로 모여 주세요. 대진이 확정되면 팀별 음성방이 생기고, 각 팀 음성방 채팅에 토너먼트 코드가 올라와요.\n\n🧹 내전이 끝나면 관리자가 아래 버튼으로 이 내전의 음성방을 정리해요.`,
        components: [{ type: 1, components: [{ type: 2, style: 4, label: '🧹 내전 정리', custom_id: `mdclean__${cid}__${matchId}` }] }],
      });
      rooms.lobbyMsg = msg.ok && msg.j ? msg.j.id : null;
    }
  }
  return rooms;
}
// 내전 생성 시: 구분선 + 대기실
async function mdLobby(env, cid, matchId) {
  if (!env.DISCORD_BOT_TOKEN) return { ok: false, error: '봇 없음' };
  const G = await _mdGuild(env, cid); if (!G.gid || !G.cat) return { ok: false, skip: true };
  const E = _mdEnv(env, cid); const m = await _mdJ(`${E.mt(matchId)}.json${E.authQ}`);
  if (!m) return { ok: false, error: '없는 내전' };
  if (m.discordRooms && m.discordRooms.cleaned) return { ok: true, skip: 'cleaned' };
  const rooms = await _mdEnsureBase(env, cid, matchId, G, m, m.discordRooms || {});
  await _mdSaveRooms(env, cid, matchId, rooms);
  await _mdReorder(env, G.gid, G.cat, rooms);
  return { ok: !!(rooms.sep && rooms.lobby), rooms };
}
// 4단계 대진 확정: 팀방 + 코드
async function mdSetup(env, cid, matchId) {
  if (!env.DISCORD_BOT_TOKEN) return { ok: false, error: '디스코드 봇이 설정돼 있지 않아요' };
  const G = await _mdGuild(env, cid);
  if (!G.gid) return { ok: false, error: '커뮤니티 설정에 디스코드 서버 ID가 없어요' };
  if (!G.cat) return { ok: false, error: '커뮤니티 설정 → 디스코드 봇 · 포럼에서 "내전 음성방 카테고리 ID"를 먼저 넣어 주세요' };
  const E = _mdEnv(env, cid); const m = await _mdJ(`${E.mt(matchId)}.json${E.authQ}`);
  if (!m) return { ok: false, error: '없는 내전이에요' };
  let rooms = Object.assign({}, m.discordRooms || {});
  if (rooms.setupAt && Date.now() - rooms.setupAt < _MD_COOL) return { ok: false, error: `방금 세팅했어요. ${Math.ceil((_MD_COOL - (Date.now() - rooms.setupAt)) / 1000)}초 뒤에 다시 눌러 주세요`, cool: true };
  // 대진: 양쪽 팀이 다 정해졌고 아직 승자가 없는 경기
  const teams = _mdArr(m._teams).filter(t => _mdArr(t.members).length);
  if (teams.length < 2) return { ok: false, error: '팀이 2팀 이상 있어야 해요' };
  const tname = (t) => (t && (t.name || ('팀 ' + t.id))) || '';
  const tidOf = (t) => t && (t.id != null ? String(t.id) : tname(t));
  const games = [];
  _mdArr(m._bracketRounds).forEach((r, ri) => _mdArr(r).forEach((g) => { if (g && g.a && g.b && !g.winner) games.push({ a: g.a, b: g.b, ri }); }));
  if (!games.length) return { ok: false, error: '지금 진행할 대진이 없어요 (양쪽 팀이 정해지고 승자가 없는 대진)' };
  // 기존 팀방 지우기 → 이 내전 코드 반납은 배정 때 같이 처리
  await _mdDel(env, _mdArr(rooms.teams).map(t => t.id));
  rooms.teams = [];
  rooms = await _mdEnsureBase(env, cid, matchId, G, m, rooms);
  // 코드 배정 (대진 수 × 3)
  const labels = []; games.forEach((g, gi) => [1, 2, 3].forEach(n => labels.push(`${tname(g.a)} vs ${tname(g.b)} · ${n}세트`)));
  const al = await _tcAlloc(env, cid, matchId, m.name || '내전', labels);
  if (!al.ok) return { ok: false, error: al.error };
  const codes = al.res || [];
  const short = codes.filter(c => !c).length;
  // 팀방 만들기 (대진표 순서)
  const order = []; games.forEach(g => [g.a, g.b].forEach(t => { if (order.indexOf(tidOf(t)) < 0) order.push(tidOf(t)); }));
  teams.forEach(t => { if (order.indexOf(tidOf(t)) < 0) order.push(tidOf(t)); });
  const byId = {}; teams.forEach(t => { byId[tidOf(t)] = t; });
  games.forEach(g => { if (!byId[tidOf(g.a)]) byId[tidOf(g.a)] = g.a; if (!byId[tidOf(g.b)]) byId[tidOf(g.b)] = g.b; });
  for (const tid of order) {
    const t = byId[tid]; const id = await _mdVoice(env, G.gid, G.cat, `🎮 ${tname(t)}`);
    if (id) rooms.teams.push({ id, teamId: tid, name: tname(t) });
  }
  // 코드 메시지
  const head = `⚔️ **[${G.cname}] 내전** · ${m.name || ''}`;
  for (const r of rooms.teams) {
    const mine = games.map((g, gi) => ({ g, gi })).filter(x => tidOf(x.g.a) === r.teamId || tidOf(x.g.b) === r.teamId);
    let content;
    if (!mine.length) content = `${head}\n**${r.name}** — 이번 라운드는 대기(부전승)예요. 다음 대진이 정해지면 관리자가 "대진 확정"을 다시 눌러 코드를 보내 줘요.`;
    else content = head + '\n' + mine.map(({ g, gi }) => {
      const cs = [0, 1, 2].map(k => codes[gi * 3 + k]);
      return `**${tname(g.a)} vs ${tname(g.b)}**\n` + cs.map((c, k) => `${k + 1}세트  ` + (c ? '`' + c + '`' : '⚠️ 코드 부족 — 관리자에게 알려 주세요')).join('\n');
    }).join('\n\n') + '\n\n롤 클라이언트 → 플레이 → 🏆 아이콘(토너먼트 코드 입력)에 위 코드를 넣어 주세요.';
    await _dcApi(env, 'POST', `/channels/${r.id}/messages`, { content: content.slice(0, 1990) });
  }
  if (short && rooms.lobby) await _dcApi(env, 'POST', `/channels/${rooms.lobby}/messages`, { content: `⚠️ 토너먼트 코드가 **${short}개** 부족해요. 룽잉닷컴 커뮤니티 설정 → 토너먼트 코드에서 코드를 추가한 뒤 "대진 확정"을 다시 눌러 주세요.` });
  rooms.setupAt = Date.now(); rooms.short = short; rooms.cleaned = null;
  await _mdSaveRooms(env, cid, matchId, rooms);
  await _mdReorder(env, G.gid, G.cat, rooms);
  return { ok: true, rooms: rooms.teams.length, games: games.length, codes: codes.filter(Boolean).length, short };
}
// 정리: 방 전부 삭제 + 코드 반납 (rooms 를 넘기면 그걸로 — 내전 삭제 때)
async function mdClean(env, cid, matchId, reason, roomsGiven) {
  const E = _mdEnv(env, cid);
  const rooms = roomsGiven || (await _mdJ(`${E.mt(matchId)}/discordRooms.json${E.authQ}`));
  const ids = rooms ? [rooms.sep, rooms.lobby].concat(_mdArr(rooms.teams).map(t => t.id)).filter(Boolean) : [];
  if (ids.length && env.DISCORD_BOT_TOKEN) await _mdDel(env, ids);
  const rel = await _tcRelease(env, cid, matchId).catch(() => null);
  if (!roomsGiven && rooms && ids.length) await _mdSaveRooms(env, cid, matchId, { cleaned: Date.now(), reason: reason || '' });
  return { ok: true, deleted: ids.length, released: rel && typeof rel.res === 'number' ? rel.res : 0 };
}
function _mdAdminOk(session, cid) { return !!session && (session.role === 'master' || (session.role === 'admin' && (!session.communityId || session.communityId === cid))); }
// 웹: POST /match-discord  { cid, matchId, op: 'lobby' | 'setup' | 'clean' }
async function handleMatchDiscord(request, env) {
  let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(b.cid || ''), matchId = String(b.matchId || '');
  if (!/^[A-Za-z0-9_-]+$/.test(cid) || !/^[A-Za-z0-9_-]+$/.test(matchId)) return json({ ok: false, error: 'cid · matchId 필요' }, 400);
  if (b.op === 'lobby') return json(await mdLobby(env, cid, matchId));   // 내전 생성 직후 (있으면 그대로)
  const session = getSession(request.headers.get('X-Session-Token') || '');
  if (!_mdAdminOk(session, cid) && !_amHostSession(session, cid, matchId)) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
  if (b.op === 'setup') { const r = await mdSetup(env, cid, matchId); return json(r, r.ok ? 200 : (r.cool ? 429 : 400)); }
  if (b.op === 'clean') return json(await mdClean(env, cid, matchId, 'web'));
  return json({ ok: false, error: 'op 없음' }, 400);
}
// 웹(커뮤니티 설정): POST /tcodes { cid, op: 'list' | 'add' | 'remove' | 'release', codes: [...] }
async function handleTcodes(request, env) {
  let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(b.cid || '');
  if (!/^[A-Za-z0-9_-]+$/.test(cid)) return json({ ok: false, error: 'cid 필요' }, 400);
  const session = getSession(request.headers.get('X-Session-Token') || '');
  if (!_mdAdminOk(session, cid)) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
  const E = _mdEnv(env, cid), now = Date.now();
  const view = (cur) => Object.entries(cur || {}).filter(([, c]) => c && c.code).map(([k, c]) => ({ key: k, code: c.code, status: c.status === 'used' ? (now - (c.since || 0) > _MD_STALE ? 'stale' : 'used') : 'free', matchId: c.matchId || null, matchName: c.matchName || '', label: c.label || '', since: c.since || null, addedAt: c.addedAt || 0 }))
    .sort((a, b) => (a.addedAt - b.addedAt) || (a.key < b.key ? -1 : 1));
  if (b.op === 'list') return json({ ok: true, codes: view(await _mdJ(`${E.tc}.json${E.authQ}`)) });
  const list = (Array.isArray(b.codes) ? b.codes : []).map(x => String(x || '').trim()).filter(Boolean).slice(0, 500);
  let info = {};
  const r = await _tcMutate(env, cid, (cur) => {
    if (b.op === 'add') {
      let add = 0, dup = 0, bad = 0;
      list.forEach(code => {
        if (!/^[A-Za-z0-9][A-Za-z0-9_-]{5,119}$/.test(code)) { bad++; return; }
        const k = _tcKey(code); if (cur[k]) { dup++; return; }
        cur[k] = { code, status: 'free', addedAt: now + add }; add++;
      });
      info = { add, dup, bad }; return add ? add : false;
    }
    if (b.op === 'remove') { let n = 0; list.forEach(k => { if (cur[k]) { delete cur[k]; n++; } }); info = { removed: n }; return n ? n : false; }
    if (b.op === 'release') { let n = 0; list.forEach(k => { const c = cur[k]; if (c && c.status === 'used') { c.status = 'free'; c.matchId = null; c.matchName = null; c.label = null; c.since = null; n++; } }); info = { released: n }; return n ? n : false; }
    return false;
  });
  if (!r.ok) return json({ ok: false, error: r.error }, 500);
  return json(Object.assign({ ok: true, codes: view(r.data) }, info));
}

// ── 부계정 수동 연동 · 해제 (관리자) ──
// body: { cid, op: 'link' | 'unlink', main: { name, tag }, sub: { name, tag } }
//   link  : 본계정(디스코드 소환사 계정 등록한 사람)의 부계정 목록에 추가. 다른 본계정에 연결돼 있었으면 옮겨요
//   unlink: 부계정 목록에서 빼고, 5단계 자동 기록이 다시 붙이지 않게 막아 둬요(subBlock)
function _subKey(puu) { return encodeURIComponent(String(puu || '')).replace(/[.#$\[\]]/g, '_'); }
async function handleSubAccountsEdit(request, env) {
  let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(b.cid || '');
  if (!/^[A-Za-z0-9_-]+$/.test(cid)) return json({ ok: false, error: 'cid 없음' }, 400);
  const session = getSession(request.headers.get('X-Session-Token') || '');
  if (!session || !(session.role === 'master' || (session.role === 'admin' && (!session.communityId || session.communityId === cid)))) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
  const op = b.op === 'unlink' ? 'unlink' : b.op === 'link' ? 'link' : '';
  if (!op) return json({ ok: false, error: 'op 없음' }, 400);
  const K = (n, t) => (String(n || '').trim() + '#' + String(t || '').trim()).toLowerCase();
  const main = b.main || {}, sub = b.sub || {};
  const mk = K(main.name, main.tag), sk = K(sub.name, sub.tag);
  if (!main.name || !sub.name) return json({ ok: false, error: '본계정과 부계정을 모두 골라 주세요' }, 400);
  if (mk === sk) return json({ ok: false, error: '같은 계정은 연동할 수 없어요' }, 400);
  const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const base = `${env.FB_DATABASE_URL}/communities/${cid}/discord_profiles`;
  const all = await fetch(`${base}.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null) || {};
  const ents = Object.entries(all).filter(([, p]) => p && p.riotName);
  const mainEnt = ents.find(([, p]) => K(p.riotName, p.riotTag) === mk);
  if (!mainEnt) return json({ ok: false, error: `"${main.name}#${main.tag || ''}"은(는) 디스코드 소환사 계정 등록이 안 된 계정이라 본계정으로 쓸 수 없어요` }, 400);
  const [mainDid, mainP] = mainEnt;
  const subsOf = (p) => Object.entries((p && p.subAccounts) || {}).filter(([, a]) => a && a.riotName);
  const who = (session.id || '') + '(' + (session.role || '') + ')';
  if (op === 'unlink') {
    const hit = subsOf(mainP).filter(([, a]) => K(a.riotName, a.riotTag) === sk);
    if (!hit.length) return json({ ok: false, error: '이 본계정에 연동된 부계정이 아니에요' }, 400);
    for (const [k, a] of hit) {
      await fetch(`${base}/${mainDid}/subAccounts/${k}.json${authQ}`, { method: 'DELETE' }).catch(() => {});
      const bk = a.riotPuuid ? _subKey(a.riotPuuid) : k;
      await fetch(`${base}/${mainDid}/subBlock/${bk}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: a.riotName, tag: a.riotTag || '', at: Date.now(), by: who }) }).catch(() => {});
    }
    return json({ ok: true });
  }
  // link
  if (ents.some(([, p]) => K(p.riotName, p.riotTag) === sk)) return json({ ok: false, error: `"${sub.name}#${sub.tag || ''}"은(는) 다른 사람이 디스코드 본계정으로 등록한 계정이라 부계정으로 연동할 수 없어요` }, 400);
  let puu = '';
  try {
    const r = await fetch(`https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(String(sub.name).trim())}/${encodeURIComponent(String(sub.tag || 'KR1').trim())}`, { headers: { 'X-Riot-Token': env.RIOT_API_KEY || '' } });
    if (r.status === 404) return json({ ok: false, error: `"${sub.name}#${sub.tag || ''}" 라이엇 계정을 찾지 못했어요. 소환사명 · 태그를 확인해 주세요` }, 400);
    if (r.ok) { const j = await r.json(); puu = j && j.puuid || ''; }
  } catch (e) {}
  if (!puu) return json({ ok: false, error: '라이엇 계정 확인에 실패했어요. 잠시 후 다시 시도해 주세요' }, 502);
  if (mainP.riotPuuid && mainP.riotPuuid === puu) return json({ ok: false, error: '본계정과 같은 계정이에요' }, 400);
  // 다른 본계정에 연결돼 있으면 거기서 빼요
  let moved = '';
  for (const [did, p] of ents) {
    if (did === mainDid) continue;
    for (const [k, a] of subsOf(p)) if (a.riotPuuid === puu || K(a.riotName, a.riotTag) === sk) {
      await fetch(`${base}/${did}/subAccounts/${k}.json${authQ}`, { method: 'DELETE' }).catch(() => {}); moved = p.riotName + '#' + (p.riotTag || '');
    }
  }
  const key = _subKey(puu);
  await fetch(`${base}/${mainDid}/subAccounts/${key}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ riotName: String(sub.name).trim(), riotTag: String(sub.tag || '').trim(), riotPuuid: puu, addedAt: Date.now(), manual: true, by: who }) });
  await fetch(`${base}/${mainDid}/subBlock/${key}.json${authQ}`, { method: 'DELETE' }).catch(() => {});
  return json({ ok: true, moved });
}
// ── 내전 이상 상황 자동 기록 ──
// 진행자 화면에서 팀이 비거나 대진표가 비는 등 이상한 상황이 생기면 그 순간의 상태와 최근 동기화 기록을 남겨요.
// 저장: diag_logs/{커뮤니티}/{내전ID}/{시각_랜덤} (기록 하나 최대 30KB, 내전 하나에 최근 기록 위주로 보면 돼요)
async function handleDiagLog(request, env) {
  let body = {}; try { body = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  const cid = String(body.cid || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const mid = String(body.matchId || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const kind = String(body.kind || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
  if (!cid || !mid || !kind) return json({ ok: false, error: 'cid · matchId · kind 필요' }, 400);
  const session = getSession(request.headers.get('X-Session-Token') || '');
  const rec = {
    at: Date.now(), kind,
    msg: String(body.msg || '').slice(0, 300),
    who: session ? (session.id || '') + '(' + (session.role || '') + ')' : '',
    ua: String(request.headers.get('User-Agent') || '').slice(0, 200),
    ver: String(body.ver || '').slice(0, 40),
    state: body.state && typeof body.state === 'object' ? body.state : null,
    events: Array.isArray(body.events) ? body.events.slice(-40) : null,
  };
  let txt = JSON.stringify(rec);
  if (txt.length > 30000) { rec.events = rec.events ? rec.events.slice(-10) : null; txt = JSON.stringify(rec); }
  if (txt.length > 30000) { rec.state = { cut: true }; txt = JSON.stringify(rec); }
  const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const key = rec.at + '_' + Math.random().toString(36).slice(2, 6);
  try { await fetch(`${env.FB_DATABASE_URL}/diag_logs/${cid}/${mid}/${key}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: txt }); } catch (e) {}
  console.warn('[diag]', cid, mid, kind, rec.msg);
  return json({ ok: true });
}
// ── 멸망전 링크 미리보기 ── https://api.roonging.com/doom-og?cid=커뮤니티&d=멸망전ID
// 디스코드 · 카톡 미리보기 봇은 이 주소의 OG(멸망전 이름 · 설명 · 설정한 이미지)를 읽고, 사람은 바로 멸망전 페이지로 넘어가요
async function handleDoomOg(request, env) {
  const url = new URL(request.url);
  const cid = (url.searchParams.get('cid') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const did = (url.searchParams.get('d') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let d = null;
  if (cid && did) {
    try {
      const authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
      const r = await fetch(`${env.FB_DATABASE_URL}/communities/${cid}/dooms/${did}.json${authQ}`);
      d = r.ok ? await r.json() : null;
    } catch (e) {}
  }
  const ST = { ready: '준비 중', open: '팀 모집 중', running: '진행 중', ended: '종료' };
  const ogImage = (d && d.ogImage) || 'https://roonging.com/og-image-v2.png';
  const ogTitle = d && d.name ? d.name + ' · 멸망전' : '멸망전 · 룽잉닷컴';
  const line = d && d.desc ? String(d.desc).split('\n').map(s => s.trim()).filter(Boolean).slice(0, 2).join(' · ') : '';
  const ogDesc = d ? ((ST[d.status] ? '[' + ST[d.status] + '] ' : '') + (line || '팀 신청 · 스크림 · 대회 안내')).slice(0, 200) : '룽잉닷컴 멸망전 — 팀 신청 · 스크림 · 대회 안내';
  const target = _scSite(env) + '/doom' + (cid ? '?cid=' + encodeURIComponent(cid) + (did ? '&d=' + encodeURIComponent(did) : '') : '') + (did ? '#/d/' + did : '');
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta property="og:type" content="website">
<meta property="og:site_name" content="룽잉닷컴">
<meta property="og:url" content="${esc(url.toString())}">
<meta property="og:title" content="${esc(ogTitle)}">
<meta property="og:description" content="${esc(ogDesc)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="theme-color" content="#F0C661">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ogTitle)}">
<meta name="twitter:description" content="${esc(ogDesc)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<title>${esc(ogTitle)}</title>
</head>
<body style="background:#06080C;color:#9AA3B2;font-family:sans-serif;text-align:center;padding-top:20vh">
<p>멸망전 페이지로 이동하고 있어요… <a href="${esc(target)}" style="color:#F0C661">바로 가기</a></p>
<script>location.replace(${JSON.stringify(target)});</script>
</body>
</html>`;
  return new Response(request.method === 'HEAD' ? null : html, { headers: { 'Content-Type': 'text/html;charset=UTF-8', 'Cache-Control': 'public,max-age=300' } });
}
function _scUrl(env, cid, doomId, scrimId, sub) { return _scSite(env) + '/doom?cid=' + encodeURIComponent(cid) + '&d=' + encodeURIComponent(doomId) + '#/d/' + doomId + '/scrims/' + scrimId + (sub ? '/' + sub : ''); }
function _scFmt(ms) {
  if (!ms) return '미정';
  try { return new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) { return '미정'; }
}
// 같은 사람인지: 디스코드 ID(또는 dl: ID)가 같거나, 소환사 이름#태그가 같으면 같은 사람
function _scSame(a, b) {
  if (!a || !b) return false;
  if (a.did && b.did && String(a.did) === String(b.did)) return true;
  const k = m => m.name ? (String(m.name).trim() + '#' + String(m.tag || '').trim()).toLowerCase() : '';
  return !!k(a) && k(a) === k(b);
}
// 두 스크림 로스터에 같이 들어가 있는 사람 (없으면 null)
function _scOverlap(ra, rb) {
  const B = Object.values(rb || {}).filter(Boolean);
  return Object.values(ra || {}).filter(Boolean).find(m => B.some(x => _scSame(m, x))) || null;
}
function _scMem(p, l) { return { did: String(p.did), dc: p.dc !== false, name: p.name, tag: p.tag || '', tier: p.tier || '', src: p.src || null, score: p.scores ? (p.scores[l] != null ? p.scores[l] : null) : (p.score != null ? p.score : null) }; }
// 팀 로스터 + 교체 인원 → 스크림 로스터 (교체된 자리는 sub:true + 원래 멤버 orig)
function _scBuildRoster(team, subs, byDid) {
  const roster = {}, seen = {}; subs = subs || {};
  for (const l of _DM_LANES) {
    const o = (team.members || {})[l];
    if (!o) return { error: '팀 로스터가 비어 있어요' };
    const om = { did: String(o.did), dc: o.dc != null ? !!o.dc : /^\d+$/.test(String(o.did)), name: o.name, tag: o.tag || '', tier: o.tier || '', src: o.src || null, score: o.score != null ? o.score : null };
    const sd = subs[l] ? String(subs[l]) : '';
    let m = om;
    if (sd && sd !== om.did) {
      const p = byDid[sd];
      if (!p) return { error: '교체 인원은 커뮤니티 멤버 중에서 골라 주세요' };
      m = Object.assign(_scMem(p, l), { sub: true, orig: om });
    }
    if (seen[m.did]) return { error: m.name + ' 님이 두 라인에 들어가 있어요' };
    seen[m.did] = 1; roster[l] = m;
  }
  const bonus = Number(team.bonus) || 0;
  const base = Math.round(_DM_LANES.reduce((s, l) => s + (roster[l].score || 0), 0) * 100) / 100;
  return { roster, base, bonus, total: Math.round((base + bonus) * 100) / 100 };
}
function _scHasRange(s) { return (s.minScore != null && s.minScore !== '') || (s.maxScore != null && s.maxScore !== ''); }
function _scRangeErr(s, total) {
  if (s.minScore != null && s.minScore !== '' && total < Number(s.minScore)) return `합계 ${total}점이 최소 ${s.minScore}점보다 낮아요`;
  if (s.maxScore != null && s.maxScore !== '' && total > Number(s.maxScore)) return `합계 ${total}점이 최대 ${s.maxScore}점을 넘어요`;
  return '';
}
function _scClosedWhy(s) {
  const now = Date.now();
  if (s.status === 'matched') return '이미 성사된 스크림이에요';
  if (s.status === 'ended') return '끝난 스크림이에요';
  if (s.status === 'canceled') return '모집이 취소된 스크림이에요';
  if (s.status !== 'open') return '모집이 끝난 스크림이에요';
  if (s.recruitStart && now < s.recruitStart) return '아직 모집 기간이 아니에요';
  if (s.recruitEnd && now > s.recruitEnd) return '모집 기간이 끝났어요';
  return '';
}
function _scLine(l, m) {
  if (!m) return `\`${_SC_EN[l]}\` —`;
  return `\`${_SC_EN[l]}\` **${m.name}**#${m.tag || ''} · ${m.tier || '티어 없음'} · ${m.score != null ? m.score : '—'}점` + (m.sub && m.orig ? ` 🔁 교체 (원래 ${m.orig.name})` : '');
}
function _scPostContent(doom, s) {
  const L = [];
  const st = s.status === 'ended' ? '🏁 종료' : s.status === 'matched' ? '✅ 성사' : s.status === 'canceled' ? '🚫 모집 취소' : (_scClosedWhy(s) ? '⏸ 모집 마감' : '🟢 모집 중');
  L.push(`⚔️ **${s.name}**  ·  ${doom.name || '멸망전'}  ·  **${st}**`);
  L.push(`🛡️ **${s.teamName}** (${s.total}점) · 팀장 ${s.captain && s.captain.name || '-'}`);
  L.push(`⏰ 시작: **${_scFmt(s.startAt)}**`);
  L.push(`📅 모집: ${_scFmt(s.recruitStart)} ~ ${_scFmt(s.recruitEnd)}`);
  if (_scHasRange(s)) L.push(`🎯 상대 합계 점수: ${s.minScore !== '' && s.minScore != null ? s.minScore : '제한 없음'} ~ ${s.maxScore !== '' && s.maxScore != null ? s.maxScore : '제한 없음'}`);
  if (s.desc) L.push(`📝 ${String(s.desc).slice(0, 300)}`);
  if (s.note) L.push(`⚠️ 특이사항 · 요구사항: ${String(s.note).slice(0, 300)}`);
  L.push('', `**${s.teamName}**`);
  _DM_LANES.forEach(l => L.push(_scLine(l, (s.roster || {})[l])));
  if ((s.status === 'matched' || s.status === 'ended') && s.match) {
    L.push('', `${s.status === 'ended' ? '🏁 **종료**' : '✅ **성사**'} — **${s.teamName} vs ${s.match.name}** (${s.match.total}점)`);
    _DM_LANES.forEach(l => L.push(_scLine(l, (s.match.roster || {})[l])));
  } else {
    const apps = s.apps || {}, ts = Object.values(apps.teams || {}).filter(Boolean), solo = apps.solo || {};
    L.push('', `👥 **팀 신청 ${ts.length}팀**` + (ts.length ? '' : ' — 아직 없어요'));
    ts.slice(0, 8).forEach(t => L.push(`• ${t.teamName} (${t.total}점)` + (Object.values(t.roster || {}).some(m => m && m.sub) ? ' · 교체 있음' : '')));
    const nSolo = _DM_LANES.reduce((a, l) => a + Object.keys(solo[l] || {}).length, 0);
    L.push(`🙋 **개인 신청 ${nSolo}명**`);
    _DM_LANES.forEach(l => {
      const xs = Object.values(solo[l] || {}).filter(Boolean).sort((a, b) => (a.at || 0) - (b.at || 0));
      L.push(`\`${_SC_EN[l]}\` ` + (xs.length ? xs.slice(0, 8).map(x => `${x.name}(${x.score != null ? x.score : '—'})`).join(', ') + (xs.length > 8 ? ` 외 ${xs.length - 8}명` : '') : '—'));
    });
    L.push('', '개인은 아래 **라인 버튼**으로, 팀장은 **👑 팀 스크림 신청**으로 신청해 주세요.');
  }
  let out = L.join('\n');
  if (out.length > 1990) out = out.slice(0, 1985) + '…';
  return out;
}
function _scComponents(env, cid, doomId, s) {
  const k = `${cid}__${doomId}__${s.id}`, closed = s.status !== 'open';
  return [
    { type: 1, components: [
      { type: 2, style: 2, label: '🎮 소환사 계정 등록', custom_id: `register_account__${cid}` },
      { type: 2, style: 1, label: '👑 팀 스크림 신청(팀장전용)', custom_id: `sc_team__${k}`, disabled: closed },
      { type: 2, style: 5, label: '🌐 웹에서 보기', url: _scUrl(env, cid, doomId, s.id) },
    ] },
    { type: 1, components: _DM_LANES.map(l => ({ type: 2, style: 3, label: `${_SC_KO[l]}(개인)`, custom_id: `sc_solo__${k}__${l}`, disabled: closed })) },
    { type: 1, components: [{ type: 2, style: 4, label: '❌ 개인 신청 취소', custom_id: `sc_leave__${k}`, disabled: closed }] },
  ];
}
// 스크림 포럼 포스트 만들기 / 고치기 (스레드 ID = 첫 메시지 ID)
async function _scPost(env, cid, doom, s) {
  const BOT = env.DISCORD_BOT_TOKEN; if (!BOT) return null;
  const H = { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' };
  const msg = { content: _scPostContent(doom, s), components: _scComponents(env, cid, doom.id, s), allowed_mentions: { parse: [] } };
  try {
    if (s.threadId) {
      const r = await fetch(`https://discord.com/api/v10/channels/${s.threadId}/messages/${s.threadId}`, { method: 'PATCH', headers: H, body: JSON.stringify(msg) });
      return r.ok ? s.threadId : null;
    }
    if (!doom.scrimChannelId) return null;
    const r = await fetch(`https://discord.com/api/v10/channels/${doom.scrimChannelId}/threads`, { method: 'POST', headers: H,
      body: JSON.stringify({ name: ('⚔️ ' + s.name + ' · ' + s.teamName).slice(0, 100), auto_archive_duration: 10080, message: msg }) });
    if (!r.ok) { console.error('[scrim post]', r.status, (await r.text()).slice(0, 200)); return null; }
    return (await r.json()).id || null;
  } catch (e) { return null; }
}
async function _scSync(env, cid, doomId, scrimId) {
  const { C, authQ } = _dmBase(env, cid);
  const [doom, s] = await Promise.all([_dmRd(`${C}/dooms/${doomId}.json${authQ}`), _dmRd(`${C}/doom_scrims/${doomId}/${scrimId}.json${authQ}`)]);
  if (doom && s && s.threadId) await _scPost(env, cid, doom, s);
}
async function _scDm(env, did, content, components) {
  const BOT = env.DISCORD_BOT_TOKEN; if (!BOT || !did || !/^\d+$/.test(String(did))) return false;
  const H = { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' };
  try {
    const ch = await fetch('https://discord.com/api/v10/users/@me/channels', { method: 'POST', headers: H, body: JSON.stringify({ recipient_id: String(did) }) });
    if (!ch.ok) return false;
    const c = await ch.json();
    const msg = { content, allowed_mentions: { parse: [] } }; if (components) msg.components = components;
    const r = await fetch(`https://discord.com/api/v10/channels/${c.id}/messages`, { method: 'POST', headers: H, body: JSON.stringify(msg) });
    return r.ok;
  } catch (e) { return false; }
}
// 개인 신청 (라인 하나만 · 다른 라인에 있으면 옮겨요)
async function _scSoloApply(env, cid, doomId, scrimId, did, lane) {
  if (_DM_LANES.indexOf(lane) < 0) return { error: '라인을 골라 주세요' };
  const { C, authQ } = _dmBase(env, cid);
  const P = `${C}/doom_scrims/${doomId}/${scrimId}`;
  const s = await _dmRd(`${P}.json${authQ}`);
  if (!s) return { error: '없는 스크림이에요' };
  const why = _scClosedWhy(s); if (why) return { error: why };
  const pool = await _dmLoadPool(env, cid);
  const p = pool.find(x => x.did === String(did));
  // 상대(스크림을 연) 팀 로스터에 있는 사람은 개인 신청 불가
  if (Object.values(s.roster || {}).some(m => _scSame(m, { did: String(did), name: p && p.name, tag: p && p.tag }))) return { error: '상대 팀(이 스크림을 연 팀) 로스터에 있어서 개인 신청은 할 수 없어요' };
  if (!p) return { error: '소환사 계정을 먼저 등록해 주세요. 포스트의 🎮 소환사 계정 등록 버튼으로 등록할 수 있어요' };
  // 티어 · 점수를 못 읽으면 신청을 받지 않고 이유를 알려줘요 (한 번 딥롤에서 직접 다시 읽어 봐요)
  const tr = await _scEnsureTier(env, cid, p, lane);
  if (tr.error) return { error: tr.error };
  const solo = (s.apps && s.apps.solo) || {};
  let moved = '';
  for (const l of _DM_LANES) if (l !== lane && solo[l] && solo[l][did]) { moved = l; await _dmPut(`${P}/apps/solo/${l}/${did}.json${authQ}`, null); }
  const prev = solo[lane] && solo[lane][did];
  const m = Object.assign(_scMem(p, lane), { at: prev && prev.at || Date.now() });
  await _dmPut(`${P}/apps/solo/${lane}/${did}.json${authQ}`, m);
  return { ok: true, scrim: s, member: m, moved, again: !!prev };
}
// 개인 신청자의 티어 · 점수 확인: 저장된 정보가 없으면 딥롤에서 다시 읽고, 그래도 없으면 원인을 담은 오류를 돌려줘요
async function _scEnsureTier(env, cid, p, lane) {
  if (p.tier && p.scores && p.scores[lane] != null) return { ok: true };
  const { C, authQ } = _dmBase(env, cid);
  const who = (p.name || '?') + (p.tag ? '#' + p.tag : '');
  const H = { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.deeplol.gg/', 'Accept': 'application/json' };
  const D = ['', 'I', 'II', 'III', 'IV'], NODIV = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];
  let dl = p.dlPuuid || null, v = null, apiFail = false;
  // ① 딥롤 계정 ID가 없으면 소환사 이름#태그로 찾기
  if (!dl) {
    try {
      const r = await fetch(`https://b2c-api-cdn.deeplol.gg/summoner/summoner?riot_id_name=${encodeURIComponent(p.name || '')}&riot_id_tag_line=${encodeURIComponent(p.tag || 'KR1')}&platform_id=KR`, { headers: H });
      if (r.ok) { const j = await r.json(); dl = j && j.summoner_basic_info_dict && j.summoner_basic_info_dict.puu_id || null; } else if (r.status >= 500 || r.status === 429) apiFail = true;
    } catch (e) { apiFail = true; }
    if (!dl) return { error: apiFail
      ? '딥롤에서 소환사 정보를 불러오지 못해 티어를 확인할 수 없어요 (딥롤 일시 오류). 잠시 후 다시 신청해 주세요'
      : `등록된 소환사 "${who}"를 딥롤에서 찾지 못해 티어를 확인할 수 없어요. 소환사 이름 · 태그가 맞는지 확인하고 🎮 소환사 계정 등록으로 다시 등록해 주세요` };
  }
  // ② 솔로랭크 티어 읽기 (최고 티어 우선, 없으면 현재 티어)
  try {
    const r = await fetch(`https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?platform_id=KR&summoner_id=&puu_id=${encodeURIComponent(dl)}`, { headers: H });
    if (r.ok) {
      const j = await r.json(), so = j && j.season_tier_info_dict && j.season_tier_info_dict.ranked_solo_5x5;
      if (so && so.high_tier) v = { tier: String(so.high_tier), lp: +so.high_lp || 0, src: 'peak' };
      else if (so && so.tier) { const t = String(so.tier).toUpperCase(); v = { tier: NODIV.indexOf(t) >= 0 ? t : t + (so.division ? ' ' + (D[so.division] || so.division) : ''), lp: +so.league_points || 0, src: 'cur' }; }
    } else apiFail = true;
  } catch (e) { apiFail = true; }
  if (!v && apiFail) return { error: `딥롤에서 "${who}" 티어 정보를 불러오지 못했어요 (딥롤 일시 오류). 잠시 후 다시 신청해 주세요` };
  const ti = v ? _dmParseTier(v) : null;
  try { await fetch(`${C}/doom_tier_cache_dl/${dl}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v ? Object.assign({}, v, { at: Date.now() }) : { tier: 'UNRANKED', lp: 0, src: 'none', at: Date.now() }) }); } catch (e) {}
  if (!ti) return { error: `"${who}" 계정은 솔로랭크 티어 기록이 없어(언랭) 점수를 계산할 수 없어요. 관리자에게 임시 티어 등록을 요청한 뒤 다시 신청해 주세요` };
  const tbl = await _dmTable(env, cid), sc = _dmScore(tbl, ti, lane);
  if (sc == null) return { error: `"${who}" 티어(${_dmTierLabel(ti)})는 확인했지만 커뮤니티 점수표에 이 티어 점수가 없어 점수를 계산할 수 없어요. 관리자에게 문의해 주세요` };
  // 다시 읽은 티어로 신청 정보 채우기
  p.tier = _dmTierLabel(ti); p.src = v.src === 'cur' ? 'cur' : 'peak'; p.dlPuuid = dl;
  p.scores = p.scores || {}; _DM_LANES.forEach(l => { p.scores[l] = _dmScore(tbl, ti, l); });
  return { ok: true, refreshed: true };
}
async function _scSoloLeave(env, cid, doomId, scrimId, did) {
  const { C, authQ } = _dmBase(env, cid);
  const P = `${C}/doom_scrims/${doomId}/${scrimId}`;
  const s = await _dmRd(`${P}.json${authQ}`);
  if (!s) return { error: '없는 스크림이에요' };
  if (s.status === 'matched' || s.status === 'ended') return { error: s.status === 'ended' ? '끝난 스크림이에요' : '이미 성사된 스크림이에요' };
  const solo = (s.apps && s.apps.solo) || {};
  const ls = _DM_LANES.filter(l => solo[l] && solo[l][did]);
  if (!ls.length) return { error: '이 스크림에 개인 신청한 기록이 없어요' };
  for (const l of ls) await _dmPut(`${P}/apps/solo/${l}/${did}.json${authQ}`, null);
  return { ok: true, scrim: s };
}
// 팀장 여러 명: captain(대표 팀장) + coCaptains{did:{did,name}}(관리자가 더 지정한 팀장) — 권한은 모두 같아요
function _dmCaps(t) {
  const out = [];
  if (t && t.captain && t.captain.did) out.push({ did: String(t.captain.did), name: t.captain.name || '' });
  Object.values((t && t.coCaptains) || {}).forEach(c => { if (c && c.did && !out.some(x => x.did === String(c.did))) out.push({ did: String(c.did), name: c.name || '' }); });
  return out;
}
function _dmIsCap(t, did) { return !!did && _dmCaps(t).some(c => c.did === String(did)); }
// 스크림 만들기 · 팀 신청 자격: 디스코드 서버 역할(설정의 스크림 개설 역할) + 이 멸망전에서 수락된 팀의 팀장
//   한 사람이 여러 팀의 팀장일 수 있어요 → teamId 로 고르고(없으면 첫 팀) · 내 팀 목록(teams)도 같이 돌려줘요
async function _scCaptainOf(env, cid, doom, did, roles, teamId) {
  const { C, authQ } = _dmBase(env, cid);
  const all = Object.values(await _dmRd(`${C}/doom_teams/${doom.id}.json${authQ}`) || {}).filter(Boolean);
  const mineT = all.filter(t => (t.status || 'approved') === 'approved' && _dmIsCap(t, did)).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const team = (teamId ? mineT.find(t => t.id === String(teamId)) : mineT[0]) || null;
  const teams = mineT;
  if (teamId && !team && mineT.length) return { ok: false, team: null, teams, reason: '내가 팀장인 팀이 아니에요' };
  const need = (doom.scrimRoleIds || []).map(String);
  let roleOk = true;
  if (need.length) {
    if (!roles) {
      const ci = await _dmRd(`${env.FB_DATABASE_URL}/communities_info/${cid}.json${authQ}`) || {};
      const gid = ci.discordGuildId || ci.discordServerId;
      roles = null;
      if (gid && env.DISCORD_BOT_TOKEN) {
        try {
          const r = await fetch(`https://discord.com/api/v10/guilds/${gid}/members/${did}`, { headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN } });
          roles = r.status === 404 ? [] : r.ok ? ((await r.json()).roles || []).map(String) : null;
        } catch (e) { roles = null; }
      }
      if (roles === null) return { ok: false, team, reason: '디스코드 서버에서 역할을 확인하지 못했어요. 잠시 후 다시 시도해 주세요' };
    }
    roleOk = need.some(r => roles.map(String).indexOf(r) >= 0);
  }
  if (!roleOk) return { ok: false, team, teams, reason: '팀장만 가능합니다' };
  if (!team) return { ok: false, team, teams, reason: '팀장만 가능합니다 (이 멸망전에 수락된 내 팀이 없어요)' };
  return { ok: true, team, teams, reason: '' };
}
// 성사: 비공개 스레드(설정한 텍스트 채널) + 참가자 초대
async function _scMatchThread(env, doom, s, match) {
  const BOT = env.DISCORD_BOT_TOKEN; if (!BOT || !doom.matchChannelId) return null;
  const H = { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' };
  try {
    const r = await fetch(`https://discord.com/api/v10/channels/${doom.matchChannelId}/threads`, { method: 'POST', headers: H,
      body: JSON.stringify({ name: ('🔒 ' + s.name + ' · ' + s.teamName + ' vs ' + match.name).slice(0, 100), type: 12, invitable: false, auto_archive_duration: 10080 }) });
    if (!r.ok) { console.error('[scrim thread]', r.status, (await r.text()).slice(0, 200)); return null; }
    const th = await r.json();
    const ids = [];
    [s.captain && s.captain.did, match.captain && match.captain.did].concat(_DM_LANES.map(l => s.roster[l] && s.roster[l].did), _DM_LANES.map(l => match.roster[l] && match.roster[l].did))
      .forEach(x => { if (x && /^\d+$/.test(String(x)) && ids.indexOf(String(x)) < 0) ids.push(String(x)); });   // 디스코드 연동이 없는 사람은 초대 못 해요
    for (const id of ids) { try { await fetch(`https://discord.com/api/v10/channels/${th.id}/thread-members/${id}`, { method: 'PUT', headers: H }); } catch (e) {} }
    const side = (nm, ro) => `**${nm}**\n` + _DM_LANES.map(l => _scLine(l, ro[l])).join('\n');
    const content = `⚔️ **${s.name}** 스크림이 성사됐어요!\n⏰ 시작: **${_scFmt(s.startAt)}**\n\n` + side(s.teamName, s.roster) + '\n\n' + side(match.name, match.roster) +
      (s.note ? `\n\n⚠️ 특이사항 · 요구사항: ${s.note}` : '') + '\n\n' + ids.map(id => `<@${id}>`).join(' ');
    await fetch(`https://discord.com/api/v10/channels/${th.id}/messages`, { method: 'POST', headers: H, body: JSON.stringify({ content: content.slice(0, 1990), allowed_mentions: { users: ids } }) });
    return th.id;
  } catch (e) { return null; }
}

async function handleDoom(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: 'bad request' }, 400); }
  const { action, cid } = body || {};
  const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v);
  if (!idOk(cid)) return json({ ok: false, error: '커뮤니티 정보가 없습니다' }, 400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const C = `${dbUrl}/communities/${cid}`;
  const rd = async (url) => { try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const put = (url, v) => fetch(url, { method: v === null ? 'DELETE' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: v === null ? undefined : JSON.stringify(v) });
  // 여러 페이지(멸망전 · 메인 · stats)의 로그인 토큰 중 이 커뮤니티 관리자 권한이 있는 걸 골라요.
  // (예전엔 메인 페이지 토큰이 만료돼 있으면 멸망전에서 새로 로그인해도 그 만료 토큰이 먼저 쓰여 관리자가 안 됐음)
  const _cand = [request.headers.get('X-Session-Token'), body.token].concat(Array.isArray(body.tokens) ? body.tokens.slice(0, 5) : [])
    .filter((t, i, a) => typeof t === 'string' && t && t.length < 4000 && a.indexOf(t) === i);
  const _sess = _cand.map(t => getSession(t)).filter(Boolean);
  const session = _sess.find(s => s.role === 'master') || _sess.find(s => _dmIsAdmin(s, cid)) || _sess[0] || null;
  const isAdmin = _dmIsAdmin(session, cid);
  const isMaster = !!(session && session.role === 'master');   // 후원 배너는 마스터만 설정해요
  const dUser = body.dtoken ? _dmVerifyDiscord(body.dtoken) : null;
  const BOT = env.DISCORD_BOT_TOKEN;
  const guildId = async () => {
    const ci = await rd(`${dbUrl}/communities_info/${cid}.json${authQ}`) || {};
    return ci.discordGuildId || ci.discordServerId || null;
  };
  const memberRoles = async (gid, did) => {
    if (!gid || !BOT || !did) return null;
    try {
      const r = await fetch(`https://discord.com/api/v10/guilds/${gid}/members/${did}`, { headers: { Authorization: 'Bot ' + BOT } });
      if (r.status === 404) return [];
      if (!r.ok) return null;
      const j = await r.json(); return (j.roles || []).map(String);
    } catch (e) { return null; }
  };
  const table = () => _dmTable(env, cid);
  // 연동된 사람들 + 점수 계산용 티어 (임시 → 최고 → 현재)
  const loadPool = () => _dmLoadPool(env, cid);
  const doomOf = async (doomId) => idOk(doomId) ? await rd(`${C}/dooms/${doomId}.json${authQ}`) : null;
  const teamsOf = async (doomId) => {
    const t = await rd(`${C}/doom_teams/${doomId}.json${authQ}`) || {};
    return Object.values(t).filter(Boolean).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  };

  // 팀장 이름은 디스코드 닉네임 대신 소환사 닉네임으로 보여줘요
  //   팀 멤버 중 같은 사람이 있으면 그 소환사 이름, 없으면 디스코드에 등록한 소환사 계정(discord_profiles.riotName)
  const capSumm = async (caps, teamsForLookup) => {
    const need = {}, nm = {};
    (teamsForLookup || []).forEach(t => Object.values((t && t.members) || {}).forEach(m => { if (m && m.did && m.name) nm[String(m.did)] = m.name; }));
    caps.forEach(c => { if (c && /^\d{5,25}$/.test(String(c.did || '')) && !nm[String(c.did)]) need[String(c.did)] = 1; });
    await Promise.all(Object.keys(need).slice(0, 40).map(async did => { const p = await rd(`${C}/discord_profiles/${did}/riotName.json${authQ}`); if (p) nm[did] = String(p); }));
    caps.forEach(c => { if (c && nm[String(c.did)]) { if (!c.dcName) c.dcName = c.name; c.name = nm[String(c.did)]; } });
  };

  // ── 읽기 ──
  if (action === 'list') {
    const [ds, ts, name] = await Promise.all([rd(`${C}/dooms.json${authQ}`), rd(`${C}/doom_teams.json${authQ}`), rd(`${dbUrl}/communities_info/${cid}/name.json${authQ}`)]);
    const list = Object.values(ds || {}).filter(Boolean).map(d => Object.assign({}, d, { teamCount: Object.values((ts || {})[d.id] || {}).filter(t => t && (t.status || 'approved') === 'approved').length,
      pendingCount: Object.values((ts || {})[d.id] || {}).filter(t => t && t.status === 'pending').length }))
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return json({ ok: true, dooms: list, communityName: name || '', isAdmin });
  }
  if (action === 'get') {
    const d = await doomOf(body.doomId);
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const mine = (t) => !!dUser && _dmIsCap(t, dUser.did);
    // 신청 메모는 관리자와 그 팀 팀장만 봐요
    const teams = (await teamsOf(d.id)).filter(t => t.status !== 'rejected' || isAdmin || mine(t)).map(t => (isAdmin || mine(t)) ? t : Object.assign({}, t, { memo: undefined }));
    await capSumm(teams.map(t => t.captain), teams).catch(() => {});
    return json({ ok: true, doom: d, teams, isAdmin, isMaster });
  }
  // 내 정보: 디스코드 로그인 · 연동 소환사 · 팀 개설 권한
  if (action === 'me') {
    if (!dUser) return json({ ok: true, user: null, isAdmin });
    const prof = await rd(`${C}/discord_profiles/${dUser.did}.json${authQ}`);
    let canCreate = isAdmin, reason = '';
    if (!canCreate) {
      if (!prof || !prof.riotName) reason = '디스코드에서 소환사 계정을 먼저 등록해 주세요 (/룽봇 소환사등록)';
      else canCreate = true;
    }
    // 스크림 만들기 · 팀 단위 신청 자격 (디스코드 스크림 개설 역할 + 수락된 팀의 팀장)
    let scrim = null;
    const dd = body.doomId ? await doomOf(body.doomId) : null;
    if (dd) { const cap = await _scCaptainOf(env, cid, dd, dUser.did); scrim = { ok: cap.ok, teamId: cap.team ? cap.team.id : null, teamIds: (cap.teams || []).map(t => t.id), reason: cap.reason }; }
    return json({ ok: true, user: { did: dUser.did, name: dUser.name, avatar: dUser.av ? `https://cdn.discordapp.com/avatars/${dUser.did}/${dUser.av}.png` : null },
      profile: prof && prof.riotName ? { name: prof.riotName, tag: prof.riotTag || '' } : null, canCreate, reason, isAdmin, scrim,
      vip: dd ? !!(await rd(`${C}/doom_vip/${dd.id}/${dUser.did}.json${authQ}`)) : false });
  }
  // ══ VIP 룸: 마스터 관리자 + 마스터가 권한을 준 디스코드 계정만 ══
  //   communities/{cid}/doom_vip/{doomId}/{did}          = { name, at }
  //   communities/{cid}/doom_vip_memo/{doomId}/{teamId}  = { text, bans:[챔피언 ID], by, at }   (상대 팀별 작전 메모 · VIP끼리 공유)
  // 🕵️ 부캐 · 티어 검증: 보고서는 모두 볼 수 있고, 분석 · 저장은 마스터 관리자만 (doom_smurf/{doomId})
  if (action === 'smurf-get' || action === 'smurf-save') {
    const d = body.doomId && idOk(String(body.doomId)) ? await doomOf(body.doomId) : null;
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    if (action === 'smurf-save') {
      if (!isMaster) return json({ ok: false, error: '마스터 관리자만 분석할 수 있어요' }, 403);
      const rep = body.report;
      if (!rep || !Array.isArray(rep.rows) || rep.rows.length > 400) return json({ ok: false, error: '보고서 형식이 맞지 않아요' }, 400);
      const raw = JSON.stringify(rep);
      if (raw.length > 600000) return json({ ok: false, error: '보고서가 너무 커요' }, 400);
      await put(`${C}/doom_smurf/${d.id}.json${authQ}`, { at: Date.now(), scope: rep.scope === 'approved' ? 'approved' : 'lineup', rows: rep.rows });
      return json({ ok: true });
    }
    return json({ ok: true, report: await rd(`${C}/doom_smurf/${d.id}.json${authQ}`) || null });
  }
  if (action === 'smurf-code') {
    return new Response(JSON.stringify({ ok: true, js: SMURF_JS, css: SMURF_CSS }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'Access-Control-Allow-Origin': '*' } });
  }
  if (action === 'vip-list' || action === 'vip-set' || action === 'vip-memo' || action === 'vip-memo-save' || action === 'vip-draft' || action === 'vip-draft-save' || action === 'vip-draft-del' || action === 'vip-code') {
    const d = await doomOf(body.doomId);
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const V = `${C}/doom_vip/${d.id}`;
    if (action === 'vip-list' || action === 'vip-set') {
      if (!isMaster) return json({ ok: false, error: '마스터 관리자만 VIP 권한을 줄 수 있어요' }, 403);
      if (action === 'vip-set') {
        const did = String(body.did || '');
        if (!/^\d{5,25}$/.test(did)) return json({ ok: false, error: '디스코드 계정을 확인해 주세요' }, 400);
        let nm = String(body.name || '').trim().slice(0, 40);
        if (body.on && !nm) {   // 디스코드 ID로만 넣었으면 이름을 찾아서 (연동 프로필 → 디스코드 서버 닉네임 → 디스코드 계정 이름)
          const pf = await rd(`${C}/discord_profiles/${did}.json${authQ}`);
          if (pf && pf.riotName) nm = pf.riotName + (pf.riotTag ? '#' + pf.riotTag : '');
          else if (pf && pf.discordName) nm = String(pf.discordName);
          if (!nm && BOT) {
            try {
              const gid = await guildId();
              let r = gid ? await fetch(`https://discord.com/api/v10/guilds/${gid}/members/${did}`, { headers: { Authorization: 'Bot ' + BOT } }) : null;
              if (r && r.ok) { const j = await r.json(); nm = j.nick || (j.user && (j.user.global_name || j.user.username)) || ''; }
              if (!nm) { r = await fetch(`https://discord.com/api/v10/users/${did}`, { headers: { Authorization: 'Bot ' + BOT } }); if (r.ok) { const j = await r.json(); nm = j.global_name || j.username || ''; } else if (r.status === 404) return json({ ok: false, error: '없는 디스코드 계정이에요. ID를 다시 확인해 주세요' }, 400); }
            } catch (e) {}
          }
          nm = String(nm || '').slice(0, 40);
        }
        await put(`${V}/${did}.json${authQ}`, body.on ? { name: nm, at: Date.now() } : null);
      }
      const v = await rd(`${V}.json${authQ}`) || {};
      return json({ ok: true, vips: Object.entries(v).filter(([, x]) => x).map(([did, x]) => ({ did, name: x.name || '', at: x.at || 0 })).sort((a, b) => a.at - b.at) });
    }
    const ok = isMaster || (dUser && await rd(`${V}/${dUser.did}.json${authQ}`));
    if (!ok) return json({ ok: false, error: 'VIP 룸 권한이 없어요' }, 403);
    // 화면 코드는 권한이 확인된 사람에게만 (doom.html 에는 들어 있지 않아요)
    if (action === 'vip-code') return new Response(JSON.stringify({ ok: true, js: VIP_ROOM_JS, css: VIP_ROOM_CSS }), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store', 'Access-Control-Allow-Origin': '*' } });
    // 밴픽 시뮬레이션: communities/{cid}/doom_vip_draft/{doomId}/{상대 팀ID}/{시나리오ID}
    //   = { name, side:'B'|'R'(우리 진영), seq:'챔피언ID 20칸을 , 로 이은 글자'(토너먼트 드래프트 순서), memo, by, at }
    if (action === 'vip-draft' || action === 'vip-draft-save' || action === 'vip-draft-del') {
      const DR = `${C}/doom_vip_draft/${d.id}`;
      const tid = String(body.teamId || ''), sid = String(body.sid || '');
      if (action !== 'vip-draft') {
        if (!idOk(tid) || !/^[A-Za-z0-9_-]{4,40}$/.test(sid)) return json({ ok: false, error: '시나리오를 확인해 주세요' }, 400);
        if (action === 'vip-draft-del') await put(`${DR}/${tid}/${sid}.json${authQ}`, null);
        else {
          const seq = (Array.isArray(body.seq) ? body.seq : []).slice(0, 20).map(x => String(x || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 30));
          while (seq.length < 20) seq.push('');
          if (!seq.some(Boolean)) return json({ ok: false, error: '챔피언을 하나 이상 넣어 주세요' }, 400);
          const cur = await rd(`${DR}/${tid}.json${authQ}${authQ ? '&' : '?'}shallow=true`) || {};
          if (!cur[sid] && Object.keys(cur).length >= 40) return json({ ok: false, error: '상대 팀마다 시나리오는 40개까지 저장할 수 있어요' }, 400);
          await put(`${DR}/${tid}/${sid}.json${authQ}`, { name: String(body.name || '').trim().slice(0, 40) || '이름 없는 시나리오', side: body.side === 'R' ? 'R' : 'B', seq: seq.join(','), memo: String(body.memo || '').slice(0, 1500), by: dUser ? (dUser.name || '') : '마스터', at: Date.now() });
        }
      }
      return json({ ok: true, drafts: await rd(`${DR}.json${authQ}`) || {} });
    }
    const M = `${C}/doom_vip_memo/${d.id}`;
    if (action === 'vip-memo-save') {
      const tid = String(body.teamId || ''); if (!idOk(tid)) return json({ ok: false, error: '팀을 확인해 주세요' }, 400);
      const text = String(body.text || '').slice(0, 3000);
      const bans = (Array.isArray(body.bans) ? body.bans : []).map(x => String(x || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 30)).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).slice(0, 10);
      const by = dUser ? (dUser.name || '') : '마스터';
      await put(`${M}/${tid}.json${authQ}`, (text.trim() || bans.length) ? { text, bans, by, at: Date.now() } : null);
    }
    return json({ ok: true, memos: await rd(`${M}.json${authQ}`) || {} });
  }
  // ══ 팀 확정 이후: 대진표 · 관전 라운지 (배팅 · 응원 · 우승 팀 예측) ══
  //   communities/{cid}/doom_bracket/{doomId}            = { stages:[{ id, name, type:'tournament'|'group'|'list', size, rounds:[[match]], groups:[{name,teams:[tid|null]}], matches:[match] }], updatedAt }
  //     match = { id, a: 팀ID|null, b: 팀ID|null, at: 시작 시각(ms)|null, bo: 1|3|5, label, winner: 'a'|'b'|null, score }
  //   communities/{cid}/doom_wallets/{doomId}/{did}      = { name, bal, joinedAt, won, lost, adj }
  //   communities/{cid}/doom_bets/{doomId}/{matchId}     = { {did}: { side, amt, name, at }, _settled: { at, winner, pa, pb } }
  //   communities/{cid}/doom_cheers/{doomId}/{push}      = { did, name, team, msg, at }   (응원 채팅)
  //   communities/{cid}/doom_cheer_pick/{doomId}/{did}   = 팀ID                           (내가 응원하는 팀)
  //   communities/{cid}/doom_predict/{doomId}/{did}      = 팀ID                           (우승 팀 예측 = 우승팀 투표)
  const LOUNGE_ST = ['confirmed', 'running', 'ended'];
  const BET_LOCK = 3 * 3600 * 1000;   // 경기 시작 3시간 전 배팅 마감 (경기마다 lock 으로 바꿀 수 있어요)
  const lockOf = (m) => (m.lock && m.at) ? Math.min(m.lock, m.at) : (m.at ? m.at - BET_LOCK : 0);
  const fmtK = (t) => { const k = new Date(t + 9 * 3600e3); return `${k.getUTCMonth() + 1}/${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`; };
  const profOf = async (did) => { const p = did ? await rd(`${C}/discord_profiles/${did}.json${authQ}`) : null; return p && p.riotName ? p : null; };
  const bracketOf = async (doomId) => (await rd(`${C}/doom_bracket/${doomId}.json${authQ}`)) || { stages: [] };
  const allMatches = (br) => {
    const out = [];
    ((br && br.stages) || []).forEach(st => {
      if (!st) return;
      (st.rounds || []).forEach((r, ri) => (r || []).forEach((m, mi) => { if (m && m.id) out.push({ m, st, ri, mi }); }));
      (st.matches || []).forEach((m, mi) => { if (m && m.id) out.push({ m, st, ri: -1, mi }); });
    });
    return out;
  };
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
  const sanBracket = (x, prev) => {
    const tid = (v) => (typeof v === 'string' && idOk(v)) ? v : null;
    const old = {}; allMatches(prev).forEach(e => { old[e.m.id] = e.m; });
    const mt = (m) => {
      if (!m || !idOk(String(m.id || ''))) return null;
      const o = old[m.id] || {};
      const at = Number(m.at); const bo = [1, 3, 5, 7].indexOf(+m.bo) >= 0 ? +m.bo : 1;
      // 결과(승자 · 점수)는 'match-result' 로만 바꿔요 (배팅 정산과 함께)
      const lk = Number(m.lock);
      // hide: 결과 전까지 팀별 금액 · 배율 비공개 (총액만) · lock: 배팅 마감 시각 (비우면 경기 3시간 전)
      return { id: m.id, a: tid(m.a), b: tid(m.b), at: isFinite(at) && at > 1e12 ? at : null, bo, label: String(m.label || '').slice(0, 24), hide: isMaster ? !!m.hide : !!o.hide,   // 🙈 비공개 토글은 마스터만 바꿀 수 있어요
        lock: isFinite(lk) && lk > 1e12 ? lk : null,
        winner: o.winner === 'a' || o.winner === 'b' ? o.winner : null, score: String(o.score || '').slice(0, 12) };
    };
    const stages = (Array.isArray(x && x.stages) ? x.stages : []).slice(0, 12).map(st => {
      if (!st || !idOk(String(st.id || ''))) return null;
      const type = ['tournament', 'group', 'list', 'flow'].indexOf(st.type) >= 0 ? st.type : 'list';
      const s = { id: st.id, name: String(st.name || '').trim().slice(0, 30) || '스테이지', type };
      if (type === 'tournament') {
        s.size = [2, 4, 8, 16, 32].indexOf(+st.size) >= 0 ? +st.size : 4;
        s.third = !!st.third;
        s.rounds = (Array.isArray(st.rounds) ? st.rounds : []).slice(0, 6).map(r => (Array.isArray(r) ? r : []).slice(0, 16).map(mt).filter(Boolean));
        s.matches = (Array.isArray(st.matches) ? st.matches : []).slice(0, 2).map(mt).filter(Boolean);   // 3위 결정전
      } else if (type === 'group') {
        s.groups = (Array.isArray(st.groups) ? st.groups : []).slice(0, 8).map(g => ({ name: String((g && g.name) || '').slice(0, 12) || '조', teams: (Array.isArray(g && g.teams) ? g.teams : []).slice(0, 8).map(tid) }));
        s.matches = (Array.isArray(st.matches) ? st.matches : []).slice(0, 80).map(mt).filter(Boolean);
      } else if (type === 'flow') {
        // 자유 배치: 캔버스 위 좌표(x, y, 너비) · 경기 / 팀 박스 / 글 / 구역(DAY 띠)
        const arr = (v) => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.keys(v).sort((p, q) => p - q).map(k => v[k]) : []);
        const num = (v, lo, hi, dft) => { v = Math.round(Number(v)); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dft; };
        const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
        const pos = (n) => ({ x: num(n.x, 0, 4000, 0), y: num(n.y, 0, 3000, 0), w: num(n.w, 100, 480, 220) });
        const src = (v) => {
          if (!v || typeof v !== 'object') return { t: 'none' };
          if (v.t === 'team' && tid(v.id)) return { t: 'team', id: v.id };
          if ((v.t === 'win' || v.t === 'lose') && idOk(String(v.m || ''))) return { t: v.t, m: v.m };
          if (v.t === 'box' && idOk(String(v.b || ''))) return { t: 'box', b: v.b, k: num(v.k, 0, 15, 0) };
          return { t: 'none' };
        };
        s.matches = arr(st.matches).slice(0, 80).map(m => { const o = mt(m); if (!o) return null; Object.assign(o, pos(m)); o.src = { a: src(m.src && m.src.a), b: src(m.src && m.src.b) }; return o; }).filter(Boolean);
        s.boxes = arr(st.boxes).slice(0, 60).map(b => (b && idOk(String(b.id || ''))) ? Object.assign({ id: b.id }, pos(b), { label: str(b.label, 30), sub: str(b.sub, 30), style: ['', 'gold', 'dim', 'navy', 'blue', 'orange'].indexOf(b.style) >= 0 ? b.style : '', slots: arr(b.slots).slice(0, 16).map(src) }) : null).filter(Boolean);
        s.texts = arr(st.texts).slice(0, 40).map(t => (t && idOk(String(t.id || ''))) ? Object.assign({ id: t.id }, pos(t), { text: str(t.text, 40), size: ['s', 'm', 'l'].indexOf(t.size) >= 0 ? t.size : 'm', color: ['', 'blue', 'orange', 'gold', 'purple', 'red'].indexOf(t.color) >= 0 ? t.color : '' }) : null).filter(Boolean);
        s.zones = arr(st.zones).slice(0, 12).map(z => (z && idOk(String(z.id || ''))) ? { id: z.id, x: num(z.x, 0, 4000, 0), w: num(z.w, 80, 4000, 300), title: str(z.title, 20) } : null).filter(Boolean);
        s.h = num(st.h, 300, 3000, 760);
      } else {
        s.matches = (Array.isArray(st.matches) ? st.matches : []).slice(0, 40).map(mt).filter(Boolean);
      }
      return s;
    }).filter(Boolean);
    return flowResolve({ stages, updatedAt: Date.now() });
  };
  // 배팅 정산: 마감 시점 양 팀 총액으로 배율 (판돈을 이긴 쪽이 나눠 가져요)
  //   이긴 쪽에 건 사람이 없으면 모두 돌려줘요 · 진 쪽에 건 사람이 없으면 건 금액만 돌려받아요
  // 정산 · 회수는 읽기가 실패하면 멈춰요 (빈 값으로 잘못 정산 완료되는 일 막기)
  const rdStrict = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('DB 읽기 실패 (' + r.status + ')'); return await r.json(); };
  const payOf = (v, res) => { const T = (res.pa || 0) + (res.pb || 0), pw = res.winner === 'a' ? res.pa : res.pb; return !pw ? v.amt : v.side === res.winner ? Math.floor(v.amt * T / pw) : 0; };
  const settle = async (doomId, mid, winner) => {
    const bets = await rdStrict(`${C}/doom_bets/${doomId}/${mid}.json${authQ}`) || {};
    if (bets._settled) return bets._settled;
    const list = Object.entries(bets).filter(([k, v]) => k !== '_settled' && v && (v.side === 'a' || v.side === 'b') && v.amt > 0);
    const pa = list.reduce((s, [, v]) => s + (v.side === 'a' ? v.amt : 0), 0), pb = list.reduce((s, [, v]) => s + (v.side === 'b' ? v.amt : 0), 0);
    const T = pa + pb, pw = winner === 'a' ? pa : pb;
    const res = { at: Date.now(), winner, pa, pb, odds: pw > 0 ? Math.round(T / pw * 100) / 100 : null };
    if (list.length) {
      const wallets = await rdStrict(`${C}/doom_wallets/${doomId}.json${authQ}`) || {};
      const chg = {}; res.pays = {};
      list.forEach(([did, v]) => {
        const w = wallets[did]; if (!w) return;
        const pay = payOf(v, res);                                  // 이긴 쪽에 아무도 안 걸었으면 환불 · 진 쪽은 0
        res.pays[did] = pay;
        w.bal = Math.max(0, Math.round((Number(w.bal) || 0) + pay));
        if (pay > v.amt) w.won = (w.won || 0) + (pay - v.amt);
        if (pay === 0) w.lost = (w.lost || 0) + v.amt;
        chg[did] = w;
      });
      await Promise.all(Object.entries(chg).map(([did, w]) => put(`${C}/doom_wallets/${doomId}/${did}.json${authQ}`, w)));
    }
    await put(`${C}/doom_bets/${doomId}/${mid}/_settled.json${authQ}`, res);
    return res;
  };
  // 정산 회수: 경기 결과를 지워 '경기 중'으로 되돌리면 나눠 준 금액을 다시 빼고 배팅은 정산 전(대기) 상태로
  //   지갑이 모자라면 마이너스가 될 수 있어요 (번 돈을 이미 다른 경기에 건 경우) · 기록은 doom_settle_log 에 남아요
  const unsettle = async (doomId, mid) => {
    const bets = await rdStrict(`${C}/doom_bets/${doomId}/${mid}.json${authQ}`) || {};
    const res = bets._settled; if (!res) return null;
    const list = Object.entries(bets).filter(([k, v]) => k !== '_settled' && v && (v.side === 'a' || v.side === 'b') && v.amt > 0);
    let back = 0, n = 0;
    if (list.length) {
      const wallets = await rdStrict(`${C}/doom_wallets/${doomId}.json${authQ}`) || {};
      const chg = {};
      list.forEach(([did, v]) => {
        const w = wallets[did]; if (!w) return;
        const pay = res.pays && res.pays[did] != null ? Number(res.pays[did]) || 0 : payOf(v, res);   // 예전 정산은 같은 공식으로 다시 계산
        w.bal = Math.round((Number(w.bal) || 0) - pay);
        if (pay > v.amt) w.won = Math.max(0, (w.won || 0) - (pay - v.amt));
        if (pay === 0) w.lost = Math.max(0, (w.lost || 0) - v.amt);
        back += pay; n++; chg[did] = w;
      });
      await Promise.all(Object.entries(chg).map(([did, w]) => put(`${C}/doom_wallets/${doomId}/${did}.json${authQ}`, w)));
    }
    await put(`${C}/doom_bets/${doomId}/${mid}/_settled.json${authQ}`, null);
    try { await fetch(`${C}/doom_settle_log/${doomId}.json${authQ}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mid, k: 'revert', at: Date.now(), winner: res.winner, back, n }) }); } catch (e) {}
    return { back, n, winner: res.winner };
  };

  // 웹에서 바로 소환사 계정 등록 (디스코드 로그인한 본인 · 이 커뮤니티)
  if (action === 'link-summoner') {
    if (!dUser) return json({ ok: false, error: '디스코드 로그인이 필요해요' }, 401);
    const name = String(body.name || '').trim().slice(0, 40), tag = String(body.tag || '').trim().replace(/^#/, '').slice(0, 10);
    const LN = ['top', 'jg', 'mid', 'bot', 'sup'];
    const main = LN.indexOf(body.mainLane) >= 0 ? body.mainLane : '';
    const subs = (Array.isArray(body.subLanes) ? body.subLanes : []).filter(l => LN.indexOf(l) >= 0 && l !== main).slice(0, 4);
    if (!name || !tag) return json({ ok: false, error: '닉네임#태그를 입력해 주세요' }, 400);
    if (!main) return json({ ok: false, error: '주 라인을 골라 주세요' }, 400);
    const cur = await profOf(dUser.did);
    if (cur) return json({ ok: false, error: `이미 ${cur.riotName}#${cur.riotTag || ''} 계정이 등록돼 있어요` }, 400);
    const all = await rd(`${C}/discord_profiles.json${authQ}`) || {};
    const K = (n, t) => (String(n || '').trim() + '#' + String(t || '').trim()).toLowerCase().replace(/\s+/g, '');
    if (Object.entries(all).some(([did, p]) => did !== dUser.did && p && p.riotName && K(p.riotName, p.riotTag) === K(name, tag)))
      return json({ ok: false, error: '다른 디스코드 계정이 이미 등록한 소환사예요. 운영진에게 문의해 주세요' }, 400);
    const rp = await _riotPuuidByRiotId(env, name, tag);
    if (rp && rp.notFound) return json({ ok: false, error: `"${name}#${tag}" 라이엇 계정을 찾지 못했어요. 닉네임 · 태그를 확인해 주세요` }, 400);
    if (!rp || !rp.ok) return json({ ok: false, error: '라이엇 계정 확인에 실패했어요. 잠시 후 다시 시도해 주세요' }, 502);
    const dl = await _dlPuuidByRiotId(env, name, tag);
    const prof = { riotName: name, riotTag: tag, riotPuuid: rp.puuid, highTier: '', mainLane: main, subLanes: subs, icon: '0',
      discordId: dUser.did, discordName: dUser.name || '', updatedAt: Date.now(), via: 'doom-web' };
    if (dl) prof.dlPuuid = dl;
    await put(`${C}/discord_profiles/${dUser.did}.json${authQ}`, prof);
    return json({ ok: true, profile: { name, tag } });
  }

  // 대진표 (누구나 보기)
  if (action === 'bracket-get') {
    const d = await doomOf(body.doomId); if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    return json({ ok: true, bracket: await bracketOf(d.id) });
  }
  if (action === 'bracket-save') {
    if (!isAdmin) return json({ ok: false, error: '관리자만 대진표를 편집할 수 있어요' }, 403);
    const d = await doomOf(body.doomId); if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const prev = await bracketOf(d.id);
    const br = sanBracket(body.bracket || {}, prev);
    await put(`${C}/doom_bracket/${d.id}.json${authQ}`, br);
    return json({ ok: true, bracket: br });
  }
  // 경기 결과 (관리자) → 배팅 자동 정산 · 토너먼트는 다음 경기에 승자 자동 배치
  if (action === 'match-result') {
    if (!isAdmin) return json({ ok: false, error: '관리자만 결과를 입력할 수 있어요' }, 403);
    const d = await doomOf(body.doomId); if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const br = await bracketOf(d.id);
    const hit = allMatches(br).find(e => e.m.id === body.matchId);
    if (!hit) return json({ ok: false, error: '없는 경기예요' }, 404);
    const m = hit.m, w = body.winner === 'a' || body.winner === 'b' ? body.winner : null;
    const settled = await rd(`${C}/doom_bets/${d.id}/${m.id}/_settled.json${authQ}`);
    if (settled && w && w !== settled.winner) return json({ ok: false, error: '이미 배팅 정산이 끝난 경기예요. 먼저 "경기 중으로 되돌리기"로 정산을 회수한 뒤 다시 입력해 주세요' }, 400);
    // 결과를 지우면(경기 중으로) 정산한 금액을 먼저 회수해요 — 실패하면 대진표도 그대로 둬요
    let reverted = null;
    if (!w && settled) { try { reverted = await unsettle(d.id, m.id); } catch (e) { return json({ ok: false, error: '정산 회수에 실패했어요: ' + e.message }, 500); } }
    if (w && (!m.a || !m.b)) return json({ ok: false, error: '두 팀이 모두 정해진 경기만 결과를 넣을 수 있어요' }, 400);
    const prevWinTeam = m.winner ? m[m.winner] : null;
    m.winner = w; m.score = String(body.score || '').slice(0, 12);
    // 토너먼트: 다음 라운드 자리에 승자 넣기 (3위전은 4강 패자)
    if (hit.st.type === 'tournament' && hit.ri >= 0) {
      const nr = hit.st.rounds[hit.ri + 1];
      if (nr && nr[Math.floor(hit.mi / 2)]) {
        const nx = nr[Math.floor(hit.mi / 2)], slot = hit.mi % 2 ? 'b' : 'a';
        if (!nx.winner && (!nx[slot] || nx[slot] === prevWinTeam)) nx[slot] = w ? m[w] : null;
      }
      if (hit.st.third && hit.ri === hit.st.rounds.length - 2 && hit.st.matches && hit.st.matches[0]) {
        const tm = hit.st.matches[0], slot = hit.mi % 2 ? 'b' : 'a', lose = w ? m[w === 'a' ? 'b' : 'a'] : null;
        if (!tm.winner) tm[slot] = lose;
      }
    }
    flowResolve(br);   // 자유 배치 대진: 승자 · 패자가 다음 칸으로
    br.updatedAt = Date.now();
    await put(`${C}/doom_bracket/${d.id}.json${authQ}`, br);
    let st = null;
    if (w) { try { st = await settle(d.id, m.id, w); } catch (e) { return json({ ok: true, bracket: br, settled: null, settleError: '결과는 저장했지만 배팅 정산에 실패했어요 (' + e.message + ') — 같은 승자로 다시 저장하면 다시 정산해요' }); } }
    return json({ ok: true, bracket: br, settled: st, reverted });
  }

  // 관전 라운지: 디스코드 로그인 + 소환사 계정 등록한 사람만 (관리자는 둘러보기 가능)
  if (action === 'lounge' || action === 'bet-log' || action === 'bet-join' || action === 'bet-place' || action === 'bet-withdraw' || action === 'cheer-pick' || action === 'cheer-send' || action === 'predict' || action === 'wallet-adjust') {
    const d = await doomOf(body.doomId); if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    if (LOUNGE_ST.indexOf(d.status) < 0 && !isAdmin) return json({ ok: false, error: '팀 확정 단계부터 열려요' }, 400);
    const prof = dUser ? await profOf(dUser.did) : null;
    const W = `${C}/doom_wallets/${d.id}`;
    if (action === 'wallet-adjust') {
      if (!isMaster) return json({ ok: false, error: '마스터 관리자만 조정할 수 있어요' }, 403);
      const did = String(body.did || ''); if (!/^\d{5,25}$/.test(did)) return json({ ok: false, error: '대상이 없어요' }, 400);
      const w = await rd(`${W}/${did}.json${authQ}`); if (!w) return json({ ok: false, error: '배팅에 참여하지 않은 사람이에요' }, 404);
      const bal = Math.round(Number(body.bal));
      if (!isFinite(bal) || bal < 0 || bal > 1e9) return json({ ok: false, error: '0 이상 금액을 입력해 주세요' }, 400);
      w.adj = (w.adj || 0) + (bal - (Number(w.bal) || 0)); w.bal = bal;
      await put(`${W}/${did}.json${authQ}`, w);
      return json({ ok: true, wallet: w });
    }
    // 경기별 배팅 로그 (최근 60건) + 지금 걸려 있는 사람들
    if (action === 'bet-log') {
      if (!prof && !isAdmin) return json({ ok: false, error: '디스코드 로그인과 소환사 계정 등록이 필요해요' }, 403);
      const mid = String(body.matchId || ''); if (!idOk(mid)) return json({ ok: false, error: '없는 경기예요' }, 400);
      const [lg, bs, brL] = await Promise.all([
        rd(`${C}/doom_bet_log/${d.id}/${mid}.json${authQ}${authQ ? '&' : '?'}orderBy=%22%24key%22&limitToLast=60`),
        rd(`${C}/doom_bets/${d.id}/${mid}.json${authQ}`), bracketOf(d.id),
      ]);
      const me = dUser ? String(dUser.did) : '';
      const hm = (allMatches(brL).find(e => e.m.id === mid) || {}).m;
      const hid = !!(hm && hm.hide && !hm.winner && !isMaster);   // 비공개 경기 (마스터만 다 보여요): 남이 어느 팀에 걸었는지 가려요 (내 것은 보여요)
      if (hid) {
        const log = Object.values(lg || {}).filter(x => x && (x.side === 'a' || x.side === 'b')).map(x => ({ name: String(x.name || ''), side: x.did === me ? x.side : null, amt: Number(x.amt) || 0, at: Number(x.at) || 0, me: x.did === me })).sort((a, b) => b.at - a.at);
        const bettors = Object.entries(bs || {}).filter(([k, v]) => k !== '_settled' && v && (v.side === 'a' || v.side === 'b')).map(([k, v]) => ({ name: String(v.name || ''), side: k === me ? v.side : null, amt: Number(v.amt) || 0, at: Number(v.at) || 0, me: k === me })).sort((a, b) => b.amt - a.amt);
        return json({ ok: true, log, bettors, hidden: true });
      }
      const log = Object.values(lg || {}).filter(x => x && (x.side === 'a' || x.side === 'b')).map(x => ({ name: String(x.name || ''), side: x.side, amt: Number(x.amt) || 0, at: Number(x.at) || 0, me: x.did === me })).sort((a, b) => b.at - a.at);
      const bettors = Object.entries(bs || {}).filter(([k, v]) => k !== '_settled' && v && (v.side === 'a' || v.side === 'b')).map(([k, v]) => ({ name: String(v.name || ''), side: v.side, amt: Number(v.amt) || 0, at: Number(v.at) || 0, me: k === me })).sort((a, b) => b.amt - a.amt);
      return json({ ok: true, log, bettors });
    }
    if (action !== 'lounge' && (!dUser || !prof)) return json({ ok: false, error: '디스코드 로그인과 소환사 계정 등록이 필요해요' }, 403);
    if (action !== 'lounge' && d.status === 'ended') return json({ ok: false, error: '끝난 멸망전이에요' }, 400);
    const myName = prof ? prof.riotName : '';
    if (action === 'bet-join') {
      const cur = await rd(`${W}/${dUser.did}.json${authQ}`);
      if (cur) return json({ ok: true, wallet: cur, already: true });
      const start = Math.max(0, Math.min(1e9, Math.round(Number(d.betStart) || 10000)));
      const w = { name: myName, tag: prof.riotTag || '', bal: start, joinedAt: Date.now(), won: 0, lost: 0 };
      await put(`${W}/${dUser.did}.json${authQ}`, w);
      return json({ ok: true, wallet: w });
    }
    if (action === 'bet-place') {
      const amt = Math.floor(Number(body.amt)), side = body.side === 'a' || body.side === 'b' ? body.side : '';
      if (!side || !isFinite(amt) || amt < 1) return json({ ok: false, error: '배팅 금액을 확인해 주세요' }, 400);
      const [w, br] = await Promise.all([rd(`${W}/${dUser.did}.json${authQ}`), bracketOf(d.id)]);
      if (!w) return json({ ok: false, error: '먼저 "배팅 참여하기"를 눌러 주세요' }, 400);
      const hit = allMatches(br).find(e => e.m.id === body.matchId); if (!hit) return json({ ok: false, error: '없는 경기예요' }, 404);
      const m = hit.m;
      if (!m.a || !m.b) return json({ ok: false, error: '두 팀이 정해진 경기만 배팅할 수 있어요' }, 400);
      if (m.winner) return json({ ok: false, error: '이미 끝난 경기예요' }, 400);
      if (!m.at) return json({ ok: false, error: '경기 시작 시간이 정해지면 배팅할 수 있어요' }, 400);
      if (Date.now() > lockOf(m)) return json({ ok: false, error: `배팅이 마감됐어요 (${fmtK(lockOf(m))} 마감)` }, 400);
      if (amt > (Number(w.bal) || 0)) return json({ ok: false, error: '보유 금액보다 많이 걸 수 없어요' }, 400);
      const BU = `${C}/doom_bets/${d.id}/${m.id}/${dUser.did}.json${authQ}`, WU = `${W}/${dUser.did}.json${authQ}`;
      const prevBet = await rd(BU);
      if (prevBet && prevBet.side !== side) return json({ ok: false, error: '이미 다른 팀에 걸었어요. 같은 팀에만 더 걸 수 있어요' }, 400);
      // 동시에 걸기 · 빼기가 와도 돈이 새거나 생기지 않게: 지갑에서 먼저 빼고(트랜잭션) → 배팅에 더해요(트랜잭션) · 실패하면 지갑에 되돌려요
      const wt = await _fbTx(WU, cur => !cur ? { abort: 'nowallet' } : (Number(cur.bal) || 0) < amt ? { abort: 'short' } : { value: Object.assign({}, cur, { bal: (Number(cur.bal) || 0) - amt }), result: 1 });
      if (wt.aborted) return json({ ok: false, error: wt.result === 'short' ? '보유 금액보다 많이 걸 수 없어요' : '먼저 "배팅 참여하기"를 눌러 주세요' }, 400);
      let bt;
      try { bt = await _fbTx(BU, cur => (cur && cur.side !== side) ? { abort: 'side' } : { value: { side, amt: (cur ? Number(cur.amt) || 0 : 0) + amt, name: myName, at: Date.now() }, result: 1 }); }
      catch (e) { bt = { aborted: true, result: 'err' }; }
      if (bt.aborted) {
        await _fbTx(WU, cur => cur ? { value: Object.assign({}, cur, { bal: (Number(cur.bal) || 0) + amt }), result: 1 } : { abort: 1 }).catch(() => {});
        return json({ ok: false, error: bt.result === 'side' ? '이미 다른 팀에 걸었어요. 같은 팀에만 더 걸 수 있어요' : '배팅을 저장하지 못했어요. 잠시 후 다시 시도해 주세요' }, 400);
      }
      const bet = bt.value; Object.assign(w, wt.value);
      try { await fetch(`${C}/doom_bet_log/${d.id}/${m.id}.json${authQ}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ did: dUser.did, name: myName, side, amt, at: Date.now() }) }); } catch (e) {}
      return json({ ok: true, wallet: w, bet });
    }
    // 🙈 블라인드(비공개) 경기: 마감 전에는 건 돈을 일부 또는 전부 뺄 수 있어요 (다 빼면 배팅이 없어져서 다른 팀에 다시 걸 수 있어요)
    if (action === 'bet-withdraw') {
      const amt = Math.floor(Number(body.amt));
      if (!isFinite(amt) || amt < 1) return json({ ok: false, error: '뺄 금액을 확인해 주세요' }, 400);
      const br = await bracketOf(d.id);
      const hit = allMatches(br).find(e => e.m.id === body.matchId); if (!hit) return json({ ok: false, error: '없는 경기예요' }, 404);
      const m = hit.m;
      if (!m.hide) return json({ ok: false, error: '블라인드 배팅 경기만 뺄 수 있어요 · 일반 배팅은 취소할 수 없어요' }, 400);
      if (m.winner) return json({ ok: false, error: '이미 끝난 경기예요' }, 400);
      if (!m.at || Date.now() > lockOf(m)) return json({ ok: false, error: `배팅이 마감돼서 뺄 수 없어요${m.at ? ` (${fmtK(lockOf(m))} 마감)` : ''}` }, 400);
      const BU = `${C}/doom_bets/${d.id}/${m.id}/${dUser.did}.json${authQ}`, WU = `${W}/${dUser.did}.json${authQ}`;
      const setl = await rd(`${C}/doom_bets/${d.id}/${m.id}/_settled.json${authQ}`);
      if (setl) return json({ ok: false, error: '이미 정산된 경기예요' }, 400);
      // 배팅에서 먼저 빼고(트랜잭션) → 지갑에 더해요(트랜잭션)
      let side = '';
      const bt = await _fbTx(BU, cur => {
        if (!cur || !(Number(cur.amt) > 0)) return { abort: 'none' };
        if (amt > Number(cur.amt)) return { abort: 'over' };
        side = cur.side; const left = Number(cur.amt) - amt;
        return { value: left > 0 ? Object.assign({}, cur, { amt: left }) : null, result: left };
      });
      if (bt.aborted) return json({ ok: false, error: bt.result === 'over' ? '건 금액보다 많이 뺄 수 없어요' : '이 경기에 건 돈이 없어요' }, 400);
      const wt = await _fbTx(WU, cur => cur ? { value: Object.assign({}, cur, { bal: (Number(cur.bal) || 0) + amt }), result: 1 } : { value: { name: myName, tag: prof ? prof.riotTag || '' : '', bal: amt, joinedAt: Date.now(), won: 0, lost: 0 }, result: 1 });
      try { await fetch(`${C}/doom_bet_log/${d.id}/${m.id}.json${authQ}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ did: dUser.did, name: myName, side, amt: -amt, wd: true, at: Date.now() }) }); } catch (e) {}
      return json({ ok: true, wallet: wt.value, bet: bt.value || null, left: bt.result });
    }
    if (action === 'cheer-pick') {
      const ts = await teamsOf(d.id); const t = ts.find(x => x.id === body.teamId && (x.status || 'approved') === 'approved' && x.entry === 'confirmed');   // 최종 출전 확정 팀만
      if (!t) return json({ ok: false, error: '없는 팀이에요' }, 400);
      await put(`${C}/doom_cheer_pick/${d.id}/${dUser.did}.json${authQ}`, t.id);
      return json({ ok: true, teamId: t.id });
    }
    if (action === 'cheer-send') {
      const pick = await rd(`${C}/doom_cheer_pick/${d.id}/${dUser.did}.json${authQ}`);
      if (!pick) return json({ ok: false, error: '먼저 "팀 응원하기"로 응원할 팀을 골라 주세요' }, 400);
      const msg = String(body.msg || '').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (!msg) return json({ ok: false, error: '응원 메시지를 입력해 주세요' }, 400);
      const last = await rd(`${C}/doom_cheer_last/${d.id}/${dUser.did}.json${authQ}`);
      if (last && Date.now() - last < 5000) return json({ ok: false, error: '조금 천천히 보내 주세요' }, 429);
      await put(`${C}/doom_cheer_last/${d.id}/${dUser.did}.json${authQ}`, Date.now());
      await fetch(`${C}/doom_cheers/${d.id}.json${authQ}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ did: dUser.did, name: myName, team: pick, msg, at: Date.now() }) });
      return json({ ok: true });
    }
    if (action === 'predict') {
      const br = await bracketOf(d.id);
      const started = allMatches(br).some(e => e.m.at && e.m.at <= Date.now());
      if (started || d.status === 'running') return json({ ok: false, error: '첫 경기가 시작돼서 우승 팀 예측이 마감됐어요' }, 400);
      const ts = await teamsOf(d.id); const t = ts.find(x => x.id === body.teamId && (x.status || 'approved') === 'approved' && x.entry === 'confirmed');   // 최종 출전 확정 팀만
      if (!t) return json({ ok: false, error: '없는 팀이에요' }, 400);
      await put(`${C}/doom_predict/${d.id}/${dUser.did}.json${authQ}`, t.id);
      return json({ ok: true, teamId: t.id });
    }
    // lounge: 한 번에 읽기
    const [wallets, bets, cheers, picks, preds, br] = await Promise.all([
      rd(`${W}.json${authQ}`), rd(`${C}/doom_bets/${d.id}.json${authQ}`),
      rd(`${C}/doom_cheers/${d.id}.json${authQ}${authQ ? '&' : '?'}orderBy=%22%24key%22&limitToLast=80`),
      rd(`${C}/doom_cheer_pick/${d.id}.json${authQ}`), rd(`${C}/doom_predict/${d.id}.json${authQ}`), bracketOf(d.id),
    ]);
    const me = dUser ? String(dUser.did) : '';
    const wl = Object.entries(wallets || {}).filter(([, w]) => w).map(([did, w]) => ({ did, name: w.name, tag: w.tag || '', bal: Number(w.bal) || 0, won: w.won || 0, lost: w.lost || 0 }));
    // 부자 랭킹: 보유 금액 + 아직 정산 안 된 경기에 걸어 둔 금액
    const stakedBy = {};
    Object.values(bets || {}).forEach(bs => { if (!bs || bs._settled) return; Object.entries(bs).forEach(([did, v]) => { if (did !== '_settled' && v && (v.side === 'a' || v.side === 'b')) stakedBy[did] = (stakedBy[did] || 0) + (Number(v.amt) || 0); }); });
    const rank = wl.map(x => ({ name: x.name, cash: x.bal, staked: stakedBy[x.did] || 0, bal: x.bal + (stakedBy[x.did] || 0), me: x.did === me }))
      .sort((a, b) => b.bal - a.bal || b.cash - a.cash).slice(0, 5);
    const pools = {}, mById = {}; allMatches(br).forEach(e => { mById[e.m.id] = e.m; });
    Object.entries(bets || {}).forEach(([mid, bs]) => {
      let pa = 0, pb = 0, na = 0, nb = 0, mine = null;
      Object.entries(bs || {}).forEach(([did, v]) => { if (did === '_settled' || !v) return; if (v.side === 'a') { pa += v.amt; na++; } else if (v.side === 'b') { pb += v.amt; nb++; } if (did === me) mine = { side: v.side, amt: v.amt }; });
      const mm = mById[mid];
      // 🙈 비공개 경기 (결과 전 · 관리자 아니면): 총액 · 인원만
      if (mm && mm.hide && !mm.winner && !isMaster) pools[mid] = { hidden: true, T: pa + pb, n: na + nb, mine, settled: null };
      else pools[mid] = { pa, pb, na, nb, mine, settled: (bs || {})._settled || null, hide: !!(mm && mm.hide && !mm.winner) };
    });
    const myW = me && wallets && wallets[me] ? wallets[me] : null;
    let staked = 0; Object.values(pools).forEach(p => { if (p.mine && !p.settled) staked += p.mine.amt; });
    const tally = {}; Object.values(preds || {}).forEach(t => { if (t) tally[t] = (tally[t] || 0) + 1; });
    const started = allMatches(br).some(e => e.m.at && e.m.at <= Date.now());
    return json({ ok: true, linked: !!prof, user: dUser ? { did: dUser.did, name: dUser.name } : null, profile: prof ? { name: prof.riotName, tag: prof.riotTag || '' } : null,
      betStart: Math.round(Number(d.betStart) || 10000), wallet: myW ? { bal: Number(myW.bal) || 0, won: myW.won || 0, lost: myW.lost || 0, staked } : null,
      rank, pools, bracket: br, cheers: Object.values(cheers || {}).filter(Boolean).sort((a, b) => a.at - b.at).slice(-80).map(c => ({ name: c.name, team: c.team, msg: c.msg, at: c.at, me: c.did === me })),
      myCheer: (picks || {})[me] || null, cheerCount: (function () { const c = {}; Object.values(picks || {}).forEach(t => { if (t) c[t] = (c[t] || 0) + 1; }); return c; })(),
      predict: { mine: (preds || {})[me] || null, tally, total: Object.values(preds || {}).filter(Boolean).length, locked: started || d.status !== 'confirmed' },
      wallets: isMaster ? wl.sort((a, b) => b.bal - a.bal) : undefined, isMaster, isAdmin });
  }
  if (action === 'pool') {
    if (!dUser && !isAdmin) return json({ ok: false, error: '디스코드 로그인이 필요해요' }, 401);
    const [pool, tbl] = await Promise.all([loadPool(), table()]);
    return json({ ok: true, pool, table: tbl });
  }
  // 관리자: 디스코드 연동이 없는 소환사를 멸망전 소환사 목록에 직접 추가 (닉네임#태그 → 딥롤 puuid 는 화면에서 찾아서 보내요)
  if (action === 'pool-add') {
    if (!isAdmin) return json({ ok: false, error: '관리자만 추가할 수 있어요' }, 403);
    const name = String(body.name || '').trim().slice(0, 40), tag = String(body.tag || '').trim().replace(/^#/, '').slice(0, 10);
    const dl = String(body.dlPuuid || '').trim();
    if (!name || !tag) return json({ ok: false, error: '닉네임#태그를 입력해 주세요' }, 400);
    if (!/^[A-Za-z0-9_-]{3,100}$/.test(dl)) return json({ ok: false, error: '딥롤에서 소환사를 찾지 못했어요' }, 400);
    const pool0 = await loadPool();
    const same = pool0.find(p => p.dlPuuid === dl || (String(p.name).toLowerCase() === name.toLowerCase() && String(p.tag || '').toLowerCase() === tag.toLowerCase()));
    if (same) return json({ ok: true, member: same, existed: true });
    await put(`${C}/doom_extra_members/${dl}.json${authQ}`, { name, tag, at: Date.now() });
    const pool1 = await loadPool();
    return json({ ok: true, member: pool1.find(p => p.dlPuuid === dl) || { did: 'dl:' + dl, name, tag, dlPuuid: dl } });
  }
  // ── 멸망전 참가 신청서 (팀원 구하기) ──
  //   communities/{cid}/doom_apps/{doomId}/{did} = { did, name, tag, dlPuuid, dcName, avatar, tier(최고 티어), lanes[], comment, adv(어드밴티지), at, upAt }
  //   찜: communities/{cid}/doom_app_favs/{doomId}/{내 did}/{상대 did} = true (본인만 봐요)
  //   목록은 누구나 볼 수 있고, 라인별 점수(어드밴티지 빼기 전)는 서버 점수표로 계산해서 같이 줘요
  if (action === 'apps-list') {
    const d = await doomOf(body.doomId);
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const [apps, tbl, favs] = await Promise.all([rd(`${C}/doom_apps/${d.id}.json${authQ}`), table(), dUser ? rd(`${C}/doom_app_favs/${d.id}/${dUser.did}.json${authQ}`) : null]);
    const list = Object.values(apps || {}).filter(a => a && a.did).map(a => {
      const ti = _dmParseTier(a.tier), scores = {};
      _DM_LANES.forEach(l => { scores[l] = _dmScore(tbl, ti, l); });
      return Object.assign({}, a, { tier: ti ? _dmTierLabel(ti) : String(a.tier || ''), scores });
    }).sort((x, y) => (y.upAt || y.at || 0) - (x.upAt || x.at || 0));
    return json({ ok: true, apps: list, favs: Object.keys(favs || {}) });
  }
  if (action === 'app-save' || action === 'app-delete' || action === 'app-fav') {
    const d = await doomOf(body.doomId);
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const P = `${C}/doom_apps/${d.id}`;
    // 신청서 키: 디스코드 ID 또는 디스코드 연동 없는 소환사(dl:딥롤puuid · 관리자 등록)
    const keyOk = (v) => /^[0-9]{5,25}$/.test(v) || /^dl:[A-Za-z0-9_-]{3,100}$/.test(v);
    const keyOf = (v) => String(v).replace(/[.#$\[\]\/]/g, '_');
    // 관리자는 다른 사람 신청서도 지울 수 있어요
    if (action === 'app-delete' && isAdmin && body.did && String(body.did) !== String(dUser && dUser.did)) {
      if (!keyOk(String(body.did))) return json({ ok: false, error: '잘못된 신청서예요' }, 400);
      await put(`${P}/${keyOf(body.did)}.json${authQ}`, null);
      return json({ ok: true });
    }
    // 관리자가 다른 소환사를 신청자로 등록 · 수정 (참가 조건 동의 확인은 생략)
    const proxy = action === 'app-save' && isAdmin && body.forDid && String(body.forDid) !== String(dUser && dUser.did);
    if (!dUser && !proxy) return json({ ok: false, error: '디스코드 로그인이 필요해요' }, 401);
    if (action === 'app-fav') {
      const t = String(body.did || '');
      if (!keyOk(t) || t === String(dUser.did)) return json({ ok: false, error: '찜할 수 없는 사람이에요' }, 400);
      await put(`${C}/doom_app_favs/${d.id}/${dUser.did}/${keyOf(t)}.json${authQ}`, body.on ? true : null);
      return json({ ok: true });
    }
    if (action === 'app-delete') { await put(`${P}/${dUser.did}.json${authQ}`, null); return json({ ok: true }); }
    if (d.status === 'ended') return json({ ok: false, error: '끝난 멸망전이에요' }, 400);
    // 신청자: 본인(디스코드 프로필) 또는 관리자가 고른 소환사(커뮤니티 소환사 목록)
    let who;
    if (proxy) {
      const fd = String(body.forDid);
      if (!keyOk(fd)) return json({ ok: false, error: '잘못된 소환사예요' }, 400);
      const p = (await loadPool()).find(x => String(x.did) === fd);
      if (!p) return json({ ok: false, error: '커뮤니티에 등록된 소환사가 아니에요' }, 400);
      who = { did: fd, name: p.name, tag: p.tag || '', dlPuuid: p.dlPuuid || null, dcName: p.discordName || '', avatar: null };
    } else {
      const prof = await rd(`${C}/discord_profiles/${dUser.did}.json${authQ}`);
      if (!prof || !prof.riotName) return json({ ok: false, error: '디스코드에서 소환사 계정을 먼저 등록해 주세요 (/룽봇 소환사등록)' }, 400);
      who = { did: String(dUser.did), name: prof.riotName, tag: prof.riotTag || '', dlPuuid: prof.dlPuuid || null, dcName: String(prof.discordName || dUser.name || ''), avatar: dUser.av ? `https://cdn.discordapp.com/avatars/${dUser.did}/${dUser.av}.png` : null };
    }
    // 참가 조건 동의: 조항마다 모두 확인해야 신청돼요 (관리자 대신 등록은 생략)
    const terms = (Array.isArray(d.appTerms) ? d.appTerms : []).filter(Boolean);
    if (!proxy && terms.length) {
      const ag = Array.isArray(body.agreed) ? body.agreed : [];
      if (ag.length !== terms.length || !ag.every(v => v === true)) return json({ ok: false, error: '참가 조건을 모두 확인해 주세요' }, 400);
    }
    const ti = _dmParseTier(body.tier);
    if (!ti) return json({ ok: false, error: '최고 티어를 골라 주세요' }, 400);
    const lanes = _DM_LANES.filter(l => Array.isArray(body.lanes) && body.lanes.indexOf(l) >= 0);
    if (!lanes.length) return json({ ok: false, error: '희망 라인을 하나 이상 골라 주세요' }, 400);
    // 어드밴티지: 라인 점수에서 빼요 · 마이너스면 패널티(점수가 올라가요) · -50 ~ 50
    let adv = Number(body.adv); if (!isFinite(adv)) adv = 0;
    adv = Math.max(-50, Math.min(50, Math.round(adv * 100) / 100));
    const prev = await rd(`${P}/${keyOf(who.did)}.json${authQ}`);
    const a = {
      did: who.did, name: String(who.name).slice(0, 40), tag: String(who.tag || '').slice(0, 10), dlPuuid: who.dlPuuid,
      dcName: String(who.dcName || '').slice(0, 40), avatar: who.avatar || (prev && prev.avatar) || null,
      tier: _dmTierLabel(ti), lanes, comment: String(body.comment || '').trim().slice(0, 300), adv,
      agreedTerms: proxy ? ((prev && prev.agreedTerms) || null) : (terms.length ? terms : null), agreedAt: proxy ? ((prev && prev.agreedAt) || null) : (terms.length ? Date.now() : null),
      byAdmin: proxy ? true : ((prev && prev.byAdmin && !dUser) || null),
      at: (prev && prev.at) || Date.now(), upAt: Date.now(),
    };
    await put(`${P}/${keyOf(who.did)}.json${authQ}`, a);
    return json({ ok: true, app: a });
  }
  // 현재 솔랭 티어 불러오기 (임시 · 최고티어가 없는 사람용, 한 번에 5명까지)
  if (action === 'refresh-cur') {
    if (!dUser && !isAdmin) return json({ ok: false, error: '디스코드 로그인이 필요해요' }, 401);
    const key = env.RIOT_API_KEY;
    const ids = (Array.isArray(body.riotPuuids) ? body.riotPuuids : []).filter(x => typeof x === 'string' && x.length > 20).slice(0, 5);
    const out = {};
    for (const rp of ids) {
      try {
        const r = await fetch(`https://kr.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(rp)}`, { headers: { 'X-Riot-Token': key } });
        if (!r.ok) continue;
        const es = await r.json(), so = (es || []).find(e => e.queueType === 'RANKED_SOLO_5x5');
        const v = so ? { tier: so.tier + ' ' + so.rank, lp: so.leaguePoints, at: Date.now() } : { tier: 'UNRANKED', lp: 0, at: Date.now() };
        out[rp] = v;
        await put(`${C}/doom_tier_cache/${rp.replace(/[.#$\[\]\/]/g, '_')}.json${authQ}`, v);
      } catch (e) {}
    }
    return json({ ok: true, updated: out });
  }

  // 티어 정보가 없는 멤버: 딥롤에서 최고티어(없으면 현재 티어)를 불러와 저장 (doom_tier_cache_dl/{딥롤 puuid})
  if (action === 'refresh-dl') {
    if (!dUser && !isAdmin) return json({ ok: false, error: '디스코드 로그인이 필요해요' }, 401);
    const dls = (Array.isArray(body.dls) ? body.dls : []).map(String).filter(x => x && x.length <= 200 && !/[.#$\[\]\/]/.test(x)).slice(0, 8);
    const tbl = await table(), out = {}, patch = {};
    const D = ['', 'I', 'II', 'III', 'IV'], NODIV = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];
    await Promise.all(dls.map(async (dl) => {
      let v = null;
      try {
        const r = await fetch(`https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?platform_id=KR&summoner_id=&puu_id=${encodeURIComponent(dl)}`,
          { headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.deeplol.gg/', 'Accept': 'application/json' } });
        if (r.ok) {
          const j = await r.json(), so = j && j.season_tier_info_dict && j.season_tier_info_dict.ranked_solo_5x5;
          if (so && so.high_tier) v = { tier: String(so.high_tier), lp: +so.high_lp || 0, src: 'peak' };
          else if (so && so.tier) { const t = String(so.tier).toUpperCase(); v = { tier: NODIV.indexOf(t) >= 0 ? t : t + (so.division ? ' ' + (D[so.division] || so.division) : ''), lp: +so.league_points || 0, src: 'cur' }; }
        }
      } catch (e) {}
      const rec = v ? Object.assign(v, { at: Date.now() }) : { tier: 'UNRANKED', lp: 0, src: 'none', at: Date.now() };
      patch[dl] = rec;
      const ti = v ? _dmParseTier(v) : null, scores = {};
      _DM_LANES.forEach(l => { scores[l] = _dmScore(tbl, ti, l); });
      out[dl] = { tier: ti ? _dmTierLabel(ti) : '', src: ti ? (v.src === 'cur' ? 'cur' : 'peak') : null, scores };
    }));
    if (Object.keys(patch).length) { try { await fetch(`${C}/doom_tier_cache_dl.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }); } catch (e) {} }
    return json({ ok: true, updated: out });
  }

  // ── 관리자: 디스코드 역할 · 포럼 채널 목록 / 멸망전 저장 · 삭제 ──
  if (action === 'admin-meta') {
    if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
    const gid = await guildId();
    if (!gid || !BOT) return json({ ok: false, error: '커뮤니티에 디스코드 서버가 연결돼 있지 않아요' }, 400);
    const [rr, cr] = await Promise.all([
      fetch(`https://discord.com/api/v10/guilds/${gid}/roles`, { headers: { Authorization: 'Bot ' + BOT } }),
      fetch(`https://discord.com/api/v10/guilds/${gid}/channels`, { headers: { Authorization: 'Bot ' + BOT } }),
    ]);
    const roles = rr.ok ? (await rr.json()).filter(r => r.name !== '@everyone' && !r.managed).sort((a, b) => b.position - a.position).map(r => ({ id: r.id, name: r.name, color: r.color })) : [];
    const allCh = cr.ok ? await cr.json() : [];
    const chans = allCh.filter(c => c.type === 15).sort((a, b) => a.position - b.position).map(c => ({ id: c.id, name: c.name }));
    const texts = allCh.filter(c => c.type === 0).sort((a, b) => a.position - b.position).map(c => ({ id: c.id, name: c.name }));
    const cats = allCh.filter(c => c.type === 4).sort((a, b) => a.position - b.position).map(c => ({ id: c.id, name: c.name }));
    return json({ ok: true, roles, channels: chans, texts, cats });
  }
  if (action === 'save') {
    if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
    const x = body.doom || {};
    const name = String(x.name || '').trim().slice(0, 40);
    if (!name) return json({ ok: false, error: '멸망전 이름을 입력해 주세요' }, 400);
    const prev = x.id && idOk(x.id) ? await doomOf(x.id) : null;
    const id = prev ? prev.id : 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const dt = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '';
    const d = Object.assign({}, prev || {}, {
      id, name, desc: String(x.desc || '').slice(0, 500), startDate: dt(x.startDate), endDate: dt(x.endDate),
      status: ['ready', 'open', 'confirmed', 'running', 'ended'].indexOf(x.status) >= 0 ? x.status : 'open',
      betStart: Math.max(0, Math.min(1e9, Math.round(Number(x.betStart)) || 10000)),   // 관전 라운지 배팅 시작 자금
      roleIds: (Array.isArray(x.roleIds) ? x.roleIds : []).map(String).filter(v => /^\d{5,25}$/.test(v)).slice(0, 10),
      roleNames: (Array.isArray(x.roleNames) ? x.roleNames : []).map(v => String(v).slice(0, 40)).slice(0, 10),
      scrimRoleIds: (Array.isArray(x.scrimRoleIds) ? x.scrimRoleIds : []).map(String).filter(v => /^\d{5,25}$/.test(v)).slice(0, 20),
      scrimRoleNames: (Array.isArray(x.scrimRoleNames) ? x.scrimRoleNames : []).map(v => String(v).slice(0, 40)).slice(0, 20),
      scrimChannelId: /^\d{5,25}$/.test(String(x.scrimChannelId || '')) ? String(x.scrimChannelId) : '',
      scrimChannelName: String(x.scrimChannelName || '').slice(0, 60),
      matchChannelId: /^\d{5,25}$/.test(String(x.matchChannelId || '')) ? String(x.matchChannelId) : '',
      matchChannelName: String(x.matchChannelName || '').slice(0, 60),
      voiceCategoryId: /^\d{5,25}$/.test(String(x.voiceCategoryId || '')) ? String(x.voiceCategoryId) : '',   // 팀 음성 채팅방을 만들 카테고리
      voiceCategoryName: String(x.voiceCategoryName || '').slice(0, 60),
      voiceAdminRoleIds: (Array.isArray(x.voiceAdminRoleIds) ? x.voiceAdminRoleIds : []).map(String).filter(v => /^\d{5,25}$/.test(v)).slice(0, 20),   // 모든 팀방에 들어갈 수 있는 관리자 역할
      voiceAdminRoleNames: (Array.isArray(x.voiceAdminRoleNames) ? x.voiceAdminRoleNames : []).map(v => String(v).slice(0, 40)).slice(0, 20),
      scrimVoiceCategoryId: /^\d{5,25}$/.test(String(x.scrimVoiceCategoryId || '')) ? String(x.scrimVoiceCategoryId) : '',   // 스크림 방(음성 3개)을 만들 카테고리
      scrimVoiceCategoryName: String(x.scrimVoiceCategoryName || '').slice(0, 60),
      entryTerms: String(x.entryTerms || '').slice(0, 4000),   // 최종 출전 확정 주의사항 · 조건
      appTerms: (Array.isArray(x.appTerms) ? x.appTerms : []).map(v => String(v || '').trim().slice(0, 300)).filter(Boolean).slice(0, 20),   // 참가 신청서 동의 조항 (조항마다 "참가 조건에 해당합니다" 확인)
      lineupSlots: Math.max(0, Math.min(64, parseInt(x.lineupSlots, 10) || 0)),   // 최종 라인업 전체 팀 수 (빈 자리는 ? 로 보여요)
      createdAt: prev ? prev.createdAt : Date.now(), updatedAt: Date.now(),
    });
    await put(`${C}/dooms/${id}.json${authQ}`, d);
    return json({ ok: true, doom: d });
  }
  // 대회 안내 (관리자): 일정 · 상금 · 참가 조건 · 후원 목록
  if (action === 'info-save') {
    if (!isAdmin) return json({ ok: false, error: '관리자만 대회 안내를 수정할 수 있어요' }, 403);
    const d = body.doomId && idOk(String(body.doomId)) ? await doomOf(body.doomId) : null;
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const x = body.info || {};
    const s = (v, n) => String(v == null ? '' : v).replace(/\r/g, '').trim().slice(0, n);
    const L = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(Boolean);
    const info = {
      schedule: L(x.schedule).slice(0, 40).map(r => ({ when: s(r.when, 60), what: s(r.what, 60), note: s(r.note, 160), main: !!r.main })).filter(r => r.when || r.what),
      mainTime: s(x.mainTime, 30),
      scheduleNote: s(x.scheduleNote, 400),
      prizes: L(x.prizes).slice(0, 12).map(r => ({ rank: [0, 1, 2, 3].indexOf(Number(r.rank)) >= 0 ? Number(r.rank) : 0, label: s(r.label, 30), amount: s(r.amount, 40), note: s(r.note, 100) })).filter(r => r.label || r.amount),
      prizeNote: s(x.prizeNote, 160),
      rules: L(x.rules).slice(0, 30).map(r => s(typeof r === 'object' ? r.text : r, 240)).filter(Boolean),
      sponsors: L(x.sponsors).slice(0, 80).map(r => ({ target: s(r.target, 30), item: s(r.item, 100), cond: s(r.cond, 100), by: s(r.by, 30), anon: !!r.anon })).filter(r => r.item),
      sponsorNote: s(x.sponsorNote, 240),
      updatedAt: Date.now(),
    };
    await put(`${C}/dooms/${d.id}/info.json${authQ}`, info);
    return json({ ok: true, info });
  }
  // 후원 배너 (멸망전마다 · 마스터 전용): GitHub doom_banners 폴더 이미지 + 링크
  // 링크 미리보기(OG) 이미지 (관리자): GitHub doom_og 폴더 이미지
  if (action === 'og-save') {
    if (!isAdmin) return json({ ok: false, error: '관리자만 링크 미리보기를 설정할 수 있어요' }, 403);
    const d = body.doomId && idOk(String(body.doomId)) ? await doomOf(body.doomId) : null;
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const OGI = /^https:\/\/raw\.githubusercontent\.com\/rdc6087940\/lolket\/main\/lolket\/image%20asset\/doom_og\/[^?#\s]+$/;
    const img = String(body.ogImage || '').trim();
    if (img && !OGI.test(img)) return json({ ok: false, error: 'GitHub doom_og 폴더의 이미지만 쓸 수 있어요' }, 400);
    await put(`${C}/dooms/${d.id}/ogImage.json${authQ}`, img || null);
    return json({ ok: true, ogImage: img || null });
  }
  // 유튜브 홍보 대기 화면 (관리자): 멸망전마다 · 그 멸망전의 모든 스크림 공용 (dooms/{id}/ovAd = [{ url, msg }] · 최대 8개)
  if (action === 'ad-save') {
    if (!isAdmin) return json({ ok: false, error: '관리자만 유튜브 홍보 링크를 바꿀 수 있어요' }, 403);
    const d = body.doomId && idOk(String(body.doomId)) ? await doomOf(body.doomId) : null;
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const list = (Array.isArray(body.ad) ? body.ad : []).slice(0, 8).map(x => { const p = _ytParse(x && x.url); return p ? { url: p.url, msg: String((x && x.msg) == null ? '' : x.msg).trim().slice(0, 200) } : null; }).filter(Boolean);
    await put(`${C}/dooms/${d.id}/ovAd.json${authQ}`, list.length ? list : null);
    return json({ ok: true, ad: list });
  }
  // 팀 로고 (관리자): GitHub doom_logos 폴더 이미지 · 최종 라인업에 보여요
  if (action === 'team-logo') {
    if (!isAdmin) return json({ ok: false, error: '관리자만 팀 로고를 설정할 수 있어요' }, 403);
    const d = body.doomId && idOk(String(body.doomId)) ? await doomOf(body.doomId) : null;
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const tid = String(body.teamId || '');
    if (!idOk(tid)) return json({ ok: false, error: '팀을 골라 주세요' }, 400);
    const t = await rd(`${C}/doom_teams/${d.id}/${tid}.json${authQ}`);
    if (!t) return json({ ok: false, error: '없는 팀이에요' }, 404);
    const LGI = /^https:\/\/raw\.githubusercontent\.com\/rdc6087940\/lolket\/main\/lolket\/image%20asset\/doom_logos\/[^?#\s]+$/;
    const img = String(body.logo || '').trim();
    if (img && !LGI.test(img)) return json({ ok: false, error: 'GitHub doom_logos 폴더의 이미지만 쓸 수 있어요' }, 400);
    await put(`${C}/doom_teams/${d.id}/${tid}/logo.json${authQ}`, img || null);
    return json({ ok: true, logo: img || null });
  }
  if (action === 'banners-save') {
    if (!isMaster) return json({ ok: false, error: '마스터 관리자만 배너를 설정할 수 있어요' }, 403);
    const d = body.doomId && idOk(String(body.doomId)) ? await doomOf(body.doomId) : null;
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const IMG = /^https:\/\/raw\.githubusercontent\.com\/rdc6087940\/lolket\/main\/lolket\/image%20asset\/doom_banners\/[^?#]+$/;
    const banners = (Array.isArray(body.banners) ? body.banners : []).slice(0, 30).map(b => ({
      img: String(b && b.img || ''), name: String(b && b.name || '').slice(0, 80),
      link: /^https?:\/\/[^\s]+$/.test(String(b && b.link || '').trim()) ? String(b.link).trim().slice(0, 500) : '',
    })).filter(b => IMG.test(b.img));
    await put(`${C}/dooms/${d.id}/banners.json${authQ}`, banners.length ? banners : null);
    return json({ ok: true, banners });
  }
  if (action === 'delete') {
    if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
    if (!idOk(body.doomId)) return json({ ok: false, error: 'bad id' }, 400);
    await Promise.all([put(`${C}/dooms/${body.doomId}.json${authQ}`, null), put(`${C}/doom_teams/${body.doomId}.json${authQ}`, null)]);
    return json({ ok: true });
  }

  // ── 팀 개설 · 수정 · 삭제 ──
  // ── 최종 출전 확정: 팀장 요청(주의사항 동의) → 관리자 승인 / 반려 / 취소 ──
  if (action === 'entry-request' || action === 'entry-review') {
    const d = await doomOf(body.doomId);
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const tid = String((body.team && body.team.id) || '');
    const t = idOk(tid) ? await rd(`${C}/doom_teams/${d.id}/${tid}.json${authQ}`) : null;
    if (!t) return json({ ok: false, error: '없는 팀이에요' }, 404);
    const P = `${C}/doom_teams/${d.id}/${t.id}`;
    const patch = (v) => fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) });
    if (action === 'entry-request') {
      if (!dUser || !_dmIsCap(t, dUser.did)) return json({ ok: false, error: '팀장만 요청할 수 있어요' }, 403);
      if ((t.status || 'approved') !== 'approved') return json({ ok: false, error: '수락된 팀만 출전 확정을 요청할 수 있어요' }, 400);
      if (d.status === 'ended') return json({ ok: false, error: '끝난 멸망전이에요' }, 400);
      if (t.entry === 'confirmed') return json({ ok: false, error: '이미 최종 출전이 확정된 팀이에요' }, 400);
      if (body.agree !== true) return json({ ok: false, error: '주의사항에 동의해 주세요' }, 400);
      await patch({ entry: 'requested', entryReqAt: Date.now(), entryNote: null });
      return json({ ok: true });
    }
    if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
    const dec = body.decision;
    if (dec === 'approve') await patch({ entry: 'confirmed', entryAt: Date.now(), entryNote: null });
    else if (dec === 'reject') await patch({ entry: null, entryNote: String(body.reason || '').trim().slice(0, 300) || null });
    else if (dec === 'revoke') await patch({ entry: null, entryAt: null, entryNote: null });
    else return json({ ok: false, error: 'bad decision' }, 400);
    let dm = false;
    for (const cp of (dec !== 'revoke' && BOT ? _dmCaps(t).filter(c => /^\d+$/.test(c.did)) : [])) {
      dm = (await _scDm(env, cp.did, dec === 'approve'
        ? `🏆 **${d.name}** — **${t.name}** 팀의 **최종 출전이 확정**됐어요!`
        : `❌ **${d.name}** — **${t.name}** 팀의 최종 출전 확정 요청이 반려됐어요.` + (body.reason ? `\n📝 사유: ${String(body.reason).slice(0, 300)}` : '') + `\n조건을 확인한 뒤 다시 요청할 수 있어요.`)) || dm;
    }
    return json({ ok: true, dm });
  }
  if (action === 'team-save' || action === 'team-delete' || action === 'team-review' || action === 'team-role' || action === 'team-voice' || action === 'team-transfer' || action === 'team-caps') {
    if (!dUser && !isAdmin) return json({ ok: false, error: '디스코드 로그인이 필요해요' }, 401);
    const d = await doomOf(body.doomId);
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    if (d.status === 'ended' && !isAdmin) return json({ ok: false, error: '끝난 멸망전이에요' }, 400);
    const teams = await teamsOf(d.id);
    const t = body.team || {};
    const prev = t.id ? teams.find(x => x.id === t.id) : null;
    if (t.id && !prev) return json({ ok: false, error: '없는 팀이에요' }, 404);
    const isCaptain = !!(prev && dUser && _dmIsCap(prev, dUser.did));
    const stOf = (x) => x.status || 'approved';
    // 수락된 팀의 팀장에게 "스크림 개설 가능 역할"을 디스코드에서 붙이거나 빼요
    //   봇에 "역할 관리" 권한이 있고, 서버 역할 목록에서 봇 역할이 그 역할보다 위에 있어야 해요
    const capRoles = async (team, add, didArg) => {
      const rids = (Array.isArray(d.scrimRoleIds) ? d.scrimRoleIds : Object.values(d.scrimRoleIds || {})).map(String).filter(v => /^\d{5,25}$/.test(v));
      const did = String(didArg || (team && team.captain && team.captain.did) || '');
      if (!rids.length) return { skip: 'norole' };
      if (!BOT || !/^\d{5,25}$/.test(did)) return { skip: 'nodc' };
      const gid = await guildId(); if (!gid) return { skip: 'noguild' };
      let keep = [];
      if (!add) {
        // 다른 멸망전에서 같은 역할로 아직 수락된 팀의 팀장이면 그 역할은 빼지 않아요
        try {
          const [allT, allD] = await Promise.all([rd(`${C}/doom_teams.json${authQ}`), rd(`${C}/dooms.json${authQ}`)]);
          Object.entries(allT || {}).forEach(([did2, ts]) => {
            if (did2 === d.id) return;
            const dd = (allD || {})[did2]; if (!dd || dd.status === 'ended') return;
            const still = Object.values(ts || {}).some(x => x && (x.status || 'approved') === 'approved' && _dmIsCap(x, did));
            if (still) keep = keep.concat((Array.isArray(dd.scrimRoleIds) ? dd.scrimRoleIds : Object.values(dd.scrimRoleIds || {})).map(String));
          });
        } catch (e) {}
        // 같은 멸망전에서 다른 수락된 팀의 팀장도 겸하고 있으면 빼지 않아요
        if (teams.some(x => x && x.id !== team.id && stOf(x) === 'approved' && _dmIsCap(x, did))) keep = keep.concat(rids);
      }
      const targets = rids.filter(r => keep.indexOf(r) < 0);
      let why = '';
      const res = await Promise.all(targets.map(rid => fetch(`https://discord.com/api/v10/guilds/${gid}/members/${did}/roles/${rid}`, {
        method: add ? 'PUT' : 'DELETE', headers: { Authorization: 'Bot ' + BOT, 'X-Audit-Log-Reason': encodeURIComponent('멸망전 ' + d.name + ' · ' + (team.name || '') + ' 팀 ' + (add ? '수락' : '삭제')) },
      }).then(async r => {
        if (r.ok) return true;
        // 실패 이유 (디스코드 오류 코드)
        let code = 0; try { code = (await r.json()).code || 0; } catch (e) {}
        why = why || (code === 50013 ? 'perm' : code === 10007 ? 'member' : code === 10011 ? 'role' : 'etc:' + r.status + (code ? '/' + code : ''));
        return false;
      }).catch(() => false)));
      const names = (Array.isArray(d.scrimRoleNames) ? d.scrimRoleNames : Object.values(d.scrimRoleNames || {}));
      return { done: res.filter(Boolean).length, fail: res.filter(x => !x).length, kept: rids.length - targets.length, names, why };
    };
    // 팀의 모든 팀장(대표 + 추가)에게 역할 붙이기/빼기 → 결과 하나로 합쳐요
    const capRolesAll = async (team, add) => {
      const cs = _dmCaps(team); if (!cs.length) return capRoles(team, add);
      const rs = []; for (const c of cs) rs.push(await capRoles(team, add, c.did).catch(() => null));
      const ok = rs.filter(Boolean);
      if (!ok.length) return null;
      if (ok.every(x => x.skip)) return ok[0];
      const a = ok.filter(x => !x.skip);
      return { done: a.reduce((n, x) => n + (x.done || 0), 0), fail: a.reduce((n, x) => n + (x.fail || 0), 0), kept: a.reduce((n, x) => n + (x.kept || 0), 0), names: a[0].names, why: (a.find(x => x.why) || {}).why || '', people: cs.length, nodc: ok.filter(x => x.skip === 'nodc').length };
    };
    // 관리자: 팀장 더 지정하기 · 빼기 (대표 팀장 말고) — 디스코드 연동된 팀원 중에서 · 수락된 팀이면 스크림 개설 역할도 같이
    if (action === 'team-caps') {
      if (!isAdmin) return json({ ok: false, error: '관리자만 팀장을 지정할 수 있어요' }, 403);
      if (!prev) return json({ ok: false, error: '없는 팀이에요' }, 404);
      const to = String(body.did || '');
      if (!/^\d{5,25}$/.test(to)) return json({ ok: false, error: '디스코드 연동된 사람만 팀장이 될 수 있어요' }, 400);
      if (prev.captain && String(prev.captain.did) === to) return json({ ok: false, error: '대표 팀장이에요 · 대표 팀장은 "팀장 넘기기"로 바꿔 주세요' }, 400);
      const co = Object.assign({}, prev.coCaptains || {});
      let role = null;
      if (body.on) {
        if (co[to]) return json({ ok: false, error: '이미 이 팀의 팀장이에요' }, 400);
        if (Object.keys(co).length >= 9) return json({ ok: false, error: '팀장은 대표 포함 10명까지 지정할 수 있어요' }, 400);
        const mem = Object.values(prev.members || {}).find(m => m && String(m.did) === to);
        const prof = await rd(`${C}/discord_profiles/${to}.json${authQ}`);
        if (!mem && !prof) return json({ ok: false, error: '디스코드 연동된 팀원 중에서 골라 주세요' }, 400);
        co[to] = { did: to, name: String((prof && prof.riotName) || (mem && mem.name) || body.name || '팀장').slice(0, 40), at: Date.now() };
      } else {
        if (!co[to]) return json({ ok: false, error: '이 팀의 추가 팀장이 아니에요' }, 400);
        delete co[to];
      }
      const team = Object.assign({}, prev, { coCaptains: Object.keys(co).length ? co : null, updatedAt: Date.now() });
      await fetch(`${C}/doom_teams/${d.id}/${prev.id}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ coCaptains: team.coCaptains, updatedAt: team.updatedAt }) });
      const ti = teams.findIndex(x => x.id === prev.id); if (ti >= 0) teams[ti] = team;   // 역할 회수 판단은 바뀐 팀 기준
      if (stOf(prev) === 'approved') { try { role = await capRoles(team, !!body.on, to); } catch (e) { role = { error: e.message }; } }
      return json({ ok: true, team, role });
    }
    // 팀장 넘기기 (팀장 또는 관리자): 디스코드 연동된 팀원에게 · 수락된 팀이면 스크림 개설 역할도 옮겨요
    //   이 팀이 연 스크림 · 신청한 스크림의 팀장 정보도 새 팀장으로 바꿔요
    if (action === 'team-transfer') {
      if (!prev) return json({ ok: false, error: '없는 팀이에요' }, 404);
      if (!isAdmin && !isCaptain) return json({ ok: false, error: '팀장 또는 관리자만 팀장을 넘길 수 있어요' }, 403);
      const to = String(body.toDid || '');
      const mem = Object.values(prev.members || {}).find(m => m && String(m.did) === to);
      if (!mem) return json({ ok: false, error: '이 팀의 팀원 중에서 골라 주세요' }, 400);
      if (!/^\d{5,25}$/.test(to) || mem.dc === false) return json({ ok: false, error: '디스코드 연동된 팀원에게만 넘길 수 있어요' }, 400);
      if (prev.captain && String(prev.captain.did) === to) return json({ ok: false, error: '이미 이 팀의 팀장이에요' }, 400);
      const prof = await rd(`${C}/discord_profiles/${to}.json${authQ}`);
      const newCap = { did: to, name: (prof && prof.riotName) || mem.name || '팀장' };
      const co2 = Object.assign({}, prev.coCaptains || {}); delete co2[to];   // 추가 팀장이 대표가 되면 추가 목록에서 빼요
      const oldTeam = prev, newTeam = Object.assign({}, prev, { captain: newCap, coCaptains: Object.keys(co2).length ? co2 : null, updatedAt: Date.now() });
      await fetch(`${C}/doom_teams/${d.id}/${prev.id}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ captain: newCap, coCaptains: newTeam.coCaptains, updatedAt: newTeam.updatedAt }) });
      { const ti = teams.findIndex(x => x.id === prev.id); if (ti >= 0) teams[ti] = newTeam; }
      // 스크림의 팀장 정보 (끝난 스크림은 그대로)
      try {
        const SPx = `${C}/doom_scrims/${d.id}`;
        const all = await rd(`${SPx}.json${authQ}`) || {};
        const ups = {};
        Object.values(all).forEach(sc => {
          if (!sc || !sc.id || sc.status === 'ended') return;
          if (sc.teamId === prev.id) ups[`${sc.id}/captain`] = newCap;
          if (sc.match && sc.match.teamId === prev.id) ups[`${sc.id}/match/captain`] = newCap;
          if (sc.apps && sc.apps.teams && sc.apps.teams[prev.id]) ups[`${sc.id}/apps/teams/${prev.id}/captain`] = newCap;
        });
        if (Object.keys(ups).length) await fetch(`${SPx}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ups) });
      } catch (e) {}
      // 디스코드 스크림 개설 역할: 새 팀장에게 붙이고 · 전 팀장은 (다른 팀 팀장을 겸하지 않으면) 빼요
      let role = null;
      if (stOf(prev) === 'approved') {
        try { const add = await capRoles(newTeam, true, to), rm = await capRoles(oldTeam, false, prev.captain && prev.captain.did); role = { add, rm }; } catch (e) { role = { error: e.message }; }
      }
      return json({ ok: true, team: newTeam, role });
    }
    // 관리자: 수락된 팀의 팀장에게 역할 다시 부여 (봇 권한 · 역할 순서를 고친 뒤 재시도용)
    // 팀 음성 채팅방: 설정한 카테고리 안에 팀원만 들어갈 수 있는 음성 채널을 만들거나(이미 있으면 권한을 다시 맞춰요)
    if (action === 'team-voice') {
      if (!prev) return json({ ok: false, error: '없는 팀이에요' }, 404);
      if (!isAdmin && !isCaptain) return json({ ok: false, error: '관리자 또는 그 팀 팀장만 만들 수 있어요' }, 403);
      if (stOf(prev) !== 'approved') return json({ ok: false, error: '수락된 팀만 음성 채팅방을 만들 수 있어요' }, 400);
      if (!BOT) return json({ ok: false, error: '디스코드 봇이 설정돼 있지 않아요' }, 400);
      if (!d.voiceCategoryId) return json({ ok: false, error: '멸망전 설정에서 "팀 음성 채팅방 카테고리"를 먼저 골라 달라고 관리자에게 알려 주세요' }, 400);
      const gid = await guildId(); if (!gid) return json({ ok: false, error: '커뮤니티에 디스코드 서버가 연결돼 있지 않아요' }, 400);
      const H = { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' };
      // 팀원 (+ 멤버가 아닌 팀장) 중 디스코드 연동된 사람만 권한을 줄 수 있어요
      const people = [], seen = {};
      _DM_LANES.forEach(l => { const m = prev.members && prev.members[l]; if (m) people.push({ did: String(m.did || ''), name: m.name + (m.tag ? '#' + m.tag : ''), lane: l }); });
      _dmCaps(prev).forEach(c => { if (!people.some(p => p.did === c.did)) people.push({ did: c.did, name: c.name || '팀장', lane: 'cap' }); });   // 멤버가 아닌 팀장들도
      const ok = [], missing = [];
      for (const p of people) {
        if (seen[p.did]) continue; seen[p.did] = 1;
        if (!/^\d{5,25}$/.test(p.did)) { missing.push({ name: p.name, why: 'nodc' }); continue; }
        const r = await fetch(`https://discord.com/api/v10/guilds/${gid}/members/${p.did}`, { headers: H }).catch(() => null);
        if (r && r.ok) ok.push(p); else missing.push({ name: p.name, why: r && r.status === 404 ? 'left' : 'nodc' });
      }
      const ALLOW = String((1 << 10) | (1 << 20) | (1 << 21) | (1 << 9) | (1 << 25));   // 채널 보기 · 연결 · 말하기 · 화면 공유 · 음성 감지
      const BOT_ALLOW = String((1 << 10) | (1 << 20) | (1 << 4));                        // 봇: 보기 · 연결 · 채널 관리 (나중에 지우고 고치려고)
      const appId = String(env.DISCORD_APP_ID || '1500717088984010883');
      // 모든 사람: 채널은 보이지만 들어갈 수는 없어요 · 팀원(+팀장)과 멸망전 설정의 관리자 역할만 들어갈 수 있어요
      const adminRoles = (Array.isArray(d.voiceAdminRoleIds) ? d.voiceAdminRoleIds : Object.values(d.voiceAdminRoleIds || {})).map(String).filter(v => /^\d{5,25}$/.test(v) && v !== String(gid));
      const ow = [{ id: gid, type: 0, allow: String(1 << 10), deny: String(1 << 20) }, { id: appId, type: 1, allow: BOT_ALLOW, deny: '0' }]
        .concat(adminRoles.map(rid => ({ id: rid, type: 0, allow: ALLOW, deny: '0' })))
        .concat(ok.map(p => ({ id: p.did, type: 1, allow: ALLOW, deny: '0' })));
      const chName = ('🔊 ' + String(prev.name || '팀')).slice(0, 90);
      let ch = null, created = false;
      if (prev.voice && prev.voice.id) {
        const r = await fetch(`https://discord.com/api/v10/channels/${prev.voice.id}`, { method: 'PATCH', headers: H, body: JSON.stringify({ name: chName, permission_overwrites: ow, parent_id: d.voiceCategoryId }) }).catch(() => null);
        if (r && r.ok) ch = await r.json();
        else if (r && r.status !== 404) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) {} return json({ ok: false, error: '음성 채팅방 권한을 고치지 못했어요 — 봇에 "채널 관리" · "역할 관리" 권한이 있는지 확인해 주세요' + (m ? ' (' + m + ')' : '') }, 400); }
      }
      if (!ch) {
        const r = await fetch(`https://discord.com/api/v10/guilds/${gid}/channels`, { method: 'POST', headers: H, body: JSON.stringify({ name: chName, type: 2, parent_id: d.voiceCategoryId, permission_overwrites: ow }) }).catch(() => null);
        if (!r || !r.ok) { let m = ''; try { m = (await r.json()).message || ''; } catch (e) {} return json({ ok: false, error: '음성 채팅방을 만들지 못했어요 — 봇에 "채널 관리" · "역할 관리" 권한이 있는지, 카테고리가 아직 있는지 확인해 주세요' + (m ? ' (' + m + ')' : '') }, 400); }
        ch = await r.json(); created = true;
      }
      const voice = { id: ch.id || (prev.voice && prev.voice.id), name: ch.name || chName, at: Date.now() };
      await put(`${C}/doom_teams/${d.id}/${prev.id}/voice.json${authQ}`, voice);
      return json({ ok: true, voice, created, url: `https://discord.com/channels/${gid}/${voice.id}`, granted: ok.map(p => p.name), missing });
    }
    if (action === 'team-role') {
      if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
      if (!prev) return json({ ok: false, error: '없는 팀이에요' }, 404);
      if (stOf(prev) !== 'approved') return json({ ok: false, error: '수락된 팀만 역할을 부여할 수 있어요' }, 400);
      const role = await capRolesAll(prev, true).catch(() => null);
      return json({ ok: true, role });
    }
    if (action === 'team-delete') {
      if (!prev) return json({ ok: false, error: '없는 팀이에요' }, 404);
      if (!isAdmin && !(isCaptain && stOf(prev) !== 'approved')) return json({ ok: false, error: isCaptain ? '수락된 팀은 관리자만 삭제할 수 있어요' : '팀장 또는 관리자만 삭제할 수 있어요' }, 403);
      await put(`${C}/doom_teams/${d.id}/${prev.id}.json${authQ}`, null);
      // 수락됐던 팀이면 팀장 역할 회수
      { const ti = teams.findIndex(x => x.id === prev.id); if (ti >= 0) teams.splice(ti, 1); }   // 지운 팀은 '다른 팀 팀장' 판단에서 빼요
      const role = stOf(prev) === 'approved' ? await capRolesAll(prev, false).catch(() => null) : null;
      // 팀 음성 채팅방도 같이 지워요
      if (prev.voice && prev.voice.id && BOT) { try { await fetch(`https://discord.com/api/v10/channels/${prev.voice.id}`, { method: 'DELETE', headers: { Authorization: 'Bot ' + BOT } }); } catch (e) {} }
      return json({ ok: true, role });
    }
    // 관리자: 신청 수락 · 거절 (신청자에게 디스코드 DM)
    if (action === 'team-review') {
      if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
      if (!prev) return json({ ok: false, error: '없는 팀이에요' }, 404);
      const ok = body.decision === 'approve';
      if (!ok && body.decision !== 'reject') return json({ ok: false, error: 'bad decision' }, 400);
      // 한 멤버가 여러 팀에 들어가는 것도 허용해요 (스크림에서 같은 사람이 양쪽에 서는 것만 막아요)
      const reason = ok ? '' : String(body.reason || '').trim().slice(0, 300);
      const upd = Object.assign({}, prev, { status: ok ? 'approved' : 'rejected', reviewedAt: Date.now(), rejectReason: reason || null, updatedAt: Date.now() });
      await put(`${C}/doom_teams/${d.id}/${prev.id}.json${authQ}`, upd);
      // 수락하면 팀장에게 스크림 개설 가능 역할을 자동으로 붙여요
      const role = ok ? await capRolesAll(prev, true).catch(() => null) : null;
      let dm = false;
      if (BOT && prev.captain && prev.captain.did) {
        try {
          const ch = await fetch('https://discord.com/api/v10/users/@me/channels', { method: 'POST', headers: { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient_id: String(prev.captain.did) }) });
          if (ch.ok) {
            const c = await ch.json();
            const link = body.pageUrl && /^https:\/\/[^\s]+$/.test(String(body.pageUrl)) ? String(body.pageUrl) : '';
            const content = ok
              ? `✅ **${d.name}** 멸망전 팀 신청이 **수락**됐어요!\n\n🛡️ 팀: **${prev.name}** (합계 ${prev.total}점)`
              : `❌ **${d.name}** 멸망전 팀 신청이 **거절**됐어요.\n\n🛡️ 팀: **${prev.name}**` + (reason ? `\n📝 사유: ${reason}` : '') + `\n\n팀을 고쳐서 다시 신청할 수 있어요.`;
            const msg = { content };
            if (link) msg.components = [{ type: 1, components: [{ type: 2, style: 5, label: '멸망전 페이지 열기', url: link }] }];
            const r = await fetch(`https://discord.com/api/v10/channels/${c.id}/messages`, { method: 'POST', headers: { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' }, body: JSON.stringify(msg) });
            dm = r.ok;
          }
        } catch (e) {}
      }
      return json({ ok: true, team: upd, dm, role });
    }
    if (prev && !isAdmin && !isCaptain) return json({ ok: false, error: '팀장 또는 관리자만 수정할 수 있어요' }, 403);
    if (prev && !isAdmin && stOf(prev) === 'approved') return json({ ok: false, error: '수락된 팀은 관리자만 수정할 수 있어요' }, 403);
    const _capProf = (!prev && dUser) ? await rd(`${C}/discord_profiles/${dUser.did}.json${authQ}`) : null;
    if (!prev && !isAdmin) {
      // 신청 자격: 디스코드 로그인 + 소환사 등록 (역할 조건 없음, 관리자가 수락해야 확정)
      const prof = await rd(`${C}/discord_profiles/${dUser.did}.json${authQ}`);
      if (!prof || !prof.riotName) return json({ ok: false, error: '디스코드에서 소환사 계정을 먼저 등록해 주세요 (/룽봇 소환사등록)' }, 403);
      // 한 사람이 여러 팀의 팀장을 겸할 수 있어요 (같은 이름의 팀만 막아요)
    }
    const name = String(t.name || '').trim().slice(0, 24);
    if (!name) return json({ ok: false, error: '팀 이름을 입력해 주세요' }, 400);
    if (teams.some(x => x.id !== (prev && prev.id) && String(x.name).trim().toLowerCase() === name.toLowerCase())) return json({ ok: false, error: '같은 이름의 팀이 이미 있어요' }, 400);
    const [pool, tbl] = await Promise.all([loadPool(), table()]);
    const byDid = {}; pool.forEach(p => { byDid[p.did] = p; });
    const lanes = t.lanes || {}, members = {}, seen = {};
    // 관리자 보정: 라인별 티어 수정 (점수표로 다시 계산) · 팀 가산점 / 신청자가 고치면 같은 사람의 보정은 그대로 둬요
    const adjIn = (isAdmin && t.adj && typeof t.adj === 'object') ? t.adj : {};
    const prevM = (prev && prev.members) || {};
    for (const l of _DM_LANES) {
      const did = String(lanes[l] || '');
      if (!did) return json({ ok: false, error: '5개 라인을 모두 채워 주세요' }, 400);
      const p = byDid[did];
      if (!p) return json({ ok: false, error: '커뮤니티 멤버 목록에 없는 사람이에요' }, 400);
      if (seen[did]) return json({ ok: false, error: p.name + ' 님이 두 라인에 들어가 있어요' }, 400);
      seen[did] = 1;
      // 같은 사람이 디스코드 연동 전(dl:)/후(디스코드 ID)로 따로 들어가지 않게 딥롤 puuid 로도 비교해요
      if (p.dlPuuid && Object.values(members).some(m => m && m.dlPuuid === p.dlPuuid)) return json({ ok: false, error: p.name + ' 님이 두 라인에 들어가 있어요' }, 400);
      // 다른 팀에 이미 있는 멤버도 넣을 수 있어요 (스크림에서 같은 사람이 양쪽에 서는 것만 막아요)
      const base = { did, dc: p.dc !== false, name: p.name, tag: p.tag, dlPuuid: p.dlPuuid, riotPuuid: p.riotPuuid, tier: p.tier, src: p.src, score: p.scores[l] };
      let adj = null;
      if (isAdmin) {
        const ti = adjIn[l] ? _dmParseTier(String(adjIn[l]).slice(0, 40)) : null;
        if (ti) adj = { tier: _dmTierLabel(ti), score: _dmScore(tbl, ti, l) };
      } else if (prevM[l] && prevM[l].adj && String(prevM[l].did) === did) adj = { tier: prevM[l].tier, score: prevM[l].score };
      members[l] = adj ? Object.assign(base, { tier: adj.tier, src: 'adj', score: adj.score, adj: true, origTier: p.tier, origSrc: p.src, origScore: p.scores[l] }) : base;
    }
    let bonus = prev ? Number(prev.bonus) || 0 : 0, bonusNote = prev ? prev.bonusNote || '' : '';
    if (isAdmin) {
      bonus = Number(t.bonus); if (!isFinite(bonus)) bonus = 0;
      bonus = Math.max(-999, Math.min(999, Math.round(bonus * 100) / 100));
      bonusNote = String(t.bonusNote || '').trim().slice(0, 100);
    }
    const memo = isAdmin ? (prev ? prev.memo || '' : String(t.memo || '').trim().slice(0, 500)) : String(t.memo || '').trim().slice(0, 500);
    const base5 = Math.round(_DM_LANES.reduce((s, l) => s + (members[l].score || 0), 0) * 100) / 100;
    const total = Math.round((base5 + bonus) * 100) / 100;
    const id = prev ? prev.id : 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const COLORS = ['#4FA8FF', '#FF6B7A', '#3CE085', '#E8C26A', '#B07CF0', '#FF9F43', '#2BD9C5', '#F368E0'];
    const team = {
      id, name, color: COLORS.indexOf(t.color) >= 0 ? t.color : (prev && prev.color) || COLORS[teams.length % COLORS.length],
      captain: prev ? prev.captain : (dUser ? { did: dUser.did, name: (_capProf && _capProf.riotName) || dUser.name } : { did: '', name: '관리자' }),
      coCaptains: prev ? prev.coCaptains || null : null,   // 관리자가 더 지정한 팀장들
      members, base: base5, bonus: bonus || 0, bonusNote: bonus ? bonusNote : '', memo, total, createdAt: prev ? prev.createdAt : Date.now(), updatedAt: Date.now(),
      // 관리자가 만들거나 고치면 바로 수락 · 신청자가 신청 / 대기 · 거절된 팀을 고치면 대기
      status: isAdmin ? (prev ? stOf(prev) : 'approved') : 'pending',
      rejectReason: isAdmin && prev ? (prev.rejectReason || null) : null,
      // 최종 출전 확정 상태는 팀을 고쳐도 그대로 둬요
      voice: prev ? prev.voice || null : null,
      logo: prev ? prev.logo || null : null,   // 팀 로고 (관리자가 GitHub doom_logos 폴더 이미지로 설정)
      entry: prev ? prev.entry || null : null, entryReqAt: prev ? prev.entryReqAt || null : null, entryAt: prev ? prev.entryAt || null : null, entryNote: prev ? prev.entryNote || null : null,
    };
    await put(`${C}/doom_teams/${d.id}/${id}.json${authQ}`, team);
    return json({ ok: true, team });
  }
  // ── 스크림 ──
  if (typeof action === 'string' && action.startsWith('scrim-')) {
    const d = await doomOf(body.doomId);
    if (!d) return json({ ok: false, error: '없는 멸망전이에요' }, 404);
    const SP = `${C}/doom_scrims/${d.id}`;
    const patch = (url, v) => fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) });
    const bad = (m, st) => json({ ok: false, error: m }, st || 400);
    if (action === 'scrim-list') {
      const all = await rd(`${SP}.json${authQ}`) || {};
      // 최신순: 시작 시간이 가장 과거인 스크림이 맨 뒤
      const list = Object.values(all).filter(Boolean).sort((a, b) => (b.startAt || 0) - (a.startAt || 0));
      // 스크림 카드의 팀장 이름도 소환사 닉네임으로
      const caps = [];
      list.forEach(s => { caps.push(s.captain); if (s.match) caps.push(s.match.captain); Object.values((s.apps && s.apps.teams) || {}).forEach(a => a && caps.push(a.captain)); });
      await capSumm(caps.filter(Boolean), await teamsOf(d.id).catch(() => [])).catch(() => {});
      return json({ ok: true, scrims: list });
    }
    if (!dUser && !isAdmin) return bad('디스코드 로그인이 필요해요', 401);
    const sid = body.scrimId ? String(body.scrimId) : '';
    const s = sid ? (idOk(sid) ? await rd(`${SP}/${sid}.json${authQ}`) : null) : null;
    if (sid && !s) return bad('없는 스크림이에요', 404);
    if (!sid && action !== 'scrim-save') return bad('스크림을 골라 주세요');
    const isHost = !!(s && dUser && ((s.captain && String(s.captain.did) === String(dUser.did)) || (s.teamId && idOk(String(s.teamId)) && _dmIsCap(await rd(`${C}/doom_teams/${d.id}/${s.teamId}.json${authQ}`), dUser.did))));
    const sync = async () => { const f = await rd(`${SP}/${s.id}.json${authQ}`); if (f && f.threadId) await _scPost(env, cid, d, f); return f; };
    const byDidOf = async () => { const pool = await loadPool(), m = {}; pool.forEach(p => { m[p.did] = p; }); return m; };
    // 스크림 방(음성 채널) 지우기 → 지운 개수
    // 스크림 방(구분선 · 대기실 · 두 팀 방) 지우기
    //   한꺼번에 지우면 디스코드가 일부를 거절(429)할 수 있어서 하나씩, 거절되면 기다렸다 다시 지워요
    //   저장된 목록에서 빠진 구분선 · 대기실(두 번 눌러 생긴 것 등)도 카테고리에서 이름으로 찾아 같이 지워요
    //   → { n: 지운 개수, left: 못 지운 방 }
    const delRooms = async (sc) => {
      const rs = (Array.isArray(sc && sc.rooms) ? sc.rooms : Object.values((sc && sc.rooms) || {})).filter(r => r && r.id);
      if (!BOT) return { n: 0, left: rs };
      const H = { Authorization: 'Bot ' + BOT };
      const del1 = async (id) => {
        for (let i = 0; i < 4; i++) {
          const x = await fetch(`https://discord.com/api/v10/channels/${id}`, { method: 'DELETE', headers: H }).catch(() => null);
          if (x && (x.ok || x.status === 404)) return true;
          if (x && x.status === 403) { const y = await _dcDelChan(env, id); return !!(y.ok || y.status === 404); }
          if (x && x.status === 429) { let w = 1; try { w = Number((await x.json()).retry_after) || 1; } catch (e) {} await new Promise(r => setTimeout(r, Math.min(5000, w * 1000 + 150))); continue; }
          if (i < 1) { await new Promise(r => setTimeout(r, 400)); continue; }
          return false;
        }
        return false;
      };
      let n = 0; const left = [], done = {};
      for (const r of rs) { if (await del1(r.id)) { n++; done[r.id] = 1; } else left.push(r); }
      // 남은 구분선 · 대기실 찾기 (다른 스크림이 쓰는 방은 건드리지 않아요)
      try {
        const cat = d.scrimVoiceCategoryId, gid = cat ? await guildId() : null;
        if (gid && sc && sc.match) {
          const A = String(sc.teamName || '팀'), B = String(sc.match.name || '상대 팀');
          const names = [`══════ [스크림] ${A} vs ${B} ══════`, `[스크림] ${A} vs ${B} 대기실`].map(x => x.slice(0, 100));
          const others = {};
          // 이 커뮤니티 모든 멸망전의 스크림이 쓰는 방 (같은 카테고리를 다른 멸망전이 같이 써도 안전하게)
          Object.values(await rd(`${C}/doom_scrims.json${authQ}`) || {}).forEach(ds => Object.values(ds || {}).forEach(o => { if (o && o.id !== sc.id) (Array.isArray(o.rooms) ? o.rooms : Object.values(o.rooms || {})).forEach(r => { if (r && r.id) others[r.id] = 1; }); }));
          const ch = await fetch(`https://discord.com/api/v10/guilds/${gid}/channels`, { headers: H }).catch(() => null);
          const all = ch && ch.ok ? await ch.json() : [];
          for (const c of (Array.isArray(all) ? all : [])) {
            // 이 스크림 이름의 구분선 · 대기실 + 어느 스크림에도 안 쓰이는 [스크림] 구분선(예전에 못 지우고 남은 것)
            const orphanSep = /^═+\s*\[스크림\]/.test(String(c.name || ''));
            if (c.parent_id !== cat || done[c.id] || others[c.id] || (names.indexOf(c.name) < 0 && !orphanSep)) continue;
            if (await del1(c.id)) n++;
          }
        }
      } catch (e) {}
      return { n, left };
    };

    if (action === 'scrim-save') {
      if (d.status === 'ended' && !isAdmin) return bad('끝난 멸망전이에요');
      const x = body.scrim || {};
      let team;
      if (s) {
        if (!isAdmin && !isHost) return bad('스크림을 만든 팀장 또는 관리자만 고칠 수 있어요', 403);
        if (s.status !== 'open' && !(isAdmin && s.status === 'matched')) return bad(isAdmin ? '종료된 스크림은 고칠 수 없어요' : '성사된 스크림은 관리자만 고칠 수 있어요');
        team = await rd(`${C}/doom_teams/${d.id}/${s.teamId}.json${authQ}`);
      } else if (isAdmin && x.teamId) {
        team = idOk(String(x.teamId)) ? await rd(`${C}/doom_teams/${d.id}/${x.teamId}.json${authQ}`) : null;
        if (!team || (team.status || 'approved') !== 'approved') return bad('수락된 팀을 골라 주세요');
      } else {
        if (!dUser) return bad('디스코드 로그인이 필요해요', 401);
        const cap = await _scCaptainOf(env, cid, d, dUser.did, null, x.teamId ? String(x.teamId) : '');
        if (!cap.ok) return bad(cap.reason, 403);
        team = cap.team;
      }
      if (!team) return bad('팀 정보를 찾지 못했어요', 404);
      const name = String(x.name || '').trim().slice(0, 40);
      if (!name) return bad('스크림 이름을 입력해 주세요');
      const ms = v => { const n = Number(v); return isFinite(n) && n > 0 ? Math.round(n) : null; };
      const startAt = ms(x.startAt); if (!startAt) return bad('스크림 시작 시간을 정해 주세요');
      const recruitStart = ms(x.recruitStart), recruitEnd = ms(x.recruitEnd);
      if (recruitStart && recruitEnd && recruitEnd < recruitStart) return bad('모집 마감이 모집 시작보다 빨라요');
      const num = v => (v === '' || v == null || !isFinite(Number(v))) ? '' : Math.round(Number(v) * 100) / 100;
      const minScore = num(x.minScore), maxScore = num(x.maxScore);
      if (minScore !== '' && maxScore !== '' && minScore > maxScore) return bad('최소 점수가 최대 점수보다 커요');
      const subs = {}; _DM_LANES.forEach(l => { const v = x.subs && x.subs[l]; if (v) subs[l] = String(v); });
      const R = _scBuildRoster(team, subs, await byDidOf()); if (R.error) return bad(R.error);
      // 성사된 스크림을 관리자가 고칠 때: 바꾼 우리 팀 로스터에 상대 쪽 사람이 겹치면 막아요
      if (s && s.match) { const ov = _scOverlap(R.roster, s.match.roster); if (ov) return bad(`${ov.name || '같은 사람'}님이 상대 쪽에도 들어가 있어요`); }
      const id = s ? s.id : 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      const fields = {
        id, doomId: d.id, name, desc: String(x.desc || '').trim().slice(0, 600), note: String(x.note || '').trim().slice(0, 400),
        recruitStart, recruitEnd, startAt, minScore, maxScore,
        teamId: team.id, teamName: team.name, teamColor: team.color || '#4FA8FF', captain: s ? s.captain : (team.captain || { did: '', name: '관리자' }),
        roster: R.roster, base: R.base, bonus: R.bonus, total: R.total, status: s ? s.status : 'open',
        createdAt: s ? s.createdAt : Date.now(), updatedAt: Date.now(),
      };
      // 신청 목록(apps)은 건드리지 않게 필요한 칸만 고쳐요
      await patch(`${SP}/${id}.json${authQ}`, fields);
      const cur = await rd(`${SP}/${id}.json${authQ}`) || fields;
      const tid = await _scPost(env, cid, d, cur);
      if (tid && !cur.threadId) { cur.threadId = tid; await put(`${SP}/${id}/threadId.json${authQ}`, tid); }
      return json({ ok: true, scrim: cur, posted: !!tid, noChannel: !d.scrimChannelId });
    }
    // 스크림 방송 (OBS 오버레이 · 관리자): doom_scrims/{멸망전}/{스크림}/_ovCfg · _ovSwap · _ovScore · _highlights
    //   op: get | cfg(names · corner · top) | swap | score(h · o) | hl-add(uid · url · label) | hl-del(hid)
    if (action === 'scrim-ov') {
      if (!isAdmin) return bad('스크림 방송 설정은 관리자만 할 수 있어요', 403);
      if (!s.match) return bad('성사된 스크림에서만 방송 설정을 할 수 있어요');
      const op = String(body.op || 'get'), P = `${SP}/${s.id}`;
      const clean = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
      if (op === 'cfg') {
        const c = body.cfg || {}, names = {};
        ['h', 'o'].forEach(k => { const v = clean(c.names && c.names[k], 24); if (v) names[k] = v; });
        const corner = clean(c.corner, 40), top = Math.max(0, Math.min(300, parseInt(c.top, 10) || 0));
        const cfg = {}; if (Object.keys(names).length) cfg.names = names; if (corner) cfg.corner = corner; if (top) cfg.top = top;
        await put(`${P}/_ovCfg.json${authQ}`, Object.keys(cfg).length ? cfg : null);
      } else if (op === 'swap') {
        await put(`${P}/_ovSwap.json${authQ}`, s._ovSwap ? null : true);
      } else if (op === 'score') {
        const n = v => Math.max(0, Math.min(9, parseInt(v, 10) || 0));
        const sc = { h: n(body.score && body.score.h), o: n(body.score && body.score.o) };
        await put(`${P}/_ovScore.json${authQ}`, sc.h || sc.o ? sc : null);
      } else if (op === 'hl-add') {
        const uid = clean(body.uid, 40);
        if (!/^[A-Za-z0-9]{4,40}$/.test(uid)) return bad('치지직 클립 주소가 아니에요');
        const hid = 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await put(`${P}/_highlights/${hid}.json${authQ}`, { uid, url: clean(body.url, 200), label: clean(body.label, 40), at: Date.now() });
      } else if (op === 'hl-del') {
        const hid = clean(body.hid, 40); if (!idOk(hid)) return bad('없는 클립이에요');
        await put(`${P}/_highlights/${hid}.json${authQ}`, null);
      } else if (op === 'next') {
        // 다음 내전 예고 (커뮤니티 공통 · communities_info/{cid}/ovNext)
        const n = body.next || {}, nx = { title: clean(n.title, 60), at: Number(n.at) > 0 ? Math.round(Number(n.at)) : 0, desc: String(n.desc == null ? '' : n.desc).trim().slice(0, 400) };
        await put(`${dbUrl}/communities_info/${cid}/ovNext.json${authQ}`, nx.title || nx.at || nx.desc ? nx : null);
      } else if (op !== 'get') return bad('알 수 없는 요청');
      const [f, nxt, adl] = await Promise.all([rd(`${P}.json${authQ}`), rd(`${dbUrl}/communities_info/${cid}/ovNext.json${authQ}`), rd(`${dbUrl}/communities_info/${cid}/ovAd.json${authQ}`)]);
      return json({ ok: true, ov: { cfg: (f || {})._ovCfg || {}, swap: !!(f || {})._ovSwap, score: (f || {})._ovScore || { h: 0, o: 0 }, highlights: (f || {})._highlights || {}, next: nxt || {}, ad: Array.isArray(adl) ? adl : (adl ? Object.values(adl) : []) } });
    }
    if (action === 'scrim-delete') {
      if (!isAdmin) return bad('스크림 삭제는 관리자만 할 수 있어요', 403);
      await put(`${SP}/${s.id}.json${authQ}`, null);
      if (s.threadId && BOT) { try { await fetch(`https://discord.com/api/v10/channels/${s.threadId}`, { method: 'DELETE', headers: { Authorization: 'Bot ' + BOT } }); } catch (e) {} }
      await delRooms(s);
      return json({ ok: true });
    }
    // 스크림 방: 성사된 스크림에서 연 팀장(또는 관리자)이 음성 채팅방 3개(대기실 · 우리 팀 · 상대 팀)를 만들어요. 누구나 들어갈 수 있어요
    if (action === 'scrim-rooms') {
      if (!isAdmin && !isHost) return bad('스크림을 연 팀장 또는 관리자만 만들 수 있어요', 403);
      if (s.status !== 'matched' || !s.match) return bad('성사된 스크림에서만 방을 만들 수 있어요');
      if (!BOT) return bad('디스코드 봇이 설정돼 있지 않아요');
      if (!d.scrimVoiceCategoryId) return bad('멸망전 설정에서 "스크림 음성 채팅방 카테고리"를 먼저 골라 달라고 관리자에게 알려 주세요');
      const gid = await guildId(); if (!gid) return bad('커뮤니티에 디스코드 서버가 연결돼 있지 않아요');
      const H = { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' };
      const A = String(s.teamName || '팀'), B = String(s.match.name || '상대 팀');
      // 구분선(잠긴 음성 채널) → 대기실 → 두 팀 방
      const want = [{ key: 'sep', name: `══════ [스크림] ${A} vs ${B} ══════`, lock: true }, { key: 'lobby', name: `[스크림] ${A} vs ${B} 대기실` }, { key: 'host', name: A }, { key: 'opp', name: B }];
      const have = Array.isArray(s.rooms) ? s.rooms : Object.values(s.rooms || {});
      const rooms = [];
      for (const w of want) {
        const ex = have.find(r => r && r.key === w.key);
        if (ex && ex.id) {   // 이미 있는 방은 그대로 (지워졌으면 다시 만들어요)
          const r = await fetch(`https://discord.com/api/v10/channels/${ex.id}`, { headers: H }).catch(() => null);
          if (r && r.ok) { rooms.push(ex); continue; }
        }
        const r = await fetch(`https://discord.com/api/v10/guilds/${gid}/channels`, { method: 'POST', headers: H, body: JSON.stringify(Object.assign({ name: w.name.slice(0, 100), type: 2, parent_id: d.scrimVoiceCategoryId }, w.lock ? { permission_overwrites: _dcLockOw(env, gid) } : {})) }).catch(() => null);
        if (!r || !r.ok) {
          let m = ''; try { m = (await r.json()).message || ''; } catch (e) {}
          if (rooms.length) await put(`${SP}/${s.id}/rooms.json${authQ}`, rooms);
          return bad('스크림 방을 만들지 못했어요 — 봇에 "채널 관리" 권한이 있는지, 카테고리가 아직 있는지 확인해 주세요' + (m ? ' (' + m + ')' : ''));
        }
        const c = await r.json(); rooms.push({ key: w.key, id: c.id, name: c.name || w.name, url: `https://discord.com/channels/${gid}/${c.id}` });
      }
      await put(`${SP}/${s.id}/rooms.json${authQ}`, rooms);
      // 같은 카테고리의 다른 스크림 방과 섞이지 않게 구분선 아래로 모아요
      const _rk = k => (rooms.find(x => x.key === k) || {}).id;
      try { await _mdReorder(env, gid, d.scrimVoiceCategoryId, { sep: _rk('sep'), lobby: _rk('lobby'), teams: [{ id: _rk('host') }, { id: _rk('opp') }] }); } catch (e) {}
      return json({ ok: true, rooms });
    }
    // 스크림 종료: 상태를 "종료"로 바꾸고 스크림 방 3개를 지워요
    // 모집 취소: 스크림을 연 팀장(또는 관리자)이 모집 중인 스크림을 "모집 취소" 상태로 바꿔요 (신청 목록은 그대로 남아요)
    if (action === 'scrim-cancel') {
      if (!isHost && !isAdmin) return bad('스크림을 연 팀장 또는 관리자만 모집을 취소할 수 있어요', 403);
      if (s.status !== 'open' || _scClosedWhy(s)) return bad(s.status === 'canceled' ? '이미 모집이 취소된 스크림이에요' : '모집 중인 스크림만 취소할 수 있어요');
      await patch(`${SP}/${s.id}.json${authQ}`, { status: 'canceled', canceledAt: Date.now(), updatedAt: Date.now() });
      await sync();
      return json({ ok: true });
    }
    // 다시 모집: 취소한 스크림을 "모집 중"으로 되돌려요 (모집 기간이 지났으면 수정에서 기간을 바꾸면 돼요)
    if (action === 'scrim-reopen') {
      if (!isHost && !isAdmin) return bad('스크림을 연 팀장 또는 관리자만 다시 모집할 수 있어요', 403);
      if (s.status !== 'canceled') return bad('모집이 취소된 스크림만 다시 모집할 수 있어요');
      await patch(`${SP}/${s.id}.json${authQ}`, { status: 'open', canceledAt: null, updatedAt: Date.now() });
      await sync();
      return json({ ok: true, closedWhy: _scClosedWhy(Object.assign({}, s, { status: 'open' })) });
    }
    if (action === 'scrim-end') {
      if (!isAdmin && !isHost) return bad('스크림을 연 팀장 또는 관리자만 종료할 수 있어요', 403);
      if (s.status !== 'matched') return bad(s.status === 'ended' ? '이미 끝난 스크림이에요' : '성사된 스크림만 종료할 수 있어요');
      const dr = await delRooms(s);
      // 못 지운 방은 목록에 남겨 둬서 나중에 다시 지울 수 있게 해요
      await patch(`${SP}/${s.id}.json${authQ}`, { status: 'ended', endedAt: Date.now(), rooms: dr.left.length ? dr.left : null, updatedAt: Date.now() });
      await sync();
      return json({ ok: true, deleted: dr.n, left: dr.left.length });
    }
    if (action === 'scrim-solo' || action === 'scrim-solo-leave') {
      if (!dUser) return bad('디스코드 로그인이 필요해요', 401);
      const r = action === 'scrim-solo' ? await _scSoloApply(env, cid, d.id, s.id, dUser.did, String(body.lane || '')) : await _scSoloLeave(env, cid, d.id, s.id, dUser.did);
      if (r.error) return bad(r.error);
      await sync();
      return json({ ok: true, moved: r.moved || '' });
    }
    if (action === 'scrim-team-apply' || action === 'scrim-team-cancel') {
      if (!dUser) return bad('디스코드 로그인이 필요해요', 401);
      // 여러 팀의 팀장이면 신청할 팀(teamId)을 골라요 (없으면 이 스크림을 연 팀이 아닌 첫 팀)
      let cap = await _scCaptainOf(env, cid, d, dUser.did, null, body.teamId ? String(body.teamId) : '');
      if (cap.ok && !body.teamId && cap.team.id === s.teamId) {
        const other = (cap.teams || []).find(t => t.id !== s.teamId);
        if (other) cap = Object.assign({}, cap, { team: other });
      }
      if (!cap.ok) return bad(cap.reason, 403);
      if (cap.team.id === s.teamId) return bad('내 팀이 연 스크림이에요');
      if (action === 'scrim-team-cancel') {
        if (s.status === 'matched' || s.status === 'ended') return bad(s.status === 'ended' ? '끝난 스크림이에요' : '이미 성사된 스크림이에요');
        await put(`${SP}/${s.id}/apps/teams/${cap.team.id}.json${authQ}`, null);
        await sync();
        return json({ ok: true });
      }
      const why = _scClosedWhy(s); if (why) return bad(why);
      const subs = {}; _DM_LANES.forEach(l => { const v = body.subs && body.subs[l]; if (v) subs[l] = String(v); });
      const R = _scBuildRoster(cap.team, subs, await byDidOf()); if (R.error) return bad(R.error);
      // 우리 팀 로스터(교체 인원 포함)에 상대 팀 로스터에 있는 사람이 있으면 신청 불가
      const dup = _scOverlap(R.roster, s.roster);
      if (dup) return bad(dup.name + ' 님이 상대 팀 로스터에도 있어서 신청할 수 없어요. 교체 인원으로 바꿔서 신청해 주세요');
      const re = _scRangeErr(s, R.total); if (re) return bad('스크림 점수 조건에 맞지 않아요 — ' + re);
      const prevApp = s.apps && s.apps.teams && s.apps.teams[cap.team.id];
      const app = { id: cap.team.id, teamId: cap.team.id, teamName: cap.team.name, teamColor: cap.team.color || '#4FA8FF', captain: cap.team.captain, roster: R.roster, base: R.base, bonus: R.bonus, total: R.total, at: prevApp && prevApp.at || Date.now(), updatedAt: Date.now() };
      await put(`${SP}/${s.id}/apps/teams/${cap.team.id}.json${authQ}`, app);
      await sync();
      return json({ ok: true, app, again: !!prevApp });
    }
    if (action === 'scrim-match') {
      if (!isAdmin && !isHost) return bad('스크림을 만든 팀장 또는 관리자만 성사시킬 수 있어요', 403);
      if (s.status !== 'open') return bad('이미 성사된 스크림이에요');
      let match;
      if (body.type === 'team') {
        const app = s.apps && s.apps.teams && s.apps.teams[String(body.appId || '')];
        if (!app) return bad('없는 팀 신청이에요');
        match = { type: 'team', appId: app.id, teamId: app.teamId, name: app.teamName, color: app.teamColor, captain: app.captain, roster: app.roster, base: app.base, bonus: app.bonus || 0, total: app.total };
      } else if (body.type === 'solo') {
        const picks = body.picks || {}, solo = (s.apps && s.apps.solo) || {}, roster = {}, seen = {};
        for (const l of _DM_LANES) {
          const pd = String(picks[l] || ''), m = pd && solo[l] && solo[l][pd];
          if (!m) return bad(`${_SC_KO[l]} 신청자를 골라 주세요`);
          if (seen[pd]) return bad(m.name + ' 님이 두 라인에 들어가 있어요');
          seen[pd] = 1; roster[l] = m;
        }
        const total = Math.round(_DM_LANES.reduce((a, l) => a + (roster[l].score || 0), 0) * 100) / 100;
        const re = _scRangeErr(s, total); if (re && !body.force) return bad('스크림 점수 조건에 맞지 않아요 — ' + re);
        match = { type: 'solo', name: String(body.name || '').trim().slice(0, 24) || '개인 연합팀', color: '#B07CF0', captain: null, roster, base: total, bonus: 0, total };
      } else return bad('성사 방식을 골라 주세요');
      // 신청 뒤에 로스터가 바뀌었을 수 있어서 성사 직전에 한 번 더 확인해요
      const ov = _scOverlap(match.roster, s.roster);
      if (ov) return bad(ov.name + ' 님이 양쪽 팀에 다 들어가 있어서 성사할 수 없어요');
      match.at = Date.now();
      const threadId = await _scMatchThread(env, d, s, match);
      if (threadId) match.threadId = threadId;
      await patch(`${SP}/${s.id}.json${authQ}`, { status: 'matched', match, updatedAt: Date.now() });
      const gid = threadId ? await guildId() : null;
      const thLink = threadId && gid ? `https://discord.com/channels/${gid}/${threadId}` : '';
      const btn = [{ type: 1, components: [{ type: 2, style: 5, label: '스크림 보기', url: _scUrl(env, cid, d.id, s.id) }].concat(thLink ? [{ type: 2, style: 5, label: '비공개 스레드', url: thLink }] : []) }];
      const head = `✅ **스크림 성사!** — ${d.name}\n⚔️ **${s.name}** · ${s.teamName} vs ${match.name}\n⏰ 시작: **${_scFmt(s.startAt)}**`;
      const tail = s.note ? `\n⚠️ 특이사항 · 요구사항: ${s.note}` : '';
      const targets = match.type === 'team'
        ? [{ did: match.captain && match.captain.did, text: `${head}\n\n👑 **${match.name}** 팀의 스크림 신청이 성사됐어요.${tail}` }]
        : _DM_LANES.map(l => ({ did: match.roster[l].did, text: `${head}\n\n🙋 개인 신청이 뽑혔어요 — **${_SC_KO[l]}** · ${match.roster[l].name}${tail}` }));
      let sent = 0;
      for (const t of targets) if (t.did && await _scDm(env, t.did, t.text.slice(0, 1990), btn)) sent++;
      await sync();
      return json({ ok: true, sent, total: targets.length, threadId: threadId || null, noThreadChannel: !d.matchChannelId });
    }
    return bad('알 수 없는 요청');
  }
  return json({ ok: false, error: '알 수 없는 요청' }, 400);
}


// ── Discord OAuth + 코멘트 ──

// Discord OAuth URL 생성
async function handleDiscordOAuthUrl(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, redirectUri, nonce } = body;
  if (!env.DISCORD_CLIENT_ID) return json({ok:false,error:'DISCORD_CLIENT_ID 없음'},500);

  const st = { communityId, puuId, ts: Date.now() };
  if (_dlNonceOk(nonce)) st.nonce = nonce;   // 메인(앱) 로그인 — 돌아온 창이 원래 앱이 아니어도 이어 받게
  const state = btoa(JSON.stringify(st));
  const params = new URLSearchParams({
    client_id: env.DISCORD_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'identify',
    state
  });
  return json({ ok: true, url: 'https://discord.com/oauth2/authorize?' + params.toString() });
}

// Discord OAuth 콜백 - code → token → user info
async function handleDiscordOAuthCallback(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { code, redirectUri, state, communityId, puuId, text } = body;
  if (!code) return json({ok:false,error:'code 없음'},400);
  if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) return json({ok:false,error:'Discord 설정 없음'},500);

  // code → access_token
  const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.DISCORD_CLIENT_ID,
      client_secret: env.DISCORD_CLIENT_SECRET,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri
    })
  });
  if (!tokenRes.ok) {
    const err = await tokenRes.text();
    return json({ok:false,error:'토큰 교환 실패: '+err.slice(0,100)},400);
  }
  const tokenData = await tokenRes.json();
  const accessToken = tokenData.access_token;

  // 유저 정보 조회
  const userRes = await fetch('https://discord.com/api/v10/users/@me', {
    headers: { Authorization: 'Bearer ' + accessToken }
  });
  if (!userRes.ok) return json({ok:false,error:'유저 정보 조회 실패'},400);
  const user = await userRes.json();
  // 멸망전 페이지 등에서 쓰는 서명된 디스코드 로그인 토큰 (본인 확인용)
  const _dtoken = _SIGN_KEY ? _dmSignDiscord({ id: user.id, displayName: user.global_name || user.username, avatar: user.avatar }) : null;

  // 코멘트 저장
  if (communityId && puuId && text && text.trim()) {
    const dbUrl = env.FB_DATABASE_URL;
    const secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth=' + secret : '';
    const commentId = 'dc_' + user.id + '_' + Date.now();
    const comment = {
      discordId: user.id,
      username: user.username,
      displayName: user.global_name || user.username,
      avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : null,
      text: text.trim().slice(0, 500),
      createdAt: Date.now()
    };
    await fetch(`${dbUrl}/communities/${communityId}/comments/${puuId}/${commentId}.json${authQ}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(comment)
    });
    return json({ ok: true, dtoken: _dtoken, user: { id: user.id, username: user.username, displayName: comment.displayName, avatar: comment.avatar, banner: user.banner || null }, comment: { id: commentId, ...comment } });
  }

  // 텍스트 없이 인증만 한 경우 - 유저 정보만 반환
  const _u = { id: user.id, username: user.username, displayName: user.global_name || user.username, avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : null, banner: user.banner || null };
  // 메인(앱) 로그인: 원래 앱이 받아 갈 수 있게 잠깐(15분) 맡겨 둬요
  if (_dlNonceOk(body.nonce) && _dtoken && env.FB_DATABASE_URL) {
    const aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
    try { await fetch(`${env.FB_DATABASE_URL}/discord_login_relay/${body.nonce}.json${aq}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dtoken: _dtoken, user: _u, at: Date.now() }) }); } catch (e) {}
  }
  return json({ ok: true, dtoken: _dtoken, user: _u });
}

// ── 메인 페이지 멸망전 홍보 캐러셀 ──
async function handleDoomsLive(request, env) {
  const dbUrl = env.FB_DATABASE_URL, aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const sep = aq ? '&' : '?';
  const rd = async (u) => { try { const r = await fetch(u); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const data = await cachedFetch('dooms-live-v2', async () => {
    const keys = Object.keys(await rd(`${dbUrl}/communities_info.json${aq}${sep}shallow=true`) || {}).filter(c => /^[A-Za-z0-9_-]{1,80}$/.test(c)).slice(0, 300);
    const out = [];
    for (let i = 0; i < keys.length; i += 25) {
      await Promise.all(keys.slice(i, i + 25).map(async cid => {
        const ds = await rd(`${dbUrl}/communities/${cid}/dooms.json${aq}`);
        const live = Object.values(ds || {}).filter(d => d && d.id && (d.status || 'open') !== 'ended');
        if (!live.length) return;
        const [name, teams] = await Promise.all([rd(`${dbUrl}/communities_info/${cid}/name.json${aq}`), Promise.all(live.map(d => rd(`${dbUrl}/communities/${cid}/doom_teams/${d.id}.json${aq}${sep}shallow=true`)))]);
        live.forEach((d, k) => out.push({
          cid, community: String(name || ''), id: d.id, name: String(d.name || '멸망전').slice(0, 40), desc: String(d.desc || '').slice(0, 120),
          status: d.status || 'open', startDate: d.startDate || '', endDate: d.endDate || '', ogImage: d.ogImage || '',
          teams: Object.keys(teams[k] || {}).length, updatedAt: d.updatedAt || d.createdAt || 0, createdAt: d.createdAt || d.updatedAt || 0,
        }));
      }));
    }
    return { list: out, at: Date.now() };
  }, 300);
  // 순서: 마스터 관리자가 정한 순서(system/doom_order = ['cid/doomId', …])가 먼저, 나머지는 먼저 열린 멸망전이 앞 (나중에 열린 건 뒤로)
  //   순서는 캐시 밖에서 읽어서 저장하자마자 반영돼요
  const order = await rd(`${dbUrl}/system/doom_order.json${aq}`);
  const pos = {};
  (Array.isArray(order) ? order : []).forEach((k, i) => { if (typeof k === 'string' && pos[k] == null) pos[k] = i; });
  const list = ((data && data.list) || []).slice();
  list.sort((a, b) => {
    const pa = pos[a.cid + '/' + a.id], pb = pos[b.cid + '/' + b.id];
    if (pa != null || pb != null) return pa == null ? 1 : pb == null ? -1 : pa - pb;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
  return json({ ok: true, dooms: list.slice(0, 30) });
}

// ── OBS 방송 오버레이 (overlay.html 이 5초마다 읽음 · 5초 캐시) ──
//   ?cid=커뮤니티  (&match=내전ID 로 고정 가능)
//   지금 진행 중인 내전 = 최근 내전 중 4단계(대진표)·5단계(결과)에 있고 12시간 안에 바뀐 것 중 가장 최근
//   블루·레드 = 5단계는 결과 카드 순서(⇄로 바꿈) · 4단계는 대진표 순서 + _ovSwap('A팀id|B팀id': true 면 바꿈)
//   현재 대진 = 5단계 결과 목록에서 승자가 안 정해진 첫 대진 (없으면 마지막) → 결과가 없으면 대진표의 첫 미완료 대진
// 멸망전 스크림 방송: ?cid=…&doom=멸망전ID&scrim=스크림ID (match 대신)
function _ovScrimParam(u) {
  const dm = u.searchParams.get('doom') || '', sc = u.searchParams.get('scrim') || '';
  if (!dm || !sc) return null;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(dm) || !/^[A-Za-z0-9_-]{1,80}$/.test(sc)) return false;
  return { doom: dm, scrim: sc };
}
async function handleOverlayState(request, env) {
  const u = new URL(request.url);
  const cid = u.searchParams.get('cid') || '', fixed = u.searchParams.get('match') || '', sc = _ovScrimParam(u);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid) || (fixed && !/^[A-Za-z0-9_-]{1,80}$/.test(fixed)) || sc === false) return json({ ok: false, error: 'cid' }, 400);
  const data = await _overlayData(cid, fixed, env, sc);
  return json({ ok: true, ...(data || { idle: true }) });
}
async function _overlayData(cid, fixed, env, sc) {
  const dbUrl = env.FB_DATABASE_URL, aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const sep = aq ? '&' : '?';
  const rd = async (path, shallow) => { try { const r = await fetch(`${dbUrl}/${path}.json${aq}${shallow ? sep + 'shallow=true' : ''}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const data = await cachedFetch('overlay-v1-' + cid + '-' + (sc ? 'sc-' + sc.doom + '-' + sc.scrim : fixed), async () => {
    if (sc) return await _overlayScrimData(cid, sc, rd);
    const base = `communities/${cid}/matches`;
    let mid = fixed;
    if (!mid) {
      const keys = Object.keys(await rd(base, true) || {}).sort().reverse().slice(0, 6);
      const info = await Promise.all(keys.map(async k => {
        const [scr, at] = await Promise.all([rd(`${base}/${k}/_currentScreen`), rd(`${base}/${k}/_updatedAt`)]);
        return { k, scr, at: +at || 0 };
      }));
      const live = info.filter(x => (x.scr === 'screen-4' || x.scr === 'screen-5') && Date.now() - x.at < 12 * 3600 * 1000).sort((a, b) => b.at - a.at)[0];
      if (!live) return { idle: true };
      mid = live.k;
    }
    const [name, results, bracket, aram, community, ovSwap, ovCfg] = await Promise.all([
      rd(`${base}/${mid}/name`), rd(`${base}/${mid}/_resultMatches`), rd(`${base}/${mid}/_bracketRounds`), rd(`${base}/${mid}/aramTeam`), rd(`communities_info/${cid}/name`),
      rd(`${base}/${mid}/_ovSwap`), rd(`${base}/${mid}/_ovCfg`),
    ]);
    const ovNames = (ovCfg && ovCfg.names) || {}, ovCorner = String((ovCfg && ovCfg.corner) || '').slice(0, 40);
    if (name == null) return { idle: true };
    const arr = (o) => Array.isArray(o) ? o : Object.keys(o || {}).sort((a, b) => a - b).map(k => o[k]);
    const LANE = { top: 'top', TOP: 'top', jg: 'jg', JUNGLE: 'jg', JG: 'jg', mid: 'mid', MID: 'mid', MIDDLE: 'mid', bot: 'bot', ADC: 'bot', BOTTOM: 'bot', BOT: 'bot', sup: 'sup', SUPPORT: 'sup', UTILITY: 'sup', SUP: 'sup' };
    const ORD = { top: 0, jg: 1, mid: 2, bot: 3, sup: 4 };
    const tierText = _ovTierText;
    const teamOut = (t, wins) => {
      if (!t) return null;
      const mem = arr(t.members).filter(Boolean);
      const cap = t.captainId != null ? mem.find(m => m.id === t.captainId) : null;
      // 4단계 '방송 오버레이' 설정에서 정한 팀 이름이 있으면 그걸로
      const tname = (ovNames[t.id] && String(ovNames[t.id]).trim()) || (cap ? cap.name + '팀' : (t.name || ('팀 ' + (t.id ?? ''))));
      let list = mem.map((m, i) => ({ i, lane: LANE[m.mainLane] || '', name: String(m.name || '?').slice(0, 24), tag: String(m.tag || '').slice(0, 10), tier: tierText(m), cap: !!(cap && m.id === cap.id) }));
      if (!aram) list.sort((a, b) => ((ORD[a.lane] ?? 9) - (ORD[b.lane] ?? 9)) || (a.i - b.i));
      return { id: t.id ?? null, name: String(tname).slice(0, 30), wins: wins[t.id] || 0, members: list.slice(0, 5).map(({ i, ...r }) => r) };
    };
    const wins = {};
    const rms = arr(results).filter(r => r && r.teamA && r.teamB);
    let cur = null, label = '';
    if (rms.length) {
      rms.forEach(r => { const w = r.winner === 'a' ? r.teamA : r.winner === 'b' ? r.teamB : null; if (w) wins[w.id] = (wins[w.id] || 0) + 1; });
      cur = rms.find(r => !r.winner) || rms[rms.length - 1];
      label = cur.label || '';
      cur = { a: cur.teamA, b: cur.teamB };
    } else {
      const rounds = arr(bracket).map(arr);
      const R = rounds.length;
      rounds.forEach(rd2 => rd2.forEach(m => { if (m && m.winner && m[m.winner]) { const w = m[m.winner]; wins[w.id] = (wins[w.id] || 0) + 1; } }));
      outer: for (let r = 0; r < R; r++) for (let i = 0; i < rounds[r].length; i++) {
        const m = rounds[r][i];
        // 4단계 '오버레이 좌우 바꾸기'로 바꾼 대진이면 블루·레드를 바꿔서 (5단계는 결과 카드의 ⇄ 를 따름)
        if (m && m.a && m.b && !m.winner) { cur = (ovSwap && ovSwap[m.a.id + '|' + m.b.id]) ? { a: m.b, b: m.a } : m; const s = R - 1 - r; label = (s === 0 ? '결승' : Math.pow(2, s + 1) + '강') + (s === 0 ? '' : ' ' + (i + 1) + '경기'); break outer; }
      }
    }
    return {
      top: Math.max(0, Math.min(300, parseInt(ovCfg && ovCfg.top, 10) || 0)),
      community: String(community || ''), match: String(name || '내전').slice(0, 60), matchId: mid, label: ovCorner || String(label).slice(0, 40), aram: aram === true,
      blue: cur ? teamOut(cur.a, wins) : null, red: cur ? teamOut(cur.b, wins) : null, at: Date.now(),
    };
  }, 5);
  return data;
}

// 오버레이 티어 표기 (M62 · GM1305 · D3 · U)
function _ovTierText(m) {
  const tf = String(m.tierFull || m.tier || 'UNRANKED').trim().toUpperCase();
  const HIGH = { GRANDMASTER: 'GM', CHALLENGER: 'C', MASTER: 'M' }, MID = { DIAMOND: 'D', EMERALD: 'E', PLATINUM: 'P', GOLD: 'G', SILVER: 'S', BRONZE: 'B', IRON: 'I' };
  const lp = tf.match(/^(GRANDMASTER|CHALLENGER|MASTER|GM|C|M)\s*(\d+)(?:LP)?/);
  if (lp) return (HIGH[lp[1]] || lp[1]) + lp[2];
  if (!tf || tf === 'UNRANKED') return 'U';
  const p = tf.split(/\s+/), dv = { I: '1', II: '2', III: '3', IV: '4' };
  const d = p[1] ? p[1].replace(/^([IVX1-4]+).*/, '$1') : '';
  return (HIGH[p[0]] || MID[p[0]] || p[0][0]) + (dv[d] || d || '');
}
// 스크림 오버레이 데이터: 연 팀(h) vs 상대(o) · 팀 이름은 스크림의 팀 이름 그대로(방송 설정에서 바꿀 수 있음)
//   세트 스코어 = 방송 설정의 +/- (_ovScore) · ⇄ 좌우 = _ovSwap
async function _overlayScrimData(cid, sc, rd) {
  const P = `communities/${cid}/doom_scrims/${sc.doom}/${sc.scrim}`;
  const [s, community, doomName] = await Promise.all([rd(P), rd(`communities_info/${cid}/name`), rd(`communities/${cid}/dooms/${sc.doom}/name`)]);
  if (!s || !s.match || !s.roster) return { idle: true };
  // 팀 로고 (멸망전 팀 로고 · GitHub doom_logos 이미지만) — 개인 연합팀은 없음
  const okImg = v => /^https:\/\/raw\.githubusercontent\.com\/[^?#\s]+$/.test(String(v || '')) ? String(v) : null;
  const tidOf = x => /^[A-Za-z0-9_-]{1,80}$/.test(String(x || '')) ? String(x) : '';
  const hT = tidOf(s.teamId), oT = s.match.type === 'team' ? tidOf(s.match.teamId || s.match.appId) : '';
  const [hLogo, oLogo] = await Promise.all([hT ? rd(`communities/${cid}/doom_teams/${sc.doom}/${hT}/logo`) : null, oT ? rd(`communities/${cid}/doom_teams/${sc.doom}/${oT}/logo`) : null]);
  const cfg = s._ovCfg || {}, names = cfg.names || {}, score = s._ovScore || {};
  const LANES = ['top', 'jg', 'mid', 'bot', 'sup'];
  const side = (k, name, roster, cap) => ({
    id: k, name: String((names[k] && String(names[k]).trim()) || name || (k === 'h' ? '블루' : '레드')).slice(0, 30), wins: Math.max(0, parseInt(score[k], 10) || 0),
    members: LANES.map(l => { const m = (roster || {})[l]; return m ? { lane: l, name: String(m.name || '?').slice(0, 24), tag: String(m.tag || '').slice(0, 10), tier: _ovTierText(m), cap: !!(cap && cap.did && String(m.did) === String(cap.did)) } : null; }).filter(Boolean),
  });
  const h = side('h', s.teamName, s.roster, s.captain), o = side('o', s.match.name, s.match.roster, s.match.captain);
  h.logo = okImg(hLogo); o.logo = okImg(oLogo);
  const sw = !!s._ovSwap;
  return {
    top: Math.max(0, Math.min(300, parseInt(cfg.top, 10) || 0)),
    community: String(community || ''), match: String(doomName || '멸망전').slice(0, 60), matchId: sc.scrim, scrim: true,
    label: String(cfg.corner || s.name || '스크림').slice(0, 40), aram: false,
    blue: sw ? o : h, red: sw ? h : o, at: Date.now(),
  };
}

// ── OBS 다음 내전 예고 화면 (overlay-next.html 이 15초마다 읽음 · 10초 캐시) ──
//   communities_info/{cid}/ovNext = { title, at(시작 시각 ms), desc } · 내전 방송 설정 · 스크림 방송 설정 팝업에서 저장
async function handleOverlayNextState(request, env) {
  const cid = new URL(request.url).searchParams.get('cid') || '';
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: 'cid' }, 400);
  const dbUrl = env.FB_DATABASE_URL, aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const rd = async (path) => { try { const r = await fetch(`${dbUrl}/${path}.json${aq}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const data = await cachedFetch('overlay-next-v1-' + cid, async () => {
    const [name, nx] = await Promise.all([rd(`communities_info/${cid}/name`), rd(`communities_info/${cid}/ovNext`)]);
    const n = nx || {};
    return { community: String(name || ''), next: { title: String(n.title || '').slice(0, 60), at: Number(n.at) > 0 ? Number(n.at) : 0, desc: String(n.desc || '').slice(0, 400) } };
  }, 10);
  return json({ ok: true, ...(data || { next: {} }) });
}

// ── OBS 유튜브 홍보 대기 화면 (overlay-ad.html 이 30초마다 읽음 · 30초 캐시) ──
//   communities_info/{cid}/ovAd = [{ url, msg }] (최대 8개 · 커뮤니티 공통) · 내전 방송 설정 · 스크림 방송 설정 팝업에서 저장
//   영상 링크는 유튜브 oEmbed 로 제목 · 채널 이름을 받아요 (영상마다 6시간 캐시) · 채널 링크(@핸들 · /channel/)는 핸들만
function _ytParse(raw) {
  let u = String(raw || '').trim(); try { u = decodeURI(u); } catch (e) {}
  let m = u.match(/^https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (m) return { kind: 'video', vid: m[1], url: 'https://youtu.be/' + m[1] };
  m = u.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/(@[A-Za-z0-9._\-ㄱ-힝]{1,60}|channel\/UC[A-Za-z0-9_-]{22})/);
  if (m) return { kind: 'channel', vid: '', url: 'https://www.youtube.com/' + m[1], channel: m[1].startsWith('@') ? m[1] : '' };
  return null;
}
async function handleOverlayAdState(request, env) {
  const uq = new URL(request.url).searchParams, cid = uq.get('cid') || '', doom = uq.get('doom') || '';
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid) || (doom && !/^[A-Za-z0-9_-]{1,80}$/.test(doom))) return json({ ok: false, error: 'cid' }, 400);
  const dbUrl = env.FB_DATABASE_URL, aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const rd = async (path) => { try { const r = await fetch(`${dbUrl}/${path}.json${aq}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  // ?doom= 이면 그 멸망전 설정의 링크 (멸망전 스크림 공용) · 아니면 커뮤니티 공통 (내전 방송 설정)
  const data = await cachedFetch('overlay-ad-v1-' + cid + (doom ? '-d-' + doom : ''), async () => {
    const [name, ad] = doom
      ? await Promise.all([rd(`communities/${cid}/dooms/${doom}/name`), rd(`communities/${cid}/dooms/${doom}/ovAd`)])
      : await Promise.all([rd(`communities_info/${cid}/name`), rd(`communities_info/${cid}/ovAd`)]);
    const raw = Array.isArray(ad) ? ad : (ad && typeof ad === 'object' ? Object.values(ad) : []);
    const items = [];
    for (const x of raw.slice(0, 8)) {
      const p = _ytParse(x && x.url); if (!p) continue;
      const it = { kind: p.kind, vid: p.vid, url: p.url, title: '', channel: p.channel || '', msg: String((x && x.msg) || '').trim().slice(0, 200) };
      if (p.kind === 'video') {
        const oe = await cachedFetch('yt-oe-v1-' + p.vid, async () => {
          try {
            const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + p.vid));
            if (!r.ok) return { t: '', a: '' };
            const j = await r.json();
            return { t: String(j.title || '').slice(0, 120), a: String(j.author_name || '').slice(0, 60) };
          } catch (e) { return { t: '', a: '' }; }
        }, 21600);
        it.title = (oe && oe.t) || ''; it.channel = (oe && oe.a) || '';
      }
      items.push(it);
    }
    return { community: String(name || ''), items };
  }, 30);
  return json({ ok: true, ...(data || { items: [] }) });
}

// ── OBS 하이라이트 재생 화면 (overlay-highlight.html 이 10초마다 읽음) ──
//   운영진이 4·5단계 '방송 오버레이' 설정에 넣은 치지직 클립 (matches/{id}/_highlights · 넣을 때의 대진명이 같이 저장돼요)
//   ?game=all 이 아니면 마지막으로 클립을 넣은 대진의 클립만 (방금 끝난 경기 하이라이트)
//   클립 길이 · 제목 · 썸네일은 치지직 클립 정보에서 (못 받으면 길이 60초로)
async function handleOverlayHighlightState(request, env) {
  const u = new URL(request.url);
  const cid = u.searchParams.get('cid') || '', mid = u.searchParams.get('match') || '', all = u.searchParams.get('game') === 'all', sc = _ovScrimParam(u);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid) || sc === false || (!sc && !/^[A-Za-z0-9_-]{1,80}$/.test(mid))) return json({ ok: false, error: 'cid' }, 400);
  const dbUrl = env.FB_DATABASE_URL, aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const rd = async (path) => { try { const r = await fetch(`${dbUrl}/${path}.json${aq}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const data = await cachedFetch('overlay-hl-v1-' + cid + '-' + (sc ? 'sc-' + sc.doom + '-' + sc.scrim : mid) + (all ? '-all' : ''), async () => {
    const base = sc ? `communities/${cid}/doom_scrims/${sc.doom}/${sc.scrim}` : `communities/${cid}/matches/${mid}`;
    const [name, hl, community] = await Promise.all([rd(sc ? `communities/${cid}/dooms/${sc.doom}/name` : `${base}/name`), rd(`${base}/_highlights`), rd(`communities_info/${cid}/name`)]);
    let list = (Array.isArray(hl) ? hl : Object.values(hl || {})).filter(c => c && /^[A-Za-z0-9]{4,40}$/.test(String(c.uid || '')));
    list.sort((a, b) => (a.at || 0) - (b.at || 0));
    let label = '';
    if (!all && list.length) { label = String(list[list.length - 1].label || ''); list = list.filter(c => String(c.label || '') === label); }
    const clips = await Promise.all(list.slice(-30).map(async c => {
      const info = await cachedFetch('chzzk-clip-' + c.uid, async () => {
        try {
          const r = await fetch(`https://api.chzzk.naver.com/service/v1/clips/${c.uid}/detail`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', 'Accept': 'application/json' } });
          const j = r.ok ? await r.json() : null; const ct = j && j.content;
          return ct ? { title: ct.clipTitle || '', thumb: ct.thumbnailImageUrl || '', duration: Number(ct.duration) || 0, channel: (ct.optionalProperty && ct.optionalProperty.ownerChannel && ct.optionalProperty.ownerChannel.channelName) || '' } : { duration: 0 };
        } catch (e) { return { duration: 0 }; }
      }, 86400);
      return { uid: c.uid, label: String(c.label || ''), memo: String(c.memo || '').slice(0, 60), title: (info && info.title) || '', thumb: (info && info.thumb) || '', duration: Math.min(180, (info && info.duration) || 60) };
    }));
    return { community: String(community || ''), match: String(name || '내전').slice(0, 60), label, clips };
  }, 10);
  return json({ ok: true, ...(data || { clips: [] }) });
}

// ── 치지직 클립 영상 파일 주소 (하이라이트 화면이 <video> 로 바로 자동 재생하려고) ──
//   퍼가기 플레이어는 자동 재생이 안 돼서: play-info/clip/{클립ID} → videoId · inKey → neonplayer 재생 정보에서 mp4 주소
//   (치지직 비공식 주소라 바뀔 수 있어요 · 못 찾으면 mp4: null → 화면은 퍼가기 플레이어로 돌아가요) · 10분 캐시(주소에 만료가 있어서)
async function handleChzzkClipSrc(request, env) {
  const uid = new URL(request.url).searchParams.get('uid') || '';
  if (!/^[A-Za-z0-9]{4,40}$/.test(uid)) return json({ ok: false, error: 'uid' }, 400);
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  const data = await cachedFetch('chzzk-clip-src-v1-' + uid, async () => {
    const out = { mp4: null, title: '', duration: 0, why: '' };
    try {
      const r = await fetch(`https://api.chzzk.naver.com/service/v1/play-info/clip/${uid}`, { headers: { 'User-Agent': UA, 'Accept': 'application/json', 'Referer': 'https://chzzk.naver.com/', 'Origin': 'https://chzzk.naver.com' } });
      const j = r.ok ? await r.json() : null, ct = j && j.content;
      if (!ct || !ct.videoId || !ct.inKey) { out.why = 'play-info ' + (r && r.status) + (ct && ct.adult ? ' (성인 클립)' : ''); return out; }
      out.title = ct.contentTitle || '';
      const pb = `https://apis.naver.com/neonplayer/vodplay/v2/playback/${ct.videoId}?key=${encodeURIComponent(ct.inKey)}`;
      const reps = [];
      // 1) JSON 형태
      try {
        const rj = await fetch(pb, { headers: { 'User-Agent': UA, 'Accept': 'application/json', 'Referer': 'https://chzzk.naver.com/' } });
        if (rj.ok) {
          const t = await rj.text();
          let pj = null; try { pj = JSON.parse(t); } catch (e) {}
          if (pj) {
            const per = [].concat(pj.period || (pj.MPD && pj.MPD.Period) || []);
            per.forEach(p => [].concat(p.adaptationSet || p.AdaptationSet || []).forEach(a => {
              const am = String(a.mimeType || '');
              [].concat(a.representation || a.Representation || []).forEach(rp => {
                const mt = String(rp.mimeType || am);
                const bu = [].concat(rp.baseURL || rp.BaseURL || []).map(b => typeof b === 'string' ? b : (b && (b.value || b['#text']))).filter(Boolean)[0];
                if (bu && /mp4/.test(mt)) reps.push({ url: bu, h: Number(rp.height) || 0, bw: Number(rp.bandwidth) || 0 });
              });
            }));
            const dur = per[0] && (per[0].duration || pj.mediaPresentationDuration);
            if (dur) out.duration = _isoDurSec(dur);
          } else _mpdReps(t, reps, out);
        }
      } catch (e) {}
      // 2) DASH(XML) 형태
      if (!reps.length) {
        try {
          const rx = await fetch(pb, { headers: { 'User-Agent': UA, 'Accept': 'application/dash+xml', 'Referer': 'https://chzzk.naver.com/' } });
          if (rx.ok) _mpdReps(await rx.text(), reps, out);
        } catch (e) {}
      }
      const ok = reps.filter(x => /^https:\/\//.test(x.url)).sort((a, b) => ((b.h <= 1080) - (a.h <= 1080)) || (b.h - a.h) || (b.bw - a.bw));
      out.mp4 = ok.length ? ok[0].url : null;
      if (!out.mp4) out.why = 'mp4 없음';
    } catch (e) { out.why = String(e && e.message || e); }
    return out;
  }, 600);
  return json({ ok: true, uid, ...(data || {}) });
}
function _isoDurSec(v) {
  if (typeof v === 'number') return v > 1000 ? Math.round(v / 1000) : Math.round(v);
  const m = String(v || '').match(/PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?/);
  return m ? Math.round((+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0)) : 0;
}
function _mpdReps(xml, reps, out) {
  const d = String(xml || '').match(/mediaPresentationDuration="([^"]+)"/); if (d) out.duration = _isoDurSec(d[1]);
  (String(xml || '').match(/<AdaptationSet[\s\S]*?<\/AdaptationSet>/g) || []).forEach(a => {
    const am = (a.match(/<AdaptationSet[^>]*mimeType="([^"]+)"/) || [])[1] || '';
    (a.match(/<Representation[\s\S]*?<\/Representation>/g) || []).forEach(rp => {
      const mt = (rp.match(/^<Representation[^>]*mimeType="([^"]+)"/) || [])[1] || am;
      const bu = (rp.match(/<BaseURL>([^<]+)<\/BaseURL>/) || [])[1];
      if (bu && /mp4/.test(mt)) reps.push({ url: bu.replace(/&amp;/g, '&'), h: +((rp.match(/height="(\d+)"/) || [])[1] || 0), bw: +((rp.match(/bandwidth="(\d+)"/) || [])[1] || 0) });
    });
  });
}

// ── OBS 경기 대기 화면 (overlay-wait.html 이 1분마다 읽음 · 1분 캐시) ──
//   지금 대진(블루·레드 10명) + 멤버별 deeplol 내전 기록(판수·승·KDA·모스트) · 커뮤니티 레이팅 · 최근 레이팅 기록
//   + 이 커뮤니티에서 진행 중인 멸망전의 후원 배너
async function handleOverlayWaitState(request, env) {
  const u = new URL(request.url);
  const cid = u.searchParams.get('cid') || '', fixed = u.searchParams.get('match') || '', sc = _ovScrimParam(u);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid) || (fixed && !/^[A-Za-z0-9_-]{1,80}$/.test(fixed)) || sc === false) return json({ ok: false, error: 'cid' }, 400);
  const dbUrl = env.FB_DATABASE_URL, aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const sep = aq ? '&' : '?';
  const rd = async (path, q) => { try { const r = await fetch(`${dbUrl}/${path}.json${aq}${q ? sep + q : ''}`); return r.ok ? await r.json() : null; } catch (e) { return null; } };
  const base = await _overlayData(cid, fixed, env, sc);
  const extra = await cachedFetch('overlay-wait-v1-' + cid, async () => {
    const [serverId, ratings, hist, dooms] = await Promise.all([
      rd(`communities_info/${cid}/deeplolServerId`),
      cachedFetch(`ratings-${cid}-default`, async () => (await rd(`communities/${cid}/ratings/default`)) || {}, 21600),
      rd(`communities/${cid}/rating_history`, 'orderBy=%22%24key%22&limitToLast=40'),
      rd(`communities/${cid}/dooms`),
    ]);
    // deeplol 커뮤니티 멤버 (닉네임#태그 → deeplol puu_id · 내전 판수·승·KDA·모스트)
    let list = [];
    if (serverId) {
      const si = await cachedFetch(`server-info-${serverId}`, async () => {
        const r = await fetch(`https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId}`, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', 'Referer': 'https://www.deeplol.gg/', 'Origin': 'https://www.deeplol.gg', 'Accept': 'application/json, text/plain, */*', 'Accept-Language': 'ko-KR,ko;q=0.9' } }).catch(() => null);
        return r && r.ok ? await r.json() : null;
      }, 3600);
      list = (si && si.tournament_stats && si.tournament_stats.tournament_stats_all_list) || [];
    }
    const byKey = {};
    list.forEach(m => { if (m && m.puu_id) byKey[(String(m.riot_name || '') + '#' + String(m.riot_tag || '')).toLowerCase().replace(/\s+/g, '')] = m; });
    // 진행 중인 멸망전 후원 배너
    const banners = [];
    Object.values(dooms || {}).forEach(d => {
      if (!d || !d.id || (d.status || 'open') === 'ended') return;
      (Array.isArray(d.banners) ? d.banners : Object.values(d.banners || {})).forEach(b => { if (b && /^https:\/\/raw\.githubusercontent\.com\//.test(String(b.img || ''))) banners.push({ img: String(b.img), name: String(b.name || '').slice(0, 80), doom: String(d.name || '멸망전').slice(0, 40) }); });
    });
    return { byKey, ratings: ratings || {}, hist: hist || {}, banners: banners.slice(0, 40) };
  }, 60);
  const ex = extra || { byKey: {}, ratings: {}, hist: {}, banners: [] };
  const histKeys = Object.keys(ex.hist || {}).sort();
  const enrich = (t) => {
    if (!t) return t;
    return Object.assign({}, t, { members: (t.members || []).map(m => {
      const dm = ex.byKey[(String(m.name || '') + '#' + String(m.tag || '')).toLowerCase().replace(/\s+/g, '')] || null;
      const pu = dm ? dm.puu_id : null;
      const r = pu ? ex.ratings[pu] : null;
      const log = pu ? histKeys.map(k => { const e = ex.hist[k] && ex.hist[k][pu]; return e && typeof e.rating === 'number' ? { k, rating: Math.round(e.rating), delta: Math.round(e.delta || 0), ts: e.timestamp || 0 } : null; }).filter(Boolean).slice(-15) : [];
      return Object.assign({}, m, {
        puu: pu, games: dm ? (dm.cnt || 0) : null, wins: dm ? (dm.win || 0) : null, kda: dm && dm.kda ? Math.round(dm.kda * 100) / 100 : null,
        most3: dm ? (dm.most_three_champ || []).slice(0, 3) : [], mostPos: dm ? (dm.most_position || '') : '',
        rating: r ? { current: Math.round(r.current || 0), games: r.games || 0, delta: Math.round(r.delta || 0) } : null, log,
      });
    }) });
  };
  const d = base || { idle: true };
  return json({ ok: true, ...d, blue: enrich(d.blue), red: enrich(d.red), banners: ex.banners });
}

// ── 메인(앱) 디스코드 로그인 ──
function _dlNonceOk(n) { return typeof n === 'string' && /^[A-Za-z0-9_-]{24,64}$/.test(n); }
// 맡겨 둔 로그인 결과 받아 가기 (한 번 받으면 지워요)
async function handleDiscordLoginRelay(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  if (!_dlNonceOk(body.nonce)) return json({ ok: false, error: 'nonce' }, 400);
  const aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const url = `${env.FB_DATABASE_URL}/discord_login_relay/${body.nonce}.json${aq}`;
  const r = await fetch(url); const v = r.ok ? await r.json() : null;
  if (!v) return json({ ok: true, pending: true });
  await fetch(url, { method: 'DELETE' }).catch(() => {});
  if (!v.at || Date.now() - v.at > 15 * 60 * 1000 || !_dmVerifyDiscord(v.dtoken)) return json({ ok: false, error: '로그인이 만료됐어요. 다시 로그인해 주세요' });
  return json({ ok: true, dtoken: v.dtoken, user: v.user });
}
// 내가 등록된 커뮤니티: communities/{cid}/discord_profiles/{did} 에 소환사가 등록돼 있으면 소속
//   요청할 때마다 로그인 토큰을 30일 새로 늘려 줘요 (앱을 계속 쓰면 로그인이 안 풀려요)
async function handleMyCommunities(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  _setSignKey(env);
  const d = _dmVerifyDiscord(body.dtoken);
  if (!d) return json({ ok: false, expired: true, error: '디스코드 로그인이 만료됐어요' });
  const cids = (Array.isArray(body.cids) ? body.cids : []).map(String).filter(c => /^[A-Za-z0-9_-]{1,80}$/.test(c)).slice(0, 300);
  const aq = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const mine = [];
  for (let i = 0; i < cids.length; i += 25) {
    await Promise.all(cids.slice(i, i + 25).map(async cid => {
      try {
        const r = await fetch(`${env.FB_DATABASE_URL}/communities/${cid}/discord_profiles/${d.did}/riotName.json${aq}`);
        const v = r.ok ? await r.json() : null;
        if (v) mine.push(cid);
      } catch (e) {}
    }));
  }
  const dtoken = _dmSignDiscord({ id: d.did, displayName: d.name, avatar: d.av });
  return json({ ok: true, cids: mine, dtoken, user: { id: d.did, displayName: d.name } });
}

// 코멘트 읽기
async function handleCommentRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId } = body;
  if (!communityId || !puuId) return json({ok:false,error:'필수 파라미터 누락'},400);
  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const res = await fetch(`${dbUrl}/communities/${communityId}/comments/${puuId}.json${authQ}`);
  if (!res.ok) return json({ok:false,error:'조회 실패'},500);
  const data = await res.json();
  return json({ ok: true, data: data || {} });
}

// 코멘트 작성 (이미 인증된 유저 - discordId 검증)
async function handleCommentWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, text, discordId, username, displayName, avatar } = body;
  if (!communityId || !puuId || !text || !discordId) return json({ok:false,error:'필수 파라미터 누락'},400);
  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const commentId = 'dc_' + discordId + '_' + Date.now();
  const comment = { discordId, username: username||'', displayName: displayName||username||'', avatar: avatar||null, text: text.trim().slice(0,500), createdAt: Date.now() };
  const res = await fetch(`${dbUrl}/communities/${communityId}/comments/${puuId}/${commentId}.json${authQ}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(comment)
  });
  if (!res.ok) return json({ok:false,error:'저장 실패'},500);
  return json({ ok: true, comment: { id: commentId, ...comment } });
}

// 코멘트 삭제 (본인만)
async function handleCommentDelete(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, commentId, discordId } = body;
  if (!communityId || !puuId || !commentId || !discordId) return json({ok:false,error:'필수 파라미터 누락'},400);
  // commentId가 본인 것인지 확인 (dc_{discordId}_ 로 시작)
  if (!commentId.startsWith('dc_' + discordId + '_')) return json({ok:false,error:'권한 없음'},403);
  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/comments/${puuId}/${commentId}.json${authQ}`, { method: 'DELETE' });
  return json({ ok: true });
}

// ── 개인 메모장 ──

// publicRead에 memos 경로 추가는 불필요 (discordId 기반 자체 검증)

async function handleMemoWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, discordId, text, isAdmin, adminToken, displayName, username, avatar } = body;
  if (!communityId || !puuId || !discordId) return json({ok:false,error:'필수 파라미터 누락'},400);

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';

  // 관리자는 adminToken으로 검증
  if (isAdmin && adminToken) {
    const session = getSession(adminToken);
    if (!session || session.role !== 'master') return json({ok:false,error:'관리자 권한 없음'},403);
  }

  const path = `communities/${communityId}/memos/${discordId}/${puuId}`;
  const memo = { text: (text || '').slice(0, 2000), updatedAt: Date.now(), discordId, displayName: displayName || '', username: username || '', avatar: avatar || null };
  const res = await fetch(`${dbUrl}/${path}.json${authQ}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(memo)
  });
  if (!res.ok) return json({ok:false,error:'저장 실패'},500);
  return json({ ok: true });
}

async function handleMemoRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, discordId, isAdmin, adminToken } = body;
  if (!communityId || !puuId) return json({ok:false,error:'필수 파라미터 누락'},400);

  const dbUrl = env.FB_DATABASE_URL;
  const secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';

  // 관리자: 해당 유저의 모든 메모 조회 (shallow로 discordId 목록만 먼저)
  if (isAdmin && adminToken) {
    const session = getSession(adminToken);
    if (session && session.role === 'master' || (session && session.role === 'admin')) {
      // shallow로 discordId 목록만 가져오기
      const shallowQ2 = authQ ? authQ+'&shallow=true' : '?shallow=true';
      const keysRes = await fetch(`${dbUrl}/communities/${communityId}/memos.json${shallowQ2}`);
      if (!keysRes.ok) return json({ ok: true, data: {}, isAdmin: true });
      const dcIds = await keysRes.json();
      if (!dcIds) return json({ ok: true, data: {}, isAdmin: true });
      // 각 discordId의 해당 puuId 메모만 병렬 조회
      const memoResults = await Promise.all(
        Object.keys(dcIds).map(dcId =>
          fetch(`${dbUrl}/communities/${communityId}/memos/${dcId}/${puuId}.json${authQ}`)
            .then(r => r.json())
            .then(d => ({ dcId, d }))
            .catch(() => ({ dcId, d: null }))
        )
      );
      const result = {};
      memoResults.forEach(({ dcId, d }) => { if (d && d.text) result[dcId] = d; });
      return json({ ok: true, data: result, isAdmin: true });
    }
  }

  // 일반 유저: 자신의 메모만
  if (!discordId) return json({ok:false,error:'discordId 없음'},400);
  const path = `communities/${communityId}/memos/${discordId}/${puuId}`;
  const res = await fetch(`${dbUrl}/${path}.json${authQ}`);
  if (!res.ok) return json({ok:false,error:'조회 실패'},500);
  const data = await res.json();
  return json({ ok: true, data: data || null });
}


// ── 공통 관리자 인증 헬퍼 ──
async function verifyAdmin(token, adminId, adminPw, communityId, env) {
  // 1. 세션 토큰
  const session = getSession(token);
  if (session && (session.role === 'master' || session.role === 'admin')) return session;

  if (!adminId || !adminPw) return null;

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  // 2. master 검증
  try {
    const saltRes = await fetch(dbUrl + '/master/salt.json' + authQ);
    if (saltRes.ok) {
      const salt = await saltRes.json();
      if (salt) {
        const enc = new TextEncoder();
        const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(adminPw + salt));
        const hashHex = Array.from(new Uint8Array(hashBuf)).map(b=>b.toString(16).padStart(2,'0')).join('');
        const mr = await fetch(dbUrl + '/master.json' + authQ);
        if (mr.ok) {
          const master = await mr.json();
          if (master && master.id === adminId && master.pw === hashHex) {
            return { role: 'master', id: adminId };
          }
        }
      }
    }
  } catch(e) {}

  // 3. community admin 검증
  if (communityId) {
    try {
      const _adminListData = await cachedFetch(`admin-list-${communityId}`, async () => { const r = await fetch(`${dbUrl}/communities_info/${communityId}/adminList.json${authQ}`); return r.ok ? await r.json() : null; }, 1800);
      if (_adminListData !== null) { const adminListRes = { ok: true, _data: _adminListData };
        const adminList = await adminListRes.json();
        if (adminList && Array.isArray(adminList)) {
          const enc = new TextEncoder();
          const hashBuf = await crypto.subtle.digest('SHA-256', enc.encode(adminPw));
          const hashHex = Array.from(new Uint8Array(hashBuf)).map(b=>b.toString(16).padStart(2,'0')).join('');
          const found = adminList.find(a => a.id === adminId && a.pw === hashHex);
          if (found) return { role: 'admin', id: adminId };
        }
      }
    } catch(e) {}
  }
  return null;
}

// ── 주간 미션 ──

// 현재 주 키 (KST 기준 YYYY_Www)
function getWeekKey(date) {
  const kst = new Date(date.getTime() + 9 * 3600 * 1000);
  const day = kst.getUTCDay(); // 0=일, 1=월
  const monday = new Date(kst);
  monday.setUTCDate(kst.getUTCDate() - ((day + 6) % 7));
  const y = monday.getUTCFullYear();
  const start = new Date(Date.UTC(y, 0, 1));
  const week = Math.ceil(((monday - start) / 86400000 + start.getUTCDay() + 1) / 7);
  return `${y}_W${String(week).padStart(2,'0')}`;
}

// 미션 설정 읽기 (공개) - 10분 캐시
async function handleWeeklyMissionConfigRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const data = await cachedFetch(
    `wm-config-${communityId}`,
    async () => {
      const res = await fetch(`${dbUrl}/communities/${communityId}/weekly_missions/config.json${authQ}`);
      return await res.json();
    },
    21600 // 6시간
  );
  // 내전 종류 (미션 "종류별 내전" 고르기용)
  const types = await cachedFetch(`wm-types-${communityId}`, async () => {
    const r = await fetch(`${dbUrl}/communities/${communityId}/match_types.json${authQ}`); const t = r.ok ? await r.json() : null;
    return Object.entries(t || {}).map(([id, v]) => ({ id, name: String((v && (v.name || v.label)) || id).slice(0, 30) })).filter(x => /^[A-Za-z0-9_-]{1,60}$/.test(x.id));
  }, 600).catch(() => []);
  return json({ ok:true, data: data || [], types });
}

// 미션 설정 저장 (마스터만)
async function handleWeeklyMissionConfigWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId } = body;
  if (!communityId || !/^[A-Za-z0-9_-]{1,80}$/.test(String(communityId))) return json({ok:false,error:'communityId 없음'},400);
  // 🔒 포인트 보상이 걸려 있어서 관리자(이 커뮤니티) · 마스터만 저장할 수 있어요
  const ses = body.token ? getSession(body.token) : null;
  const okAdm = ses && (ses.role === 'master' || (ses.role === 'admin' && (!ses.communityId || String(ses.communityId) === String(communityId))));
  if (!okAdm) return json({ok:false,error:'관리자 로그인이 필요해요 (다시 로그인해 주세요)'},403);
  const seen = new Set(), ids = new Set();
  const missions = (Array.isArray(body.missions) ? body.missions : []).slice(0, 30).map(m => {
    const th = Math.floor(Number(m && m.threshold));
    const kind = _WM_KINDS[m && m.kind] ? m.kind : 'games';
    let param = '';
    if (kind === 'lane') { param = _WM_LANES.includes(m.param) ? m.param : ''; if (!param) return null; }
    if (kind === 'type') param = /^[A-Za-z0-9_-]{1,60}$/.test(String(m.param || '')) ? String(m.param) : 'normal';
    const sig = kind + ':' + param + ':' + th;
    if (!(th >= 1 && th <= 500) || seen.has(sig)) return null; seen.add(sig);
    let id = /^[A-Za-z0-9_-]{1,24}$/.test(String(m.id || '')) ? String(m.id) : (kind === 'games' ? 'g' + th : 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    if (ids.has(id)) id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); ids.add(id);
    const pts = Math.max(0, Math.min(1e9, Math.floor(Number(m.pts) || 0)));
    return { id, kind, param, threshold: th, emoji: String(m.emoji || '').slice(0, 8), label: String(m.label || '').slice(0, 40), ptsOn: !!(m.ptsOn && pts > 0), pts: m.ptsOn && pts > 0 ? pts : 0 };
  }).filter(Boolean);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/weekly_missions/config.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(missions)
  });
  // 캐시 무효화
  await invalidateCache(`wm-config-${communityId}`);
  return json({ ok:true });
}

// 이번 주 내전 게임 수 계산
async function handleWeeklyMissionCount(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, platform } = body;
  if (!communityId || !puuId) return json({ok:false,error:'필수 파라미터 없음'},400);
  const r = await _wmCount(env, communityId, puuId, platform, false);
  return json(Object.assign({ ok:true }, r));
}
// 서버가 직접 세는 이번 주 판수 (force: 1시간 캐시 무시 · 포인트 보상 확인용)
async function _wmCount(env, communityId, puuId, platform, force) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const weekKey = getWeekKey(new Date());

  // 캐시 확인 (1시간)
  const cacheRes = await fetch(`${dbUrl}/communities/${communityId}/weekly_missions/counts/${puuId}/${weekKey}.json${authQ}`);
  const cached = await cacheRes.json();
  if (!force && cached && cached.updatedAt && Date.now() - cached.updatedAt < 3600000) {
    return { count: cached.count, weekKey, cached: true };
  }

  // KST 이번주 월요일 00:00 타임스탬프
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 3600 * 1000);
  const day = kst.getUTCDay();
  const monday = new Date(kst);
  monday.setUTCDate(kst.getUTCDate() - ((day + 6) % 7));
  monday.setUTCHours(0, 0, 0, 0);
  const mondayTs = monday.getTime() - 9 * 3600 * 1000; // UTC로 변환

  // 커뮤니티 멤버 puu_id 목록 (딥롤 server_info)
  let communityPuuIds = new Set();
  try {
    const serverId = await cachedFetch(`deeplol-sid-${communityId}`, async () => { const r = await fetch(`${dbUrl}/communities_info/${communityId}/deeplolServerId.json${authQ}`); return r.ok ? await r.json() : null; }, 21600);
    if (serverId) {
      const sRes = await fetch(`https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId}`, {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.deeplol.gg/' }
      });
      if (sRes.ok) {
        const sData = await sRes.json();
        const list = sData?.tournament_stats?.tournament_stats_all_list || [];
        list.forEach(m => { if (m.puu_id) communityPuuIds.add(m.puu_id); });
      }
    }
  } catch(e) {}

  // 딥롤 match-list API로 이번 주 게임 가져오기
  const plat = (platform || 'KR').toLowerCase();
  let count = 0;
  try {
    let offset = 0;
    const PAGE = 20;
    while (true) {
      const mlRes = await fetch(
        `https://b2c-api-cdn.deeplol.gg/match/matches?puu_id=${encodeURIComponent(puuId)}&platform_id=${plat}&offset=${offset}&count=${PAGE}&queue_type=CUSTOM&champion_id=0&only_list=1&last_updated_at=1`,
        { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Referer': 'https://www.deeplol.gg/' } }
      );
      if (!mlRes.ok) { console.log('[weekly] match API 실패:', mlRes.status); break; }
      const mlData = await mlRes.json();
      const matches = mlData?.match_list || mlData?.matches || [];
      console.log('[weekly] offset:', offset, 'matches:', matches.length);
      if (!matches.length) break;

      let shouldStop = false;
      for (const m of matches) {
        const ts = (m.creation_timestamp || 0) * 1000;
        if (ts < mondayTs) { shouldStop = true; break; }
        // 커스텀 게임이고 커뮤니티 멤버 4명 이상 포함
        const puuList = m.puu_id_list || [];
        const overlap = communityPuuIds.size > 0
          ? puuList.filter(id => communityPuuIds.has(id)).length
          : 5; // 커뮤니티 멤버 로드 실패 시 커스텀 게임 전체 카운트
        if (overlap >= 4) count++;
      }
      if (shouldStop || matches.length < PAGE) break;
      offset += PAGE;
    }
  } catch(e) {}

  // 캐시 저장
  await fetch(`${dbUrl}/communities/${communityId}/weekly_missions/counts/${puuId}/${weekKey}.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ count, updatedAt: Date.now() })
  });

  return { count, weekKey, cached: false };
}

// 리워드 수령
async function handleWeeklyMissionReward(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  // 🔒 이제 본인만 (디스코드 로그인) 받을 수 있어요 → points API 의 op 'wm-claim' 으로 받아요 (포인트 보상 함께)
  return json({ ok:false, error:'페이지를 새로고침한 뒤 다시 수령해 주세요', reload:true }, 410);
}

// 리워드 현황 읽기 (allData용 배치)
async function handleWeeklyMissionRewardsRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const weekKey = getWeekKey(new Date());
  const res = await fetch(`${dbUrl}/communities/${communityId}/weekly_missions/rewards.json${authQ}`);
  const data = await res.json() || {};
  // 이번 주 수령 데이터만 추출
  const result = {};
  Object.entries(data).forEach(([puuId, weeks]) => {
    if (weeks && weeks[weekKey]) result[puuId] = weeks[weekKey];
  });
  return json({ ok:true, data: result, weekKey });
}

// ══ 🎯 주간 미션 종류 ══
//   games: 딥롤 내전 판수(기존) · 나머지는 사이트 · 포인트 · 멸망전 · 사법부 · 디스코드 기록으로 서버가 직접 세요
const _WM_KINDS = {
  games:  { name: '내전 판수', unit: '판' },
  wins:   { name: '내전 승리', unit: '승' },
  host:   { name: '내전 진행', unit: '회' },
  lane:   { name: '라인 플레이', unit: '판' },
  type:   { name: '종류별 내전', unit: '판' },
  dcjoin: { name: '디스코드 내전 참가', unit: '회' },
  attend: { name: '출석', unit: '일' },
  send:   { name: '송금', unit: '명' },
  buy:    { name: '상점 구매', unit: '회' },
  bet:    { name: '멸망전 배팅 참여', unit: '경기' },
  bethit: { name: '멸망전 배팅 적중', unit: '회' },
  clean:  { name: '클린 내전', unit: '판' },
};
const _WM_LANES = ['top', 'jg', 'mid', 'bot', 'sup'];
function _wmLane(v) { const s = String(v || '').trim(); return LANE_MAP[s] || LANE_MAP[s.toLowerCase()] || ({ jungle: 'jg', middle: 'mid', bottom: 'bot', utility: 'sup', adc: 'bot', support: 'sup' })[s.toLowerCase()] || ''; }
// 설정 정리 (예전 설정: kind 없음 → 판수 미션 · id 는 'g'+판수)
function _wmNorm(cfg) {
  const L = Array.isArray(cfg) ? cfg : Object.values(cfg || {});
  return L.filter(m => m && Math.floor(Number(m.threshold)) >= 1).map(m => {
    const kind = _WM_KINDS[m.kind] ? m.kind : 'games', th = Math.floor(Number(m.threshold));
    return { id: /^[A-Za-z0-9_-]{1,24}$/.test(String(m.id || '')) ? String(m.id) : 'g' + th, kind, threshold: th, param: String(m.param || ''),
      emoji: String(m.emoji || ''), label: String(m.label || ''), ptsOn: !!m.ptsOn, pts: Math.max(0, _ptInt(m.pts)) };
  });
}
function _wmClaimed(list, m) { return Array.isArray(list) && (list.includes(m.id) || (m.kind === 'games' && m.id === 'g' + m.threshold && list.includes(m.threshold))); }
function _wmWeek() {
  const now = Date.now(), kst = new Date(now + 9 * 3600e3), dow = kst.getUTCDay();
  const mon = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() - ((dow + 6) % 7)) - 9 * 3600e3;
  return { a: mon, z: mon + 7 * 864e5, key: getWeekKey(new Date(now)) };
}
// 딥롤 puu_id → 디스코드 (본계정 · 부계정)
async function _wmDidOfPuu(env, cid, puuId) {
  const profs = await cachedFetch(`wm-profs-${cid}`, async () => await _amRd(env, `communities/${cid}/discord_profiles`) || {}, 300);
  for (const [k, p] of Object.entries(profs || {})) if (p && p.dlPuuid === puuId) return String(p.discordId || k);
  for (const [k, p] of Object.entries(profs || {})) { if (!p) continue; const blk = p.subBlock || {}; if (Object.entries(p.subAccounts || {}).some(([sk, a]) => a && !blk[sk] && a.dlPuuid === puuId)) return String(p.discordId || k); }
  return null;
}
// 한 사람(디스코드)의 이번 주 기록 → 미션 종류별 숫자
async function _wmProgress(env, cid, did) {
  const W = _wmWeek();
  return await cachedFetch(`wm-prog-${cid}-${did}-${W.key}`, async () => {
    const { dbUrl, authQ } = _amBase(env), QS = authQ ? authQ + '&' : '?';
    const prof = await _amRd(env, `communities/${cid}/discord_profiles/${did}`) || {};
    const P = new Set(), K = new Set(), key = (n, t) => (String(n || '') + '#' + String(t || '')).toLowerCase().replace(/\s+/g, '');
    if (prof.riotPuuid) P.add(String(prof.riotPuuid)); if (prof.riotName) K.add(key(prof.riotName, prof.riotTag));
    const blk = prof.subBlock || {};
    Object.entries(prof.subAccounts || {}).forEach(([sk, a]) => { if (!a || blk[sk]) return; if (a.riotPuuid) P.add(String(a.riotPuuid)); if (a.riotName) K.add(key(a.riotName, a.riotTag)); });
    const isMe = (x, f) => !!x && ((x.puuid && P.has(String(x.puuid))) || (f && f.puuid && P.has(String(f.puuid))) || K.has(key(x.name || (f && f.name), x.tag || (f && f.tag))) || (f && f.discordId && String(f.discordId) === did) || (x.discordId && String(x.discordId) === did));
    const mk = (n) => String(Math.floor(n)).padStart(13, '0');
    const [ms, hosts, wl, jus, doomBets, doomLogs] = await Promise.all([
      cachedFetch(`wm-matches-${cid}-${W.key}`, async () => { const r = await fetch(`${dbUrl}/communities/${cid}/matches.json${QS}orderBy="$key"&startAt="match_${W.a - 30 * 864e5}"`); return r.ok ? (await r.json() || {}) : {}; }, 180),
      cachedFetch(`wm-hosts-${cid}`, async () => await _amRd(env, `communities/${cid}/hosts`) || {}, 600),
      fetch(`${dbUrl}/points/${cid}/wlog/${did}.json${QS}orderBy="$key"&startAt="${W.a.toString(36).padStart(9, '0')}"`).then(r => r.ok ? r.json() : null).catch(() => null),
      _amRd(env, `justice/${cid}/users/${did}`),
      cachedFetch(`wm-doombets-${cid}`, async () => await _amRd(env, `communities/${cid}/doom_bets`) || {}, 180),
      cachedFetch(`wm-doomlog-${cid}`, async () => await _amRd(env, `communities/${cid}/doom_bet_log`) || {}, 180),
    ]);
    const out = { wins: 0, host: 0, games: 0, lane: { top: 0, jg: 0, mid: 0, bot: 0, sup: 0 }, type: { aram: 0, normal: 0 }, dcjoin: 0, attend: 0, send: 0, buy: 0, bet: 0, bethit: 0, pen: 0 };
    // 진행자 이름 (호스트 등록에 이 디스코드가 연결된 이름)
    const myHosts = new Set(Object.values(hosts || {}).filter(h => h && h.name && h.discord && String(h.discord.id) === did).map(h => String(h.name)));
    for (const [mid, m] of Object.entries(ms || {})) {
      if (!m || _isJjong(m)) continue;
      const created = Number(m.createdAt) || Number((/^match_(\d+)/.exec(mid) || [])[1]) || 0;
      const tm = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(m.time || ''));
      const t = tm ? Date.UTC(+tm[1], +tm[2] - 1, +tm[3], +tm[4], +tm[5]) - 9 * 3600e3 : created;
      const mem = {}; _amList(m._members).forEach(x => { if (x && x.id != null) mem[String(x.id)] = x; });
      // 디스코드 내전 포스트 참가 (이번 주에 디스코드로 넣은 기록 · 대기 포함)
      if ([].concat(_amList(m._members), _amList(m._waitlist).map(w => (w && w.waiter) || w)).some(x => x && String(x.discordId || '') === did && Number(x.joinedAt) >= W.a && Number(x.joinedAt) < W.z)) out.dcjoin++;
      if (!t || t < W.a || t >= W.z) continue;
      // 진행 (진행자 랭킹과 같은 기준: 4단계 이상)
      const scr = String(m._currentScreen || '');
      if (myHosts.size && (m.status === '내전 종료' || m.status === '내전 진행' || scr === 'screen-4' || scr === 'screen-5') && String(m.admin || '').split(/\s*,\s*/).some(n => myHosts.has(n.trim()))) out.host++;
      // 판 (결과가 들어간 게임)
      const slot = {}; _amList(m._laneTeams).forEach(tt => _WM_LANES.forEach(s => { const x = tt && tt.slots && tt.slots[s]; if (x && x.id != null) slot[String(x.id)] = s; }));
      for (const rm of _amList(m._resultMatches)) {
        if (!rm || (rm.winner !== 'a' && rm.winner !== 'b')) continue;
        let side = null, me = null;
        for (const [sd, tt] of [['a', rm.teamA], ['b', rm.teamB]]) for (const x of _amList(tt && tt.members)) { if (isMe(x, mem[String(x.id)])) { side = sd; me = x; break; } }
        if (!side) continue;
        out.games++;
        if (rm.winner === side) out.wins++;
        if (m.isAram === true) out.type.aram++; else out.type.normal++;
        if (m.matchType) out.type[String(m.matchType)] = (out.type[String(m.matchType)] || 0) + 1;
        const f = mem[String(me.id)] || {};
        const ln = slot[String(me.id)] || _wmLane(me.lane || me.pos || me._lane) || _wmLane(f.mainLane);
        if (ln && out.lane[ln] != null && m.isAram !== true) out.lane[ln]++;
      }
    }
    // 포인트 (출석 날 · 송금 받은 사람 · 상점 구매)
    const days = new Set(), tos = new Set();
    Object.values(wl || {}).forEach(e => {
      if (!e || !(e.t >= W.a && e.t < W.z)) return;
      if (e.k === 'attend' && String(e.to) === did) days.add(_ptDay(e.t));
      if (e.k === 'send' && String(e.fr) === did && e.to) tos.add(String(e.to));
      if (e.k === 'buy' && String(e.fr) === did && !e.by) out.buy++;
    });
    out.attend = days.size; out.send = tos.size;
    // 멸망전 배팅 (이번 주에 건 경기 수 · 이번 주에 정산된 적중)
    // 블라인드 배팅에서 걸었다가 전부 뺀 경기는 세지 않아요 (이번 주 순수하게 건 금액 > 0)
    Object.entries(doomLogs || {}).forEach(([dId, mm]) => Object.entries(mm || {}).forEach(([mId, lg]) => {
      let net = 0, any = false;
      Object.values(lg || {}).forEach(x => { if (x && String(x.did) === did && x.at >= W.a && x.at < W.z) { net += Number(x.amt) || 0; if (Number(x.amt) > 0) any = true; } });
      if (any && net > 0) out.bet++;
    }));
    Object.values(doomBets || {}).forEach(mm => Object.values(mm || {}).forEach(b => { const st = b && b._settled, mine = b && b[did]; if (st && mine && mine.side && st.winner === mine.side && st.at >= W.a && st.at < W.z) out.bethit++; }));
    // 사법부: 이번 주에 받은 처분 (시스템 전환 제외)
    Object.values((jus && jus.pens) || {}).forEach(p => { if (p && p.t >= W.a && p.t < W.z && p.by !== '시스템') out.pen++; });
    return out;
  }, 60);
}
function _wmValue(m, pr) {
  if (!pr) return 0;
  if (m.kind === 'lane') return (pr.lane && pr.lane[m.param]) || 0;
  if (m.kind === 'type') return (pr.type && pr.type[m.param || 'normal']) || 0;
  if (m.kind === 'clean') return pr.pen ? 0 : pr.games || 0;
  return pr[m.kind] || 0;
}
// 이번 주 진행 상황 (누구나 · 딥롤 puu_id 기준)
async function handleWeeklyMissionProgress(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(body.communityId || ''), puuId = String(body.puuId || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid) || !/^[A-Za-z0-9_-]{10,120}$/.test(puuId)) return json({ ok: false, error: '잘못된 요청이에요' }, 400);
  const did = await _wmDidOfPuu(env, cid, puuId);
  if (!did) return json({ ok: true, linked: false });
  const pr = await _wmProgress(env, cid, did);
  return json({ ok: true, linked: true, progress: pr, week: _wmWeek() });
}

// 주간 미션 초기화 Cron (매주 월요일 KST = UTC 일요일 15:00)
async function runWeeklyMissionReset(env) {
  console.log('[weekly-reset] 주간 미션 초기화 시작');
  // counts만 초기화 (rewards는 기록 보존)
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const shallowQ = authQ ? authQ+'&shallow=true' : '?shallow=true';
  const commRes = { ok: true, json: async () => await cachedFetch('communities-info-shallow', async () => { const r = await fetch(`${dbUrl}/communities_info.json${shallowQ}`);
    return r.ok ? await r.json() : null; }, 1800) };
  if (!commRes.ok) return;
  const commKeys = await commRes.json();
  if (!commKeys) return;
  for (const cid of Object.keys(commKeys)) {
    try {
      await fetch(`${dbUrl}/communities/${cid}/weekly_missions/counts.json${authQ}`, { method: 'DELETE' });
      console.log(`[weekly-reset] ${cid} counts 초기화`);
    } catch(e) {}
  }
}

// ── 피크티어 경량 읽기 ──
// member_analysis 전체(2.3MB) 대신 peak_tier만 추출해서 반환 (15분 캐시)
async function handlePeakTiersRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);

  const data = await cachedFetch(
    `peak-tiers-${communityId}`,
    async () => {
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      // peak_tiers_cache 별도 경로 먼저 시도 (가볍고 빠름)
      const cacheRes = await fetch(`${dbUrl}/communities/${communityId}/peak_tiers_cache.json${authQ}`);
      if (cacheRes.ok) {
        const cacheData = await cacheRes.json();
        if (cacheData && Object.keys(cacheData).length > 0) return cacheData;
      }
      // fallback: member_analysis 전체에서 추출 (최초 1회만)
      const res = await fetch(`${dbUrl}/communities/${communityId}/member_analysis.json${authQ}`);
      if (!res.ok) return {};
      const raw = await res.json();
      if (!raw) return {};
      const result = {};
      for (const [puuId, data] of Object.entries(raw)) {
        const custom = data?.custom;
        if (custom?.peakTier) {
          result[puuId] = { tier: custom.peakTier, lp: custom.peakLp || 0 };
        }
      }
      // 추출 결과를 peak_tiers_cache에 저장 (다음부터 가볍게 읽기)
      if (Object.keys(result).length > 0) {
        await fetch(`${dbUrl}/communities/${communityId}/peak_tiers_cache.json${authQ}`, {
          method: 'PUT', headers: {'Content-Type':'application/json'},
          body: JSON.stringify(result)
        });
      }
      return result;
    },
    21600 // 6시간 CF 캐시
  );
  return json({ ok: true, data });
}

// ── 딥롤 서버 정보 프록시 (10분 Cloudflare 캐시) ──
async function handleServerInfo(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { serverId } = body;
  if (!serverId) return json({ok:false,error:'serverId 없음'},400);

  const data = await cachedFetch(
    `server-info-${serverId}`,
    async () => {
      const res = await fetch(
        `https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId}`,
        { headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://www.deeplol.gg/',
          'Origin': 'https://www.deeplol.gg',
          'Accept': 'application/json, text/plain, */*',
          'Accept-Language': 'ko-KR,ko;q=0.9',
        }}
      );
      if (!res.ok) return null;
      return await res.json();
    },
    3600 // 1시간 캐시
  );
  if (!data) return json({ok:false,error:'서버 정보 조회 실패'},500);
  return json({ ok:true, data });
}

// ── 닉네임 히스토리 ──

// 닉네임 히스토리 읽기
async function handleNicknameHistoryRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId } = body;
  if (!communityId || !puuId) return json({ok:false,error:'필수 파라미터 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const res = await fetch(`${dbUrl}/communities/${communityId}/nickname_history/${puuId}.json${authQ}`);
  if (!res.ok) return json({ok:false,error:'조회 실패'},500);
  const data = await res.json();
  return json({ ok:true, data: data || [] });
}

// 자정 닉네임 변경 체크 Cron
// 단일 커뮤니티 닉네임 체크
async function runNicknameHistoryCheckForCommunity(env, cid, isManual) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 3600 * 1000);
  if (!isManual) kst.setUTCDate(kst.getUTCDate() - 1);
  const dateStr = kst.getUTCFullYear() + '-' +
    String(kst.getUTCMonth()+1).padStart(2,'0') + '-' +
    String(kst.getUTCDate()).padStart(2,'0');

  try {
    // 1. deeplolServerId 확인
    console.log('[nickname-check] cid:', cid);
    const serverId = await cachedFetch(`deeplol-sid-${cid}`, async () => { const r = await fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`); return r.ok ? await r.json() : null; }, 21600);
    console.log('[nickname-check] serverId:', serverId);
    if (!serverId) return { cid, skipped: 'no serverId' };

    // 2. 딥롤 API로 현재 멤버 닉네임 한 번에 가져오기
    const sRes = await fetch(
      `https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId}`,
      { headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.deeplol.gg/' } }
    );
    if (!sRes.ok) return { cid, error: 'deeplol API 실패' };
    const sData = await sRes.json();
    const members = sData?.tournament_stats?.tournament_stats_all_list || [];
    console.log('[nickname-check] members:', members.length);
    if (!members.length) return { cid, skipped: 'no members' };

    // 3-a. nickname_current에서 현재 닉네임 빠르게 읽기 (용량 절감)
    const curRes = await fetch(`${dbUrl}/communities/${cid}/nickname_current.json${authQ}`);
    const nickCurrent = (curRes.ok ? await curRes.json() : null) || {};

    // 3-a-2. nickname_history 없는 멤버 확인 (shallow)
    const histShallowRes = await fetch(`${dbUrl}/communities/${cid}/nickname_history.json${authQ}&shallow=true`);
    const histShallow = (histShallowRes.ok ? await histShallowRes.json() : null) || {};

    // 3-b. 변경된 멤버 puu_id 목록 추출 (닉변 + 히스토리 없는 멤버 포함)
    const changedPuuIds = members
      .filter(m => m.puu_id && m.riot_name && m.riot_tag)
      .filter(m => {
        const cur = nickCurrent[m.puu_id];
        const hasHistory = histShallow[m.puu_id];
        // 닉변 감지 또는 히스토리 없는 멤버
        return !cur || cur !== `${m.riot_name}#${m.riot_tag}` || !hasHistory;
      })
      .map(m => m.puu_id);

    console.log(`[nickname-check] ${cid} changedPuuIds:`, changedPuuIds.length, changedPuuIds.slice(0,3));
    // 3-c. 변경된 멤버 history 읽기 (배치 2개씩, subrequest 절약)
    const allHistory = {};
    const histReadBatch = changedPuuIds.slice(0, 2); // 최대 2개만 읽기
    await Promise.all(histReadBatch.map(async (puuId) => {
      const r = await fetch(`${dbUrl}/communities/${cid}/nickname_history/${puuId}.json${authQ}`);
      if (r.ok) allHistory[puuId] = await r.json();
    }));

    // 4. 변경된 것만 배열로 append 후 저장
    const historyPatch = {};
    const currentPatch = {};

    for (const m of members) {
      if (!m.puu_id || !m.riot_name || !m.riot_tag) continue;
      if (!changedPuuIds.includes(m.puu_id)) continue;
      const currentNick = `${m.riot_name}#${m.riot_tag}`;
      const prevNick = nickCurrent[m.puu_id];
      const history = allHistory[m.puu_id];

      if (!prevNick) {
        // 신규 멤버
        if (!history || !Array.isArray(history) || history.length === 0) {
          historyPatch[m.puu_id] = [{ name: currentNick, date: dateStr, label: '초기 닉네임' }];
          currentPatch[m.puu_id] = currentNick;
        }
      } else if (prevNick !== currentNick) {
        // 기존 멤버 변경 - history 읽었으면 배열 append, 못 읽었으면 [prev, current]
        if (history && Array.isArray(history) && history.length > 0) {
          historyPatch[m.puu_id] = [...history, { name: currentNick, date: dateStr }];
        } else {
          // history 못 읽음 - prev/current 기록
          historyPatch[m.puu_id] = [
            { name: prevNick, date: dateStr, label: '이전 닉네임' },
            { name: currentNick, date: dateStr }
          ];
        }
        currentPatch[m.puu_id] = currentNick;
        console.log(`[nickname-check] ${cid}: ${prevNick} → ${currentNick}`);
      }
    }

    // nickname_history PATCH (1번 요청)
    console.log(`[nickname-check] ${cid} historyPatch 수:`, Object.keys(historyPatch).length, 'currentPatch 수:', Object.keys(currentPatch).length);
    if (Object.keys(historyPatch).length > 0) {
      const hRes = await fetch(`${dbUrl}/communities/${cid}/nickname_history.json${authQ}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(historyPatch)
      });
      console.log(`[nickname-check] ${cid} history PATCH:`, hRes.status);
    }
    // nickname_current PATCH (1번 요청)
    if (Object.keys(currentPatch).length > 0) {
      const cRes = await fetch(`${dbUrl}/communities/${cid}/nickname_current.json${authQ}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(currentPatch)
      });
      console.log(`[nickname-check] ${cid} current PATCH:`, cRes.status);
    }

    const totalChanges = Object.keys(historyPatch).length;
    console.log(`[nickname-check] ${cid} 완료: ${members.length}명 확인, ${totalChanges}개 변경`);
    return { cid, members: members.length, changes: totalChanges };
  } catch(e) {
    console.error(`[nickname-check] ${cid} 오류:`, e.message);
    return { cid, error: e.message };
  }
}

// 전체 Cron - 커뮤니티별 순차 처리
async function runNicknameHistoryCheck(env, isManual) {
  console.log('[nickname-check] 시작', isManual ? '(수동)' : '(Cron)');
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const shallowQ = authQ ? authQ+'&shallow=true' : '?shallow=true';
  const commRes = { ok: true, json: async () => await cachedFetch('communities-info-shallow', async () => { const r = await fetch(`${dbUrl}/communities_info.json${shallowQ}`);
    return r.ok ? await r.json() : null; }, 1800) };
  if (!commRes.ok) return;
  const commKeys = await commRes.json();
  if (!commKeys) return;
  for (const cid of Object.keys(commKeys)) {
    await runNicknameHistoryCheckForCommunity(env, cid, isManual);
  }
  console.log('[nickname-check] 완료');
}

// 닉네임 히스토리 수동 실행
async function handleNicknameHistoryRun(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { token, communityId, serverId } = body;
  const session = getSession(token);
  if (!session || (session.role !== 'master' && session.role !== 'admin')) {
    return json({ok:false,error:'마스터 권한 필요'},403);
  }
  let targetCid = communityId;
  // communityId 없으면 serverId로 커뮤니티 찾기 (전체 한번에 읽기)
  if (!targetCid && serverId) {
    const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth='+secret : '';
    const ciData = await cachedFetch('communities-info-all', async () => { const r = await fetch(`${dbUrl}/communities_info.json${authQ}`); return r.ok ? await r.json() : {}; }, 1800) || {};
    for (const [cid, info] of Object.entries(ciData)) {
      if (info && String(info.deeplolServerId) === String(serverId)) {
        targetCid = cid; break;
      }
    }
  }
  if (!targetCid) return json({ok:false,error:'커뮤니티를 찾을 수 없음'},400);
  const result = await runNicknameHistoryCheckForCommunity(env, targetCid, true);
  return json({ ok:true, result });
}

// ── 후원 목록 ──
async function handleDonationRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const res = await fetch(`${dbUrl}/communities/${communityId}/donations.json${authQ}`);
  if (!res.ok) return json({ok:false,error:'조회 실패'},500);
  const data = await res.json();
  return json({ ok:true, data: data || [] });
}

async function handleDonationWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, donations } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/donations.json${authQ}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(donations)
  });
  return json({ ok:true });
}






// 캘린더 일정 등록 (관리자)
async function handleCalendarEventWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'잘못된 요청'},400); }
  const { communityId, docId, monthKey, data, token } = body;
  if (!communityId || !docId || !monthKey || !data) return json({ok:false,error:'필수 파라미터 누락'},400);

  // 관리자 권한 확인
  let isAdmin = false;
  if (token) {
    const session = getSession(token);
    if (session && (session.role === 'admin' || session.role === 'master')) isAdmin = true;
    if (!isAdmin && token.startsWith('master:')) {
      const parts = token.split(':');
      const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
      const authQ2 = secret2 ? '?auth='+secret2 : '';
      const saRes = await fetch(`${dbUrl2}/superadmin.json${authQ2}`);
      if (saRes.ok) {
        const sa = await saRes.json();
        if (sa && sa.id === parts[1]) {
          const pwWithSalt = await sha256(sa.password + (env.PW_SALT || 'lolket_v1'));
          if (pwWithSalt === parts.slice(2).join(':')) isAdmin = true;
        }
      }
    }
  }
  if (!isAdmin) return json({ok:false,error:'관리자 권한 필요'},403);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  const res = await fetch(`${dbUrl}/communities/${communityId}/calendar/${monthKey}/${docId}.json${authQ}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) return json({ok:false,error:'저장 실패'},500);
  await invalidateCache('pub-communities-' + communityId + '-calendar-' + monthKey).catch(()=>{});
  return json({ok:true});
}

// 캘린더 생일 등록 (디스코드 로그인 유저)
async function handleCalendarBirthdayWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'잘못된 요청'},400); }
  const { communityId, discordUserId, puuId, date } = body;
  if (!communityId || !discordUserId || !puuId || !date) return json({ok:false,error:'필수 파라미터 누락'},400);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const monthKey = date.slice(0, 7);
  const docId = 'bd_' + discordUserId;

  // 기존 등록된 생일 전체 검색 (다른 달 포함)
  // shallow로 월 목록 가져오기
  const calRes = await fetch(`${dbUrl}/communities/${communityId}/calendar.json${authQ}&shallow=true`);
  if (calRes.ok) {
    const months = await calRes.json();
    if (months) {
      // 모든 월에서 같은 discordUserId(docId) 또는 같은 puuId 삭제
      await Promise.all(Object.keys(months).map(async (m) => {
        // 해당 월 데이터 읽기
        const mRes = await fetch(`${dbUrl}/communities/${communityId}/calendar/${m}.json${authQ}`);
        if (!mRes.ok) return;
        const mData = await mRes.json();
        if (!mData) return;
        // 같은 discordUserId 또는 같은 puuId 삭제
        await Promise.all(Object.entries(mData).map(async ([id, ev]) => {
          if (ev && (id === docId || ev.puuId === puuId)) {
            await fetch(`${dbUrl}/communities/${communityId}/calendar/${m}/${id}.json${authQ}`, { method: 'DELETE' });
          }
        }));
      }));
    }
  }

  // 새 생일 저장
  const res = await fetch(`${dbUrl}/communities/${communityId}/calendar/${monthKey}/${docId}.json${authQ}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'birthday', puuId, date, registeredBy: discordUserId, createdAt: Date.now() })
  });
  if (!res.ok) return json({ok:false,error:'저장 실패'},500);
  await invalidateCache('pub-communities-' + communityId + '-calendar-' + monthKey).catch(()=>{});
  return json({ok:true});
}

// 캘린더 이벤트 삭제 (본인 or 관리자)
async function handleCalendarBirthdayDelete(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'잘못된 요청'},400); }
  const { communityId, discordUserId, date, docId: bodyDocId, token } = body;
  if (!communityId || !date) return json({ok:false,error:'필수 파라미터 누락'},400);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const monthKey = date.slice(0, 7);

  // docId: 명시적으로 받거나 discordUserId로 생성
  const docId = bodyDocId || ('bd_' + discordUserId);

  // 관리자 체크 (토큰이 있으면 검증)
  let isAdmin = false;
  if (token) {
    const session = getSession(token);
    if (session && (session.role === 'admin' || session.role === 'master')) isAdmin = true;
    // master 토큰 형식 체크
    if (!isAdmin && token.startsWith('master:')) {
      const parts = token.split(':');
      const pwHash = parts.slice(2).join(':');
      const saRes = await fetch(`${dbUrl}/superadmin.json${authQ}`);
      if (saRes.ok) {
        const sa = await saRes.json();
        if (sa && sa.id === parts[1]) {
          const pwWithSalt = await sha256(sa.password + (env.PW_SALT || 'lolket_v1'));
          if (pwWithSalt === pwHash) isAdmin = true;
        }
      }
    }
  }

  // 본인 or 관리자만 삭제 가능
  if (!isAdmin && !discordUserId) return json({ok:false,error:'권한 없음'},403);

  await fetch(`${dbUrl}/communities/${communityId}/calendar/${monthKey}/${docId}.json${authQ}`, { method: 'DELETE' });
  await invalidateCache('pub-communities-' + communityId + '-calendar-' + monthKey).catch(()=>{});
  return json({ok:true});
}

// ══════════════════════════════════════════════════
// 시즌 관리
// ══════════════════════════════════════════════════

// 시즌 목록 조회 (공개)
async function handleSeasonList(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId } = body;
  if (!communityId) return json({ ok: false, error: 'communityId 누락' }, 400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const data = await cachedFetch('seasons-' + communityId, async () => {
    const r = await fetch(`${dbUrl}/communities/${communityId}/seasons.json${authQ}`);
    return r.ok ? await r.json() : null;
  }, 1800); // 30분 캐시
  return json({ ok: true, data: data || {} });
}

// 시즌 생성/수정
async function handleSeasonWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, seasonId, name, startDate, endDate } = body;
  if (!communityId || !seasonId || !name || !startDate || !endDate) {
    return json({ ok: false, error: '필수 파라미터 누락' }, 400);
  }
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const seasonData = { name, startDate, endDate, createdAt: Date.now() };
  const r = await fetch(`${dbUrl}/communities/${communityId}/seasons/${seasonId}.json${authQ}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(seasonData)
  });
  if (!r.ok) return json({ ok: false, error: '저장 실패' }, 500);
  await invalidateCache('seasons-' + communityId);
  return json({ ok: true });
}

// 시즌 삭제
async function handleSeasonDelete(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, seasonId } = body;
  if (!communityId || !seasonId) return json({ ok: false, error: '필수 파라미터 누락' }, 400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/seasons/${seasonId}.json${authQ}`, { method: 'DELETE' });
  await invalidateCache('seasons-' + communityId);
  return json({ ok: true });
}

// 스냅샷 저장
async function handleSeasonSnapshot(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, seasonId, members } = body;
  if (!communityId || !seasonId || !members) return json({ ok: false, error: '필수 파라미터 누락' }, 400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  // members: [{ puu_id, cnt, win, kda, ... }]
  const snapshot = {};
  members.forEach(m => {
    if (m.puu_id) {
      snapshot[m.puu_id] = {
        cnt: m.cnt || 0,
        win: m.win || 0,
        kda: m.kda || 0,
        ts: Date.now()
      };
    }
  });
  const r = await fetch(`${dbUrl}/communities/${communityId}/season_snapshots/${seasonId}.json${authQ}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshot)
  });
  if (!r.ok) return json({ ok: false, error: '스냅샷 저장 실패' }, 500);
  return json({ ok: true, saved: Object.keys(snapshot).length });
}

// 시즌 통계 조회
async function handleSeasonStats(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: '잘못된 요청' }, 400); }
  const { communityId, seasonId } = body;
  if (!communityId || !seasonId) return json({ ok: false, error: '필수 파라미터 누락' }, 400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const cacheKey = 'season-stats-' + communityId + '-' + seasonId;

  // 시즌 정보 + 스냅샷 + 종료 데이터 병렬 조회 (캐시 없이 항상 최신)
  const [seasonRes, snapshotRes, finalRes] = await Promise.all([
    fetch(`${dbUrl}/communities/${communityId}/seasons/${seasonId}.json${authQ}`),
    fetch(`${dbUrl}/communities/${communityId}/season_snapshots/${seasonId}.json${authQ}`),
    fetch(`${dbUrl}/communities/${communityId}/season_final/${seasonId}.json${authQ}`)
  ]);
  const seasonInfo = seasonRes.ok ? await seasonRes.json() : null;
  const snapshot = snapshotRes.ok ? await snapshotRes.json() : null;
  const final = finalRes.ok ? await finalRes.json() : null;
  const data = { season: seasonInfo, snapshot, final };

  return json({ ok: true, data });
}

// 시즌 종료 시 최종 데이터 저장 (cron에서 호출)
async function saveSeasonFinal(env, communityId, seasonId, currentMembers) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  // 스냅샷 읽기
  const snapRes = await fetch(`${dbUrl}/communities/${communityId}/season_snapshots/${seasonId}.json${authQ}`);
  const snapshot = snapRes.ok ? await snapRes.json() : null;
  if (!snapshot) return;
  // 현재값 - 스냅샷 = 시즌 값
  const final = {};
  currentMembers.forEach(m => {
    const snap = snapshot[m.puu_id];
    if (!snap) return; // 스냅샷 없는 멤버 skip
    const cntDiff = (m.cnt || 0) - (snap.cnt || 0);
    if (cntDiff <= 0) return; // 게임 없으면 skip
    const totalKda = (m.kda || 0) * (m.cnt || 0);
    const snapKda = (snap.kda || 0) * (snap.cnt || 0);
    const kdaDiff = totalKda - snapKda;
    const winDiff = (m.win || 0) - (snap.win || 0);
    final[m.puu_id] = {
      puu_id: m.puu_id,
      riot_name: m.riot_name,
      riot_tag: m.riot_tag,
      cnt: cntDiff,
      win: winDiff,
      loss: cntDiff - winDiff,
      winRate: cntDiff > 0 ? Math.round(winDiff / cntDiff * 100) : 0,
      kda: cntDiff > 0 ? Math.round((kdaDiff / cntDiff) * 100) / 100 : 0,
      tier: m.tier || ''
    };
  });
  await fetch(`${dbUrl}/communities/${communityId}/season_final/${seasonId}.json${authQ}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(final)
  });
  await invalidateCache('season-stats-' + communityId + '-' + seasonId);
  console.log(`[season] ${communityId}/${seasonId} 최종 저장 완료: ${Object.keys(final).length}명`);
}


// 시즌 자동 처리 (매일 자정 cron)
async function runSeasonAutoProcess(env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
  // KST 기준 날짜
  const kstDate = new Date(Date.now() + 9*60*60*1000).toISOString().slice(0, 10);
  console.log('[season cron] 날짜 체크:', kstDate);

  // 모든 커뮤니티 조회
  const ciRes = await fetch(`${dbUrl}/communities_info.json${authQ}`);
  const ciData = ciRes.ok ? await ciRes.json() : {};
  const cids = Object.keys(ciData || {});

  for (const cid of cids) {
    try {
      const seasonsRes = await fetch(`${dbUrl}/communities/${cid}/seasons.json${authQ}`);
      if (!seasonsRes.ok) continue;
      const seasons = await seasonsRes.json();
      if (!seasons) continue;

      for (const [sid, season] of Object.entries(seasons)) {
        if (!season || !season.endDate) continue;

        // 종료일이 지났는데 final 없으면 바로 저장 (과거 누락 복구)
        const pastEndNoFinal = season.endDate < kstDate && !season.finalized;
        if (pastEndNoFinal) {
          console.log(`[season] ${cid}/${sid} 종료일 지남(${season.endDate}), final 없음 → 즉시 저장`);
          const sidResPast = await fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`);
          if (sidResPast.ok) {
            const serverIdPast = await sidResPast.json();
            if (serverIdPast) {
              try {
                const dlResPast = await fetch(
                  `https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverIdPast}`,
                  { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://www.deeplol.gg/' } }
                );
                if (dlResPast.ok) {
                  const dlDataPast = await dlResPast.json();
                  const membersPast = (dlDataPast?.tournament_stats?.tournament_stats_all_list) || [];
                  if (membersPast.length > 0) {
                    await saveSeasonFinal(env, cid, sid, membersPast);
                    await fetch(`${dbUrl}/communities/${cid}/seasons/${sid}/finalized.json${authQ}`, {
                      method: 'PUT', headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(true)
                    });
                    console.log(`[season] ${cid}/${sid} 누락 final 저장 완료`);
                  }
                }
              } catch(ePast) {
                console.error(`[season] ${cid}/${sid} 누락 final 저장 실패:`, ePast.message);
              }
            }
          }
        }

        // 시즌 시작일 도달 시 스냅샷 자동 저장
        if (season.startDate === kstDate && !season.snapshotSaved) {
          console.log(`[season] ${cid}/${sid} 시작일 도달, 스냅샷 저장`);
          const sidRes2 = await fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`);
          if (sidRes2.ok) {
            const serverId2 = await sidRes2.json();
            if (serverId2) {
              const deeplolUrl2 = `https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId2}`;
              const dlRes2 = await fetch(deeplolUrl2, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://www.deeplol.gg/' } });
              if (dlRes2.ok) {
                const dlData2 = await dlRes2.json();
                const members2 = (dlData2?.tournament_stats?.tournament_stats_all_list) || [];
                if (members2.length > 0) {
                  const snapshot = {};
                  members2.forEach(m => {
                    if (m.puu_id) {
                      snapshot[m.puu_id] = { cnt: m.cnt || 0, win: m.win || 0, kda: m.kda || 0, ts: Date.now() };
                    }
                  });
                  await fetch(`${dbUrl}/communities/${cid}/season_snapshots/${sid}.json${authQ}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(snapshot)
                  });
                  // snapshotSaved 플래그 저장
                  await fetch(`${dbUrl}/communities/${cid}/seasons/${sid}/snapshotSaved.json${authQ}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(true)
                  });
                  await invalidateCache('seasons-' + cid);
                  console.log(`[season] ${cid}/${sid} 스냅샷 저장 완료: ${Object.keys(snapshot).length}명`);
                }
              }
            }
          }
        }

        // 시즌 종료일 도달 시 최종 데이터 저장
        if (season.endDate === kstDate && !season.finalized) {
          console.log(`[season] ${cid}/${sid} 종료일 도달, 최종 데이터 저장`);
          // deeplolServerId로 현재 멤버 데이터 가져오기
          const sidRes = await fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`);
          if (!sidRes.ok) continue;
          const serverId = await sidRes.json();
          if (!serverId) continue;
          // 현재 딥롤 데이터 조회
          const deeplolUrl = `https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${serverId}`;
          const dlRes = await fetch(deeplolUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://www.deeplol.gg/' } });
          if (!dlRes.ok) continue;
          const dlData = await dlRes.json();
          const members = (dlData?.tournament_stats?.tournament_stats_all_list) || [];
          if (members.length > 0) {
            await saveSeasonFinal(env, cid, sid, members);
          }
          // 시즌 finalized 플래그 저장
          await fetch(`${dbUrl}/communities/${cid}/seasons/${sid}/finalized.json${authQ}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(true)
          });
          await invalidateCache('seasons-' + cid);
        }
      }
    } catch(e) {
      console.error('[season cron] error:', cid, e.message);
    }
  }
}

// ── OG 이미지 동적 처리 ──
const CRAWLERS = ['Twitterbot','facebookexternalhit','LinkedInBot','Slackbot','TelegramBot',
  'Discordbot','KakaoTalk','WhatsApp','Line','Googlebot','bingbot','Baiduspider','Yeti'];

function isCrawler(userAgent) {
  if (!userAgent) return false;
  return CRAWLERS.some(c => userAgent.includes(c));
}

// 커뮤니티별 OG 설정 (stats 페이지)
const COMMUNITY_OG = {
  'c_1786029938203': {
    image: 'https://roonging.com/og-hyeokgo.png',
    title: '협곡 지통실 전적',
    description: '협곡 지통실 LoL 내전 전적 페이지'
  },
  'c_1778500089386': {
    image: 'https://roonging.com/og-banner.jpg',
    title: '롤하냥 내전전적',
    description: '내전 전적 | 통계 | 분석 플랫폼'
  },
  'c_1792039312075': {
    image: 'https://roonging.com/og-rolhaejo.png',
    title: '롤해조 내전 전적',
    description: '롤 내전 커뮤니티 No.1 롤해조의 내전 전적 페이지입니다.'
  }
};

// 커뮤니티별 OG 설정 (ranking 페이지)
const COMMUNITY_OG_RANKING = {
  'c_1792039312075': {
    image: 'https://roonging.com/og-rolhaejo.png',
    title: '롤해조 주간 랭킹',
    description: '롤 내전 커뮤니티 No.1 롤해조의 주간 랭킹 페이지입니다.'
  }
};

async function handleOgProxy(request, env) {
  const url = new URL(request.url);
  const cid = url.searchParams.get('cid') || '';
  const serverId = url.searchParams.get('server_id') || '';

  // 커뮤니티별 OG 설정 확인
  const og = COMMUNITY_OG[cid];
  const ogImage = og ? og.image : 'https://roonging.com/og-image-v2.png';
  const ogTitle = og ? og.title : '룽잉닷컴 전적 사이트';
  const ogDesc = og ? og.description : 'LoL 내전 전적 통계 플랫폼';
  const pageUrl = 'https://roonging.com/stats?server_id=' + serverId + '&cid=' + cid;

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta property="og:type" content="website">
<meta property="og:url" content="${pageUrl}">
<meta property="og:title" content="${ogTitle}">
<meta property="og:description" content="${ogDesc}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${ogTitle}">
<meta name="twitter:description" content="${ogDesc}">
<meta name="twitter:image" content="${ogImage}">
<meta http-equiv="refresh" content="0; url=${pageUrl}">
<title>${ogTitle}</title>
</head>
<body>
<script>location.replace('${pageUrl}');</script>
</body>
</html>`;

  return new Response(html, {
    headers: { 'Content-Type': 'text/html;charset=UTF-8', 'Cache-Control': 'public,max-age=3600' }
  });
}

async function handleOgProxyRanking(request, env) {
  const url = new URL(request.url);
  const cid = url.searchParams.get('cid') || '';
  const serverId = url.searchParams.get('server_id') || '';

  // 커뮤니티별 OG 설정 확인
  const og = COMMUNITY_OG_RANKING[cid];
  const ogImage = og ? og.image : 'https://roonging.com/og-image-v2.png';
  const ogTitle = og ? og.title : '룽잉닷컴 랭킹';
  const ogDesc = og ? og.description : 'LoL 내전 주간 랭킹 플랫폼';
  const pageUrl = 'https://roonging.com/ranking?cid=' + cid + '&server_id=' + serverId;

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta property="og:type" content="website">
<meta property="og:url" content="${pageUrl}">
<meta property="og:title" content="${ogTitle}">
<meta property="og:description" content="${ogDesc}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${ogTitle}">
<meta name="twitter:description" content="${ogDesc}">
<meta name="twitter:image" content="${ogImage}">
<meta http-equiv="refresh" content="0; url=${pageUrl}">
<title>${ogTitle}</title>
</head>
<body>
<script>location.replace('${pageUrl}');</script>
</body>
</html>`;

  return new Response(html, {
    headers: { 'Content-Type': 'text/html;charset=UTF-8', 'Cache-Control': 'public,max-age=3600' }
  });
}

// ── 관찰 분석 대상 저장 ──
async function handleScoutTargetsWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, targets } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/scout_targets.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(targets||[])
  });
  return json({ ok:true });
}

// ── 관찰 분석: 솔랭+내전 데이터 프록시 ──
async function handleScoutRanked(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { puuId, platform, queueType } = body;
  if (!puuId) return json({ok:false,error:'puuId 없음'},400);

  const plat = (platform||'KR').toLowerCase();
  const qType = queueType || 'RANKED_SOLO'; // RANKED_SOLO or CUSTOM
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    'Referer': 'https://www.deeplol.gg/'
  };

  // 1. 솔랭 티어 (RANKED_SOLO 요청 시만)
  let soloTier = null;
  if (qType === 'RANKED_SOLO') {
    try {
      const tierRes = await fetch(
        `https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?platform_id=${plat}&summoner_id=&puu_id=${encodeURIComponent(puuId)}`,
        { headers }
      );
      if (tierRes.ok) {
        const tierJson = await tierRes.json();
        const solo = tierJson?.season_tier_info_dict?.ranked_solo_5x5;
        if (solo) soloTier = {
          tier: solo.tier, division: solo.division,
          lp: solo.league_points, wins: solo.wins, losses: solo.losses
        };
      }
    } catch(e) {}
  }

  // 2. 매치 목록 페이지네이션 (최대 100게임)
  let allMatchIds = [];
  let offset = 0;
  const PAGE = 20;
  const MAX_GAMES = 100;
  while (allMatchIds.length < MAX_GAMES) {
    try {
      const listUrl = `https://b2c-api-cdn.deeplol.gg/match/matches?puu_id=${encodeURIComponent(puuId)}&platform_id=${plat}&offset=${offset}&count=${PAGE}&queue_type=${qType}&champion_id=0&only_list=1&last_updated_at=1`;
      const res = await fetch(listUrl, { headers });
      if (!res.ok) break;
      const j = await res.json();
      // 키 이름: match_id_list (문자열 배열) 또는 match_list (객체 배열)
      const ids = j.match_id_list || (j.match_list||[]).map(m => m.match_id);
      if (!ids.length) break;
      allMatchIds = allMatchIds.concat(ids);
      if (ids.length < PAGE) break;
      offset += PAGE;
    } catch(e) { console.log('[scout] err:', e.message); break; }
  }
  allMatchIds = allMatchIds.slice(0, MAX_GAMES);

  // 3. 매치 상세 병렬 (배치 10개씩)
  let matches = [];
  const BATCH = 10;
  for (let i = 0; i < allMatchIds.length; i += BATCH) {
    const batch = allMatchIds.slice(i, i + BATCH);
    const details = await Promise.all(batch.map(mid =>
      fetch(`https://b2c-api-cdn.deeplol.gg/match/match-cached?match_id=${mid}&platform_id=${plat}`, { headers })
        .then(r => r.json()).catch(() => null)
    ));
    matches = matches.concat(details.filter(Boolean));
  }

  return json({ ok: true, soloTier, matches, total: matches.length });
}

// 닉네임 히스토리 수정 (hidden 토글)
async function handleNicknameHistoryWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, history } = body;
  if (!communityId || !puuId) return json({ok:false,error:'필수 파라미터 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/nickname_history/${puuId}.json${authQ}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(history)
  });
  return json({ ok: true });
}

// ── 관찰분석 접근 허용 목록 저장 ──
async function handleScoutAllowWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, allowList } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/scout_allowed_discord.json${authQ}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(allowList||[])
  });
  return json({ ok: true });
}

// ── 관찰분석 카테고리 저장 ──
async function handleScoutCategoriesWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, categories } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/communities/${communityId}/scout_categories.json${authQ}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(categories||[])
  });
  return json({ ok: true });
}

// ══════════════════════════════════════════
// 디스코드 봇 (Interactions Endpoint)
// ══════════════════════════════════════════

// Ed25519 서명 검증
async function verifyDiscordSignature(request, env) {
  const signature = request.headers.get('x-signature-ed25519');
  const timestamp  = request.headers.get('x-signature-timestamp');
  if (!signature || !timestamp) return false;
  const body = await request.text();
  const PUBLIC_KEY = env.DISCORD_PUBLIC_KEY || 'e39c71aa12d8af890a14cf7e97fd1de64cdcc43e9d5f733d3c4ea936ed98c8c9';
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      hexToUint8(PUBLIC_KEY),
      { name: 'Ed25519', namedCurve: 'Ed25519' },
      false, ['verify']
    );
    const valid = await crypto.subtle.verify(
      { name: 'Ed25519' },
      key,
      hexToUint8(signature),
      new TextEncoder().encode(timestamp + body)
    );
    return valid ? body : false;
  } catch(e) {
    console.error('[discord] verify error:', e.message);
    return false;
  }
}

function hexToUint8(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) arr[i/2] = parseInt(hex.substr(i,2),16);
  return arr;
}

// 디스코드 메시지 응답 헬퍼
function discordReply(content, ephemeral = false) {
  return new Response(JSON.stringify({
    type: 4,
    data: { content, flags: ephemeral ? 64 : 0 }
  }), { headers: { 'Content-Type': 'application/json' } });
}

function discordDefer(ephemeral = false) {
  return new Response(JSON.stringify({
    type: 5,
    data: { flags: ephemeral ? 64 : 0 }
  }), { headers: { 'Content-Type': 'application/json' } });
}

async function discordFollowup(appId, token, content, env, components) {
  const aid = appId || env.DISCORD_APP_ID || '1500717088984010883';
  console.log('[followup] appId:', aid, 'token:', token?.slice(0,20));
  const body = { content, flags: 64 };
  if (components && components.length) body.components = components;
  const res = await fetch(`https://discord.com/api/v10/webhooks/${aid}/${token}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bot ${env.DISCORD_BOT_TOKEN}`
    },
    body: JSON.stringify(body)
  });
  const txt = await res.text();
  console.log('[followup] status:', res.status, txt.slice(0,200));
}

const LANE_MAP = {
  '탑':'top','top':'top','TOP':'top',
  '정글':'jg','jungle':'jg','jg':'jg','JG':'jg','정':'jg',
  '미드':'mid','mid':'mid','MID':'mid','middle':'mid',
  '원딜':'bot','adc':'bot','ADC':'bot','봇':'bot','bot':'bot','BOT':'bot','Bottom':'bot','bottom':'bot',
  '서폿':'sup','sup':'sup','SUP':'sup','서포터':'sup','support':'sup','Support':'sup',
};

async function handleDiscordInteraction(request, env, ctx) {
  // 서명 검증
  const bodyText = await verifyDiscordSignature(request.clone(), env);
  if (bodyText === false) return new Response('Unauthorized', { status: 401 });

  const interaction = JSON.parse(bodyText);

  // PING
  if (interaction.type === 1) {
    return new Response(JSON.stringify({ type: 1 }), { headers: { 'Content-Type': 'application/json' } });
  }

  console.log('[discord] interaction type:', interaction.type, 'customId:', interaction.data?.custom_id, 'cmdName:', interaction.data?.name);

  // 📋 템플릿 내전 생성 채널: 템플릿 버튼 · 진행자 고르기 · 시작 시간 입력창
  if ((interaction.type === 3 || interaction.type === 5) && /^tp[mht]__/.test(interaction.data?.custom_id || '')) {
    const _tpR = await _tpInteraction(interaction, env, ctx);
    if (_tpR) return _tpR;
  }
  // ⚖️ 사법부: 나의 범죄 기록 · 나의 범죄 업데이트
  if (interaction.type === 3 && /^jc_(me|up)__/.test(interaction.data?.custom_id || '')) return _jcInteraction(interaction, env, ctx);

  // 버튼 클릭 (Message Component)
  if (interaction.type === 3) {
    const customId = interaction.data.custom_id || '';

    // ── 자율 내전: [내전 생성하기] → 종류 고르기 → 생성 ──
    if (customId.startsWith('am_create__')) {
      const cid = customId.slice('am_create__'.length);
      const did = String(interaction.member?.user?.id || interaction.user?.id || '');
      const appId = env.DISCORD_APP_ID || '1500717088984010883', token = interaction.token;
      ctx.waitUntil((async () => {
        try {
          const chk = await _amCheck(env, cid, did);
          if (!chk.ok) return discordFollowup(appId, token, chk.msg, env);
          await discordFollowup(appId, token, '🎮 **어떤 내전으로 열까요?**\n고르면 바로 내전 포스트가 만들어지고, 내가 진행자가 돼요.\n-# 10명 고정 · 만든 뒤 1시간이 지나면 자동으로 쫑 처리돼요', env, _amModeButtons(cid));
        } catch (e) { await discordFollowup(appId, token, '❌ 오류: ' + e.message, env); }
      })());
      return discordDefer(true);
    }
    // 포스트의 [생성자 전용 진행 링크] — 만든 사람에게만 본인 화면으로 링크를 줘요
    if (customId.startsWith('am_host__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'am_host__');
      const did = String(interaction.member?.user?.id || interaction.user?.id || '');
      const m = await _amRd(env, `communities/${cid}/matches/${matchId}`);
      if (!m || !m.autoMatch) return discordReply('❌ 자율 내전 정보를 찾을 수 없어요.', true);
      if (String(m.autoMatch.by) !== did) return discordReply(`🔒 이 버튼은 내전을 만든 **${m.autoMatch.byName || '진행자'}** 님만 쓸 수 있어요.`, true);
      if (_isJjong(m) || Date.now() >= (m.autoMatch.expiresAt || 0)) return discordReply('🛑 이미 끝난(쫑 처리된) 자율 내전이에요.', true);
      const L = _amLinks(cid, matchId), endK = _amKst(m.autoMatch.expiresAt);
      return _ephemeralComponents(`🎙️ **${m.name}** 진행자 페이지예요.\n나만 보이는 링크예요 · 들어가면 디스코드 로그인으로 진행자인지 한 번 더 확인해요.\n⏰ **${_amP2(endK.h)}:${_amP2(endK.mi)}** 에 자동으로 쫑 처리돼요.`,
        [{ type: 1, components: [{ type: 2, style: 5, label: '🎙️ 진행자 페이지 열기', url: L.host }, { type: 2, style: 5, label: '👀 관전 링크', url: L.watch }] }]);
    }
    if (customId.startsWith('am_mode__')) {
      const [cid, mode] = customId.slice('am_mode__'.length).split('__');
      const did = String(interaction.member?.user?.id || interaction.user?.id || '');
      const appId = env.DISCORD_APP_ID || '1500717088984010883', token = interaction.token;
      ctx.waitUntil((async () => {
        const edit = (content, components) => fetch(`https://discord.com/api/v10/webhooks/${appId}/${token}/messages/@original`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json', 'Authorization': `Bot ${env.DISCORD_BOT_TOKEN}` }, body: JSON.stringify({ content, components: components || [] }) }).catch(() => {});
        try {
          const r = await _amCreate(env, ctx, cid, mode, interaction);
          if (!r.ok) return edit(r.msg);
          const md = _AM_MODES[r.mode], endK = _amKst(Date.now() + _AM_TTL);
          const btns = [{ type: 2, style: 5, label: '🎙️ 진행자 페이지', url: r.links.host }, { type: 2, style: 5, label: '👀 관전 링크', url: r.links.watch }];
          if (r.post && r.post.threadId && r.guild) btns.push({ type: 2, style: 5, label: '📋 내전 포스트', url: `https://discord.com/channels/${r.guild}/${r.post.threadId}` });
          const txt = `✅ **${r.name}** 을(를) 열었어요!\n\n${md.emo} 종류: **${md.label}**\n👥 정원: **10명**\n⏰ **${_amP2(endK.h)}:${_amP2(endK.mi)}** 에 자동으로 쫑 처리돼요\n\n🎙️ 진행자 페이지는 **나만** 들어갈 수 있어요 (디스코드 로그인으로 확인해요). 언제든 거기서 쫑을 칠 수 있어요.` +
            (r.post && !r.post.ok ? '\n⚠️ 포럼 포스트를 만들지 못했어요: ' + (r.post.error || '').slice(0, 120) : (!r.post ? '\n⚠️ 커뮤니티에 내전 포럼 채널이 설정돼 있지 않아 포스트는 만들지 않았어요.' : ''));
          await edit(txt, [{ type: 1, components: btns }]);
          await _scDm(env, did, txt, [{ type: 1, components: btns }]).catch(() => {});   // 이 안내는 나만 보이고 사라지니까 DM 으로도
        } catch (e) { await edit('❌ 오류: ' + e.message); }
      })());
      return _updateComponentMsg('⏳ 자율 내전을 만드는 중이에요…', []);
    }

    // ── 업적 수락 버튼 ──
    if (customId.startsWith('ach_approve__') || customId.startsWith('ach_reject__')) {
      const isApprove = customId.startsWith('ach_approve__');
      const parts = customId.replace(/^ach_(approve|reject)__/, '').split('__');
      const cid = parts[0];
      const reqId = parts[1];
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const itoken = interaction.token;
      const clickerId = interaction.member?.user?.id || interaction.user?.id || '';
      const clickerName = interaction.member?.user?.username || interaction.user?.username || '관리자';
      const resp = discordDefer(true);
      ctx.waitUntil((async () => {
        try {
          const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
          const authQ = secret ? '?auth='+secret : '';

          // 요청 조회
          const reqRes = await fetch(`${dbUrl}/communities/${cid}/ach_requests/${reqId}.json${authQ}`);
          const reqData = reqRes.ok ? await reqRes.json() : null;
          if (!reqData) { await discordFollowup(appId, itoken, '❌ 신청 내역을 찾을 수 없습니다.', env); return; }
          if (reqData.status !== 'pending') {
            await discordFollowup(appId, itoken, `이미 처리된 신청입니다 (${reqData.status === 'approved' ? '승인됨' : '거절됨'}).`, env);
            return;
          }

          const displayName = (reqData.riotName || '') + '#' + (reqData.riotTag || '');

          if (isApprove) {
            // 업적 부여 + 상태 업데이트
            const now = Date.now();
            await fetch(`${dbUrl}/communities/${cid}/member_achievements/${reqData.puuId}/${reqData.achId}.json${authQ}`, {
              method: 'PUT', headers: {'Content-Type':'application/json'},
              body: JSON.stringify({ grantedAt: now, grantedBy: clickerName })
            });
            await fetch(`${dbUrl}/communities/${cid}/ach_requests/${reqId}/status.json${authQ}`, {
              method: 'PUT', headers: {'Content-Type':'application/json'},
              body: JSON.stringify('approved')
            });
            // 원본 메시지 버튼 비활성화
            try {
              const msgId = interaction.message?.id;
              const chanId = interaction.channel_id || interaction.channel?.id;
              if (msgId && chanId) {
                await fetch(`https://discord.com/api/v10/channels/${chanId}/messages/${msgId}`, {
                  method: 'PATCH',
                  headers: { 'Authorization': `Bot ${env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' },
                  body: JSON.stringify({ components: [] })
                });
              }
            } catch(e2) {}
            await discordFollowup(appId, itoken, `✅ **${displayName}** 님의 **${reqData.achTitle || reqData.achId}** 업적을 승인했습니다.`, env);
          } else {
            // 거절
            await fetch(`${dbUrl}/communities/${cid}/ach_requests/${reqId}/status.json${authQ}`, {
              method: 'PUT', headers: {'Content-Type':'application/json'},
              body: JSON.stringify('rejected')
            });
            try {
              const msgId = interaction.message?.id;
              const chanId = interaction.channel_id || interaction.channel?.id;
              if (msgId && chanId) {
                await fetch(`https://discord.com/api/v10/channels/${chanId}/messages/${msgId}`, {
                  method: 'PATCH',
                  headers: { 'Authorization': `Bot ${env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' },
                  body: JSON.stringify({ components: [] })
                });
              }
            } catch(e2) {}
            await discordFollowup(appId, itoken, `❌ **${displayName}** 님의 **${reqData.achTitle || reqData.achId}** 업적 신청을 거절했습니다.`, env);
          }
        } catch(e) {
          await discordFollowup(appId, itoken, '❌ 처리 중 오류: ' + e.message, env);
        }
      })());
      return resp;
    }

    // ── 생일 날짜 버튼 ──
    if (customId.startsWith('cal_bd__')) {
      const parts = customId.slice('cal_bd__'.length).split('__');
      const guildId = parts[0] || interaction.guild_id;
      const dateStr = parts[1] || parts[0];
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const token = interaction.token;
      const resp = discordDefer(true);
      ctx.waitUntil((async () => {
        try {
          const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
          const authQ = secret ? '?auth='+secret : '';
          // 커뮤니티 찾기 (discordServerId 또는 discordGuildId로 매칭)
          const ciRes = await fetch(`${dbUrl}/communities_info.json${authQ}`);
          const ci = await ciRes.json() || {};
          let cid = null;
          for (const [k, v] of Object.entries(ci)) {
            if (v && (String(v.discordServerId) === String(guildId) || String(v.discordGuildId) === String(guildId))) { cid = k; break; }
          }
          if (!cid) { await discordFollowup(appId, token, '❌ 이 디스코드 서버와 연결된 커뮤니티를 찾을 수 없습니다.\n관리자에게 디스코드 서버 ID 설정을 요청하세요.', env); return; }

          const monthKey = dateStr.slice(0,7);
          const calRes = await fetch(`${dbUrl}/communities/${cid}/calendar/${monthKey}.json${authQ}`);
          const calData = await calRes.json() || {};

          // 해당 날짜 생일 찾기
          const birthdays = Object.values(calData).filter(ev => ev && ev.type === 'birthday' && ev.date === dateStr);
          if (!birthdays.length) {
            await discordFollowup(appId, token, `🎂 **${dateStr}** 에 등록된 생일이 없습니다.`, env);
            return;
          }
          // 멤버 이름 조회
          // nickname_current에서 puuId → 닉네임 조회
          const nickRes = await fetch(`${dbUrl}/communities/${cid}/nickname_current.json${authQ}`);
          const nickData = (nickRes.ok ? await nickRes.json() : null) || {};
          const lines = birthdays.map(ev => {
            const nick = nickData[ev.puuId];
            return nick ? `🎂 **${nick}**` : `🎂 (알 수 없음)`;
          });
          const [y,mo,d] = dateStr.split('-');
          const label = dateStr === new Date(Date.now()+9*3600*1000).toISOString().slice(0,10) ? '오늘' : `${y}년 ${parseInt(mo)}월 ${parseInt(d)}일`;
          await discordFollowup(appId, token, `🎂 **${label} 생일**\n${lines.join('\n')}`, env);
        } catch(e) {
          await discordFollowup(appId, token, '❌ 오류: '+e.message, env);
        }
      })());
      return resp;
    }

    // ── 다음 생일 버튼 ──
    if (customId.startsWith('cal_bd_next__')) {
      const guildId = interaction.guild_id;
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const token = interaction.token;
      const resp = discordDefer(true);
      ctx.waitUntil((async () => {
        try {
          const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
          const authQ = secret ? '?auth='+secret : '';
          const ciRes = await fetch(`${dbUrl}/communities_info.json${authQ}`);
          const ci = await ciRes.json() || {};
          let cid = null;
          for (const [k, v] of Object.entries(ci)) {
            if (v && (String(v.discordServerId) === String(guildId) || String(v.discordGuildId) === String(guildId))) { cid = k; break; }
          }
          if (!cid) { await discordFollowup(appId, token, '❌ 이 디스코드 서버와 연결된 커뮤니티를 찾을 수 없습니다.\n관리자에게 디스코드 서버 ID 설정을 요청하세요.', env); return; }

          const kstNow = new Date(Date.now() + 9*3600*1000);
          const today = kstNow.toISOString().slice(0,10);

          // 향후 365일치 캘린더 조회
          const months = new Set();
          for (let i = 0; i < 12; i++) {
            const d = new Date(kstNow);
            d.setUTCMonth(d.getUTCMonth() + i);
            months.add(d.toISOString().slice(0,7));
          }
          const allBirthdays = [];
          await Promise.all([...months].map(async (m) => {
            const r = await fetch(`${dbUrl}/communities/${cid}/calendar/${m}.json${authQ}`);
            if (!r.ok) return;
            const data = await r.json() || {};
            Object.values(data).forEach(ev => {
              if (ev && ev.type === 'birthday' && ev.date >= today) allBirthdays.push(ev);
            });
          }));
          if (!allBirthdays.length) { await discordFollowup(appId, token, '🎂 앞으로 등록된 생일이 없습니다.', env); return; }

          // 가장 가까운 날짜
          allBirthdays.sort((a,b) => a.date > b.date ? 1 : -1);
          const nextDate = allBirthdays[0].date;
          const nextBds = allBirthdays.filter(ev => ev.date === nextDate);

          // nickname_current에서 puuId → 닉네임 조회
          const nickRes2 = await fetch(`${dbUrl}/communities/${cid}/nickname_current.json${authQ}`);
          const nickData2 = (nickRes2.ok ? await nickRes2.json() : null) || {};
          const lines = nextBds.map(ev => {
            const nick = nickData2[ev.puuId];
            return nick ? `🎂 **${nick}**` : `🎂 (알 수 없음)`;
          });
          const [y,mo,d] = nextDate.split('-');
          await discordFollowup(appId, token, `🎂 **다음 생일: ${y}년 ${parseInt(mo)}월 ${parseInt(d)}일**\n${lines.join('\n')}`, env);
        } catch(e) {
          await discordFollowup(appId, token, '❌ 오류: '+e.message, env);
        }
      })());
      return resp;
    }

    // ── 일정 날짜 버튼 ──
    if (customId.startsWith('cal_ev__')) {
      const evParts = customId.slice('cal_ev__'.length).split('__');
      const guildId = evParts[0] || interaction.guild_id;
      const dateStr = evParts[1] || evParts[0];
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const token = interaction.token;
      const resp = discordDefer(true);
      ctx.waitUntil((async () => {
        try {
          const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
          const authQ = secret ? '?auth='+secret : '';
          const ciRes = await fetch(`${dbUrl}/communities_info.json${authQ}`);
          const ci = await ciRes.json() || {};
          let cid = null;
          for (const [k, v] of Object.entries(ci)) {
            if (v && (String(v.discordServerId) === String(guildId) || String(v.discordGuildId) === String(guildId))) { cid = k; break; }
          }
          if (!cid) { await discordFollowup(appId, token, '❌ 이 디스코드 서버와 연결된 커뮤니티를 찾을 수 없습니다.\n관리자에게 디스코드 서버 ID 설정을 요청하세요.', env); return; }

          const monthKey = dateStr.slice(0,7);
          const calRes = await fetch(`${dbUrl}/communities/${cid}/calendar/${monthKey}.json${authQ}`);
          const calData = await calRes.json() || {};

          const events = Object.values(calData).filter(ev => ev && ev.type === 'event' && ev.date === dateStr);
          if (!events.length) {
            const [y,mo,d] = dateStr.split('-');
            await discordFollowup(appId, token, `📌 **${y}년 ${parseInt(mo)}월 ${parseInt(d)}일** 에 등록된 일정이 없습니다.`, env);
            return;
          }
          const [y,mo,d] = dateStr.split('-');
          const label = `${y}년 ${parseInt(mo)}월 ${parseInt(d)}일`;
          const lines = events.map(ev =>
            `📌 **${ev.title}**${ev.content ? '\n> '+ev.content.replace(/\n/g,'\n> ') : ''}`
          ).join('\n\n');
          await discordFollowup(appId, token, `📅 **${label} 일정**\n\n${lines}`, env);
        } catch(e) {
          console.error('[cal_ev] 오류:', e.message, e.stack?.slice(0,200));
          await discordFollowup(appId, token, '❌ 오류: '+e.message, env);
        }
      })());
      return resp;
    }

    // ── 다음 일정 버튼 ──
    if (customId.startsWith('cal_ev_next__')) {
      const guildId = customId.slice('cal_ev_next__'.length) || interaction.guild_id;
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const token = interaction.token;
      const resp = discordDefer(true);
      ctx.waitUntil((async () => {
        try {
          const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
          const authQ = secret ? '?auth='+secret : '';
          const ciRes = await fetch(`${dbUrl}/communities_info.json${authQ}`);
          const ci = await ciRes.json() || {};
          let cid = null;
          for (const [k, v] of Object.entries(ci)) {
            if (v && (String(v.discordServerId) === String(guildId) || String(v.discordGuildId) === String(guildId))) { cid = k; break; }
          }
          if (!cid) { await discordFollowup(appId, token, '❌ 이 디스코드 서버와 연결된 커뮤니티를 찾을 수 없습니다.', env); return; }

          const kstNow = new Date(Date.now() + 9*3600*1000);
          const today = kstNow.toISOString().slice(0,10);

          // 향후 3개월 일정 조회
          const months = new Set();
          for (let i = 0; i < 3; i++) {
            const d = new Date(kstNow);
            d.setUTCMonth(d.getUTCMonth() + i);
            months.add(d.toISOString().slice(0,7));
          }
          const allEvents = [];
          await Promise.all([...months].map(async (m) => {
            const r = await fetch(`${dbUrl}/communities/${cid}/calendar/${m}.json${authQ}`);
            if (!r.ok) return;
            const data = await r.json() || {};
            Object.values(data).forEach(ev => {
              if (ev && ev.type === 'event' && ev.date >= today) allEvents.push(ev);
            });
          }));

          if (!allEvents.length) { await discordFollowup(appId, token, '📌 앞으로 등록된 일정이 없습니다.', env); return; }

          allEvents.sort((a,b) => a.date > b.date ? 1 : -1);
          const nextDate = allEvents[0].date;
          const nextEvs = allEvents.filter(ev => ev.date === nextDate);

          const [y,mo,d] = nextDate.split('-');
          const lines = nextEvs.map(ev =>
            `📌 **${ev.title}**${ev.content ? '\n> '+ev.content.replace(/\n/g,'\n> ') : ''}`
          ).join('\n\n');
          await discordFollowup(appId, token, `📅 **다음 일정: ${y}년 ${parseInt(mo)}월 ${parseInt(d)}일**\n\n${lines}`, env);
        } catch(e) {
          await discordFollowup(appId, token, '❌ 오류: '+e.message, env);
        }
      })());
      return resp;
    }

    // ── 관리 메뉴 (역할 있는 사람에게만 본인 화면에 버튼) ──
    if (customId.startsWith('admin_menu__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'admin_menu__');
      const chk = await _adminRoleCheck(interaction, cid, env);
      // 자율 내전은 만든 사람(진행자)도 쫑을 칠 수 있어요
      const _amH = !chk.ok && await _amIsHost(env, cid, matchId, interaction.member?.user?.id || interaction.user?.id);
      if (!chk.ok && !_amH) return discordReply(chk.msg, true);
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      const mr = await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}.json${authQ}`);
      const m = mr.ok ? await mr.json() : null;
      if (!m) return discordReply('❌ 내전 정보를 불러올 수 없습니다.', true);
      const done = _isJjong(m);
      return _ephemeralComponents(`🔧 **${m.name || '내전'}** 관리 메뉴` + (done ? '\n이미 쫑 처리된 내전입니다.' : ''), [
        { type: 1, components: [
          { type: 2, style: 4, label: done ? '🛑 쫑 처리됨' : '🛑 내전 쫑', custom_id: `jjong_ask__${cid}__${matchId}`, disabled: done },
        ].concat(_amH ? [] : [{ type: 2, style: 2, label: '🗑 내전 삭제', custom_id: `mdel_ask__${cid}__${matchId}` }]) },
      ]);
    }
    if (customId.startsWith('jjong_ask__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'jjong_ask__');
      const chk = await _adminRoleCheck(interaction, cid, env);
      if (!chk.ok && !(await _amIsHost(env, cid, matchId, interaction.member?.user?.id || interaction.user?.id))) return _updateComponentMsg(chk.msg, []);
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      const mr = await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}.json${authQ}`);
      const m = mr.ok ? await mr.json() : null;
      if (!m) return _updateComponentMsg('❌ 내전 정보를 불러올 수 없습니다.', []);
      if (_isJjong(m)) return _updateComponentMsg('이미 쫑 처리된 내전입니다.', []);
      const mem = (Array.isArray(m._members) ? m._members : Object.values(m._members || {})).filter(Boolean);
      let list = mem.map(x => `${x.name}#${x.tag}`).join(', ') || '참여한 멤버가 없습니다';
      if (list.length > 1500) list = list.slice(0, 1500) + ' …';
      return _updateComponentMsg(
        `🛑 **정말로 내전을 쫑 내시겠습니까?**\n쫑 내면 내전 모집이 중단되고 더 이상 참여할 수 없습니다.\n\n**현재 참여 멤버 ${mem.length}명**\n${list}`,
        [{ type: 1, components: [
          { type: 2, style: 4, label: '예', custom_id: `jjong_yes__${cid}__${matchId}` },
          { type: 2, style: 2, label: '아니오', custom_id: `jjong_no__${cid}__${matchId}` },
        ] }]);
    }
    // ── 관리 메뉴: 내전 삭제 ──
    if (customId.startsWith('mdel_ask__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'mdel_ask__');
      const chk = await _adminRoleCheck(interaction, cid, env);
      if (!chk.ok) return _updateComponentMsg(chk.msg, []);
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      const mr = await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}.json${authQ}`);
      const m = mr.ok ? await mr.json() : null;
      if (!m) return _updateComponentMsg('❌ 이미 삭제됐거나 내전 정보를 불러올 수 없습니다.', []);
      const cnt = (Array.isArray(m._members) ? m._members : Object.values(m._members || {})).filter(Boolean).length;
      const when = m.time === 'mobasi' ? '모바시' : (m.time ? String(m.time).replace('T', ' ') : '');
      return _updateComponentMsg(
        `🗑 **정말로 내전을 삭제하시겠습니까?**\n**${m.name || '내전'}**${when ? ' · ' + when : ''} · 참여 ${cnt}명\n\n삭제하면 되돌릴 수 없습니다. 이 디스코드 포스트와 시작 알림도 함께 삭제됩니다.`,
        [{ type: 1, components: [
          { type: 2, style: 4, label: '삭제', custom_id: `mdel_yes__${cid}__${matchId}` },
          { type: 2, style: 2, label: '아니오', custom_id: `mdel_no__${cid}__${matchId}` },
        ] }]);
    }
    if (customId.startsWith('mdel_no__')) {
      return _updateComponentMsg('내전 삭제를 취소했습니다.', []);
    }
    // ── 대기실 "🧹 내전 정리" 버튼 (관리 메뉴 역할만) ──
    if (customId.startsWith('mdclean__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'mdclean__');
      const chk = await _adminRoleCheck(interaction, cid, env);
      if (!chk.ok) return discordReply(chk.msg, true);
      return _ephemeralComponents('🧹 이 내전의 음성방(구분선 · 대기실 · 팀방)을 모두 지우고 토너먼트 코드를 반납할까요?\n방에 있는 사람은 연결이 끊겨요.', [
        { type: 1, components: [{ type: 2, style: 4, label: '정리하기', custom_id: `mdclean_yes__${cid}__${matchId}` }, { type: 2, style: 2, label: '취소', custom_id: `mdclean_no__${cid}__${matchId}` }] },
      ]);
    }
    if (customId.startsWith('mdclean_no__')) return _updateComponentMsg('정리를 취소했어요.', []);
    if (customId.startsWith('mdclean_yes__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'mdclean_yes__');
      const chk = await _adminRoleCheck(interaction, cid, env);
      if (!chk.ok) return _updateComponentMsg(chk.msg, []);
      ctx.waitUntil(mdClean(env, cid, matchId, 'button').catch(e => console.log('[mdclean]', e.message)));
      return _updateComponentMsg('🧹 음성방을 정리하고 토너먼트 코드를 반납하는 중이에요. (이 방도 곧 지워져요)', []);
    }
    if (customId.startsWith('mdel_yes__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'mdel_yes__');
      const chk = await _adminRoleCheck(interaction, cid, env);
      if (!chk.ok) return _updateComponentMsg(chk.msg, []);
      // 포스트가 함께 지워지므로 먼저 안내를 바꾸고, 삭제는 응답 후에 진행
      ctx.waitUntil(_doMatchDelete(cid, matchId, env).catch(e => console.log('[mdel]', e.message)));
      return _updateComponentMsg('🗑 내전을 삭제했습니다. (이 포스트도 곧 삭제됩니다)', []);
    }
    if (customId.startsWith('jjong_no__')) {
      return _updateComponentMsg('쫑을 취소했습니다.', []);
    }
    if (customId.startsWith('jjong_yes__')) {
      const { cid, matchId } = _splitCidMatch(customId, 'jjong_yes__');
      const chk = await _adminRoleCheck(interaction, cid, env);
      if (!chk.ok && !(await _amIsHost(env, cid, matchId, interaction.member?.user?.id || interaction.user?.id))) return _updateComponentMsg(chk.msg, []);
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const token = interaction.token;
      ctx.waitUntil((async () => {
        let content;
        try {
          const r = await _doJjong(cid, matchId, env);
          content = !r.ok ? r.msg : (r.posted ? '✅ 내전을 쫑 처리하고 포스트에 알렸습니다.' : '✅ 쫑 처리됨 · 포스트 알림 실패: ' + (r.error || ''));
        } catch (e) { content = '❌ 오류: ' + e.message; }
        await fetch(`https://discord.com/api/v10/webhooks/${appId}/${token}/messages/@original`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json', 'Authorization': `Bot ${env.DISCORD_BOT_TOKEN}` },
          body: JSON.stringify({ content, components: [] }),
        }).catch(() => {});
      })());
      return new Response(JSON.stringify({ type: 6 }), { headers: { 'Content-Type': 'application/json' } });
    }

    if (customId.startsWith('leave_match__') || customId.startsWith('leave_match_')) {
      let cid, matchId;
      if (customId.startsWith('leave_match__')) {
        const inner = customId.slice('leave_match__'.length);
        const sepIdx = inner.indexOf('__');
        cid = inner.slice(0, sepIdx);
        matchId = inner.slice(sepIdx + 2);
      } else {
        const inner = customId.slice('leave_match_'.length);
        const matchIdx = inner.lastIndexOf('_match_');
        cid = inner.slice(0, matchIdx);
        matchId = 'match_' + inner.slice(matchIdx + 7);
      }
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const token = interaction.token;
      const resp = discordDefer(true);
      ctx.waitUntil(
        handleLeaveMatch(cid, matchId, discordUserId, appId, token, env)
          .catch(async (e) => { await discordFollowup(appId, token, '❌ 오류: ' + e.message, env); })
      );
      return resp;
    }

    // 멤버 목록 버튼
    if (customId.startsWith('members_match__') || customId.startsWith('members_match_')) {
      let cid, matchId;
      if (customId.startsWith('members_match__')) {
        const inner = customId.slice('members_match__'.length);
        const sepIdx = inner.indexOf('__');
        cid = inner.slice(0, sepIdx);
        matchId = inner.slice(sepIdx + 2);
      } else {
        const inner = customId.slice('members_match_'.length);
        const matchIdx = inner.lastIndexOf('_match_');
        cid = inner.slice(0, matchIdx);
        matchId = 'match_' + inner.slice(matchIdx + 7);
      }
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      const matchRes = await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}.json${authQ}`);
      const matchData = await matchRes.json();
      const members = matchData?._members || matchData?.members || [];
      if (!members.length) {
        return discordReply('아직 참가한 멤버가 없습니다.', true);
      }
      const LANE_EMOJI = {top:'🛡️',jg:'🌲',mid:'⚡',bot:'🏹',sup:'🌟'};
      const TIER_EMOJI = {CHALLENGER:'🏆',GRANDMASTER:'💎',MASTER:'💜',DIAMOND:'💠',EMERALD:'💚',PLATINUM:'🩵',GOLD:'🥇',SILVER:'⚪',BRONZE:'🟤',IRON:'⬛',UNRANKED:'❓'};
      const LANE_EMOJI3 = {top:'🛡️',jg:'🌲',mid:'⚡',bot:'🏹',sup:'🌟'};
      const list = members.map((m, i) =>
        (function() {
          const laneKo2 = {top:'탑',jg:'정글',mid:'미드',bot:'원딜',sup:'서폿'};
          const mainStr2 = m.mainLane ? (laneKo2[m.mainLane]||m.mainLane) : '';
          const subArr2 = Array.isArray(m.subLane) ? m.subLane : (Array.isArray(m.subLanes) ? m.subLanes : []);
          const subStr2 = subArr2.length ? subArr2.map(l => laneKo2[l]||l).join('/') : '';
          const laneStr2 = mainStr2 ? (' │ 주:' + mainStr2 + (subStr2 ? ' 부:'+subStr2 : '')) : '';
          return (i+1) + '. ' + (LANE_EMOJI3[m.mainLane]||'🎮') + ' **' + m.name + '#' + m.tag + '** ' + (TIER_EMOJI[m.tier]||'') + ' ' + (m.tierFull||m.tier||'') + laneStr2;
        })()
      ).join('\n');
      return discordReply(`**👥 ${matchData.name||'내전'} 멤버 목록** (${members.length}명)\n${list}`, true);
    }

    // ── 소환사 계정 등록 버튼 ──
    if (customId.startsWith('register_account__')) {
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      // 기존 저장된 프로필 로드
      let ep2 = {};
      const regCid = customId.slice('register_account__'.length);
      try {
        const cid2 = regCid;
        const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
        const authQ2 = secret2 ? '?auth='+secret2 : '';
        const pRes2 = await fetch(`${dbUrl2}/communities/${cid2}/discord_profiles/${discordUserId}.json${authQ2}`);
        if (pRes2.ok) ep2 = await pRes2.json() || {};
      } catch(e) {}
      if (!ep2 || typeof ep2 !== 'object') ep2 = {};
      return new Response(JSON.stringify({
        type: 9,
        data: {
          title: '🎮 소환사 계정 등록',
          custom_id: `save_profile__${discordUserId}__${regCid}`,
          // 값이 비어 있으면 value 필드를 아예 넣지 않음
          // (min_length:1 입력칸에 value:''를 넣으면 디스코드가 팝업을 거부해서 처음 등록하는 사람은 폼이 안 열렸음)
          components: [
            { type: 1, components: [Object.assign({ type: 4, label: '소환사명', custom_id: 'riot_name', style: 1, placeholder: '예) Roonging', required: true, min_length: 1, max_length: 50 }, ep2.riotName ? { value: String(ep2.riotName).slice(0, 50) } : {})] },
            { type: 1, components: [Object.assign({ type: 4, label: '태그', custom_id: 'riot_tag', style: 1, placeholder: '예) KR1', required: true, min_length: 1, max_length: 10 }, ep2.riotTag ? { value: String(ep2.riotTag).slice(0, 10) } : {})] },
            { type: 1, components: [Object.assign({ type: 4, label: '최고티어 혹은 임시티어', custom_id: 'high_tier', style: 1, placeholder: '예) e1 혹은 d3 혹은 m300 과 같이 기입해주세요.', required: true, min_length: 1, max_length: 20 }, ep2.highTier ? { value: String(ep2.highTier).slice(0, 20) } : {})] },
          ],
        },
      }), { headers: { 'Content-Type': 'application/json' } });
    }

    // ── 라인 고정 모집: 라인 참여 버튼 (join_lane__{cid}__{matchId}__{lane}) ──
    // ── 경매 출석 체크 버튼 (DM): attend__{cid}__{matchId} ──
    // 예전 '출석 부르기' DM 버튼 (기능 종료) — 눌러도 오류 대신 안내만
    if (customId.startsWith('attend__')) {
      return discordReply('ℹ️ 디스코드 출석 체크 기능은 종료되었어요. 진행자 안내에 따라 주세요.');
    }

    // ── 멸망전 스크림 버튼: sc_solo__{cid}__{doomId}__{scrimId}__{lane} · sc_leave__… · sc_team__… ──
    if (customId.startsWith('sc_solo__') || customId.startsWith('sc_leave__') || customId.startsWith('sc_team__')) {
      const kind = customId.slice(0, customId.indexOf('__'));
      const [cid, doomId, scrimId, lane] = customId.slice(kind.length + 2).split('__');
      const did = String(interaction.member?.user?.id || interaction.user?.id || '');
      const appIdS = env.DISCORD_APP_ID || '1500717088984010883', tokS = interaction.token;
      const roles = (interaction.member && Array.isArray(interaction.member.roles)) ? interaction.member.roles.map(String) : null;
      const say = (t, comps) => discordFollowup(appIdS, tokS, t, env, comps);
      ctx.waitUntil((async () => {
        try {
          if (kind === 'sc_solo') {
            const r = await _scSoloApply(env, cid, doomId, scrimId, did, lane);
            if (r.error) return say('❌ ' + r.error);
            await say(`✅ **${r.scrim.name}** 스크림에 **${_SC_KO[lane]}(개인)**으로 ${r.again ? '이미 신청돼 있어요' : '신청했어요'}.` + (r.moved ? ` (${_SC_KO[r.moved]} 신청은 옮겼어요)` : '') +
              `\n${r.member.name}#${r.member.tag} · ${r.member.tier || '티어 없음'} · ${r.member.score != null ? r.member.score : '—'}점\n성사되면 디스코드 DM으로 알려 드려요.`);
            await _scSync(env, cid, doomId, scrimId);
          } else if (kind === 'sc_leave') {
            const r = await _scSoloLeave(env, cid, doomId, scrimId, did);
            if (r.error) return say('❌ ' + r.error);
            await say('✅ 개인 신청을 취소했어요.');
            await _scSync(env, cid, doomId, scrimId);
          } else {
            const { C, authQ } = _dmBase(env, cid);
            const [doom, s] = await Promise.all([_dmRd(`${C}/dooms/${doomId}.json${authQ}`), _dmRd(`${C}/doom_scrims/${doomId}/${scrimId}.json${authQ}`)]);
            if (!doom || !s) return say('❌ 없는 스크림이에요');
            const cap = await _scCaptainOf(env, cid, doom, did, roles);
            if (!cap.ok) return say('❌ ' + cap.reason);
            const can = (cap.teams || []).filter(t => t.id !== s.teamId);
            if (!can.length) return say('❌ 내 팀이 연 스크림이에요');
            const why = _scClosedWhy(s); if (why) return say('❌ ' + why);
            if (can.length > 1) return say(`👑 팀장인 팀이 ${can.length}개예요 (${can.map(t => '**' + t.name + '**').join(', ')}).\n페이지에서 신청할 팀과 교체 인원을 고른 뒤 **스크림 신청하기**를 눌러 주세요. (웹에서 디스코드 로그인이 필요해요)`,
              [{ type: 1, components: [{ type: 2, style: 5, label: '팀 스크림 신청 열기', url: _scUrl(env, cid, doomId, scrimId, 'apply') }] }]);
            cap.team = can[0];
            return say(`👑 **${cap.team.name}** 팀으로 신청하는 페이지예요.\n교체할 인원을 정한 뒤 **스크림 신청하기**를 눌러 주세요. (웹에서 디스코드 로그인이 필요해요)`,
              [{ type: 1, components: [{ type: 2, style: 5, label: '팀 스크림 신청 열기', url: _scUrl(env, cid, doomId, scrimId, 'apply') }] }]);
          }
        } catch (e) { return say('❌ 오류: ' + e.message); }
      })());
      return discordDefer(true);
    }

    if (customId.startsWith('join_lane__')) {
      const parts = customId.slice('join_lane__'.length).split('__');
      const lane = parts.pop();
      const cid = parts.shift();
      const matchId = parts.join('__');
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      const discordName = interaction.member?.user?.username || interaction.user?.username;
      let ep = {};
      try {
        const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
        const authQ2 = secret2 ? '?auth='+secret2 : '';
        const pRes = await fetch(`${dbUrl2}/communities/${cid}/discord_profiles/${discordUserId}.json${authQ2}`);
        if (pRes.ok) ep = await pRes.json() || {};
      } catch(e) {}
      if (!ep || !ep.riotName) {
        return discordReply('❌ 소환사 계정을 먼저 등록해주세요.\n포스트의 **🎮 소환사 계정 등록** 버튼을 눌러 등록할 수 있습니다.', true);
      }
      const appIdL = env.DISCORD_APP_ID || '1500717088984010883';
      const tokenL = interaction.token;
      const respL = discordDefer(true);
      ctx.waitUntil(
        handleLaneJoin(cid, matchId, lane, ep, discordUserId, discordName, appIdL, tokenL, env)
          .catch(e2 => discordFollowup(appIdL, tokenL, '❌ 참여 오류: ' + e2.message, env))
      );
      return respL;
    }

    if (customId.startsWith('join_match__') || customId.startsWith('join_match_')) {
      let cid, matchId;
      if (customId.startsWith('join_match__')) {
        const inner = customId.slice('join_match__'.length);
        const sepIdx = inner.indexOf('__');
        cid = inner.slice(0, sepIdx);
        matchId = inner.slice(sepIdx + 2);
      } else {
        const inner = customId.slice('join_match_'.length);
        const matchIdx = inner.lastIndexOf('_match_');
        cid = inner.slice(0, matchIdx);
        matchId = 'match_' + inner.slice(matchIdx + 7);
      }
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      // 저장된 프로필 로드
      let ep = {};
      try {
        const dbUrl2 = env.FB_DATABASE_URL, secret2 = env.FB_DB_SECRET;
        const authQ2 = secret2 ? '?auth='+secret2 : '';
        const pRes = await fetch(`${dbUrl2}/communities/${cid}/discord_profiles/${discordUserId}.json${authQ2}`);
        if (pRes.ok) ep = await pRes.json() || {};
      } catch(e) {}

      // 탑레계정 등록 여부 확인
      if (!ep || !ep.riotName) {
        return discordReply('❌ 소환사 계정을 먼저 등록해주세요.\n포스트 위의 **🎮 소환사 계정 등록** 버튼을 눌러 등록할 수 있습니다.', true);
      }

      // 탑레계정 있으면 바로 참가 처리 (defer + waitUntil)
      const appId2 = env.DISCORD_APP_ID || '1500717088984010883';
      const token2 = interaction.token;
      const resp2 = discordDefer(true);
      ctx.waitUntil(
        handleJoinMatch(ep.riotName, ep.riotTag, ep.mainLane, ep.subLanes || [], matchId, discordUserId, interaction.member?.user?.username || interaction.user?.username, appId2, token2, env, ep.highTier || '', ep.icon || '')
          .catch(e2 => discordFollowup(appId2, token2, '❌ 참가 오류: ' + e2.message, env))
      );
      return resp2;

      // 포지션 역매핑 (저장값 → 한글) - 아래 코드는 더 이상 실행 안 됨
      const LANE_KO_MAP = {top:'탑',jg:'정글',mid:'미드',bot:'원딜',sup:'서폿'};
      const savedMainLane = ep.mainLane ? (LANE_KO_MAP[ep.mainLane] || ep.mainLane) : '';
      const savedSubLanes = ep.subLanes ? ep.subLanes.map(l => LANE_KO_MAP[l] || l).join(',') : '';
      // 칼바람 여부 확인
      let isAram = false;
      try {
        const dbUrl3 = env.FB_DATABASE_URL, secret3 = env.FB_DB_SECRET;
        const authQ3 = secret3 ? '?auth='+secret3 : '';
        const mRes = await fetch(`${dbUrl3}/communities/${cid}/matches/${matchId}/isAram.json${authQ3}`);
        if (mRes.ok) isAram = (await mRes.json()) === true;
      } catch(e) {}

      const laneComponents = isAram ? [] : [
        { type: 1, components: [{
          type: 4, label: '주 포지션', custom_id: 'main_lane',
          style: 1, placeholder: '탑 / 정글 / 미드 / 원딜 / 서폿', required: false, min_length: 0, max_length: 10,
          value: savedMainLane
        }]},
        { type: 1, components: [{
          type: 4, label: '보조 포지션 (선택, 쉼표로 구분)', custom_id: 'sub_lanes',
          style: 1, placeholder: '예) 정글,서폿', required: false, max_length: 50,
          value: savedSubLanes
        }]},
      ];

      return new Response(JSON.stringify({
        type: 9,
        data: {
          title: isAram ? '❄️ 칼바람 내전 참가 신청' : '내전 참가 신청',
          custom_id: `join_modal_${cid}_${matchId}`,
          components: [
            { type: 1, components: [{
              type: 4, label: '소환사명', custom_id: 'riot_name',
              style: 1, placeholder: '예) 홍길동', required: true, min_length: 1, max_length: 50,
              value: ep.riotName || ''
            }]},
            { type: 1, components: [{
              type: 4, label: '태그', custom_id: 'riot_tag',
              style: 1, placeholder: '예) KR1', required: true, min_length: 1, max_length: 10,
              value: ep.riotTag || ''
            }]},
            ...laneComponents,
            { type: 1, components: [{
              type: 4, label: '최고/임시 티어 (선택)', custom_id: 'high_tier',
              style: 1, placeholder: '예) e1 / d3 / m300 / gm500 / c (비워두면 자동)', required: false, max_length: 20,
              value: ep.highTier || ''
            }]}
          ]
        }
      }), { headers: { 'Content-Type': 'application/json' } });
    }
  }

  // 모달 제출 (type 5)
  if (interaction.type === 5) {
    const customId = interaction.data.custom_id || '';
    // 참여양식 저장 모달
    if (customId.startsWith('save_profile__')) {
      // custom_id: save_profile__{discordUserId}__{cid} (cid 없는 예전 형식도 허용)
      const _spParts = customId.slice('save_profile__'.length).split('__');
      const discordUserId = _spParts[0];
      const profileCid = _spParts.slice(1).join('__') || null;
      const comps = interaction.data.components || [];
      const getVal2 = (id) => comps.flatMap(r => r.components).find(c => c.custom_id === id)?.value || '';
      const riotName  = getVal2('riot_name').trim();
      const riotTag   = getVal2('riot_tag').trim();
      // 티어: 공백 제거 후 형식 확인 (참가 시 티어 해석과 같은 규칙)
      const highTier  = getVal2('high_tier').replace(/\s+/g, '').toLowerCase();
      // 존재하는 라이엇 계정인지 확인 (없는 계정은 등록 불가)
      const _regErr = (msg) => new Response(JSON.stringify({ type: 4, data: { content: msg, flags: 64 } }), { headers: { 'Content-Type': 'application/json' } });
      const _tagClean = riotTag.replace(/^#/, '').trim();
      if (!riotName || !_tagClean) return _regErr('❌ 소환사명과 태그를 입력해주세요.');
      if (!highTier) return _regErr('❌ 최고/임시 티어를 입력해주세요.');
      if (!_isValidTierInput(highTier)) {
        return _regErr(`❌ 티어를 제대로 적어주세요.\n입력한 값: \`${getVal2('high_tier').trim().slice(0, 30)}\`\n예) e1 혹은 d3 혹은 m300 과 같이 하나만 적어주세요.\n(아이언 i · 브론즈 b · 실버 s · 골드 g · 플래티넘 p · 에메랄드 e · 다이아 d 뒤에 1~4 / 마스터 m · 그랜드마스터 gm · 챌린저 c 뒤에 LP)`);
      }
      let _regPuuid = null;
      try {
        const accRes = await fetch(
          `https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(riotName)}/${encodeURIComponent(_tagClean)}`,
          { headers: { 'X-Riot-Token': env.RIOT_API_KEY || '' } }
        );
        if (accRes.status === 404) {
          return _regErr(`❌ **${riotName}#${_tagClean}** 은(는) 존재하지 않는 계정입니다.\n소환사명과 태그를 다시 확인해주세요.`);
        }
        if (!accRes.ok) {
          // 401/403 = 라이엇 API 키가 만료됐거나 잘못됨 · 429/5xx = 라이엇이 바쁨 → 딥롤로 계정이 있는지만 확인하고 등록은 계속해요
          console.error('[save_profile] Riot account check', accRes.status, accRes.status === 401 || accRes.status === 403 ? '(RIOT_API_KEY 만료 또는 잘못됨)' : '');
          const _dl = await _dlPuuidByRiotId(env, riotName, _tagClean).catch(() => null);
          if (!_dl) return _regErr('❌ 계정 확인에 실패했습니다. 소환사명과 태그를 다시 확인하거나 잠시 후 다시 시도해주세요.');
        } else {
          try { const accJ = await accRes.json(); _regPuuid = accJ && accJ.puuid || null; } catch (e) {}
        }
      } catch (e) {
        console.error('[save_profile] Riot account check error', e.message);
        const _dl2 = await _dlPuuidByRiotId(env, riotName, _tagClean).catch(() => null);
        if (!_dl2) return _regErr('❌ 계정 확인에 실패했습니다. 잠시 후 다시 시도해주세요.');
      }
      const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
      const authQ = secret ? '?auth='+secret : '';
      // 프로필 저장 형식은 /탑레계정등록 과 동일:
      // { discordId, discordName, highTier, icon, mainLane, riotName, riotTag, subLanes, updatedAt }
      // 아이콘·라인 조회(라이엇/딥롤)가 3초를 넘길 수 있어 먼저 응답을 미루고 백그라운드에서 저장
      const _spAppId = env.DISCORD_APP_ID || '1500717088984010883';
      const _spToken = interaction.token;
      const _spDiscordName = interaction.member?.user?.username || interaction.user?.username || '';
      const _spResp = discordDefer(true);
      ctx.waitUntil((async () => {
        try {
          const [_regIcon, _regLanes, _regDl] = await Promise.all([
            _riotProfileIconId(env, _regPuuid),
            profileCid ? _autoLanesFromDeeplol(env, profileCid, riotName, _tagClean) : Promise.resolve(null),
            _dlPuuidByRiotId(env, riotName, _tagClean),
          ]);
          const profile = {
            discordId: discordUserId,
            discordName: _spDiscordName,
            highTier: highTier || '',
            icon: _regIcon || '0',
            mainLane: (_regLanes && _regLanes.mainLane) || '',
            riotName,
            riotTag: _tagClean,
            subLanes: (_regLanes && _regLanes.subLanes) || [],
            riotPuuid: _regPuuid || null,     // 라이엇 키 기준 puuid
            dlPuuid: _regDl || null,          // 딥롤 puu_id (전적·업적·마이페이지)
            updatedAt: Date.now(),
          };
          // 참가 신청/라인 참여 버튼이 읽는 커뮤니티별 위치에 저장 (예전 필드가 남지 않도록 통째로 저장)
          const profilePath = profileCid
            ? `${dbUrl}/communities/${profileCid}/discord_profiles/${discordUserId}.json${authQ}`
            : `${dbUrl}/discord_profiles/${discordUserId}.json${authQ}`;
          // 자동 결과 저장으로 쌓인 부계정 목록은 유지 (새 메인 계정이 부계정에 있었으면 빼기)
          try {
            const _subRes = await fetch(profilePath.replace(/\.json/, '/subAccounts.json'));
            const _subs = _subRes.ok ? await _subRes.json() : null;
            if (_subs && typeof _subs === 'object') {
              Object.keys(_subs).forEach(k => { if (_subs[k] && _subs[k].riotPuuid && _subs[k].riotPuuid === _regPuuid) delete _subs[k]; });
              if (Object.keys(_subs).length) profile.subAccounts = _subs;
            }
          } catch (e) {}
          const saveRes = await fetch(profilePath, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(profile)
          });
          if (!saveRes.ok) {
            await discordFollowup(_spAppId, _spToken, '❌ 저장 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.', env);
            return;
          }
          await discordFollowup(_spAppId, _spToken,
            `✅ 참여 양식이 저장되었습니다!\n🎮 소환사: **${riotName}#${_tagClean}**\n${highTier ? `🏅 최고/임시 티어: **${highTier}**` : ''}\n\n내전 참가 버튼을 누르면 자동으로 입력됩니다.`, env);
        } catch (e) {
          await discordFollowup(_spAppId, _spToken, '❌ 저장 중 오류: ' + e.message, env);
        }
      })());
      return _spResp;
    }

    if (customId.startsWith('join_modal__') || customId.startsWith('join_modal_')) {
      let cid, matchId;
      if (customId.startsWith('join_modal__')) {
        const inner = customId.slice('join_modal__'.length);
        const sepIdx = inner.indexOf('__');
        cid = inner.slice(0, sepIdx);
        matchId = inner.slice(sepIdx + 2);
      } else {
        // 구형: join_modal_c_XXXXX_match_YYYYY
        const inner = customId.slice('join_modal_'.length); // c_XXXXX_match_YYYYY
        // match_ 기준으로 분리
        const matchIdx = inner.lastIndexOf('_match_');
        cid = inner.slice(0, matchIdx);       // c_XXXXX
        matchId = 'match_' + inner.slice(matchIdx + 7); // match_YYYYY
      }
      const comps = interaction.data.components || [];
      const getVal = (id) => comps.flatMap(r => r.components).find(c => c.custom_id === id)?.value || '';
      const riotName  = getVal('riot_name').trim();
      const riotTag   = getVal('riot_tag').trim();
      const mainLane  = getVal('main_lane').trim();
      const subRaw    = getVal('sub_lanes').trim();
      const subLanes  = subRaw ? subRaw.split(/[,，、]/).map(s => s.trim()).filter(Boolean) : [];
      const highTierInput = getVal('high_tier').trim();
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      const discordName   = interaction.member?.user?.username || interaction.user?.username;
      console.log('[modal] cid:', cid, 'matchId:', matchId, 'name:', riotName, 'lane:', mainLane);
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const token = interaction.token;
      const resp = discordDefer(true);
      ctx.waitUntil(
        handleJoinMatchDirect(riotName, riotTag, mainLane, subLanes, matchId, cid, discordUserId, discordName, appId, token, env, highTierInput)
          .catch(async (e) => {
            console.error('[joinDirect error]', e.message, e.stack);
            await discordFollowup(appId, token, '❌ 오류: ' + e.message, env);
          })
      );
      return resp;
    }
  }

  // 슬래시 커맨드
  if (interaction.type === 2) {
    const cmdName = interaction.data.name;
    const options  = interaction.data.options || [];

    // 룽봇 서브커맨드 처리
    let subCmd = null;
    let subOptions = [];
    if (cmdName === '룽봇' && options.length > 0) {
      subCmd = options[0].name;
      subOptions = options[0].options || [];
    }
    const activeCmd = subCmd || cmdName;
    const activeOptions = subCmd ? subOptions : options;
    const opt = (name) => activeOptions.find(o => o.name === name)?.value;

    console.log('[discord] cmdName:', cmdName, 'subCmd:', subCmd, 'activeCmd:', activeCmd);

    try {

    // ── /룽봇 내전목록 (또는 /내전목록) ──
    if (activeCmd === '내전목록') {
      const appId0 = env.DISCORD_APP_ID || '1500717088984010883';
      const token0 = interaction.token;
      ctx.waitUntil(handleListMatches(interaction, env).catch(e => discordFollowup(appId0, token0, '❌ 오류: ' + e.message, env)));
      return discordDefer();
    }

    // ── /내전승률 ──
    if (activeCmd === '내전승률') {
      return handleMatchWinRate(interaction, env);
    }

    // ── /탑레계정등록 ──
    if (activeCmd === '탑레계정등록') {
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      const discordName = interaction.member?.user?.username || interaction.user?.username;
      const input = opt('계정정보') || '';
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const itoken = interaction.token;
      if (!input.includes('#')) {
        return discordReply('❌ 형식 오류: `닉네임#태그 티어` 형식으로 입력해주세요.\n예) Roonging#KR1 D4', true);
      }
      // defer 후 비동기 처리
      ctx.waitUntil((async () => {
        try {
          // 입력 파싱: 닉네임#태그 티어
          const hashIdx = input.indexOf('#');
          const gameName = input.slice(0, hashIdx).trim();
          const rest = input.slice(hashIdx + 1).trim();
          // 마지막 토큰이 티어 패턴이면 티어로, 나머지 전체가 태그
          const TIER_PATTERN = /^(iron|bronze|silver|gold|platinum|emerald|diamond|master|grandmaster|challenger|i|b|s|g|p|e|d|m|gm|c|chall)\d*$/i;
          const tokens = rest.split(' ');
          let tagLine, tierRaw;
          if (tokens.length >= 2 && TIER_PATTERN.test(tokens[tokens.length - 1].replace(/\(임시\)/gi, '').trim())) {
            tierRaw = tokens[tokens.length - 1];
            tagLine = tokens.slice(0, tokens.length - 1).join(' ').trim();
          } else {
            tagLine = rest.trim();
            tierRaw = '';
          }
          // (임시) 제거
          tierRaw = tierRaw.replace(/\(임시\)/gi, '').trim();

          // Riot API로 소환사 정보 조회 (직접 호출)
          const riotKey = env.RIOT_API_KEY;
          if (!riotKey) { await discordFollowup(appId, itoken, '❌ Riot API 키가 없습니다.', env); return; }
          const accountRes = await fetch(
            `https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
            { headers: { 'X-Riot-Token': riotKey } }
          );
          if (!accountRes.ok) {
            await discordFollowup(appId, itoken, '❌ 소환사를 찾을 수 없습니다: ' + gameName + '#' + tagLine, env);
            return;
          }
          const accountData = await accountRes.json();
          const puuid = accountData.puuid;
          // 소환사 레벨/아이콘 조회
          const sumRes2 = await fetch(
            `https://kr.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
            { headers: { 'X-Riot-Token': riotKey } }
          );
          const sumData2 = sumRes2.ok ? await sumRes2.json() : {};
          // 랭크 조회
          const leagueRes2 = await fetch(
            `https://kr.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`,
            { headers: { 'X-Riot-Token': riotKey } }
          );
          const entries2 = leagueRes2.ok ? await leagueRes2.json() : [];
          const soloEntry = entries2.find(e => e.queueType === 'RANKED_SOLO_5x5');
          const riotData = {
            puuid,
            name: accountData.gameName,
            tag: accountData.tagLine,
            solo: soloEntry ? soloEntry.tier + ' ' + soloEntry.rank + ' ' + soloEntry.leaguePoints + 'LP' : 'Unranked',
          };

          // 딥롤 summoner API → puu_id 획득
          const DEEPLOL = 'https://b2c-api-cdn.deeplol.gg';
          const HDR = { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': 'https://www.deeplol.gg/' } };
          const sumRes = await fetch(`${DEEPLOL}/summoner/summoner?riot_id_name=${encodeURIComponent(gameName)}&riot_id_tag_line=${encodeURIComponent(tagLine)}&platform_id=KR`, HDR);
          const sumData = sumRes.ok ? await sumRes.json() : null;
          const dpPuuId = sumData?.summoner_basic_info_dict?.puu_id || null;

          let mainLane = null, subLanes = [];
          if (dpPuuId) {
            // champion-stat (season 25, 27) + realtime 병렬 호출
            const [r25, r27, rtr] = await Promise.all([
              fetch(`${DEEPLOL}/summoner/champion-stat?puu_id=${encodeURIComponent(dpPuuId)}&season=25&platform_id=KR`, HDR),
              fetch(`${DEEPLOL}/summoner/champion-stat?puu_id=${encodeURIComponent(dpPuuId)}&season=27&platform_id=KR`, HDR),
              fetch(`${DEEPLOL}/summoner/summoner-realtime?platform_id=KR&summoner_id=&puu_id=${encodeURIComponent(dpPuuId)}`, HDR),
            ]);
            const [d25, d27, rtd] = await Promise.all([r25.json(), r27.json(), rtr.json()]);

            const pos25 = (d25?.counter_champion_stats?.ranked_solo_5x5?.position_rate) || (d25?.counter_champion_stats?.total?.position_rate) || {};
            const pos27 = (d27?.counter_champion_stats?.ranked_solo_5x5?.position_rate) || (d27?.counter_champion_stats?.total?.position_rate) || {};

            // 솔로랭크 realtime에서 시즌27 티어값
            const solo27 = rtd?.season_tier_info_dict?.ranked_solo_5x5;
            const tier27 = solo27?.tier || '';
            const div27 = solo27?.division || 0;
            const TIER_VAL = { IRON:0, BRONZE:1, SILVER:2, GOLD:3, PLATINUM:4, EMERALD:5, DIAMOND:6, MASTER:7, GRANDMASTER:8, CHALLENGER:9 };
            const tierVal27 = (TIER_VAL[tier27] || 0) * 10 + (5 - div27);

            // 시즌25 티어
            const prevList = sumData?.summoner_basic_info_dict?.previous_season_tier_list || [];
            const s25 = prevList.find(s => s.season === 25);
            const tier25 = s25?.tier || '';
            const div25 = s25?.division || 0;
            const tierVal25 = (TIER_VAL[tier25] || 0) * 10 + (5 - div25);

            // 티어 높은 시즌 주라인 채택
            const posMap = { Top:'top', Jungle:'jg', Middle:'mid', Bot:'bot', Supporter:'sup' };
            let mainPosData = (tierVal27 >= tierVal25 && Object.keys(pos27).length > 0) ? pos27 : pos25;
            if (!Object.keys(mainPosData).length) mainPosData = Object.keys(pos25).length > 0 ? pos25 : pos27;

            let mainPos = null, mainRate = -1;
            Object.entries(mainPosData).forEach(([k, v]) => { if (v.rate > mainRate) { mainRate = v.rate; mainPos = k; } });
            if (mainPos) mainLane = posMap[mainPos] || mainPos.toLowerCase();

            // 부라인: 두 시즌 중 하나라도 10% 이상
            const subSet = {};
            [pos25, pos27].forEach(pd => {
              Object.entries(pd).forEach(([k, v]) => {
                if (k !== mainPos && v.rate >= 10) subSet[k] = true;
              });
            });
            subLanes = Object.keys(subSet).map(k => posMap[k] || k.toLowerCase());
          }

          // 커뮤니티 찾기
          const ciRes = await fetch(`${env.FB_DATABASE_URL}/communities_info.json?auth=${env.FB_DB_SECRET}`);
          const ci = ciRes.ok ? (await ciRes.json() || {}) : {};
          const guildId = interaction.guild_id;
          let cid = null;
          for (const [k, v] of Object.entries(ci)) {
            if (v && (String(v.discordServerId) === String(guildId) || String(v.discordGuildId) === String(guildId))) { cid = k; break; }
          }
          if (!cid) { await discordFollowup(appId, itoken, '❌ 연결된 커뮤니티가 없습니다.', env); return; }

          // 프로필 저장
          // Riot API에서 가져온 profileIconId 사용 (index.html 멤버검색과 동일)
          const profileIcon = String(sumData2?.profileIconId || '0');

          const profile = {
            riotName: gameName, riotTag: tagLine,
            highTier: tierRaw || '',
            mainLane: mainLane || '',
            subLanes: subLanes,
            icon: profileIcon,
            discordId: discordUserId,
            discordName: discordName || '',
            updatedAt: Date.now(),
          };
          await fetch(`${env.FB_DATABASE_URL}/communities/${cid}/discord_profiles/${discordUserId}.json?auth=${env.FB_DB_SECRET}`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(profile)
          });

          const laneKo = { top:'탑', jg:'정글', mid:'미드', bot:'원딜', sup:'서폿' };
          const mainStr = mainLane ? laneKo[mainLane] || mainLane : '알 수 없음';
          const subStr = subLanes.length ? subLanes.map(l => laneKo[l]||l).join(', ') : '없음';
          await discordFollowup(appId, itoken,
            '✅ 탑레계정 등록 완료!\n' +
            '소환사: ' + gameName + '#' + tagLine + '\n' +
            '티어: ' + (tierRaw || riotData.solo || '?') + '\n' +
            '주라인: ' + mainStr + '\n' +
            '부라인: ' + subStr,
            env
          );
        } catch(e) {
          await discordFollowup(appId, itoken, '❌ 오류: ' + e.message, env);
        }
      })());
      return discordDefer(true);

    // ── 이전 참여양식저장 모달 (더미, 하위호환) ──
    } else if (false && activeCmd === '참여양식저장_old') {
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      return new Response(JSON.stringify({
        type: 9,
        data: {
          title: '참여 양식 저장',
          custom_id: `save_profile__${discordUserId}`,
          components: [
            { type: 1, components: [{
              type: 4, label: '소환사명', custom_id: 'riot_name',
              style: 1, placeholder: '예) 홍길동', required: true, min_length: 1, max_length: 50
            }]},
            { type: 1, components: [{
              type: 4, label: '태그', custom_id: 'riot_tag',
              style: 1, placeholder: '예) KR1', required: true, min_length: 1, max_length: 10
            }]},
            { type: 1, components: [{
              type: 4, label: '주 포지션', custom_id: 'main_lane',
              style: 1, placeholder: '탑 / 정글 / 미드 / 원딜 / 서폿', required: true, min_length: 1, max_length: 10
            }]},
            { type: 1, components: [{
              type: 4, label: '보조 포지션 (선택, 쉼표로 구분)', custom_id: 'sub_lanes',
              style: 1, placeholder: '예) 정글,서폿 (없으면 비워두세요)', required: false, max_length: 50
            }]},
            { type: 1, components: [{
              type: 4, label: '최고/임시 티어 (선택)', custom_id: 'high_tier',
              style: 1, placeholder: '예) e1 / d3 / m300 / gm500 / c', required: false, max_length: 20
            }]}
          ]
        }
      }), { headers: { 'Content-Type': 'application/json' } });
    }

    // ── /룽봇 내전링크 ──
    console.log('[check] activeCmd:', JSON.stringify(activeCmd), 'eq:', activeCmd === '내전링크', 'len:', activeCmd.length);
    if (activeCmd === '내전링크') {
      const appId = env.DISCORD_APP_ID || '1500717088984010883';
      const itoken = interaction.token;
      const discordGuildId = interaction.guild_id;
      console.log('[내전링크] ctx:', !!ctx, 'guildId:', discordGuildId);
      const fetchLink = async () => {
        // communities_info에서 discordServerId로 커뮤니티 찾기
        const ciRes = await fetch(`${env.FB_DATABASE_URL}/communities_info.json?auth=${env.FB_DB_SECRET}`);
        const ci = ciRes.ok ? (await ciRes.json() || {}) : {};
        let cid = null;
        for (const [k, v] of Object.entries(ci)) {
          if (v && (String(v.discordServerId) === String(discordGuildId) || String(v.discordGuildId) === String(discordGuildId))) { cid = k; break; }
        }
        if (!cid) return '❌ 이 디스코드 서버와 연결된 커뮤니티를 찾을 수 없습니다.\n관리자에게 디스코드 서버 ID 설정을 요청하세요.';
        const matchesRes = await fetch(`${env.FB_DATABASE_URL}/communities/${cid}/matches.json?auth=${env.FB_DB_SECRET}`);
        const matchesData = matchesRes.ok ? await matchesRes.json() : null;
        if (!matchesData) return '📭 진행 중인 내전이 없습니다.';
        const matches = Object.entries(matchesData).map(([id,m])=>({id,...m})).filter(m=>m.status&&m.status!=='내전 종료').sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
        if (!matches.length) return '📭 진행 중인 내전이 없습니다.';
        const l = matches[0];
        const emoji = {'내전 모집':'🟡','종류 선택':'🟠','팀 짜기':'🔧','대진표':'⚔️','결과 입력':'📝'}[l.status]||'📋';
        return emoji + ' **' + (l.name||'내전') + '** 비회원 링크\n상태: ' + l.status + '\n' + (l.admin ? '진행자: ' + l.admin + '\n' : '') + '🔗 https://roonging.com/?match=' + cid + '__' + l.id;
      };
      if (ctx && ctx.waitUntil) {
        ctx.waitUntil(fetchLink().then(msg => discordFollowup(appId, itoken, msg, env)));
        return discordDefer();
      } else {
        return discordReply(await fetchLink(), env);
      }
    }

    // ── /내전참가 ──
    // ── /생일 ──
    if (activeCmd === '생일') {
      const guildId = interaction.guild_id;
      const kstNow = new Date(Date.now() + 9*3600*1000);
      const today = kstNow.toISOString().slice(0,10);
      // 오늘~4일 후 버튼 + 다음 생일 버튼
      const buttons = [];
      for (let i = 0; i < 5; i++) {
        const d = new Date(kstNow);
        d.setUTCDate(d.getUTCDate() + i);
        const dateStr = d.toISOString().slice(0,10);
        let label;
        if (i === 0) label = '오늘';
        else if (i === 1) label = '내일';
        else if (i === 2) label = '내일모레';
        else {
          const m = d.getUTCMonth()+1, day = d.getUTCDate();
          const yy = String(d.getUTCFullYear()).slice(2);
          label = yy+'년 '+m+'월 '+day+'일';
        }
        buttons.push({ type:2, style:2, label, custom_id:'cal_bd__'+guildId+'__'+dateStr });
      }
      buttons.push({ type:2, style:1, label:'🎂 다음 생일', custom_id:'cal_bd_next__'+guildId });
      return new Response(JSON.stringify({
        type: 4,
        data: {
          content: '📅 생일을 조회할 날짜를 선택하세요.',
          flags: 64,
          components: [{ type:1, components: buttons.slice(0,5) }, { type:1, components: [buttons[5]] }]
        }
      }), { headers: { 'Content-Type': 'application/json' } });
    }

    // ── /일정 ──
    if (activeCmd === '일정') {
      const guildId = interaction.guild_id;
      const kstNow = new Date(Date.now() + 9*3600*1000);
      const buttons = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(kstNow);
        d.setUTCDate(d.getUTCDate() + i);
        const dateStr = d.toISOString().slice(0,10);
        let label;
        if (i === 0) label = '오늘';
        else if (i === 1) label = '내일';
        else if (i === 2) label = '내일모레';
        else {
          const m = d.getUTCMonth()+1, day = d.getUTCDate();
          const yy = String(d.getUTCFullYear()).slice(2);
          label = yy+'년 '+m+'월 '+day+'일';
        }
        buttons.push({ type:2, style:2, label, custom_id:'cal_ev__'+guildId+'__'+dateStr });
      }
      const nextEvBtn = { type:2, style:1, label:'📌 다음 일정', custom_id:'cal_ev_next__'+guildId };
      return new Response(JSON.stringify({
        type: 4,
        data: {
          content: '📅 일정을 조회할 날짜를 선택하세요.',
          flags: 64,
          components: [
            { type:1, components: buttons.slice(0,5) },
            { type:1, components: [...buttons.slice(5,7), nextEvBtn] }
          ]
        }
      }), { headers: { 'Content-Type': 'application/json' } });
    }

    } catch(cmdErr) {
      console.error('[discord cmd error]', cmdErr.message, cmdErr.stack?.slice(0,200));
      return discordReply('❌ 처리 중 오류: ' + cmdErr.message, env);
    }

    if (activeCmd === '내전참가') {
      const resp = discordDefer(true);
      const discordUserId = interaction.member?.user?.id || interaction.user?.id;
      const discordName   = interaction.member?.user?.username || interaction.user?.username;
      const appId  = env.DISCORD_APP_ID || '1500717088984010883';
      const token  = interaction.token;
      // 탑레계정 프로필에서 자동으로 정보 가져오기
      const subRaw = '';
      const subLanes = [];
      const slashHighTier = opt('최고티어') || '';
      ctx.waitUntil(
        handleJoinMatch(opt('소환사명'), opt('태그'), opt('주포지션'), subLanes, opt('내전id'), discordUserId, discordName, appId, token, env, slashHighTier)
          .catch(async (e) => {
            console.error('[joinMatch error]', e.message);
            await discordFollowup(appId, token, '❌ 오류: ' + e.message, env);
          })
      );
      return resp;
    }
  }

  return new Response('Unknown interaction', { status: 400 });
}

// ── /내전목록 처리 ──
async function handleListMatches(interaction, env) {
  const appId = env.DISCORD_APP_ID || '1500717088984010883';
  const token = interaction.token;
  const replyFn = (msg, comps) => discordFollowup(appId, token, msg, env, comps);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const guildId   = interaction.guild_id;
  const channelId = interaction.channel_id;

  // 커뮤니티 찾기
  const ciData = await cachedFetch('communities-info-all', async () => { const r = await fetch(`${dbUrl}/communities_info.json${authQ}`); return r.ok ? await r.json() : {}; }, 1800) || {};
  let targetCid = null;
  for (const [cid, info] of Object.entries(ciData)) {
    if (info && (
      String(info.discordServerId)  === String(guildId) ||
      String(info.discordChannelId) === String(channelId)
    )) { targetCid = cid; break; }
  }
  if (!targetCid) {
    return replyFn('❌ 이 서버와 연결된 커뮤니티를 찾을 수 없습니다.\n관리자에게 디스코드 서버 ID 설정을 요청하세요.');
  }

  const matchRes = await fetch(`${dbUrl}/communities/${targetCid}/matches.json${authQ}`);
  const matches = await matchRes.json() || {};

  const now = Date.now();
  const TWELVE_HOURS = 12 * 60 * 60 * 1000;

  // 1단계(멤버 모집중) + 12시간 이내 + discordJoinable ON
  const openMatches = Object.entries(matches)
    .filter(([, m]) => {
      if (!m) return false;
      if (!m.discordJoinable) return false;
      // 완료/취소 제외
      if (m.status === 'done' || m.status === 'cancel') return false;
      if (_isJjong(m)) return false;
      // 12시간 이내
      const created = m.createdAt || 0;
      if (created && (now - created) > TWELVE_HOURS) return false;
      return true;
    })
    .sort(([, a], [, b]) => (b.createdAt||0) - (a.createdAt||0))
    .slice(0, 5);

  if (!openMatches.length) {
    return replyFn('현재 참가 가능한 내전이 없습니다.\n(디스코드 참가 ON + 12시간 이내 기준)');
  }

  // 내전마다 4개 버튼: 참가 / 멤버 목록 / 페이지 링크 / 나가기
  const components = openMatches.flatMap(([id, m]) => {
    const memberCount = (m._members||m.members||[]).length;
    return [{
      type: 1,
      components: [
        {
          type: 2, style: 1,
          label: `⚔️ ${m.name||'내전'} 참가`,
          custom_id: `join_match__${targetCid}__${id}`
        },
        {
          type: 2, style: 2,
          label: `👥 멤버 ${memberCount}명`,
          custom_id: `members_match__${targetCid}__${id}`
        },
        {
          type: 2, style: 5,
          label: '🔗 내전 페이지',
          url: `https://roonging.com/?match=${targetCid}__${id}`
        },
        {
          type: 2, style: 4,
          label: '🚪 나가기',
          custom_id: `leave_match__${targetCid}__${id}`
        }
      ]
    }];
  });

  const header = openMatches.map(([id, m]) => {
    let ageStr = '?';
    if (m.createdAt) {
      const ageMins = Math.floor((now - m.createdAt) / 60000);
      const h = Math.floor(ageMins / 60);
      const min = ageMins % 60;
      ageStr = h > 0 ? `${h}시간 ${min}분 전` : `${min}분 전`;
    }
    return `⚔️ **${m.name||'이름없음'}** — ${(m._members||m.members||[]).length}명 참가중 | ${ageStr} 생성`;
  }).join('\n');

  // defer 방식이므로 followup으로 전송
  await fetch(`https://discord.com/api/v10/webhooks/${appId}/${token}/messages/@original`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      content: `**📋 참가 가능한 내전 목록**\n${header}`,
      components,
    })
  });
}

// ── /내전참가 처리 ──
// ── 티어 제한 (1단계 "티어제한" ON 시 match.tierLimit = { tier, div, dir: 'gte'|'lte' }) ──
// 비교 기준: 1단계 멤버에 표시되는 티어 (tier + tierFull 의 디비전). 마스터 이상은 디비전 없음.
const _TL_ORDER = ['IRON','BRONZE','SILVER','GOLD','PLATINUM','EMERALD','DIAMOND','MASTER','GRANDMASTER','CHALLENGER'];
const _TL_KO = { IRON:'아이언', BRONZE:'브론즈', SILVER:'실버', GOLD:'골드', PLATINUM:'플래티넘', EMERALD:'에메랄드', DIAMOND:'다이아몬드', MASTER:'마스터', GRANDMASTER:'그랜드마스터', CHALLENGER:'챌린저' };
function _tlIsHigh(t) { return t === 'MASTER' || t === 'GRANDMASTER' || t === 'CHALLENGER'; }
function _tlValue(tier, div) { // 클수록 높음. 디비전 1이 가장 높음
  const i = _TL_ORDER.indexOf(tier);
  if (i < 0) return null;
  return _tlIsHigh(tier) ? i * 10 + 4 : i * 10 + (div ? 4 - div : 0);
}
function _tlLabel(lim) {
  if (!lim || !lim.tier) return '';
  return (_TL_KO[lim.tier] || lim.tier) + (_tlIsHigh(lim.tier) ? '' : ' ' + lim.div) + (lim.dir === 'lte' ? ' 이하' : ' 이상');
}
function _tlMemberTier(tier, tierFull) {
  const t = String(tier || '').toUpperCase().trim();
  if (!_TL_ORDER.includes(t)) return null;
  if (_tlIsHigh(t)) return { tier: t, div: 0 };
  const tf = String(tierFull || '').toUpperCase().replace(/\(임시\)/g, '').trim();
  const rest = tf.indexOf(t) === 0 ? tf.slice(t.length).trim() : tf.replace(/^[A-Z]+\s*/, '').trim();
  const tok = rest.split(/\s+/)[0] || '';
  const R = { I:1, II:2, III:3, IV:4 };
  const div = R[tok] || (/^[1-4]$/.test(tok) ? parseInt(tok) : 0);
  return { tier: t, div };
}
// 조건에 맞지 않으면 사유 문자열, 맞으면 null
function _tierLimitDeny(matchData, tier, tierFull) {
  const lim = matchData && matchData.tierLimit;
  if (!lim || !lim.tier) return null;
  const mt = _tlMemberTier(tier, tierFull);
  const shown = tierFull || tier || 'UNRANKED';
  if (!mt) return `❌ 이 내전은 티어 제한(**${_tlLabel(lim)}**)이 있어 참여할 수 없습니다.\n티어 정보가 없습니다. (내 티어: ${shown})`;
  const limV = _tlValue(lim.tier, lim.div);
  // 디비전이 없으면 판단이 엄격한 쪽으로 (이상: 그 티어 4, 이하: 그 티어 1)
  const v = (!_tlIsHigh(mt.tier) && !mt.div) ? _tlValue(mt.tier, lim.dir === 'lte' ? 1 : 4) : _tlValue(mt.tier, mt.div);
  const ok = lim.dir === 'lte' ? v <= limV : v >= limV;
  return ok ? null : `❌ 이 내전은 티어 제한(**${_tlLabel(lim)}**)이 있어 참여할 수 없습니다.\n내 티어: **${shown}**`;
}

async function handleJoinMatch(riotName, riotTag, laneInput, subLanesInput, matchId, discordUserId, discordName, appId, token, env, highTierInput, iconOverride, fixedLane) {
  console.log('[joinMatch] start', {riotName, riotTag, laneInput, matchId});
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  // 포지션 검증
  if (!riotName || !riotTag) {
    return discordFollowup(appId, token, '❌ 소환사명과 태그를 입력해주세요.\n예) `/내전참가 홍길동 KR1 탑 내전ID`', env);
  }
  // 주라인이 비어 있으면 딥롤 자동 설정으로 결정 (아래 _autoLanesFromDeeplol)
  let mainLane = laneInput ? LANE_MAP[laneInput] : null;
  if (laneInput && !mainLane) {
    return discordFollowup(appId, token,
      `❌ 포지션이 올바르지 않습니다.\n사용 가능: 탑, 정글, 미드, 원딜, 서폿\n입력값: "${laneInput}"`, env);
  }

  // matchId 없으면 가장 최근 대기중 내전 자동 선택
  const guildMatchId = matchId;

  // 디스코드 서버 → 커뮤니티 찾기
  // communities_info에서 discordServerId 매칭
  const ciData = await cachedFetch('communities-info-all', async () => { const r = await fetch(`${dbUrl}/communities_info.json${authQ}`); return r.ok ? await r.json() : {}; }, 1800) || {};

  // Discord 유저의 서버 ID로 매핑 (interaction.guild_id 없으므로 전체 검색)
  // 대신 discordUserId로 매핑된 커뮤니티 찾기
  // → matchId가 있으면 직접 찾기
  let targetCid = null, targetMatchId = null;

  if (guildMatchId) {
    // guild_id로 커뮤니티 먼저 찾고, 해당 커뮤니티에서 matchId 확인
    for (const [cid, info] of Object.entries(ciData)) {
      if (!info) continue;
      const mRes = await fetch(`${dbUrl}/communities/${cid}/matches/${guildMatchId}.json${authQ}`);
      if (mRes.ok) {
        const mData = await mRes.json();
        if (mData) { targetCid = cid; targetMatchId = guildMatchId; break; }
      }
    }
  } else {
    // matchId 없으면: deeplolServerId가 있는 커뮤니티에서 가장 최근 대기중 내전
    for (const [cid, info] of Object.entries(ciData)) {
      if (!info) continue;
      const mRes = await fetch(`${dbUrl}/communities/${cid}/matches.json${authQ}`);
      if (!mRes.ok) continue;
      const matches = await mRes.json() || {};
      const open = Object.entries(matches)
        .filter(([, m]) => m && m.discordJoinable && m.status !== 'done' && m.status !== 'cancel' && !_isJjong(m))
        .sort(([, a], [, b]) => (b.createdAt||0) - (a.createdAt||0));
      if (open.length) { targetCid = cid; targetMatchId = open[0][0]; break; }
    }
  }

  if (!targetCid || !targetMatchId) {
    return discordFollowup(appId, token, '❌ 참가 가능한 내전을 찾을 수 없습니다. 내전 ID를 직접 입력해주세요.', env);
  }

  // 내전 정보
  const matchRes = await fetch(`${dbUrl}/communities/${targetCid}/matches/${targetMatchId}.json${authQ}`);
  const matchData = await matchRes.json();
  if (!matchData) return discordFollowup(appId, token, '❌ 내전 정보를 불러올 수 없습니다.', env);
  if (!matchData.discordJoinable) return discordFollowup(appId, token, '❌ 이 내전은 디스코드 참가가 비활성화되어 있습니다.', env);
  if (_isJjong(matchData)) return discordFollowup(appId, token, '❌ 쫑 처리된 내전이라 참여할 수 없습니다.', env);
  if (!_isMatchStage1(matchData)) return discordFollowup(appId, token, _NOT_STAGE1_MSG, env);
  if (matchData.laneFixedRecruit && !fixedLane) return discordFollowup(appId, token, '❌ 라인 고정 모집 중인 내전입니다. 포럼 포스트의 라인 참여 버튼으로 참여해주세요.', env);

  // 이미 참가 여부 확인
  const existingMembers = matchData._members || matchData.members || [];
  const alreadyJoined = existingMembers.find(m =>
    (m.discordId && m.discordId === discordUserId) ||
    (m.name === riotName && m.tag === riotTag)
  );
  if (alreadyJoined) {
    const msg = alreadyJoined.discordId === discordUserId
      ? '❌ 이미 참여 신청하신 디스코드 계정입니다.'
      : `❌ **${riotName}#${riotTag}** 은(는) 이미 참가 중입니다.`;
    return discordFollowup(appId, token, msg, env);
  }
  // 이미 대기 중인 경우 차단
  const existWaitlist = Array.isArray(matchData._waitlist) ? matchData._waitlist : [];
  const alreadyWaiting = existWaitlist.find(w => w.discordId === discordUserId);
  if (alreadyWaiting) {
    return discordFollowup(appId, token,
      `⏳ 이미 대기 중입니다!\n🎫 대기번호: **${alreadyWaiting.waitNum}번**\n자리가 나면 룽봇이 DM으로 알려드려요 🔔`, env);
  }
  // 정원 초과 시 대기번호 발급
  const maxMembersVal = matchData.maxMembers ? parseInt(matchData.maxMembers) : null;
  const isWaitlist = !!(maxMembersVal && existingMembers.length >= maxMembersVal);
  const waitNum = isWaitlist ? (existingMembers.length - maxMembersVal + 1) : null;
  console.log('[joinMatch] maxMembers:', maxMembersVal, 'members:', existingMembers.length, 'isWaitlist:', isWaitlist);

  // 딥롤 API로 소환사 정보 조회
  const ddRes = await fetch(
    `https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?platform_id=KR&summoner_id=&riot_name=${encodeURIComponent(riotName)}&riot_tag=${encodeURIComponent(riotTag)}`,
    { headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.deeplol.gg/' } }
  );

  let tierStr = 'UNRANKED', tierFull = 'UNRANKED', icon = '', level = 0, puuid = null;
  if (ddRes.ok) {
    const ddData = await ddRes.json();
    icon = _iconIdOnly(ddData.profile_icon_url || '');
    level = ddData.summoner_level || 0;
    // realtime에서 티어도 가져오기
    const solo = ddData.season_tier_info_dict?.ranked_solo_5x5;
    if (solo && solo.tier) {
      tierStr = solo.tier;
      tierFull = `${solo.tier} ${solo.division||''} ${solo.league_points||0}LP`.trim();
    }
  }
  if (iconOverride) icon = _iconIdOnly(iconOverride) || icon;
  // Riot puuid는 Riot API에서 가져오기
  try {
    const riotKey2 = env.RIOT_API_KEY;
    if (riotKey2) {
      const accRes = await fetch(
        `https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(riotName)}/${encodeURIComponent(riotTag)}`,
        { headers: { 'X-Riot-Token': riotKey2 } }
      );
      if (accRes.ok) {
        const accData = await accRes.json();
        puuid = accData.puuid || null;
      }
    }
  } catch(ePuuid) {}
  // 현재 프로필 아이콘을 라이엇 API로 조회 (웹 멤버 검색과 같은 아이콘 번호)
  const _riotIcon = await _riotProfileIconId(env, puuid);
  if (_riotIcon) icon = _riotIcon;
  if (!icon) icon = '0';

  // highTierInput(수동 입력 티어)이 있으면 우선 적용
  if (highTierInput && highTierInput.trim()) {
    const TIER_PARSE = { i:'IRON',b:'BRONZE',s:'SILVER',g:'GOLD',p:'PLATINUM',e:'EMERALD',d:'DIAMOND',m:'MASTER',gm:'GRANDMASTER',c:'CHALLENGER',chall:'CHALLENGER' };
    const rawT = highTierInput.trim().toLowerCase().replace(/\(임시\)/g,'').trim();
    const matchT = rawT.match(/^([a-z]+)(\d*)$/);
    if (matchT) {
      const tierKey = matchT[1];
      const div = matchT[2] || '';
      const resolvedTier = TIER_PARSE[tierKey];
      if (resolvedTier) {
        tierStr = resolvedTier;
        // 웹 검색 추가와 같은 형식: 마스터 이상 숫자는 LP ("MASTER 148LP"), 그 외는 디비전 ("EMERALD 2")
        const _isHighT = ['MASTER','GRANDMASTER','CHALLENGER'].includes(resolvedTier);
        tierFull = resolvedTier + (div ? ' ' + div + (_isHighT ? 'LP' : '') : '');
      }
    }
  }

  // 1단계 "자동 설정"과 동일하게 딥롤 솔랭 비율로 주라인/부라인 결정 (데이터 없으면 입력값 유지)
  let _autoSubLanes = null;
  // 라인 고정 모집 참여는 자동 설정 없이 선택한 라인으로만 등록
  if (fixedLane) {
    _autoSubLanes = [];
  } else {
    const _autoLanes = await _autoLanesFromDeeplol(env, targetCid, riotName, riotTag);
    if (_autoLanes) { mainLane = _autoLanes.mainLane; _autoSubLanes = _autoLanes.subLanes; }
  }

  // 티어 제한
  const _tlDeny = _tierLimitDeny(matchData, tierStr, tierFull);
  if (_tlDeny) return discordFollowup(appId, token, _tlDeny, env);

  // 멤버 객체 생성 (index.html의 addMember와 동일 구조)
  const newMember = {
    id: Date.now(),
    name: riotName,
    tag: riotTag,
    icon,
    tier: tierStr,
    tierFull,
    mainLane,
    subLane: _autoSubLanes || (Array.isArray(subLanesInput) ? subLanesInput.map(l => LANE_MAP[l] || l) : []),
    level,
    puuid,
    present: true,
    discordId: discordUserId,
    discordName,
    joinedAt: Date.now(),
  };

  // 저장 직전 최신 값으로 중복·정원을 다시 확인하며 안전하게 추가 (동시 요청 대비)
  let _addRes;
  try {
    _addRes = await _txAddMember(`${dbUrl}/communities/${targetCid}/matches/${targetMatchId}`, authQ, newMember, maxMembersVal, { riotName, riotTag }, !!matchData.laneFixedRecruit);
  } catch (eTx) {
    return discordFollowup(appId, token, '❌ 참가 처리 중 오류가 발생했습니다. ' + eTx.message, env);
  }
  if (_addRes.status === 'dup') return discordFollowup(appId, token, `❌ **${riotName}#${riotTag}** 은(는) 이미 참가 중입니다.`, env);
  if (_addRes.status === 'dupwait') return discordFollowup(appId, token, `⏳ 이미 대기 중입니다!\n🎫 대기번호: **${_addRes.waitNum}번**\n자리가 나면 룽봇이 DM으로 알려드려요 🔔`, env);
  if (_addRes.status === 'waitlist') {
    return discordFollowup(appId, token,
      `🎫 **${riotName}#${riotTag}**\n\n` +
      `> ⚠️ 현재 내전 인원이 **${maxMembersVal}명**으로 가득 찼습니다.\n\n` +
      `> 🎟️ **대기 번호: ${_addRes.waitNum}번**\n` +
      `📋 내전: **${matchData.name || targetMatchId}**\n` +
      `자리가 나면 룽봇이 디스코드 DM으로 알려드려요 🔔`, env);
  }
  const updatedMembers = _addRes.members;

  // 포럼 포스트 멤버 목록 업데이트 (비동기, 실패해도 무시)
  await updateForumPostMembers(targetCid, targetMatchId, env);

  const TIER_EMOJI = {
    CHALLENGER:'🏆', GRANDMASTER:'💎', MASTER:'💜', DIAMOND:'💠',
    EMERALD:'💚', PLATINUM:'🩵', GOLD:'🥇', SILVER:'⚪', BRONZE:'🟤', IRON:'⬛', UNRANKED:'❓'
  };
  const LANE_EMOJI = { Top:'🛡️', Jungle:'🌲', Middle:'⚡', Bottom:'🏹', Support:'🌟' };

  const leaveBtn = [{ type: 1, components: [{ type: 2, style: 4, label: '❌ 참가 취소', custom_id: `leave_match__${targetCid}__${targetMatchId}` }] }];

  return discordFollowup(appId, token,
    `✅ **${riotName}#${riotTag}** 참가 완료!\n` +
    `${TIER_EMOJI[tierStr]||'❓'} 티어: **${tierFull}**\n` +
    `${LANE_EMOJI[mainLane]||'🎮'} 주 포지션: **${mainLane ? ({top:'탑',jg:'정글',mid:'미드',bot:'원딜',sup:'서폿'}[mainLane] || mainLane) : '없음'}**\n` +
    `📋 내전: **${matchData.name || targetMatchId}**\n` +
    `👥 현재 대기 멤버: ${updatedMembers.length}명` +
    (function(){ const t = _orderInfoText(updatedMembers, newMember, !!matchData.laneFixedRecruit, maxMembersVal || 0); return t ? '\n' + t : ''; })(), env, leaveBtn);
}
async function handleJoinMatchDirect(riotName, riotTag, laneInput, subLanesInput, matchId, cid, discordUserId, discordName, appId, token, env, highTierInput) {
  console.log('[joinDirect] start', {riotName, riotTag, laneInput, matchId, cid});
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  // 포지션 검증
  let mainLane = LANE_MAP[laneInput];
  if (!mainLane) {
    return discordFollowup(appId, token,
      `❌ 포지션이 올바르지 않습니다.\n사용 가능: 탑, 정글, 미드, 원딜, 서폿\n입력값: "${laneInput}"`, env);
  }

  // 내전 정보 로드
  console.log('[joinDirect] fetching match...');
  const matchRes = await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}.json${authQ}`);
  const matchData = await matchRes.json();
  if (!matchData) return discordFollowup(appId, token, '❌ 내전 정보를 불러올 수 없습니다.', env);

  if (_isJjong(matchData)) return discordFollowup(appId, token, '❌ 쫑 처리된 내전이라 참여할 수 없습니다.', env);
  if (!_isMatchStage1(matchData)) return discordFollowup(appId, token, _NOT_STAGE1_MSG, env);
  if (matchData.laneFixedRecruit) return discordFollowup(appId, token, '❌ 라인 고정 모집 중인 내전입니다. 포럼 포스트의 라인 참여 버튼으로 참여해주세요.', env);
  const existingMembers = (matchData._members || matchData.members || []);
  const alreadyJoined = existingMembers.find(m =>
    (m.discordId && m.discordId === discordUserId) ||
    (m.name === riotName && m.tag === riotTag)
  );
  if (alreadyJoined) {
    const msg2 = alreadyJoined.discordId === discordUserId
      ? '❌ 이미 참여 신청하신 디스코드 계정입니다.'
      : `❌ **${riotName}#${riotTag}** 은(는) 이미 참가 중입니다.`;
    return discordFollowup(appId, token, msg2, env);
  }
  // 이미 대기 중인 경우도 차단
  const waitlist = Array.isArray(matchData._waitlist) ? matchData._waitlist : [];
  const alreadyWaiting = waitlist.find(w => w.discordId === discordUserId);
  if (alreadyWaiting) {
    return discordFollowup(appId, token,
      `⏳ 이미 대기 중입니다!\n🎫 대기번호: **${alreadyWaiting.waitNum}번**\n자리가 나면 룽봇이 DM으로 알려드려요 🔔`, env);
  }

  // 참여인원 제한 체크 → 초과 시 대기번호 발급 플래그
  const maxMembers = matchData.maxMembers ? parseInt(matchData.maxMembers) : null;
  const isWaitlist = !!(maxMembers && existingMembers.length >= maxMembers);
  const waitNum = isWaitlist ? (existingMembers.length - maxMembers + 1) : null;

  // Riot API로 소환사 정보 조회 (index.html과 동일한 구조)
  console.log('[joinDirect] fetching summoner...');
  const key = env.RIOT_API_KEY;
  const regional = 'asia';
  const platform = 'kr';

  let name = riotName, tag = riotTag, icon = '0', level = 0, puuid = null;
  let tierStr = 'UNRANKED', tierFull = 'UNRANKED', soloTier = 'UNRANKED', soloDivision = '';
  let soloWins = 0, soloLosses = 0, soloLP = 0;
  let highTier = null, highLp = 0, prevSeasonHighest = null;
  let topChampions = [];
  let isManual = false;

  try {
    // 1. puuid 조회
    const accountRes = await fetch(
      `https://${regional}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(riotName)}/${encodeURIComponent(riotTag)}`,
      { headers: { 'X-Riot-Token': key } }
    );
    if (!accountRes.ok) {
      return discordFollowup(appId, token, `❌ **${riotName}#${riotTag}** 소환사를 찾을 수 없습니다.`, env);
    }
    const account = await accountRes.json();
    puuid = account.puuid;
    name = account.gameName || riotName;
    tag = account.tagLine || riotTag;

    // 2. 소환사 정보
    const summonerRes = await fetch(
      `https://${platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
      { headers: { 'X-Riot-Token': key } }
    );
    if (summonerRes.ok) {
      const summoner = await summonerRes.json();
      icon = String(summoner.profileIconId || '0');
      level = summoner.summonerLevel || 0;
    }

    // 3. 랭크 정보
    const leagueRes = await fetch(
      `https://${platform}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(puuid)}`,
      { headers: { 'X-Riot-Token': key } }
    );
    if (leagueRes.ok) {
      const entries = await leagueRes.json();
      const solo = entries.find(e => e.queueType === 'RANKED_SOLO_5x5');
      const flex  = entries.find(e => e.queueType === 'RANKED_FLEX_SR');
      prevSeasonHighest = solo?.highestTierAchieved || flex?.highestTierAchieved || null;
      if (solo && solo.tier) {
        soloTier = solo.tier;
        soloDivision = solo.rank || '';
        soloWins = solo.wins || 0;
        soloLosses = solo.losses || 0;
        soloLP = solo.leaguePoints || 0;
        tierStr = solo.tier;
        // tierFull: MASTER이상은 LP만, 나머지는 티어+디비전
        const isHigh = ['MASTER','GRANDMASTER','CHALLENGER'].includes(solo.tier);
        tierFull = isHigh
          ? `${solo.tier} ${solo.leaguePoints}LP`
          : `${solo.tier} ${solo.rank || ''} ${solo.leaguePoints}LP`.trim();
        highTier = tierFull;
      }
    }

    // 4. 딥롤에서 최고티어 조회
    try {
      const dlRes = await fetch(
        `https://b2c-api-cdn.deeplol.gg/summoner/summoner-realtime?platform_id=KR&puu_id=${encodeURIComponent(puuid)}`,
        { headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://www.deeplol.gg/' } }
      );
      if (dlRes.ok) {
        const dlData = await dlRes.json();
        const dlSolo = dlData?.season_tier_info_dict?.ranked_solo_5x5;
        if (dlSolo?.tier) {
          const isHigh2 = ['MASTER','GRANDMASTER','CHALLENGER'].includes(dlSolo.tier);
          highTier = isHigh2
            ? `${dlSolo.tier} ${dlSolo.league_points||0}LP`
            : `${dlSolo.tier} ${dlSolo.division||''} ${dlSolo.league_points||0}LP`.trim();
        }
      }
    } catch(e) {}

    // 5. 모스트 챔피언
    try {
      const masteryRes = await fetch(
        `https://${platform}.api.riotgames.com/lol/champion-mastery/v4/champion-masteries/by-puuid/${encodeURIComponent(puuid)}/top?count=3`,
        { headers: { 'X-Riot-Token': key } }
      );
      if (masteryRes.ok) {
        const champs = await masteryRes.json();
        topChampions = champs.map(c => ({
          championId: c.championId,
          masteryLevel: c.championLevel,
          masteryPoints: c.championPoints
        }));
      }
    } catch(e) {}

  } catch(e) {
    console.error('[joinDirect] summoner fetch error:', e.message);
    return discordFollowup(appId, token, `❌ 소환사 정보 조회 중 오류: ${e.message}`, env);
  }

  // 보조 포지션 정규화
  let subLanesMapped = Array.isArray(subLanesInput)
    ? subLanesInput.map(l => LANE_MAP[l] || l).filter(Boolean)
    : [];

  // 최고 티어 입력 시 처리
  let manualHighTier = null, manualHighDetail = '', manualHighFull = '';
  if (highTierInput) {
    // 단순화된 파싱: 앞 문자열(티어) + 뒷 숫자(division/LP) 분리
    // e3, d2, m300, gm500, p1, s2, b3, g1, c, u 등 모두 지원
    const inp = highTierInput.trim().toLowerCase();
    // gm 먼저 체크 (g가 골드이므로)
    const TIER_MAP = [
      ['gm', 'GRANDMASTER'], ['grandmaster', 'GRANDMASTER'], ['그랜드마스터', 'GRANDMASTER'], ['그랜드', 'GRANDMASTER'],
      ['challenger', 'CHALLENGER'], ['챌린저', 'CHALLENGER'], ['챌', 'CHALLENGER'], ['c', 'CHALLENGER'],
      ['master', 'MASTER'], ['마스터', 'MASTER'], ['m', 'MASTER'],
      ['diamond', 'DIAMOND'], ['다이아몬드', 'DIAMOND'], ['다이아', 'DIAMOND'], ['다', 'DIAMOND'], ['dia', 'DIAMOND'], ['d', 'DIAMOND'],
      ['emerald', 'EMERALD'], ['에메랄드', 'EMERALD'], ['에메', 'EMERALD'], ['em', 'EMERALD'], ['e', 'EMERALD'],
      ['platinum', 'PLATINUM'], ['플래티넘', 'PLATINUM'], ['플래', 'PLATINUM'], ['플', 'PLATINUM'], ['plat', 'PLATINUM'], ['pt', 'PLATINUM'], ['p', 'PLATINUM'],
      ['gold', 'GOLD'], ['골드', 'GOLD'], ['골', 'GOLD'], ['g', 'GOLD'],
      ['silver', 'SILVER'], ['실버', 'SILVER'], ['실', 'SILVER'], ['sv', 'SILVER'], ['s', 'SILVER'],
      ['bronze', 'BRONZE'], ['브론즈', 'BRONZE'], ['브', 'BRONZE'], ['br', 'BRONZE'], ['b', 'BRONZE'],
      ['iron', 'IRON'], ['아이언', 'IRON'], ['아', 'IRON'], ['ir', 'IRON'], ['i', 'IRON'],
      ['unranked', 'UNRANKED'], ['언랭크', 'UNRANKED'], ['언랭', 'UNRANKED'], ['ur', 'UNRANKED'], ['u', 'UNRANKED'],
    ];

    let parsedTier = null, rest = '';
    for (const [key, val] of TIER_MAP) {
      if (inp.startsWith(key)) {
        parsedTier = val;
        rest = inp.slice(key.length).trim();
        break;
      }
    }

    if (parsedTier) {
      manualHighTier = parsedTier;
      const isHighTier = ['MASTER','GRANDMASTER','CHALLENGER'].includes(parsedTier);
      const divMap = {'1':'I','2':'II','3':'III','4':'IV','i':'I','ii':'II','iii':'III','iv':'IV'};
      if (isHighTier) {
        const lpVal = rest.replace(/[^0-9]/g, '');
        manualHighDetail = lpVal ? lpVal + 'LP' : '';
        soloLP = parseInt(lpVal) || soloLP;
      } else {
        manualHighDetail = divMap[rest] || (rest ? rest.toUpperCase() : '');
      }
      manualHighFull = parsedTier + (manualHighDetail ? ' ' + manualHighDetail : '');
      tierStr = parsedTier;
      tierFull = manualHighFull;
      soloTier = parsedTier;
      soloDivision = manualHighDetail;
      isManual = true;
    }
  }


  // 1단계 "자동 설정"과 동일하게 딥롤 솔랭 비율로 주라인/부라인 결정 (데이터 없으면 입력값 유지)
  const _autoLanes = await _autoLanesFromDeeplol(env, cid, riotName, riotTag);
  if (_autoLanes) { mainLane = _autoLanes.mainLane; subLanesMapped = _autoLanes.subLanes; }

  // 티어 제한
  const _tlDenyD = _tierLimitDeny(matchData, tierStr, tierFull);
  if (_tlDenyD) return discordFollowup(appId, token, _tlDenyD, env);

  // index.html의 addMember와 동일한 멤버 구조
  const newMember = {
    id: Date.now(),
    name, tag, icon, level, puuid,
    tier: tierStr,
    tierFull,
    mainLane,         // 소문자: top, jg, mid, bot, sup
    subLane: subLanesMapped,
    highTier: (manualHighTier ? manualHighFull : null) || highTier || null,
    highLp,
    prevSeasonHighest,
    present: false,
    soloWins, soloLosses, soloLP,
    soloTier, soloDivision,
    isManual,
    manualDetail: manualHighDetail || '',
    topChampions,
    discordId: discordUserId,
    discordName,
    joinedAt: Date.now(),
  };

  // 저장 직전 최신 값으로 중복·정원을 다시 확인하며 안전하게 추가 (동시 요청 대비)
  let _addResD;
  try {
    _addResD = await _txAddMember(`${dbUrl}/communities/${cid}/matches/${matchId}`, authQ, newMember, maxMembers ? parseInt(maxMembers) : null, { riotName: name, riotTag: tag }, !!(matchData && matchData.laneFixedRecruit));
  } catch (eTx) {
    return discordFollowup(appId, token, '❌ 참가 처리 중 오류가 발생했습니다. ' + eTx.message, env);
  }
  if (_addResD.status === 'dup') return discordFollowup(appId, token, `❌ **${name}#${tag}** 은(는) 이미 참가 중입니다.`, env);
  if (_addResD.status === 'dupwait') return discordFollowup(appId, token, `⏳ 이미 대기 중입니다!\n🎫 대기번호: **${_addResD.waitNum}번**`, env);
  if (_addResD.status === 'waitlist') {
    return discordFollowup(appId, token,
      `🎫 **${name}#${tag}**\n\n` +
      `> ⚠️ 현재 내전 인원이 **${maxMembers}명**으로 가득 찼습니다.\n\n` +
      `> 🎟️ **대기 번호: ${_addResD.waitNum}번**\n` +
      `📋 내전: **${matchData.name || matchId}**\n` +
      `자리가 나면 룽봇이 디스코드 DM으로 알려드려요 🔔`, env);
  }
  const updatedMembers = _addResD.members;

  const TIER_EMOJI = {CHALLENGER:'🏆',GRANDMASTER:'💎',MASTER:'💜',DIAMOND:'💠',EMERALD:'💚',PLATINUM:'🩵',GOLD:'🥇',SILVER:'⚪',BRONZE:'🟤',IRON:'⬛',UNRANKED:'❓'};
  const LANE_EMOJI = {top:'🛡️',jg:'🌲',mid:'⚡',bot:'🏹',sup:'🌟'};
  const subText = subLanesMapped.length
    ? `\n${subLanesMapped.map(l=>({top:'🛡️',jg:'🌲',mid:'⚡',bot:'🏹',sup:'🌟'}[l]||'🎮')).join('')} 보조: **${subLanesMapped.join(', ')}**`
    : '';

  // 포럼 포스트 멤버 목록 업데이트 (비동기, 실패해도 무시)
  await updateForumPostMembers(cid, matchId, env);

  // 완료 메시지
  const origSoloTier = `${soloTier}${soloDivision&&!isManual?' '+soloDivision:''} ${soloLP&&!isManual?soloLP+'LP':''}`.trim();
  const leaveBtnDirect = [{ type: 1, components: [{ type: 2, style: 4, label: '❌ 참가 취소', custom_id: `leave_match__${cid}__${matchId}` }] }];

  return discordFollowup(appId, token,
    `✅ **${name}#${tag}** 참가 완료!\n` +
    `${TIER_EMOJI[tierStr]||'❓'} 설정 티어: **${tierFull}**\n` +
    `${manualHighTier ? `🏅 최고/임시 티어 (수동): **${manualHighFull}**\n` : `📊 현재 솔랭: **${origSoloTier||'언랭크'}**\n`}` +
    `${{top:'🛡️',jg:'🌲',mid:'⚡',bot:'🏹',sup:'🌟'}[mainLane]||'🎮'} 주 포지션: **${mainLane}**${subText}\n` +
    `📋 내전: **${matchData.name || matchId}**\n` +
    `👥 현재 대기 멤버: ${updatedMembers.length}명`, env, leaveBtnDirect);
}


// ── 내전 나가기 ──
async function handleLeaveMatch(cid, matchId, discordUserId, appId, token, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  const matchRes = await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}.json${authQ}`);
  const matchData = await matchRes.json();
  if (!matchData) return discordFollowup(appId, token, '❌ 내전 정보를 불러올 수 없습니다.', env);

  // 빼기 불가 체크
  if (matchData.discordLeaveDisabled) {
    return discordFollowup(appId, token, '❌ 현재 이 내전은 빼기가 불가능합니다. 관리자에게 문의해주세요.', env);
  }

  const existingMembers = Array.isArray(matchData._members)
    ? matchData._members
    : Object.values(matchData._members || {});

  const memberToLeave = existingMembers.find(m => m.discordId && m.discordId === discordUserId);
  if (!memberToLeave) {
    return discordFollowup(appId, token, '❌ 참가 중인 내전이 아닙니다.', env);
  }

  // 최신 값 기준으로 안전하게 제거 (동시 요청 대비)
  const _base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  let updatedMembers;
  try {
    const ltx = await _fbTx(`${_base}/_members.json${authQ}`, cur => {
      const list = _toList(cur);
      if (!list.some(m => m.discordId === discordUserId)) return { abort: 'none' };
      const next = list.filter(m => m.discordId !== discordUserId);
      return { value: next.length ? next : null, result: next };
    });
    if (ltx.aborted) return discordFollowup(appId, token, '❌ 참가 중인 내전이 아닙니다.', env);
    updatedMembers = ltx.result;
  } catch (eTx) {
    return discordFollowup(appId, token, '❌ 처리 중 오류가 발생했습니다. ' + eTx.message, env);
  }

  // 빈 자리만큼 대기자 자동 참가 (한 명씩 안전하게) + DM
  const maxMembers = matchData.maxMembers ? parseInt(matchData.maxMembers) : null;
  try {
    const promoted = await _txPromoteWaitlist(_base, authQ, maxMembers, undefined, !!matchData.laneFixedRecruit);
    if (promoted.length) {
      updatedMembers = updatedMembers.concat(promoted.map(p => p.member));
      await _dmPromoted(env, promoted, matchData, maxMembers);
    }
  } catch (eP) { console.error('[waitlist auto-join error]', eP.message); }

  // 포럼 포스트 멤버 목록 업데이트 (비동기, 실패해도 무시)
  await updateForumPostMembers(cid, matchId, env);

  return discordFollowup(appId, token,
    `✅ **${memberToLeave.name}#${memberToLeave.tag}** 내전 참가가 취소되었습니다.\n` +
    `📋 내전: **${matchData.name || matchId}**\n` +
    `👥 남은 멤버: ${updatedMembers.length}명`, env);
}

// ── 라이엇 프로필 아이콘 ID 조회 (index.html 멤버 검색과 같은 값: summoner-v4 profileIconId) ──
async function _riotProfileIconId(env, puuid) {
  if (!puuid || !env.RIOT_API_KEY) return null;
  try {
    const r = await fetch(`https://kr.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(puuid)}`,
      { headers: { 'X-Riot-Token': env.RIOT_API_KEY } });
    if (!r.ok) return null;
    const d = await r.json();
    return (d && d.profileIconId != null) ? String(d.profileIconId) : null;
  } catch (e) { return null; }
}
// 딥롤 profile_icon_url 등 URL 형태면 아이콘 번호만 추출
function _iconIdOnly(v) {
  if (v == null || v === '') return '';
  const str = String(v);
  if (/^\d+$/.test(str)) return str;
  const m = str.match(/(\d+)\.(?:png|jpg|jpeg|webp)/i);
  return m ? m[1] : '';
}

// ── 내전에 연결된 포럼 포스트 찾기 (discordForumThread 정보가 없을 때) ──
// 포럼 채널의 활성/보관 스레드 중 원문 버튼 custom_id에 matchId가 들어 있는 스레드를 찾음
async function _findForumThreadForMatch(env, cid, matchId) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const H = { headers: { 'Authorization': 'Bot ' + env.DISCORD_BOT_TOKEN } };
  const fcRes = await fetch(`${dbUrl}/communities_info/${cid}/discordForumChannelId.json${authQ}`);
  const forumChannelId = fcRes.ok ? await fcRes.json() : null;
  if (!forumChannelId) return null;
  const chRes = await fetch(`https://discord.com/api/v10/channels/${forumChannelId}`, H);
  const ch = chRes.ok ? await chRes.json() : null;
  let threads = [];
  if (ch && ch.guild_id) {
    const aRes = await fetch(`https://discord.com/api/v10/guilds/${ch.guild_id}/threads/active`, H);
    const a = aRes.ok ? await aRes.json() : null;
    threads = threads.concat(((a && a.threads) || []).filter(t => String(t.parent_id) === String(forumChannelId)));
  }
  const arRes = await fetch(`https://discord.com/api/v10/channels/${forumChannelId}/threads/archived/public?limit=50`, H);
  const ar = arRes.ok ? await arRes.json() : null;
  threads = threads.concat((ar && ar.threads) || []);
  threads.sort((x, y) => (y.id.length - x.id.length) || (y.id > x.id ? 1 : -1)); // 최신 먼저
  const needle = `__${matchId}`;
  // 포스트마다 원문 1회 조회 → 호출 한도(50회) 안에서 최신 34개까지만
  for (const t of threads.slice(0, 34)) {
    try {
      const mRes = await fetch(`https://discord.com/api/v10/channels/${t.id}/messages/${t.id}`, H);
      if (!mRes.ok) { console.log('[matchDelete] 포스트 원문 조회 실패', t.id, mRes.status, mRes.status === 403 ? '(메시지 기록 보기 권한 필요)' : ''); continue; }
      const m = await mRes.json();
      const ids = JSON.stringify(m.components || []);
      if (ids.includes(needle + '"') || ids.includes(needle + '__')) return String(t.id);
    } catch (e) {}
  }
  return null;
}

// ── 동시 요청 안전 쓰기 (Firebase ETag 트랜잭션) ──
// 읽은 뒤 다른 요청이 먼저 값을 바꿨으면(412) 최신 값을 다시 읽어 재시도 → 동시 참가/라인 변경/취소가 서로 덮어쓰지 않음
// mutate(current) → { value, result } (저장) | { abort: result } (저장 안 함)
function _toList(v) { return (Array.isArray(v) ? v : Object.values(v || {})).filter(Boolean); }
async function _fbTx(url, mutate, maxTry = 8) {
  for (let i = 0; i < maxTry; i++) {
    const r = await fetch(url, { headers: { 'X-Firebase-ETag': 'true' } });
    if (!r.ok) throw new Error('DB 읽기 실패 ' + r.status);
    const etag = r.headers.get('ETag');
    const cur = await r.json();
    const out = await mutate(cur);
    if (out && 'abort' in out) return { aborted: true, result: out.abort };
    const w = await fetch(url, {
      method: 'PUT',
      headers: Object.assign({ 'Content-Type': 'application/json' }, etag ? { 'if-match': etag } : {}),
      body: JSON.stringify(out.value === undefined ? null : out.value),
    });
    if (w.ok) return { ok: true, result: out.result, value: out.value };
    if (w.status !== 412) throw new Error('DB 쓰기 실패 ' + w.status);
    console.log('[fbTx] 충돌 → 재시도', i + 1, url.split('?')[0].slice(-60));
    await new Promise(res => setTimeout(res, 40 + Math.floor(Math.random() * 120) * (i + 1)));
  }
  throw new Error('동시 요청이 많아 처리하지 못했습니다. 잠시 후 다시 시도해주세요.');
}
// 멤버 추가 (정원 차면 대기열로) — 중복·정원 확인을 저장 직전 최신 값으로 다시 함
// 반환: { status:'joined', members } | { status:'waitlist', waitNum } | { status:'dup' } | { status:'dupwait', waitNum }
// 정원 확인: 라인고정이면 라인 정원(인원 ÷ 5)을 따로 봐요
//   그 라인 인원이 라인 정원보다 적으면 전체 인원이 차 있어도 들어갈 수 있어요
//   라인 정원이 찬 라인은 지금처럼 전체 정원 안이면 '예비'로 들어가고, 전체도 차 있으면 대기자로 가요
function _isFullFor(list, maxMembers, laneFixed, lane) {
  if (!maxMembers) return false;
  if (laneFixed && lane) {
    const cap = Math.floor(maxMembers / 5);
    if (cap > 0 && list.filter(m => m && m.mainLane === lane).length < cap) return false;
  }
  return list.length >= maxMembers;
}
async function _txAddMember(base, authQ, newMember, maxMembers, waitExtra, laneFixed) {
  const isDup = (m) => (newMember.discordId && m.discordId === newMember.discordId) || (m.name === newMember.name && m.tag === newMember.tag);
  const mtx = await _fbTx(`${base}/_members.json${authQ}`, cur => {
    const list = _toList(cur);
    if (list.some(isDup)) return { abort: 'dup' };
    if (_isFullFor(list, maxMembers, laneFixed, newMember.mainLane)) return { abort: 'full' };
    const next = list.concat([newMember]);
    return { value: next, result: next };
  });
  if (!mtx.aborted) return { status: 'joined', members: mtx.result };
  if (mtx.result === 'dup') return { status: 'dup' };
  const wtx = await _fbTx(`${base}/_waitlist.json${authQ}`, cur => {
    const wl = _toList(cur);
    const mineW = wl.find(w => newMember.discordId && w.discordId === newMember.discordId);
    if (mineW) return { abort: { dupwait: mineW.waitNum } };
    const num = wl.reduce((mx, w) => Math.max(mx, parseInt(w.waitNum) || 0), 0) + 1;
    const next = wl.concat([Object.assign({}, newMember, waitExtra || {}, { waitNum: num, registeredAt: Date.now() })]);
    return { value: next, result: num };
  });
  if (wtx.aborted) return { status: 'dupwait', waitNum: wtx.result.dupwait };
  return { status: 'waitlist', waitNum: wtx.result };
}
// 대기자 → 멤버 승격 (빈 자리만큼, 한 명씩 안전하게). 승격된 [{ waiter, member, count }] 반환
async function _txPromoteWaitlist(base, authQ, maxMembers, limit, laneFixed) {
  const promoted = [];
  for (let n = 0; n < (limit || 50); n++) {
    // 1) 자리가 있는지 먼저 확인
    const cntRes = await fetch(`${base}/_members.json${authQ}`);
    const curMembers = _toList(cntRes.ok ? await cntRes.json() : null);
    if (!laneFixed && maxMembers && curMembers.length >= maxMembers) break;
    // 2) 대기열 앞에서부터 들어갈 수 있는 1명 꺼내기 (라인고정이면 자리가 남은 라인의 대기자)
    let _wi = -1;
    const wtx = await _fbTx(`${base}/_waitlist.json${authQ}`, cur => {
      const wl = _toList(cur);
      if (!wl.length) return { abort: null };
      const k = wl.findIndex(w => !_isFullFor(curMembers, maxMembers, laneFixed, w && w.mainLane));
      if (k < 0) return { abort: null };
      _wi = k;
      const rest = wl.slice(0, k).concat(wl.slice(k + 1));
      return { value: rest.length ? rest : null, result: wl[k] };
    });
    if (wtx.aborted || !wtx.result) break;
    const waiter = wtx.result;
    const member = Object.assign({}, waiter, {
      id: waiter.id || (Date.now() + Math.floor(Math.random() * 9999)),
      name: waiter.name || waiter.riotName,
      tag: waiter.tag || waiter.riotTag,
      icon: waiter.icon || '0',
      tier: waiter.tier || 'UNRANKED',
      tierFull: waiter.tierFull || waiter.tier || 'UNRANKED',
      mainLane: waiter.mainLane || null,
      subLane: waiter.subLane || [],
      present: true,
      joinedAt: Date.now(),
    });
    delete member.waitNum; delete member.registeredAt; delete member.riotName; delete member.riotTag;
    // 3) 멤버로 추가 (그 사이 자리가 찼으면 대기열 맨 앞으로 되돌림)
    const mtx = await _fbTx(`${base}/_members.json${authQ}`, cur => {
      const list = _toList(cur);
      if (list.some(m => (member.discordId && m.discordId === member.discordId))) return { abort: 'dup' };
      if (_isFullFor(list, maxMembers, laneFixed, member.mainLane)) return { abort: 'full' };
      const next = list.concat([member]);
      return { value: next, result: next.length };
    });
    if (mtx.aborted && mtx.result === 'full') {
      await _fbTx(`${base}/_waitlist.json${authQ}`, cur => { const wl = _toList(cur); wl.splice(Math.max(0, Math.min(_wi, wl.length)), 0, waiter); return { value: wl, result: true }; });
      break;
    }
    if (mtx.aborted) continue; // 이미 멤버 → 대기열에서만 빠짐
    promoted.push({ waiter, member, count: mtx.result });
  }
  return promoted;
}
async function _dmPromoted(env, promoted, matchData, maxMembers) {
  const BOT_TOKEN = env.DISCORD_BOT_TOKEN;
  if (!BOT_TOKEN) return;
  for (const p of promoted) {
    const w = p.waiter;
    if (!w.discordId) continue;
    try {
      const dmChRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
        method: 'POST', headers: { 'Authorization': `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient_id: w.discordId })
      });
      if (!dmChRes.ok) continue;
      const dmCh = await dmChRes.json();
      await fetch(`https://discord.com/api/v10/channels/${dmCh.id}/messages`, {
        method: 'POST', headers: { 'Authorization': `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content:
          `🎉 **${w.riotName || w.name}#${w.riotTag || w.tag}** 님!\n\n` +
          `자리가 나서 자동으로 내전에 참가 처리되었어요!\n\n` +
          `📋 내전: **${(matchData && matchData.name) || '내전'}**\n` +
          `👤 진행자: **${(matchData && matchData.admin) || '—'}**\n` +
          `👥 현재 인원: ${p.count}${maxMembers ? '/' + maxMembers : ''}명`
        })
      });
    } catch (e) { console.error('[waitlist DM error]', e.message); }
  }
}

// ── 참가 순서(우선순위) 안내 문구 ──
// 전체 몇 번째 + (라인고정이면) 그 라인에서 몇 번째, 정원이 있으면 라인 정원 밖이면 '예비'
function _orderInfoText(list, member, laneFixed, maxMembers) {
  const idx = list.findIndex(m => String(m.id) === String(member.id));
  if (idx < 0) return '';
  let t = `📍 참가 순서: 전체 **${idx + 1}번째**`;
  if (laneFixed && member.mainLane) {
    const ko = { top:'탑', jg:'정글', mid:'미드', bot:'원딜', sup:'서폿' }[member.mainLane] || member.mainLane;
    const laneRank = list.slice(0, idx + 1).filter(m => m.mainLane === member.mainLane).length;
    t += ` · ${ko} **${laneRank}번째**`;
    const cap = maxMembers ? Math.floor(maxMembers / 5) : 0;
    if (cap && laneRank > cap) t += ` (라인 정원 ${cap}명 → **예비**)`;
  }
  return t;
}

// ── 내전이 1단계(멤버 모집)인지 ──
// 1단계: '내전 모집'(생성 직후), '내전 대기'(1단계로 되돌아옴). 2단계 이후: 종류 선택 / 팀 짜기 / 내전 진행 / 내전 종료
// 내전 쫑: 모집 중단된 내전 (참여 불가)
function _isJjong(matchData) {
  return !!(matchData && (matchData.jjong || matchData.status === '내전 쫑'));
}
function _isMatchStage1(matchData) {
  const st = matchData && matchData.status;
  return !st || st === '내전 모집' || st === '내전 대기';
}
const _NOT_STAGE1_MSG = '❌ 이미 멤버 모집(1단계)이 끝난 내전이라 참여할 수 없습니다.';

// ── 포럼 포스트 원문 버튼 ──
const _FIXED_LANES = [['top','탑'],['jg','정글'],['mid','미드'],['bot','원딜'],['sup','서폿']];
function _forumPostComponents(cid, matchId, laneFixed, auto) {
  // 자율 내전: 만든 사람만 쓸 수 있는 진행 링크 (DM 을 막아 둔 사람도 여기서 받을 수 있게)
  const hostBtn = auto ? [{ type: 2, style: 3, label: '🎙️ 생성자 전용 진행 링크', custom_id: `am_host__${cid}__${matchId}` }] : [];
  const registerBtn = { type: 2, style: 2, label: '🎮 소환사 계정 등록', custom_id: `register_account__${cid}` };
  const leaveBtn = { type: 2, style: 4, label: '❌ 참가 취소', custom_id: `leave_match__${cid}__${matchId}` };
  // 관리 메뉴: 누구에게나 보이지만, 커뮤니티 설정의 '관리 메뉴 역할'이 있는 사람만 본인 화면에 실제 버튼이 열림
  const adminBtn = { type: 2, style: 2, label: '🔧 관리 메뉴', custom_id: `admin_menu__${cid}__${matchId}` };
  if (laneFixed) {
    return [
      { type: 1, components: _FIXED_LANES.map(([code, ko]) => ({ type: 2, style: 1, label: `${ko} 참여`, custom_id: `join_lane__${cid}__${matchId}__${code}` })) },
      { type: 1, components: [registerBtn, leaveBtn, adminBtn].concat(hostBtn) },
    ];
  }
  return [{ type: 1, components: [
    { type: 2, style: 1, label: '⚔️ 참가 신청', custom_id: `join_match__${cid}__${matchId}` },
    registerBtn,
    leaveBtn,
    adminBtn,
  ].concat(hostBtn) }];
}

// 소환사 계정 등록의 최고/임시 티어 형식 확인
//   i b s g p e d + 1~4 (예: e1, d3)  /  m gm c + LP 숫자(선택) (예: m300, gm500, c)
function _isValidTierInput(v) {
  const t = String(v || '').toLowerCase().replace(/\s+/g, '').replace(/\(임시\)/g, '');
  return /^[ibsgped][1-4]$/.test(t) || /^(m|gm|c|chall)\d{0,4}$/.test(t);
}

// ── 포스트 관리 메뉴 (역할 제한) ──
function _splitCidMatch(customId, prefix) {
  const inner = customId.slice(prefix.length);
  const i = inner.indexOf('__');
  return { cid: inner.slice(0, i), matchId: inner.slice(i + 2) };
}
async function _adminRoleCheck(interaction, cid, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const r = await fetch(`${dbUrl}/communities_info/${cid}/discordAdminRoleIds.json${authQ}`);
  let ids = r.ok ? await r.json() : null;
  ids = Array.isArray(ids) ? ids : (ids && typeof ids === 'object' ? Object.values(ids) : []);
  ids = ids.map(x => String(x || '').trim()).filter(Boolean);
  if (!ids.length) return { ok:false, msg:'❌ 커뮤니티 설정에 "관리 메뉴 역할 ID"가 없습니다. 룽잉닷컴 커뮤니티 설정에서 먼저 입력해주세요.' };
  const mine = (interaction.member && Array.isArray(interaction.member.roles)) ? interaction.member.roles.map(String) : [];
  if (!mine.some(x => ids.includes(x))) return { ok:false, msg:'❌ 관리 메뉴는 지정된 역할을 가진 사람만 사용할 수 있습니다.' };
  return { ok:true };
}
function _ephemeralComponents(content, components) {
  return new Response(JSON.stringify({ type: 4, data: { content, flags: 64, components: components || [] } }),
    { headers: { 'Content-Type': 'application/json' } });
}
function _updateComponentMsg(content, components) {
  return new Response(JSON.stringify({ type: 7, data: { content, components: components || [] } }),
    { headers: { 'Content-Type': 'application/json' } });
}
async function _jjongMentionText(matchData, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const members = (Array.isArray(matchData._members) ? matchData._members : Object.values(matchData._members || {})).filter(Boolean);
  // 소환사 계정 등록(라이엇 닉네임#태그 → 디스코드 ID)
  let link = {};
  try {
    const cid = matchData.communityId;
    const lr = await fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`);
    const all = lr.ok ? await lr.json() : null;
    for (const [did, it] of Object.entries(all || {})) {
      if (it && it.riotName && it.riotTag) link[(it.riotName + '#' + it.riotTag).toLowerCase()] = it.discordId || did;
    }
  } catch (e) {}
  const seen = {}, out = [];
  members.forEach(m => {
    const key = ((m.name || '') + '#' + (m.tag || '')).toLowerCase();
    if (seen[key]) return; seen[key] = 1;
    const did = m.discordId || link[key];
    out.push(did ? `<@${did}>` : `@${m.name || '?'}`);
  });
  let text = (out.length ? out.join(' ') + '\n' : '') + '해당 내전은 쫑입니다.';
  if (text.length > 2000) text = text.slice(0, 1990) + '\n…';
  return text;
}
// 내전 삭제 (웹의 내전 삭제와 같은 동작): 내전 데이터 + 디스코드 포스트 + 시작 알림 + 목록 색인
async function _doMatchDelete(cid, matchId, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const tids = new Set();
  try {
    const [ftRes, idxRes] = await Promise.all([
      fetch(`${base}/discordForumThread.json${authQ}`),
      fetch(`${dbUrl}/communities/${cid}/forum_threads/${matchId}.json${authQ}`),
    ]);
    const ft = ftRes.ok ? await ftRes.json() : null;
    if (ft && ft.threadId) tids.add(String(ft.threadId));
    const idx = idxRes.ok ? await idxRes.json() : null;
    if (idx && typeof idx === 'object') Object.keys(idx).forEach(k => tids.add(String(k)));
  } catch (e) {}
  if (!tids.size && env.DISCORD_BOT_TOKEN) {
    const found = await _findForumThreadForMatch(env, cid, matchId).catch(() => null);
    if (found) tids.add(String(found));
  }
  const _rooms = await _mdJ(`${base}/discordRooms.json${authQ}`);
  const del = await fetch(`${base}.json${authQ}`, { method: 'DELETE' });
  if (!del.ok) return { ok:false, error:'DB 삭제 실패: ' + del.status };
  await mdClean(env, cid, matchId, 'delete', _rooms || {}).catch(() => {});   // 삭제 → 음성방 정리 · 코드 반납
  await Promise.all([
    fetch(`${dbUrl}/match_alarms/${matchId}.json${authQ}`, { method: 'DELETE' }).catch(() => {}),
    fetch(`${dbUrl}/match_index/${matchId}.json${authQ}`, { method: 'DELETE' }).catch(() => {}),
    fetch(`${dbUrl}/communities/${cid}/forum_threads/${matchId}.json${authQ}`, { method: 'DELETE' }).catch(() => {}),
  ]);
  for (const tid of tids) {
    await fetch(`https://discord.com/api/v10/channels/${tid}`, {
      method: 'DELETE', headers: { 'Authorization': 'Bot ' + env.DISCORD_BOT_TOKEN },
    }).catch(() => {});
  }
  return { ok:true };
}
// 내전 쫑 처리 (웹의 쫑 버튼과 같은 동작): 상태 저장 + 참여자 멘션 댓글
async function _doJjong(cid, matchId, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const mr = await fetch(`${base}.json${authQ}`);
  const m = mr.ok ? await mr.json() : null;
  if (!m) return { ok:false, msg:'❌ 내전 정보를 불러올 수 없습니다.' };
  if (_isJjong(m)) return { ok:false, msg:'이미 쫑 처리된 내전입니다.' };
  const now = Date.now();
  const pr = await fetch(`${base}.json${authQ}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    // _version 을 올려서 웹에서 열려 있는 화면도 바로 반영되게
    body: JSON.stringify({ jjong: true, jjongAt: now, status: '내전 쫑', _version: (m._version || 0) + 1, _updatedAt: now }),
  });
  if (!pr.ok) return { ok:false, msg:'❌ 저장 실패 (' + pr.status + ')' };
  await mdClean(env, cid, matchId, 'jjong').catch(() => {});   // 쫑 → 음성방 정리 · 코드 반납
  if (m.autoMatch) await fetch(`${dbUrl}/auto_match_active/${cid}/${matchId}.json${authQ}`, { method: 'DELETE' }).catch(() => {});   // 자율 내전 진행 목록에서 빼기
  if (!m.communityId) m.communityId = cid;
  const text = await _jjongMentionText(m, env);
  const r = await _mentionInForumPost(cid, matchId, text, env);
  return { ok:true, posted: r.ok, error: r.error };
}

// ══════════════════════════════════════════════════
// 자율 내전 (커뮤니티 관리자가 정한 시간대에만 · 일반 유저가 디스코드 봇 채널에서 직접 생성)
//   설정: communities_info/{cid}/autoMatch = {
//     enabled, channelId(봇 채널), windows:[{ days:[0~6(일~토)], start:'HH:MM', end:'HH:MM' }](end ≤ start 면 다음날까지),
//     maxActive(동시 진행 최대 · 기본 1), guides:{ normal, lane, wish, aram }(가이드/룰 ID), warnings:[경고 문구], panel:{ channelId, msgId } }
//   진행 중 목록: auto_match_active/{cid}/{matchId} = { by, exp }
//   내전: communities/{cid}/matches/{matchId}.autoMatch = { by, byName, mode, createdAt, expiresAt, warnings }
//   · 무조건 10명 · 생성 1시간 뒤 자동 쫑 (15분 Cron + 진행자/관전 페이지에서 확인) · 진행자는 언제든 쫑
//   · 진행자 = 만든 사람(디스코드) → /auto-match {op:'host'} 로 이 내전 전용 진행자 세션을 받아요 (기록 저장은 관리자만)
// ══════════════════════════════════════════════════
const _AM_MODES = {
  normal: { label: '일반 내전', emo: '⚔️', desc: '자유롭게 참가 신청' },
  lane: { label: '라인고정', emo: '🎯', desc: '주라인 · 부라인으로만 참여' },
  wish: { label: '희망라인고정', emo: '🙋', desc: '원하는 라인으로 참여 (주라인 · 부라인 상관없음)' },
  aram: { label: '칼바람 내전', emo: '❄️', desc: '칼바람 나락' },
};
const _AM_TTL = 60 * 60 * 1000;
const _AM_DOW = ['일', '월', '화', '수', '목', '금', '토'];
const _AM_SITE = 'https://roonging.com';
function _amP2(n) { return String(n).padStart(2, '0'); }
function _amKst(ms) { const d = new Date((ms || Date.now()) + 9 * 3600 * 1000); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
function _amHm(s) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); if (!m) return null; const v = +m[1] * 60 + +m[2]; return v >= 0 && v <= 1440 ? v : null; }
function _amList(v) { return Array.isArray(v) ? v.filter(x => x != null) : (v && typeof v === 'object' ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]).filter(x => x != null) : []); }
function _amOpenNow(cfg, ms) {
  const k = _amKst(ms), now = k.h * 60 + k.mi, today = k.dow, yday = (today + 6) % 7;
  return _amList(cfg && cfg.windows).some(w => {
    const s = _amHm(w && w.start), e = _amHm(w && w.end); if (s == null || e == null) return false;
    const days = _amList(w.days).map(Number);
    if (e === s) return days.includes(today);                       // 하루 종일
    if (e > s) return days.includes(today) && now >= s && now < e;
    return (days.includes(today) && now >= s) || (days.includes(yday) && now < e);   // 자정을 넘는 구간
  });
}
function _amWinText(cfg) {
  const ws = _amList(cfg && cfg.windows).filter(w => _amHm(w.start) != null && _amHm(w.end) != null && _amList(w.days).length);
  if (!ws.length) return '정해진 시간대가 없어요';
  return ws.map(w => {
    const days = _amList(w.days).map(Number).sort((a, b) => a - b).map(d => _AM_DOW[d]).join('·');
    const s = _amHm(w.start), e = _amHm(w.end);
    return e === s ? `${days} 하루 종일` : `${days} ${w.start} ~ ${(e < s ? '다음날 ' : '') + w.end}`;
  }).join('\n');
}
function _amBase(env) { const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET; return { dbUrl, authQ: secret ? '?auth=' + secret : '' }; }
async function _amRd(env, path) { const { dbUrl, authQ } = _amBase(env); try { const r = await fetch(`${dbUrl}/${path}.json${authQ}`); return r.ok ? await r.json() : null; } catch (e) { return null; } }
async function _amPut(env, path, v) { const { dbUrl, authQ } = _amBase(env); return fetch(`${dbUrl}/${path}.json${authQ}`, { method: v === null ? 'DELETE' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: v === null ? undefined : JSON.stringify(v) }); }
// 지금 진행 중인 자율 내전 (끝났거나 지워진 건 정리)
async function _amActive(env, cid) {
  const a = await _amRd(env, `auto_match_active/${cid}`) || {}, now = Date.now(), out = [];
  for (const [mid, v] of Object.entries(a)) {
    if (!v) continue;
    const m = (v.exp > now) ? await _amRd(env, `communities/${cid}/matches/${mid}`) : null;
    if (!m || _isJjong(m) || v.exp <= now) { if (v.exp <= now && m && !_isJjong(m)) await _doJjong(cid, mid, env).catch(() => {}); await _amPut(env, `auto_match_active/${cid}/${mid}`, null).catch(() => {}); continue; }
    out.push({ mid, by: v.by, exp: v.exp, name: m.name });
  }
  return out;
}
// 버튼을 누른 사람이 지금 만들 수 있는지
async function _amCheck(env, cid, did) {
  const ci = await _amRd(env, `communities_info/${cid}`) || {}, cfg = ci.autoMatch || {};
  if (!cfg.enabled) return { ok: false, msg: '❌ 지금은 자율 내전을 쓰지 않는 커뮤니티예요.' };
  if (!_amOpenNow(cfg)) return { ok: false, msg: '⏰ 지금은 자율 내전을 열 수 있는 시간이 아니에요.\n\n**자율 내전 가능 시간 (한국 시간)**\n' + _amWinText(cfg) };
  const act = await _amActive(env, cid), max = Math.max(1, Math.min(20, parseInt(cfg.maxActive) || 1));
  const mine = act.find(a => String(a.by) === String(did));
  if (mine) return { ok: false, msg: `❌ 이미 진행 중인 자율 내전이 있어요: **${mine.name}**\n진행자 페이지에서 쫑을 치거나 끝날 때까지 기다려 주세요.` };
  if (act.length >= max) return { ok: false, msg: `❌ 자율 내전은 동시에 ${max}개까지만 열 수 있어요. 지금 ${act.length}개가 진행 중이에요.` };
  return { ok: true, ci, cfg };
}
function _amLinks(cid, mid) { return { host: `${_AM_SITE}/?host=${cid}__${mid}`, watch: `${_AM_SITE}/?match=${cid}__${mid}` }; }
async function _amCreate(env, ctx, cid, mode, interaction) {
  const did = String(interaction.member?.user?.id || interaction.user?.id || '');
  if (!_AM_MODES[mode]) return { ok: false, msg: '❌ 내전 종류를 다시 골라 주세요.' };
  const chk = await _amCheck(env, cid, did); if (!chk.ok) return chk;
  const { ci, cfg } = chk;
  const prof = await _amRd(env, `communities/${cid}/discord_profiles/${did}`) || {};
  const u = interaction.member?.user || interaction.user || {};
  const byName = String(prof.riotName || interaction.member?.nick || u.global_name || u.username || '진행자').slice(0, 30);
  const now = Date.now(), k = _amKst(now), mid = 'match_' + now;
  const name = `${k.y}.${_amP2(k.mo)}.${_amP2(k.d)}(${_AM_DOW[k.dow]}) ${byName} 자율내전`;
  const guides = cfg.guides || {}, gid = guides[mode] ? String(guides[mode]) : '';
  const warnings = _amList(cfg.warnings).map(x => String(x || '').trim()).filter(Boolean).slice(0, 20);
  const m = {
    id: mid, name, time: `${k.y}-${_amP2(k.mo)}-${_amP2(k.d)}T${_amP2(k.h)}:${_amP2(k.mi)}`, admin: byName,
    status: '내전 대기', createdAt: now, communityId: cid, communityName: ci.name || '',
    isAram: mode === 'aram', maxMembers: 10, matchType: null, discordJoinable: true,
    laneFixedRecruit: mode === 'lane' || mode === 'wish', laneRestrictOff: mode === 'wish',
    _appliedGuides: gid ? [gid] : [], _members: [],
    autoMatch: { by: did, byName, mode, createdAt: now, expiresAt: now + _AM_TTL, warnings },
  };
  const w = await _amPut(env, `communities/${cid}/matches/${mid}`, m);
  if (!w.ok) return { ok: false, msg: '❌ 내전을 만들지 못했어요 (' + w.status + ')' };
  await _amPut(env, `auto_match_active/${cid}/${mid}`, { by: did, exp: now + _AM_TTL });
  // 디스코드 포럼 포스트 (관리자가 만든 내전과 같은 내용 · 버튼) + 대기실 음성방
  const fch = (m.isAram && ci.discordAramForumChannelId) ? ci.discordAramForumChannelId : ci.discordForumChannelId;
  let post = null;
  if (fch) { try { post = await _createForumPost(cid, mid, fch, name, m.time, byName, m.laneFixedRecruit, env, ctx); } catch (e) { post = { ok: false, error: e.message }; } }
  try { await mdLobby(env, cid, mid); } catch (e) {}
  return { ok: true, mid, name, mode, post, links: _amLinks(cid, mid), guild: interaction.guild_id || '' };
}
function _amModeButtons(cid) {
  return [{ type: 1, components: Object.keys(_AM_MODES).map(k => ({ type: 2, style: k === 'aram' ? 2 : 1, label: `${_AM_MODES[k].emo} ${_AM_MODES[k].label}`, custom_id: `am_mode__${cid}__${k}` })) }];
}
// 봇 채널에 상주하는 "내전 생성하기" 메시지
function _amPanelMsg(cid, cfg) {
  const max = Math.max(1, Math.min(20, parseInt(cfg.maxActive) || 1));
  return {
    embeds: [{
      title: '🎮 자율 내전',
      description: '관리자 없이 직접 내전을 열 수 있어요.\n아래 **내전 생성하기**를 누르고 내전 종류를 고르면 내전 포스트가 만들어지고, 만든 사람이 진행자가 돼요.',
      color: 0xC8AA6E,
      fields: [
        { name: '⏰ 열 수 있는 시간 (한국 시간)', value: _amWinText(cfg).slice(0, 1000) },
        { name: '📋 규칙', value: `• 무조건 **10명** 내전\n• 만든 뒤 **1시간**이 지나면 자동으로 쫑 처리돼요\n• 동시에 **${max}개**까지 · 한 사람은 한 번에 1개만` },
        { name: '🎯 내전 종류', value: Object.keys(_AM_MODES).map(k => `${_AM_MODES[k].emo} **${_AM_MODES[k].label}** — ${_AM_MODES[k].desc}`).join('\n') },
      ],
    }],
    components: [{ type: 1, components: [{ type: 2, style: 3, label: '➕ 내전 생성하기', custom_id: `am_create__${cid}` }] }],
    allowed_mentions: { parse: [] },
  };
}
async function _amIsHost(env, cid, mid, did) {
  if (!did) return false;
  const by = await _amRd(env, `communities/${cid}/matches/${mid}/autoMatch/by`);
  return !!by && String(by) === String(did);
}
// 1시간 지난 자율 내전 쫑 (15분 Cron)
async function runAutoMatchExpire(env) {
  const all = await _amRd(env, 'auto_match_active') || {}, now = Date.now();
  for (const [cid, ms] of Object.entries(all)) {
    for (const [mid, v] of Object.entries(ms || {})) {
      if (!v || v.exp > now) continue;
      try { await _doJjong(cid, mid, env); } catch (e) {}
      await _amPut(env, `auto_match_active/${cid}/${mid}`, null).catch(() => {});
    }
  }
}
function _amAdminSession(request, body, cid) {
  const s = getSession(request.headers.get('X-Session-Token') || body.token || '');
  return !!s && (s.role === 'master' || (s.role === 'admin' && (!s.communityId || String(s.communityId) === String(cid))));
}
// POST /auto-match { op, cid, ... }
//   panel(관리자): 봇 채널에 "내전 생성하기" 메시지 올리기/고치기
//   host(누구나 · dtoken 있으면 진행자 확인): 가이드 · 경고 · 남은 시간 + 진행자면 이 내전 전용 진행자 세션
//   end(진행자 · 관리자): 쫑 · tick: 1시간 지났으면 쫑
async function handleAutoMatch(request, env, ctx) {
  let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(b.cid || ''), mid = String(b.matchId || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: '커뮤니티 정보가 없어요' }, 400);
  if (b.op === 'panel') {
    if (!_amAdminSession(request, b, cid)) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
    const BOT = env.DISCORD_BOT_TOKEN; if (!BOT) return json({ ok: false, error: '봇 토큰이 없어요' }, 500);
    const cfg = await _amRd(env, `communities_info/${cid}/autoMatch`) || {};
    const ch = String(cfg.channelId || '').trim();
    if (!/^\d{5,25}$/.test(ch)) return json({ ok: false, error: '봇 채널 ID를 먼저 저장해 주세요' }, 400);
    const H = { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' }, msg = _amPanelMsg(cid, cfg), pn = cfg.panel || {};
    if (pn.msgId && String(pn.channelId) === ch) {
      const r = await fetch(`https://discord.com/api/v10/channels/${ch}/messages/${pn.msgId}`, { method: 'PATCH', headers: H, body: JSON.stringify(msg) });
      if (r.ok) return json({ ok: true, updated: true });
    }
    const r = await fetch(`https://discord.com/api/v10/channels/${ch}/messages`, { method: 'POST', headers: H, body: JSON.stringify(msg) });
    if (!r.ok) return json({ ok: false, error: '디스코드에 올리지 못했어요 (' + r.status + ') — 봇이 그 채널에 글을 쓸 수 있는지 확인해 주세요' }, 400);
    const j = await r.json();
    await _amPut(env, `communities_info/${cid}/autoMatch/panel`, { channelId: ch, msgId: j.id });
    return json({ ok: true, created: true });
  }
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(mid)) return json({ ok: false, error: '내전 정보가 없어요' }, 400);
  const m = await _amRd(env, `communities/${cid}/matches/${mid}`);
  if (!m || !m.autoMatch) return json({ ok: false, error: '자율 내전이 아니에요' }, 404);
  const am = m.autoMatch, now = Date.now();
  let ended = _isJjong(m);
  if (!ended && now >= (am.expiresAt || 0)) {   // 1시간 지남 → 쫑
    try { await _doJjong(cid, mid, env); } catch (e) {}
    await _amPut(env, `auto_match_active/${cid}/${mid}`, null).catch(() => {});
    ended = true;
  }
  const d = b.dtoken ? _dmVerifyDiscord(b.dtoken) : null;
  const isHost = !!(d && String(d.did) === String(am.by));
  if (b.op === 'end') {
    if (!isHost && !_amAdminSession(request, b, cid)) return json({ ok: false, error: '진행자만 쫑을 칠 수 있어요' }, 403);
    if (!ended) { const r = await _doJjong(cid, mid, env); if (!r.ok) return json({ ok: false, error: r.msg || '쫑 처리 실패' }, 400); }
    await _amPut(env, `auto_match_active/${cid}/${mid}`, null).catch(() => {});
    return json({ ok: true, ended: true });
  }
  // host / tick: 화면에 필요한 정보
  let guide = null;
  const gid = _amList(m._appliedGuides)[0];
  if (gid) { const g = await _amRd(env, `communities/${cid}/rules/${gid}`); if (g) guide = { title: g.title || '가이드', contentHtml: g.contentHtml || '' }; }
  const out = { ok: true, name: m.name, mode: am.mode, modeLabel: (_AM_MODES[am.mode] || {}).label || '', byName: am.byName, expiresAt: am.expiresAt, ended, isHost, guide, warnings: _amList(am.warnings), status: m.status };
  if (b.op === 'host' && isHost && !ended) {
    // 이 내전만 다룰 수 있는 진행자 세션 (관리자 권한 아님 · 기록 저장 불가)
    out.token = issueSession(`amhost:${d.did}:${mid}`, { role: 'host', communityId: cid, matchId: mid, did: String(d.did) }).token;
  }
  return json(out);
}
// ══════════════════════════════════════════════════
// 📋 템플릿 내전 생성 채널 (관리자 전용 디스코드 채널에 상주하는 룽봇 메시지)
//   설정: communities/{cid}/tpl_panel = { channelId, msgIds:[메시지 id…] }  ← 웹 '내전 템플릿 관리'에서 저장 · 올리기
//   템플릿(communities/{cid}/match_templates)이 저장 · 삭제될 때마다 버튼 목록 메시지를 고치거나 새로 올리거나 지워요 (25개마다 메시지 1개)
//   버튼 → (디스코드-진행자 연결이 없으면 연결 안 된 진행자 목록에서 고르기 → 연결) → 시작 시간 입력창 → 내전 생성 + 포럼 포스트
// ══════════════════════════════════════════════════
const _TP_SITE = 'https://roonging.com';
function _tpNorm(t) {
  t = t || {}; const s = t.s1 || {};
  let g = s.guides; g = Array.isArray(g) ? g : (g && typeof g === 'object' ? Object.values(g) : []);
  const tl = s.tierLimit && s.tierLimit.tier ? { tier: String(s.tierLimit.tier), div: parseInt(s.tierLimit.div, 10) || 0, dir: s.tierLimit.dir === 'lte' ? 'lte' : 'gte' } : null;
  return { id: t.id || '', label: String(t.label || ''), namePat: String(t.namePat || ''), timeFmt: String(t.timeFmt || 'M/D HH:mm'), matchType: t.matchType || '', cat: t.cat || '', at: t.at || 0,
    s1: { isAram: !!s.isAram, discordJoinable: !!s.discordJoinable, discordLeaveDisabled: !!s.discordLeaveDisabled, laneFixedRecruit: !!s.laneFixedRecruit, laneRestrictOff: !!s.laneRestrictOff, laneLock: !!s.laneLock, tierLimit: tl, maxMembers: parseInt(s.maxMembers, 10) || null, guides: g.filter(Boolean).map(String) } };
}
// 시작시간 포맷 (웹 템플릿과 같은 글자) — k = 한국 시간 { y, mo, d, dow, h, mi }
function _tpFmt(k, fmt) {
  const W = ['일', '월', '화', '수', '목', '금', '토'], p = n => String(n).padStart(2, '0'), h12 = k.h % 12 || 12;
  return String(fmt || 'M/D HH:mm').replace(/YYYY|YY|MM|M|DD|D|HH|H|hh|h|mm|ddd|A/g, t => ({
    YYYY: k.y, YY: String(k.y).slice(2), MM: p(k.mo), M: k.mo, DD: p(k.d), D: k.d, HH: p(k.h), H: k.h, hh: p(h12), h: h12, mm: p(k.mi), ddd: W[k.dow], A: k.h < 12 ? '오전' : '오후' }[t]));
}
function _tpName(t, c) {
  const s = t.namePat.replace(/\[(내전종류|시작시간|진행자|카테고리)\]/g, (_, k) => k === '내전종류' ? (c.type || '') : k === '진행자' ? (c.host || '') : k === '카테고리' ? (c.cat || '') : (c.mobasi ? '모바시' : (c.k ? _tpFmt(c.k, t.timeFmt) : '')));
  return s.replace(/\[\s*\]|\(\s*\)|\{\s*\}|<\s*>/g, '').replace(/\s{2,}/g, ' ').trim();
}
async function _tpList(env, cid) {
  const d = await _amRd(env, `communities/${cid}/match_templates`) || {};
  return Object.keys(d).map(k => _tpNorm(Object.assign({}, d[k], { id: k }))).sort((a, b) => (a.at || 0) - (b.at || 0));
}
function _tpSummary(t, typeName, catName) {
  const s = t.s1, a = [];
  if (typeName) a.push('종류 ' + typeName);
  if (catName) a.push('카테고리 ' + catName);
  if (s.isAram) a.push('❄️ 칼바람');
  a.push(s.discordJoinable ? '🎮 디스코드 참가' : '디스코드 참가 OFF');
  if (s.discordLeaveDisabled) a.push('🚫 빼기불가');
  if (s.laneFixedRecruit) a.push('🎯 라인고정' + (s.laneRestrictOff ? '(라인제한 OFF)' : '') + (s.laneLock ? ' · 라인변경금지' : ''));
  if (s.tierLimit) a.push('🏅 티어제한');
  a.push('👥 ' + (s.maxMembers ? s.maxMembers + '인' : '정원 제한없음'));
  return a.join(' · ');
}
// 패널 메시지들 (템플릿 25개마다 1개 · 첫 메시지에 안내 + 템플릿 설명)
function _tpPanelMsgs(cid, list, types, cats) {
  const nm = (o, id) => (id && o && o[id] && (o[id].name || o[id])) ? String(o[id].name || o[id]) : '';
  if (!list.length) return [{ embeds: [{ title: '📋 내전 생성', color: 0x0AC8B9, description: '아직 저장된 내전 템플릿이 없어요.\n룽잉닷컴 **내전 목록 → 📋 내전 템플릿 관리**에서 템플릿을 만들면 여기에 버튼이 생겨요.' }], components: [], allowed_mentions: { parse: [] } }];
  const out = [];
  for (let i = 0; i < list.length; i += 25) {
    const part = list.slice(i, i + 25), rows = [];
    for (let j = 0; j < part.length; j += 5) rows.push({ type: 1, components: part.slice(j, j + 5).map(t => ({ type: 2, style: t.s1.isAram ? 2 : 1, label: (t.label || '템플릿').slice(0, 80), custom_id: `tpm__${cid}__${t.id}`.slice(0, 100) })) });
    const embed = { color: 0x0AC8B9, fields: part.map(t => ({ name: ('📋 ' + (t.label || '템플릿')).slice(0, 250), value: ('`' + (t.namePat || '-').slice(0, 120) + '`\n' + _tpSummary(t, nm(types, t.matchType), nm(cats, t.cat))).slice(0, 1000) })) };
    if (!i) { embed.title = '📋 내전 생성'; embed.description = '템플릿 버튼을 누르고 **시작 시간**만 넣으면 그 템플릿 설정대로 내전이 바로 만들어져요.\n진행자는 **버튼을 누른 사람**(연결된 진행자)으로 들어가요 · 처음이면 내가 누구인지 진행자 목록에서 한 번만 골라 주세요.'; }
    else embed.title = `📋 내전 생성 (계속 ${Math.floor(i / 25) + 1})`;
    embed.footer = { text: '템플릿을 고치거나 만들거나 지우면 이 버튼 목록도 자동으로 바뀌어요' };
    out.push({ embeds: [embed], components: rows, allowed_mentions: { parse: [] } });
  }
  return out;
}
// 버튼 목록 맞추기 — 있던 메시지는 고치고 · 모자라면 새로 올리고 · 남으면 지워요
async function _tplPanelSync(env, cid) {
  const BOT = env.DISCORD_BOT_TOKEN; if (!BOT) return { ok: false, error: '봇 토큰이 없어요' };
  const cfg = await _amRd(env, `communities/${cid}/tpl_panel`) || {};
  const ch = String(cfg.channelId || ''); if (!/^\d{5,25}$/.test(ch)) return { ok: false, error: '채널이 설정돼 있지 않아요' };
  const [list, types, cats] = await Promise.all([_tpList(env, cid), _amRd(env, `communities/${cid}/match_types`), _amRd(env, `communities/${cid}/match_categories`)]);
  const msgs = _tpPanelMsgs(cid, list, types || {}, cats || {});
  const H = { Authorization: 'Bot ' + BOT, 'Content-Type': 'application/json' }, API = `https://discord.com/api/v10/channels/${ch}/messages`;
  const old = _amList(cfg.msgIds).map(String), ids = [];
  let err = '';
  for (let i = 0; i < msgs.length; i++) {
    let id = '';
    if (old[i]) { const r = await fetch(`${API}/${old[i]}`, { method: 'PATCH', headers: H, body: JSON.stringify(msgs[i]) }).catch(() => null); if (r && r.ok) id = old[i]; }
    if (!id) {
      const r = await fetch(API, { method: 'POST', headers: H, body: JSON.stringify(msgs[i]) }).catch(() => null);
      if (r && r.ok) id = (await r.json()).id; else { err = '디스코드에 올리지 못했어요 (' + (r ? r.status : '연결 실패') + ') — 봇이 그 채널을 보고 글을 쓸 수 있는지 확인해 주세요'; break; }
    }
    ids.push(String(id));
  }
  if (!err) for (const id of old.slice(msgs.length)) await fetch(`${API}/${id}`, { method: 'DELETE', headers: H }).catch(() => {});
  else for (const id of old.slice(ids.length)) ids.push(id);   // 실패하면 남은 옛 메시지 id 는 그대로 기억해 둬요
  await _amPut(env, `communities/${cid}/tpl_panel`, { channelId: ch, msgIds: ids, at: Date.now() });
  return err ? { ok: false, error: err } : { ok: true, count: ids.length, templates: list.length };
}
// POST /tpl-panel { op:'get'|'save'|'sync', cid, channelId } — 관리자(그 커뮤니티) · 마스터
async function handleTplPanel(request, env) {
  let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(b.cid || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: '커뮤니티 정보가 없어요' }, 400);
  if (!_amAdminSession(request, b, cid)) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
  const cfg = await _amRd(env, `communities/${cid}/tpl_panel`) || {};
  if (b.op === 'get') return json({ ok: true, channelId: cfg.channelId || '', count: _amList(cfg.msgIds).length, at: cfg.at || 0 });
  if (b.op === 'save') {
    const ch = String(b.channelId || '').trim();
    if (!/^\d{5,25}$/.test(ch)) return json({ ok: false, error: '디스코드 채널 ID(숫자)를 넣어 주세요' }, 400);
    if (cfg.channelId && String(cfg.channelId) !== ch && env.DISCORD_BOT_TOKEN) {   // 채널을 바꾸면 예전 채널 메시지는 지워요
      for (const id of _amList(cfg.msgIds)) await fetch(`https://discord.com/api/v10/channels/${cfg.channelId}/messages/${id}`, { method: 'DELETE', headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN } }).catch(() => {});
      await _amPut(env, `communities/${cid}/tpl_panel`, { channelId: ch, msgIds: [] });
    } else if (!cfg.channelId) await _amPut(env, `communities/${cid}/tpl_panel`, { channelId: ch, msgIds: [] });
    const r = await _tplPanelSync(env, cid);
    return json(Object.assign({ channelId: ch }, r), r.ok ? 200 : 400);
  }
  if (b.op === 'sync') { const r = await _tplPanelSync(env, cid); return json(r, r.ok ? 200 : 400); }
  if (b.op === 'off') {   // 채널 연결 끊기 (메시지도 지워요)
    if (env.DISCORD_BOT_TOKEN && cfg.channelId) for (const id of _amList(cfg.msgIds)) await fetch(`https://discord.com/api/v10/channels/${cfg.channelId}/messages/${id}`, { method: 'DELETE', headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN } }).catch(() => {});
    await _amPut(env, `communities/${cid}/tpl_panel`, null);
    return json({ ok: true });
  }
  return json({ ok: false, error: 'bad op' }, 400);
}
// 이 디스코드 계정과 연결된 진행자
async function _tpHostOf(env, cid, did) {
  const hs = await _amRd(env, `communities/${cid}/hosts`) || {};
  for (const [id, h] of Object.entries(hs)) if (h && h.discord && String(h.discord.id) === String(did)) return { id, name: String(h.name || h), all: hs };
  return { id: '', name: '', all: hs };
}
// 시작 시간 읽기 (한국 시간) — 모바시 · 21:00 · 9시 · 오후 9시 30분 · 9시 반 · 내일 21:00 · 12/20 21:00 · 12월 20일 9시 · 2026-12-20 21:00
function _tpWhen(raw) {
  let t = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!t) return { error: '시작 시간을 넣어 주세요' };
  if (/^(모바시|모두\s?모이면\s?바로\s?시작|ㅁㅂㅅ|바로)$/i.test(t)) return { mobasi: true };
  const now = Date.now(), K = _amKst(now);
  let y = null, mo = null, d = null, off = null, m;
  if ((m = /^(오늘|내일|모레)\s*/.exec(t))) { off = { 오늘: 0, 내일: 1, 모레: 2 }[m[1]]; t = t.slice(m[0].length); }
  else if ((m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})\.?\s*/.exec(t))) { y = +m[1]; mo = +m[2]; d = +m[3]; t = t.slice(m[0].length); }
  else if ((m = /^(\d{1,2})월\s*(\d{1,2})일\s*/.exec(t)) || (m = /^(\d{1,2})[/.\-](\d{1,2})\.?(?=\s|\(|$)\s*/.exec(t))) { mo = +m[1]; d = +m[2]; t = t.slice(m[0].length); }
  t = t.replace(/^\(?[월화수목금토일](요일)?\)?\s*/, '');
  m = /^(오전|오후|am|pm)?\s*(\d{1,2})(?::(\d{2})|\s*시(?:\s*(\d{1,2})\s*분|\s*(반))?)?\s*(오전|오후|am|pm)?$/i.exec(t);
  if (!m) return { error: '시간을 읽지 못했어요. 예) 모바시 · 21:00 · 오후 9시 · 내일 21:30 · 12/20 21:00' };
  let h = +m[2], mi = m[3] != null ? +m[3] : m[4] != null ? +m[4] : m[5] ? 30 : 0;
  const ap = String(m[1] || m[6] || '').toLowerCase();
  if ((ap === '오후' || ap === 'pm') && h < 12) h += 12;
  if ((ap === '오전' || ap === 'am') && h === 12) h = 0;
  if (h > 23 || mi > 59) return { error: '시간을 다시 확인해 주세요 (0~23시, 0~59분)' };
  const at = (yy, mm, dd) => Date.UTC(yy, mm - 1, dd, h, mi) - 9 * 3600e3;
  let ms, rolled = false;
  if (mo != null) {
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return { error: '날짜를 다시 확인해 주세요' };
    ms = at(y || K.y, mo, d);
    if (!y && ms <= now) { ms = at(K.y + 1, mo, d); rolled = true; }
  } else {
    ms = at(K.y, K.mo, K.d + (off || 0));
    // 오전/오후 없이 "9시"처럼 1~11시만 적었는데 이미 지났으면 → 오늘 오후(21시)가 남았으면 그걸로 (내전은 저녁이 대부분)
    if (off == null && !ap && h >= 1 && h < 12 && ms <= now) { const pm = Date.UTC(K.y, K.mo - 1, K.d, h + 12, mi) - 9 * 3600e3; if (pm > now) { ms = pm; h += 12; } }
    if (off == null && ms <= now) { ms = at(K.y, K.mo, K.d + 1); rolled = true; }
  }
  if (ms <= now) return { error: '시작 시간은 지금 이후여야 해요' };
  if (ms - now > 120 * 864e5) return { error: '120일 안의 시간만 넣을 수 있어요' };
  const k = _amKst(ms);
  return { ms, k, rolled, str: `${k.y}-${_amP2(k.mo)}-${_amP2(k.d)}T${_amP2(k.h)}:${_amP2(k.mi)}` };
}
function _tpTimeModal(cid, tid, label, hostName) {
  return new Response(JSON.stringify({ type: 9, data: {
    title: ('📋 ' + (label || '템플릿') + ' 내전 만들기').slice(0, 45),
    custom_id: `tpt__${cid}__${tid}`.slice(0, 100),
    components: [{ type: 1, components: [{ type: 4, custom_id: 'when', label: ('시작 시간' + (hostName ? ` · 진행자 ${hostName}` : '')).slice(0, 45), style: 1, required: true, min_length: 1, max_length: 30,
      placeholder: '모바시 · 21:00 · 오후 9시 · 내일 21:30 · 12/20 21:00' }] }],
  } }), { headers: { 'Content-Type': 'application/json' } });
}
// 템플릿대로 내전 만들기 (웹 '새 내전 생성' + 템플릿 적용과 같은 값)
async function _tpCreate(env, ctx, cid, tid, when, did, hostName) {
  const [raw, types, cats, ci, rules] = await Promise.all([
    _amRd(env, `communities/${cid}/match_templates/${tid}`), _amRd(env, `communities/${cid}/match_types`), _amRd(env, `communities/${cid}/match_categories`),
    _amRd(env, `communities_info/${cid}`), _amRd(env, `communities/${cid}/rules`),
  ]);
  if (!raw) return { ok: false, msg: '❌ 지워진 템플릿이에요. 버튼 목록을 새로 고칠게요.', stale: true };
  const t = _tpNorm(Object.assign({}, raw, { id: tid })), s = t.s1;
  const nm = (o, id) => (id && o && o[id]) ? String(o[id].name || o[id]) : '';
  const typeName = nm(types, t.matchType), catName = nm(cats, t.cat);
  const now = Date.now(), mid = 'match_' + now;
  const name = (_tpName(t, { type: typeName, cat: catName, host: hostName, mobasi: !!when.mobasi, k: when.k }) || t.label || '내전').slice(0, 80);
  const ruleIds = new Set(Object.values(rules || {}).map(r => r && r.id).filter(Boolean).map(String).concat(Object.keys(rules || {})));
  const laneFixed = !s.isAram && s.laneFixedRecruit;
  let mx = s.maxMembers || null; if (mx && laneFixed && mx % 5) mx = Math.ceil(mx / 5) * 5;
  const m = {
    id: mid, name, time: when.mobasi ? 'mobasi' : when.str, admin: hostName || '—', status: '내전 모집', createdAt: now,
    communityId: cid, communityName: (ci && ci.name) || '',
    isAram: s.isAram, maxMembers: mx, matchType: (t.matchType && typeName) ? t.matchType : null, categoryId: (t.cat && catName) ? t.cat : null,
    discordJoinable: s.discordJoinable, discordLeaveDisabled: s.discordLeaveDisabled || (laneFixed && s.laneLock),
    laneFixedRecruit: laneFixed, laneRestrictOff: laneFixed && s.laneRestrictOff, laneLock: laneFixed && s.laneLock,
    tierLimit: !s.isAram && s.tierLimit ? s.tierLimit : null,
    _appliedGuides: s.guides.filter(g => ruleIds.has(g)), _members: [],
    templateId: tid, createdVia: { by: 'discord', did, at: now },
  };
  const w = await _amPut(env, `communities/${cid}/matches/${mid}`, m);
  if (!w.ok) return { ok: false, msg: '❌ 내전을 만들지 못했어요 (' + w.status + ')' };
  if (!when.mobasi) {   // 시작 알람 (웹에서 만들 때와 같은 예약)
    await _amPut(env, `match_alarms/${mid}`, { matchId: mid, startTime: when.ms, notified: false }).catch(() => {});
    await _amPut(env, `match_index/${mid}`, cid).catch(() => {});
  }
  const fch = (m.isAram && ci && ci.discordAramForumChannelId) ? ci.discordAramForumChannelId : (ci && ci.discordForumChannelId);
  let post = null;
  if (fch) { try { post = await _createForumPost(cid, mid, fch, name, m.time, m.admin, m.laneFixedRecruit, env, ctx); } catch (e) { post = { ok: false, error: e.message }; } }
  try { await mdLobby(env, cid, mid); } catch (e) {}
  return { ok: true, mid, name, m, t, typeName, catName, post };
}
// ── 디스코드 버튼 · 선택 · 입력창 처리 (handleDiscordInteraction 에서 불러요) ──
async function _tpInteraction(interaction, env, ctx) {
  const customId = (interaction.data && interaction.data.custom_id) || '';
  const did = String(interaction.member?.user?.id || interaction.user?.id || '');
  const u = interaction.member?.user || interaction.user || {};
  const appId = env.DISCORD_APP_ID || '1500717088984010883', token = interaction.token;
  const parse = (pre) => { const r = customId.slice(pre.length); const i = r.lastIndexOf('__'); return { cid: r.slice(0, i), tid: r.slice(i + 2) }; };
  // 1) 템플릿 버튼
  if (interaction.type === 3 && customId.startsWith('tpm__')) {
    const { cid, tid } = parse('tpm__');
    const [tp, me] = await Promise.all([_amRd(env, `communities/${cid}/match_templates/${tid}`), _tpHostOf(env, cid, did)]);
    if (!tp) { ctx.waitUntil(_tplPanelSync(env, cid).catch(() => {})); return discordReply('❌ 지워진 템플릿이에요. 버튼 목록을 새로 고칠게요.', true); }
    if (me.id) return _tpTimeModal(cid, tid, tp.label, me.name);
    // 디스코드-진행자 연결이 없으면: 아직 연결 안 된 진행자 중에서 고르기
    const free = Object.entries(me.all || {}).filter(([, h]) => h && !(h.discord && h.discord.id)).map(([id, h]) => ({ id, name: String(h.name || h) })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (!free.length) return discordReply('🔗 이 디스코드 계정과 연결된 진행자가 없어요.\n연결할 수 있는 진행자도 없어요 — 룽잉닷컴 **내전 목록 → 진행자**에서 내 이름으로 진행자를 먼저 추가해 주세요.', true);
    return _ephemeralComponents('🔗 **내가 어떤 진행자인지 골라 주세요** (처음 한 번만)\n고르면 이 디스코드 계정과 그 진행자가 연결되고, 바로 시작 시간 입력창이 떠요.' + (free.length > 25 ? '\n-# 진행자가 많아 25명까지만 보여요' : ''),
      [{ type: 1, components: [{ type: 3, custom_id: `tph__${cid}__${tid}`.slice(0, 100), placeholder: '진행자 고르기', min_values: 1, max_values: 1,
        options: free.slice(0, 25).map(h => ({ label: h.name.slice(0, 100), value: h.id.slice(0, 100), emoji: { name: '🎙️' } })) }] }]);
  }
  // 2) 진행자 고르기 → 연결 → 시작 시간 입력창
  if (interaction.type === 3 && customId.startsWith('tph__')) {
    const { cid, tid } = parse('tph__');
    const hid = String((interaction.data.values || [])[0] || '');
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(hid)) return discordReply('❌ 진행자를 다시 골라 주세요.', true);
    const me = await _tpHostOf(env, cid, did);
    if (me.id && me.id !== hid) return _tpTimeModal(cid, tid, '', me.name);   // 그새 다른 진행자로 연결돼 있으면 그대로 써요
    const { dbUrl, authQ } = _amBase(env);
    let name = '';
    const tx = await _fbTx(`${dbUrl}/communities/${cid}/hosts/${hid}.json${authQ}`, cur => {
      if (!cur) return { abort: 'gone' };
      if (typeof cur === 'string') cur = { name: cur };   // 예전 형식 (이름만 저장된 진행자)
      if (cur.discord && cur.discord.id && String(cur.discord.id) !== did) return { abort: 'taken' };
      name = String(cur.name || '');
      return { value: Object.assign({}, cur, { discord: { id: did, username: u.username || '', displayName: interaction.member?.nick || u.global_name || u.username || '', avatar: u.avatar || null, linkedAt: Date.now(), via: 'discord' } }), result: true };
    }).catch(e => ({ aborted: true, result: e.message }));
    if (tx.aborted) return discordReply(tx.result === 'taken' ? '❌ 그 진행자는 방금 다른 디스코드 계정과 연결됐어요. 버튼을 다시 눌러 주세요.' : tx.result === 'gone' ? '❌ 지워진 진행자예요. 버튼을 다시 눌러 주세요.' : '❌ 연결하지 못했어요: ' + tx.result, true);
    const tp = await _amRd(env, `communities/${cid}/match_templates/${tid}/label`);
    return _tpTimeModal(cid, tid, tp || '', name);
  }
  // 3) 시작 시간 입력 → 내전 만들기
  if (interaction.type === 5 && customId.startsWith('tpt__')) {
    const { cid, tid } = parse('tpt__');
    const comps = interaction.data.components || [];
    const val = (comps.flatMap(r => r.components || []).find(c => c.custom_id === 'when') || {}).value || '';
    const when = _tpWhen(val);
    if (when.error) return discordReply('❌ ' + when.error + '\n버튼을 다시 눌러 주세요.', true);
    ctx.waitUntil((async () => {
      try {
        const me = await _tpHostOf(env, cid, did);
        const hostName = me.name || String(interaction.member?.nick || u.global_name || u.username || '진행자').slice(0, 30);
        const r = await _tpCreate(env, ctx, cid, tid, when, did, hostName);
        if (!r.ok) { if (r.stale) ctx.waitUntil(_tplPanelSync(env, cid).catch(() => {})); return discordFollowup(appId, token, r.msg, env); }
        const s = r.m, timeTxt = when.mobasi ? '모바시 (모두 모이면 바로 시작)' : `${when.k.mo}/${when.k.d}(${_AM_DOW[when.k.dow]}) ${_amP2(when.k.h)}:${_amP2(when.k.mi)}${when.rolled ? ' — 이미 지난 시간이라 다음 날로 잡았어요' : ''}`;
        const lines = [`✅ **${r.name}** 내전을 만들었어요!`, '', `📋 템플릿: **${r.t.label}**`, `⏰ 시작: **${timeTxt}**`, `🎙️ 진행자: **${hostName}**`];
        if (r.typeName) lines.push(`🏷️ 종류: ${r.typeName}`); if (r.catName) lines.push(`🗂️ 카테고리: ${r.catName}`);
        lines.push(`⚙️ ${_tpSummary(r.t, '', '')}`);
        if (!me.id) lines.push('-# 연결된 진행자가 없어 디스코드 이름을 진행자로 넣었어요');
        if (r.post && !r.post.ok) lines.push('⚠️ 포럼 포스트를 만들지 못했어요: ' + String(r.post.error || '').slice(0, 120));
        else if (!r.post) lines.push('-# 커뮤니티에 내전 포럼 채널이 설정돼 있지 않아 포스트는 만들지 않았어요');
        const btns = [{ type: 2, style: 5, label: '🌐 룽잉닷컴 열기', url: _TP_SITE }];
        if (r.post && r.post.threadId && interaction.guild_id) btns.unshift({ type: 2, style: 5, label: '📋 내전 포스트', url: `https://discord.com/channels/${interaction.guild_id}/${r.post.threadId}` });
        await discordFollowup(appId, token, lines.join('\n').slice(0, 1900), env, [{ type: 1, components: btns }]);
      } catch (e) { await discordFollowup(appId, token, '❌ 오류: ' + e.message, env); }
    })());
    return discordDefer(true);
  }
  return null;
}

// ══════════════════════════════════════════════════════════════
// ⚖️ 사법부 — 커뮤니티별 주의 · 경고 · 추방 관리
//   보기: 마스터 · 사법 관리자 · 커뮤니티 설정의 '사법부 조회 역할'(communities_info.justiceViewRoles)을 가진 디스코드 유저
//   관리: 마스터 · 사법 관리자 (justice/{cid}/mgr/{관리자 아이디} — 마스터가 줘요)
//   justice/{cid}/cfg   = { cToW(주의 몇 회 → 경고), wToB(경고 몇 회 → 추방 조건), gC(주의 1개 차감 판수 · 0=안 함), gW(경고), dC(주의 소멸 일수 · 0=안 함), dW }
//   justice/{cid}/users/{discordId} = { did, dn, riotName, riotTag, puuid, dlPuuid, anchor(판수 세기 시작 시각), spent(이미 차감에 쓴 판수), games(마지막으로 센 판수),
//                                      st: clean|active|ready|banned, ban:{t,by,m}, pens:{ id: 주의/경고 } }
//     pen = { k:'c'|'w', t, by, why(사유), inc(사건), refs:[{did,name}|{text}], noG(판수 차감 안 함), st:'on'|'off', offAt, offBy, offWhy:'games'|'expire'|'admin'|'convert'|'ban', from:[주의 id](전환), msg:{ch,id} }
//   justice/{cid}/hist/{discordId}/{id} = 범죄 이력 (주의 · 경고 · 차감 · 전환 · 추방 조건 · 추방 · 특사 · 연결)
//   justice/{cid}/log/{id}              = 관리 로그 (누가 · 무엇을 · 설정 변경 포함)
//   판수: 그 커뮤니티 내전(5단계에서 승자가 정해진 게임)에 나온 판 · 판수로 지울 주의/경고가 처음 생긴 시점부터 · 지울 게 없어지면 시점 초기화
//   업데이트는 요청할 때만 (사법부 페이지 전체 · 한 명 / 디스코드 '나의 범죄 업데이트' 5분 쿨타임)
// ══════════════════════════════════════════════════════════════
const _JC_DEF = { cToW: 5, wToB: 3, gC: 5, gW: 10, dC: 0, dW: 0 };
const _JC_ST = { clean: '클린', active: '처분 중', ready: '추방 조건 충족', banned: '추방' };
function _jcCfg(c) {
  c = c || {}; const n = (v, d, lo, hi) => { const x = parseInt(v, 10); return isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
  return { cToW: n(c.cToW, _JC_DEF.cToW, 1, 99), wToB: n(c.wToB, _JC_DEF.wToB, 1, 99), gC: n(c.gC, _JC_DEF.gC, 0, 999), gW: n(c.gW, _JC_DEF.gW, 0, 999), dC: n(c.dC, _JC_DEF.dC, 0, 3650), dW: n(c.dW, _JC_DEF.dW, 0, 3650) };
}
function _jcId() { return Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 6); }
function _jcPens(u) { return Object.entries((u && u.pens) || {}).map(([id, p]) => Object.assign({ id }, p)).filter(p => p && p.k); }
function _jcOn(u, k) { return _jcPens(u).filter(p => p.st === 'on' && (!k || p.k === k)).sort((a, b) => (a.t || 0) - (b.t || 0)); }
function _jcCost(p, cfg) { if (p.noG) return 0; return p.k === 'w' ? cfg.gW : cfg.gC; }
function _jcCountable(u, cfg) { return _jcOn(u).some(p => _jcCost(p, cfg) > 0); }
function _jcCounts(u, cfg) { return { c: _jcOn(u, 'c').length, w: _jcOn(u, 'w').length, cToW: cfg.cToW, wToB: cfg.wToB }; }
function _jcBadge(u, cfg) { const n = _jcCounts(u, cfg); return `주의 ${n.c}/${n.cToW} · 경고 ${n.w}/${n.wToB}`; }
// 이 유저가 나온 판인지 (소환사 puuid · 부계정 · 닉네임#태그 · 디스코드)
function _jcWho(u, prof) {
  const P = new Set(), K = new Set();
  const key = (n, t) => (String(n || '') + '#' + String(t || '')).toLowerCase().replace(/\s+/g, '');
  [u.puuid, u.dlPuuid].filter(Boolean).forEach(x => P.add(String(x)));
  if (u.riotName) K.add(key(u.riotName, u.riotTag));
  if (prof) {
    [prof.riotPuuid, prof.dlPuuid].filter(Boolean).forEach(x => P.add(String(x)));
    if (prof.riotName) K.add(key(prof.riotName, prof.riotTag));
    const blk = prof.subBlock || {};
    Object.entries(prof.subAccounts || {}).forEach(([sk, a]) => { if (!a || blk[sk]) return; if (a.riotPuuid) P.add(String(a.riotPuuid)); if (a.dlPuuid) P.add(String(a.dlPuuid)); if (a.riotName) K.add(key(a.riotName, a.riotTag)); });
  }
  return { P, K, did: String(u.did), key };
}
// 판수 세기: matches(키 match_시각) 중 시작 시각 이후 만든 내전의 결과 게임
function _jcGames(matches, who, since) {
  if (!since) return 0;
  let n = 0;
  for (const [mid, m] of Object.entries(matches || {})) {
    if (!m || _isJjong(m)) continue;
    const ts = Number(m.createdAt) || Number((/^match_(\d+)/.exec(mid) || [])[1]) || 0;
    if (ts < since) continue;
    const mem = {}; _amList(m._members).forEach(x => { if (x && x.id != null) mem[String(x.id)] = x; });
    for (const rm of _amList(m._resultMatches)) {
      if (!rm || (rm.winner !== 'a' && rm.winner !== 'b')) continue;
      const all = [].concat(_amList(rm.teamA && rm.teamA.members), _amList(rm.teamB && rm.teamB.members));
      if (all.some(x => { if (!x) return false; const f = mem[String(x.id)] || {}; return (x.puuid && who.P.has(String(x.puuid))) || (f.puuid && who.P.has(String(f.puuid))) || who.K.has(who.key(x.name || f.name, x.tag || f.tag)) || (f.discordId && String(f.discordId) === who.did); })) n++;
    }
  }
  return n;
}
// 상태 다시 계산 — 소멸 → 판수 차감(경고 먼저 · 오래된 것부터) → 주의 누적 경고 전환 → 추방 조건 → 시점 초기화
//   ev: 바뀐 일 목록 (이력 · 로그 · 디스코드 알림 수정에 써요)
function _jcRecalc(u, cfg, games, now, by) {
  const ev = [];
  if (!u.pens) u.pens = {};
  if (u.st === 'banned') { u.games = games == null ? u.games : games; return ev; }
  const off = (p, why, m) => { const x = u.pens[p.id]; x.st = 'off'; x.offAt = now; x.offBy = by || '시스템'; x.offWhy = why; ev.push({ k: 'off', pid: p.id, pk: p.k, why, m: m || '' }); };
  let g = u.anchor ? (games || 0) : 0;   // 시점을 지금으로 새로 잡으면 그 뒤 판수는 0
  const reset = () => { if (u.anchor) ev.push({ k: 'reset' }); u.anchor = 0; u.spent = 0; g = 0; };
  if (!u.anchor && _jcCountable(u, cfg)) { u.anchor = now; u.spent = 0; g = 0; }
  for (let loop = 0; loop < 60; loop++) {
    let changed = false;
    // 1) 기간 소멸
    for (const p of _jcOn(u)) { const d = p.k === 'w' ? cfg.dW : cfg.dC; if (d > 0 && (p.t || 0) + d * 864e5 <= now) { off(p, 'expire', `${d}일 지나 소멸`); changed = true; } }
    // 2) 판수 차감 (경고 → 주의 · 오래된 것부터)
    if (u.anchor) {
      let avail = g - (u.spent || 0);
      for (const p of _jcOn(u, 'w').concat(_jcOn(u, 'c'))) {
        const c = _jcCost(p, cfg); if (!c) continue;
        if (avail >= c) { u.spent = (u.spent || 0) + c; avail -= c; off(p, 'games', `내전 ${c}판`); changed = true; }
        else break;   // 순서대로 지워요 (앞의 것을 못 지우면 뒤의 것도 기다려요)
      }
      if (!_jcCountable(u, cfg)) reset();   // 판수로 지울 게 없어지면 그 자리에서 시점 초기화 (남은 판수는 버려요)
    }
    // 3) 주의 누적 → 경고
    const cs = _jcOn(u, 'c');
    if (cs.length >= cfg.cToW) {
      const take = cs.slice(0, cfg.cToW), wid = _jcId();
      take.forEach(p => off(p, 'convert', `주의 ${cfg.cToW}회 누적 → 경고로 전환`));
      u.pens[wid] = { k: 'w', t: now, by: '시스템', why: `주의 ${cfg.cToW}회 누적으로 경고 전환`, inc: '', refs: [], noG: take.every(p => p.noG), st: 'on', from: take.map(p => p.id) };
      ev.push({ k: 'convert', pid: wid, pk: 'w', from: take.map(p => p.id) });
      if (!u.anchor && !u.pens[wid].noG && cfg.gW > 0) { u.anchor = now; u.spent = 0; g = 0; }
      changed = true;
    }
    if (!changed) break;
  }
  // 4) 시점 초기화 — 판수로 지울 주의 · 경고가 하나도 없으면
  if (!_jcCountable(u, cfg)) reset();
  u.games = g;
  // 5) 상태
  const prev = u.st || 'clean', w = _jcOn(u, 'w').length;
  u.st = w >= cfg.wToB ? 'ready' : _jcOn(u).length ? 'active' : 'clean';
  if (u.st === 'ready' && prev !== 'ready') ev.push({ k: 'ready' });
  if (prev === 'ready' && u.st !== 'ready') ev.push({ k: 'unready' });
  return ev;
}
// 디스코드 알림 메시지 (부여 · 차감 상태를 매번 다시 그려요)
function _jcMsg(u, p, cfg) {
  const isW = p.k === 'w', off = p.st === 'off';
  const nm = u.riotName ? `${u.riotName}#${u.riotTag || ''}` : (u.dn || '디스코드 유저');
  const fields = [{ name: '사유', value: String(p.why || '-').slice(0, 1000) }];
  if (p.inc) fields.push({ name: '사건 정보', value: String(p.inc).slice(0, 1000) });
  const refs = _amList(p.refs).map(r => r && (r.name || r.text)).filter(Boolean);
  if (refs.length) fields.push({ name: '관련', value: refs.join(', ').slice(0, 1000) });
  if (p.noG) fields.push({ name: '판수 차감', value: '내전 판수로는 차감되지 않아요', inline: true });
  const why = { games: '내전 판수를 채웠어요', expire: '기간이 지나 소멸했어요', admin: '사법 관리자가 차감했어요', convert: '주의가 쌓여 경고로 전환됐어요', ban: '추방 처리됐어요' }[p.offWhy] || '';
  if (off) fields.push({ name: '✅ 차감 되었습니다', value: `${why}${p.offAt ? ' · ' + new Date(p.offAt + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : ''}` });
  return {
    embeds: [{
      title: `${isW ? '🚨 경고' : '⚠️ 주의'} · ${nm}`.slice(0, 250),
      description: `**${nm}** 님이 ${isW ? '경고' : '주의'}를 받았어요.`,
      color: off ? 0x4B5563 : (isW ? 0xE05050 : 0xF0B232), fields,
      footer: { text: `${_jcBadge(u, cfg)} · 처리 ${p.by || '-'}` },
      timestamp: new Date(p.t || Date.now()).toISOString(),
    }], allowed_mentions: { parse: [] },
  };
}
async function _jcDc(env, method, path, body) {
  if (!env.DISCORD_BOT_TOKEN) return null;
  try { const r = await fetch('https://discord.com/api/v10' + path, { method, headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return r; } catch (e) { return null; }
}
// 이벤트를 이력 · 로그 · 디스코드에 반영 (upd: 한 번에 PATCH 할 경로들)
async function _jcNotifyCh(env, cid) { const v = await _amRd(env, `communities_info/${cid}/justiceNotifyCh`); return /^\d{5,25}$/.test(String(v || '')) ? String(v) : ''; }
async function _jcApplyEv(env, cid, u, cfg, ev, by, upd, budget) {
  if (!ev.length) return;
  const now = Date.now(), name = u.riotName ? `${u.riotName}#${u.riotTag || ''}` : (u.dn || u.did);
  if (budget.ch === undefined) budget.ch = await _jcNotifyCh(env, cid);   // 요청마다 한 번만 읽어요
  const ch = budget.ch;
  const K = { c: '주의', w: '경고' }, WHY = { games: '내전 판수', expire: '기간 소멸', admin: '관리자 차감', convert: '경고 전환', ban: '추방' };
  for (const e of ev) {
    const id = _jcId();
    let h = null;
    if (e.k === 'off') h = { k: 'off', pk: e.pk, pid: e.pid, by: by || '시스템', m: `${K[e.pk]} 차감 (${WHY[e.why] || e.why}${e.m ? ' · ' + e.m : ''})` };
    else if (e.k === 'convert') h = { k: 'convert', pk: 'w', pid: e.pid, by: '시스템', m: `주의 ${cfg.cToW}회 누적 → 경고 전환` };
    else if (e.k === 'ready') h = { k: 'ready', by: '시스템', m: `경고 ${cfg.wToB}회 누적 → 추방 조건 충족` };
    else if (e.k === 'unready') h = { k: 'unready', by: '시스템', m: '경고가 줄어 추방 조건에서 벗어남' };
    else if (e.k === 'reset') h = { k: 'reset', by: '시스템', m: '판수로 지울 처분이 없어 판수 세기 시점 초기화' };
    if (h) { h.t = now; upd[`hist/${u.did}/${id}`] = h; if (h.k !== 'reset') upd[`log/${id}`] = Object.assign({ did: u.did, name }, h); }
    // 디스코드: 새 경고(전환)는 올리고 · 지워진 것은 '차감 되었습니다'로 고쳐요
    const p = u.pens[e.pid];
    if (!p || budget.n <= 0) continue;
    if (e.k === 'convert' && ch) { budget.n--; const r = await _jcDc(env, 'POST', `/channels/${ch}/messages`, _jcMsg(u, Object.assign({ id: e.pid }, p), cfg)); if (r && r.ok) { const j = await r.json(); p.msg = { ch, id: j.id }; } }
    if (e.k === 'off' && p.msg && p.msg.id) { budget.n--; await _jcDc(env, 'PATCH', `/channels/${p.msg.ch}/messages/${p.msg.id}`, _jcMsg(u, Object.assign({ id: e.pid }, p), cfg)); }
  }
}
async function _jcMatchesSince(env, cid, since) {
  if (!since) return {};
  const { dbUrl, authQ } = _amBase(env), QS = authQ ? authQ + '&' : '?';
  try { const r = await fetch(`${dbUrl}/communities/${cid}/matches.json${QS}orderBy="$key"&startAt="match_${since - 6 * 3600e3}"`); return r.ok ? (await r.json() || {}) : {}; } catch (e) { return {}; }
}
// 한 명 또는 여럿 업데이트 (판수 · 기간) → 저장
async function _jcUpdate(env, cid, dids, by) {
  const { dbUrl, authQ } = _amBase(env);
  const [cfg0, users0, profs] = await Promise.all([_amRd(env, `justice/${cid}/cfg`), dids ? Promise.all(dids.map(d => _amRd(env, `justice/${cid}/users/${d}`).then(u => [d, u]))).then(a => Object.fromEntries(a.filter(x => x[1]))) : _amRd(env, `justice/${cid}/users`), _amRd(env, `communities/${cid}/discord_profiles`)]);
  const cfg = _jcCfg(cfg0), users = users0 || {}, now = Date.now();
  const anchors = Object.values(users).map(u => u && u.st !== 'banned' && u.anchor).filter(Boolean);
  const matches = anchors.length ? await _jcMatchesSince(env, cid, Math.min(...anchors)) : {};
  const upd = {}, budget = { n: 30 }, out = [];
  for (const [did, u] of Object.entries(users)) {
    if (!u) continue; u.did = did;
    const before = JSON.stringify(u);
    const games = u.anchor ? _jcGames(matches, _jcWho(u, (profs || {})[did]), u.anchor) : 0;
    const ev = _jcRecalc(u, cfg, games, now, by);
    // 시점이 이번 계산 중에 새로 생겼으면 판수는 그 뒤로 0
    await _jcApplyEv(env, cid, u, cfg, ev, by, upd, budget);
    u.upAt = now;
    if (JSON.stringify(u) !== before) upd[`users/${did}`] = u; else upd[`users/${did}/upAt`] = now;
    out.push({ did, st: u.st, changes: ev.filter(e => e.k !== 'reset').length });
  }
  if (Object.keys(upd).length) await fetch(`${dbUrl}/justice/${cid}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
  return { cfg, out, users };
}
// 보기 권한: 디스코드 역할 (communities_info.justiceViewRoles)
async function _jcRoleOk(env, cid, did) {
  if (!did || !env.DISCORD_BOT_TOKEN) return false;
  const ci = await _amRd(env, `communities_info/${cid}`) || {};
  const roles = _amList(ci.justiceViewRoles).map(String).filter(x => /^\d{5,25}$/.test(x));
  const gid = ci.discordGuildId || ci.discordServerId;
  if (!roles.length || !gid) return false;
  const mr = await cachedFetch(`jc-roles-${gid}-${did}`, async () => { const r = await _jcDc(env, 'GET', `/guilds/${gid}/members/${did}`); return r && r.ok ? ((await r.json()).roles || []) : []; }, 60);
  return (mr || []).some(r => roles.includes(String(r)));
}
function _jcView(u, cfg, full) {
  const n = _jcCounts(u, cfg), on = _jcOn(u);
  const cnt = on.filter(p => _jcCost(p, cfg) > 0);
  const nextCost = cnt.length ? _jcCost(_jcOn(u, 'w').concat(_jcOn(u, 'c')).find(p => _jcCost(p, cfg) > 0), cfg) : 0;
  const o = { did: u.did, dn: u.dn || '', riotName: u.riotName || '', riotTag: u.riotTag || '', puuid: u.puuid || '', st: u.st || 'clean', c: n.c, w: n.w, cToW: n.cToW, wToB: n.wToB,
    anchor: u.anchor || 0, games: u.games || 0, spent: u.spent || 0, avail: Math.max(0, (u.games || 0) - (u.spent || 0)), nextCost, upAt: u.upAt || 0, at: u.at || 0, ban: u.ban || null, bans: u.bans || 0,
    last: Math.max(0, ...on.map(p => p.t || 0)) || 0 };
  if (full) o.pens = _jcPens(u).sort((a, b) => (b.t || 0) - (a.t || 0));
  return o;
}
// POST /justice { op, cid, token?, dtoken?, ... }
async function handleJustice(request, env) {
  let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(b.cid || ''), op = String(b.op || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: '커뮤니티 정보가 없어요' }, 400);
  const { dbUrl, authQ } = _amBase(env), J = `justice/${cid}`, QS = authQ ? authQ + '&' : '?';
  const session = getSession(request.headers.get('X-Session-Token') || b.token || '');
  const isMaster = !!(session && session.role === 'master');
  const isAdmin = isMaster || !!(session && session.role === 'admin' && (!session.communityId || String(session.communityId) === cid));
  const isJudge = isMaster || (isAdmin && !!(session.id && await _amRd(env, `${J}/mgr/${encodeURIComponent(session.id)}`)));
  const du = b.dtoken ? _dmVerifyDiscord(b.dtoken) : null;
  const canView = isJudge || (du && await _jcRoleOk(env, cid, String(du.did)));
  const byName = async () => {
    if (isMaster) return '마스터';
    if (!isAdmin && du) return String(du.name || du.did).slice(0, 40) + ' (디스코드)';   // 조회 역할로 처분 등록한 사람
    try { const a = await _amRd(env, `admin/${encodeURIComponent(session.id)}`); return (a && a.nickname) || session.id; } catch (e) { return session.id; }
  };
  if (op === 'me') {
    const ci = await _amRd(env, `communities_info/${cid}`) || {};
    return json({ ok: true, canView: !!canView, canManage: isJudge, canGrant: !!canView, isMaster, cname: ci.name || '', discord: du ? { did: String(du.did), name: du.name || '' } : null, admin: !!isAdmin,
      why: canView ? '' : (!du && !isAdmin ? 'login' : 'role'), cfg: canView ? _jcCfg(await _amRd(env, `${J}/cfg`)) : null });
  }
  if (!canView) return json({ ok: false, error: du || isAdmin ? '사법부를 볼 수 있는 디스코드 역할이 없어요' : '디스코드 로그인이 필요해요', relogin: !du }, 403);
  const cfg = _jcCfg(await _amRd(env, `${J}/cfg`));
  if (op === 'list') {
    const us = await _amRd(env, `${J}/users`) || {};
    return json({ ok: true, cfg, canManage: isJudge, canGrant: true, list: Object.entries(us).filter(([, u]) => u).map(([d, u]) => _jcView(Object.assign({ did: d }, u), cfg)) });
  }
  if (op === 'user') {
    const did = String(b.did || ''); if (!/^\d{5,25}$/.test(did)) return json({ ok: false, error: '디스코드 ID' }, 400);
    const [u, h] = await Promise.all([_amRd(env, `${J}/users/${did}`), fetch(`${dbUrl}/${J}/hist/${did}.json${QS}orderBy="$key"&limitToLast=300`).then(r => r.ok ? r.json() : null).catch(() => null)]);
    if (!u) return json({ ok: false, error: '기록이 없는 유저예요' }, 404);
    return json({ ok: true, cfg, canManage: isJudge, canGrant: true, user: _jcView(Object.assign({ did }, u), cfg, true), hist: Object.entries(h || {}).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, c) => (c.t || 0) - (a.t || 0)) });
  }
  // ── 여기부터 관리 (사법 관리자 · 마스터) — 처분 등록(대상 찾기 · 소환사 연결 · 주의/경고 주기)은 조회 역할도 할 수 있어요 ──
  const _grantOps = ['find', 'dc-search', 'dc-user', 'link', 'grant'];
  if (!isJudge && !_grantOps.includes(op)) return json({ ok: false, error: '마스터 관리자에게 사법 관리자 권한을 받은 관리자만 할 수 있어요' }, 403);
  const by = await byName(), now = Date.now();
  const log = async (e, did) => {
    const id = _jcId(), upd = {}; upd[`log/${id}`] = Object.assign({ t: now, by }, e);
    if (did) upd[`hist/${did}/${id}`] = Object.assign({ t: now, by }, e);
    await fetch(`${dbUrl}/${J}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
  };
  if (op === 'log') {
    const r = await fetch(`${dbUrl}/${J}/log.json${QS}orderBy="$key"&limitToLast=${b.before ? 101 : 100}${b.before ? '&endAt="' + String(b.before).replace(/[^a-z0-9]/g, '') + '"' : ''}`);
    let L = Object.entries((r.ok && await r.json()) || {}).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, c) => (a.id < c.id ? 1 : -1));
    if (b.before) L = L.filter(x => x.id !== b.before);
    return json({ ok: true, list: L.slice(0, 100), more: L.length >= 100 });
  }
  if (op === 'cfg-save') {
    const nx = _jcCfg(b.cfg || {}), L = { cToW: '주의 → 경고', wToB: '경고 → 추방 조건', gC: '주의 차감 판수', gW: '경고 차감 판수', dC: '주의 소멸 일수', dW: '경고 소멸 일수' };
    const ch = Object.keys(L).filter(k => nx[k] !== cfg[k]).map(k => `${L[k]} ${cfg[k] || '안 함'} → ${nx[k] || '안 함'}`);
    if (!ch.length) return json({ ok: true, cfg: nx, same: true });
    await _amPut(env, `${J}/cfg`, nx);
    await log({ k: 'cfg', m: ch.join(' · ') });
    return json({ ok: true, cfg: nx });
  }
  // 사법 관리자 권한 (마스터만)
  if (op === 'mgr-list' || op === 'mgr-set') {
    if (!isMaster) return json({ ok: false, error: '마스터만 할 수 있어요' }, 403);
    if (op === 'mgr-set') {
      const id = String(b.id || ''); if (!id || id.length > 80 || /[.#$\[\]/]/.test(id)) return json({ ok: false, error: '관리자 아이디' }, 400);
      const ad = await _amRd(env, `admin/${encodeURIComponent(id)}`);
      if (!ad || String(ad.communityId || '') !== cid || (ad.role || 'admin') === 'master') return json({ ok: false, error: '이 커뮤니티의 일반 관리자가 아니에요' }, 400);
      await _amPut(env, `${J}/mgr/${encodeURIComponent(id)}`, b.on ? { at: now, by } : null);
      await log({ k: 'perm', m: `${ad.nickname || id} 사법 관리자 권한 ${b.on ? '부여' : '해제'}` });
    }
    const [admins, mg] = await Promise.all([_amRd(env, 'admin'), _amRd(env, `${J}/mgr`)]);
    const list = Object.entries(admins || {}).filter(([, a]) => a && String(a.communityId || '') === cid && (a.role || 'admin') !== 'master').map(([id, a]) => ({ id, nickname: a.nickname || '', granted: !!(mg && mg[encodeURIComponent(id)]) }));
    return json({ ok: true, admins: list });
  }
  // 대상 찾기: 소환사 연동된 디스코드(stats) · 디스코드 서버 멤버 · 디스코드 ID
  if (op === 'find') {
    const q = String(b.q || '').trim().toLowerCase().replace(/\s+/g, ''); if (q.length < 1) return json({ ok: true, list: [] });
    const [profs, us] = await Promise.all([_amRd(env, `communities/${cid}/discord_profiles`), _amRd(env, `${J}/users`)]);
    const L = Object.entries(profs || {}).filter(([, p]) => p && p.riotName).map(([k, p]) => ({ did: String(p.discordId || k), dn: p.discordName || '', riotName: p.riotName, riotTag: p.riotTag || '', puuid: p.riotPuuid || '' }))
      .filter(x => (x.riotName + '#' + x.riotTag).toLowerCase().replace(/\s+/g, '').includes(q) || String(x.dn).toLowerCase().includes(q) || x.did === q).slice(0, 20)
      .map(x => Object.assign(x, { has: !!(us && us[x.did]) }));
    return json({ ok: true, list: L });
  }
  if (op === 'dc-search' || op === 'dc-user') {
    const ci = await _amRd(env, `communities_info/${cid}`) || {}, gid = ci.discordGuildId || ci.discordServerId;
    if (!gid) return json({ ok: false, error: '커뮤니티 설정에 디스코드 서버 ID가 없어요' }, 400);
    let mem = [];
    if (op === 'dc-user') {
      const id = String(b.did || '').trim(); if (!/^\d{5,25}$/.test(id)) return json({ ok: false, error: '디스코드 유저 ID(숫자)를 넣어 주세요' }, 400);
      const r = await _jcDc(env, 'GET', `/guilds/${gid}/members/${id}`);
      if (r && r.ok) mem = [await r.json()];
      else { const r2 = await _jcDc(env, 'GET', `/users/${id}`); if (r2 && r2.ok) mem = [{ user: await r2.json(), notIn: true }]; else return json({ ok: false, error: '그 디스코드 유저를 찾지 못했어요' }, 404); }
    } else {
      const q = String(b.q || '').trim(); if (!q) return json({ ok: true, list: [] });
      const r = await _jcDc(env, 'GET', `/guilds/${gid}/members/search?query=${encodeURIComponent(q)}&limit=20`);
      if (!r || !r.ok) return json({ ok: false, error: '디스코드 멤버 검색에 실패했어요 (' + (r ? r.status : '연결') + ') — 봇 설정에서 SERVER MEMBERS INTENT 가 켜져 있는지 확인해 주세요' }, 400);
      mem = await r.json() || [];
    }
    const [profs, us] = await Promise.all([_amRd(env, `communities/${cid}/discord_profiles`), _amRd(env, `${J}/users`)]);
    return json({ ok: true, list: mem.filter(m => m && m.user && !m.user.bot).map(m => {
      const id = String(m.user.id), p = (profs || {})[id];
      return { did: id, dn: m.nick || m.user.global_name || m.user.username || '', un: m.user.username || '', notIn: !!m.notIn, riotName: p && p.riotName || '', riotTag: p && p.riotTag || '', puuid: p && p.riotPuuid || '', has: !!(us && us[id]) };
    }) });
  }
  // 연동 안 된 디스코드 유저 ↔ 소환사 (stats 계정 연동까지)
  if (op === 'link') {
    const did = String(b.did || ''); if (!/^\d{5,25}$/.test(did)) return json({ ok: false, error: '디스코드 ID' }, 400);
    const r = await _linkSummonerSelf(env, cid, { did, name: String(b.dn || '').slice(0, 40) }, b.name, b.tag, 'justice');
    if (r.error) return json({ ok: false, error: r.error }, 400);
    const u = await _amRd(env, `${J}/users/${did}`);
    if (u) await fetch(`${dbUrl}/${J}/users/${did}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ riotName: r.prof.riotName, riotTag: r.prof.riotTag, puuid: r.prof.riotPuuid || null, dlPuuid: r.prof.dlPuuid || null }) });
    await log({ k: 'link', did, name: `${r.prof.riotName}#${r.prof.riotTag}`, m: `디스코드 ${b.dn || did} ↔ 소환사 ${r.prof.riotName}#${r.prof.riotTag} 연동 (stats 계정 연동)` }, u ? did : null);
    return json({ ok: true, prof: { riotName: r.prof.riotName, riotTag: r.prof.riotTag, puuid: r.prof.riotPuuid || '' } });
  }
  // 주의 · 경고 주기
  if (op === 'grant') {
    const did = String(b.did || ''), k = b.k === 'w' ? 'w' : b.k === 'c' ? 'c' : '';
    if (!/^\d{5,25}$/.test(did)) return json({ ok: false, error: '대상 디스코드 유저를 골라 주세요' }, 400);
    if (!k) return json({ ok: false, error: '주의 / 경고를 골라 주세요' }, 400);
    const why = String(b.why || '').trim().slice(0, 500), inc = String(b.inc || '').trim().slice(0, 1000);
    if (!why) return json({ ok: false, error: '사유를 적어 주세요' }, 400);
    const refs = _amList(b.refs).slice(0, 10).map(r => r && r.did && /^\d{5,25}$/.test(String(r.did)) ? { did: String(r.did), name: String(r.name || '').slice(0, 60) } : r && r.text ? { text: String(r.text).slice(0, 100) } : null).filter(Boolean);
    const [u0, prof] = await Promise.all([_amRd(env, `${J}/users/${did}`), _amRd(env, `communities/${cid}/discord_profiles/${did}`)]);
    const u = u0 || { did, at: now, st: 'clean', anchor: 0, spent: 0, games: 0, pens: {} };
    u.did = did; if (!u.pens) u.pens = {};
    if (u.st === 'banned') return json({ ok: false, error: '추방된 유저예요 · 특사로 추방을 취소한 뒤에 줄 수 있어요' }, 400);
    if (b.dn) u.dn = String(b.dn).slice(0, 60);
    if (prof && prof.riotName) { u.riotName = prof.riotName; u.riotTag = prof.riotTag || ''; if (prof.riotPuuid) u.puuid = prof.riotPuuid; if (prof.dlPuuid) u.dlPuuid = prof.dlPuuid; if (!u.dn && prof.discordName) u.dn = prof.discordName; }
    // 지금까지 판수를 먼저 반영하고 (미리 쌓은 판수가 새 처분에 쓰이지 않게 시점 있는 사람만)
    const matches0 = u.anchor ? await _jcMatchesSince(env, cid, u.anchor) : {};
    const g0 = u.anchor ? _jcGames(matches0, _jcWho(u, prof), u.anchor) : 0;
    const upd = {}, budget = { n: 30 };
    const ev0 = _jcRecalc(u, cfg, g0, now, by);
    await _jcApplyEv(env, cid, u, cfg, ev0, by, upd, budget);
    const pid = _jcId(), a1 = u.anchor;
    const p = { k, t: now, by, why, inc, refs, noG: !!b.noG, st: 'on' };
    u.pens[pid] = p;
    if (!u.anchor && _jcCost(p, cfg) > 0) { u.anchor = now; u.spent = 0; }
    const g1 = u.anchor && u.anchor === a1 ? u.games : 0;   // 시점이 그대로면 이어서 · 새로 잡혔으면 0판부터
    const hid = _jcId(), name = u.riotName ? `${u.riotName}#${u.riotTag || ''}` : (u.dn || did);
    const h = { t: now, k: 'grant', pk: k, pid, by, m: `${k === 'w' ? '경고' : '주의'} — ${why}${p.noG ? ' (판수 차감 없음)' : ''}` };
    upd[`hist/${did}/${hid}`] = h; upd[`log/${hid}`] = Object.assign({ did, name }, h);
    const ev = _jcRecalc(u, cfg, g1, now, by);   // 주의 누적 전환 · 추방 조건
    // 알림 채널에 올리기 (전환되면 먼저 올리고 바로 '차감 되었습니다'로 고쳐져요)
    if (budget.ch === undefined) budget.ch = await _jcNotifyCh(env, cid);
    const ch = budget.ch;
    if (ch) { const r = await _jcDc(env, 'POST', `/channels/${ch}/messages`, _jcMsg(u, Object.assign({ id: pid }, u.pens[pid].st === 'off' ? Object.assign({}, p, { st: 'on' }) : p), cfg)); if (r && r.ok) { const j = await r.json(); u.pens[pid].msg = { ch, id: j.id }; } }
    await _jcApplyEv(env, cid, u, cfg, ev, by, upd, budget);
    u.upAt = now; upd[`users/${did}`] = u;
    await fetch(`${dbUrl}/${J}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
    return json({ ok: true, user: _jcView(u, cfg), posted: !!(u.pens[pid].msg), noCh: !ch });
  }
  const did = String(b.did || '');
  if ((['remove', 'ban', 'pardon'].includes(op) || (op === 'update' && did)) && !/^\d{5,25}$/.test(did)) return json({ ok: false, error: '디스코드 ID' }, 400);
  // 관리자 차감 (사유 필수 · 로그)
  if (op === 'remove') {
    const memo = String(b.memo || '').trim().slice(0, 300); if (!memo) return json({ ok: false, error: '차감 사유를 적어 주세요' }, 400);
    const pid = String(b.pid || '');
    const u = await _amRd(env, `${J}/users/${did}`); if (!u || !u.pens || !u.pens[pid]) return json({ ok: false, error: '없는 처분이에요' }, 404);
    u.did = did;
    const p = u.pens[pid]; if (p.st !== 'on') return json({ ok: false, error: '이미 차감된 처분이에요' }, 400);
    p.st = 'off'; p.offAt = now; p.offBy = by; p.offWhy = 'admin'; p.offMemo = memo;
    const upd = {}, budget = { n: 30 };
    await _jcApplyEv(env, cid, u, cfg, [{ k: 'off', pid, pk: p.k, why: 'admin', m: memo }], by, upd, budget);
    const prof = await _amRd(env, `communities/${cid}/discord_profiles/${did}`);
    const g = u.anchor ? _jcGames(await _jcMatchesSince(env, cid, u.anchor), _jcWho(u, prof), u.anchor) : 0;
    await _jcApplyEv(env, cid, u, cfg, _jcRecalc(u, cfg, g, now, by), by, upd, budget);
    u.upAt = now; upd[`users/${did}`] = u;
    await fetch(`${dbUrl}/${J}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
    return json({ ok: true, user: _jcView(u, cfg) });
  }
  // 추방 (조건 충족이 아니어도 사법 관리자가 할 수 있어요) · 특사 (추방 취소 · 이력은 남아요)
  if (op === 'ban' || op === 'pardon') {
    const memo = String(b.memo || '').trim().slice(0, 300); if (!memo) return json({ ok: false, error: (op === 'ban' ? '추방' : '특사') + ' 사유를 적어 주세요' }, 400);
    const [u0, prof] = await Promise.all([_amRd(env, `${J}/users/${did}`), _amRd(env, `communities/${cid}/discord_profiles/${did}`)]);
    const u = u0 || { did, at: now, st: 'clean', anchor: 0, spent: 0, games: 0, pens: {} }; u.did = did;
    if (b.dn && !u.dn) u.dn = String(b.dn).slice(0, 60);
    if (prof && prof.riotName) { u.riotName = prof.riotName; u.riotTag = prof.riotTag || ''; if (prof.riotPuuid) u.puuid = prof.riotPuuid; if (prof.dlPuuid) u.dlPuuid = prof.dlPuuid; }
    const name = u.riotName ? `${u.riotName}#${u.riotTag || ''}` : (u.dn || did), upd = {};
    if (op === 'ban') {
      if (u.st === 'banned') return json({ ok: false, error: '이미 추방된 유저예요' }, 400);
      const wasReady = u.st === 'ready';
      u.st = 'banned'; u.ban = { t: now, by, m: memo, ready: wasReady, puuid: u.puuid || '', riotName: u.riotName || '', riotTag: u.riotTag || '' }; u.bans = (u.bans || 0) + 1;
      const id = _jcId(), h = { t: now, k: 'ban', by, m: `추방${wasReady ? ' (추방 조건 충족)' : ' (사법 관리자 직권)'} — ${memo}` };
      upd[`hist/${did}/${id}`] = h; upd[`log/${id}`] = Object.assign({ did, name }, h);
      upd[`bans/${did}`] = { did, dn: u.dn || '', riotName: u.riotName || '', riotTag: u.riotTag || '', puuid: u.puuid || '', dlPuuid: u.dlPuuid || '', t: now, by, m: memo };   // 영구 보관
    } else {
      if (u.st !== 'banned') return json({ ok: false, error: '추방 상태가 아니에요' }, 400);
      u.st = 'active'; u.pardon = { t: now, by, m: memo };
      const id = _jcId(), h = { t: now, k: 'pardon', by, m: `특사 (추방 취소) — ${memo}` };
      upd[`hist/${did}/${id}`] = h; upd[`log/${id}`] = Object.assign({ did, name }, h);
      const g = u.anchor ? _jcGames(await _jcMatchesSince(env, cid, u.anchor), _jcWho(u, prof), u.anchor) : 0;
      await _jcApplyEv(env, cid, u, cfg, _jcRecalc(u, cfg, g, now, by), by, upd, { n: 30 });
    }
    u.upAt = now; upd[`users/${did}`] = u;
    await fetch(`${dbUrl}/${J}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
    return json({ ok: true, user: _jcView(u, cfg) });
  }
  if (op === 'update') {
    const r = await _jcUpdate(env, cid, did ? [did] : null, by);
    if (!did) await log({ k: 'update', m: `전체 업데이트 · ${r.out.length}명 · 바뀐 처분 ${r.out.reduce((a, x) => a + x.changes, 0)}건` });
    return json({ ok: true, n: r.out.length, changed: r.out.reduce((a, x) => a + x.changes, 0), user: did && r.users[did] ? _jcView(Object.assign({ did }, r.users[did]), r.cfg) : undefined });
  }
  // 디스코드 '나의 범죄 기록' 채널에 룽봇 메시지 올리기 / 고치기
  if (op === 'panel') {
    const ci = await _amRd(env, `communities_info/${cid}`) || {}, ch = String(ci.justicePanelCh || '');
    if (!/^\d{5,25}$/.test(ch)) return json({ ok: false, error: '커뮤니티 설정에 "나의 범죄 기록 채널 ID"를 먼저 넣어 주세요' }, 400);
    const pn = await _amRd(env, `${J}/panel`) || {}, msg = _jcPanelMsg(cid, cfg);
    if (pn.id && String(pn.ch) === ch) { const r = await _jcDc(env, 'PATCH', `/channels/${ch}/messages/${pn.id}`, msg); if (r && r.ok) return json({ ok: true, updated: true }); }
    const r = await _jcDc(env, 'POST', `/channels/${ch}/messages`, msg);
    if (!r || !r.ok) return json({ ok: false, error: '디스코드에 올리지 못했어요 (' + (r ? r.status : '연결') + ') — 봇이 그 채널에 글을 쓸 수 있는지 확인해 주세요' }, 400);
    const j = await r.json(); await _amPut(env, `${J}/panel`, { ch, id: j.id, at: now });
    await log({ k: 'panel', m: '나의 범죄 기록 채널에 룽봇 메시지를 올림' });
    return json({ ok: true, created: true });
  }
  return json({ ok: false, error: 'bad op' }, 400);
}
function _jcPanelMsg(cid, cfg) {
  return {
    embeds: [{ title: '⚖️ 사법부 · 나의 범죄 기록', color: 0x8B5CF6,
      description: '내 주의 · 경고 · 추방 상태와 범죄 이력을 볼 수 있어요.\n내전을 하면 판수로 주의 · 경고가 차감될 수 있어요 — **🔄 나의 범죄 업데이트**를 눌러야 반영돼요 (5분에 한 번).',
      fields: [{ name: '📋 기준', value: `• 주의 **${cfg.cToW}회** → 경고 1회로 전환\n• 경고 **${cfg.wToB}회** → 추방 조건 충족\n• 판수 차감: 주의 ${cfg.gC ? cfg.gC + '판' : '없음'} · 경고 ${cfg.gW ? cfg.gW + '판' : '없음'}\n• 자동 소멸: 주의 ${cfg.dC ? cfg.dC + '일' : '없음'} · 경고 ${cfg.dW ? cfg.dW + '일' : '없음'}` }] }],
    components: [{ type: 1, components: [{ type: 2, style: 2, label: '📜 나의 범죄 기록', custom_id: `jc_me__${cid}` }, { type: 2, style: 1, label: '🔄 나의 범죄 업데이트', custom_id: `jc_up__${cid}` }] }],
    allowed_mentions: { parse: [] },
  };
}
function _jcMeText(u, cfg, hist, note) {
  if (!u) return (note ? note + '\n\n' : '') + '✨ 사법부 기록이 없어요. 깨끗해요!';
  const K = { c: '⚠️ 주의', w: '🚨 경고' }, fmt = t => { const k = _amKst(t); return `${k.mo}/${k.d} ${_amP2(k.h)}:${_amP2(k.mi)}`; };
  const v = _jcView(u, cfg), on = _jcOn(u);
  const L = [];
  if (note) L.push(note, '');
  L.push(`**상태: ${_JC_ST[u.st] || '클린'}**${u.st === 'banned' && u.ban ? ` (${fmt(u.ban.t)})` : ''}`);
  L.push(`**주의 ${v.c}/${v.cToW}** · **경고 ${v.w}/${v.wToB}**`);
  if (v.anchor && v.nextCost) L.push(`🎮 판수: 쌓인 **${v.avail}판** · 다음 차감까지 **${Math.max(0, v.nextCost - v.avail)}판** 남음 (${v.nextCost}판마다 1개)`);
  if (on.length) {
    L.push('', '**지금 받은 처분**');
    on.forEach(p => { const d = p.k === 'w' ? cfg.dW : cfg.dC; L.push(`${K[p.k]} · ${fmt(p.t)} · ${String(p.why || '').slice(0, 60)}${p.noG ? ' · 판수 차감 없음' : ''}${d ? ` · ${fmt((p.t || 0) + d * 864e5)} 소멸` : ''}`); });
  }
  if (hist && hist.length) { L.push('', '**범죄 이력 (최근 10개)**'); hist.slice(0, 10).forEach(h => L.push(`-# ${fmt(h.t)} · ${String(h.m || h.k).slice(0, 90)}`)); }
  if (u.upAt) L.push('', `-# 마지막 업데이트 ${fmt(u.upAt)}`);
  return L.join('\n').slice(0, 1950);
}
// 디스코드 버튼: jc_me__{cid} (보기) · jc_up__{cid} (업데이트 · 5분 쿨타임)
async function _jcInteraction(interaction, env, ctx) {
  const cid0 = String(interaction.data?.custom_id || '');
  const up = cid0.startsWith('jc_up__'), cid = cid0.slice(7);
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return discordReply('❌ 커뮤니티 정보가 없어요.', true);
  const did = String(interaction.member?.user?.id || interaction.user?.id || '');
  const appId = env.DISCORD_APP_ID || '1500717088984010883', token = interaction.token;
  const { dbUrl, authQ } = _amBase(env), QS = authQ ? authQ + '&' : '?', J = `justice/${cid}`;
  ctx.waitUntil((async () => {
    try {
      let note = '';
      if (up) {
        const last = Number(await _amRd(env, `${J}/cool/${did}`)) || 0, left = last + 5 * 60e3 - Date.now();
        if (left > 0) note = `⏳ 업데이트는 5분에 한 번만 할 수 있어요 · **${Math.ceil(left / 60e3)}분** 뒤에 다시 눌러 주세요`;
        else {
          await _amPut(env, `${J}/cool/${did}`, Date.now());
          const u0 = await _amRd(env, `${J}/users/${did}`);
          if (u0) { const r = await _jcUpdate(env, cid, [did], '본인 업데이트'); const ch = r.out[0] ? r.out[0].changes : 0; note = ch ? `🔄 업데이트했어요 · 바뀐 것 **${ch}건**` : '🔄 업데이트했어요 · 바뀐 것은 없어요'; }
          else note = '🔄 업데이트했어요';
        }
      }
      const [u, cfg0, h] = await Promise.all([_amRd(env, `${J}/users/${did}`), _amRd(env, `${J}/cfg`), fetch(`${dbUrl}/${J}/hist/${did}.json${QS}orderBy="$key"&limitToLast=20`).then(r => r.ok ? r.json() : null).catch(() => null)]);
      const hist = Object.values(h || {}).filter(x => x && x.k !== 'reset').sort((a, c) => (c.t || 0) - (a.t || 0));
      await discordFollowup(appId, token, _jcMeText(u ? Object.assign({ did }, u) : null, _jcCfg(cfg0), hist, note), env);
    } catch (e) { await discordFollowup(appId, token, '❌ 오류: ' + e.message, env); }
  })());
  return discordDefer(true);
}

// ══ 🏆 진행자 랭킹 — 기간 동안 진행한 내전 수 (4단계 이상 · 쫑 제외) ══
//   POST /host-rank { cid, from:'YYYY-MM-DD', to:'YYYY-MM-DD' } (한국 날짜 · 둘 다 포함) · 누구나 · 5분 캐시
//   날짜 기준: 내전 시작 시간(모바시면 만든 시각) · 진행자가 여러 명이면 한 명씩 모두 1회
async function handleHostRank(request, env) {
  let b = {}; try { b = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(b.cid || ''), from = String(b.from || ''), to = String(b.to || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: '커뮤니티 정보가 없어요' }, 400);
  const D = /^(\d{4})-(\d{2})-(\d{2})$/;
  if (!D.test(from) || !D.test(to)) return json({ ok: false, error: '날짜를 확인해 주세요' }, 400);
  const day = (s) => { const m = D.exec(s); return Date.UTC(+m[1], +m[2] - 1, +m[3]) - 9 * 3600e3; };   // 한국 0시
  const a = day(from), z = day(to) + 864e5;
  if (z <= a) return json({ ok: false, error: '시작일이 종료일보다 늦어요' }, 400);
  if (z - a > 400 * 864e5) return json({ ok: false, error: '1년 안의 기간만 볼 수 있어요' }, 400);
  const data = await cachedFetch(`host-rank-${cid}-${from}-${to}`, async () => {
    const { dbUrl, authQ } = _amBase(env), QS = authQ ? authQ + '&' : '?';
    // 내전 키는 match_{만든 시각} — 미리 만들어 둔 내전도 잡으려고 앞쪽은 60일 넉넉히
    const r = await fetch(`${dbUrl}/communities/${cid}/matches.json${QS}orderBy="$key"&startAt="match_${a - 60 * 864e5}"&endAt="match_${z}"`);
    const ms = r.ok ? (await r.json() || {}) : {};
    const hosts = await _amRd(env, `communities/${cid}/hosts`) || {};
    const av = {}; Object.values(hosts).forEach(h => { if (h && h.name && h.discord && h.discord.id) av[String(h.name)] = h.discord.avatar ? `https://cdn.discordapp.com/avatars/${h.discord.id}/${h.discord.avatar}.png?size=64` : ''; });
    const cnt = {}; let total = 0;
    for (const [mid, m] of Object.entries(ms)) {
      if (!m || _isJjong(m)) continue;
      const scr = String(m._currentScreen || '');
      const st4 = m.status === '내전 종료' || m.status === '내전 진행' || scr === 'screen-4' || scr === 'screen-5';
      if (!st4) continue;
      const created = Number(m.createdAt) || Number((/^match_(\d+)/.exec(mid) || [])[1]) || 0;
      const tm = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(m.time || ''));
      const t = tm ? Date.UTC(+tm[1], +tm[2] - 1, +tm[3], +tm[4], +tm[5]) - 9 * 3600e3 : created;
      if (!t || t < a || t >= z) continue;
      const names = [...new Set(String(m.admin || '').split(/\s*,\s*/).map(x => x.trim()).filter(x => x && x !== '—' && x !== '-'))];
      if (!names.length) continue;
      total++;
      names.forEach(n => { const c = cnt[n] || (cnt[n] = { name: n, n: 0, last: 0, auto: 0 }); c.n++; if (t > c.last) c.last = t; if (m.autoMatch) c.auto++; });
    }
    const list = Object.values(cnt).sort((x, y) => y.n - x.n || y.last - x.last).map(c => Object.assign(c, { avatar: av[c.name] || '' }));
    return { list, total };
  }, 300);
  return json(Object.assign({ ok: true, from, to }, data));
}

function _amHostSession(session, cid, mid) { return !!session && session.role === 'host' && String(session.communityId) === String(cid) && String(session.matchId) === String(mid); }

// ── 포럼 포스트 작성 (내전 생성 / 칼바람 이동 공용) ──
async function _createForumPost(cid, matchId, forumChannelId, matchName, matchTime, matchAdmin, laneFixed, env, ctx) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken) return { ok:false, error:'BOT_TOKEN 없음' };
  const discordRes = await fetch(`https://discord.com/api/v10/channels/${forumChannelId}/threads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken },
    body: JSON.stringify({
      name: _forumPostTitle(matchName),
      auto_archive_duration: 10080,
      message: { content: _forumPostContent(cid, matchId, matchName, matchTime, matchAdmin), components: _forumPostComponents(cid, matchId, laneFixed, !!(await _amRd(env, `communities/${cid}/matches/${matchId}/autoMatch/by`))) },
    }),
  });
  if (!discordRes.ok) return { ok:false, error:'Discord API '+discordRes.status+': '+(await discordRes.text()).slice(0, 300) };
  const threadData = await discordRes.json();
  const threadId = threadData.id;
  if (threadId) {
    await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}/discordForumThread.json${authQ}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ threadId, forumChannelId }),
    }).catch(() => {});
    // 내전 삭제 시 함께 지울 수 있도록 커뮤니티 단위 색인에도 기록 (내전 데이터와 별도 위치)
    await fetch(`${dbUrl}/communities/${cid}/forum_threads/${matchId}/${threadId}.json${authQ}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: 'true',
    }).catch(() => {});
    // 참가자 현황 댓글 생성 (discordForumThread 를 새로 써서 댓글 ID·해시도 초기화됨)
    if (ctx && ctx.waitUntil) ctx.waitUntil(updateForumPostMembers(cid, matchId, env));
    else await updateForumPostMembers(cid, matchId, env).catch(() => {});
  }
  return { ok: true, threadId, forumChannelId };
}

// 칼바람 ON → 칼바람 포럼, OFF → 내전 포럼. 이미 맞는 채널이면 아무것도 안 함
async function _moveForumPost(cid, matchId, env, ctx) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken) return { ok:false, error:'BOT_TOKEN 없음', status:500 };
  const [mRes, ciRes] = await Promise.all([
    fetch(`${dbUrl}/communities/${cid}/matches/${matchId}.json${authQ}`),
    fetch(`${dbUrl}/communities_info/${cid}.json${authQ}`),
  ]);
  const m = mRes.ok ? await mRes.json() : null;
  if (!m) return { ok:false, error:'존재하지 않는 내전', status:404 };
  const ci = (ciRes.ok ? await ciRes.json() : null) || {};
  const mainCh = ci.discordForumChannelId, aramCh = ci.discordAramForumChannelId;
  if (!aramCh) return { ok:true, skipped:'칼바람 포럼 채널 ID가 설정되지 않아 포스트를 옮기지 않았습니다' };
  const target = m.isAram ? aramCh : mainCh;
  if (!target) return { ok:true, skipped:'내전 포럼 채널 ID가 설정되지 않았습니다' };
  const old = m.discordForumThread || null;
  if (old && old.forumChannelId === target) return { ok:true, skipped:'이미 해당 포럼에 포스트가 있습니다' };
  // 1) 새 포스트 먼저 작성 (실패하면 기존 포스트 유지)
  const cr = await _createForumPost(cid, matchId, target, m.name || '내전', m.time, m.admin, !!m.laneFixedRecruit, env, null);
  if (!cr.ok) return { ok:false, error:'새 포스트 작성 실패 — ' + cr.error, status:500 };
  // 2) 기존 포스트 삭제 (권한 부족이면 닫기·잠금으로 대신)
  let oldResult = 'none';
  if (old && old.threadId) {
    const H = { 'Authorization': 'Bot ' + botToken };
    const del = await fetch(`https://discord.com/api/v10/channels/${old.threadId}`, { method: 'DELETE', headers: H });
    if (del.ok || del.status === 404) {
      oldResult = 'deleted';
    } else {
      const lock = await fetch(`https://discord.com/api/v10/channels/${old.threadId}`, {
        method: 'PATCH', headers: Object.assign({ 'Content-Type': 'application/json' }, H),
        body: JSON.stringify({ name: ('[이동됨] ' + _forumPostTitle(m.name || '내전')).slice(0, 100), archived: true, locked: true }),
      });
      oldResult = lock.ok ? 'archived' : ('failed ' + del.status);
    }
    await fetch(`${dbUrl}/communities/${cid}/forum_threads/${matchId}/${old.threadId}.json${authQ}`, { method: 'DELETE' }).catch(() => {});
  }
  return { ok:true, threadId: cr.threadId, forumChannelId: target, old: oldResult };
}

// ── 포럼 포스트 제목·원문 (생성 / 내전 제목 수정 공용) ──
function _forumPostTitle(matchName) { return ('⚔️ ' + matchName).slice(0, 100); }
function _forumPostContent(cid, matchId, matchName, matchTime, matchAdmin) {
  let timeStr = '—';
  if (matchTime === 'mobasi') timeStr = '모바시 (모두 모이면 바로 시작)';
  else if (matchTime) {
    try {
      const d = new Date(matchTime);
      const days = ['일','월','화','수','목','금','토'];
      timeStr = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} (${days[d.getDay()]}) ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
    } catch(e) { timeStr = matchTime; }
  }
  const spectateUrl = `https://roonging.com/?match=${cid}__${matchId}`;
  return [
    `**📋 ${matchName}**`,
    '',
    `📅 **시작 시간:** ${timeStr}`,
    `👤 **진행자:** ${matchAdmin || '—'}`,
    '',
    `🔗 **관전/참가 링크:** ${spectateUrl}`,
  ].join('\n').slice(0, 2000);
}

// ── 내전 제목 수정 → 포럼 포스트 제목·원문 갱신 (DB에 저장된 현재 제목/시간/진행자 기준) ──
// ── 출석 확인 (음성 채널) ──
// people: [{name, tag, discordId?}] → 각자 GET /guilds/{서버}/voice-states/{유저} (5명씩 동시에)
// 가장 많은 사람이 있는 음성 채널을 '내전 채널'로 보고, 다른 채널·음성 채널 없음·디스코드 미연결로 나눔
async function _voiceCheck(cid, people, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const bot = env.DISCORD_BOT_TOKEN;
  if (!bot) return { ok:false, error:'BOT_TOKEN 없음', status:500 };
  const [gRes, pRes] = await Promise.all([
    fetch(`${dbUrl}/communities_info/${cid}/discordServerId.json${authQ}`),
    fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`),
  ]);
  const guildId = gRes.ok ? await gRes.json() : null;
  if (!guildId) return { ok:false, error:'커뮤니티 설정에 디스코드 서버 ID가 없습니다', status:400 };
  const profiles = pRes.ok ? (await pRes.json() || {}) : {};
  const byName = {};
  for (const [did, p] of Object.entries(profiles)) {
    if (p && p.riotName) byName[(p.riotName + '#' + (p.riotTag || '')).toLowerCase()] = p.discordId || did;
  }
  const H = { 'Authorization': 'Bot ' + bot };
  const seen = {};
  const list = [];
  people.forEach(x => {
    const key = ((x.name || '') + '#' + (x.tag || '')).toLowerCase();
    if (seen[key]) return; seen[key] = 1;
    list.push({ name: x.name || '?', tag: x.tag || '', discordId: x.discordId || byName[key] || null });
  });
  async function one(x) {
    if (!x.discordId) { x.state = 'unlinked'; return; }
    for (let t = 0; t < 3; t++) {
      const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/voice-states/${x.discordId}`, { headers: H });
      if (r.status === 429) {
        let wait = 1; try { wait = (await r.json()).retry_after || 1; } catch (e) {}
        await new Promise(res => setTimeout(res, Math.min(5, wait) * 1000));
        continue;
      }
      if (r.status === 404) { x.state = 'none'; return; }          // 음성 채널에 없음
      if (!r.ok) { x.state = 'error'; x.err = r.status; return; }
      const v = await r.json();
      if (v && v.channel_id) { x.state = 'in'; x.channelId = String(v.channel_id); x.mute = !!(v.self_mute || v.mute); x.deaf = !!(v.self_deaf || v.deaf); }
      else x.state = 'none';
      return;
    }
    x.state = 'error'; x.err = 429;
  }
  for (let i = 0; i < list.length; i += 5) await Promise.all(list.slice(i, i + 5).map(one));
  // 가장 많은 사람이 있는 채널 = 내전 채널
  const cnt = {};
  list.forEach(x => { if (x.state === 'in') cnt[x.channelId] = (cnt[x.channelId] || 0) + 1; });
  const mainId = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || null;
  // 채널 이름
  const names = {};
  if (Object.keys(cnt).length) {
    const cr = await fetch(`https://discord.com/api/v10/guilds/${guildId}/channels`, { headers: H }).catch(() => null);
    const chs = cr && cr.ok ? await cr.json() : [];
    (chs || []).forEach(c => { names[c.id] = c.name; });
  }
  const pub = x => ({ name: x.name, tag: x.tag, channelId: x.channelId || null, channelName: x.channelId ? (names[x.channelId] || '알 수 없는 채널') : null, mute: x.mute || false, deaf: x.deaf || false });
  return {
    ok: true,
    mainChannel: mainId ? { id: mainId, name: names[mainId] || '알 수 없는 채널', count: cnt[mainId], url: `https://discord.com/channels/${guildId}/${mainId}` } : null,
    guildId: String(guildId),
    inMain: list.filter(x => x.state === 'in' && x.channelId === mainId).map(pub),
    otherChannel: list.filter(x => x.state === 'in' && x.channelId !== mainId).map(pub),
    notInVoice: list.filter(x => x.state === 'none').map(pub),
    unlinked: list.filter(x => x.state === 'unlinked').map(pub),
    errors: list.filter(x => x.state === 'error').map(x => ({ ...pub(x), status: x.err })),
    total: list.length,
  };
}

// ── 내전 공유 링크: https://api.roonging.com/m/{matchId} ──
// 카톡 등이 읽는 미리보기(OG): 제목 = 내전 제목, 설명 = 시작 시간 · 진행자 · 참여 인원, 이미지 = 딥롤 커넥트 서버 이미지(없으면 커뮤니티 배너)
// 사람이 열면 바로 그 내전의 디스코드 포스트로 이동
function _escAttr(v) {
  return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function _shareTimeText(t) {
  if (!t) return '';
  if (t === 'mobasi') return '모바시 (모이면 바로 시작)';
  const d = new Date(String(t).length <= 16 ? t + ':00+09:00' : t);
  if (isNaN(d)) return String(t);
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const W = ['일', '월', '화', '수', '목', '금', '토'];
  return `${k.getUTCMonth() + 1}/${k.getUTCDate()}(${W[k.getUTCDay()]}) ${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')}`;
}
// 공유 링크의 내전이 어느 커뮤니티 것인지 찾기
// match_index(예약 시간이 있는 내전만 기록됨) → 링크의 c 값 → 전체 커뮤니티에서 직접 찾기, 찾으면 match_index 채워둠
async function _shareFindCid(matchId, env, cidHint) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const has = async (cid) => {
    if (!cid || typeof cid !== 'string' || /[.#$\[\]\/]/.test(cid)) return false;
    const r = await fetch(`${dbUrl}/communities/${encodeURIComponent(cid)}/matches/${encodeURIComponent(matchId)}/name.json${authQ}`).catch(() => null);
    const v = r && r.ok ? await r.json().catch(() => null) : null;
    if (v != null) return true;
    const r2 = await fetch(`${dbUrl}/communities/${encodeURIComponent(cid)}/matches/${encodeURIComponent(matchId)}/time.json${authQ}`).catch(() => null);
    return !!(r2 && r2.ok && (await r2.json().catch(() => null)) != null);
  };
  const remember = (cid) => fetch(`${dbUrl}/match_index/${encodeURIComponent(matchId)}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cid) }).catch(() => {});
  const idxRes = await fetch(`${dbUrl}/match_index/${encodeURIComponent(matchId)}.json${authQ}`).catch(() => null);
  const idx = idxRes && idxRes.ok ? await idxRes.json().catch(() => null) : null;
  if (idx && await has(idx)) return idx;
  if (cidHint && cidHint !== idx && await has(cidHint)) { await remember(cidHint); return cidHint; }
  const lr = await fetch(`${dbUrl}/communities.json${authQ}${authQ ? '&' : '?'}shallow=true`).catch(() => null);
  const all = lr && lr.ok ? await lr.json().catch(() => null) : null;
  const ids = all ? Object.keys(all).filter(c => c !== idx && c !== cidHint) : [];
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = ids.slice(i, i + 10);
    const hit = await Promise.all(chunk.map(c => has(c).then(ok => ok ? c : null)));
    const found = hit.find(Boolean);
    if (found) { await remember(found); return found; }
  }
  return null;
}
async function handleMatchShare(matchId, env, cidHint) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const page = (title, desc, image, target) => new Response(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${_escAttr(title)}</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="룽잉닷컴">
<meta property="og:title" content="${_escAttr(title)}">
<meta property="og:description" content="${_escAttr(desc)}">
<meta property="og:image" content="${_escAttr(image)}">
<meta property="og:url" content="https://api.roonging.com/m/${encodeURIComponent(matchId)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${_escAttr(title)}">
<meta name="twitter:description" content="${_escAttr(desc)}">
<meta name="twitter:image" content="${_escAttr(image)}">
<meta http-equiv="refresh" content="0;url=${_escAttr(target)}">
<style>body{margin:0;background:#0A1628;color:#cfd8e3;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center}a{color:#0AC8B9}</style>
</head><body><div><div style="font-size:18px;font-weight:700;margin-bottom:8px">${_escAttr(title)}</div><div style="font-size:13px;opacity:.8">${_escAttr(desc)}</div>
<p style="font-size:13px">디스코드로 이동합니다… <a href="${_escAttr(target)}">바로 가기</a></p></div>
<script>location.replace(${JSON.stringify(target)});</script></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });

  const fallbackImg = 'https://roonging.com/og-image-v2.png';
  const cid = await _shareFindCid(matchId, env, cidHint);
  if (!cid) return page('룽잉닷컴 내전', '내전 정보를 찾을 수 없습니다', fallbackImg, 'https://roonging.com');
  const base = `${dbUrl}/communities/${cid}/matches/${encodeURIComponent(matchId)}`;
  const [nm, tm, ad, mem, mx, jj, ci, hasBanner, dlSid] = await Promise.all([
    fetch(`${base}/name.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${base}/time.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${base}/admin.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${base}/_members.json${authQ}${authQ ? '&' : '?'}shallow=true`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${base}/maxMembers.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${base}/jjong.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${dbUrl}/communities_info/${cid}/name.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${dbUrl}/communities_info/${cid}/bannerImage.json${authQ}${authQ ? '&' : '?'}shallow=true`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
  ]);
  if (!nm && !tm) return page('룽잉닷컴 내전', '삭제되었거나 없는 내전입니다', fallbackImg, 'https://roonging.com');
  const count = mem ? Object.keys(mem).length : 0;
  const parts = [];
  const tt = _shareTimeText(tm);
  if (tt) parts.push('⏰ ' + tt);
  if (ad && ad !== '—') parts.push('👑 진행자 ' + ad);
  parts.push('👥 참여 ' + count + (mx ? '/' + mx : '') + '명');
  if (jj) parts.unshift('🛑 쫑 처리된 내전');
  const title = (jj ? '[쫑] ' : '⚔️ ') + (nm || '내전') + (ci ? ' · ' + ci : '');
  // 미리보기 이미지: 딥롤 커넥트 서버 이미지(커뮤니티 카드 배경과 같은 것) → 커뮤니티 배너 → 기본 이미지
  let image = null;
  if (dlSid) {
    try {
      const sr = await fetch(`https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${encodeURIComponent(dlSid)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                   'Accept': 'application/json', 'Referer': 'https://www.deeplol.gg/', 'Origin': 'https://www.deeplol.gg' },
        cf: { cacheTtl: 3600, cacheEverything: true },
      });
      const sj = sr.ok ? await sr.json() : null;
      if (sj && /^https?:\/\//.test(sj.profile_image_url || '')) image = sj.profile_image_url;
    } catch (e) {}
  }
  if (!image) image = hasBanner ? `https://api.roonging.com/og-banner/${encodeURIComponent(cid)}.jpg` : fallbackImg;
  let target = 'https://roonging.com';
  try { const l = await _forumPostLink(cid, matchId, env); if (l && l.ok) target = l.url; } catch (e) {}
  return page(title, parts.join(' · '), image, target);
}
// 전적 페이지 공유 링크: https://api.roonging.com/s/{cid}
//   미리보기 이미지 = 딥롤 커넥트 서버 이미지(커뮤니티 카드 배경과 같은 것) → 커뮤니티 배너 → 기본 이미지
//   기존 roonging.com/stats?cid= 링크의 미리보기(COMMUNITY_OG)는 그대로예요
async function handleStatsShare(cid, env, sidParam) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const fallbackImg = 'https://roonging.com/og-image-v2.png';
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(cid || '')) return Response.redirect('https://roonging.com', 302);
  const [ci, dlSid, hasBanner] = await Promise.all([
    fetch(`${dbUrl}/communities_info/${cid}/name.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
    fetch(`${dbUrl}/communities_info/${cid}/bannerImage.json${authQ}${authQ ? '&' : '?'}shallow=true`).then(r => r.ok ? r.json() : null).catch(() => null),
  ]);
  const sid = String(dlSid || (/^[0-9]{1,30}$/.test(sidParam || '') ? sidParam : '') || '');
  let image = null;
  if (sid) {
    try {
      const sr = await fetch(`https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${encodeURIComponent(sid)}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                   'Accept': 'application/json', 'Referer': 'https://www.deeplol.gg/', 'Origin': 'https://www.deeplol.gg' },
        cf: { cacheTtl: 3600, cacheEverything: true },
      });
      const sj = sr.ok ? await sr.json() : null;
      if (sj && /^https?:\/\//.test(sj.profile_image_url || '')) image = sj.profile_image_url;
    } catch (e) {}
  }
  if (!image) image = hasBanner ? `https://api.roonging.com/og-banner/${encodeURIComponent(cid)}.jpg` : fallbackImg;
  const title = (ci ? ci + ' ' : '') + '내전 전적';
  const desc = '내전 전적 | 통계 | 분석 · 룽잉닷컴';
  const target = 'https://roonging.com/stats?server_id=' + encodeURIComponent(sid) + '&cid=' + encodeURIComponent(cid);
  const selfUrl = 'https://api.roonging.com/s/' + encodeURIComponent(cid);
  return new Response(`<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${_escAttr(title)}</title>
<meta property="og:type" content="website">
<meta property="og:site_name" content="룽잉닷컴">
<meta property="og:title" content="${_escAttr(title)}">
<meta property="og:description" content="${_escAttr(desc)}">
<meta property="og:image" content="${_escAttr(image)}">
<meta property="og:url" content="${_escAttr(selfUrl)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${_escAttr(title)}">
<meta name="twitter:description" content="${_escAttr(desc)}">
<meta name="twitter:image" content="${_escAttr(image)}">
<meta http-equiv="refresh" content="0;url=${_escAttr(target)}">
<style>body{margin:0;background:#0A1628;color:#cfd8e3;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center}a{color:#0AC8B9}</style>
</head><body><div><div style="font-size:18px;font-weight:700;margin-bottom:8px">${_escAttr(title)}</div>
<p style="font-size:13px">전적 페이지로 이동합니다… <a href="${_escAttr(target)}">바로 가기</a></p></div>
<script>location.replace(${JSON.stringify(target)});</script></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
// 커뮤니티 배너(설정에 data URL 로 저장) → 이미지 파일로 응답
async function handleOgBanner(cid, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const r = await fetch(`${dbUrl}/communities_info/${cid}/bannerImage.json${authQ}`).catch(() => null);
  const b = r && r.ok ? await r.json() : null;
  if (typeof b === 'string' && /^https?:\/\//.test(b)) return Response.redirect(b, 302);
  const m = typeof b === 'string' && b.match(/^data:(image\/[a-z+]+);base64,(.+)$/i);
  if (!m) return Response.redirect('https://roonging.com/og-image-v2.png', 302);
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, { headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=3600' } });
}

// ── 내전 포스트 링크: https://discord.com/channels/{서버ID}/{포스트ID} ──
async function _forumPostLink(cid, matchId, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const [ftRes, sidRes] = await Promise.all([
    fetch(`${dbUrl}/communities/${cid}/matches/${matchId}/discordForumThread.json${authQ}`),
    fetch(`${dbUrl}/communities_info/${cid}/discordServerId.json${authQ}`),
  ]);
  const ft = ftRes.ok ? await ftRes.json() : null;
  let threadId = ft && ft.threadId ? String(ft.threadId) : null;
  if (!threadId) {
    try { threadId = await _findForumThreadForMatch(env, cid, matchId); } catch (e) { threadId = null; }
  }
  if (!threadId) return { ok:false, error:'이 내전의 디스코드 포스트가 없습니다', status:404 };
  let guildId = sidRes.ok ? await sidRes.json() : null;
  if (!guildId && env.DISCORD_BOT_TOKEN) {
    const tr = await fetch(`https://discord.com/api/v10/channels/${threadId}`, { headers: { 'Authorization': 'Bot ' + env.DISCORD_BOT_TOKEN } }).catch(() => null);
    const t = tr && tr.ok ? await tr.json() : null;
    guildId = t && t.guild_id;
  }
  if (!guildId) return { ok:false, error:'디스코드 서버 ID를 알 수 없습니다 (커뮤니티 설정의 디스코드 서버 ID 확인)', status:404 };
  return { ok:true, url: `https://discord.com/channels/${guildId}/${threadId}`, threadId };
}

// ── 내전 홍보 ──
async function _sendMatchPromo(cid, matchId, env, roleIds) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken) return { ok:false, error:'BOT_TOKEN 없음', status:500 };
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const [ciRes, nmRes, adRes, ftRes] = await Promise.all([
    fetch(`${dbUrl}/communities_info/${cid}.json${authQ}`),
    fetch(`${base}/name.json${authQ}`),
    fetch(`${base}/admin.json${authQ}`),
    fetch(`${base}/discordForumThread.json${authQ}`),
  ]);
  const ci = ciRes.ok ? await ciRes.json() : null;
  const channelId = ci && ci.discordPromoChannelId;
  // 저장된 홍보 역할 목록 (예전 단일 역할 ID 도 허용)
  let saved = ci && ci.discordPromoRoles;
  saved = Array.isArray(saved) ? saved : (saved && typeof saved === 'object' ? Object.values(saved) : []);
  const savedIds = saved.map(r => String((r && r.id) || '').trim()).filter(Boolean);
  if (!savedIds.length && ci && ci.discordPromoRoleId) savedIds.push(String(ci.discordPromoRoleId));
  if (!savedIds.length || !channelId) return { ok:false, error:'커뮤니티 설정에 홍보 역할과 내전 멘션 채널 ID를 입력해주세요', status:400 };
  // 고른 역할 중 저장된 역할만 (아무것도 안 오면 예전처럼 첫 역할)
  const want = Array.isArray(roleIds) ? roleIds.map(x => String(x).trim()) : [];
  const roles = want.length ? savedIds.filter(id => want.includes(id)) : savedIds.slice(0, 1);
  if (!roles.length) return { ok:false, error:'멘션할 역할을 골라주세요', status:400 };
  const name = (nmRes.ok ? await nmRes.json() : null) || '내전';
  const admin = (adRes.ok ? await adRes.json() : null) || '—';
  const ft = ftRes.ok ? await ftRes.json() : null;
  let threadId = ft && ft.threadId ? String(ft.threadId) : null;
  if (!threadId) {
    try { threadId = await _findForumThreadForMatch(env, cid, matchId); } catch (e) { threadId = null; }
  }
  const H = { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken };
  // 포스트 링크: https://discord.com/channels/{서버ID}/{포스트ID}
  let url = null;
  if (threadId) {
    let guildId = ci.discordServerId || null;
    if (!guildId) {
      const tr = await fetch(`https://discord.com/api/v10/channels/${threadId}`, { headers: H }).catch(() => null);
      const t = tr && tr.ok ? await tr.json() : null;
      guildId = t && t.guild_id;
    }
    if (guildId) url = `https://discord.com/channels/${guildId}/${threadId}`;
  }
  const content = `${roles.map(id => `<@&${id}>`).join(' ')} [${name}] [진행자 : ${admin}]\n내전이 열렸습니다. 참여 희망하시는 분은 아래 링크를 통해 확인해주세요.`;
  const payload = { content, allowed_mentions: { roles } };
  if (url) payload.components = [{ type: 1, components: [{ type: 2, style: 5, label: '📋 내전 포스트 바로가기', url }] }];
  const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
    method: 'POST', headers: H, body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const t = (await res.text()).slice(0, 200);
    console.error('[match-promo]', channelId, res.status, t);
    return { ok:false, error:'Discord API ' + res.status + ': ' + t, status:500 };
  }
  return { ok:true, noPost: !url };
}

// ── 내전 포럼 포스트에 댓글(멘션) 달기 ──
async function _mentionInForumPost(cid, matchId, message, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken) return { ok:false, error:'BOT_TOKEN 없음', status:500 };
  const ftRes = await fetch(`${dbUrl}/communities/${cid}/matches/${matchId}/discordForumThread.json${authQ}`);
  const ft = ftRes.ok ? await ftRes.json() : null;
  let threadId = ft && ft.threadId ? String(ft.threadId) : null;
  if (!threadId) {
    try { threadId = await _findForumThreadForMatch(env, cid, matchId); } catch (e) { threadId = null; }
  }
  if (!threadId) return { ok:false, error:'이 내전의 디스코드 포럼 포스트를 찾지 못했습니다', status:404 };
  const H = { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken };
  // 보관(archived)된 포스트면 먼저 보관 해제 (실패해도 댓글 시도)
  await fetch(`https://discord.com/api/v10/channels/${threadId}`, {
    method: 'PATCH', headers: H, body: JSON.stringify({ archived: false }),
  }).catch(() => {});
  let content = message;
  if (content.length > 2000) content = content.slice(0, 1990) + '\n…';
  const res = await fetch(`https://discord.com/api/v10/channels/${threadId}/messages`, {
    method: 'POST', headers: H,
    body: JSON.stringify({ content, allowed_mentions: { parse: ['users'] } }),
  });
  if (!res.ok) {
    const t = (await res.text()).slice(0, 200);
    console.error('[forum-mention]', threadId, res.status, t);
    return { ok:false, error:'Discord API ' + res.status + ': ' + t, status:500 };
  }
  return { ok:true, threadId };
}

async function _updateForumPostTitle(cid, matchId, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken) return { ok:false, error:'BOT_TOKEN 없음', status:500 };
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const [ftRes, nmRes, tmRes, adRes] = await Promise.all([
    fetch(`${base}/discordForumThread.json${authQ}`),
    fetch(`${base}/name.json${authQ}`),
    fetch(`${base}/time.json${authQ}`),
    fetch(`${base}/admin.json${authQ}`),
  ]);
  const ft = ftRes.ok ? await ftRes.json() : null;
  if (!ft || !ft.threadId) return { ok:true, skipped:true }; // 포럼 포스트 없는 내전
  const name = nmRes.ok ? await nmRes.json() : null;
  if (!name) return { ok:false, error:'내전 제목 없음', status:400 };
  const time = tmRes.ok ? await tmRes.json() : null;
  const admin = adRes.ok ? await adRes.json() : null;
  const H = { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken };
  // 1) 포스트(스레드) 제목 — 보관된 포스트면 보관 해제하면서 변경
  const t1 = await fetch(`https://discord.com/api/v10/channels/${ft.threadId}`, {
    method: 'PATCH', headers: H, body: JSON.stringify({ name: _forumPostTitle(name), archived: false }),
  });
  if (!t1.ok) return { ok:false, error:'제목 변경 실패 Discord API ' + t1.status + ': ' + (await t1.text()).slice(0, 200), status:500 };
  // 2) 포스트 원문(첫 메시지 ID = 스레드 ID)의 제목 줄
  const t2 = await fetch(`https://discord.com/api/v10/channels/${ft.threadId}/messages/${ft.threadId}`, {
    method: 'PATCH', headers: H, body: JSON.stringify({ content: _forumPostContent(cid, matchId, name, time, admin) }),
  });
  if (!t2.ok) return { ok:false, error:'원문 수정 실패 Discord API ' + t2.status + ': ' + (await t2.text()).slice(0, 200), status:500 };
  return { ok:true };
}

async function _refreshForumPostButtons(cid, matchId, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const botToken = env.DISCORD_BOT_TOKEN;
  if (!botToken) return { ok:false, error:'BOT_TOKEN 없음', status:500 };
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const [ftRes, lfRes] = await Promise.all([
    fetch(`${base}/discordForumThread.json${authQ}`),
    fetch(`${base}/laneFixedRecruit.json${authQ}`),
  ]);
  const ft = ftRes.ok ? await ftRes.json() : null;
  if (!ft || !ft.threadId) return { ok:true, skipped:true }; // 포럼 포스트 없는 내전
  const laneFixed = lfRes.ok ? (await lfRes.json()) === true : false;
  // 포럼 포스트의 첫 메시지(원문) ID = 스레드 ID
  const res = await fetch(`https://discord.com/api/v10/channels/${ft.threadId}/messages/${ft.threadId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken },
    body: JSON.stringify({ components: _forumPostComponents(cid, matchId, laneFixed, !!(await _amRd(env, `communities/${cid}/matches/${matchId}/autoMatch/by`))) }),
  });
  if (!res.ok) return { ok:false, error:'Discord API ' + res.status + ': ' + (await res.text()).slice(0, 200), status:500 };
  return { ok:true, laneFixed };
}

// ── 라인 고정 모집: 해당 라인으로 들어갈 수 있는지 확인 ──
// 저장된 주라인/부라인(discord_profiles)에 있으면 통과.
// 없으면 딥롤로 다시 계산(1단계 "자동" 설정과 같은 로직, 커뮤니티 부라인 비율, 없으면 15%)해서
// 주라인 또는 부라인이면 프로필의 주라인·부라인을 갱신하고 통과, 아니면 거부.
// 반환: null(통과) 또는 거절 메시지
async function _checkLaneEligible(env, cid, discordUserId, ep, lane) {
  const storedSubs = Array.isArray(ep.subLanes) ? ep.subLanes : (ep.subLanes ? Object.values(ep.subLanes) : []);
  if (ep.mainLane === lane || storedSubs.includes(lane)) return null;
  const r = await _autoLanesFromDeeplolDetailed(env, cid, ep.riotName, ep.riotTag);
  if (!r.ok) {
    return r.reason === 'fail' ? '❌ 딥롤 조회에 실패했습니다. 잠시 후 다시 시도해주세요.' : '부라인 조건에 부합하지 않습니다.';
  }
  if (r.mainLane !== lane && !r.subLanes.includes(lane)) return '부라인 조건에 부합하지 않습니다.';
  // 조건 충족 → 파이어베이스 프로필의 주라인·부라인 갱신
  try {
    const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth='+secret : '';
    await fetch(`${dbUrl}/communities/${cid}/discord_profiles/${discordUserId}.json${authQ}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mainLane: r.mainLane, subLanes: r.subLanes, updatedAt: Date.now() }),
    });
  } catch (e) {}
  ep.mainLane = r.mainLane; ep.subLanes = r.subLanes;
  return null;
}

// ── 라인 고정 모집: 라인 참여 버튼 처리 ──
async function handleLaneJoin(cid, matchId, lane, ep, discordUserId, discordName, appId, token, env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const laneKo = Object.fromEntries(_FIXED_LANES)[lane] || lane;
  const matchRes = await fetch(`${base}.json${authQ}`);
  const matchData = matchRes.ok ? await matchRes.json() : null;
  if (!matchData) return discordFollowup(appId, token, '❌ 내전 정보를 불러올 수 없습니다.', env);
  if (_isJjong(matchData)) return discordFollowup(appId, token, '❌ 쫑 처리된 내전이라 참여할 수 없습니다.', env);
  if (!_isMatchStage1(matchData)) return discordFollowup(appId, token, '❌ 이미 멤버 모집(1단계)이 끝난 내전이라 참여하거나 라인을 바꿀 수 없습니다.', env);
  if (!matchData.laneFixedRecruit) return discordFollowup(appId, token, '❌ 라인 고정 모집 중인 내전이 아닙니다.', env);
  if (!matchData.discordJoinable) return discordFollowup(appId, token, '❌ 이 내전은 디스코드 참가가 비활성화되어 있습니다.', env);

  const members = Array.isArray(matchData._members) ? matchData._members.filter(Boolean) : Object.values(matchData._members || {}).filter(Boolean);
  const isMe = (m) => (m.discordId && m.discordId === discordUserId) || (ep.riotName && m.name === ep.riotName && m.tag === ep.riotTag);
  const mine = members.find(isMe);
  if (mine) {
    if (mine.mainLane === lane) return discordFollowup(appId, token, '이미 참여된 라인입니다', env);
    if (matchData.laneLock) return discordFollowup(appId, token, `🔒 이 내전은 **라인 변경 금지**예요. 처음 넣은 라인(**${Object.fromEntries(_FIXED_LANES)[mine.mainLane] || mine.mainLane || '-'}**)으로 참여 중입니다.`, env);
    const _denyC = matchData.laneRestrictOff ? null : await _checkLaneEligible(env, cid, discordUserId, ep, lane);
    if (_denyC) return discordFollowup(appId, token, _denyC, env);
    // 최신 값 기준으로 내 항목만 바꿔서 저장 (동시 요청 대비)
    let _laneChangeResult = null;
    try {
      const ctx2 = await _fbTx(`${base}/_members.json${authQ}`, cur => {
        const list = _toList(cur);
        const idx = list.findIndex(isMe);
        if (idx < 0) return { abort: 'gone' };
        if (list[idx].mainLane === lane) return { abort: 'same' };
        // 라인을 바꾸면 순서는 맨 뒤로 (새로 들어온 것으로 취급)
        const moved = Object.assign({}, list[idx], { mainLane: lane, subLane: [], joinedAt: Date.now(), laneChangedAt: Date.now() });
        list.splice(idx, 1);
        list.push(moved);
        return { value: list, result: { list, moved } };
      });
      if (ctx2.aborted && ctx2.result === 'same') return discordFollowup(appId, token, '이미 참여된 라인입니다', env);
      if (ctx2.aborted) return discordFollowup(appId, token, '❌ 참가 정보가 바뀌었습니다. 다시 시도해주세요.', env);
      _laneChangeResult = ctx2.result;
    } catch (eTx) {
      return discordFollowup(appId, token, '❌ 라인 변경 중 오류가 발생했습니다. ' + eTx.message, env);
    }
    // 라인을 옮겨서 원래 라인에 자리가 났으면 그 라인 대기자를 참가시켜요
    const _mxL = parseInt(matchData.maxMembers) || 0;
    if (_mxL) { try { const _pr = await _txPromoteWaitlist(base, authQ, _mxL, 10, true); if (_pr.length) await _dmPromoted(env, _pr, matchData, _mxL); } catch (eP) {} }
    await updateForumPostMembers(cid, matchId, env);
    const _ord = _laneChangeResult ? _orderInfoText(_laneChangeResult.list, _laneChangeResult.moved, true, parseInt(matchData.maxMembers) || 0) : '';
    return discordFollowup(appId, token, `🔄 **${mine.name}#${mine.tag}** 라인이 **${laneKo}**(으)로 변경되었습니다.\n⚠️ 라인을 바꾸면 참가 순서가 맨 뒤로 이동합니다.${_ord ? '\n' + _ord : ''}`, env);
  }
  // 대기 중이면 대기 라인 변경
  const waitlist = Array.isArray(matchData._waitlist) ? matchData._waitlist.filter(Boolean) : [];
  const myWait = waitlist.find(w => w.discordId === discordUserId);
  if (myWait) {
    if (myWait.mainLane === lane) return discordFollowup(appId, token, '이미 참여된 라인입니다', env);
    if (matchData.laneLock) return discordFollowup(appId, token, `🔒 이 내전은 **라인 변경 금지**예요. 처음 넣은 라인(**${Object.fromEntries(_FIXED_LANES)[myWait.mainLane] || myWait.mainLane || '-'}**)으로 대기 중입니다.`, env);
    const _denyW = matchData.laneRestrictOff ? null : await _checkLaneEligible(env, cid, discordUserId, ep, lane);
    if (_denyW) return discordFollowup(appId, token, _denyW, env);
    let _newWaitNum = null;
    try {
      const wtx2 = await _fbTx(`${base}/_waitlist.json${authQ}`, cur => {
        const wl = _toList(cur);
        const idx = wl.findIndex(w => w.discordId === discordUserId);
        if (idx < 0) return { abort: 'gone' };
        // 라인을 바꾸면 대기 순서도 맨 뒤로 (새 대기번호)
        const num = wl.reduce((mx, w) => Math.max(mx, parseInt(w.waitNum) || 0), 0) + 1;
        const moved = Object.assign({}, wl[idx], { mainLane: lane, subLane: [], waitNum: num, registeredAt: Date.now() });
        wl.splice(idx, 1);
        wl.push(moved);
        return { value: wl, result: num };
      });
      _newWaitNum = wtx2 && wtx2.result;
    } catch (eTx) {
      return discordFollowup(appId, token, '❌ 라인 변경 중 오류가 발생했습니다. ' + eTx.message, env);
    }
    // 바꾼 라인에 자리가 있으면 바로 참가
    const _mxW = parseInt(matchData.maxMembers) || 0;
    if (_mxW) {
      try {
        const _prW = await _txPromoteWaitlist(base, authQ, _mxW, 10, true);
        const _meP = _prW.find(x => x.waiter && x.waiter.discordId === discordUserId);
        const _othersP = _prW.filter(x => x !== _meP);
        if (_othersP.length) await _dmPromoted(env, _othersP, matchData, _mxW);
        if (_prW.length) await updateForumPostMembers(cid, matchId, env);
        if (_meP) return discordFollowup(appId, token, `🔄 라인을 **${laneKo}**(으)로 바꿨고, 이 라인에 자리가 있어 **바로 참가**되었습니다! (${_meP.count}${_mxW ? '/' + _mxW : ''}명)`, env);
      } catch (eP) {}
    }
    return discordFollowup(appId, token, `🔄 대기 라인이 **${laneKo}**(으)로 변경되었습니다.\n⚠️ 라인을 바꾸면 대기 순서가 맨 뒤로 이동합니다. (새 대기번호 **${_newWaitNum || myWait.waitNum}번**)`, env);
  }
  // 신규 참여: 주라인/부라인 조건 확인 후 해당 라인으로 등록 (자동 라인 설정 없이)
  const _denyN = matchData.laneRestrictOff ? null : await _checkLaneEligible(env, cid, discordUserId, ep, lane);
  if (_denyN) return discordFollowup(appId, token, _denyN, env);
  return handleJoinMatch(ep.riotName, ep.riotTag, lane, [], matchId, discordUserId, discordName, appId, token, env, ep.highTier || '', ep.icon || '', true);
}

// ── 딥롤 솔랭 포지션 비율로 주라인/부라인 자동 결정 ──
// index.html 1단계 "자동 설정"(_autoSetLane)과 같은 규칙:
//  - 시즌 25/27 솔랭 포지션 비율 조회, 티어가 높은 시즌의 1위 포지션 = 주라인
//  - 어느 시즌이든 비율이 기준% 이상인 포지션 = 부라인 (주라인 제외)
//  - 기준% = 커뮤니티 설정 subLaneThreshold, 없으면 15
// 딥롤 데이터가 없거나 실패하면 null (호출 측에서 입력값 유지)
async function _autoLanesFromDeeplol(env, cid, gameName, tagLine) {
  const r = await _autoLanesFromDeeplolDetailed(env, cid, gameName, tagLine);
  return r.ok ? r : null;
}
// 결과: { ok:true, mainLane, subLanes, threshold } | { ok:false, reason:'nodata'|'fail' }
async function _autoLanesFromDeeplolDetailed(env, cid, gameName, tagLine) {
  try {
    const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth='+secret : '';
    let threshold = 15;
    try {
      const thRes = await fetch(`${dbUrl}/communities_info/${cid}/subLaneThreshold.json${authQ}`);
      const th = thRes.ok ? parseFloat(await thRes.json()) : NaN;
      if (isFinite(th) && th >= 1 && th <= 100) threshold = th;
    } catch(e) {}

    const DEEPLOL = 'https://b2c-api-cdn.deeplol.gg';
    const HDR = { headers: { 'Referer': 'https://www.deeplol.gg/', 'Origin': 'https://www.deeplol.gg', 'User-Agent': 'Mozilla/5.0' } };
    const sumR = await fetch(`${DEEPLOL}/summoner/summoner?riot_id_name=${encodeURIComponent(gameName || '')}&riot_id_tag_line=${encodeURIComponent(tagLine || 'KR1')}&platform_id=KR`, HDR);
    if (!sumR.ok) return { ok:false, reason:'fail' };
    const sumD = await sumR.json();
    const dpPuuId = sumD?.summoner_basic_info_dict?.puu_id;
    if (!dpPuuId) return { ok:false, reason:'nodata' };
    const prevList = sumD?.summoner_basic_info_dict?.previous_season_tier_list || [];

    const [r25, r27, rtr] = await Promise.all([
      fetch(`${DEEPLOL}/summoner/champion-stat?puu_id=${encodeURIComponent(dpPuuId)}&season=25&platform_id=KR`, HDR),
      fetch(`${DEEPLOL}/summoner/champion-stat?puu_id=${encodeURIComponent(dpPuuId)}&season=27&platform_id=KR`, HDR),
      fetch(`${DEEPLOL}/summoner/summoner-realtime?platform_id=KR&summoner_id=&puu_id=${encodeURIComponent(dpPuuId)}`, HDR),
    ]);
    const safeJson = async (r) => { try { return r.ok ? await r.json() : null; } catch(e) { return null; } };
    const [d25, d27, rtd] = await Promise.all([safeJson(r25), safeJson(r27), safeJson(rtr)]);
    const posOf = (d) => (d && d.counter_champion_stats && d.counter_champion_stats.ranked_solo_5x5 && d.counter_champion_stats.ranked_solo_5x5.position_rate)
      || (d && d.counter_champion_stats && d.counter_champion_stats.total && d.counter_champion_stats.total.position_rate) || {};
    const pos25 = posOf(d25), pos27 = posOf(d27);
    if (!d25 && !d27) return { ok:false, reason:'fail' };
    if (!Object.keys(pos25).length && !Object.keys(pos27).length) return { ok:false, reason:'nodata' };

    const TV = { IRON:0, BRONZE:1, SILVER:2, GOLD:3, PLATINUM:4, EMERALD:5, DIAMOND:6, MASTER:7, GRANDMASTER:8, CHALLENGER:9 };
    const tierValue = (t, d) => (TV[t] || 0) * 10 + (5 - (d || 0));
    const solo27 = rtd?.season_tier_info_dict?.ranked_solo_5x5;
    const tierVal27 = tierValue(solo27?.tier || '', solo27?.division || 0);
    const s25 = prevList.find(x => x.season === 25);
    const tierVal25 = tierValue(s25?.tier || '', s25?.division || 0);

    let mainPosData = (tierVal27 >= tierVal25 && Object.keys(pos27).length > 0) ? pos27 : pos25;
    if (!Object.keys(mainPosData).length) mainPosData = Object.keys(pos25).length ? pos25 : pos27;
    let mainPos = null, mainRate = -1;
    Object.entries(mainPosData).forEach(([k, v]) => { if (v && v.rate > mainRate) { mainRate = v.rate; mainPos = k; } });
    if (!mainPos) return { ok:false, reason:'nodata' };

    const subSet = {};
    [pos25, pos27].forEach(pd => Object.entries(pd).forEach(([k, v]) => {
      if (k !== mainPos && v && v.rate >= threshold) subSet[k] = true;
    }));
    const toLane = (pos) => ({ Top:'top', Jungle:'jg', Middle:'mid', Bot:'bot', Supporter:'sup' }[pos] || String(pos).toLowerCase());
    return { ok:true, mainLane: toLane(mainPos), subLanes: Object.keys(subSet).map(toLane), threshold };
  } catch(e) {
    console.error('[autoLanesFromDeeplol]', e.message);
    return { ok:false, reason:'fail' };
  }
}

// ── 포럼 포스트 멤버 목록 업데이트 헬퍼 ──
// 내전 포럼 포스트의 "👥 참가 인원" 댓글 하나를 현재 참가자 목록(닉#태그 · 티어 · 주라인 · 부라인)으로 계속 수정한다.
// 내용이 이전과 같으면 디스코드 API를 호출하지 않는다 (membersHash 비교).
const _FORUM_LANE_KO = { top:'탑', jg:'정글', mid:'미드', bot:'원딜', sup:'서폿',
  Top:'탑', Jungle:'정글', Middle:'미드', Mid:'미드', Bottom:'원딜', Bot:'원딜', Support:'서폿', Supporter:'서폿',
  TOP:'탑', JUNGLE:'정글', MIDDLE:'미드', MID:'미드', BOTTOM:'원딜', BOT:'원딜', ADC:'원딜', SUPPORT:'서폿', UTILITY:'서폿' };
function _forumLaneKo(l) { return l ? (_FORUM_LANE_KO[l] || String(l)) : ''; }
function _buildForumMembersContent(members, maxMembers, laneFixed) {
  let content = _buildForumMembersContent.__lines(members, maxMembers, laneFixed, false).join('\n');
  if (content.length > 2000) content = content.slice(0, 1990) + '\n…';
  return content;
}
// compact=true: 부라인 빼고 짧게 (인원이 아주 많을 때)
_buildForumMembersContent.__lines = function (members, maxMembers, laneFixed, compact) {
  const _cap = (laneFixed && maxMembers) ? Math.floor(parseInt(maxMembers) / 5) : 0;
  const lines = [`👥 **참가 인원: ${members.length}${maxMembers ? '/' + maxMembers : ''}명**`];
  if (laneFixed) {
    // 라인 고정 모집: 라인별 참여자
    const known = _FIXED_LANES.map(([c]) => c);
    const groups = _FIXED_LANES.map(([code, ko]) => [ko, members.filter(m => m.mainLane === code)]);
    const etc = members.filter(m => !known.includes(m.mainLane));
    if (etc.length) groups.push(['기타', etc]);
    groups.forEach(([ko, list]) => {
      lines.push('', `**${ko}** (${list.length})`);
      if (!list.length) lines.push('—');
      // 라인 안에서 들어온 순서대로 번호, 라인 정원 밖이면 예비
      list.forEach((m, i) => lines.push(`${i + 1}. **${m.name || '?'}${m.tag ? '#' + m.tag : ''}** · ${m.tierFull || m.tier || 'UNRANKED'}${_cap && i >= _cap ? ' · _예비_' : ''}`));
    });
  } else if (members.length === 0) {
    lines.push('아직 참가자가 없습니다.');
  } else {
    members.forEach((m, i) => {
      const nameTag = `${m.name || '?'}${m.tag ? '#' + m.tag : ''}`;
      const tier = m.tierFull || m.tier || 'UNRANKED';
      const main = _forumLaneKo(m.mainLane) || '—';
      const subArr = (Array.isArray(m.subLane) ? m.subLane : (m.subLane ? [m.subLane] : []))
        .concat(Array.isArray(m.subLanes) ? m.subLanes : [])
        .map(_forumLaneKo).filter(Boolean);
      const sub = [...new Set(subArr)].filter(x => x !== main).join(', ') || '—';
      lines.push(compact ? `${i + 1}. **${nameTag}** · ${tier} · ${main}` : `${i + 1}. **${nameTag}** · ${tier} · 주: ${main} · 부: ${sub}`);
    });
  }
  return lines;
};
// 참가자 현황 댓글 (2000자 제한 대응): 첫 줄(👥 참가 인원)은 본문, 명단은 임베드로
//   임베드 설명 1개 4096자 · 메시지당 임베드 10개 · 합계 6000자 → 40명 넘어도 한 댓글에 다 들어감
//   그래도 넘치면(약 100명 이상) 부라인을 빼고 줄여서 다시, 그래도 넘치면 마지막에만 …
function _buildForumMembersPayload(members, maxMembers, laneFixed) {
  const full = _buildForumMembersContent.__lines(members, maxMembers, laneFixed, false);
  const pack = (lines) => {
    const head = lines[0];
    const body = lines.slice(1);
    while (body.length && body[0] === '') body.shift();
    const embeds = [];
    let cur = '';
    body.forEach(line => {
      const add = (cur ? cur + '\n' : '') + line;
      if (add.length > 3900) { if (cur) embeds.push(cur); cur = line; }
      else cur = add;
    });
    if (cur) embeds.push(cur);
    return { head, embeds };
  };
  let p = pack(full);
  let total = p.embeds.reduce((a, d) => a + d.length, 0);
  if (total > 5800 || p.embeds.length > 10) {
    p = pack(_buildForumMembersContent.__lines(members, maxMembers, laneFixed, true));
    total = p.embeds.reduce((a, d) => a + d.length, 0);
  }
  if (total > 5800 || p.embeds.length > 10) {
    const keep = []; let used = 0;
    for (const d of p.embeds) {
      if (keep.length >= 10) break;
      const room = 5780 - used;
      if (d.length <= room) { keep.push(d); used += d.length; continue; }
      if (room > 100) { const cut = d.slice(0, room); keep.push(cut.slice(0, cut.lastIndexOf('\n') > 0 ? cut.lastIndexOf('\n') : room) + '\n…'); }
      else if (keep.length) keep[keep.length - 1] += '\n…';
      break;
    }
    p.embeds = keep;
  }
  const embeds = p.embeds.map(d => ({ description: d, color: 0x2BD9C5 }));
  return { content: p.head || '👥', embeds: embeds.length ? embeds : [] };
}
function _simpleHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return String(h >>> 0);
}
// ── 내전 인원 마감 처리 ──
// 최대 인원이 설정된 내전의 참가자가 꽉 차면: 빼기 불가 자동 ON + 디스코드 연동된 진행자에게 DM (참가자 목록)
// 인원이 다시 줄면 알림 표시(fullNotified)를 풀어서, 다시 찰 때마다 DM을 보냄
async function _checkMatchFullAndNotify(cid, matchId, env) {
  try {
    const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth='+secret : '';
    const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
    const [maxRes, memRes, fnRes] = await Promise.all([
      fetch(`${base}/maxMembers.json${authQ}`),
      fetch(`${base}/_members.json${authQ}`),
      fetch(`${base}/fullNotified.json${authQ}`),
    ]);
    const maxMembers = parseInt(maxRes.ok ? await maxRes.json() : 0) || 0;
    if (!maxMembers) return;
    const raw = memRes.ok ? await memRes.json() : null;
    const members = (Array.isArray(raw) ? raw : Object.values(raw || {})).filter(Boolean);
    const fullNotified = fnRes.ok ? (await fnRes.json()) === true : false;

    if (members.length < maxMembers) {
      if (fullNotified) {
        await fetch(`${base}/fullNotified.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: 'false' });
      }
      return;
    }
    if (fullNotified) return; // 이미 이번 마감 알림 보냄

    // 1) 마감 표시 + 빼기 불가 ON
    await fetch(`${base}.json${authQ}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullNotified: true, discordLeaveDisabled: true }),
    });

    // 2) 진행자 DM
    const botToken = env.DISCORD_BOT_TOKEN;
    if (!botToken) return;
    const [nameRes, timeRes, adminRes, hostsRes] = await Promise.all([
      fetch(`${base}/name.json${authQ}`),
      fetch(`${base}/time.json${authQ}`),
      fetch(`${base}/admin.json${authQ}`),
      fetch(`${dbUrl}/communities/${cid}/hosts.json${authQ}`),
    ]);
    const matchName = (nameRes.ok ? await nameRes.json() : '') || '내전';
    const matchTime = timeRes.ok ? await timeRes.json() : null;
    const adminStr = (adminRes.ok ? await adminRes.json() : '') || '';
    const hosts = hostsRes.ok ? (await hostsRes.json() || {}) : {};
    const hostNames = String(adminStr).split(',').map(x => x.trim()).filter(Boolean);
    const targets = Object.values(hosts).filter(h => h && h.discord && h.discord.id && hostNames.includes(String(h.name || '').trim()));
    if (!targets.length) return;

    let timeStr = '';
    if (matchTime === 'mobasi') timeStr = '모바시';
    else if (matchTime) {
      const d = new Date(matchTime);
      if (!isNaN(d)) timeStr = d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
    }
    const lines = [
      `✅ **내전 인원이 모두 찼습니다!**`,
      `📌 ${matchName}${timeStr ? '  ·  🕒 ' + timeStr : ''}`,
      `👥 ${members.length}/${maxMembers}명  ·  🚫 빼기 불가가 자동으로 ON 되었습니다.`,
      '',
    ];
    members.forEach((m, i) => {
      const main = _forumLaneKo(m.mainLane) || '—';
      const subArr = (Array.isArray(m.subLane) ? m.subLane : (m.subLane ? [m.subLane] : [])).map(_forumLaneKo).filter(x => x && x !== main);
      lines.push(`${i + 1}. **${m.name || '?'}${m.tag ? '#' + m.tag : ''}** · ${m.tierFull || m.tier || 'UNRANKED'} · 주: ${main} · 부: ${subArr.join(', ') || '—'}`);
    });
    let content = lines.join('\n');
    if (content.length > 2000) content = content.slice(0, 1990) + '\n…';

    for (const h of targets) {
      try {
        const chRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken },
          body: JSON.stringify({ recipient_id: String(h.discord.id) }),
        });
        if (!chRes.ok) { console.error('[matchFull] DM 채널 생성 실패', h.discord.id, chRes.status); continue; }
        const ch = await chRes.json();
        const mRes = await fetch(`https://discord.com/api/v10/channels/${ch.id}/messages`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken },
          body: JSON.stringify({ content }),
        });
        if (!mRes.ok) console.error('[matchFull] DM 전송 실패', h.discord.id, mRes.status, (await mRes.text()).slice(0, 200));
      } catch (e) { console.error('[matchFull] DM 오류', e.message); }
    }
  } catch (e) {
    console.error('[matchFull] 오류', e.message);
  }
}

async function updateForumPostMembers(cid, matchId, env, _retry) {
  // 멤버가 바뀔 때마다 호출되는 곳 → 인원 마감 처리도 여기서 함께
  await _checkMatchFullAndNotify(cid, matchId, env);
  try {
    const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
    const authQ = secret ? '?auth='+secret : '';
    const botToken = env.DISCORD_BOT_TOKEN;
    if (!botToken || !cid || !matchId) return;
    const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;

    // 포럼 스레드 정보 먼저 조회 (포럼 포스트 없는 내전은 여기서 종료)
    const ftRes = await fetch(`${base}/discordForumThread.json${authQ}`);
    if (!ftRes.ok) return;
    const forumThread = await ftRes.json();
    if (!forumThread || !forumThread.threadId) return;

    const [memRes, maxRes, lfRes] = await Promise.all([
      fetch(`${base}/_members.json${authQ}`),
      fetch(`${base}/maxMembers.json${authQ}`),
      fetch(`${base}/laneFixedRecruit.json${authQ}`),
    ]);
    const laneFixed = lfRes.ok ? (await lfRes.json()) === true : false;
    const rawMembers = memRes.ok ? await memRes.json() : null;
    const maxMembers = maxRes.ok ? await maxRes.json() : null;
    const members = (Array.isArray(rawMembers) ? rawMembers : Object.values(rawMembers || {})).filter(Boolean);

    const payload = _buildForumMembersPayload(members, maxMembers, laneFixed);
    const hash = _simpleHash(JSON.stringify(payload));

    let membersMsgId = forumThread.membersMsgId || null;
    if (membersMsgId && forumThread.membersHash === hash) return; // 변경 없음

    const saveThreadMeta = (msgId) => fetch(`${base}/discordForumThread.json${authQ}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ membersMsgId: msgId, membersHash: hash }),
    }).catch(() => {});

    // 저장된 ID가 없으면 스레드에서 봇이 쓴 인원 현황 댓글 탐색 (동시 요청 대비)
    if (!membersMsgId) {
      try {
        const msgsRes = await fetch(`https://discord.com/api/v10/channels/${forumThread.threadId}/messages?limit=20`, {
          headers: { 'Authorization': 'Bot ' + botToken },
        });
        if (msgsRes.ok) {
          const msgs = await msgsRes.json();
          const botId = env.DISCORD_APP_ID || '1500717088984010883';
          const existing = Array.isArray(msgs) && msgs.find(m => m.author?.id === botId && m.content?.startsWith('👥'));
          if (existing) membersMsgId = existing.id;
        }
      } catch(e2) {}
    }

    if (membersMsgId) {
      // 기존 인원 현황 댓글 수정
      const patchRes = await fetch(`https://discord.com/api/v10/channels/${forumThread.threadId}/messages/${membersMsgId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken },
        body: JSON.stringify(payload),
      });
      if (patchRes.ok) { await saveThreadMeta(membersMsgId); return; }
      if (patchRes.status !== 404) { console.error('[updateForumPostMembers] PATCH', patchRes.status, (await patchRes.text()).slice(0, 200)); return; }
      // 댓글이 삭제된 경우 → 새로 작성
    }
    // 새 댓글 작성은 한 번에 한 요청만 (내전 생성 직후 여러 요청이 동시에 와서 댓글이 2개 생기던 문제)
    //   membersLock 을 조건부 쓰기(ETag)로 먼저 잡은 요청만 작성하고, 나머지는 잠깐 기다렸다가 그 댓글을 수정
    const lockUrl = `${base}/discordForumThread/membersLock.json${authQ}`;
    let gotLock = false;
    try {
      const lg = await fetch(lockUrl, { headers: { 'X-Firebase-ETag': 'true' } });
      const etag = lg.headers.get('ETag');
      const held = lg.ok ? await lg.json() : null;
      if (etag && !(held && Date.now() - Number(held) < 20000)) {
        const lp = await fetch(lockUrl, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'if-match': etag }, body: JSON.stringify(Date.now()) });
        gotLock = lp.ok;
      }
      if (!etag) gotLock = true; // ETag 를 못 받으면 예전처럼 진행
    } catch (e3) { gotLock = true; }
    if (!gotLock) {
      if (_retry) return;
      await new Promise(r => setTimeout(r, 2500));
      return updateForumPostMembers(cid, matchId, env, true);
    }
    const postRes = await fetch(`https://discord.com/api/v10/channels/${forumThread.threadId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bot ' + botToken },
      body: JSON.stringify(payload),
    });
    if (postRes.ok) {
      const postData = await postRes.json();
      if (postData.id) await saveThreadMeta(postData.id);
    } else {
      console.error('[updateForumPostMembers] POST', postRes.status, (await postRes.text()).slice(0, 200));
    }
    await fetch(lockUrl, { method: 'DELETE' }).catch(() => {});
  } catch(e) {
    console.error('[updateForumPostMembers] 오류:', e.message);
  }
}

// 웹(db-write)에서 내전 멤버가 바뀌었는지 판별 → { cid, matchId } 또는 null
function _forumMembersTarget(dbPath, data) {
  if (typeof dbPath !== 'string') return null;
  let m = dbPath.match(/^communities\/([^/]+)\/matches\/([^/]+)\/_members(?:\/.*)?$/);
  if (m) return { cid: m[1], matchId: m[2] };
  m = dbPath.match(/^communities\/([^/]+)\/matches\/([^/]+)$/);
  if (m && data && typeof data === 'object' && Object.prototype.hasOwnProperty.call(data, '_members')) return { cid: m[1], matchId: m[2] };
  return null;
}

// ── 행 이펙트 저장 ──
async function handleRowEffectWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, puuId, effect, type } = body;
  if (!communityId || !puuId) return json({ok:false,error:'필수 파라미터 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const collection = type === 'bg' ? 'bg_effects' : 'row_effects';
  if (effect) {
    await fetch(`${dbUrl}/communities/${communityId}/${collection}/${puuId}.json${authQ}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(effect)
    });
  } else {
    await fetch(`${dbUrl}/communities/${communityId}/${collection}/${puuId}.json${authQ}`, {
      method: 'DELETE'
    });
  }
  return json({ ok: true });
}

// ══════════════════════════════
// 어드민 API
// ══════════════════════════════

async function requireMaster(request, env) {
  let body; try { body = await request.json(); } catch { return [null, json({ok:false,error:'bad request'},400)]; }
  // 1. 메모리 세션 체크
  const session = getSession(body.token);
  if (session && session.role === 'master') return [body, null];
  // 2. 세션 만료 시 토큰으로 Firebase superadmin 재검증
  // 토큰은 "id:pwHash" base64 형태로 저장 (admin.html에서 발급)
  if (body.token && body.token.startsWith('master:')) {
    const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
    const salt = env.PW_SALT || 'lolket_v1';
    const authQ = secret ? '?auth='+secret : '';
    const parts = body.token.split(':');
    if (parts.length >= 3) {
      const adminId = parts[1];
      const pwHashNoSalt = parts.slice(2).join(':'); // admin.html에서 salt 없이 해시
      // superadmin 경로에서 검증
      const res = await fetch(`${dbUrl}/superadmin.json${authQ}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.id === adminId) {
          // DB password가 평문인 경우: sha256(pw+salt) 해시를 역으로 검증 불가
          // 대신 로그인 시 받은 j.masterPwHash (서버가 계산한 해시)를 저장해두고 쓰는 방식으로 변경
          // 현재는 평문 저장된 경우도 지원
          const salt2 = env.PW_SALT || 'lolket_v1';
          const pwHashWithSalt = await sha256(data.password + salt2); // 평문을 해시화
          // admin.html 토큰의 해시(sha256(pw+salt))와 비교
          if (data.password === pwHashNoSalt || pwHashWithSalt === pwHashNoSalt) {
            const newToken = crypto.randomUUID();
            _sessions.set(newToken, { id: adminId, role: 'master', createdAt: Date.now() });
            _idToToken.set(adminId, newToken);
            return [body, null];
          }
        }
      }
    }
  }
  return [null, json({ok:false,error:'마스터 권한 필요'},403)];
}

// 운영진 목록
async function handleAdminList(request, env) {
  const [body, err] = await requireMaster(request, env);
  if (err) return err;
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const res = await fetch(`${dbUrl}/admin.json${authQ}`);
  const data = await res.json() || {};
  // id, role, communityId만 반환 (pw 제외)
  const list = Object.entries(data).map(([id, info]) => ({
    id, role: info.role || 'admin', communityId: info.communityId || null, lastLogin: info.lastLogin || null, nickname: info.nickname || ''
  }));
  return json({ ok: true, data: list });
}

// 운영진 추가
async function handleAdminAdd(request, env) {
  const [body, err] = await requireMaster(request, env);
  if (err) return err;
  const { adminId, adminPw, role, communityId } = body;
  if (!adminId || !adminPw) return json({ok:false,error:'ID/PW 필수'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  // 비밀번호 해시
  const pwBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(adminPw));
  const pwHex = Array.from(new Uint8Array(pwBuf)).map(b=>b.toString(16).padStart(2,'0')).join('');
  await fetch(`${dbUrl}/admin/${adminId}.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ id: adminId, pw: pwHex, role: role||'admin', communityId: communityId||null, createdAt: Date.now() })
  });
  return json({ ok: true });
}

// 운영진 제거
async function handleAdminRemove(request, env) {
  const [body, err] = await requireMaster(request, env);
  if (err) return err;
  const { targetId } = body;
  if (!targetId) return json({ok:false,error:'targetId 필수'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  // 마스터 계정은 제거 불가
  const res = await fetch(`${dbUrl}/admin/${targetId}.json${authQ}`);
  const data = await res.json();
  if (data?.role === 'master') return json({ok:false,error:'마스터 계정은 제거 불가'},403);
  await fetch(`${dbUrl}/admin/${targetId}.json${authQ}`, { method: 'DELETE' });
  return json({ ok: true });
}

// 비밀번호 변경
async function handleAdminChangePw(request, env) {
  const [body, err] = await requireMaster(request, env);
  if (err) return err;
  const { newPw } = body;
  if (!newPw) return json({ok:false,error:'newPw 필수'},400);
  // 세션에서 adminId 가져오기
  const session = getSession(body.token);
  const adminId = session?.id;
  if (!adminId) return json({ok:false,error:'세션 오류'},403);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const pwBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(newPw));
  const pwHex = Array.from(new Uint8Array(pwBuf)).map(b=>b.toString(16).padStart(2,'0')).join('');
  await fetch(`${dbUrl}/admin/${adminId}/pw.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(pwHex)
  });
  return json({ ok: true });
}

// 시스템 설정 저장
async function handleSystemSettingWrite(request, env) {
  const [body, err] = await requireMaster(request, env);
  if (err) return err;
  const { field, value } = body;
  if (!field) return json({ok:false,error:'field 필수'},400);
  const allowed = ['maintenance','allowSignup','publicList','notice'];
  if (!allowed.includes(field)) return json({ok:false,error:'허용되지 않은 필드'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/system/${field}.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(value)
  });
  return json({ ok: true });
}

// ── /내전승률 ──
async function handleMatchWinRate(interaction, env) {
  const guildId   = interaction.guild_id;
  const channelId = interaction.channel_id;
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  // 커뮤니티 찾기
  const ciData = await cachedFetch('communities-info-all', async () => { const r = await fetch(`${dbUrl}/communities_info.json${authQ}`); return r.ok ? await r.json() : {}; }, 1800) || {};
  let targetCid = null, deeplolServerId = null;
  for (const [cid, info] of Object.entries(ciData)) {
    if (info && (
      String(info.discordServerId)  === String(guildId) ||
      String(info.discordChannelId) === String(channelId)
    )) {
      targetCid = cid;
      deeplolServerId = info.deeplolServerId || null;
      break;
    }
  }

  if (!targetCid || !deeplolServerId) {
    return discordReply('❌ 이 서버와 연결된 커뮤니티를 찾을 수 없습니다.\n관리자에게 서버 ID 설정을 요청하세요.', true);
  }

  const statsUrl = `https://roonging.com/stats?server_id=${deeplolServerId}&cid=${targetCid}`;

  return new Response(JSON.stringify({
    type: 4,
    data: {
      content: '📊 **내전 전적 페이지**\n아래 버튼을 눌러 커뮤니티 내전 승률을 확인하세요.',
      components: [{
        type: 1,
        components: [{
          type: 2, style: 5,
          label: '🔗 내전 전적 보기',
          url: statsUrl
        }]
      }],
      flags: 64
    }
  }), { headers: { 'Content-Type': 'application/json' } });
}

// ── 디스코드 채널 호출 ──
async function handleDiscordNotify(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId, discordIds, message, matchName, matchAdmin } = body;
  if (!communityId || !discordIds?.length || !message) return json({ok:false,error:'필수 파라미터 없음'},400);

  const BOT_TOKEN = env.DISCORD_BOT_TOKEN;
  if (!BOT_TOKEN) return json({ok:false,error:'BOT_TOKEN 없음'},500);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  // 커뮤니티에서 notifyChannelId 조회
  const ciRes = await fetch(`${dbUrl}/communities_info/${communityId}.json${authQ}`);
  const ciData = await ciRes.json();
  const channelId = ciData?.discordNotifyChannelId;
  if (!channelId) return json({ok:false,error:'내전 모임 메세지 채널 ID가 설정되지 않았습니다. 커뮤니티 설정에서 채널 ID를 입력해주세요.'},400);

  // 멘션 문자열 생성
  const mentions = discordIds.map(id => `<@${id}>`).join(' ');
  const headerLines = [];
  if (matchName) headerLines.push('⚔️ **' + matchName + '**');
  if (matchAdmin) headerLines.push('진행자: ' + matchAdmin);
  const header = headerLines.length ? headerLines.join(' | ') + '\n' : '';
  console.log('[notify] matchName:', matchName, 'matchAdmin:', matchAdmin, 'header:', header);
  const fullMessage = mentions + '\n' + header + message;

  // 채널에 메시지 전송
  const res = await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bot ${BOT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ content: fullMessage })
  });

  if (!res.ok) {
    const err = await res.text();
    console.error('[discord-notify] error:', res.status, err);
    return json({ok:false,error:`디스코드 전송 실패 (${res.status})`},500);
  }

  return json({ ok: true });
}

// ── 소속 분석 커넥트 관리 ──
async function handleConnectWrite(request, env) {
  const [body, err] = await requireMaster(request, env);
  if (err) return err;
  const { action, id, name, serverId } = body;
  if (!action) return json({ok:false,error:'필수 파라미터 없음'},400);
  if (action !== 'bulk' && !id) return json({ok:false,error:'필수 파라미터 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  if (action === 'add') {
    if (!name || !serverId) return json({ok:false,error:'name/serverId 필수'},400);
    await fetch(`${dbUrl}/system/tracked_connects/${id}.json${authQ}`, {
      method: 'PUT', headers: {'Content-Type':'application/json'},
      body: JSON.stringify({ name, serverId, addedAt: Date.now() })
    });
  } else if (action === 'remove') {
    await fetch(`${dbUrl}/system/tracked_connects/${id}.json${authQ}`, { method: 'DELETE' });
  } else if (action === 'bulk') {
    // 전체 덮어쓰기 (딥롤 서버 전체 동기화용)
    const { connects } = body;
    if (!connects || typeof connects !== 'object') return json({ok:false,error:'connects 필수'},400);
    await fetch(`${dbUrl}/system/tracked_connects.json${authQ}`, {
      method: 'PUT', headers: {'Content-Type':'application/json'},
      body: JSON.stringify(connects)
    });
  }
  return json({ ok: true });
}

async function handleConnectCacheWrite(request, env) {
  const [body, err] = await requireMaster(request, env);
  if (err) return err;
  const { key, data } = body;
  if (!key || !data) return json({ok:false,error:'key/data 필수'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  await fetch(`${dbUrl}/system/connect_cache/${key}.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'},
    body: JSON.stringify(data)
  });
  return json({ ok: true });
}

// ── 대기자 자동 참가 처리 ──
async function handleNotifyWaitlist(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false},400); }
  const { communityId, matchId } = body;
  if (!communityId || !matchId) return json({ok:false,error:'필수값 없음'},400);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const BOT_TOKEN = env.DISCORD_BOT_TOKEN;

  // Firebase에서 최신 match 전체 조회
  const matchRes = await fetch(`${dbUrl}/communities/${communityId}/matches/${matchId}.json${authQ}`);
  const matchData = await matchRes.json() || {};
  const maxMembers = matchData.maxMembers ? parseInt(matchData.maxMembers) : null;
  let members = Array.isArray(matchData._members) ? [...matchData._members] : [];
  let waitlist = Array.isArray(matchData._waitlist) ? [...matchData._waitlist] : [];

  console.log('[notify-waitlist] maxMembers:', maxMembers, 'members:', members.length, 'waitlist:', waitlist.length, 'keys:', Object.keys(matchData));
  if (!maxMembers || !waitlist.length || (!matchData.laneFixedRecruit && members.length >= maxMembers)) {
    return json({ ok: true, skipped: true, debug: { maxMembers, memberCount: members.length, waitlistCount: waitlist.length } });
  }

  // 빈 자리만큼 대기자 차례로 참가 처리 (한 명씩 안전하게)
  const _baseN = `${dbUrl}/communities/${communityId}/matches/${matchId}`;
  let promotedN = [];
  try { promotedN = await _txPromoteWaitlist(_baseN, authQ, maxMembers, matchData.laneFixedRecruit ? 10 : maxMembers - members.length, !!matchData.laneFixedRecruit); }
  catch (eP) { console.error('[notify-waitlist] 승격 오류', eP.message); }

  // 포럼 포스트 참가자 현황 댓글 갱신
  await updateForumPostMembers(communityId, matchId, env);

  // DM 발송
  await _dmPromoted(env, promotedN, matchData, maxMembers);

  return json({ ok: true, autoJoined: promotedN.length });
}

// ── 정원 변경 시 대기자 일괄 알림 ──
async function handleNotifyWaitlistBatch(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false},400); }
  const { communityId, matchId, currentCount, maxMembers, openSlots } = body;
  if (!communityId || !matchId || !openSlots) return json({ok:true, skipped:true});

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const BOT_TOKEN = env.DISCORD_BOT_TOKEN;
  if (!BOT_TOKEN) return json({ok:false,error:'BOT_TOKEN 없음'});

  const wRes = await fetch(`${dbUrl}/communities/${communityId}/matches/${matchId}/_waitlist.json${authQ}`);
  const waitlist = await wRes.json();
  if (!Array.isArray(waitlist) || !waitlist.length) return json({ok:true, notified:0});

  const matchRes = await fetch(`${dbUrl}/communities/${communityId}/matches/${matchId}/name.json${authQ}`);
  const matchName = await matchRes.json() || '내전';
  const matchData = { admin: await fetch(`${dbUrl}/communities/${communityId}/matches/${matchId}/admin.json${authQ}`).then(x => x.ok ? x.json() : null).catch(() => null) };

  // openSlots만큼 앞에서 알림 (최신 대기열 기준으로 안전하게 꺼냄)
  let toNotify = [];
  try {
    const btx = await _fbTx(`${dbUrl}/communities/${communityId}/matches/${matchId}/_waitlist.json${authQ}`, cur => {
      const wl = _toList(cur);
      return { value: wl.length > openSlots ? wl.slice(openSlots) : null, result: wl.slice(0, openSlots) };
    });
    toNotify = btx.result || [];
  } catch (eB) { return json({ ok:false, error: eB.message }, 500); }

  // 순서대로 DM 발송
  let notified = 0;
  for (const waiter of toNotify) {
    try {
      const dmChRes = await fetch('https://discord.com/api/v10/users/@me/channels', {
        method: 'POST',
        headers: { 'Authorization': `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient_id: waiter.discordId })
      });
      if (dmChRes.ok) {
        const dmCh = await dmChRes.json();
        await fetch(`https://discord.com/api/v10/channels/${dmCh.id}/messages`, {
          method: 'POST',
          headers: { 'Authorization': `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ content:
            `🔔 **${waiter.riotName}#${waiter.riotTag}** 님!\n\n` +
            `자리가 났어요! 내전에 참가하실 수 있습니다 🎉\n\n` +
            `📋 내전: **${matchName}**\n` +
            `👤 진행자: **${matchData.admin || '—'}**`
          })
        });
        notified++;
      }
    } catch(e) { console.error('[batch DM error]', e.message); }
  }

  return json({ ok: true, notified });
}

// ── 매일 자정 닉네임 변경 이력 체크 ──
async function runDailyNicknameCheck(env) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  console.log('[dailyNickname] 시작');
  try {
    // 모든 커뮤니티 목록 가져오기
    const ciRes = await fetch(`${dbUrl}/communities_info.json${authQ}`);
    if (!ciRes.ok) { console.error('[dailyNickname] communities_info 로드 실패'); return; }
    const ciData = await ciRes.json() || {};
    const cids = Object.keys(ciData);
    console.log('[dailyNickname] 커뮤니티 수:', cids.length);
    // 전체 커뮤니티를 순차 처리, 커뮤니티 사이 1초 딜레이로 subrequest 분산
    for (let i = 0; i < cids.length; i++) {
      const cid = cids[i];
      try {
        await runNicknameHistoryCheckForCommunity(env, cid, false);
        console.log(`[dailyNickname] 완료 (${i+1}/${cids.length}):`, cid);
      } catch(e) {
        console.error('[dailyNickname] 오류:', cid, e.message);
      }
      if (i < cids.length - 1) {
        await new Promise(r => setTimeout(r, 1000));
      }
    }
    console.log('[dailyNickname] 전체 완료');
  } catch(e) {
    console.error('[dailyNickname] 전체 오류:', e.message);
  }
}

// ── 최고티어 일괄 저장 ──
async function handlePeakTiersWrite(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false},400); }
  const { communityId, data } = body;
  if (!communityId || !data) return json({ok:false,error:'필수값 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  if (!/^[A-Za-z0-9_-]+$/.test(String(communityId))) return json({ok:false,error:'잘못된 communityId'},400);
  // 사람 수만큼 따로 쓰면 워커 호출 한도(50회)를 넘어 대부분 저장이 안 됐음 → 한 번에 여러 경로를 PATCH
  const entries = Object.entries(data).filter(([puuId, val]) => puuId && !/[.#$\[\]\/]/.test(puuId) && val && val.tier);
  if (!entries.length) return json({ ok: true, count: 0 });
  const multi = {}, cachePatch = {};
  for (const [puuId, val] of entries) {
    multi[`${puuId}/custom/peakTier`] = String(val.tier);
    multi[`${puuId}/custom/peakLp`] = +val.lp || 0;
    cachePatch[puuId] = { tier: String(val.tier), lp: +val.lp || 0 };
  }
  const w1 = await fetch(`${dbUrl}/communities/${communityId}/member_analysis.json${authQ}`, {
    method: 'PATCH', headers: {'Content-Type':'application/json'}, body: JSON.stringify(multi)
  });
  // 읽을 때는 peak_tiers_cache 를 먼저 보므로 여기도 같이 갱신 (예전엔 안 해서 새로고침하면 옛 값이 나왔음)
  const w2 = await fetch(`${dbUrl}/communities/${communityId}/peak_tiers_cache.json${authQ}`, {
    method: 'PATCH', headers: {'Content-Type':'application/json'}, body: JSON.stringify(cachePatch)
  });
  await invalidateCache(`peak-tiers-${communityId}`).catch(() => {});
  if (!w1.ok || !w2.ok) return json({ ok: false, error: 'DB 저장 실패 (' + w1.status + '/' + w2.status + ')' }, 500);
  return json({ ok: true, count: entries.length });
}

// ══════════════════════════════════════════════════
// 소환사 연동 (Discord ↔ Summoner)
// 기준 데이터: 디스코드 "🎮 소환사 계정 등록"(참여 양식)
//   communities/{cid}/discord_profiles/{discordId}
//   = { riotName, riotTag, highTier, icon, mainLane, subLanes, discordId, discordName, updatedAt,
//       riotPuuid(라이엇 키 기준), dlPuuid(딥롤 puu_id) }
// stats 페이지에서 따로 하던 연동(discord_link)은 더 이상 쓰지 않음.
// 아래 /discord-link-* API 는 응답 모양을 그대로 유지한 채 discord_profiles 를 읽고 씀
// (stats·mypage·mypage-manage·업적·룽잉닷컴 멘션이 그대로 동작하도록)
// ══════════════════════════════════════════════════

async function _riotPuuidByRiotId(env, name, tag) {
  try {
    const r = await fetch(`https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`,
      { headers: { 'X-Riot-Token': env.RIOT_API_KEY || '' } });
    if (r.status === 404) return { ok:false, notFound:true };
    if (!r.ok) return { ok:false };
    const j = await r.json();
    return { ok: !!(j && j.puuid), puuid: j && j.puuid };
  } catch (e) { return { ok:false }; }
}
async function _dlPuuidByRiotId(env, name, tag) {
  try {
    const r = await fetch(`https://b2c-api-cdn.deeplol.gg/summoner/summoner?riot_id_name=${encodeURIComponent(name)}&riot_id_tag_line=${encodeURIComponent(tag)}&platform_id=KR`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                 'Accept': 'application/json', 'Referer': 'https://www.deeplol.gg/', 'Origin': 'https://www.deeplol.gg' },
    });
    if (!r.ok) return null;
    const d = await r.json();
    return d?.summoner_basic_info_dict?.puu_id || null;
  } catch (e) { return null; }
}
// 소환사 계정 등록 정보 읽기. fill=true 면 비어 있는 라이엇/딥롤 puuid 를 채워서 저장
async function _getSummonerProfile(env, cid, discordId, fill) {
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const path = `${dbUrl}/communities/${cid}/discord_profiles/${discordId}.json${authQ}`;
  const r = await fetch(path);
  if (!r.ok) return { error:true };
  const p = await r.json();
  if (!p || !p.riotName) return null;
  if (fill && (!p.riotPuuid || !p.dlPuuid)) {
    const [rp, dp] = await Promise.all([
      p.riotPuuid ? Promise.resolve(null) : _riotPuuidByRiotId(env, p.riotName, p.riotTag),
      p.dlPuuid ? Promise.resolve(null) : _dlPuuidByRiotId(env, p.riotName, p.riotTag),
    ]);
    const patch = {};
    if (rp && rp.ok) patch.riotPuuid = rp.puuid;
    if (dp) patch.dlPuuid = dp;
    if (Object.keys(patch).length) {
      Object.assign(p, patch);
      await fetch(path, { method:'PATCH', headers:{'Content-Type':'application/json'}, body: JSON.stringify(patch) }).catch(() => {});
    }
  }
  return p;
}
// 예전 discord_link 응답 모양으로 변환
function _profileAsLink(cid, discordId, p) {
  return {
    discordId: p.discordId || discordId, discordName: p.discordName || '', discordAvatar: p.discordAvatar || '',
    cid, riotName: p.riotName, riotTag: p.riotTag, linkedAt: p.updatedAt || null,
    puuId: p.dlPuuid || null, dlPuuid: p.dlPuuid || null, riotPuuid: p.riotPuuid || null,
    highTier: p.highTier || '', mainLane: p.mainLane || '', subLanes: p.subLanes || [],
  };
}

// stats 페이지 연동(더 이상 사용 안 함)
// ══ 🔗 본인 소환사 계정 등록 (디스코드 로그인한 본인 · 닉네임#태그만 · 내전 기록이 없어도 돼요) ══
//   stats 페이지 · 지갑 창에서 써요 · 한 번 등록하면 바꾸기는 관리자만
//   막는 것: 이미 등록한 사람 · 다른 디스코드가 등록한 소환사 · 다른 사람 부계정으로 연결된 소환사 · 없는 라이엇 계정
//   등록하면 같은 소환사의 소환사 지갑(디스코드 미연동)이 있으면 바로 합쳐요
async function _linkSummonerSelf(env, cid, du, name, tag, via) {
  name = String(name || '').trim().slice(0, 40); tag = String(tag || '').trim().replace(/^#/, '').slice(0, 10);
  if (!name || !tag) return { error: '닉네임#태그를 넣어 주세요' };
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const did = String(du.did);
  const cur = await _getSummonerProfile(env, cid, did, false);
  if (cur && !cur.error) return { error: `이미 ${cur.riotName}#${cur.riotTag || ''} 계정이 등록돼 있어요 · 바꾸려면 운영진에게 문의해 주세요`, current: cur };
  const all = await fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null) || {};
  const K = (n, t) => (String(n || '').trim() + '#' + String(t || '').trim()).toLowerCase().replace(/\s+/g, '');
  const taken = () => '다른 디스코드 계정이 이미 등록한 소환사예요. 운영진에게 문의해 주세요';
  if (Object.entries(all).some(([k, p]) => k !== did && p && p.riotName && K(p.riotName, p.riotTag) === K(name, tag))) return { error: taken() };
  const [rp, dl] = await Promise.all([_riotPuuidByRiotId(env, name, tag), _dlPuuidByRiotId(env, name, tag)]);
  if (rp && rp.notFound) return { error: `"${name}#${tag}" 라이엇 계정을 찾지 못했어요. 닉네임 · 태그를 확인해 주세요` };
  if ((!rp || !rp.ok) && !dl) return { error: '라이엇 계정 확인에 실패했어요. 잠시 후 다시 시도해 주세요' };   // 라이엇 키 문제면 딥롤로 확인되면 통과
  const puu = rp && rp.ok ? rp.puuid : null;
  if (puu) {
    if (Object.entries(all).some(([k, p]) => k !== did && p && p.riotPuuid === puu)) return { error: taken() };
    const subOwner = Object.entries(all).find(([k, p]) => k !== did && p && Object.values(p.subAccounts || {}).some(a => a && a.riotPuuid === puu));
    if (subOwner) return { error: '다른 사람의 부계정으로 연결된 소환사예요. 본인 계정이면 운영진에게 연결 해제를 요청해 주세요' };
  }
  const prof = { riotName: name, riotTag: tag, riotPuuid: puu, highTier: '', mainLane: '', subLanes: [], icon: '0', discordId: did, discordName: String(du.name || '').slice(0, 40), updatedAt: Date.now(), via: via || 'web' };
  if (dl) prof.dlPuuid = dl;
  if (!prof.riotPuuid) delete prof.riotPuuid;
  await fetch(`${dbUrl}/communities/${cid}/discord_profiles/${did}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prof) });
  const merged = puu ? await _ptSwMerge(env, cid, did, prof).catch(() => null) : null;
  return { ok: true, prof, merged };
}
async function handleSummonerLink(request, env) {
  let body; try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(body.cid || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: 'cid' }, 400);
  const du = body.dtoken ? _dmVerifyDiscord(body.dtoken) : null;
  if (!du) return json({ ok: false, error: '디스코드 로그인이 필요해요 (다시 로그인해 주세요)', relogin: true }, 401);
  const r0 = await _linkSummonerSelf(env, cid, du, body.name, body.tag, 'stats');
  if (r0.error) return json({ ok: false, error: r0.error }, 400);
  return json({ ok: true, data: _profileAsLink(cid, String(du.did), r0.prof), merged: r0.merged });
}
async function handleDiscordLinkSet(request, env) {
  return json({ ok:false, error:'stats 페이지 연동은 없어졌습니다. 디스코드 내전 포스트의 🎮 소환사 계정 등록 버튼으로 등록해주세요.' }, 410);
}

// 관리자 토큰 검증 (mypage.html에서 admin_token URL 파라미터로 접근 시 사용)
async function handleAdminVerify(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { token } = body;
  if (!token) return json({ok:false,error:'token 누락'},400);
  const session = getSession(token);
  if (!session || (session.role !== 'master' && session.role !== 'admin')) {
    return json({ok:false,error:'권한 없음'},403);
  }
  return json({ok:true, role: session.role});
}

async function handleDiscordLinkGet(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { discordId, cid } = body;
  if (!discordId || !cid) return json({ok:false,error:'필수값 누락'},400);
  const p = await _getSummonerProfile(env, cid, discordId, true);
  if (p && p.error) return json({ok:false,error:'조회 실패'},500);
  if (!p) return json({ok:true, linked:false});
  return json({ok:true, linked:true, data:_profileAsLink(cid, discordId, p)});
}

// 연동 해제 (관리자 전용) = 소환사 계정 등록 삭제
async function handleDiscordLinkDelete(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { token, discordId, cid } = body;
  if (!token || !discordId || !cid) return json({ok:false,error:'필수값 누락'},400);
  const session = getSession(token);
  if (!session || (session.role !== 'master' && session.role !== 'admin')) {
    return json({ok:false,error:'권한 없음'},403);
  }
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const res = await fetch(`${dbUrl}/communities/${cid}/discord_profiles/${discordId}.json${authQ}`, { method:'DELETE' });
  if (!res.ok) return json({ok:false,error:'삭제 실패'},500);
  return json({ok:true});
}

// 연동 수정 (관리자 전용) = 소환사 계정 등록의 소환사 변경 (라이엇·딥롤 puuid 도 새로)
async function handleDiscordLinkUpdate(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { token, discordId, cid, riotName, riotTag } = body;
  if (!token || !discordId || !cid || !riotName || !riotTag) return json({ok:false,error:'필수값 누락'},400);
  const session = getSession(token);
  if (!session || (session.role !== 'master' && session.role !== 'admin')) {
    return json({ok:false,error:'권한 없음'},403);
  }
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const name = String(riotName).trim(), tag = String(riotTag).replace(/^#/, '').trim();
  const [rp, dp] = await Promise.all([_riotPuuidByRiotId(env, name, tag), _dlPuuidByRiotId(env, name, tag)]);
  if (rp.notFound) return json({ok:false,error:`${name}#${tag} 은(는) 존재하지 않는 계정입니다`},400);
  const path = `${dbUrl}/communities/${cid}/discord_profiles/${discordId}.json${authQ}`;
  const prevRes = await fetch(path);
  const prev = prevRes.ok ? (await prevRes.json() || {}) : {};
  const updated = { ...prev, discordId, riotName: name, riotTag: tag, riotPuuid: rp.ok ? rp.puuid : null, dlPuuid: dp || null, updatedAt: Date.now() };
  const res = await fetch(path, { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify(updated) });
  if (!res.ok) return json({ok:false,error:'수정 실패'},500);
  return json({ok:true, data:_profileAsLink(cid, discordId, updated)});
}

// ══════════════════════════════════════════════════════════════════
// 밸투라고소 (밸런스 투표 · 라인 고정 · 소프트피어리스)  v2
//   matches/{id}/balVote = { v:2, status:'open'|'confirmed', nonce, limitMin, voteStartAt, deadline,
//     rules[], lanes{top:[k,k]..}, splits{bits:p}, cands{id:{bits,p,by}},
//     members{k:{name,lane,tier,ds,did,dm,agreedAt,attendAt,votes{cand:true},sub}}, test }
//   찬성 투표: 한 사람이 여러 조합에 찬성 가능 → 찬성 7 이상 조합이 생기면 바로 확정
//   제한 시간: 10명이 모두 출석한 순간부터 limitMin 분 → 끝나면 찬성 1위로 자동 확정 (동률이면 AI 승률이 50%에 가까운 쪽)
//   참여자 링크 = balvote.html?c&m&k&t  (t = HMAC(cid|matchId|k|nonce) · DB 에 토큰을 저장하지 않음)
//   bits: 라인 순서(탑 정글 미드 원딜 서폿)마다 lanes[lane][bit] 이 1팀 · 첫 자리는 항상 0
// ══════════════════════════════════════════════════════════════════
const _BV_LANES = ['top', 'jg', 'mid', 'bot', 'sup'];
const _BV_NEED = 7;
const _BV_MAX_CANDS = 15;
function _bvKey(id) { return String(id).replace(/[.#$\[\]\/]/g, '_'); }
function _bvNormBits(b) {
  b = String(b || '');
  if (!/^[01]{5}$/.test(b)) return null;
  return b[0] === '1' ? b.split('').map(c => (c === '1' ? '0' : '1')).join('') : b;
}
async function _bvSign(env, cid, mid, k, nonce) {
  const raw = new TextEncoder().encode(String(env.BALVOTE_SECRET || env.FB_DB_SECRET || 'roonging-balvote'));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${cid}|${mid}|${k}|${nonce}`)));
  let s = ''; for (const b of sig) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 24);
}
function _bvLink(env, cid, mid, k, t) {
  const site = String(env.SITE_URL || 'https://roonging.com').replace(/\/$/, '');
  return `${site}/balvote.html?c=${encodeURIComponent(cid)}&m=${encodeURIComponent(mid)}&k=${encodeURIComponent(k)}&t=${t}`;
}
function _bvVotesOf(m) {
  if (!m) return [];
  if (m.votes && typeof m.votes === 'object') return Object.keys(m.votes).filter(c => m.votes[c]);
  return m.vote ? [m.vote] : [];
}
function _bvTally(bv) {
  const votes = {};
  Object.values((bv && bv.members) || {}).forEach(m => { _bvVotesOf(m).forEach(c => { votes[c] = (votes[c] || 0) + 1; }); });
  return { votes };
}
// 찬성 많은 순 → 동률이면 AI 승률이 50%에 가까운 순 → 먼저 올라온 순
function _bvRank(bv) {
  const tl = _bvTally(bv), cands = bv.cands || {};
  return Object.keys(cands).sort((a, b) => {
    const d = (tl.votes[b] || 0) - (tl.votes[a] || 0); if (d) return d;
    const pa = cands[a].p == null ? 1 : Math.abs(cands[a].p - 0.5), pb = cands[b].p == null ? 1 : Math.abs(cands[b].p - 0.5);
    if (pa !== pb) return pa - pb;
    return (cands[a].at || 0) - (cands[b].at || 0);
  });
}
// 지금 확정해야 하면 { cand, by } (찬성 7 이상 / 제한 시간 끝)
function _bvShouldConfirm(bv, now) {
  if (!bv || bv.status === 'confirmed' || !bv.cands) return null;
  const rank = _bvRank(bv), tl = _bvTally(bv), need = bv.need || _BV_NEED;
  if (rank.length && (tl.votes[rank[0]] || 0) >= need) return { cand: rank[0], by: 'votes' };
  if (bv.deadline && now >= bv.deadline && rank.length) return { cand: rank[0], by: 'timeout' };
  return null;
}
function _bvPublic(bv, me) {
  const out = Object.assign({}, bv);
  delete out.nonce;
  const ms = {};
  Object.entries(bv.members || {}).forEach(([k, m]) => { const c = Object.assign({}, m); delete c.did; c.votes = _bvVotesOf(m).reduce((o, x) => { o[x] = true; return o; }, {}); delete c.vote; ms[k] = c; });
  out.members = ms;
  out.tally = _bvTally(bv);
  out.rank = _bvRank(bv);
  if (me) out.me = me;
  out.now = Date.now();
  return out;
}
function _bvIsHost(session, cid) {
  if (!session) return false;
  if (session.role === 'master') return true;
  return session.role === 'admin' && (!session.communityId || String(session.communityId) === String(cid));
}
async function _bvSendDms(env, cid, mid, bv, onlyKeys) {
  const BOT = env.DISCORD_BOT_TOKEN;
  const res = {};
  let sent = 0;
  const limitTxt = bv.limitMin ? `10명이 모두 출석하면 **${bv.limitMin}분** 투표 타이머가 시작되고, 끝나면 찬성이 가장 많은 조합으로 자동 확정돼요.` : '제한 시간 없이, 찬성 7명이 모인 조합으로 확정돼요.';
  for (const [k, m] of Object.entries(bv.members || {})) {
    if (onlyKeys && onlyKeys.indexOf(k) < 0) continue;
    if (!m.did || !BOT) { res[k] = 'failed'; continue; }
    let dm = 'failed';
    try {
      const url = _bvLink(env, cid, mid, k, await _bvSign(env, cid, mid, k, bv.nonce));
      const ch = await fetch('https://discord.com/api/v10/users/@me/channels', {
        method: 'POST', headers: { 'Authorization': 'Bot ' + BOT, 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipient_id: String(m.did) }),
      });
      if (ch.ok) {
        const chj = await ch.json();
        const mr = await fetch(`https://discord.com/api/v10/channels/${chj.id}/messages`, {
          method: 'POST', headers: { 'Authorization': 'Bot ' + BOT, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: `**밸런스 투표 내전** — ${m.name} 님\n\n` +
              `내전: **${bv.matchName || '내전'}**${bv.timeStr ? '  ·  ' + bv.timeStr : ''}\n` +
              (bv.admin ? `진행자: **${bv.admin}**\n` : '') +
              `\n이번 내전은 참여자 투표로 팀을 정해요. 아래 **투표 참여하기** 버튼을 눌러 주세요.\n` +
              `가이드 룰 동의 → 출석 → 찬성 투표(여러 개 가능) 순서로, 화면 안내를 따라가면 돼요.\n` + limitTxt + `\n` +
              `-# 이 링크는 ${m.name} 님 전용이에요. 다른 사람에게 보내지 마세요.`,
            components: [{ type: 1, components: [{ type: 2, style: 5, label: '투표 참여하기', url }] }],
          }),
        });
        if (mr.ok) { dm = 'sent'; sent++; }
      }
    } catch (e) {}
    res[k] = dm;
  }
  return { res, sent };
}

async function handleBalVote(request, env) {
  let body; try { body = await request.json(); } catch { return json({ ok: false, error: 'bad request' }, 400); }
  const { action, cid, matchId } = body || {};
  const idOk = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v);
  if (!idOk(cid) || !idOk(matchId)) return json({ ok: false, error: '필수 파라미터 없음' }, 400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth=' + secret : '';
  const base = `${dbUrl}/communities/${cid}/matches/${matchId}`;
  const readBv = async () => { const r = await fetch(`${base}/balVote.json${authQ}`); return r.ok ? await r.json() : null; };
  const patchBv = (obj) => fetch(`${base}/balVote.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj) });
  // 확정 조건(찬성 7 / 시간 끝)을 보고 필요하면 확정 → 확정된 bv 반환
  const settle = async (bv) => {
    const c = _bvShouldConfirm(bv, Date.now());
    if (!c) return bv;
    const at = Date.now();
    await patchBv({ status: 'confirmed', confirmedCand: c.cand, confirmedAt: at, confirmedBy: c.by });
    return Object.assign({}, bv, { status: 'confirmed', confirmedCand: c.cand, confirmedAt: at, confirmedBy: c.by });
  };

  // ── 진행자: 시작 / DM 재전송 / 강제 집행 / 초기화 / 시간 확인 / 테스트 링크 / 진행자 보기 ──
  const hostActs = ['start', 'resend', 'force', 'reset', 'tick', 'testlinks'];
  if (hostActs.indexOf(action) >= 0 || (action === 'state' && body.view === 'host')) {
    const session = getSession(request.headers.get('X-Session-Token') || body.token);
    if (!_bvIsHost(session, cid)) return json({ ok: false, code: 'host', error: action === 'state' ? '진행자(관리자)로 로그인한 브라우저에서 열어 주세요.' : '관리자 로그인이 필요합니다' }, 403);

    if (action === 'reset') {
      await fetch(`${base}/balVote.json${authQ}`, { method: 'DELETE' });
      return json({ ok: true });
    }
    if (action === 'state' || action === 'tick') {
      let bv = await readBv();
      if (!bv || !bv.members) return json({ ok: false, code: 'gone', error: '아직 투표를 시작하지 않았거나 초기화됐어요.' }, 404);
      bv = await settle(bv);
      return json({ ok: true, state: Object.assign(_bvPublic(bv, null), { viewer: 'host' }) });
    }
    if (action === 'testlinks') {
      const bv = await readBv();
      if (!bv || !bv.nonce) return json({ ok: false, error: '투표가 없습니다' }, 400);
      if (!bv.test) return json({ ok: false, error: '테스트 투표에서만 볼 수 있어요' }, 403);
      const links = {};
      for (const k of Object.keys(bv.members || {})) { const t = await _bvSign(env, cid, matchId, k, bv.nonce); links[k] = { t, url: _bvLink(env, cid, matchId, k, t) }; }
      return json({ ok: true, links });
    }
    if (action === 'resend') {
      const bv = await readBv();
      if (!bv || !bv.nonce) return json({ ok: false, error: '아직 투표를 시작하지 않았습니다' }, 400);
      if (bv.test) return json({ ok: false, error: '테스트 투표는 DM을 보내지 않아요' }, 400);
      const only = Array.isArray(body.keys) && body.keys.length ? body.keys.map(String) : null;
      const { res, sent } = await _bvSendDms(env, cid, matchId, bv, only);
      const p = {}; Object.entries(res).forEach(([k, v]) => { p[`members/${k}/dm`] = v; });
      if (Object.keys(p).length) await patchBv(p);
      return json({ ok: true, sent, total: Object.keys(res).length });
    }
    if (action === 'force') {
      const bv = await readBv();
      if (!bv || !bv.cands) return json({ ok: false, error: '투표가 없습니다' }, 400);
      const cand = String(body.cand || '');
      if (!bv.cands[cand]) return json({ ok: false, error: '없는 조합입니다' }, 400);
      if (bv.status === 'confirmed') return json({ ok: true, already: true });
      await patchBv({ status: 'confirmed', confirmedCand: cand, confirmedAt: Date.now(), confirmedBy: 'force', forced: true });
      return json({ ok: true });
    }

    // start
    const test = !!body.test;
    const [mRes, nRes, aRes, tRes, rRes] = await Promise.all([
      fetch(`${base}/_members.json${authQ}`), fetch(`${base}/name.json${authQ}`),
      fetch(`${base}/admin.json${authQ}`), fetch(`${base}/time.json${authQ}`),
      fetch(`${dbUrl}/communities/${cid}/rules.json${authQ}`),
    ]);
    const membersD = _toList(mRes.ok ? await mRes.json() : null);
    if (membersD.length !== 10) return json({ ok: false, error: '참여자가 정확히 10명이어야 합니다 (현재 ' + membersD.length + '명)' }, 400);
    const noDc = membersD.filter(m => !m.discordId).map(m => m.name || '?');
    if (noDc.length && !test) return json({ ok: false, error: '디스코드가 연동되지 않은 참여자가 있습니다: ' + noDc.join(', ') }, 400);
    const byKey = {}; membersD.forEach(m => { byKey[_bvKey(m.id)] = m; });
    const lanesIn = body.lanes || {}, lanes = {}, seen = {};
    for (const l of _BV_LANES) {
      const pair = Array.isArray(lanesIn[l]) ? lanesIn[l].map(x => _bvKey(x)) : [];
      if (pair.length !== 2 || !byKey[pair[0]] || !byKey[pair[1]] || pair[0] === pair[1] || seen[pair[0]] || seen[pair[1]])
        return json({ ok: false, error: '라인별로 2명씩 나뉘어 있어야 합니다' }, 400);
      seen[pair[0]] = seen[pair[1]] = 1; lanes[l] = pair;
    }
    const allRules = (rRes.ok ? await rRes.json() : null) || {};
    const ruleIds = Array.isArray(body.rules) ? body.rules.map(String) : [];
    const rules = ruleIds.map(id => allRules[id] || Object.values(allRules).find(r => r && r.id === id)).filter(Boolean)
      .map(r => ({ id: String(r.id || ''), title: String(r.title || '가이드'), html: String(r.contentHtml || '').slice(0, 60000) }));
    if (!rules.length) return json({ ok: false, error: '가이드 룰을 1개 이상 선택해 주세요' }, 400);
    const splits = {};
    Object.entries(body.splits || {}).forEach(([b, p]) => { const nb = _bvNormBits(b); const v = +p; if (nb && isFinite(v) && v >= 0 && v <= 1) splits[nb] = Math.round(v * 1000) / 1000; });
    const cands = {};
    (Array.isArray(body.cands) ? body.cands : []).slice(0, 5).forEach((b, i) => {
      const nb = _bvNormBits(b); if (!nb || Object.values(cands).some(c => c.bits === nb)) return;
      cands['ai' + (i + 1)] = { bits: nb, p: splits[nb] != null ? splits[nb] : null, by: 'AI', at: Date.now() + i, n: i + 1 };
    });
    if (!Object.keys(cands).length) return json({ ok: false, error: 'AI 후보 조합이 없습니다' }, 400);
    let limitMin = body.limitMin == null ? 5 : Math.round(+body.limitMin);
    if (!isFinite(limitMin) || limitMin < 0) limitMin = 5;
    limitMin = Math.min(limitMin, 120);

    const matchName = (nRes.ok ? await nRes.json() : '') || '내전';
    const admin = (aRes.ok ? await aRes.json() : '') || '';
    const mt = tRes.ok ? await tRes.json() : null;
    let timeStr = '';
    if (mt === 'mobasi') timeStr = '모바시';
    else if (mt) { const d = new Date(mt); if (!isNaN(d)) timeStr = d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }); }

    const laneOf = {}; _BV_LANES.forEach(l => lanes[l].forEach(k => { laneOf[k] = l; }));
    const members = {};
    Object.entries(byKey).forEach(([k, m]) => {
      const dv = body.doom ? body.doom[m.id] : null;
      members[k] = {
        name: String(m.name || '?'), tag: m.tag ? String(m.tag) : null, lane: laneOf[k],
        tier: m.tier || null, tierFull: m.tierFull || null, did: m.discordId ? String(m.discordId) : null,
        dm: test ? 'test' : 'sending',
        ds: (dv !== null && dv !== '' && dv !== undefined && isFinite(+dv)) ? Math.round(+dv * 100) / 100 : null,
      };
    });
    const bv = {
      v: 2, status: 'open', need: _BV_NEED, startedAt: Date.now(), limitMin, voteStartAt: null, deadline: null,
      nonce: Date.now().toString(36) + Math.random().toString(36).slice(2, 10),
      matchName, admin, timeStr, rules, lanes, splits, cands, members, test,
      model: String(body.model || '').slice(0, 40),
    };
    const put = await fetch(`${base}/balVote.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bv) });
    if (!put.ok) return json({ ok: false, error: '저장 실패' }, 500);
    if (test) {
      const links = {};
      for (const k of Object.keys(members)) { const t = await _bvSign(env, cid, matchId, k, bv.nonce); links[k] = { t, url: _bvLink(env, cid, matchId, k, t) }; }
      return json({ ok: true, test: true, sent: 0, total: 10, links });
    }
    const { res, sent } = await _bvSendDms(env, cid, matchId, bv, null);
    const p = {}; Object.entries(res).forEach(([k, v]) => { p[`members/${k}/dm`] = v; });
    await patchBv(p);
    return json({ ok: true, sent, total: 10 });
  }

  // ── 참여자: 상태 보기 / 행동 ──
  if (action === 'state' || action === 'act') {
    const k = String(body.k || ''), t = String(body.t || '');
    let bv = await readBv();
    if (!bv || !bv.nonce || !bv.members) return json({ ok: false, code: 'gone', error: '투표가 없거나 진행자가 다시 시작했어요. 디스코드 DM으로 받은 새 링크를 열어 주세요.' }, 404);
    const me = bv.members[k];
    if (!me || t !== await _bvSign(env, cid, matchId, k, bv.nonce))
      return json({ ok: false, code: 'token', error: '링크가 맞지 않아요. 디스코드 DM으로 받은 가장 최근 링크를 열어 주세요.' }, 403);
    if (action === 'state') { bv = await settle(bv); return json({ ok: true, state: _bvPublic(bv, k) }); }

    const op = String(body.op || ''), now = Date.now();
    bv = await settle(bv);
    if (bv.status === 'confirmed') return json({ ok: true, state: _bvPublic(bv, k), note: '이미 확정됐어요' });
    const P = {}, fail = (msg) => json({ ok: false, error: msg, state: _bvPublic(bv, k) }, 400);
    const myVotes = _bvVotesOf(me);
    if (op === 'agree') {
      if (!me.agreedAt) P[`members/${k}/agreedAt`] = now;
    } else if (op === 'attend') {
      if (!me.agreedAt) return fail('먼저 가이드 룰에 동의해 주세요');
      if (!me.attendAt) P[`members/${k}/attendAt`] = now;
    } else if (op === 'vote') {
      // 찬성 켜기/끄기 (여러 조합에 찬성 가능)
      if (!me.attendAt) return fail('먼저 출석해 주세요');
      const cand = String(body.cand || '');
      if (!(bv.cands || {})[cand]) return fail('없는 조합이에요');
      const on = body.on == null ? myVotes.indexOf(cand) < 0 : !!body.on;
      P[`members/${k}/votes/${cand}`] = on ? true : null;
      if (me.vote) P[`members/${k}/vote`] = null;
    } else if (op === 'submit') {
      if (!me.attendAt) return fail('먼저 출석해 주세요');
      const nb = _bvNormBits(body.bits);
      if (!nb) return fail('조합이 올바르지 않아요');
      const same = Object.entries(bv.cands || {}).find(([, c]) => c && c.bits === nb);
      if (same) {
        P[`members/${k}/votes/${same[0]}`] = true;
      } else {
        if (me.sub) return fail('직접 만든 조합은 한 사람당 1개만 올릴 수 있어요');
        if (Object.keys(bv.cands || {}).length >= _BV_MAX_CANDS) return fail('후보가 너무 많아요 (최대 ' + _BV_MAX_CANDS + '개)');
        const id = 'u_' + k;
        P[`cands/${id}`] = { bits: nb, p: (bv.splits || {})[nb] != null ? bv.splits[nb] : null, by: me.name, byKey: k, at: now };
        P[`members/${k}/sub`] = id;
        P[`members/${k}/votes/${id}`] = true;
      }
    } else {
      return fail('알 수 없는 요청');
    }
    if (Object.keys(P).length) await patchBv(P);
    // 동시에 누른 사람까지 반영하려고 다시 읽어서 판단
    let after = await readBv() || bv;
    // 10명 전원 출석 → 투표 타이머 시작
    if (after.status !== 'confirmed' && !after.voteStartAt) {
      const ms = Object.values(after.members || {});
      if (ms.length === 10 && ms.every(x => x && x.attendAt)) {
        const st = Date.now(), dl = after.limitMin ? st + after.limitMin * 60000 : null;
        await patchBv({ voteStartAt: st, deadline: dl });
        after = Object.assign({}, after, { voteStartAt: st, deadline: dl });
      }
    }
    after = await settle(after);
    return json({ ok: true, state: _bvPublic(after, k) });
  }
  return json({ ok: false, error: '알 수 없는 요청' }, 400);
}

// 연동 목록 (관리자 전용 — 커뮤니티의 소환사 계정 등록 전체)
// communities/{cid}/doom_ai_access/{discordId} = { riotName, riotTag, puuId, at, by }
async function handleDoomAiAccess(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { action, token, cid } = body || {};
  if (!cid || !/^[A-Za-z0-9_-]+$/.test(String(cid))) return json({ok:false,error:'cid 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const base = `${dbUrl}/communities/${cid}/doom_ai_access`;
  if (action === 'check') {
    const did = String(body.discordId || '');
    if (!/^\d{5,25}$/.test(did)) return json({ok:true, allowed:false});
    const r = await fetch(`${base}/${did}.json${authQ}`);
    const v = r.ok ? await r.json() : null;
    return json({ok:true, allowed: !!v});
  }
  const session = getSession(token);
  if (!session || session.role !== 'master') return json({ok:false,error:'마스터 권한이 필요합니다'},403);
  if (action === 'list') {
    const r = await fetch(`${base}.json${authQ}`);
    const all = (r.ok ? await r.json() : null) || {};
    return json({ok:true, list: Object.entries(all).map(([discordId, v]) => Object.assign({ discordId }, v))});
  }
  if (action === 'remove') {
    const did = String(body.discordId || '');
    if (!/^\d{5,25}$/.test(did)) return json({ok:false,error:'잘못된 디스코드 ID'},400);
    const r = await fetch(`${base}/${did}.json${authQ}`, { method: 'DELETE' });
    return json({ok: r.ok});
  }
  if (action === 'add') {
    const puuId = String(body.puuId || ''), rn = String(body.riotName || '').toLowerCase().trim(), rt = String(body.riotTag || '').toLowerCase().trim();
    // 이 커뮤니티 디스코드 연동(소환사 계정 등록) 목록에서 그 소환사 계정을 찾음
    const pr = await fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`);
    const all = (pr.ok ? await pr.json() : null) || {};
    let hit = null;
    for (const [did, p] of Object.entries(all)) {
      if (!p) continue;
      const subs = Array.isArray(p.subAccounts) ? p.subAccounts : (p.subAccounts ? Object.values(p.subAccounts) : []);
      const nameHit = rn && String(p.riotName || '').toLowerCase() === rn && String(p.riotTag || '').toLowerCase() === rt;
      if ((puuId && (p.dlPuuid === puuId || p.puuid === puuId)) || nameHit) { hit = [did, p]; break; }
      if (subs.some(sa => sa && ((puuId && sa.dlPuuid === puuId) || (rn && String(sa.name || sa.riotName || '').toLowerCase() === rn && String(sa.tag || sa.riotTag || '').toLowerCase() === rt)))) { hit = [did, p]; break; }
    }
    if (!hit) return json({ok:false,error:'디스코드 계정이 연동되지 않은 소환사예요 (디스코드 포스트의 소환사 계정 등록 필요)'});
    const [did, p] = hit;
    const rec = { riotName: p.riotName || body.riotName || '', riotTag: p.riotTag || body.riotTag || '', puuId: p.dlPuuid || puuId || '', discordName: p.discordName || p.username || '', at: Date.now(), by: session.id || 'master' };
    const w = await fetch(`${base}/${did}.json${authQ}`, { method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(rec) });
    return json({ok: w.ok, discordId: did, item: rec});
  }
  return json({ok:false,error:'알 수 없는 요청'},400);
}

async function handleDiscordLinkList(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { token, cid } = body;
  if (!token || !cid) return json({ok:false,error:'필수값 누락'},400);
  const session = getSession(token);
  if (!session || (session.role !== 'master' && session.role !== 'admin')) {
    return json({ok:false,error:'권한 없음'},403);
  }
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  const res = await fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`);
  if (!res.ok) return json({ok:false,error:'조회 실패'},500);
  const all = await res.json() || {};
  const list = [];
  for (const [did, p] of Object.entries(all)) {
    if (p && p.riotName) list.push(_profileAsLink(cid, did, p));
  }
  return json({ok:true, list});
}

// ── 업적 즉시/조건 수령 (디스코드 유저 전용) ──
// discordId + cid + puuId: discord_link 연동 확인 후 member_achievements에 기록
async function handleAchClaim(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { discordId, cid, achId, puuId, grantType, conditions, memberCnt } = body;
  if (!discordId || !cid || !achId || !puuId) return json({ok:false,error:'필수값 누락'},400);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  // 1) 연동 확인 — 이 cid 에 소환사 계정 등록이 되어 있는지 + 수령하려는 puuId 가 본인 계정인지
  const linkData = await _getSummonerProfile(env, cid, discordId, true);
  if (linkData && linkData.error) return json({ok:false,error:'연동 정보 조회 실패'},500);
  if (!linkData) return json({ok:false,error:'소환사 계정 등록이 되어 있지 않습니다'},403);
  if (linkData.dlPuuid && linkData.dlPuuid !== puuId) return json({ok:false,error:'본인 계정의 업적만 수령할 수 있습니다'},403);

  // 2) 조건 확인 (auto_condition) — 클라이언트가 보낸 memberCnt를 사용
  if (grantType === 'auto_condition' && conditions && conditions.length > 0) {
    for (const c of conditions) {
      if (c.type === 'min_games') {
        const needed = parseInt(c.value) || 0;
        const myCnt = memberCnt || 0;
        if (myCnt < needed) {
          return json({ok:false,error:`조건 미충족: 내전 판수가 부족합니다. (현재: ${myCnt}판 / 필요: ${needed}판)`},400);
        }
      }
    }
  }

  // 3) 이미 보유 확인
  const existRes = await fetch(`${dbUrl}/communities/${cid}/member_achievements/${puuId}/${achId}.json${authQ}`);
  if (existRes.ok) {
    const existing = await existRes.json();
    if (existing) return json({ok:false,error:'이미 보유한 업적입니다'},400);
  }

  // 4) member_achievements에 기록
  const grantData = { grantedAt: Date.now(), grantedBy: 'self' };
  const writeRes = await fetch(`${dbUrl}/communities/${cid}/member_achievements/${puuId}/${achId}.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'},
    body: JSON.stringify(grantData)
  });
  if (!writeRes.ok) return json({ok:false,error:'수령 기록 실패'},500);

  return json({ok:true, puuId, grantedAt: grantData.grantedAt});
}

// ── 업적 수령 신청 (관리자 승인 필요) ──
// discordId + cid + puuId: discord_link 연동 확인 후 ach_requests에 기록
async function handleAchRequest(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { discordId, cid, achId, achTitle, puuId, reqId } = body;
  if (!discordId || !cid || !achId || !puuId || !reqId) return json({ok:false,error:'필수값 누락'},400);

  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';

  // 연동 확인 (소환사 계정 등록)
  const linkData = await _getSummonerProfile(env, cid, discordId, true);
  if (linkData && linkData.error) return json({ok:false,error:'연동 정보 조회 실패'},500);
  if (!linkData) return json({ok:false,error:'소환사 계정 등록이 되어 있지 않습니다'},403);
  if (linkData.dlPuuid && linkData.dlPuuid !== puuId) return json({ok:false,error:'본인 계정의 업적만 신청할 수 있습니다'},403);

  // 이미 보유 확인
  const existRes = await fetch(`${dbUrl}/communities/${cid}/member_achievements/${puuId}/${achId}.json${authQ}`);
  if (existRes.ok) {
    const existing = await existRes.json();
    if (existing) return json({ok:false,error:'이미 보유한 업적입니다'},400);
  }

  // ach_requests에 기록
  const requestedAt = Date.now();
  const reqData = {
    achId, achTitle: achTitle || achId,
    puuId,
    discordId,
    riotName: linkData.riotName || '',
    riotTag: linkData.riotTag || '',
    requestedAt,
    status: 'pending'
  };
  const writeRes = await fetch(`${dbUrl}/communities/${cid}/ach_requests/${reqId}.json${authQ}`, {
    method: 'PUT', headers: {'Content-Type':'application/json'},
    body: JSON.stringify(reqData)
  });
  if (!writeRes.ok) return json({ok:false,error:'신청 기록 실패'},500);

  // 디스코드 알림 — 수락/거절 버튼 포함
  try {
    const notifyChannelRes = await fetch(`${dbUrl}/communities_info/${cid}.json${authQ}`);
    const commInfo = notifyChannelRes.ok ? await notifyChannelRes.json() : null;
    const channelId = (commInfo && commInfo.achNotifyChannelId) || (commInfo && commInfo.alarmChannelId);
    if (channelId && env.DISCORD_BOT_TOKEN) {
      const displayName = linkData.riotName + '#' + linkData.riotTag;
      const dtStr = new Date(requestedAt).toLocaleString('ko-KR', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
      await fetch(`https://discord.com/api/v10/channels/${channelId}/messages`, {
        method: 'POST',
        headers: { 'Authorization': `Bot ${env.DISCORD_BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          embeds: [{
            color: 0xF59E0B,
            title: '🏆 업적 수령 신청',
            fields: [
              { name: '업적', value: '**' + (achTitle || achId) + '**', inline: true },
              { name: '신청자', value: displayName, inline: true },
              { name: '신청 시각', value: dtStr, inline: false },
            ],
            footer: { text: 'reqId: ' + reqId }
          }],
          components: [{
            type: 1,
            components: [
              { type: 2, style: 3, label: '✅ 수락', custom_id: 'ach_approve__' + cid + '__' + reqId },
              { type: 2, style: 4, label: '❌ 거절', custom_id: 'ach_reject__' + cid + '__' + reqId }
            ]
          }]
        })
      });
    }
  } catch(e) { console.error('[ach-request] discord notify error:', e.message); }

  return json({ok:true, puuId, reqId});
}

// ── 솔로랭크 판수 통계 저장 ──
// Firebase 경로: communities/{communityId}/solo_rank_stats/{puuId} = { games, wins, losses, tier, division, lp, updatedAt }
async function handleSoloRankStatsWrite(request, env) {
  let body; try { body = await request.json(); } catch(e) { return json({ok:false,error:'bad request: '+e.message},400); }
  const { communityId, data } = body;
  if (!communityId || !data) return json({ok:false,error:'필수값 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  if (!dbUrl) return json({ok:false,error:'FB_DATABASE_URL 환경변수 없음'},500);
  const authQ = secret ? '?auth='+secret : '';
  try {
    const entries = Object.entries(data);
    // 한 번에 PATCH로 저장 (subrequest 수 줄이기)
    const res = await fetch(`${dbUrl}/communities/${communityId}/solo_rank_stats.json${authQ}`, {
      method: 'PATCH',
      headers: {'Content-Type':'application/json'},
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const errText = await res.text();
      return json({ok:false,error:'Firebase 저장 실패: '+errText},500);
    }
    return json({ ok: true, count: entries.length });
  } catch(e) {
    return json({ok:false,error:'저장 오류: '+e.message},500);
  }
}

// ── 솔로랭크 판수 통계 읽기 ──
async function handleSoloRankStatsRead(request, env) {
  let body; try { body = await request.json(); } catch { return json({ok:false,error:'bad request'},400); }
  const { communityId } = body;
  if (!communityId) return json({ok:false,error:'communityId 없음'},400);
  const dbUrl = env.FB_DATABASE_URL, secret = env.FB_DB_SECRET;
  const authQ = secret ? '?auth='+secret : '';
  try {
    const res = await fetch(`${dbUrl}/communities/${communityId}/solo_rank_stats.json${authQ}`);
    if (!res.ok) return json({ok:false,error:'읽기 실패'},500);
    const data = await res.json();
    return json({ ok: true, data: data || {} });
  } catch(e) {
    return json({ok:false,error:e.message},500);
  }
}

// ══ VIP 룸 화면 코드 (권한 확인 뒤 vip-code 로만 내려가요 · doom.html 에 없어요) ══
const VIP_ROOM_JS = "var $ = H[\"$\"], CID = H[\"CID\"], DEMO = H[\"DEMO\"], LANES = H[\"LANES\"], S = H[\"S\"], api = H[\"api\"], canVip = H[\"canVip\"], esc = H[\"esc\"], fmtAt = H[\"fmtAt\"], stOf = H[\"stOf\"], toast = H[\"toast\"], vrLockHtml = H[\"vrLockHtml\"], vsLogo = H[\"vsLogo\"];\n  // ══ VIP 룸: 마스터 관리자 + 마스터가 권한을 준 디스코드 계정만 ══\n  //   내전 학습 데이터(GitHub model: latest.json · 커뮤니티 players.json · champions.json) + 딥롤 솔랭 챔피언 통계로\n  //   상대 팀 스카우팅 · 라인별 맞대결 · 카운터/연습 챔피언 추천 · 밴 추천 · 작전 메모(상대 팀별 저장)\n  var VR = { doom: null, our: '', opp: '', lab: null, labErr: '', labBusy: false, dd: null, solo: {}, soloBusy: false, memos: null, vips: null, pool: null, memoDirty: false };\n  var VR_BASE = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/model/';\n  var VR_L = { top: 'TOP', jg: 'JUNGLE', mid: 'MIDDLE', bot: 'BOTTOM', sup: 'UTILITY' };\n  var VR_DL = { top: 'Top', jg: 'Jungle', mid: 'Middle', bot: 'Bot', sup: 'Supporter' };\n  var VR_KO = { top: '탑', jg: '정글', mid: '미드', bot: '원딜', sup: '서폿' };\n  var VR_PART = { elo: '내전 레이팅', role_elo: '라인 레이팅', wr: '승률', role_wr: '라인 승률', form: '최근 폼', ai: 'AI 평가', lane_ai: '라인 AI 평가', kda: 'KDA', kp: '킬 관여', cspm: 'CS 수급', dpm: '딜량', gpm: '골드 수급', dtpm: '받아내는 피해', vision: '시야 장악', vspm: '시야 점수', dmg_share: '팀 내 딜 비중', gold_share: '골드 비중', early_death: '초반 생존', solo_kill: '솔로킬', obj: '오브젝트 관여', ccpm: 'CC 기여', dead_pct: '생존 시간' };\n  var VR_SKIP = { games: 1, role_share: 1, gold_share: 1 };\n  function vrKey(n, t) { return (String(n || '') + '#' + String(t || '')).toLowerCase().replace(/\\s+/g, ''); }\n  function vrLs(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('doom_vr_' + k) || 'null'); localStorage.setItem('doom_vr_' + k, JSON.stringify(v)); } catch (e) { return null; } }\n  function vrTeams() { return (S.teams || []).filter(function (t) { return stOf(t) === 'approved'; }); }\n  // ── 데이터 불러오기 ──\n  async function vrLoadLab() {\n    if (VR.lab || VR.labBusy) return; VR.labBusy = true; VR.labErr = '';\n    try {\n      var bust = Math.floor(Date.now() / 3600000);\n      var model = await (await fetch(VR_BASE + 'latest.json?t=' + bust)).json();\n      var com = (model.communities || []).find(function (c) { return c.cid === CID; }) || (DEMO ? (model.communities || [])[0] : null);\n      var pf = com ? com.file : (model.players_file || 'players.json');\n      var rs = await Promise.all([fetch(VR_BASE + pf + '?v=' + encodeURIComponent(model.version || bust)).then(function (r) { if (!r.ok) throw new Error('선수 데이터 ' + r.status); return r.json(); }),\n        fetch(VR_BASE + (model.champions_file || 'champions.json') + '?v=' + encodeURIComponent(model.version || bust)).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),\n        vrLoadDD()]);\n      var P = rs[0].players || rs[0], byKey = {}, byPuu = {};\n      Object.keys(P).forEach(function (k) { var p = P[k]; if (!p) return; p._k = k; byKey[vrKey.apply(null, String(p.name || k).split('#'))] = p; if (p.puuid) byPuu[p.puuid] = p; });\n      VR.lab = { model: model, com: com, P: P, byKey: byKey, byPuu: byPuu, champs: rs[1] || { champs: {}, vs: {} } };\n    } catch (e) { VR.labErr = e.message || '불러오지 못했어요'; }\n    VR.labBusy = false;\n    if (S.tab === 'vip') vrRender();\n  }\n  async function vrLoadDD() {\n    if (VR.dd) return VR.dd;\n    var ver = '15.1.1';\n    try { var vs = await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json(); if (vs && vs[0]) ver = vs[0]; } catch (e) {}\n    var byKey = {}, byId = {};\n    try { var cj = await (await fetch('https://ddragon.leagueoflegends.com/cdn/' + ver + '/data/ko_KR/champion.json')).json(); Object.keys(cj.data || {}).forEach(function (id) { var c = cj.data[id]; byKey[String(c.key)] = id; byId[id] = c.name; }); } catch (e) {}\n    VR.dd = { ver: ver, byKey: byKey, byId: byId }; return VR.dd;\n  }\n  // 딥롤 솔랭 챔피언 통계 (이번 시즌 · 라인별) — stats 대진 분석과 같은 방법\n  async function vrSoloOne(puu) {\n    if (!puu) return;\n    try {\n      var r = await fetch('https://b2c-api-cdn.deeplol.gg/summoner/champion-stat?puu_id=' + encodeURIComponent(puu) + '&season=27&platform_id=KR');\n      if (!r.ok) throw 0;\n      var j = await r.json(), tot = j && j.counter_champion_stats && j.counter_champion_stats.total && j.counter_champion_stats.total.enemy_champion_stats;\n      if (!tot) throw 0;\n      var out = {};\n      Object.keys(VR_DL).forEach(function (l) {\n        var mp = {};\n        (tot[VR_DL[l]] || []).forEach(function (row) { if (row.champion_id && (row.games || 0) > 0) { var k = String(row.champion_id); mp[k] = mp[k] || { cid: k, g: 0, w: 0 }; mp[k].g += row.games || 0; mp[k].w += row.wins || 0; } });\n        out[l] = Object.keys(mp).map(function (k) { return mp[k]; }).sort(function (a, b) { return b.g - a.g; });\n      });\n      VR.solo[puu] = out;\n    } catch (e) { VR.solo[puu] = null; }\n  }\n  async function vrLoadSolo(force) {\n    var ms = [vrTeam(VR.our), vrTeam(VR.opp)].filter(Boolean).reduce(function (a, t) { return a.concat(LANES.map(function (l) { return (t.members || {})[l]; }).filter(Boolean)); }, []);\n    if (force) ms.forEach(function (m) { if (m.dlPuuid) delete VR.solo[m.dlPuuid]; });\n    var todo = ms.filter(function (m) { return m.dlPuuid && VR.solo[m.dlPuuid] === undefined; });\n    if (!todo.length) return;\n    todo.forEach(function (m) { VR.solo[m.dlPuuid] = 'loading'; });\n    VR.soloBusy = true; setTimeout(vrRender, 0);\n    for (var i = 0; i < todo.length; i += 5) await Promise.all(todo.slice(i, i + 5).map(function (m) { return vrSoloOne(m.dlPuuid); }));\n    VR.soloBusy = false; if (S.tab === 'vip') vrRender();\n  }\n  async function vrLoadMemos() { try { var j = await api('vip-memo', { doomId: S.doom.id }); VR.memos = j.memos || {}; } catch (e) { VR.memos = VR.memos || {}; } if (S.tab === 'vip' && !VR.memoDirty) vrRender(); }\n  // ── 계산 ──\n  function vrTeam(id) { return id ? vrTeams().find(function (t) { return t.id === id; }) : null; }\n  function vrPlayer(m, lane, idx) {\n    var L = VR.lab; if (!L || !m) return null;\n    var p = (m.dlPuuid && L.byPuu[m.dlPuuid]) || L.byKey[vrKey(m.name, m.tag)] || null;\n    if (!p && DEMO) {   // 체험: 이름이 가짜라 내전 기록이 많은 선수를 순서대로 붙여요\n      if (!L.demoList) L.demoList = Object.keys(L.P).map(function (k) { return L.P[k]; }).filter(function (x) { return (x.custom_games || 0) > 60; }).sort(function (a, b) { return b.custom_games - a.custom_games; });\n      var want = VR_L[lane], pool = L.demoList.filter(function (x) { return x.main_role === want; });\n      p = pool[idx % Math.max(1, pool.length)] || null;\n    }\n    return p;\n  }\n  function vrSm(w, g, k) { k = k || 3; return (w + k) / (g + 2 * k); }\n  function vrCustomPool(p, lane) {\n    if (!p || !p.champs) return [];\n    var L = VR_L[lane], xs = p.champs.filter(function (c) { return c[6] === L; });\n    if (xs.length < 2) xs = p.champs.slice();\n    return xs.map(function (c) { return { id: c[0], g: c[1] || 0, w: c[2] || 0, kda: ((c[3] || 0) + (c[5] || 0)) / Math.max(1, c[4] || 0) }; }).sort(function (a, b) { return b.g - a.g; });\n  }\n  function vrSoloPool(m, lane) {\n    var s = m && m.dlPuuid ? VR.solo[m.dlPuuid] : null; if (!s || s === 'loading') return null;\n    var dd = VR.dd || { byKey: {} };\n    var xs = (s[lane] || []); if (xs.reduce(function (a, x) { return a + x.g; }, 0) < 5) { var all = {}; Object.keys(s).forEach(function (l) { (s[l] || []).forEach(function (x) { all[x.cid] = all[x.cid] || { cid: x.cid, g: 0, w: 0 }; all[x.cid].g += x.g; all[x.cid].w += x.w; }); }); xs = Object.keys(all).map(function (k) { return all[k]; }).sort(function (a, b) { return b.g - a.g; }); }\n    return xs.map(function (x) { return { id: dd.byKey[x.cid] || ('#' + x.cid), g: x.g, w: x.w }; }).filter(function (x) { return x.id.charAt(0) !== '#'; });\n  }\n  // 한 선수의 무서운 챔피언 (내전 기록에 가중치 2배 · 승률 보정)\n  function vrThreats(m, p, lane) {\n    var mp = {};\n    vrCustomPool(p, lane).forEach(function (c) { mp[c.id] = mp[c.id] || { id: c.id, cg: 0, cw: 0, sg: 0, sw: 0 }; mp[c.id].cg += c.g; mp[c.id].cw += c.w; });\n    (vrSoloPool(m, lane) || []).forEach(function (c) { mp[c.id] = mp[c.id] || { id: c.id, cg: 0, cw: 0, sg: 0, sw: 0 }; mp[c.id].sg += c.g; mp[c.id].sw += c.w; });\n    return Object.keys(mp).map(function (k) {\n      var x = mp[k], g = x.cg * 2 + x.sg, w = x.cw * 2 + x.sw;\n      x.t = Math.log(1 + g) * (vrSm(w, g, 4) - 0.38); x.g = x.cg + x.sg; return x;\n    }).filter(function (x) { return x.g >= 2; }).sort(function (a, b) { return b.t - a.t; });\n  }\n  function vrParts(p, lane) {\n    var r = p && p.roles && p.roles[VR_L[lane]]; if (!r || !r.parts) return { good: [], bad: [] };\n    var xs = Object.keys(r.parts).filter(function (k) { return !VR_SKIP[k] && VR_PART[k]; }).map(function (k) { return { k: k, v: r.parts[k] }; });\n    return { good: xs.filter(function (x) { return x.v > 0.04; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 3), bad: xs.filter(function (x) { return x.v < -0.04; }).sort(function (a, b) { return a.v - b.v; }).slice(0, 3) };\n  }\n  function vrScore(p, lane) { var r = p && p.roles && p.roles[VR_L[lane]]; return r && typeof r.score === 'number' ? r.score : null; }\n  function vrForm(p) { var r = (p && p.recent) || []; r = r.slice(0, 10); return { n: r.length, w: r.filter(function (x) { return x[3]; }).length, list: r }; }\n  // 라인 상대 챔피언들에 강한 챔피언 (champions.json vs: [내 챔프, 상대 챔프, 판수, 내 승수])\n  function vrCounters(lane, enemies, ourPool) {\n    var V = (VR.lab && VR.lab.champs.vs && VR.lab.champs.vs[VR_L[lane]]) || [], agg = {};\n    var wsum = enemies.reduce(function (a, e) { return a + e.wt; }, 0) || 1;\n    enemies.forEach(function (e) {\n      V.forEach(function (r) {\n        if (r[1] !== e.id || (r[2] || 0) < 6) return;\n        var a = agg[r[0]] = agg[r[0]] || { id: r[0], s: 0, wt: 0, g: 0, vs: [] };\n        var wr = vrSm(r[3] || 0, r[2], 3);\n        a.s += wr * e.wt; a.wt += e.wt; a.g += r[2]; a.vs.push({ e: e.id, g: r[2], wr: (r[3] || 0) / r[2] });\n      });\n    });\n    var own = {}; (ourPool || []).forEach(function (c) { own[c.id] = c; });\n    return Object.keys(agg).map(function (k) { var a = agg[k]; a.wr = a.s / a.wt; a.cov = a.wt / wsum; a.sc = (a.wr - 0.5) * (0.5 + a.cov); a.own = own[k] || null; return a; })\n      .filter(function (a) { return a.wr > 0.52; }).sort(function (a, b) { return b.sc - a.sc; });\n  }\n  function vrAvoid(lane, enemies, ourPool) {\n    var V = (VR.lab && VR.lab.champs.vs && VR.lab.champs.vs[VR_L[lane]]) || [], out = [];\n    (ourPool || []).slice(0, 6).forEach(function (c) {\n      var bad = enemies.map(function (e) { var r = V.find(function (x) { return x[0] === c.id && x[1] === e.id; }); return r && r[2] >= 6 ? { e: e.id, g: r[2], wr: (r[3] || 0) / r[2] } : null; }).filter(function (x) { return x && x.wr < 0.45; });\n      if (bad.length) out.push({ id: c.id, bad: bad });\n    });\n    return out;\n  }\n  function vrH2H(p, q) { if (!p || !q || !p.vs) return null; var k = vrKey.apply(null, String(q.name || q._k).split('#')); var r = p.vs.find(function (x) { return vrKey.apply(null, String(x[0]).split('#')) === k; }); return r ? { g: r[1], w: r[2] } : null; }\n  function vrDuos(rows) {\n    var out = [];\n    rows.forEach(function (a, i) { rows.forEach(function (b, j) { if (j <= i || !a.p || !b.p || !a.p.duo) return; var k = vrKey.apply(null, String(b.p.name || b.p._k).split('#')); var r = a.p.duo.find(function (x) { return vrKey.apply(null, String(x[0]).split('#')) === k; }); if (r && r[1] >= 3) out.push({ a: a, b: b, g: r[1], w: r[2] }); }); });\n    return out.sort(function (x, y) { return y.g - x.g; });\n  }\n  function vrRows(t) { return LANES.map(function (l, i) { var m = (t.members || {})[l] || null; return { lane: l, m: m, p: vrPlayer(m, l, i + (t.id === VR.opp ? 5 : 0)) }; }); }\n  // ── 그리기 ──\n  function vrIcon(id, cls) { var dd = VR.dd; return '<img class=\"vr-ci ' + (cls || '') + '\" src=\"https://ddragon.leagueoflegends.com/cdn/' + (dd ? dd.ver : '15.1.1') + '/img/champion/' + esc(id) + '.png\" alt=\"\" loading=\"lazy\" onerror=\"this.style.visibility=\\'hidden\\'\">'; }\n  function vrCn(id) { return (VR.dd && VR.dd.byId[id]) || id; }\n  function vrPct(w, g) { return g ? Math.round(w / g * 100) : 0; }\n  function vrWrCls(w, g) { var r = g ? w / g : .5; return r >= .58 ? 'hi' : r <= .45 ? 'lo' : ''; }\n  function vrChamp(c, sub) { return '<span class=\"vr-ch\" title=\"' + esc(vrCn(c.id)) + '\">' + vrIcon(c.id) + '<b>' + esc(vrCn(c.id)) + '</b><small class=\"' + vrWrCls(c.w, c.g) + '\">' + (sub != null ? sub : c.g + '판 · ' + vrPct(c.w, c.g) + '%') + '</small></span>'; }\n  function vrReport(row, side) {\n    var m = row.m, p = row.p, lane = row.lane;\n    if (!m) return '<div class=\"vr-rep empty\"><span class=\"vr-ln\">' + VR_KO[lane] + '</span><div class=\"note\">빈 자리</div></div>';\n    var pr = vrParts(p, lane), fm = vrForm(p), cp = vrCustomPool(p, lane).slice(0, 5), sp = vrSoloPool(m, lane), sc = vrScore(p, lane);\n    var solo = !m.dlPuuid ? '<div class=\"vr-none\">딥롤 계정이 연결되지 않았어요</div>' : VR.solo[m.dlPuuid] === 'loading' || VR.solo[m.dlPuuid] === undefined ? '<div class=\"vr-none\">솔랭 기록 불러오는 중…</div>' : !sp ? '<div class=\"vr-none\">솔랭 기록을 불러오지 못했어요</div>' : !sp.length ? '<div class=\"vr-none\">이번 시즌 솔랭 기록이 없어요</div>' : '<div class=\"vr-chs\">' + sp.slice(0, 5).map(function (c) { return vrChamp(c); }).join('') + '</div>';\n    return '<div class=\"vr-rep ' + side + '\"><div class=\"vr-rh\"><span class=\"vr-ln\">' + VR_KO[lane] + '</span><div class=\"vr-who\"><b>' + esc(m.name) + '</b><small>#' + esc(m.tag || '') + (m.tier ? ' · ' + esc(m.tier) : '') + '</small></div>' +\n      (p ? '<div class=\"vr-elo\"><b>' + Math.round(p.custom_elo || 0) + '</b><small>내전 레이팅</small></div>' : '') + '</div>' +\n      (p ? '<div class=\"vr-kv\"><span><small>내전</small><b>' + (p.custom_games || 0) + '판 · ' + vrPct(p.custom_wins || 0, p.custom_games || 0) + '%</b></span><span><small>' + VR_KO[lane] + ' 전력</small><b class=\"' + (sc > 0.3 ? 'up' : sc < -0.3 ? 'down' : '') + '\">' + (sc == null ? '—' : (sc > 0 ? '+' : '') + sc.toFixed(2)) + '</b></span><span><small>최근 ' + fm.n + '판</small><b>' + fm.w + '승 ' + (fm.n - fm.w) + '패</b></span></div>' +\n        '<div class=\"vr-form\">' + fm.list.map(function (x) { return '<i class=\"' + (x[3] ? 'w' : 'l') + '\" title=\"' + esc(vrCn(x[2])) + ' ' + x[4] + '/' + x[5] + '/' + x[6] + '\"></i>'; }).join('') + '</div>' +\n        '<div class=\"vr-sw\">' + pr.good.map(function (x) { return '<span class=\"g\">▲ ' + VR_PART[x.k] + '</span>'; }).join('') + pr.bad.map(function (x) { return '<span class=\"b\">▼ ' + VR_PART[x.k] + '</span>'; }).join('') + (!pr.good.length && !pr.bad.length ? '<span class=\"n\">뚜렷한 강점 · 약점이 없어요</span>' : '') + '</div>'\n        : '<div class=\"vr-none\">내전 학습 데이터에 없는 선수예요 (내전 기록이 적거나 닉네임이 바뀌었어요)</div>') +\n      '<div class=\"vr-sub\">🛡️ 내전 주력</div>' + (cp.length ? '<div class=\"vr-chs\">' + cp.map(function (c) { return vrChamp(c); }).join('') + '</div>' : '<div class=\"vr-none\">내전 챔피언 기록이 없어요</div>') +\n      '<div class=\"vr-sub\">⚔️ 솔랭 주력 <span>이번 시즌</span></div>' + solo + '</div>';\n  }\n  function vrRecs(o, e) {\n    var lane = o.lane, eth = e.m ? vrThreats(e.m, e.p, lane).slice(0, 3) : [];\n    var ourPool = (function () { var mp = {}; vrCustomPool(o.p, lane).forEach(function (c) { mp[c.id] = { id: c.id, g: c.g, w: c.w }; }); (vrSoloPool(o.m, lane) || []).forEach(function (c) { if (mp[c.id]) { mp[c.id].g += c.g; mp[c.id].w += c.w; } else mp[c.id] = { id: c.id, g: c.g, w: c.w }; }); return Object.keys(mp).map(function (k) { return mp[k]; }).sort(function (a, b) { return b.g - a.g; }); })();\n    var tot = eth.reduce(function (a, x) { return a + x.g; }, 0) || 1;\n    var cnt = eth.length ? vrCounters(lane, eth.map(function (x) { return { id: x.id, wt: x.g / tot }; }), ourPool) : [];\n    return { eth: eth, ourPool: ourPool, weap: cnt.filter(function (c) { return c.own; }).slice(0, 3), prac: cnt.filter(function (c) { return !c.own; }).slice(0, 3),\n      avoid: eth.length ? vrAvoid(lane, eth.map(function (x) { return { id: x.id }; }), ourPool).slice(0, 2) : [] };\n  }\n  function vrLaneRow(o, e) {\n    var lane = o.lane, so = vrScore(o.p, lane), se = vrScore(e.p, lane), d = (so || 0) - (se || 0), known = so != null && se != null;\n    var R = vrRecs(o, e), eth = R.eth, weap = R.weap, prac = R.prac, avoid = R.avoid;\n    var h2h = vrH2H(o.p, e.p);\n    var pct = known ? Math.max(8, Math.min(92, 50 + d * 10)) : 50;\n    var vd = !known ? ['', '데이터 부족'] : d > 0.25 ? ['up', '우세 +' + d.toFixed(1)] : d < -0.25 ? ['down', '열세 ' + d.toFixed(1)] : ['', '비슷'];\n    var who = function (r, sc, side) {\n      if (!r.m) return '<div class=\"vr-lpl ' + side + '\"><b class=\"vr-dim\">빈 자리</b></div>';\n      return '<div class=\"vr-lpl ' + side + '\"><b>' + esc(r.m.name) + '</b><small>' + (r.m.tier ? esc(r.m.tier) + ' · ' : '') + VR_KO[lane] + ' 전력 ' + (sc == null ? '—' : '<em class=\"' + (sc > 0.3 ? 'up' : sc < -0.3 ? 'down' : '') + '\">' + (sc > 0 ? '+' : '') + sc.toFixed(2) + '</em>') + '</small></div>';\n    };\n    var row = function (id, val, wr, cls) {\n      return '<div class=\"vr-row ' + (cls || '') + '\">' + vrIcon(id) + '<b>' + esc(vrCn(id)) + '</b><span class=\"vr-rv\">' + val + '</span><i class=\"vr-mini\"><u style=\"width:' + Math.round(Math.max(0, Math.min(1, wr)) * 100) + '%\"></u></i></div>';\n    };\n    var col = function (cls, title, sub, rows, empty) { return '<div class=\"vr-col ' + cls + '\"><div class=\"vr-ct\">' + title + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (rows.length ? rows.join('') : '<div class=\"vr-none\">' + empty + '</div>') + '</div>'; };\n    var cRow = function (c) { return row(c.id, '상대 주력에게 <b>' + Math.round(c.wr * 100) + '%</b>', c.wr, c.wr >= 0.56 ? 'hi' : ''); };\n    return '<div class=\"vr-lane\">' +\n      '<div class=\"vr-lt\">' + who(o, so, 'a') + '<div class=\"vr-lc\"><span class=\"vr-ln\">' + VR_KO[lane] + '</span><span class=\"vr-vd ' + vd[0] + '\">' + vd[1] + '</span></div>' + who(e, se, 'b') + '</div>' +\n      '<div class=\"vr-bar\"><i style=\"width:' + pct + '%\"></i><em></em></div>' +\n      (h2h ? '<div class=\"vr-h2h\">🤺 내전 맞대결 <b>' + h2h.g + '판 ' + h2h.w + '승 ' + (h2h.g - h2h.w) + '패</b> <span>(' + esc(o.m.name) + ' 기준)</span></div>' : '') +\n      '<div class=\"vr-lb\">' +\n        col('thr', '🎯 상대 주력', esc(e.m ? e.m.name : ''), eth.map(function (x) { var w = x.cw + x.sw; return row(x.id, x.g + '판 · <b>' + vrPct(w, x.g) + '%</b>', x.g ? w / x.g : 0, vrWrCls(w, x.g)); }), '기록이 없어요') +\n        col('wpn', '🗡️ 바로 쓸 무기', '이미 하는 챔피언', weap.map(cRow), '챔프 폭 안에 뚜렷한 카운터가 없어요') +\n        col('prc', '📚 연습 추천', '새로 익히면 좋은 챔피언', prac.map(cRow), '추천할 만큼 기록이 없어요') +\n      '</div>' +\n      (avoid.length ? '<div class=\"vr-avoid\"><b>⚠️ 피하면 좋은 픽</b>' + avoid.map(function (a) { return '<span>' + vrIcon(a.id) + '<b>' + esc(vrCn(a.id)) + '</b><small>' + a.bad.map(function (x) { return esc(vrCn(x.e)) + '에게 ' + Math.round(x.wr * 100) + '%'; }).join(' · ') + '</small></span>'; }).join('') + '</div>' : '') +\n    '</div>';\n  }\n  function vrInsights(our, opp, prob) {\n    var xs = [];\n    var diffs = LANES.map(function (l, i) { return { l: l, d: (vrScore(our[i].p, l) || 0) - (vrScore(opp[i].p, l) || 0), ok: vrScore(our[i].p, l) != null && vrScore(opp[i].p, l) != null }; }).filter(function (x) { return x.ok; });\n    var best = diffs.slice().sort(function (a, b) { return b.d - a.d; })[0], worst = diffs.slice().sort(function (a, b) { return a.d - b.d; })[0];\n    if (best && best.d > 0.3) xs.push('💪 <b>' + VR_KO[best.l] + '</b>에서 가장 앞서요 (+' + best.d.toFixed(1) + ') — 이 라인을 키우는 운영이 좋아요');\n    if (worst && worst.d < -0.3) xs.push('🧯 <b>' + VR_KO[worst.l] + '</b>가 가장 불리해요 (' + worst.d.toFixed(1) + ') — 정글 개입 · 안정적인 픽으로 버티기');\n    opp.forEach(function (r) { if (!r.p) return; var f = vrForm(r.p); if (f.n >= 6 && f.w / f.n >= 0.7) xs.push('🔥 상대 ' + VR_KO[r.lane] + ' <b>' + esc(r.m.name) + '</b> 최근 ' + f.n + '판 ' + f.w + '승 — 폼이 좋아요'); else if (f.n >= 6 && f.w / f.n <= 0.3) xs.push('🥶 상대 ' + VR_KO[r.lane] + ' <b>' + esc(r.m.name) + '</b> 최근 ' + f.n + '판 ' + f.w + '승 — 흔들리는 중'); });\n    opp.forEach(function (r) { if (!r.m) return; var t = vrThreats(r.m, r.p, r.lane)[0]; if (t && t.g >= 8 && vrSm(t.cw * 2 + t.sw, t.cg * 2 + t.sg, 4) >= 0.58) xs.push('🎯 상대 ' + VR_KO[r.lane] + ' <b>' + esc(r.m.name) + '</b>의 <b>' + esc(vrCn(t.id)) + '</b> (' + t.g + '판 · ' + vrPct(t.cw + t.sw, t.g) + '%) — 밴 1순위 후보'); });\n    var du = vrDuos(opp)[0]; if (du) xs.push('🤝 상대 <b>' + esc(du.a.m.name) + '</b>·<b>' + esc(du.b.m.name) + '</b>는 내전에서 같은 팀으로 ' + du.g + '판 ' + du.w + '승 — 호흡이 맞는 조합');\n    if (prob != null) xs.unshift(prob >= 0.55 ? '📈 내전 학습 모델은 우리 팀을 <b>유리</b>하게 봐요' : prob <= 0.45 ? '📉 내전 학습 모델은 상대 팀을 <b>유리</b>하게 봐요 — 밴픽으로 뒤집어 봐요' : '⚖️ 내전 학습 모델은 <b>박빙</b>으로 봐요');\n    return xs.slice(0, 7);\n  }\n  function vrBans(opp) {\n    var all = [];\n    opp.forEach(function (r) { if (!r.m) return; vrThreats(r.m, r.p, r.lane).slice(0, 4).forEach(function (t) { all.push({ id: t.id, t: t.t, g: t.g, w: t.cw + t.sw, who: r.m.name, lane: r.lane }); }); });\n    var seen = {}; return all.sort(function (a, b) { return b.t - a.t; }).filter(function (x) { if (seen[x.id]) return false; seen[x.id] = 1; return true; }).slice(0, 8);\n  }\n  function vrBansAll(opp) {   // 밴 추천 후보 전부 (라이브 추천용 · 상대 선수마다 6개까지)\n    var all = [];\n    opp.forEach(function (r) { if (!r.m) return; vrThreats(r.m, r.p, r.lane).slice(0, 6).forEach(function (t) { all.push({ id: t.id, t: t.t, g: t.g, w: t.cw + t.sw, who: r.m.name, lane: r.lane }); }); });\n    var seen = {}; return all.sort(function (a, b) { return b.t - a.t; }).filter(function (x) { if (seen[x.id]) return false; seen[x.id] = 1; return true; });\n  }\n  function vrVipAdmin() {\n    if (!S.isMaster) return '';\n    var vs = VR.vips;\n    return '<details class=\"vr-card vr-adm\"' + (vs && !vs.length ? ' open' : '') + '><summary>🔑 VIP 권한 관리 <span>마스터 전용 · ' + (vs ? vs.length + '명' : '…') + '</span></summary>' +\n      '<div class=\"vr-vips\">' + (vs ? (vs.length ? vs.map(function (v) { return '<span class=\"vr-vip\" title=\"디스코드 ID ' + esc(v.did) + '\">' + esc(v.name || ('ID ' + v.did)) + (v.name ? '<small>' + esc(String(v.did).slice(-4)) + '</small>' : '') + '<button type=\"button\" onclick=\"vrVip(\\'' + esc(v.did) + '\\',\\'\\',0)\" title=\"권한 빼기\">✕</button></span>'; }).join('') : '<span class=\"vr-none\">아직 VIP가 없어요</span>') : '<span class=\"vr-none\">불러오는 중…</span>') + '</div>' +\n      '<input class=\"in\" id=\"vr-q\" placeholder=\"소환사 이름 · 디스코드 이름 검색, 또는 디스코드 사용자 ID 입력\" oninput=\"vrSearch(this.value)\" autocomplete=\"off\"><div class=\"vr-hint\">디스코드 사용자 ID: 디스코드 설정 → 고급 → 개발자 모드를 켜고, 프로필을 우클릭(길게 누르기) → \"사용자 ID 복사\"</div><div id=\"vr-res\" class=\"vr-res\"></div></details>';\n  }\n  function vrRender() {\n    var p = $('panel'); if (!p || S.tab !== 'vip') return;\n    // 다시 그려도 쓰던 메모 · 검색어 · 펼친 칸은 그대로\n    var ta = $('vr-memo'), tv = ta && VR.memoDirty ? ta.value : null, tf = ta && document.activeElement === ta, q = $('vr-q'), qv = q ? q.value : '', qf = q && document.activeElement === q, op = {};\n    document.querySelectorAll('.vr details').forEach(function (d) { op[d.className] = d.open; });\n    var y = window.scrollY; p.innerHTML = vipHtml();\n    document.querySelectorAll('.vr details').forEach(function (d) { if (op[d.className] !== undefined) d.open = op[d.className]; });\n    if (tv != null) { var t2 = $('vr-memo'); if (t2) { t2.value = tv; if (tf) t2.focus(); } }\n    var q2 = $('vr-q'); if (q2 && qv) { q2.value = qv; vrSearch(qv); if (qf) q2.focus(); }\n    window.scrollTo(0, y);\n  }\n  function vipHtml() {\n    if (!canVip()) return vrLockHtml();\n    if (VR.doom !== S.doom.id) { VR.doom = S.doom.id; VR.memos = null; VR.vips = null; var sv = vrLs(S.doom.id) || {}; VR.our = sv.our || ''; VR.opp = sv.opp || ''; }\n    if (!VR.lab && !VR.labBusy && !VR.labErr) vrLoadLab();\n    if (VR.memos === null) { VR.memos = {}; vrLoadMemos(); }\n    if (S.isMaster && VR.vips === null) { VR.vips = undefined; api('vip-list', { doomId: S.doom.id }).then(function (j) { VR.vips = j.vips || []; vrRender(); }).catch(function () { VR.vips = []; }); }\n    var ts = vrTeams(), opt = function (cur, other) { return '<option value=\"\">팀 고르기</option>' + ts.map(function (t) { return '<option value=\"' + esc(t.id) + '\"' + (t.id === cur ? ' selected' : '') + (t.id === other ? ' disabled' : '') + '>' + esc(t.name) + '</option>'; }).join(''); };\n    var h = '<div class=\"vr\">' + '<div class=\"vr-hero\"><div class=\"vr-crown\">👑</div><div><h2>VIP 룸</h2><p>내전 학습 데이터로 상대 팀을 분석하고 멸망전 무기를 챙겨요</p></div>' +\n      (VR.lab ? '<span class=\"vr-ver\">학습 ' + esc(String(VR.lab.model.version || '').slice(0, 8).replace(/(\\d{4})(\\d{2})(\\d{2})/, '$1.$2.$3')) + ' · ' + (VR.lab.com ? esc(VR.lab.com.name) + ' ' + VR.lab.com.games : VR.lab.model.games) + '경기</span>' : '') + '</div>' +\n      vrVipAdmin() +\n      '<div class=\"vr-card vr-pick\"><label><small>우리 팀</small><select class=\"in\" onchange=\"vrSet(\\'our\\',this.value)\">' + opt(VR.our, VR.opp) + '</select></label>' +\n      '<button type=\"button\" class=\"vr-swap\" onclick=\"vrSwap()\" title=\"바꾸기\">⇄</button>' +\n      '<label><small>상대 팀</small><select class=\"in\" onchange=\"vrSet(\\'opp\\',this.value)\">' + opt(VR.opp, VR.our) + '</select></label></div>';\n    var to = vrTeam(VR.our), te = vrTeam(VR.opp);\n    if (VR.labErr) return h + '<div class=\"empty\"><b>내전 학습 데이터를 불러오지 못했어요</b>' + esc(VR.labErr) + '<br><button class=\"btn sm\" onclick=\"vrRetry()\">다시 시도</button></div></div>';\n    if (!VR.lab) return h + '<div class=\"empty\"><b>내전 학습 데이터 불러오는 중…</b>처음 한 번은 조금 걸려요</div></div>';\n    if (!to || !te) return h + '<div class=\"empty\"><b>우리 팀과 상대 팀을 골라 주세요</b>고른 팀은 이 기기에 기억해 둬요</div></div>';\n    vrLoadSolo(false);\n    var our = vrRows(to), opp = vrRows(te);\n    var sa = 0, sb = 0, miss = 0; LANES.forEach(function (l, i) { var a = vrScore(our[i].p, l), b = vrScore(opp[i].p, l); if (a == null || b == null) miss++; sa += a || 0; sb += b || 0; });\n    var prob = 1 / (1 + Math.exp(-(sa - sb) / 5)), pc = Math.round(prob * 100);\n    var bans = vrBans(opp), memo = (VR.memos || {})[te.id] || {}, mb = memo.bans || [];\n    h += '<div class=\"vr-card vr-sum\" style=\"--ca:' + esc(to.color || '#4FA8FF') + ';--cb:' + esc(te.color || '#FF5A6A') + '\"><div class=\"vr-st\"><div class=\"vr-tm\">' + vsLogo(to.id) + '<b>' + esc(to.name) + '</b></div>' +\n      '<div class=\"vr-prob\"><small>내전 학습 모델 예상 승률</small><div class=\"vr-pn\"><b>' + pc + '%</b><i>:</i><b>' + (100 - pc) + '%</b></div><div class=\"vr-pb\"><i style=\"width:' + pc + '%\"></i></div>' + (miss ? '<em>' + miss + '개 라인은 데이터가 부족해서 평균으로 계산했어요</em>' : '') + '</div>' +\n      '<div class=\"vr-tm\">' + vsLogo(te.id) + '<b>' + esc(te.name) + '</b></div></div>' +\n      '<ul class=\"vr-ins\">' + vrInsights(our, opp, miss < 5 ? prob : null).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>';\n    h += '<div class=\"vr-sec vr-lanes\" style=\"--ca:' + esc(to.color || '#4FA8FF') + ';--cb:' + esc(te.color || '#FF5A6A') + '\"><h3>⚔️ 라인별 맞대결 <span>카운터 · 연습 추천은 내전 챔피언 상성 학습 데이터 기준</span>' + (VR.soloBusy ? '<em class=\"vr-busy\">솔랭 불러오는 중…</em>' : '<button type=\"button\" class=\"btn sm ghost\" onclick=\"vrSoloReload()\">솔랭 새로고침</button>') + '</h3>' + LANES.map(function (l, i) { return vrLaneRow(our[i], opp[i]); }).join('') + '</div>';\n    h += '<div class=\"vr-sec\"><h3>🚫 밴 추천 <span>상대 팀 주력 · 승률 기준 · 눌러서 작전 메모에 담기</span></h3><div class=\"vr-bans\">' + (bans.length ? bans.map(function (b, i) { var on = mb.indexOf(b.id) >= 0; return '<button type=\"button\" class=\"vr-ban' + (on ? ' on' : '') + '\" onclick=\"vrBan(\\'' + esc(b.id) + '\\')\"><em>' + (i + 1) + '</em>' + vrIcon(b.id) + '<b>' + esc(vrCn(b.id)) + '</b><small>' + VR_KO[b.lane] + ' ' + esc(b.who) + ' · ' + b.g + '판 ' + vrPct(b.w, b.g) + '%</small></button>'; }).join('') : '<div class=\"vr-none\">추천할 만큼 기록이 없어요</div>') + '</div></div>';\n    h += '<div class=\"vr-sec\"><h3>🔎 상대 팀 스카우팅 리포트 <span>' + esc(te.name) + '</span></h3><div class=\"vr-reps\">' + opp.map(function (r) { return vrReport(r, 'opp'); }).join('') + '</div></div>';\n    h += '<div class=\"vr-card vr-memo\"><h3>📝 작전 메모 <span>' + esc(te.name) + ' 상대 · VIP끼리 같이 봐요</span></h3>' +\n      '<div class=\"vr-mb\">' + (mb.length ? mb.map(function (id) { return '<span class=\"vr-mbc\">' + vrIcon(id) + esc(vrCn(id)) + '<button type=\"button\" onclick=\"vrBan(\\'' + esc(id) + '\\')\">✕</button></span>'; }).join('') : '<span class=\"vr-none\">밴 추천에서 챔피언을 눌러 담아 보세요</span>') + '</div>' +\n      '<textarea class=\"in\" id=\"vr-memo\" rows=\"5\" maxlength=\"3000\" placeholder=\"예) 1밴 아리 · 상대 정글 초반 탑 갱 많음 → 탑 와드 3분 · 한타 조합으로 가기\" oninput=\"VRdirty()\">' + esc(memo.text || '') + '</textarea>' +\n      '<div class=\"vr-mf\"><small>' + (memo.at ? esc(memo.by || '') + ' · ' + fmtAt(memo.at) + ' 저장' : '아직 저장된 메모가 없어요') + '</small><button type=\"button\" class=\"btn sm gold\" id=\"vr-msave\" onclick=\"vrMemoSave()\">메모 저장</button></div></div>';\n    var rcs = LANES.map(function (l, i) { return vrRecs(our[i], opp[i]); }), uniq = function (xs) { var m = {}; return xs.filter(function (x) { if (!x || m[x]) return false; m[x] = 1; return true; }); };\n    var ids = function (k) { return uniq([].concat.apply([], rcs.map(function (r) { return r[k].map(function (x) { return x.id; }); }))); };\n    h += draftHtml(te, to, { bans: bans.map(function (b) { return b.id; }), threat: ids('eth'), weap: ids('weap'), prac: ids('prac'), banObjs: vrBansAll(opp), rcs: rcs, our: our, opp: opp });\n    h += '<details class=\"vr-sec vr-ours\"><summary><h3>🛡️ 우리 팀 선수 리포트 <span>' + esc(to.name) + ' · 펼쳐 보기</span></h3></summary><div class=\"vr-reps\">' + our.map(function (r) { return vrReport(r, 'our'); }).join('') + '</div></details>';\n    return h + '</div>';\n  }\n  window.VRdirty = function () { VR.memoDirty = true; };\n  window.vrRetry = function () { VR.labErr = ''; VR.lab = null; vrRender(); };\n  window.vrSet = function (k, v) { VR[k] = v; DR.ed = null; if (DR.mode === 'edit') DR.mode = 'list'; vrLs(S.doom.id, { our: VR.our, opp: VR.opp }); VR.memoDirty = false; vrRender(); };\n  window.vrSwap = function () { DR.ed = null; if (DR.mode === 'edit') DR.mode = 'list'; var a = VR.our; VR.our = VR.opp; VR.opp = a; vrLs(S.doom.id, { our: VR.our, opp: VR.opp }); VR.memoDirty = false; vrRender(); };\n  window.vrSoloReload = function () { vrLoadSolo(true); };\n  window.vrBan = async function (id) {\n    var te = vrTeam(VR.opp); if (!te) return;\n    var memo = (VR.memos || {})[te.id] || {}, bans = (memo.bans || []).slice(), i = bans.indexOf(id);\n    if (i >= 0) bans.splice(i, 1); else { if (bans.length >= 10) { toast('밴 후보는 10개까지 담을 수 있어요', true); return; } bans.push(id); }\n    var ta = $('vr-memo'), text = ta ? ta.value : (memo.text || '');\n    await vrMemoPut(te.id, text, bans, i >= 0 ? vrCn(id) + ' 뺐어요' : vrCn(id) + ' 담았어요');\n  };\n  window.vrMemoSave = async function () { var te = vrTeam(VR.opp); if (!te) return; var b = $('vr-msave'); if (b) b.disabled = true; var memo = (VR.memos || {})[te.id] || {}; await vrMemoPut(te.id, ($('vr-memo') || {}).value || '', memo.bans || [], '작전 메모를 저장했어요'); if (b) b.disabled = false; };\n  async function vrMemoPut(tid, text, bans, msg) {\n    try { var j = await api('vip-memo-save', { doomId: S.doom.id, teamId: tid, text: text, bans: bans }); VR.memos = j.memos || {}; VR.memoDirty = false; toast(msg); vrRender(); }\n    catch (e) { toast(e.message, true); }\n  }\n  window.vrSearch = async function (q) {\n    var el = $('vr-res'); if (!el) return; q = String(q || '').trim().toLowerCase();\n    if (!q) { el.innerHTML = ''; return; }\n    if (!VR.pool) { el.innerHTML = '<div class=\"vr-none\">명단 불러오는 중…</div>'; try { var j = await api('pool', { doomId: S.doom.id }); VR.pool = (j.pool || []).filter(function (p) { return p.dc && /^\\d+$/.test(String(p.did)); }); } catch (e) { el.innerHTML = '<div class=\"vr-none\">' + esc(e.message) + '</div>'; return; } }\n    var have = {}; (VR.vips || []).forEach(function (v) { have[v.did] = 1; });\n    var isId = /^\\d{15,25}$/.test(q);\n    var xs = VR.pool.filter(function (p) { return isId ? String(p.did) === q : (p.name + '#' + p.tag + ' ' + (p.discordName || '')).toLowerCase().indexOf(q) >= 0; }).slice(0, 8);\n    // 디스코드 사용자 ID로 바로 넣기 (연동하지 않은 사람도 · 이름은 서버가 찾아요)\n    if (isId && !xs.length) { el.innerHTML = '<button type=\"button\" class=\"vr-ri\"' + (have[q] ? ' disabled' : '') + ' onclick=\"vrVip(\\'' + q + '\\',\\'\\',1)\"><b>디스코드 ID<small> ' + q + '</small></b><span>소환사 연동이 없어도 돼요 · 디스코드 로그인하면 VIP 룸이 보여요</span><em>' + (have[q] ? 'VIP' : '＋ 권한 주기') + '</em></button>'; return; }\n    el.innerHTML = xs.length ? xs.map(function (p) { return '<button type=\"button\" class=\"vr-ri\"' + (have[p.did] ? ' disabled' : '') + ' onclick=\"vrVip(\\'' + esc(p.did) + '\\',\\'' + esc((p.name + '#' + p.tag).replace(/'/g, '')) + '\\',1)\"><b>' + esc(p.name) + '<small>#' + esc(p.tag) + '</small></b><span>' + esc(p.discordName || '') + '</span><em>' + (have[p.did] ? 'VIP' : '＋ 권한 주기') + '</em></button>'; }).join('') : '<div class=\"vr-none\">찾는 사람이 없어요 (디스코드 연동한 사람만 줄 수 있어요)</div>';\n  };\n  window.vrVip = async function (did, name, on) {\n    if (!on && !confirm('VIP 권한을 뺄까요?')) return;\n    try { var j = await api('vip-set', { doomId: S.doom.id, did: did, name: name, on: !!on }); VR.vips = j.vips || []; var nv = (VR.vips || []).find(function (v) { return v.did === did; }); toast(on ? ((name || (nv && nv.name) || did) + '에게 VIP 권한을 줬어요') : 'VIP 권한을 뺐어요'); vrRender(); var q = $('vr-q'); if (q && on) q.value = ''; }\n    catch (e) { toast(e.message, true); }\n  };\n\n  // ── VIP 룸: 밴픽 시뮬레이션 (토너먼트 드래프트 20칸) · 상대 팀별 시나리오 저장 · 라이브 대응 ──\n  //   라이브: 실제 밴픽이 진행되는 대로 상대가 밴/픽한 챔피언을 눌러 넣으면, 저장한 시나리오 중 맞는 것과 \"우리 다음 수\"를 띄워줘요\n  var DR_ORD = [['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'], ['R', 'ban'],\n    ['B', 'pick'], ['R', 'pick'], ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick'],\n    ['R', 'ban'], ['B', 'ban'], ['R', 'ban'], ['B', 'ban'],\n    ['R', 'pick'], ['B', 'pick'], ['B', 'pick'], ['R', 'pick']];\n  var DR_SLOT = { B: { ban: [0, 2, 4, 13, 15], pick: [6, 9, 10, 17, 18] }, R: { ban: [1, 3, 5, 12, 14], pick: [7, 8, 11, 16, 19] } };\n  var DR = { mode: 'list', drafts: null, ed: null, cur: 0, q: '', live: null, lcur: 0 };\n  function drLabel(i) { var o = DR_ORD[i], n = DR_SLOT[o[0]][o[1]].indexOf(i) + 1; return (o[0] === 'B' ? '블루' : '레드') + ' ' + n + (o[1] === 'ban' ? '밴' : '픽'); }\n  function drNew(side) { return { sid: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: '', side: side || 'B', seq: Array(20).fill(''), memo: '' }; }\n  function drList(tid) {\n    var o = (DR.drafts || {})[tid] || {};\n    return Object.keys(o).map(function (k) { var x = o[k]; return { sid: k, name: x.name, side: x.side, seq: String(x.seq || '').split(',').concat(Array(20).fill('')).slice(0, 20), memo: x.memo || '', by: x.by, at: x.at }; }).sort(function (a, b) { return b.at - a.at; });\n  }\n  async function drLoad() { try { var j = await api('vip-draft', { doomId: S.doom.id }); DR.drafts = j.drafts || {}; } catch (e) { DR.drafts = DR.drafts || {}; } vrRender(); }\n  function drNextEmpty(seq, from) { for (var i = from || 0; i < 20; i++) if (!seq[i]) return i; for (i = 0; i < 20; i++) if (!seq[i]) return i; return -1; }\n  // 판 (블루 왼쪽 · 레드 오른쪽 · 위 5밴 · 아래 5픽)\n  function drBoard(seq, cur, side, fn, oppName, ourName) {\n    var slot = function (i) {\n      var c = seq[i], o = DR_ORD[i], ours = o[0] === side;\n      return '<button type=\"button\" class=\"dr-s ' + o[1] + (ours ? ' ours' : ' opp') + (i === cur ? ' cur' : '') + (c ? ' on' : '') + '\" onclick=\"' + fn + '(' + i + ')\" title=\"' + drLabel(i) + '\">' +\n        (c ? vrIcon(c) + (o[1] === 'pick' ? '<b>' + esc(vrCn(c)) + '</b>' : '') : '<em>' + (i + 1) + '</em>') + '</button>';\n    };\n    var half = function (sd) {\n      var ours = sd === side;\n      return '<div class=\"dr-h ' + sd + (ours ? ' ours' : '') + '\"><div class=\"dr-hh\"><span>' + (sd === 'B' ? '블루' : '레드') + '</span><b>' + esc(ours ? ourName : oppName) + '</b>' + (ours ? '<i>우리</i>' : '') + '</div>' +\n        '<div class=\"dr-bans\">' + DR_SLOT[sd].ban.map(slot).join('') + '</div><div class=\"dr-picks\">' + DR_SLOT[sd].pick.map(slot).join('') + '</div></div>';\n    };\n    return '<div class=\"dr-board\">' + half('B') + '<div class=\"dr-mid\">' + (cur >= 0 ? '<b>' + (cur + 1) + '</b><span>' + drLabel(cur) + '</span><small>' + (DR_ORD[cur][0] === side ? '우리 차례' : '상대 차례') + '</small>' : '<b>✓</b><span>끝</span>') + '</div>' + half('R') + '</div>';\n  }\n  // 챔피언 고르기 (검색 + 추천)\n  function drPicker(used, sugg, fn) {\n    var dd = VR.dd || { byId: {} }, q = DR.q.trim().toLowerCase();\n    var ids = Object.keys(dd.byId).sort(function (a, b) { return String(dd.byId[a]).localeCompare(String(dd.byId[b]), 'ko'); });\n    var list = ids;\n    var b = function (id) { var u = used[id]; return '<button type=\"button\" class=\"dr-c' + (u ? ' used' : '') + '\" data-n=\"' + esc((id + ' ' + vrCn(id)).toLowerCase().replace(/\\s+/g, '')) + '\"' + (u ? ' disabled' : '') + ' onclick=\"' + fn + '(\\'' + esc(id) + '\\')\" title=\"' + esc(vrCn(id)) + '\">' + vrIcon(id) + '<span>' + esc(vrCn(id)) + '</span></button>'; };\n    return '<div class=\"dr-pk\"><div class=\"dr-pkh\"><input class=\"in\" id=\"dr-q\" placeholder=\"챔피언 검색 (예: 아리, 리 신)\" value=\"' + esc(DR.q) + '\" oninput=\"drQ(this.value)\" autocomplete=\"off\"><button type=\"button\" class=\"btn sm ghost\" onclick=\"' + fn + '(\\'\\')\">칸 비우기</button></div>' +\n      (sugg.length ? '<div class=\"dr-sg\"' + (q ? ' style=\"display:none\"' : '') + '>' + sugg.map(function (g) { return '<div><small>' + g[0] + '</small><div class=\"dr-grid sm\">' + g[1].filter(function (id) { return dd.byId[id] || !Object.keys(dd.byId).length; }).slice(0, 12).map(b).join('') + '</div></div>'; }).join('') + '</div>' : '') +\n      '<div class=\"dr-grid\" id=\"dr-grid\">' + list.map(b).join('') + (list.length ? '' : '<div class=\"vr-none\">챔피언 목록을 불러오지 못했어요</div>') + '</div></div>';\n  }\n  function drUsed(seq, skip) { var u = {}; seq.forEach(function (c, i) { if (c && i !== skip) u[c] = 1; }); return u; }\n  function drSugg(seq, cur, side, recs) {\n    if (cur < 0) return [];\n    var o = DR_ORD[cur], ours = o[0] === side;\n    if (ours && o[1] === 'ban') return [['🚫 밴 추천 (상대 주력)', recs.bans]];\n    if (ours) return [['🗡️ 바로 쓸 무기', recs.weap], ['📚 연습 추천', recs.prac]];\n    return [['🎯 상대 주력 (상대가 꺼낼 만한 챔피언)', recs.threat]];\n  }\n  // 라이브: 저장한 시나리오와 맞춰 보기\n  function drMatch(live, side, list) {\n    var opp = side === 'B' ? 'R' : 'B', set = function (seq, t) { var m = {}; DR_SLOT[opp][t].forEach(function (i) { if (seq[i]) m[seq[i]] = 1; }); return m; };\n    var lb = Object.keys(set(live, 'ban')), lp = Object.keys(set(live, 'pick')), used = drUsed(live, -1);\n    return list.filter(function (s) { return s.side === side; }).map(function (s) {\n      var sb = set(s.seq, 'ban'), sp = set(s.seq, 'pick');\n      var hit = lb.filter(function (c) { return sb[c]; }).length + lp.filter(function (c) { return sp[c]; }).length, tot = lb.length + lp.length;\n      var next = []; DR_SLOT[side].ban.concat(DR_SLOT[side].pick).sort(function (a, b) { return a - b; }).forEach(function (i) { if (s.seq[i] && !live[i]) next.push({ i: i, c: s.seq[i], gone: !!used[s.seq[i]] }); });\n      return { s: s, hit: hit, tot: tot, sc: tot ? hit / tot : 0, next: next };\n    }).sort(function (a, b) { return (b.sc - a.sc) || (b.hit - a.hit) || (b.s.at - a.s.at); });\n  }\n  // 맞는 시나리오가 없을 때: 지금 상대 밴/픽을 보고 우리 다음 밴 · 픽 추천 (내전 학습 데이터 기준)\n  function drLaneOf(c, rows, pools) {\n    var best = null;\n    rows.forEach(function (r, i) {\n      if (!r.m) return;\n      var g = 0;\n      if (pools) { var o = (pools[i] || []).find(function (x) { return x.id === c; }); g = o ? o.g : 0; }\n      else { var t = vrThreats(r.m, r.p, r.lane).find(function (x) { return x.id === c; }); g = t ? t.g : 0; }\n      if (g && (!best || g > best.g)) best = { lane: r.lane, g: g };\n    });\n    if (best) return best.lane;\n    var C = (VR.lab && VR.lab.champs.champs) || {}, bl = null, bg = 0;\n    LANES.forEach(function (l) { var row = (C[VR_L[l]] || []).find(function (x) { return x[0] === c; }); if (row && row[1] > bg) { bg = row[1]; bl = l; } });\n    return bl;\n  }\n  function drAuto(L, recs) {\n    var side = L.side, opp = side === 'B' ? 'R' : 'B', used = drUsed(L.seq, -1);\n    var nx = -1; for (var i = 0; i < 20; i++) if (!L.seq[i] && DR_ORD[i][0] === side) { nx = i; break; }\n    var oBans = DR_SLOT[opp].ban.map(function (i) { return L.seq[i]; }).filter(Boolean), oPicks = DR_SLOT[opp].pick.map(function (i) { return L.seq[i]; }).filter(Boolean);\n    var uPicks = DR_SLOT[side].pick.map(function (i) { return L.seq[i]; }).filter(Boolean);\n    var pools = recs.rcs.map(function (r) { return r.ourPool; });\n    // 상대 픽 → 라인 추정 · 우리 픽 → 라인 추정\n    var oppAt = {}, ourAt = {};\n    oPicks.forEach(function (c) { var l = drLaneOf(c, recs.opp); if (l && !oppAt[l]) oppAt[l] = c; });\n    uPicks.forEach(function (c) { var l = drLaneOf(c, recs.our, pools); if (l && !ourAt[l]) ourAt[l] = c; });\n    var chip = function (c, sub, cls) { return '<span class=\"' + (cls || '') + '\">' + vrIcon(c) + '<b>' + esc(vrCn(c)) + '</b>' + (sub ? '<em>' + sub + '</em>' : '') + '</span>'; };\n    var h = '<div class=\"dr-auto\"><div class=\"dr-mh\">🤖 데이터 추천 <span>맞는 시나리오가 없어서 지금 판을 보고 골랐어요</span></div>';\n    if (nx < 0) return h + '<div class=\"vr-none\">우리 차례가 다 끝났어요</div></div>';\n    var isBan = DR_ORD[nx][1] === 'ban';\n    h += '<div class=\"dr-an\">다음 우리 차례: <b>' + drLabel(nx) + '</b></div>';\n    // 밴 추천: 상대 주력 중 아직 안 나온 것 (상대가 이미 픽한 라인은 뒤로)\n    var bans = recs.banObjs.filter(function (b) { return !used[b.id]; }).map(function (b) { return Object.assign({}, b, { w2: oppAt[b.lane] ? 0.3 : 1 }); }).sort(function (a, b) { return b.t * b.w2 - a.t * a.w2; }).slice(0, 5);\n    var banHtml = '<div class=\"dr-ab\"><small>🚫 밴 추천</small><div class=\"dr-next\">' + (bans.length ? bans.map(function (b) { return chip(b.id, VR_KO[b.lane] + ' ' + esc(b.who) + ' · ' + b.g + '판 ' + vrPct(b.w, b.g) + '%'); }).join('') : '<span class=\"vr-none\">추천할 밴이 없어요</span>') + '</div></div>';\n    // 픽 추천: 아직 우리 픽이 없는 라인마다 (상대가 그 라인을 이미 골랐으면 그 챔피언 상대, 아니면 상대 선수 주력 상대)\n    var lanes = LANES.map(function (l, i) {\n      if (ourAt[l]) return '';\n      var vs = oppAt[l], ourPool = pools[i] || [], list;\n      if (vs) list = vrCounters(l, [{ id: vs, wt: 1 }], ourPool);\n      else { var R = recs.rcs[i]; list = R.weap.concat(R.prac); }\n      list = list.filter(function (c) { return !used[c.id]; });\n      // 우리 선수 챔프 폭을 먼저\n      list.sort(function (a, b) { return (b.own ? 1 : 0) - (a.own ? 1 : 0) || (b.sc || 0) - (a.sc || 0); });\n      var fallback = !list.length ? ourPool.filter(function (c) { return !used[c.id]; }).slice(0, 2).map(function (c) { return chip(c.id, '주력 · ' + c.g + '판', 'own'); }).join('') : '';\n      return '<div class=\"dr-al\"><span class=\"vr-ln\">' + VR_KO[l] + '</span><div class=\"dr-alb\"><div class=\"dr-alv\">' + (vs ? '상대 ' + vrIcon(vs) + '<b>' + esc(vrCn(vs)) + '</b> 상대로' : '상대 픽 전 · ' + esc((recs.opp[i].m || {}).name || '상대') + ' 주력 기준') + (recs.our[i].m ? ' <small>' + esc(recs.our[i].m.name) + '</small>' : '') + '</div>' +\n        '<div class=\"dr-next\">' + (list.length ? list.slice(0, 3).map(function (c) { return chip(c.id, Math.round(c.wr * 100) + '%' + (c.own ? ' · 챔프 폭' : ' · 연습'), c.own ? 'own' : ''); }).join('') : fallback || '<span class=\"vr-none\">기록이 부족해요</span>') + '</div></div></div>';\n    }).join('');\n    var pickHtml = '<div class=\"dr-ab\"><small>⚔️ 라인별 픽 추천 <i>%는 상대 챔피언 상대 내전 승률</i></small>' + (lanes || '<div class=\"vr-none\">우리 픽이 다 정해졌어요</div>') + '</div>';\n    // 상대가 우리 주력을 밴했는지\n    var hit = [];\n    recs.our.forEach(function (r, i) { if (!r.m) return; var top = (pools[i] || []).slice(0, 3).map(function (c) { return c.id; }); oBans.forEach(function (b) { if (top.indexOf(b) >= 0) hit.push(esc(r.m.name) + '의 <b>' + esc(vrCn(b)) + '</b>'); }); });\n    var warn = hit.length ? '<div class=\"dr-aw\">🎯 상대가 우리 주력을 밴했어요: ' + hit.join(', ') + ' — 해당 라인은 위 추천에서 대체 픽을 골라 보세요</div>' : '';\n    return h + warn + (isBan ? banHtml + pickHtml : pickHtml + banHtml) + '</div>';\n  }\n  function draftHtml(te, to, recs) {\n    if (DR.drafts === null) { DR.drafts = {}; drLoad(); }\n    var list = drList(te.id), h = '<div class=\"vr-card dr\"><h3>🎮 밴픽 시뮬레이션 <span>' + esc(te.name) + ' 상대 · 상황별로 저장해 두고 라이브 때 꺼내 봐요</span></h3>' +\n      '<div class=\"dr-tabs\"><button type=\"button\" class=\"' + (DR.mode === 'list' ? 'on' : '') + '\" onclick=\"drMode(\\'list\\')\">📚 저장한 시나리오 <em>' + list.length + '</em></button><button type=\"button\" class=\"' + (DR.mode === 'edit' ? 'on' : '') + '\" onclick=\"drMode(\\'edit\\')\">✏️ ' + (DR.ed && list.some(function (x) { return x.sid === DR.ed.sid; }) ? '시나리오 고치기' : '새 시뮬레이션') + '</button><button type=\"button\" class=\"live' + (DR.mode === 'live' ? ' on' : '') + '\" onclick=\"drMode(\\'live\\')\"><i></i>밴픽 라이브</button></div>';\n    if (DR.mode === 'list') {\n      h += list.length ? '<div class=\"dr-list\">' + list.map(function (s) {\n        var opp = s.side === 'B' ? 'R' : 'B', ob = DR_SLOT[opp].ban.map(function (i) { return s.seq[i]; }).filter(Boolean), op = DR_SLOT[opp].pick.map(function (i) { return s.seq[i]; }).filter(Boolean);\n        var ub = DR_SLOT[s.side].ban.map(function (i) { return s.seq[i]; }).filter(Boolean), up = DR_SLOT[s.side].pick.map(function (i) { return s.seq[i]; }).filter(Boolean);\n        var ic = function (xs) { return xs.length ? xs.map(function (c) { return vrIcon(c); }).join('') : '<span class=\"vr-none\">—</span>'; };\n        return '<div class=\"dr-it\"><div class=\"dr-ith\"><b>' + esc(s.name) + '</b><span class=\"dr-side ' + s.side + '\">우리 ' + (s.side === 'B' ? '블루' : '레드') + '</span><small>' + esc(s.by || '') + ' · ' + fmtAt(s.at) + '</small></div>' +\n          '<div class=\"dr-itb\"><div><small>상대가 이렇게 하면</small><div class=\"dr-ics ban\">' + ic(ob) + '</div><div class=\"dr-ics\">' + ic(op) + '</div></div><div class=\"dr-arrow\">→</div><div><small>우리는 이렇게</small><div class=\"dr-ics ban\">' + ic(ub) + '</div><div class=\"dr-ics\">' + ic(up) + '</div></div></div>' +\n          (s.memo ? '<div class=\"dr-memo\">' + esc(s.memo) + '</div>' : '') +\n          '<div class=\"dr-ita\"><button type=\"button\" class=\"btn sm\" onclick=\"drEdit(\\'' + s.sid + '\\')\">✏️ 고치기</button><button type=\"button\" class=\"btn sm\" onclick=\"drDup(\\'' + s.sid + '\\')\">⧉ 복제</button><button type=\"button\" class=\"btn sm danger\" onclick=\"drDel(\\'' + s.sid + '\\')\">삭제</button></div></div>';\n      }).join('') + '</div>' : '<div class=\"empty\"><b>아직 저장한 시나리오가 없어요</b>\"새 시뮬레이션\"에서 밴픽을 미리 짜 보고 저장해 두세요</div>';\n      return h + '</div>';\n    }\n    if (DR.mode === 'edit') {\n      if (!DR.ed) { DR.ed = drNew('B'); DR.cur = 0; }\n      var E = DR.ed;\n      h += '<div class=\"dr-top\"><input class=\"in\" id=\"dr-name\" maxlength=\"40\" placeholder=\"시나리오 이름 (예: 상대가 아리·리신 밴하면)\" value=\"' + esc(E.name) + '\" oninput=\"drSet(\\'name\\',this.value)\"><div class=\"dr-sd\"><span>우리 진영</span><button type=\"button\" class=\"' + (E.side === 'B' ? 'on B' : '') + '\" onclick=\"drSide(\\'B\\')\">블루</button><button type=\"button\" class=\"' + (E.side === 'R' ? 'on R' : '') + '\" onclick=\"drSide(\\'R\\')\">레드</button></div></div>' +\n        drBoard(E.seq, DR.cur, E.side, 'drSlot', te.name, to.name) +\n        drPicker(drUsed(E.seq, DR.cur), drSugg(E.seq, DR.cur, E.side, recs), 'drPut') +\n        '<textarea class=\"in dr-mt\" id=\"dr-memo\" rows=\"3\" maxlength=\"1500\" placeholder=\"이 상황에서의 대응 메모 (예: 상대가 정글 리신 가져가면 우리 탑은 초반 와드 깊게)\" oninput=\"drSet(\\'memo\\',this.value)\">' + esc(E.memo) + '</textarea>' +\n        '<div class=\"dr-act\"><button type=\"button\" class=\"btn sm ghost\" onclick=\"drClear()\">판 비우기</button><span class=\"sp\"></span><button type=\"button\" class=\"btn sm ghost\" onclick=\"drCancel()\">취소</button><button type=\"button\" class=\"btn sm gold\" id=\"dr-save\" onclick=\"drSave()\">시나리오 저장</button></div>';\n      return h + '</div>';\n    }\n    // 라이브\n    if (!DR.live || DR.live.tid !== te.id) { var sv = vrLs('live_' + S.doom.id + '_' + te.id) || {}; DR.live = { tid: te.id, side: sv.side || 'B', seq: (sv.seq || []).concat(Array(20).fill('')).slice(0, 20) }; DR.lcur = drNextEmpty(DR.live.seq, 0); }\n    var L = DR.live, ms = drMatch(L.seq, L.side, list), noMatch = !ms.length || (ms[0].tot > 0 && ms[0].hit === 0);\n    h += '<div class=\"dr-top\"><div class=\"dr-lnote\">🔴 실제 밴픽이 진행되는 대로 칸을 채워 주세요 · <b>상대가 밴/픽한 챔피언</b>을 넣으면 맞는 시나리오가 바로 떠요</div><div class=\"dr-sd\"><span>우리 진영</span><button type=\"button\" class=\"' + (L.side === 'B' ? 'on B' : '') + '\" onclick=\"drLSide(\\'B\\')\">블루</button><button type=\"button\" class=\"' + (L.side === 'R' ? 'on R' : '') + '\" onclick=\"drLSide(\\'R\\')\">레드</button></div></div>' +\n      '<div class=\"dr-live\"><div class=\"dr-lb1\">' + drBoard(L.seq, DR.lcur, L.side, 'drLSlot', te.name, to.name) + '</div><div class=\"dr-lb\">' + drPicker(drUsed(L.seq, DR.lcur), drSugg(L.seq, DR.lcur, L.side, recs), 'drLPut') +\n      '<div class=\"dr-act\"><button type=\"button\" class=\"btn sm ghost\" onclick=\"drLReset()\">처음부터</button><span class=\"sp\"></span><button type=\"button\" class=\"btn sm\" onclick=\"drToEdit()\">지금 판을 시나리오로 저장</button></div></div>' +\n      '<div class=\"dr-match\"><div class=\"dr-mh\">📋 맞는 시나리오 <span>' + (ms.length ? ms[0].tot ? '상대 밴/픽 ' + ms[0].tot + '개 기준' : '상대 밴/픽을 넣으면 순서가 바뀌어요' : '') + '</span></div>' +\n      (ms.length ? ms.slice(0, 5).map(function (x, k) {\n        var full = x.tot && x.hit === x.tot;\n        return '<div class=\"dr-mi' + (k === 0 && x.hit ? ' top' : '') + '\"><div class=\"dr-mih\"><b>' + esc(x.s.name) + '</b><span class=\"dr-mtg ' + (full ? 'full' : x.hit ? 'part' : '') + '\">' + (x.tot ? (full ? '완전 일치' : x.hit + '/' + x.tot + ' 일치') : '대기') + '</span></div>' +\n          (x.next.length ? '<div class=\"dr-next\"><small>우리 다음 수</small>' + x.next.slice(0, 6).map(function (n) { return '<span class=\"' + (n.gone ? 'gone' : '') + '\" title=\"' + (n.gone ? '이미 밴/픽된 챔피언' : '') + '\">' + vrIcon(n.c) + '<b>' + esc(vrCn(n.c)) + '</b><em>' + drLabel(n.i) + '</em></span>'; }).join('') + '</div>' : '<div class=\"vr-none\">이 시나리오의 우리 수는 다 지나갔어요</div>') +\n          (x.s.memo ? '<div class=\"dr-memo\">' + esc(x.s.memo) + '</div>' : '') + '</div>';\n      }).join('') : '<div class=\"vr-none\">우리 ' + (L.side === 'B' ? '블루' : '레드') + ' 진영으로 저장한 시나리오가 없어요</div>') + (noMatch ? drAuto(L, recs) : '') + '</div></div>';\n    return h + '</div>';\n  }\n  function drDraw() { var y = window.scrollY; vrRender(); window.scrollTo(0, y); if (DR.q) drQ(DR.q); }\n  window.drMode = function (m) { DR.mode = m; DR.q = ''; if (m === 'edit' && !DR.ed) { DR.ed = drNew((DR.live && DR.live.side) || 'B'); DR.cur = 0; } drDraw(); };\n  window.drQ = function (v) {\n    DR.q = v; var q = String(v || '').toLowerCase().replace(/\\s+/g, '');\n    var sg = document.querySelector('.dr-sg'); if (sg) sg.style.display = q ? 'none' : '';\n    document.querySelectorAll('#dr-grid .dr-c').forEach(function (b) { b.style.display = !q || b.getAttribute('data-n').indexOf(q) >= 0 ? '' : 'none'; });\n  };\n  window.drSlot = function (i) { DR.cur = i; DR.q = ''; drDraw(); };\n  window.drPut = function (c) { var E = DR.ed; if (!E || DR.cur < 0) return; E.seq[DR.cur] = c; DR.q = ''; if (c) DR.cur = drNextEmpty(E.seq, DR.cur + 1); drDraw(); };\n  window.drSet = function (k, v) { if (DR.ed) DR.ed[k] = v; };\n  window.drSide = function (sd) { DR.ed.side = sd; drDraw(); };\n  window.drClear = function () { if (!confirm('판을 비울까요?')) return; DR.ed.seq = Array(20).fill(''); DR.cur = 0; drDraw(); };\n  window.drCancel = function () { DR.ed = null; DR.mode = 'list'; drDraw(); };\n  window.drEdit = function (sid) { var s = drList(VR.opp).find(function (x) { return x.sid === sid; }); if (!s) return; DR.ed = JSON.parse(JSON.stringify(s)); DR.cur = drNextEmpty(DR.ed.seq, 0); DR.mode = 'edit'; drDraw(); };\n  window.drDup = function (sid) { var s = drList(VR.opp).find(function (x) { return x.sid === sid; }); if (!s) return; var n = drNew(s.side); n.name = (s.name + ' (복사)').slice(0, 40); n.seq = s.seq.slice(); n.memo = s.memo; DR.ed = n; DR.cur = drNextEmpty(n.seq, 0); DR.mode = 'edit'; drDraw(); };\n  window.drDel = async function (sid) { if (!confirm('이 시나리오를 지울까요?')) return; try { var j = await api('vip-draft-del', { doomId: S.doom.id, teamId: VR.opp, sid: sid }); DR.drafts = j.drafts || {}; toast('시나리오를 지웠어요'); drDraw(); } catch (e) { toast(e.message, true); } };\n  window.drSave = async function () {\n    var E = DR.ed; if (!E) return; var b = $('dr-save'); if (b) b.disabled = true;\n    try { var j = await api('vip-draft-save', { doomId: S.doom.id, teamId: VR.opp, sid: E.sid, name: E.name, side: E.side, seq: E.seq, memo: E.memo }); DR.drafts = j.drafts || {}; DR.ed = null; DR.mode = 'list'; toast('시나리오를 저장했어요'); drDraw(); }\n    catch (e) { toast(e.message, true); if (b) b.disabled = false; }\n  };\n  function drLSave() { vrLs('live_' + S.doom.id + '_' + DR.live.tid, { side: DR.live.side, seq: DR.live.seq }); }\n  window.drLSlot = function (i) { DR.lcur = i; DR.q = ''; drDraw(); };\n  window.drLPut = function (c) { var L = DR.live; if (!L || DR.lcur < 0) return; L.seq[DR.lcur] = c; DR.q = ''; if (c) DR.lcur = drNextEmpty(L.seq, DR.lcur + 1); drLSave(); drDraw(); };\n  window.drLSide = function (sd) { DR.live.side = sd; drLSave(); drDraw(); };\n  window.drLReset = function () { if (!confirm('라이브 판을 처음부터 다시 할까요?')) return; DR.live.seq = Array(20).fill(''); DR.lcur = 0; drLSave(); drDraw(); };\n  window.drToEdit = function () { var n = drNew(DR.live.side); n.seq = DR.live.seq.slice(); DR.ed = n; DR.cur = drNextEmpty(n.seq, 0); DR.mode = 'edit'; drDraw(); };\n\nreturn { html: vipHtml };\n";
const VIP_ROOM_CSS = "/* ══ VIP 룸 ══ */\n.vr{display:flex;flex-direction:column;gap:16px}\n.vr-hero{position:relative;overflow:hidden;display:flex;align-items:center;gap:16px;padding:20px 22px;border-radius:18px;border:1px solid rgba(240,198,97,.4);background:radial-gradient(80% 140% at 0% 0%,rgba(240,198,97,.22),transparent 60%),radial-gradient(60% 120% at 100% 100%,rgba(143,124,240,.18),transparent 60%),linear-gradient(180deg,#17130B,#0E0C10);box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,230,160,.12)}\n.vr-hero::after{content:'';position:absolute;top:0;bottom:0;left:-30%;width:25%;background:linear-gradient(100deg,transparent,rgba(255,230,160,.12),transparent);transform:skewX(-18deg);animation:vsShine 7s ease-in-out infinite}\n.vr-crown{font-size:40px;filter:drop-shadow(0 4px 14px rgba(240,198,97,.6));animation:vsCrown 3s ease-in-out infinite}\n.vr-hero h2{margin:0;font:900 26px var(--disp);background:linear-gradient(180deg,#FFF3C9,var(--gold) 60%,#B4801F);-webkit-background-clip:text;background-clip:text;color:transparent}\n.vr-hero p{margin:4px 0 0;font-size:13px;color:var(--muted)}\n.vr-ver{margin-left:auto;align-self:flex-start;font-size:11px;font-weight:700;color:var(--gold);padding:4px 10px;border-radius:99px;background:var(--gold-s);border:1px solid var(--gold-l);white-space:nowrap}\n.vr-card{border:1px solid var(--line2);border-radius:16px;background:var(--panel);padding:16px}\n.vr-adm summary{cursor:pointer;font-weight:800;font-size:14px;list-style:none}.vr-adm summary::-webkit-details-marker{display:none}\n.vr-adm summary span{font-size:11.5px;font-weight:600;color:var(--muted);margin-left:6px}\n.vr-vips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}\n.vr-vip{display:inline-flex;align-items:center;gap:6px;padding:5px 6px 5px 12px;border-radius:99px;background:var(--gold-s);border:1px solid var(--gold-l);font-size:12.5px;font-weight:800;color:var(--gold)}\n.vr-vip small{font-size:10px;font-weight:600;color:var(--dim)}\n.vr-vip button{width:20px;height:20px;border-radius:50%;border:0;background:rgba(0,0,0,.35);color:var(--muted);cursor:pointer;font-size:10px}\n.vr-res{display:flex;flex-direction:column;gap:4px;margin-top:6px}\n.vr-hint{margin-top:6px;font-size:11px;color:var(--dim);line-height:1.5}\n.vr-ri{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:center;gap:10px;padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--text);cursor:pointer;text-align:left}\n.vr-ri:hover:not(:disabled){border-color:var(--gold)}.vr-ri:disabled{opacity:.5;cursor:default}\n.vr-ri b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vr-ri b small{color:var(--muted);font-weight:600;margin-left:2px}\n.vr-ri span{font-size:11.5px;color:var(--muted)}.vr-ri em{font-style:normal;font-size:11.5px;font-weight:800;color:var(--gold)}\n.vr-pick{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:10px}\n.vr-pick label{display:flex;flex-direction:column;gap:5px;min-width:0}.vr-pick small{font-size:11px;font-weight:800;color:var(--muted)}\n.vr-swap{width:40px;height:40px;border-radius:12px;border:1px solid var(--line2);background:var(--panel2);color:var(--gold);font-size:18px;cursor:pointer;transition:transform .3s var(--ease)}\n.vr-swap:hover{transform:rotate(180deg)}\n.vr-sum{position:relative;overflow:hidden;background:radial-gradient(60% 120% at 0% 30%,color-mix(in srgb,var(--ca) 22%,transparent),transparent 60%),radial-gradient(60% 120% at 100% 30%,color-mix(in srgb,var(--cb) 22%,transparent),transparent 60%),linear-gradient(180deg,#121826,#0B0F16);animation:vsIn .6s var(--ease) both}\n.vr-st{display:grid;grid-template-columns:1fr minmax(0,1.3fr) 1fr;align-items:center;gap:12px}\n.vr-tm{display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0}\n.vr-tm .vs-logo{width:72px;height:72px;border-radius:20px}.vr-tm:first-child .vs-logo{--c:var(--ca)}.vr-tm:last-child .vs-logo{--c:var(--cb)}\n.vr-tm b{font:900 15px var(--kr);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.vr-prob{text-align:center}.vr-prob small{font-size:11px;font-weight:700;color:var(--muted)}\n.vr-pn{display:flex;justify-content:center;align-items:baseline;gap:10px;margin:4px 0 8px}.vr-pn b{font:900 38px/1 var(--num)}.vr-pn b:first-child{color:color-mix(in srgb,var(--ca) 70%,#fff)}.vr-pn b:last-child{color:color-mix(in srgb,var(--cb) 70%,#fff)}.vr-pn i{font-style:normal;color:var(--dim);font-size:24px}\n.vr-pb{height:10px;border-radius:99px;background:var(--cb);overflow:hidden}.vr-pb i{display:block;height:100%;background:var(--ca);border-right:2px solid #0B0F16;transition:width 1s var(--ease)}\n.vr-prob em{display:block;margin-top:6px;font-style:normal;font-size:10.5px;color:var(--dim)}\n.vr-ins{list-style:none;margin:16px 0 0;padding:14px 0 0;border-top:1px solid rgba(255,255,255,.07);display:flex;flex-direction:column;gap:8px}\n.vr-ins li{font-size:13px;line-height:1.55;color:var(--text);padding:8px 12px;border-radius:10px;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.05);animation:vsIn .5s var(--ease) both}\n.vr-ins li:nth-child(2){animation-delay:.06s}.vr-ins li:nth-child(3){animation-delay:.12s}.vr-ins li:nth-child(4){animation-delay:.18s}.vr-ins li:nth-child(5){animation-delay:.24s}\n.vr-ins b{color:var(--gold)}\n.vr-sec h3,.vr-memo h3{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;font:900 16px var(--kr)}\n.vr-sec h3 span,.vr-memo h3 span{font-size:11.5px;font-weight:600;color:var(--muted)}\n.vr-sec h3 .btn,.vr-busy{margin-left:auto}.vr-busy{font-style:normal;font-size:11.5px;color:var(--gold);animation:vsBlink 1.2s infinite}\n.vr-lane{padding:14px;border-radius:14px;border:1px solid var(--line2);background:var(--panel);margin-bottom:10px;animation:vsIn .5s var(--ease) both}\n.vr-lh{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:12px}\n.vr-ln{display:inline-grid;place-items:center;min-width:42px;height:26px;padding:0 8px;border-radius:8px;background:var(--gold-s);border:1px solid var(--gold-l);color:var(--gold);font-size:12px;font-weight:900}\n.vr-lp{display:grid;grid-template-columns:minmax(0,1fr) minmax(80px,2fr) minmax(0,1fr);align-items:center;gap:10px}\n.vr-lp b{font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vr-lp b:last-child{text-align:right}\n.vr-edge{position:relative;height:8px;border-radius:99px;background:#FF5A6A;overflow:visible}\n.vr-edge i{display:block;height:100%;border-radius:99px 0 0 99px;background:#4FA8FF;border-right:2px solid #0B0F16;transition:width .8s var(--ease)}\n.vr-edge em{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;left:50%!important;background:rgba(255,255,255,.55);border-radius:2px}\n.vr-d{font-size:12px;font-weight:900;color:var(--muted);white-space:nowrap}.vr-d.up{color:var(--ok)}.vr-d.down{color:var(--red)}\n.vr-h2h{margin-top:8px;font-size:12px;color:var(--muted)}.vr-h2h b{color:var(--text)}\n.vr-lg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px}\n.vr-sub{font-size:11.5px;font-weight:800;color:var(--muted);margin:0 0 6px}.vr-sub span{font-weight:600;color:var(--dim);margin-left:4px}\n.vr-chs{display:flex;flex-wrap:wrap;gap:6px}\n.vr-ch{display:inline-flex;align-items:center;gap:6px;padding:4px 9px 4px 4px;border-radius:99px;background:var(--panel2);border:1px solid var(--line);font-size:12px;max-width:100%}\n.vr-ch b{font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.vr-ch small{font:700 10.5px var(--num);color:var(--muted);white-space:nowrap}.vr-ch small.hi{color:var(--ok)}.vr-ch small.lo{color:var(--red)}\n.vr-ci{width:24px;height:24px;border-radius:50%;flex-shrink:0;background:#1A2030;object-fit:cover}\n.vr-avoid{margin-top:10px;padding:8px 12px;border-radius:10px;background:rgba(255,61,87,.07);border:1px solid rgba(255,61,87,.25);font-size:12px;color:var(--muted)}.vr-avoid b{color:#FF8A9A}\n.vr-none{font-size:11.5px;color:var(--dim)}\n.vr-bans{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}\n.vr-ban{position:relative;display:grid;grid-template-columns:auto auto minmax(0,1fr);grid-template-rows:auto auto;column-gap:10px;align-items:center;padding:10px 12px;border-radius:12px;border:1px solid var(--line2);background:var(--panel);color:var(--text);cursor:pointer;text-align:left;transition:border-color .2s,transform .2s var(--ease),background .2s}\n.vr-ban:hover{transform:translateY(-2px);border-color:rgba(255,61,87,.5)}\n.vr-ban em{grid-row:span 2;font-style:normal;font:900 18px var(--num);color:var(--dim);width:18px}\n.vr-ban .vr-ci{grid-row:span 2;width:40px;height:40px;border-radius:12px}\n.vr-ban b{font-size:13.5px}.vr-ban small{grid-column:3;font-size:10.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.vr-ban.on{border-color:#FF3D57;background:linear-gradient(90deg,rgba(255,61,87,.16),rgba(255,61,87,.03))}.vr-ban.on em{color:#FF6B7F}\n.vr-ban.on::after{content:'🚫';position:absolute;top:6px;right:8px;font-size:13px}\n.vr-reps{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}\n.vr-rep{padding:14px;border-radius:14px;border:1px solid var(--line2);background:var(--panel);min-width:0;animation:vsIn .5s var(--ease) both}\n.vr-rep.opp{border-top:2px solid rgba(255,90,106,.55)}.vr-rep.our{border-top:2px solid rgba(79,168,255,.55)}\n.vr-rh{display:flex;align-items:center;gap:10px}\n.vr-who{flex:1;min-width:0}.vr-who b{display:block;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.vr-who small{font-size:11px;color:var(--muted)}\n.vr-elo{text-align:right}.vr-elo b{display:block;font:900 18px var(--num);color:var(--gold)}.vr-elo small{font-size:10px;color:var(--muted)}\n.vr-kv{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}\n.vr-kv span{padding:6px 8px;border-radius:9px;background:var(--panel2);border:1px solid var(--line)}\n.vr-kv small{display:block;font-size:10px;color:var(--muted)}.vr-kv b{font:800 12.5px var(--num)}.vr-kv b.up{color:var(--ok)}.vr-kv b.down{color:var(--red)}\n.vr-form{display:flex;gap:3px;margin-top:8px}.vr-form i{flex:1;height:6px;border-radius:3px}.vr-form i.w{background:#3DDC97}.vr-form i.l{background:#FF5A6A;opacity:.7}\n.vr-sw{display:flex;flex-wrap:wrap;gap:5px;margin-top:10px}\n.vr-sw span{font-size:11px;font-weight:800;padding:3px 8px;border-radius:6px}\n.vr-sw .g{color:#3DDC97;background:rgba(61,220,151,.1);border:1px solid rgba(61,220,151,.25)}.vr-sw .b{color:#FF7A8A;background:rgba(255,90,106,.1);border:1px solid rgba(255,90,106,.25)}.vr-sw .n{color:var(--dim)}\n.vr-rep .vr-sub{margin-top:12px}\n.vr-memo{border-color:var(--gold-l);background:linear-gradient(180deg,rgba(240,198,97,.07),var(--panel) 120px)}\n.vr-mb{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}\n.vr-mbc{display:inline-flex;align-items:center;gap:6px;padding:3px 4px 3px 3px;border-radius:99px;background:rgba(255,61,87,.12);border:1px solid rgba(255,61,87,.35);font-size:12px;font-weight:800}\n.vr-mbc button{width:18px;height:18px;border-radius:50%;border:0;background:rgba(0,0,0,.35);color:var(--muted);font-size:9px;cursor:pointer}\n.vr-memo textarea{width:100%;resize:vertical;min-height:110px;line-height:1.6}\n.vr-mf{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px}.vr-mf small{font-size:11px;color:var(--muted)}\n.vr-ours summary{cursor:pointer;list-style:none}.vr-ours summary::-webkit-details-marker{display:none}.vr-ours summary h3{margin:0}\n.vr-ours[open] summary h3{margin-bottom:10px}\n@media (max-width:760px){\n  .vr-hero{flex-wrap:wrap;padding:16px}.vr-ver{margin-left:0}\n  .vr-pick{grid-template-columns:1fr;}.vr-swap{justify-self:center}\n  .vr-st{grid-template-columns:1fr 1fr}.vr-prob{grid-column:1/-1;order:3}\n  .vr-tm .vs-logo{width:56px;height:56px}\n  .vr-lg{grid-template-columns:1fr}\n  .vr-lh{grid-template-columns:auto minmax(0,1fr)}.vr-d{grid-column:1/-1;justify-self:end}\n  .vr-reps{grid-template-columns:1fr}\n}\n\n/* 라인별 맞대결 (가독성 개선) */\n.vr-lanes .vr-lane{padding:0;overflow:hidden;border-radius:16px;background:linear-gradient(180deg,#121826,#0E131C)}\n.vr-lt{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px;padding:14px 16px 10px;background:radial-gradient(50% 140% at 0% 0%,color-mix(in srgb,var(--ca) 16%,transparent),transparent 70%),radial-gradient(50% 140% at 100% 0%,color-mix(in srgb,var(--cb) 16%,transparent),transparent 70%)}\n.vr-lpl{min-width:0;display:flex;flex-direction:column;gap:3px}\n.vr-lpl.b{text-align:right}\n.vr-lpl b{font:900 16px var(--kr);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.vr-lpl.a b{color:color-mix(in srgb,var(--ca) 55%,#fff)}.vr-lpl.b b{color:color-mix(in srgb,var(--cb) 55%,#fff)}\n.vr-lpl .vr-dim{color:var(--dim)!important}\n.vr-lpl small{font-size:11.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.vr-lpl small em{font-style:normal;font-weight:800;font-family:var(--num)}.vr-lpl small em.up{color:var(--ok)}.vr-lpl small em.down{color:var(--red)}\n.vr-lc{display:flex;flex-direction:column;align-items:center;gap:6px}\n.vr-lc .vr-ln{min-width:52px;height:28px;font-size:13px}\n.vr-vd{font-size:12.5px;font-weight:900;padding:3px 12px;border-radius:99px;white-space:nowrap;color:var(--muted);background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)}\n.vr-vd.up{color:#3DDC97;background:rgba(61,220,151,.12);border-color:rgba(61,220,151,.35)}\n.vr-vd.down{color:#FF6B7F;background:rgba(255,90,106,.12);border-color:rgba(255,90,106,.35)}\n.vr-bar{position:relative;height:6px;margin:0 16px;border-radius:99px;background:var(--cb)}\n.vr-bar i{display:block;height:100%;border-radius:99px 0 0 99px;background:var(--ca);border-right:2px solid #0E131C;transition:width .8s var(--ease)}\n.vr-bar em{position:absolute;left:50%;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:rgba(255,255,255,.6);border-radius:2px}\n.vr-lanes .vr-h2h{margin:10px 16px 0;text-align:center;font-size:12px}.vr-lanes .vr-h2h span{color:var(--dim)}\n.vr-lb{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:14px 16px 16px}\n.vr-col{min-width:0;padding:10px;border-radius:12px;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.06)}\n.vr-col.thr{border-top:2px solid rgba(255,90,106,.7)}.vr-col.wpn{border-top:2px solid rgba(61,220,151,.7)}.vr-col.prc{border-top:2px solid rgba(79,168,255,.7)}\n.vr-ct{display:flex;align-items:baseline;justify-content:space-between;gap:6px;margin-bottom:8px;font-size:13px;font-weight:900}\n.vr-ct small{font-size:10.5px;font-weight:600;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.vr-row{display:grid;grid-template-columns:30px minmax(0,1fr) auto;grid-template-rows:auto auto;column-gap:9px;align-items:center;padding:6px 4px;border-radius:8px}\n.vr-row+.vr-row{border-top:1px solid rgba(255,255,255,.05)}\n.vr-row .vr-ci{grid-row:span 2;width:30px;height:30px;border-radius:8px}\n.vr-row>b{font-size:13.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.vr-rv{font-size:11.5px;color:var(--muted);white-space:nowrap;text-align:right}.vr-rv b{font-family:var(--num);color:var(--text)}\n.vr-row.hi .vr-rv b{color:#3DDC97}.vr-row.lo .vr-rv b{color:#FF6B7F}\n.vr-mini{grid-column:2/4;height:3px;margin-top:5px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}\n.vr-mini u{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,rgba(255,255,255,.25),rgba(255,255,255,.6))}\n.vr-col.thr .vr-mini u{background:linear-gradient(90deg,#7A2633,#FF5A6A)}.vr-col.wpn .vr-mini u{background:linear-gradient(90deg,#1E6B4C,#3DDC97)}.vr-col.prc .vr-mini u{background:linear-gradient(90deg,#1F4B7A,#4FA8FF)}\n.vr-lanes .vr-avoid{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:0 16px 16px;padding:10px 12px}\n.vr-lanes .vr-avoid>b{color:#FF8A9A;font-size:12.5px}\n.vr-lanes .vr-avoid span{display:inline-flex;align-items:center;gap:6px}.vr-lanes .vr-avoid span b{color:var(--text);font-size:12.5px}.vr-lanes .vr-avoid small{font-size:11px;color:var(--muted)}\n.vr-lanes .vr-avoid .vr-ci{width:22px;height:22px;border-radius:6px}\n@media (max-width:760px){\n  .vr-lt{padding:12px 12px 8px;gap:8px}.vr-lpl b{font-size:14px}.vr-lpl small{font-size:10.5px}\n  .vr-lb{grid-template-columns:1fr;padding:12px}\n  .vr-bar{margin:0 12px}.vr-lanes .vr-avoid{margin:0 12px 12px}\n}\n/* 밴픽 시뮬레이션 */\n.dr h3{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 12px;font:900 16px var(--kr)}.dr h3 span{font-size:11.5px;font-weight:600;color:var(--muted)}\n.dr-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px}\n.dr-tabs button{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:10px;border:1px solid var(--line2);background:var(--panel2);color:var(--muted);font-weight:800;font-size:13px;cursor:pointer;transition:all .2s}\n.dr-tabs button em{font-style:normal;font-size:11px;color:var(--gold)}\n.dr-tabs button.on{color:var(--text);border-color:var(--gold);background:var(--gold-s)}\n.dr-tabs button.live i{width:8px;height:8px;border-radius:50%;background:#FF3D57;box-shadow:0 0 8px #FF3D57;animation:vsBlink 1.2s infinite}\n.dr-tabs button.live.on{border-color:#FF3D57;background:rgba(255,61,87,.12)}\n.dr-top{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px}\n.dr-top .in{flex:1;min-width:200px}\n.dr-sd{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--muted);font-weight:700}.dr-sd span{margin-right:4px}\n.dr-sd button{height:32px;padding:0 14px;border-radius:9px;border:1px solid var(--line2);background:var(--panel2);color:var(--muted);font-weight:800;cursor:pointer}\n.dr-sd button.on.B{color:#fff;background:#2D6BD8;border-color:#4FA8FF}.dr-sd button.on.R{color:#fff;background:#C8384A;border-color:#FF5A6A}\n.dr-board{display:grid;grid-template-columns:minmax(0,1fr) 92px minmax(0,1fr);gap:10px;align-items:stretch}\n.dr-h{padding:12px;border-radius:14px;border:1px solid var(--line2);min-width:0}\n.dr-h.B{background:linear-gradient(180deg,rgba(79,168,255,.12),rgba(79,168,255,.02))}.dr-h.R{background:linear-gradient(180deg,rgba(255,90,106,.12),rgba(255,90,106,.02))}\n.dr-h.ours{box-shadow:inset 0 0 0 1px rgba(240,198,97,.45)}\n.dr-hh{display:flex;align-items:center;gap:8px;margin-bottom:10px;min-width:0}\n.dr-hh span{flex-shrink:0;white-space:nowrap;font-size:11px;font-weight:900;padding:2px 8px;border-radius:6px;color:#fff}.dr-h.B .dr-hh span{background:#2D6BD8}.dr-h.R .dr-hh span{background:#C8384A}\n.dr-hh b{min-width:0;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dr-hh i{flex-shrink:0;white-space:nowrap;font-style:normal;margin-left:auto;font-size:10.5px;font-weight:900;color:#1A1204;background:var(--gold);padding:1px 7px;border-radius:5px}\n.dr-bans{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}\n.dr-picks{display:flex;flex-direction:column;gap:5px;margin-top:8px}\n.dr-s{position:relative;display:flex;align-items:center;gap:8px;border:1px dashed rgba(255,255,255,.16);background:rgba(0,0,0,.28);border-radius:10px;cursor:pointer;color:var(--dim);transition:border-color .15s,box-shadow .15s,transform .15s;min-width:0;padding:0}\n.dr-s.ban{aspect-ratio:1;justify-content:center;overflow:hidden}\n.dr-s.pick{height:44px;padding:0 8px}\n.dr-s em{font-style:normal;font:800 11px var(--num)}.dr-s.pick em{width:28px;text-align:center}\n.dr-s.ban .vr-ci{width:100%;height:100%;border-radius:9px}\n.dr-s.pick .vr-ci{width:32px;height:32px;border-radius:8px}\n.dr-s.ban.on .vr-ci{filter:grayscale(.85) brightness(.75)}\n.dr-s.ban.on::after{content:'';position:absolute;left:15%;right:15%;top:50%;height:2px;background:#FF5A6A;transform:rotate(-45deg);box-shadow:0 0 6px #FF5A6A}\n.dr-s.pick b{font-size:13px;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.dr-s.on{border-style:solid;border-color:rgba(255,255,255,.12)}\n.dr-s.cur{border:2px solid var(--gold);box-shadow:0 0 0 3px rgba(240,198,97,.18),0 0 18px rgba(240,198,97,.35);animation:drPulse 1.4s ease-in-out infinite}\n@keyframes drPulse{50%{box-shadow:0 0 0 5px rgba(240,198,97,.08),0 0 24px rgba(240,198,97,.5)}}\n.dr-s:hover{transform:translateY(-1px)}\n.dr-mid{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;border-radius:14px;background:rgba(0,0,0,.25);border:1px solid var(--line)}\n.dr-mid b{font:900 30px var(--num);color:var(--gold)}.dr-mid span{font-size:12px;font-weight:800}.dr-mid small{font-size:10.5px;color:var(--muted)}\n.dr-pk{margin-top:12px;padding:12px;border-radius:14px;background:var(--panel2);border:1px solid var(--line)}\n.dr-pkh{display:flex;gap:8px;margin-bottom:10px}.dr-pkh .in{flex:1}\n.dr-sg{display:flex;flex-direction:column;gap:8px;margin-bottom:10px;padding-bottom:10px;border-bottom:1px dashed rgba(255,255,255,.08)}\n.dr-sg small{display:block;font-size:11px;font-weight:800;color:var(--muted);margin-bottom:5px}\n.dr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;max-height:260px;overflow-y:auto;scrollbar-width:thin}\n.dr-grid.sm{max-height:none}\n.dr-c{display:flex;flex-direction:column;align-items:center;gap:3px;padding:5px 2px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--text);cursor:pointer;min-width:0}\n.dr-c:hover:not(:disabled){border-color:var(--gold);background:var(--gold-s)}\n.dr-c .vr-ci{width:40px;height:40px;border-radius:10px}\n.dr-c span{font-size:10.5px;font-weight:700;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.dr-c.used{opacity:.25;cursor:not-allowed}\n.dr-mt{width:100%;margin-top:12px;resize:vertical}\n.dr-act{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:10px}.dr-act .sp{flex:1}\n.dr-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:10px}\n.dr-it{padding:12px;border-radius:14px;border:1px solid var(--line2);background:var(--panel2);animation:vsIn .4s var(--ease) both}\n.dr-ith{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.dr-ith b{font-size:14px}.dr-ith small{margin-left:auto;font-size:10.5px;color:var(--dim)}\n.dr-side{font-size:10.5px;font-weight:900;padding:1px 7px;border-radius:5px;color:#fff}.dr-side.B{background:#2D6BD8}.dr-side.R{background:#C8384A}\n.dr-itb{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:8px;align-items:center;margin-top:10px}\n.dr-itb small{display:block;font-size:10.5px;font-weight:800;color:var(--muted);margin-bottom:4px}\n.dr-arrow{font-size:18px;color:var(--gold)}\n.dr-ics{display:flex;flex-wrap:wrap;gap:3px;margin-bottom:4px}.dr-ics .vr-ci{width:26px;height:26px;border-radius:7px}\n.dr-ics.ban .vr-ci{filter:grayscale(.8) brightness(.8);box-shadow:inset 0 0 0 1px rgba(255,90,106,.6)}\n.dr-memo{margin-top:8px;padding:8px 10px;border-radius:9px;background:rgba(0,0,0,.25);font-size:12px;line-height:1.55;color:var(--text);white-space:pre-wrap;word-break:keep-all}\n.dr-ita{display:flex;gap:6px;margin-top:10px}\n.dr-lnote{flex:1;min-width:200px;font-size:12.5px;color:var(--muted)}.dr-lnote b{color:var(--text)}\n.dr-live{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);grid-template-areas:'b m' 'p m';gap:0 12px;align-items:start}.dr-lb1{grid-area:b}.dr-live .dr-lb{grid-area:p}.dr-live .dr-match{grid-area:m}\n.dr-match{position:sticky;top:12px;display:flex;flex-direction:column;gap:8px}\n.dr-mh{font-size:14px;font-weight:900}.dr-mh span{font-size:11px;font-weight:600;color:var(--muted);margin-left:6px}\n.dr-mi{padding:12px;border-radius:14px;border:1px solid var(--line2);background:var(--panel2);animation:vsIn .35s var(--ease) both}\n.dr-mi.top{border-color:var(--gold);box-shadow:0 0 0 1px rgba(240,198,97,.2),0 10px 30px rgba(240,198,97,.12);background:linear-gradient(180deg,rgba(240,198,97,.1),var(--panel2))}\n.dr-mih{display:flex;align-items:center;justify-content:space-between;gap:8px}.dr-mih b{font-size:13.5px}\n.dr-mtg{font-size:10.5px;font-weight:900;padding:2px 8px;border-radius:99px;color:var(--muted);background:rgba(255,255,255,.06);white-space:nowrap}\n.dr-mtg.full{color:#1A1204;background:var(--gold)}.dr-mtg.part{color:#7DC0FF;background:rgba(79,168,255,.12)}\n.dr-next{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.dr-next small{width:100%;font-size:10.5px;font-weight:800;color:var(--muted)}\n.dr-next span{display:inline-flex;align-items:center;gap:6px;padding:3px 9px 3px 3px;border-radius:99px;background:rgba(0,0,0,.3);border:1px solid var(--line)}\n.dr-next span b{font-size:12px}.dr-next span em{font-style:normal;font-size:10px;color:var(--gold)}\n.dr-next span.gone{opacity:.4;text-decoration:line-through}\n.dr-next .vr-ci{width:26px;height:26px}\n@media (max-width:900px){.dr-live{grid-template-columns:1fr;grid-template-areas:'b' 'm' 'p'}.dr-match{position:static;margin-top:12px}}\n@media (max-width:560px){.dr-board{grid-template-columns:1fr 1fr}.dr-mid{grid-column:1/-1;order:-1;flex-direction:row;padding:6px}.dr-mid b{font-size:20px}\n  .dr-h{padding:8px}.dr-bans{gap:3px}.dr-s.pick{height:38px;padding:0 5px;gap:5px}.dr-s.pick .vr-ci{width:28px;height:28px}.dr-s.pick b{font-size:11.5px}\n  .dr-list{grid-template-columns:1fr}.dr-grid{grid-template-columns:repeat(auto-fill,minmax(56px,1fr))}.dr-c .vr-ci{width:36px;height:36px}}\n\n/* 맞는 시나리오가 없을 때 데이터 추천 */\n.dr-auto{margin-top:4px;padding:12px;border-radius:14px;border:1px solid rgba(124,200,255,.4);background:linear-gradient(180deg,rgba(79,168,255,.1),var(--panel2));animation:vsIn .35s var(--ease) both}\n.dr-auto .dr-mh{margin-bottom:6px}\n.dr-an{font-size:12px;color:var(--muted);margin-bottom:8px}.dr-an b{color:var(--gold)}\n.dr-ab{margin-top:10px}.dr-ab>small{display:block;font-size:11.5px;font-weight:900;color:var(--text);margin-bottom:6px}.dr-ab>small i{font-style:normal;font-weight:600;color:var(--dim);margin-left:4px;font-size:10.5px}\n.dr-auto .dr-next{margin-top:0}\n.dr-auto .dr-next span.own{border-color:rgba(61,220,151,.45);background:rgba(61,220,151,.08)}\n.dr-al{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px;align-items:start;padding:8px 0;border-top:1px solid rgba(255,255,255,.05)}\n.dr-al .vr-ln{min-width:38px;height:24px;font-size:11px}\n.dr-alv{display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:11.5px;color:var(--muted);margin-bottom:5px}\n.dr-alv .vr-ci{width:20px;height:20px;border-radius:6px}.dr-alv b{color:var(--text)}.dr-alv small{color:var(--dim);margin-left:auto}\n.dr-aw{margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(255,61,87,.08);border:1px solid rgba(255,61,87,.3);font-size:12px;color:var(--muted)}.dr-aw b{color:#FF8A9A}\n";

// ══════════════════════════════════════════════════════════════
// ♟️ 롤토체스(TFT) 랭킹 — 롤 내전 · 전적과 완전히 따로 (DB: tft/{cid}/board/{디스코드ID})
//   board : 커뮤니티 랭킹 표 한 덩어리 (한 사람당 작은 요약 한 줄) → 워커 캐시 5분 · 페이지 캐시
//   매치 상세 : 한 번 끝난 판은 안 바뀌어서 워커 캐시(30일)에만 두고 DB 에는 요약만
//   등록 · 갱신 : 디스코드 로그인 + 이 커뮤니티 소환사 계정 등록이 된 사람만 · 갱신은 1시간에 한 번
// ══════════════════════════════════════════════════════════════
const _TFT_COOL = 3600 * 1000;
const _TFT_BOARD_TTL = 300;
// 롤토체스 API 는 라이엇에서 롤과 다른 제품이라, 롤 전용 키로 부르면 403 이 와요
//   → 롤토체스용 키를 RIOT_TFT_API_KEY 에 넣으면 그걸 쓰고, 없으면 RIOT_API_KEY 를 써요
// 어떤 키로 찾은 PUUID 인지 (키를 바꾸면 갱신 때 PUUID 를 다시 찾아요)
function _tftKeyTag(env) { const k = env.RIOT_TFT_API_KEY || env.RIOT_API_KEY || ''; return k.slice(-6); }
async function _tftRiot(env, url) {
  const r = await fetch(url, { headers: { 'X-Riot-Token': env.RIOT_TFT_API_KEY || env.RIOT_API_KEY || '' } });
  if (r.status === 401 || r.status === 403) return { err: r.status, denied: true };
  if (r.status === 404) return { nf: true };
  if (r.status === 429) return { rl: true };
  if (!r.ok) return { err: r.status };
  return { ok: true, data: await r.json() };
}
// 끝난 판 요약은 바뀌지 않으니 워커 캐시에 오래 둬요 (같은 판에 있던 다른 회원도 같이 씀)
async function _tftMatch(env, id) {
  const cache = caches.default, req = new Request('https://cache.roonging.com/tftm-' + encodeURIComponent(id));
  try { const hit = await cache.match(req); if (hit) return await hit.json(); } catch (e) {}
  const r = await _tftRiot(env, `https://asia.api.riotgames.com/tft/match/v1/matches/${encodeURIComponent(id)}`);
  if (!r.ok) return null;
  const i = r.data.info || {};
  // 판 전체에서 필요한 것만 (8명 모두 · 다른 회원 갱신 때도 재사용)
  const m = { q: i.queue_id || 0, t: i.game_datetime || 0, set: i.tft_set_number || 0, p: {} };
  (i.participants || []).forEach(p => {
    m.p[p.puuid] = {
      pl: p.placement, lv: p.level, rd: p.last_round, gd: p.gold_left, dm: p.total_damage_to_players, el: p.players_eliminated,
      tr: (p.traits || []).filter(t => t.tier_current > 0).map(t => [t.name, t.num_units, t.style || 0]),
      un: (p.units || []).map(u => [u.character_id, u.tier || 1, (u.itemNames || u.items || []).length]),
    };
  });
  try { await cache.put(req, new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=2592000' } })); } catch (e) {}
  return m;
}
const _TFT_TIER = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
function _tftScore(r) {
  if (!r || !r.t) return -1;
  const ti = _TFT_TIER.indexOf(r.t); if (ti < 0) return -1;
  const div = { I: 4, II: 3, III: 2, IV: 1 }[r.d] || 4;
  return ti >= 7 ? 7 * 400 + (r.lp || 0) : ti * 400 + (div - 1) * 100 + (r.lp || 0);
}
// 라이엇에서 계정 · 랭크 · 최근 10판을 가져와 랭킹 한 줄로 요약
async function _tftBuild(env, puuid, prev) {
  const [sm, lg, ids] = await Promise.all([
    _tftRiot(env, `https://kr.api.riotgames.com/tft/summoner/v1/summoners/by-puuid/${puuid}`),
    _tftRiot(env, `https://kr.api.riotgames.com/tft/league/v1/by-puuid/${puuid}`),
    _tftRiot(env, `https://asia.api.riotgames.com/tft/match/v1/matches/by-puuid/${puuid}/ids?start=0&count=10`),
  ]);
  if (sm.rl || lg.rl || ids.rl) return { error: '라이엇 서버가 바빠요 · 잠시 뒤 다시 시도해 주세요', rl: true };
  if (lg.denied || sm.denied || ids.denied) return { error: '라이엇 API 키에 롤토체스(TFT) 사용 권한이 없어요 · 관리자에게 알려 주세요 (403)', denied: true };
  if (!lg.ok && !sm.ok) return { error: '롤토체스 정보를 불러오지 못했어요 (' + (lg.err || sm.err || '?') + ')' };
  const row = {};
  if (sm.ok) { row.ic = sm.data.profileIconId || 0; row.lv = sm.data.summonerLevel || 0; }
  (lg.ok ? lg.data : []).forEach(e => {
    if (e.queueType === 'RANKED_TFT') row.r = { t: e.tier, d: e.rank, lp: e.leaguePoints || 0, w: e.wins || 0, l: e.losses || 0 };
    else if (e.queueType === 'RANKED_TFT_DOUBLE_UP') row.du = { t: e.tier, d: e.rank, lp: e.leaguePoints || 0 };
    else if (e.queueType === 'RANKED_TFT_TURBO') row.tb = { t: e.ratedTier || '', r: e.ratedRating || 0 };
  });
  // 지난 갱신 대비 LP 변화
  const now = _tftScore(row.r), before = prev && prev.r ? _tftScore(prev.r) : -1;
  if (now >= 0 && before >= 0) row.dl = now - before; else if (prev && typeof prev.dl === 'number' && now === before) row.dl = 0;
  // 최근 10판
  const list = ids.ok ? (ids.data || []).slice(0, 10) : [];
  const ms = await Promise.all(list.map(id => _tftMatch(env, id).catch(() => null)));
  const g = [], trC = {}, unC = {};
  const sum = { pl: 0, lv: 0, dm: 0, el: 0, gd: 0, rd: 0, n: 0 };
  ms.forEach(m => {
    if (!m || !m.p[puuid]) return; const p = m.p[puuid];
    g.push([p.pl, m.q, m.t]);
    sum.pl += p.pl; sum.lv += p.lv || 0; sum.dm += p.dm || 0; sum.el += p.el || 0; sum.gd += p.gd || 0; sum.rd += p.rd || 0; sum.n++;
    p.tr.forEach(t => { if (t[2] >= 2) { const c = trC[t[0]] || (trC[t[0]] = [0, 0]); c[0]++; c[1] += t[2]; } });
    p.un.forEach(u => { const c = unC[u[0]] || (unC[u[0]] = [0, 0]); c[0]++; c[1] = Math.max(c[1], u[1]); });
  });
  row.g = g;
  if (sum.n) {
    const n = sum.n, r1 = (v) => Math.round(v * 10) / 10;
    row.s = { avg: r1(sum.pl / n), t4: Math.round(g.filter(x => x[0] <= 4).length / n * 100), w: g.filter(x => x[0] === 1).length, lv: r1(sum.lv / n), dm: Math.round(sum.dm / n), el: r1(sum.el / n), gd: Math.round(sum.gd / n), rd: Math.round(sum.rd / n), n };
  }
  row.tr = Object.entries(trC).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, 3).map(([k, v]) => [k, v[0]]);
  row.un = Object.entries(unC).sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1]).slice(0, 3).map(([k, v]) => [k, v[0], v[1]]);
  return { row };
}
async function _tftBoard(env, cid, fresh) {
  const key = 'tft-board-' + cid;
  if (fresh) { try { await invalidateCache(key); } catch (e) {} }
  return await cachedFetch(key, async () => {
    const r = await fetch(`${env.FB_DATABASE_URL}/tft/${cid}/board.json${env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : ''}`);
    return r.ok ? ((await r.json()) || {}) : {};
  }, _TFT_BOARD_TTL);
}
async function handleTft(request, env) {
  let body; try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(body.cid || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: 'cid' }, 400);
  const op = body.op;
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  if (op === 'board') {
    const b = await _tftBoard(env, cid, false);
    return new Response(JSON.stringify({ ok: true, board: b, at: Date.now() }), { headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' } });
  }
  // 여기부터 본인만
  const d = body.dtoken ? _dmVerifyDiscord(body.dtoken) : null;
  if (!d) return json({ ok: false, error: '디스코드 로그인이 필요해요 (다시 로그인해 주세요)', relogin: true }, 401);
  const did = String(d.did);
  const rowUrl = `${dbUrl}/tft/${cid}/board/${did}.json${authQ}`;
  const prevRes = await fetch(rowUrl); const prev = prevRes.ok ? await prevRes.json() : null;
  if (op === 'remove') {
    await fetch(rowUrl, { method: 'DELETE' });
    await _tftBoard(env, cid, true);
    return json({ ok: true });
  }
  if (op !== 'register' && op !== 'refresh') return json({ ok: false, error: 'bad op' }, 400);
  // 이 커뮤니티에 소환사 계정 등록이 되어 있어야 해요 (표에는 이 롤 계정 이름이 나와요)
  const prof = await _getSummonerProfile(env, cid, did, false);
  if (!prof || prof.error) return json({ ok: false, error: '먼저 이 커뮤니티에 소환사 계정을 등록해 주세요 (디스코드 내전 포스트의 🎮 소환사 계정 등록)', nolink: true }, 403);
  const now = Date.now();
  if (prev && prev.up && now - prev.up < _TFT_COOL) {
    const left = Math.ceil((_TFT_COOL - (now - prev.up)) / 60000);
    return json({ ok: false, error: left + '분 뒤에 다시 갱신할 수 있어요', cool: prev.up + _TFT_COOL, row: prev }, 429);
  }
  let tftName, tftTag, puuid;
  if (op === 'register') {
    const other = !!body.other;
    tftName = String(other ? body.name || '' : prof.riotName || '').trim().slice(0, 40);
    tftTag = String(other ? body.tag || '' : prof.riotTag || '').trim().replace(/^#/, '').slice(0, 10);
    if (!tftName || !tftTag) return json({ ok: false, error: '라이엇 ID를 이름#태그 형식으로 넣어 주세요' }, 400);
    // PUUID 는 API 키마다 다르게 암호화돼요 → 롤 쪽에 저장된 PUUID 는 못 쓰고, 롤토체스 키로 다시 찾아요
    const a = await _tftRiot(env, `https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(tftName)}/${encodeURIComponent(tftTag)}`);
    if (a.nf) return json({ ok: false, error: '"' + tftName + '#' + tftTag + '" 계정을 찾을 수 없어요' }, 404);
    if (a.denied) return json({ ok: false, error: '라이엇 API 키가 올바르지 않아요 (RIOT_TFT_API_KEY 확인)' }, 502);
    if (!a.ok || !a.data || !a.data.puuid) return json({ ok: false, error: '라이엇 계정 조회에 실패했어요 · 잠시 뒤 다시 시도해 주세요' }, 502);
    puuid = a.data.puuid;
  } else {
    if (!prev || !prev.pu) return json({ ok: false, error: '먼저 롤토체스 계정을 등록해 주세요' }, 400);
    puuid = prev.pu; tftName = (prev.tn || '').split('#')[0]; tftTag = (prev.tn || '').split('#')[1] || '';
    if (!prev.tn) { tftName = prof.riotName; tftTag = prof.riotTag; }
    if (prev.pk !== _tftKeyTag(env)) {
      const a2 = await _tftRiot(env, `https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(tftName)}/${encodeURIComponent(tftTag)}`);
      if (a2.ok && a2.data && a2.data.puuid) puuid = a2.data.puuid;
      else return json({ ok: false, error: '라이엇 계정을 다시 찾지 못했어요 · 계정 바꾸기로 다시 등록해 주세요' }, 502);
    }
  }
  const same = op === 'register' ? !body.other || (tftName.toLowerCase() === String(prof.riotName || '').toLowerCase() && tftTag.toLowerCase() === String(prof.riotTag || '').toLowerCase()) : !prev.tn;
  const keepPrev = prev && (prev.pu === puuid || ((prev.tn || '') === (same ? '' : tftName + '#' + tftTag) && prev.pk !== _tftKeyTag(env))) ? prev : null;   // 다른 계정으로 바꾸면 LP 변화는 새로
  const b = await _tftBuild(env, puuid, keepPrev);
  if (b.error) return json({ ok: false, error: b.error }, b.rl ? 429 : 502);
  const row = Object.assign(b.row, {
    ln: (prof.riotName || '') + '#' + (prof.riotTag || ''),   // 표에 보이는 이름 = 이 커뮤니티에 등록한 롤 계정
    pu: puuid, pk: _tftKeyTag(env), up: now, rg: (keepPrev && keepPrev.rg) || now,
  });
  if (!same) row.tn = tftName + '#' + tftTag;   // 롤 계정과 다른 롤토체스 계정이면
  const w = await fetch(rowUrl, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(row) });
  if (!w.ok) return json({ ok: false, error: '저장하지 못했어요' }, 500);
  await _tftBoard(env, cid, true);
  return json({ ok: true, row, did });
}

// ══ 일반 관리자 닉네임 (유저가 관리자를 알아볼 수 있는 이름) ══
//   admin/{id}/nickname · 한 커뮤니티 안에서 겹치지 않게 admin_nicks/{cid}/{키} = 관리자 아이디 로 자리를 잡아요
function _adminNickKey(n) {
  const s = String(n || '').normalize('NFC').toLowerCase().replace(/\s+/g, '');
  let h = ''; for (const ch of s) h += ch.codePointAt(0).toString(36) + '_';
  return h.slice(0, 700);
}
async function handleAdminNickname(request, env) {
  let body; try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const session = getSession(body.token);
  if (!session || session.role !== 'admin' || !session.id) return json({ ok: false, error: '관리자 로그인이 필요해요', relogin: true }, 401);
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const id = String(session.id);
  const meRes = await fetch(`${dbUrl}/admin/${encodeURIComponent(id)}.json${authQ}`);
  const me = meRes.ok ? await meRes.json() : null;
  if (!me) return json({ ok: false, error: '관리자 계정을 찾을 수 없어요', relogin: true }, 404);
  const cid = String(me.communityId || session.communityId || '');
  if (body.op === 'get') return json({ ok: true, nickname: me.nickname || '' });
  // 저장
  const nick = String(body.nickname || '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (nick.length < 2 || nick.length > 16) return json({ ok: false, error: '닉네임은 2~16자로 지어 주세요' }, 400);
  if (/^(관리자|운영자|admin|master|마스터|진행자|—|-)$/i.test(nick)) return json({ ok: false, error: '누군지 알아볼 수 있는 닉네임으로 지어 주세요' }, 400);
  if (!cid) return json({ ok: false, error: '커뮤니티 정보가 없는 계정이에요' }, 400);
  const key = _adminNickKey(nick), oldKey = me.nickname ? _adminNickKey(me.nickname) : '';
  const slotUrl = `${dbUrl}/admin_nicks/${encodeURIComponent(cid)}/${key}.json${authQ}`;
  try {
    const tx = await _fbTx(slotUrl, async cur => {
      if (cur && cur !== id) {
        // 자리 주인이 아직 같은 커뮤니티에서 그 닉네임을 쓰고 있으면 겹침 · 아니면(지운 계정 등) 넘겨받아요
        const o = await fetch(`${dbUrl}/admin/${encodeURIComponent(cur)}.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null);
        if (o && String(o.communityId || '') === cid && o.nickname && _adminNickKey(o.nickname) === key) return { abort: 'dup' };
      }
      return { value: id, result: true };
    });
    if (tx.aborted) return json({ ok: false, error: '"' + nick + '"은(는) 이 커뮤니티의 다른 관리자가 쓰고 있어요' }, 409);
  } catch (e) { return json({ ok: false, error: e.message }, 500); }
  await fetch(`${dbUrl}/admin/${encodeURIComponent(id)}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: nick, nicknameAt: Date.now() }) });
  if (oldKey && oldKey !== key) {
    // 예전 닉네임 자리 비우기 (내 것일 때만)
    try { await _fbTx(`${dbUrl}/admin_nicks/${encodeURIComponent(cid)}/${oldKey}.json${authQ}`, cur => cur === id ? { value: null, result: true } : { abort: 'other' }); } catch (e) {}
  }
  return json({ ok: true, nickname: nick });
}

// ══════════════════════════════════════════════════════════════
// 💰 포인트 (커뮤니티 화폐) — 커뮤니티마다 따로 · 지갑 주인 = 디스코드 계정 (소환사 계정 등록한 사람만)
//   points/{cid}/cfg            : { unit:'RC', name:'룽코인', feePct, attend:{ on, amt } }  (마스터만 수정)
//   points/{cid}/wallets/{did}  : { bal, at, ln(롤 계정), dn(디스코드 이름), inS, outS, n, lastTx, lastAtt }
//   points/{cid}/log/{id}       : 모든 흐름 (생성 · 지급 · 회수 · 출석 · 송금 · 수수료 소각)
//   points/{cid}/wlog/{did}/{id}: 지갑별 내역 (본인 조회를 가볍게)
//   points/{cid}/stats/d/{YYYYMMDD}: 하루 합계 { mint, burn, vol, tx, att } — 서버 increment 로 더해요
// ══════════════════════════════════════════════════════════════
const _PT_DEF = { unit: 'RC', name: '룽코인', feePct: 0, sendOn: true, attend: { on: false, amt: 10 }, match: { on: false, win: 0, lose: 0 }, alert: { on: false, amt: 0, ch: '' } };
function _ptDay(ms) { return new Date((ms || Date.now()) + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); }
function _ptInt(v) { const n = Math.floor(Number(v)); return isFinite(n) ? n : 0; }
// ══════════════════════════════════════════════════════════════
// ⚔️ 내전 보상 — 5단계 결과(승자가 정해진 판)마다 이긴 판 / 진 판 보상
//   · 포인트 경제 설정에서 켠 커뮤니티만 (points/{cid}/cfg/match = { on, win, lose })
//   · 부계정으로 뛴 판은 그 부계정이 엮인 본계정 지갑으로 · 지갑이 없으면 안 줘요
//   · 내전마다 "지금 줘야 할 금액"을 다시 계산해서 이미 준 만큼과의 차이만 주고 받아요
//     → 같은 결과를 여러 번 저장해도 한 번만 · 승자를 고치면 그만큼만 바로잡아요
//   · 금액은 그 내전에서 처음 보상할 때의 설정으로 고정 (points/{cid}/mrcfg/{matchId}) — 나중에 설정을 바꿔도 지난 내전은 그대로
//   · 이미 준 금액은 지갑 안 mr/{matchId} = { a, w, l, t } 에 (30일 지난 기록은 정리)
//   · 지갑 전체를 한 번에 읽고 쓰는 트랜잭션이라 동시 저장에도 두 번 주지 않아요
async function _ptMatchReward(env, cid, mid) {
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(cid || '')) || !/^[A-Za-z0-9_-]{1,120}$/.test(String(mid || ''))) return { skip: 'id' };
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const P = `${dbUrl}/points/${cid}`;
  const rj = async (u) => { const r = await fetch(u); return r.ok ? await r.json() : null; };
  const cfgAll = await rj(`${P}/cfg.json${authQ}`) || {};
  const live = cfgAll.match;
  if (!live || !live.on) return { skip: 'off' };
  const bigCfg = Object.assign({}, _PT_DEF, cfgAll, { alert: Object.assign({}, _PT_DEF.alert, cfgAll.alert || {}) });
  const bigLines = [];
  const base = `${dbUrl}/communities/${cid}/matches/${mid}`;
  const [rms0, mems0, mname, profiles, fixed, alias0] = await Promise.all([
    rj(`${base}/_resultMatches.json${authQ}`), rj(`${base}/_members.json${authQ}`), rj(`${base}/name.json${authQ}`),
    rj(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`), rj(`${P}/mrcfg/${mid}.json${authQ}`), rj(`${P}/alias.json${authQ}`),
  ]);
  const alias = alias0 || {};
  const games = _arArr(rms0).filter(rm => rm && (rm.winner === 'a' || rm.winner === 'b') && rm.teamA && rm.teamB);
  // 금액: 이 내전에서 처음 보상할 때의 설정으로 고정
  let amt = fixed;
  if (!amt && games.length) {
    amt = { win: Math.max(0, _ptInt(live.win)), lose: Math.max(0, _ptInt(live.lose)), t: Date.now() };
    await fetch(`${P}/mrcfg/${mid}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(amt) }).catch(() => {});
  }
  amt = amt || { win: 0, lose: 0 };
  // 멤버 → 디스코드 id (부계정이면 본계정)
  const subByPuu = {}, subByKey = {}, mainByPuu = {}, mainByKey = {};
  for (const [k, p] of Object.entries(profiles || {})) {
    if (!p) continue;
    const did = String(p.discordId || k);
    if (p.riotPuuid) mainByPuu[p.riotPuuid] = did;
    if (p.riotName) mainByKey[_arKey(p.riotName, p.riotTag)] = did;
    const blk = p.subBlock || {};
    for (const [sk, a] of Object.entries(p.subAccounts || {})) {
      if (!a || blk[sk] || (a.riotPuuid && blk[_subKey(a.riotPuuid)])) continue;
      if (a.riotPuuid && a.riotPuuid !== p.riotPuuid) subByPuu[a.riotPuuid] = did;
      if (a.riotName) { const key = _arKey(a.riotName, a.riotTag); if (key !== _arKey(p.riotName, p.riotTag)) subByKey[key] = did; }
    }
  }
  const memById = {}, puuOfDid = {};
  _arArr(mems0).forEach(x => { if (x && x.id != null) memById[String(x.id)] = x; });
  for (const [k, p] of Object.entries(profiles || {})) if (p && p.riotPuuid) puuOfDid[String(p.discordId || k)] = p.riotPuuid;
  // 받을 지갑 후보: 디스코드(부계정이면 본계정) → 그 디스코드 소환사의 소환사 지갑 → 그 판 계정의 소환사 지갑
  const candsOf = (m) => {
    const full = memById[String(m.id)] || {};
    const puu = m.puuid || full.puuid || '', key = _arKey(m.name || full.name, m.tag || full.tag);
    const dsc = m.discordId || full.discordId;
    const d = (puu && subByPuu[puu]) || subByKey[key] || (dsc && /^\d{5,25}$/.test(String(dsc)) ? String(dsc) : null) || (puu && mainByPuu[puu]) || mainByKey[key] || null;
    return [puu && alias[puu] ? String(alias[puu]) : null, d, d && puuOfDid[d] ? _ptSwKey(puuOfDid[d]) : null, puu ? _ptSwKey(puu) : null].filter(Boolean);
  };
  const plays = games.map(rm => [['a', rm.teamA], ['b', rm.teamB]].map(([side, t]) => ({ win: rm.winner === side, cands: _arArr(t.members).map(candsOf) })));
  let want = {};
  const buildWant = (cur) => {
    want = {};
    plays.forEach(g => g.forEach(tm => {
      const seen = new Set();
      tm.cands.forEach(cs => {
        const d = cs.find(k => cur[k]); if (!d || seen.has(d)) return; seen.add(d);
        const W = want[d] || (want[d] = { a: 0, w: 0, l: 0 });
        if (tm.win) { W.a += amt.win; W.w++; } else { W.a += amt.lose; W.l++; }
      });
    }));
  };
  const now = Date.now(), cut = now - 30 * 864e5;
  let changes = [];
  const tx = await _fbTx(`${P}/wallets.json${authQ}`, cur => {
    changes = [];
    if (!cur || typeof cur !== 'object') return { abort: 'nowallet' };
    buildWant(cur);
    const nx = Object.assign({}, cur);
    const dids = new Set(Object.keys(want));
    Object.keys(cur).forEach(d => { if (cur[d] && cur[d].mr && cur[d].mr[mid]) dids.add(d); });
    for (const d of dids) {
      const w = cur[d]; if (!w) continue;   // 지갑이 없으면 안 줘요
      const had = (w.mr && w.mr[mid]) || null, prevA = had ? _ptInt(had.a) : 0;
      // 🔒 거래 정지: 이 내전 보상은 주지도 회수하지도 않아요 · 정지 중에 처음 만난 내전은 frz 표시로 영영 건너뛰어요
      if (had && had.frz) continue;
      if (w.frz) {
        if (!had && want[d]) { const mr0 = Object.assign({}, w.mr || {}); mr0[mid] = { a: 0, w: 0, l: 0, t: now, frz: 1 }; nx[d] = Object.assign({}, w, { mr: mr0 }); }
        continue;
      }
      const tg = want[d] || { a: 0, w: 0, l: 0 };
      if (tg.a === prevA && (!had || (had.w === tg.w && had.l === tg.l))) continue;
      const bal = _ptInt(w.bal);
      let diff = tg.a - prevA; if (bal + diff < 0) diff = -bal;   // 이미 쓴 만큼은 0 아래로 내리지 않아요
      const mr = {};
      Object.entries(w.mr || {}).forEach(([k, v]) => { if (v && _ptInt(v.t) >= cut && k !== mid) mr[k] = v; });
      if (tg.a > 0 || tg.w || tg.l) mr[mid] = { a: tg.a, w: tg.w, l: tg.l, t: now };
      const n = Object.assign({}, w, { bal: bal + diff, mr: Object.keys(mr).length ? mr : null });
      if (diff) { n.lastTx = now; n.n = _ptInt(w.n) + 1; if (diff > 0) n.inS = _ptInt(w.inS) + diff; else n.outS = _ptInt(w.outS) - diff; }
      nx[d] = n;
      if (diff) changes.push({ d, diff, ln: w.ln || '', bal: n.bal, w: tg.w, l: tg.l });
    }
    if (nx === cur || !Object.keys(nx).some(k => nx[k] !== cur[k])) return { abort: 'same' };
    return { value: nx, result: true };
  }).catch(e => ({ aborted: true, result: e.message }));
  // 이 내전에서 보상한 게임 코드 (수동 매치 입력에서 중복 확인용)
  const mc = {}; games.forEach(rm => { const c = String(rm.customCode || '').trim(); if (/^[A-Z]{2,4}\d?_\d{5,}$/.test(c)) mc[c] = { mid, t: now, name: String(mname || '내전').slice(0, 40) }; });
  if (Object.keys(mc).length) await fetch(`${P}/mcodes.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mc) }).catch(() => {});
  if (tx.aborted || !changes.length) return { ok: true, changed: 0, why: tx.aborted ? tx.result : '' };
  // 흐름 기록 + 하루 합계
  const upd = {}, d0 = _ptDay(now);
  let mint = 0, burn = 0;
  changes.forEach((c, i) => {
    const id = now.toString(36).padStart(9, '0') + String(i).padStart(3, '0') + Math.random().toString(36).slice(2, 5);
    const ent = c.diff > 0
      ? { t: now, k: 'match', a: c.diff, to: c.d, tn: c.ln, b2: c.bal, m: `${String(mname || '내전').slice(0, 40)} · ${c.w}승 ${c.l}패` }
      : { t: now, k: 'match', a: -c.diff, fr: c.d, fn: c.ln, b1: c.bal, m: `${String(mname || '내전').slice(0, 40)} · 결과 수정으로 회수 (${c.w}승 ${c.l}패)` };
    if (_ptIsBig(bigCfg, ent)) { ent.big = 1; bigLines.push(_ptBigLine(bigCfg, ent)); }
    upd[`log/${id}`] = ent; upd[`wlog/${c.d}/${id}`] = ent; upd[`mlog/${id}`] = Object.assign({ src: 'auto', mid }, ent);
    if (c.diff > 0) mint += c.diff; else burn -= c.diff;
  });
  if (mint) upd[`stats/d/${d0}/mint`] = { '.sv': { increment: mint } };
  if (burn) upd[`stats/d/${d0}/burn`] = { '.sv': { increment: burn } };
  upd[`stats/d/${d0}/tx`] = { '.sv': { increment: changes.length } };
  upd[`stats/d/${d0}/mtc`] = { '.sv': { increment: mint } };
  await fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) }).catch(() => {});
  try { await invalidateCache('pt-econ-' + cid); await invalidateCache('pt-dir-' + cid); } catch (x) {}
  await _ptBigNotify(env, bigCfg, bigLines);
  return { ok: true, changed: changes.length, mint, burn };
}
// 🚨 큰 금액 이동 감시 — 설정한 금액 이상이 움직이면 로그에 big 표시 + 디스코드 알림
const _PT_BIG_NAME = { send: '💸 송금', grant: '🎁 지급', revoke: '↩️ 회수', buy: '🛍️ 상점 구매', refund: '↩️ 상점 환불', attend: '📅 출석 보상', match: '⚔️ 내전 보상', csv: '📄 CSV 반영', wm: '🎯 주간 미션 보상' };
function _ptIsBig(cfg, e) { const al = cfg && cfg.alert; return !!(al && al.on && _ptInt(al.amt) > 0 && _PT_BIG_NAME[e.k] && _ptInt(e.a) >= _ptInt(al.amt)); }
function _ptBigLine(cfg, e) {
  const u = cfg.unit || '', f = (n) => _ptInt(n).toLocaleString('en-US');
  const from = e.fn || (e.k === 'grant' || e.k === 'attend' || ((e.k === 'match' || e.k === 'csv') && e.to) ? '발행' : e.k === 'refund' ? '상점' : '-');
  const to = e.tn || (e.k === 'revoke' || ((e.k === 'match' || e.k === 'csv') && e.fr) ? '소각' : e.k === 'buy' ? '상점' : '-');
  return `${_PT_BIG_NAME[e.k] || e.k} **${f(e.a)} ${u}**${e.f ? ` (수수료 ${f(e.f)})` : ''} · ${from} → ${to}${e.by ? ` · 처리 ${e.by}` : ''}${e.m ? ` · ${String(e.m).slice(0, 80)}` : ''}`;
}
async function _ptBigNotify(env, cfg, lines) {
  const ch = cfg && cfg.alert && cfg.alert.ch;
  if (!lines.length || !ch || !/^\d{5,25}$/.test(String(ch)) || !env.DISCORD_BOT_TOKEN) return;
  const text = `🚨 **큰 금액 이동** (기준 ${_ptInt(cfg.alert.amt).toLocaleString('en-US')} ${cfg.unit || ''} 이상)\n` + lines.slice(0, 15).map(l => '• ' + l).join('\n') + (lines.length > 15 ? `\n… 외 ${lines.length - 15}건` : '');
  try { await fetch(`https://discord.com/api/v10/channels/${ch}/messages`, { method: 'POST', headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text.slice(0, 1900), allowed_mentions: { parse: [] } }) }); } catch (e) {}
}
// ══ 🎮 소환사 지갑 (디스코드 없이 라이엇 계정으로 만든 지갑) ══
//   키: r_{라이엇 puuid} · { bal, ln, puuid, dlPuuid, sw: 1 } · 받기(내전 보상 · 지급 · CSV)만 · 쓰기는 관리자가 대신(상점)
//   나중에 같은 소환사(본계정 · 부계정)를 등록한 디스코드 계정이 지갑을 열면 자동으로 합쳐요
const _PT_WID = /^(\d{5,25}|r_[A-Za-z0-9_-]{20,100})$/;
function _ptSwKey(puu) { return 'r_' + String(puu || '').replace(/[^A-Za-z0-9_-]/g, ''); }
function _ptNewWallet(ln, dn, extra) { return Object.assign({ bal: 0, at: Date.now(), ln: String(ln || '').slice(0, 60), dn: String(dn || '').slice(0, 40), inS: 0, outS: 0, n: 0 }, extra || {}); }
// 소환사명#태그로 지갑 찾기 · 없으면 만들기 (디스코드 등록이 있으면 그 디스코드 지갑 · 부계정이면 본계정 · 아니면 소환사 지갑)
async function _ptSwEnsure(env, cid, name, tag) {
  name = String(name || '').trim().slice(0, 40); tag = String(tag || '').trim().replace(/^#/, '').slice(0, 10);
  if (!name || !tag) return { error: '소환사명#태그를 넣어 주세요' };
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const P = `${dbUrl}/points/${cid}`;
  const rp = await _riotPuuidByRiotId(env, name, tag);
  if (rp && rp.notFound) return { error: `"${name}#${tag}" 라이엇 계정을 찾지 못했어요` };
  if (!rp || !rp.ok) return { error: '라이엇 계정 확인에 실패했어요 · 잠시 후 다시 해 주세요' };
  const profiles = await fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null) || {};
  let did = '', prof = null;
  for (const [k, p] of Object.entries(profiles)) { if (p && p.riotPuuid === rp.puuid) { did = String(p.discordId || k); prof = p; break; } }
  if (!did) for (const [k, p] of Object.entries(profiles)) {
    if (!p) continue; const blk = p.subBlock || {};
    if (Object.entries(p.subAccounts || {}).some(([sk, a]) => a && a.riotPuuid === rp.puuid && !blk[sk] && !blk[_subKey(rp.puuid)])) { did = String(p.discordId || k); prof = p; break; }
  }
  const wid = did || _ptSwKey(rp.puuid);
  let ln = prof ? (prof.riotName + '#' + (prof.riotTag || '')) : name + '#' + tag, extra = null;
  if (!did) { const dl = await _dlPuuidByRiotId(env, name, tag); extra = { puuid: rp.puuid, sw: 1 }; if (dl) extra.dlPuuid = dl; }
  const tx = await _fbTx(`${P}/wallets/${wid}.json${authQ}`, cur => cur ? { abort: 'exists' } : { value: _ptNewWallet(ln, prof ? prof.discordName : '', extra), result: true });
  const w = await fetch(`${P}/wallets/${wid}.json${authQ}`).then(r => r.json()).catch(() => null);
  return { wid, ln: (w && w.ln) || ln, created: !tx.aborted, sw: !did, bal: w ? _ptInt(w.bal) : 0, sub: !!(prof && prof.riotPuuid !== rp.puuid) };
}
// 디스코드 지갑에 같은 소환사(본계정 · 부계정)의 소환사 지갑 합치기 (잔액 · 합계 · 내전 보상 기록 · 내역 · 보관함)
async function _ptSwMerge(env, cid, did, prof) {
  if (!prof) return null;
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const P = `${dbUrl}/points/${cid}`, blk = prof.subBlock || {};
  const puus = [prof.riotPuuid].concat(Object.entries(prof.subAccounts || {}).filter(([sk, a]) => a && a.riotPuuid && !blk[sk]).map(([, a]) => a.riotPuuid)).filter(Boolean).slice(0, 8);
  const keys = [...new Set(puus.map(_ptSwKey))];
  if (!keys.length) return null;
  const ex = await Promise.all(keys.map(k => fetch(`${P}/wallets/${k}/bal.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null)));
  const srcK = keys.filter((k, i) => ex[i] !== null && ex[i] !== undefined);
  if (!srcK.length) return null;
  const now = Date.now(), ln = prof.riotName ? prof.riotName + '#' + (prof.riotTag || '') : '';
  let moved = [];
  const tx = await _fbTx(`${P}/wallets.json${authQ}`, cur => {
    moved = [];
    if (!cur) return { abort: 'none' };
    const nx = Object.assign({}, cur);
    if (cur[did] && cur[did].frz) return { abort: 'frozen' };   // 🔒 거래 정지된 지갑엔 합치지 않아요
    let dst = Object.assign({}, cur[did] || _ptNewWallet(ln, prof.discordName || ''));
    srcK.forEach(k => {
      const sw = cur[k]; if (!sw || sw.frz) return;
      dst.bal = _ptInt(dst.bal) + _ptInt(sw.bal); dst.inS = _ptInt(dst.inS) + _ptInt(sw.inS); dst.outS = _ptInt(dst.outS) + _ptInt(sw.outS); dst.n = _ptInt(dst.n) + _ptInt(sw.n);
      if (sw.at && (!dst.at || sw.at < dst.at)) dst.at = sw.at;
      if (sw.mr) { const mr = Object.assign({}, dst.mr || {}); Object.entries(sw.mr).forEach(([m, v]) => { const o = mr[m] || { a: 0, w: 0, l: 0, t: 0 }; mr[m] = { a: _ptInt(o.a) + _ptInt(v.a), w: _ptInt(o.w) + _ptInt(v.w), l: _ptInt(o.l) + _ptInt(v.l), t: Math.max(_ptInt(o.t), _ptInt(v.t)) }; }); dst.mr = mr; }
      delete nx[k]; moved.push({ k, bal: _ptInt(sw.bal), ln: sw.ln || '' });
    });
    if (!moved.length) return { abort: 'none' };
    if (ln) dst.ln = ln; dst.lastTx = now;
    nx[did] = dst;
    return { value: nx, result: dst };
  }).catch(e => ({ aborted: true, result: e.message }));
  if (tx.aborted) return null;
  // 내역 · 보관함 옮기기 (소환사 지갑 키 → 디스코드 id)
  for (const m of moved) {
    try {
      const h = await fetch(`${P}/wlog/${m.k}.json${authQ}`).then(r => r.ok ? r.json() : null);
      if (h) {
        const fix = {}; Object.entries(h).forEach(([id, e]) => { const x = Object.assign({}, e); if (x.to === m.k) x.to = did; if (x.fr === m.k) x.fr = did; fix[id] = x; });
        await fetch(`${P}/wlog/${did}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fix) });
        await fetch(`${P}/wlog/${m.k}.json${authQ}`, { method: 'DELETE' });
      }
      const uo = await fetch(`${P}/shop/uorders/${m.k}.json${authQ}`).then(r => r.ok ? r.json() : null);
      if (uo) {
        const up = {}; Object.entries(uo).forEach(([oid, o]) => { up[`uorders/${did}/${oid}`] = o; up[`uorders/${m.k}/${oid}`] = null; up[`orders/${oid}/did`] = did; });
        await fetch(`${P}/shop.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(up) });
      }
    } catch (e) {}
  }
  const upd = {}, d0 = _ptDay(now);
  moved.forEach((m, i) => {
    const id = now.toString(36).padStart(9, '0') + 'l' + i + Math.random().toString(36).slice(2, 5);
    const ent = { t: now, k: 'link', a: m.bal, fr: m.k, fn: m.ln, to: did, tn: tx.result.ln || ln, b2: tx.result.bal, m: '디스코드 연동으로 소환사 지갑을 합쳤어요' };
    upd[`log/${id}`] = ent; upd[`wlog/${did}/${id}`] = ent;
  });
  upd[`stats/d/${d0}/tx`] = { '.sv': { increment: moved.length } };
  await fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) }).catch(() => {});
  try { await invalidateCache('pt-econ-' + cid); await invalidateCache('pt-dir-' + cid); } catch (x) {}
  return { merged: moved.length, amount: moved.reduce((a, m) => a + m.bal, 0) };
}
// 자동 결과 저장 뒤 남겨 둔 '보상 대기'를 1개씩 처리 (포인트 요청이 올 때마다)
async function _ptMatchQueueRun(env, cid) {
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const QS = authQ ? authQ + '&' : '?';
  const r = await fetch(`${dbUrl}/points/${cid}/mrq.json${QS}orderBy="$key"&limitToFirst=1`);
  const q = r.ok ? await r.json() : null;
  const mid = q && Object.keys(q)[0];
  if (!mid) return;
  await fetch(`${dbUrl}/points/${cid}/mrq/${mid}.json${authQ}`, { method: 'DELETE' }).catch(() => {});
  await _ptMatchReward(env, cid, mid).catch(e => console.warn('[pt-match-q]', e.message));
}
async function handlePoints(request, env) {
  let body; try { body = await request.json(); } catch (e) { return json({ ok: false, error: 'bad request' }, 400); }
  const cid = String(body.cid || '');
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(cid)) return json({ ok: false, error: 'cid' }, 400);
  await _ptMatchQueueRun(env, cid).catch(() => {});
  const op = String(body.op || '');
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const P = `${dbUrl}/points/${cid}`, QS = authQ ? authQ + '&' : '?';
  const rd = async (path) => { const r = await fetch(`${P}/${path}.json${authQ}`); return r.ok ? await r.json() : null; };
  const cfgOf = async () => { const c = await rd('cfg') || {}; return Object.assign({}, _PT_DEF, c, { attend: Object.assign({}, _PT_DEF.attend, c.attend || {}), match: Object.assign({}, _PT_DEF.match, c.match || {}), alert: Object.assign({}, _PT_DEF.alert, c.alert || {}) }); };
  // 권한
  const session = body.token ? getSession(body.token) : null;
  const isMaster = !!(session && session.role === 'master');
  const isAdmin = isMaster || !!(session && session.role === 'admin' && (!session.communityId || String(session.communityId) === cid));
  const du = body.dtoken ? _dmVerifyDiscord(body.dtoken) : null;
  const adminName = async () => {
    if (isMaster) return '마스터';
    try { const a = await fetch(`${dbUrl}/admin/${encodeURIComponent(session.id)}.json${authQ}`).then(r => r.json()); return (a && a.nickname) || session.id; } catch (e) { return session.id; }
  };
  // 흐름 기록 + 하루 합계
  const record = async (e, statInc) => {
    const id = Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 6);
    const ent = Object.assign({ t: Date.now() }, e);
    let bigCfg = null;
    if (_ptInt(e.a) > 0 && _PT_BIG_NAME[e.k]) { const c0 = await cfgOf(); if (_ptIsBig(c0, ent)) { ent.big = 1; bigCfg = c0; } }
    const upd = {};
    upd[`log/${id}`] = ent;
    if (e.fr) upd[`wlog/${e.fr}/${id}`] = ent;
    if (e.to && e.to !== e.fr) upd[`wlog/${e.to}/${id}`] = ent;
    const d = _ptDay(ent.t);
    Object.entries(statInc || {}).forEach(([k, v]) => { if (v) upd[`stats/d/${d}/${k}`] = { '.sv': { increment: v } }; });
    await fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
    try { await invalidateCache('pt-econ-' + cid); await invalidateCache('pt-dir-' + cid); } catch (x) {}
    if (bigCfg) await _ptBigNotify(env, bigCfg, [_ptBigLine(bigCfg, ent)]);
    return ent;
  };
  // 지갑 잔액 바꾸기 (동시 요청 안전) · 모자라면 abort
  const move = async (did, delta, extra, force) => {
    return await _fbTx(`${P}/wallets/${did}.json${authQ}`, cur => {
      if (!cur) return { abort: 'nowallet' };
      if (cur.frz && !force) return { abort: 'frozen' };   // 🔒 거래 정지 (force: 실패한 송금 되돌리기만)
      const bal = _ptInt(cur.bal) + delta;
      if (bal < 0) return { abort: 'short' };
      const nx = Object.assign({}, cur, { bal, lastTx: Date.now(), n: _ptInt(cur.n) + 1 }, extra ? extra(cur) : {});
      if (delta > 0) nx.inS = _ptInt(cur.inS) + delta; else if (delta < 0) nx.outS = _ptInt(cur.outS) - delta;
      return { value: nx, result: nx };
    });
  };

  if (op === 'cfg') return json({ ok: true, cfg: await cfgOf() });
  // 🛍️ 상점
  if (['shop', 'buy', 'inv', 'use', 'orders', 'shop-meta', 'shop-for', 'buy-for', 'scfg-save', 'cat-save', 'cat-del', 'tag-save', 'tag-del', 'item-save', 'item-del', 'order-done', 'order-refund', 'feat', 'orig-add'].indexOf(op) >= 0) {
    return handleShop(request, env, body, { cid, op, P, rd, cfgOf, isMaster, isAdmin, du, record, session, adminName });
  }

  // ── 유저 (디스코드 로그인) ──
  if (op === 'me' || op === 'create' || op === 'attend' || op === 'send' || op === 'dir' || op === 'link-create' || op === 'wm-claim') {
    if (!du) return json({ ok: false, error: '디스코드 로그인이 필요해요 (다시 로그인해 주세요)', relogin: true }, 401);
    const did = String(du.did), cfg = await cfgOf();
    // 지갑 창에서 바로 소환사 등록 (닉네임#태그 · 라이엇 계정 확인) → 지갑 만들기 (같은 소환사의 소환사 지갑이 있으면 합쳐요)
    if (op === 'link-create') {
      const r0 = await _linkSummonerSelf(env, cid, du, body.name, body.tag, 'wallet');
      if (r0.error) return json({ ok: false, error: r0.error }, 400);
      let mg = r0.merged;
      if (!mg) {
        const ln0 = r0.prof.riotName + '#' + r0.prof.riotTag;
        const tx = await _fbTx(`${P}/wallets/${did}.json${authQ}`, c => c ? { abort: 'exists' } : { value: _ptNewWallet(ln0, du.name), result: true });
        if (!tx.aborted) await record({ k: 'create', a: 0, to: did, tn: ln0 }, { tx: 0 });
      }
      return json({ ok: true, merged: mg });
    }
    if (op === 'dir') {
      const list = await cachedFetch('pt-dir-' + cid, async () => {
        const w = await rd('wallets') || {};
        return Object.entries(w).map(([k, v]) => [k, (v && v.ln) || '', (v && v.dn) || '']);
      }, 300);
      return json({ ok: true, list });
    }
    if (op === 'me') {
      // 같은 소환사로 만든 소환사 지갑이 있으면 자동으로 합쳐요 (없으면 아무 일도 안 해요)
      const pf = await _getSummonerProfile(env, cid, did, true).catch(() => null);
      const linked = !!(pf && !pf.error && pf.riotName);
      const mg = linked ? await _ptSwMerge(env, cid, did, pf).catch(() => null) : null;
      const w = await rd(`wallets/${did}`);
      let hist = [];
      if (w) {
        const r = await fetch(`${P}/wlog/${did}.json${QS}orderBy="$key"&limitToLast=40`);
        const h = r.ok ? await r.json() : null;
        hist = Object.entries(h || {}).map(([k, v]) => Object.assign({ id: k }, v, v && (v.k === 'freeze' || v.k === 'unfreeze') ? { m: '', by: '' } : {})).sort((a, b) => b.t - a.t);
      }
      return json({ ok: true, cfg, wallet: w && w.frz ? Object.assign({}, w, { frz: { t: w.frz.t || 0 } }) : w, hist, today: _ptDay(), linked, merged: mg });   // 정지 사유(관리자 메모)는 본인에게 안 보내요
    }
    const prof = await _getSummonerProfile(env, cid, did, op === 'wm-claim');
    if (!prof || prof.error) return json({ ok: false, error: '먼저 이 커뮤니티에 소환사 계정을 등록해 주세요 (디스코드 내전 포스트의 🎮 소환사 계정 등록)', nolink: true }, 403);
    // 🎯 주간 미션 리워드 수령 (본인만 · 판수는 서버가 다시 세요 · 포인트 보상이 있으면 내 지갑으로)
    if (op === 'wm-claim') {
      const puuId = String(body.puuId || ''), wantId = String(body.mid || ''), th = Math.floor(Number(body.threshold));
      if (!/^[A-Za-z0-9_-]{10,120}$/.test(puuId) || (!wantId && !(th >= 1))) return json({ ok: false, error: '잘못된 요청이에요' }, 400);
      // 본인 확인: 내 소환사(본계정 · 부계정)의 딥롤 계정이어야 해요
      let mine = prof.dlPuuid === puuId;
      if (!mine) {
        const blk = prof.subBlock || {};
        for (const [sk, a] of Object.entries(prof.subAccounts || {}).slice(0, 6)) {
          if (!a || blk[sk] || !a.riotName) continue;
          const dl = a.dlPuuid || await _dlPuuidByRiotId(env, a.riotName, a.riotTag).catch(() => null);
          if (dl === puuId) { mine = true; break; }
        }
      }
      if (!mine) return json({ ok: false, error: '본인 소환사의 미션만 수령할 수 있어요' }, 403);
      const C0 = `${dbUrl}/communities/${cid}/weekly_missions`;
      const cfgM = await fetch(`${C0}/config.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null);
      const all = _wmNorm(cfgM);
      const ms = wantId ? all.find(m => m.id === wantId) : all.find(m => m.kind === 'games' && m.threshold === th);
      if (!ms) return json({ ok: false, error: '없는 미션이에요 (설정이 바뀌었을 수 있어요 · 새로고침해 주세요)' }, 400);
      const pts = ms.ptsOn ? Math.max(0, _ptInt(ms.pts)) : 0;
      const weekKey = getWeekKey(new Date());
      const RU = `${C0}/rewards/${puuId}/${weekKey}.json${authQ}`, DU = `${C0}/dclaim/${did}/${weekKey}/${ms.id}.json${authQ}`;
      const got0 = await fetch(RU).then(r => r.ok ? r.json() : null).catch(() => null);
      if (_wmClaimed(got0, ms)) return json({ ok: false, error: '이번 주에 이미 받은 미션이에요', collected: got0 }, 400);
      if (await fetch(DU).then(r => r.ok ? r.json() : null).catch(() => null)) return json({ ok: false, error: '이번 주에 이미 받은 미션이에요 (다른 계정으로 받았어요)' }, 400);
      // 포인트가 걸린 미션이면 지갑부터 확인 (없으면 만들라고 알려줘요)
      if (pts > 0) {
        const w0 = await rd(`wallets/${did}`);
        if (!w0) return json({ ok: false, error: `포인트 보상(${pts.toLocaleString('ko-KR')} ${cfg.unit})을 받으려면 먼저 지갑을 만들어 주세요`, nowallet: true }, 400);
        if (w0.frz) return json({ ok: false, error: '거래가 정지된 지갑이라 포인트 보상 미션을 수령할 수 없어요 · 관리자에게 문의해 주세요', frozen: true }, 400);
      }
      // 달성 확인: 서버가 직접 세요
      const KN = _WM_KINDS[ms.kind];
      if (ms.kind === 'games') {
        let cnt = await _wmCount(env, cid, puuId, body.platform, false).catch(() => null);
        if (!cnt || cnt.count < ms.threshold) cnt = await _wmCount(env, cid, puuId, body.platform, true).catch(() => null);
        if (!cnt || cnt.count < ms.threshold) return json({ ok: false, error: `아직 달성하지 못했어요 (서버 확인 ${cnt ? cnt.count : 0}/${ms.threshold}판 · 최근 판은 반영까지 시간이 걸릴 수 있어요)` }, 400);
      } else {
        try { await invalidateCache(`wm-prog-${cid}-${did}-${weekKey}`); await invalidateCache(`wm-matches-${cid}-${weekKey}`); await invalidateCache(`wm-doombets-${cid}`); await invalidateCache(`wm-doomlog-${cid}`); } catch (e) {}
        const pr = await _wmProgress(env, cid, did);
        if (ms.kind === 'clean' && pr.pen) return json({ ok: false, error: `이번 주에 사법부 처분이 ${pr.pen}건 있어서 클린 미션을 받을 수 없어요` }, 400);
        const v = _wmValue(ms, pr);
        if (v < ms.threshold) return json({ ok: false, error: `아직 달성하지 못했어요 (서버 확인 ${v}/${ms.threshold}${KN.unit})` }, 400);
      }
      // 수령 표시 (디스코드 기준 한 번 · 동시에 눌러도 한 번만)
      const dt0 = await _fbTx(DU, cur => cur ? { abort: 'done' } : { value: { t: Date.now(), puu: puuId, pts }, result: 1 });
      if (dt0.aborted) return json({ ok: false, error: '이번 주에 이미 받은 미션이에요' }, 400);
      const rt = await _fbTx(RU, cur => { const L = Array.isArray(cur) ? cur.slice() : []; if (!L.includes(ms.id)) L.push(ms.id); return { value: L, result: L }; });
      const undo = async () => {
        await _fbTx(DU, () => ({ value: null, result: 1 })).catch(() => {});
        await _fbTx(RU, cur => { const L = (Array.isArray(cur) ? cur : []).filter(x => x !== ms.id); return { value: L.length ? L : null, result: 1 }; }).catch(() => {});
      };
      if (rt.aborted) { await undo(); return json({ ok: false, error: '수령 표시에 실패했어요 · 다시 시도해 주세요' }, 500); }
      let bal = null;
      if (pts > 0) {
        const mv = await move(did, pts);
        if (mv.aborted) {   // 지갑 문제면 수령 표시도 되돌려요
          await undo();
          return json({ ok: false, error: mv.result === 'frozen' ? '거래가 정지된 지갑이라 수령할 수 없어요' : '먼저 지갑을 만들어 주세요', nowallet: mv.result === 'nowallet' || undefined, frozen: mv.result === 'frozen' || undefined }, 400);
        }
        bal = mv.result.bal;
        await record({ k: 'wm', a: pts, to: did, tn: (prof.riotName || '') + '#' + (prof.riotTag || ''), b2: bal, m: `🎯 주간 미션 · ${String(ms.label || (KN.name + ' ' + ms.threshold + KN.unit)).slice(0, 40)} (${weekKey})` }, { mint: pts, tx: 1 });
      }
      try { await invalidateCache(`wm-rewards-${cid}`); } catch (e) {}
      return json({ ok: true, collected: rt.result, pts, bal, unit: cfg.unit });
    }
    const ln = (prof.riotName || '') + '#' + (prof.riotTag || '');
    if (op === 'create') {
      const mg = await _ptSwMerge(env, cid, did, prof).catch(() => null);
      if (mg) return json({ ok: true, merged: mg });
      const tx = await _fbTx(`${P}/wallets/${did}.json${authQ}`, cur => cur ? { abort: 'exists' } : { value: { bal: 0, at: Date.now(), ln, dn: String(du.name || '').slice(0, 40), inS: 0, outS: 0, n: 0 }, result: true });
      if (tx.aborted) return json({ ok: false, error: '이미 지갑이 있어요' }, 400);
      await record({ k: 'create', a: 0, to: did, tn: ln }, { tx: 0 });
      return json({ ok: true });
    }
    if (op === 'attend') {
      if (!cfg.attend.on || !(cfg.attend.amt > 0)) return json({ ok: false, error: '지금은 출석 보상이 꺼져 있어요' }, 400);
      const today = _ptDay(), amt = _ptInt(cfg.attend.amt);
      const tx = await _fbTx(`${P}/wallets/${did}.json${authQ}`, cur => {
        if (!cur) return { abort: 'nowallet' };
        if (cur.frz) return { abort: 'frozen' };
        if (cur.lastAtt === today) return { abort: 'done' };
        const nx = Object.assign({}, cur, { bal: _ptInt(cur.bal) + amt, inS: _ptInt(cur.inS) + amt, n: _ptInt(cur.n) + 1, lastTx: Date.now(), lastAtt: today, ln });
        return { value: nx, result: nx };
      });
      if (tx.aborted) return json({ ok: false, error: tx.result === 'frozen' ? '거래가 정지된 지갑이에요 · 관리자에게 문의해 주세요' : tx.result === 'done' ? '오늘은 이미 출석했어요' : '먼저 지갑을 만들어 주세요', frozen: tx.result === 'frozen' || undefined }, 400);
      await record({ k: 'attend', a: amt, to: did, tn: ln, b2: tx.result.bal }, { mint: amt, att: 1, tx: 1 });
      return json({ ok: true, bal: tx.result.bal, amt });
    }
    if (op === 'send') {
      if (cfg.sendOn === false) return json({ ok: false, error: '지금은 유저 간 송금이 꺼져 있어요' }, 400);
      const to = String(body.to || ''), amt = _ptInt(body.amt), memo = String(body.memo || '').trim().slice(0, 60);
      if (!_PT_WID.test(to) || to === did) return json({ ok: false, error: '받는 사람을 다시 골라 주세요' }, 400);
      if (amt < 1 || amt > 1e9) return json({ ok: false, error: '보낼 금액을 1 이상으로 넣어 주세요' }, 400);
      const fee = cfg.feePct > 0 ? Math.ceil(amt * cfg.feePct / 100) : 0;
      const rw = await rd(`wallets/${to}`);
      if (!rw) return json({ ok: false, error: '받는 사람이 아직 지갑이 없어요' }, 400);
      if (rw.frz) return json({ ok: false, error: '받는 사람 지갑이 거래 정지 상태라 보낼 수 없어요' }, 400);
      const a = await move(did, -(amt + fee), () => ({ ln }));
      if (a.aborted) return json({ ok: false, error: a.result === 'frozen' ? '거래가 정지된 지갑이에요 · 관리자에게 문의해 주세요' : a.result === 'short' ? '잔액이 모자라요 (수수료 ' + fee + ' 포함 ' + (amt + fee) + ' 필요)' : '먼저 지갑을 만들어 주세요' }, 400);
      const b = await move(to, amt);
      if (b.aborted) { await move(did, amt + fee, null, true); return json({ ok: false, error: b.result === 'frozen' ? '받는 사람 지갑이 거래 정지 상태예요 · 돌려드렸어요' : '받는 사람 지갑에 넣지 못했어요 · 돌려드렸어요' }, b.result === 'frozen' ? 400 : 500); }
      await record({ k: 'send', a: amt, f: fee, fr: did, fn: ln, to, tn: rw.ln || '', m: memo, b1: a.result.bal, b2: b.result.bal }, { vol: amt, burn: fee, tx: 1 });
      return json({ ok: true, bal: a.result.bal, fee });
    }
  }

  // ── 관리자 (일반 관리자: 조회만 · 마스터: 설정 · 지급 · 회수) ──
  if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
  if (op === 'log') {
    // 전체 흐름 · 최신부터 50개씩 (before = 이 키보다 앞) · did 를 주면 그 지갑 내역만
    const base = body.did && _PT_WID.test(String(body.did)) ? `${P}/wlog/${body.did}` : `${P}/log`;
    let q = `orderBy="$key"&limitToLast=51`;
    if (body.before) q += `&endAt=${encodeURIComponent(JSON.stringify(String(body.before)))}`;
    const r = await fetch(`${base}.json${QS}${q}`);
    const h = r.ok ? await r.json() : null;
    let list = Object.entries(h || {}).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => (a.id < b.id ? 1 : -1));
    if (body.before) list = list.filter(x => x.id !== body.before);
    const more = list.length > 50; list = list.slice(0, 50);
    return json({ ok: true, list, more, next: more ? list[list.length - 1].id : null });
  }
  // 포인트 경제 권한을 받은 일반 관리자 (points/{cid}/mgr/{관리자 아이디}) — 지급 · 회수 + 수수료 · 출석 설정
  const isMgr = !isMaster && !!(session && session.id && await rd(`mgr/${encodeURIComponent(session.id)}`));
  if (op === 'econ') {
    const data = await cachedFetch('pt-econ-' + cid, async () => {
      const [w, d] = await Promise.all([rd('wallets'), fetch(`${P}/stats/d.json${QS}orderBy="$key"&limitToLast=90`).then(r => r.ok ? r.json() : null)]);
      return { wallets: Object.entries(w || {}).map(([k, v]) => ({ did: k, bal: _ptInt(v.bal), ln: v.ln || '', dn: v.dn || '', at: v.at || 0, lastTx: v.lastTx || 0, inS: _ptInt(v.inS), outS: _ptInt(v.outS), n: _ptInt(v.n), sw: v.sw ? 1 : 0, frz: v.frz ? { t: v.frz.t || 0, by: v.frz.by || '', m: v.frz.m || '' } : 0 })), days: d || {}, at: Date.now() };
    }, 300);
    return json({ ok: true, cfg: await cfgOf(), econ: data, isMaster, isMgr });
  }
  // 권한 관리 (마스터): 이 커뮤니티 일반 관리자 목록 · 권한 주기 / 빼기
  if (op === 'mgr-list' || op === 'mgr-set') {
    if (!isMaster) return json({ ok: false, error: '마스터 관리자만 할 수 있어요' }, 403);
    const [all, mg] = await Promise.all([fetch(`${dbUrl}/admin.json${authQ}`).then(r => r.ok ? r.json() : null), rd('mgr')]);
    const admins = Object.entries(all || {}).filter(([k, v]) => v && String(v.communityId || '') === cid && (v.role || 'admin') !== 'master').map(([k, v]) => ({ id: k, nickname: v.nickname || '', granted: !!(mg && mg[k]) }));
    if (op === 'mgr-list') return json({ ok: true, admins });
    const target = String(body.id || '');
    const a = admins.find(x => x.id === target);
    if (!a) return json({ ok: false, error: '이 커뮤니티의 일반 관리자가 아니에요' }, 400);
    const on = !!body.on;
    await fetch(`${P}/mgr/${encodeURIComponent(target)}.json${authQ}`, on ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at: Date.now() }) } : { method: 'DELETE' });
    await record({ k: 'perm', a: 0, by: '마스터', m: (a.nickname || a.id) + ' 에게 포인트 경제 권한 ' + (on ? '부여' : '회수') }, {});
    return json({ ok: true });
  }
  // 📄 CSV 내려받기 (관리자 누구나 · 캐시 없이 지금 잔액)
  if (op === 'csv-export') {
    const w = await rd('wallets') || {};
    return json({ ok: true, cfg: await cfgOf(), wallets: Object.entries(w).map(([k, v]) => ({ did: k, ln: (v && v.ln) || '', dn: (v && v.dn) || '', bal: _ptInt(v && v.bal), inS: _ptInt(v && v.inS), outS: _ptInt(v && v.outS), at: (v && v.at) || 0, sw: v && v.sw ? 1 : 0 })) });
  }
  if (!isMaster && !isMgr) return json({ ok: false, error: '마스터 관리자나 포인트 경제 권한을 받은 관리자만 할 수 있어요' }, 403);
  // ══ ⚔️ 매치 보상 관리 — 수동 매치 입력 (마스터 + 포인트 경제 권한) ══
  //   mm-load  : 매치 ID로 라이엇 경기를 불러와 참가자 10명 · 지갑 연결 상태를 서버에 임시 저장(mmq/{code}) · 중복이면 dup
  //   mm-prep  : 지갑 없는 참가자 1명씩 처리 (지갑 생성 · 부계→본계 지갑 연결 · 부계→본계 지갑 생성 · 지급 X) — 호출 수를 나누려고 1명씩
  //   mm-apply : 이긴 팀 / 진 팀 금액으로 한 번에 지급 (지갑 전체 트랜잭션 · 지갑마다 x_{code} 기록으로 두 번 안 줘요)
  //   mm-list  : 수동 매치 기록(mm) + 매치 보상 로그(mlog)
  if (op === 'mm-list' || op === 'mm-load' || op === 'mm-prep' || op === 'mm-apply') {
    const cfgM = (await cfgOf()).match;
    if (op === 'mm-list') {
      const [mm, ml0] = await Promise.all([rd('mm'), fetch(`${P}/mlog.json${QS}orderBy="$key"&limitToLast=300`).then(r => r.ok ? r.json() : null)]);
      let logs = Object.entries(ml0 || {}).map(([k, v]) => Object.assign({ id: k }, v));
      if (!logs.length) {   // 예전(색인 전) 내전 보상 로그: 최근 흐름 로그에서 골라 보여줘요
        const l0 = await fetch(`${P}/log.json${QS}orderBy="$key"&limitToLast=600`).then(r => r.ok ? r.json() : null);
        logs = Object.entries(l0 || {}).filter(([k, v]) => v && v.k === 'match').map(([k, v]) => Object.assign({ id: k, src: 'auto' }, v));
      }
      logs.sort((a, b) => (a.id < b.id ? 1 : -1));
      const list = Object.values(mm || {}).filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 200);
      return json({ ok: true, on: !!cfgM.on, cfg: cfgM, mm: list, logs });
    }
    if (!cfgM.on) return json({ ok: false, error: '내전 보상 설정을 켜 주세요' }, 400);
    const code = String(body.code || '').trim().toUpperCase();
    if (!/^[A-Z]{2,4}\d?_\d{5,20}$/.test(code)) return json({ ok: false, error: '매치 ID를 확인해 주세요 (예: KR_8492853400)' }, 400);
    const by = await adminName();
    // 참가자 → 지갑 (별칭 → 부계정의 본계 → 디스코드 → 소환사 지갑)
    const whoMap = async () => {
      const [profiles, wallets, alias] = await Promise.all([
        fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`${P}/wallets.json${QS}shallow=true`).then(r => r.ok ? r.json() : null).catch(() => null),
        rd('alias'),
      ]);
      const W = wallets || {}, A0 = alias || {}, main = {}, sub = {};
      Object.entries(profiles || {}).forEach(([k, p]) => {
        if (!p) return; const d = String(p.discordId || k), blk = p.subBlock || {};
        if (p.riotPuuid) main[p.riotPuuid] = { d, mp: p.riotPuuid, ln: (p.riotName || '') + '#' + (p.riotTag || '') };
        Object.entries(p.subAccounts || {}).forEach(([sk, a]) => { if (a && a.riotPuuid && !blk[sk] && a.riotPuuid !== p.riotPuuid) sub[a.riotPuuid] = { d, mp: p.riotPuuid, ln: (p.riotName || '') + '#' + (p.riotTag || '') }; });
      });
      return (puu) => {
        if (A0[puu] && W[A0[puu]]) return { wid: String(A0[puu]), how: 'alias' };
        const s0 = sub[puu];
        if (s0) { if (W[s0.d]) return { wid: s0.d, how: 'sub', main: s0.ln }; if (s0.mp && W[_ptSwKey(s0.mp)]) return { wid: _ptSwKey(s0.mp), how: 'sub', main: s0.ln }; }
        const m0 = main[puu];
        if (m0 && W[m0.d]) return { wid: m0.d, how: 'discord' };
        if (W[_ptSwKey(puu)]) return { wid: _ptSwKey(puu), how: 'sw' };
        return { wid: '', how: '', did: m0 ? m0.d : (s0 ? s0.d : '') };
      };
    };
    if (op === 'mm-load') {
      const [done, auto, pend] = await Promise.all([rd(`mm/${code}`), rd(`mcodes/${code}`), rd(`mmq/${code}`)]);
      if (done) return json({ ok: false, dup: true, where: 'manual', code, error: '이미 매치가 등록되어 있습니다' }, 409);
      if (auto) return json({ ok: false, dup: true, where: 'auto', code, mid: auto.mid, name: auto.name, error: `이미 매치가 등록되어 있습니다 (내전 "${auto.name || ''}" 결과로 보상됨)` }, 409);
      let snap = pend;
      if (!snap || body.reload) {
        const rr = await fetch(`https://asia.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(code)}`, { headers: { 'X-Riot-Token': env.RIOT_API_KEY || '' } });
        if (rr.status === 404) return json({ ok: false, error: '라이엇에서 이 매치를 찾지 못했어요 · 매치 ID를 확인해 주세요' }, 404);
        if (!rr.ok) return json({ ok: false, error: '라이엇 매치 정보를 불러오지 못했어요 (' + rr.status + ') · 잠시 후 다시 해 주세요' }, 502);
        const g = await rr.json(), info = (g && g.info) || {}, ps = info.participants || [];
        if (ps.length < 2) return json({ ok: false, error: '참가자 정보가 없는 매치예요' }, 400);
        const winT = ((info.teams || []).find(t => t.win) || {}).teamId;
        snap = { code, at: Date.now(), by, start: info.gameStartTimestamp || info.gameCreation || 0, dur: info.gameDuration || 0, mode: info.gameMode || '', winT: winT || 0,
          ps: ps.map(p => ({ puuid: p.puuid, name: p.riotIdGameName || p.summonerName || '?', tag: p.riotIdTagline || '', team: p.teamId, win: !!p.win, champ: p.championName || '' })) };
        if (!winT) return json({ ok: false, error: '승패가 정해지지 않은 매치예요' }, 400);
      }
      const who = await whoMap();
      snap.ps = _arArr(snap.ps).map(p => Object.assign({}, p, who(p.puuid)));
      snap.dec = snap.dec || {};
      await fetch(`${P}/mmq/${code}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snap) });
      return json({ ok: true, snap, cfg: cfgM });
    }
    const snap = await rd(`mmq/${code}`);
    if (!snap) return json({ ok: false, error: '불러온 매치가 없어요 · 다시 불러와 주세요' }, 400);
    const ps = _arArr(snap.ps);
    if (op === 'mm-prep') {
      // 지갑 없는 참가자 1명 처리 (요청 하나에 1명씩)
      const i = _ptInt(body.i), p = ps[i], act = String(body.act || '');
      if (!p) return json({ ok: false, error: '없는 참가자예요' }, 400);
      if (p.wid) return json({ ok: true, wid: p.wid, already: true });
      let dec = null;
      if (act === 'skip') dec = { act, wid: '' };
      else if (act === 'create') {
        const prof = p.did ? await fetch(`${dbUrl}/communities/${cid}/discord_profiles/${p.did}.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null) : null;
        const wid = prof ? p.did : _ptSwKey(p.puuid), ln = prof ? (prof.riotName + '#' + (prof.riotTag || '')) : p.name + '#' + p.tag;
        const tx = await _fbTx(`${P}/wallets/${wid}.json${authQ}`, c => c ? { abort: 'exists' } : { value: _ptNewWallet(ln, prof ? prof.discordName : '', prof ? null : { puuid: p.puuid, sw: 1 }), result: true });
        if (!tx.aborted) await record({ k: 'create', a: 0, to: wid, tn: ln, by, m: (prof ? '관리자가 대신 만든 지갑' : '소환사 지갑 (디스코드 미연동)') + ' · 수동 매치 ' + code }, { tx: 0 });
        dec = { act, wid, ln };
      } else if (act === 'alias') {
        const wid = String(body.wid || '');
        if (!_PT_WID.test(wid)) return json({ ok: false, error: '연결할 본계 지갑을 골라 주세요' }, 400);
        const w = await rd(`wallets/${wid}`); if (!w) return json({ ok: false, error: '본계 지갑이 없어요' }, 400);
        dec = { act, wid, ln: w.ln || '' };
      } else if (act === 'aliasNew') {
        const v = String(body.main || '').trim(), k = v.lastIndexOf('#');
        if (k <= 0) return json({ ok: false, error: '본계 소환사명#태그를 넣어 주세요' }, 400);
        const r0 = await _ptSwEnsure(env, cid, v.slice(0, k), v.slice(k + 1));
        if (r0.error) return json({ ok: false, error: '본계: ' + r0.error }, 400);
        if (r0.created) await record({ k: 'create', a: 0, to: r0.wid, tn: r0.ln, by, m: '본계 지갑 · 수동 매치 ' + code }, { tx: 0 });
        dec = { act, wid: r0.wid, ln: r0.ln };
      } else return json({ ok: false, error: '처리 방법을 골라 주세요' }, 400);
      // 부계 → 본계 연결은 앞으로의 내전 보상에도 쓰여요 (points/{cid}/alias/{puuid})
      const up = {}; up[`mmq/${code}/dec/${i}`] = dec;
      if ((act === 'alias' || act === 'aliasNew') && dec.wid) up[`alias/${p.puuid}`] = dec.wid;
      await fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(up) });
      return json({ ok: true, dec });
    }
    // mm-apply: 이긴 팀 · 진 팀 금액으로 지급
    const W1 = Math.max(0, Math.min(1e6, _ptInt(body.win))), L1 = Math.max(0, Math.min(1e6, _ptInt(body.lose)));
    const dec = snap.dec || {};
    const miss = ps.map((p, i) => (!p.wid && !dec[i]) ? p.name + '#' + p.tag : null).filter(Boolean);
    if (miss.length) return json({ ok: false, error: '지갑 처리를 안 정한 사람이 있어요: ' + miss.join(', '), miss }, 400);
    const lock = await _fbTx(`${P}/mm/${code}.json${authQ}`, c => c && c.st === 'done' ? { abort: 'done' } : { value: Object.assign({}, c || {}, { code, st: 'paying', at: Date.now(), by }), result: true });
    if (lock.aborted) return json({ ok: false, dup: true, where: 'manual', code, error: '이미 매치가 등록되어 있습니다' }, 409);
    const tgt = {}, rows = [];
    ps.forEach((p, i) => {
      const d = dec[i], wid = p.wid || (d && d.wid) || '';
      const amt = p.win ? W1 : L1;
      rows.push({ name: p.name, tag: p.tag, team: p.team, win: p.win, champ: p.champ || '', wid, how: p.wid ? p.how : (d ? d.act : ''), amt: wid ? amt : 0 });
      if (!wid) return;
      const T = tgt[wid] || (tgt[wid] = { a: 0, w: 0, l: 0 }); T.a += amt; if (p.win) T.w++; else T.l++;
    });
    const now = Date.now(), key = 'x_' + code, cut = now - 30 * 864e5;
    let changes = [], frzW = {};
    const tx = await _fbTx(`${P}/wallets.json${authQ}`, cur => {
      changes = []; frzW = {};
      if (!cur) return { abort: 'nowallet' };
      const nx = Object.assign({}, cur);
      Object.entries(tgt).forEach(([wid, tg]) => {
        const w = cur[wid]; if (!w) return;
        if (w.frz) { frzW[wid] = 1; return; }   // 🔒 거래 정지된 지갑은 이 매치 보상을 안 줘요
        const had = (w.mr && w.mr[key]) || null, diff = tg.a - (had ? _ptInt(had.a) : 0);
        const mr = {}; Object.entries(w.mr || {}).forEach(([k, v]) => { if (v && _ptInt(v.t) >= cut && k !== key) mr[k] = v; });
        mr[key] = { a: tg.a, w: tg.w, l: tg.l, t: now };
        const n = Object.assign({}, w, { bal: _ptInt(w.bal) + diff, mr });
        if (diff) { n.lastTx = now; n.n = _ptInt(w.n) + 1; if (diff > 0) n.inS = _ptInt(w.inS) + diff; else n.outS = _ptInt(w.outS) - diff; }
        nx[wid] = n;
        if (diff) changes.push({ d: wid, diff, ln: w.ln || '', bal: n.bal, w: tg.w, l: tg.l });
      });
      return { value: nx, result: true };
    }).catch(e => ({ aborted: true, result: e.message }));
    if (tx.aborted) { await fetch(`${P}/mm/${code}/st.json${authQ}`, { method: 'PUT', body: JSON.stringify('fail') }).catch(() => {}); return json({ ok: false, error: '지급하지 못했어요: ' + tx.result }, 500); }
    rows.forEach(x => { if (x.wid && frzW[x.wid]) { x.amt = 0; x.frz = 1; } });
    const cfg = await cfgOf(), upd = {}, d0 = _ptDay(now), bigLines = [];
    let mint = 0;
    changes.forEach((c, i) => {
      const id = now.toString(36).padStart(9, '0') + 'm' + String(i).padStart(3, '0') + Math.random().toString(36).slice(2, 5);
      const ent = { t: now, k: 'match', a: c.diff, to: c.d, tn: c.ln, b2: c.bal, by, m: `수동 매치 ${code} · ${c.w ? '승리' : '패배'}${c.w + c.l > 1 ? ` (${c.w}승 ${c.l}패)` : ''}` };
      if (_ptIsBig(cfg, ent)) { ent.big = 1; bigLines.push(_ptBigLine(cfg, ent)); }
      upd[`log/${id}`] = ent; upd[`wlog/${c.d}/${id}`] = ent; upd[`mlog/${id}`] = Object.assign({ src: 'manual', code }, ent);
      mint += Math.max(0, c.diff);
    });
    if (mint) { upd[`stats/d/${d0}/mint`] = { '.sv': { increment: mint } }; upd[`stats/d/${d0}/mtc`] = { '.sv': { increment: mint } }; }
    if (changes.length) upd[`stats/d/${d0}/tx`] = { '.sv': { increment: changes.length } };
    upd[`mm/${code}`] = { code, st: 'done', at: now, by, win: W1, lose: L1, start: snap.start || 0, dur: snap.dur || 0, rows, paid: rows.filter(x => x.wid && !x.frz).length, total: mint };
    upd[`mmq/${code}`] = null;
    await fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
    try { await invalidateCache('pt-econ-' + cid); await invalidateCache('pt-dir-' + cid); } catch (x) {}
    await _ptBigNotify(env, cfg, bigLines);
    return json({ ok: true, paid: changes.length, total: mint, frozen: rows.filter(x => x.frz).map(x => x.name + '#' + x.tag) });
  }
  // 🎮 소환사명#태그로 지갑 찾기 · 만들기 (디스코드 등록 있으면 그 지갑 · 없으면 소환사 지갑)
  if (op === 'sw-create') {
    const r0 = await _ptSwEnsure(env, cid, body.name, body.tag);
    if (r0.error) return json({ ok: false, error: r0.error }, 400);
    if (r0.created) await record({ k: 'create', a: 0, to: r0.wid, tn: r0.ln, by: await adminName(), m: r0.sw ? '소환사 지갑 (디스코드 미연동)' : '관리자가 대신 만든 지갑' }, { tx: 0 });
    return json(Object.assign({ ok: true }, r0));
  }
  // 📄 CSV 올리기 — 잔액 덮어쓰기(set) / 더하기·빼기(add) · dry=true 면 미리보기만
  //   사람 찾기: 디스코드 ID → 없으면 소환사명#태그 (지갑 이름 → 소환사 계정 등록 순) · 지갑이 없으면 건너뛰어요
  //   지갑 전체를 한 번에 읽고 쓰는 트랜잭션 · 바뀐 지갑마다 흐름 로그(csv)를 남겨요
  if (op === 'csv-import') {
    const mode = body.mode === 'add' ? 'add' : body.mode === 'set' ? 'set' : '';
    if (!mode) return json({ ok: false, error: '반영 방식을 골라 주세요' }, 400);
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 2001) : [];
    if (!rows.length) return json({ ok: false, error: 'CSV에 반영할 줄이 없어요' }, 400);
    if (rows.length > 2000) return json({ ok: false, error: '한 번에 2000줄까지 올릴 수 있어요' }, 400);
    const memo0 = String(body.memo || '').trim().slice(0, 60);
    const dry = !!body.dry;
    const keyOf = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
    const parseAmt = (v) => {
      let t = String(v == null ? '' : v).replace(/[,\s]/g, '');
      if (t === '') return null;
      t = t.replace(/^=?"?|"?$/g, '').replace(/[^0-9.]+$/, '');   // ="1500" · 1500RC 같은 꼴도 읽어요
      if (!/^[+-]?\d+(\.\d+)?$/.test(t)) return NaN;
      return Math.trunc(Number(t));
    };
    const profiles = await fetch(`${dbUrl}/communities/${cid}/discord_profiles.json${authQ}`).then(r => r.ok ? r.json() : null).catch(() => null) || {};
    const profByKey = {}, profByDid = {};
    Object.entries(profiles).forEach(([k, p]) => { if (p && p.riotName) { const d = String(p.discordId || k); profByKey[keyOf(p.riotName + '#' + (p.riotTag || ''))] = d; profByDid[d] = p; } });
    let made = [];
    const by = await adminName(), now = Date.now();
    let res = [], changes = [];
    const plan = (cur) => {
      res = []; changes = []; made = [];
      const byLn = {};
      Object.entries(cur || {}).forEach(([d, w]) => { if (w && w.ln) byLn[keyOf(w.ln)] = d; });
      const seen = {}, nx = Object.assign({}, cur || {});
      rows.forEach((row, i) => {
        const line = _ptInt(row && row.line) || i + 2;
        const rawId = String((row && row.did) || '').trim().replace(/^=?"?|"?$/g, '');
        const didIn = /^r_[A-Za-z0-9_-]{20,100}$/.test(rawId) ? rawId : rawId.replace(/\D/g, '');
        const lnIn = String((row && row.ln) || '').trim();
        const amt = parseAmt(row && row.amt);
        const out = { line, did: '', ln: lnIn, amt: amt == null ? '' : amt };
        if (amt == null) { out.st = 'empty'; res.push(out); return; }
        if (Number.isNaN(amt) || Math.abs(amt) > 1e12) { out.st = 'err'; out.why = '금액을 읽지 못했어요'; res.push(out); return; }
        if (mode === 'set' && amt < 0) { out.st = 'err'; out.why = '덮어쓰기는 0 이상만 돼요'; res.push(out); return; }
        let d = '';
        if (didIn && _PT_WID.test(didIn)) d = didIn;
        else if (lnIn) d = byLn[keyOf(lnIn)] || profByKey[keyOf(lnIn)] || '';
        if (!d) { out.st = 'nowho'; out.why = didIn || lnIn ? '이 커뮤니티에서 찾지 못했어요' : '디스코드 ID나 소환사명#태그가 없어요'; res.push(out); return; }
        out.did = d;
        let w = nx[d];
        if (!w && profByDid[d]) {   // 소환사 등록은 했는데 지갑이 없는 디스코드 계정 → 지갑을 만들어서 넣어요
          const pf = profByDid[d];
          w = nx[d] = _ptNewWallet(pf.riotName + '#' + (pf.riotTag || ''), pf.discordName || '');
          out.made = true; made.push({ d, ln: w.ln });
        }
        if (!w) { out.st = 'nowallet'; out.why = '지갑이 없어요 · 소환사 검색으로 지갑을 만들 수 있어요'; res.push(out); return; }
        out.ln = w.ln || lnIn;
        if (w.frz) { out.st = 'frozen'; out.why = '거래 정지된 지갑이에요 · 정지를 풀어야 반영돼요'; res.push(out); return; }
        if (seen[d]) { out.st = 'err'; out.why = `${seen[d]}번째 줄과 같은 사람이에요`; res.push(out); return; }
        seen[d] = line;
        const bal = _ptInt(w.bal);
        let nb = mode === 'set' ? amt : bal + amt;
        if (nb < 0) { out.clamp = true; nb = 0; }
        out.bal = bal; out.nb = nb; out.diff = nb - bal;
        if (!out.diff) { out.st = 'same'; res.push(out); return; }
        out.st = 'ok'; res.push(out);
        const n = Object.assign({}, w, { bal: nb, lastTx: now, n: _ptInt(w.n) + 1 });
        if (out.diff > 0) n.inS = _ptInt(w.inS) + out.diff; else n.outS = _ptInt(w.outS) - out.diff;
        nx[d] = n;
        changes.push({ d, diff: out.diff, ln: w.ln || '', bal: nb });
      });
      return nx;
    };
    const sum = () => {
      const c = { ok: 0, same: 0, empty: 0, nowallet: 0, nowho: 0, err: 0, frozen: 0, plus: 0, minus: 0 };
      res.forEach(x => { c[x.st] = (c[x.st] || 0) + 1; if (x.st === 'ok') { if (x.diff > 0) c.plus += x.diff; else c.minus -= x.diff; } });
      return c;
    };
    if (dry) {
      const cur = await rd('wallets') || {};
      plan(cur);
      return json({ ok: true, dry: true, mode, rows: res, sum: sum() });
    }
    const tx = await _fbTx(`${P}/wallets.json${authQ}`, cur => {
      const nx = plan(cur);
      if (!changes.length && !made.length) return { abort: 'none' };
      return { value: nx, result: true };
    }).catch(e => ({ aborted: true, result: e.message }));
    if (!tx.aborted && made.length) {
      const by0 = by, up0 = {};
      made.forEach((m, i) => { const id = now.toString(36).padStart(9, '0') + 'c' + String(i).padStart(4, '0') + Math.random().toString(36).slice(2, 5); const ent = { t: now, k: 'create', a: 0, to: m.d, tn: m.ln, by: by0, m: 'CSV 반영하면서 만든 지갑' }; up0[`log/${id}`] = ent; up0[`wlog/${m.d}/${id}`] = ent; });
      await fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(up0) }).catch(() => {});
    }
    if (tx.aborted && tx.result !== 'none') return json({ ok: false, error: '반영하지 못했어요: ' + tx.result }, 500);
    if (changes.length && !tx.aborted) {
      const cfg = await cfgOf(), upd = {}, d0 = _ptDay(now), bigLines = [];
      let mint = 0, burn = 0;
      const how = mode === 'set' ? 'CSV 덮어쓰기' : 'CSV 더하기·빼기';
      changes.forEach((c, i) => {
        const id = now.toString(36).padStart(9, '0') + String(i).padStart(4, '0') + Math.random().toString(36).slice(2, 5);
        const ent = c.diff > 0
          ? { t: now, k: 'csv', a: c.diff, to: c.d, tn: c.ln, b2: c.bal, by, m: how + (memo0 ? ' · ' + memo0 : '') }
          : { t: now, k: 'csv', a: -c.diff, fr: c.d, fn: c.ln, b1: c.bal, by, m: how + (memo0 ? ' · ' + memo0 : '') };
        if (_ptIsBig(cfg, ent)) { ent.big = 1; bigLines.push(_ptBigLine(cfg, ent)); }
        upd[`log/${id}`] = ent; upd[`wlog/${c.d}/${id}`] = ent;
        if (c.diff > 0) mint += c.diff; else burn -= c.diff;
      });
      if (mint) upd[`stats/d/${d0}/mint`] = { '.sv': { increment: mint } };
      if (burn) upd[`stats/d/${d0}/burn`] = { '.sv': { increment: burn } };
      upd[`stats/d/${d0}/tx`] = { '.sv': { increment: changes.length } };
      await fetch(`${P}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) }).catch(() => {});
      try { await invalidateCache('pt-econ-' + cid); await invalidateCache('pt-dir-' + cid); } catch (x) {}
      await _ptBigNotify(env, cfg, bigLines);
    }
    return json({ ok: true, mode, rows: res, sum: sum(), applied: tx.aborted ? 0 : changes.length });
  }
  if (op === 'cfg-save') {
    const c = body.cfg || {};
    const prev0 = await cfgOf();
    // 화폐 이름 · 단위는 마스터만 (권한 받은 관리자는 수수료 · 출석만)
    const unit = isMaster ? String(c.unit || '').trim().slice(0, 8) : prev0.unit, name = isMaster ? String(c.name || '').trim().slice(0, 20) : prev0.name;
    if (!unit || !name) return json({ ok: false, error: '화폐 단위와 이름을 넣어 주세요' }, 400);
    const feePct = Math.max(0, Math.min(50, Math.round(Number(c.feePct) * 10) / 10 || 0));
    const attend = { on: !!(c.attend && c.attend.on), amt: Math.max(0, Math.min(1e6, _ptInt(c.attend && c.attend.amt))) };
    // 내전 보상 (한 판마다 · 이긴 판 / 진 판 따로)
    const match = c.match ? { on: !!c.match.on, win: Math.max(0, Math.min(1e6, _ptInt(c.match.win))), lose: Math.max(0, Math.min(1e6, _ptInt(c.match.lose))) } : prev0.match;
    // 큰 금액 감시 (기준 금액 이상 이동 → 로그 강조 + 디스코드 알림)
    const alert = c.alert ? { on: !!c.alert.on, amt: Math.max(0, Math.min(1e12, _ptInt(c.alert.amt))), ch: /^\d{5,25}$/.test(String(c.alert.ch || '')) ? String(c.alert.ch) : '' } : prev0.alert;
    if (alert.on && !(alert.amt > 0)) return json({ ok: false, error: '큰 금액 감시 기준 금액을 1 이상으로 넣어 주세요' }, 400);
    const prev = prev0;
    const sendOn = c.sendOn === undefined ? prev0.sendOn !== false : !!c.sendOn;   // 유저 간 송금 켜기 / 끄기
    const nx = { unit, name, feePct, sendOn, attend, match, alert };
    await fetch(`${P}/cfg.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nx) });
    const ch = [];
    if (prev.unit !== unit || prev.name !== name) ch.push(`화폐 ${prev.name}(${prev.unit}) → ${name}(${unit})`);
    if (prev.feePct !== feePct) ch.push(`송금 수수료 ${prev.feePct}% → ${feePct}%`);
    if ((prev.sendOn !== false) !== sendOn) ch.push(`유저 간 송금 ${prev.sendOn !== false ? '켜짐' : '꺼짐'} → ${sendOn ? '켜짐' : '꺼짐'}`);
    if (prev.attend.on !== attend.on || prev.attend.amt !== attend.amt) ch.push(`출석 보상 ${prev.attend.on ? prev.attend.amt : '꺼짐'} → ${attend.on ? attend.amt : '꺼짐'}`);
    const mtx = (m) => m.on ? `승 ${m.win} · 패 ${m.lose}` : '꺼짐';
    if (mtx(prev.match) !== mtx(match)) ch.push(`내전 보상 ${mtx(prev.match)} → ${mtx(match)}`);
    const atx = (a) => a.on ? `${a.amt} 이상${a.ch ? ' · 디스코드 알림' : ''}` : '꺼짐';
    if (atx(prev.alert) !== atx(alert) || prev.alert.ch !== alert.ch) ch.push(`큰 금액 감시 ${atx(prev.alert)} → ${atx(alert)}`);
    if (ch.length) await record({ k: 'cfg', a: 0, by: await adminName(), m: ch.join(' · ') }, {});
    return json({ ok: true, cfg: nx });
  }
  // 🔒 거래 정지 / 풀기 (마스터 + 포인트 경제 권한) — 정지된 지갑은 들어오는 화폐 · 나가는 화폐가 모두 막혀요
  //   (송금 주고받기 · 출석 · 내전 보상 · 수동 매치 보상 · 상점 구매 · 환불 · 관리자 지급 · 회수 · CSV 반영 · 소환사 지갑 합치기)
  //   지갑 안 frz = { t, by, m } — 잔액을 바꾸는 모든 트랜잭션이 같은 지갑을 읽으면서 확인해요
  if (op === 'freeze') {
    const wid = String(body.wid || ''), on = !!body.on, memo = String(body.memo || '').trim().slice(0, 80);
    if (!_PT_WID.test(wid)) return json({ ok: false, error: '지갑을 골라 주세요' }, 400);
    if (on && !memo) return json({ ok: false, error: '정지 사유를 적어 주세요 (로그에 남아요)' }, 400);
    const by = await adminName(), now = Date.now();
    const tx = await _fbTx(`${P}/wallets/${wid}.json${authQ}`, cur => {
      if (!cur) return { abort: 'nowallet' };
      if (on && cur.frz) return { abort: 'already' };
      if (!on && !cur.frz) return { abort: 'notfrz' };
      const nx = Object.assign({}, cur);
      if (on) nx.frz = { t: now, by, m: memo }; else delete nx.frz;
      return { value: nx, result: nx };
    }).catch(e => ({ aborted: true, result: e.message }));
    if (tx.aborted) return json({ ok: false, error: { nowallet: '없는 지갑이에요', already: '이미 거래 정지된 지갑이에요', notfrz: '거래 정지 상태가 아니에요' }[tx.result] || ('처리하지 못했어요: ' + tx.result) }, 400);
    await record({ k: on ? 'freeze' : 'unfreeze', a: 0, to: wid, tn: tx.result.ln || '', by, m: on ? memo : ('정지 해제' + (memo ? ' · ' + memo : '')) }, {});
    return json({ ok: true, wid, frz: on ? tx.result.frz : 0 });
  }
  if (op === 'grant' || op === 'revoke') {
    const dids = (Array.isArray(body.dids) ? body.dids : [body.did]).map(String).filter(v => _PT_WID.test(v)).slice(0, 200);
    const amt = _ptInt(body.amt), memo = String(body.memo || '').trim().slice(0, 80);
    if (!dids.length) return json({ ok: false, error: '대상을 골라 주세요' }, 400);
    if (amt < 1 || amt > 1e9) return json({ ok: false, error: '금액을 1 이상으로 넣어 주세요' }, 400);
    if (!memo) return json({ ok: false, error: '사유를 적어 주세요 (로그에 남아요)' }, 400);
    const by = await adminName(), done = [], fail = [];
    for (const d of dids) {
      let real = amt;
      const tx = await _fbTx(`${P}/wallets/${d}.json${authQ}`, cur => {
        if (!cur) return { abort: 'nowallet' };
        if (cur.frz) return { abort: 'frozen' };   // 🔒 거래 정지 — 관리자 지급 · 회수도 막혀요
        const b = _ptInt(cur.bal);
        real = op === 'grant' ? amt : Math.min(amt, b);   // 회수는 잔액까지만
        if (real <= 0) return { abort: 'zero' };
        const nb = op === 'grant' ? b + real : b - real;
        const nx = Object.assign({}, cur, { bal: nb, lastTx: Date.now(), n: _ptInt(cur.n) + 1 });
        if (op === 'grant') nx.inS = _ptInt(cur.inS) + real; else nx.outS = _ptInt(cur.outS) + real;
        return { value: nx, result: nx };
      }).catch(e => ({ aborted: true, result: e.message }));
      if (tx.aborted) { fail.push([d, tx.result]); continue; }
      await record(op === 'grant' ? { k: 'grant', a: real, to: d, tn: tx.result.ln || '', by, m: memo, b2: tx.result.bal } : { k: 'revoke', a: real, fr: d, fn: tx.result.ln || '', by, m: memo, b1: tx.result.bal }, op === 'grant' ? { mint: real, tx: 1 } : { burn: real, tx: 1 });
      done.push([d, real]);
    }
    return json({ ok: true, done, fail });
  }
  return json({ ok: false, error: 'bad op' }, 400);
}

// ══════════════════════════════════════════════════════════════
// 🛍️ 상점 (포인트로 사는 물건) — 가격 · 조건 · 재고 · 한도는 모두 서버에서만 계산해요 (화면은 보여주기만)
//   points/{cid}/shop/cfg              : { folder(GitHub 이미지 폴더 · 마스터만), notifyCh(디스코드 알림 채널) }
//   points/{cid}/shop/cats/{id}        : { name, order }
//   points/{cid}/shop/tags/{id}        : { name, color }
//   points/{cid}/shop/items/{id}       : 상품 (가격 규칙 · 조건 · 재고 · 1인 한도 · 판매 기간 · 할인)
//   points/{cid}/shop/sold/{id}        : 팔린 수 (재고 계산 · 동시 구매 안전)
//   points/{cid}/shop/orders/{oid}     : 구매 (보관함 · 사용 요청 · 처리 완료 · 환불)
//   points/{cid}/shop/uorders/{did}/{oid}: 그 사람 구매 (가격 · 한도 계산용 요약)
// ══════════════════════════════════════════════════════════════
const _SHOP_IMG_BASE = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/lolket/image%20asset/';
// ══ 🏷️ 룽잉 오리지널 — 룽잉닷컴이 주는 공용 상품 (모든 커뮤니티가 상점에 올릴 수 있어요 · 가격 · 판매 여부는 각 커뮤니티 관리자가) ══
//   상품으로 올려 '판매 중'이면 그 커뮤니티 stats 의 해당 탭이 잠기고, 산 사람만 days 일 동안 열려요 (관리자 · 마스터도 예외 없음)
//   이용 기간: points/{cid}/subs/{디스코드 ID}/{key} = { until, n }
const _SHOP_ORIG = {
  doomsim: { name: '멸망전 시뮬레이터 한 달 이용권', feat: 'doom-sim', days: 30, img: 'https://roonging.com/shop-orig-doomsim.webp',
    desc: '전적(stats) 페이지의 🧪 멸망전 시뮬레이션 탭을 30일 동안 쓸 수 있어요.\n산 즉시 열려요 · 이용 중에 또 사면 남은 기간에 30일이 더해져요.' },
  strategy: { name: '전략 시뮬레이터 한 달 이용권', feat: 'strategy', days: 30, img: 'https://roonging.com/shop-orig-strategy.webp',
    desc: '전적(stats) 페이지의 🗺️ 전략 시뮬레이터 탭을 30일 동안 쓸 수 있어요.\n산 즉시 열려요 · 이용 중에 또 사면 남은 기간에 30일이 더해져요.' },
  ailab: { name: 'AI 전적 한 달 이용권', feat: 'ai', days: 30, img: 'https://roonging.com/shop-orig-ailab.webp',
    desc: '전적(stats) 페이지 유저 상세의 🤖 AI 분석 탭을 30일 동안 쓸 수 있어요.\n산 즉시 열려요 · 이용 중에 또 사면 남은 기간에 30일이 더해져요.' },
  makgora: { name: '막고라 한 달 이용권', feat: 'makgora', days: 30, img: 'https://roonging.com/shop-orig-makgora.webp',
    desc: '전적(stats) 페이지 유저 상세의 ⚔️ 막고라 탭을 30일 동안 쓸 수 있어요.\n산 즉시 열려요 · 이용 중에 또 사면 남은 기간에 30일이 더해져요.' },
};
const _SHOP_ORIG_CAT = 'rgorig', _SHOP_ORIG_TAGS = { rgtag1: { name: '룽잉', color: '#A78BFA' }, rgtag2: { name: '구독', color: '#FFD54A' } };
const _SHOP_PER = { all: 0, day: 86400e3, week: 7 * 86400e3, month: 30 * 86400e3 };
function _shopId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
// 가격 규칙 → n번째(0부터) 구매 가격 (null = 더 살 수 없음)
function _shopPriceN(rule, n) {
  const r = rule || {}, P = (v) => Math.max(0, Math.round(Number(v) || 0));
  let p;
  if (r.t === 'mult') p = P(r.p) * Math.pow(Math.max(1, Number(r.k) || 2), n);
  else if (r.t === 'add') p = P(r.p) + P(r.d) * n;
  else if (r.t === 'steps') { const L = (Array.isArray(r.list) ? r.list : []).map(P); if (!L.length) return null; if (n < L.length) p = L[n]; else if (r.after === 'stop') return null; else p = L[L.length - 1]; }
  else p = P(r.p);
  if (r.max > 0) p = Math.min(p, P(r.max));
  return Math.round(p);
}
function _shopSaleOn(it, now) { const s = it.sale || {}; return s.pct > 0 && (!s.start || now >= s.start) && (!s.end || now < s.end); }
function _shopClean(x, cfg, cid) {
  const s = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  const num = (v, a, b) => Math.max(a, Math.min(b, Math.round(Number(v) || 0)));
  const ts = (v) => { const n = Number(v); return n > 1e12 && n < 4e12 ? n : null; };
  const r = x.price || {}, t = ['fixed', 'mult', 'add', 'steps'].indexOf(r.t) >= 0 ? r.t : 'fixed';
  const price = { t, p: num(r.p, 0, 1e9) };
  if (t === 'mult') price.k = Math.max(1.01, Math.min(10, Number(r.k) || 2));
  if (t === 'add') price.d = num(r.d, 0, 1e9);
  if (t === 'steps') { price.list = (Array.isArray(r.list) ? r.list : []).slice(0, 30).map(v => num(v, 0, 1e9)); price.after = r.after === 'stop' ? 'stop' : 'last'; if (!price.list.length) price.list = [price.p]; }
  if (Number(r.max) > 0) price.max = num(r.max, 1, 1e9);
  let img = s(x.img, 400);
  const pre = cfg.folder ? _SHOP_IMG_BASE + encodeURIComponent(cfg.folder).replace(/%2F/g, '/') + '/' : null;
  if (img && (!pre || img.indexOf(pre) !== 0 || /[?#\s]|\.\./.test(img.slice(pre.length)))) img = '__bad__';
  const conds = (Array.isArray(x.conds) ? x.conds : []).slice(0, 8).map(c => {
    if (!c) return null;
    if (c.t === 'games' || c.t === 'wins') return { t: c.t, min: num(c.min, 1, 100000) };
    if (c.t === 'wallet_days') return { t: c.t, min: num(c.min, 1, 3650) };
    if (c.t === 'role' && /^\d{5,25}$/.test(String(c.id || ''))) return { t: 'role', id: String(c.id), name: s(c.name, 40) };
    return null;
  }).filter(Boolean);
  const lim = x.limit || {};
  return {
    name: s(x.name, 40), desc: s(x.desc, 600), img: img || '', cat: s(x.cat, 40), tags: (Array.isArray(x.tags) ? x.tags : []).map(v => s(v, 40)).filter(Boolean).slice(0, 10),
    on: !!x.on, use: x.use === false ? false : true,   // use: 산 뒤 보관함에서 "사용 요청" → 관리자 처리
    price, conds,
    stock: x.stock === '' || x.stock == null || Number(x.stock) < 0 ? null : num(x.stock, 0, 1e7),
    limit: { n: num(lim.n, 0, 10000), per: _SHOP_PER[lim.per] != null ? lim.per : 'all' },
    start: ts(x.start), end: ts(x.end),
    sale: x.sale && Number(x.sale.pct) > 0 ? { pct: num(x.sale.pct, 1, 95), start: ts(x.sale.start), end: ts(x.sale.end) } : null,
    order: num(x.order, -1e6, 1e6),
  };
}
// 디스코드 상점 알림
async function _shopNotify(env, cfg, text) {
  if (!cfg.notifyCh || !env.DISCORD_BOT_TOKEN) return;
  try { await fetch(`https://discord.com/api/v10/channels/${cfg.notifyCh}/messages`, { method: 'POST', headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ content: text.slice(0, 1900), allowed_mentions: { parse: [] } }) }); } catch (e) {}
}
// 조건 판정에 쓰는 그 사람 정보 (딥롤 커뮤니티 내전 통계 · 지갑 · 디스코드 역할)
async function _shopWho(env, cid, did, prof, wallet, needRole) {
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const me = { games: null, wins: null, walletDays: wallet && wallet.at ? Math.floor((Date.now() - wallet.at) / 86400e3) : null, roles: null };
  try {
    const sid = await cachedFetch(`deeplol-sid-${cid}`, async () => { const r = await fetch(`${dbUrl}/communities_info/${cid}/deeplolServerId.json${authQ}`); return r.ok ? await r.json() : null; }, 3600);
    if (sid && prof && prof.dlPuuid) {
      const list = await cachedFetch('shop-dlstats-' + sid, async () => {
        const r = await fetch(`https://b2c-api-cdn.deeplol.gg/tournament/server_info?server_id=${sid}`);
        if (!r.ok) return null; const j = await r.json();
        return ((j.tournament_stats && j.tournament_stats.tournament_stats_all_list) || []).map(m => [m.puu_id, m.cnt || 0, m.win || 0]);
      }, 1800);
      const m = (list || []).find(x => x[0] === prof.dlPuuid);
      if (list) { me.games = m ? m[1] : 0; me.wins = m ? m[2] : 0; }
    }
  } catch (e) {}
  if (needRole && env.DISCORD_BOT_TOKEN) {
    try {
      const ci = await fetch(`${dbUrl}/communities_info/${cid}.json${authQ}`).then(r => r.json());
      const gid = ci && (ci.discordGuildId || ci.discordServerId);
      if (gid) { const r = await fetch(`https://discord.com/api/v10/guilds/${gid}/members/${did}`, { headers: { Authorization: 'Bot ' + env.DISCORD_BOT_TOKEN } }); me.roles = r.ok ? ((await r.json()).roles || []) : []; }
    } catch (e) {}
  }
  return me;
}
function _shopCondCheck(conds, me) {
  return (conds || []).map(c => {
    if (c.t === 'games') return { t: c.t, txt: '내전 ' + c.min + '판 이상', ok: me.games != null && me.games >= c.min, cur: me.games };
    if (c.t === 'wins') return { t: c.t, txt: '내전 ' + c.min + '승 이상', ok: me.wins != null && me.wins >= c.min, cur: me.wins };
    if (c.t === 'wallet_days') return { t: c.t, txt: '지갑 만든 지 ' + c.min + '일 이상', ok: me.walletDays != null && me.walletDays >= c.min, cur: me.walletDays };
    if (c.t === 'role') return { t: c.t, txt: '디스코드 역할 @' + (c.name || '역할'), ok: !!(me.roles && me.roles.indexOf(c.id) >= 0) };
    return { t: c.t, txt: '알 수 없는 조건', ok: false };
  });
}
// 그 사람 기준으로 이 상품을 지금 살 수 있는지 · 얼마인지 (모두 서버 계산)
function _shopQuote(it, itId, uo, me, sold, now) {
  const mine = Object.values(uo || {}).filter(o => o && o.item === itId && o.st !== 'refund');
  const n = mine.length;
  let price = _shopPriceN(it.price, n), why = [];
  const base = price;
  if (price != null && _shopSaleOn(it, now)) price = Math.round(price * (100 - it.sale.pct) / 100);
  if (price == null) why.push('더 살 수 없는 상품이에요 (구매 횟수 끝)');
  if (!it.on) why.push('판매 중이 아니에요');
  if (it.start && now < it.start) why.push('아직 판매 전이에요');
  if (it.end && now >= it.end) why.push('판매가 끝났어요');
  const left = it.stock == null ? null : Math.max(0, it.stock - (sold || 0));
  if (left === 0) why.push('품절이에요');
  let limLeft = null;
  if (it.limit && it.limit.n > 0) {
    const win = _SHOP_PER[it.limit.per] || 0;
    const used = mine.filter(o => !win || now - o.t < win).length;
    limLeft = Math.max(0, it.limit.n - used);
    if (!limLeft) why.push((it.limit.per === 'all' ? '1인' : { day: '하루', week: '일주일', month: '한 달' }[it.limit.per] + ' 동안') + ' ' + it.limit.n + '개까지만 살 수 있어요');
  }
  const cs = _shopCondCheck(it.conds, me || {});
  cs.forEach(c => { if (!c.ok) why.push('조건: ' + c.txt + (c.cur != null ? ' (지금 ' + c.cur + ')' : '')); });
  return { price, base, n, left, limLeft, conds: cs, can: !why.length, why };
}
async function handleShop(request, env, body, ctx) {
  const { cid, op, P, rd, cfgOf, isMaster, isAdmin, du, record, session, adminName } = ctx;
  const dbUrl = env.FB_DATABASE_URL, authQ = env.FB_DB_SECRET ? '?auth=' + env.FB_DB_SECRET : '';
  const S = `${P}/shop`;
  const rs = async (path) => { const r = await fetch(`${S}/${path}.json${authQ}`); return r.ok ? await r.json() : null; };
  const scfg = async () => Object.assign({ folder: '', notifyCh: '' }, await rs('cfg') || {});
  const catalog = async () => cachedFetch('shop-cat-' + cid, async () => {
    const [cats, tags, items, sold] = await Promise.all([rs('cats'), rs('tags'), rs('items'), rs('sold')]);
    return { cats: cats || {}, tags: tags || {}, items: items || {}, sold: sold || {} };
  }, 120);
  const bust = async () => { try { await invalidateCache('shop-cat-' + cid); } catch (e) {} };
  const now = Date.now();
  const isMgr = !isMaster && !!(session && session.id && await rd(`mgr/${encodeURIComponent(session.id)}`));
  const canManage = isMaster || isMgr;

  // ── 상점 보기 (누구나 · 로그인했으면 내 가격 · 조건 · 한도까지) ──
  if (op === 'shop') {
    const [cat, cfg, sc] = await Promise.all([catalog(), cfgOf(), scfg()]);
    const visible = Object.entries(cat.items).filter(([k, v]) => v && (v.on || canManage));
    let me = null, wallet = null, uo = null, subs = null;
    if (du) {
      const did = String(du.did);
      const [w, u, prof, sb] = await Promise.all([rd(`wallets/${did}`), rs(`uorders/${did}`), _getSummonerProfile(env, cid, did, false), rd(`subs/${did}`)]);
      wallet = w; uo = u || {}; subs = {}; Object.entries(sb || {}).forEach(([k, v]) => { if (v && v.until) subs[k] = v.until; });
      me = await _shopWho(env, cid, did, prof && !prof.error ? prof : null, w, visible.some(([k, v]) => (v.conds || []).some(c => c.t === 'role')));
    }
    const items = visible.map(([k, v]) => {
      const q = _shopQuote(v, k, uo, me || {}, cat.sold[k] || 0, now);
      return Object.assign({ id: k }, v, { sold: cat.sold[k] || 0, q: du ? q : { price: q.price, base: q.base, left: q.left, conds: (v.conds || []).map(c => ({ t: c.t, txt: _shopCondCheck([c], {})[0].txt })), can: false, why: ['로그인이 필요해요'] }, saleOn: _shopSaleOn(v, now) });
    }).sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
    const orig = isAdmin ? Object.entries(_SHOP_ORIG).map(([k, o]) => { const hit = Object.entries(cat.items).find(([, v]) => v && v.orig === k); return { key: k, name: o.name, desc: o.desc, img: o.img, feat: o.feat, days: o.days, itemId: hit ? hit[0] : '', on: !!(hit && hit[1].on) }; }) : undefined;
    return json({ ok: true, cfg, shop: { folder: sc.folder, notifyCh: canManage ? sc.notifyCh : undefined }, cats: cat.cats, tags: cat.tags, items, wallet: wallet ? { bal: wallet.bal, frz: wallet.frz ? 1 : 0 } : null, me, canManage, isMaster, now, orig, subs });
  }
  // 🔒 stats 탭 잠금 상태 (누구나) — 판매 중인 룽잉 오리지널 이용권이 있는 탭은 잠기고, 이용권이 있어야 열려요 (관리자 · 마스터도 같아요)
  if (op === 'feat') {
    const cat = await catalog(), lock = {}, until = {};
    Object.entries(cat.items).forEach(([id, v]) => { if (v && v.on && v.orig && _SHOP_ORIG[v.orig]) lock[_SHOP_ORIG[v.orig].feat] = { item: id, name: v.name }; });
    if (du && Object.keys(lock).length) {
      const sb = await rd(`subs/${String(du.did)}`) || {};
      Object.entries(_SHOP_ORIG).forEach(([k, o]) => { if (sb[k] && sb[k].until) until[o.feat] = sb[k].until; });
    }
    return json({ ok: true, lock, until, admin: !!isAdmin, now });
  }

  // 소환사 지갑(디스코드 미연동) → 상점 조건 판정용 정보 (디스코드 역할 조건은 맞출 수 없어요)
  const swProf = (w) => { const i = String(w.ln || '').lastIndexOf('#'); return { riotName: i >= 0 ? w.ln.slice(0, i) : (w.ln || ''), riotTag: i >= 0 ? w.ln.slice(i + 1) : '', riotPuuid: w.puuid || '', dlPuuid: w.dlPuuid || '' }; };
  // 사기 (본인 · 또는 관리자가 소환사 지갑 대신) — profIn 이 undefined 면 디스코드 소환사 등록을 읽어요
  const doBuy = async (did, profIn, byAdmin) => {
      // 사기: 가격 · 조건 · 재고 · 한도를 서버에서 다시 계산하고, 화면이 본 가격과 다르면 멈춰요
      const itId = String(body.item || ''); if (!/^[a-z0-9]{6,20}$/.test(itId)) return json({ ok: false, error: 'bad item' }, 400);
      const it = await rs(`items/${itId}`); if (!it) return json({ ok: false, error: '없는 상품이에요' }, 404);
      const og = it.orig && _SHOP_ORIG[it.orig];
      if (og && String(did).startsWith('r_')) return json({ ok: false, error: '이용권은 디스코드로 로그인한 본인만 살 수 있어요 (소환사 지갑 대신 구매 불가)' }, 400);
      const [prof0, w, u, soldN] = await Promise.all([profIn === undefined ? _getSummonerProfile(env, cid, did, false) : Promise.resolve(null), rd(`wallets/${did}`), rs(`uorders/${did}`), rs(`sold/${itId}`)]);
      const prof = profIn === undefined ? prof0 : (w ? swProf(w) : null);
      if (!w) return json({ ok: false, error: '먼저 지갑을 만들어 주세요' }, 400);
      if (w.frz) return json({ ok: false, error: byAdmin ? '거래가 정지된 지갑이라 대신 살 수 없어요' : '거래가 정지된 지갑이라 살 수 없어요 · 관리자에게 문의해 주세요', frozen: true }, 400);
      const me = await _shopWho(env, cid, did, prof && !prof.error ? prof : null, w, !String(did).startsWith('r_') && (it.conds || []).some(c => c.t === 'role'));
      const q = _shopQuote(it, itId, u || {}, me, soldN || 0, now);
      if (!q.can) return json({ ok: false, error: q.why[0], why: q.why }, 400);
      if (Number(body.price) !== q.price) return json({ ok: false, error: '가격이 바뀌었어요 · 지금 가격은 ' + q.price + '이에요', price: q.price, changed: true }, 409);
      // 1) 재고 잡기
      if (it.stock != null) {
        const st = await _fbTx(`${S}/sold/${itId}.json${authQ}`, cur => { const n = Number(cur) || 0; return n >= it.stock ? { abort: 'out' } : { value: n + 1, result: n + 1 }; });
        if (st.aborted) return json({ ok: false, error: '방금 품절됐어요' }, 409);
      } else await fetch(`${S}/sold/${itId}.json${authQ}`, { method: 'PUT', body: JSON.stringify({ '.sv': { increment: 1 } }) });
      // 2) 지갑에서 빼기 (모자라면 재고 되돌리기)
      const ln = (prof && prof.riotName ? prof.riotName + '#' + prof.riotTag : (w.ln || ''));
      const pay = await _fbTx(`${P}/wallets/${did}.json${authQ}`, cur => {
        if (!cur) return { abort: 'nowallet' };
        if (cur.frz) return { abort: 'frozen' };
        const b = _ptInt(cur.bal); if (b < q.price) return { abort: 'short' };
        return { value: Object.assign({}, cur, { bal: b - q.price, outS: _ptInt(cur.outS) + q.price, n: _ptInt(cur.n) + 1, lastTx: Date.now() }), result: b - q.price };
      });
      if (pay.aborted) {
        await fetch(`${S}/sold/${itId}.json${authQ}`, { method: 'PUT', body: JSON.stringify({ '.sv': { increment: -1 } }) });
        return json({ ok: false, error: pay.result === 'frozen' ? '거래가 정지된 지갑이라 살 수 없어요' : pay.result === 'short' ? '잔액이 모자라요 (' + q.price + ' 필요)' : '먼저 지갑을 만들어 주세요' }, 400);
      }
      // 3) 주문 남기기 (보관함)
      const oid = _shopId(), t = Date.now();
      const ord = { did, ln, item: itId, by: byAdmin || undefined, name: it.name, img: it.img || '', price: q.price, n: q.n + 1, t, st: (it.use === false || og) ? 'done' : 'own' };
      // 🏷️ 이용권: 산 즉시 이용 기간을 늘려요 (남은 기간 + days)
      let subUntil = null;
      if (og) {
        ord.orig = it.orig;
        const sx = await _fbTx(`${P}/subs/${did}/${it.orig}.json${authQ}`, cur => { const base = Math.max(Date.now(), Number(cur && cur.until) || 0); return { value: { until: base + og.days * 864e5, n: (Number(cur && cur.n) || 0) + 1 }, result: base + og.days * 864e5 }; }).catch(() => null);
        subUntil = sx && !sx.aborted ? sx.result : null;
      }
      const upd = {}; upd[`orders/${oid}`] = ord; upd[`uorders/${did}/${oid}`] = { item: itId, name: it.name, img: it.img || '', price: q.price, t, st: ord.st };
      await fetch(`${S}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
      await record({ k: 'buy', a: q.price, fr: did, fn: ln, m: it.name + (q.n ? ' (' + (q.n + 1) + '번째)' : '') + (byAdmin ? ' · 관리자 대신 구매' : ''), b1: pay.result, oid, by: byAdmin || undefined }, { burn: q.price, shop: q.price, tx: 1 });
      await bust();
      _shopNotify(env, await scfg(), `🛍️ **구매**${byAdmin ? ' (관리자 ' + byAdmin + ' 대신)' : ''} · ${ln} → **${it.name}** (${q.price.toLocaleString('ko-KR')} ${(await cfgOf()).unit})${it.use === false ? '' : '\n보관함에 들어갔어요'}`);
      return json({ ok: true, bal: pay.result, oid, price: q.price, subUntil });
  };
  // ── 유저: 사기 · 내 보관함 · 사용 요청 ──
  if (op === 'buy' || op === 'inv' || op === 'use') {
    if (!du) return json({ ok: false, error: '디스코드 로그인이 필요해요 (다시 로그인해 주세요)', relogin: true }, 401);
    const did = String(du.did);
    if (op === 'inv') {
      const u = await rs(`uorders/${did}`) || {};
      const list = Object.entries(u).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => b.t - a.t).slice(0, 100);
      return json({ ok: true, list });
    }
    if (op === 'use') {
      const oid = String(body.oid || ''); if (!/^[a-z0-9]{6,20}$/.test(oid)) return json({ ok: false, error: 'bad id' }, 400);
      const note = String(body.note || '').trim().slice(0, 200);
      const tx = await _fbTx(`${S}/orders/${oid}.json${authQ}`, cur => {
        if (!cur || cur.did !== did) return { abort: 'none' };
        if (cur.st !== 'own') return { abort: cur.st };
        return { value: Object.assign({}, cur, { st: 'req', reqAt: Date.now(), reqNote: note }), result: cur };
      });
      if (tx.aborted) return json({ ok: false, error: tx.result === 'none' ? '내 구매가 아니에요' : '이미 요청했거나 처리된 물건이에요' }, 400);
      await fetch(`${S}/uorders/${did}/${oid}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ st: 'req' }) });
      _shopNotify(env, await scfg(), `🙋 **사용 요청** · ${tx.result.ln || did} → **${tx.result.name}**${note ? '\n> ' + note : ''}\n관리자 포인트 경제 › 상점 › 처리함에서 처리해 주세요`);
      return json({ ok: true });
    }
    return doBuy(did, undefined, null);
  }

  // ── 관리 (보기: 관리자 전부 · 바꾸기: 마스터 + 포인트 경제 권한) ──
  if (!isAdmin) return json({ ok: false, error: '관리자 로그인이 필요해요' }, 403);
  if (op === 'orders') {
    const r = await fetch(`${S}/orders.json${authQ ? authQ + '&' : '?'}orderBy="$key"&limitToLast=300`);
    const o = r.ok ? await r.json() : null;
    const list = Object.entries(o || {}).map(([k, v]) => Object.assign({ id: k }, v)).sort((a, b) => b.t - a.t);
    return json({ ok: true, list, canManage, isMaster });
  }
  if (op === 'shop-meta') {
    // 알림 채널 · 역할 고르기용 (디스코드 봇)
    const ci = await fetch(`${dbUrl}/communities_info/${cid}.json${authQ}`).then(r => r.json()).catch(() => null);
    const gid = ci && (ci.discordGuildId || ci.discordServerId); const H = { Authorization: 'Bot ' + (env.DISCORD_BOT_TOKEN || '') };
    if (!gid || !env.DISCORD_BOT_TOKEN) return json({ ok: true, channels: [], roles: [] });
    const [ch, ro] = await Promise.all([fetch(`https://discord.com/api/v10/guilds/${gid}/channels`, { headers: H }).then(r => r.ok ? r.json() : []), fetch(`https://discord.com/api/v10/guilds/${gid}/roles`, { headers: H }).then(r => r.ok ? r.json() : [])]);
    return json({ ok: true, channels: (ch || []).filter(c => c.type === 0 || c.type === 5).map(c => ({ id: c.id, name: c.name })), roles: (ro || []).filter(r => r.name !== '@everyone' && !r.managed).map(r => ({ id: r.id, name: r.name, color: r.color })) });
  }
  if (!canManage) return json({ ok: false, error: '마스터 관리자나 포인트 경제 권한을 받은 관리자만 할 수 있어요' }, 403);
  const by = await adminName();
  // 🎮 소환사 지갑(디스코드 미연동) 대신 사기 — 그 지갑 기준 가격 · 조건 · 한도로 서버가 계산해요
  if (op === 'shop-for' || op === 'buy-for') {
    const wid = String(body.wid || '');
    if (!/^r_[A-Za-z0-9_-]{20,100}$/.test(wid)) return json({ ok: false, error: '디스코드 미연동 소환사 지갑만 대신 살 수 있어요' }, 400);
    const w = await rd(`wallets/${wid}`); if (!w) return json({ ok: false, error: '없는 지갑이에요' }, 404);
    if (op === 'buy-for') return doBuy(wid, null, by);
    const [cat, cfg, u] = await Promise.all([catalog(), cfgOf(), rs(`uorders/${wid}`)]);
    const me = await _shopWho(env, cid, wid, swProf(w), w, false);
    const items = Object.entries(cat.items).filter(([k, v]) => v && v.on).map(([k, v]) => Object.assign({ id: k }, v, { sold: cat.sold[k] || 0, q: _shopQuote(v, k, u || {}, me, cat.sold[k] || 0, now), saleOn: _shopSaleOn(v, now) }))
      .sort((a, b) => (a.order || 0) - (b.order || 0) || String(a.name).localeCompare(String(b.name)));
    return json({ ok: true, cfg, tags: cat.tags, cats: cat.cats, items, wallet: { bal: _ptInt(w.bal), ln: w.ln || '', frz: w.frz ? 1 : 0 } });
  }
  if (op === 'scfg-save') {
    const cur = await scfg(), c = body.cfg || {};
    const nx = { folder: cur.folder || '', notifyCh: /^\d{5,25}$/.test(String(c.notifyCh || '')) ? String(c.notifyCh) : '' };
    if (isMaster && c.folder != null) {
      const f = String(c.folder).trim().replace(/^\/+|\/+$/g, '');
      if (f && !/^[A-Za-z0-9_\-]{1,60}(\/[A-Za-z0-9_\-]{1,60})?$/.test(f)) return json({ ok: false, error: '폴더 이름은 영문 · 숫자 · _ · - 만 쓸 수 있어요' }, 400);
      nx.folder = f;
    }
    await fetch(`${S}/cfg.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nx) });
    if (nx.folder !== cur.folder) await record({ k: 'shopcfg', a: 0, by, m: '상점 이미지 폴더 ' + (cur.folder || '없음') + ' → ' + (nx.folder || '없음') }, {});
    return json({ ok: true, cfg: nx });
  }
  if (op === 'cat-save' || op === 'cat-del' || op === 'tag-save' || op === 'tag-del') {
    const kind = op.indexOf('cat') === 0 ? 'cats' : 'tags', id = String(body.id || '') || _shopId();
    if (!/^[a-z0-9]{4,20}$/.test(id)) return json({ ok: false, error: 'bad id' }, 400);
    if (op.endsWith('-del')) {
      const items = await rs('items') || {};
      const used = Object.values(items).filter(v => v && (kind === 'cats' ? v.cat === id : (v.tags || []).indexOf(id) >= 0)).length;
      if (used && kind === 'cats') return json({ ok: false, error: '이 카테고리를 쓰는 상품이 ' + used + '개 있어요 · 상품의 카테고리를 먼저 바꿔 주세요' }, 400);
      await fetch(`${S}/${kind}/${id}.json${authQ}`, { method: 'DELETE' });
      if (used && kind === 'tags') {   // 태그는 상품에서도 같이 빼요
        const upd = {}; Object.entries(items).forEach(([k, v]) => { if (v && (v.tags || []).indexOf(id) >= 0) upd[`items/${k}/tags`] = v.tags.filter(x => x !== id); });
        await fetch(`${S}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
      }
    } else {
      const name = String(body.name || '').trim().slice(0, 20); if (!name) return json({ ok: false, error: '이름을 넣어 주세요' }, 400);
      const v = kind === 'cats' ? { name, order: Math.round(Number(body.order) || 0) } : { name, color: /^#[0-9a-fA-F]{6}$/.test(String(body.color || '')) ? body.color : '#8B95A3' };
      await fetch(`${S}/${kind}/${id}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) });
    }
    await bust();
    return json({ ok: true, id });
  }
  if (op === 'item-save') {
    const sc = await scfg(), x = _shopClean(Object.assign({}, body.item || {}, { img: '' }), sc, cid), xi = _shopClean(body.item || {}, sc, cid);
    const prevO = body.id && /^[a-z0-9]{6,20}$/.test(String(body.id)) ? await rs(`items/${body.id}`) : null;
    if (prevO && prevO.orig && _SHOP_ORIG[prevO.orig]) {   // 🏷️ 룽잉 오리지널: 이름 · 이미지 · 카테고리 · 처리 방식은 그대로 (가격 · 판매 · 조건 · 한도 · 설명만 바뀌어요)
      const og = _SHOP_ORIG[prevO.orig];
      Object.assign(x, { name: og.name, img: og.img, cat: _SHOP_ORIG_CAT, use: false, orig: prevO.orig, desc: x.desc || og.desc });
      x.tags = Array.from(new Set(Object.keys(_SHOP_ORIG_TAGS).concat(x.tags || [])));
    } else x.img = xi.img;
    if (!x.name) return json({ ok: false, error: '상품 이름을 넣어 주세요' }, 400);
    if (x.img === '__bad__') return json({ ok: false, error: sc.folder ? '이미지는 GitHub image asset/' + sc.folder + ' 폴더의 것만 쓸 수 있어요' : '상점 이미지 폴더가 아직 정해지지 않았어요 (마스터가 상점 설정에서 지정)' }, 400);
    const cats = await rs('cats') || {}; if (x.cat && !cats[x.cat] && !x.orig) x.cat = '';
    const tags = await rs('tags') || {}; x.tags = x.tags.filter(t => tags[t] || (x.orig && _SHOP_ORIG_TAGS[t]));
    const id = body.id && /^[a-z0-9]{6,20}$/.test(String(body.id)) ? String(body.id) : _shopId();
    const prev = await rs(`items/${id}`);
    x.at = prev ? prev.at || now : now; x.up = now;
    await fetch(`${S}/items/${id}.json${authQ}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) });
    await record({ k: 'shopitem', a: 0, by, m: (prev ? '상품 수정 · ' : '상품 등록 · ') + x.name + (prev && prev.on !== x.on ? (x.on ? ' (판매 시작)' : ' (판매 중지)') : '') }, {});
    await bust();
    return json({ ok: true, id });
  }
  if (op === 'item-del') {
    const id = String(body.id || ''); const prev = await rs(`items/${id}`);
    if (!prev) return json({ ok: false, error: '없는 상품이에요' }, 404);
    await fetch(`${S}/items/${id}.json${authQ}`, { method: 'DELETE' });
    await record({ k: 'shopitem', a: 0, by, m: '상품 삭제 · ' + prev.name }, {});
    await bust();
    return json({ ok: true });
  }
  // 🏷️ 룽잉 오리지널 상품을 이 커뮤니티 상점에 추가 (처음엔 판매 중지 · 가격은 관리자가)
  if (op === 'orig-add') {
    const key = String(body.key || ''), og = _SHOP_ORIG[key]; if (!og) return json({ ok: false, error: '없는 공용 상품이에요' }, 400);
    const items = await rs('items') || {};
    const had = Object.entries(items).find(([, v]) => v && v.orig === key); if (had) return json({ ok: true, id: had[0], existed: true });
    const [cats, tags] = await Promise.all([rs('cats'), rs('tags')]);
    const upd = {};
    if (!(cats || {})[_SHOP_ORIG_CAT]) upd[`cats/${_SHOP_ORIG_CAT}`] = { name: '룽잉 오리지널', order: -100 };
    Object.entries(_SHOP_ORIG_TAGS).forEach(([k, v]) => { if (!(tags || {})[k]) upd[`tags/${k}`] = v; });
    const id = _shopId(), price = Math.max(0, Math.min(1e9, Math.round(Number(body.price) || 0)));
    upd[`items/${id}`] = { name: og.name, desc: og.desc, img: og.img, cat: _SHOP_ORIG_CAT, tags: Object.keys(_SHOP_ORIG_TAGS), on: false, use: false, orig: key, price: { t: 'fixed', p: price }, conds: [], stock: null, limit: { n: 0, per: 'all' }, order: -100, at: now, up: now };
    await fetch(`${S}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(upd) });
    await record({ k: 'shopitem', a: 0, by, m: '룽잉 오리지널 추가 · ' + og.name + ' (판매 중지 상태)' }, {});
    await bust();
    return json({ ok: true, id });
  }
  if (op === 'order-done' || op === 'order-refund') {
    const oid = String(body.oid || ''); if (!/^[a-z0-9]{6,20}$/.test(oid)) return json({ ok: false, error: 'bad id' }, 400);
    const note = String(body.note || '').trim().slice(0, 200);
    const refund = op === 'order-refund';
    if (refund) {   // 🔒 거래 정지된 지갑에는 환불(돌려주기)도 막혀요 · 주문 상태를 바꾸기 전에 확인
      const o0 = await rs(`orders/${oid}`);
      const w0 = o0 && o0.did ? await rd(`wallets/${o0.did}`) : null;
      if (w0 && w0.frz) return json({ ok: false, error: '구매한 사람 지갑이 거래 정지 상태라 환불할 수 없어요 · 정지를 먼저 풀어 주세요' }, 400);
    }
    const tx = await _fbTx(`${S}/orders/${oid}.json${authQ}`, cur => {
      if (!cur) return { abort: 'none' };
      if (cur.st === 'refund') return { abort: 'refunded' };
      if (!refund && cur.st === 'done') return { abort: 'done' };
      return { value: Object.assign({}, cur, refund ? { st: 'refund', refAt: Date.now(), refBy: by, refNote: note } : { st: 'done', doneAt: Date.now(), doneBy: by, doneNote: note }), result: cur };
    });
    if (tx.aborted) return json({ ok: false, error: { none: '없는 구매예요', refunded: '이미 환불된 구매예요', done: '이미 처리했어요' }[tx.result] || '처리하지 못했어요' }, 400);
    const o = tx.result;
    await fetch(`${S}/uorders/${o.did}/${oid}.json${authQ}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ st: refund ? 'refund' : 'done' }) });
    if (refund) {
      // 쓴 포인트 돌려주기 (지갑이 없어졌으면 기록만) · 팔린 수도 하나 빼요
      const back = await _fbTx(`${P}/wallets/${o.did}.json${authQ}`, cur => cur && cur.frz ? { abort: 'frozen' } : cur ? { value: Object.assign({}, cur, { bal: _ptInt(cur.bal) + o.price, inS: _ptInt(cur.inS) + o.price, n: _ptInt(cur.n) + 1, lastTx: Date.now() }), result: _ptInt(cur.bal) + o.price } : { abort: 'nowallet' }).catch(() => ({ aborted: true }));
      await fetch(`${S}/sold/${o.item}.json${authQ}`, { method: 'PUT', body: JSON.stringify({ '.sv': { increment: -1 } }) });
      if (o.orig && _SHOP_ORIG[o.orig]) {   // 🏷️ 이용권 환불: 이용 기간도 그만큼 줄여요
        await _fbTx(`${P}/subs/${o.did}/${o.orig}.json${authQ}`, cur => cur ? { value: Object.assign({}, cur, { until: (Number(cur.until) || 0) - _SHOP_ORIG[o.orig].days * 864e5 }), result: 1 } : { abort: 'none' }).catch(() => {});
      }
      await record({ k: 'refund', a: back.aborted ? 0 : o.price, to: o.did, tn: o.ln, by, m: o.name + ' 환불' + (note ? ' · ' + note : ''), b2: back.aborted ? undefined : back.result, oid }, back.aborted ? {} : { mint: o.price, tx: 1 });
      await bust();
      _shopNotify(env, await scfg(), `↩️ **환불** · ${o.ln} · ${o.name} (${o.price.toLocaleString('ko-KR')}) · 처리 ${by}${note ? '\n> ' + note : ''}`);
    } else {
      _shopNotify(env, await scfg(), `✅ **처리 완료** · ${o.ln} · ${o.name} · 처리 ${by}${note ? '\n> ' + note : ''}`);
    }
    return json({ ok: true });
  }
  return json({ ok: false, error: 'bad op' }, 400);
}

// ══ 부캐 · 티어 검증 화면 코드 (smurf-code 로 내려가요 · 분석 · 저장은 마스터만) ══
const SMURF_JS = "var $ = H.$, CID = H.CID, DEMO = H.DEMO, LANES = H.LANES, KO = H.KO, S = H.S, api = H.api, esc = H.esc, toast = H.toast, luTeams = H.luTeams, luLogo = H.luLogo, luTier = H.luTier, stOf = H.stOf, renderPanel = H.renderPanel;\n  // ══ 🕵️ 부캐 · 티어 검증 (마스터 관리자 전용) ══\n  //   최종 라인업 출전 인원마다 딥롤(계정 레벨 · 시즌 기록 · 이번 시즌 솔랭 · AI 점수)과\n  //   커뮤니티 내전 학습 데이터(내전 레이팅)를 모아서 근거별 점수를 더해 의심 확률을 추정해요\n  var SM = { doom: null, loaded: false, loading: false, rows: null, at: 0, busy: false, done: 0, total: 0, lab: undefined, dd: null, filter: 'all', open: {}, scope: 'lineup' };\n  var DL = 'https://b2c-api-cdn.deeplol.gg';\n  var LAB = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/model/';\n  var DLPOS = { top: 'Top', jg: 'Jungle', mid: 'Middle', bot: 'Bot', sup: 'Supporter' };\n  var TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'];\n  var TKO = { IRON: '아이언', BRONZE: '브론즈', SILVER: '실버', GOLD: '골드', PLATINUM: '플래티넘', EMERALD: '에메랄드', DIAMOND: '다이아', MASTER: '마스터', GRANDMASTER: '그마', CHALLENGER: '챌린저' };\n  var CAT = { smurf: '부캐 의심', tier: '티어 숨김 의심', disguise: '위장 출전 의심' };\n  // 내전 학습 데이터에서 구한 \"티어 → 내전 레이팅\" 관계 (레이팅 ≈ 390 + 55.8 × 티어 점수, 오차 표준편차 ≈ 141)\n  var ELO_A = 390.45, ELO_B = 55.83, ELO_SD = 141;\n\n  // ── 티어 점수: 아이언4 = 0 … 다이아1 = 27 · 마스터 28 · 그마 29 · 챌린저 30 (내전 학습 데이터와 같은 기준) ──\n  function tierScale(txt, div) {\n    var s = String(txt || '').toUpperCase().replace(/GRAND\\s+MASTER/, 'GRANDMASTER').trim(); if (!s || s === 'UNRANKED' || s === 'NONE') return null;\n    var p = s.split(/\\s+/), t = p[0];\n    if (t === 'MASTER') return 28; if (t === 'GRANDMASTER') return 29; if (t === 'CHALLENGER') return 30;\n    var i = TIERS.indexOf(t); if (i < 0) return null;\n    var d = div != null && +div > 0 ? +div : ({ I: 1, II: 2, III: 3, IV: 4 }[p[1]] || +p[1] || 4);\n    return i * 4 + (4 - Math.min(4, Math.max(1, d)));\n  }\n  function scaleKo(v) {\n    if (v == null) return '언랭';\n    v = Math.round(v); if (v >= 30) return '챌린저'; if (v >= 29) return '그마'; if (v >= 28) return '마스터'; if (v < 0) v = 0;\n    return TKO[TIERS[Math.floor(v / 4)]] + (4 - v % 4);\n  }\n  function tierKo(txt) { return scaleKo(tierScale(txt)); }\n  function seasonYear(n) { n = +n; return n ? (2026 - (27 - n) / 2) : null; }\n  function key(n, t) { return (String(n || '') + '#' + String(t || '')).toLowerCase().replace(/\\s+/g, ''); }\n  function pct(x) { return Math.round(x * 100); }\n  function n1(x) { return Math.round(x * 10) / 10; }\n  function _ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem('doom_sm_' + k) || 'null'); localStorage.setItem('doom_sm_' + k, JSON.stringify(v)); } catch (e) { return null; } }\n\n  // ── 링크: FOW · DEEPLOL · OP.GG · YOUR.GG 전적 검색 ──\n  function links(m) {\n    var nm = String(m.name || ''), tg = String(m.tag || 'KR1'), e = encodeURIComponent;\n    return [\n      ['FOW', 'fow', 'https://www.fow.lol/find/kr/' + e(nm) + '-' + e(tg)],\n      ['DEEPLOL', 'dl', 'https://www.deeplol.gg/summoner/kr/' + e(nm) + '-' + e(tg)],\n      ['OP.GG', 'op', 'https://op.gg/ko/lol/summoners/kr/' + e(nm) + '-' + e(tg)],\n      ['YOUR.GG', 'yg', 'https://your.gg/ko/kr/profile/' + e(nm + '#' + tg)]\n    ].map(function (x) { return '<a class=\"sm-lk ' + x[1] + '\" href=\"' + esc(x[2]) + '\" target=\"_blank\" rel=\"noopener\">' + x[0] + '</a>'; }).join('');\n  }\n\n  // ── 대상: 최종 라인업(최종 확정 팀) 5명씩 · 확정 팀이 없으면 승인된 팀으로 볼 수 있어요 ──\n  function targets() {\n    var teams = SM.scope === 'approved' ? (S.teams || []).filter(function (t) { return stOf(t) === 'approved'; }) : luTeams();\n    var out = [];\n    teams.forEach(function (t) { LANES.forEach(function (l) { var m = (t.members || {})[l]; if (m && m.name) out.push({ k: t.id + '_' + l, t: t, l: l, m: m }); }); });\n    return out;\n  }\n\n  // ── 데이터 불러오기 ──\n  async function getJ(u) { var r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); }\n  async function loadLab() {\n    if (SM.lab !== undefined) return SM.lab;\n    try {\n      var bust = Math.floor(Date.now() / 3600000), model = await getJ(LAB + 'latest.json?t=' + bust);\n      var com = (model.communities || []).find(function (c) { return c.cid === CID; }) || (DEMO ? (model.communities || [])[0] : null);\n      var pj = await getJ(LAB + (com ? com.file : (model.players_file || 'players.json')) + '?v=' + encodeURIComponent(model.version || bust));\n      var P = pj.players || pj, byKey = {}, byPuu = {};\n      Object.keys(P).forEach(function (k) { var p = P[k]; if (!p) return; byKey[key.apply(null, String(p.name || k).split('#'))] = p; if (p.puuid) byPuu[p.puuid] = p; });\n      SM.lab = { byKey: byKey, byPuu: byPuu, com: com ? com.name : '' };\n    } catch (e) { SM.lab = null; }\n    return SM.lab;\n  }\n  async function loadDD() {\n    if (SM.dd) return SM.dd;\n    var ver = '15.1.1', byKey = {};\n    try { var vs = await getJ('https://ddragon.leagueoflegends.com/api/versions.json'); if (vs && vs[0]) ver = vs[0]; } catch (e) {}\n    try { var cj = await getJ('https://ddragon.leagueoflegends.com/cdn/' + ver + '/data/ko_KR/champion.json'); Object.keys(cj.data || {}).forEach(function (id) { byKey[String(cj.data[id].key)] = cj.data[id].name; }); } catch (e) {}\n    SM.dd = { byKey: byKey }; return SM.dd;\n  }\n  async function fetchOne(m) {\n    var o = { sb: null, solo: null, champ: null, errs: [] };\n    var puu = m.dlPuuid || null;\n    try {\n      var j = await getJ(DL + '/summoner/summoner?riot_id_name=' + encodeURIComponent(m.name || '') + '&riot_id_tag_line=' + encodeURIComponent(m.tag || 'KR1') + '&platform_id=KR');\n      o.sb = j && j.summoner_basic_info_dict || null;\n      if (o.sb && o.sb.puu_id) { o.puuNow = o.sb.puu_id; puu = puu || o.sb.puu_id; }\n    } catch (e) { o.errs.push('계정'); }\n    if (!puu) { o.errs.push('딥롤 계정 없음'); return o; }\n    o.puu = puu;\n    var rs = await Promise.all([\n      getJ(DL + '/summoner/summoner-realtime?platform_id=KR&summoner_id=&puu_id=' + encodeURIComponent(puu)).catch(function () { o.errs.push('솔랭'); return null; }),\n      getJ(DL + '/summoner/champion-stat?puu_id=' + encodeURIComponent(puu) + '&season=27&platform_id=KR').catch(function () { o.errs.push('챔피언 통계'); return null; })\n    ]);\n    o.solo = rs[0] && rs[0].season_tier_info_dict && rs[0].season_tier_info_dict.ranked_solo_5x5 || null;\n    var cs = rs[1] && rs[1].counter_champion_stats && rs[1].counter_champion_stats.ranked_solo_5x5;\n    if (cs) {\n      var all = (cs.enemy_champion_stats && cs.enemy_champion_stats.All) || [];\n      o.champ = { tot: all.find(function (r) { return !r.champion_id; }) || null, list: all.filter(function (r) { return r.champion_id && r.games > 0; }).sort(function (a, b) { return b.games - a.games; }), pos: cs.position_rate || {} };\n    }\n    return o;\n  }\n\n  // ── 판정: 근거마다 점수(로그 오즈)를 더해 확률로 바꿔요 · 0점이면 약 7% ──\n  var BASE = -2.6;\n  function judge(x, lab) {\n    var m = x.m, d = x.d || {}, ev = [], st = {};\n    function add(cat, w, text) { ev.push({ cat: cat, w: w, text: text }); }\n    var R = tierScale(m.tier); st.reg = R;\n    var sb = d.sb, solo = d.solo, ch = d.champ;\n    // ① 계정 레벨\n    if (sb && sb.level != null) {\n      var lv = +sb.level; st.level = lv;\n      if (lv <= 60) add('smurf', 1.6, '계정 레벨 ' + lv + ' · 막 만든 계정 수준이에요');\n      else if (lv <= 120) add('smurf', 1.0, '계정 레벨 ' + lv + ' · 랭크를 시작한 지 얼마 안 된 계정이에요');\n      else if (lv <= 200) add('smurf', 0.4, '계정 레벨 ' + lv + ' · 비교적 새 계정이에요');\n      else if (lv >= 500) add('smurf', -0.5, '계정 레벨 ' + lv + ' · 오래 쓴 계정이에요');\n    }\n    // ② 이전 시즌 기록\n    var prev = (sb && sb.previous_season_tier_list) || [], pmax = null, pbest = null;\n    prev.forEach(function (p) { var v = tierScale(p.tier, p.division); if (v != null && (pmax == null || v > pmax)) { pmax = v; pbest = p; } });\n    st.prevN = prev.length; st.prevMax = pmax; st.prevBest = pbest;\n    if (sb) {\n      if (!prev.length && (st.level == null || st.level < 300)) add('smurf', 1.0, '이전 시즌 랭크 기록이 하나도 없어요 · 이번 시즌이 첫 랭크예요');\n      else if (prev.length === 1 && (st.level == null || st.level < 300)) add('smurf', 0.4, '이전 시즌 랭크 기록이 1시즌뿐이에요');\n      else if (prev.length >= 4) add('smurf', -0.3, '랭크 기록이 ' + prev.length + '시즌 이어져 있어요');\n    }\n    // ③ 이전 시즌 최고 티어 vs 등록 티어\n    if (pmax != null && R != null) {\n      var dp = pmax - R, lab1 = (seasonYear(pbest.season) || '이전') + ' 시즌 ' + scaleKo(pmax);\n      if (dp >= 8) add('tier', 2.2, lab1 + ' · 등록 티어(' + scaleKo(R) + ')보다 2티어 넘게 높아요');\n      else if (dp >= 4) add('tier', 1.3, lab1 + ' · 등록 티어(' + scaleKo(R) + ')보다 1티어 넘게 높아요');\n      else if (dp >= 2) add('tier', 0.5, lab1 + ' · 등록 티어(' + scaleKo(R) + ')보다 조금 높아요');\n    }\n    // ④ 이번 시즌 솔랭\n    var g = 0, wr = null;\n    if (solo) {\n      g = (+solo.wins || 0) + (+solo.losses || 0); wr = g ? (+solo.wins || 0) / g : null;\n      st.games = g; st.wr = wr; st.cur = solo.tier ? tierScale(solo.tier, solo.division) : null; st.high = solo.high_tier ? tierScale(solo.high_tier) : null;\n      if (st.high != null && R != null && st.high - R >= 2) add('tier', st.high - R >= 4 ? 1.2 : 0.5, '이번 시즌 최고 ' + scaleKo(st.high) + ' · 등록 티어(' + scaleKo(R) + ')보다 높아요');\n      if (g >= 20 && wr != null) {\n        if (wr >= 0.68) add('smurf', 1.4, '이번 시즌 솔랭 ' + g + '판 승률 ' + pct(wr) + '% · 같은 티어에서 압도하고 있어요');\n        else if (wr >= 0.62) add('smurf', 0.9, '이번 시즌 솔랭 ' + g + '판 승률 ' + pct(wr) + '% · 티어 대비 승률이 높아요');\n        else if (wr >= 0.57 && g >= 40) add('smurf', 0.4, '이번 시즌 솔랭 ' + g + '판 승률 ' + pct(wr) + '%');\n        else if (wr <= 0.5 && g >= 60) add('smurf', -0.4, '이번 시즌 솔랭 ' + g + '판 승률 ' + pct(wr) + '% · 티어에 맞는 성적이에요');\n      }\n      if (g < 20 && pmax != null && R != null && pmax - R >= 2) add('tier', 0.6, '이번 시즌 솔랭이 ' + g + '판뿐이에요 · 티어를 낮게 둔 채 쉬고 있을 수 있어요');\n      if (!g && !solo.tier && !solo.high_tier) add('tier', 0.6, '이번 시즌 솔로랭크 기록이 없어요');\n    }\n    // ⑤ 이번 시즌 경기 내용 (딥롤 AI 점수 · 15분 골드 차 · KDA · 주력 챔피언)\n    var tot = ch && ch.tot;\n    if (tot && (tot.games || 0) >= 20) {\n      st.ai = tot.ai_score; st.gd15 = tot.gold_diff_15; st.kda = tot.kda; st.cspm = tot.cs_per_min;\n      if (tot.ai_score >= 62) add('smurf', 1.3, '딥롤 AI 점수 평균 ' + n1(tot.ai_score) + ' · 매 판 게임을 지배하는 수준이에요 (보통 50 안팎)');\n      else if (tot.ai_score >= 58) add('smurf', 0.8, '딥롤 AI 점수 평균 ' + n1(tot.ai_score) + ' · 같은 티어 평균(50)보다 확실히 높아요');\n      else if (tot.ai_score >= 55) add('smurf', 0.3, '딥롤 AI 점수 평균 ' + n1(tot.ai_score) + ' · 평균보다 조금 높아요');\n      else if (tot.ai_score <= 47) add('smurf', -0.3, '딥롤 AI 점수 평균 ' + n1(tot.ai_score) + ' · 티어에 맞는 경기력이에요');\n      if (tot.gold_diff_15 >= 700) add('smurf', 0.6, '15분 골드 차 평균 +' + Math.round(tot.gold_diff_15) + ' · 라인전을 크게 이겨요');\n      else if (tot.gold_diff_15 >= 400) add('smurf', 0.3, '15분 골드 차 평균 +' + Math.round(tot.gold_diff_15));\n      if (tot.kda >= 4.5) add('smurf', 0.4, 'KDA ' + n1(tot.kda) + ' · 죽지 않고 이기는 판이 많아요');\n    }\n    if (ch && ch.list.length) {\n      var top = ch.list[0]; st.topChamp = top;\n      if (top.games >= 15 && top.win_rate >= 70) add('smurf', 0.4, '주력 ' + champName(top.champion_id) + ' ' + top.games + '판 승률 ' + Math.round(top.win_rate) + '% · 한 챔피언으로 빠르게 올리는 패턴이에요');\n      // ⑥ 등록 라인을 솔랭에서 거의 안 해요\n      var pr = ch.pos && ch.pos[DLPOS[x.l]], ptot = 0; Object.keys(ch.pos || {}).forEach(function (k) { ptot += (ch.pos[k] && ch.pos[k].games) || 0; });\n      if (pr && ptot >= 30) { st.laneShare = (pr.games || 0) / ptot; if (st.laneShare < 0.1) add('disguise', 0.5, '솔랭에서 ' + KO[x.l] + ' 비중 ' + pct(st.laneShare) + '% · 등록한 라인을 거의 안 하는 계정이에요'); }\n    }\n    // ⑦ 내전 레이팅 vs 등록 티어 (커뮤니티 내전 학습 데이터)\n    var lp = lab ? (lab.byKey[key(m.name, m.tag)] || (d.puu && lab.byPuu[d.puu]) || (m.dlPuuid && lab.byPuu[m.dlPuuid])) : null;\n    if (lab) {\n      if (!lp || !(lp.custom_games > 0)) add('disguise', 0.3, '이 커뮤니티 내전 기록이 없어요 · 처음 보는 계정이에요');\n      else {\n        st.cg = lp.custom_games; st.cw = lp.custom_wins; st.elo = lp.custom_elo;\n        if (lp.custom_games >= 8 && lp.custom_elo && R != null) {\n          var z = (lp.custom_elo - (ELO_A + ELO_B * R)) / ELO_SD, imp = (lp.custom_elo - ELO_A) / ELO_B; st.eloZ = z; st.eloTier = imp;\n          var t2 = '내전 레이팅 ' + Math.round(lp.custom_elo) + ' (' + lp.custom_games + '판) · ' + scaleKo(imp) + ' 수준 실력이에요 (등록 ' + scaleKo(R) + ')';\n          if (z >= 2) add('tier', 1.8, t2); else if (z >= 1.3) add('tier', 1.0, t2); else if (z >= 0.8) add('tier', 0.4, t2);\n          else if (z <= -1) add('tier', -0.3, '내전 레이팅 ' + Math.round(lp.custom_elo) + ' · 등록 티어보다 낮거나 비슷해요');\n        } else if (lp.custom_games < 5) add('disguise', 0.15, '이 커뮤니티 내전이 ' + lp.custom_games + '판뿐이에요');\n      }\n    }\n    // ⑧ 등록할 때 계정과 지금 이름의 계정이 달라요\n    if (m.dlPuuid && d.puuNow && d.puuNow !== m.dlPuuid) add('disguise', 0.9, '지금 \"' + m.name + '#' + (m.tag || '') + '\" 이름의 계정이 등록할 때 계정과 달라요 · 이름을 바꿨거나 다른 계정일 수 있어요');\n    // ⑨ 관리자가 티어를 보정했어요\n    if (m.adj && m.origTier && tierScale(m.origTier) != null && R != null && tierScale(m.origTier) > R) add('tier', 0.4, '관리자 보정으로 등록 티어가 ' + tierKo(m.origTier) + ' → ' + scaleKo(R) + '로 낮아졌어요');\n\n    var sum = ev.reduce(function (a, e) { return a + e.w; }, 0), p = 1 / (1 + Math.exp(-(BASE + sum)));\n    var cs = { smurf: 0, tier: 0, disguise: 0 }; ev.forEach(function (e) { if (e.w > 0) cs[e.cat] += e.w; });\n    var cat = Object.keys(cs).sort(function (a, b) { return cs[b] - cs[a]; })[0];\n    // 이 사람의 실력 추정 티어: 근거 중 가장 높은 값 (이전 시즌 최고 · 이번 시즌 최고 · 내전 레이팅)\n    var est = [st.prevMax, st.high, st.eloTier].filter(function (v) { return v != null; });\n    st.est = est.length ? Math.max.apply(null, est) : null;\n    ev.sort(function (a, b) { return b.w - a.w; });\n    st.topName = st.topChamp ? champName(st.topChamp.champion_id) : ''; if (st.topChamp) st.topChamp = { games: st.topChamp.games };\n    return { p: p, ev: ev, cat: cs[cat] > 0 ? cat : null, st: st, src: { sb: !!sb, solo: !!solo, ch: !!ch, lab: !!lp }, srcN: (sb ? 1 : 0) + (solo ? 1 : 0) + (ch ? 1 : 0) + (lp ? 1 : 0) };\n  }\n  function champName(id) { return (SM.dd && SM.dd.byKey[String(id)]) || ('#' + id); }\n  function lvOf(p) { return p >= 0.7 ? 'hi' : p >= 0.4 ? 'md' : p >= 0.2 ? 'lo' : 'ok'; }\n  var LVK = { hi: '높음', md: '주의', lo: '낮음', ok: '정상' };\n\n  // ── 분석 실행 ──\n  async function run() {\n    if (SM.busy) return;\n    var list = targets(); if (!list.length) { toast('분석할 출전 인원이 없어요', true); return; }\n    SM.busy = true; SM.done = 0; SM.total = list.length; SM.rows = list.map(function (x) { return { k: x.k, t: x.t, l: x.l, m: x.m, st: 'wait' }; }); SM.at = 0;\n    draw();\n    var lab = await loadLab(); await loadDD();\n    var q = SM.rows.slice(), N = 4;\n    async function worker() {\n      while (q.length) {\n        var r = q.shift(); r.st = 'load'; drawRow(r);\n        try { r.d = await fetchOne(r.m); r.res = judge(r, lab); r.errs = r.d.errs; r.st = r.res.srcN ? 'ok' : 'err'; delete r.d; }\n        catch (e) { r.st = 'err'; r.res = null; }\n        SM.done++; drawProg();\n      }\n    }\n    await Promise.all(Array.apply(null, Array(N)).map(worker));\n    SM.busy = false; SM.at = Date.now();\n    draw();\n    // 서버에 저장해서 모든 사람이 볼 수 있게 (팀 · 소환사 이름 · 티어 · 판정 결과만)\n    try {\n      await api('smurf-save', { doomId: S.doom.id, report: { at: SM.at, scope: SM.scope, rows: SM.rows.map(function (r) { var t = r.t || {}, m = r.m || {}; return { k: r.k, tid: t.id, tn: t.name || '', tl: t.logo || '', l: r.l, m: { name: m.name || '', tag: m.tag || '', tier: m.tier || '' }, st: r.st, errs: r.errs || [], res: r.res || null }; }) } });\n    } catch (e) { toast('보고서를 저장하지 못했어요: ' + e.message, true); }\n    toast('분석을 마쳤어요 · ' + SM.rows.filter(function (r) { return r.res && r.res.p >= 0.4; }).length + '명이 주의 이상이에요');\n  }\n  // 저장된 보고서 불러오기 (모든 사람)\n  async function load() {\n    if (SM.loading) return; SM.loading = true; var did = S.doom.id;\n    try {\n      var j = await api('smurf-get', { doomId: did }), c = j.report;\n      if (SM.doom === did && c && c.rows && !SM.busy) {\n        SM.at = c.at; SM.scope = c.scope || 'lineup';\n        SM.rows = (Array.isArray(c.rows) ? c.rows : Object.values(c.rows)).filter(Boolean).map(function (r) { var t = (S.teams || []).find(function (x) { return x.id === r.tid; }) || { id: r.tid, name: r.tn || '-', logo: r.tl || '' }; return { k: r.k, t: t, l: r.l, m: r.m || {}, st: r.st, errs: r.errs || [], res: r.res }; });\n      }\n    } catch (e) {}\n    SM.loading = false; if (SM.doom === did) { SM.loaded = true; draw(); }\n  }\n  // ── 화면 ──\n  function sorted() {\n    return (SM.rows || []).slice().sort(function (a, b) { return ((b.res && b.res.p) || -1) - ((a.res && a.res.p) || -1); });\n  }\n  function ring(p) {\n    var lv = lvOf(p), C = 2 * Math.PI * 25;\n    return '<div class=\"sm-ring ' + lv + '\"><svg viewBox=\"0 0 60 60\"><circle cx=\"30\" cy=\"30\" r=\"25\" class=\"bg\"/><circle cx=\"30\" cy=\"30\" r=\"25\" class=\"fg\" stroke-dasharray=\"' + (C * p).toFixed(1) + ' ' + C.toFixed(1) + '\"/></svg><b>' + pct(p) + '<small>%</small></b></div>';\n  }\n  function badge(lab, v, cls) { return '<span class=\"sm-tb ' + (cls || '') + '\"><small>' + lab + '</small>' + esc(scaleKo(v)) + '</span>'; }\n  function rowHtml(r, i) {\n    var m = r.m, t = r.t, head = '<div class=\"sm-who\"><span class=\"sm-tm\">' + luLogo(t, 'sm') + '<span>' + esc(t.name || '') + '<i>' + KO[r.l] + '</i></span></span><b class=\"sm-nm\">' + esc(m.name) + '<i>#' + esc(m.tag || '') + '</i></b></div>';\n    var lk = '<div class=\"sm-lks\">' + links(m) + '</div>';\n    if (r.st === 'wait' || r.st === 'load') return '<div class=\"sm-card wait\" id=\"smr-' + r.k + '\"><div class=\"sm-ring ld\"><span></span></div>' + head + lk + '<div class=\"sm-st\">' + (r.st === 'load' ? '불러오는 중…' : '기다리는 중') + '</div></div>';\n    if (!r.res || !r.res.srcN) return '<div class=\"sm-card err\" id=\"smr-' + r.k + '\"><div class=\"sm-ring na\"><b>?</b></div>' + head + lk + '<div class=\"sm-st\">데이터를 불러오지 못했어요' + (r.errs && r.errs.length ? ' (' + esc(r.errs.join(' · ')) + ')' : '') + ' · 링크로 직접 확인해 주세요</div></div>';\n    var s = r.res, st = s.st, lv = lvOf(s.p), op = SM.open[r.k] != null ? SM.open[r.k] : s.p >= 0.7;\n    var tiers = '<div class=\"sm-tiers\">' + badge('등록', st.reg, 'reg') +\n      (st.high != null ? badge('이번 시즌 최고', st.high, st.reg != null && st.high - st.reg >= 2 ? 'up' : '') : '') +\n      (st.prevMax != null ? badge((seasonYear(st.prevBest && st.prevBest.season) || '이전') + ' 시즌', st.prevMax, st.reg != null && st.prevMax - st.reg >= 2 ? 'up' : '') : '') +\n      (st.eloTier != null ? badge('내전 실력', st.eloTier, st.eloZ >= 0.8 ? 'up' : '') : '') + '</div>';\n    var kv = [];\n    if (st.level != null) kv.push(['레벨', st.level]);\n    if (st.games != null) kv.push(['이번 시즌', st.games + '판' + (st.wr != null ? ' · ' + pct(st.wr) + '%' : '')]);\n    if (st.ai != null) kv.push(['AI 점수', n1(st.ai)]);\n    if (st.gd15 != null) kv.push(['15분 골드 차', (st.gd15 >= 0 ? '+' : '') + Math.round(st.gd15)]);\n    if (st.kda != null) kv.push(['KDA', n1(st.kda)]);\n    if (st.topChamp) kv.push(['주력', (st.topName || '-') + ' ' + st.topChamp.games + '판']);\n    if (st.cg != null) kv.push(['내전', st.cg + '판' + (st.elo ? ' · ' + Math.round(st.elo) : '')]);\n    kv.push(['기록 시즌', (st.prevN || 0) + '시즌']);\n    var evs = s.ev.map(function (e) {\n      var w = Math.min(100, Math.abs(e.w) / 2.2 * 100);\n      return '<li class=\"' + (e.w > 0 ? 'pos' : 'neg') + '\"><span class=\"sm-ec\">' + (e.w > 0 ? CAT[e.cat].replace(' 의심', '') : '정상 근거') + '</span><span class=\"sm-et\">' + esc(e.text) + '</span><span class=\"sm-ew\"><i style=\"width:' + w.toFixed(0) + '%\"></i><b>' + (e.w > 0 ? '+' : '−') + Math.abs(e.w).toFixed(1) + '</b></span></li>';\n    }).join('');\n    return '<div class=\"sm-card ' + lv + (op ? ' open' : '') + '\" id=\"smr-' + r.k + '\" style=\"--d:' + Math.min(i, 12) * 40 + 'ms\">' +\n      '<div class=\"sm-top\" onclick=\"smToggle(\\'' + r.k + '\\')\">' + ring(s.p) + head +\n        '<div class=\"sm-mid\">' + (s.cat && s.p >= 0.2 ? '<span class=\"sm-cat ' + s.cat + '\">' + CAT[s.cat] + '</span>' : '<span class=\"sm-cat ok\">특이점 적음</span>') + '<span class=\"sm-lv ' + lv + '\">' + LVK[lv] + '</span>' + tiers + '</div>' +\n        lk + '<span class=\"sm-chev\">▾</span></div>' +\n      '<div class=\"sm-body\"><div class=\"sm-kv\">' + kv.map(function (x) { return '<div><small>' + x[0] + '</small><b>' + esc(String(x[1])) + '</b></div>'; }).join('') + '</div>' +\n        (evs ? '<ul class=\"sm-ev\">' + evs + '</ul>' : '<div class=\"sm-none\">눈에 띄는 근거가 없어요</div>') +\n        '<div class=\"sm-src\">데이터 ' + s.srcN + '/4 · 딥롤 계정 ' + (s.src && s.src.sb ? '✓' : '✗') + ' · 솔랭 ' + (s.src && s.src.solo ? '✓' : '✗') + ' · 챔피언 통계 ' + (s.src && s.src.ch ? '✓' : '✗') + ' · 내전 기록 ' + (s.src && s.src.lab ? '✓' : '✗') + '</div></div></div>';\n  }\n  function progHtml() { return SM.busy ? '<div class=\"sm-prog\"><i style=\"width:' + (SM.total ? SM.done / SM.total * 100 : 0).toFixed(1) + '%\"></i><span>' + SM.done + ' / ' + SM.total + '명 분석 중</span></div>' : ''; }\n  function html() {\n    var MA = !!S.isMaster;\n    if (SM.doom !== S.doom.id) { SM.doom = S.doom.id; SM.rows = null; SM.open = {}; SM.scope = 'lineup'; SM.at = 0; SM.loaded = false; load(); }\n    if (!SM.loaded) return '<div class=\"sm\"><div class=\"sm-empty\"><b>보고서를 불러오는 중…</b></div></div>';\n    var nT = targets().length, rows = sorted(), ok = rows.filter(function (r) { return r.res && r.res.srcN; });\n    var cnt = { hi: 0, md: 0, lo: 0, ok: 0 }; ok.forEach(function (r) { cnt[lvOf(r.res.p)]++; });\n    var vis = rows.filter(function (r) { return SM.filter === 'all' || !r.res || (SM.filter === 'sus' ? r.res.p >= 0.4 : lvOf(r.res.p) === SM.filter); });\n    var noLineup = !luTeams().length;\n    var head = '<div class=\"sm-head\"><div><span class=\"sm-eb\">' + (MA ? 'MASTER · ' : 'REPORT · ') + esc(S.doom.name) + '</span><h2>🕵️ 부캐 · 티어 검증 보고서</h2>' +\n      '<p>' + (SM.scope === 'approved' ? '승인된 팀' : '최종 라인업') + ' 출전 인원 <b>' + (rows.length && !SM.busy ? rows.length : nT) + '명</b>의 계정 레벨 · 시즌 기록 · 이번 시즌 솔랭 · 딥롤 AI 점수 · 내전 레이팅을 모아 근거별로 점수를 매겨요.' +\n      (SM.at ? ' <span class=\"sm-at\">분석 ' + new Date(SM.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</span>' : '') + '</p></div>' +\n      (MA ? '<div class=\"sm-acts\">' + (noLineup ? '<div class=\"seg sm-scope\"><button type=\"button\" class=\"' + (SM.scope === 'lineup' ? 'on' : '') + '\" onclick=\"smScope(\\'lineup\\')\">최종 라인업</button><button type=\"button\" class=\"' + (SM.scope === 'approved' ? 'on' : '') + '\" onclick=\"smScope(\\'approved\\')\">승인된 팀</button></div>' : '') +\n      (rows.length && !SM.busy ? '<button type=\"button\" class=\"btn sm ghost\" onclick=\"smCopy()\">보고서 복사</button>' : '') +\n      '<button type=\"button\" class=\"btn gold\" onclick=\"smRun()\"' + (SM.busy || !nT ? ' disabled' : '') + '>' + (SM.busy ? '분석 중…' : rows.length ? '↻ 다시 분석' : '▶ 분석 시작') + '</button></div>' : '') + '</div>';\n    var prog = '<div id=\"sm-prog\">' + progHtml() + '</div>';\n    if (!rows.length && !MA) return '<div class=\"sm\">' + head + '<div class=\"sm-empty\"><b>아직 공개된 보고서가 없어요</b>마스터 관리자가 분석하면 여기에 나와요</div></div>';\n    if (!rows.length) return '<div class=\"sm\">' + head + prog + '<div class=\"sm-empty\">' + (nT ? '<b>' + nT + '명을 분석할 수 있어요</b>분석 시작을 누르면 한 명씩 딥롤 · 내전 기록을 불러와요 (1분 안팎)' : '<b>분석할 출전 인원이 없어요</b>' + (noLineup ? '최종 확정된 팀이 아직 없어요 · 위에서 \"승인된 팀\"으로 바꿔서 볼 수 있어요' : '')) + '</div></div>';\n    var sum = '<div class=\"sm-sum\">' + [['hi', '높음', '70% 이상'], ['md', '주의', '40~69%'], ['lo', '낮음', '20~39%'], ['ok', '정상', '20% 미만']].map(function (x) {\n      return '<button type=\"button\" class=\"sm-sc ' + x[0] + (SM.filter === x[0] ? ' on' : '') + '\" onclick=\"smFilter(\\'' + x[0] + '\\')\"><b>' + cnt[x[0]] + '</b><span>' + x[1] + '</span><small>' + x[2] + '</small></button>';\n    }).join('') + '</div>';\n    var tabs = '<div class=\"sm-fl\"><button type=\"button\" class=\"' + (SM.filter === 'all' ? 'on' : '') + '\" onclick=\"smFilter(\\'all\\')\">전체 ' + rows.length + '</button><button type=\"button\" class=\"' + (SM.filter === 'sus' ? 'on' : '') + '\" onclick=\"smFilter(\\'sus\\')\">주의 이상 ' + (cnt.hi + cnt.md) + '</button>' +\n      '<span class=\"sm-note\">높음은 근거가 펼쳐져 있어요 · 다른 카드는 누르면 펼쳐져요</span></div>';\n    return '<div class=\"sm\">' + head + prog + sum + tabs + '<div class=\"sm-list\" id=\"sm-list\">' + (vis.length ? vis.map(rowHtml).join('') : '<div class=\"sm-empty\">해당하는 인원이 없어요</div>') + '</div>' +\n      '<div class=\"sm-foot\">⚠️ 공개 전적으로 계산한 <b>추정치</b>예요. 확률이 높아도 확정 판정이 아니니, 옆의 FOW · DEEPLOL · OP.GG · YOUR.GG 링크로 전적을 직접 확인한 뒤 판단해 주세요. 분석과 보고서 복사는 마스터 관리자만 할 수 있어요.</div></div>';\n  }\n  function draw() { if (S.tab === 'smurf') renderPanel(); }\n  function drawRow(r) { var el = document.getElementById('smr-' + r.k); if (el) el.outerHTML = rowHtml(r, 0); }\n  function drawProg() {\n    var el = document.getElementById('sm-prog'); if (el) el.innerHTML = progHtml();\n    // 끝난 사람은 바로 카드에 결과를 그려요 (정렬은 다 끝난 뒤에)\n    (SM.rows || []).forEach(function (r) { if (r.st === 'ok' || r.st === 'err') { var el2 = document.getElementById('smr-' + r.k); if (el2 && el2.classList.contains('wait')) el2.outerHTML = rowHtml(r, 0); } });\n  }\n  window.smRun = function () { if (S.isMaster) run(); };\n  window.smFilter = function (f) { SM.filter = SM.filter === f && f !== 'all' ? 'all' : f; draw(); };\n  window.smScope = function (s) { if (SM.busy || !S.isMaster) return; SM.scope = s; SM.rows = null; SM.at = 0; draw(); };\n  window.smToggle = function (k) { var el = document.getElementById('smr-' + k); if (!el) return; var on = !el.classList.contains('open'); el.classList.toggle('open', on); SM.open[k] = on; };\n  window.smCopy = function () {\n    if (!S.isMaster) return;\n    var L = ['[' + S.doom.name + '] 부캐 · 티어 검증 보고서 (' + new Date(SM.at || Date.now()).toLocaleString('ko-KR') + ')', ''];\n    sorted().forEach(function (r, i) {\n      var m = r.m, s = r.res;\n      if (!s || !s.srcN) { L.push((i + 1) + '. ' + m.name + '#' + (m.tag || '') + ' (' + (r.t.name || '') + ' ' + KO[r.l] + ') · 데이터 없음'); return; }\n      L.push((i + 1) + '. ' + m.name + '#' + (m.tag || '') + ' (' + (r.t.name || '') + ' ' + KO[r.l] + ') · ' + pct(s.p) + '% ' + LVK[lvOf(s.p)] + (s.cat && s.p >= 0.2 ? ' · ' + CAT[s.cat] : '') + ' · 등록 ' + scaleKo(s.st.reg) + (s.st.est != null ? ' / 추정 ' + scaleKo(s.st.est) : ''));\n      s.ev.filter(function (e) { return e.w > 0; }).slice(0, 4).forEach(function (e) { L.push('   - ' + e.text); });\n    });\n    var txt = L.join('\\n');\n    try { navigator.clipboard.writeText(txt).then(function () { toast('보고서를 복사했어요'); }, function () { toast('복사하지 못했어요', true); }); } catch (e) { toast('복사하지 못했어요', true); }\n  };\n  return { html: html, _t: { tierScale: tierScale, scaleKo: scaleKo, judge: judge } };\n";
const SMURF_CSS = ".sm{display:flex;flex-direction:column;gap:14px}\n.sm-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;padding:22px 24px;border-radius:18px;background:radial-gradient(120% 140% at 0% 0%,rgba(255,92,92,.14),transparent 55%),linear-gradient(160deg,#141922,#0D1118);border:1px solid rgba(255,110,110,.22);position:relative;overflow:hidden}\n.sm-head::after{content:'';position:absolute;inset:auto -40px -60px auto;width:220px;height:220px;border-radius:50%;background:radial-gradient(circle,rgba(255,92,92,.18),transparent 70%);pointer-events:none}\n.sm-eb{font-size:11px;font-weight:800;letter-spacing:.14em;color:#FF8A80}\n.sm-head h2{margin:4px 0 6px;font-size:22px;letter-spacing:-.01em}\n.sm-head p{margin:0;max-width:640px;font-size:13px;line-height:1.65;color:var(--muted)}\n.sm-head p b{color:var(--text)}\n.sm-at{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:99px;background:rgba(255,255,255,.06);font-size:11.5px;color:var(--text)}\n.sm-acts{display:flex;gap:8px;align-items:center;flex-wrap:wrap;position:relative;z-index:1}\n.sm-scope button{font-size:12px}\n.sm-prog{position:relative;height:30px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);overflow:hidden}\n.sm-prog i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,rgba(255,92,92,.35),rgba(240,198,97,.35));transition:width .35s ease}\n.sm-prog span{position:relative;display:grid;place-items:center;height:100%;font-size:12px;font-weight:700}\n.sm-sum{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}\n.sm-sc{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:14px 16px;border-radius:14px;border:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.03);color:var(--text);cursor:pointer;text-align:left;transition:transform .15s,border-color .15s,background .15s}\n.sm-sc:hover{transform:translateY(-2px)}\n.sm-sc b{font-size:26px;line-height:1;font-variant-numeric:tabular-nums}\n.sm-sc span{font-size:13px;font-weight:800}\n.sm-sc small{font-size:11px;color:var(--dim)}\n.sm-sc.hi b,.sm-sc.hi span{color:#FF6B6B}.sm-sc.md b,.sm-sc.md span{color:#FFB547}.sm-sc.lo b,.sm-sc.lo span{color:#E8D36A}.sm-sc.ok b,.sm-sc.ok span{color:#5ED39A}\n.sm-sc.on.hi{border-color:rgba(255,107,107,.6);background:rgba(255,107,107,.08)}.sm-sc.on.md{border-color:rgba(255,181,71,.6);background:rgba(255,181,71,.08)}.sm-sc.on.lo{border-color:rgba(232,211,106,.6);background:rgba(232,211,106,.07)}.sm-sc.on.ok{border-color:rgba(94,211,154,.6);background:rgba(94,211,154,.07)}\n.sm-fl{display:flex;gap:6px;align-items:center;flex-wrap:wrap}\n.sm-fl button{padding:6px 12px;border-radius:99px;border:1px solid rgba(255,255,255,.1);background:transparent;color:var(--muted);font-size:12.5px;font-weight:700;cursor:pointer}\n.sm-fl button.on{background:var(--text);color:#0B0E14;border-color:var(--text)}\n.sm-note{margin-left:auto;font-size:11.5px;color:var(--dim)}\n.sm-list{display:flex;flex-direction:column;gap:8px}\n.sm-card{border-radius:14px;border:1px solid rgba(255,255,255,.07);background:linear-gradient(180deg,rgba(255,255,255,.035),rgba(255,255,255,.015));overflow:hidden;animation:smIn .45s cubic-bezier(.2,.8,.2,1) both;animation-delay:var(--d,0ms);border-left:3px solid transparent}\n.sm-card.hi{border-left-color:#FF6B6B;background:linear-gradient(90deg,rgba(255,107,107,.08),rgba(255,255,255,.015) 40%)}\n.sm-card.md{border-left-color:#FFB547;background:linear-gradient(90deg,rgba(255,181,71,.07),rgba(255,255,255,.015) 40%)}\n.sm-card.lo{border-left-color:#E8D36A}\n.sm-card.ok{border-left-color:rgba(94,211,154,.6)}\n.sm-card.wait,.sm-card.err{display:flex;align-items:center;gap:14px;padding:12px 16px;flex-wrap:wrap}\n.sm-card.wait .sm-st,.sm-card.err .sm-st{font-size:12px;color:var(--dim);flex-basis:100%;padding-left:62px;margin-top:-6px}\n@keyframes smIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}\n.sm-top{display:flex;align-items:center;gap:14px;padding:12px 16px;cursor:pointer;flex-wrap:wrap}\n.sm-ring{position:relative;width:52px;height:52px;flex-shrink:0;display:grid;place-items:center}\n.sm-ring svg{position:absolute;inset:0;transform:rotate(-90deg)}\n.sm-ring circle{fill:none;stroke-width:5}\n.sm-ring .bg{stroke:rgba(255,255,255,.08)}\n.sm-ring .fg{stroke-linecap:round;animation:smRing .9s cubic-bezier(.2,.8,.2,1) both}\n@keyframes smRing{from{stroke-dasharray:0 200}}\n.sm-ring b{position:relative;font-size:15px;font-weight:900;font-variant-numeric:tabular-nums}\n.sm-ring b small{font-size:9px;font-weight:700;opacity:.7}\n.sm-ring.hi .fg{stroke:#FF6B6B}.sm-ring.hi b{color:#FF8A80}\n.sm-ring.md .fg{stroke:#FFB547}.sm-ring.md b{color:#FFC977}\n.sm-ring.lo .fg{stroke:#E8D36A}\n.sm-ring.ok .fg{stroke:#5ED39A}\n.sm-ring.na{border-radius:50%;border:2px dashed rgba(255,255,255,.15)}.sm-ring.na b{color:var(--dim)}\n.sm-ring.ld span{width:40px;height:40px;border-radius:50%;border:3px solid rgba(255,255,255,.08);border-top-color:var(--gold);animation:smSpin .8s linear infinite}\n@keyframes smSpin{to{transform:rotate(360deg)}}\n.sm-who{display:flex;flex-direction:column;gap:3px;min-width:170px;flex:0 1 210px}\n.sm-tm{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--muted);font-weight:700}\n.sm-tm i{font-style:normal;margin-left:6px;padding:0 6px;border-radius:4px;background:rgba(255,255,255,.07);color:var(--text);font-size:10.5px}\n.sm-tm .lu-logo.sm{width:20px;height:20px;border-radius:6px;font-size:10px}\n.sm-nm{font-size:15.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.sm-nm i{font-style:normal;color:var(--dim);font-weight:600;font-size:12.5px;margin-left:2px}\n.sm-mid{display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex:1;min-width:220px}\n.sm-cat{padding:3px 9px;border-radius:99px;font-size:11.5px;font-weight:800}\n.sm-cat.smurf{background:rgba(255,107,107,.15);color:#FF8A80}\n.sm-cat.tier{background:rgba(199,125,255,.15);color:#D6A4FF}\n.sm-cat.disguise{background:rgba(90,176,255,.15);color:#8CC8FF}\n.sm-cat.ok{background:rgba(94,211,154,.12);color:#7EE0AE}\n.sm-lv{font-size:11px;font-weight:800;padding:3px 7px;border-radius:6px;background:rgba(255,255,255,.06)}\n.sm-lv.hi{color:#FF6B6B}.sm-lv.md{color:#FFB547}.sm-lv.lo{color:#E8D36A}.sm-lv.ok{color:#5ED39A}\n.sm-tiers{display:flex;gap:4px;flex-wrap:wrap}\n.sm-tb{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:7px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);font-size:11.5px;font-weight:800}\n.sm-tb small{font-size:10px;font-weight:700;color:var(--dim)}\n.sm-tb.reg{border-color:rgba(240,198,97,.35);background:rgba(240,198,97,.08);color:var(--gold)}\n.sm-tb.up{border-color:rgba(255,107,107,.45);background:rgba(255,107,107,.1);color:#FF9C94}\n.sm-lks{display:flex;gap:4px;flex-wrap:wrap}\n.sm-lk{display:inline-flex;align-items:center;height:28px;padding:0 10px;border-radius:8px;font-size:11px;font-weight:900;letter-spacing:.02em;text-decoration:none;border:1px solid rgba(255,255,255,.1);transition:transform .12s,filter .12s}\n.sm-lk:hover{transform:translateY(-1px);filter:brightness(1.2)}\n.sm-lk.fow{background:rgba(0,174,239,.12);color:#5CCBFF;border-color:rgba(0,174,239,.35)}\n.sm-lk.dl{background:rgba(93,99,255,.14);color:#9EA2FF;border-color:rgba(93,99,255,.4)}\n.sm-lk.op{background:rgba(83,131,232,.14);color:#8EB0FF;border-color:rgba(83,131,232,.4)}\n.sm-lk.yg{background:rgba(255,196,0,.1);color:#FFD34D;border-color:rgba(255,196,0,.35)}\n.sm-chev{color:var(--dim);font-size:13px;transition:transform .2s}\n.sm-card.open .sm-chev{transform:rotate(180deg)}\n.sm-body{display:none;padding:0 16px 16px 82px;flex-direction:column;gap:10px}\n.sm-card.open .sm-body{display:flex;animation:smIn .3s ease both}\n.sm-kv{display:flex;flex-wrap:wrap;gap:6px}\n.sm-kv div{display:flex;flex-direction:column;padding:6px 10px;border-radius:8px;background:rgba(255,255,255,.035);min-width:74px}\n.sm-kv small{font-size:10.5px;color:var(--dim);font-weight:700}\n.sm-kv b{font-size:13px;font-variant-numeric:tabular-nums}\n.sm-ev{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:5px}\n.sm-ev li{display:grid;grid-template-columns:78px 1fr 120px;align-items:center;gap:10px;padding:7px 10px;border-radius:8px;background:rgba(255,255,255,.025);font-size:12.5px;line-height:1.5}\n.sm-ec{font-size:10.5px;font-weight:800;padding:2px 6px;border-radius:5px;text-align:center;background:rgba(255,107,107,.12);color:#FF9C94}\n.sm-ev li.neg .sm-ec{background:rgba(94,211,154,.12);color:#7EE0AE}\n.sm-ev li.neg .sm-et{color:var(--muted)}\n.sm-ew{display:flex;align-items:center;gap:6px}\n.sm-ew i{display:block;height:6px;border-radius:3px;background:linear-gradient(90deg,#FF6B6B,#FFB547)}\n.sm-ev li.neg .sm-ew i{background:#5ED39A}\n.sm-ew b{font-size:11px;color:var(--dim);font-variant-numeric:tabular-nums;margin-left:auto}\n.sm-none,.sm-src{font-size:11.5px;color:var(--dim)}\n.sm-empty{padding:40px 20px;text-align:center;border-radius:14px;border:1px dashed rgba(255,255,255,.12);color:var(--muted);font-size:13px;line-height:1.7}\n.sm-empty b{display:block;color:var(--text);font-size:15px;margin-bottom:4px}\n.sm-foot{padding:12px 14px;border-radius:12px;background:rgba(255,181,71,.06);border:1px solid rgba(255,181,71,.2);font-size:12px;line-height:1.7;color:var(--muted)}\n.sm-foot b{color:#FFC977}\n@media (max-width:720px){\n  .sm-sum{grid-template-columns:repeat(2,1fr)}\n  .sm-head{padding:18px}\n  .sm-body{padding:0 12px 14px}\n  .sm-ev li{grid-template-columns:1fr;gap:4px}\n  .sm-ec{justify-self:start}\n  .sm-note{display:none}\n  .sm-card.wait .sm-st,.sm-card.err .sm-st{padding-left:0}\n}\n";
