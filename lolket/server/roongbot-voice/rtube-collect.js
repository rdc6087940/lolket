/* ══ 📺 룽튜브 영상 모으기 ══
 *  등록한 유튜브 채널들의 최신 영상을 받아서 룽잉닷컴 룽튜브(rtube/videos)에 카테고리와 함께 저장해요.
 *  - 유튜브 API 키 없이 채널 RSS(최근 15개)를 읽어요 · 비용 없음
 *  - 이미 룽튜브에 있는 영상(같은 유튜브 영상 ID)은 건너뛰어요 · 몇 번 눌러도 중복으로 안 쌓여요
 *  - 저장 순서: 영상이 올라온 시각(createdAt) 기준이라 사이트에서 최신 영상이 위에 보여요
 *  - 마스터 계정으로 저장해요 (사이트와 같은 방식 · 웹에 로그인된 세션을 끊지 않아요)
 */
'use strict';
const crypto = require('crypto');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SALT = 'lolket_v1';
const BATCH = 25;   // 워커 한 번에 쓰는 영상 수 (무료 플랜 요청 한도 안쪽)

function sha256(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function xmlDec(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
}
function ytIdOf(url) { const m = String(url || '').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/); return m ? m[1] : null; }

async function get(url, opt) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try { return await fetch(url, Object.assign({ headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' }, signal: ctl.signal }, opt || {})); }
  finally { clearTimeout(t); }
}

// 채널 주소 → 채널 ID (UC…) · @핸들 · /channel/ · /c/ · /user/ · 영상 주소 모두 받아요
async function resolveChannel(input) {
  let s = String(input || '').trim();
  if (!s) throw new Error('채널 주소를 넣어 주세요');
  let m = s.match(/(UC[\w-]{22})/);
  if (m) return m[1];
  let url;
  if (/^@[\w.\-가-힣]+$/.test(s)) url = 'https://www.youtube.com/' + s;
  else if (/^https?:\/\//i.test(s)) url = s;
  else if (/^(www\.)?youtube\.com\//i.test(s)) url = 'https://' + s;
  else url = 'https://www.youtube.com/@' + s.replace(/^@/, '');
  if (!/^https:\/\/(www\.|m\.)?youtube\.com\/|^https:\/\/youtu\.be\//i.test(url)) throw new Error('유튜브 주소가 아니에요');
  const r = await get(url);
  if (!r.ok) throw new Error('채널을 찾지 못했어요 (' + r.status + ')');
  const html = await r.text();
  m = html.match(/"channelId":"(UC[\w-]{22})"/) || html.match(/<meta itemprop="(?:identifier|channelId)" content="(UC[\w-]{22})"/) || html.match(/"externalId":"(UC[\w-]{22})"/) || html.match(/channel\/(UC[\w-]{22})/);
  if (!m) throw new Error('채널 ID를 찾지 못했어요 · 채널 주소를 다시 확인해 주세요');
  return m[1];
}

// 채널 RSS → 최신 영상 (최대 15개 · 최신순)
async function channelFeed(channelId) {
  const r = await get('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(channelId));
  if (!r.ok) throw new Error('채널 영상 목록을 받지 못했어요 (' + r.status + ')');
  const xml = await r.text();
  const title = xmlDec((xml.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
  const entries = [];
  const re = /<entry>([\s\S]*?)<\/entry>/g; let e;
  while ((e = re.exec(xml))) {
    const b = e[1];
    const vid = (b.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/) || [])[1];
    if (!vid) continue;
    entries.push({
      vid,
      title: xmlDec((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ''),
      published: Date.parse((b.match(/<published>([^<]+)<\/published>/) || [])[1] || '') || 0,
      link: (b.match(/<link rel="alternate" href="([^"]+)"/) || [])[1] || ''
    });
  }
  entries.sort((a, b) => b.published - a.published);
  return { title, entries };
}

// 쇼츠인지 확인 (쇼츠 주소가 그대로 열리면 쇼츠 · 일반 영상은 watch 로 넘어가요)
async function isShort(vid, link) {
  if (/\/shorts\//.test(link || '')) return true;
  try {
    const r = await get('https://www.youtube.com/shorts/' + vid, { method: 'HEAD', redirect: 'manual' });
    return r.status === 200;
  } catch (e) { return false; }
}

function createRtube(o) {
  const api = (o.api || 'https://api.roonging.com').replace(/\/+$/, '');
  const log = o.log || (() => {});
  const token = () => 'master:' + o.id + ':' + sha256(String(o.pw || '') + SALT);
  async function post(path, body) {
    const r = await fetch(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let j = null; try { j = await r.json(); } catch (e) {}
    if (!j) throw new Error('서버 응답을 읽지 못했어요 (' + r.status + ')');
    return j;
  }
  async function readRtube() {
    const j = await post('/db-public-read', { path: 'rtube' });
    if (!j.ok) throw new Error(j.error || '룽튜브 목록을 읽지 못했어요');
    return j.data || {};
  }
  function catsOf(d) { return (Array.isArray(d.categories) ? d.categories : d.categories && typeof d.categories === 'object' ? Object.values(d.categories) : []).filter(Boolean); }
  async function write(multiPath) {
    const j = await post('/db-write', { multiPath, requireRole: 'master', masterToken: token() });
    if (!j.ok) throw new Error(/권한/.test(j.error || '') ? '마스터 아이디 · 비밀번호가 맞지 않아요' : (j.error || '저장하지 못했어요'));
  }
  return {
    // 마스터 계정 확인 (저장 없이 읽기만)
    async check() {
      if (!o.id || !o.pw) throw new Error('마스터 아이디 · 비밀번호를 넣어 주세요');
      const j = await post('/db-read', { path: 'rtube/categories', masterToken: token() });
      if (!j.ok) throw new Error(/권한|로그인/.test(j.error || '') ? '마스터 아이디 · 비밀번호가 맞지 않아요' : (j.error || '확인하지 못했어요'));
      return true;
    },
    async categories() { return catsOf(await readRtube()); },
    resolveChannel, channelFeed,
    // 등록한 채널들 → 새 영상 저장
    async run(channels, opt) {
      opt = opt || {};
      if (!o.id || !o.pw) throw new Error('먼저 마스터 아이디 · 비밀번호를 저장해 주세요');
      const list = (channels || []).filter(c => c && c.id && c.on !== false);
      if (!list.length) throw new Error('먼저 채널을 등록해 주세요');
      const prog = opt.onProgress || (() => {});
      prog({ stage: '룽튜브 목록 확인 중', pct: 0 });
      const data = await readRtube();
      const have = new Set(Object.values(data.videos || {}).map(v => v && ytIdOf(v.url)).filter(Boolean));
      const cats = catsOf(data);
      const found = [], perCh = [];
      for (let i = 0; i < list.length; i++) {
        const ch = list[i];
        prog({ stage: '[' + (ch.title || ch.id) + '] 최신 영상 확인 중', pct: (i / list.length) * 0.8 });
        try {
          const f = await channelFeed(ch.id);
          const n = Math.max(1, Math.min(15, +ch.n || 5));
          let picked = 0, skipped = 0, shorts = 0;
          for (const e of f.entries) {
            if (picked >= n) break;
            if (have.has(e.vid)) { skipped++; picked++; continue; }   // 이미 룽튜브에 있는 영상도 '최근 N개' 안에 세요
            if (opt.noShorts && await isShort(e.vid, e.link)) { shorts++; continue; }
            found.push({ ch, f, e }); have.add(e.vid); picked++;
          }
          perCh.push({ id: ch.id, title: f.title || ch.title, added: found.filter(x => x.ch === ch).length, skipped, shorts });
          if (f.title && f.title !== ch.title) ch.title = f.title;
        } catch (err) {
          perCh.push({ id: ch.id, title: ch.title || ch.id, error: err.message });
          log('warn', '⚠️ 📺 [' + (ch.title || ch.id) + '] ' + err.message);
        }
      }
      // 올라온 시각 순서대로 (오래된 것 먼저 써도 사이트는 createdAt 으로 최신이 위에 와요)
      found.sort((a, b) => a.e.published - b.e.published);
      const now = Date.now(), videos = found.map(x => ({
        id: 'rv_yt_' + x.e.vid,
        url: 'https://www.youtube.com/watch?v=' + x.e.vid,
        title: x.e.title || x.e.vid,
        categories: x.ch.cat ? [x.ch.cat] : [],
        createdAt: x.e.published || now,
        publishedAt: x.e.published || 0,
        channel: x.f.title || x.ch.title || '',
        channelId: x.ch.id,
        auto: true
      }));
      // 새 카테고리가 있으면 카테고리 목록에도 넣어요
      const newCats = [...new Set(list.map(c => c.cat).filter(c => c && !cats.includes(c)))];
      if (newCats.length && videos.length) {
        prog({ stage: '카테고리 추가 중', pct: 0.82 });
        await write({ 'rtube/categories': cats.concat(newCats) });
        log('info', '📺 새 카테고리 추가: ' + newCats.join(', '));
      }
      for (let i = 0; i < videos.length; i += BATCH) {
        prog({ stage: '영상 저장 중 (' + Math.min(videos.length, i + BATCH) + '/' + videos.length + ')', pct: 0.85 + 0.15 * (i / Math.max(1, videos.length)) });
        const mp = {}; videos.slice(i, i + BATCH).forEach(v => { mp['rtube/videos/' + v.id] = v; });
        await write(mp);
      }
      prog({ stage: '끝', pct: 1 });
      return { added: videos.length, videos: videos.slice().reverse(), channels: perCh };
    }
  };
}

module.exports = { createRtube, resolveChannel, channelFeed, ytIdOf };
