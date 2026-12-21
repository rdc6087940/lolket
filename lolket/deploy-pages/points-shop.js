/* ══ 🛍️ 상점 (커뮤니티 포인트) ══
 *  유저: ptShopOpen(cid) 전체 화면 · ptShopEmbed(el, cid) 지갑 창 안 · ptShopInv(el, cid) 보관함
 *  관리: ptShopAdmin(el, cid) — 상품 · 처리함 · 카테고리 · 태그 · 상점 설정 (포인트 경제 화면 안)
 *  가격 · 조건 · 재고 · 한도는 서버가 계산해요. 화면은 서버가 준 값을 보여주기만 하고, 살 때 서버가 다시 확인해요.
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com/points';
  var GH_API = 'https://api.github.com/repos/rdc6087940/lolket/contents/lolket/image%20asset/';
  var GH_RAW = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/lolket/image%20asset/';
  // 새 탭(PC) · 페이지 이동(모바일)
  function ptIsMobile() { try { return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches; } catch (e) { return false; } }
  function ptGo(url) { if (ptIsMobile()) { location.href = url; return; } var w = window.open(url, '_blank'); if (!w) location.href = url; }
  function ptLeave(fallback) {
    // 따로 연 탭이면 탭 닫기 · 페이지 이동으로 왔으면 뒤로 가기
    if (window.opener && !ptIsMobile()) { window.close(); setTimeout(function () { location.href = fallback; }, 200); return; }
    if (history.length > 1 && document.referrer && document.referrer.indexOf(location.origin) === 0) { history.back(); return; }
    location.href = fallback;
  }
  window.ptGo = ptGo; window.ptIsMobile = ptIsMobile;
  var CSS = [
    ".sh-ov{position:fixed;inset:0;z-index:9750;background:#070B10;overflow-y:auto;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3}",
    ".sh{max-width:1200px;margin:0 auto;padding:18px 16px 60px;display:flex;flex-direction:column;gap:12px}",
    ".sh-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.sh-top h2{margin:0;font-size:20px}.sh-top .sp{flex:1}",
    ".sh-orig{margin-bottom:14px;padding:12px 14px;border-radius:12px;border:1px solid rgba(167,139,250,.35);background:linear-gradient(135deg,rgba(139,92,246,.1),rgba(255,213,74,.04))}.sh-orig-h{display:flex;flex-direction:column;gap:3px;margin-bottom:10px}.sh-orig-h b{font-size:13.5px;color:#C4B5FD}.sh-orig-h span{font-size:11.5px;color:#8B95A3;line-height:1.6}",
    ".sh-orig-l{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:8px}.sh-orig-c{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;background:rgba(0,0,0,.25);border:1px solid rgba(255,255,255,.07)}.sh-orig-c img{width:46px;height:46px;border-radius:9px;object-fit:cover;flex-shrink:0}.sh-orig-c > div{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.sh-orig-c b{font-size:12.5px}.sh-orig-c small{font-size:10.5px;color:#8B95A3}.sh-orig-c em{font-style:normal;font-size:11px}",
    ".sh-orig-note{margin:-4px 0 12px;padding:9px 11px;border-radius:9px;background:rgba(139,92,246,.1);border:1px solid rgba(167,139,250,.35);font-size:12px;color:#D9CCFF;line-height:1.6}",
    ".sh-sub{display:inline-block;margin:4px 0 2px;padding:2px 9px;border-radius:10px;background:rgba(91,227,139,.12);border:1px solid rgba(91,227,139,.4);color:#7FF0A8;font-size:11px;font-weight:800}",
    ".sh-frz{margin-bottom:10px;padding:10px 12px;border-radius:10px;background:rgba(255,107,107,.1);border:1px solid rgba(255,107,107,.4);color:#FFB4B4;font-size:12.5px;line-height:1.5}.sh-frz b{color:#FFD0D0}",
    ".sh-bal{padding:6px 14px;border-radius:20px;background:rgba(255,213,74,.12);border:1px solid rgba(255,213,74,.4);color:#FFE08A;font-weight:900;font-size:14px}",
    ".sh-b{height:32px;padding:0 13px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}.sh-b:hover:not(:disabled){background:rgba(255,255,255,.09)}.sh-b.pri{background:linear-gradient(135deg,#FFD34D,#F0A030);color:#1A1205;border:0}.sh-b.dn{color:#FF8A8A;border-color:rgba(255,138,138,.4)}.sh-b:disabled{opacity:.45;cursor:default}.sh-b.sm{height:26px;padding:0 9px;font-size:11px}",
    ".sh-fl{display:flex;gap:5px;flex-wrap:wrap;align-items:center}.sh-fl button{height:28px;padding:0 12px;border-radius:14px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#8B95A3;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}.sh-fl button.on{background:#FFD34D;color:#1A1205;border-color:#FFD34D}",
    ".sh-tg{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:10px;font-size:10.5px;font-weight:700;border:1px solid;margin:0 3px 3px 0}",
    ".sh-fl .sh-tg{cursor:pointer;height:24px;opacity:.55}.sh-fl .sh-tg.on{opacity:1;box-shadow:0 0 0 1px currentColor inset}",
    ".sh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}",
    ".sh-it{display:flex;flex-direction:column;border-radius:12px;background:#0E151D;border:1px solid rgba(255,255,255,.07);overflow:hidden;transition:transform .15s,border-color .15s}.sh-it:hover{transform:translateY(-2px);border-color:rgba(255,213,74,.35)}",
    ".sh-it.no{filter:saturate(.55) brightness(.78)}.sh-it.off{outline:2px dashed rgba(255,138,138,.4)}",
    ".sh-im{position:relative;aspect-ratio:4/3;background:linear-gradient(135deg,#141C26,#0B1017);display:grid;place-items:center;font-size:40px}.sh-im img{width:100%;height:100%;object-fit:cover}",
    ".sh-im .bd{position:absolute;left:8px;top:8px;display:flex;gap:4px;flex-wrap:wrap}.sh-im .bd span{padding:2px 7px;border-radius:5px;font-size:10.5px;font-weight:800;background:rgba(0,0,0,.65)}",
    ".sh-bd-sale{color:#FF8A8A}.sh-bd-left{color:#FFE08A}.sh-bd-off{color:#FF8A8A}",
    ".sh-bo{padding:10px 12px;display:flex;flex-direction:column;gap:5px;flex:1}.sh-bo b{font-size:14px}.sh-bo .ds{font-size:11.5px;color:#A6B0BD;line-height:1.5;white-space:pre-wrap;max-height:54px;overflow:hidden}",
    ".sh-pr{display:flex;align-items:baseline;gap:6px;margin-top:auto}.sh-pr strong{font-size:18px;color:#FFE08A;font-variant-numeric:tabular-nums}.sh-pr s{font-size:11.5px;color:#6B7684}.sh-pr small{font-size:10.5px;color:#8B95A3}",
    ".sh-cd{font-size:10.5px;line-height:1.6}.sh-cd .ok{color:#5BE38B}.sh-cd .no{color:#FF8A8A}",
    ".sh-why{font-size:10.5px;color:#FF9C94}",
    ".sh-it .sh-b{width:100%;margin-top:6px;height:34px;font-size:12.5px}",
    ".sh-empty{padding:34px;text-align:center;color:#8B95A3;font-size:13px;border:1px dashed rgba(255,255,255,.12);border-radius:12px}",
    ".sh-md{position:fixed;inset:0;z-index:9850;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:14px}",
    ".sh-mb{width:min(640px,100%);max-height:92vh;overflow-y:auto;background:#0E151D;border:1px solid rgba(255,213,74,.3);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:10px;color:#E8EDF3;font-family:'IBM Plex Sans KR',sans-serif}",
    ".sh-mb h3{margin:0;font-size:16px}.sh-mb p{margin:0;font-size:12px;color:#8B95A3;line-height:1.6}",
    ".sh-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:8px}.sh-f label,.sh-lb{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#8B95A3;font-weight:700}",
    ".sh-in,.sh-f input,.sh-f select,.sh-mb textarea{min-height:34px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:#0A1017;color:#E8EDF3;padding:0 10px;font-family:inherit;font-size:13px}.sh-mb textarea{padding:8px 10px;resize:vertical}",
    ".sh-sec{padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.07);display:flex;flex-direction:column;gap:8px}.sh-sec>b{font-size:12.5px}",
    ".sh-pv{display:flex;gap:4px;flex-wrap:wrap;font-size:11px}.sh-pv span{padding:3px 8px;border-radius:6px;background:rgba(255,213,74,.1);color:#FFE08A}",
    ".sh-imgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px;max-height:220px;overflow-y:auto}.sh-imgs button{aspect-ratio:1;border-radius:8px;border:2px solid transparent;background:#0A1017;padding:0;overflow:hidden;cursor:pointer}.sh-imgs button.on{border-color:#FFD34D}.sh-imgs img{width:100%;height:100%;object-fit:cover}",
    ".sh-row{display:flex;gap:6px;align-items:center;flex-wrap:wrap}",
    ".sh-t{width:100%;border-collapse:collapse;font-size:12.5px}.sh-t th{color:#7A8594;font-size:10.5px;text-align:left;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap}.sh-t td{padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.04);vertical-align:middle}.sh-t td.n{text-align:right;font-variant-numeric:tabular-nums}",
    ".sh-sw{display:inline-flex;align-items:center;gap:7px;padding:3px 9px 3px 3px;border-radius:20px;border:1px solid rgba(255,107,107,.3);background:rgba(255,107,107,.08);color:#FF9A9A;font-size:11px;font-weight:800;font-family:inherit;cursor:pointer;white-space:nowrap;transition:background .25s,border-color .25s,color .25s}" +
    ".sh-sw i{position:relative;width:30px;height:18px;border-radius:9px;background:rgba(255,255,255,.12);transition:background .25s}.sh-sw i:after{content:'';position:absolute;left:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#C9D0DA;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .28s cubic-bezier(.3,1.4,.5,1),background .25s}" +
    ".sh-sw.on{border-color:rgba(91,227,139,.35);background:rgba(91,227,139,.1);color:#7EE0AE}.sh-sw.on i{background:#2FBF71}.sh-sw.on i:after{transform:translateX(12px);background:#fff}.sh-sw:hover{filter:brightness(1.15)}.sh-sw:disabled{opacity:.6;cursor:progress}" +
    ".sh-st{padding:2px 8px;border-radius:5px;font-size:10.5px;font-weight:800}.sh-st.own{background:rgba(90,176,255,.15);color:#8CC8FF}.sh-st.req{background:rgba(255,181,71,.18);color:#FFC977}.sh-st.done{background:rgba(91,227,139,.15);color:#7EE0AE}.sh-st.refund{background:rgba(255,107,107,.15);color:#FF9C94}",
    ".sh-tabs{display:flex;gap:4px;border-bottom:1px solid rgba(255,255,255,.08);padding-bottom:6px;flex-wrap:wrap}.sh-tabs button{height:30px;padding:0 13px;border-radius:7px 7px 0 0;border:0;background:transparent;color:#8B95A3;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer}.sh-tabs button.on{background:rgba(255,213,74,.12);color:#FFE08A}",
    ".sh-tw{overflow-x:auto}",
    ".sh-bm{width:min(520px,100%)}",
    ".sh-bm-it{display:flex;gap:12px;padding:12px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07)}",
    ".sh-bm-im{width:120px;height:90px;flex-shrink:0;border-radius:10px;overflow:hidden;background:linear-gradient(135deg,#141C26,#0B1017);display:grid;place-items:center;font-size:36px}.sh-bm-im img{width:100%;height:100%;object-fit:contain}",
    ".sh-bm-in{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}.sh-bm-in b{font-size:15px}.sh-bm-in small{font-size:11px;color:#8B95A3}.sh-bm-in .ds{font-size:12px;color:#A6B0BD;line-height:1.5;white-space:pre-wrap;max-height:90px;overflow-y:auto}.sh-bm-in .mt{font-size:11px;color:#7A8594}",
    ".sh-bm-calc{display:flex;flex-direction:column;gap:6px;padding:12px 14px;border-radius:12px;background:#0A1017;border:1px solid rgba(255,255,255,.08)}.sh-bm-calc>div{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;color:#A6B0BD}.sh-bm-calc b{font-variant-numeric:tabular-nums;color:#E8EDF3}.sh-bm-calc .mi{color:#FF9C94}.sh-bm-calc s{color:#6B7684;font-size:11px}.sh-bm-calc em{color:#FF8A8A;font-style:normal;font-size:11px;font-weight:800}",
    ".sh-bm-calc .tot{border-top:1px dashed rgba(255,255,255,.12);padding-top:8px;margin-top:2px}.sh-bm-calc .tot b{font-size:18px;color:#FFE08A}.sh-bm-calc .tot b.mi{color:#FF8A8A}",
    ".sh-bm-warn{padding:10px 12px;border-radius:10px;background:rgba(255,181,71,.08);border:1px solid rgba(255,181,71,.35);color:#FFD9A0;font-size:12px;line-height:1.6}.sh-bm-warn b{color:#FFC977}",
    ".sh-agree{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:10px 16px;border-radius:12px;border:2px solid rgba(255,255,255,.18);background:rgba(255,255,255,.03);color:#A6B0BD;font-family:inherit;font-size:13.5px;font-weight:800;text-align:left;cursor:pointer;transition:background .15s,border-color .15s,color .15s}",
    ".sh-agree .bx{width:26px;height:26px;flex-shrink:0;border-radius:7px;border:2px solid rgba(255,255,255,.3);display:grid;place-items:center;transition:all .15s}",
    ".sh-agree.on{border-color:#5BE38B;background:rgba(91,227,139,.1);color:#CFF5DD}.sh-agree.on .bx{background:#5BE38B;border-color:#5BE38B}.sh-agree.on .bx::after{content:'✓';color:#06210F;font-size:16px;font-weight:900}",
    ".sh-agree:disabled{opacity:.45;cursor:default}",
    ".sh-agree{transition:background .2s,border-color .2s,color .2s,transform .12s cubic-bezier(.3,.7,.4,1.4),box-shadow .2s;-webkit-tap-highlight-color:transparent}",
    ".sh-agree:not(:disabled):hover{border-color:rgba(255,255,255,.32)}.sh-agree.on:not(:disabled):hover{border-color:#7AF0A4}",
    ".sh-agree:not(:disabled):active{transform:scale(.97) translateY(1px);box-shadow:inset 0 2px 8px rgba(0,0,0,.35)}",
    ".sh-agree.on{box-shadow:0 0 0 4px rgba(91,227,139,.12)}",
    ".sh-agree .bx{transition:background .18s,border-color .18s,transform .18s}.sh-agree:not(:disabled):active .bx{transform:scale(.85)}",
    ".sh-agree.pop .bx{animation:shBxPop .36s cubic-bezier(.3,.7,.4,1.5)}.sh-agree.on .bx::after{display:inline-block;animation:shChk .3s cubic-bezier(.3,.7,.4,1.6) both}",
    ".sh-agree.unpop .bx{animation:shBxOff .22s ease-out}",
    "@keyframes shBxPop{0%{transform:scale(.75)}55%{transform:scale(1.18)}100%{transform:scale(1)}}",
    "@keyframes shBxOff{0%{transform:scale(.85)}100%{transform:scale(1)}}",
    "@keyframes shChk{0%{transform:scale(0) rotate(-30deg);opacity:0}100%{transform:scale(1) rotate(0);opacity:1}}",
    "#sh-buy-go{transition:filter .2s,transform .12s,box-shadow .25s,opacity .2s}#sh-buy-go:not(:disabled){box-shadow:0 6px 18px rgba(240,160,48,.35)}#sh-buy-go:not(:disabled):active{transform:scale(.97)}",
    "#sh-buy-go.ready{animation:shGo .5s ease-out}@keyframes shGo{0%{box-shadow:0 0 0 0 rgba(255,211,77,.7)}100%{box-shadow:0 0 0 14px rgba(255,211,77,0),0 6px 18px rgba(240,160,48,.35)}}",
    "@media (prefers-reduced-motion:reduce){.sh-agree,.sh-agree .bx,#sh-buy-go{transition:none!important;animation:none!important}.sh-agree.on .bx::after,.sh-agree.pop .bx,#sh-buy-go.ready{animation:none!important}}",
    ".sh-bg{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;background:#1A2030}",
    ".sh-bg-img{position:absolute;inset:-3%;background:url('/shop-bg.webp') center 40%/cover no-repeat;animation:shKb 40s ease-in-out infinite alternate}",
    "@keyframes shKb{from{transform:scale(1) translate(0,0)}to{transform:scale(1.07) translate(-1.2%,-1%)}}",
    ".sh-bg-ray{position:absolute;inset:-20%;background:linear-gradient(115deg,transparent 35%,rgba(255,236,190,.16) 45%,transparent 55%);animation:shRay 14s ease-in-out infinite;mix-blend-mode:screen}",
    "@keyframes shRay{0%{transform:translateX(-35%)}60%,100%{transform:translateX(35%)}}",
    ".sh-bg-dim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(7,11,16,.62) 0%,rgba(7,11,16,.72) 35%,rgba(7,11,16,.76) 70%,rgba(7,11,16,.66) 100%),radial-gradient(ellipse at 50% 40%,transparent 40%,rgba(7,11,16,.45) 100%)}",
    ".sh-bg-dust{position:absolute;inset:0}.sh-bg-dust i{position:absolute;border-radius:50%;background:#FFE9B0;box-shadow:0 0 8px 2px rgba(255,220,140,.6);opacity:0;animation:shDust 20s linear infinite}",
    "@keyframes shDust{0%{transform:translate(0,0);opacity:0}12%{opacity:.85}55%{transform:translate(30px,-35vh);opacity:.6}90%{opacity:.25}100%{transform:translate(-20px,-70vh);opacity:0}}",
    ".sh-main{position:relative;z-index:1}",
    ".sh-main .sh-fl .sh-tg{background:rgba(7,11,16,.7);opacity:.8;backdrop-filter:blur(4px)}.sh-main .sh-fl .sh-tg.on{opacity:1;background:rgba(7,11,16,.85)}",
    "@media (prefers-reduced-motion:reduce){.sh-bg-img,.sh-bg-ray,.sh-bg-dust i{animation:none!important}.sh-bg-ray,.sh-bg-dust{display:none}}",
    ".sh-top h2,.sh-fl button,.sh-empty{text-shadow:0 1px 6px rgba(0,0,0,.5)}.sh-fl button:not(.on){background:rgba(7,11,16,.55);backdrop-filter:blur(4px)}.sh-empty{background:rgba(7,11,16,.6)}",
    ".sh-loading{display:flex;flex-direction:column;align-items:center;gap:12px}.sh-spin{width:34px;height:34px;border-radius:50%;border:3px solid rgba(255,213,74,.15);border-top-color:#FFD34D;border-right-color:#F0A030;animation:shSpin .8s linear infinite}@keyframes shSpin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.sh-spin{animation-duration:2.4s}}",
    ".sh-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9990;padding:9px 16px;border-radius:9px;background:#0E151D;border:1px solid rgba(255,213,74,.45);color:#FFE08A;font-size:13px;font-weight:800;font-family:'IBM Plex Sans KR',sans-serif}",
    ".sh-mini .sh-grid{grid-template-columns:repeat(2,1fr);gap:8px}.sh-mini .sh-im{aspect-ratio:16/9}.sh-mini .sh-bo b{font-size:12.5px}.sh-mini .sh-bo .ds{display:none}"
  ].join('\n');
  if (!document.getElementById('sh-css')) { var st = document.createElement('style'); st.id = 'sh-css'; st.textContent = CSS; document.head.appendChild(st); }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('ko-KR'); }
  function toast(m) { var d = document.createElement('div'); d.className = 'sh-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
  function myId() { try { var u = (typeof _discordUser !== 'undefined' && _discordUser) || JSON.parse(sessionStorage.getItem('discord_user') || 'null'); return u ? String(u.id) : ''; } catch (e) { return ''; } }
  function dtoken() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken && j.user && (!myId() || String(j.user.id) === myId())) t = j.dtoken; } catch (e) {} }
    return t;
  }
  function atoken() { return typeof _sessionToken !== 'undefined' ? _sessionToken : ''; }
  async function post(cid, b) {
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: cid, dtoken: dtoken() || undefined, token: atoken() || undefined }, b)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { var er = new Error(j.error || ('오류 ' + r.status)); er.j = j; throw er; }
    return j;
  }
  function dtLocal(ms) { if (!ms) return ''; var d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); }
  function dtParse(v) { if (!v) return null; var t = new Date(v).getTime(); return isFinite(t) ? t : null; }
  function dtShow(ms) { var d = new Date(ms); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  // 가격 규칙 미리보기 (서버와 같은 규칙 · 보여주기용)
  function priceN(r, n) {
    r = r || {}; var P = function (v) { return Math.max(0, Math.round(+v || 0)); }, p;
    if (r.t === 'mult') p = P(r.p) * Math.pow(Math.max(1, +r.k || 2), n);
    else if (r.t === 'add') p = P(r.p) + P(r.d) * n;
    else if (r.t === 'steps') { var L = (r.list || []).map(P); if (!L.length) return null; if (n < L.length) p = L[n]; else if (r.after === 'stop') return null; else p = L[L.length - 1]; }
    else p = P(r.p);
    if (r.max > 0) p = Math.min(p, P(r.max));
    return Math.round(p);
  }
  function ruleText(r) {
    r = r || {};
    if (r.t === 'mult') return '처음 ' + fmt(r.p) + ' · 살 때마다 ×' + r.k + (r.max ? ' (최대 ' + fmt(r.max) + ')' : '');
    if (r.t === 'add') return '처음 ' + fmt(r.p) + ' · 살 때마다 +' + fmt(r.d) + (r.max ? ' (최대 ' + fmt(r.max) + ')' : '');
    if (r.t === 'steps') return '횟수별 ' + (r.list || []).map(fmt).join(' → ') + (r.after === 'stop' ? ' (그 뒤 판매 끝)' : ' (그 뒤 마지막 가격)');
    return '고정 ' + fmt(r.p);
  }

  // ══ 상점 배경 : 장터 그림 (/shop-bg.webp) + 떠다니는 빛 가루 ══
  function shopBg() {
    var rnd = (function (seed) { return function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }; })(11);
    var h = '<div class="sh-bg-img"></div><div class="sh-bg-ray"></div><div class="sh-bg-dim"></div><div class="sh-bg-dust">';
    for (var i = 0; i < 26; i++) {
      var sz = (rnd() * 4 + 2).toFixed(1);
      h += '<i style="left:' + (rnd() * 100).toFixed(1) + '%;top:' + (40 + rnd() * 60).toFixed(1) + '%;width:' + sz + 'px;height:' + sz + 'px;animation-delay:-' + (rnd() * 20).toFixed(1) + 's;animation-duration:' + (14 + rnd() * 14).toFixed(1) + 's"></i>';
    }
    return h + '</div>';
  }
  // ══ 유저 상점 ══
  var U = { cid: '', d: null, cat: '', tags: [], el: null, mini: false };
  function itemCard(it, d) {
    var eb = !!(d.wallet && d.wallet.eb > Date.now()), fz = !!(d.wallet && d.wallet.frz) || eb, q = Object.assign({}, it.q || {}), unit = esc(d.cfg.unit);
    if (fz && q.can) { q.can = false; q.why = [eb && !d.wallet.frz ? '사법부 경제활동 금지 중이라 살 수 없어요' : '거래가 정지된 지갑이라 살 수 없어요']; }
    var tagHtml = (it.tags || []).map(function (t) { var g = d.tags[t]; return g ? '<span class="sh-tg" style="color:' + g.color + ';border-color:' + g.color + '66">#' + esc(g.name) + '</span>' : ''; }).join('');
    var badges = (it.saleOn ? '<span class="sh-bd-sale">-' + it.sale.pct + '%</span>' : '') + (q.left != null ? '<span class="sh-bd-left">남은 ' + q.left + '개</span>' : '') + (!it.on ? '<span class="sh-bd-off">판매 중지</span>' : '');
    var conds = (q.conds || []).length ? '<div class="sh-cd">' + q.conds.map(function (c) { return '<div class="' + (c.ok ? 'ok' : 'no') + '">' + (c.ok ? '✓ ' : '✕ ') + esc(c.txt) + (c.cur != null && !c.ok ? ' (지금 ' + fmt(c.cur) + ')' : '') + '</div>'; }).join('') + '</div>' : '';
    var lim = it.limit && it.limit.n > 0 ? '<small>' + ({ all: '1인', day: '하루', week: '일주일', month: '한 달' }[it.limit.per] || '') + ' ' + it.limit.n + '개' + (q.limLeft != null ? ' · 남은 ' + q.limLeft : '') + '</small>' : '';
    var pr = q.price == null ? '<strong style="color:#8B95A3">판매 끝</strong>' : '<strong>' + fmt(q.price) + ' ' + unit + '</strong>' + (it.saleOn && q.base !== q.price ? '<s>' + fmt(q.base) + '</s>' : '') + (q.n ? '<small>' + (q.n + 1) + '번째 구매가</small>' : '');
    return '<div class="sh-it' + (q.can ? '' : ' no') + (it.on ? '' : ' off') + '"><div class="sh-im">' + (it.img ? '<img src="' + esc(it.img) + '" alt="" loading="lazy" onerror="this.remove()">' : '🎁') + (badges ? '<div class="bd">' + badges + '</div>' : '') + '</div>' +
      '<div class="sh-bo"><b>' + esc(it.name) + '</b><div>' + tagHtml + '</div>' + (it.orig && d.subs && d.subs[it.orig] > Date.now() ? '<div class="sh-sub">✅ 이용 중 · ' + dtShow(d.subs[it.orig]) + '까지</div>' : '') + '<div class="ds">' + esc(it.desc || '') + '</div>' + conds +
      '<div class="sh-pr">' + pr + lim + '</div>' + (!q.can && q.why && q.why.length ? '<div class="sh-why">' + esc(q.why[0]) + '</div>' : '') +
      '<button class="sh-b pri" onclick="ptShopBuy(\'' + it.id + '\')"' + (q.can ? '' : ' disabled') + '>' + (q.can ? '구매하기' : '구매 불가') + '</button></div></div>';
  }
  function shopHtml() {
    var d = U.d; if (!d) return '<div class="sh-empty sh-loading" role="status"><span class="sh-spin" aria-hidden="true"></span>상점을 불러오는 중…</div>';
    var cats = Object.keys(d.cats).map(function (k) { return Object.assign({ id: k }, d.cats[k]); }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var tagIds = Object.keys(d.tags);
    var fzH = d.wallet && d.wallet.frz ? '<div class="sh-frz" role="alert">🔒 <b>거래가 정지된 지갑이에요</b> · 정지가 풀릴 때까지 상품을 살 수 없어요 · 궁금한 점은 관리자에게 문의해 주세요</div>' : d.wallet && d.wallet.eb > Date.now() ? '<div class="sh-frz" role="alert">💸 <b>사법부 경제활동 금지 중이에요</b> · ' + (function (e) { return (e.getMonth() + 1) + '/' + e.getDate() + ' ' + String(e.getHours()).padStart(2, '0') + ':' + String(e.getMinutes()).padStart(2, '0'); })(new Date(d.wallet.eb)) + '까지 상품을 살 수 없어요</div>' : '';
    var L = d.items.filter(function (it) { return (!U.cat || it.cat === U.cat) && U.tags.every(function (t) { return (it.tags || []).indexOf(t) >= 0; }); });
    var h = fzH + '<div class="sh-fl"><button class="' + (!U.cat ? 'on' : '') + '" onclick="ptShopCat(\'\')">전체</button>' + cats.map(function (c) { return '<button class="' + (U.cat === c.id ? 'on' : '') + '" onclick="ptShopCat(\'' + c.id + '\')">' + esc(c.name) + '</button>'; }).join('') + '</div>';
    if (tagIds.length) h += '<div class="sh-fl">' + tagIds.map(function (t) { var g = d.tags[t]; return '<span class="sh-tg' + (U.tags.indexOf(t) >= 0 ? ' on' : '') + '" style="color:' + g.color + ';border-color:' + g.color + '66" onclick="ptShopTag(\'' + t + '\')">#' + esc(g.name) + '</span>'; }).join('') + '</div>';
    h += L.length ? '<div class="sh-grid">' + L.map(function (it) { return itemCard(it, d); }).join('') + '</div>' : '<div class="sh-empty">' + (d.items.length ? '조건에 맞는 상품이 없어요' : '아직 판매 중인 상품이 없어요') + '</div>';
    return h;
  }
  function drawShop() {
    if (!U.el) return;
    if (U.mini) { U.el.innerHTML = '<div class="sh-mini">' + shopHtml() + '<div style="margin-top:8px"><button class="sh-b" style="width:100%" onclick="ptShopOpen(\'' + U.cid + '\')">🛍️ 상점 크게 보기</button></div></div>'; return; }
    var d = U.d;
    U.el.innerHTML = '<div class="sh"><div class="sh-top"><h2>🛍️ ' + (d ? esc(d.cfg.name) : '') + ' 상점</h2>' + (d && d.wallet ? '<span class="sh-bal">🪙 ' + fmt(d.wallet.bal) + ' ' + esc(d.cfg.unit) + '</span>' : d && dtoken() ? '<span class="sh-bal" style="opacity:.6">지갑 없음</span>' : '') +
      '<span class="sp"></span><button class="sh-b" onclick="ptShopInvOpen()">🎒 내 보관함</button><button class="sh-b" onclick="ptShopClose()">' + (ptIsMobile() ? '← 돌아가기' : '닫기') + '</button></div>' +
      (!dtoken() ? '<div class="sh-empty" style="padding:12px">구경은 누구나 할 수 있어요 · 사려면 디스코드 로그인이 필요해요</div>' : '') + shopHtml() + '</div>';
  }
  async function loadShop() { U.d = null; drawShop(); try { U.d = await post(U.cid, { op: 'shop' }); } catch (e) { toast(e.message); U.d = { cfg: { unit: '', name: '' }, cats: {}, tags: {}, items: [] }; } drawShop(); }
  window.ptShopOpen = function (cid) {
    cid = cid || U.cid || (typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : '');
    // 상점은 /shop 페이지에서만 열어요 (다른 페이지에서 부르면 새 탭 · 모바일은 페이지 이동)
    if (!window.PT_SHOP_PAGE) { if (window.ptWalletClose) window.ptWalletClose(); ptGo('/shop?cid=' + encodeURIComponent(cid)); return; }
    U.cid = cid; U.mini = false; U.cat = ''; U.tags = [];
    var ov = document.getElementById('sh-ov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'sh-ov'; ov.className = 'sh-ov'; ov.innerHTML = '<div class="sh-bg" aria-hidden="true">' + shopBg() + '</div><div id="sh-main" class="sh-main"></div>'; document.body.appendChild(ov); }
    if (window.ptWalletClose) window.ptWalletClose();
    U.el = document.getElementById('sh-main'); document.body.style.overflow = 'hidden'; loadShop();
  };
  window.ptShopClose = function () {
    if (window.PT_SHOP_PAGE) return ptLeave('/stats?cid=' + encodeURIComponent(U.cid));
    var ov = document.getElementById('sh-ov'); if (ov) ov.remove(); document.body.style.overflow = '';
  };
  window.ptShopEmbed = function (el, cid) { U.cid = cid; U.el = el; U.mini = true; U.cat = ''; U.tags = []; loadShop(); };
  window.ptShopCat = function (c) { U.cat = c; drawShop(); };
  window.ptShopTag = function (t) { var i = U.tags.indexOf(t); if (i >= 0) U.tags.splice(i, 1); else U.tags.push(t); drawShop(); };
  // ── 구매 확인 창 : 동의 버튼을 켜야 구매 버튼이 켜져요 ──
  window.ptShopBuy = function (id) {
    var it = U.d && U.d.items.find(function (x) { return x.id === id; }); if (!it) return;
    if (!dtoken()) return toast('디스코드 로그인이 필요해요');
    // 🎨 치장 상품: 챔피언 · 스킨 · 위치를 고르는 전용 구매 화면 (points-cosm.js)
    if (it.orig === 'cardbg' || it.orig === 'walletbg' || it.orig === 'statsbg') {
      var go = function () { window.ptCosmBuy(U.cid, it, U.d, function () { loadShop(); }); };
      if (window.ptCosmBuy) return go();
      var sc = document.createElement('script'); sc.src = 'points-cosm.js?v=4'; sc.onload = go; sc.onerror = function () { toast('치장 화면을 불러오지 못했어요. 새로고침해 주세요'); }; document.head.appendChild(sc); return;
    }
    var d = U.d, q = it.q || {}, unit = esc(d.cfg.unit), bal = d.wallet ? Number(d.wallet.bal) || 0 : null;
    var after = bal == null ? null : bal - q.price, short = after != null && after < 0;
    var tagHtml = (it.tags || []).map(function (t) { var g = d.tags[t]; return g ? '<span class="sh-tg" style="color:' + g.color + ';border-color:' + g.color + '66">#' + esc(g.name) + '</span>' : ''; }).join('');
    var lim = it.limit && it.limit.n > 0 ? ({ all: '1인', day: '하루', week: '일주일', month: '한 달' }[it.limit.per] || '') + ' ' + it.limit.n + '개까지' + (q.limLeft != null ? ' (남은 ' + q.limLeft + '개)' : '') : '';
    var old = document.getElementById('sh-buy'); if (old) old.remove();
    var md = document.createElement('div'); md.className = 'sh-md'; md.id = 'sh-buy'; md.onclick = function (e) { if (e.target === md) md.remove(); };
    md.innerHTML = '<div class="sh-mb sh-bm"><h3>🛍️ 구매 확인</h3>' +
      '<div class="sh-bm-it"><div class="sh-bm-im">' + (it.img ? '<img src="' + esc(it.img) + '" alt="" onerror="this.remove()">' : '🎁') + '</div>' +
        '<div class="sh-bm-in"><b>' + esc(it.name) + '</b>' + (d.cats[it.cat] ? '<small>' + esc(d.cats[it.cat].name) + '</small>' : '') + '<div>' + tagHtml + '</div>' +
        (it.desc ? '<div class="ds">' + esc(it.desc) + '</div>' : '') +
        '<div class="mt">' + (q.n ? (q.n + 1) + '번째 구매가 · ' : '') + (lim ? lim + ' · ' : '') + (q.left != null ? '남은 재고 ' + q.left + '개 · ' : '') + (it.use === false ? '산 뒤 바로 처리 완료' : '산 뒤 보관함 → 사용 요청 → 관리자 처리') + '</div></div></div>' +
      '<div class="sh-bm-calc"><div><span>지금 잔액</span><b>' + (bal == null ? '-' : fmt(bal) + ' ' + unit) + '</b></div>' +
        '<div><span>상품 가격' + (it.saleOn && q.base !== q.price ? ' <s>' + fmt(q.base) + '</s> <em>-' + it.sale.pct + '%</em>' : '') + '</span><b class="mi">- ' + fmt(q.price) + ' ' + unit + '</b></div>' +
        '<div class="tot"><span>구매 후 잔액</span><b class="' + (short ? 'mi' : '') + '">' + (after == null ? '-' : fmt(after) + ' ' + unit) + '</b></div></div>' +
      (short ? '<div class="sh-bm-warn" style="border-color:rgba(255,107,107,.5)">잔액이 부족해요.</div>' : '') +
      '<div class="sh-bm-warn">⚠️ <b>구매한 상품은 교환·환불이 어려워요.</b><br>구매하면 바로 ' + unit + '가 빠지고 되돌릴 수 없어요. 문제가 있을 때만 관리자 확인 후 예외적으로 환불될 수 있어요.</div>' +
      '<button type="button" class="sh-agree" id="sh-agree" aria-pressed="false"' + (short ? ' disabled' : '') + '><span class="bx"></span><span>위 내용을 확인했고, 교환·환불이 어렵다는 것에 동의해요</span></button>' +
      '<div class="sh-row"><button class="sh-b" style="flex:1;height:44px" onclick="document.getElementById(\'sh-buy\').remove()">취소</button>' +
      '<button class="sh-b pri" id="sh-buy-go" style="flex:2;height:44px;font-size:14px" disabled>' + fmt(q.price) + ' ' + unit + ' 구매하기</button></div></div>';
    document.body.appendChild(md);
    var ag = document.getElementById('sh-agree'), go = document.getElementById('sh-buy-go');
    ag.onclick = function () {
      var on = ag.getAttribute('aria-pressed') !== 'true';
      ag.setAttribute('aria-pressed', on ? 'true' : 'false'); ag.classList.toggle('on', on);
      ag.classList.remove('pop', 'unpop'); void ag.offsetWidth; ag.classList.add(on ? 'pop' : 'unpop');
      go.disabled = !on || short;
      go.classList.remove('ready'); if (on && !short) { void go.offsetWidth; go.classList.add('ready'); }
    };
    go.onclick = async function () {
      if (ag.getAttribute('aria-pressed') !== 'true') return;
      go.disabled = true; ag.disabled = true; go.textContent = '구매하는 중…';
      try {
        var j = await post(U.cid, { op: 'buy', item: id, price: q.price });
        md.remove();
        toast('구매했어요! 잔액 ' + fmt(j.bal) + ' ' + d.cfg.unit + (j.subUntil ? ' · ' + dtShow(j.subUntil) + '까지 이용할 수 있어요' : it.use === false ? '' : ' · 보관함에 들어갔어요'));
        loadShop();
      } catch (e) {
        md.remove(); toast(e.message);
        if (e.j && e.j.changed) { toast('가격이나 조건이 바뀌었어요. 새 가격을 확인하고 다시 눌러 주세요'); loadShop(); }
      }
    };
  };
  // ── 내 보관함 ──
  var ST = { own: '보관 중', req: '사용 요청함', done: '처리 완료', refund: '환불됨' };
  window.ptShopInv = async function (el, cid) {
    el.innerHTML = '<div class="sh-empty sh-loading" role="status"><span class="sh-spin" aria-hidden="true"></span>보관함을 불러오는 중…</div>';
    try {
      var j = await post(cid, { op: 'inv' });
      el.innerHTML = j.list.length ? j.list.map(function (o) {
        return '<div class="sh-row" style="padding:8px 4px;border-bottom:1px solid rgba(255,255,255,.05)"><div style="width:44px;height:44px;border-radius:8px;overflow:hidden;background:#141C26;display:grid;place-items:center;flex-shrink:0">' + (o.img ? '<img src="' + esc(o.img) + '" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()">' : '🎁') + '</div>' +
          '<div style="flex:1;min-width:0"><b style="font-size:13px">' + esc(o.name) + '</b><div style="font-size:10.5px;color:#7A8594">' + dtShow(o.t) + ' · ' + fmt(o.price) + '</div></div>' +
          '<span class="sh-st ' + o.st + '">' + (ST[o.st] || o.st) + '</span>' + (o.st === 'own' ? '<button class="sh-b sm pri" onclick="ptShopUse(\'' + cid + '\',\'' + o.id + '\',this)">사용 요청</button>' : '') + '</div>';
      }).join('') : '<div class="sh-empty">아직 산 물건이 없어요</div>';
    } catch (e) { el.innerHTML = '<div class="sh-empty">' + esc(e.message) + '</div>'; }
  };
  window.ptShopUse = async function (cid, oid, btn) {
    var note = prompt('관리자에게 남길 말 (선택) · 예: 경고 1회 차감해 주세요', ''); if (note === null) return;
    btn.disabled = true;
    try { await post(cid, { op: 'use', oid: oid, note: note }); toast('사용을 요청했어요 · 관리자가 처리하면 "처리 완료"로 바뀌어요'); window.ptShopInv(btn.closest('[data-inv]') || btn.parentNode.parentNode, cid); } catch (e) { toast(e.message); btn.disabled = false; }
  };
  window.ptShopInvOpen = function () {
    var md = document.createElement('div'); md.className = 'sh-md'; md.onclick = function (e) { if (e.target === md) md.remove(); };
    md.innerHTML = '<div class="sh-mb"><div class="sh-row"><h3>🎒 내 보관함</h3><span style="flex:1"></span><button class="sh-b" onclick="this.closest(\'.sh-md\').remove()">닫기</button></div><div data-inv></div></div>';
    document.body.appendChild(md); window.ptShopInv(md.querySelector('[data-inv]'), U.cid);
  };

  // ══ 관리 (포인트 경제 화면 안) ══
  var M = { cid: '', el: null, tab: 'items', d: null, orders: null, ofilt: 'req', meta: null };
  function mDraw() {
    if (!M.el) return; var d = M.d;
    if (!d) { M.el.innerHTML = '<div class="sh-empty sh-loading" role="status"><span class="sh-spin" aria-hidden="true"></span>상점 정보를 불러오는 중…</div>'; return; }
    var can = d.canManage, tabs = [['items', '📦 상품'], ['orders', '📥 처리함'], ['cats', '🗂️ 카테고리 · 태그'], ['cfg', '⚙️ 상점 설정']];
    var h = '<div class="sh-tabs">' + tabs.map(function (t) { return '<button class="' + (M.tab === t[0] ? 'on' : '') + '" onclick="ptSmTab(\'' + t[0] + '\')">' + t[1] + (t[0] === 'orders' && M.orders ? ' (' + M.orders.filter(function (o) { return o.st === 'req'; }).length + ')' : '') + '</button>'; }).join('') + '</div>';
    if (!can) h += '<div class="sh-empty" style="padding:10px">🔒 조회만 할 수 있어요 · 상품 · 처리는 마스터나 포인트 경제 권한을 받은 관리자만</div>';
    if (M.tab === 'items') {
      if (d.orig && d.orig.length) h += '<div class="sh-orig"><div class="sh-orig-h"><b>🏷️ 룽잉 오리지널</b><span>룽잉닷컴이 주는 공용 상품이에요 · 상점에 추가한 뒤 가격을 정하고 <b>판매 중</b>으로 바꾸면 이 커뮤니티 전적(stats)의 해당 탭이 잠기고, 산 사람만 30일 동안 열려요 (관리자 · 마스터도 이용권이 있어야 열려요)</span></div><div class="sh-orig-l">' +
        d.orig.map(function (o) {
          return '<div class="sh-orig-c"><img src="' + esc(o.img) + '" alt="" onerror="this.style.visibility=\'hidden\'"><div><b>' + esc(o.name) + '</b><small>' + (o.days ? '#룽잉 #구독 · ' + o.days + '일' : '#룽잉 #치장 · 치장 보관함') + '</small>' +
            '<em>' + (o.itemId ? (o.on ? '<span class="sh-st done">판매 중 · 탭 잠김</span>' : '<span class="sh-st refund">추가됨 · 판매 중지</span>') : '<span style="color:#7A8594">아직 안 올림</span>') + '</em></div>' +
            (can ? (o.itemId ? '<button class="sh-b sm" onclick="ptSmEdit(\'' + o.itemId + '\')">가격 · 판매 설정</button>' : '<button class="sh-b sm pri" onclick="ptSmOrig(\'' + o.key + '\')">＋ 상점에 추가</button>') : '') + '</div>';
        }).join('') + '</div></div>';
      h += (can ? '<div class="sh-row"><button class="sh-b pri" onclick="ptSmEdit()">＋ 상품 등록</button><span style="font-size:11px;color:#7A8594">판매 중지 상품은 관리자에게만 보여요</span></div>' : '') +
        '<div class="sh-tw"><table class="sh-t"><tr><th></th><th>상품</th><th>카테고리</th><th>가격 규칙</th><th>조건</th><th class="n">팔린 수</th><th>재고 · 한도</th><th>상태</th><th></th></tr>' +
        (d.items.length ? d.items.map(function (it) {
          return '<tr><td style="width:44px">' + (it.img ? '<img src="' + esc(it.img) + '" style="width:40px;height:40px;border-radius:6px;object-fit:cover" onerror="this.remove()">' : '🎁') + '</td><td><b>' + esc(it.name) + '</b><div>' + (it.tags || []).map(function (t) { var g = d.tags[t]; return g ? '<span class="sh-tg" style="color:' + g.color + ';border-color:' + g.color + '66">#' + esc(g.name) + '</span>' : ''; }).join('') + '</div></td>' +
            '<td>' + esc((d.cats[it.cat] || {}).name || '-') + '</td><td style="font-size:11.5px">' + esc(ruleText(it.price)) + (it.saleOn ? ' <span style="color:#FF8A8A">-' + it.sale.pct + '%</span>' : '') + '</td>' +
            '<td style="font-size:11px">' + ((it.conds || []).map(function (c) { return esc(c.t === 'games' ? '내전 ' + c.min + '판+' : c.t === 'wins' ? '내전 ' + c.min + '승+' : c.t === 'wallet_days' ? '지갑 ' + c.min + '일+' : '@' + (c.name || '역할')); }).join('<br>') || '-') + '</td>' +
            '<td class="n">' + fmt(it.sold) + '</td><td style="font-size:11px">' + (it.stock != null ? '재고 ' + Math.max(0, it.stock - it.sold) + '/' + it.stock : '재고 무제한') + (it.limit && it.limit.n ? '<br>' + ({ all: '1인', day: '하루', week: '주', month: '월' }[it.limit.per]) + ' ' + it.limit.n + '개' : '') + '</td>' +
            '<td>' + (can ? '<button type="button" class="sh-sw' + (it.on ? ' on' : '') + '" role="switch" aria-checked="' + !!it.on + '" title="눌러서 바로 ' + (it.on ? '판매 중지' : '판매 시작') + '" onclick="ptSmOn(\'' + it.id + '\',this)"><i></i><span>' + (it.on ? '판매 중' : '중지') + '</span></button>' : (it.on ? '<span class="sh-st done">판매 중</span>' : '<span class="sh-st refund">중지</span>')) + '</td><td>' + (can ? '<button class="sh-b sm" onclick="ptSmEdit(\'' + it.id + '\')">수정</button>' : '') + '</td></tr>';
        }).join('') : '<tr><td colspan="9" style="color:#7A8594">아직 상품이 없어요</td></tr>') + '</table></div>';
    } else if (M.tab === 'orders') {
      var O = M.orders || [], fl = [['req', '사용 요청'], ['own', '보관 중'], ['done', '처리 완료'], ['refund', '환불'], ['all', '전체']];
      var L = O.filter(function (o) { return M.ofilt === 'all' || o.st === M.ofilt; });
      h += '<div class="sh-fl">' + fl.map(function (f) { return '<button class="' + (M.ofilt === f[0] ? 'on' : '') + '" onclick="ptSmOf(\'' + f[0] + '\')">' + f[1] + ' ' + O.filter(function (o) { return f[0] === 'all' || o.st === f[0]; }).length + '</button>'; }).join('') + '<button onclick="ptSmLoadOrders()">↻</button></div>' +
        '<div class="sh-tw"><table class="sh-t"><tr><th>구매 시각</th><th>구매자</th><th>상품</th><th class="n">가격</th><th>상태</th><th>요청 · 처리 메모</th><th></th></tr>' +
        (L.length ? L.map(function (o) {
          return '<tr><td style="color:#7A8594;white-space:nowrap">' + dtShow(o.t) + '</td><td><b>' + esc(o.ln) + '</b></td><td>' + esc(o.name) + (o.n > 1 ? ' <small style="color:#7A8594">(' + o.n + '번째)</small>' : '') + '</td><td class="n">' + fmt(o.price) + '</td>' +
            '<td><span class="sh-st ' + o.st + '">' + (ST[o.st] || o.st) + '</span></td><td style="font-size:11.5px;max-width:260px;white-space:normal">' + esc(o.reqNote || '') + (o.doneBy ? '<div style="color:#7EE0AE">처리 ' + esc(o.doneBy) + (o.doneNote ? ' · ' + esc(o.doneNote) : '') + '</div>' : '') + (o.refBy ? '<div style="color:#FF9C94">환불 ' + esc(o.refBy) + (o.refNote ? ' · ' + esc(o.refNote) : '') + '</div>' : '') + '</td>' +
            '<td style="white-space:nowrap">' + (can && o.st !== 'refund' ? (o.st !== 'done' ? '<button class="sh-b sm pri" onclick="ptSmOrder(\'' + o.id + '\',\'done\')">처리 완료</button> ' : '') + '<button class="sh-b sm dn" onclick="ptSmOrder(\'' + o.id + '\',\'refund\')">환불</button>' : '') + '</td></tr>';
        }).join('') : '<tr><td colspan="7" style="color:#7A8594">' + (M.orders ? '해당하는 구매가 없어요' : '불러오는 중…') + '</td></tr>') + '</table></div>';
    } else if (M.tab === 'cats') {
      var cats = Object.keys(d.cats).map(function (k) { return Object.assign({ id: k }, d.cats[k]); }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
      var tags = Object.keys(d.tags).map(function (k) { return Object.assign({ id: k }, d.tags[k]); });
      h += '<div class="sh-row" style="align-items:flex-start;gap:10px">' +
        '<div class="sh-sec" style="flex:1;min-width:280px"><b>🗂️ 카테고리</b><p style="margin:0;font-size:11px;color:#7A8594">상점 위쪽 탭이에요 · 순서 숫자가 작을수록 앞</p>' +
          cats.map(function (c) { return '<div class="sh-row"><input class="sh-in" style="flex:1" id="cn-' + c.id + '" value="' + esc(c.name) + '"' + (can ? '' : ' disabled') + '><input class="sh-in" style="width:70px" type="number" id="co-' + c.id + '" value="' + (c.order || 0) + '"' + (can ? '' : ' disabled') + '>' + (can ? '<button class="sh-b sm" onclick="ptSmCat(\'' + c.id + '\')">저장</button><button class="sh-b sm dn" onclick="ptSmCatDel(\'' + c.id + '\')">삭제</button>' : '') + '</div>'; }).join('') +
          (can ? '<div class="sh-row"><input class="sh-in" style="flex:1" id="cn-new" placeholder="새 카테고리 이름 (예: 이용권)"><input class="sh-in" style="width:70px" type="number" id="co-new" value="0"><button class="sh-b sm pri" onclick="ptSmCat(\'\')">추가</button></div>' : '') + '</div>' +
        '<div class="sh-sec" style="flex:1;min-width:280px"><b>🏷️ 태그</b><p style="margin:0;font-size:11px;color:#7A8594">상품의 특징 · 상점에서 태그로 걸러 볼 수 있어요 · 태그를 지우면 상품에서도 빠져요</p>' +
          tags.map(function (t) { return '<div class="sh-row"><input type="color" id="tc-' + t.id + '" value="' + t.color + '" style="width:34px;height:30px;border:0;background:none"' + (can ? '' : ' disabled') + '><input class="sh-in" style="flex:1" id="tn-' + t.id + '" value="' + esc(t.name) + '"' + (can ? '' : ' disabled') + '>' + (can ? '<button class="sh-b sm" onclick="ptSmTag(\'' + t.id + '\')">저장</button><button class="sh-b sm dn" onclick="ptSmTagDel(\'' + t.id + '\')">삭제</button>' : '') + '</div>'; }).join('') +
          (can ? '<div class="sh-row"><input type="color" id="tc-new" value="#5AB0FF" style="width:34px;height:30px;border:0;background:none"><input class="sh-in" style="flex:1" id="tn-new" placeholder="새 태그 (예: 한정판)"><button class="sh-b sm pri" onclick="ptSmTag(\'\')">추가</button></div>' : '') + '</div></div>';
    } else {
      var meta = M.meta;
      h += '<div class="sh-sec"><b>🖼️ 상품 이미지 폴더</b><p style="margin:0;font-size:11.5px;color:#8B95A3">GitHub rdc6087940/lolket 의 <b>lolket/image asset/폴더이름</b> 안의 이미지만 상품에 쓸 수 있어요 · 커뮤니티마다 따로 · 마스터만 바꿀 수 있어요</p>' +
        '<div class="sh-row"><span style="font-size:12px;color:#7A8594">image asset/</span><input class="sh-in" id="sm-folder" value="' + esc(d.shop.folder || '') + '" placeholder="예: shop_rolhanyang"' + (d.isMaster ? '' : ' disabled') + '></div></div>' +
        '<div class="sh-sec"><b>🔔 디스코드 알림 채널</b><p style="margin:0;font-size:11.5px;color:#8B95A3">구매 · 사용 요청 · 처리 · 환불을 이 채널에 알려요 (봇이 메시지를 보낼 수 있어야 해요)</p>' +
        '<select class="sh-in" id="sm-ch"' + (can ? '' : ' disabled') + '><option value="">알림 안 보냄</option>' + (meta ? meta.channels.map(function (c) { return '<option value="' + c.id + '"' + (c.id === d.shop.notifyCh ? ' selected' : '') + '>#' + esc(c.name) + '</option>'; }).join('') : (d.shop.notifyCh ? '<option value="' + d.shop.notifyCh + '" selected>(지금 채널)</option>' : '')) + '</select></div>' +
        (can ? '<button class="sh-b pri" onclick="ptSmCfg()">상점 설정 저장</button>' : '');
    }
    M.el.innerHTML = h;
  }
  // 판매 중 ↔ 판매 중지 토글 (저장 버튼 없이 바로 적용)
  window.ptSmOn = async function (id, btn) {
    var it = M.d && (M.d.items || []).find(function (x) { return x.id === id; }); if (!it || (btn && btn.disabled)) return;
    var on = !it.on, paint = function (v) { if (!btn) return; btn.classList.toggle('on', v); btn.setAttribute('aria-checked', v); btn.title = '눌러서 바로 ' + (v ? '판매 중지' : '판매 시작'); var t = btn.querySelector('span'); if (t) t.textContent = v ? '판매 중' : '중지'; };
    paint(on); if (btn) btn.disabled = true;
    try {
      await post(M.cid, { op: 'item-on', id: id, on: on });
      it.on = on; (M.d.orig || []).forEach(function (o) { if (o.itemId === id) o.on = on; });
      var og = it.orig && (M.d.orig || []).find(function (o) { return o.key === it.orig; });
      toast(on ? '판매 중으로 바꿨어요' + (og && og.days ? ' · 이 커뮤니티 stats 의 해당 탭이 잠겨요' : '') : '판매를 중지했어요');
      mDraw();
    } catch (e) { paint(!on); toast(e.message); }
    finally { if (btn) btn.disabled = false; }
  };
  async function mLoad() { M.d = null; mDraw(); try { M.d = await post(M.cid, { op: 'shop' }); } catch (e) { M.el.innerHTML = '<div class="sh-empty">' + esc(e.message) + '</div>'; return; } mDraw(); window.ptSmLoadOrders(true); }
  window.ptShopAdmin = function (el, cid) { M.el = el; M.cid = cid; mLoad(); };
  window.ptSmTab = async function (t) { M.tab = t; mDraw(); if (t === 'cfg' && !M.meta) { try { M.meta = await post(M.cid, { op: 'shop-meta' }); } catch (e) { M.meta = { channels: [], roles: [] }; } mDraw(); } };
  window.ptSmOf = function (f) { M.ofilt = f; mDraw(); };
  window.ptSmLoadOrders = async function (quiet) { try { M.orders = (await post(M.cid, { op: 'orders' })).list; } catch (e) { M.orders = []; if (!quiet) toast(e.message); } mDraw(); };
  window.ptSmOrder = async function (oid, kind) {
    var o = (M.orders || []).find(function (x) { return x.id === oid; }); if (!o) return;
    var note = prompt(kind === 'refund' ? '환불할까요? ' + o.ln + ' · ' + o.name + ' · ' + fmt(o.price) + ' 돌려줘요\n사유 (선택)' : '처리 완료로 바꿀까요? ' + o.ln + ' · ' + o.name + '\n처리 메모 (선택)', '');
    if (note === null) return;
    try { await post(M.cid, { op: kind === 'refund' ? 'order-refund' : 'order-done', oid: oid, note: note }); toast(kind === 'refund' ? '환불했어요' : '처리 완료'); window.ptSmLoadOrders(); } catch (e) { toast(e.message); }
  };
  window.ptSmCat = async function (id) { var k = id || 'new'; try { await post(M.cid, { op: 'cat-save', id: id || undefined, name: document.getElementById('cn-' + k).value, order: +document.getElementById('co-' + k).value || 0 }); toast('저장했어요'); mLoad(); } catch (e) { toast(e.message); } };
  window.ptSmCatDel = async function (id) { if (!confirm('카테고리를 지울까요?')) return; try { await post(M.cid, { op: 'cat-del', id: id }); mLoad(); } catch (e) { toast(e.message); } };
  window.ptSmTag = async function (id) { var k = id || 'new'; try { await post(M.cid, { op: 'tag-save', id: id || undefined, name: document.getElementById('tn-' + k).value, color: document.getElementById('tc-' + k).value }); toast('저장했어요'); mLoad(); } catch (e) { toast(e.message); } };
  window.ptSmTagDel = async function (id) { if (!confirm('태그를 지울까요? 상품에서도 빠져요')) return; try { await post(M.cid, { op: 'tag-del', id: id }); mLoad(); } catch (e) { toast(e.message); } };
  window.ptSmCfg = async function () {
    try { await post(M.cid, { op: 'scfg-save', cfg: { folder: document.getElementById('sm-folder').value, notifyCh: document.getElementById('sm-ch').value } }); toast('상점 설정을 저장했어요'); mLoad(); } catch (e) { toast(e.message); }
  };

  // ── 상품 편집 창 ──
  var E = null;
  window.ptSmOrig = async function (key) {
    var o = (M.d.orig || []).find(function (x) { return x.key === key; }); if (!o) return;
    var v = prompt('"' + o.name + '" 가격을 정해 주세요 (' + (M.d.cfg.unit || '') + ')\n추가하면 판매 중지 상태로 들어가요 · 설정에서 판매 중으로 바꾸면 stats 탭이 잠겨요', '1000'); if (v == null) return;
    var n = Math.round(+String(v).replace(/[^0-9]/g, '')); if (!isFinite(n) || n < 0) return toast('가격을 숫자로 넣어 주세요');
    try { var j = await post(M.cid, { op: 'orig-add', key: key, price: n }); toast('상점에 추가했어요 · 판매 중으로 바꾸면 진열돼요'); await mLoad(); ptSmEdit(j.id); } catch (e) { toast(e.message); }
  };
  window.ptSmEdit = async function (id) {
    var it = id ? M.d.items.find(function (x) { return x.id === id; }) : null;
    E = JSON.parse(JSON.stringify(it || { name: '', desc: '', img: '', cat: '', tags: [], on: true, use: true, price: { t: 'fixed', p: 1000 }, conds: [], stock: null, limit: { n: 0, per: 'all' }, start: null, end: null, sale: null, order: 0 }));
    // Firebase 는 빈 배열 · null 값을 저장하지 않아서 빠진 칸을 기본값으로 채워요
    E.id = id || ''; E.name = E.name || ''; E.desc = E.desc || ''; E.img = E.img || ''; E.cat = E.cat || '';
    if (!Array.isArray(E.tags)) E.tags = E.tags ? Object.values(E.tags) : [];
    if (!Array.isArray(E.conds)) E.conds = E.conds ? Object.values(E.conds) : [];
    if (!E.price) E.price = { t: 'fixed', p: 0 }; if (!E.price.list) E.price.list = [E.price.p || 0];
    if (!E.limit) E.limit = { n: 0, per: 'all' }; if (E.stock === undefined) E.stock = null; if (!E.sale) E.sale = null;
    delete E.q; delete E.sold; delete E.saleOn;
    if (!M.meta) { try { M.meta = await post(M.cid, { op: 'shop-meta' }); } catch (e) { M.meta = { channels: [], roles: [] }; } }
    var old = document.getElementById('sm-edit'); if (old) old.remove();
    var md = document.createElement('div'); md.className = 'sh-md'; md.id = 'sm-edit'; document.body.appendChild(md);
    eDraw();
  };
  function eDraw() {
    try { eDraw0(); eOrig(); } catch (e) {
      console.error('[shop] 편집 창 오류', e);
      var md = document.getElementById('sm-edit');
      if (md) md.innerHTML = '<div class="sh-mb"><h3>편집 창을 열지 못했어요</h3><p>' + esc(e.message) + '</p><div class="sh-row"><span style="flex:1"></span><button class="sh-b" onclick="ptSeClose()">닫기</button></div></div>';
    }
  }
  // 🏷️ 룽잉 오리지널: 이름 · 이미지 · 카테고리 · 처리 방식은 바꿀 수 없어요 (서버도 그대로 둬요)
  function eOrig() {
    if (!E || !E.orig) return;
    ['e-name', 'e-cat', 'e-use'].forEach(function (id) { var el = document.getElementById(id); if (el) { el.disabled = true; el.title = '룽잉 오리지널 상품은 바꿀 수 없어요'; } });
    var md = document.getElementById('sm-edit'); if (!md) return;
    md.querySelectorAll('.sh-sec').forEach(function (sec) { var b = sec.querySelector('b'); if (b && /이미지/.test(b.textContent)) sec.innerHTML = '<b>🖼️ 이미지</b><p>룽잉 오리지널 이미지를 써요</p><img src="' + esc(E.img) + '" style="width:88px;height:88px;border-radius:12px;object-fit:cover">'; });
    var h3 = md.querySelector('h3'); if (h3 && !md.querySelector('.sh-orig-note')) h3.insertAdjacentHTML('afterend', (E.orig === 'cardbg' || E.orig === 'walletbg' || E.orig === 'statsbg' ? '<div class="sh-orig-note">🏷️ <b>룽잉 오리지널 · 치장</b> · 살 때 챔피언 · 스킨' + (E.orig === 'cardbg' ? ' · 보일 위치' : '') + '를 고르고, 산 물건은 치장 보관함에 들어가요 · 사용 요청 없음</div>' : '<div class="sh-orig-note">🏷️ <b>룽잉 오리지널</b> · 판매 중이면 이 커뮤니티 stats 의 ' + ({ doomsim: '멸망전 시뮬레이션', strategy: '전략 시뮬레이터', ailab: '유저 상세 AI 분석', makgora: '유저 상세 막고라' }[E.orig] || '') + ' 탭이 잠기고, 산 사람만 30일 동안 열려요 · 산 즉시 적용돼요 (사용 요청 없음)</div>'));
  }
  function eDraw0() {
    var md = document.getElementById('sm-edit'); if (!md || !E) return; var d = M.d, r = E.price;
    var cats = Object.keys(d.cats).map(function (k) { return Object.assign({ id: k }, d.cats[k]); });
    var pv = pvList(r);
    var roles = (M.meta && M.meta.roles) || [];
    md.innerHTML = '<div class="sh-mb"><h3>' + (E.id ? '상품 수정' : '상품 등록') + '</h3>' +
      '<div class="sh-f"><label style="grid-column:1/-1">상품 이름<input id="e-name" maxlength="40" value="' + esc(E.name) + '"></label>' +
      '<label style="grid-column:1/-1">설명<textarea id="e-desc" rows="3" maxlength="600">' + esc(E.desc) + '</textarea></label>' +
      '<label>카테고리<select id="e-cat"><option value="">(없음)</option>' + cats.map(function (c) { return '<option value="' + c.id + '"' + (E.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label>표시 순서<input id="e-order" type="number" value="' + (E.order || 0) + '"></label>' +
      '<label>판매<select id="e-on"><option value="1">판매 중</option><option value="0"' + (E.on ? '' : ' selected') + '>판매 중지</option></select></label>' +
      '<label>산 뒤<select id="e-use"><option value="1">보관함 → 사용 요청 → 관리자 처리</option><option value="0"' + (E.use === false ? ' selected' : '') + '>바로 처리 완료 (처리 필요 없음)</option></select></label></div>' +
      '<div class="sh-sec"><b>🏷️ 태그</b><div>' + (Object.keys(d.tags).length ? Object.keys(d.tags).map(function (t) { var g = d.tags[t], on = E.tags.indexOf(t) >= 0; return '<span class="sh-tg" style="cursor:pointer;color:' + g.color + ';border-color:' + g.color + (on ? '' : '44') + ';opacity:' + (on ? 1 : .5) + '" onclick="ptSeTag(\'' + t + '\')">' + (on ? '✓ ' : '') + '#' + esc(g.name) + '</span>'; }).join('') : '<span style="font-size:11px;color:#7A8594">카테고리 · 태그 탭에서 태그를 먼저 만들어 주세요</span>') + '</div></div>' +
      '<div class="sh-sec"><b>🖼️ 이미지</b>' + (d.shop.folder ? '<p>GitHub image asset/' + esc(d.shop.folder) + ' 폴더의 이미지 중에서 골라요</p><div class="sh-imgs" id="e-imgs"><div style="font-size:11px;color:#7A8594">불러오는 중…</div></div><div class="sh-row"><button class="sh-b sm" onclick="ptSeImg(\'\')">이미지 없음</button></div>' : '<p>상점 이미지 폴더가 아직 없어요 · 마스터가 상점 설정에서 폴더를 정하면 고를 수 있어요</p>') + '</div>' +
      '<div class="sh-sec"><b>💰 가격 규칙</b><div class="sh-f"><label>규칙<select id="e-pt" onchange="ptSeRule()">' + [['fixed', '고정 가격'], ['mult', '살 때마다 배수 (예: ×2)'], ['add', '살 때마다 더하기'], ['steps', '횟수별 가격 직접']].map(function (o) { return '<option value="' + o[0] + '"' + (r.t === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        (r.t !== 'steps' ? '<label>' + (r.t === 'fixed' ? '가격' : '처음 가격') + '<input id="e-pp" type="number" min="0" value="' + (r.p || 0) + '" oninput="ptSePrev()"></label>' : '') +
        (r.t === 'mult' ? '<label>배수<input id="e-pk" type="number" min="1.01" max="10" step="0.1" value="' + (r.k || 2) + '" oninput="ptSePrev()"></label>' : '') +
        (r.t === 'add' ? '<label>더할 금액<input id="e-pd" type="number" min="0" value="' + (r.d || 0) + '" oninput="ptSePrev()"></label>' : '') +
        (r.t === 'steps' ? '<label style="grid-column:span 2">횟수별 가격 (쉼표로)<input id="e-pl" value="' + (r.list || []).join(', ') + '" placeholder="3000, 6000, 12000" oninput="ptSePrev()"></label><label>그 뒤<select id="e-pa" onchange="ptSePrev()"><option value="last">마지막 가격 유지</option><option value="stop"' + (r.after === 'stop' ? ' selected' : '') + '>더 못 삼</option></select></label>' : '') +
        (r.t === 'mult' || r.t === 'add' ? '<label>최대 가격 (선택)<input id="e-pm" type="number" min="0" value="' + (r.max || '') + '" oninput="ptSePrev()"></label>' : '') +
        '</div><div class="sh-pv" id="e-pv">' + pv.join('') + '</div><p>가격은 사는 사람마다 그 상품을 몇 번 샀는지로 서버가 계산해요 (환불한 건 빼고)</p></div>' +
      '<div class="sh-sec"><b>📦 재고 · 구매 한도 · 기간 · 할인</b><div class="sh-f">' +
        '<label>전체 재고 (비우면 무제한)<input id="e-stock" type="number" min="0" value="' + (E.stock == null ? '' : E.stock) + '"></label>' +
        '<label>1인 한도 (0 = 없음)<input id="e-ln" type="number" min="0" value="' + (E.limit.n || 0) + '"></label>' +
        '<label>한도 기간<select id="e-lp">' + [['all', '전체 기간'], ['day', '하루'], ['week', '일주일'], ['month', '한 달']].map(function (o) { return '<option value="' + o[0] + '"' + (E.limit.per === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
        '<label>판매 시작 (선택)<input id="e-st" type="datetime-local" value="' + dtLocal(E.start) + '"></label><label>판매 끝 (선택)<input id="e-en" type="datetime-local" value="' + dtLocal(E.end) + '"></label>' +
        '<label>할인율 % (0 = 없음)<input id="e-sp" type="number" min="0" max="95" value="' + (E.sale ? E.sale.pct : 0) + '"></label>' +
        '<label>할인 시작 (선택)<input id="e-ss" type="datetime-local" value="' + dtLocal(E.sale && E.sale.start) + '"></label><label>할인 끝 (선택)<input id="e-se" type="datetime-local" value="' + dtLocal(E.sale && E.sale.end) + '"></label></div></div>' +
      '<div class="sh-sec"><b>🔐 살 수 있는 조건</b><p>모든 조건을 만족해야 살 수 있어요 · 내전 판수 · 승수는 딥롤 커뮤니티 내전 통계 기준(30분 캐시)</p>' +
        E.conds.map(function (c, i) {
          return '<div class="sh-row"><select class="sh-in" onchange="ptSeCond(' + i + ',\'t\',this.value)">' + [['games', '내전 판수 이상'], ['wins', '내전 승수 이상'], ['wallet_days', '지갑 만든 지 N일 이상'], ['role', '디스코드 역할 있음']].map(function (o) { return '<option value="' + o[0] + '"' + (c.t === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
            (c.t === 'role' ? '<select class="sh-in" style="flex:1" onchange="ptSeCond(' + i + ',\'id\',this.value)"><option value="">역할 고르기</option>' + roles.map(function (ro) { return '<option value="' + ro.id + '"' + (c.id === ro.id ? ' selected' : '') + '>@' + esc(ro.name) + '</option>'; }).join('') + '</select>' : '<input class="sh-in" type="number" min="1" style="width:110px" value="' + (c.min || '') + '" oninput="ptSeCond(' + i + ',\'min\',this.value)">') +
            '<button class="sh-b sm dn" onclick="ptSeCondDel(' + i + ')">빼기</button></div>';
        }).join('') + '<div><button class="sh-b sm" onclick="ptSeCondAdd()">＋ 조건 추가</button></div></div>' +
      '<div class="sh-row">' + (E.id ? '<button class="sh-b dn" onclick="ptSeDel()">상품 삭제</button>' : '') + '<span style="flex:1"></span><button class="sh-b" onclick="ptSeClose()">취소</button><button class="sh-b pri" onclick="ptSeSave()">저장</button></div></div>';
    if (d.shop.folder) loadImgs();
  }
  function eGrab() {
    var g = function (id) { var el = document.getElementById(id); return el ? el.value : null; };
    if (g('e-name') != null) { E.name = g('e-name'); E.desc = g('e-desc'); E.cat = g('e-cat'); E.order = +g('e-order') || 0; E.on = g('e-on') === '1'; E.use = g('e-use') === '1'; }
    var r = E.price; r.t = g('e-pt') || r.t;
    if (g('e-pp') != null) r.p = +g('e-pp') || 0; if (g('e-pk') != null) r.k = +g('e-pk') || 2; if (g('e-pd') != null) r.d = +g('e-pd') || 0;
    if (g('e-pl') != null) { r.list = g('e-pl').split(/[,\s]+/).map(function (v) { return Math.max(0, Math.round(+v || 0)); }).filter(function (v, i, a) { return String(v) !== 'NaN'; }); r.p = r.list[0] || 0; }
    if (g('e-pa') != null) r.after = g('e-pa'); if (g('e-pm') != null) r.max = +g('e-pm') || 0;
    if (g('e-stock') != null) {
      E.stock = g('e-stock') === '' ? null : Math.max(0, +g('e-stock') || 0); E.limit = { n: Math.max(0, +g('e-ln') || 0), per: g('e-lp') };
      E.start = dtParse(g('e-st')); E.end = dtParse(g('e-en'));
      var sp = +g('e-sp') || 0; E.sale = sp > 0 ? { pct: sp, start: dtParse(g('e-ss')), end: dtParse(g('e-se')) } : null;
    }
  }
  var _imgs = null;
  async function loadImgs() {
    var box = document.getElementById('e-imgs'); if (!box) return;
    var folder = M.d.shop.folder;
    if (!_imgs || _imgs.f !== folder) {
      try {
        var r = await fetch(GH_API + encodeURIComponent(folder).replace(/%2F/g, '/'));
        if (r.status === 404) throw new Error('GitHub에 image asset/' + folder + ' 폴더가 없어요. 레포에 폴더를 만들고 이미지를 올려 주세요.');
        if (!r.ok) throw new Error('GitHub 이미지 목록을 불러오지 못했어요 (' + r.status + ')');
        var L = (await r.json()).filter(function (f) { return f.type === 'file' && /\.(png|jpe?g|gif|webp)$/i.test(f.name); });
        _imgs = { f: folder, list: L.map(function (f) { return GH_RAW + encodeURIComponent(folder).replace(/%2F/g, '/') + '/' + encodeURIComponent(f.name); }) };
      } catch (e) { box.innerHTML = '<div style="font-size:11px;color:#FF9C94">' + esc(e.message) + '</div>'; return; }
    }
    box.innerHTML = _imgs.list.length ? _imgs.list.map(function (u) { return '<button type="button" class="' + (E.img === u ? 'on' : '') + '" onclick="ptSeImg(\'' + u.replace(/'/g, '%27') + '\')"><img src="' + esc(u) + '" loading="lazy"></button>'; }).join('') : '<div style="font-size:11px;color:#7A8594">폴더에 이미지가 없어요</div>';
  }
  function pvList(r) { var pv = []; for (var i = 0; i < 6; i++) { var p = priceN(r, i); pv.push('<span>' + (i + 1) + '번째: ' + (p == null ? '판매 끝' : fmt(p)) + '</span>'); } return pv; }
  // 가격 칸에 입력할 때: 창을 다시 그리지 않고 미리보기만 바꿔요 (커서가 그대로 있어요)
  window.ptSePrev = function () { eGrab(); var el = document.getElementById('e-pv'); if (el) el.innerHTML = pvList(E.price).join(''); };
  // 규칙 종류를 바꿀 때만 칸 구성이 달라지니까 다시 그려요
  window.ptSeRule = function () { eGrab(); keepScroll(eDraw); };
  window.ptSeTag = function (t) { eGrab(); var i = E.tags.indexOf(t); if (i >= 0) E.tags.splice(i, 1); else E.tags.push(t); keepScroll(eDraw); };
  window.ptSeImg = function (u) { eGrab(); E.img = u; keepScroll(eDraw); };
  window.ptSeCond = function (i, k, v) { eGrab(); E.conds[i][k] = k === 'min' ? (+v || 0) : v; if (k === 'id') { var ro = (M.meta.roles || []).find(function (x) { return x.id === v; }); E.conds[i].name = ro ? ro.name : ''; } if (k === 't') keepScroll(eDraw); };
  window.ptSeCondAdd = function () { eGrab(); E.conds.push({ t: 'games', min: 100 }); keepScroll(eDraw); };
  window.ptSeCondDel = function (i) { eGrab(); E.conds.splice(i, 1); keepScroll(eDraw); };
  function keepScroll(fn) { var b = document.querySelector('#sm-edit .sh-mb'), y = b ? b.scrollTop : 0; fn(); b = document.querySelector('#sm-edit .sh-mb'); if (b) b.scrollTop = y; }
  window.ptSeClose = function () { var md = document.getElementById('sm-edit'); if (md) md.remove(); E = null; };
  window.ptSeSave = async function () {
    eGrab();
    try { await post(M.cid, { op: 'item-save', id: E.id || undefined, item: E }); toast('상품을 저장했어요'); window.ptSeClose(); mLoad(); } catch (e) { toast(e.message); }
  };
  window.ptSeDel = async function () {
    if (!confirm('"' + E.name + '" 상품을 지울까요? (이미 산 사람의 보관함 기록은 남아요)')) return;
    try { await post(M.cid, { op: 'item-del', id: E.id }); toast('삭제했어요'); window.ptSeClose(); mLoad(); } catch (e) { toast(e.message); }
  };
})();
