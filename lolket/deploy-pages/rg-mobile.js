/* 📱 룽잉닷컴 모바일 공통
 *  1) 버튼을 눌렀을 때 나오는 파란 하이라이트 · 포커스 테두리 없애기 (글자 입력칸은 그대로)
 *  2) 팝업이 열려 있을 때 휴대폰 뒤로가기 → 페이지가 아니라 맨 위 팝업이 닫혀요
 *     · 화면을 꽉 덮는 고정(fixed) 창이 새로 나타나면 '팝업'으로 보고 방문 기록을 한 칸 쌓아요
 *     · 뒤로가기를 누르면 그 기록만 빠지면서 팝업을 닫아요 (바깥 누르기 → ✕/닫기/취소 버튼 → 숨기기 순서)
 *     · 버튼으로 닫으면 쌓아 둔 기록을 조용히 지워서, 다음 뒤로가기가 헛돌지 않게 해요
 *     · 팝업을 스스로 뒤로가기와 연결해 둔 곳(data-rg-noback)이나 로딩 화면(누를 게 없는 창)은 건드리지 않아요
 */
(function () {
  if (window.__rgMobile) return; window.__rgMobile = 1;

  // ── 1) 탭 하이라이트 · 포커스 테두리 ──
  try {
    var st = document.createElement('style');
    st.id = 'rg-tap-css';
    st.textContent =
      'html,body,*{-webkit-tap-highlight-color:transparent!important}' +
      '@media (hover:none),(pointer:coarse){' +
        'button:focus,a:focus,summary:focus,label:focus,select:focus,[role="button"]:focus,[onclick]:focus,[tabindex]:focus,' +
        'input[type="button"]:focus,input[type="submit"]:focus,input[type="checkbox"]:focus,input[type="radio"]:focus,input[type="range"]:focus,input[type="color"]:focus,input[type="file"]:focus{outline:none!important}' +
        'button::-moz-focus-inner{border:0}' +
      '}';
    (document.head || document.documentElement).appendChild(st);
  } catch (e) {}

  // ── 2) 뒤로가기로 팝업 닫기 (휴대폰 · 터치 화면만) ──
  var touch = false;
  try { touch = matchMedia('(pointer:coarse)').matches || matchMedia('(hover:none)').matches; } catch (e) {}
  if (!touch || !window.history || !history.pushState || !window.MutationObserver) return;

  var EXCLUDE = '[data-rg-noback],#tpl-page,.maintenance-overlay,#maintenance-overlay,#maint-overlay,.term-ov,#rg-boot,#page-loader,#login-screen,#loading-screen,#rg-stats-loader,#stats-loader,#search-loading,#uva-loading,.am-gate,.am-hs';
  var stack = [];          // 열려 있는 팝업 [{el, id}]
  var baseline = null;     // 처음부터 있던 화면 크기 고정 레이아웃 (팝업 아님)
  var seq = 0, skip = 0, closingByBack = null;

  function vw() { return window.innerWidth || document.documentElement.clientWidth; }
  function vh() { return window.innerHeight || document.documentElement.clientHeight; }
  function interactive(el) { return !!el.querySelector('button,a[href],input,select,textarea,[onclick],[role="button"]'); }
  function shown(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none' || parseFloat(cs.opacity) < 0.05) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  var notFixed = new WeakSet();   // 한 번 fixed 가 아니었던 요소는 다시 안 봐요 (계산 줄이기 · style 이 바뀌면 다시 봐요)
  function isPopup(el) {
    if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement) return false;
    if (notFixed.has(el)) return false;
    if (el.closest && el.closest(EXCLUDE)) return false;
    var cs = getComputedStyle(el);
    if (cs.position !== 'fixed') { if (cs.display !== 'none') notFixed.add(el); return false; }
    if (!shown(el)) {
      // 서서히 나타나는 중(투명)이면 잠깐 동안 다시 봐요
      if (cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) < 0.05) fadeWatch(el);
      return false;
    }
    var r = el.getBoundingClientRect();
    if (r.width < vw() * 0.9 || r.height < vh() * 0.6) return false;
    return interactive(el);
  }
  var fading = [], fadeTimer = 0;
  function fadeWatch(el) {
    for (var i = 0; i < fading.length; i++) if (fading[i].el === el) return;
    fading.push({ el: el, t: Date.now() });
    if (!fadeTimer) fadeTimer = setInterval(function () {
      var now = Date.now();
      fading = fading.filter(function (f) {
        if (!f.el.isConnected || now - f.t > 1500) return false;
        if (isPopup(f.el)) { open(f.el); return false; }
        return true;
      });
      if (!fading.length) { clearInterval(fadeTimer); fadeTimer = 0; }
    }, 120);
  }
  function tracked(el) { for (var i = 0; i < stack.length; i++) if (stack[i].el === el) return true; return false; }
  function inBaseline(el) { return baseline && baseline.indexOf(el) >= 0; }

  function open(el) {
    if (tracked(el) || inBaseline(el)) return;
    // 이미 잡은 팝업 안쪽의 고정 창(같은 팝업의 일부)은 따로 세지 않아요
    for (var i = 0; i < stack.length; i++) if (stack[i].el.contains(el) || el.contains(stack[i].el)) { if (el.contains(stack[i].el)) stack[i].el = el; return; }
    var id = ++seq;
    stack.push({ el: el, id: id });
    try { history.pushState(Object.assign({}, history.state || {}, { rgpop: id }), '', location.href); } catch (e) {}
  }
  function closedByUi(item) {
    // 버튼 등으로 닫혔어요 → 쌓아 둔 기록이 지금 맨 위면 조용히 지워요
    var idx = stack.indexOf(item); if (idx >= 0) stack.splice(idx, 1);
    if (closingByBack === item) { closingByBack = null; return; }
    var s = history.state;
    if (s && s.rgpop === item.id) { skip++; try { history.back(); } catch (e) { skip--; } }
  }
  function tryClose(el, done) {
    // 1) 바깥(어두운 배경) 누르기
    try {
      var r = el.getBoundingClientRect();
      var ev = new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: r.left + 2, clientY: r.top + 2 });
      el.dispatchEvent(ev);
    } catch (e) {}
    setTimeout(function () {
      if (!shown(el)) return done();
      // 2) ✕ · 닫기 · 취소 버튼
      var btns = [].slice.call(el.querySelectorAll('button,[role="button"],a,[onclick],span,div'));
      var pick = null, rank = 99;
      btns.forEach(function (b) {
        if (!shown(b)) return;
        var t = (b.textContent || '').replace(/\s+/g, '').trim(), al = (b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '');
        var cls = (typeof b.className === 'string' ? b.className : '') + ' ' + (b.id || '');
        var k = 99;
        if (/(^|[\s_-])(close|modal-close|btn-close|close-btn|x-btn)([\s_-]|$)/i.test(cls)) k = 0;
        else if (t === '✕' || t === '×' || t === 'X' || t === '✖' || t === '╳') k = 1;
        else if (/닫기|close/i.test(al) && t.length <= 4) k = 2;
        else if (t === '닫기' || t === '닫기✕') k = 3;
        else if (t === '취소') k = 4;
        if (k < rank) { rank = k; pick = b; }
      });
      if (pick) { try { pick.click(); } catch (e) {} }
      setTimeout(function () {
        if (shown(el)) {
          // 3) 이름이 팝업처럼 생긴 창만 숨겨요 · 아니면 닫지 않고 기록을 다시 쌓아요 (화면이 꼬이지 않게)
          var nm = ((typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '')).toLowerCase();
          if (/modal|overlay|popup|pop|sheet|dialog|drawer|backdrop|lightbox|viewer|layer/.test(nm)) { try { el.style.display = 'none'; } catch (e) {} }
          else return done(false);
        }
        done(true);
      }, pick ? 120 : 0);
    }, 60);
  }

  window.addEventListener('popstate', function (e) {
    if (skip > 0) { skip--; return; }
    if (!stack.length) {
      // 버튼으로 닫힌 뒤 지우지 못한 기록에 도착 → 한 칸 더 뒤로 (헛도는 뒤로가기 방지)
      var s0 = e.state;
      if (s0 && s0.rgpop) { skip++; try { history.back(); } catch (er) { skip--; } }
      return;
    }
    var top = stack[stack.length - 1];
    var s = e.state;
    if (s && s.rgpop && s.rgpop >= top.id) return;   // 앞으로 가기 등
    closingByBack = top;
    stack.pop();
    tryClose(top.el, function (ok) {
      if (closingByBack === top) closingByBack = null;
      if (ok === false && shown(top.el)) {   // 못 닫았으면 그대로 다시 잡아 둬요
        stack.push(top);
        try { history.pushState(Object.assign({}, history.state || {}, { rgpop: top.id }), '', location.href); } catch (e) {}
      }
    });
  });

  // ── 열림 · 닫힘 감시 ──
  var pending = false, recheck = [];
  function scan(nodes) {
    // 닫힘
    stack.slice().forEach(function (it) { if (!shown(it.el)) closedByUi(it); });
    // 열림
    var seen = [];
    nodes.forEach(function (n) {
      if (!n || n.nodeType !== 1) return;
      var el = n;
      // 바뀐 요소 자신 또는 그 위쪽 고정 창
      for (var d = 0; el && el !== document.body && d < 4; d++, el = el.parentElement) {
        if (seen.indexOf(el) >= 0) break;
        seen.push(el);
        if (isPopup(el)) { open(el); break; }
      }
      // 새로 붙은 요소 안쪽의 고정 창 (얕게만)
      if (n.children && n.children.length && n.children.length < 40) {
        for (var i = 0; i < n.children.length; i++) { var c = n.children[i]; if (seen.indexOf(c) < 0 && isPopup(c)) open(c); }
      }
    });
  }
  function flush() {
    pending = false;
    var nodes = recheck; recheck = [];
    try { scan(nodes); } catch (e) {}
  }
  function queue(n) {
    if (n && recheck.indexOf(n) < 0 && recheck.length < 80) recheck.push(n);
    if (!pending) { pending = true; requestAnimationFrame(flush); }
  }

  function start() {
    baseline = [];
    // 처음부터 화면을 덮고 있는 고정 레이아웃은 팝업으로 보지 않아요 (앱 화면 구조)
    [].slice.call(document.body.children).forEach(function (el) { if (isPopup(el)) baseline.push(el); });
    var mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'attributes') { if (m.attributeName === 'style' || m.attributeName === 'class') notFixed.delete(m.target); queue(m.target); }
        else if (m.addedNodes && m.addedNodes.length) { for (var j = 0; j < m.addedNodes.length && j < 20; j++) queue(m.addedNodes[j]); }
        else if (m.removedNodes && m.removedNodes.length) queue(null);
      }
    });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'open'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
