/* ══ 룽용프로그램 (예전 이름: 룽봇 음성 기록) — 윈도우 앱 (Electron) ══
 *  🎙️ 음성 기록 · ♟️ 롤체 수집 · 📺 룽튜브 영상 모으기
 *  창에서 켜고 끄고, 설정하고, 상태 · 로그를 봐요. 창을 닫아도 작업 표시줄 트레이에서 계속 기록해요.
 *  - 룽봇 토큰 · 비밀키는 윈도우 보안 저장소(DPAPI · safeStorage)로 암호화해서 이 PC에만 저장해요
 *  - 화면(renderer)에는 토큰 · 비밀키 원문을 절대 보내지 않아요 (저장됨 여부만)
 *  - 기록 파일 · 로그: %APPDATA%\룽봇 음성 기록\ (이름이 바뀌어도 예전 설정을 그대로 쓰려고 폴더는 그대로예요)
 */
'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, safeStorage, shell, nativeImage, Notification, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { createRecorder, DEFAULT_API } = require('../index.js');
const { createTftCollector } = require('../tft-collect.js');
const { createRtube, resolveChannel, channelFeed } = require('../rtube-collect.js');

const APP_NAME = '룽용프로그램';
app.setName(APP_NAME);
app.setPath('userData', path.join(app.getPath('appData'), '룽봇 음성 기록'));   // 예전 설정 · 기록 폴더 그대로
if (process.platform === 'win32') app.setAppUserModelId('com.roonging.voice');
if (!app.requestSingleInstanceLock()) { app.quit(); }

const DATA = app.getPath('userData');
const CFG_FILE = path.join(DATA, 'config.json');
const STATE_FILE = path.join(DATA, 'voice-state.json');
const LOG_DIR = path.join(DATA, 'logs');
const HIDDEN = process.argv.includes('--hidden');   // 윈도우 시작할 때 자동 실행이면 창 없이 트레이로

let win = null, tray = null, rec = null, quitting = false, trayTipShown = false;
const logs = [];   // 화면에 보여줄 최근 로그 500줄

// ── 설정 (토큰 · 비밀키는 암호화) ──
function readCfg() { try { return JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')) || {}; } catch (e) { return {}; } }
function writeCfg(c) { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(c, null, 2)); }
function enc(s) { if (!s) return ''; return safeStorage.isEncryptionAvailable() ? 'e:' + safeStorage.encryptString(s).toString('base64') : 'p:' + Buffer.from(s).toString('base64'); }
function dec(s) {
  if (!s) return '';
  try { if (s.startsWith('e:')) return safeStorage.decryptString(Buffer.from(s.slice(2), 'base64')); if (s.startsWith('p:')) return Buffer.from(s.slice(2), 'base64').toString(); } catch (e) {}
  return '';
}
function publicCfg() {
  const c = readCfg();
  return { hasToken: !!c.token, hasSecret: !!c.secret, api: c.api || DEFAULT_API, autoStart: !!c.autoStart, openAtLogin: !!c.openAtLogin, version: app.getVersion(),
    tft: { hasRiot: !!c.tftRiot, hasGh: !!c.tftGh, repo: c.tftRepo || 'rdc6087940/lolket', branch: c.tftBranch || 'main', base: c.tftBase || 'tft-data', cids: c.tftCids || '', auto: !!c.tftAuto, every: c.tftEvery || 2, set: c.tftSet || 0 },
    yt: { id: c.ytId || '', hasPw: !!c.ytPw, noShorts: c.ytNoShorts !== false, channels: c.ytChannels || [] } };
}

// ── 로그 (화면 + 날짜별 파일 · 14일 보관) ──
function addLog(level, msg) {
  const t = Date.now(), line = { t, level, msg: String(msg) };
  logs.push(line); if (logs.length > 500) logs.shift();
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const d = new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
    fs.appendFileSync(path.join(LOG_DIR, d + '.log'), new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) + ' ' + msg + '\n');
  } catch (e) {}
  if (win && !win.isDestroyed()) win.webContents.send('log', line);
}
function pruneLogs() {
  try { const cut = Date.now() - 14 * 864e5; fs.readdirSync(LOG_DIR).forEach(f => { const p = path.join(LOG_DIR, f); if (fs.statSync(p).mtimeMs < cut) fs.unlinkSync(p); }); } catch (e) {}
}

