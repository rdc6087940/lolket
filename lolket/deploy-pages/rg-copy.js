/* 룽잉닷컴 · 텍스트 복사 보강 (아이폰 사파리 · 카톡/디스코드 인앱 브라우저 · 파이어폭스)
   문제: 복사 버튼을 누르면 "복사됐어요"가 뜨는데 실제로는 클립보드에 아무것도 안 들어가는 경우
     ① 아이폰 사파리는 버튼을 누른 "그 순간"에만 복사를 허락해요 → 서버에서 링크를 받아 온 뒤(await) 복사하면 거절돼요
     ② 거절됐을 때 쓰던 예전 방식(textarea + execCommand)은 아이폰에서 글자 선택이 안 돼서 조용히 실패해요
     ③ 인앱 브라우저는 navigator.clipboard 자체가 없거나 막혀 있어요
   해결: navigator.clipboard.writeText 를 감싸서
     1) 원래 방식 → 2) 아이폰에서도 되는 선택 방식(execCommand) → 3) 그래도 안 되면 "직접 복사" 창(글자를 미리 선택해 둠)
     복사를 실제로 못 했으면 Promise 를 실패로 돌려서 "복사됐어요" 알림이 뜨지 않게 해요
   또 window.rgCopyLater(텍스트를 주는 Promise) : 서버에서 받아 와서 복사할 때 쓰는 방식 (사파리 ClipboardItem)
*/
(function () {
  if (window.rgCopy) return;
  var clip = navigator.clipboard || null;
  var origWrite = clip && typeof clip.writeText === 'function' ? clip.writeText.bind(clip) : null;
  var origWriteItems = clip && typeof clip.write === 'function' ? clip.write.bind(clip) : null;

  // 아이폰에서도 되는 선택 + execCommand('copy')
  function execCopy(text) {
    var ta = document.createElement('textarea');
    var prevFocus = document.activeElement, sel = window.getSelection ? window.getSelection() : null;
    var prevRange = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    ta.value = text;
    ta.setAttribute('aria-hidden', 'true');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:2em;height:2em;padding:0;border:0;outline:0;box-shadow:none;background:transparent;opacity:0;font-size:16px;z-index:-1;';
    ta.contentEditable = 'true'; ta.readOnly = false;
    document.body.appendChild(ta);
    var ok = false;
    try {
      if (/ipad|iphone|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
        var range = document.createRange(); range.selectNodeContents(ta);
        if (sel) { sel.removeAllRanges(); sel.addRange(range); }
        ta.setSelectionRange(0, text.length);
      } else { ta.focus(); ta.select(); }
      ok = !!document.execCommand('copy');
    } catch (e) { ok = false; }
    ta.remove();
    try { if (sel) { sel.removeAllRanges(); if (prevRange) sel.addRange(prevRange); } if (prevFocus && prevFocus.focus) prevFocus.focus({ preventScroll: true }); } catch (e) {}
    return ok;
  }

  // 마지막 수단: 직접 복사 창 (글자를 선택해 둬요 · 길게 눌러 복사)
  var sheetAt = 0;
  function manualCopy(text) {
    if (Date.now() - sheetAt < 1500 && document.getElementById('rg-copy-sheet')) return;
    sheetAt = Date.now();
    var old = document.getElementById('rg-copy-sheet'); if (old) old.remove();
    var w = document.createElement('div'); w.id = 'rg-copy-sheet';
    w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', '직접 복사');
    w.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.55);padding:16px;font-family:inherit;';
    w.innerHTML = '<div style="width:100%;max-width:440px;background:#0F1D31;border:1px solid rgba(200,170,110,.45);border-radius:16px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.6);color:#E8E0D0;margin-bottom:max(0px,env(safe-area-inset-bottom));">' +
      '<div style="font-weight:800;font-size:15px;margin-bottom:4px;">📋 직접 복사해 주세요</div>' +
      '<div style="font-size:12.5px;color:#A6B0BD;margin-bottom:10px;line-height:1.5;">이 브라우저는 자동 복사를 막아 두었어요. 아래 글을 <b style="color:#F0E6D3">길게 눌러 복사</b>해 주세요.</div>' +
      '<textarea id="rg-copy-ta" readonly style="width:100%;box-sizing:border-box;min-height:84px;max-height:40vh;resize:none;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.15);background:#010A13;color:#F0E6D3;font-size:16px;line-height:1.45;"></textarea>' +
      '<div style="display:flex;gap:8px;margin-top:10px;"><button type="button" id="rg-copy-again" style="flex:1;height:42px;border-radius:10px;border:0;background:linear-gradient(135deg,#F0D48A,#C8AA6E);color:#1A1205;font-weight:800;font-size:14px;">다시 복사 시도</button>' +
      '<button type="button" id="rg-copy-close" style="width:90px;height:42px;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:transparent;color:#E8E0D0;font-weight:700;font-size:14px;">닫기</button></div></div>';
    document.body.appendChild(w);
    var ta = document.getElementById('rg-copy-ta'); ta.value = text;
    var pick = function () { try { ta.focus({ preventScroll: true }); ta.setSelectionRange(0, text.length); ta.select(); } catch (e) {} };
    setTimeout(pick, 30);
    var close = function () { w.remove(); };
    w.addEventListener('click', function (e) { if (e.target === w) close(); });
    document.getElementById('rg-copy-close').onclick = close;
    // 이 버튼은 사용자가 "지금" 누른 거라 사파리도 복사를 허락해요
    document.getElementById('rg-copy-again').onclick = function () {
      var done = function () { close(); note('복사했어요'); };
      if (origWrite && window.isSecureContext) origWrite(text).then(done, function () { if (execCopy(text)) done(); else pick(); });
      else if (execCopy(text)) done(); else pick();
    };
  }
  function note(msg) {
    if (typeof window.toast === 'function') { try { window.toast(msg, 'ok'); return; } catch (e) {} }
  }

  // 핵심: 복사하고 성공 여부를 Promise 로 (실패면 직접 복사 창을 띄우고 reject)
  function rgCopy(text) {
    text = text == null ? '' : String(text);
    return new Promise(function (resolve, reject) {
      var fail = function () {
        if (execCopy(text)) return resolve();
        manualCopy(text);
        var e = new Error('복사가 막혀 있어서 직접 복사 창을 띄웠어요'); e.name = 'RgCopyManual'; reject(e);
      };
      try {
        if (origWrite && window.isSecureContext) { origWrite(text).then(function () { resolve(); }, fail); return; }
      } catch (e) {}
      fail();
    });
  }
  window.rgCopy = rgCopy;

  // 서버에서 받아 와서 복사: 사파리는 누른 순간에 ClipboardItem(Promise) 로 자리를 잡아 둬야 해요
  //   getText: 텍스트를 주는 Promise (또는 Promise 를 돌려주는 함수)
  window.rgCopyLater = function (getText) {
    var p = typeof getText === 'function' ? getText() : getText;
    p = Promise.resolve(p).then(function (t) { if (t == null || t === '') throw new Error('복사할 내용이 없어요'); return String(t); });
    if (origWriteItems && window.ClipboardItem && window.isSecureContext) {
      var item;
      try { item = new ClipboardItem({ 'text/plain': p.then(function (t) { return new Blob([t], { type: 'text/plain' }); }) }); } catch (e) { item = null; }
      if (item) {
        return origWriteItems([item]).then(function () { return p; }, function () { return p.then(function (t) { return rgCopy(t).then(function () { return t; }); }); });
      }
    }
    return p.then(function (t) { return rgCopy(t).then(function () { return t; }); });
  };

  // 기존 코드의 navigator.clipboard.writeText 를 그대로 둔 채 보강해요
  //   직접 복사 창을 띄운 경우엔 Promise 를 끝내지 않아요 → 기존 코드의 "복사됐어요" 알림도, 예전 대체 복사(조용히 실패하던 것)도 안 돌아요
  var shim = function (text) { return rgCopy(text).catch(function (e) { if (e && e.name === 'RgCopyManual') return new Promise(function () {}); throw e; }); };
  try {
    if (clip) clip.writeText = shim;
    else Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: shim } });
  } catch (e) {}
  // 처리 안 된 "직접 복사" 실패는 콘솔 오류로 남기지 않아요
  window.addEventListener('unhandledrejection', function (e) { if (e && e.reason && e.reason.name === 'RgCopyManual') e.preventDefault(); });
})();
