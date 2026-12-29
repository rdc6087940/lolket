/* ══ 💰 포인트 경제 (index 관리자 메뉴) ══
 *  일반 관리자: 경제 현황 · 전체 흐름 로그 조회 / 마스터: + 화폐 이름 · 단위 · 수수료 · 출석 보상 설정, 지급 · 회수
 *  window.ptAdminOpen()
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com/points';
  var CSS = [
    ".pta-ov{position:fixed;inset:0;z-index:9700;background:#070B10;overflow-y:auto;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3}",
    ".pta{max-width:1240px;margin:0 auto;padding:18px 16px 60px;display:flex;flex-direction:column;gap:14px}",
    ".pta-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.pta-top h2{margin:0;font-size:20px}.pta-top h2 em{font-style:normal;color:#FFD34D}.pta-top .sp{flex:1}",
    ".pta-b{height:32px;padding:0 13px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}.pta-b:hover{background:rgba(255,255,255,.09)}.pta-b.pri{background:linear-gradient(135deg,#FFD34D,#F0A030);color:#1A1205;border:0}.pta-b.dn{color:#FF8A8A;border-color:rgba(255,138,138,.4)}.pta-b:disabled{opacity:.5}",
    ".pta-note{font-size:11.5px;color:#7A8594}",
    ".pta-kpi{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px}",
    ".pta-k{padding:12px 14px;border-radius:10px;background:#0E151D;border:1px solid rgba(255,255,255,.07)}.pta-k small{display:block;font-size:11px;color:#8B95A3;font-weight:700}.pta-k b{display:block;font-size:22px;margin-top:4px;font-variant-numeric:tabular-nums}.pta-k span{font-size:11px;color:#7A8594}.pta-k .up{color:#5BE38B}.pta-k .dn{color:#FF8A8A}",
    ".pta-adv{display:flex;flex-direction:column;gap:6px}.pta-a{display:flex;gap:10px;padding:11px 14px;border-radius:10px;font-size:13px;line-height:1.6;border:1px solid}.pta-a i{font-style:normal;font-size:16px}.pta-a b{display:block}",
    ".pta-a.hi{background:rgba(255,107,107,.08);border-color:rgba(255,107,107,.35)}.pta-a.md{background:rgba(255,181,71,.07);border-color:rgba(255,181,71,.3)}.pta-a.ok{background:rgba(91,227,139,.06);border-color:rgba(91,227,139,.25)}.pta-a.in{background:rgba(90,176,255,.06);border-color:rgba(90,176,255,.25)}",
    ".pta-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:10px}",
    ".pta-c{padding:14px;border-radius:12px;background:#0E151D;border:1px solid rgba(255,255,255,.07)}.pta-c h3{margin:0 0 4px;font-size:13.5px}.pta-c p{margin:0 0 8px;font-size:11px;color:#7A8594}",
    ".pta-c svg{width:100%;height:auto;display:block}.pta-c svg text{font-family:'IBM Plex Sans KR',sans-serif}",
    ".pta-lg{display:flex;gap:12px;font-size:11px;color:#A6B0BD;margin-top:4px}.pta-lg i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}",
    ".pta-t{width:100%;border-collapse:collapse;font-size:12.5px}.pta-t th{color:#7A8594;font-size:10.5px;font-weight:700;text-align:left;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap}.pta-t td{padding:7px 8px;border-bottom:1px solid rgba(255,255,255,.04);white-space:nowrap}.pta-t td.n{text-align:right;font-variant-numeric:tabular-nums}.pta-t th.n{text-align:right}",
    ".pta-tw{overflow-x:auto}",
    ".pta-chips{display:flex;gap:4px;flex-wrap:wrap;align-items:center}.pta-chips button{height:26px;padding:0 10px;border-radius:13px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#8B95A3;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer}.pta-chips button.on{background:#FFD34D;color:#1A1205;border-color:#FFD34D}",
    ".pta-t tr.pta-big td{background:rgba(255,80,80,.09)}.pta-t tr.pta-big td:first-child{box-shadow:inset 3px 0 0 #FF5A5A}.pta-t tr.pta-big b{color:#FF9C94}",
    ".pta-big-b{display:inline-block;animation:ptaBig 1.6s ease-in-out infinite}@keyframes ptaBig{50%{transform:scale(1.25)}}@media (prefers-reduced-motion:reduce){.pta-big-b{animation:none}}",
    ".pta-chips .pta-big-chip{border-color:rgba(255,90,90,.45)!important;color:#FF9C94!important}.pta-chips .pta-big-chip.on{background:#FF5A5A!important;color:#1A0505!important}",
    ".pta-more{width:100%;margin-top:8px}",
    ".pta-csv-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}",
    ".pta-file{position:relative;overflow:hidden;display:inline-flex;align-items:center;cursor:pointer}.pta-file input{position:absolute;inset:0;opacity:0;cursor:pointer}",
    ".pta-csv-mode{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px}.pta-csv-mode label{display:flex;flex-direction:column;gap:3px;padding:10px 12px 10px 34px;position:relative;border-radius:9px;border:1px solid rgba(255,255,255,.1);background:#0A1017;cursor:pointer;transition:border-color .15s,background .15s}.pta-csv-mode label input{position:absolute;left:12px;top:12px;accent-color:#FFD34D}.pta-csv-mode label b{font-size:12.5px}.pta-csv-mode label span{font-size:11px;color:#7A8594}.pta-csv-mode label.on{border-color:rgba(255,213,74,.55);background:rgba(255,213,74,.06)}",
    ".pta-md{position:fixed;inset:0;z-index:9900;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:14px}.pta-mb{width:min(860px,100%);max-height:92vh;display:flex;flex-direction:column;gap:10px;background:#0E151D;border:1px solid rgba(255,213,74,.3);border-radius:14px;padding:18px;color:#E8EDF3;font-family:'IBM Plex Sans KR',sans-serif}",
    ".pta-csv-sum{display:flex;gap:6px;flex-wrap:wrap}.pta-csv-sum span{padding:4px 10px;border-radius:12px;background:rgba(255,255,255,.05);font-size:11.5px;font-weight:800;color:#A6B0BD}.pta-csv-sum .ok{color:#7EE0AE;background:rgba(91,227,139,.1)}.pta-csv-sum .err{color:#FF9C94;background:rgba(255,107,107,.1)}",
    ".pta-t tr.pta-csv-err td{background:rgba(255,80,80,.07)}.pta-t tr.pta-csv-skip td,.pta-t tr.pta-csv-same td{opacity:.6}",
    ".pta-rbtn{border-color:rgba(255,90,90,.45)!important;color:#FF8A8A!important;background:rgba(255,90,90,.08)!important}.pta-rbtn:hover{background:rgba(255,90,90,.18)!important}",
    ".pta-rs{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:16px}",
    ".pta-rs-b{width:min(440px,100%);max-height:90vh;overflow:auto;box-sizing:border-box;padding:22px 20px 16px;border-radius:14px;background:#0E151D;border:1px solid rgba(255,90,90,.4);box-shadow:0 24px 60px rgba(0,0,0,.6);text-align:center}",
    ".pta-rs-ic{font-size:34px;line-height:1}.pta-rs-b h3{margin:8px 0 6px;font-size:17px;color:#FF8A8A}.pta-rs-b p{margin:0 0 8px;font-size:12.5px;color:#C9D1DC;line-height:1.6}.pta-rs-b p.keep{font-size:11.5px;color:#7A8594}",
    ".pta-rs-b ul{margin:0 0 10px;padding:10px 12px 10px 28px;text-align:left;font-size:12px;color:#E8EDF3;background:rgba(255,90,90,.06);border-radius:8px;line-height:1.7}",
    ".pta-rs-b label{display:block;margin:10px 0 6px;font-size:12.5px;color:#C9D1DC}.pta-rs-b label b{color:#FF8A8A}.pta-rs-b .pta-in{width:100%;box-sizing:border-box;text-align:center}",
    ".pta-bk{width:min(560px,100%);text-align:left}.pta-bk h3{color:#E8EDF3!important}.pta-bk p{font-size:12px!important;color:#8B95A3!important}.pta-bk p b{color:#C9D1DC}",
    ".pta-bk-l{display:flex;flex-direction:column;gap:6px;max-height:50vh;overflow:auto}.pta-bk-i{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}",
    ".pta-bk-i span{flex:1;min-width:0;display:flex;flex-direction:column}.pta-bk-i b{font-size:12.5px}.pta-bk-i small{font-size:10.5px;color:#6B7584;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".pta-rs-f{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}.pta-rs-go{background:#E05050!important;border-color:#E05050!important;color:#fff!important}.pta-rs-go:disabled{opacity:.35;cursor:not-allowed}",
    ".pta-fix{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}.pta-fix .pta-in{height:30px;min-width:120px;flex:1;max-width:220px}.pta-fix .pta-b{height:30px;font-size:11.5px}",
    ".pta-mm-off{position:relative;overflow:hidden;min-height:320px}.pta-mm-blur{filter:blur(5px) grayscale(.6);opacity:.35;pointer-events:none;user-select:none}.pta-mm-cover{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;background:rgba(7,11,16,.55);padding:20px}.pta-mm-cover div{font-size:40px}.pta-mm-cover b{font-size:17px;color:#FFE08A}.pta-mm-cover span{font-size:12px;color:#A6B0BD}",
    ".pta-mm-err{margin-top:8px;padding:8px 12px;border-radius:8px;background:rgba(255,107,107,.1);border:1px solid rgba(255,107,107,.35);color:#FF9C94;font-size:12.5px;font-weight:700}",
    ".pta-mm-teams{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:10px;margin-top:10px}.pta-mm-team{border-radius:10px;border:1px solid rgba(255,255,255,.08);background:#0A1017;padding:10px}.pta-mm-team.w{border-top:3px solid #5BE38B}.pta-mm-team.l{border-top:3px solid #FF8A8A}",
    ".pta-mm-th{display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800;margin-bottom:6px}.pta-mm-th span{font-size:11px;color:#8B95A3;font-weight:600}.pta-mm-th b{color:#FFE08A}",
    ".pta-mm-p{padding:8px 10px;border-radius:8px;margin-top:6px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.05)}.pta-mm-p.need{border-color:rgba(255,181,71,.45);background:rgba(255,181,71,.05)}.pta-mm-p.set{border-color:rgba(91,227,139,.35)}",
    ".pta-mm-pn{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.pta-mm-pn b{font-size:13px}.pta-mm-pn b i{font-style:normal;color:#7A8594;font-size:11px}.pta-mm-pn small{font-size:10.5px;color:#7A8594}",
    ".pta-mm-st{margin-left:auto;font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:10px}.pta-mm-st.ok{background:rgba(91,227,139,.12);color:#7EE0AE}.pta-mm-st.no{background:rgba(255,181,71,.15);color:#FFC977}",
    ".pta-mm-acts{display:flex;gap:4px;flex-wrap:wrap;margin-top:7px}.pta-mm-acts button{height:28px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:transparent;color:#C9D1DC;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;transition:all .15s}.pta-mm-acts button:hover{background:rgba(255,255,255,.06)}.pta-mm-acts button.on{background:#FFD34D;color:#1A1205;border-color:#FFD34D}.pta-mm-acts button.x.on{background:#5A6472;color:#fff;border-color:#5A6472}",
    ".pta-mm-lk{color:#9AA6FF;text-decoration:none}.pta-mm-lk:hover{text-decoration:underline}",
    ".pta-mm-sub{margin-top:6px;position:relative}.pta-mm-sub .pta-in{width:100%;height:30px;box-sizing:border-box}.pta-mm-pick{font-size:11px;color:#8B95A3;margin-top:4px}.pta-mm-pick b{color:#7EE0AE}",
    ".pta-mm-foot{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.07)}.pta-mm-foot #pta-mm-need{font-size:12.5px;font-weight:700}.pta-mm-foot .pta-dim{flex:1;font-size:11.5px}",
    ".pta-mm-hl td{animation:ptaHl 2.6s ease-out}@keyframes ptaHl{0%,40%{background:rgba(255,213,74,.25)}100%{background:transparent}}",
    ".pta-mm-chip{display:inline-block;margin:3px 4px 3px 0;padding:3px 8px;border-radius:6px;font-size:11px;background:rgba(255,255,255,.04)}.pta-mm-chip.w{color:#7EE0AE}.pta-mm-chip.l{color:#FF9C94}",
    ".pta-gbtn{border-color:rgba(90,176,255,.45)!important;color:#8CC8FF!important}.pta-gbtn.on{background:#5AB0FF!important;color:#061628!important;border-color:#5AB0FF!important}",
    ".pta-sec{margin-top:10px;padding:12px;border-radius:10px;background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.06)}",
    ".pta-sec-h{font-size:12.5px;font-weight:800;color:#E8EDF3;margin-bottom:8px;display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.pta-sec-h small{font-size:10.5px;font-weight:500;color:#7A8594}",
    ".pta-rws{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:8px}",
    ".pta-rw{padding:10px 12px;border-radius:9px;background:#0A1017;border:1px solid rgba(255,255,255,.07);border-left:3px solid rgba(255,255,255,.15);transition:border-color .2s}.pta-rw.on{border-left-color:#5BE38B}",
    ".pta-rw-h{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.pta-rw-h b{font-size:12.5px}",
    ".pta-rw-st{font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:10px;background:rgba(255,255,255,.06);color:#8B95A3}.pta-rw.on .pta-rw-st{background:rgba(91,227,139,.14);color:#7EE0AE}",
    ".pta-rw .pta-f{grid-template-columns:repeat(auto-fill,minmax(110px,1fr))}",
    ".pta-rw-d{margin-top:8px;font-size:10.5px;color:#7A8594;line-height:1.6}",
    ".pta-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;align-items:end}.pta-f label{display:flex;flex-direction:column;gap:4px;font-size:11px;color:#8B95A3;font-weight:700}",
    ".pta-f input,.pta-f select,.pta-in{height:34px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:#0A1017;color:#E8EDF3;padding:0 10px;font-family:inherit;font-size:13px}",
    ".pta-f input:disabled{opacity:.45;cursor:not-allowed;border-style:dashed}",
    ".pta-sel{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}.pta-sel span{display:inline-flex;gap:4px;align-items:center;padding:3px 8px;border-radius:12px;background:rgba(255,211,77,.12);border:1px solid rgba(255,211,77,.35);font-size:11.5px}.pta-sel span button{background:none;border:0;color:#FF8A8A;cursor:pointer}",
    ".pta-sug{max-height:160px;overflow-y:auto;border-radius:8px;background:#0A1017;display:flex;flex-direction:column}.pta-sug button{text-align:left;padding:6px 10px;background:none;border:0;border-bottom:1px solid rgba(255,255,255,.05);color:#C9D1DC;font-family:inherit;font-size:12px;cursor:pointer}.pta-sug button:hover{background:rgba(255,211,77,.08)}",
    ".pta-p{color:#5BE38B}.pta-m{color:#FF8A8A}.pta-dim{color:#6B7684}",
    ".pta-frz{display:inline-flex;align-items:center;gap:3px;margin-left:6px;padding:1px 7px;border-radius:10px;background:rgba(255,107,107,.12);border:1px solid rgba(255,107,107,.4);color:#FF9A9A;font-size:10.5px;font-weight:800;vertical-align:1px;white-space:nowrap}",
    ".pta-fz-pick{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0;padding:8px 10px;border-radius:9px;background:rgba(255,107,107,.06);border:1px dashed rgba(255,107,107,.35);font-size:12.5px}",
    ".pta-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9990;padding:9px 16px;border-radius:9px;background:#0E151D;border:1px solid rgba(255,213,74,.45);color:#FFE08A;font-size:13px;font-weight:800}",
    "@media(max-width:640px){.pta-g{grid-template-columns:1fr}}"
  ].join('\n');
  if (!document.getElementById('pta-css')) { var st = document.createElement('style'); st.id = 'pta-css'; st.textContent = CSS; document.head.appendChild(st); }

  function needCasino(cb) { if (window.ptCasinoAdmin) return cb(); var s = document.createElement('script'); s.src = 'points-casino-admin.js?v=3'; s.onload = cb; s.onerror = function () { toast('카지노 설정을 불러오지 못했어요. 새로고침해 주세요'); }; document.head.appendChild(s); }
  function needWup(cb) { if (window.ptWupAdmin) return cb(); var s = document.createElement('script'); s.src = 'points-wup-admin.js?v=2'; s.onload = cb; s.onerror = function () { toast('지갑 업그레이드 설정을 불러오지 못했어요. 새로고침해 주세요'); }; document.head.appendChild(s); }
  function needShop(cb) { if (window.ptShopEmbed) return cb(); var s = document.createElement('script'); s.src = 'points-shop.js?v=20'; s.onload = cb; s.onerror = function () { alert('상점을 불러오지 못했어요. 새로고침해 주세요.'); }; document.head.appendChild(s); }
  var A = { view: 'econ', cid: '', d: null, cfg: null, master: false, mgr: false, admins: null, logs: [], next: null, more: false, filt: 'all', did: '', sel: [] };
  var KIND = { ebrel: ['💸', '보류 보상 지급'], reset: ['🧹', '전부 초기화'], restore: ['↩️', '백업 원복'], freeze: ['🔒', '거래 정지'], unfreeze: ['🔓', '정지 해제'], link: ['🔗', '디스코드 연동'], csv: ['📄', 'CSV 반영'], match: ['⚔️', '내전 보상'], wm: ['🎯', '주간 미션'], ach: ['🏆', '업적 보상'], achr: ['🏆', '업적 회수'], vc: ['🎙️', '음성방 보상'], jury: ['🧑‍⚖️', '임티부 활동 보상'], buy: ['🛍️', '상점 구매'], lane: ['🔄', '라인 변경 비용'], am: ['🎮', '자율 내전 개설'], refund: ['↩️', '상점 환불'], shopitem: ['📦', '상품 변경'], shopcfg: ['🛍️', '상점 설정'], create: ['🎉', '지갑 생성'], grant: ['🎁', '지급'], revoke: ['↩️', '회수'], attend: ['📅', '출석'], send: ['💸', '송금'], cfg: ['⚙️', '설정 변경'], perm: ['🔑', '권한 변경'], casinocfg: ['🎰', '카지노 설정'], wup: ['👛', '지갑 업그레이드'], wuplv: ['👛', '지갑 레벨 변경'], start: ['🎁', '시작 자금'] };
  function frzB(w) { return (w && w.frz ? '<span class="pta-frz" title="거래 정지 · ' + esc(w.frz.by || '') + (w.frz.t ? ' · ' + new Date(w.frz.t).toLocaleDateString('ko-KR') : '') + '">🔒 거래 정지</span>' : '') + (w && w.eb > Date.now() ? '<span class="pta-frz" style="background:rgba(26,188,156,.12);color:#7FE0C8;border-color:rgba(26,188,156,.4)" title="사법부 경제활동 금지 · ' + new Date(w.eb).toLocaleString('ko-KR') + '까지' + (w.ebHold ? ' · 보류 보상 ' + fmt(w.ebHold) : '') + '">💸 경제활동 금지</span>' : ''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('ko-KR'); }
  function pct(v, d) { return (Math.round(v * 1000) / 10).toFixed(d == null ? 1 : d) + '%'; }
  function tk() { return typeof _sessionToken !== 'undefined' ? _sessionToken : ''; }
  function toast(m) { var d = document.createElement('div'); d.className = 'pta-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2500); }
  async function post(b) {
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: A.cid, token: tk() }, b)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) throw new Error(j.error || ('오류 ' + r.status));
    return j;
  }
  function dayKey(ms) { return new Date(ms + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, ''); }

  // ── 경제 지표 계산 ──
  function calc() {
    var e = A.d, W = e.wallets, now = Date.now(), N = 30;
    var S = W.reduce(function (s, w) { return s + w.bal; }, 0);
    var days = [];
    for (var i = N - 1; i >= 0; i--) { var k = dayKey(now - i * 86400e3), v = e.days[k] || {}; days.push({ k: k, mint: v.mint || 0, burn: v.burn || 0, vol: v.vol || 0, tx: v.tx || 0, att: v.att || 0, shop: v.shop || 0, mtc: v.mtc || 0, cz: v.casino || 0 }); }
    // 하루 끝 유통량을 오늘부터 거꾸로 계산
    var sup = S; for (var j = N - 1; j >= 0; j--) { days[j].sup = Math.max(0, sup); sup = sup - days[j].mint + days[j].burn; }
    var S0 = Math.max(0, sup);   // 30일 전 유통량
    var sum = function (f, from) { return days.slice(from || 0).reduce(function (s, d) { return s + d[f]; }, 0); };
    var mt30 = sum('mtc'), sh30 = sum('shop'), m30 = sum('mint'), b30 = sum('burn'), v30 = sum('vol'), t30 = sum('tx'), a30 = sum('att');
    var m7 = sum('mint', N - 7), b7 = sum('burn', N - 7), v7 = sum('vol', N - 7);
    var avgS = days.reduce(function (s, d) { return s + d.sup; }, 0) / N;
    var bals = W.map(function (w) { return w.bal; }).sort(function (a, b) { return a - b; }), n = bals.length;
    var gini = 0; if (n && S > 0) { var c = 0; bals.forEach(function (b, i) { c += (2 * (i + 1) - n - 1) * b; }); gini = c / (n * S); }
    var topN = Math.max(1, Math.ceil(n * 0.1)), top10 = S > 0 ? bals.slice(-topN).reduce(function (s, b) { return s + b; }, 0) / S : 0;
    var med = n ? (n % 2 ? bals[(n - 1) / 2] : (bals[n / 2 - 1] + bals[n / 2]) / 2) : 0;
    var act7 = W.filter(function (w) { return w.lastTx && now - w.lastTx < 7 * 86400e3; }).length;
    var holders = W.filter(function (w) { return w.bal > 0; }).length;
    return { mt30: mt30, sh30: sh30, S: S, S0: S0, days: days, m30: m30, b30: b30, v30: v30, t30: t30, a30: a30, m7: m7, b7: b7, v7: v7, avgS: avgS, vel: avgS > 0 ? v30 / avgS : 0, net30: S0 > 0 ? (m30 - b30) / S0 : (m30 > 0 ? 1 : 0), gini: gini, top10: top10, med: med, act7: act7, holders: holders, n: n };
  }
  // ── 조언: 인플레이션 · 디플레이션 · 쏠림 · 유통 정체 ──
  function advice(c) {
    var o = [], cfg = A.cfg, u = cfg.unit;
    if (!c.n) return [['in', 'ℹ️', '아직 지갑이 없어요', '회원들이 stats 페이지나 마이페이지에서 지갑을 만들면 여기서 경제 흐름을 볼 수 있어요.']];
    if (c.S === 0 && c.m30 === 0) o.push(['in', 'ℹ️', '아직 발행된 화폐가 없어요', '마스터가 지급하거나 출석 보상을 켜면 화폐가 생겨요. 처음에는 소액부터 시작해 흐름을 보는 걸 추천해요.']);
    if (c.S0 === 0 && c.m30 > 0) o.push(['in', '🌱', '최근 30일 안에 시작한 경제예요', '30일 전에는 유통량이 0이라 증가율로 판단하기 일러요. 한 달쯤 쌓이면 인플레이션 · 디플레이션 판단이 정확해져요.']);
    else if (c.net30 > 0.3) o.push(['hi', '🔥', '인플레이션 위험: 30일 동안 유통량이 ' + pct(c.net30, 0) + ' 늘었어요', '발행(' + fmt(c.m30) + ' ' + u + ')이 소각(' + fmt(c.b30) + ')보다 훨씬 많아요. 화폐 가치가 떨어질 수 있어요. 출석 보상을 줄이거나, 송금 수수료(소각)를 올리거나, 나중에 상점 같은 사용처를 만들어 화폐가 빠져나가게 해 주세요.']);
    else if (c.net30 > 0.1) o.push(['md', '📈', '완만한 인플레이션: 30일 유통량 +' + pct(c.net30, 0), '지금은 괜찮지만 이 속도가 계속되면 화폐가 흔해져요. 사용처(소각)가 생기기 전까지 발행 속도를 지켜봐 주세요.']);
    if (c.S0 > 0 && c.net30 < -0.1) o.push(['hi', '🧊', '디플레이션 위험: 30일 동안 유통량이 ' + pct(-c.net30, 0) + ' 줄었어요', '소각(' + fmt(c.b30) + ')이 발행(' + fmt(c.m30) + ')보다 많아요. 화폐가 귀해져서 회원들이 쓰지 않고 모으기만 할 수 있어요. 수수료를 낮추거나 출석 보상 · 이벤트 지급으로 공급을 늘려 주세요.']);
    if (c.S > 0 && c.vel < 0.05 && c.n >= 5) o.push(['md', '🐢', '유통이 멈춰 있어요: 30일 회전율 ' + c.vel.toFixed(2) + '회', '화폐가 지갑에만 머물러 있어요 (사실상 디플레이션 효과). 송금할 이유(이벤트 · 내기 · 상점)가 생기면 회전율이 올라가요.']);
    else if (c.vel > 3) o.push(['md', '⚡', '유통이 매우 빨라요: 30일 회전율 ' + c.vel.toFixed(1) + '회', '같은 돈이 자주 오가요. 수수료가 있다면 소각도 빨라지니 유통량이 줄어드는지 함께 봐 주세요.']);
    if (c.gini > 0.6 && c.n >= 5) o.push(['md', '⚖️', '쏠림이 커요: 지니계수 ' + c.gini.toFixed(2) + ' · 상위 10%가 ' + pct(c.top10, 0) + ' 보유', '일부 회원에게 화폐가 몰려 있어요. 새 회원 · 적게 가진 회원에게 돌아가는 보상(출석 · 참여 보상)을 늘리면 분배가 고르게 돼요.']);
    if (c.m30 > 0 && c.a30 > 0 && cfg.attend.on) { var attShare = (c.a30 * cfg.attend.amt) / c.m30; if (attShare > 0.7) o.push(['in', '📅', '발행의 ' + pct(attShare, 0) + '가 출석 보상이에요', '출석만으로 화폐가 늘고 있어요. 출석 금액을 조절하면 인플레이션 속도를 쉽게 조절할 수 있어요.']); }
    if (c.n >= 5 && c.act7 / c.n < 0.2) o.push(['in', '💤', '최근 7일 거래한 지갑이 ' + c.act7 + '개(' + pct(c.act7 / c.n, 0) + ')뿐이에요', '지갑은 있지만 쓰는 사람이 적어요. 출석 보상이나 이벤트로 지갑을 열어 볼 이유를 만들어 주세요.']);
    if (!o.length) o.push(['ok', '✅', '경제가 안정적이에요', '발행과 소각의 균형, 유통 속도, 분배가 모두 무난한 범위예요.']);
    return o;
  }

  // ── 그래프 (SVG) ──
  function barMirror(days) {
    var W = 560, H = 190, pl = 40, pb = 24, pt = 10, w = (W - pl - 8) / days.length;
    var mx = Math.max(1, Math.max.apply(null, days.map(function (d) { return Math.max(d.mint, d.burn); })));
    var mid = pt + (H - pt - pb) / 2, sc = (H - pt - pb) / 2 / mx, h = '';
    [mx, mx / 2, 0, -mx / 2, -mx].forEach(function (v) { var y = mid - v * sc; h += '<line x1="' + pl + '" x2="' + (W - 8) + '" y1="' + y + '" y2="' + y + '" stroke="rgba(255,255,255,' + (v === 0 ? .25 : .06) + ')"/><text x="' + (pl - 5) + '" y="' + (y + 3) + '" fill="#6B7684" font-size="9" text-anchor="end">' + fmt(Math.abs(v)) + '</text>'; });
    days.forEach(function (d, i) {
      var x = pl + i * w + 1.5, bw = Math.max(2, w - 3);
      if (d.mint) h += '<rect x="' + x + '" y="' + (mid - d.mint * sc) + '" width="' + bw + '" height="' + (d.mint * sc) + '" rx="2" fill="#5BE38B"><title>' + d.k.slice(4, 6) + '/' + d.k.slice(6) + ' 발행 ' + fmt(d.mint) + '</title></rect>';
      if (d.burn) h += '<rect x="' + x + '" y="' + mid + '" width="' + bw + '" height="' + (d.burn * sc) + '" rx="2" fill="#FF6B6B"><title>' + d.k.slice(4, 6) + '/' + d.k.slice(6) + ' 소각 · 회수 ' + fmt(d.burn) + '</title></rect>';
      if (i % 5 === 0 || i === days.length - 1) h += '<text x="' + (x + bw / 2) + '" y="' + (H - 6) + '" fill="#6B7684" font-size="9" text-anchor="middle">' + (+d.k.slice(4, 6)) + '/' + (+d.k.slice(6)) + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '">' + h + '</svg>';
  }
  // 🎰 카지노 수입: 하루 손익 막대(+ 금색 · - 빨강)
  function czChart(days) {
    var W = 560, H = 200, pl = 48, pr = 8, pb = 24, pt = 12, n = days.length, w = (W - pl - pr) / n;
    var vals = days.map(function (d) { return d.cz; }), cum = [], acc = 0; vals.forEach(function (v) { acc += v; cum.push(acc); });
    var mx = Math.max(1, Math.max.apply(null, vals.map(Math.abs)));
    var cmx = Math.max(1, Math.max.apply(null, cum.map(Math.abs)));
    var mid = pt + (H - pt - pb) / 2, sc = (H - pt - pb) / 2 / mx, csc = (H - pt - pb) / 2 / cmx, h = '';
    [1, .5, 0, -.5, -1].forEach(function (k) {
      var y = mid - k * mx * sc;
      h += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" stroke="rgba(255,255,255,' + (k === 0 ? .25 : .06) + ')"/>' +
        '<text x="' + (pl - 5) + '" y="' + (y + 3) + '" fill="#6B7684" font-size="9" text-anchor="end">' + (k > 0 ? '+' : '') + fmt(k * mx) + '</text>';
    });
    days.forEach(function (d, i) {
      var x = pl + i * w + 1.5, bw = Math.max(2, w - 3), v = d.cz, md = (+d.k.slice(4, 6)) + '/' + (+d.k.slice(6));
      if (v) h += '<rect x="' + x + '" y="' + (v > 0 ? mid - v * sc : mid) + '" width="' + bw + '" height="' + Math.abs(v) * sc + '" rx="2" fill="' + (v > 0 ? '#FFD34D' : '#FF6B6B') + '"><title>' + md + ' 카지노 ' + (v > 0 ? '수입 +' : '손실 ') + fmt(v) + ' · 누적 ' + fmt(cum[i]) + '</title></rect>';
      if (i % 5 === 0 || i === n - 1) h += '<text x="' + (x + bw / 2) + '" y="' + (H - 6) + '" fill="#6B7684" font-size="9" text-anchor="middle">' + md + '</text>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '">' + h + '</svg>';
  }
  function czGames() {
    var NM = { bj: ['🃏', '블랙잭'], rl: ['🎡', '룰렛'], oe: ['⚪', '홀짝'], shell: ['🥤', '야바위'], hilo: ['🔼', '하이로우'], dice: ['🎲', '주사위 예측'] }, T = {}, cz = (A.d && A.d.cz) || {};
    Object.keys(cz).forEach(function (day) { var g = cz[day] || {}; Object.keys(g).forEach(function (k) { var t = T[k] = T[k] || { n: 0, bet: 0, pay: 0 }; t.n += g[k].n || 0; t.bet += g[k].bet || 0; t.pay += g[k].pay || 0; }); });
    var ks = ['bj', 'rl', 'oe', 'shell', 'hilo', 'dice'].filter(function (k) { return T[k]; });
    if (!ks.length) return '<div class="pta-note" style="margin-top:8px">아직 카지노 기록이 없어요</div>';
    var tot = { n: 0, bet: 0, pay: 0 }; ks.forEach(function (k) { tot.n += T[k].n; tot.bet += T[k].bet; tot.pay += T[k].pay; });
    var row = function (ic, nm, t, b) { var net = t.bet - t.pay; return '<tr' + (b ? ' style="font-weight:800"' : '') + '><td>' + ic + ' ' + nm + '</td><td class="n">' + fmt(t.n) + '</td><td class="n">' + fmt(t.bet) + '</td><td class="n">' + fmt(t.pay) + '</td><td class="n ' + (net >= 0 ? 'pta-p' : 'pta-m') + '">' + (net > 0 ? '+' : '') + fmt(net) + '</td><td class="n">' + (t.bet ? pct(net / t.bet, 1) : '-') + '</td></tr>'; };
    return '<div class="pta-tw" style="margin-top:8px"><table class="pta-t"><tr><th>게임 (최근 30일)</th><th class="n">판 수</th><th class="n">베팅</th><th class="n">지급</th><th class="n">커뮤니티 수입</th><th class="n">실제 이익률</th></tr>' +
      ks.map(function (k) { return row(NM[k][0], NM[k][1], T[k]); }).join('') + (ks.length > 1 ? row('🏦', '합계', tot, 1) : '') + '</table></div>';
  }
  function line(days, f, col) {
    var W = 560, H = 170, pl = 46, pb = 24, pt = 12, vals = days.map(function (d) { return d[f]; });
    var mx = Math.max.apply(null, vals), mn = Math.min.apply(null, vals); if (mx === mn) { mx += 1; mn = Math.max(0, mn - 1); }
    var X = function (i) { return pl + i / (days.length - 1) * (W - pl - 10); }, Y = function (v) { return pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb); };
    var h = '';
    [mn, (mn + mx) / 2, mx].forEach(function (v) { h += '<line x1="' + pl + '" x2="' + (W - 10) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="rgba(255,255,255,.06)"/><text x="' + (pl - 5) + '" y="' + (Y(v) + 3) + '" fill="#6B7684" font-size="9" text-anchor="end">' + fmt(v) + '</text>'; });
    var p = vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join('');
    h += '<path d="' + p + 'L' + X(vals.length - 1) + ' ' + (H - pb) + 'L' + pl + ' ' + (H - pb) + 'Z" fill="' + col + '" opacity=".12"/><path d="' + p + '" fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round"/>';
    days.forEach(function (d, i) { h += '<circle cx="' + X(i) + '" cy="' + Y(vals[i]) + '" r="7" fill="transparent"><title>' + (+d.k.slice(4, 6)) + '/' + (+d.k.slice(6)) + ' · ' + fmt(vals[i]) + '</title></circle>'; if (i % 5 === 0 || i === days.length - 1) h += '<text x="' + X(i) + '" y="' + (H - 6) + '" fill="#6B7684" font-size="9" text-anchor="middle">' + (+d.k.slice(4, 6)) + '/' + (+d.k.slice(6)) + '</text>'; });
    h += '<circle cx="' + X(vals.length - 1) + '" cy="' + Y(vals[vals.length - 1]) + '" r="4" fill="' + col + '" stroke="#0E151D" stroke-width="2"/>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '">' + h + '</svg>';
  }
  function dist(W) {
    var B = [[0, 0, '0'], [1, 99, '1~99'], [100, 499, '100~499'], [500, 999, '500~999'], [1000, 4999, '1천~5천'], [5000, 19999, '5천~2만'], [20000, Infinity, '2만+']];
    var cnt = B.map(function (b) { return W.filter(function (w) { return w.bal >= b[0] && w.bal <= b[1]; }).length; });
    var Wd = 560, H = 170, pl = 30, pb = 26, pt = 10, mx = Math.max(1, Math.max.apply(null, cnt)), bw = (Wd - pl - 10) / B.length, h = '';
    cnt.forEach(function (c, i) { var hh = c / mx * (H - pt - pb), x = pl + i * bw + 6; h += '<rect x="' + x + '" y="' + (H - pb - hh) + '" width="' + (bw - 12) + '" height="' + hh + '" rx="3" fill="#FFD34D" opacity="' + (.45 + .55 * c / mx) + '"><title>' + B[i][2] + ' · ' + c + '명</title></rect><text x="' + (x + (bw - 12) / 2) + '" y="' + (H - pb - hh - 4) + '" fill="#E8EDF3" font-size="10" font-weight="700" text-anchor="middle">' + (c || '') + '</text><text x="' + (x + (bw - 12) / 2) + '" y="' + (H - 8) + '" fill="#8B95A3" font-size="9.5" text-anchor="middle">' + B[i][2] + '</text>'; });
    return '<svg viewBox="0 0 ' + Wd + ' ' + H + '">' + h + '</svg>';
  }

  // ── 화면 ──
  // 🧭 가이드 튜토리얼 켜기 / 끄기 (points-guide.js 를 처음 누를 때 불러와요)
  // 🧹 전부 초기화 (마스터만 · 서버도 마스터인지 · 확인 문구를 다시 확인해요)
  function rBtn() { return A.master ? '<button class="pta-b" onclick="ptBackups()" title="초기화 전에 저장된 백업 보기 · 원복 (마스터)">💾 백업 · 원복</button><button class="pta-b pta-rbtn" onclick="ptResetAll()" title="이 커뮤니티의 유저 자산을 모두 초기화해요 (마스터)">🧹 전부 초기화</button>' : ''; }
  // 💾 백업 목록 · ↩️ 원복 (마스터) — 백업은 비공개 GitHub 저장소에 있어요
  window.ptBackups = async function () {
    if (!A.master) return;
    var old = document.getElementById('pta-rs'); if (old) old.remove();
    var box = document.createElement('div'); box.id = 'pta-rs'; box.className = 'pta-rs';
    var draw = function (inner) { box.innerHTML = '<div class="pta-rs-b pta-bk" role="dialog" aria-modal="true" aria-labelledby="pta-bk-t"><h3 id="pta-bk-t">💾 자산 백업 · 원복</h3>' + inner + '<div class="pta-rs-f"><button class="pta-b" data-a="no">닫기</button></div></div>'; };
    var nm = function (n) { var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})_([\w-]+)\.json$/.exec(n); return m ? (+m[2]) + '월 ' + (+m[3]) + '일 ' + m[4] + ':' + m[5] + ':' + m[6] + ' · ' + (m[7] === 'reset' ? '🧹 전부 초기화 전' : m[7] === 'before-restore' ? '↩️ 원복 전' : m[7]) : n; };
    var kb = function (b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(b / 1024)) + 'KB'; };
    draw('<p>불러오는 중…</p>'); document.body.appendChild(box);
    var list = [];
    try {
      var j = await post({ op: 'backup-list' }); list = j.list || [];
      draw('<p>전부 초기화를 하면 먼저 비공개 GitHub 저장소(' + esc(j.repo || '') + ')에 자동으로 백업해요.<br>원복하면 지갑 · 보관함 · 구매 횟수 · 카지노 기록 · 내역 · 치장 · 이용 기간 · 시작 보너스 기록이 그 백업 시점으로 돌아가요.<br><b>원복 직전 상태도 자동으로 백업</b>해 둬서 원복도 되돌릴 수 있어요.</p>' +
        (list.length ? '<div class="pta-bk-l">' + list.map(function (f, i) { return '<div class="pta-bk-i"><span><b>' + esc(nm(f.name)) + '</b><small>' + esc(f.name) + ' · ' + kb(f.size || 0) + '</small></span><button class="pta-b" data-a="re" data-i="' + i + '">↩️ 원복</button></div>'; }).join('') + '</div>'
          : '<div class="pta-note">아직 저장된 백업이 없어요</div>'));
    } catch (e) { draw('<div class="pta-note">' + esc(e.message) + '</div>'); }
    box.onclick = async function (e) {
      if (e.target === box) { box.remove(); return; }
      var t = e.target.closest('button'); if (!t) return;
      if (t.dataset.a === 'no') { box.remove(); return; }
      if (t.dataset.a === 're') {
        var f = list[+t.dataset.i]; if (!f) return;
        if (!confirm('"' + nm(f.name) + '" 백업으로 원복할까요?\n\n지금 유저 자산(지갑 · 보관함 · 구매 횟수 · 카지노 기록 등)이 이 백업 내용으로 바뀌어요.\n지금 상태는 원복 직전에 자동으로 백업돼요.')) return;
        box.querySelectorAll('button').forEach(function (b) { b.disabled = true; }); t.textContent = '원복 중…';
        try { var r = await post({ op: 'backup-restore', name: f.name }); box.remove(); toast('↩️ 원복했어요 · 지갑 ' + (r.wallets || 0) + '개'); try { ptAdminOpen(); } catch (x) { location.reload(); } }
        catch (er) { toast(er.message); box.querySelectorAll('button').forEach(function (b) { b.disabled = false; }); t.textContent = '↩️ 원복'; }
      }
    };
  };
  window.ptResetAll = function () {
    if (!A.master) return;
    var old = document.getElementById('pta-rs'); if (old) old.remove();
    var W = '자산 초기화', box = document.createElement('div');
    box.id = 'pta-rs'; box.className = 'pta-rs';
    box.innerHTML = '<div class="pta-rs-b" role="dialog" aria-modal="true" aria-labelledby="pta-rs-t">' +
      '<div class="pta-rs-ic" aria-hidden="true">⚠️</div><h3 id="pta-rs-t">정말 자산 초기화 하시겠습니까?</h3>' +
      '<p>이 커뮤니티 유저들의 아래 자산이 모두 지워지고 <b>되돌릴 수 없어요.</b></p>' +
      '<ul><li>만들어진 지갑 · 잔액 · 지갑 업그레이드 레벨</li><li>보관함 아이템 · 구매 횟수</li><li>카지노 기록 · 포인트 내역 · 경제 통계</li><li>치장 아이템 · 이용 기간 상품 · 시작 보너스 받은 기록</li></ul>' +
      '<p class="keep">상품 · 분류 · 태그, 포인트 · 카지노 · 상점 · 지갑 업그레이드 설정, 권한, 설정 변경 기록은 그대로 남아요.</p>' +
      '<p class="keep">💾 초기화 직전에 비공개 GitHub 저장소에 자동으로 백업해요 · "백업 · 원복"에서 되돌릴 수 있어요 (백업에 실패하면 초기화하지 않아요)</p>' +
      '<label for="pta-rs-in">초기화를 하려면 "<b>' + W + '</b>"를 입력하세요.</label>' +
      '<input id="pta-rs-in" class="pta-in" autocomplete="off" placeholder="' + W + '">' +
      '<div class="pta-rs-f"><button class="pta-b" data-a="no">취소</button><button class="pta-b pta-rs-go" data-a="go" disabled>확인</button></div></div>';
    document.body.appendChild(box);
    var inp = box.querySelector('#pta-rs-in'), go = box.querySelector('.pta-rs-go');
    inp.oninput = function () { go.disabled = inp.value.trim() !== W; };
    inp.onkeydown = function (e) { if (e.key === 'Enter' && !go.disabled) go.click(); if (e.key === 'Escape') box.remove(); };
    box.onclick = async function (e) {
      if (e.target === box) { box.remove(); return; }
      var t = e.target.closest('button'); if (!t) return;
      if (t.dataset.a === 'no') { box.remove(); return; }
      if (t.dataset.a === 'go') {
        if (inp.value.trim() !== W) return;
        go.disabled = true; go.textContent = '초기화 중…'; inp.disabled = true;
        try {
          var j = await post({ op: 'reset-all', confirm: inp.value.trim() });
          box.remove(); toast('🧹 초기화했어요 · 지갑 ' + (j.wallets || 0) + '개 · 💾 백업 저장됨');
          try { await ptAdminOpen(); } catch (x) { location.reload(); }
        } catch (er) { toast(er.message); go.disabled = false; go.textContent = '확인'; inp.disabled = false; }
      }
    };
    setTimeout(function () { inp.focus(); }, 30);
  };
  function gBtn() { return '<button class="pta-b pta-gbtn' + (window.PT_GUIDE_ON ? ' on' : '') + '" onclick="ptGuideToggle()" aria-pressed="' + (window.PT_GUIDE_ON ? 'true' : 'false') + '" title="기능 설명 가이드">🧭 가이드' + (window.PT_GUIDE_ON ? ' 끄기' : '') + '</button>'; }
  window.ptGuideToggle = function () {
    if (window.ptGuide) return window.ptGuide.toggle();
    var sc = document.createElement('script'); sc.src = 'points-guide.js?v=1';
    sc.onload = function () { window.ptGuide && window.ptGuide.toggle(); };
    sc.onerror = function () { toast('가이드를 불러오지 못했어요. 새로고침해 주세요'); };
    document.head.appendChild(sc);
  };
  function render() {
    var ov = document.getElementById('pta-ov'); if (!ov) return;
    if (!A.d) { ov.innerHTML = '<div class="pta"><div class="pta-top"><h2>💰 ' + (window.PT_CNAME ? esc(window.PT_CNAME) + ' · ' : '') + '포인트 경제</h2><span class="sp"></span>' + gBtn() + rBtn() + '<button class="pta-b" onclick="ptAdminClose()">' + (window.PT_ADMIN_PAGE && (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches) ? '← 돌아가기' : '닫기') + '</button></div><div class="pta-note">' + (A.err ? esc(A.err) : '불러오는 중…') + '</div></div>'; return; }
    var tabsH = '<div class="pta-chips" style="gap:6px"><button class="' + (A.view === 'econ' ? 'on' : '') + '" onclick="ptAdminView(\'econ\')">📊 경제 · 로그</button><button class="' + (A.view === 'shop' ? 'on' : '') + '" onclick="ptAdminView(\'shop\')">🛍️ 상점 관리</button><button class="' + (A.view === 'match' ? 'on' : '') + '" onclick="ptAdminView(\'match\')">⚔️ 매치 보상 관리</button><button class="' + (A.view === 'casino' ? 'on' : '') + '" onclick="ptAdminView(\'casino\')">🎰 카지노</button><button class="' + (A.view === 'wup' ? 'on' : '') + '" onclick="ptAdminView(\'wup\')">👛 지갑 업그레이드</button></div>';
    if (A.view === 'match') {
      ov.innerHTML = '<div class="pta"><div class="pta-top"><h2>💰 ' + (window.PT_CNAME ? esc(window.PT_CNAME) + ' · ' : '') + '포인트 경제 <em>' + esc(A.cfg.name) + ' (' + esc(A.cfg.unit) + ')</em></h2><span class="sp"></span>' + gBtn() + rBtn() + '<button class="pta-b" onclick="ptAdminClose()">' + (window.PT_ADMIN_PAGE && (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches) ? '← 돌아가기' : '닫기') + '</button></div>' + tabsH + '<div id="pta-match"></div></div>';
      mmOpen();
      return;
    }
    if (A.view === 'casino') {
      ov.innerHTML = '<div class="pta"><div class="pta-top"><h2>💰 ' + (window.PT_CNAME ? esc(window.PT_CNAME) + ' · ' : '') + '포인트 경제 <em>' + esc(A.cfg.name) + ' (' + esc(A.cfg.unit) + ')</em></h2><span class="sp"></span>' + gBtn() + rBtn() + '<button class="pta-b" onclick="ptAdminClose()">' + (window.PT_ADMIN_PAGE && (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches) ? '← 돌아가기' : '닫기') + '</button></div>' + tabsH + '<div id="pta-casino"></div></div>';
      var cel = document.getElementById('pta-casino');
      needCasino(function () { window.ptCasinoAdmin(cel, { post: post, toast: toast, unit: A.cfg.unit }); });
      return;
    }
    if (A.view === 'wup') {
      ov.innerHTML = '<div class="pta"><div class="pta-top"><h2>💰 ' + (window.PT_CNAME ? esc(window.PT_CNAME) + ' · ' : '') + '포인트 경제 <em>' + esc(A.cfg.name) + ' (' + esc(A.cfg.unit) + ')</em></h2><span class="sp"></span>' + gBtn() + rBtn() + '<button class="pta-b" onclick="ptAdminClose()">' + (window.PT_ADMIN_PAGE && (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches) ? '← 돌아가기' : '닫기') + '</button></div>' + tabsH + '<div id="pta-wup"></div></div>';
      var wel = document.getElementById('pta-wup');
      needWup(function () { window.ptWupAdmin(wel, { post: post, toast: toast, unit: A.cfg.unit, canEdit: !!(A.master || A.mgr), wallets: A.d.wallets }); });
      return;
    }
    if (A.view === 'shop') {
      ov.innerHTML = '<div class="pta"><div class="pta-top"><h2>💰 ' + (window.PT_CNAME ? esc(window.PT_CNAME) + ' · ' : '') + '포인트 경제 <em>' + esc(A.cfg.name) + ' (' + esc(A.cfg.unit) + ')</em></h2><span class="sp"></span>' + gBtn() + rBtn() + '<button class="pta-b" onclick="ptAdminClose()">' + (window.PT_ADMIN_PAGE && (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches) ? '← 돌아가기' : '닫기') + '</button></div>' + tabsH + '<div id="pta-shop"></div></div>';
      var el = document.getElementById('pta-shop');
      needShop(function () { window.ptShopAdmin(el, A.cid); });
      return;
    }
    var c = calc(), cfg = A.cfg, u = esc(cfg.unit);
    var kpi = [
      ['유통량', fmt(c.S) + ' ' + u, '30일 전 ' + fmt(c.S0) + (c.S0 ? ' · ' + (c.S >= c.S0 ? '<span class="up">+' : '<span class="dn">') + pct(c.net30, 1) + '</span>' : '')],
      ['지갑', fmt(c.n) + '개', '잔액 있는 지갑 ' + c.holders + ' · 7일 활성 ' + c.act7],
      ['30일 발행', '<span class="up">+' + fmt(c.m30) + '</span>', '최근 7일 +' + fmt(c.m7) + ' · 출석 ' + fmt(c.a30) + '회' + (c.mt30 ? ' · 내전 보상 ' + fmt(c.mt30) : '')],
      ['30일 소각 · 회수', '<span class="dn">-' + fmt(c.b30) + '</span>', '최근 7일 -' + fmt(c.b7) + ' · 그중 상점 ' + fmt(c.sh30)],
      ['30일 송금량', fmt(c.v30) + ' ' + u, '거래 ' + fmt(c.t30) + '건 · 7일 ' + fmt(c.v7)],
      ['유통 속도 (30일 회전율)', c.vel.toFixed(2) + '회', '송금량 ÷ 평균 유통량'],
      ['분배 (지니계수)', c.gini.toFixed(2), '0 고름 ↔ 1 쏠림 · 상위 10% ' + pct(c.top10, 0)],
      ['중간값 잔액', fmt(c.med) + ' ' + u, '평균 ' + fmt(c.n ? c.S / c.n : 0)]
    ];
    var top = A.d.wallets.slice().sort(function (a, b) { return b.bal - a.bal; }).slice(0, 10);
    var h = '<div class="pta"><div class="pta-top"><h2>💰 ' + (window.PT_CNAME ? esc(window.PT_CNAME) + ' · ' : '') + '포인트 경제 <em>' + esc(cfg.name) + ' (' + u + ')</em></h2><span class="pta-note">' + new Date(A.d.at).toLocaleString('ko-KR') + ' 기준 · 5분 캐시</span><span class="sp"></span><button class="pta-b" onclick="ptAdminReload()">↻ 새로고침</button>' + gBtn() + rBtn() + '<button class="pta-b" onclick="ptAdminClose()">' + (window.PT_ADMIN_PAGE && (/Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches) ? '← 돌아가기' : '닫기') + '</button></div>' +
      tabsH + '<div class="pta-kpi">' + kpi.map(function (k) { return '<div class="pta-k"><small>' + k[0] + '</small><b>' + k[1] + '</b><span>' + k[2] + '</span></div>'; }).join('') + '</div>' +
      '<div class="pta-c"><h3>🧭 경제 진단 · 조언</h3><p>최근 30일 발행 · 소각 · 송금 · 분배를 보고 자동으로 판단해요</p><div class="pta-adv">' + advice(c).map(function (a) { return '<div class="pta-a ' + a[0] + '"><i>' + a[1] + '</i><div><b>' + esc(a[2]) + '</b>' + esc(a[3]) + '</div></div>'; }).join('') + '</div></div>' +
      '<div class="pta-g">' +
        '<div class="pta-c"><h3>발행 · 소각 (최근 30일)</h3><p>위: 새로 생긴 화폐(지급 · 출석) / 아래: 사라진 화폐(회수 · 수수료)</p>' + barMirror(c.days) + '<div class="pta-lg"><span><i style="background:#5BE38B"></i>발행</span><span><i style="background:#FF6B6B"></i>소각 · 회수</span></div></div>' +
        '<div class="pta-c"><h3>유통량 변화 (최근 30일)</h3><p>하루가 끝날 때 전체 지갑 잔액 합계</p>' + line(c.days, 'sup', '#FFD34D') + '</div>' +
        '<div class="pta-c"><h3>송금량 (최근 30일)</h3><p>회원끼리 오간 금액 (수수료 제외)</p>' + line(c.days, 'vol', '#5AB0FF') + '</div>' +
        '<div class="pta-c"><h3>잔액 분포</h3><p>지갑을 잔액 구간별로 센 것</p>' + dist(A.d.wallets) + '</div>' +
      '</div>' +
      (function () {
        var cz30 = c.days.reduce(function (s, d) { return s + d.cz; }, 0), cz7 = c.days.slice(-7).reduce(function (s, d) { return s + d.cz; }, 0);
        var cd = c.days.map(function (d, i) { return { k: d.k, czc: c.days.slice(0, i + 1).reduce(function (s, x) { return s + x.cz; }, 0) }; });
        return '<div class="pta-c"><h3>🎰 카지노 수입 (최근 30일)</h3><p>유저가 잃은 금액 − 딴 금액 = 커뮤니티 수입 · 카지노 결과는 발행 · 소각 그래프에도 함께 들어가요</p>' +
          '<div class="pta-csv-sum" style="margin-bottom:6px"><span class="' + (cz30 >= 0 ? 'ok' : '') + '">30일 ' + (cz30 > 0 ? '+' : '') + fmt(cz30) + ' ' + u + '</span><span>7일 ' + (cz7 > 0 ? '+' : '') + fmt(cz7) + ' ' + u + '</span><span>오늘 ' + (c.days[c.days.length - 1].cz > 0 ? '+' : '') + fmt(c.days[c.days.length - 1].cz) + ' ' + u + '</span></div>' +
          '<div class="pta-g" style="margin-top:4px;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px"><div><div class="pta-sec-h">하루 수입 <small>금색 이득 · 빨강 손해</small></div>' + czChart(c.days) + '</div>' +
          '<div><div class="pta-sec-h">누적 수입 <small>30일 전부터 쌓인 합계</small></div>' + line(cd, 'czc', '#B98CFF') + '</div></div>' + czGames() + '</div>';
      })() +
      '<div class="pta-c"><h3>🏦 많이 가진 지갑 TOP 10</h3><div class="pta-tw"><table class="pta-t"><tr><th>#</th><th>소환사</th><th>디스코드</th><th class="n">잔액</th><th class="n">비중</th><th class="n">받은 합계</th><th class="n">쓴 합계</th><th class="n">거래</th><th>마지막 거래</th></tr>' +
        (top.length ? top.map(function (w, i) { return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(w.ln) + '</b>' + frzB(w) + '</td><td class="pta-dim">' + esc(w.dn) + '</td><td class="n"><b>' + fmt(w.bal) + '</b></td><td class="n">' + (c.S ? pct(w.bal / c.S, 1) : '-') + '</td><td class="n pta-p">' + fmt(w.inS) + '</td><td class="n pta-m">' + fmt(w.outS) + '</td><td class="n">' + w.n + '</td><td class="pta-dim">' + (w.lastTx ? new Date(w.lastTx).toLocaleDateString('ko-KR') : '-') + '</td></tr>'; }).join('') : '<tr><td colspan="9" class="pta-dim">지갑이 없어요</td></tr>') + '</table></div></div>' +
      (A.master || A.mgr ? masterHtml() : '<div class="pta-note">🔒 일반 관리자는 조회만 할 수 있어요. 지급 · 회수와 설정은 마스터 관리자나 마스터에게 포인트 경제 권한을 받은 관리자만 할 수 있어요.</div>') +
      csvHtml() +
      swHtml() +
      (A.master ? permHtml() : '') +
      logHtml() + '</div>';
    ov.innerHTML = h;
  }
  // 🎙️ 음성방 보상 설정 (룽봇 음성 기록 프로그램이 6시간마다 상주 기록을 보내요)
  function vcRw(cfg) {
    var v = cfg.vc || { on: false, min: 10, amt: 0, cap: 0 }, L = A.vcLast;
    var last = L ? '마지막 기록 수신: ' + (+L.w.slice(4, 6)) + '/' + (+L.w.slice(6, 8)) + ' ' + (+L.w.slice(8, 10)) + '~' + (+L.w.slice(8, 10) + 6) + '시 구간 · ' + (L.n || 0) + '명' + (L.off ? ' (꺼져 있어서 지급 안 함)' : ' · ' + (L.paid || 0) + '명 지급') : '아직 받은 기록이 없어요 · 룽봇 음성 기록 프로그램이 켜져 있어야 해요';
    var on = !!v.on;
    return '<div class="pta-rw' + (on ? ' on' : '') + '"><div class="pta-rw-h"><b>🎙️ 음성방 보상</b><span class="pta-rw-st">' + (on ? '켜짐' : '꺼짐') + '</span></div>' +
      '<div class="pta-f"><label>사용<select id="pta-von" onchange="this.closest(\'.pta-rw\').classList.toggle(\'on\', this.value===\'1\');this.closest(\'.pta-rw\').querySelector(\'.pta-rw-st\').textContent=this.value===\'1\'?\'켜짐\':\'꺼짐\'"><option value="0">끄기</option><option value="1"' + (on ? ' selected' : '') + '>켜기</option></select></label>' +
      '<label>몇 분마다<input id="pta-vmin" type="number" min="1" max="360" value="' + (v.min || 10) + '"></label>' +
      '<label>그때마다 금액<input id="pta-vamt" type="number" min="0" value="' + (v.amt || 0) + '"></label>' +
      '<label>하루 최대 <small>(0 = 없음)</small><input id="pta-vcap" type="number" min="0" value="' + (v.cap || 0) + '"></label></div>' +
      '<div class="pta-rw-d">디스코드 음성방에 있던 시간만큼 6시간마다(0 · 6 · 12 · 18시 구간) 한꺼번에 줘요 · 헤드셋 음소거 중이거나 혼자 있던 시간은 빼요 · 남는 분은 다음 구간으로 이어서 세요 · 하루 최대는 그 구간이 시작한 날 기준 · 디스코드 지갑이 없으면 안 줘요' +
      '<br>📡 ' + esc(last) + '</div></div>';
  }
  function masterHtml() {
    var cfg = A.cfg;
    var who = A.master ? '마스터' : '포인트 경제 권한', lock = A.master ? '' : ' disabled title="화폐 이름 · 단위는 마스터만 바꿀 수 있어요"';
    var mt = cfg.match || {};
    // 보상 항목 하나 (켜기/끄기 + 금액 칸들 + 설명) — 보상 종류가 늘면 여기에 한 줄씩 추가
    var rw = function (icon, title, onId, on, fields, desc) {
      return '<div class="pta-rw' + (on ? ' on' : '') + '"><div class="pta-rw-h"><b>' + icon + ' ' + title + '</b><span class="pta-rw-st">' + (on ? '켜짐' : '꺼짐') + '</span></div>' +
        '<div class="pta-f"><label>사용<select id="' + onId + '" onchange="this.closest(\'.pta-rw\').classList.toggle(\'on\', this.value===\'1\');this.closest(\'.pta-rw\').querySelector(\'.pta-rw-st\').textContent=this.value===\'1\'?\'켜짐\':\'꺼짐\'"><option value="0">끄기</option><option value="1"' + (on ? ' selected' : '') + '>켜기</option></select></label>' + fields + '</div>' +
        (desc ? '<div class="pta-rw-d">' + desc + '</div>' : '') + '</div>';
    };
    return '<div class="pta-c"><h3>⚙️ 화폐 설정 (' + who + ')</h3><p>바꾸면 바로 적용되고 로그에 남아요' + (A.master ? '' : ' · 화폐 이름 · 단위는 마스터만 바꿀 수 있어요') + '</p>' +
      '<div class="pta-sec"><div class="pta-sec-h">💱 화폐</div><div class="pta-f">' +
        '<label>화폐 이름<input id="pta-name" maxlength="20" value="' + esc(cfg.name) + '"' + lock + '></label>' +
        '<label>화폐 단위<input id="pta-unit" maxlength="8" value="' + esc(cfg.unit) + '"' + lock + '></label>' +
        '<label>유저 간 송금<select id="pta-son"><option value="1">켜기</option><option value="0"' + (cfg.sendOn === false ? ' selected' : '') + '>끄기</option></select></label>' +
        '<label>송금 수수료 % (소각)<input id="pta-fee" type="number" min="0" max="50" step="0.5" value="' + cfg.feePct + '"></label></div>' +
        '<div class="pta-rw-d">유저 간 송금을 끄면 지갑의 💸 보내기가 막혀요 · 관리자 지급 · 회수 · 보상 · 상점은 그대로예요</div></div>' +
      '<div class="pta-sec"><div class="pta-sec-h">🎁 보상 <small>새로 화폐를 만들어 주는 방법이에요 · 많이 켤수록 유통량이 빨리 늘어요</small></div><div class="pta-rws">' +
        rw('📅', '출석 보상', 'pta-aon', !!cfg.attend.on,
          '<label>하루 1번 금액<input id="pta-aamt" type="number" min="0" value="' + cfg.attend.amt + '"></label>',
          '지갑에서 출석 버튼을 누르면 하루에 한 번 받아요') +
        rw('⚔️', '내전 보상', 'pta-mon', !!mt.on,
          '<label>이긴 판마다<input id="pta-mwin" type="number" min="0" value="' + (mt.win || 0) + '"></label>' +
          '<label>진 판마다<input id="pta-mlose" type="number" min="0" value="' + (mt.lose || 0) + '"></label>' +
          '<label>🎙️ 진행자 · 판마다<input id="pta-mhost" type="number" min="0" value="' + (mt.host || 0) + '"></label>',
          '5단계에서 결과(승자)가 정해진 판마다 줘요 · 3판이면 3판만큼 · 부계정으로 뛴 판은 엮인 본계정 지갑으로 · 지갑이 없으면 안 줘요 · 결과를 고치면 차이만큼 바로잡아요 · 금액은 그 내전에서 처음 줄 때의 설정으로 고정돼요' +
          '<br>🎙️ 진행자 보상: 내전 목록 → 진행자 관리에 등록되고 디스코드가 연결된 진행자만 받아요 · 진행자가 여러 명이면 각자 전부 받아요 · 진행자의 디스코드 지갑으로 들어가요') +
        vcRw(cfg) +
        '<div class="pta-rw' + (+((cfg.jury || {}).amt) > 0 ? ' on' : '') + '"><div class="pta-rw-h"><b>🧑‍⚖️ 임시티어부 활동 보상</b><span class="pta-rw-st">' + (+((cfg.jury || {}).amt) > 0 ? '켜짐' : '꺼짐') + '</span></div>' +
          '<div class="pta-f"><label>의견 1건마다 <small>(0 = 안 줌)</small><input id="pta-jamt" type="number" min="0" value="' + (+((cfg.jury || {}).amt) || 0) + '"></label></div>' +
          '<div class="pta-rw-d">임시티어부 토의가 마감될 때 그 토의에 의견을 낸 배심원마다 한 번 줘요 · 배심원의 디스코드 지갑으로 들어가요 · 지갑이 없으면 안 줘요 · 기본 0 (안 줌)</div></div>' +
        (function () { var sb = cfg.stb || {}; return rw('🎁', '시작 자금', 'pta-sbon', !!sb.on,
          '<label>내전 몇 판마다<input id="pta-sbper" type="number" min="1" max="1000" value="' + (sb.per || 10) + '"></label>' +
          '<label>얼마씩<input id="pta-sbamt" type="number" min="0" value="' + (sb.amt || 0) + '"></label>',
          '지갑을 <b>처음 만들 때</b> 한 번 받아요 · 판수는 전적 페이지의 이 커뮤니티 내전 판수예요 (본계정 + 등록된 부계정 합) · 예) 10판마다 100 → 47판이면 400<br>디스코드 계정마다 한 번만 · 켜기 전에 만든 지갑은 받지 않아요'+' · 지갑 업그레이드를 쓰면 Lv.1 최대 보유 금액까지만 들어가요'); })() +
      '</div></div>' +
      '<div class="pta-sec"><div class="pta-sec-h">💸 사용처 <small>유저가 화폐를 쓰는 곳이에요 · 쓴 화폐는 소각돼요</small></div><div class="pta-f">' +
        '<label>🎮 자율 내전 개설 비용<input id="pta-amfee" type="number" min="0" step="10" placeholder="0" value="' + (+cfg.amFee > 0 ? +cfg.amFee : '') + '"></label></div>' +
        '<div class="pta-rw-d">일반 유저가 디스코드에서 자율 내전을 열 때마다 지갑에서 빠져요 · 0이면 무료 · 열기 전에 금액과 잔액을 먼저 보여 주고, 지갑이 없으면 만들 수 있게, 모자라면 열 수 없다고 알려 줘요</div></div>' +
      alertHtml() +
      '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="pta-b pri" onclick="ptAdminCfg()" style="min-width:160px">설정 저장</button></div></div>' +
      '<div class="pta-c"><h3>🎁 지급 · ↩️ 회수 (' + who + ')</h3><p>여러 명을 골라 한 번에 할 수 있어요 · 회수는 그 사람 잔액까지만 · 사유는 로그에 남아요</p>' +
      '<input class="pta-in" style="width:100%" placeholder="지갑 주인 검색 (소환사 · 디스코드 이름)" oninput="ptAdminFind(this.value)"><div class="pta-sug" id="pta-sug"></div>' +
      '<div class="pta-sel">' + A.sel.map(function (d) { var w = A.d.wallets.find(function (x) { return x.did === d; }); return '<span>' + esc(w ? w.ln : d) + (w && w.frz ? ' 🔒' : '') + '<button onclick="ptAdminUnsel(\'' + d + '\')">✕</button></span>'; }).join('') + (A.sel.length ? '' : '<span class="pta-dim" style="background:none;border:0">아직 고른 사람이 없어요</span>') + '</div>' +
      '<div class="pta-f"><label>금액<input id="pta-amt" type="number" min="1"></label><label style="grid-column:span 2">사유 (필수)<input id="pta-memo" maxlength="80" placeholder="예: 12월 내전 MVP 보상"></label>' +
      '<button class="pta-b pri" onclick="ptAdminGrant(\'grant\')">🎁 지급</button><button class="pta-b dn" onclick="ptAdminGrant(\'revoke\')">↩️ 회수</button></div></div>' +
      frzHtml(who);
  }
  // ══ 🔒 거래 정지 (마스터 + 포인트 경제 권한) — 정지된 지갑은 받는 화폐 · 나가는 화폐가 모두 막혀요 ══
  function frzHtml(who) {
    var u = esc(A.cfg.unit), F = A.d.wallets.filter(function (w) { return w.frz; }).sort(function (a, b) { return (b.frz.t || 0) - (a.frz.t || 0); });
    var pk = A.fz && A.d.wallets.find(function (w) { return w.did === A.fz; });
    return '<div class="pta-c"><h3>🔒 거래 정지 (' + who + ')</h3><p>정지된 지갑은 들어오는 화폐와 나가는 화폐가 모두 막혀요 · 송금 주고받기 · 출석 · 내전 보상 · 상점 구매 · 환불 · 관리자 지급 · 회수 · CSV 반영까지 전부예요 · 잔액은 그대로 남아요 · 사유는 로그에만 남고 본인 지갑에는 안 보여요</p>' +
      '<input class="pta-in" style="width:100%" placeholder="정지할 지갑 주인 검색 (소환사 · 디스코드 이름)" oninput="ptFrzFind(this.value)"><div class="pta-sug" id="pta-fsug"></div>' +
      (pk ? '<div class="pta-fz-pick"><b>' + esc(pk.ln) + '</b><span class="pta-dim">' + (pk.sw ? '🎮 소환사 지갑' : '@' + esc(pk.dn)) + ' · 잔액 ' + fmt(pk.bal) + ' ' + u + '</span>' + frzB(pk) + '<button class="pta-b" style="margin-left:auto;height:26px" onclick="ptFrzPick(\'\')">✕</button></div>' : '<div class="pta-sel"><span class="pta-dim" style="background:none;border:0">아직 고른 지갑이 없어요</span></div>') +
      '<div class="pta-f"><label style="grid-column:span 2">정지 사유 (필수)<input id="pta-fmemo" maxlength="80" placeholder="예: 부계정으로 출석 보상 반복 수령 조사 중"></label>' +
      '<button class="pta-b dn" onclick="ptFrz(\'' + (pk ? pk.did : '') + '\',true)"' + (pk && !pk.frz ? '' : ' disabled') + '>🔒 거래 정지</button></div>' +
      '<h3 style="margin-top:14px;font-size:13px">정지된 지갑 ' + F.length + '개</h3>' +
      (F.length ? '<div class="pta-tw"><table class="pta-t"><tr><th>소환사</th><th>디스코드</th><th class="n">잔액</th><th>정지한 때</th><th>처리</th><th>사유</th><th></th></tr>' + F.map(function (w) {
        return '<tr><td><b>' + esc(w.ln) + '</b></td><td class="pta-dim">' + (w.sw ? '🎮 소환사 지갑' : esc(w.dn)) + '</td><td class="n">' + fmt(w.bal) + '</td><td class="pta-dim">' + (w.frz.t ? new Date(w.frz.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-') + '</td><td>' + esc(w.frz.by || '-') + '</td><td>' + esc(w.frz.m || '') + '</td>' +
          '<td><button class="pta-b pri" style="height:28px" onclick="ptFrz(\'' + w.did + '\',false)">🔓 정지 풀기</button></td></tr>';
      }).join('') + '</table></div>' : '<div class="pta-dim" style="font-size:12px">정지된 지갑이 없어요</div>') + '</div>';
  }
  // ══ ⚔️ 매치 보상 관리 (마스터 + 포인트 경제 권한) ══
  //   수동 매치 입력 → 참가자별 지갑 확인 · 지갑 없는 사람 처리 방법 고르기 → 결과 처리 (지갑 처리는 1명씩 나눠 요청 → 마지막에 한 번에 지급)
  var MM = { list: null, logs: null, on: null, cfg: null, snap: null, ch: {}, win: 0, lose: 0, busy: false, prog: '', focus: '', err: '', logN: 50 };
  var HOW = { discord: ['✓ 디스코드 지갑', 'ok'], sub: ['✓ 부계정 → 본계 지갑', 'ok'], sw: ['✓ 소환사 지갑', 'ok'], alias: ['✓ 본계 지갑 연결됨', 'ok'] };
  var ACT = [['create', '지갑 생성'], ['alias', '부계-본계지갑연동'], ['aliasNew', '부계-본계지갑생성'], ['skip', '지급 X']];
  async function mmOpen() {
    if (!(A.master || A.mgr)) { mmBox('<div class="pta-c"><div class="pta-note">🔒 매치 보상 관리는 마스터 관리자와 포인트 경제 권한을 받은 관리자만 쓸 수 있어요</div></div>'); return; }
    if (MM.list === null || Date.now() - (MM.at || 0) > 30000) { if (MM.list === null) mmBox('<div class="pta-c"><div class="pta-note">불러오는 중…</div></div>'); await mmLoadList(); MM.at = Date.now(); }
    mmDraw();
  }
  async function mmLoadList() {
    try { var j = await post({ op: 'mm-list' }); MM.list = j.mm || []; MM.logs = j.logs || []; MM.on = !!j.on; MM.cfg = j.cfg || {}; }
    catch (e) { MM.list = []; MM.logs = []; MM.err = e.message; }
  }
  function mmBox(h) { var el = document.getElementById('pta-match'); if (el) el.innerHTML = h; return el; }
  // 딥롤 링크 · 매치 ID 아무거나 → KR_숫자
  function mmCode(v) {
    v = String(v || '').trim(); if (!v) return '';
    var m = v.match(/([A-Za-z]{2,4}\d?_\d{5,20})\s*\/?\s*(?:[?#].*)?$/) || v.match(/([A-Za-z]{2,4}\d?_\d{5,20})/);
    if (m) return m[1].toUpperCase();
    if (/^\d{5,20}$/.test(v)) return 'KR_' + v;
    return '';
  }
  function mmDraw() {
    var u = esc(A.cfg.unit), on = !!(A.cfg.match && A.cfg.match.on);
    if (!on) {
      mmBox('<div class="pta-c pta-mm-off"><div class="pta-mm-blur">' + mmInner(true) + '</div><div class="pta-mm-cover"><div>⚔️</div><b>내전 보상 설정을 on 해주세요</b><span>📊 경제 · 로그 › ⚙️ 화폐 설정 › 🎁 보상에서 내전 보상을 켜면 쓸 수 있어요</span><button class="pta-b pri" onclick="ptAdminView(\'econ\')">설정하러 가기</button></div></div>');
      return;
    }
    mmBox(mmInner(false));
    if (MM.focus) { var row = document.getElementById('pta-mm-' + MM.focus); if (row) { row.scrollIntoView({ behavior: 'smooth', block: 'center' }); row.classList.add('pta-mm-hl'); setTimeout(function () { row.classList.remove('pta-mm-hl'); }, 2600); } MM.focus = ''; }
  }
  function mmInner(dummy) {
    var u = esc(A.cfg.unit);
    var h = '<div class="pta-c"><h3>➕ 수동 매치 입력</h3><p>내전 결과로 자동 보상되지 않은 게임을 매치 ID로 불러와 보상해요 · 딥롤 매치 링크를 붙여 넣어도 매치 ID만 잘라서 써요</p>' +
      '<div class="pta-csv-row"><input class="pta-in" id="pta-mmq" style="flex:1;min-width:260px" placeholder="KR_8492853400 또는 https://www.deeplol.gg/summoner/kr/…/matches/KR_8492853400" value="' + esc(MM.q || '') + '" oninput="ptMmPaste(this)" onkeydown="if(event.key===\'Enter\')ptMmLoad()"' + (dummy ? ' disabled' : '') + '>' +
      '<button class="pta-b pri" onclick="ptMmLoad()"' + (dummy || MM.busy ? ' disabled' : '') + '>매치 불러오기</button></div>' +
      (MM.err ? '<div class="pta-mm-err">' + esc(MM.err) + '</div>' : '') + '</div>';
    if (MM.snap && !dummy) h += mmSnapHtml();
    // 수동 매치 기록
    var L = MM.list || [];
    h += '<div class="pta-c"><h3>📋 수동으로 등록한 매치 <small class="pta-dim" style="font-weight:500">' + L.length + '개</small></h3>' +
      (L.length ? '<div class="pta-tw"><table class="pta-t"><tr><th>매치 ID</th><th>게임 시각</th><th>등록</th><th class="n">이긴 팀</th><th class="n">진 팀</th><th class="n">지급 인원</th><th class="n">합계</th><th></th></tr>' + L.map(function (m) {
        return '<tr id="pta-mm-' + esc(m.code) + '"><td><b>' + esc(m.code) + '</b>' + (m.st !== 'done' ? ' <span class="pta-m">(' + esc(m.st || '') + ')</span>' : '') + '</td><td class="pta-dim">' + (m.start ? new Date(m.start).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-') + '</td>' +
          '<td class="pta-dim">' + esc(m.by || '') + ' · ' + (m.at ? new Date(m.at).toLocaleDateString('ko-KR') : '') + '</td><td class="n">' + fmt(m.win) + '</td><td class="n">' + fmt(m.lose) + '</td><td class="n">' + (m.paid || 0) + '/' + ((m.rows || []).length || 10) + '</td><td class="n"><b class="pta-p">+' + fmt(m.total) + '</b></td>' +
          '<td><button class="pta-b" onclick="ptMmDetail(\'' + esc(m.code) + '\')">명단</button> ' + (dlLink(m.code, (m.rows || [])[0]) ? '<a class="pta-b" style="text-decoration:none;display:inline-flex;align-items:center" target="_blank" rel="noopener" href="' + esc(dlLink(m.code, (m.rows || [])[0])) + '">딥롤</a>' : '') + '</td></tr>' +
          (MM.open === m.code ? '<tr><td colspan="8" style="background:rgba(255,255,255,.02)">' + (m.rows || []).map(function (x) { return '<span class="pta-mm-chip ' + (x.win ? 'w' : 'l') + '">' + (x.win ? '승 ' : '패 ') + esc(x.name) + '#' + esc(x.tag) + ' · ' + (x.wid ? '+' + fmt(x.amt) : '지급 X') + '</span>'; }).join('') + '</td></tr>' : '');
      }).join('') + '</table></div>' : '<div class="pta-note">아직 수동으로 등록한 매치가 없어요</div>') + '</div>';
    // 매치 보상 로그
    var G = MM.logs || [];
    h += '<div class="pta-c"><h3>📜 내전 매치 보상 로그</h3><p>내전 결과(자동) · 수동 매치로 지급된 보상이에요</p>' +
      (G.length ? '<div class="pta-tw"><table class="pta-t"><tr><th>시각</th><th>구분</th><th>받은 지갑</th><th class="n">금액</th><th>처리</th><th>내용</th></tr>' + G.slice(0, MM.logN).map(function (x) {
        var plus = !!x.to;
        return '<tr' + (x.big ? ' class="pta-big"' : '') + '><td class="pta-dim">' + new Date(x.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</td><td>' + (x.src === 'manual' ? '✍️ 수동' : '⚔️ 내전') + '</td><td><b>' + esc(x.tn || x.fn || '') + '</b></td>' +
          '<td class="n"><b class="' + (plus ? 'pta-p' : 'pta-m') + '">' + (plus ? '+' : '-') + fmt(x.a) + ' ' + u + '</b></td><td class="pta-dim">' + esc(x.by || '자동') + '</td><td>' + (x.code ? '<a class="pta-mm-lk" href="javascript:void 0" onclick="ptMmFocus(\'' + esc(x.code) + '\')">' + esc(x.m || '') + '</a>' : esc(x.m || '')) + '</td></tr>';
      }).join('') + '</table></div>' + (G.length > MM.logN ? '<button class="pta-b pta-more" onclick="ptMmMoreLog()">더보기 (' + (G.length - MM.logN) + '개 더) ▾</button>' : '') : '<div class="pta-note">아직 매치 보상 기록이 없어요</div>') + '</div>';
    return h;
  }
  function mmSnapHtml() {
    var S = MM.snap, u = esc(A.cfg.unit), ps = S.ps || [];
    var need = ps.filter(function (p, i) { return !p.wid && !mmReady(i); }).length;
    var team = function (win) {
      var L = ps.map(function (p, i) { return [p, i]; }).filter(function (x) { return !!x[0].win === win; });
      return '<div class="pta-mm-team ' + (win ? 'w' : 'l') + '"><div class="pta-mm-th">' + (win ? '🏆 이긴 팀' : '💧 진 팀') + ' <span>' + L.length + '명 · 1명당 <b>' + fmt(win ? MM.win : MM.lose) + ' ' + u + '</b></span></div>' + L.map(function (x) { return mmRow(x[0], x[1]); }).join('') + '</div>';
    };
    return '<div class="pta-c pta-mm-snap"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><h3 style="margin:0;flex:1">⚔️ ' + esc(S.code) + ' <small class="pta-dim" style="font-weight:500">' + (S.start ? new Date(S.start).toLocaleString('ko-KR') : '') + (S.dur ? ' · ' + Math.floor(S.dur / 60) + '분' : '') + '</small></h3>' +
      (dlLink(S.code, (S.ps || [])[0]) ? '<a class="pta-b" style="text-decoration:none;display:inline-flex;align-items:center" target="_blank" rel="noopener" href="' + esc(dlLink(S.code, (S.ps || [])[0])) + '">딥롤에서 보기</a>' : '') + '<button class="pta-b" onclick="ptMmCancel()">취소</button></div>' +
      '<div class="pta-f" style="margin-top:10px;max-width:520px"><label>🏆 이긴 팀 1명당<input id="pta-mmw" type="number" min="0" value="' + MM.win + '" oninput="ptMmAmt()"></label><label>💧 진 팀 1명당<input id="pta-mml" type="number" min="0" value="' + MM.lose + '" oninput="ptMmAmt()"></label></div>' +
      '<div class="pta-mm-teams">' + team(true) + team(false) + '</div>' +
      '<div class="pta-mm-foot"><span id="pta-mm-need">' + (need ? '⚠️ 지갑 처리를 정해야 하는 사람 <b>' + need + '명</b>' : '✓ 모두 정해졌어요') + '</span><span class="pta-dim" id="pta-mm-prog">' + esc(MM.prog) + '</span>' +
      '<button class="pta-b pri" id="pta-mm-go" onclick="ptMmApply()"' + (need || MM.busy ? ' disabled' : '') + ' style="min-width:160px">' + (MM.busy ? '처리하는 중…' : '결과 처리 · 지급') + '</button></div></div>';
  }
  function mmReady(i) { var c = MM.ch[i]; return !!(c && c.act && (c.act !== 'alias' || c.wid) && (c.act !== 'aliasNew' || /.+#.+/.test(c.main || ''))); }
  function mmRow(p, i) {
    var st = p.wid ? HOW[p.how] || ['✓ 지갑 있음', 'ok'] : ['✗ 지갑 없음', 'no'], c = MM.ch[i] || {};
    var h = '<div class="pta-mm-p' + (p.wid ? '' : mmReady(i) ? ' set' : ' need') + '"><div class="pta-mm-pn"><b>' + esc(p.name) + '<i>#' + esc(p.tag) + '</i></b>' + (p.champ ? '<small>' + esc(p.champ) + '</small>' : '') + '<span class="pta-mm-st ' + st[1] + '">' + st[0] + (p.main ? ' (' + esc(p.main) + ')' : '') + '</span></div>';
    if (!p.wid) {
      h += '<div class="pta-mm-acts">' + ACT.map(function (a) { return '<button class="' + (c.act === a[0] ? 'on' : '') + (a[0] === 'skip' ? ' x' : '') + '" onclick="ptMmAct(' + i + ',\'' + a[0] + '\')">' + a[1] + '</button>'; }).join('') + '</div>';
      if (c.act === 'alias') h += '<div class="pta-mm-sub"><input class="pta-in" placeholder="본계 지갑 검색 (소환사 · 디스코드 이름)" value="' + esc(c.q || c.wln || '') + '" oninput="ptMmFind(' + i + ',this.value)"><div class="pta-sug" id="pta-mm-sug-' + i + '"></div>' + (c.wid ? '<div class="pta-mm-pick">→ <b>' + esc(c.wln) + '</b> 지갑으로 지급 · 앞으로 이 계정의 내전 보상도 이 지갑으로 가요</div>' : '') + '</div>';
      if (c.act === 'aliasNew') h += '<div class="pta-mm-sub"><input class="pta-in" placeholder="본계 소환사명#태그" value="' + esc(c.main || '') + '" oninput="ptMmMain(' + i + ',this.value)"><div class="pta-mm-pick">결과 처리할 때 본계 지갑을 만들고(디스코드 등록이 있으면 그 지갑) 이 계정을 본계에 연결해요</div></div>';
      if (c.act === 'create') h += '<div class="pta-mm-sub"><div class="pta-mm-pick">결과 처리할 때 ' + (p.did ? '이 사람의 디스코드 지갑' : '소환사 지갑(디스코드 미연동)') + '을 만들어 지급해요</div></div>';
      if (c.act === 'skip') h += '<div class="pta-mm-sub"><div class="pta-mm-pick">이 사람에게는 지급하지 않아요</div></div>';
    }
    return h + '</div>';
  }
  function mmRedraw() { var y = window.scrollY, ov = document.getElementById('pta-ov'), oy = ov ? ov.scrollTop : 0, f = document.activeElement, fid = f && f.getAttribute('data-k'); mmDraw(); if (ov) ov.scrollTop = oy; window.scrollTo(0, y); }
  window.ptMmPaste = function (inp) { var c = mmCode(inp.value); if (c && c !== inp.value.trim() && /deeplol|http|\//i.test(inp.value)) inp.value = c; MM.q = inp.value; };
  // 딥롤 매치 링크 (딥롤은 참가자 소환사 경로가 필요해요)
  function dlLink(code, p) { return p && p.name ? 'https://www.deeplol.gg/summoner/kr/' + encodeURIComponent(p.name + '-' + (p.tag || 'KR1')) + '/matches/' + encodeURIComponent(code) : ''; }
  window.ptMmLoad = async function (reload) {
    var inp = document.getElementById('pta-mmq'), code = mmCode(inp ? inp.value : (MM.snap && MM.snap.code));
    if (!code) { MM.err = '매치 ID를 확인해 주세요 (예: KR_8492853400 또는 딥롤 매치 링크)'; return mmRedraw(); }
    if (inp) inp.value = code; MM.q = code;
    if ((MM.list || []).some(function (m) { return m.code === code && m.st === 'done'; })) { MM.err = '이미 매치가 등록되어 있습니다 · ' + code; MM.focus = code; toast('이미 매치가 등록되어 있습니다'); return mmDraw(); }
    MM.err = ''; MM.busy = true; mmRedraw();
    try {
      var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cid: A.cid, token: tk(), op: 'mm-load', code: code, reload: !!reload }) });
      var j = {}; try { j = await r.json(); } catch (e) {}
      MM.busy = false;
      if (j.dup) {
        MM.err = j.error || '이미 매치가 등록되어 있습니다'; toast('이미 매치가 등록되어 있습니다');
        if (j.where === 'manual') { await mmLoadList(); MM.focus = code; }
        MM.snap = null; return mmDraw();
      }
      if (!r.ok || !j.ok) { MM.err = j.error || ('오류 ' + r.status); return mmRedraw(); }
      MM.snap = j.snap; MM.ch = {}; MM.win = (j.cfg && j.cfg.win) || 0; MM.lose = (j.cfg && j.cfg.lose) || 0; MM.prog = '';
      mmDraw();
      var sn = document.querySelector('.pta-mm-snap'); if (sn) sn.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) { MM.busy = false; MM.err = e.message; mmRedraw(); }
  };
  window.ptMmCancel = function () { MM.snap = null; MM.ch = {}; MM.prog = ''; mmDraw(); };
  window.ptMmAmt = function () { MM.win = Math.max(0, Math.floor(+document.getElementById('pta-mmw').value || 0)); MM.lose = Math.max(0, Math.floor(+document.getElementById('pta-mml').value || 0)); document.querySelectorAll('.pta-mm-th span b').forEach(function (b, k) { b.textContent = fmt(k ? MM.lose : MM.win) + ' ' + A.cfg.unit; }); };
  window.ptMmAct = function (i, a) { var c = MM.ch[i] || {}; MM.ch[i] = { act: a, wid: a === 'alias' ? c.wid : '', wln: a === 'alias' ? c.wln : '', main: a === 'aliasNew' ? c.main : '' }; mmRedraw(); };
  window.ptMmFind = function (i, q) {
    var box = document.getElementById('pta-mm-sug-' + i); MM.ch[i].q = q; if (!box) return;
    q = String(q || '').trim().toLowerCase(); if (!q) { box.innerHTML = ''; return; }
    var L = A.d.wallets.filter(function (w) { return (w.ln || '').toLowerCase().indexOf(q) >= 0 || (w.dn || '').toLowerCase().indexOf(q) >= 0; }).slice(0, 12);
    box.innerHTML = L.map(function (w) { return '<button type="button" onclick="ptMmPick(' + i + ',\'' + w.did + '\')">' + esc(w.ln) + ' <span class="pta-dim">' + (w.sw ? '🎮 소환사 지갑' : '@' + esc(w.dn)) + ' · ' + fmt(w.bal) + '</span></button>'; }).join('') || '<button disabled>찾는 지갑이 없어요 · "부계-본계지갑생성"을 써 주세요</button>';
  };
  window.ptMmPick = function (i, wid) { var w = A.d.wallets.find(function (x) { return x.did === wid; }); MM.ch[i] = { act: 'alias', wid: wid, wln: w ? w.ln : wid }; mmRedraw(); };
  window.ptMmMain = function (i, v) {
    MM.ch[i].main = v;
    var need = (MM.snap.ps || []).filter(function (p, k) { return !p.wid && !mmReady(k); }).length, el = document.getElementById('pta-mm-need'), go = document.getElementById('pta-mm-go');
    if (el) el.innerHTML = need ? '⚠️ 지갑 처리를 정해야 하는 사람 <b>' + need + '명</b>' : '✓ 모두 정해졌어요';
    if (go) go.disabled = !!need || MM.busy;
  };
  window.ptMmDetail = function (code) { MM.open = MM.open === code ? '' : code; mmRedraw(); };
  window.ptMmFocus = function (code) { MM.focus = code; mmDraw(); };
  window.ptMmMoreLog = function () { MM.logN += 100; mmRedraw(); };
  // 결과 처리: 지갑 처리(1명씩 요청) → 한 번에 지급
  window.ptMmApply = async function () {
    var S = MM.snap; if (!S || MM.busy) return;
    var ps = S.ps || [], todo = ps.map(function (p, i) { return [p, i]; }).filter(function (x) { return !x[0].wid; });
    var nW = ps.filter(function (p, i) { return p.win && (p.wid || (MM.ch[i] && MM.ch[i].act !== 'skip')); }).length, nL = ps.filter(function (p, i) { return !p.win && (p.wid || (MM.ch[i] && MM.ch[i].act !== 'skip')); }).length;
    if (!confirm(S.code + ' 결과를 처리할까요?\n\n이긴 팀 ' + nW + '명 × ' + fmt(MM.win) + ' · 진 팀 ' + nL + '명 × ' + fmt(MM.lose) + ' = 총 ' + fmt(nW * MM.win + nL * MM.lose) + ' ' + A.cfg.unit + '\n지갑 처리 ' + todo.length + '명은 하나씩 처리해요')) return;
    MM.busy = true; MM.prog = ''; mmRedraw();
    try {
      for (var k = 0; k < todo.length; k++) {
        var i = todo[k][1], c = MM.ch[i], p = todo[k][0];
        MM.prog = '지갑 처리 ' + (k + 1) + ' / ' + todo.length + ' · ' + p.name + '#' + p.tag; var pg = document.getElementById('pta-mm-prog'); if (pg) pg.textContent = MM.prog;
        await post({ op: 'mm-prep', code: S.code, i: i, act: c.act, wid: c.wid || undefined, main: c.main || undefined });
        await new Promise(function (res) { setTimeout(res, 150); });   // 요청을 몰아서 보내지 않게
      }
      MM.prog = '지급하는 중…'; var pg2 = document.getElementById('pta-mm-prog'); if (pg2) pg2.textContent = MM.prog;
      var j = await post({ op: 'mm-apply', code: S.code, win: MM.win, lose: MM.lose });
      toast(j.paid + '개 지갑에 총 ' + fmt(j.total) + ' ' + A.cfg.unit + ' 지급했어요' + (j.frozen && j.frozen.length ? ' · 🔒 거래 정지라 안 줌: ' + j.frozen.join(', ') : ''));
      var code = S.code; MM.snap = null; MM.ch = {}; MM.busy = false; MM.prog = ''; MM.err = ''; MM.q = '';
      await mmLoadList(); MM.focus = code; mmDraw();
    } catch (e) { MM.busy = false; MM.prog = '⚠️ ' + e.message + ' · 다시 누르면 남은 것부터 이어서 해요'; toast(e.message); mmRedraw(); }
  };
  // ══ 🎮 소환사 지갑 (디스코드 미연동) ══
  function swHtml() {
    var can = A.master || A.mgr, L = A.d.wallets.filter(function (w) { return w.sw; }).sort(function (a, b) { return b.bal - a.bal; });
    return '<div class="pta-c"><h3>🎮 소환사 지갑 <small class="pta-dim" style="font-weight:500">디스코드 미연동 · ' + L.length + '개</small></h3><p>디스코드 없이 소환사 계정으로 만든 지갑이에요 · 내전 보상 · 지급 · CSV로 받을 수 있고, 상점은 관리자가 대신 사 줘요 · 그 소환사를 등록한 디스코드 계정이 지갑을 열면 자동으로 합쳐져요</p>' +
      (can ? '<div class="pta-csv-row" style="margin:0 0 8px"><input class="pta-in" id="pta-swq" placeholder="소환사명#태그 (예: Hide on bush#KR1)" style="flex:1;max-width:320px" onkeydown="if(event.key===\'Enter\')ptSwCreate()"><button class="pta-b pri" onclick="ptSwCreate()">🔍 검색해서 지갑 만들기</button></div>' : '') +
      (L.length ? '<div class="pta-tw"><table class="pta-t"><tr><th>소환사</th><th class="n">잔액</th><th class="n">받은 합계</th><th>만든 날</th><th></th></tr>' + L.slice(0, A.swAll ? 500 : 8).map(function (w) {
        return '<tr><td><b>' + esc(w.ln) + '</b></td><td class="n"><b>' + fmt(w.bal) + '</b></td><td class="n">' + fmt(w.inS) + '</td><td class="pta-dim">' + (w.at ? new Date(w.at).toLocaleDateString('ko-KR') : '') + '</td>' +
          '<td style="white-space:nowrap;text-align:right">' + (can ? '<button class="pta-b" onclick="ptSwShop(\'' + w.did + '\')">🛍️ 대신 구매</button> ' : '') + '<button class="pta-b" onclick="ptSwLog(\'' + w.did + '\')">내역</button></td></tr>';
      }).join('') + '</table></div>' + (L.length > 8 ? '<button class="pta-b pta-more" onclick="ptSwAll(' + (A.swAll ? 'false' : 'true') + ')">' + (A.swAll ? '접기 ▴' : '더보기 (' + (L.length - 8) + '개 더) ▾') + '</button>' : '') : '<div class="pta-note">아직 소환사 지갑이 없어요</div>') + '</div>';
  }
  window.ptSwAll = function (v) { A.swAll = v; render(); };
  window.ptSwLog = function (wid) { A.did = wid; A.filt = 'all'; loadLogs(true); setTimeout(function () { var el = [].slice.call(document.querySelectorAll('.pta-c h3')).find(function (h) { return h.textContent.indexOf('화폐 흐름 로그') >= 0; }); if (el) el.scrollIntoView({ behavior: 'smooth' }); }, 300); };
  function splitLn(v) { v = String(v || '').trim(); var i = v.lastIndexOf('#'); return i > 0 ? { name: v.slice(0, i).trim(), tag: v.slice(i + 1).trim() } : null; }
  async function swMake(v) {
    var nt = splitLn(v); if (!nt || !nt.tag) throw new Error('소환사명#태그 꼴로 넣어 주세요');
    return await post({ op: 'sw-create', name: nt.name, tag: nt.tag });
  }
  window.ptSwCreate = async function () {
    var inp = document.getElementById('pta-swq'); if (!inp) return;
    try {
      var j = await swMake(inp.value);
      toast(j.created ? (j.sw ? '소환사 지갑을 만들었어요 · ' : '디스코드 등록이 있는 사람이라 그 지갑을 만들었어요 · ') + j.ln : '이미 지갑이 있어요 · ' + j.ln + ' (' + fmt(j.bal) + ' ' + A.cfg.unit + ')');
      loadAll();
    } catch (e) { toast(e.message); }
  };
  // 🛍️ 소환사 지갑 대신 사기 (서버가 그 지갑 기준으로 가격 · 조건 · 한도를 계산)
  window.ptSwShop = async function (wid) {
    var old = document.getElementById('pta-swmd'); if (old) old.remove();
    var md = document.createElement('div'); md.id = 'pta-swmd'; md.className = 'pta-md'; md.onclick = function (e) { if (e.target === md) md.remove(); };
    md.innerHTML = '<div class="pta-mb"><div class="pta-note">상품을 불러오는 중…</div></div>'; document.body.appendChild(md);
    var j; try { j = await post({ op: 'shop-for', wid: wid }); } catch (e) { md.remove(); return toast(e.message); }
    var u = esc(j.cfg.unit);
    md.innerHTML = '<div class="pta-mb"><div style="display:flex;align-items:center;gap:8px"><h3 style="margin:0;flex:1">🛍️ 대신 구매 · ' + esc(j.wallet.ln) + '</h3><span class="pta-csv-sum"><span class="ok">잔액 ' + fmt(j.wallet.bal) + ' ' + u + '</span></span>' + (j.wallet.frz ? '<span class="pta-frz">🔒 거래 정지</span>' : '') + '<button class="pta-b" onclick="document.getElementById(\'pta-swmd\').remove()">닫기</button></div>' +
      '<p style="margin:0;font-size:11.5px;color:#8B95A3">이 소환사 지갑에서 포인트가 빠지고, 산 물건은 처리함에 들어가요 · 디스코드 역할 조건이 있는 상품은 살 수 없어요 · 로그에 대신 산 관리자가 남아요</p>' +
      '<div class="pta-tw" style="max-height:60vh;overflow:auto"><table class="pta-t"><tr><th></th><th>상품</th><th class="n">이 사람 가격</th><th>살 수 있나요</th><th></th></tr>' +
      (j.items.length ? j.items.map(function (it) {
        var q = it.q || {}, ok = !j.wallet.frz && q.can && q.price != null && q.price <= j.wallet.bal;
        return '<tr><td style="width:44px">' + (it.img ? '<img src="' + esc(it.img) + '" style="width:40px;height:40px;border-radius:6px;object-fit:cover" onerror="this.remove()">' : '🎁') + '</td><td><b>' + esc(it.name) + '</b></td>' +
          '<td class="n"><b>' + (q.price == null ? '판매 끝' : fmt(q.price) + ' ' + u) + '</b>' + (q.n ? '<div class="pta-dim" style="font-size:10.5px">' + (q.n + 1) + '번째</div>' : '') + '</td>' +
          '<td style="font-size:11.5px">' + (j.wallet.frz ? '<span class="pta-m">🔒 거래 정지</span>' : q.can ? (q.price > j.wallet.bal ? '<span class="pta-m">잔액 부족</span>' : '<span class="pta-p">✓ 가능</span>') : '<span class="pta-m">' + esc((q.why || [])[0] || '불가') + '</span>') + '</td>' +
          '<td><button class="pta-b pri"' + (ok ? '' : ' disabled') + ' onclick="ptSwBuy(\'' + wid + '\',\'' + it.id + '\',' + q.price + ',\'' + esc(it.name).replace(/'/g, '') + '\')">대신 사기</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="pta-dim">판매 중인 상품이 없어요</td></tr>') + '</table></div></div>';
  };
  window.ptSwBuy = async function (wid, item, price, name) {
    if (!confirm('"' + name + '"을(를) ' + fmt(price) + ' ' + A.cfg.unit + '에 이 소환사 지갑으로 대신 살까요?\n교환 · 환불이 어려워요 (처리함에서 관리자 환불만 가능)')) return;
    try { await post({ op: 'buy-for', wid: wid, item: item, price: price }); toast('대신 샀어요 · 처리함에서 처리해 주세요'); window.ptSwShop(wid); loadAll(); }
    catch (e) { toast(e.message); if (e.message && e.message.indexOf('가격이 바뀌었') >= 0) window.ptSwShop(wid); }
  };
  // ══ 📄 CSV 내려받기 · 올리기 (엑셀 · 구글 시트에서 관리하던 잔액 옮기기) ══
  function csvHtml() {
    var can = A.master || A.mgr, m = A.csvMode || 'set';
    return '<div class="pta-c"><h3>📄 CSV 내려받기 · 올리기</h3><p>엑셀 · 구글 스프레드시트로 관리하던 포인트를 옮기거나, 지금 잔액을 파일로 받아요 · 엑셀에서 열어도 디스코드 ID가 깨지지 않게 저장해요</p>' +
      '<div class="pta-csv-row"><button class="pta-b" onclick="ptCsvExport()">⬇ 지금 잔액 CSV</button>' + (can ? '<button class="pta-b" onclick="ptCsvTemplate()">⬇ 입력용 양식 CSV</button>' : '') + '</div>' +
      (can ? '<div class="pta-sec" style="margin-top:10px"><div class="pta-sec-h">⬆ CSV 올려서 반영 <small>올리면 먼저 미리보기를 보여주고, 확인을 눌러야 반영돼요 · 바뀐 지갑마다 흐름 로그에 남아요</small></div>' +
        '<div class="pta-csv-mode">' +
          '<label class="' + (m === 'set' ? 'on' : '') + '"><input type="radio" name="pta-csvm" value="set"' + (m === 'set' ? ' checked' : '') + ' onchange="ptCsvMode(this.value)"><b>덮어쓰기</b><span>CSV 금액이 그 사람의 새 잔액이 돼요 (0 이상)</span></label>' +
          '<label class="' + (m === 'add' ? 'on' : '') + '"><input type="radio" name="pta-csvm" value="add"' + (m === 'add' ? ' checked' : '') + ' onchange="ptCsvMode(this.value)"><b>더하기 · 빼기</b><span>CSV 금액만큼 더해요 · 빼려면 -500 처럼 (잔액 아래로는 0까지)</span></label>' +
        '</div>' +
        '<div class="pta-csv-row"><input class="pta-in" id="pta-csvmemo" maxlength="60" placeholder="메모 (선택) · 예: 구글 시트 12월 잔액 이관" style="flex:1;min-width:200px" value="' + esc(A.csvMemo || '') + '" oninput="A_csvMemo(this.value)">' +
        '<label class="pta-b pri pta-file">⬆ CSV 파일 고르기<input type="file" accept=".csv,.tsv,.txt,text/csv" onchange="ptCsvFile(this)"></label></div>' +
        '<div class="pta-rw-d">열 이름: <b>디스코드ID</b> · <b>소환사</b>(이름#태그) · <b>금액</b> — 디스코드 ID가 있으면 그걸로, 없으면 소환사명#태그로 찾아요 · 금액 칸이 빈 줄은 건너뛰어요 · 지갑이 없는 사람은 건너뛰어요 · 구글 시트는 [파일 → 다운로드 → CSV]로 받아서 올리면 돼요</div></div>' : '') +
      '</div>';
  }
  window.A_csvMemo = function (v) { A.csvMemo = v; };
  window.ptCsvMode = function (v) { A.csvMode = v === 'add' ? 'add' : 'set'; document.querySelectorAll('.pta-csv-mode label').forEach(function (l) { l.classList.toggle('on', l.querySelector('input').value === A.csvMode); }); };
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function csvId(d) { return '="' + String(d).replace(/\D/g, '') + '"'; }   // 엑셀이 긴 숫자를 1.23E+17 로 바꾸지 않게
  function csvSave(name, lines) {
    var blob = new Blob(['﻿' + lines.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function ymd() { var d = new Date(); return d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'); }
  function fileBase() { return String((window.PT_CNAME || A.cfg.name || 'points')).replace(/[\\/:*?"<>|\s]+/g, '_'); }
  window.ptCsvExport = async function () {
    try {
      var j = await post({ op: 'csv-export' }), W = j.wallets.slice().sort(function (a, b) { return b.bal - a.bal; });
      var rows = [['디스코드ID', '소환사', '디스코드이름', '잔액', '받은합계', '쓴합계', '지갑만든날']].concat(W.map(function (w) { return [csvId(w.did), w.ln, w.dn, w.bal, w.inS, w.outS, w.at ? new Date(w.at).toLocaleDateString('ko-KR') : '']; }));
      csvSave(fileBase() + '_잔액_' + ymd() + '.csv', rows); toast(W.length + '명 잔액을 내려받았어요');
    } catch (e) { toast(e.message); }
  };
  window.ptCsvTemplate = async function () {
    try {
      var j = await post({ op: 'csv-export' }), W = j.wallets.slice().sort(function (a, b) { return String(a.ln).localeCompare(String(b.ln), 'ko'); });
      var rows = [['디스코드ID', '소환사', '금액', '지금잔액(참고)']].concat(W.map(function (w) { return [csvId(w.did), w.ln, '', w.bal]; }));
      csvSave(fileBase() + '_입력양식_' + ymd() + '.csv', rows); toast('양식을 내려받았어요 · 금액 칸만 채워서 올려 주세요');
    } catch (e) { toast(e.message); }
  };
  // CSV 읽기 (따옴표 · 줄바꿈 · 쉼표/탭 구분)
  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '', sep = (first.split('\t').length > first.split(',').length) ? '\t' : ',';
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }
  function toRows(tab) {
    if (!tab.length) return [];
    var h = tab[0].map(function (c) { return String(c).replace(/\s+/g, '').toLowerCase(); });
    var find = function (re, not) { for (var i = 0; i < h.length; i++) if (re.test(h[i]) && !(not && not.test(h[i]))) return i; return -1; };
    var iD = find(/디스코드id|discordid|^did$|^id$|디스코드아이디/), iL = find(/소환사|riot|닉네임#|라이엇|^이름#태그/), iA = find(/^금액|amount|^포인트|^point|^잔액|^보유/, /참고|합계/);
    var body = tab.slice(1), start = 2;
    if (iA < 0 && iD < 0 && iL < 0) {   // 열 이름이 없으면: 1열 = 사람(숫자면 디스코드 ID, 아니면 소환사명#태그) · 2열 = 금액
      body = tab; start = 1;
      return body.map(function (r, i) { var who = String(r[0] || '').trim(), dig = who.replace(/^=?"?|"?$/g, ''); return { line: i + start, did: /^\d{5,25}$/.test(dig) ? dig : '', ln: /^\d{5,25}$/.test(dig) ? '' : who, amt: r[1] }; });
    }
    if (iA < 0) throw new Error('금액 열을 찾지 못했어요 · 첫 줄에 "금액" 열 이름을 넣어 주세요');
    if (iD < 0 && iL < 0) throw new Error('사람을 찾을 열이 없어요 · "디스코드ID" 나 "소환사" 열이 필요해요');
    return body.map(function (r, i) { return { line: i + start, did: iD >= 0 ? String(r[iD] || '').trim() : '', ln: iL >= 0 ? String(r[iL] || '').trim() : '', amt: r[iA] }; });
  }
  async function readText(file) {
    var buf = await file.arrayBuffer();
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('euc-kr').decode(buf); }   // 한글 윈도우 엑셀 CSV (CP949)
  }
  window.ptCsvFile = async function (inp) {
    var f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
    if (f.size > 2e6) return toast('파일이 너무 커요 (2MB까지)');
    var rows;
    try { rows = toRows(parseCsv(await readText(f))); } catch (e) { return toast(e.message || 'CSV를 읽지 못했어요'); }
    if (!rows.length) return toast('CSV에 줄이 없어요');
    if (rows.length > 2000) return toast('한 번에 2000줄까지 올릴 수 있어요');
    A.csvRows = rows; A.csvFile = f.name;
    A.csvModeUsed = A.csvMode || 'set';
    await csvDry();
  };
  async function csvDry() {
    try { var j = await post({ op: 'csv-import', mode: A.csvModeUsed, rows: A.csvRows, dry: true }); csvPreview(j); } catch (e) { toast(e.message); }
  }
  function rowOf(line) { return (A.csvRows || []).find(function (r) { return r.line === line; }); }
  // 오류 바로잡기: 금액 고치기 · 줄 빼기 · 소환사 검색해서 지갑 만들기
  window.ptCsvAmt = function (line, v) { var r = rowOf(line); if (r) r.amt = v; };
  window.ptCsvFixAmt = async function (line) { var inp = document.getElementById('pta-cfa-' + line); if (inp) window.ptCsvAmt(line, inp.value); await csvDry(); };
  window.ptCsvDrop = async function (line) { A.csvRows = (A.csvRows || []).filter(function (r) { return r.line !== line; }); await csvDry(); };
  window.ptCsvFind = async function (line, btn) {
    var inp = document.getElementById('pta-cfw-' + line), r = rowOf(line); if (!inp || !r) return;
    if (btn) { btn.disabled = true; btn.textContent = '찾는 중…'; }
    try { var j = await swMake(inp.value); r.did = j.wid; r.ln = j.ln; toast((j.created ? '지갑을 만들었어요 · ' : '지갑을 찾았어요 · ') + j.ln); await csvDry(); }
    catch (e) { toast(e.message); if (btn) { btn.disabled = false; btn.textContent = '🔍 찾아서 지갑 만들기'; } }
  };
  window.ptCsvFindAll = async function (btn) {
    var L = (A.csvLast && A.csvLast.rows || []).filter(function (x) { return (x.st === 'nowho' || x.st === 'nowallet') && splitLn(x.ln); });
    if (!L.length) return toast('소환사명#태그가 있는 못 찾은 줄이 없어요');
    if (!confirm(L.length + '명을 라이엇 계정으로 찾아서 지갑을 만들까요? (못 찾은 사람은 그대로 남아요)')) return;
    btn.disabled = true; var ok = 0, fail = 0;
    for (var i = 0; i < L.length; i++) {
      btn.textContent = '찾는 중… ' + (i + 1) + ' / ' + L.length;
      var r = rowOf(L[i].line);
      try { var j = await swMake(L[i].ln); if (r) { r.did = j.wid; r.ln = j.ln; } ok++; } catch (e) { fail++; }
    }
    toast('지갑 ' + ok + '개 찾기 · 만들기' + (fail ? ' · 못 찾음 ' + fail : ''));
    await csvDry();
  };
  // 오류 줄에 붙는 바로잡기 칸
  function fixHtml(x) {
    if (x.st === 'err' && /금액/.test(x.why || '')) return '<div class="pta-fix"><input class="pta-in" id="pta-cfa-' + x.line + '" type="text" inputmode="numeric" placeholder="금액" value="' + esc(String((rowOf(x.line) || {}).amt || '').replace(/[^0-9+\-]/g, '')) + '" onkeydown="if(event.key===\'Enter\')ptCsvFixAmt(' + x.line + ')"><button class="pta-b pri" onclick="ptCsvFixAmt(' + x.line + ')">금액 고치기</button><button class="pta-b" onclick="ptCsvDrop(' + x.line + ')">줄 빼기</button></div>';
    if (x.st === 'err') return '<div class="pta-fix"><button class="pta-b" onclick="ptCsvDrop(' + x.line + ')">이 줄 빼기</button></div>';
    if (x.st === 'nowho' || x.st === 'nowallet') return '<div class="pta-fix"><input class="pta-in" id="pta-cfw-' + x.line + '" placeholder="소환사명#태그" value="' + esc(x.ln || '') + '" onkeydown="if(event.key===\'Enter\')ptCsvFind(' + x.line + ')"><button class="pta-b pri" onclick="ptCsvFind(' + x.line + ',this)">🔍 찾아서 지갑 만들기</button><button class="pta-b" onclick="ptCsvDrop(' + x.line + ')">줄 빼기</button></div>';
    return '';
  }
  var ST = { ok: ['바뀜', 'ok'], same: ['그대로', 'same'], empty: ['금액 빈칸 · 건너뜀', 'skip'], nowallet: ['지갑 없음', 'err'], nowho: ['못 찾음', 'err'], err: ['오류', 'err'], frozen: ['🔒 거래 정지', 'skip'] };
  function csvPreview(j) {
    A.csvLast = j;
    var u = esc(A.cfg.unit), sm = j.sum, order = { err: 0, nowho: 1, ok: 2, nowallet: 3, frozen: 4, same: 5, empty: 6 };
    var L = j.rows.slice().sort(function (a, b) { return (order[a.st] - order[b.st]) || a.line - b.line; });
    var old = document.getElementById('pta-csvmd'), oy = old ? (old.querySelector('.pta-tw') || {}).scrollTop || 0 : 0; if (old) old.remove();
    var md = document.createElement('div'); md.id = 'pta-csvmd'; md.className = 'pta-md'; md.onclick = function (e) { if (e.target === md) md.remove(); };
    var nFind = j.rows.filter(function (x) { return (x.st === 'nowho' || x.st === 'nowallet') && splitLn(x.ln); }).length;
    md.innerHTML = '<div class="pta-mb"><h3 style="margin:0">📄 CSV 반영 미리보기</h3><p style="margin:0;font-size:12px;color:#8B95A3">' + esc(A.csvFile || '') + ' · <b style="color:#FFE08A">' + (j.mode === 'set' ? '덮어쓰기' : '더하기 · 빼기') + '</b> · 아직 반영 전이에요</p>' +
      '<div class="pta-csv-sum"><span class="ok">바뀜 ' + sm.ok + '명</span><span>그대로 ' + sm.same + '</span><span>건너뜀 ' + (sm.empty + sm.nowallet) + '</span>' + (sm.frozen ? '<span>🔒 거래 정지 ' + sm.frozen + '</span>' : '') + (sm.nowho + sm.err ? '<span class="err">못 찾음 · 오류 ' + (sm.nowho + sm.err) + '</span>' : '') +
        '<span class="ok">+' + fmt(sm.plus) + ' ' + u + '</span><span class="err">-' + fmt(sm.minus) + ' ' + u + '</span>' +
        (nFind ? '<button class="pta-b" style="margin-left:auto" onclick="ptCsvFindAll(this)">🔍 못 찾은 ' + nFind + '명 모두 검색해서 지갑 만들기</button>' : '') + '</div>' +
      (sm.nowho + sm.err + sm.nowallet ? '<div class="pta-rw-d" style="margin:0">빨간 줄은 그 자리에서 고칠 수 있어요 · 금액을 고치거나, 소환사명#태그로 검색해서 지갑을 만들거나, 줄을 빼면 미리보기가 다시 계산돼요</div>' : '') +
      '<div class="pta-tw" style="max-height:46vh;overflow:auto"><table class="pta-t"><tr><th>줄</th><th>소환사</th><th class="n">지금</th><th class="n">반영 후</th><th class="n">차이</th><th>상태</th></tr>' +
      L.map(function (x) {
        var s = ST[x.st] || [x.st, ''];
        return '<tr class="pta-csv-' + s[1] + '"><td class="pta-dim">' + x.line + '</td><td><b>' + esc(x.ln || x.did || '-') + '</b></td><td class="n">' + (x.bal != null ? fmt(x.bal) : '') + '</td><td class="n">' + (x.nb != null ? '<b>' + fmt(x.nb) + '</b>' : '') + '</td>' +
          '<td class="n">' + (x.diff ? '<b class="' + (x.diff > 0 ? 'pta-p' : 'pta-m') + '">' + (x.diff > 0 ? '+' : '') + fmt(x.diff) + '</b>' : '') + '</td><td>' + s[0] + (x.made ? ' <span class="pta-p">· 지갑 새로 만듦</span>' : '') + (x.why ? ' <span class="pta-dim">· ' + esc(x.why) + '</span>' : '') + (x.clamp ? ' <span class="pta-dim">· 잔액이 모자라 0까지만</span>' : '') + fixHtml(x) + '</td></tr>';
      }).join('') + '</table></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap"><button class="pta-b" onclick="document.getElementById(\'pta-csvmd\').remove()">취소</button>' +
      '<button class="pta-b pri" id="pta-csvgo"' + (sm.ok ? '' : ' disabled') + '>' + (sm.ok ? sm.ok + '명 반영하기' : '바뀔 지갑이 없어요') + '</button></div></div>';
    document.body.appendChild(md);
    var tw = md.querySelector('.pta-tw'); if (tw && oy) tw.scrollTop = oy;
    var go = document.getElementById('pta-csvgo');
    go.onclick = async function () {
      if (!confirm(sm.ok + '명의 잔액을 바꿀까요? (+' + fmt(sm.plus) + ' / -' + fmt(sm.minus) + ' ' + A.cfg.unit + ')\n되돌리려면 다시 CSV를 올리거나 지급 · 회수를 해야 해요')) return;
      go.disabled = true; go.textContent = '반영하는 중…';
      try {
        var r = await post({ op: 'csv-import', mode: A.csvModeUsed, rows: A.csvRows, memo: A.csvMemo || '', dry: false });
        md.remove(); toast(r.applied + '명의 잔액을 반영했어요'); loadAll();
      } catch (e) { toast(e.message); go.disabled = false; go.textContent = sm.ok + '명 반영하기'; }
    };
  }
  // 🚨 큰 금액 감시: 기준 금액 이상 이동 → 로그 강조 + 디스코드 알림
  function alertHtml() {
    var al = A.cfg.alert || { on: false, amt: 0, ch: '' }, ch = A.meta ? A.meta.channels : null;
    if (!A.meta && !A.metaLoading) { A.metaLoading = true; post({ op: 'shop-meta' }).then(function (j) { A.meta = j; }).catch(function () { A.meta = { channels: [] }; }).then(function () { A.metaLoading = false; var sel = document.getElementById('pta-alch'); if (sel) { var v = sel.value; sel.innerHTML = chOpts(v); } }); }
    function chOpts(cur) { var L = (A.meta && A.meta.channels) || []; return '<option value="">알림 안 보냄 (로그 강조만)</option>' + L.map(function (c) { return '<option value="' + c.id + '"' + (c.id === cur ? ' selected' : '') + '>#' + esc(c.name) + '</option>'; }).join('') + (cur && !L.some(function (c) { return c.id === cur; }) ? '<option value="' + esc(cur) + '" selected>(지금 채널)</option>' : ''); }
    window._ptaChOpts = chOpts;
    return '<div class="pta-sec"><div class="pta-sec-h">🚨 큰 금액 감시 <small>기준 금액 이상이 한 번에 움직이면 흐름 로그에 빨갛게 표시하고 디스코드로 알려요 (송금 · 지급 · 회수 · 상점 구매 · 환불 · 보상)</small></div>' +
      '<div class="pta-rw' + (al.on ? ' on' : '') + '" style="max-width:720px"><div class="pta-rw-h"><b>🚨 큰 금액 이동 알림</b><span class="pta-rw-st">' + (al.on ? '켜짐' : '꺼짐') + '</span></div>' +
      '<div class="pta-f" style="grid-template-columns:110px 160px 1fr"><label>사용<select id="pta-alon" onchange="this.closest(\'.pta-rw\').classList.toggle(\'on\', this.value===\'1\');this.closest(\'.pta-rw\').querySelector(\'.pta-rw-st\').textContent=this.value===\'1\'?\'켜짐\':\'꺼짐\'"><option value="0">끄기</option><option value="1"' + (al.on ? ' selected' : '') + '>켜기</option></select></label>' +
      '<label>기준 금액 (이상)<input id="pta-alamt" type="number" min="1" value="' + (al.amt || '') + '" placeholder="예: 5000"></label>' +
      '<label>디스코드 알림 채널<select id="pta-alch">' + chOpts(al.ch || '') + '</select></label></div>' +
      '<div class="pta-rw-d">수수료는 빼고 옮긴 금액 기준이에요 · 알림은 봇이 그 채널에 글을 쓸 수 있어야 해요 · 관리자만 볼 수 있는 채널을 추천해요</div></div></div>';
  }
  function isBig(x) { var al = A.cfg && A.cfg.alert; return !!(x.big || (al && al.on && al.amt > 0 && x.a >= al.amt && KIND[x.k] && ['send', 'grant', 'revoke', 'buy', 'refund', 'attend', 'match', 'csv', 'wm', 'ach', 'achr', 'vc'].indexOf(x.k) >= 0)); }
  // 🔑 권한 관리 (마스터만): 이 커뮤니티 일반 관리자에게 포인트 경제 권한 주기 / 빼기
  function permHtml() {
    var L = A.admins;
    return '<div class="pta-c"><h3>🔑 포인트 경제 권한 (마스터)</h3><p>권한을 받은 일반 관리자는 이 커뮤니티에서 지급 · 회수와 송금 수수료 · 출석 보상 설정을 할 수 있어요 (화폐 이름 · 단위는 마스터만) · 바꾸면 로그에 남아요</p>' +
      (L == null ? '<div class="pta-note">불러오는 중…</div>' : !L.length ? '<div class="pta-note">이 커뮤니티에 일반 관리자 계정이 없어요</div>' :
      (function () {
        var S = L.slice().sort(function (a, b) { return (b.granted - a.granted) || String(a.nickname || a.id).localeCompare(String(b.nickname || b.id), 'ko'); });
        var q = (A.permQ || '').trim().toLowerCase();
        if (q) S = S.filter(function (a) { return (String(a.nickname || '') + ' ' + a.id).toLowerCase().indexOf(q) >= 0; });
        var LIM = 5, hidden = A.permAll || q ? 0 : Math.max(0, S.length - LIM);
        A._permRows = hidden ? S.slice(0, LIM) : S;
        A._permMore = hidden;
        return (L.length > LIM ? '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><input class="pta-in" style="flex:1;max-width:300px" placeholder="닉네임 · 아이디 찾기" value="' + esc(A.permQ || '') + '" oninput="ptAdminPermQ(this.value)"><span class="pta-dim" style="font-size:11px">권한 있음 ' + L.filter(function (a) { return a.granted; }).length + '명 · 전체 ' + L.length + '명</span></div>' : '');
      })() +
      '<div class="pta-tw"><table class="pta-t"><tr><th>닉네임</th><th>아이디</th><th>권한</th><th></th></tr>' + (A._permRows.length ? '' : '<tr><td colspan="4" class="pta-dim">찾는 관리자가 없어요</td></tr>') + A._permRows.map(function (a) {
        return '<tr><td><b>' + (a.nickname ? esc(a.nickname) : '<span class="pta-dim">닉네임 미설정</span>') + '</b></td><td class="pta-dim">' + esc(a.id) + '</td><td>' + (a.granted ? '<span class="pta-p">✓ 있음</span>' : '<span class="pta-dim">없음</span>') + '</td>' +
          '<td><button class="pta-b' + (a.granted ? ' dn' : ' pri') + '" onclick="ptAdminPerm(\'' + esc(a.id) + '\',' + (a.granted ? 'false' : 'true') + ')">' + (a.granted ? '권한 빼기' : '권한 주기') + '</button></td></tr>';
      }).join('') + '</table></div>' +
      (A._permMore ? '<button class="pta-b pta-more" onclick="ptAdminPermAll(true)">더보기 (' + A._permMore + '명 더) ▾</button>' : (A.permAll && L.length > 5 && !(A.permQ || '').trim() ? '<button class="pta-b pta-more" onclick="ptAdminPermAll(false)">접기 ▴</button>' : ''))) + '</div>';
  }
  window.ptAdminPermAll = function (v) { A.permAll = v; render(); };
  window.ptAdminPermQ = function (v) {
    A.permQ = v; var y = window.scrollY, ov = document.getElementById('pta-ov'), oy = ov ? ov.scrollTop : 0; render();
    var inp = document.querySelector('#pta-ov input[placeholder="닉네임 · 아이디 찾기"]'); if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    ov = document.getElementById('pta-ov'); if (ov) ov.scrollTop = oy; window.scrollTo(0, y);
  };
  window.ptAdminPerm = async function (id, on) {
    if (!confirm(id + ' 관리자에게 포인트 경제 권한을 ' + (on ? '줄까요?' : '뺄까요?'))) return;
    try { await post({ op: 'mgr-set', id: id, on: on }); toast(on ? '권한을 줬어요' : '권한을 뺐어요'); A.admins = (await post({ op: 'mgr-list' })).admins; render(); loadLogs(true); } catch (e) { toast(e.message); }
  };
  function logHtml() {
    var types = [['all', '전체'], ['grant', '지급'], ['revoke', '회수'], ['attend', '출석'], ['match', '내전 보상'], ['vc', '음성방'], ['jury', '임티부'], ['csv', 'CSV'], ['link', '연동'], ['send', '송금'], ['buy', '상점 구매'], ['lane', '라인 변경'], ['am', '자율 내전 개설'], ['refund', '환불'], ['create', '지갑 생성'], ['cfg', '설정'], ['shopitem', '상품'], ['perm', '권한'], ['freeze', '거래 정지']];
    var L = A.logs.filter(function (x) { return A.filt === 'all' || (A.filt === 'big' ? isBig(x) : x.k === A.filt || (A.filt === 'freeze' && x.k === 'unfreeze')); }), u = esc(A.cfg.unit), nBig = A.logs.filter(isBig).length;
    return '<div class="pta-c"><h3>📜 화폐 흐름 로그</h3><p>모든 발행 · 소각 · 송금 · 설정 변경이 시간순으로 남아요</p>' +
      '<div class="pta-chips">' + types.map(function (t) { return '<button class="' + (A.filt === t[0] ? 'on' : '') + '" onclick="ptAdminFilt(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') +
        '<button class="pta-big-chip' + (A.filt === 'big' ? ' on' : '') + '" onclick="ptAdminFilt(\'big\')">🚨 큰 금액' + (nBig ? ' ' + nBig : '') + '</button>' +
        '<select class="pta-in" style="height:28px;margin-left:8px" onchange="ptAdminLogDid(this.value)"><option value="">모든 지갑</option>' + A.d.wallets.slice().sort(function (a, b) { return a.ln.localeCompare(b.ln); }).map(function (w) { return '<option value="' + w.did + '"' + (A.did === w.did ? ' selected' : '') + '>' + esc(w.ln) + '</option>'; }).join('') + '</select></div>' +
      '<div class="pta-tw"><table class="pta-t"><tr><th>시각</th><th>종류</th><th>보낸 쪽</th><th>받는 쪽</th><th class="n">금액</th><th class="n">수수료</th><th>처리</th><th>메모 · 사유</th></tr>' +
      (L.length ? L.map(function (x) {
        var k = KIND[x.k] || ['•', x.k];
        var src = x.k === 'grant' || x.k === 'attend' || x.k === 'vc' || x.k === 'jury' || x.k === 'wm' || x.k === 'ach' || ((x.k === 'match' || x.k === 'csv') && x.to) ? '<span class="pta-p">발행</span>' : x.fn ? esc(x.fn) : '-';
        var dst = x.k === 'revoke' || x.k === 'achr' || x.k === 'lane' || x.k === 'am' || ((x.k === 'match' || x.k === 'csv') && x.fr) ? '<span class="pta-m">소각</span>' : x.k === 'buy' ? '<span class="pta-m">상점</span>' : x.tn ? esc(x.tn) : '-';
        if (x.k === 'refund') src = '<span class="pta-p">상점 환불</span>';
        var big = isBig(x);
        return '<tr' + (big ? ' class="pta-big" title="큰 금액 이동"' : '') + '><td class="pta-dim">' + (big ? '<span class="pta-big-b">🚨</span> ' : '') + new Date(x.t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</td><td>' + k[0] + ' ' + k[1] + '</td><td>' + src + '</td><td>' + dst + '</td><td class="n"><b>' + (x.a ? fmt(x.a) + ' ' + u : '-') + '</b></td><td class="n pta-m">' + (x.f ? fmt(x.f) : '') + '</td><td class="pta-dim">' + esc(x.by || (x.k === 'send' || x.k === 'attend' || x.k === 'wm' || x.k === 'create' ? '본인' : x.k === 'match' || x.k === 'ach' || x.k === 'achr' ? '자동' : '')) + '</td><td>' + esc(x.m || '') + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="pta-dim">' + (A.logLoading ? '불러오는 중…' : '기록이 없어요') + '</td></tr>') + '</table></div>' +
      (A.more ? '<div style="text-align:center;margin-top:8px"><button class="pta-b" onclick="ptAdminMore()">더 보기</button></div>' : '') + '</div>';
  }
  async function loadAll() {
    A.d = null; A.err = ''; render();
    try { var j = await post({ op: 'econ' }); A.d = j.econ; A.cfg = j.cfg; A.vcLast = j.vcLast || null; A.master = !!j.isMaster; A.mgr = !!j.isMgr; } catch (e) { A.err = e.message; render(); return; }
    render();
    if (A.master) { try { A.admins = (await post({ op: 'mgr-list' })).admins; } catch (e) { A.admins = []; } render(); }
    await loadLogs(true);
  }
  async function loadLogs(reset) {
    if (reset) { A.logs = []; A.next = null; }
    A.logLoading = true;
    try { var j = await post({ op: 'log', did: A.did || undefined, before: reset ? undefined : A.next }); A.logs = A.logs.concat(j.list); A.next = j.next; A.more = j.more; } catch (e) { toast(e.message); }
    A.logLoading = false; render();
  }
  window.ptAdminOpen = function () {
    A.cid = window._currentCommunityId || ''; A.sel = []; A.did = ''; A.filt = 'all';
    if (!A.cid) { alert('커뮤니티를 먼저 골라 주세요'); return; }
    var ov = document.getElementById('pta-ov'); if (!ov) { ov = document.createElement('div'); ov.id = 'pta-ov'; ov.className = 'pta-ov'; document.body.appendChild(ov); }
    document.body.style.overflow = 'hidden';
    loadAll();
  };
  window.ptAdminClose = function () {
    if (window.PT_ADMIN_PAGE) {
      var fb = '/', mob = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.matchMedia('(max-width: 768px)').matches;
      if (window.opener && !mob) { window.close(); setTimeout(function () { location.href = fb; }, 200); return; }
      if (history.length > 1 && document.referrer && document.referrer.indexOf(location.origin) === 0) { history.back(); return; }
      location.href = fb; return;
    }
    var ov = document.getElementById('pta-ov'); if (ov) ov.remove(); document.body.style.overflow = '';
  };
  window.ptAdminReload = loadAll;
  window.ptAdminView = function (v) { A.view = v; render(); };
  window.ptAdminFilt = function (f) { A.filt = f; render(); };
  window.ptAdminLogDid = function (d) { A.did = d; loadLogs(true); };
  window.ptAdminMore = function () { loadLogs(false); };
  window.ptAdminFind = function (q) {
    q = String(q || '').trim().toLowerCase(); var box = document.getElementById('pta-sug'); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    var L = A.d.wallets.filter(function (w) { return A.sel.indexOf(w.did) < 0 && ((w.ln || '').toLowerCase().indexOf(q) >= 0 || (w.dn || '').toLowerCase().indexOf(q) >= 0); }).slice(0, 20);
    box.innerHTML = L.map(function (w) { return '<button type="button" onclick="ptAdminSel(\'' + w.did + '\')">' + esc(w.ln) + frzB(w) + ' <span class="pta-dim">' + (w.sw ? '🎮 소환사 지갑' : '@' + esc(w.dn)) + ' · ' + fmt(w.bal) + ' ' + esc(A.cfg.unit) + '</span></button>'; }).join('') || '<button disabled>찾는 지갑이 없어요</button>';
  };
  function keepForm(fn) { var a = document.getElementById('pta-amt'), m = document.getElementById('pta-memo'), va = a ? a.value : '', vm = m ? m.value : ''; fn(); render(); a = document.getElementById('pta-amt'); m = document.getElementById('pta-memo'); if (a) a.value = va; if (m) m.value = vm; }
  window.ptAdminSel = function (d) { keepForm(function () { if (A.sel.indexOf(d) < 0) A.sel.push(d); }); };
  window.ptAdminUnsel = function (d) { keepForm(function () { A.sel = A.sel.filter(function (x) { return x !== d; }); }); };
  window.ptFrzFind = function (q) {
    q = String(q || '').trim().toLowerCase(); var box = document.getElementById('pta-fsug'); if (!box) return;
    if (!q) { box.innerHTML = ''; return; }
    var L = A.d.wallets.filter(function (w) { return (w.ln || '').toLowerCase().indexOf(q) >= 0 || (w.dn || '').toLowerCase().indexOf(q) >= 0; }).slice(0, 20);
    box.innerHTML = L.map(function (w) { return '<button type="button" onclick="ptFrzPick(\'' + w.did + '\')">' + esc(w.ln) + frzB(w) + ' <span class="pta-dim">' + (w.sw ? '🎮 소환사 지갑' : '@' + esc(w.dn)) + ' · ' + fmt(w.bal) + ' ' + esc(A.cfg.unit) + '</span></button>'; }).join('') || '<button disabled>찾는 지갑이 없어요</button>';
  };
  window.ptFrzPick = function (d) { var m = document.getElementById('pta-fmemo'), v = m ? m.value : ''; keepForm(function () { A.fz = d; }); m = document.getElementById('pta-fmemo'); if (m) { m.value = v; if (d) m.focus(); } };
  window.ptFrz = async function (did, on) {
    var w = A.d.wallets.find(function (x) { return x.did === did; }); if (!w) return toast('지갑을 골라 주세요');
    var memo = on ? (document.getElementById('pta-fmemo') || {}).value || '' : '';
    memo = memo.trim();
    if (on && !memo) return toast('정지 사유를 적어 주세요');
    if (!confirm(on ? '"' + w.ln + '" 지갑을 거래 정지할까요?\n\n들어오는 화폐와 나가는 화폐가 모두 막혀요 (송금 · 출석 · 내전 보상 · 상점 · 관리자 지급 · 회수 · CSV)' : '"' + w.ln + '" 지갑의 거래 정지를 풀까요?')) return;
    try {
      await post({ op: 'freeze', wid: did, on: on, memo: memo });
      toast(on ? '🔒 ' + w.ln + ' 지갑을 거래 정지했어요' : '🔓 ' + w.ln + ' 지갑의 거래 정지를 풀었어요');
      A.fz = ''; loadAll();
    } catch (e) { toast(e.message); }
  };
  window.ptAdminCfg = async function () {
    var c = { name: document.getElementById('pta-name').value, unit: document.getElementById('pta-unit').value, feePct: +document.getElementById('pta-fee').value || 0, sendOn: document.getElementById('pta-son').value === '1', attend: { on: document.getElementById('pta-aon').value === '1', amt: +document.getElementById('pta-aamt').value || 0 }, match: { on: document.getElementById('pta-mon').value === '1', win: +document.getElementById('pta-mwin').value || 0, lose: +document.getElementById('pta-mlose').value || 0, host: +document.getElementById('pta-mhost').value || 0 }, alert: { on: document.getElementById('pta-alon').value === '1', amt: +document.getElementById('pta-alamt').value || 0, ch: document.getElementById('pta-alch').value } };
    var von = document.getElementById('pta-von'); if (von) c.vc = { on: von.value === '1', min: Math.max(1, Math.floor(+document.getElementById('pta-vmin').value || 10)), amt: Math.max(0, Math.floor(+document.getElementById('pta-vamt').value || 0)), cap: Math.max(0, Math.floor(+document.getElementById('pta-vcap').value || 0)) };
    if (c.vc && c.vc.on && !(c.vc.amt > 0)) return toast('음성방 보상 금액을 넣어 주세요');
    var amf = document.getElementById('pta-amfee'); if (amf) c.amFee = Math.max(0, Math.floor(+amf.value || 0));
    var jam = document.getElementById('pta-jamt'); if (jam) c.jury = { amt: Math.max(0, Math.floor(+jam.value || 0)) };
    var sbon = document.getElementById('pta-sbon'); if (sbon) c.stb = { on: sbon.value === '1', per: Math.max(1, Math.floor(+document.getElementById('pta-sbper').value || 10)), amt: Math.max(0, Math.floor(+document.getElementById('pta-sbamt').value || 0)) };
    if (c.stb && c.stb.on && !(c.stb.amt > 0)) return toast('시작 자금 금액을 넣어 주세요');
    try { var j = await post({ op: 'cfg-save', cfg: c }); A.cfg = Object.assign(A.cfg, j.cfg); toast('화폐 설정을 저장했어요'); render(); loadLogs(true); } catch (e) { toast(e.message); }
  };
  window.ptAdminGrant = async function (op) {
    var amt = Math.floor(+document.getElementById('pta-amt').value || 0), memo = document.getElementById('pta-memo').value.trim();
    if (!A.sel.length) return toast('대상을 골라 주세요');
    if (amt < 1) return toast('금액을 넣어 주세요');
    if (!memo) return toast('사유를 적어 주세요');
    if (!confirm(A.sel.length + '명에게 ' + fmt(amt) + ' ' + A.cfg.unit + '을(를) ' + (op === 'grant' ? '지급' : '회수') + '할까요?')) return;
    try {
      var j = await post({ op: op, dids: A.sel, amt: amt, memo: memo });
      var nf = j.fail.filter(function (f) { return f[1] === 'frozen'; }).length;
      toast((op === 'grant' ? '지급' : '회수') + ' 완료 ' + j.done.length + '명' + (j.fail.length ? ' · 실패 ' + j.fail.length + '명' + (nf ? ' (거래 정지 ' + nf + '명)' : '') : ''));
      A.sel = []; loadAll();
    } catch (e) { toast(e.message); }
  };
})();
