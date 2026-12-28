/* ══ 🎯 컨텐츠 기획부 — 주간 미션 · 업적 (content.html) ══
 *  보기: 이 커뮤니티 관리자 · 마스터
 *  만들기 · 수정 · 삭제 · 지급 · 회수 · 수령 요청 처리: 마스터 + 기획 관리자 — 권한 확인은 서버(/content)가 해요
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com';
  var IMG_API = 'https://api.github.com/repos/rdc6087940/lolket/contents/lolket/image%20asset/achievements';
  var IMG_BASE = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/lolket/image%20asset/achievements/';
  var CSS = [
    ".ct,.ct *,.ct-ov,.ct-ov *{box-sizing:border-box}",
    ".ct{max-width:1180px;margin:0 auto;padding:18px 18px 80px;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3}",
    ".ct-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}.ct-top h1{margin:0;font-size:20px;font-weight:800}.ct-top h1 em{font-style:normal;font-size:13px;color:#4FE0B8;margin-left:6px}.ct-top .sp{flex:1}",
    ".ct-me{font-size:11.5px;font-weight:800;padding:5px 10px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.09);color:#A3ACBA}.ct-me.can{color:#7FF0CF;border-color:rgba(79,224,184,.4);background:rgba(79,224,184,.08)}",
    ".ct-b{height:34px;padding:0 13px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;transition:border-color .2s,color .2s,filter .2s}.ct-b:hover:not(:disabled){border-color:rgba(79,224,184,.55);color:#D6FFF2}.ct-b:disabled{opacity:.45;cursor:default}",
    ".ct-b.pri{background:linear-gradient(135deg,#2FD3A5,#159C7A);border:0;color:#04140F}.ct-b.pri:hover:not(:disabled){filter:brightness(1.1);color:#04140F}.ct-b.dn{border-color:rgba(255,107,107,.45);color:#FF9A9A}.ct-b.ok{border-color:rgba(91,227,139,.45);color:#7FF0A8}.ct-b.sm{height:28px;padding:0 10px;font-size:11.5px}",
    ".ct-tabs{display:flex;gap:4px;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:14px;overflow-x:auto;scrollbar-width:none}.ct-tabs::-webkit-scrollbar{display:none}.ct-tabs button{position:relative;height:40px;padding:0 14px;border:0;border-bottom:2px solid transparent;background:none;color:#8B95A3;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap;transition:color .2s}.ct-tabs button:hover{color:#C9D1DC}.ct-tabs button.on{color:#D6FFF2;border-bottom-color:#2FD3A5}.ct-tabs em{font-style:normal;margin-left:5px;font-size:10.5px;padding:1px 6px;border-radius:8px;background:#FF6B6B;color:#fff}",
    ".ct-pledge{display:flex;align-items:flex-start;gap:8px;padding:10px 14px;margin-bottom:12px;border-radius:10px;background:rgba(47,211,165,.06);border:1px solid rgba(47,211,165,.22);color:#A9B4C2;font-size:12.5px;line-height:1.6}.ct-pledge i{font-style:normal}.ct-pledge b{color:#7FEBDD}",
    ".ct-ro{display:flex;align-items:center;gap:8px;padding:10px 14px;margin-bottom:12px;border-radius:10px;background:rgba(255,213,74,.06);border:1px solid rgba(255,213,74,.25);color:#FFE08A;font-size:12.5px;font-weight:700}",
    ".ct-in-anim{animation:ctUp .35s cubic-bezier(.2,.8,.2,1) both}@keyframes ctUp{from{opacity:0;transform:translateY(8px)}}",
    ".ct-kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}.ct-k{padding:14px 16px;border-radius:14px;background:#0E151D;border:1px solid rgba(255,255,255,.07)}.ct-k small{display:block;font-size:11px;color:#8B95A3;font-weight:700}.ct-k b{display:block;font-size:26px;font-weight:900;margin-top:4px;font-variant-numeric:tabular-nums}.ct-k span{font-size:11px;color:#6B7684}",
    ".ct-c{background:#0E151D;border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:16px 18px;margin-bottom:12px}.ct-c h3{margin:0 0 4px;font-size:14.5px;font-weight:800;display:flex;align-items:center;gap:8px}.ct-c h3 .sp{flex:1}.ct-c > p{margin:0 0 12px;font-size:12px;color:#8B95A3;line-height:1.6}",
    ".ct-g2{display:grid;grid-template-columns:1.3fr 1fr;gap:12px}",
    ".ct-bar{display:grid;grid-template-columns:minmax(130px,1.2fr) 2fr 70px;gap:10px;align-items:center;padding:7px 0;font-size:12.5px}.ct-bar i{display:block;height:9px;border-radius:5px;background:rgba(255,255,255,.06);overflow:hidden}.ct-bar i u{display:block;height:100%;border-radius:5px;background:linear-gradient(90deg,#159C7A,#4FE0B8);animation:ctGrow .9s cubic-bezier(.2,.8,.2,1) both}.ct-bar b{text-align:right;font-variant-numeric:tabular-nums}",
    "@keyframes ctGrow{from{width:0!important}}",
    ".ct-wk{display:flex;align-items:flex-end;gap:8px;height:150px;padding-top:10px}.ct-wk div{flex:1;display:flex;flex-direction:column;align-items:center;gap:5px;height:100%;justify-content:flex-end;min-width:0}.ct-wk i{width:100%;max-width:38px;border-radius:6px 6px 2px 2px;background:linear-gradient(180deg,#4FE0B8,rgba(47,211,165,.25));transform-origin:bottom;animation:ctRise .8s cubic-bezier(.2,.9,.3,1.05) both}.ct-wk div:last-child i{background:linear-gradient(180deg,#FFE08A,#E8C26A)}.ct-wk small{font-size:10px;color:#6B7684;white-space:nowrap}.ct-wk b{font-size:11px;font-variant-numeric:tabular-nums}",
    "@keyframes ctRise{from{transform:scaleY(0)}}",
    ".ct-list{display:flex;flex-direction:column;gap:5px}.ct-li{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:10px;background:#0A1017;border:1px solid rgba(255,255,255,.05);font-size:12.5px}.ct-li small{color:#6B7684;font-size:11px}.ct-li .sp{flex:1}",
    ".ct-ic{flex-shrink:0;width:34px;height:34px;border-radius:9px;display:grid;place-items:center;font-size:19px;background:rgba(255,255,255,.05);overflow:hidden}.ct-ic img{width:100%;height:100%;object-fit:cover}.ct-ic.lg{width:54px;height:54px;border-radius:13px;font-size:30px}",
    ".ct-star{color:#F7D154;letter-spacing:-1px;font-size:11px}",
    ".ct-agrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px}",
    ".ct-ac{position:relative;display:flex;flex-direction:column;gap:9px;padding:14px;border-radius:14px;background:#0E151D;border:1px solid rgba(255,255,255,.07);transition:transform .25s cubic-bezier(.2,.8,.2,1),border-color .25s}.ct-ac:hover{transform:translateY(-2px);border-color:rgba(79,224,184,.35)}",
    ".ct-ac .hd{display:flex;gap:11px;align-items:center}.ct-ac .hd b{display:block;font-size:14px}.ct-ac .ds{font-size:12px;color:#8B95A3;line-height:1.55;min-height:18px}",
    ".ct-tags{display:flex;flex-wrap:wrap;gap:5px}.ct-tg{font-size:10.5px;font-weight:800;padding:2px 8px;border-radius:7px;background:rgba(255,255,255,.05);color:#A3ACBA;border:1px solid rgba(255,255,255,.08)}.ct-tg.pt{color:#FFE08A;border-color:rgba(255,213,74,.35);background:rgba(255,213,74,.08)}.ct-tg.ap{color:#B9A6FF;border-color:rgba(167,139,250,.35)}.ct-tg.au{color:#7FD4FF;border-color:rgba(90,176,255,.35)}",
    ".ct-ac .ft{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:auto;padding-top:9px;border-top:1px solid rgba(255,255,255,.05)}.ct-ac .ft .n{font-size:11.5px;color:#7FF0CF;font-weight:800;margin-right:auto}",
    ".ct-in{height:36px;border-radius:8px;border:1px solid rgba(255,255,255,.13);background:#0A1017;color:#E8EDF3;padding:0 11px;font-family:inherit;font-size:13px;outline:none;width:100%}.ct-in:focus{border-color:#2FD3A5}textarea.ct-in{height:auto;min-height:62px;padding:9px 11px;resize:vertical;line-height:1.55}select.ct-in{padding:0 8px}",
    ".ct-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}.ct-lb{display:flex;flex-direction:column;gap:5px;font-size:11.5px;font-weight:700;color:#A3ACBA}.ct-lb small{font-weight:500;color:#6B7684}",
    ".ct-seg{display:flex;gap:4px;padding:3px;border-radius:10px;background:#0A1017;border:1px solid rgba(255,255,255,.07);flex-wrap:wrap}.ct-seg button{flex:1;min-width:100px;height:32px;border:0;border-radius:8px;background:none;color:#8B95A3;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;transition:background .2s,color .2s}.ct-seg button.on{background:rgba(47,211,165,.16);color:#D6FFF2}",
    ".ct-stars{display:flex;gap:3px;flex-wrap:wrap}.ct-stars button{width:30px;height:32px;border-radius:7px;border:1px solid rgba(255,255,255,.1);background:#0A1017;color:#4A5361;font-size:12.5px;font-weight:800;font-family:inherit;cursor:pointer;transition:transform .2s,color .2s}.ct-stars button.on{color:#F7D154;border-color:rgba(247,209,84,.4)}.ct-stars button:hover{transform:scale(1.08)}",
    ".ct-wm{display:grid;grid-template-columns:28px 150px 1fr 92px 64px minmax(110px,1fr) 118px 150px 66px;gap:7px;align-items:center;padding:9px 10px;border-radius:11px;background:#0A1017;border:1px solid rgba(255,255,255,.06);margin-bottom:6px;animation:ctUp .3s ease both}.ct-wm.h{background:none;border:0;padding:0 10px;font-size:10.5px;font-weight:800;color:#6B7684;animation:none}",
    ".ct-wm .no{font-size:11px;color:#6B7684;font-weight:800;text-align:center}.ct-wm .ck{display:flex;align-items:center;gap:6px;font-size:11.5px;color:#A3ACBA;white-space:nowrap}.ct-wm .ck input[type=number]{width:80px}.ct-wm .mv{display:flex;gap:3px}.ct-wm .mv button{width:20px;height:26px;border-radius:6px;border:1px solid rgba(255,255,255,.08);background:none;color:#8B95A3;cursor:pointer;font-size:11px;padding:0}.ct-wm .mv button:hover{color:#fff}.ct-wm .mv button.x:hover{color:#FF9A9A;border-color:rgba(255,107,107,.4)}",
    ".ct-wm .kd{font-size:10.5px;color:#6B7684;margin-top:2px;line-height:1.35}",
    ".ct-pick{display:flex;flex-direction:column;gap:4px;max-height:360px;overflow-y:auto;margin-top:8px}.ct-pick label{display:flex;align-items:center;gap:9px;padding:8px 10px;border-radius:9px;border:1px solid rgba(255,255,255,.06);background:#0A1017;cursor:pointer;font-size:12.5px}.ct-pick label.dis{opacity:.45;cursor:default}.ct-pick label:hover:not(.dis){border-color:rgba(79,224,184,.4)}.ct-pick input{accent-color:#2FD3A5;width:16px;height:16px}",
    ".ct-imgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:7px;max-height:380px;overflow-y:auto;margin-top:8px}.ct-imgs button{padding:5px;border-radius:9px;border:2px solid transparent;background:#0A1017;cursor:pointer;color:#8B95A3;font-family:inherit;font-size:9.5px;overflow:hidden}.ct-imgs button img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;display:block;margin-bottom:3px}.ct-imgs button.on{border-color:#2FD3A5}",
    ".ct-ov{position:fixed;inset:0;z-index:9000;background:rgba(2,5,9,.75);backdrop-filter:blur(4px);display:flex;align-items:flex-start;justify-content:center;padding:40px 14px;overflow-y:auto;animation:ctFade .2s ease both}@keyframes ctFade{from{opacity:0}}",
    ".ct-md{width:min(720px,100%);background:#0E151D;border:1px solid rgba(79,224,184,.28);border-radius:16px;padding:20px 22px;box-shadow:0 24px 60px rgba(0,0,0,.6);animation:ctIn .3s cubic-bezier(.2,.8,.2,1) both}@keyframes ctIn{from{opacity:0;transform:translateY(14px) scale(.98)}}",
    ".ct-md .mh{display:flex;align-items:center;gap:8px;margin-bottom:14px}.ct-md h2{margin:0;font-size:18px}.ct-md .x{margin-left:auto;background:none;border:0;color:#8B95A3;font-size:22px;cursor:pointer}.ct-md .ma{display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}",
    ".ct-cond{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:6px}",
    ".ct-req{display:flex;align-items:center;gap:10px;padding:11px 13px;border-radius:11px;background:#0A1017;border:1px solid rgba(255,255,255,.06);margin-bottom:6px;flex-wrap:wrap;animation:ctUp .3s ease both}.ct-req b{font-size:13px}.ct-req small{color:#6B7684;font-size:11px}.ct-req .sp{flex:1}",
    ".ct-st{display:inline-block;padding:2px 9px;border-radius:9px;font-size:11px;font-weight:800}.ct-st.pending{background:rgba(255,213,74,.12);color:#FFE08A}.ct-st.approved{background:rgba(91,227,139,.12);color:#7FF0A8}.ct-st.rejected{background:rgba(255,107,107,.12);color:#FF9A9A}",
    ".ct-empty{padding:36px 10px;text-align:center;color:#8B95A3;font-size:13px;line-height:1.7}",
    ".ct-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9900;padding:10px 16px;border-radius:10px;background:#0E151D;border:1px solid rgba(79,224,184,.5);color:#D6FFF2;font-size:13px;font-weight:800;font-family:'IBM Plex Sans KR',sans-serif;max-width:90vw;animation:ctUp .25s ease both}",
    ".ct-load{padding:50px 0;text-align:center;color:#4FE0B8;font-size:13px;font-weight:700}.ct-load i{display:inline-block;width:30px;height:30px;border-radius:50%;border:3px solid rgba(79,224,184,.2);border-top-color:#4FE0B8;animation:ctSpin .8s linear infinite;margin-bottom:10px}@keyframes ctSpin{to{transform:rotate(360deg)}}",
    ".ct-t{width:100%;border-collapse:collapse;font-size:12px}.ct-t th{text-align:left;color:#6B7684;font-weight:800;padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.07);white-space:nowrap}.ct-t td{padding:8px;border-bottom:1px solid rgba(255,255,255,.04)}",
"/* 🗂️ 카테고리 */",
    ".ct-cb{display:flex;align-items:center;gap:6px;margin-bottom:10px}.ct-cbs{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;flex:1;min-width:0;padding:2px 0}.ct-cbs::-webkit-scrollbar{display:none}",
    ".ct-cbs button{flex-shrink:0;display:inline-flex;align-items:center;gap:5px;height:32px;padding:0 12px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#A3ACBA;font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer;transition:background .15s,color .15s,border-color .15s,transform .12s}",
    ".ct-cbs button:hover{color:#E8EDF3;border-color:rgba(255,255,255,.2)}.ct-cbs button:active{transform:scale(.96)}.ct-cbs button.on{background:rgba(47,211,165,.14);border-color:rgba(47,211,165,.5);color:#7FF0CF}.ct-cbs button em{font-style:normal;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:999px;background:rgba(255,255,255,.07);color:inherit}",
    ".ct-cb .ct-b{flex-shrink:0}.ct-acat{align-self:flex-start;flex-shrink:0}.ct-tg.cat{color:#C4B5FD;border-color:rgba(167,139,250,.35);background:rgba(167,139,250,.08)}",
    ".ct-csel{height:26px;max-width:130px;padding:0 6px;border-radius:7px;border:1px solid rgba(167,139,250,.35);background:#0A1017;color:#C4B5FD;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer}",
    ".ct-catl{display:flex;flex-direction:column;gap:6px;margin:10px 0}.ct-catr{display:grid;grid-template-columns:22px 64px 1fr auto;gap:6px;align-items:center;padding:7px 8px;border-radius:10px;background:#0A1017;border:1px solid rgba(255,255,255,.07);animation:ctUp .25s both}",
    ".ct-catr .no{font-size:11px;color:#6B7684;font-weight:800;text-align:center}.ct-catr .mv{display:flex;gap:3px}.ct-catr .mv button{width:28px;height:28px;border-radius:7px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.04);color:#A3ACBA;cursor:pointer;font-size:11px}.ct-catr .mv button:disabled{opacity:.3;cursor:default}.ct-catr .mv button.x{color:#FF8A8A;border-color:rgba(255,107,107,.35)}",
    "@media(max-width:900px){.ct-g2{grid-template-columns:1fr}.ct-wm{grid-template-columns:24px 1fr 1fr;row-gap:6px}.ct-wm.h{display:none}.ct-wm .ck{grid-column:span 2}.ct-wm .lb{grid-column:span 2}.ct-wm .ct-csel{max-width:none;height:36px}}",
    "@media(max-width:640px){.ct-cbt{display:none}.ct-kpi{grid-template-columns:1fr 1fr}.ct-bar{grid-template-columns:1fr 1.3fr 54px}.ct{padding:14px 12px 70px}}",
    "@media(prefers-reduced-motion:reduce){.ct *,.ct-ov,.ct-md{animation:none!important;transition:none!important}}"
  ].join('\n');
  if (!document.getElementById('ct-css')) { var st = document.createElement('style'); st.id = 'ct-css'; st.textContent = CSS; document.head.appendChild(st); }

  // 주간 미션 종류 (stats 와 같아요)
  var WM_KIND = {
    games: { i: '🎮', n: '내전 판수', u: '판', d: '딥롤 기준 이번 주 내전 판수' },
    wins: { i: '🏆', n: '내전 승리', u: '승', d: '사이트 내전 결과 기준 승리 수' },
    host: { i: '🎙️', n: '내전 진행', u: '회', d: '진행자로 연결된 내전 (4단계 이상 · 쫑 제외)' },
    lane: { i: '🧭', n: '라인 플레이', u: '판', d: '라인고정 배정 라인, 아니면 참가할 때 고른 주 라인' },
    type: { i: '🗂️', n: '종류별 내전', u: '판', d: '칼바람 · 일반 · 내전 종류별 판수' },
    dcjoin: { i: '💬', n: '디스코드 참가', u: '회', d: '디스코드 내전 포스트에서 참가한 내전 수 (대기 포함)' },
    attend: { i: '📅', n: '지갑 출석', u: '일', d: '이번 주 지갑 출석 보상을 받은 날 수' },
    send: { i: '💸', n: '송금', u: '명', d: '이번 주 포인트를 보낸 서로 다른 사람 수' },
    buy: { i: '🛍️', n: '상점 구매', u: '회', d: '이번 주 본인이 직접 산 횟수' },
    bet: { i: '🎲', n: '멸망전 배팅', u: '경기', d: '이번 주 배팅한 경기 수 (전부 뺀 경기는 제외)' },
    bethit: { i: '🎯', n: '배팅 적중', u: '회', d: '이번 주 정산된 경기 중 맞힌 수' },
    clean: { i: '🕊️', n: '클린 내전', u: '판', d: '이번 주 사법부 처분 없이 내전 판수 (처분이 생기면 못 받아요)' },
    czplay: { i: '🎰', n: '카지노 플레이', u: '판', d: '이번 주 카지노에서 한 판 수' },
    czwin: { i: '🃏', n: '카지노 승리', u: '판', d: '이번 주 카지노에서 순이익이 난 판 수' }
  };
  var WM_ORDER = ['games', 'wins', 'host', 'lane', 'type', 'dcjoin', 'attend', 'send', 'buy', 'bet', 'bethit', 'clean', 'czplay', 'czwin'];
  var CZ_GAMES = { '': '모든 게임', bj: '블랙잭', rl: '룰렛', shell: '야바위', hilo: '하이로우', dice: '주사위 예측', oe: '홀짝(예전)' };
  var SLOTS = { '': '모든 부위', card: '멤버카드', stats: '전적 페이지', wallet: '지갑' };
  // 업적 자동 확인 조건 (서버 _ACH_COND 와 같아요)
  var COND = {
    min_games: { g: '⚔️ 내전', l: '내전 총 판수', u: '판' }, period_games: { g: '⚔️ 내전', l: '기간 내 내전 판수', u: '판', period: 1 },
    cz_plays: { g: '🎰 카지노', l: '카지노 플레이', u: '판', p: 'game' }, cz_wins: { g: '🎰 카지노', l: '카지노 승리', u: '판', p: 'game' }, cz_bet: { g: '🎰 카지노', l: '카지노 누적 베팅', u: 'pt' }, cz_bigwin: { g: '🎰 카지노', l: '카지노 한 판 최고 순이익', u: 'pt' },
    cosm_items: { g: '🎨 치장', l: '치장 수집', u: '개', p: 'slot' }, cosm_champs: { g: '🎨 치장', l: '서로 다른 챔피언 치장 수집', u: '명', p: 'slot' },
    pt_bal: { g: '🪙 포인트', l: '지갑 잔액', u: 'pt' }, pt_earn: { g: '🪙 포인트', l: '지금까지 받은 포인트', u: 'pt' }, att_streak: { g: '🪙 포인트', l: '연속 출석', u: '일' }, shop_buy: { g: '🪙 포인트', l: '상점 구매 (환불 제외)', u: '회' },
    ach_count: { g: '🏆 활동', l: '가진 업적 수', u: '개' }, wm_claims: { g: '🏆 활동', l: '주간 미션 누적 수령', u: '개' }, doom_hit: { g: '🏆 활동', l: '멸망전 배팅 적중', u: '회' }, cal_bd: { g: '🏆 활동', l: '캘린더에 생일 등록', u: '회' }
  };
  function condText(c) { var d = COND[c.type]; if (!d) return c.type; var pn = d.p === 'game' ? (c.param ? CZ_GAMES[c.param] + ' ' : '') : d.p === 'slot' ? (c.param ? SLOTS[c.param] + ' ' : '') : ''; return (d.period ? (c.dateFrom || '?') + '~' + (c.dateTo || '?') + ' ' : '') + pn + d.l + ' ' + fmt(c.value) + d.u + '+'; }
  var LANE = { top: '탑', jg: '정글', mid: '미드', bot: '원딜', sup: '서폿' };
  var GT = { instant: ['⚡', '바로 수령', '멤버가 버튼을 누르면 바로 받아요'], auto_condition: ['🔍', '조건 자동 확인', '신청하면 조건을 확인해서 맞으면 바로 받아요'], approval: ['📝', '관리자 승인', '신청하면 관리자가 승인 · 거절해요'] };

  var T = { cid: '', me: null, tab: 'dash', dash: null, ad: null, wm: null, types: [], log: null, admins: null, aq: '', rf: 'pending', wcats: [], acf: 'all', wcf: 'all' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function dt(t) { if (!t) return '-'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function toast(m) { var d = document.createElement('div'); d.className = 'ct-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function tok() { try { return localStorage.getItem('injeong_session_token') || ''; } catch (e) { return ''; } }
  async function post(b) {
    var r = await fetch(API + '/content', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok() }, body: JSON.stringify(Object.assign({ cid: T.cid, token: tok() }, b)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) throw new Error(j.error || ('오류 ' + r.status));
    return j;
  }
  function root() { return document.getElementById('ct-root'); }
  function can() { return !!(T.me && T.me.can); }
  function icon(a, lg) { return '<span class="ct-ic' + (lg ? ' lg' : '') + '">' + (a && a.imageUrl ? '<img src="' + esc(a.imageUrl) + '" alt="" loading="lazy">' : esc((a && a.icon) || '🏆')) + '</span>'; }
  function stars(n) { n = Math.max(1, Math.min(10, n || 1)); return '<span class="ct-star">★ 명예 ' + n + '성</span>'; }
  function ovOpen(html) { ovClose(); var o = document.createElement('div'); o.className = 'ct-ov'; o.id = 'ct-ov'; o.innerHTML = '<div class="ct-md" role="dialog" aria-modal="true">' + html + '</div>'; o.onclick = function (e) { if (e.target === o) ovClose(); }; document.body.appendChild(o); }
  function ovClose() { var o = document.getElementById('ct-ov'); if (o) o.remove(); }
  window.ctClose = ovClose;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ovClose(); });

  // ══ 첫 화면 ══
  window.ctOpen = async function (cid) {
    T.cid = cid;
    root().innerHTML = '<div class="ct"><div class="ct-load"><i></i><br>컨텐츠 기획부 여는 중…</div></div>';
    try { T.me = await post({ op: 'me' }); } catch (e) { root().innerHTML = '<div class="ct"><div class="ct-empty">⚠️ ' + esc(e.message) + '<br><a href="/" style="color:#4FE0B8">룽잉닷컴 홈으로</a></div></div>'; return; }
    if (T.me.cname) { document.title = '컨텐츠 기획부 · ' + T.me.cname; try { localStorage.setItem('pt_cname_' + T.cid, T.me.cname); } catch (e) {} }
    render(); loadTab();
  };
  window.ctTab = function (t) { T.tab = t; render(); loadTab(); };
  window.ctReload = function () { T.dash = null; T.ad = null; T.wm = null; T.log = null; render(); loadTab(); };
  async function loadTab() {
    try {
      if (T.tab === 'dash' && !T.dash) { T.dash = await post({ op: 'dash' }); }
      else if ((T.tab === 'ach' || T.tab === 'req') && !T.ad) { T.ad = await post({ op: 'ach-data' }); }
      else if (T.tab === 'wm' && !T.wm) {
        var r = await fetch(API + '/weekly-mission-config-read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ communityId: T.cid }) });
        var j = await r.json(); T.types = j.types || []; T.wcats = j.cats || []; T.wm = norm(j.data); T.wm0 = JSON.stringify(T.wm);
      }
      else if (T.tab === 'log' && !T.log) { var l = await post({ op: 'log' }); T.log = l.list; T.logMore = l.more; }
      else if (T.tab === 'perm' && !T.admins && T.me.isMaster) { T.admins = (await post({ op: 'mgr-list' })).admins; }
      else return;
    } catch (e) { toast(e.message); }
    render();
  }
  function norm(d) {
    var L = Array.isArray(d) ? d : Object.values(d || {});
    return L.filter(function (m) { return m && Number(m.threshold) >= 1; }).map(function (m) { return { id: m.id || '', kind: WM_KIND[m.kind] ? m.kind : 'games', param: m.param || '', threshold: Math.floor(Number(m.threshold)), emoji: m.emoji || '', label: m.label || '', ptsOn: !!m.ptsOn, pts: m.pts || 0, cat: m.cat || '' }; });
  }

  // ══ 🗂️ 카테고리 (업적 · 주간 미션 공통) ══
  //   chips: 전체 · 카테고리들(순서대로) · 미분류(있을 때만) · 관리 버튼(고칠 수 있는 사람만)
  function catsOf(kind) { return kind === 'ach' ? ((T.ad && T.ad.cats) || []) : (T.wcats || []); }
  function catKey(cats, id) { return id && cats.some(function (c) { return c.id === id; }) ? id : '_none'; }
  function catName(cats, id) { var c = cats.find(function (x) { return x.id === id; }); return c ? ((c.icon ? c.icon + ' ' : '') + c.name) : '📁 미분류'; }
  function catBar(kind, items, sel) {
    var cats = catsOf(kind), cnt = { _none: 0 };
    items.forEach(function (x) { var k = catKey(cats, x.cat); cnt[k] = (cnt[k] || 0) + 1; });
    var fn = kind === 'ach' ? 'ctAcf' : 'ctWcf';
    var b = function (id, label, n) { return '<button type="button" class="' + (sel === id ? 'on' : '') + '" onclick="' + fn + '(\'' + id + '\')">' + label + ' <em>' + (n || 0) + '</em></button>'; };
    return '<div class="ct-cb"><div class="ct-cbs" role="tablist">' + b('all', '전체', items.length) +
      cats.map(function (c) { return b(c.id, (c.icon ? esc(c.icon) + ' ' : '') + esc(c.name), cnt[c.id]); }).join('') +
      (cnt._none && cats.length ? b('_none', '📁 미분류', cnt._none) : '') + '</div>' +
      (can() ? '<button class="ct-b" onclick="ctCats(\'' + kind + '\')" title="카테고리 관리">🗂️<span class="ct-cbt"> 카테고리 관리</span></button>' : '') + '</div>';
  }
  function catPass(kind, x, sel) { return sel === 'all' || catKey(catsOf(kind), x.cat) === sel; }
  function catSel(kind, cur, on) {
    var cats = catsOf(kind);
    return '<select class="ct-csel" onchange="' + on + '"' + (can() ? '' : ' disabled') + '><option value="">📁 미분류</option>' +
      cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (cur === c.id ? ' selected' : '') + '>' + (c.icon ? esc(c.icon) + ' ' : '') + esc(c.name) + '</option>'; }).join('') + '</select>';
  }
  window.ctAcf = function (k) { T.acf = k; render(); };
  window.ctWcf = function (k) { T.wcf = k; render(); };
  // 카테고리 관리 창: 이름 · 이모지 · 순서 · 빼기 (빠진 카테고리에 있던 건 "미분류"가 돼요)
  var CK = null;
  window.ctCats = function (kind) { CK = { kind: kind, L: JSON.parse(JSON.stringify(catsOf(kind))) }; drawCats(); };
  function drawCats() {
    var L = CK.L, nm = CK.kind === 'ach' ? '업적' : '주간 미션';
    ovOpen('<div class="mh"><h2>🗂️ ' + nm + ' 카테고리</h2><button class="x" onclick="ctClose()" aria-label="닫기">×</button></div>' +
      '<div style="font-size:12px;color:#8B95A3;line-height:1.6">stats 페이지에서 이 순서대로 탭이 생겨요 · 최대 20개<br>카테고리를 빼면 그 안에 있던 ' + nm + '은 <b>미분류</b>가 돼요</div>' +
      '<div class="ct-catl" id="ct-catl">' + (L.length ? L.map(function (c, i) {
        return '<div class="ct-catr"><span class="no">' + (i + 1) + '</span><input class="ct-in" maxlength="8" placeholder="📁" value="' + esc(c.icon) + '" oninput="ctCatE(' + i + ',\'icon\',this.value)">' +
          '<input class="ct-in" maxlength="20" placeholder="카테고리 이름" value="' + esc(c.name) + '" oninput="ctCatE(' + i + ',\'name\',this.value)">' +
          '<div class="mv"><button title="위로" onclick="ctCatMv(' + i + ',-1)"' + (i ? '' : ' disabled') + '>▲</button><button title="아래로" onclick="ctCatMv(' + i + ',1)"' + (i < L.length - 1 ? '' : ' disabled') + '>▼</button><button class="x" title="빼기" onclick="ctCatDel(' + i + ')">✕</button></div></div>';
      }).join('') : '<div class="ct-empty">카테고리가 없어요 · 아래에서 추가해 보세요</div>') + '</div>' +
      '<button type="button" class="ct-b" onclick="ctCatAdd()"' + (L.length >= 20 ? ' disabled' : '') + '>＋ 카테고리 추가</button>' +
      '<div class="ma"><button class="ct-b" onclick="ctClose()">취소</button><button class="ct-b pri" id="ct-cat-save" onclick="ctCatSave()">저장</button></div>');
  }
  window.ctCatE = function (i, k, v) { if (CK.L[i]) CK.L[i][k] = v; };
  window.ctCatAdd = function () { if (CK.L.length >= 20) return; CK.L.push({ id: '', name: '', icon: '' }); drawCats(); var r = document.querySelectorAll('#ct-catl .ct-catr input:nth-of-type(2)'); if (r.length) r[r.length - 1].focus(); };
  window.ctCatDel = function (i) { CK.L.splice(i, 1); drawCats(); };
  window.ctCatMv = function (i, d) { var j = i + d; if (j < 0 || j >= CK.L.length) return; var x = CK.L[i]; CK.L[i] = CK.L[j]; CK.L[j] = x; drawCats(); };
  window.ctCatSave = async function () {
    var L = CK.L.map(function (c) { return { id: c.id, name: String(c.name || '').trim(), icon: String(c.icon || '').trim() }; });
    if (L.some(function (c) { return !c.name; })) return toast('카테고리 이름을 넣어 주세요');
    var nm = L.map(function (c) { return c.name; }); if (nm.some(function (n, i) { return nm.indexOf(n) !== i; })) return toast('이름이 같은 카테고리가 있어요');
    var b = document.getElementById('ct-cat-save'); if (b) { b.disabled = true; b.textContent = '저장 중…'; }
    try {
      var j = await post({ op: 'cats-save', kind: CK.kind, cats: L });
      if (CK.kind === 'ach') { if (T.ad) T.ad.cats = j.cats; if (T.acf !== 'all' && T.acf !== '_none' && !j.cats.some(function (c) { return c.id === T.acf; })) T.acf = 'all'; }
      else { T.wcats = j.cats; if (T.wcf !== 'all' && T.wcf !== '_none' && !j.cats.some(function (c) { return c.id === T.wcf; })) T.wcf = 'all'; }
      ovClose(); toast('카테고리를 저장했어요'); T.log = null; render();
    } catch (e) { toast(e.message); if (b) { b.disabled = false; b.textContent = '저장'; } }
  };
  function render() {
    var m = T.me, nPend = T.ad ? T.ad.reqs.filter(function (r) { return r.status === 'pending'; }).length : (T.dash ? T.dash.pending : 0);
    var tabs = [['dash', '📊 현황'], ['wm', '🎯 주간 미션'], ['ach', '🏆 업적'], ['req', '📥 수령 요청'], ['log', '🧾 기록']].concat(m.isMaster ? [['perm', '🔑 기획 관리자']] : []);
    var h = '<div class="ct"><div class="ct-top"><h1>🎯 컨텐츠 기획부<em>' + esc(m.cname || '') + '</em></h1><span class="sp"></span>' +
      '<span class="ct-me' + (m.can ? ' can' : '') + '">' + (m.isMaster ? '👑 마스터' : m.can ? '✏️ 기획 관리자 · ' + esc(m.nick) : '👀 조회만 · ' + esc(m.nick)) + '</span>' +
      '<button class="ct-b" onclick="ctReload()">↻ 새로고침</button></div>' +
      '<div class="ct-tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" class="' + (T.tab === t[0] ? 'on' : '') + '" onclick="ctTab(\'' + t[0] + '\')">' + t[1] + (t[0] === 'req' && nPend ? '<em>' + nPend + '</em>' : '') + '</button>'; }).join('') + '</div>';
    h += '<div class="ct-pledge"><i>🤝</i><span>룽잉닷컴엔 돈을 받는 <b>광고 · 유료 홍보가 일체 없어요.</b> 주간 미션과 업적도 오로지 <b>커뮤니티 활성화</b>와 <b>롤 친목 커뮤니티 생태계</b>를 위한 거예요.</span></div>';
    if (!m.can && T.tab !== 'perm') h += '<div class="ct-ro"><span>🔒 조회만 할 수 있어요 · 주간 미션 · 업적을 고치려면 마스터에게 <b>기획 관리자</b> 권한을 받아 주세요</span></div>';
    h += '<div class="ct-in-anim" key="' + T.tab + '">';
    if (T.tab === 'dash') h += dashHtml();
    else if (T.tab === 'wm') h += wmHtml();
    else if (T.tab === 'ach') h += achHtml();
    else if (T.tab === 'req') h += reqHtml();
    else if (T.tab === 'log') h += logHtml();
    else if (T.tab === 'perm') h += permHtml();
    root().innerHTML = h + '</div></div>';
  }
  var LOAD = '<div class="ct-load"><i></i><br>불러오는 중…</div>';

  // ══ 📊 현황 ══
  function dashHtml() {
    var d = T.dash; if (!d) return LOAD;
    var mx = Math.max(1, d.members), wmax = Math.max(1, Math.max.apply(null, d.weeks.map(function (w) { return w.n; })));
    var h = '<div class="ct-kpi"><div class="ct-k"><small>이번 주 미션 받은 사람</small><b>' + fmt(d.wkPeople) + '</b><span>멤버 ' + fmt(d.members) + '명 중</span></div>' +
      '<div class="ct-k"><small>주간 미션</small><b>' + d.missions.length + '</b><span>' + d.missions.filter(function (x) { return x.ptsOn; }).length + '개 포인트 보상</span></div>' +
      '<div class="ct-k"><small>업적</small><b>' + d.achs.length + '</b><span>보유 ' + fmt(d.achs.reduce(function (s, a) { return s + a.n; }, 0)) + '건</span></div>' +
      '<div class="ct-k" style="cursor:pointer" onclick="ctTab(\'req\')"><small>대기 중인 수령 요청</small><b style="color:' + (d.pending ? '#FFE08A' : 'inherit') + '">' + d.pending + '</b><span>눌러서 처리하기 →</span></div></div>';
    h += '<div class="ct-g2"><div class="ct-c"><h3>🎯 이번 주 미션 달성 <small style="color:#6B7684;font-weight:600">' + esc(d.week) + '</small></h3><p>미션별로 이번 주에 보상을 받은 사람 수예요 (멤버 대비)</p>' +
      (d.missions.length ? d.missions.map(function (m, i) { var k = WM_KIND[m.kind] || WM_KIND.games; return '<div class="ct-bar"><span>' + (m.emoji || k.i) + ' ' + esc(m.label || (k.n + ' ' + m.threshold + k.u)) + (m.ptsOn ? ' <span class="ct-tg pt">🪙 ' + fmt(m.pts) + '</span>' : '') + '</span><i><u style="width:' + Math.min(100, m.done / mx * 100) + '%;animation-delay:' + i * 60 + 'ms"></u></i><b>' + fmt(m.done) + '명</b></div>'; }).join('') : '<div class="ct-empty">주간 미션이 없어요</div>') + '</div>' +
      '<div class="ct-c"><h3>📈 최근 8주 미션 수령</h3><p>주마다 받은 미션 보상 건수예요</p><div class="ct-wk">' + d.weeks.map(function (w, i) { return '<div><b>' + fmt(w.n) + '</b><i style="height:' + Math.max(3, w.n / wmax * 100) + '%;animation-delay:' + i * 50 + 'ms"></i><small>' + esc(w.k.replace(/^\d{4}_/, '')) + '</small></div>'; }).join('') + '</div></div></div>';
    var top = d.achs.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 8);
    var A = {}; d.achs.forEach(function (a) { A[a.id] = a; });
    h += '<div class="ct-g2"><div class="ct-c"><h3>🏆 많이 가진 업적</h3>' + (top.length ? '<div class="ct-list">' + top.map(function (a) { return '<div class="ct-li">' + icon(a) + '<div><b>' + esc(a.title) + '</b><br>' + stars(a.stars) + '</div><span class="sp"></span><b>' + fmt(a.n) + '명</b></div>'; }).join('') + '</div>' : '<div class="ct-empty">업적이 없어요</div>') + '</div>' +
      '<div class="ct-c"><h3>🕒 최근 업적 획득</h3>' + (d.recent.length ? '<div class="ct-list">' + d.recent.map(function (r) { var a = A[r.ach] || {}; return '<div class="ct-li">' + icon(a) + '<div><b>' + esc(r.name || r.puu.slice(0, 10)) + '</b><br><small>' + esc(a.title || r.ach) + '</small></div><span class="sp"></span><small>' + dt(r.t) + '</small></div>'; }).join('') + '</div>' : '<div class="ct-empty">아직 없어요</div>') +
      (d.log.length ? '<h3 style="margin-top:14px">🧾 최근 기록</h3><div class="ct-list">' + d.log.slice(0, 6).map(function (l) { return '<div class="ct-li"><small>' + dt(l.t) + '</small><span>' + esc(l.m) + '</span><span class="sp"></span><small>' + esc(l.by) + '</small></div>'; }).join('') + '</div>' : '') + '</div></div>';
    return h;
  }

  // ══ 🎯 주간 미션 ══
  function wmHtml() {
    if (!T.wm) return LOAD;
    var c = can(), dis = c ? '' : ' disabled', dirty = JSON.stringify(T.wm) !== T.wm0;
    var h = '<div class="ct-c"><h3>🎯 주간 미션 <span class="sp"></span>' + (c ? '<button class="ct-b" onclick="ctWmAdd()">＋ 미션 추가</button><button class="ct-b pri" id="ct-wm-save" onclick="ctWmSave()"' + (dirty ? '' : ' disabled') + '>' + (dirty ? '💾 저장' : '저장됨') + '</button>' : '') + '</h3>' +
      '<p>매주 월요일에 새로 시작해요 · 달성 확인과 포인트 지급은 서버가 해요 · 최대 30개</p>' +
      catBar('wm', T.wm, T.wcf) +
      '<div class="ct-wm h"><span></span><span>종류</span><span>세부</span><span>목표</span><span>이모지</span><span>이름 (비우면 자동)</span><span>카테고리</span><span>포인트 보상</span><span></span></div>';
    if (!T.wm.length) h += '<div class="ct-empty">미션이 없어요' + (c ? ' · "＋ 미션 추가"로 만들어 보세요' : '') + '</div>';
    var vis = T.wm.map(function (m, i) { return catPass('wm', m, T.wcf) ? i : -1; }).filter(function (i) { return i >= 0; });
    if (T.wm.length && !vis.length) h += '<div class="ct-empty">이 카테고리에 미션이 없어요</div>';
    T.wm.forEach(function (m, i) {
      var vp = vis.indexOf(i); if (vp < 0) return;
      var k = WM_KIND[m.kind];
      var param = m.kind === 'lane' ? '<select class="ct-in" onchange="ctWm(' + i + ',\'param\',this.value)"' + dis + '>' + Object.keys(LANE).map(function (l) { return '<option value="' + l + '"' + (m.param === l ? ' selected' : '') + '>' + LANE[l] + '</option>'; }).join('') + '</select>'
        : (m.kind === 'czplay' || m.kind === 'czwin') ? '<select class="ct-in" onchange="ctWm(' + i + ',\'param\',this.value)"' + dis + '>' + Object.keys(CZ_GAMES).filter(function (g) { return g !== 'oe' || m.param === 'oe'; }).map(function (g) { return '<option value="' + g + '"' + ((m.param || '') === g ? ' selected' : '') + '>' + CZ_GAMES[g] + '</option>'; }).join('') + '</select>'
        : m.kind === 'type' ? '<select class="ct-in" onchange="ctWm(' + i + ',\'param\',this.value)"' + dis + '>' + (T.types.length ? T.types : [{ id: 'normal', name: '일반' }]).map(function (t) { return '<option value="' + esc(t.id) + '"' + (m.param === t.id ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</select>'
        : '<span class="kd">' + esc(k.d) + '</span>';
      h += '<div class="ct-wm" style="animation-delay:' + Math.min(i, 12) * 30 + 'ms"><span class="no">' + (i + 1) + '</span>' +
        '<select class="ct-in" onchange="ctWm(' + i + ',\'kind\',this.value)"' + dis + '>' + WM_ORDER.map(function (x) { return '<option value="' + x + '"' + (m.kind === x ? ' selected' : '') + '>' + WM_KIND[x].i + ' ' + WM_KIND[x].n + '</option>'; }).join('') + '</select>' +
        '<div>' + param + '</div>' +
        '<label class="ck"><input class="ct-in" type="number" min="1" max="500" value="' + m.threshold + '" oninput="ctWm(' + i + ',\'threshold\',this.value)"' + dis + ' style="width:62px">' + esc(k.u) + '</label>' +
        '<input class="ct-in" maxlength="8" value="' + esc(m.emoji) + '" placeholder="' + k.i + '" oninput="ctWm(' + i + ',\'emoji\',this.value)"' + dis + '>' +
        '<input class="ct-in lb" maxlength="40" value="' + esc(m.label) + '" placeholder="' + esc(k.n + ' ' + m.threshold + k.u) + '" oninput="ctWm(' + i + ',\'label\',this.value)"' + dis + '>' +
        catSel('wm', catKey(catsOf('wm'), m.cat) === '_none' ? '' : m.cat, 'ctWm(' + i + ',\'cat\',this.value)') +
        '<label class="ck"><input type="checkbox"' + (m.ptsOn ? ' checked' : '') + ' onchange="ctWm(' + i + ',\'ptsOn\',this.checked)"' + dis + '><input class="ct-in" type="number" min="0" value="' + (m.pts || '') + '" placeholder="0" oninput="ctWm(' + i + ',\'pts\',this.value)"' + (c && m.ptsOn ? '' : ' disabled') + '></label>' +
        (c ? '<div class="mv"><button title="위로" onclick="ctWmMv(' + i + ',-1)"' + (vp ? '' : ' disabled') + '>▲</button><button title="아래로" onclick="ctWmMv(' + i + ',1)"' + (vp < vis.length - 1 ? '' : ' disabled') + '>▼</button><button class="x" title="삭제" onclick="ctWmDel(' + i + ')">✕</button></div>' : '<span></span>') + '</div>';
    });
    return h + '</div>';
  }
  function wmDirty() { var b = document.getElementById('ct-wm-save'); if (b) { var d = JSON.stringify(T.wm) !== T.wm0; b.disabled = !d; b.textContent = d ? '💾 저장' : '저장됨'; } }
  window.ctWm = function (i, k, v) {
    var m = T.wm[i]; if (!m) return;
    if (k === 'threshold') m.threshold = Math.max(1, Math.min(500, parseInt(v, 10) || 1));
    else if (k === 'pts') m.pts = Math.max(0, parseInt(v, 10) || 0);
    else if (k === 'ptsOn') { m.ptsOn = !!v; render(); return; }
    else if (k === 'cat') { m.cat = v || ''; if (T.wcf !== 'all') { render(); return; } }
    else if (k === 'kind') { m.kind = v; m.param = v === 'lane' ? 'top' : v === 'type' ? ((T.types[0] || {}).id || 'normal') : ''; m.id = ''; render(); return; }
    else m[k] = v;
    wmDirty();
  };
  window.ctWmAdd = function () { if (T.wm.length >= 30) return toast('최대 30개까지예요'); T.wm.push({ id: '', kind: 'games', param: '', threshold: 5, emoji: '', label: '', ptsOn: false, pts: 0, cat: (T.wcf !== 'all' && T.wcf !== '_none') ? T.wcf : '' }); render(); };
  window.ctWmDel = function (i) { if (!confirm('이 미션을 뺄까요? (저장해야 반영돼요)')) return; T.wm.splice(i, 1); render(); };
  // 카테고리로 걸러 보고 있으면, 보이는 바로 옆 미션과 자리를 바꿔요
  window.ctWmMv = function (i, d) { var j = i + d; while (j >= 0 && j < T.wm.length && !catPass('wm', T.wm[j], T.wcf)) j += d; if (j < 0 || j >= T.wm.length) return; var x = T.wm[i]; T.wm[i] = T.wm[j]; T.wm[j] = x; render(); };
  window.ctWmSave = async function () {
    var bad = T.wm.find(function (m) { return m.ptsOn && !(m.pts > 0); }); if (bad) return toast('포인트 보상을 켠 미션은 금액을 넣어 주세요');
    var b = document.getElementById('ct-wm-save'); if (b) { b.disabled = true; b.textContent = '저장 중…'; }
    try {
      var r = await fetch(API + '/weekly-mission-config-write', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ communityId: T.cid, token: tok(), missions: T.wm }) });
      var j = await r.json(); if (!j.ok) throw new Error(j.error || '저장하지 못했어요');
      toast('주간 미션을 저장했어요'); T.wm = null; T.dash = null; loadTab();
    } catch (e) { toast(e.message); wmDirty(); }
  };

  // ══ 🏆 업적 ══
  function achHtml() {
    var d = T.ad; if (!d) return LOAD;
    var c = can(), q = T.aq.trim().toLowerCase();
    var L = d.achs.slice().sort(function (a, b) { return (b.stars || 0) - (a.stars || 0) || (b.createdAt || 0) - (a.createdAt || 0); }).filter(function (a) { return (!q || String(a.title + ' ' + (a.desc || '')).toLowerCase().indexOf(q) >= 0) && catPass('ach', a, T.acf); });
    var h = '<div class="ct-c" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input class="ct-in" style="max-width:300px" placeholder="업적 찾기" value="' + esc(T.aq) + '" oninput="ctAq(this.value)"><span style="flex:1"></span><span style="font-size:12px;color:#8B95A3">업적 ' + d.achs.length + '개</span>' + (c ? '<button class="ct-b pri" onclick="ctAchEdit()">＋ 업적 만들기</button>' : '') + '</div>' + catBar('ach', d.achs, T.acf);
    if (!L.length) return h + '<div class="ct-empty">' + (d.achs.length ? (q ? '찾는 업적이 없어요' : '이 카테고리에 업적이 없어요') : '아직 업적이 없어요') + '</div>';
    return h + '<div class="ct-agrid">' + L.map(function (a, i) {
      var n = (d.holders[a.id] || []).length, g = GT[a.grantType || 'instant'] || GT.instant;
      var cs = c ? catSel('ach', catKey(catsOf('ach'), a.cat) === '_none' ? '' : a.cat, 'ctAchCat(\'' + esc(a.id) + '\',this)') : '<span class="ct-tg cat">' + esc(catName(catsOf('ach'), a.cat)) + '</span>';
      return '<div class="ct-ac ct-in-anim" style="animation-delay:' + Math.min(i, 15) * 30 + 'ms"><div class="hd">' + icon(a, true) + '<div style="min-width:0;flex:1"><b>' + esc(a.title) + '</b>' + stars(a.stars) + '</div><span class="ct-acat" title="카테고리">' + cs + '</span></div>' +
        '<div class="ds">' + esc(a.desc || '') + '</div><div class="ct-tags"><span class="ct-tg' + (a.grantType === 'approval' ? ' ap' : a.grantType === 'auto_condition' ? ' au' : '') + '">' + g[0] + ' ' + g[1] + '</span>' + (a.ptsOn ? '<span class="ct-tg pt">🪙 ' + fmt(a.pts) + '</span>' : '') +
        (a.conditions ? a.conditions.map(function (x) { return '<span class="ct-tg au">' + esc(condText(x)) + '</span>'; }).join('') : '') + '</div>' +
        '<div class="ft"><span class="n" style="cursor:pointer" onclick="ctHolders(\'' + esc(a.id) + '\')">👥 ' + n + '명 보유 ›</span>' + (c ? '<button class="ct-b sm ok" onclick="ctGrant(\'' + esc(a.id) + '\')">지급</button><button class="ct-b sm" onclick="ctAchEdit(\'' + esc(a.id) + '\')">수정</button><button class="ct-b sm dn" onclick="ctAchDel(\'' + esc(a.id) + '\')">삭제</button>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  window.ctAq = function (v) { T.aq = v; var p = document.activeElement && document.activeElement.selectionStart; render(); var i = document.querySelector('.ct-c input.ct-in'); if (i) { i.focus(); try { i.setSelectionRange(p, p); } catch (e) {} } };
  // 카드에서 바로 분류 바꾸기
  window.ctAchCat = async function (id, sel) {
    var a = T.ad.achs.find(function (x) { return x.id === id; }); if (!a) return;
    var prev = a.cat || '', v = sel.value; sel.disabled = true;
    try { await post({ op: 'ach-cat', ids: [id], cat: v || null }); a.cat = v || null; toast('"' + a.title + '" → ' + catName(catsOf('ach'), v)); T.log = null; render(); }
    catch (e) { toast(e.message); sel.value = prev; sel.disabled = false; }
  };
  var E = null;
  window.ctAchEdit = function (id) {
    var a = id ? T.ad.achs.find(function (x) { return x.id === id; }) : null;
    E = { id: id || '', title: a ? a.title : '', desc: a ? a.desc || '' : '', stars: a ? a.stars || 1 : 1, icon: a ? a.icon || '' : '🏆', imageUrl: a ? a.imageUrl || '' : '', bigImageUrl: a ? a.bigImageUrl || '' : '',
      ptsOn: !!(a && a.ptsOn), pts: a ? a.pts || 0 : 0, grantType: a ? a.grantType || 'instant' : 'instant', cat: a ? (catKey(catsOf('ach'), a.cat) === '_none' ? '' : a.cat) : ((T.acf !== 'all' && T.acf !== '_none') ? T.acf : ''), conditions: a && a.conditions ? JSON.parse(JSON.stringify(a.conditions)) : [], it: a && a.imageUrl ? 'img' : 'emoji' };
    drawEdit();
  };
  function drawEdit() {
    var g = E.grantType;
    ovOpen('<div class="mh"><h2>' + (E.id ? '🏆 업적 수정' : '🏆 업적 만들기') + '</h2><button class="x" onclick="ctClose()" aria-label="닫기">×</button></div>' +
      '<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px">' + icon(E, true) + '<div><b style="font-size:15px">' + esc(E.title || '업적 이름') + '</b><br>' + stars(E.stars) + '</div></div>' +
      '<div class="ct-f"><label class="ct-lb">업적 이름<input class="ct-in" maxlength="40" value="' + esc(E.title) + '" oninput="ctE(\'title\',this.value)"></label><label class="ct-lb">명예 (1~10성)<span class="ct-stars">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return '<button type="button" class="' + (n <= E.stars ? 'on' : '') + '" onclick="ctE(\'stars\',' + n + ',1)">' + n + '</button>'; }).join('') + '</span></label></div>' +
      '<label class="ct-lb" style="margin-top:10px">🗂️ 카테고리<span>' + catSel('ach', E.cat, 'ctE(\'cat\',this.value)').replace('class="ct-csel"', 'class="ct-csel" style="height:36px;max-width:240px"') + '</span></label>' +
      '<label class="ct-lb" style="margin-top:10px">설명<textarea class="ct-in" maxlength="200" oninput="ctE(\'desc\',this.value)">' + esc(E.desc) + '</textarea></label>' +
      '<div class="ct-lb" style="margin-top:10px">아이콘<div class="ct-seg"><button type="button" class="' + (E.it === 'emoji' ? 'on' : '') + '" onclick="ctE(\'it\',\'emoji\',1)">😀 이모지</button><button type="button" class="' + (E.it === 'img' ? 'on' : '') + '" onclick="ctE(\'it\',\'img\',1)">🖼️ 이미지</button></div>' +
      (E.it === 'emoji' ? '<input class="ct-in" maxlength="8" style="max-width:140px" value="' + esc(E.icon) + '" oninput="ctE(\'icon\',this.value)">' : '<div style="display:flex;gap:6px;align-items:center"><button type="button" class="ct-b" onclick="ctImg(\'imageUrl\')">이미지 고르기</button><small>' + (E.imageUrl ? esc(decodeURIComponent(E.imageUrl.replace(/.*\//, ''))) : '고르지 않음') + '</small></div>') + '</div>' +
      '<div class="ct-lb" style="margin-top:10px">큰 이미지 <small>(선택 · 업적 상세에 크게 보여요)</small><div style="display:flex;gap:6px;align-items:center"><button type="button" class="ct-b" onclick="ctImg(\'bigImageUrl\')">이미지 고르기</button>' + (E.bigImageUrl ? '<small>' + esc(decodeURIComponent(E.bigImageUrl.replace(/.*\//, ''))) + '</small><button type="button" class="ct-b sm" onclick="ctE(\'bigImageUrl\',\'\',1)">빼기</button>' : '<small>없음</small>') + '</div></div>' +
      '<div class="ct-lb" style="margin-top:10px">🪙 포인트 보상<label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox"' + (E.ptsOn ? ' checked' : '') + ' onchange="ctE(\'ptsOn\',this.checked,1)"> 받으면 지갑에 포인트도 줘요<input class="ct-in" type="number" min="0" style="max-width:130px" value="' + (E.pts || '') + '" oninput="ctE(\'pts\',this.value)"' + (E.ptsOn ? '' : ' disabled') + '></label></div>' +
      '<div class="ct-lb" style="margin-top:10px">수령 방식<div class="ct-seg">' + Object.keys(GT).map(function (k) { return '<button type="button" class="' + (g === k ? 'on' : '') + '" onclick="ctE(\'grantType\',\'' + k + '\',1)">' + GT[k][0] + ' ' + GT[k][1] + '</button>'; }).join('') + '</div><small>' + GT[g][2] + '</small></div>' +
      (g === 'auto_condition' ? '<div class="ct-lb" style="margin-top:10px">자동 확인 조건 <small>모두 맞아야 받아요 · 서버가 직접 확인해요</small>' + E.conditions.map(function (c, i) {
        var d = COND[c.type] || COND.min_games, grp = {}; Object.keys(COND).forEach(function (k) { (grp[COND[k].g] = grp[COND[k].g] || []).push(k); });
        return '<div class="ct-cond"><select class="ct-in" style="max-width:230px" onchange="ctCond(' + i + ',\'type\',this.value,1)">' + Object.keys(grp).map(function (gn) { return '<optgroup label="' + gn + '">' + grp[gn].map(function (k) { return '<option value="' + k + '"' + (c.type === k ? ' selected' : '') + '>' + COND[k].l + '</option>'; }).join('') + '</optgroup>'; }).join('') + '</select>' +
          (d.p ? '<select class="ct-in" style="max-width:140px" onchange="ctCond(' + i + ',\'param\',this.value)">' + Object.keys(d.p === 'game' ? CZ_GAMES : SLOTS).filter(function (k) { return !(d.p === 'game' && k === 'oe' && c.param !== 'oe'); }).map(function (k) { var L = d.p === 'game' ? CZ_GAMES : SLOTS; return '<option value="' + k + '"' + ((c.param || '') === k ? ' selected' : '') + '>' + L[k] + '</option>'; }).join('') + '</select>' : '') +
          (d.period ? '<input class="ct-in" type="date" style="max-width:150px" value="' + esc(c.dateFrom || '') + '" onchange="ctCond(' + i + ',\'dateFrom\',this.value)">~<input class="ct-in" type="date" style="max-width:150px" value="' + esc(c.dateTo || '') + '" onchange="ctCond(' + i + ',\'dateTo\',this.value)">' : '') +
          '<input class="ct-in" type="number" min="1" style="max-width:110px" value="' + (c.value || '') + '" oninput="ctCond(' + i + ',\'value\',this.value)">' + esc(d.u) + ' 이상<button type="button" class="ct-b sm dn" onclick="ctCondDel(' + i + ')">✕</button></div>';
      }).join('') + '<button type="button" class="ct-b sm" style="align-self:flex-start" onclick="ctCondAdd()">＋ 조건 추가</button></div>' : '') +
      '<div class="ma"><button class="ct-b" onclick="ctClose()">취소</button><button class="ct-b pri" id="ct-e-save" onclick="ctAchSave()">' + (E.id ? '저장' : '만들기') + '</button></div>');
  }
  window.ctE = function (k, v, redraw) { if (k === 'stars') v = +v; if (k === 'pts') v = parseInt(v, 10) || 0; E[k] = v; if (k === 'it' && v === 'emoji') E.imageUrl = ''; if (redraw) drawEdit(); };
  window.ctCond = function (i, k, v, redraw) { var c = E.conditions[i]; if (!c) return; c[k] = k === 'value' ? (parseInt(v, 10) || '') : v; if (k === 'type') { c.param = ''; if (v !== 'period_games') { delete c.dateFrom; delete c.dateTo; } } if (redraw) drawEdit(); };
  window.ctCondAdd = function () { E.conditions.push({ type: 'min_games', value: '' }); drawEdit(); };
  window.ctCondDel = function (i) { E.conditions.splice(i, 1); drawEdit(); };
  var _imgs = null, _imgK = 'imageUrl', _imgSel = '';
  window.ctImg = async function (k) {
    _imgK = k; _imgSel = E[k] || '';
    var keep = JSON.parse(JSON.stringify(E));
    ovOpen('<div class="mh"><h2>🖼️ 이미지 고르기</h2><button class="x" onclick="ctImgBack()" aria-label="닫기">×</button></div><div style="font-size:12px;color:#8B95A3">GitHub image asset/achievements 폴더의 이미지예요</div><div class="ct-imgs" id="ct-imgs">' + LOAD + '</div>' +
      '<div class="ma"><button class="ct-b" onclick="ctImgBack()">돌아가기</button><button class="ct-b pri" onclick="ctImgOk()">고르기</button></div>');
    E = keep;
    try {
      if (!_imgs) { var r = await fetch(IMG_API, { headers: { Accept: 'application/vnd.github.v3+json' } }); if (!r.ok) throw new Error('GitHub 오류 ' + r.status); _imgs = (await r.json()).filter(function (f) { return /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name); }); }
      var g = document.getElementById('ct-imgs'); if (!g) return;
      g.innerHTML = _imgs.length ? _imgs.map(function (f) { var u = IMG_BASE + encodeURIComponent(f.name); return '<button type="button" class="' + (u === _imgSel ? 'on' : '') + '" data-u="' + esc(u) + '" onclick="ctImgPick(this)"><img src="' + esc(u) + '" alt="" loading="lazy">' + esc(f.name) + '</button>'; }).join('') : '<div class="ct-empty">이미지가 없어요</div>';
    } catch (e) { var g2 = document.getElementById('ct-imgs'); if (g2) g2.innerHTML = '<div class="ct-empty">불러오지 못했어요 · ' + esc(e.message) + '</div>'; }
  };
  window.ctImgPick = function (b) { _imgSel = b.getAttribute('data-u'); document.querySelectorAll('#ct-imgs button').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  window.ctImgOk = function () { if (_imgSel) { E[_imgK] = _imgSel; if (_imgK === 'imageUrl') E.it = 'img'; } drawEdit(); };
  window.ctImgBack = function () { drawEdit(); };
  window.ctAchSave = async function () {
    if (!String(E.title).trim()) return toast('업적 이름을 넣어 주세요');
    var b = document.getElementById('ct-e-save'); if (b) b.disabled = true;
    try {
      var j = await post({ op: 'ach-save', id: E.id || undefined, ach: { title: E.title, desc: E.desc, stars: E.stars, icon: E.it === 'emoji' ? E.icon : '', imageUrl: E.it === 'img' ? E.imageUrl : '', bigImageUrl: E.bigImageUrl, ptsOn: E.ptsOn, pts: E.pts, grantType: E.grantType, conditions: E.conditions, cat: E.cat || null } });
      ovClose(); toast(E.id ? '업적을 고쳤어요' : '업적을 만들었어요'); T.ad = null; T.dash = null; T.log = null; loadTab();
    } catch (e) { toast(e.message); if (b) b.disabled = false; }
  };
  window.ctAchDel = async function (id) {
    var a = T.ad.achs.find(function (x) { return x.id === id; }); if (!a) return;
    if (!confirm('업적 "' + a.title + '"을 삭제할까요?')) return;
    try { await post({ op: 'ach-del', id: id }); toast('삭제했어요'); T.ad = null; T.dash = null; T.log = null; loadTab(); } catch (e) { toast(e.message); }
  };
  // 지급: 커뮤니티 멤버(딥롤 기록이 있는 소환사) 중에서 여러 명
  var G = null;
  window.ctGrant = function (id) { G = { id: id, sel: {}, q: '' }; drawGrant(); };
  function drawGrant() {
    var a = T.ad.achs.find(function (x) { return x.id === G.id; }), has = {}; (T.ad.holders[G.id] || []).forEach(function (x) { has[x.puu] = 1; });
    var n = Object.keys(G.sel).length;
    ovOpen('<div class="mh">' + icon(a) + '<h2>' + esc(a.title) + ' 지급</h2><button class="x" onclick="ctClose()" aria-label="닫기">×</button></div>' +
      '<input class="ct-in" id="ct-gq" placeholder="소환사 이름으로 찾기" value="' + esc(G.q) + '" oninput="ctGq(this.value)"><div class="ct-pick" id="ct-gl">' + grantList(has) + '</div>' +
      '<div class="ma"><span style="margin-right:auto;font-size:12.5px;color:#7FF0CF;font-weight:800" id="ct-gn">' + n + '명 선택</span><button class="ct-b" onclick="ctClose()">취소</button><button class="ct-b pri" id="ct-g-go" onclick="ctGrantGo()"' + (n ? '' : ' disabled') + '>지급하기</button></div>');
    setTimeout(function () { var i = document.getElementById('ct-gq'); if (i) { i.focus(); var v = i.value; i.value = ''; i.value = v; } }, 20);
  }
  function grantList(has) {
    var q = G.q.trim().toLowerCase(), N = T.ad.names;
    var L = Object.keys(N).filter(function (p) { return !q || String(N[p]).toLowerCase().indexOf(q) >= 0; }).sort(function (x, y) { return String(N[x]).localeCompare(String(N[y]), 'ko'); }).slice(0, 150);
    return L.length ? L.map(function (p) { var h = has[p]; return '<label class="' + (h ? 'dis' : '') + '"><input type="checkbox" data-p="' + esc(p) + '"' + (G.sel[p] ? ' checked' : '') + (h ? ' disabled checked' : '') + ' onchange="ctGsel(this)"><span>' + esc(N[p]) + '</span>' + (h ? '<small style="margin-left:auto;color:#7FF0CF">이미 가짐</small>' : '') + '</label>'; }).join('') : '<div class="ct-empty">찾는 멤버가 없어요</div>';
  }
  window.ctGq = function (v) { G.q = v; var has = {}; (T.ad.holders[G.id] || []).forEach(function (x) { has[x.puu] = 1; }); document.getElementById('ct-gl').innerHTML = grantList(has); };
  window.ctGsel = function (cb) { var p = cb.getAttribute('data-p'); if (cb.checked) G.sel[p] = 1; else delete G.sel[p]; var n = Object.keys(G.sel).length; document.getElementById('ct-gn').textContent = n + '명 선택'; document.getElementById('ct-g-go').disabled = !n; };
  window.ctGrantGo = async function () {
    var ps = Object.keys(G.sel); if (!ps.length) return;
    var b = document.getElementById('ct-g-go'); if (b) { b.disabled = true; b.textContent = '지급 중…'; }
    try { var j = await post({ op: 'grant', achId: G.id, puus: ps }); ovClose(); toast('🏆 ' + j.n + '명에게 지급했어요'); T.ad = null; T.dash = null; T.log = null; loadTab(); } catch (e) { toast(e.message); if (b) { b.disabled = false; b.textContent = '지급하기'; } }
  };
  window.ctHolders = function (id) {
    var a = T.ad.achs.find(function (x) { return x.id === id; }), L = (T.ad.holders[id] || []).slice().sort(function (x, y) { return y.t - x.t; }), N = T.ad.names, c = can();
    ovOpen('<div class="mh">' + icon(a) + '<h2>' + esc(a.title) + ' · 보유 ' + L.length + '명</h2><button class="x" onclick="ctClose()" aria-label="닫기">×</button></div>' +
      (L.length ? '<div class="ct-list" style="max-height:420px;overflow-y:auto">' + L.map(function (x) { return '<div class="ct-li"><b>' + esc(N[x.puu] || x.puu.slice(0, 14)) + '</b><small>' + dt(x.t) + (x.by ? ' · ' + esc(x.by) : '') + '</small><span class="sp"></span>' + (c ? '<button class="ct-b sm dn" onclick="ctRevoke(\'' + esc(id) + '\',\'' + esc(x.puu) + '\')">회수</button>' : '') + '</div>'; }).join('') + '</div>' : '<div class="ct-empty">아직 가진 사람이 없어요</div>'));
  };
  window.ctRevoke = async function (id, puu) {
    if (!confirm('이 업적을 회수할까요?\n포인트 보상이 있던 업적이면 지급된 포인트도 같이 회수돼요.')) return;
    try { await post({ op: 'revoke', achId: id, puu: puu }); toast('회수했어요'); T.ad = await post({ op: 'ach-data' }); T.dash = null; T.log = null; ctHolders(id); render(); } catch (e) { toast(e.message); }
  };

  // ══ 📥 수령 요청 ══
  function reqHtml() {
    var d = T.ad; if (!d) return LOAD;
    var c = can(), A = {}; d.achs.forEach(function (a) { A[a.id] = a; });
    var cnt = { pending: 0, approved: 0, rejected: 0 }; d.reqs.forEach(function (r) { cnt[r.status] = (cnt[r.status] || 0) + 1; });
    var L = d.reqs.filter(function (r) { return T.rf === 'all' || r.status === T.rf; });
    var h = '<div class="ct-c" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div class="ct-seg" style="flex:1;min-width:260px">' + [['pending', '⏳ 대기'], ['approved', '✅ 승인'], ['rejected', '❌ 거절'], ['all', '전체']].map(function (f) { return '<button class="' + (T.rf === f[0] ? 'on' : '') + '" onclick="ctRf(\'' + f[0] + '\')">' + f[1] + ' ' + (f[0] === 'all' ? d.reqs.length : cnt[f[0]] || 0) + '</button>'; }).join('') + '</div>' +
      (c && cnt.rejected ? '<button class="ct-b sm" onclick="ctReqClear()">거절된 신청 지우기</button>' : '') + '</div>';
    if (!L.length) return h + '<div class="ct-empty">' + (T.rf === 'pending' ? '처리할 신청이 없어요 🎉' : '신청이 없어요') + '</div>';
    return h + L.map(function (r, i) {
      var a = A[r.achId] || { title: r.achTitle || r.achId }, who = r.riotName ? r.riotName + '#' + (r.riotTag || '') : (r.memberName || (r.puuId || '').slice(0, 12));
      return '<div class="ct-req" style="animation-delay:' + Math.min(i, 12) * 30 + 'ms">' + icon(a) + '<div><b>' + esc(who) + '</b><br><small>' + esc(a.title || r.achTitle) + ' · ' + dt(r.appliedAt) + '</small></div><span class="sp"></span><span class="ct-st ' + esc(r.status) + '">' + ({ pending: '대기', approved: '승인', rejected: '거절' }[r.status] || r.status) + '</span>' +
        (c && r.status === 'pending' ? '<button class="ct-b sm ok" onclick="ctReq(\'' + esc(r.id) + '\',1)">승인</button><button class="ct-b sm dn" onclick="ctReq(\'' + esc(r.id) + '\',0)">거절</button>' : '') + '</div>';
    }).join('');
  }
  window.ctRf = function (f) { T.rf = f; render(); };
  window.ctReq = async function (id, ok) {
    if (!confirm(ok ? '이 신청을 승인할까요? 업적이 바로 지급돼요' : '이 신청을 거절할까요?')) return;
    try { await post({ op: 'req-act', id: id, approve: !!ok }); toast(ok ? '✅ 승인했어요' : '거절했어요'); T.ad = await post({ op: 'ach-data' }); T.dash = null; T.log = null; render(); } catch (e) { toast(e.message); }
  };
  window.ctReqClear = async function () {
    if (!confirm('거절된 신청을 모두 지울까요?')) return;
    try { var j = await post({ op: 'req-clear' }); toast(j.n + '건 지웠어요'); T.ad = await post({ op: 'ach-data' }); render(); } catch (e) { toast(e.message); }
  };

  // ══ 🧾 기록 · 🔑 기획 관리자 ══
  function logHtml() {
    if (!T.log) return LOAD;
    if (!T.log.length) return '<div class="ct-empty">아직 기록이 없어요</div>';
    return '<div class="ct-c"><table class="ct-t"><tr><th>시각</th><th>누가</th><th>내용</th></tr>' + T.log.map(function (l) { return '<tr><td style="white-space:nowrap;color:#8B95A3">' + dt(l.t) + '</td><td style="white-space:nowrap">' + esc(l.by) + '</td><td>' + esc(l.m) + '</td></tr>'; }).join('') + '</table>' +
      (T.logMore ? '<div style="text-align:center;margin-top:10px"><button class="ct-b" onclick="ctLogMore()">더 보기</button></div>' : '') + '</div>';
  }
  window.ctLogMore = async function () { try { var j = await post({ op: 'log', before: T.log[T.log.length - 1].id }); T.log = T.log.concat(j.list); T.logMore = j.more; render(); } catch (e) { toast(e.message); } };
  function permHtml() {
    if (!T.me.isMaster) return '';
    if (!T.admins) return LOAD;
    return '<div class="ct-c"><h3>🔑 기획 관리자</h3><p>기획 관리자는 주간 미션과 업적을 만들고 · 고치고 · 지우고, 업적 지급 · 회수 · 수령 요청 처리를 할 수 있어요. 다른 관리자는 조회만 할 수 있어요.</p>' +
      (T.admins.length ? '<div class="ct-list">' + T.admins.map(function (a) { return '<div class="ct-li"><b>' + esc(a.nickname || a.id) + '</b><small>' + esc(a.id) + '</small><span class="sp"></span>' + (a.granted ? '<span class="ct-st approved">기획 관리자</span><button class="ct-b sm dn" onclick="ctMgr(\'' + esc(a.id) + '\',0)">회수</button>' : '<button class="ct-b sm ok" onclick="ctMgr(\'' + esc(a.id) + '\',1)">권한 주기</button>') + '</div>'; }).join('') + '</div>' : '<div class="ct-empty">이 커뮤니티의 일반 관리자가 없어요</div>') + '</div>';
  }
  window.ctMgr = async function (id, on) {
    try { var j = await post({ op: 'mgr-set', id: id, on: !!on }); T.admins = j.admins; T.log = null; toast(on ? '기획 관리자 권한을 줬어요' : '권한을 회수했어요'); render(); } catch (e) { toast(e.message); }
  };
})();