// ── 기록기 ──
let lastStatus = { phase: 'stopped' };
function onStatus(s) {
  lastStatus = s;
  if (win && !win.isDestroyed()) win.webContents.send('status', s);
  updateTray();
}
function makeRecorder() {
  const c = readCfg();
  return createRecorder({ token: dec(c.token), secret: dec(c.secret), api: c.api || DEFAULT_API, stateFile: STATE_FILE, log: addLog, onStatus });
}
async function startRec() {
  if (rec && ['running', 'starting'].includes(rec.status().phase)) return;
  rec = makeRecorder();
  await rec.start();
}
async function stopRec() { if (rec) await rec.stop(); }

// ── ♟️ 롤체 수집 (자동: 앱이 켜져 있는 동안 정한 시간마다 새 판만) ──
let tftCol = null, tftBusy = false, tftLast = null, tftNext = 0, tftProg = null, tftTimer = null;
function tftStatus() { return { busy: tftBusy, last: tftLast, next: tftNext, prog: tftProg, auto: !!readCfg().tftAuto }; }
function tftEmit() { if (win && !win.isDestroyed()) win.webContents.send('tft', tftStatus()); updateTray(); }
async function tftRun(o) {
  if (tftBusy) return;
  const c = readCfg();
  tftBusy = true; tftProg = { stage: '준비 중', pct: 0 }; tftEmit();
  tftCol = createTftCollector({
    riotKey: dec(c.tftRiot), ghToken: dec(c.tftGh), repo: c.tftRepo || 'rdc6087940/lolket', branch: c.tftBranch || 'main', base: c.tftBase || 'tft-data',
    cids: String(c.tftCids || '').split(',').filter(Boolean), api: c.api || DEFAULT_API, cacheDir: path.join(DATA, 'tft-cache'),
    log: addLog, onProgress: (p) => { tftProg = p; tftEmit(); }
  });
  addLog('info', o.full ? '♟️ 시즌 전체를 다시 확인해요 (처음이면 오래 걸려요)' : '♟️ 새 판을 모으는 중…');
  const t0 = Date.now();
  try {
    const res = await tftCol.run({ full: !!o.full, set: o.set != null ? o.set : (c.tftSet || 0) });
    const added = Object.values(res).reduce((s, r) => s + (r.added || 0), 0), errs = Object.values(res).filter(r => r.error).length;
    tftLast = { at: Date.now(), ok: !errs, added, took: Date.now() - t0, msg: errs ? '일부 커뮤니티 실패' : added ? '새 판 ' + added + '개' : '새 판 없음' };
  } catch (e) {
    tftLast = { at: Date.now(), ok: false, added: 0, took: Date.now() - t0, msg: e.message };
    addLog('err', '❌ ♟️ ' + e.message);
  }
  tftBusy = false; tftCol = null; tftProg = null;
  tftSchedule(); tftEmit();
}
function tftSchedule() {
  const c = readCfg();
  if (tftTimer) { clearInterval(tftTimer); tftTimer = null; }
  if (!c.tftAuto) { tftNext = 0; tftEmit(); return; }
  const every = (c.tftEvery || 2) * 3600e3;
  tftNext = tftLast ? tftLast.at + every : Date.now() + 60e3;   // 켜고 1분 뒤 첫 수집
  tftTimer = setInterval(() => { if (!tftBusy && Date.now() >= tftNext) tftRun({}); }, 30e3);
  tftEmit();
}

