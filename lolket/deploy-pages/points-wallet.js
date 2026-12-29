/* ══ 💰 내 지갑 (커뮤니티 포인트) — stats · 마이페이지에서 같이 써요 ══
 *  window.ptWalletOpen(cid) : 지갑 창 열기 (디스코드 로그인 필요 · 소환사 계정 등록한 사람만 지갑 생성)
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com/points';
  var CSS = "" +
    ".ptw-ov{position:fixed;inset:0;z-index:9800;background:rgba(2,5,9,.72);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:14px;font-family:'IBM Plex Sans KR',sans-serif}" +
    ".ptw-czb{position:absolute;inset:0;z-index:-1;pointer-events:none;overflow:hidden;border-radius:inherit;animation:ptwCz .6s ease both}.ptw-czb img{width:100%;height:100%;object-fit:cover;object-position:center 15%}.ptw-czb:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,21,29,.55) 0%,rgba(14,21,29,.78) 40%,rgba(14,21,29,.93) 75%)}@keyframes ptwCz{from{opacity:0}}" +
    ".ptw.has-czb .ptw-card{background:radial-gradient(120% 140% at 100% 0%,rgba(255,213,74,.22),transparent 55%),linear-gradient(150deg,rgba(42,33,16,.8),rgba(21,17,10,.72) 60%,rgba(15,12,8,.7))}.ptw.has-czb{position:relative;isolation:isolate}.ptw.has-czb .ptw-hl,.ptw.has-czb #ptw-sub{background:transparent}" +
    ".ptw{width:min(440px,100%);height:min(660px,calc(100vh - 28px));height:min(660px,calc(100dvh - 28px));display:flex;flex-direction:column;background:#0E151D;border:1px solid rgba(240,198,97,.3);border-radius:16px;overflow:hidden;color:#E8EDF3;box-shadow:0 24px 60px rgba(0,0,0,.6)}" +
    ".ptw-h{display:flex;align-items:center;gap:8px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.06)}.ptw-h b{font-size:15px}.ptw-h .x{margin-left:auto;background:none;border:0;color:#8B95A3;font-size:20px;cursor:pointer}" +
    ".ptw-b{flex:1;min-height:0;padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px}" +
    /* 지갑 높이는 늘 같아요 · 최근 내역 · 보관함은 안에서만 스크롤 */
    ".ptw-b > .ptw-hl{flex:1 1 0;min-height:150px;overflow-y:auto;overscroll-behavior:contain;margin:0 -6px;padding:0 6px}" +
    ".ptw-b > .ptw-hh{display:flex;align-items:center;justify-content:space-between;margin-bottom:-4px}.ptw-hh small{font-weight:600;color:#5E6875}" +
    "#ptw-sub{flex:1 1 0;min-height:0;overflow-y:auto;overscroll-behavior:contain;margin:0 -6px;padding:0 6px}" +
    ".ptw-b:has(> #ptw-sub){overflow:hidden}" +
    ".ptw-b::-webkit-scrollbar,.ptw-hl::-webkit-scrollbar,#ptw-sub::-webkit-scrollbar{width:6px}.ptw-b::-webkit-scrollbar-thumb,.ptw-hl::-webkit-scrollbar-thumb,#ptw-sub::-webkit-scrollbar-thumb{border-radius:3px;background:rgba(255,213,74,.35)}.ptw-b::-webkit-scrollbar-thumb:hover,.ptw-hl::-webkit-scrollbar-thumb:hover,#ptw-sub::-webkit-scrollbar-thumb:hover{background:rgba(255,213,74,.6)}.ptw-b::-webkit-scrollbar-track,.ptw-hl::-webkit-scrollbar-track,#ptw-sub::-webkit-scrollbar-track{background:transparent}" +
    "@supports not selector(::-webkit-scrollbar){.ptw-b,.ptw-hl,#ptw-sub{scrollbar-width:thin;scrollbar-color:rgba(255,213,74,.4) transparent}}" +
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
    ".ptw-load{padding:18px 4px 6px;text-align:center}" +
    ".ptw-coin{width:54px;height:54px;margin:0 auto;perspective:200px}.ptw-coin span{display:grid;place-items:center;width:54px;height:54px;border-radius:50%;font-size:30px;background:radial-gradient(circle at 35% 30%,rgba(255,241,176,.35),rgba(242,179,61,.12) 60%,transparent 70%);animation:ptwFlip 1.2s cubic-bezier(.45,.05,.55,.95) infinite,ptwBob 1.2s ease-in-out infinite}" +
    "@keyframes ptwFlip{0%{transform:rotateY(0)}100%{transform:rotateY(360deg)}}@keyframes ptwBob{50%{filter:drop-shadow(0 0 10px rgba(255,213,74,.55))}}" +
    ".ptw-lt{margin-top:10px;font-size:12.5px;font-weight:700;color:#FFE08A}.ptw-lt i{font-style:normal;animation:ptwDot 1.2s infinite}.ptw-lt i:nth-child(2){animation-delay:.2s}.ptw-lt i:nth-child(3){animation-delay:.4s}@keyframes ptwDot{0%,60%,100%{opacity:.2}30%{opacity:1}}" +
    ".ptw-sk{border-radius:8px;background:linear-gradient(90deg,rgba(255,255,255,.04) 25%,rgba(255,255,255,.1) 37%,rgba(255,255,255,.04) 63%);background-size:400% 100%;animation:ptwSk 1.3s ease infinite}@keyframes ptwSk{0%{background-position:100% 50%}100%{background-position:0 50%}}" +
    ".ptw-ovin{animation:ptwOvIn .22s ease both}@keyframes ptwOvIn{from{background:rgba(2,5,9,0);backdrop-filter:blur(0)}}" +
    ".ptw-pop{animation:ptwPop .38s cubic-bezier(.2,.9,.25,1.05) both}@keyframes ptwPop{from{opacity:0;transform:translateY(14px) scale(.96)}}" +
    ".ptw-rise{animation:ptwRise .5s cubic-bezier(.2,.8,.2,1) both}@keyframes ptwRise{from{opacity:0;transform:translateY(10px)}}" +
    ".ptw-load.out{animation:ptwOut .16s ease both}@keyframes ptwOut{to{opacity:0;transform:scale(.97)}}" +
    ".ptw-send.on{animation:ptwRise .32s cubic-bezier(.2,.8,.2,1) both}" +
    ".ptw-card.glow{animation:ptwRise .5s cubic-bezier(.2,.8,.2,1) both,ptwGlow 1.4s ease .25s}@keyframes ptwGlow{40%{box-shadow:0 0 0 1px rgba(255,213,74,.5),0 0 26px rgba(255,213,74,.28)}}" +
    "@media (prefers-reduced-motion:reduce){.ptw-coin span,.ptw-lt i,.ptw-sk,.ptw-ovin,.ptw-pop,.ptw-rise,.ptw-send.on,.ptw-card.glow{animation:none}}" +
    ".ptw-b > *{flex-shrink:0}.ptw-b > .ptw-btn{flex:none;min-height:42px;width:100%}" +
    ".ptw-eb{background:rgba(26,188,156,.08)!important;border-color:rgba(26,188,156,.4)!important;color:#A8E6D8!important}.ptw-eb b{color:#7FE0C8}.ptw-ebh b{color:#E8EDF3}.ptw-ebh{display:inline-block;margin-top:4px;color:#E8EDF3}.ptw-frz{display:flex;gap:10px;align-items:flex-start;padding:11px 12px;border-radius:12px;background:rgba(255,107,107,.08);border:1px solid rgba(255,107,107,.38);color:#FFB4B4;font-size:12px;line-height:1.55}.ptw-frz i{font-style:normal;font-size:18px;line-height:1.2}.ptw-frz b{display:block;color:#FFD0D0;font-size:13px;margin-bottom:1px}" +
    ".ptw-card.frz .ptw-bal{color:#C9B27A;opacity:.75}.ptw-card.frz{filter:saturate(.55)}" +
    ".ptw-casino{display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;border-radius:14px;border:1px solid rgba(185,140,255,.45);background:linear-gradient(100deg,rgba(18,8,34,.92),rgba(18,8,34,.55)),url(casino-bg-s.webp) center 30%/cover;color:#F2ECFA;font-family:inherit;text-align:left;cursor:pointer;position:relative;overflow:hidden;transition:transform .18s,box-shadow .25s,border-color .25s}" +
    ".ptw-casino:hover{transform:translateY(-2px);border-color:#FFD36A;box-shadow:0 12px 28px -12px rgba(150,90,255,.8)}" +
    ".ptw-casino:after{content:'';position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.18),transparent);transform:skewX(-20deg);animation:ptwShine 3.4s ease-in-out infinite}@keyframes ptwShine{0%,60%{left:-60%}100%{left:130%}}" +
    ".ptw-casino span{font-size:26px}.ptw-casino div{flex:1}.ptw-casino b{display:block;font-size:14px;background:linear-gradient(90deg,#FFE7A3,#FFD36A 50%,#E9B5FF);-webkit-background-clip:text;background-clip:text;color:transparent}.ptw-casino small{font-size:11px;color:#C9BEDD}.ptw-casino i{font-style:normal;font-size:22px;color:#FFD36A}" +
    ".ptw-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9900;padding:9px 16px;border-radius:9px;background:#0E151D;border:1px solid rgba(255,213,74,.45);color:#FFE08A;font-size:13px;font-weight:800;font-family:'IBM Plex Sans KR',sans-serif}";
  // 👛 지갑 업그레이드
  CSS += ".ptw-lvb{position:absolute;right:14px;top:14px;z-index:1;display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 9px;border-radius:999px;font-size:11.5px;font-weight:900;color:#1a1205;background:linear-gradient(135deg,#FFF1C4,#E8B84E);box-shadow:0 4px 14px -6px rgba(255,200,80,.8)}" +
    ".ptw-cap{position:relative;z-index:1;margin-top:10px}.ptw-cap .bar{height:6px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden}.ptw-cap .bar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#F0A030,#FFE08A);transition:width .6s cubic-bezier(.2,.8,.2,1)}" +
    ".ptw-cap .bar.full i{background:linear-gradient(90deg,#FF7A59,#FFB36B)}.ptw-cap .t{display:flex;justify-content:space-between;font-size:10.5px;color:#A89A78;margin-top:4px}.ptw-cap .t b{color:#FFE08A}.ptw-cap .t .full{color:#FFB36B;font-weight:800}" +
    ".ptw-up{padding:12px 13px;border-radius:12px;background:linear-gradient(135deg,rgba(255,213,74,.08),rgba(255,255,255,.02));border:1px solid rgba(255,213,74,.22)}" +
    ".ptw-up-h{display:flex;align-items:center;gap:8px}.ptw-up-h b{font-size:13px}.ptw-up-h small{margin-left:auto;font-size:11px;color:#A89A78}" +
    ".ptw-up-bn{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}.ptw-up-bn span{font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;background:rgba(91,227,139,.1);color:#8CF0B0;border:1px solid rgba(91,227,139,.25)}.ptw-up-bn span.z{background:rgba(255,255,255,.04);color:#7A8594;border-color:rgba(255,255,255,.08)}" +
    ".ptw-up-nx{margin-top:8px;font-size:11.5px;color:#C9B27A;line-height:1.6}.ptw-up-nx em{font-style:normal;color:#8CF0B0;font-weight:800}" +
    ".ptw-up .ptw-btn{margin-top:9px;width:100%;height:38px}";
  if (!document.getElementById('ptw-css')) { var st = document.createElement('style'); st.id = 'ptw-css'; st.textContent = CSS; document.head.appendChild(st); }

  var W = { cid: '', data: null, dir: null, to: null, busy: false, tab: 'w' };
  function needShop(cb) { if (window.ptShopEmbed) return cb(); var s = document.createElement('script'); s.src = 'points-shop.js?v=20'; s.onload = cb; s.onerror = function () { alert('상점을 불러오지 못했어요. 새로고침해 주세요.'); }; document.head.appendChild(s); }

  function ebT(t){var d=new Date(t);return (d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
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
  var KIND = { freeze: ['🔒', '거래 정지'], unfreeze: ['🔓', '거래 정지 해제'], create: ['🎉', '지갑 생성'], grant: ['🎁', '지급'], revoke: ['↩️', '회수'], attend: ['📅', '출석 보상'], send: ['💸', '송금'], cfg: ['⚙️', '설정'], buy: ['🛍️', '상점 구매'], lane: ['🔄', '라인 변경 비용'], am: ['🎮', '자율 내전 개설'], refund: ['↩️', '상점 환불'], match: ['⚔️', '내전 보상'], jury: ['🧑‍⚖️', '임티부 활동 보상'], wm: ['🎯', '주간 미션 보상'], ach: ['🏆', '업적 보상'], achr: ['🏆', '업적 회수'], vc: ['🎙️', '음성방 보상'], csv: ['📄', 'CSV 반영'], link: ['🔗', '디스코드 연동'], wup: ['👛', '지갑 업그레이드'], wuplv: ['👛', '지갑 레벨 변경'], start: ['🎁', '시작 자금'] };
  var WUP_BN = [['match', '⚔️ 내전'], ['attend', '📅 출석'], ['wm', '🎯 주간 미션'], ['ach', '🏆 업적'], ['vc', '🎙️ 음성방']];
  var WUP_CZN = [['bj', '🃏 블랙잭'], ['rl', '🎡 룰렛'], ['shell', '🥤 야바위'], ['hilo', '🔼 하이로우'], ['dice', '🎲 주사위']];   // 🎰 카지노 하루 추가 판수
  // 👛 지갑 업그레이드 칸 (레벨 · 보너스 · 다음 레벨 · 업그레이드 버튼)
  function wupHtml(d, w, fz) {
    var u = d.wup, unit = esc(d.cfg.unit || '');
    if (!u || !u.on || !u.lv) return '';
    var bn = WUP_BN.map(function (x) { var v = u.bonus[x[0]] || 0; return '<span class="' + (v ? '' : 'z') + '">' + x[1] + ' +' + v + '%</span>'; }).join('') +
      WUP_CZN.filter(function (x) { return u.cz && u.cz[x[0]] > 0; }).map(function (x) { return '<span>' + x[1] + ' 하루 +' + u.cz[x[0]] + '판</span>'; }).join('');
    var nx = '';
    if (u.next) {
      var ch = WUP_BN.filter(function (x) { return (u.next.bonus[x[0]] || 0) !== (u.bonus[x[0]] || 0); }).map(function (x) { return x[1] + ' <em>+' + u.next.bonus[x[0]] + '%</em>'; })
        .concat(WUP_CZN.filter(function (x) { return u.next.cz && u.cz && (u.next.cz[x[0]] || 0) !== (u.cz[x[0]] || 0); }).map(function (x) { return x[1] + ' <em>하루 +' + u.next.cz[x[0]] + '판</em>'; }));
      nx = '<div class="ptw-up-nx">다음 Lv.' + (u.lv + 1) + ' · 최대 보유 <em>' + fmt(u.next.cap) + '</em> ' + unit + (ch.length ? ' · ' + ch.join(' · ') : '') + '</div>';
    }
    var btn = !u.next ? '<button class="ptw-btn" disabled>🏆 최고 레벨이에요</button>'
      : fz ? '<button class="ptw-btn" disabled>🔒 거래 정지 중이에요</button>'
      : '<button class="ptw-btn' + (w.bal >= u.cost ? ' ptw-pri' : '') + '" onclick="ptWalletUp()"' + (w.bal >= u.cost ? '' : ' disabled title="잔액이 모자라요"') + '>⬆️ Lv.' + (u.lv + 1) + ' 로 업그레이드 · ' + fmt(u.cost) + ' ' + unit + '</button>';
    return '<div class="ptw-up"><div class="ptw-up-h"><b>👛 지갑 Lv.' + u.lv + '</b><small>최고 Lv.' + u.max + '</small></div><div class="ptw-up-bn">' + bn + '</div>' + nx + btn + '</div>';
  }
  function capHtml(d, w) {
    var u = d.wup; if (!u || !u.on || !u.lv) return '';
    var full = w.bal >= u.cap, p = u.cap > 0 ? Math.min(100, w.bal / u.cap * 100) : 100;
    return '<div class="ptw-cap"><div class="bar' + (full ? ' full' : '') + '"><i style="width:' + p.toFixed(1) + '%"></i></div><div class="t"><span>최대 보유 <b>' + fmt(u.cap) + '</b> ' + esc(d.cfg.unit || '') + '</span>' + (full ? '<span class="full">가득 참 · 보상이 들어오지 않아요</span>' : '<span>남은 자리 ' + fmt(u.cap - w.bal) + '</span>') + '</div></div>';
  }
  function ago(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  function shell() {
    var ov = document.getElementById('ptw-ov');
    if (!ov) { ov = document.createElement('div'); ov.id = 'ptw-ov'; ov.className = 'ptw-ov'; ov.onclick = function (e) { if (e.target === ov) close(); }; document.body.appendChild(ov); }
    return ov;
  }
  // ── 부드럽게 보여주기: 창 높이는 미끄러지듯, 내용은 위에서부터 차례로 떠오르게 ──
  var RM = false; try { RM = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var RISE = '.ptw-b > .ptw-card, .ptw-b > .ptw-acts, .ptw-b > .ptw-casino, .ptw-b > .ptw-hh, .ptw-hl > .ptw-it, .ptw-hl > .ptw-empty, .ptw-b > .ptw-empty, .ptw-b > .ptw-send:not(#ptw-send), .ptw-b > .ptw-btn, .ptw-b > .ptw-err, ' +
    '#ptw-sub .sh-fl, #ptw-sub .sh-grid > *, #ptw-sub .sh-mini > .sh-empty, #ptw-sub .sh-mini > div:last-child, #ptw-sub > .sh-row, #ptw-sub > .sh-empty';
  function slide(ptw, fromH) {
    if (RM || !ptw || !fromH || !ptw.animate) return;
    var toH = ptw.offsetHeight; if (Math.abs(toH - fromH) < 4) return;
    ptw.animate([{ height: fromH + 'px' }, { height: toH + 'px' }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function rise(root) {
    if (RM) return;
    var L = root.querySelectorAll(RISE), n = 0;
    for (var i = 0; i < L.length; i++) { var el = L[i]; if (el.closest('.ptw-load')) continue; el.style.animationDelay = Math.min(n, 10) * 45 + 'ms'; el.classList.add(el.classList.contains('ptw-card') ? 'glow' : 'ptw-rise'); n++; }
  }
  function countUp(el, from, to) {
    if (!el) return;
    var unit = el.querySelector('em'), node = el.firstChild;
    if (RM || from === to || !window.requestAnimationFrame) return;
    var t0 = 0, dur = Math.min(900, 450 + Math.abs(to - from) / 50);
    node.nodeValue = fmt(from);
    function step(ts) { if (!t0) t0 = ts; var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3); node.nodeValue = fmt(Math.round(from + (to - from) * e)); if (k < 1 && el.isConnected) requestAnimationFrame(step); }
    setTimeout(function () { requestAnimationFrame(step); }, 120);
  }
  // 상점 · 보관함은 다른 스크립트가 채우므로, 로딩이 끝나 내용이 들어오는 첫 순간만 잡아서 부드럽게
  function watchSub(sub, ptw) {
    if (!window.MutationObserver) return;
    var h = ptw.offsetHeight, mo = new MutationObserver(function () {
      if (sub.querySelector('.ptw-load, .sh-loading')) { h = ptw.offsetHeight; return; }
      mo.disconnect(); slide(ptw, h); rise(sub);
    });
    mo.observe(sub, { childList: true });
  }
  // 🎨 지갑 치장을 바꾸면 열린 지갑에 바로 반영
  window.ptWalletCosm = function (v) { W.czw = v || null; if (W.data) W.data.cosmW = W.czw; if (document.getElementById('ptw-ov')) render(); };
  function close() { W.shownBal = null; W.shownTab = null; var ov = document.getElementById('ptw-ov'); if (ov) ov.remove(); }
  function render() {
    var old = document.querySelector('#ptw-ov .ptw'), oldH = old ? old.offsetHeight : 0, oldTab = W.shownTab, wasLoad = !!(old && old.querySelector('.ptw-load'));
    var ov = shell(), d = W.data, cfg = (d && d.cfg) || { unit: 'RC', name: '룽코인', feePct: 0, attend: {} };
    if (d && Object.prototype.hasOwnProperty.call(d, 'cosmW')) W.czw = d.cosmW || null;
    var cw = W.czw, czb = cw && /^[A-Za-z0-9]{1,30}$/.test(String(cw.c)) ? '<div class="ptw-czb" aria-hidden="true"><img src="https://ddragon.leagueoflegends.com/cdn/img/champion/loading/' + cw.c + '_' + (parseInt(cw.n, 10) || 0) + '.jpg" alt="" onerror="this.parentNode.remove()"></div>' : '';
    var h = '<div class="ptw' + (czb ? ' has-czb' : '') + '">' + czb + '<div class="ptw-h">🪙 <b>내 ' + esc(cfg.name) + ' 지갑</b><button class="x" onclick="ptWalletClose()">✕</button></div>' +
      '<div class="ptw-tabs">' + [['w', '🪙 지갑'], ['i', '🎒 보관함']].map(function (t) { return '<button class="' + (W.tab === t[0] ? 'on' : '') + '" onclick="ptWalletTab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div><div class="ptw-b">';
    if (W.tab !== 'w') { ov.innerHTML = h + '<div id="ptw-sub"><div class="ptw-load" role="status"><div class="ptw-coin" aria-hidden="true"><span>' + (W.tab === 's' ? '🛍️' : '🎒') + '</span></div><div class="ptw-lt">' + (W.tab === 's' ? '상점' : '보관함') + '을 여는 중<i>.</i><i>.</i><i>.</i></div></div></div></div></div>'; var sub = document.getElementById('ptw-sub'); after(ov, oldH, !old); watchSub(sub, ov.querySelector('.ptw')); needShop(function () { if (W.tab === 's') window.ptShopEmbed(sub, W.cid); else window.ptShopInv(sub, W.cid); }); return; }
    if (!myId() || !dtoken()) {
      h += '<div class="ptw-empty"><b>디스코드 로그인이 필요해요</b>' + (myId() ? '지갑을 쓰려면 디스코드에 한 번 다시 로그인해 주세요' : '오른쪽 위 디스코드 로그인 후 이용할 수 있어요') + '</div>';
    } else if (!d) {
      // 불러오는 동안: 도는 코인 + 잔액 · 내역 자리 표시(스켈레톤)
      h += '<div class="ptw-load" role="status" aria-live="polite"><div class="ptw-coin" aria-hidden="true"><span>🪙</span></div><div class="ptw-lt">지갑을 여는 중<i>.</i><i>.</i><i>.</i></div>' +
        '<div class="ptw-sk" style="width:46%;height:34px;margin:14px auto 6px"></div><div class="ptw-sk" style="width:30%;height:12px;margin:0 auto 16px"></div>' +
        '<div style="display:flex;gap:8px"><div class="ptw-sk" style="flex:1;height:38px"></div><div class="ptw-sk" style="flex:1;height:38px"></div></div>' +
        [0, 1, 2].map(function (k) { return '<div class="ptw-sk" style="height:34px;margin-top:8px;opacity:' + (1 - k * .25) + '"></div>'; }).join('') + '</div>';
    } else if (!d.wallet && d.linked === false) {
      // 소환사 등록이 아직 없으면: 닉네임#태그로 라이엇 계정을 확인하고 바로 등록 + 지갑 만들기
      h += '<div class="ptw-empty"><b>소환사 계정을 등록하고 지갑을 만들어요</b>이 커뮤니티의 ' + esc(cfg.name) + '(' + esc(cfg.unit) + ')를 받고 쓰려면 내 소환사 계정이 필요해요.<br><small>내전을 안 해 봤어도 라이엇 계정만 있으면 돼요 · 관리자가 미리 만들어 둔 같은 소환사 지갑이 있으면 자동으로 합쳐져요</small></div>' +
        '<div class="ptw-send" style="display:flex"><input id="ptw-riot" placeholder="닉네임#태그 (예: Hide on bush#KR1)" maxlength="52" onkeydown="if(event.key===\'Enter\')ptWalletLink()"></div>' +
        '<div class="ptw-err" id="ptw-err"></div><button class="ptw-btn ptw-pri" onclick="ptWalletLink()">등록하고 지갑 만들기</button>';
    } else if (!d.wallet) {
      h += '<div class="ptw-empty"><b>아직 지갑이 없어요</b>이 커뮤니티의 ' + esc(cfg.name) + '(' + esc(cfg.unit) + ')를 받고 보내려면 지갑을 만들어 주세요.</div>' +
        '<div class="ptw-err" id="ptw-err"></div><button class="ptw-btn ptw-pri" onclick="ptWalletCreate()">지갑 만들기</button>';
    } else {
      var w = d.wallet, att = cfg.attend || {}, attDone = w.lastAtt === d.today, ebOn = !!(w.eb && w.eb.until > Date.now()), fz = !!w.frz || ebOn;
      if (ebOn && !w.frz) h += '<div class="ptw-frz ptw-eb" role="alert"><i>💸</i><div><b>사법부 경제활동 금지 중이에요</b>' + ebT(w.eb.until) + '까지 송금(보내기 · 받기) · 상점 구매 · 지갑 업그레이드 · 카지노를 할 수 없어요.<br>이 기간에 받는 보상(출석 · 내전 · 음성방 · 미션 · 업적)은 보류됐다가 금지가 끝나면 한 번에 들어와요' + (w.ebHold ? '<br><span class="ptw-ebh">⏸️ 보류 중인 보상 <b>' + fmt(w.ebHold) + ' ' + esc(cfg.unit) + '</b></span>' : '') + '</div></div>';
      if (w.frz) h += '<div class="ptw-frz" role="alert"><i>🔒</i><div><b>거래가 정지된 지갑이에요</b>정지가 풀릴 때까지 ' + esc(cfg.name) + '를 받거나 쓸 수 없어요 (송금 · 출석 · 내전 보상 · 상점)<br>잔액은 그대로 남아 있어요 · 궁금한 점은 관리자에게 문의해 주세요' + (w.frz.t ? '<br><small style="color:#C98A8A">' + ago(w.frz.t) + '부터</small>' : '') + '</div></div>';
      h += '<div class="ptw-card' + (fz ? ' frz' : '') + '">' + (d.wup && d.wup.on && d.wup.lv ? '<span class="ptw-lvb">👛 Lv.' + d.wup.lv + '</span>' : '') + '<small>' + esc(cfg.name) + ' 잔액</small><div class="ptw-bal">' + fmt(w.bal) + '<em>' + esc(cfg.unit) + '</em></div>' +
        '<div class="ptw-sub">' + esc(w.ln || '') + ' · 받은 ' + fmt(w.inS) + ' · 쓴 ' + fmt(w.outS) + '</div>' + capHtml(d, w) + '</div>' +
        '<div class="ptw-acts">' + (att.on && att.amt > 0 ? (w.frz ? '<button disabled title="거래 정지 중이에요">📅 출석 (정지)</button>' : '<button class="' + (attDone ? '' : 'ptw-pri') + '" onclick="ptWalletAttend()"' + (attDone ? ' disabled' : '') + '>' + (attDone ? '✓ 오늘 출석 완료' : '📅 출석 +' + fmt(d.wup && d.wup.on && d.wup.bonus ? Math.floor(att.amt * (1 + (d.wup.bonus.attend || 0) / 100)) : att.amt)) + '</button>') : '') +
        (fz ? '<button disabled title="' + (w.frz ? '거래 정지 중이에요' : '사법부 경제활동 금지 중이에요') + '">💸 보내기 (' + (w.frz ? '정지' : '금지') + ')</button>' : cfg.sendOn === false ? '<button disabled title="관리자가 유저 간 송금을 꺼 두었어요">💸 보내기 (꺼짐)</button>' : '<button onclick="ptWalletSendToggle()">💸 보내기</button>') + '</div>' +
        wupHtml(d, w, fz) +
        (d.casino && d.casino.on && !fz ? '<button class="ptw-casino" onclick="ptWalletCasino()"><span>🎰</span><div><b>룽잉 카지노</b><small>' + (w.bal >= d.casino.minBal ? '포인트로 즐기는 소액 게임 · 입장하기' : fmt(d.casino.minBal) + ' ' + esc(cfg.unit) + ' 이상 보유 시 입장') + '</small></div><i>›</i></button>' : '') +
        '<div class="ptw-send" id="ptw-send"><input id="ptw-q" placeholder="받는 사람 소환사 이름 검색" oninput="ptWalletFind(this.value)"><div class="ptw-sug" id="ptw-sug"></div><div class="ptw-to" id="ptw-to"></div>' +
          '<input id="ptw-amt" type="number" min="1" placeholder="보낼 금액 (' + esc(cfg.unit) + ')" oninput="ptWalletFee()"><input id="ptw-memo" maxlength="60" placeholder="메모 (선택)">' +
          '<div class="ptw-fee" id="ptw-fee">' + (cfg.feePct > 0 ? '송금 수수료 ' + cfg.feePct + '% (수수료는 사라져요)' : '수수료 없음') + '</div><div class="ptw-err" id="ptw-err"></div>' +
          '<button class="ptw-btn ptw-pri" onclick="ptWalletSend()">보내기</button></div>' +
        '<div class="ptw-hh">최근 내역' + (d.hist.length ? '<small>' + d.hist.length + '건</small>' : '') + '</div><div class="ptw-hl">' + (d.hist.length ? d.hist.map(function (x) {
          var k = KIND[x.k] || ['•', x.k], me = myId(), plus = x.to === me && x.k !== 'revoke', minus = x.fr === me;
          var nm = x.k === 'freeze' || x.k === 'unfreeze' || x.k === 'wuplv'; if (x.k === 'freeze' || x.k === 'unfreeze') x = Object.assign({}, x, { m: '' });
          var amt = x.k === 'create' || nm ? '' : (minus ? '<span class="m">-' + fmt((x.a || 0) + (x.f || 0)) + '</span>' : plus ? '<span class="p">+' + fmt(x.a) + '</span>' : '');
          var who = x.k === 'send' ? (minus ? '→ ' + (x.tn || '') : '← ' + (x.fn || '')) : x.by ? '관리자 ' + x.by : '';
          var bal = minus ? x.b1 : x.b2;
          return '<div class="ptw-it"><i>' + k[0] + '</i><div><b>' + k[1] + (who ? ' <small>' + esc(who) + '</small>' : '') + '</b><small>' + ago(x.t) + (x.m ? ' · ' + esc(x.m) : '') + (x.f ? ' · 수수료 ' + fmt(x.f) : '') + '</small></div><div class="am">' + amt + (bal != null ? '<small>잔액 ' + fmt(bal) + '</small>' : '') + '</div></div>';
        }).join('') : '<div class="ptw-empty">아직 내역이 없어요</div>') + '</div>';
    }
    ov.innerHTML = h + '</div></div>';
    after(ov, oldH, !old);
    if (!ov.querySelector('.ptw-load') && (wasLoad || !old || oldTab !== W.tab)) {
      rise(ov);
      var bal = ov.querySelector('.ptw-bal');
      if (bal && d && d.wallet) { var to = Number(d.wallet.bal || 0), from = W.shownBal == null ? 0 : W.shownBal; W.shownBal = to; countUp(bal, from, to); }
    }
  }
  function after(ov, oldH, fresh) {
    var ptw = ov.querySelector('.ptw'); W.shownTab = W.tab;
    if (fresh) { if (!RM) { ov.classList.add('ptw-ovin'); ptw.classList.add('ptw-pop'); } }
    else slide(ptw, oldH);
  }
  async function load() {
    W.data = null; render();
    if (!myId() || !dtoken()) return;
    try { W.data = await post({ op: 'me' }); } catch (e) { W.data = { cfg: null, wallet: null, hist: [] }; toast(e.message); }
    render();
    if (W.data && W.data.merged) toast('🔗 관리자가 만들어 둔 소환사 지갑을 내 지갑에 합쳤어요 (+' + fmt(W.data.merged.amount) + ')');
    if (W.data && W.data.start && W.data.start.add > 0) toast('🎁 시작 자금 +' + fmt(W.data.start.add) + ' ' + ((W.data.cfg && W.data.cfg.unit) || '') + ' (내전 ' + W.data.start.games + '판)');
  }
  window.ptWalletOpen = function (cid) { W.tab = 'w'; W.cid = cid || (typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''); W.to = null; if (!W.cid) { alert('커뮤니티 정보가 없어요'); return; } load(); };
  window.ptWalletClose = close;
  window.ptWalletCasino = function () { location.href = 'casino.html?cid=' + encodeURIComponent(W.cid) + '&back=' + encodeURIComponent(location.pathname + location.search); };   // 돌아갈 때 지금 페이지 주소 그대로 (server_id 등 포함)
  window.ptWalletTab = function (t) { if (t === 's') t = 'i'; W.tab = t; if (t === 'w') load(); else render(); };   // 상점 탭은 뺐어요 (상점은 상점 페이지에서)
  window.ptWalletLink = async function () {
    var v = (document.getElementById('ptw-riot') || {}).value || '', i = v.lastIndexOf('#'), er = document.getElementById('ptw-err');
    if (i <= 0 || !v.slice(i + 1).trim()) { if (er) er.textContent = '닉네임#태그 꼴로 넣어 주세요 (예: Hide on bush#KR1)'; return; }
    if (er) er.textContent = '라이엇 계정을 확인하는 중…';
    try {
      var j = await post({ op: 'link-create', name: v.slice(0, i).trim(), tag: v.slice(i + 1).trim() });
      toast((j.merged ? '등록 완료 · 관리자가 만들어 둔 지갑을 합쳤어요 (+' + fmt(j.merged.amount) + ')' : '등록하고 지갑을 만들었어요!') + startMsg(j));
      await load();
    } catch (e) { if (er) er.textContent = e.message; }
  };
  // 🎁 시작 자금 안내
  function startMsg(j) { var s0 = j && j.start; if (!s0 || !s0.games && s0.games !== 0) return ''; return s0.add > 0 ? ' 🎁 시작 자금 +' + fmt(s0.add) + ' ' + (j.unit || '') + ' (내전 ' + s0.games + '판)' : ''; }
  window.ptWalletCreate = async function () {
    if (W.busy) return; W.busy = true;
    try { var j = await post({ op: 'create' }); toast((j.merged ? '지갑을 만들었어요 · 관리자가 만들어 둔 지갑을 합쳤어요' : '지갑을 만들었어요!') + startMsg(j)); await load(); }
    catch (e) { var el = document.getElementById('ptw-err'); if (el) el.textContent = e.message; }
    W.busy = false;
  };
  window.ptWalletAttend = async function () {
    if (W.busy) return; W.busy = true;
    try { var j = await post({ op: 'attend' }); if (j.held) { toast('📅 출석 완료 · 보상 +' + fmt(j.amt) + ' ' + (W.data.cfg.unit || '') + '은 경제활동 금지가 끝나면 들어와요'); await load(); W.busy = false; return; } toast((j.capped && !j.amt ? '📅 출석 완료 · 지갑이 가득 차서 보상은 못 받았어요' : '출석 보상 +' + fmt(j.amt) + ' ' + (W.data.cfg.unit || '') + (j.bonusPct ? ' (지갑 보너스 +' + j.bonusPct + '%)' : '') + (j.capped ? ' · 지갑이 가득 차서 일부만' : '')) + (j.streak > 1 ? ' · 🔥 연속 ' + j.streak + '일' : '')); await load(); } catch (e) { toast(e.message); }
    W.busy = false;
  };
  // 👛 지갑 업그레이드 (비용은 잔액에서 · 서버가 다시 확인해요)
  window.ptWalletUp = async function () {
    if (W.busy || !W.data || !W.data.wup) return;
    var u = W.data.wup, unit = W.data.cfg.unit || '';
    if (!u.next) return;
    if (!confirm('지갑을 Lv.' + u.lv + ' → Lv.' + (u.lv + 1) + ' 로 올릴까요?\n비용 ' + fmt(u.cost) + ' ' + unit + ' (잔액에서 빠져요)\n최대 보유 금액 ' + fmt(u.cap) + ' → ' + fmt(u.next.cap) + ' ' + unit)) return;
    W.busy = true;
    try { var j = await post({ op: 'wup-buy', lv: u.lv }); toast('🎉 지갑 Lv.' + j.lv + ' 업그레이드 완료!'); await load(); var c = document.querySelector('.ptw-card'); if (c) { c.classList.remove('glow'); void c.offsetWidth; c.classList.add('glow'); } } catch (e) { toast(e.message); }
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
