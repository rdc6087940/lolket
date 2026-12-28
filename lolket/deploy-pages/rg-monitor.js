/* 🖥️ 서버 상태 (마스터 전용) — Oracle 서버의 룽봇 보이스 · 내전 AI 분석
   관리자 페이지 '서버 상태' 탭과 메인 앱 계정 메뉴 '서버 상태'가 같이 써요.
   RGMon.mount(요소, { auth: () => ({ token, masterToken }) (async 가능), onData: (응답) => {} })
   서버가 마스터 로그인을 확인해요 (/monitor-status · /monitor-action). 화면에 나오는 글은 전부 이스케이프해요. */
(function () {
  if (window.RGMon) return;
  var API = 'https://api.roonging.com', LIM = { voiceMin: 15, pollMin: 30 };
  var CSS = '.rgm{--ok:#2FBF71;--warn:#E8A33D;--bad:#E05050;--run:#0AC8B9;--mut:#8A93A3;--ln:rgba(255,255,255,.08);color:#E8E0D0;font-size:13px;line-height:1.55}' +
    '.rgm *{box-sizing:border-box}.rgm-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}.rgm-top h3{margin:0;font-size:16px;font-weight:700;letter-spacing:.3px}' +
    '.rgm-top .rgm-sub{color:var(--mut);font-size:12px}.rgm-btn{appearance:none;border:1px solid var(--ln);background:rgba(255,255,255,.04);color:#E8E0D0;border-radius:8px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit}' +
    '.rgm-btn:hover{border-color:rgba(200,170,110,.5)}.rgm-btn:disabled{opacity:.5;cursor:default}.rgm-btn.pri{background:rgba(200,170,110,.16);border-color:rgba(200,170,110,.55);color:#F0E6D3}.rgm-btn.dan{border-color:rgba(224,80,80,.45);color:#F3B0B0}' +
    '.rgm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px}.rgm-card{background:rgba(255,255,255,.025);border:1px solid var(--ln);border-radius:14px;padding:14px 16px;min-width:0}' +
    '.rgm-h{display:flex;align-items:center;gap:8px;margin-bottom:10px}.rgm-h b{font-size:14px}.rgm-pill{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.05)}' +
    '.rgm-dot{width:8px;height:8px;border-radius:50%;display:inline-block;flex:none}.rgm-ok{color:var(--ok)}.rgm-ok .rgm-dot{background:var(--ok);box-shadow:0 0 8px var(--ok)}.rgm-warn{color:var(--warn)}.rgm-warn .rgm-dot{background:var(--warn)}' +
    '.rgm-bad{color:var(--bad)}.rgm-bad .rgm-dot{background:var(--bad);box-shadow:0 0 8px var(--bad)}.rgm-run{color:var(--run)}.rgm-run .rgm-dot{background:var(--run);animation:rgmP 1.2s ease-in-out infinite}.rgm-none{color:var(--mut)}.rgm-none .rgm-dot{background:var(--mut)}' +
    '@keyframes rgmP{50%{opacity:.35}}@media (prefers-reduced-motion:reduce){.rgm-run .rgm-dot{animation:none}}' +
    '.rgm-kv{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 12px;font-size:12.5px}.rgm-kv span{color:var(--mut);white-space:nowrap}.rgm-kv div{min-width:0;overflow-wrap:anywhere}' +
    '.rgm-box{margin-top:10px;border-radius:10px;padding:10px 12px;font-size:12.5px}.rgm-box.warn{background:rgba(232,163,61,.09);border:1px solid rgba(232,163,61,.3)}.rgm-box.bad{background:rgba(224,80,80,.08);border:1px solid rgba(224,80,80,.3)}.rgm-box.info{background:rgba(10,200,185,.07);border:1px solid rgba(10,200,185,.25)}' +
    '.rgm-box ul{margin:6px 0 0;padding-left:18px}.rgm-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.rgm-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}.rgm-chip{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(255,255,255,.05);color:#CFC6B4}' +
    '.rgm-bar{height:6px;border-radius:4px;background:rgba(255,255,255,.07);overflow:hidden;margin-top:3px}.rgm-bar i{display:block;height:100%;background:var(--ok)}' +
    '.rgm-alerts{margin-bottom:12px;display:flex;flex-direction:column;gap:6px}.rgm-alert{background:rgba(224,80,80,.1);border:1px solid rgba(224,80,80,.35);border-radius:10px;padding:8px 12px;font-size:12.5px}.rgm-alert b{color:#F3B0B0}' +
    '.rgm-note{background:rgba(232,163,61,.08);border:1px solid rgba(232,163,61,.28);border-radius:10px;padding:8px 12px;font-size:12px;margin-bottom:12px}' +
    '.rgm-log{margin-top:12px}.rgm-log h4{margin:0 0 8px;font-size:13px}.rgm-ll{display:flex;flex-direction:column;max-height:320px;overflow:auto;border:1px solid var(--ln);border-radius:10px}' +
    '.rgm-li{display:grid;grid-template-columns:86px 22px minmax(0,1fr);gap:6px;padding:6px 10px;border-top:1px solid var(--ln);font-size:12px}.rgm-li:first-child{border-top:0}.rgm-li time{color:var(--mut);font-variant-numeric:tabular-nums}' +
    '.rgm details{margin-top:8px}.rgm summary{cursor:pointer;color:var(--mut);font-size:12px}.rgm pre{white-space:pre-wrap;word-break:break-all;font-size:11px;background:rgba(0,0,0,.25);border-radius:8px;padding:8px;max-height:240px;overflow:auto;margin:6px 0 0}' +
    '.rgm-empty{color:var(--mut);font-size:12.5px}.rgm-err{color:#F3B0B0}';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function kst(ms) { if (!ms) return '—'; var d = new Date(ms + 9 * 3600e3), p = function (n) { return (n < 10 ? '0' : '') + n; }; return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()); }
  function ago(ms, now) { if (!ms) return '—'; var s = Math.max(0, Math.round((now - ms) / 1000)); return s < 60 ? '방금' : s < 3600 ? Math.round(s / 60) + '분 전' : s < 86400 ? Math.round(s / 3600) + '시간 전' : Math.round(s / 86400) + '일 전'; }
  function when(ms, now) { return '<span title="' + esc(kst(ms)) + ' (한국 시간)">' + esc(ago(ms, now)) + '</span>'; }
  function dur(sec) { sec = Math.round(+sec || 0); if (!sec) return '—'; if (sec >= 172800) return Math.floor(sec / 86400) + '일 ' + Math.floor(sec % 86400 / 3600) + '시간'; var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? h + '시간 ' + m + '분' : m ? m + '분' : sec + '초'; }
  function pill(cls, t) { return '<span class="rgm-pill rgm-' + cls + '"><i class="rgm-dot"></i>' + esc(t) + '</span>'; }
  function num(n) { return (+n || 0).toLocaleString('ko-KR'); }
  function pct(x) { return x == null ? '—' : (x * 100).toFixed(1) + '%'; }

  function voiceCard(v, now) {
    var h = '<div class="rgm-card"><div class="rgm-h">🎙️ <b>룽봇 보이스</b>';
    if (!v || !v.at) return h + pill('none', '연결된 적 없음') + '</div><div class="rgm-empty">서버에서 룽봇 보이스를 켜면 5분 안에 여기에 나와요.</div></div>';
    var stale = now - v.at > LIM.voiceMin * 60e3;
    h += stale ? pill('bad', '응답 없음') : (v.ready && v.phase === 'running') ? pill('ok', '정상') : pill('warn', v.phase === 'running' ? '연결 끊김' : '멈춤') ;
    h += '</div><div class="rgm-kv">' +
      '<span>마지막 보고</span><div>' + when(v.at, now) + '</div>' +
      '<span>봇</span><div>' + esc(v.tag || '—') + '</div>' +
      '<span>디스코드 서버</span><div>' + num(v.guilds) + '개</div>' +
      '<span>지금 세는 인원</span><div>' + num(v.live) + '명 <span style="color:var(--mut)">(이번 구간 ' + num(v.people) + '명)</span></div>' +
      '<span>보낼 기록</span><div>' + (v.pending ? '<b class="rgm-err">' + num(v.pending) + '개 대기</b>' : '없음') + '</div>' +
      '<span>마지막 전송</span><div>' + (v.sentAt ? when(v.sentAt, now) + ' · ' + esc(v.sentInfo) : '—') + '</div>' +
      '<span>켜진 지</span><div>' + esc(dur(v.upSec)) + '</div>' +
      '<span>버전</span><div>' + esc(v.ver || '—') + '</div></div>';
    if (v.error) h += '<div class="rgm-box bad">⚠️ ' + esc(v.error) + '</div>';
    if (stale) h += '<div class="rgm-box bad">' + esc(ago(v.at, now)) + '부터 소식이 없어요. 서버가 꺼졌거나 프로그램이 멈췄을 수 있어요.<br><code>sudo systemctl status roong-voice</code> 로 확인해 주세요.</div>';
    return h + '</div>';
  }

  function labCard(l, cmd, now) {
    var h = '<div class="rgm-card"><div class="rgm-h">🧠 <b>내전 AI 분석</b>';
    if (!l || !l.pollAt) return h + pill('none', '연결된 적 없음') + '</div><div class="rgm-empty">서버에 분석 랩을 설치하면 10분 안에 여기에 나와요.</div></div>';
    var run = l.run || {}, stale = now - l.pollAt > LIM.pollMin * 60e3, running = l.running && run.phase === 'running';
    h += stale ? pill('bad', '응답 없음') : running ? pill('run', '실행 중') : run.phase === 'fail' ? pill('bad', '실패') : l.held ? pill('warn', '보류') : run.phase ? pill('ok', '정상') : pill('none', '첫 실행 기다리는 중');
    h += '</div><div class="rgm-kv">';
    if (running) h += '<span>지금</span><div><b>' + esc(run.step || '준비 중') + '</b> · ' + when(run.at, now) + ' 시작</div>';
    else h += '<span>마지막 실행</span><div>' + (run.at ? esc(kst(run.at)) + ' · ' + esc(dur(run.secs)) + ' · ' + esc({ done: '끝', held: '끝 (보류)', fail: '실패' }[run.phase] || '—') : '아직 없음') + '</div>';
    var up = l.upload || {};
    h += '<span>사이트 반영</span><div>' + (up.state === 'published' ? '<b class="rgm-ok">올림</b> · ' + when(up.at, now) + (up.why ? ' · ' + esc(up.why) : '') : up.state === 'held' ? '<b class="rgm-warn">보류 중</b>' : up.state === 'skipped' ? '안 올림 · ' + esc(up.why || '') : '—') + (up.version ? ' <span style="color:var(--mut)">(' + esc(up.version) + ')</span>' : '') + '</div>';
    var st = l.stats || {};
    if (st.games) h += '<span>경기 수</span><div>' + num(st.games) + '경기 · 정확도 ' + esc(pct(st.acc)) + '</div>';
    h += '<span>예약</span><div>매일 새벽 4시 (한국 시간)</div>' +
      '<span>서버 응답</span><div>' + when(l.pollAt, now) + (l.host ? ' · ' + esc(l.host) : '') + '</div></div>';
    if (st.communities && st.communities.length) h += '<div class="rgm-chips">' + st.communities.map(function (c) { return '<span class="rgm-chip">' + esc(c.name) + ' ' + num(c.games) + '</span>'; }).join('') + '</div>';
    if (l.held) h += '<div class="rgm-box warn"><b>⏸️ 이 결과는 올리지 않고 보류했어요</b> <span style="color:var(--mut)">(' + esc(l.held.version) + ' · ' + esc(kst(l.held.at)) + ')</span><ul>' +
      (l.held.reasons || []).map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' +
      '<div style="margin-top:6px;color:var(--mut)">일부러 바꾼 게 맞다면(멤버 필터 · 수집 기간 등) 올려도 돼요. 이후에는 이 결과를 기준으로 비교해요.</div>' +
      '<div class="rgm-acts"><button class="rgm-btn pri" data-op="publish"' + (cmd ? ' disabled' : '') + '>이 결과 사이트에 올리기</button></div></div>';
    if (run.phase === 'fail' && l.lastFail) h += '<div class="rgm-box bad"><b>❌ 실패</b> · ' + esc(kst(l.lastFail.at)) + '<br>' + esc(l.lastFail.err) +
      (l.lastFail.tail && l.lastFail.tail.length ? '<details><summary>최근 기록 보기</summary><pre>' + esc(l.lastFail.tail.join('\n')) + '</pre></details>' : '') + '</div>';
    if (stale) h += '<div class="rgm-box bad">' + esc(ago(l.pollAt, now)) + '부터 소식이 없어요. <code>systemctl list-timers roong-lab*</code> 로 예약이 살아 있는지 확인해 주세요.</div>';
    if (cmd) h += '<div class="rgm-box info">⏳ 명령 대기 중: <b>' + esc(cmd.op === 'publish' ? '보류 결과 올리기' : '지금 실행') + '</b> · ' + esc(cmd.by || '') + ' · ' + when(cmd.at, now) + '<br><span style="color:var(--mut)">서버가 10분 안에 가져가요</span><div class="rgm-acts"><button class="rgm-btn" data-op="cancel">명령 취소</button></div></div>';
    else if (l.lastCmd) h += '<div style="margin-top:8px;font-size:12px;color:var(--mut)">마지막 명령: ' + esc(l.lastCmd.op === 'publish' ? '보류 결과 올리기' : l.lastCmd.op === 'run' ? '지금 실행' : l.lastCmd.op) + ' · ' + (l.lastCmd.ok ? '완료' : '<span class="rgm-err">실패</span>') + (l.lastCmd.msg ? ' · ' + esc(l.lastCmd.msg) : '') + ' · ' + when(l.lastCmd.at, now) + '</div>';
    h += '<div class="rgm-acts"><button class="rgm-btn" data-op="run"' + (running || cmd ? ' disabled' : '') + '>지금 분석 실행</button></div>';
    return h + '</div>';
  }

  function sysCard(S, now) {
    var v = S.voice || {}, l = S.lab || {}, s = (v.at || 0) >= (l.pollAt || 0) ? (v.sys || l.sys) : (l.sys || v.sys), host = v.host || l.host;
    var h = '<div class="rgm-card"><div class="rgm-h">🖥️ <b>서버</b>' + (host ? '<span class="rgm-pill rgm-none">' + esc(host) + '</span>' : '') + '</div>';
    if (!s) return h + '<div class="rgm-empty">서버 정보가 아직 없어요.</div></div>';
    var used = s.diskFreePct == null ? null : Math.max(0, Math.min(100, 100 - s.diskFreePct)), col = used == null ? 'var(--ok)' : used > 90 ? 'var(--bad)' : used > 75 ? 'var(--warn)' : 'var(--ok)';
    h += '<div class="rgm-kv"><span>디스크</span><div>' + (s.diskFreeGb != null ? esc(s.diskFreeGb) + 'GB 남음 (' + esc(s.diskFreePct) + '%)' : '—') +
      (used != null ? '<div class="rgm-bar"><i style="width:' + used + '%;background:' + col + '"></i></div>' : '') + '</div>' +
      '<span>메모리 여유</span><div>' + (s.memFreePct != null ? esc(s.memFreePct) + '%' : '—') + '</div>' +
      '<span>부하</span><div>' + (s.load != null ? esc(s.load) : '—') + (s.cpus ? ' <span style="color:var(--mut)">(코어 ' + esc(s.cpus) + '개)</span>' : '') + '</div>' +
      '<span>서버 켜진 지</span><div>' + esc(dur(s.upSec)) + '</div></div>';
    if (used != null && used > 90) h += '<div class="rgm-box bad">디스크가 거의 찼어요. 분석 DB 가 더 커지면 멈출 수 있어요.</div>';
    return h + '</div>';
  }

  var ICON = { voice: '🎙️', lab: '🧠', alert: '🔔' };
  function render(el, j, opt) {
    var now = j.now || Date.now(), S = j.state || {}, A = j.alerts || {}, n = j.notify || {}, h = '';
    h += '<div class="rgm-top">' + (opt && opt.noTitle ? '' : '<h3>서버 상태</h3>') + '<span class="rgm-sub">확인 ' + esc(kst(Date.now())) + '</span><button class="rgm-btn" data-op="refresh" style="margin-left:auto">새로고침</button></div>';
    if (!n.ids) h += '<div class="rgm-note">🔔 문제가 생겨도 알림을 받을 사람이 없어요. 관리자 페이지 → 시스템 설정 → <b>어드민 알림</b>에 디스코드 ID 를 넣어 주세요.</div>';
    else if (n.off) h += '<div class="rgm-note">🔕 어드민 알림에서 <b>서버 상태</b> 알림이 꺼져 있어요.</div>';
    else if (!n.push) h += '<div class="rgm-note">앱 푸시 키가 없어서 문제가 생기면 디스코드 DM 으로만 알려요.</div>';
    var ak = Object.keys(A);
    if (ak.length) h += '<div class="rgm-alerts">' + ak.map(function (k) { var a = A[k] || {}; return '<div class="rgm-alert"><b>🚨 ' + esc(a.t) + '</b> · ' + when(a.at, now) + (a.b ? '<br>' + esc(a.b) : '') + '</div>'; }).join('') + '</div>';
    h += '<div class="rgm-grid">' + voiceCard(S.voice, now) + labCard(S.lab, (j.cmd || {}).lab, now) + sysCard(S, now) + '</div>';
    var log = j.log || [];
    h += '<div class="rgm-log"><h4>최근 기록</h4>' + (log.length ? '<div class="rgm-ll">' + log.map(function (x) { return '<div class="rgm-li"><time title="' + esc(kst(x.at)) + '">' + esc(kst(x.at)) + '</time><span>' + (ICON[x.svc] || '•') + '</span><div>' + esc(x.msg) + '</div></div>'; }).join('') + '</div>' : '<div class="rgm-empty">아직 기록이 없어요.</div>') + '</div>';
    el.innerHTML = h;
  }

  function mount(el, opt) {
    if (!el) return;
    if (!document.getElementById('rgm-css')) { var st = document.createElement('style'); st.id = 'rgm-css'; st.textContent = CSS; document.head.appendChild(st); }
    el.classList.add('rgm');
    if (el._rgmT) clearInterval(el._rgmT);
    var busy = false;
    function auth() { return Promise.resolve(opt && opt.auth ? opt.auth() : {}).then(function (a) { return a || {}; }); }
    function call(path, body) {
      return auth().then(function (a) {
        return fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Session-Token': a.token || '' }, body: JSON.stringify(Object.assign({ token: a.token || '', masterToken: a.masterToken || undefined }, body || {})) })
          .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'HTTP ' + r.status }; }); });
      });
    }
    function load() {
      if (busy || !el.isConnected) return; busy = true;
      if (!el.firstChild) el.innerHTML = '<div class="rgm-empty">불러오는 중…</div>';
      call('/monitor-status').then(function (j) {
        if (!j || !j.ok) { el.innerHTML = '<div class="rgm-err">서버 상태를 불러오지 못했어요 · ' + esc((j && j.error) || '') + '</div><div class="rgm-acts"><button class="rgm-btn" data-op="refresh">다시 시도</button></div>'; return; }
        render(el, j, opt);
        try { opt && opt.onData && opt.onData(j); } catch (e) {}
      }).catch(function (e) { el.innerHTML = '<div class="rgm-err">연결하지 못했어요 · ' + esc(e && e.message) + '</div>'; })
        .then(function () { busy = false; });
    }
    el.onclick = function (e) {
      var b = e.target.closest && e.target.closest('[data-op]'); if (!b || b.disabled) return;
      var op = b.getAttribute('data-op');
      if (op === 'refresh') return load();
      var ask = { publish: '보류한 결과를 사이트에 올릴까요?\n올리면 이후 분석은 이 결과를 기준으로 비교해요.', run: '지금 내전 분석을 실행할까요?\n서버가 10분 안에 시작해요 (수집 → 학습 → 검사).', cancel: '남긴 명령을 취소할까요?' }[op];
      if (ask && !confirm(ask)) return;
      b.disabled = true;
      call('/monitor-action', { op: op }).then(function (j) {
        if (!j || !j.ok) alert((j && j.error) || '처리하지 못했어요');
        load();
      }).catch(function () { alert('연결하지 못했어요'); b.disabled = false; });
    };
    load();
    el._rgmT = setInterval(function () { if (!el.isConnected) { clearInterval(el._rgmT); return; } if (document.visibilityState === 'visible') load(); }, 30000);
    return { reload: load };
  }
  window.RGMon = { mount: mount, _render: render };
})();
