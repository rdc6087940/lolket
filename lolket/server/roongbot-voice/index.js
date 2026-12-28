/* ══ 🎙️ 룽봇 음성 기록 (roongbot-voice) ══
 *  룽봇 토큰으로 디스코드 게이트웨이에 붙어서 "음성방에 있던 시간"만 세요.
 *  - 룽봇이 들어가 있는 모든 디스코드 서버를 한 번에 세요 (커뮤니티가 몇 개든 프로그램 하나)
 *  - 빼는 시간: 헤드셋 음소거(스피커 끔 · 서버에서 듣기 막힘) · 혼자 있는 시간(봇은 사람으로 안 쳐요)
 *  - 6시간 구간(한국 시간 0 · 6 · 12 · 18시)이 끝나면 서버마다 { 유저: 초 } 를 룽잉닷컴 서버로 보내요
 *  - 포인트 계산 · 지급은 룽잉닷컴 서버가 해요. 이 프로그램은 포인트를 건드리지 않아요
 *  - 보낸 기록이 실패하면 파일에 남겨 두고 다시 보내요 · 꺼졌다 켜져도 그 구간에서 센 시간은 이어서 세요
 *  - 같은 구간을 두 번 보내도(프로그램을 두 개 켜도) 서버가 한 번만 반영해요
 *  버튼 · 슬래시 명령은 지금처럼 워커가 받아요 (이 프로그램은 음성 상태만 들어요)
 *
 *  쓰는 법: 윈도우 앱(app/main.js)이 createRecorder 로 켜고 꺼요 · 서버에서는 `node index.js` (.env 사용)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TICK_MS = 30 * 1000;            // 30초마다 셈
const GAP_MS = TICK_MS * 3;           // 이보다 오래 멈췄으면(꺼짐 · 절전) 그 사이는 안 쳐줘요
const KEEP_MS = 14 * 864e5;           // 14일 넘게 못 보낸 기록은 버려요 (서버도 안 받아요)
const DEFAULT_API = 'https://api.roonging.com';

// ── 구간 키: 한국 시간 YYYYMMDDHH (HH = 00 · 06 · 12 · 18) ──
function winKey(ms) {
  const k = new Date(ms + 9 * 3600e3), p = n => String(n).padStart(2, '0');
  return '' + k.getUTCFullYear() + p(k.getUTCMonth() + 1) + p(k.getUTCDate()) + p(Math.floor(k.getUTCHours() / 6) * 6);
}
function winLabel(w) { const h = +w.slice(8, 10); return `${+w.slice(4, 6)}/${+w.slice(6, 8)} ${h}~${h + 6}시`; }

// ── 저장 상태 ──
//   acc: { 구간: { 서버: { 유저: 초 } } } — 세는 중
//   out: [{ gid, win, users, tries, next }] — 보낼 것
function emptyState() { return { v: 1, last: 0, acc: {}, out: [], sentAt: 0, sentInfo: '' }; }
function loadState(file) {
  try { const s = JSON.parse(fs.readFileSync(file, 'utf8')); if (s && s.v === 1) return Object.assign(emptyState(), s); } catch (e) {}
  return emptyState();
}
function saveState(file, st) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(st));
  fs.renameSync(tmp, file);
}

// 지금 시간이 올라가는 사람들 (혼자 · 헤드셋 음소거 · 봇 빼고)
function countLive(guilds) {
  const out = [];
  for (const g of guilds) {
    const byCh = new Map();
    for (const s of g.states) { if (!s.ch) continue; if (!byCh.has(s.ch)) byCh.set(s.ch, []); byCh.get(s.ch).push(s); }
    for (const list of byCh.values()) {
      const humans = list.filter(s => !s.bot);
      if (humans.length < 2) continue;                  // 혼자 있는 시간은 빼요
      for (const s of humans) if (!s.deaf) out.push({ gid: g.id, uid: s.uid });   // 헤드셋 음소거는 빼요
    }
  }
  return out;
}
// ── 한 번 세기: 지금 음성방 상태를 보고 지난번부터 흐른 시간을 더해요 ──
//   guilds: [{ id, states: [{ uid, ch, deaf, bot }] }] (디스코드 캐시에서 뽑은 것)
//   돌려주는 값: 지금 시간이 올라가는 사람 수
function countTick(st, guilds, now) {
  const dt = st.last ? now - st.last : 0;
  st.last = now;
  const live = countLive(guilds);
  if (!(dt > 0) || dt > GAP_MS) return live.length;
  const sec = dt / 1000, win = winKey(now);
  for (const x of live) {
    const A = st.acc[win] || (st.acc[win] = {}), G = A[x.gid] || (A[x.gid] = {});
    G[x.uid] = (G[x.uid] || 0) + sec;
  }
  return live.length;
}

// ── 끝난 구간을 보낼 목록으로 옮겨요 ──
function closeWindows(st, now) {
  const cur = winKey(now);
  for (const win of Object.keys(st.acc)) {
    if (win === cur) continue;
    for (const [gid, U] of Object.entries(st.acc[win] || {})) {
      const users = {};
      for (const [u, s] of Object.entries(U)) { const r = Math.round(s); if (r > 0) users[u] = Math.min(6 * 3600, r); }
      if (Object.keys(users).length && !st.out.some(o => o.gid === gid && o.win === win)) st.out.push({ gid, win, users, tries: 0, next: 0 });
    }
    delete st.acc[win];
  }
  const old = winKey(now - KEEP_MS);
  st.out = st.out.filter(o => o.win >= old);
  st.out.sort((a, b) => (a.win < b.win ? -1 : a.win > b.win ? 1 : 0));
}

function sign(secret, ts, body) { return crypto.createHmac('sha256', secret).update(ts + '.' + body).digest('hex'); }

// ── 보내기: 서버마다 오래된 구간부터 · 실패하면 조금씩 늦춰 다시 ──
async function flush(st, now, opt) {
  const { api, secret, fetchFn, log } = opt;
  if (!st.out.length) return;
  const blocked = new Set();   // 이 서버의 앞 구간이 아직 안 갔으면 뒤 구간도 기다려요 (순서 지키기)
  let sent = 0;
  for (const o of st.out.slice()) {
    if (blocked.has(o.gid)) continue;
    if (o.next > now) { blocked.add(o.gid); continue; }
    if (sent >= 20) break;
    const body = JSON.stringify({ v: 1, gid: o.gid, win: o.win, users: o.users });
    const ts = String(Date.now());
    let res = null, j = null;
    try {
      res = await fetchFn(api + '/voice-report', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-RB-Ts': ts, 'X-RB-Sig': sign(secret, ts, body) }, body });
      j = await res.json().catch(() => null);
    } catch (e) { res = null; }
    sent++;
    const nU = Object.keys(o.users).length;
    if (res && res.ok && j && j.ok) {
      st.out = st.out.filter(x => x !== o);
      const info = j.skip === 'no community' ? '룽잉닷컴에 연결 안 된 디스코드 서버라 건너뜀' : j.skip === 'off' ? '음성방 보상이 꺼져 있어서 지급 안 함' : j.skip ? j.skip : `${j.paid || 0}명 지급`;
      st.sentAt = Date.now(); st.sentInfo = `${winLabel(o.win)} · ${nU}명 · ${info}`;
      log('ok', `✅ 보냄 ${winLabel(o.win)} · 서버 ${o.gid} · ${nU}명 · ${info}`);
      continue;
    }
    const why = j && j.error ? j.error : res ? 'HTTP ' + res.status : '연결 실패';
    if (res && res.status === 400 && j && j.retry === false) {    // 고칠 수 없는 기록 → 버려요
      st.out = st.out.filter(x => x !== o); log('warn', `⚠️ 버림 ${winLabel(o.win)} · 서버 ${o.gid} · ${why}`); continue;
    }
    if (j && j.error === 'bad sig') log('err', '❌ 비밀키가 안 맞아요 · 설정의 비밀키가 워커의 VOICE_SECRET 과 같은지 확인해 주세요');
    else if (j && j.error === 'stale') log('err', '❌ 이 컴퓨터 시계가 틀려요 · 윈도우 설정 → 시간 → "지금 동기화"를 눌러 주세요');
    else if (j && /VOICE_SECRET/.test(j.error || '')) log('err', '❌ 워커에 VOICE_SECRET 이 아직 없어요 · Cloudflare 에서 넣고 worker.js 를 배포해 주세요');
    o.tries = (o.tries || 0) + 1;
    o.next = now + Math.min(3600e3, 30e3 * Math.pow(2, Math.min(o.tries, 7)));
    blocked.add(o.gid);
    log('warn', `⏳ 다시 보낼게요 ${winLabel(o.win)} · 서버 ${o.gid} · ${why} · ${Math.round((o.next - now) / 1000)}초 뒤`);
  }
}

// ── 디스코드 캐시 → countTick 입력 ──
function snapshot(client) {
  const out = [];
  for (const g of client.guilds.cache.values()) {
    const states = [];
    for (const vs of g.voiceStates.cache.values()) {
      if (!vs.channelId) continue;
      const u = (vs.member && vs.member.user) || client.users.cache.get(vs.id);
      states.push({ uid: vs.id, ch: vs.channelId, deaf: !!(vs.selfDeaf || vs.serverDeaf), bot: !!(u && u.bot) });
    }
    out.push({ id: g.id, name: g.name, states });
  }
  return out;
}

// ══ 기록기: 켜기 · 끄기 · 상태 (윈도우 앱과 서버 모드가 같이 써요) ══
//   opt: { token, secret, api, stateFile, log(level, msg), onStatus(status), fetchFn }
function createRecorder(opt) {
  const api = String(opt.api || DEFAULT_API).replace(/\/+$/, '');
  const log = (lv, m) => { try { (opt.log || ((l, x) => console.log(x)))(lv, m); } catch (e) {} };
  const fetchFn = opt.fetchFn || fetch;
  let client = null, timer = null, st = null, ready = false, phase = 'stopped', lastErr = '', live = 0, guilds = [], sending = false;
  const status = () => {
    const cur = st && st.acc[winKey(Date.now())];
    let people = 0; if (cur) for (const G of Object.values(cur)) people += Object.keys(G).length;
    return {
      phase, ready, error: lastErr, tag: client && client.user ? client.user.tag : '',
      guilds: guilds.length, guildNames: guilds.slice(0, 50).map(g => g.name || g.id),
      live, window: winLabel(winKey(Date.now())), people,
      pending: st ? st.out.length : 0, sentAt: st ? st.sentAt : 0, sentInfo: st ? st.sentInfo : ''
    };
  };
  const emit = () => { try { opt.onStatus && opt.onStatus(status()); } catch (e) {} };
  const save = () => { try { if (st) saveState(opt.stateFile, st); } catch (e) { log('err', '⚠️ 기록 파일 저장 실패 · ' + e.message); } };
  function tick() {
    const now = Date.now();
    try {
      if (ready && client) { const snap = snapshot(client); guilds = snap; live = countTick(st, snap, now); }
      else { st.last = 0; live = 0; }
      closeWindows(st, now);
      save();
      if (!sending && st.out.length) {
        sending = true;
        flush(st, now, { api, secret: opt.secret, fetchFn, log }).catch(e => log('err', '⚠️ ' + e.message)).finally(() => { sending = false; save(); emit(); });
      }
    } catch (e) { log('err', '⚠️ ' + e.message); }
    emit();
  }
  async function start() {
    if (phase === 'running' || phase === 'starting') return;
    if (!opt.token) { lastErr = '룽봇 토큰을 넣어 주세요'; log('err', '❌ ' + lastErr); emit(); return; }
    if (String(opt.secret || '').length < 16) { lastErr = '비밀키(VOICE_SECRET)를 16자 이상으로 넣어 주세요'; log('err', '❌ ' + lastErr); emit(); return; }
    lastErr = ''; phase = 'starting'; emit();
    st = loadState(opt.stateFile); st.last = 0;
    const { Client, GatewayIntentBits } = require('discord.js');
    client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
    client.once('ready', () => {
      ready = true; phase = 'running'; st.last = 0;   // 켜진 순간부터 세요 (꺼져 있던 동안은 안 쳐줘요)
      guilds = snapshot(client); live = countLive(guilds).length;
      log('ok', `🎙️ ${client.user.tag} 음성 기록 시작 · 디스코드 서버 ${client.guilds.cache.size}개`);
      emit();
    });
    client.on('shardDisconnect', () => { ready = false; log('warn', '🔌 디스코드 연결 끊김 · 다시 붙는 중'); emit(); });
    client.on('shardResume', () => { ready = true; st.last = 0; log('ok', '🔌 다시 연결됨'); emit(); });
    client.on('shardReady', () => { ready = true; emit(); });
    client.on('guildCreate', g => { log('info', `➕ 디스코드 서버 추가: ${g.name}`); });
    client.on('guildDelete', g => { log('info', `➖ 디스코드 서버에서 나감: ${g.name || g.id}`); });
    client.on('error', e => log('err', '⚠️ ' + (e && e.message)));
    timer = setInterval(tick, TICK_MS);
    try { await client.login(opt.token); }
    catch (e) {
      const raw = String(e && (e.code || e.message) || e);
      const m = /TOKEN_INVALID|invalid token|401/i.test(raw) ? '룽봇 토큰이 틀렸어요 · 디스코드 개발자 포털에서 다시 확인해 주세요'
        : /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ECONNRESET|EAI_AGAIN|network/i.test(raw + String(e && e.message)) ? '디스코드에 연결하지 못했어요 · 인터넷 연결을 확인해 주세요'
        : /disallowed intents/i.test(raw + String(e && e.message)) ? '디스코드가 권한(intent)을 막았어요 · 개발자 포털 설정을 확인해 주세요'
        : String(e && e.message || e);
      lastErr = m; log('err', '❌ 로그인 실패 · ' + m);
      await stop(true);
    }
  }
  async function stop(keepErr) {
    if (timer) { clearInterval(timer); timer = null; }
    if (st) { closeWindows(st, Date.now()); st.last = 0; save(); }
    ready = false; live = 0;
    if (client) { try { await client.destroy(); } catch (e) {} client = null; }
    if (phase === 'running') log('info', '⏹ 음성 기록을 멈췄어요 · 지금 구간에서 센 시간은 다음에 켜면 이어서 세요');
    phase = 'stopped'; if (keepErr !== true) lastErr = '';
    emit();
  }
  // 쌓여 있는 기록을 지금 바로 보내 보기 (기다리는 시간 무시)
  async function retryNow() {
    if (!st) st = loadState(opt.stateFile);
    closeWindows(st, Date.now());
    st.out.forEach(o => { o.next = 0; });
    if (sending) return; sending = true;
    try { await flush(st, Date.now(), { api, secret: opt.secret, fetchFn, log }); } finally { sending = false; save(); emit(); }
  }
  return { start, stop, status, retryNow };
}

// ── 서버(명령줄) 모드: node index.js — .env 사용 ──
function loadEnv() {
  const f = path.join(__dirname, '.env');
  if (!fs.existsSync(f)) return;
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach(line => {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
}
// ── 🖥️ 서버 상태 보고 (서버 모드만) ──
//   5분마다 룽잉닷컴에 '살아 있어요' + 지금 상태 · 서버 디스크 · 메모리를 보내요 → 마스터 관리자 화면에서 보고, 15분 넘게 안 오면 알림
//   VOICE_SECRET 서명으로 보내요 (음성 기록 보낼 때와 같은 방법) · 끄려면 .env 에 MONITOR=0
function sysInfo() {
  const os = require('os'), out = { memFreePct: Math.round(os.freemem() / os.totalmem() * 1000) / 10, load: Math.round(os.loadavg()[0] * 100) / 100, cpus: os.cpus().length, upSec: Math.round(os.uptime()) };
  try { const s = fs.statfsSync(__dirname), tot = s.blocks * s.bsize, free = s.bavail * s.bsize; out.diskFreePct = Math.round(free / tot * 1000) / 10; out.diskFreeGb = Math.round(free / 1e9 * 10) / 10; } catch (e) {}
  return out;
}
function makeBeat(rec, opt) {
  let ver = ''; try { ver = require('./package.json').version; } catch (e) {}
  const t0 = Date.now(), host = require('os').hostname();
  return async function send() {
    const s = rec.status();
    const body = JSON.stringify({ svc: 'voice', ev: 'beat', host, ver, data: { phase: s.phase, ready: s.ready, error: s.error, tag: s.tag, guilds: s.guilds, live: s.live, people: s.people, pending: s.pending, sentAt: s.sentAt, sentInfo: s.sentInfo, upSec: Math.round((Date.now() - t0) / 1000), sys: sysInfo() } });
    const ts = String(Date.now());
    try {
      const r = await (opt.fetchFn || fetch)(opt.api + '/monitor-report', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-RB-Ts': ts, 'X-RB-Sig': sign(opt.secret, ts, body) }, body });
      if (!r.ok) opt.log('⚠️ 상태 보고 실패 · HTTP ' + r.status);
    } catch (e) { opt.log('⚠️ 상태 보고 실패 · ' + e.message); }
  };
}

function main() {
  loadEnv();
  const t = () => new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' });
  const api = String(process.env.ROONG_API || DEFAULT_API).replace(/\/+$/, ''), secret = process.env.VOICE_SECRET || '', say = (m) => console.log(t() + ' ' + m);
  const rec = createRecorder({
    token: process.env.DISCORD_BOT_TOKEN || '', secret, api,
    stateFile: path.join(__dirname, 'voice-state.json'), log: (lv, m) => say(m)
  });
  const beatOn = process.env.MONITOR !== '0' && secret.length >= 16, beat = makeBeat(rec, { api, secret, log: say });
  let beatT = null;
  rec.start().then(async () => {
    if (rec.status().phase === 'stopped') { if (beatOn) await beat(); process.exit(1); }   // 켜지지 못한 이유(토큰 등)도 알려요
    if (beatOn) { setTimeout(beat, 20e3); beatT = setInterval(beat, 5 * 60e3); }
  });
  const bye = () => { if (beatT) clearInterval(beatT); rec.stop().finally(() => process.exit(0)); };
  process.on('SIGINT', bye); process.on('SIGTERM', bye);
}

if (require.main === module) main();
module.exports = { createRecorder, makeBeat, sysInfo, winKey, winLabel, countTick, countLive, closeWindows, flush, sign, emptyState, snapshot, DEFAULT_API };
