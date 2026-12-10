/* ══ 🧭 포인트 경제 가이드 튜토리얼 ══
 *  points-admin.js 의 "🧭 가이드" 버튼으로 켜고 꺼요 (ptGuide.toggle)
 *  화면의 실제 칸을 하나씩 비추면서(스포트라이트) 설명해요 · 경제 · 로그 → 상점 관리 → 매치 보상 관리 순서
 *  권한이 없어 안 보이는 칸은 건너뛰어요 · ← → 키로 이동 · Esc 로 끄기
 */
(function () {
  'use strict';
  var CSS = [
    ".ptg-block{position:fixed;inset:0;z-index:9940;background:transparent}",
    ".ptg-hole{position:fixed;z-index:9950;border-radius:12px;pointer-events:none;box-shadow:0 0 0 9999px rgba(3,6,10,.74);transition:top .45s cubic-bezier(.3,.8,.3,1),left .45s cubic-bezier(.3,.8,.3,1),width .45s cubic-bezier(.3,.8,.3,1),height .45s cubic-bezier(.3,.8,.3,1),opacity .3s}",
    ".ptg-hole::after{content:'';position:absolute;inset:-4px;border-radius:14px;border:2px solid #5AB0FF;animation:ptgPulse 1.8s ease-out infinite}",
    ".ptg-hole.none{box-shadow:0 0 0 9999px rgba(3,6,10,.82)}.ptg-hole.none::after{display:none}",
    "@keyframes ptgPulse{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(1.04)}}",
    ".ptg-tip{position:fixed;z-index:9960;width:min(380px,calc(100vw - 24px));background:linear-gradient(180deg,#111B26,#0C131B);border:1px solid rgba(90,176,255,.5);border-radius:14px;padding:16px 16px 12px;color:#E8EDF3;font-family:'IBM Plex Sans KR',sans-serif;box-shadow:0 18px 50px rgba(0,0,0,.55);transition:top .45s cubic-bezier(.3,.8,.3,1),left .45s cubic-bezier(.3,.8,.3,1)}",
    ".ptg-tip.center{left:50%!important;top:50%!important;transform:translate(-50%,-50%);width:min(440px,calc(100vw - 24px))}",
    ".ptg-in{animation:ptgIn .38s cubic-bezier(.3,.8,.3,1.2)}@keyframes ptgIn{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}",
    ".ptg-tip.center .ptg-in{animation-name:ptgInC}@keyframes ptgInC{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}",
    ".ptg-chap{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:10px}.ptg-chap button{height:22px;padding:0 9px;border-radius:11px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#7A8594;font-family:inherit;font-size:10.5px;font-weight:700;cursor:pointer}.ptg-chap button.on{background:rgba(90,176,255,.16);border-color:rgba(90,176,255,.5);color:#8CC8FF}",
    ".ptg-h{display:flex;align-items:center;gap:10px;margin-bottom:6px}.ptg-ic{font-size:26px;line-height:1;animation:ptgBob 2.4s ease-in-out infinite}@keyframes ptgBob{50%{transform:translateY(-3px) rotate(-6deg)}}",
    ".ptg-h b{font-size:15.5px}.ptg-body{font-size:12.8px;line-height:1.7;color:#C9D1DC}.ptg-body ul{margin:6px 0 0;padding-left:18px}.ptg-body li{margin:2px 0}.ptg-body em{font-style:normal;color:#FFE08A;font-weight:700}.ptg-body kbd{padding:1px 6px;border-radius:4px;background:rgba(255,255,255,.08);font-size:11px}",
    ".ptg-bar{height:3px;border-radius:2px;background:rgba(255,255,255,.08);margin:12px 0 10px;overflow:hidden}.ptg-bar i{display:block;height:100%;background:linear-gradient(90deg,#5AB0FF,#FFD34D);transition:width .45s}",
    ".ptg-ft{display:flex;align-items:center;gap:6px}.ptg-ft .n{flex:1;font-size:11px;color:#7A8594}.ptg-ft button{height:32px;padding:0 13px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}.ptg-ft button:hover{background:rgba(255,255,255,.09)}.ptg-ft button.pri{background:linear-gradient(135deg,#5AB0FF,#3D8BE0);color:#061628;border:0}.ptg-ft button:disabled{opacity:.35;cursor:default}",
    ".ptg-x{position:absolute;right:10px;top:8px;width:26px;height:26px;border-radius:7px;border:0;background:transparent;color:#7A8594;font-size:15px;cursor:pointer}.ptg-x:hover{color:#E8EDF3;background:rgba(255,255,255,.06)}",
    "@media (max-width:640px){.ptg-tip:not(.center){left:12px!important;right:12px;width:auto;top:auto!important;bottom:12px}}",
    "@media (prefers-reduced-motion:reduce){.ptg-hole,.ptg-tip{transition:none}.ptg-hole::after,.ptg-ic,.ptg-in{animation:none}}"
  ].join('\n');

  function $(sel, root) { return (root || document).querySelector(sel); }
  function card(t) { var hs = document.querySelectorAll('#pta-ov .pta-c h3'); for (var i = 0; i < hs.length; i++) if (hs[i].textContent.indexOf(t) >= 0) return hs[i].closest('.pta-c'); return null; }
  function sec(t) { var hs = document.querySelectorAll('#pta-ov .pta-sec-h'); for (var i = 0; i < hs.length; i++) if (hs[i].textContent.indexOf(t) >= 0) return hs[i].closest('.pta-sec'); return null; }
  function btn(t, root) { var bs = (root || document).querySelectorAll('#pta-ov button'); for (var i = 0; i < bs.length; i++) if (bs[i].textContent.indexOf(t) >= 0) return bs[i]; return null; }
  function tabs() { var b = document.querySelector('#pta-ov button[onclick*="ptAdminView(\'match\')"]'); return b ? b.parentNode : null; }

  // 단계: view(그 탭으로 이동) · el(비출 칸 · 없으면 가운데 안내) · ic · t(제목) · b(설명 HTML) · ch(장)
  var STEPS = [
    { ch: '시작', ic: '🧭', t: '포인트 경제 가이드', b: '이 화면에서 할 수 있는 일을 하나씩 비춰 가며 설명해요.<ul><li><em>📊 경제 · 로그</em> — 지금 경제 상태 · 설정 · 지급 · 기록</li><li><em>🛍️ 상점 관리</em> — 상품 · 처리함</li><li><em>⚔️ 매치 보상 관리</em> — 내전 보상 · 수동 매치</li></ul><kbd>←</kbd> <kbd>→</kbd> 로 넘기고 <kbd>Esc</kbd> 로 끌 수 있어요. 위의 장 이름을 누르면 바로 그 부분으로 가요.' },
    { ch: '경제', view: 'econ', el: function () { return tabs(); }, ic: '🗂️', t: '세 개의 탭', b: '<em>📊 경제 · 로그</em>: 숫자 · 그래프 · 설정 · 지급 · 기록이 모두 여기 있어요.<br><em>🛍️ 상점 관리</em>: 상품 등록과 구매 처리.<br><em>⚔️ 매치 보상 관리</em>: 내전 보상 기록과 수동 매치 입력.' },
    { ch: '경제', view: 'econ', el: function () { return btn('새로고침'); }, ic: '↻', t: '새로고침', b: '경제 숫자는 서버 부담을 줄이려고 <em>5분 동안 저장해 둔 값</em>을 보여줘요. 방금 바뀐 걸 보고 싶으면 눌러 주세요. 옆의 🧭 가이드 버튼으로 이 설명을 언제든 다시 켜고 끌 수 있어요.' },
    { ch: '경제', view: 'econ', el: function () { return $('#pta-ov .pta-kpi'); }, ic: '📈', t: '한눈에 보는 숫자', b: '<ul><li><em>유통량</em>: 모든 지갑 잔액의 합</li><li><em>30일 발행</em>: 지급 · 출석 · 내전 보상 등으로 새로 생긴 화폐</li><li><em>30일 소각 · 회수</em>: 회수 · 송금 수수료 · 상점 구매로 사라진 화폐</li><li>지갑 수 · 활동 지갑 · 송금량 등</li></ul>발행이 소각보다 계속 많으면 화폐 가치가 떨어져요(인플레이션).' },
    { ch: '경제', view: 'econ', el: function () { return card('경제 진단'); }, ic: '🧭', t: '경제 진단 · 조언', b: '최근 30일 흐름을 보고 자동으로 판단해 줘요. 예: "발행이 너무 많아요 → 출석 보상을 줄여 보세요", "부가 몇 명에게 몰렸어요" 같은 식이에요. 설정을 바꾸기 전에 먼저 읽어 보세요.' },
    { ch: '경제', view: 'econ', el: function () { return card('발행 · 소각'); }, ic: '📊', t: '흐름 그래프', b: '최근 30일 하루 단위 그래프예요. 위는 새로 생긴 화폐, 아래는 사라진 화폐. 옆 그래프들로 <em>유통량 변화</em> · <em>송금량</em> · <em>잔액 분포</em>도 볼 수 있어요.' },
    { ch: '경제', view: 'econ', el: function () { return card('TOP 10'); }, ic: '🏦', t: '많이 가진 지갑 TOP 10', b: '잔액이 많은 지갑이에요. 한두 명에게 너무 몰리면 경제 진단에서도 알려 줘요. 🎮 표시는 디스코드 없이 소환사로만 만든 지갑이에요.' },
    { ch: '설정', view: 'econ', el: function () { return sec('💱 화폐'); }, ic: '💱', t: '화폐 설정', b: '<em>화폐 이름 · 단위</em>(마스터만), <em>유저 간 송금</em> 켜기 · 끄기, <em>송금 수수료</em>(보낼 때 떼서 소각)를 정해요. 바꾸면 바로 적용되고 흐름 로그에 남아요.' },
    { ch: '설정', view: 'econ', el: function () { return sec('🎁 보상'); }, ic: '🎁', t: '보상', b: '새로 화폐를 만들어 주는 방법이에요.<ul><li><em>📅 출석 보상</em>: 지갑에서 하루 한 번</li><li><em>⚔️ 내전 보상</em>: 5단계에서 결과가 정해진 판마다 이긴 판 / 진 판 금액 (부계정은 본계 지갑으로)</li></ul>많이 켤수록 유통량이 빨리 늘어요.' },
    { ch: '설정', view: 'econ', el: function () { return sec('🚨 큰 금액'); }, ic: '🚨', t: '큰 금액 감시', b: '기준 금액 이상이 한 번에 움직이면 흐름 로그에 <em>빨갛게 표시</em>하고, 채널을 정했으면 <em>디스코드로 알려요</em>. 운영진만 보는 채널을 추천해요.' },
    { ch: '설정', view: 'econ', el: function () { return btn('설정 저장'); }, ic: '💾', t: '설정 저장', b: '화폐 · 보상 · 감시 설정은 이 버튼 하나로 한꺼번에 저장돼요. 저장하기 전에는 바뀌지 않아요.' },
    { ch: '관리', view: 'econ', el: function () { return card('지급 · ↩️ 회수'); }, ic: '🎁', t: '지급 · 회수', b: '여러 명을 골라 한 번에 줄 수 있어요. 회수는 그 사람 잔액까지만 빠져요. <em>메모</em>를 남기면 나중에 로그에서 왜 줬는지 알 수 있어요.' },
    { ch: '관리', view: 'econ', el: function () { return card('CSV'); }, ic: '📄', t: 'CSV 내려받기 · 올리기', b: '엑셀 · 구글 시트로 관리하던 포인트를 옮길 때 써요.<ul><li><em>입력용 양식</em>을 받아 금액 칸만 채워서 올리기</li><li>덮어쓰기 / 더하기 · 빼기 중 고르기</li><li>올리면 먼저 <em>미리보기</em> → 빨간 줄은 그 자리에서 고치기 → 반영</li></ul>' },
    { ch: '관리', view: 'econ', el: function () { return card('소환사 지갑'); }, ic: '🎮', t: '소환사 지갑', b: '디스코드 없이 <em>소환사명#태그</em>만으로 만든 지갑이에요. 보상 · 지급은 받을 수 있고, 상점은 <em>🛍️ 대신 구매</em>로 관리자가 사 줘요. 나중에 그 소환사를 등록한 디스코드 계정이 지갑을 열면 자동으로 합쳐져요.' },
    { ch: '관리', view: 'econ', el: function () { return card('포인트 경제 권한'); }, ic: '🔑', t: '포인트 경제 권한 (마스터)', b: '일반 관리자에게 지급 · 회수 · 보상 설정 · 상점 관리 · 매치 보상 권한을 줄 수 있어요. 화폐 이름 · 단위 · 상점 이미지 폴더는 마스터만 바꿔요.' },
    { ch: '기록', view: 'econ', el: function () { return card('화폐 흐름 로그'); }, ic: '📜', t: '화폐 흐름 로그', b: '모든 발행 · 소각 · 송금 · 구매 · 설정 변경이 시간순으로 남아요. 위의 칩으로 종류별로 거를 수 있고, <em>🚨 큰 금액</em> 칩은 감시 기준을 넘은 이동만 모아 보여줘요.' },
    { ch: '상점', view: 'shop', el: function () { return $('#pta-ov .sh-tabs'); }, ic: '🛍️', t: '상점 관리', b: '<ul><li><em>📦 상품</em>: 등록 · 수정 · 판매 중지</li><li><em>📥 처리함</em>: 유저가 "사용 요청"한 물건을 처리 완료 / 환불</li><li><em>🗂️ 카테고리 · 태그</em>: 상점 분류</li><li><em>⚙️ 상점 설정</em>: 상품 이미지 폴더 · 디스코드 알림 채널</li></ul>' },
    { ch: '상점', view: 'shop', el: function () { return btn('상품 등록') || $('#pta-ov .sh-t'); }, ic: '📦', t: '상품 등록', b: '가격 규칙을 고를 수 있어요: <em>고정</em> · <em>살 때마다 ×배</em> · <em>살 때마다 +</em> · <em>횟수별 직접</em>. 재고 · 1인 한도 · 판매 기간 · 할인 · 살 수 있는 조건(내전 판수 · 승수 · 디스코드 역할)도 정해요. 가격과 조건은 서버가 계산해서 조작할 수 없어요.' },
    { ch: '매치', view: 'match', el: function () { return $('#pta-ov .pta-mm-cover') || card('수동 매치 입력'); }, ic: '⚔️', t: '수동 매치 입력', b: '내전 결과로 자동 보상되지 않은 게임을 <em>매치 ID</em>나 <em>딥롤 매치 링크</em>로 불러와요.<ul><li>이긴 팀 / 진 팀 1명당 금액 정하기</li><li>지갑 없는 사람: 지갑 생성 · 부계-본계 연동 · 부계-본계 지갑 생성 · 지급 X</li><li><em>결과 처리</em>를 눌러야 지급돼요</li></ul>이미 보상된 매치는 막아 줘요. (내전 보상이 꺼져 있으면 이 탭은 가려져요)' },
    { ch: '매치', view: 'match', el: function () { return card('수동으로 등록한 매치'); }, ic: '📋', t: '등록한 매치', b: '수동으로 보상한 매치 목록이에요. <em>명단</em>을 누르면 누가 얼마 받았는지 보여요.' },
    { ch: '매치', view: 'match', el: function () { return card('내전 매치 보상 로그'); }, ic: '📜', t: '매치 보상 로그', b: '⚔️ 내전 결과로 자동 지급된 것과 ✍️ 수동 매치로 지급된 것이 함께 보여요. 수동 매치 줄을 누르면 위 목록의 그 매치로 이동해요.' },
    { ch: '끝', ic: '🎉', t: '다 봤어요!', b: '궁금할 때 언제든 오른쪽 위 <em>🧭 가이드</em>로 다시 켤 수 있어요. 처음에는 <em>경제 진단 · 조언</em>을 먼저 읽고, 설정은 조금씩 바꿔 보세요.', view: 'econ' }
  ];
  var CHAPS = ['시작', '경제', '설정', '관리', '기록', '상점', '매치'];

  var G = { on: false, i: 0, el: null, hole: null, tip: null, block: null, raf: 0, tok: 0 };
  function setBtns() { document.querySelectorAll('.pta-gbtn').forEach(function (b) { b.classList.toggle('on', G.on); b.setAttribute('aria-pressed', G.on ? 'true' : 'false'); b.textContent = '🧭 가이드' + (G.on ? ' 끄기' : ''); }); }
  function curView() { var b = document.querySelector('#pta-ov .pta-chips button.on[onclick*="ptAdminView"]'); var m = b && /ptAdminView\('(\w+)'\)/.exec(b.getAttribute('onclick') || ''); return m ? m[1] : 'econ'; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function findEl(st, tok) {
    if (!st.el) return null;
    for (var k = 0; k < 50; k++) {   // 최대 5초 (상점 화면은 처음 열 때 불러오는 시간이 있어요)
      if (tok !== G.tok) return null;
      var e = st.el(); if (e && e.getBoundingClientRect().height > 0) return e;
      await wait(100);
    }
    return null;
  }
  async function go(i, dir) {
    var tok = ++G.tok;
    if (i < 0) i = 0; if (i >= STEPS.length) return stop();
    var st = STEPS[i];
    if (st.view && curView() !== st.view && window.ptAdminView) { window.ptAdminView(st.view); await wait(60); setBtns(); }
    var e = await findEl(st, tok);
    if (tok !== G.tok) return;
    if (st.el && !e) return go(i + (dir || 1), dir || 1);   // 권한이 없거나 안 보이는 칸은 건너뛰기
    G.i = i; G.el = e;
    if (e) {
      var r = e.getBoundingClientRect();
      e.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: r.height > innerHeight * 0.6 ? 'start' : 'center' });
    }
    drawTip(st);
  }
  function drawTip(st) {
    var n = STEPS.length, i = G.i;
    G.tip.className = 'ptg-tip' + (G.el ? '' : ' center');
    G.tip.innerHTML = '<button class="ptg-x" aria-label="가이드 끄기" onclick="ptGuide.stop()">✕</button><div class="ptg-in">' +
      '<div class="ptg-chap">' + CHAPS.map(function (c) { return '<button class="' + (st.ch === c ? 'on' : '') + '" onclick="ptGuide.chap(\'' + c + '\')">' + c + '</button>'; }).join('') + '</div>' +
      '<div class="ptg-h"><span class="ptg-ic" aria-hidden="true">' + st.ic + '</span><b>' + st.t + '</b></div><div class="ptg-body">' + st.b + '</div>' +
      '<div class="ptg-bar"><i style="width:' + Math.round((i + 1) / n * 100) + '%"></i></div>' +
      '<div class="ptg-ft"><span class="n">' + (i + 1) + ' / ' + n + '</span><button onclick="ptGuide.prev()"' + (i ? '' : ' disabled') + '>← 이전</button>' +
      (i < n - 1 ? '<button class="pri" onclick="ptGuide.next()">' + (i ? '다음 →' : '시작하기 →') + '</button>' : '<button class="pri" onclick="ptGuide.stop()">끝내기</button>') + '</div></div>';
    var nb = G.tip.querySelector('.ptg-ft .pri'); if (nb) try { nb.focus({ preventScroll: true }); } catch (x) {}
  }
  function place() {
    if (!G.on) return;
    var e = G.el, H = G.hole, T = G.tip;
    if (e && !document.contains(e)) { var st = STEPS[G.i]; e = G.el = st.el ? st.el() : null; }   // 화면이 다시 그려졌으면 다시 찾기
    if (!e) { H.classList.add('none'); H.style.cssText = 'left:50%;top:50%;width:0;height:0'; }
    else {
      H.classList.remove('none');
      var r = e.getBoundingClientRect(), p = 8;
      var top = Math.max(4, r.top - p), left = Math.max(4, r.left - p), bot = Math.min(innerHeight - 4, r.bottom + p), right = Math.min(innerWidth - 4, r.right + p);
      H.style.left = left + 'px'; H.style.top = top + 'px'; H.style.width = Math.max(0, right - left) + 'px'; H.style.height = Math.max(0, bot - top) + 'px';
      if (innerWidth > 640) {
        var tw = T.offsetWidth, th = T.offsetHeight, x, y;
        if (bot + 14 + th < innerHeight) { y = bot + 14; x = left; }
        else if (top - 14 - th > 0) { y = top - 14 - th; x = left; }
        else if (right + 14 + tw < innerWidth) { x = right + 14; y = top; }
        else { x = left - 14 - tw; y = top; }
        x = Math.min(Math.max(12, x), innerWidth - tw - 12); y = Math.min(Math.max(12, y), innerHeight - th - 12);
        T.style.left = x + 'px'; T.style.top = y + 'px';
      }
    }
    G.raf = requestAnimationFrame(place);
  }
  function key(ev) {
    if (!G.on) return;
    if (ev.key === 'Escape') { ev.preventDefault(); stop(); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); go(G.i + 1, 1); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); go(G.i - 1, -1); }
  }
  function start(at) {
    if (!document.getElementById('ptg-css')) { var s = document.createElement('style'); s.id = 'ptg-css'; s.textContent = CSS; document.head.appendChild(s); }
    G.on = true; window.PT_GUIDE_ON = true; setBtns();
    G.block = document.createElement('div'); G.block.className = 'ptg-block';
    // 가려진 화면은 못 누르게 막되, 오른쪽 위 🧭 가이드 끄기 버튼 자리는 눌리게
    G.block.addEventListener('click', function (ev) {
      var hit = [].slice.call(document.querySelectorAll('.pta-gbtn')).some(function (b) { var r = b.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; });
      if (hit) stop();
    });
    G.hole = document.createElement('div'); G.hole.className = 'ptg-hole none';
    G.tip = document.createElement('div'); G.tip.className = 'ptg-tip center'; G.tip.setAttribute('role', 'dialog'); G.tip.setAttribute('aria-label', '포인트 경제 가이드');
    document.body.appendChild(G.block); document.body.appendChild(G.hole); document.body.appendChild(G.tip);
    document.addEventListener('keydown', key);
    G.raf = requestAnimationFrame(place);
    go(at || 0, 1);
  }
  function stop() {
    G.on = false; G.tok++; window.PT_GUIDE_ON = false;
    cancelAnimationFrame(G.raf);
    [G.block, G.hole, G.tip].forEach(function (x) { if (x) x.remove(); });
    G.block = G.hole = G.tip = G.el = null;
    document.removeEventListener('keydown', key);
    setBtns();
  }
  window.ptGuide = {
    toggle: function () { if (G.on) stop(); else start(0); },
    stop: stop,
    next: function () { go(G.i + 1, 1); },
    prev: function () { go(G.i - 1, -1); },
    chap: function (c) { for (var i = 0; i < STEPS.length; i++) if (STEPS[i].ch === c) return go(i, 1); }
  };
})();
