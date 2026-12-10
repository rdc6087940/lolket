/* ══ 💰 내 지갑 (커뮤니티 포인트) — stats · 마이페이지에서 같이 써요 ══
 *  window.ptWalletOpen(cid) : 지갑 창 열기 (디스코드 로그인 필요 · 소환사 계정 등록한 사람만 지갑 생성)
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com/points';
  var CSS = "" +
    ".ptw-ov{position:fixed;inset:0;z-index:9800;background:rgba(2,5,9,.72);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:14px;font-family:'IBM Plex Sans KR',sans-serif}" +
    ".ptw{width:min(440px,100%);max-height:92vh;display:flex;flex-direction:column;background:#0E151D;border:1px solid rgba(240,198,97,.3);border-radius:16px;overflow:hidden;color:#E8EDF3;box-shadow:0 24px 60px rgba(0,0,0,.6)}" +
    ".ptw-h{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.06)}.ptw-h b{font-size:15px}.ptw-h .x{margin-left:auto;background:none;border:0;color:#8B95A3;font-size:20px;cursor:pointer}" +
    ".ptw-b{padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px}" +
    ".ptw-card{position:relative;padding:20px 18px;border-radius:14px;background:radial-gradient(120% 140% at 100% 0%,rgba(255,213,74,.22),transparent 55%),linear-gradient(150deg,#2A2110,#15110A 60%,#0F0C08);border:1px solid rgba(255,213,74,.35);overflow:hidden}" +
    ".ptw-card::after{content:'';position:absolute;right:-30px;top:-30px;width:130px;height:130px;border-radius:50%;border:16px solid rgba(255,213,74,.08)}" +
    ".ptw-card small{font-size:11.5px;color:#C9B27A;font-weight:700;letter-spacing:.5px}" +
    ".ptw-bal{font-size:34px;font-weight:900;margin-top:4px;color:#FFE08A;font-variant-numeric:tabular-nums;letter-spacing:-.5px}.ptw-bal em{font-style:normal;font-size:15px;margin-left:6px;color:#E8C96A}" +
    ".ptw-sub{font-size:11.5px;color:#A89A78;margin-top:6px}" +
    ".ptw-acts{display:flex;gap:6px}.ptw-acts button,.ptw-btn{flex:1;height:40px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#E8EDF3;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer}" +
    ".ptw-acts button:disabled,.ptw-btn:disabled{opacity:.45;cursor:default}.ptw-pri{background:linear-gradient(135deg,#FFD34D,#F0A030)!important;color:#1A1205!important;border:0!important}" +
    ".ptw-send{display:none;flex-direction:column;gap:8px;padding:12px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08)}.ptw-send.on{display:flex}" +
    ".ptw-send input{height:36px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:#0A1017;color:#E8EDF3;padding:0 10px;font-family:inherit;font-size:13px}" +
    ".ptw-sug{display:flex;flex-direction:column;max-height:150px;overflow-y:auto;border-radius:8px;background:#0A1017}.ptw-sug button{text-align:left;padding:7px 10px;background:none;border:0;border-bottom:1px solid rgba(255,255,255,.05);color:#C9D1DC;font-family:inherit;font-size:12.5px;cursor:pointer}.ptw-sug button:hover{background:rgba(255,213,74,.08)}" +
    ".ptw-to{font-size:12.5px;color:#FFE08A;font-weight:700}.ptw-fee{font-size:11.5px;color:#8B95A3}.ptw-err{font-size:12px;color:#FF8A8A;min-height:15px}" +
    ".ptw-hl{display:flex;flex-direction:column;gap:2px}.ptw-hh{font-size:12px;color:#8B95A3;font-weight:800;margin:4px 0}" +
    ".ptw-it{display:grid;grid-template-columns:30px 1fr auto;gap:8px;align-items:center;padding:8px 6px;border-bottom:1px solid rgba(255,255,255,.04)}" +
    ".ptw-it i{font-style:normal;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.05);font-size:14px}" +
    ".ptw-it b{display:block;font-size:12.5px}.ptw-it small{font-size:10.5px;color:#7A8594}.ptw-it .am{text-align:right;font-weight:900;font-size:13.5px;font-variant-numeric:tabular-nums}.ptw-it .am small{display:block;font-weight:600}" +
    ".ptw-it .p{color:#5BE38B}.ptw-it .m{color:#FF8A8A}" +
    ".ptw-empty{padding:26px 10px;text-align:center;color:#8B95A3;font-size:13px;line-height:1.7}.ptw-empty b{display:block;color:#E8EDF3;font-size:15px;margin-bottom:4px}" +
    ".ptw-tabs{display:flex;gap:4px;padding:8px 12px 0;border-bottom:1px solid rgba(255,255,255,.06)}.ptw-tabs button{flex:1;height:32px;border:0;border-radius:8px 8px 0 0;background:transparent;color:#8B95A3;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer}.ptw-tabs button.on{background:rgba(255,213,74,.12);color:#FFE08A}" +
    ".ptw-b > .ptw-btn{flex:none;min-height:42px;width:100%}" +
    ".ptw-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9900;padding:9px 16px;border-radius:9px;background:#0E151D;border:1px solid rgba(255,213,74,.45);color:#FFE08A;font-size:13px;font-weight:800;font-family:'IBM Plex Sans KR',sans-serif}";
  if (!document.getElementById('ptw-css')) { var st = document.createElement('style'); st.id = 'ptw-css'; st.textContent = CSS; document.head.appendChild(st); }

  var W = { cid: '', data: null, dir: null, to: null, busy: false, tab: 'w' };
  function needShop(cb) { if (window.ptShopEmbed) return cb(); var s = document.createElement('script'); s.src = 'points-shop.js?v=8'; s.onload = cb; s.onerror = function () { alert('상점을 불러오지 못했어요. 새로고침해 주세요.'); }; document.head.appendChild(s); }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function myId() { try { var u = (typeof _discordUser !== 'undefined' && _discordUser) || JSON.parse(sessionStorage.getItem('discord_user') || 'null'); return u ? String(u.id) : ''; } catch (e) { return ''; } }
  function dtoken() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken && j.user && String(j.user.id) === myId()) t = j.dtoken; } catch (e) {} }
    return t;
  }
  async function post(body) {
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: W.cid, dtoken: dtoken() }, body)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { var er = new Error(j.error || ('오류 ' + r.status)); er.j = j; throw er; }
    return j;
  }
  function toast(m) { var d = document.createElement('div'); d.className = 'ptw-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2400); }
  var KIND = { create: ['🎉', '지갑 생성'], grant: ['🎁', '지급'], revoke: ['↩️', '회수'], attend: ['📅', '출석 보상'], send: ['💸', '송금'], cfg: ['⚙️', '설정'], buy: ['🛍️', '상점 구매'], refund: ['↩️', '상점 환불'], match: ['⚔️', '내전 보상'], csv: ['📄', 'CSV 반영'], link: ['🔗', '디스코드 연동'] };
  function ago(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  function shell() {
    var ov = document.getElementById('ptw-ov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'ptw-ov'; ov.className = 'ptw-ov'; ov.onclick = function (e) { if (e.target === ov) close(); }; document.body.appendChild(ov); }
    return ov;
  }
  function close() { var ov = document.getElementById('ptw-ov'); if (ov) ov.remove(); }
  function render() {
    var ov = shell(), d = W.data, cfg = (d && d.cfg) || { unit: 'RC', name: '룽코인', feePct: 0, attend: {} };
    var h = '<div class="ptw"><div class="ptw-h">🪙 <b>내 ' + esc(cfg.name) + ' 지갑</b><button class="x" onclick="ptWalletClose()">✕</button></div>' +
      '<div class="ptw-tabs">' + [['w', '🪙 지갑'], ['s', '🛍️ 상점'], ['i', '🎒 보관함']].map(function (t) { return '<button class="' + (W.tab === t[0] ? 'on' : '') + '" onclick="ptWalletTab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div><div class="ptw-b">';
    if (W.tab !== 'w') { ov.innerHTML = h + '<div id="ptw-sub"></div></div></div>'; var sub = document.getElementById('ptw-sub'); needShop(function () { if (W.tab === 's') window.ptShopEmbed(sub, W.cid); else window.ptShopInv(sub, W.cid); }); return; }
    if (!myId() || !dtoken()) {
      h += '<div class="ptw-empty"><b>디스코드 로그인이 필요해요</b>' + (myId() ? '지갑을 쓰려면 디스코드에 한 번 다시 로그인해 주세요' : '오른쪽 위 디스코드 로그인 후 이용할 수 있어요') + '</div>';
    } else if (!d) {
      h += '<div class="ptw-empty">불러오는 중…</div>';
    } else if (!d.wallet && d.linked === false) {
      // 소환사 등록이 아직 없으면: 닉네임#태그로 라이엇 계정을 확인하고 바로 등록 + 지갑 만들기
      h += '<div class="ptw-empty"><b>소환사 계정을 등록하고 지갑을 만들어요</b>이 커뮤니티의 ' + esc(cfg.name) + '(' + esc(cfg.unit) + ')를 받고 쓰려면 내 소환사 계정이 필요해요.<br><small>내전을 안 해 봤어도 라이엇 계정만 있으면 돼요 · 관리자가 미리 만들어 둔 같은 소환사 지갑이 있으면 자동으로 합쳐져요</small></div>' +
        '<div class="ptw-send" style="display:flex"><input id="ptw-riot" placeholder="닉네임#태그 (예: Hide on bush#KR1)" maxlength="52" onkeydown="if(event.key===\'Enter\')ptWalletLink()"></div>' +
        '<div class="ptw-err" id="ptw-err"></div><button class="ptw-btn ptw-pri" onclick="ptWalletLink()">등록하고 지갑 만들기</button>';
    } else if (!d.wallet) {
      h += '<div class="ptw-empty"><b>아직 지갑이 없어요</b>이 커뮤니티의 ' + esc(cfg.name) + '(' + esc(cfg.unit) + ')를 받고 보내려면 지갑을 만들어 주세요.</div>' +
        '<div class="ptw-err" id="ptw-err"></div><button class="ptw-btn ptw-pri" onclick="ptWalletCreate()">지갑 만들기</button>';
    } else {
      var w = d.wallet, att = cfg.attend || {}, attDone = w.lastAtt === d.today;
      h += '<div class="ptw-card"><small>' + esc(cfg.name) + ' 잔액</small><div class="ptw-bal">' + fmt(w.bal) + '<em>' + esc(cfg.unit) + '</em></div>' +
        '<div class="ptw-sub">' + esc(w.ln || '') + ' · 받은 ' + fmt(w.inS) + ' · 쓴 ' + fmt(w.outS) + '</div></div>' +
        '<div class="ptw-acts">' + (att.on && att.amt > 0 ? '<button class="' + (attDone ? '' : 'ptw-pri') + '" onclick="ptWalletAttend()"' + (attDone ? ' disabled' : '') + '>' + (attDone ? '✓ 오늘 출석 완료' : '📅 출석 +' + fmt(att.amt)) + '</button>' : '') +
        (cfg.sendOn === false ? '<button disabled title="관리자가 유저 간 송금을 꺼 두었어요">💸 보내기 (꺼짐)</button>' : '<button onclick="ptWalletSendToggle()">💸 보내기</button>') + '</div>' +
        '<div class="ptw-send" id="ptw-send"><input id="ptw-q" placeholder="받는 사람 소환사 이름 검색" oninput="ptWalletFind(this.value)"><div class="ptw-sug" id="ptw-sug"></div><div class="ptw-to" id="ptw-to"></div>' +
          '<input id="ptw-amt" type="number" min="1" placeholder="보낼 금액 (' + esc(cfg.unit) + ')" oninput="ptWalletFee()"><input id="ptw-memo" maxlength="60" placeholder="메모 (선택)">' +
          '<div class="ptw-fee" id="ptw-fee">' + (cfg.feePct > 0 ? '송금 수수료 ' + cfg.feePct + '% (수수료는 사라져요)' : '수수료 없음') + '</div><div class="ptw-err" id="ptw-err"></div>' +
          '<button class="ptw-btn ptw-pri" onclick="ptWalletSend()">보내기</button></div>' +
        '<div class="ptw-hh">최근 내역</div><div class="ptw-hl">' + (d.hist.length ? d.hist.map(function (x) {
          var k = KIND[x.k] || ['•', x.k], me = myId(), plus = x.to === me && x.k !== 'revoke', minus = x.fr === me;
          var amt = x.k === 'create' ? '' : (minus ? '<span class="m">-' + fmt((x.a || 0) + (x.f || 0)) + '</span>' : plus ? '<span class="p">+' + fmt(x.a) + '</span>' : '');
          var who = x.k === 'send' ? (minus ? '→ ' + (x.tn || '') : '← ' + (x.fn || '')) : x.by ? '관리자 ' + x.by : '';
          var bal = minus ? x.b1 : x.b2;
          return '<div class="ptw-it"><i>' + k[0] + '</i><div><b>' + k[1] + (who ? ' <small>' + esc(who) + '</small>' : '') + '</b><small>' + ago(x.t) + (x.m ? ' · ' + esc(x.m) : '') + (x.f ? ' · 수수료 ' + fmt(x.f) : '') + '</small></div><div class="am">' + amt + (bal != null ? '<small>잔액 ' + fmt(bal) + '</small>' : '') + '</div></div>';
        }).join('') : '<div class="ptw-empty">아직 내역이 없어요</div>') + '</div>';
    }
    ov.innerHTML = h + '</div></div>';
  }
  async function load() {
    W.data = null; render();
    if (!myId() || !dtoken()) return;
    try { W.data = await post({ op: 'me' }); } catch (e) { W.data = { cfg: null, wallet: null, hist: [] }; toast(e.message); }
    render();
    if (W.data && W.data.merged) toast('🔗 관리자가 만들어 둔 소환사 지갑을 내 지갑에 합쳤어요 (+' + fmt(W.data.merged.amount) + ')');
  }
  window.ptWalletOpen = function (cid) { W.tab = 'w'; W.cid = cid || (typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''); W.to = null; if (!W.cid) { alert('커뮤니티 정보가 없어요'); return; } load(); };
  window.ptWalletClose = close;
  window.ptWalletTab = function (t) { W.tab = t; if (t === 'w') load(); else render(); };
  window.ptWalletLink = async function () {
    var v = (document.getElementById('ptw-riot') || {}).value || '', i = v.lastIndexOf('#'), er = document.getElementById('ptw-err');
    if (i <= 0 || !v.slice(i + 1).trim()) { if (er) er.textContent = '닉네임#태그 꼴로 넣어 주세요 (예: Hide on bush#KR1)'; return; }
    if (er) er.textContent = '라이엇 계정을 확인하는 중…';
    try {
      var j = await post({ op: 'link-create', name: v.slice(0, i).trim(), tag: v.slice(i + 1).trim() });
      toast(j.merged ? '등록 완료 · 관리자가 만들어 둔 지갑을 합쳤어요 (+' + fmt(j.merged.amount) + ')' : '등록하고 지갑을 만들었어요!');
      await load();
    } catch (e) { if (er) er.textContent = e.message; }
  };
  window.ptWalletCreate = async function () {
    if (W.busy) return; W.busy = true;
    try { await post({ op: 'create' }); toast('지갑을 만들었어요!'); await load(); }
    catch (e) { var el = document.getElementById('ptw-err'); if (el) el.textContent = e.message; }
    W.busy = false;
  };
  window.ptWalletAttend = async function () {
    if (W.busy) return; W.busy = true;
    try { var j = await post({ op: 'attend' }); toast('출석 보상 +' + fmt(j.amt) + ' ' + (W.data.cfg.unit || '')); await load(); } catch (e) { toast(e.message); }
    W.busy = false;
  };
  window.ptWalletSendToggle = async function () {
    var el = document.getElementById('ptw-send'); if (!el) return; el.classList.toggle('on');
    if (el.classList.contains('on') && !W.dir) { try { W.dir = (await post({ op: 'dir' })).list || []; } catch (e) { W.dir = []; } }
  };
  window.ptWalletFind = function (q) {
    q = String(q || '').trim().toLowerCase(); var box = document.getElementById('ptw-sug'); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    var me = myId(), L = (W.dir || []).filter(function (x) { return x[0] !== me && ((x[1] || '').toLowerCase().indexOf(q) >= 0 || (x[2] || '').toLowerCase().indexOf(q) >= 0); }).slice(0, 20);
    box.innerHTML = L.length ? L.map(function (x) { return '<button type="button" onclick="ptWalletPick(\'' + x[0] + '\')">' + esc(x[1] || '-') + (x[2] ? ' <small style="color:#7289da">@' + esc(x[2]) + '</small>' : '') + '</button>'; }).join('') : '<button type="button" disabled>지갑이 있는 사람 중에 없어요</button>';
  };
  window.ptWalletPick = function (did) {
    var x = (W.dir || []).find(function (y) { return y[0] === did; }); W.to = did;
    document.getElementById('ptw-to').textContent = '받는 사람: ' + (x ? x[1] : did); document.getElementById('ptw-sug').innerHTML = ''; document.getElementById('ptw-q').value = '';
    window.ptWalletFee();
  };
  window.ptWalletFee = function () {
    var cfg = W.data && W.data.cfg, el = document.getElementById('ptw-fee'); if (!cfg || !el) return;
    var a = Math.floor(+document.getElementById('ptw-amt').value || 0), f = cfg.feePct > 0 && a > 0 ? Math.ceil(a * cfg.feePct / 100) : 0;
    el.textContent = a > 0 ? '보내는 금액 ' + fmt(a) + ' + 수수료 ' + fmt(f) + ' = 내 지갑에서 ' + fmt(a + f) + ' ' + cfg.unit + ' 나가요' + (f ? ' (수수료는 사라져요)' : '') : (cfg.feePct > 0 ? '송금 수수료 ' + cfg.feePct + '% (수수료는 사라져요)' : '수수료 없음');
  };
  window.ptWalletSend = async function () {
    var err = document.getElementById('ptw-err'), a = Math.floor(+document.getElementById('ptw-amt').value || 0);
    if (!W.to) { err.textContent = '받는 사람을 골라 주세요'; return; }
    if (a < 1) { err.textContent = '금액을 넣어 주세요'; return; }
    if (W.busy) return; W.busy = true; err.textContent = '';
    try { await post({ op: 'send', to: W.to, amt: a, memo: document.getElementById('ptw-memo').value }); toast(fmt(a) + ' ' + W.data.cfg.unit + '을(를) 보냈어요'); W.to = null; await load(); }
    catch (e) { err.textContent = e.message; }
    W.busy = false;
  };
})();
