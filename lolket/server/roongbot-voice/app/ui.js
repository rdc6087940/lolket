'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var CFG = {}, ST = { phase: 'stopped' }, LOGS = [], LF = 'all', newSecret = '', busy = false;
  function toast(m) { var d = document.createElement('div'); d.className = 'toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
  function fmtT(t) { var d = new Date(t); return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0'); }
  function ago(t) { var s = Math.round((Date.now() - t) / 1000); if (s < 60) return '방금'; if (s < 3600) return Math.floor(s / 60) + '분 전'; if (s < 86400) return Math.floor(s / 3600) + '시간 전'; return Math.floor(s / 86400) + '일 전'; }

  // ── 상태 그리기 ──
  function drawStatus(s) {
    ST = s || ST; var p = ST.phase, run = p === 'running' && ST.ready, wait = p === 'starting' || (p === 'running' && !ST.ready), err = p === 'stopped' && ST.error;
    $('pill').className = 'pill' + (run ? ' run' : wait ? ' wait' : err ? ' err' : '');
    $('pillT').textContent = run ? '기록 중' : wait ? '연결 중' : err ? '오류' : '꺼짐';
    $('orb').className = 'orb' + (run ? ' run' : wait ? ' wait' : '');
    $('hT').textContent = run ? (ST.tag || '룽봇') + ' 가 음성방을 세는 중' : wait ? '디스코드에 연결하는 중…' : err ? '시작하지 못했어요' : '기록이 꺼져 있어요';
    var hs = $('hS'); hs.className = err ? 'e' : '';
    hs.textContent = run ? '창을 닫아도 트레이에서 계속 세요 · 30초마다 갱신' : wait ? '잠시만 기다려 주세요' : err ? ST.error : (CFG.hasToken && CFG.hasSecret ? '시작을 누르면 룽봇이 디스코드에 연결돼서 음성방 시간을 세요' : '먼저 아래 설정에 룽봇 토큰과 비밀키를 넣고 저장해 주세요');
    var go = $('go'), on = p === 'running' || p === 'starting';
    go.textContent = on ? '⏹ 기록 멈추기' : '▶ 기록 시작'; go.className = 'btn ' + (on ? 'stop' : 'pri'); go.disabled = busy;
    $('re').style.display = on ? '' : 'none';
    var tv = $('tabV'); if (tv) tv.className = run ? 'on' : wait ? 'busy' : '';
    $('win').textContent = ST.window ? '이번 구간 ' + ST.window : '';
    $('sG').textContent = on ? (ST.guilds || 0) + '개' : '-';
    $('sL').textContent = on ? (ST.live || 0) + '명' : '-';
    $('sP').textContent = ST.people != null && (on || ST.people) ? ST.people + '명' : '-';
    $('sQ').textContent = (ST.pending || 0) + '건'; $('sQ').className = ST.pending ? 'w' : '';
    $('retry').style.display = ST.pending ? '' : 'none';
    $('sent').textContent = ST.sentAt ? '📤 마지막 전송 ' + ago(ST.sentAt) + ' · ' + (ST.sentInfo || '') : '아직 보낸 기록이 없어요 · 구간(0 · 6 · 12 · 18시)이 끝나면 보내요';
    var gl = $('gl'); gl.innerHTML = '';
    (on ? ST.guildNames || [] : []).forEach(function (n) { var sp = document.createElement('span'); sp.textContent = n; gl.appendChild(sp); });
  }
  // ── 설정 그리기 ──
  function drawCfg() {
    $('tkB').textContent = CFG.hasToken ? '저장됨' : '없음'; $('tkB').className = CFG.hasToken ? '' : 'no';
    $('skB').textContent = CFG.hasSecret ? '저장됨' : '없음'; $('skB').className = CFG.hasSecret ? '' : 'no';
    $('tk').placeholder = CFG.hasToken ? '저장돼 있어요 · 바꿀 때만 넣어 주세요' : '디스코드 개발자 포털 → 룽봇 → Bot → Token';
    $('sk').placeholder = CFG.hasSecret ? '저장돼 있어요 · 바꿀 때만 넣어 주세요' : '워커의 VOICE_SECRET 과 똑같은 값';
    $('tgL').classList.toggle('on', !!CFG.openAtLogin); $('tgA').classList.toggle('on', !!CFG.autoStart);
    $('api').value = CFG.api || '';
    if (CFG.version) $('ver').textContent = 'v' + CFG.version + ' · 룽잉닷컴 도우미 · 음성 기록 · 롤체 수집 · 룽튜브';
  }
  // ── 로그 ──
  function logRow(l) {
    var d = document.createElement('div'), t = document.createElement('time'), m = document.createElement('span');
    t.textContent = fmtT(l.t); m.textContent = l.msg; m.className = l.level; d.appendChild(t); d.appendChild(m); return d;
  }
  function shown(l) { return LF === 'all' || l.level === 'ok' || l.level === 'err' || l.level === 'warn'; }
  function drawLogs() {
    var box = $('log'); box.innerHTML = '';
    var L = LOGS.filter(shown);
    if (!L.length) { var e = document.createElement('div'); e.className = 'empty'; e.textContent = '아직 로그가 없어요'; box.appendChild(e); return; }
    L.forEach(function (l) { box.appendChild(logRow(l)); });
    box.scrollTop = box.scrollHeight;
  }
  function pushLog(l) {
    LOGS.push(l); if (LOGS.length > 500) LOGS.shift();
    if (!shown(l)) return;
    var box = $('log'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    var em = box.querySelector('.empty'); if (em) em.remove();
    box.appendChild(logRow(l)); while (box.children.length > 500) box.firstChild.remove();
    if (stick) box.scrollTop = box.scrollHeight;
  }

  // ── 버튼 ──
  $('go').onclick = async function () {
    if (busy) return; busy = true; drawStatus();
    try {
      var on = ST.phase === 'running' || ST.phase === 'starting';
      if (!on && !(CFG.hasToken && CFG.hasSecret)) { toast('먼저 룽봇 토큰과 비밀키를 넣고 저장해 주세요'); return; }
      drawStatus(on ? await window.rb.stop() : await window.rb.start());
    } finally { busy = false; drawStatus(); }
  };
  $('re').onclick = async function () { if (busy) return; busy = true; drawStatus(); try { drawStatus(await window.rb.restart()); } finally { busy = false; drawStatus(); } };
  $('retry').onclick = async function () { this.disabled = true; try { drawStatus(await window.rb.retry()); } finally { this.disabled = false; } };
  $('gen').onclick = async function () {
    if (CFG.hasSecret && !confirm('새 비밀키를 만들면 Cloudflare 워커의 VOICE_SECRET 도 같은 값으로 바꿔야 해요.\n만들까요?')) return;
    newSecret = await window.rb.newSecret(); var i = $('sk'); i.value = newSecret; i.type = 'text';
    $('cp').style.display = ''; $('skH').className = 'hint new';
    $('skH').textContent = '⚠️ 새 비밀키예요 · 📋 복사해서 Cloudflare 워커의 VOICE_SECRET 에 넣고, 여기서 💾 설정 저장을 눌러 주세요';
  };
  $('cp').onclick = async function () { await window.rb.copy($('sk').value); toast('비밀키를 복사했어요'); };
  $('tgL').onclick = function () { this.classList.toggle('on'); };
  $('tgA').onclick = function () { this.classList.toggle('on'); };
  $('save').onclick = async function () {
    var b = { autoStart: $('tgA').classList.contains('on'), openAtLogin: $('tgL').classList.contains('on'), api: $('api').value };
    if ($('tk').value.trim()) b.token = $('tk').value;
    if ($('sk').value.trim()) b.secret = $('sk').value;
    var j = await window.rb.save(b);
    if (!j.ok) return toast(j.error || '저장하지 못했어요');
    CFG = j.cfg; $('tk').value = ''; $('sk').value = ''; $('sk').type = 'password'; $('cp').style.display = 'none'; newSecret = '';
    $('skH').className = 'hint'; $('skH').innerHTML = 'Cloudflare 워커 → Settings → Variables and Secrets 에 <b>VOICE_SECRET</b> 이름으로 같은 값을 넣어 주세요 · <a data-u="https://dash.cloudflare.com/">Cloudflare 열기</a>';
    drawCfg(); drawStatus();
    toast((b.token || b.secret) && (ST.phase === 'running') ? '저장했어요 · ↻ 다시 연결을 누르면 적용돼요' : '설정을 저장했어요');
  };
  $('ol').onclick = function () { window.rb.openLogs(); };
  document.querySelectorAll('.lf button').forEach(function (b) { b.onclick = function () { LF = b.getAttribute('data-f'); document.querySelectorAll('.lf button').forEach(function (x) { x.classList.toggle('on', x === b); }); drawLogs(); }; });
  document.addEventListener('click', function (e) { var a = e.target.closest('a[data-u]'); if (a) { e.preventDefault(); window.rb.open(a.getAttribute('data-u')); } });

  // ══ ♟️ 롤체 수집 탭 ══
  var TS = { busy: false };
  (function () { var sel = $('tSetSel'); for (var n = 20; n >= 10; n--) { var o = document.createElement('option'); o.value = n; o.textContent = '세트 ' + n; sel.appendChild(o); } })();
  function hm(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function dur(ms) { var s = Math.round(ms / 1000); return s < 60 ? s + '초' : s < 3600 ? Math.floor(s / 60) + '분 ' + (s % 60) + '초' : Math.floor(s / 3600) + '시간 ' + Math.floor(s % 3600 / 60) + '분'; }
  function drawTft(st) {
    TS = st || TS; var t = CFG.tft || {}, p = TS.prog;
    $('tOrb').className = 'orb gold' + (TS.busy ? ' busy' : '');
    $('tT').textContent = TS.busy ? '롤체 기록 모으는 중…' : '롤체 시즌 기록 수집';
    $('tS').textContent = TS.busy ? (p && p.cid ? '[' + p.cid + '] ' : '') + ((p && p.stage) || '준비 중') : (t.hasRiot && t.hasGh && t.cids ? '랭킹에 등록된 사람들의 시즌 판 기록을 모아서 GitHub 에 올려요' : '먼저 아래 설정에 라이엇 키 · GitHub 토큰 · 커뮤니티 ID를 넣고 저장해 주세요');
    $('tGo').textContent = TS.busy ? '⏹ 멈추기' : '♟️ 새 판 모으기'; $('tGo').className = 'btn ' + (TS.busy ? 'stop' : 'gold');
    $('tFull').disabled = !!TS.busy;
    $('tProg').style.display = TS.busy ? '' : 'none';
    if (TS.busy) { $('tBar').style.width = Math.round(((p && p.pct) || 0) * 100) + '%'; $('tStage').textContent = (p && p.stage) || ''; }
    $('tA').textContent = t.auto ? t.every + '시간마다' : '꺼짐'; $('tA').className = t.auto ? 'ac' : '';
    $('tN').textContent = TS.busy ? '지금' : t.auto && TS.next ? hm(TS.next) : '-';
    $('tL').textContent = TS.last ? (TS.last.ok ? '✅ ' : '⚠️ ') + (TS.last.added ? '+' + TS.last.added + '판' : TS.last.ok ? '새 판 없음' : '실패') : '-';
    $('tD').textContent = TS.last ? dur(TS.last.took) : '-';
    $('tLast').textContent = TS.last ? '🕒 ' + hm(TS.last.at) + ' · ' + TS.last.msg : '아직 수집한 적이 없어요 · 처음 수집은 시즌 전체라 오래 걸려요 (라이엇 요청 한도 때문에 한두 시간)';
    $('tSet').textContent = t.set ? '세트 ' + t.set : '지금 시즌';
    var ti = $('tabT'); ti.className = TS.busy ? 'busy' : t.auto ? 'on' : '';
  }
  function drawTftCfg() {
    var t = CFG.tft || {};
    $('tRB').textContent = t.hasRiot ? '저장됨' : '없음'; $('tRB').className = t.hasRiot ? '' : 'no';
    $('tGB').textContent = t.hasGh ? '저장됨' : '없음'; $('tGB').className = t.hasGh ? '' : 'no';
    $('tRiot').placeholder = t.hasRiot ? '저장돼 있어요 · 바꿀 때만 넣어 주세요' : 'RGAPI-…';
    $('tGh').placeholder = t.hasGh ? '저장돼 있어요 · 바꿀 때만 넣어 주세요' : 'github_pat_… (저장소 Contents 쓰기 권한)';
    $('tCids').value = t.cids || ''; $('tSetSel').value = String(t.set || 0); $('tEvery').value = String(t.every || 2);
    $('tgT').classList.toggle('on', !!t.auto);
    $('tRepo').value = t.repo || ''; $('tBranch').value = t.branch || ''; $('tBase').value = t.base || '';
  }
  $('tgT').onclick = function () { this.classList.toggle('on'); };
  $('tSave').onclick = async function () {
    var b = { cids: $('tCids').value, set: +$('tSetSel').value, every: +$('tEvery').value, auto: $('tgT').classList.contains('on'), repo: $('tRepo').value, branch: $('tBranch').value, base: $('tBase').value };
    if ($('tRiot').value.trim()) b.riot = $('tRiot').value;
    if ($('tGh').value.trim()) b.gh = $('tGh').value;
    var j = await window.rb.tftSave(b);
    if (!j.ok) return toast(j.error || '저장하지 못했어요');
    CFG = j.cfg; $('tRiot').value = ''; $('tGh').value = ''; drawTftCfg(); drawTft(await window.rb.tftStatus()); toast('롤체 수집 설정을 저장했어요');
  };
  $('tGo').onclick = async function () {
    if (TS.busy) { await window.rb.tftStop(); toast('멈추는 중이에요 · 지금까지 받은 건 다음에 이어서 받아요'); return; }
    var t = CFG.tft || {}; if (!(t.hasRiot && t.hasGh && t.cids)) return toast('먼저 라이엇 키 · GitHub 토큰 · 커뮤니티 ID를 저장해 주세요');
    drawTft(await window.rb.tftRun({}));
  };
  $('tFull').onclick = async function () {
    var t = CFG.tft || {}; if (!(t.hasRiot && t.hasGh && t.cids)) return toast('먼저 라이엇 키 · GitHub 토큰 · 커뮤니티 ID를 저장해 주세요');
    if (!confirm('고른 시즌의 판을 처음부터 다시 확인해요.\n이미 올린 판은 건너뛰지만, 판 목록을 전부 다시 훑어서 오래 걸릴 수 있어요. 할까요?')) return;
    drawTft(await window.rb.tftRun({ full: true }));
  };
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.onclick = function () {
      var t = b.getAttribute('data-t');
      document.querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); });
      $('pane-voice').hidden = t !== 'voice'; $('pane-tft').hidden = t !== 'tft'; $('pane-yt').hidden = t !== 'yt';
      document.querySelector('.tip-tft').style.display = t === 'tft' ? '' : 'none'; document.querySelector('.tip-voice').style.display = t === 'voice' ? '' : 'none'; document.querySelector('.tip-yt').style.display = t === 'yt' ? '' : 'none';
      if (t === 'yt') ytLoadCats();
      try { localStorage.setItem('rb_tab', t); } catch (e) {}
    };
  });
  try { var _t0 = localStorage.getItem('rb_tab'); if (_t0 === 'tft' || _t0 === 'yt') document.querySelector('.tabs button[data-t=' + _t0 + ']').click(); } catch (e) {}

  // ══ 📺 룽튜브 탭 ══
  var YS = { busy: false }, YCATS = [];
  (function () { var sel = $('yN'); for (var n = 1; n <= 15; n++) { var o = document.createElement('option'); o.value = n; o.textContent = '최근 ' + n; if (n === 5) o.selected = true; sel.appendChild(o); } })();
  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) d.className = cls; if (txt != null) d.textContent = txt; return d; }
  function nSel(v) { var s = el('select', 'sel'); for (var n = 1; n <= 15; n++) { var o = el('option', null, '최근 ' + n); o.value = n; if (n === v) o.selected = true; s.appendChild(o); } return s; }
  async function ytLoadCats() {
    var j = await window.rb.ytCats(); YCATS = (j && j.cats) || [];
    var dl = $('yCats'); dl.innerHTML = ''; YCATS.forEach(function (c) { var o = document.createElement('option'); o.value = c; dl.appendChild(o); });
  }
  function drawYtCfg() {
    var y = CFG.yt || {};
    $('yId').value = y.id || ''; $('yPB').textContent = y.hasPw ? '저장됨' : '없음'; $('yPB').className = y.hasPw ? '' : 'no';
    $('yPw').placeholder = y.hasPw ? '저장돼 있어요 · 바꿀 때만 넣어 주세요' : '룽잉닷컴 마스터 비밀번호';
    $('tgY').classList.toggle('on', y.noShorts !== false);
    var L = y.channels || [], box = $('yChs'); box.innerHTML = '';
    $('yCnt').textContent = L.length ? L.filter(function (c) { return c.on !== false; }).length + '/' + L.length + '개 사용 중' : '';
    if (!L.length) box.appendChild(el('div', 'yempty', '등록한 채널이 없어요 · 위에 채널 주소와 카테고리를 넣고 추가해 주세요'));
    L.forEach(function (c, i) {
      var r = el('div', 'ych' + (c.on === false ? ' off' : '')); r.style.animationDelay = (i * 30) + 'ms';
      r.appendChild(el('div', 'yav', (c.title || '?').trim().charAt(0).toUpperCase()));
      var tx = el('div', 'ytx'), b = el('b', null, c.title || c.id); b.title = '유튜브에서 채널 열기'; b.onclick = function () { window.rb.open('https://www.youtube.com/channel/' + c.id); };
      tx.appendChild(b);
      tx.appendChild(el('small', null, c.lastAt ? '지난번 ' + ago(c.lastAt) + (c.lastErr ? ' · ⚠️ ' + c.lastErr : ' · 새 영상 ' + (c.lastAdded || 0) + '개') : '아직 저장 전' + (c.latest ? ' · 최신: ' + c.latest : '')));
      r.appendChild(tx);
      var ci = document.createElement('input'); ci.type = 'text'; ci.value = c.cat || ''; ci.placeholder = '카테고리'; ci.setAttribute('list', 'yCats'); ci.spellcheck = false;
      ci.onchange = async function () { var j = await window.rb.ytUpdate({ id: c.id, cat: ci.value }); if (j.ok) { CFG = j.cfg; toast('카테고리를 바꿨어요'); } };
      r.appendChild(ci);
      var ns = nSel(c.n || 5); ns.title = '한 번에 볼 최근 영상 수'; ns.onchange = async function () { var j = await window.rb.ytUpdate({ id: c.id, n: +ns.value }); if (j.ok) CFG = j.cfg; };
      r.appendChild(ns);
      var sw = el('span', 'sw' + (c.on !== false ? ' on' : '')); sw.title = '이 채널 쓰기 · 끄기';
      sw.onclick = async function () { var j = await window.rb.ytUpdate({ id: c.id, on: c.on === false }); if (j.ok) { CFG = j.cfg; drawYtCfg(); drawYt(); } };
      r.appendChild(sw);
      var x = el('button', 'x', '✕'); x.title = '목록에서 빼기 (저장한 영상은 그대로)';
      x.onclick = async function () { if (!confirm('"' + (c.title || c.id) + '" 채널을 목록에서 뺄까요?\n이미 룽튜브에 저장한 영상은 그대로 남아요.')) return; var j = await window.rb.ytRemove(c.id); if (j.ok) { CFG = j.cfg; drawYtCfg(); drawYt(); } };
      r.appendChild(x);
      box.appendChild(r);
    });
  }
  function drawYt(st) {
    YS = st || YS; var y = CFG.yt || {}, p = YS.prog, chs = (y.channels || []).filter(function (c) { return c.on !== false; });
    $('yOrb').className = 'orb red' + (YS.busy ? ' busy' : '');
    $('yT').textContent = YS.busy ? '최신 영상 모으는 중…' : '룽튜브 최신 영상 모으기';
    $('yS').textContent = YS.busy ? ((p && p.stage) || '준비 중') : !(y.id && y.hasPw) ? '먼저 아래 설정에 마스터 아이디 · 비밀번호를 넣고 저장해 주세요' : !chs.length ? '채널을 등록하면 버튼 한 번으로 최신 영상을 저장해요' : '채널 ' + chs.length + '개의 최신 영상을 카테고리와 함께 룽튜브에 저장해요';
    $('yGo').disabled = !!YS.busy; $('yGo').textContent = YS.busy ? '저장하는 중…' : '📺 최신 영상 저장';
    $('yProg').style.display = YS.busy ? '' : 'none';
    if (YS.busy) { $('yBar').style.width = Math.round(((p && p.pct) || 0) * 100) + '%'; $('yStage').textContent = (p && p.stage) || ''; }
    var ti = $('tabY'); if (ti) ti.className = YS.busy ? 'busy' : '';
    var L = YS.last;
    $('yLastT').textContent = L ? hm(L.at) + ' · ' + (L.ok ? '✅ ' : '⚠️ ') + (L.added ? '새 영상 ' + L.added + '개' : L.msg || '새 영상 없음') : '';
    if (YS.busy) return;
    var box = $('yList'); box.innerHTML = '';
    if (!L) { box.appendChild(el('div', 'yempty', '아직 저장한 적이 없어요 · 채널을 등록하고 위 버튼을 눌러 주세요')); return; }
    if (L.channels && L.channels.length) {
      var cr = el('div', 'ychr');
      L.channels.forEach(function (c) { cr.appendChild(el('span', null, (c.error ? '⚠️ ' : '') + (c.title || c.id) + ' · ' + (c.error ? c.error : '+' + (c.added || 0) + (c.shorts ? ' (쇼츠 ' + c.shorts + ' 뺌)' : '')))); });
      box.appendChild(cr);
    }
    if (!L.videos || !L.videos.length) { box.appendChild(el('div', 'yempty', L.ok ? '새로 저장할 영상이 없었어요 · 이미 다 룽튜브에 있어요' : (L.msg || '저장하지 못했어요'))); return; }
    L.videos.forEach(function (v, i) {
      var vid = (v.url.match(/v=([\w-]{11})/) || [])[1];
      var r = el('div', 'yv'); r.style.animationDelay = (i * 25) + 'ms'; r.title = '유튜브에서 보기';
      var im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; if (vid) im.src = 'https://i.ytimg.com/vi/' + vid + '/mqdefault.jpg'; r.appendChild(im);
      var tx = el('div', 'ytx'); tx.appendChild(el('b', null, v.title));
      var sm = el('small'); (v.categories || []).forEach(function (c) { sm.appendChild(el('em', null, c)); }); sm.appendChild(document.createTextNode((v.channel || '') + (v.publishedAt ? ' · ' + hm(v.publishedAt) : ''))); tx.appendChild(sm);
      r.appendChild(tx); r.onclick = function () { window.rb.open(v.url); };
      box.appendChild(r);
    });
  }
  $('tgY').onclick = function () { this.classList.toggle('on'); };
  $('ySave').onclick = async function () {
    var b = { id: $('yId').value, noShorts: $('tgY').classList.contains('on'), check: true };
    if ($('yPw').value) b.pw = $('yPw').value;
    this.disabled = true;
    try {
      var j = await window.rb.ytSave(b);
      if (j.cfg) CFG = j.cfg; $('yPw').value = ''; drawYtCfg(); drawYt();
      toast(j.ok ? '저장했어요 · 마스터 계정 확인 완료' : '저장은 했지만 ' + (j.error || '계정을 확인하지 못했어요'));
    } finally { this.disabled = false; }
  };
  $('yAdd').onclick = async function () {
    var input = $('yIn').value.trim(); if (!input) return toast('채널 주소나 @핸들을 넣어 주세요');
    var btn = this; btn.disabled = true; btn.textContent = '확인 중…';
    try {
      var j = await window.rb.ytAdd({ input: input, cat: $('yCat').value, n: +$('yN').value });
      if (!j.ok) return toast(j.error || '채널을 추가하지 못했어요');
      CFG = j.cfg; $('yIn').value = ''; drawYtCfg(); drawYt(); toast('채널을 추가했어요');
    } finally { btn.disabled = false; btn.textContent = '＋ 추가'; }
  };
  $('yIn').onkeydown = function (e) { if (e.key === 'Enter') $('yAdd').click(); };
  $('yGo').onclick = async function () {
    var y = CFG.yt || {};
    if (!(y.id && y.hasPw)) return toast('먼저 마스터 아이디 · 비밀번호를 저장해 주세요');
    if (!(y.channels || []).some(function (c) { return c.on !== false; })) return toast('먼저 채널을 등록해 주세요');
    drawYt(await window.rb.ytRun());
  };

  // ── 시작 ──
  window.rb.onStatus(drawStatus);
  window.rb.onLog(pushLog);
  window.rb.onTft(drawTft);
  window.rb.onYt(function (s) { drawYt(s); if (!s.busy) window.rb.cfg().then(function (c) { CFG = c; drawYtCfg(); }); });
  Promise.all([window.rb.cfg(), window.rb.status(), window.rb.logs(), window.rb.tftStatus(), window.rb.ytStatus()]).then(function (r) { CFG = r[0]; LOGS = r[2] || []; drawCfg(); drawStatus(r[1]); drawLogs(); drawTftCfg(); drawTft(r[3]); drawYtCfg(); drawYt(r[4]); });
  setInterval(function () { drawStatus(); }, 30000);   // "몇 분 전" 갱신
})();