// ── 📺 룽튜브 영상 모으기 (버튼을 누를 때만) ──
let ytBusy = false, ytLast = null, ytProg = null;
function ytStatus() { return { busy: ytBusy, last: ytLast, prog: ytProg }; }
function ytEmit() { if (win && !win.isDestroyed()) win.webContents.send('yt', ytStatus()); updateTray(); }
function makeYt() { const c = readCfg(); return createRtube({ id: c.ytId || '', pw: dec(c.ytPw), api: c.api || DEFAULT_API, log: addLog }); }
async function ytRun() {
  if (ytBusy) return;
  const c = readCfg(), chs = c.ytChannels || [];
  ytBusy = true; ytProg = { stage: '준비 중', pct: 0 }; ytEmit();
  addLog('info', '📺 룽튜브 · 채널 ' + chs.filter(x => x.on !== false).length + '개의 최신 영상을 확인해요');
  const t0 = Date.now();
  try {
    const res = await makeYt().run(chs, { noShorts: c.ytNoShorts !== false, onProgress: p => { ytProg = p; ytEmit(); } });
    const c2 = readCfg();   // 채널 이름이 바뀌었으면 같이 저장
    (c2.ytChannels || []).forEach(ch => { const r = res.channels.find(x => x.id === ch.id); if (r) { if (r.title) ch.title = r.title; ch.lastAt = Date.now(); ch.lastAdded = r.added || 0; ch.lastErr = r.error || ''; } });
    writeCfg(c2);
    ytLast = { at: Date.now(), ok: !res.channels.some(x => x.error), added: res.added, took: Date.now() - t0, videos: res.videos.slice(0, 30), channels: res.channels };
    addLog(res.added ? 'ok' : 'info', res.added ? '✅ 📺 새 영상 ' + res.added + '개를 룽튜브에 저장했어요' : '📺 새 영상이 없어요 (이미 다 저장돼 있어요)');
  } catch (e) {
    ytLast = { at: Date.now(), ok: false, added: 0, took: Date.now() - t0, msg: e.message, videos: [], channels: [] };
    addLog('err', '❌ 📺 ' + e.message);
  }
  ytBusy = false; ytProg = null; ytEmit();
}

