/* ══ 🎙️ 룽봇 음성 기록 (roongbot-voice) ══
 *  룽봇 토큰으로 디스코드 게이트웨이에 붙어서 "음성방에 있던 시간"만 세요.
 *  - 룽봇이 들어가 있는 모든 디스코드 서버를 한 번에 세요 (커뮤니티가 몇 개든 프로그램 하나)
 *  - 빼는 시간: 헤드셋 음소거(스피커 끔 · 서버에서 듣기 막힘) · 혼자 있는 시간(봇은 사람으로 안 쳐요)
 *  - 6시간 구간(한국 시간 0 · 6 · 12 · 18시)이 끝나면 서버마다 { 유저: 초 } 를 룽잉닷컴 서버로 보내요
 *  - 포인트 계산 · 지급은 룽잉닷컴 서버가 해요. 이 프로그램은 포인트를 건드리지 않아요
 *  - 보낸 기록이 실패하면 파일에 남겨 두고 다시 보내요 · 꺼졌다 켜져도 그 구간에서 센 시간은 이어서 세요
 *  - 같은 구간을 두 번 보내도(프로그램을 두 개 켜도) 서버가 한 번만 반영해요
 *  버튼 · 슬래시 명령은 지금처럼 워커가 받아요 (이 프로그램은 음성 상태만 들어요)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ── .env 읽기 (추가 패키지 없이) ──
(function loadEnv() {
  const f = path.join(__dirname, '.env');
  if (!fs.existsSync(f)) return;
  fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach(line => {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
})();

const API = (process.env.ROONG_API || 'https://api.roonging.com').replace(/\/+$/, '');
const SECRET = process.env.VOICE_SECRET || '';
const TOKEN = process.env.DISCORD_BOT_TOKEN || '';
const STATE_FILE = path.join(__dirname, 'voice-state.json');
const TICK_MS = 30 * 1000;            // 30초마다 셈
const GAP_MS = TICK_MS * 3;           // 이보다 오래 멈췄으면(꺼짐 · 절전) 그 사이는 안 쳐줘요
const KEEP_MS = 14 * 864e5;           // 14일 넘게 못 보낸 기록은 버려요 (서버도 안 받아요)

// ── 구간 키: 한국 시간 YYYYMMDDHH (HH = 00 · 06 · 12 · 18) ──
function winKey(ms) {
  const k = new Date(ms + 9 * 3600e3), p = n => String(n).padStart(2, '0');
  return '' + k.getUTCFullYear() + p(k.getUTCMonth() + 1) + p(k.getUTCDate()) + p(Math.floor(k.getUTCHours() / 6) * 6);
}

// ── 저장 상태 ──
//   acc: { 구간: { 서버: { 유저: 초 } } } — 세는 중
//   out: [{ gid, win, users, tries, next }] — 보낼 것
function emptyState() { return { v: 1, last: 0, acc: {}, out: [] }; }
function loadState() {
  try { const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); if (s && s.v === 1) return Object.assign(emptyState(), s); } catch (e) {}
  return emptyState();
}
function saveState(st) {
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(st));
  fs.renameSync(tmp, STATE_FILE);
}

// ── 한 번 세기: 지금 음성방 상태를 보고 지난번부터 흐른 시간을 더해요 ──
//   guilds: [{ id, states: [{ uid, ch, deaf, bot }] }] (디스코드 캐시에서 뽑은 것)
function countTick(st, guilds, now) {
  const dt = st.last ? now - st.last : 0;
  st.last = now;
  if (!(dt > 0) || dt > GAP_MS) return 0;
  const sec = dt / 1000, win = winKey(now);
  let n = 0;
  for (const g of guilds) {
    const byCh = new Map();
    for (const s of g.states) { if (!s.ch) continue; if (!byCh.has(s.ch)) byCh.set(s.ch, []); byCh.get(s.ch).push(s); }
    for (const list of byCh.values()) {
      const humans = list.filter(s => !s.bot);
      if (humans.length < 2) continue;                  // 혼자 있는 시간은 빼요
      for (const s of humans) {
        if (s.deaf) continue;                           // 헤드셋 음소거는 빼요
        const A = st.acc[win] || (st.acc[win] = {}), G = A[g.id] || (A[g.id] = {});
        G[s.uid] = (G[s.uid] || 0) + sec; n++;
      }
    }
  }
  return n;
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
  // 오래된 건 버려요
  const old = winKey(now - KEEP_MS);
  st.out = st.out.filter(o => o.win >= old);
  st.out.sort((a, b) => (a.win < b.win ? -1 : a.win > b.win ? 1 : 0));
}

function sign(ts, body) { return crypto.createHmac('sha256', SECRET).update(ts + '.' + body).digest('hex'); }

// ── 보내기: 서버마다 오래된 구간부터 · 실패하면 조금씩 늦춰 다시 ──
let sending = false;
async function flush(st, now, fetchFn) {
  if (sending || !st.out.length) return;
  sending = true;
  try {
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
        res = await fetchFn(API + '/voice-report', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-RB-Ts': ts, 'X-RB-Sig': sign(ts, body) }, body });
        j = await res.json().catch(() => null);
      } catch (e) { res = null; }
      sent++;
      if (res && res.ok && j && j.ok) {
        st.out = st.out.filter(x => x !== o);
        log(`✅ 보냄 ${o.win} 서버 ${o.gid} · ${Object.keys(o.users).length}명` + (j.skip ? ` (${j.skip})` : j.paid != null ? ` · ${j.paid}명 지급` : ''));
        continue;
      }
      const why = j && j.error ? j.error : res ? 'HTTP ' + res.status : '연결 실패';
      if (res && res.status === 400 && j && j.retry === false) {    // 고칠 수 없는 기록 → 버려요
        st.out = st.out.filter(x => x !== o); log(`⚠️ 버림 ${o.win} 서버 ${o.gid} · ${why}`); continue;
      }
      if (j && j.error === 'bad sig') log('❌ 서명이 안 맞아요 · .env 의 VOICE_SECRET 이 워커의 VOICE_SECRET 과 같은지 확인해 주세요');
      if (j && j.error === 'stale') log('❌ 이 컴퓨터 시계가 틀려요 · 시간 동기화를 켜 주세요');
      o.tries = (o.tries || 0) + 1;
      o.next = now + Math.min(3600e3, 30e3 * Math.pow(2, Math.min(o.tries, 7)));
      blocked.add(o.gid);
      log(`⏳ 다시 보낼게요 ${o.win} 서버 ${o.gid} · ${why} · ${Math.round((o.next - now) / 1000)}초 뒤`);
    }
  } finally { sending = false; }
}

function log(m) { console.log(new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + ' ' + m); }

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
    out.push({ id: g.id, states });
  }
  return out;
}

function main() {
  if (!TOKEN) { console.error('DISCORD_BOT_TOKEN 이 없어요 (.env 를 확인해 주세요)'); process.exit(1); }
  if (SECRET.length < 16) { console.error('VOICE_SECRET 이 없거나 너무 짧아요 (16자 이상 · 워커와 같은 값)'); process.exit(1); }
  const { Client, GatewayIntentBits } = require('discord.js');
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  const st = loadState();
  let ready = false;
  client.once('ready', () => {
    ready = true;
    st.last = 0;   // 켜진 순간부터 세요 (꺼져 있던 동안은 안 쳐줘요)
    log(`🎙️ ${client.user.tag} 음성 기록 시작 · 디스코드 서버 ${client.guilds.cache.size}개`);
  });
  client.on('shardDisconnect', () => { ready = false; log('🔌 디스코드 연결 끊김 · 다시 붙는 중'); });
  client.on('shardResume', () => { ready = true; st.last = 0; log('🔌 다시 연결됨'); });
  client.on('shardReady', () => { ready = true; });
  client.on('error', e => log('⚠️ ' + (e && e.message)));
  setInterval(() => {
    const now = Date.now();
    try {
      if (ready) countTick(st, snapshot(client), now); else st.last = 0;
      closeWindows(st, now);
      saveState(st);
      flush(st, now, fetch).then(() => saveState(st)).catch(e => log('⚠️ ' + e.message));
    } catch (e) { log('⚠️ ' + e.message); }
  }, TICK_MS);
  const stop = () => { try { saveState(st); } catch (e) {} process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  client.login(TOKEN);
}

if (require.main === module) main();
module.exports = { winKey, countTick, closeWindows, flush, sign, emptyState, snapshot };
