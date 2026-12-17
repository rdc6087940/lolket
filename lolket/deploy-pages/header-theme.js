/* ══ 🎨 stats 헤더 테마 ══
 *  테마 목록 · 이미지: GitHub rdc6087940/lolket → lolket/image asset/header-themes/themes.json
 *  어떤 테마를 쓸지: 워커 /header-theme (커뮤니티별 → 없으면 전체 기본 → 없으면 themes.json 의 default)
 *  마스터만 고를 수 있어요 (🎨 헤더 테마 버튼) · 고르면 미리 보기 → 적용
 */
(function () {
  'use strict';
  var API = (typeof WORKER_URL !== 'undefined' ? WORKER_URL : 'https://api.roonging.com');
  var BASE = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/lolket/image%20asset/header-themes/';
  // GitHub 을 못 읽을 때 쓰는 기본 테마 (사이트에 있는 이미지)
  var FALLBACK = { v: 1, default: 'poro-winter', themes: [{ id: 'poro-winter', name: '눈 내리는 포로 마을', bg: '/poro-header-bg.webp', bgM: '/poro-header-bg-m.webp', pos: 'center 60%', posM: '62% 70%', sizeM: 'auto 175%', fx: 'snow', dim: 0.66 }] };
  var FX = { snow: '❄️ 눈', sakura: '🌸 벚꽃', rain: '🌧️ 비', stars: '✨ 반짝이는 별', leaves: '🍂 낙엽', embers: '🔥 불씨', glow: '✨ 빛무리', sunrays: '🌅 해 빛줄기 + 빛무리', none: '효과 없음' };
  var H = { list: null, cfg: null, sel: null };
  function cid() { return typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : (new URLSearchParams(location.search).get('cid') || ''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function url(u) {
    u = String(u || '').trim(); if (!u) return '';
    if (/^https:\/\//.test(u) || /^\/[^/]/.test(u)) return u.replace(/['"()\\\s]/g, encodeURIComponent);
    return BASE + u.split('/').map(encodeURIComponent).join('/');
  }
  var cssVal = function (v, d) { v = String(v || '').trim(); return /^[\w\s.%-]{1,40}$/.test(v) ? v : d; };
  function css(t) {
    var d = Math.max(.2, Math.min(.9, +t.dim || .66)), dm = Math.max(.2, Math.min(.9, +t.dimM || d)), r = function (x) { return Math.max(0, Math.min(1, x)).toFixed(2); };
    var bg = url(t.bg), bgM = url(t.bgM) || bg;
    var at = function (v, d) { v = String(v || '').trim(); var m = /^(-?\d{1,3}(?:\.\d+)?)%\s+(-?\d{1,3}(?:\.\d+)?)%$/.exec(v); return m ? [m[1] + '%', m[2] + '%'] : d; };
    var fa = at(t.fxAt, ['50%', '35%']), fm = at(t.fxAtM, fa);
    return '.page-header{--fxx:' + fa[0] + ';--fxy:' + fa[1] + '}@media(max-width:768px){.page-header{--fxx:' + fm[0] + ';--fxy:' + fm[1] + '}}' +
      '.page-header{background:linear-gradient(90deg,rgba(7,9,13,' + r(d + .16) + ') 0%,rgba(7,9,13,' + r(d) + ') 40%,rgba(7,9,13,' + r(d - .08) + ') 100%),linear-gradient(180deg,rgba(7,9,13,.20) 0%,rgba(7,9,13,.55) 100%),url("' + bg + '") ' + cssVal(t.pos, 'center') + '/cover no-repeat #0A0D13 !important}' +
      '@media(max-width:768px){.page-header{background:linear-gradient(180deg,rgba(7,9,13,' + r(dm + .06) + ') 0%,rgba(7,9,13,' + r(dm - .04) + ') 100%),url("' + bgM + '") ' + cssVal(t.posM, 'center') + '/' + cssVal(t.sizeM, 'cover') + ' no-repeat #0A0D13 !important}}';
  }
  function apply(t, keep) {
    if (!t) return;
    var st = document.getElementById('hdr-theme-css');
    if (!st) { st = document.createElement('style'); st.id = 'hdr-theme-css'; document.head.appendChild(st); }
    var c = css(t); st.textContent = c;
    var fx = FX[t.fx] ? t.fx : 'snow';
    document.querySelectorAll('.page-header').forEach(function (h) { if (fx === 'snow') h.removeAttribute('data-fx'); else h.setAttribute('data-fx', fx); });
    if (keep) { try { localStorage.setItem('hdr_theme_' + cid(), JSON.stringify({ id: t.id, css: c, fx: fx })); } catch (e) {} }
  }
  async function loadList() {
    if (H.list) return H.list;
    try {
      var r = await fetch(BASE + 'themes.json?t=' + Math.floor(Date.now() / 300000));
      var j = r.ok ? await r.json() : null;
      H.list = j && Array.isArray(j.themes) && j.themes.length ? j : FALLBACK;
    } catch (e) { H.list = FALLBACK; }
    H.list.themes = H.list.themes.filter(function (t) { return t && /^[a-z0-9][a-z0-9_-]{0,40}$/.test(String(t.id || '')) && t.bg; });
    if (!H.list.themes.length) H.list = FALLBACK;
    return H.list;
  }
  async function loadCfg() {
    try { var r = await fetch(API + '/header-theme?c=' + encodeURIComponent(cid())); var j = await r.json(); H.cfg = j && j.ok ? j : { theme: '', global: '', own: '' }; }
    catch (e) { H.cfg = { theme: '', global: '', own: '' }; }
    return H.cfg;
  }
  function find(id) { var L = H.list.themes; return L.find(function (t) { return t.id === id; }) || L.find(function (t) { return t.id === H.list.default; }) || L[0]; }
  // 처음: 캐시로 입힌 fx 를 헤더에 붙이고, 최신 설정을 확인해서 바뀌었으면 다시 입혀요
  function boot() {
    if (window._hdrFx && window._hdrFx !== 'snow') document.querySelectorAll('.page-header').forEach(function (h) { h.setAttribute('data-fx', window._hdrFx); });
    Promise.all([loadList(), loadCfg()]).then(function () { apply(find(H.cfg.theme), true); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  // ══ 마스터: 테마 고르기 ══
  var CSS = [
    '.ht{position:fixed;inset:0;z-index:9400;display:none;align-items:center;justify-content:center;padding:22px;background:rgba(3,6,10,.6);-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px);opacity:0;transition:opacity .22s;font-family:"IBM Plex Sans KR",sans-serif}',
    '.ht.on{opacity:1}',
    '.ht-box{width:100%;max-width:760px;max-height:calc(100vh - 3rem);display:flex;flex-direction:column;border-radius:20px;background:radial-gradient(120% 60% at 0% 0%,rgba(255,143,208,.1),transparent 60%),#0B1017;border:1px solid rgba(255,143,208,.28);box-shadow:0 40px 100px -30px rgba(0,0,0,.95);color:#E9ECF1;transform:translateY(14px) scale(.98);transition:transform .4s cubic-bezier(.16,1,.3,1);overflow:hidden}',
    '.ht.on .ht-box{transform:none}',
    '.ht-hd{display:flex;align-items:center;gap:10px;padding:18px 20px 12px}.ht-hd b{font-size:17px}.ht-hd small{display:block;font-size:11.5px;color:#8B95A3;margin-top:2px}.ht-hd .x{margin-left:auto;width:32px;height:32px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);color:#C9D1DC;font-size:17px;cursor:pointer}',
    '.ht-bd{flex:1;min-height:0;overflow:auto;padding:4px 20px 14px}',
    '.ht-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}',
    '.ht-c{position:relative;border-radius:14px;overflow:hidden;border:2px solid rgba(255,255,255,.08);background:#0E141B;cursor:pointer;text-align:left;padding:0;color:inherit;font:inherit;transition:transform .2s,border-color .2s,box-shadow .2s;animation:htIn .35s cubic-bezier(.2,.8,.2,1) both}',
    '@keyframes htIn{from{opacity:0;transform:translateY(8px)}}',
    '.ht-c:hover{transform:translateY(-2px);border-color:rgba(255,143,208,.45)}.ht-c.on{border-color:#FF8FD0;box-shadow:0 10px 26px -12px rgba(255,143,208,.8)}',
    '.ht-th{position:relative;height:96px;background:#0A0D13 center/cover no-repeat}.ht-th:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 40%,rgba(11,16,23,.9))}',
    '.ht-c .tx{padding:9px 11px 10px}.ht-c b{display:block;font-size:13px}.ht-c small{font-size:11px;color:#8B95A3}',
    '.ht-tag{position:absolute;top:7px;left:7px;z-index:1;display:flex;gap:4px;flex-wrap:wrap}.ht-tag span{font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(0,0,0,.6);color:#FFE08A;border:1px solid rgba(255,211,77,.4)}.ht-tag span.g{color:#7FF0CF;border-color:rgba(43,217,197,.45)}',
    '.ht-ft{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 20px 16px;border-top:1px solid rgba(255,255,255,.06)}',
    '.ht-seg{display:flex;gap:3px;padding:3px;border-radius:11px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}.ht-seg button{height:32px;padding:0 12px;border-radius:8px;border:0;background:transparent;color:#8B95A3;font:800 12px "IBM Plex Sans KR",sans-serif;cursor:pointer}.ht-seg button.on{background:rgba(255,143,208,.16);color:#FFB3E0;box-shadow:inset 0 0 0 1px rgba(255,143,208,.45)}',
    '.ht-b{height:36px;padding:0 15px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#C9D1DC;font:800 12.5px "IBM Plex Sans KR",sans-serif;cursor:pointer}.ht-b:disabled{opacity:.45;cursor:default}',
    '.ht-b.pri{border:0;background:linear-gradient(135deg,#FF9FD5,#C77DFF);color:#1A0718}.ht-sp{flex:1}',
    '.ht-help{margin-top:12px;padding:10px 12px;border-radius:11px;background:rgba(255,255,255,.03);border:1px dashed rgba(255,255,255,.1);font-size:11.5px;line-height:1.65;color:#8B95A3}.ht-help code{color:#FFB3E0;font-size:11px}',
    '@media(max-width:600px){.ht{padding:0;align-items:flex-end}.ht-box{max-height:92vh;border-radius:20px 20px 0 0}.ht-grid{grid-template-columns:1fr 1fr}.ht-th{height:74px}.ht-ft .ht-sp{display:none}.ht-ft{justify-content:stretch}.ht-ft .ht-b{flex:1}}'
  ].join('\n');
  function pop() {
    var p = document.getElementById('ht-pop'); if (p) return p;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    p = document.createElement('div'); p.id = 'ht-pop'; p.className = 'ht';
    p.innerHTML = '<div class="ht-box" role="dialog" aria-modal="true" aria-label="헤더 테마"><div class="ht-hd"><div><b>🎨 헤더 테마</b><small>누르면 위쪽 헤더에서 바로 미리 볼 수 있어요 · 적용을 눌러야 저장돼요</small></div><button class="x" onclick="closeHeaderTheme()" aria-label="닫기">×</button></div>' +
      '<div class="ht-bd" id="ht-bd"></div><div class="ht-ft" id="ht-ft"></div></div>';
    p.addEventListener('click', function (e) { if (e.target === p) window.closeHeaderTheme(); });
    document.body.appendChild(p);
    return p;
  }
  var scope = 'cid';
  function draw() {
    var L = H.list.themes, c = H.cfg || {}, sel = H.sel;
    document.getElementById('ht-bd').innerHTML = '<div class="ht-grid">' + L.map(function (t, i) {
      var tags = (c.own === t.id ? '<span>이 커뮤니티</span>' : '') + (c.global === t.id || (!c.global && t.id === H.list.default) ? '<span class="g">전체 기본</span>' : '');
      return '<button type="button" class="ht-c' + (sel === t.id ? ' on' : '') + '" style="animation-delay:' + Math.min(i, 12) * 40 + 'ms" onclick="_htPick(\'' + t.id + '\')"><div class="ht-th" style="background-image:url(&quot;' + esc(url(t.thumb || t.bgM || t.bg)) + '&quot;)"><div class="ht-tag">' + tags + '</div></div>' +
        '<div class="tx"><b>' + esc(t.name || t.id) + '</b><small>' + esc(FX[t.fx] || FX.snow) + (t.desc ? ' · ' + esc(t.desc) : '') + '</small></div></button>';
    }).join('') + '</div>' +
      '<div class="ht-help">새 테마 추가: GitHub <code>rdc6087940/lolket</code> 의 <code>lolket/image asset/header-themes/</code> 폴더에 이미지(가로 이미지 + 모바일용 세로 이미지)를 올리고 <code>themes.json</code> 에 한 줄 추가하면 여기에 나와요 · 효과(fx): ' + Object.keys(FX).map(function (k) { return '<code>' + k + '</code>'; }).join(' ') + '</div>';
    document.getElementById('ht-ft').innerHTML = '<div class="ht-seg"><button class="' + (scope === 'cid' ? 'on' : '') + '" onclick="_htScope(\'cid\')">이 커뮤니티만</button><button class="' + (scope === 'global' ? 'on' : '') + '" onclick="_htScope(\'global\')">모든 커뮤니티 기본</button></div><span class="ht-sp"></span>' +
      (c.own ? '<button class="ht-b" onclick="_htSave(true)" title="이 커뮤니티 설정을 지우고 전체 기본을 따라요">전체 기본 따르기</button>' : '') +
      '<button class="ht-b pri" id="ht-ok" onclick="_htSave(false)"' + (sel ? '' : ' disabled') + '>적용</button>';
  }
  window._htPick = function (id) { H.sel = id; apply(find(id), false); draw(); };
  window._htScope = function (s) { scope = s; draw(); };
  window._htSave = async function (clear) {
    var tk = typeof _statsAdminToken !== 'undefined' ? _statsAdminToken : (localStorage.getItem('sa_token') || '');
    var b = document.getElementById('ht-ok'); if (b) { b.disabled = true; b.textContent = '저장 중…'; }
    try {
      var r = await fetch(API + '/header-theme', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: tk, cid: cid(), scope: clear ? 'cid' : scope, theme: clear ? '' : H.sel }) });
      var j = await r.json(); if (!j.ok) throw new Error(j.error || '저장하지 못했어요');
      await loadCfg(); apply(find(H.cfg.theme), true);
      var t = find(H.cfg.theme); (typeof toast === 'function' ? toast : alert)(clear ? '이 커뮤니티는 전체 기본 테마를 따라요' : '🎨 "' + (t.name || t.id) + '" 테마를 ' + (scope === 'global' ? '모든 커뮤니티 기본으로' : '이 커뮤니티에') + ' 적용했어요' + (scope === 'global' && H.cfg.own ? ' (이 커뮤니티는 따로 고른 테마가 있어서 그대로예요)' : ''));
      H.sel = null; draw();
    } catch (e) { alert(e.message); if (b) { b.disabled = false; b.textContent = '적용'; } }
  };
  window.closeHeaderTheme = function () {
    var p = document.getElementById('ht-pop'); if (!p) return;
    p.classList.remove('on'); setTimeout(function () { p.style.display = 'none'; }, 230);
    if (H.sel && H.cfg) { H.sel = null; apply(find(H.cfg.theme), false); }   // 미리 보기만 하고 닫으면 원래대로
  };
  window.openHeaderTheme = async function () {
    var p = pop(); p.style.display = 'flex'; p.classList.remove('on'); void p.offsetWidth; requestAnimationFrame(function () { p.classList.add('on'); });
    document.getElementById('ht-bd').innerHTML = '<div style="padding:30px;text-align:center;color:#8B95A3">테마 불러오는 중…</div>'; document.getElementById('ht-ft').innerHTML = '';
    H.list = null; await Promise.all([loadList(), loadCfg()]); H.sel = null; scope = H.cfg.own || !H.cfg.global ? 'cid' : 'global'; draw();
  };
  document.addEventListener('keydown', function (e) { var p = document.getElementById('ht-pop'); if (e.key === 'Escape' && p && p.style.display === 'flex') window.closeHeaderTheme(); });
})();