// ── 트레이 ──
function phaseKo(p) { return p === 'running' ? '기록 중' : p === 'starting' ? '연결 중' : '꺼짐'; }
function updateTray() {
  if (!tray) return;
  const s = lastStatus, on = s.phase === 'running' || s.phase === 'starting';
  tray.setToolTip(`${APP_NAME} · 음성 기록 ${phaseKo(s.phase)}${s.phase === 'running' ? ` · 지금 ${s.live || 0}명` : ''}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: `${APP_NAME} · 음성 기록 ${phaseKo(s.phase)}`, enabled: false },
    { type: 'separator' },
    { label: '창 열기', click: showWin },
    tftBusy ? { label: '♟️ 롤체 수집 중…', enabled: false } : { label: '♟️ 롤체 새 판 모으기', click: () => tftRun({}) },
    ytBusy ? { label: '📺 룽튜브 영상 모으는 중…', enabled: false } : { label: '📺 룽튜브 최신 영상 저장', click: () => ytRun() },
    on ? { label: '⏹ 기록 멈추기', click: () => stopRec() } : { label: '▶ 기록 시작', click: () => startRec() },
    { type: 'separator' },
    { label: '완전히 종료', click: () => { quitting = true; app.quit(); } }
  ]));
}
function makeTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'tray.png')));
  tray.on('click', showWin);
  updateTray();
}

// ── 창 ──
function showWin() {
  if (!win || win.isDestroyed()) createWin();
  win.show(); if (win.isMinimized()) win.restore(); win.focus();
}
function createWin() {
  win = new BrowserWindow({
    width: 1040, height: 720, minWidth: 780, minHeight: 560, show: false, backgroundColor: '#070B10',
    title: APP_NAME, icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, 'ui.html'));
  win.once('ready-to-show', () => { if (!HIDDEN || win.__userOpened) win.show(); });
  // 닫기 = 트레이로 숨기기 (기록은 계속) · 완전히 끄려면 트레이 → 완전히 종료
  win.on('close', e => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    if (!trayTipShown && Notification.isSupported()) {
      trayTipShown = true;
      new Notification({ title: APP_NAME, body: '창을 닫아도 작업 표시줄 트레이에서 계속 기록해요 · 완전히 끄려면 트레이 아이콘 → 완전히 종료', icon: path.join(__dirname, 'icon.png') }).show();
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', e => e.preventDefault());
}

// ── 화면 ↔ 앱 ──
ipcMain.handle('cfg:get', () => publicCfg());
ipcMain.handle('cfg:save', (e, b) => {
  const c = readCfg();
  if (typeof b.token === 'string' && b.token.trim()) c.token = enc(b.token.trim().replace(/^Bot\s+/i, ''));
  if (typeof b.secret === 'string' && b.secret.trim()) { const s = b.secret.trim(); if (s.length < 16) return { ok: false, error: '비밀키는 16자 이상이어야 해요' }; c.secret = enc(s); }
  if (typeof b.api === 'string') { const a = b.api.trim() || DEFAULT_API; if (!/^https:\/\/[^\s]+$/.test(a)) return { ok: false, error: '서버 주소는 https:// 로 시작해야 해요' }; c.api = a.replace(/\/+$/, ''); }
  if (typeof b.autoStart === 'boolean') c.autoStart = b.autoStart;
  if (typeof b.openAtLogin === 'boolean') {
    c.openAtLogin = b.openAtLogin;
    try { app.setLoginItemSettings({ openAtLogin: b.openAtLogin, args: ['--hidden'] }); } catch (x) {}
  }
  writeCfg(c);
  addLog('info', '⚙️ 설정을 저장했어요' + (lastStatus.phase === 'running' && (b.token || b.secret || b.api) ? ' · 바뀐 토큰 · 비밀키 · 주소는 다시 시작하면 적용돼요' : ''));
  return { ok: true, cfg: publicCfg() };
});
// ── ♟️ 롤체 수집 설정 저장 (라이엇 키 · GitHub 토큰은 암호화) ──
ipcMain.handle('tft:save', (e, b) => {
  const c = readCfg();
  if (typeof b.riot === 'string' && b.riot.trim()) c.tftRiot = enc(b.riot.trim());
  if (typeof b.gh === 'string' && b.gh.trim()) c.tftGh = enc(b.gh.trim());
  if (typeof b.repo === 'string') { const r = b.repo.trim() || 'rdc6087940/lolket'; if (!/^[\w.-]+\/[\w.-]+$/.test(r)) return { ok: false, error: 'GitHub 저장소는 "주인/이름" 형식이에요' }; c.tftRepo = r; }
  if (typeof b.branch === 'string') c.tftBranch = b.branch.trim() || 'main';
  if (typeof b.base === 'string') c.tftBase = b.base.trim().replace(/^\/+|\/+$/g, '') || 'tft-data';
  if (typeof b.cids === 'string') { const L = b.cids.split(/[\s,]+/).filter(Boolean); if (L.some(x => !/^[A-Za-z0-9_-]{1,80}$/.test(x))) return { ok: false, error: '커뮤니티 ID에 쓸 수 없는 글자가 있어요' }; c.tftCids = L.join(','); }
  if (typeof b.auto === 'boolean') c.tftAuto = b.auto;
  if (b.every != null) c.tftEvery = Math.max(1, Math.min(24, Math.round(+b.every) || 2));
  if (b.set != null) c.tftSet = Math.max(0, Math.min(99, Math.round(+b.set) || 0));
  writeCfg(c);
  addLog('info', '⚙️ 롤체 수집 설정을 저장했어요');
  tftSchedule();
  return { ok: true, cfg: publicCfg() };
});
ipcMain.handle('tft:run', async (e, o) => { tftRun(o || {}); return tftStatus(); });
ipcMain.handle('tft:stop', () => { if (tftCol) tftCol.stop(); return tftStatus(); });
ipcMain.handle('tft:status', () => tftStatus());
// ── 📺 룽튜브 ──
ipcMain.handle('yt:save', async (e, b) => {
  const c = readCfg();
  if (typeof b.id === 'string') c.ytId = b.id.trim();
  if (typeof b.pw === 'string' && b.pw) c.ytPw = enc(b.pw);
  if (typeof b.noShorts === 'boolean') c.ytNoShorts = b.noShorts;
  writeCfg(c);
  if (b.check) { try { await makeYt().check(); addLog('ok', '✅ 📺 마스터 계정을 확인했어요'); } catch (x) { return { ok: false, error: x.message, cfg: publicCfg() }; } }
  return { ok: true, cfg: publicCfg() };
});
ipcMain.handle('yt:cats', async () => { try { return { ok: true, cats: await makeYt().categories() }; } catch (x) { return { ok: false, error: x.message, cats: [] }; } });
ipcMain.handle('yt:add', async (e, b) => {
  try {
    const id = await resolveChannel(b.input);
    const c = readCfg(), L = c.ytChannels || [];
    if (L.some(x => x.id === id)) return { ok: false, error: '이미 등록한 채널이에요' };
    const f = await channelFeed(id);
    L.push({ id, title: f.title || id, url: 'https://www.youtube.com/channel/' + id, cat: String(b.cat || '').trim().slice(0, 30), n: Math.max(1, Math.min(15, +b.n || 5)), on: true, addedAt: Date.now(), latest: f.entries[0] ? f.entries[0].title : '' });
    c.ytChannels = L; writeCfg(c);
    addLog('info', '📺 채널 등록: ' + (f.title || id) + (b.cat ? ' → ' + b.cat : ''));
    return { ok: true, cfg: publicCfg() };
  } catch (x) { return { ok: false, error: x.message }; }
});
ipcMain.handle('yt:update', (e, b) => {
  const c = readCfg(), L = c.ytChannels || [], ch = L.find(x => x.id === b.id);
  if (!ch) return { ok: false, error: '채널을 찾지 못했어요' };
  if (typeof b.cat === 'string') ch.cat = b.cat.trim().slice(0, 30);
  if (b.n != null) ch.n = Math.max(1, Math.min(15, +b.n || 5));
  if (typeof b.on === 'boolean') ch.on = b.on;
  writeCfg(c); return { ok: true, cfg: publicCfg() };
});
ipcMain.handle('yt:remove', (e, id) => { const c = readCfg(); c.ytChannels = (c.ytChannels || []).filter(x => x.id !== id); writeCfg(c); addLog('info', '📺 채널을 목록에서 뺐어요'); return { ok: true, cfg: publicCfg() }; });
ipcMain.handle('yt:run', () => { ytRun(); return ytStatus(); });
ipcMain.handle('yt:status', () => ytStatus());
ipcMain.handle('cfg:newSecret', () => crypto.randomBytes(32).toString('hex'));
ipcMain.handle('cfg:copy', (e, s) => { clipboard.writeText(String(s || '')); return true; });
ipcMain.handle('rec:start', async () => { await startRec(); return lastStatus; });
ipcMain.handle('rec:stop', async () => { await stopRec(); return lastStatus; });
ipcMain.handle('rec:restart', async () => { await stopRec(); await startRec(); return lastStatus; });
ipcMain.handle('rec:retry', async () => { if (!rec) rec = makeRecorder(); await rec.retryNow(); return lastStatus; });
ipcMain.handle('rec:status', () => (rec ? rec.status() : lastStatus));
ipcMain.handle('log:list', () => logs);
ipcMain.handle('log:open', () => { fs.mkdirSync(LOG_DIR, { recursive: true }); shell.openPath(LOG_DIR); return true; });
ipcMain.handle('link:open', (e, u) => { if (/^https:\/\/(discord\.com|dash\.cloudflare\.com|roonging\.com|github\.com|developer\.riotgames\.com|www\.youtube\.com)\//.test(String(u))) shell.openExternal(u); return true; });

// ── 시작 · 종료 ──
app.on('second-instance', () => showWin());
app.whenReady().then(async () => {
  pruneLogs();
  makeTray();
  createWin();
  if (HIDDEN) addLog('info', '🪟 윈도우 시작과 함께 켜졌어요 · 트레이에서 기록해요');
  const c = readCfg();
  // 프로그램 이름 · 위치가 바뀌었어도 '윈도우 켜질 때 같이 켜기'가 새 실행 파일을 가리키게 다시 등록해요
  if (c.openAtLogin) { try { app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] }); } catch (x) {} }
  // 예전 이름(룽봇 음성 기록)으로 등록된 자동 실행은 지워요 · 두 번 켜지지 않게
  if (process.platform === 'win32') { try { app.setLoginItemSettings({ openAtLogin: false, name: '룽봇 음성 기록' }); } catch (x) {} }
  if (c.autoStart && c.token && c.secret) await startRec();
  else onStatus(lastStatus);
  tftSchedule();
});
app.on('window-all-closed', e => { /* 트레이에 남아요 */ });
app.on('before-quit', async e => {
  quitting = true;
  if (tftCol) tftCol.stop();
  if (rec && rec.status().phase !== 'stopped') { e.preventDefault(); await stopRec(); rec = null; app.quit(); }
});
