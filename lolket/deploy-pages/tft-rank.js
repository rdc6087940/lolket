/* ══ ♟️ 롤토체스 랭킹 (stats 페이지 · 롤 전적과 따로) ══
 *  전적 표 ↔ 롤토체스 표 전환 · 디스코드 로그인 + 소환사 계정 등록한 사람이 롤토체스 계정을 올려요
 *  데이터: 워커 /tft (DB tft/{cid}/board) · 표는 이 브라우저에 5분 캐시 · 챔피언/시너지 이름은 라이엇 Data Dragon
 */
(function () {
  'use strict';
  var API = (typeof WORKER_URL !== 'undefined' ? WORKER_URL : 'https://api.roonging.com') + '/tft';
  var DD = 'https://ddragon.leagueoflegends.com';
  var TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER', 'DIAMOND', 'EMERALD', 'PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'IRON'];
  var TKO = { CHALLENGER: '챌린저', GRANDMASTER: '그랜드마스터', MASTER: '마스터', DIAMOND: '다이아몬드', EMERALD: '에메랄드', PLATINUM: '플래티넘', GOLD: '골드', SILVER: '실버', BRONZE: '브론즈', IRON: '아이언' };
  var TCOL = { CHALLENGER: '#F4C874', GRANDMASTER: '#E8474F', MASTER: '#B05BE0', DIAMOND: '#6E8BFF', EMERALD: '#2FC28A', PLATINUM: '#4FB9B0', GOLD: '#D9A94A', SILVER: '#9FB0BF', BRONZE: '#B07650', IRON: '#7A7A80' };
  var TURBO = { ORANGE: ['하이퍼', '#FF8A3D'], PURPLE: ['보라', '#B78BFF'], BLUE: ['파랑', '#4FA3FF'], GREEN: ['초록', '#5BD38B'], GRAY: ['회색', '#9AA3AE'] };
  var QN = { 1100: '랭크', 1090: '일반', 1130: '초고속', 1160: '더블업', 1110: '튜토리얼', 1220: '이벤트' };
  var TF_CSS = "\nbody.tft-on #table-body-wrap,body.tft-on .filter-bar,body.tft-on #mobile-card-list,body.tft-on #mobile-sort-bar,body.tft-on #pagination{display:none!important}\n#tft-switch-row{display:flex;justify-content:flex-end;padding:.5rem .75rem 0}\n#tft-switch-btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 14px;border-radius:15px;border:1px solid rgba(255,196,0,.45);background:linear-gradient(135deg,rgba(255,196,0,.14),rgba(255,120,60,.1));color:#FFD34D;font-family:'IBM Plex Sans KR',sans-serif;font-size:12px;font-weight:800;cursor:pointer;transition:transform .15s,box-shadow .15s}\n#tft-switch-btn:hover{transform:translateY(-1px);box-shadow:0 4px 14px rgba(255,196,0,.18)}\n#tft-switch-btn.on{border-color:rgba(10,200,185,.5);background:rgba(10,200,185,.1);color:#5CE1D4}\n.tf-top{display:flex;align-items:center;gap:10px;padding:2px 2px 4px}\n.tf-back{height:32px;padding:0 14px;border-radius:7px;border:1px solid rgba(57,255,106,.45);background:rgba(57,255,106,.08);color:#5CFF85;font-family:'VT323','Consolas',monospace;font-size:18px;cursor:pointer;letter-spacing:.5px}\n.tf-back:hover{background:rgba(57,255,106,.16)}\n.tf-cm{font-size:13px;font-weight:800;color:#C9D1DC}\n.tf-me{margin-left:auto;font-size:11.5px;color:#7289da;font-weight:700}\n.tf{max-width:1600px;margin:0 auto;padding:.75rem;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3;display:flex;flex-direction:column;gap:10px}\n.tf-head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap;padding:16px 18px;border-radius:12px;background:radial-gradient(120% 160% at 0% 0%,rgba(255,196,0,.14),transparent 55%),linear-gradient(160deg,#141A22,#0D1218);border:1px solid rgba(255,196,0,.2)}\n.tf-ttl b{display:block;font-size:18px;color:#FFD34D;letter-spacing:.3px}\n.tf-ttl span{font-size:11.5px;color:#8B95A3}\n.tf-acts{display:flex;gap:6px;flex-wrap:wrap}\n.tf-b{height:32px;padding:0 13px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer}\n.tf-b:hover:not(:disabled){background:rgba(255,255,255,.09)}\n.tf-b:disabled{opacity:.5;cursor:default}\n.tf-b.pri{background:linear-gradient(135deg,#FFD34D,#F0A030);color:#1A1205;border:0}\n.tf-b.dn{color:#FF8A8A}.tf-b.ghost{background:transparent}.tf-b.wide{width:100%;height:38px}\n.tf-sort{display:flex;gap:5px;align-items:center;flex-wrap:wrap}\n.tf-sort button{height:28px;padding:0 11px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:transparent;color:#8B95A3;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer}\n.tf-sort button.on{background:#FFD34D;color:#1A1205;border-color:#FFD34D}\n.tf-at{margin-left:auto;font-size:11px;color:#6B7684}\n.tf-tw{overflow-x:auto;border:1px solid rgba(255,255,255,.07);border-radius:10px}\n.tf-t{width:100%;border-collapse:collapse;font-size:12.5px;min-width:1180px}\n.tf-t th{position:sticky;top:0;background:#0E141B;color:#6B7684;font-size:10.5px;font-weight:700;letter-spacing:.5px;padding:8px 8px;text-align:center;border-bottom:1px solid rgba(255,255,255,.08);white-space:nowrap}\n.tf-t th.l,.tf-t td.l{text-align:left}\n.tf-t td{padding:8px;text-align:center;border-bottom:1px solid rgba(255,255,255,.04);white-space:nowrap;vertical-align:middle}\n.tf-t tr:hover td{background:rgba(255,255,255,.025)}\n.tf-t tr.me td{background:rgba(255,211,77,.06)}\n.tf-t tr.top1 td:first-child{box-shadow:inset 3px 0 #F4C874}.tf-t tr.top2 td:first-child{box-shadow:inset 3px 0 #C9D1DC}.tf-t tr.top3 td:first-child{box-shadow:inset 3px 0 #C98A5A}\n.tf-t td.rk{font-weight:900;color:#8B95A3;font-size:13px;width:36px}\n.tf-nm b{display:block;font-size:13px}\n.tf-nm small{display:block;font-size:10.5px;color:#C9A0FF}\n.tf-nm em{font-style:normal;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:4px;background:#FFD34D;color:#1A1205;margin-top:2px;display:inline-block}\n.tf-tier{display:flex;align-items:center;gap:8px}\n.tf-em{width:34px;height:34px;object-fit:contain;filter:drop-shadow(0 0 6px color-mix(in srgb,var(--tc,#888) 45%,transparent))}\n.tf-em.ph{display:inline-grid;place-items:center;border-radius:50%;background:rgba(255,255,255,.05);color:#6B7684;font-weight:900}\n.tf-tier b{display:block;font-size:13px;color:var(--tc,#ccc)}\n.tf-tier small{font-size:11px;color:#A6B0BD}\n.tf-tier small em{font-style:normal;font-weight:800;margin-left:3px}.tf-tier em.up{color:#5BE38B}.tf-tier em.dn{color:#FF6B6B}\n.tf-tier.un b{color:#6B7684}\n.tf-u{font-size:10px;color:#6B7684;margin-left:1px}\n.tf-gs{display:flex;gap:3px}\n.tf-gs i{font-style:normal;display:inline-grid;place-items:center;width:20px;height:22px;border-radius:5px;font-size:11px;font-weight:900;color:#0B0F14}\n.tf-gs i.p1{background:#F4C874}.tf-gs i.p2{background:#C9D1DC}.tf-gs i.p3{background:#C98A5A}.tf-gs i.p4{background:#5CC8A0}\n.tf-gs i.p5,.tf-gs i.p6{background:#3A4452;color:#C9D1DC}.tf-gs i.p7,.tf-gs i.p8{background:#2A2F38;color:#8B95A3}\n.tf-gs i.nr{opacity:.55;outline:1px dashed rgba(255,255,255,.35);outline-offset:-1px}\n.tf-avg{font-size:14px}.tf-avg.g{color:#5BE38B}.tf-avg.o{color:#FFD34D}.tf-avg.b{color:#FF8A8A}\n.tf-bar{position:relative;width:70px;height:18px;border-radius:9px;background:rgba(255,255,255,.05);overflow:hidden;margin:0 auto}\n.tf-bar i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,rgba(92,200,160,.35),rgba(92,200,160,.75))}\n.tf-bar span{position:relative;font-size:11px;font-weight:800;line-height:18px}\n.tf-w{color:#F4C874;font-size:14px}\n.tf-trs{display:flex;flex-direction:column;gap:3px}\n.tf-tr{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700}\n.tf-tr img{width:18px;height:18px;filter:brightness(1.6)}\n.tf-tr small{color:#6B7684;font-weight:600}\n.tf-un{display:flex;align-items:center;gap:6px}\n.tf-un img,.tf-un .ph{width:30px;height:30px;border-radius:6px;object-fit:cover;border:2px solid #555;background:#111}\n.tf-un.tfc1 img{border-color:#9AA3AE}.tf-un.tfc2 img{border-color:#2FC28A}.tf-un.tfc3 img{border-color:#4FA3FF}.tf-un.tfc4 img{border-color:#C46BFF}.tf-un.tfc5 img{border-color:#F4C874}\n.tf-un b{display:block;font-size:12px}.tf-un small{font-size:10px;color:#F4C874}\n.tf-md{display:flex;flex-direction:column;gap:2px;font-size:11px;font-weight:700;color:#A6B0BD}\n.tf-tt{display:flex;flex-wrap:wrap;gap:3px;max-width:220px;white-space:normal}\n.tf-t .tf-tt{min-width:180px}.tf-tt span{white-space:nowrap}\n.tf-tt span{font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:10px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08)}\n.tf-dim{color:#6B7684;font-size:11px}\n.tf-empty{padding:40px;text-align:center;color:#8B95A3;border:1px dashed rgba(255,255,255,.12);border-radius:12px;line-height:1.8;font-size:13px}\n.tf-empty b{display:block;color:#E8EDF3;font-size:15px}\n.tf-mo{position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:16px}\n.tf-mo.on{display:flex}\n.tf-mb{width:min(420px,100%);background:#0F151C;border:1px solid rgba(255,211,77,.3);border-radius:14px;padding:20px;display:flex;flex-direction:column;gap:10px;color:#E8EDF3;font-family:'IBM Plex Sans KR',sans-serif}\n.tf-mt{font-size:16px;color:#FFD34D}\n.tf-mb p{margin:0;font-size:13px;line-height:1.6;color:#C9D1DC}\n.tf-sm{font-size:11.5px!important;color:#8B95A3!important}\n.tf-or{text-align:center;font-size:11px;color:#6B7684;margin:4px 0}\n.tf-in{display:flex;gap:6px}\n.tf-in input{flex:1;min-width:0;height:34px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:#141B24;color:#E8EDF3;font-family:inherit;font-size:13px}\n.tf-msg{font-size:12px;color:#5CE1D4;min-height:16px}.tf-msg.err{color:#FF8A8A}\n.tf-toast{position:fixed;left:50%;bottom:30px;transform:translateX(-50%);z-index:9999;padding:9px 16px;border-radius:8px;background:#0F151C;border:1px solid rgba(255,211,77,.4);color:#E8EDF3;font-size:12.5px;font-weight:700}\n@media (max-width:640px){.tf{padding:.5rem}.tf-head{padding:12px}.tf-at{display:none}}\n.tf-cards{display:none}\n@media (max-width:640px){.tf-tw{display:none}.tf-cards{display:flex;flex-direction:column;gap:8px}.tf-top{padding:2px 0 0}.tf-back{height:30px;padding:0 10px;font-size:16px}.tf-cm{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.tf-head{flex-direction:column;align-items:stretch;gap:12px;padding:14px}.tf-ttl b{font-size:17px}.tf-ttl span{display:block;margin-top:2px;line-height:1.5}.tf-acts{display:grid;grid-template-columns:1fr 1fr;gap:6px}.tf-acts .tf-b{height:38px;width:100%;padding:0 8px;font-size:12px}.tf-acts .tf-b.pri{grid-column:1/-1}.tf-sort{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -.5rem;padding:0 .5rem}.tf-sort::-webkit-scrollbar{display:none}.tf-sort button{flex-shrink:0;height:32px;padding:0 14px;font-size:12px}.tf-mb{padding:16px;max-height:88vh;overflow:auto}.tf-mo{align-items:flex-end;padding:0}.tf-mb{width:100%;border-radius:16px 16px 0 0}}\n.tf-cd{position:relative;padding:12px 12px 10px;border-radius:14px;background:linear-gradient(180deg,#121921,#0D1218);border:1px solid rgba(255,255,255,.07);display:flex;flex-direction:column;gap:10px;animation:tfCd .35s cubic-bezier(.2,.8,.2,1) both}\n@keyframes tfCd{from{opacity:0;transform:translateY(6px)}}\n.tf-cd.me{border-color:rgba(255,211,77,.45);background:linear-gradient(180deg,rgba(255,211,77,.08),#0D1218 70%)}\n.tf-cd.top1{box-shadow:inset 3px 0 #F4C874}.tf-cd.top2{box-shadow:inset 3px 0 #C9D1DC}.tf-cd.top3{box-shadow:inset 3px 0 #C98A5A}\n.tf-cd-h{display:flex;align-items:center;gap:10px}\n.tf-cd-rk{flex-shrink:0;width:28px;text-align:center;font-size:15px;font-weight:900;color:#8B95A3}\n.tf-cd.top1 .tf-cd-rk,.tf-cd.top2 .tf-cd-rk,.tf-cd.top3 .tf-cd-rk{font-size:22px}\n.tf-cd-nm{flex:1;min-width:0}.tf-cd-nm b{display:block;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tf-cd-nm small{display:block;font-size:10.5px;color:#C9A0FF;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.tf-cd-nm>span{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.tf-cd-nm>span:empty{display:none}\n.tf-cd-nm em{font-style:normal;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:4px;background:#FFD34D;color:#1A1205;margin-top:3px;display:inline-block}\n.tf-cd-nm .tf-ma{margin:3px 0 0}.tf-cd-nm .tf-ma button{width:30px;height:26px;font-size:12px}\n.tf-cd-tier{flex-shrink:0;text-align:right}.tf-cd-tier .tf-tier{flex-direction:row-reverse;text-align:right}.tf-cd-tier .tf-em{width:38px;height:38px}\n.tf-cd-g{display:flex;align-items:center;gap:8px}.tf-cd-g>small{flex-shrink:0;font-size:10.5px;color:#6B7684;font-weight:700}.tf-cd-g .tf-gs{flex:1;display:grid;grid-template-columns:repeat(10,1fr);gap:3px}.tf-cd-g .tf-gs i{width:auto;height:24px;font-size:11.5px}\n.tf-cd-st{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}\n.tf-cd-st>div{position:relative;padding:7px 6px 8px;border-radius:9px;background:rgba(255,255,255,.035);text-align:center;overflow:hidden}\n.tf-cd-st small{display:block;font-size:10px;color:#6B7684;font-weight:700;white-space:nowrap}.tf-cd-st b{display:block;font-size:15px;font-weight:800;margin-top:1px;font-variant-numeric:tabular-nums}\n.tf-cd-bar{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(255,255,255,.05)}.tf-cd-bar u{display:block;height:100%;background:linear-gradient(90deg,rgba(92,200,160,.5),#5CC8A0)}\n.tf-cd-x{display:flex;flex-direction:column;gap:6px}\n.tf-cd-tr{display:flex;flex-wrap:wrap;gap:4px}.tf-cd-tr .tf-tr{padding:3px 8px 3px 5px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);font-size:11px}\n.tf-cd-xr{display:flex;align-items:center;gap:5px;flex-wrap:wrap}.tf-cd-xr:empty{display:none}.tf-cd-xr .tf-md{display:contents}\n.tf-cd-xr .tf-md>span,.tf-cu{display:inline-flex;align-items:center;gap:5px;flex-shrink:0;height:28px;padding:0 9px 0 4px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);font-size:11px;font-weight:700;line-height:1;white-space:nowrap}.tf-cd-xr .tf-md>span{padding:0 9px}\n.tf-cu{}.tf-cu img,.tf-cu i{width:22px;height:22px;border-radius:50%;object-fit:cover;border:2px solid #555;background:#111;flex-shrink:0}.tf-cu small{color:#F4C874;font-size:9px;letter-spacing:-1px}.tf-cu em{font-style:normal;color:#6B7684;font-size:10px;margin-right:1px}\n.tf-cu.tfc1 img{border-color:#9AA3AE}.tf-cu.tfc2 img{border-color:#2FC28A}.tf-cu.tfc3 img{border-color:#4FA3FF}.tf-cu.tfc4 img{border-color:#C46BFF}.tf-cu.tfc5 img{border-color:#F4C874}\n.tf-cd-f{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,.05)}.tf-cd-f .tf-tt{max-width:none;flex:1;min-width:0}.tf-cd-f>.tf-dim{flex-shrink:0;font-size:10.5px}\n@media (prefers-reduced-motion:reduce){.tf-cd{animation:none}}\n";
  if (!document.getElementById('tf-css')) { var _st = document.createElement('style'); _st.id = 'tf-css'; _st.textContent = TF_CSS; document.head.appendChild(_st); }
  var TFX_CSS = "\n.tfx{position:fixed;inset:0;z-index:99990;pointer-events:all;overflow:hidden;font-family:'Press Start 2P','DungGeunMo','Galmuri11',monospace}\n.tfx-g{position:absolute;inset:0;display:grid;grid-template-columns:repeat(var(--c),1fr);grid-template-rows:repeat(var(--r),1fr)}\n.tfx-g i{display:block;background:var(--bg);transform:scale(0);animation:tfxIn .26s steps(4) forwards,tfxOut .26s steps(4) forwards;animation-delay:var(--d),calc(var(--d) + var(--hold))}\n.tfx-g i:nth-child(7n){background:var(--a1)}.tfx-g i:nth-child(11n){background:var(--a2)}.tfx-g i:nth-child(13n){background:var(--a3)}\n@keyframes tfxIn{to{transform:scale(1.02)}}\n@keyframes tfxOut{from{transform:scale(1.02)}to{transform:scale(0)}}\n.tfx-c{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;opacity:0;animation:tfxShow var(--txt) steps(1) forwards;animation-delay:var(--td);text-align:center;color:#fff;\n  background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 2px,transparent 2px 4px)}\n@keyframes tfxShow{0%{opacity:1}100%{opacity:0}}\n.tfx-p{font-size:12px;letter-spacing:3px;color:var(--a2);text-shadow:2px 2px 0 #000}\n.tfx-t{font-size:clamp(28px,7vw,72px);line-height:1.1;color:var(--a1);text-shadow:4px 4px 0 #000,-2px 0 0 var(--a3),2px 0 0 var(--a2);animation:tfxPop .5s steps(5) both,tfxGl 1.2s steps(2) infinite .5s}\n@keyframes tfxPop{0%{transform:scale(3);opacity:0}60%{transform:scale(.9);opacity:1}100%{transform:scale(1)}}\n@keyframes tfxGl{0%,92%{transform:none}94%{transform:translate(-4px,1px) skewX(-8deg)}97%{transform:translate(3px,-1px)}}\n.tfx-k{font-family:'IBM Plex Sans KR',sans-serif;font-weight:900;font-size:clamp(14px,2.4vw,22px);color:#fff;text-shadow:2px 2px 0 #000;letter-spacing:2px}\n.tfx-s{font-size:12px;color:#fff;animation:tfxBl .32s steps(1) infinite;text-shadow:2px 2px 0 #000}\n@keyframes tfxBl{50%{opacity:0}}\n.tfx-hp{display:flex;gap:6px}.tfx-hp b{width:18px;height:18px;background:var(--a1);box-shadow:3px 3px 0 #000;animation:tfxHp .9s steps(3) both}\n.tfx-hp b:nth-child(2){animation-delay:.08s}.tfx-hp b:nth-child(3){animation-delay:.16s}.tfx-hp b:nth-child(4){animation-delay:.24s}.tfx-hp b:nth-child(5){animation-delay:.32s}.tfx-hp b:nth-child(6){animation-delay:.4s}.tfx-hp b:nth-child(7){animation-delay:.48s}.tfx-hp b:nth-child(8){animation-delay:.56s}\n@keyframes tfxHp{from{transform:translateY(-30px);opacity:0}to{transform:none;opacity:1}}\n@media (prefers-reduced-motion:reduce){.tfx-g i{animation-duration:.01s}.tfx-t{animation:none}.tfx-s{animation:none}}\n";
  if (!document.getElementById('tfx-css')) { var _s2 = document.createElement('style'); _s2.id = 'tfx-css'; _s2.textContent = TFX_CSS; document.head.appendChild(_s2); var _lf = document.createElement('link'); _lf.rel = 'stylesheet'; _lf.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap'; document.head.appendChild(_lf); }
  // 👑 마스터: 라이엇 ID 로 계정 여러 개 넣기 · 갱신 · 빼기
  var TFM_CSS = ".tf-b.gold{border-color:rgba(255,211,77,.55);color:#FFE08A;background:rgba(255,211,77,.1)}" +
    ".tf-mb.wide2{width:min(560px,100%)}.tf-ta{width:100%;min-height:150px;padding:10px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:#141B24;color:#E8EDF3;font-family:inherit;font-size:13px;line-height:1.6;resize:vertical;box-sizing:border-box}" +
    ".tf-ta:focus{outline:none;border-color:rgba(255,211,77,.6)}.tf-ml{display:flex;flex-direction:column;gap:4px;max-height:220px;overflow:auto}" +
    ".tf-ml div{display:flex;gap:8px;align-items:center;padding:6px 9px;border-radius:7px;background:rgba(255,255,255,.03);font-size:12.5px;animation:tfmIn .2s both}.tf-ml div b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".tf-ml .ok{color:#7FF0CF}.tf-ml .er{color:#FF9A9A}.tf-ml .wt{color:#8B95A3}.tf-ml .go{color:#FFE08A}@keyframes tfmIn{from{opacity:0;transform:translateY(3px)}}" +
    ".tf-mg{font-style:normal;font-size:9.5px;font-weight:800;padding:1px 6px;border-radius:4px;background:rgba(255,211,77,.14);color:#FFE08A;border:1px solid rgba(255,211,77,.35);margin-top:2px;display:inline-block}" +
    ".tf-ma{display:inline-flex;gap:3px;margin-left:6px;vertical-align:middle}.tf-ma button{width:24px;height:22px;border-radius:5px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#C9D1DC;font-size:11px;cursor:pointer;padding:0}.tf-ma button:hover{background:rgba(255,255,255,.1)}.tf-ma button.x{color:#FF9A9A;border-color:rgba(255,122,122,.35)}" +
    ".tf-prog{height:6px;border-radius:4px;background:rgba(255,255,255,.06);overflow:hidden}.tf-prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#FFD34D,#FF9F43);transition:width .3s}" +
    /* 시즌 · 깐부 */
    ".tf-mode{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.tf-mtab{display:flex;gap:3px;padding:3px;border-radius:12px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)}" +
    ".tf-mtab button{height:32px;padding:0 14px;border-radius:9px;border:0;background:transparent;color:#8B95A3;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;transition:background .2s,color .2s}.tf-mtab button.on{background:linear-gradient(180deg,rgba(255,211,77,.22),rgba(255,211,77,.08));color:#FFE08A;box-shadow:inset 0 0 0 1px rgba(255,211,77,.45)}" +
    ".tf-sea{margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#8B95A3;font-weight:700}.tf-sea select{height:32px;padding:0 10px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:#141B24;color:#E8EDF3;font-family:inherit;font-size:12.5px;font-weight:700}" +
    ".tf-lk{cursor:pointer;text-decoration:underline;text-decoration-color:rgba(255,211,77,.35);text-underline-offset:3px}.tf-lk:hover{color:#FFE08A}" +
    ".tf-gs.du i{width:22px}.tf-gs i.t1{background:#F4C874}.tf-gs i.t2{background:#5CC8A0}.tf-gs i.t3{background:#3A4452;color:#C9D1DC}.tf-gs i.t4{background:#2A2F38;color:#8B95A3}" +
    ".tf-pals{display:flex;flex-wrap:wrap;gap:4px}.tf-pals span{display:inline-flex;align-items:center;gap:4px;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);white-space:nowrap}.tf-pals span.m{border-color:rgba(255,211,77,.35);color:#FFE08A}.tf-pals small{color:#6B7684;font-weight:600}" +
    ".tf-pairs{display:flex;flex-direction:column;gap:7px}.tf-pr{display:grid;grid-template-columns:40px minmax(0,1.2fr) minmax(0,1.6fr);align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:linear-gradient(180deg,#121921,#0D1218);border:1px solid rgba(255,255,255,.07);animation:tfCd .35s cubic-bezier(.2,.8,.2,1) both}" +
    ".tf-pr.top1{box-shadow:inset 3px 0 #F4C874;border-color:rgba(244,200,116,.35)}.tf-pr.top2{box-shadow:inset 3px 0 #C9D1DC}.tf-pr.top3{box-shadow:inset 3px 0 #C98A5A}" +
    ".tf-pr .rk{text-align:center;font-size:15px;font-weight:900;color:#8B95A3}.tf-pr.top1 .rk,.tf-pr.top2 .rk,.tf-pr.top3 .rk{font-size:22px}" +
    ".tf-pr .who{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;font-size:13.5px;font-weight:800}.tf-pr .who>i{font-style:normal;color:#FFD34D}.tf-pr .who span{display:inline-flex;align-items:center;gap:5px}.tf-pr .who span[onclick]{cursor:pointer}.tf-pr .who span[onclick]:hover{color:#FFE08A}.tf-pr .who small{font-size:9.5px;font-weight:700;padding:1px 6px;border-radius:4px;background:rgba(255,255,255,.06);color:#8B95A3}" +
    ".tf-pr .ns{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}.tf-pr .ns>div{padding:6px;border-radius:9px;background:rgba(255,255,255,.035);text-align:center}.tf-pr .ns small{display:block;font-size:10px;color:#6B7684;font-weight:700;white-space:nowrap}.tf-pr .ns b{font-size:14px;font-weight:800}.tf-pr .ns em{font-style:normal;font-size:10px;color:#8B95A3;margin-left:2px}.tf-pr .ns .lt b{font-size:11.5px;color:#A3ACBA}" +
    ".tf-mb.dt{width:min(620px,100%);max-height:88vh;overflow:auto}.tf-mb.dt>*{flex-shrink:0}.tf-dt-s{display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.tf-dt-b{padding:10px;border-radius:11px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07)}.tf-dt-b.off{opacity:.55}" +
    ".tf-dt-b small{display:block;font-size:11px;color:#8B95A3;font-weight:700}.tf-dt-b b{display:block;font-size:20px;font-weight:900;margin-top:2px}.tf-dt-b b em{font-style:normal;font-size:11px;color:#8B95A3;margin-left:2px}.tf-dt-b span{display:block;font-size:10.5px;color:#A3ACBA;margin-top:2px;line-height:1.45}" +
    ".tf-dt-h{margin-top:6px;font-size:12.5px;font-weight:800;color:#FFE08A}.tf-dt-h small{color:#6B7684;font-weight:600}" +
    ".tf-dt-gl{display:flex;flex-direction:column;gap:4px;max-height:300px;overflow:auto;scrollbar-width:thin}.tf-dt-g{display:flex;align-items:center;gap:9px;padding:6px 8px;border-radius:9px;background:rgba(255,255,255,.03)}" +
    ".tf-dt-g>i{font-style:normal;flex-shrink:0;display:grid;place-items:center;width:24px;height:26px;border-radius:6px;font-size:12px;font-weight:900;color:#0B0F14}.tf-dt-g>i.p1,.tf-dt-g>i.t1{background:#F4C874}.tf-dt-g>i.p2{background:#C9D1DC}.tf-dt-g>i.p3{background:#C98A5A}.tf-dt-g>i.p4,.tf-dt-g>i.t2{background:#5CC8A0}.tf-dt-g>i.p5,.tf-dt-g>i.p6,.tf-dt-g>i.t3{background:#3A4452;color:#C9D1DC}.tf-dt-g>i.p7,.tf-dt-g>i.p8,.tf-dt-g>i.t4{background:#2A2F38;color:#8B95A3}" +
    ".tf-dt-g>div{flex:1;min-width:0}.tf-dt-g b{display:block;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tf-dt-g small{font-size:10.5px;color:#6B7684}.tf-dt-g .u{display:flex;gap:2px}.tf-dt-g .u img{width:22px;height:22px;border-radius:50%;border:1px solid rgba(255,255,255,.2)}" +
    "@media (max-width:640px){.tf-mode{gap:6px}.tf-mtab{width:100%}.tf-mtab button{flex:1;padding:0 6px;font-size:12px}.tf-sea{margin-left:0}.tf-pr{grid-template-columns:32px minmax(0,1fr);gap:8px}.tf-pr .ns{grid-column:1/-1}.tf-dt-s{grid-template-columns:1fr 1fr}.tf-dt-s>div:last-child{grid-column:1/-1}.tf-mb.dt{width:100%}}";
  if (!document.getElementById('tfm-css')) { var _s3 = document.createElement('style'); _s3.id = 'tfm-css'; _s3.textContent = TFM_CSS; document.head.appendChild(_s3); }
  function isMaster() { return typeof _statsAdminRole !== 'undefined' && _statsAdminRole === 'master' && typeof _statsAdminToken !== 'undefined' && !!_statsAdminToken; }
  function mToken() { return typeof _statsAdminToken !== 'undefined' ? _statsAdminToken : ''; }
  var T = { board: null, at: 0, dd: null, loading: false, on: false, sort: 'tier', busy: false, mRun: false, mode: 'solo', sea: 0, idx: null, sum: null, pmin: 2, dsort: 'tier' };
  // 📚 시즌 기록: 룽봇 앱(롤체 수집)이 GitHub 에 올린 요약을 읽어요 · 없으면 지금처럼 최근 10판 기준
  var GHB = 'https://raw.githubusercontent.com/rdc6087940/lolket/main/tft-data/';
  var LSK = function () { return 'tft_board_' + (typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''); };
  var CACHE_MS = 5 * 60 * 1000, COOL = 3600 * 1000;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cid() { return typeof COMMUNITY_ID !== 'undefined' ? COMMUNITY_ID : ''; }
  function me() { return typeof _discordUser !== 'undefined' && _discordUser ? String(_discordUser.id) : ''; }
  function dtoken() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken && j.user && String(j.user.id) === me()) t = j.dtoken; } catch (e) {} }
    return t;
  }
  async function post(body) {
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: cid() }, body)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { var er = new Error(j.error || ('오류 ' + r.status)); er.j = j; throw er; }
    return j;
  }

  // ── 고정 데이터 (시너지 · 유닛 이름과 아이콘) — Data Dragon, 하루 캐시 ──
  function norm(s) { return String(s || '').replace(/^(TFT\d*_|DA_|Set\d+_)/i, '').replace(/\d+/g, '').replace(/_?(UniqueTrait|Trait)$/i, '').toLowerCase().replace(/[^a-z]/g, ''); }
  async function loadDD() {
    if (T.dd) return T.dd;
    try { var c = JSON.parse(localStorage.getItem('tft_dd') || 'null'); if (c && Date.now() - c.at < 86400000) return (T.dd = c); } catch (e) {}
    var dd = { v: '', tr: {}, un: {}, at: Date.now() };
    try {
      var vs = await (await fetch(DD + '/api/versions.json')).json(); dd.v = vs[0];
      var a = await Promise.all([fetch(DD + '/cdn/' + dd.v + '/data/ko_KR/tft-trait.json').then(function (r) { return r.json(); }), fetch(DD + '/cdn/' + dd.v + '/data/ko_KR/tft-champion.json').then(function (r) { return r.json(); })]);
      Object.values(a[0].data || {}).forEach(function (t) { dd.tr[norm(t.id)] = [t.name, t.image && t.image.full]; });
      Object.values(a[1].data || {}).forEach(function (u) { dd.un[norm(u.id)] = [u.name, u.image && (u.image.icon || u.image.full), u.cost || u.tier || 0]; });
      try { localStorage.setItem('tft_dd', JSON.stringify(dd)); } catch (e) {}
    } catch (e) {}
    return (T.dd = dd);
  }
  function trInfo(api) { var x = T.dd && T.dd.tr[norm(api)]; return { name: x ? x[0] : String(api).replace(/^(TFT\d*_|DA_)/i, '').replace(/\d+$/, ''), icon: x && x[1] ? DD + '/cdn/' + T.dd.v + '/img/tft-trait/' + x[1] : '' }; }
  function unInfo(api) { var x = T.dd && T.dd.un[norm(api)]; return { name: x ? x[0] : String(api).replace(/^(TFT\d*_|DA_)/i, '').replace(/\d+/g, '').replace(/_/g, ' '), icon: x && x[1] ? DD + '/cdn/' + T.dd.v + '/img/tft-champion/' + x[1] : '', cost: x ? x[2] : 0 }; }
  function emblem(t) { var n = t ? t.charAt(0) + t.slice(1).toLowerCase() : ''; return n && T.dd && T.dd.v ? DD + '/cdn/' + T.dd.v + '/img/tft-regalia/' + n + '.png' : ''; }

  // ── 표 데이터 ──
  async function loadBoard(force) {
    if (!force) {
      try { var c = JSON.parse(localStorage.getItem(LSK()) || 'null'); if (c && Date.now() - c.at < CACHE_MS) { T.board = c.board; T.at = c.at; return; } } catch (e) {}
    }
    var j = await post({ op: 'board' });
    T.board = j.board || {}; T.at = Date.now();
    try { localStorage.setItem(LSK(), JSON.stringify({ at: T.at, board: T.board })); } catch (e) {}
  }
  async function loadSeason(force) {
    var bucket = Math.floor(Date.now() / 300000);   // 5분마다 새로 (GitHub 캐시도 몇 분)
    try {
      var r = await fetch(GHB + encodeURIComponent(cid()) + '/index.json?t=' + bucket + (force ? '_' + Date.now() : ''));
      if (!r.ok) { T.idx = null; T.sum = null; return; }
      T.idx = await r.json();
      var set = T.sea || T.idx.current; if (!set) { T.sum = null; return; }
      var r2 = await fetch(GHB + encodeURIComponent(cid()) + '/set' + set + '/summary.json?t=' + bucket + (force ? '_' + Date.now() : ''));
      T.sum = r2.ok ? await r2.json() : null;
    } catch (e) { T.idx = null; T.sum = null; }
  }
  function putRow(did, row) {
    if (!T.board) T.board = {};
    if (row) T.board[did] = row; else delete T.board[did];
    try { localStorage.setItem(LSK(), JSON.stringify({ at: T.at || Date.now(), board: T.board })); } catch (e) {}
  }
  function score(r) {
    if (!r || !r.t) return -1; var i = TIERS.indexOf(r.t); if (i < 0) return -1;
    var ti = 9 - i, div = { I: 4, II: 3, III: 2, IV: 1 }[r.d] || 4;
    return ti >= 7 ? 2800 + (r.lp || 0) : ti * 400 + (div - 1) * 100 + (r.lp || 0);
  }
  function rows() {
    var SP = T.sum && T.sum.players || {};
    var L = Object.keys(T.board || {}).map(function (k) {
      var r = Object.assign({ did: k }, T.board[k]), sp = SP[k];
      if (sp) {   // 시즌 기록이 있으면 표의 판 기록 칸은 시즌 기준으로 (칭호는 최근 10판 그대로)
        r.ss = sp.solo || { n: 0 }; r.sg = (sp.g || []).filter(function (x) { return x[2] === 1100; }).slice(0, 10).map(function (x) { return [x[3], x[2], x[1]]; });
        r.str = sp.tr; r.sun = sp.un;
      }
      return r;
    });
    var key = T.sort;
    L.sort(function (a, b) {
      var sa = a.ss || a.s, sb = b.ss || b.s;
      if (key === 'avg') return ((sa && sa.avg) || 9) - ((sb && sb.avg) || 9) || score(b.r) - score(a.r);
      if (key === 't4') return ((sb && sb.t4) || 0) - ((sa && sa.t4) || 0) || score(b.r) - score(a.r);
      if (key === 'w') return ((sb && sb.w) || 0) - ((sa && sa.w) || 0) || score(b.r) - score(a.r);
      return score(b.r) - score(a.r) || ((sa && sa.avg) || 9) - ((sb && sb.avg) || 9);
    });
    return L;
  }
  // 칭호: 표 안에서 1등인 사람에게 (최근 판이 5판 이상인 사람만)
  function titles(L) {
    var out = {}, el = L.filter(function (r) { return r.s && r.s.n >= 5; });
    var give = function (k, ic, name, desc, better) {
      if (!el.length) return; var best = el.slice().sort(function (a, b) { return better(a.s[k], b.s[k]); })[0];
      if (!best || !best.s[k]) return; (out[best.did] = out[best.did] || []).push([ic, name, desc]);
    };
    give('dm', '💥', '딜량왕', '플레이어에게 준 피해 평균 1위', function (a, b) { return b - a; });
    give('el', '🗡️', '학살자', '탈락시킨 플레이어 평균 1위', function (a, b) { return b - a; });
    give('gd', '💰', '저축왕', '끝날 때 남은 골드 평균 1위', function (a, b) { return b - a; });
    give('lv', '📈', '레벨업 중독', '마지막 레벨 평균 1위', function (a, b) { return b - a; });
    give('rd', '🛡️', '끈질긴 생존', '버틴 라운드 평균 1위', function (a, b) { return b - a; });
    give('avg', '🎯', '순방 장인', '최근 평균 등수 1위', function (a, b) { return a - b; });
    L.forEach(function (r) {
      var g = r.g || [], st = 0; for (var i = 0; i < g.length && g[i][0] <= 4; i++) st++;
      var lo = 0; for (var j = 0; j < g.length && g[j][0] >= 7; j++) lo++;
      if (st >= 3) (out[r.did] = out[r.did] || []).unshift(['🔥', st + '연속 순방', '최근 ' + st + '판 연속 4등 안']);
      if (lo >= 3) (out[r.did] = out[r.did] || []).push(['🧊', lo + '연속 7~8등', '최근 ' + lo + '판 연속 7~8등']);
    });
    return out;
  }
  function ago(t) { if (!t) return '-'; var m = Math.floor((Date.now() - t) / 60000); if (m < 1) return '방금'; if (m < 60) return m + '분 전'; var h = Math.floor(m / 60); if (h < 24) return h + '시간 전'; return Math.floor(h / 24) + '일 전'; }

  // ── 화면 ──
  function headHtml() {
    var mine = me() && T.board && T.board[me()], cd = mine && mine.up ? mine.up + COOL - Date.now() : 0;
    var btns = !me() ? '<button class="tf-b pri" onclick="tftLogin()">디스코드 로그인하고 내 롤체 등록</button>'
      : !mine ? '<button class="tf-b pri" onclick="tftRegOpen()">＋ 내 롤토체스 계정 등록</button>'
      : '<button class="tf-b pri" id="tf-up" onclick="tftRefresh()"' + (cd > 0 ? ' disabled' : '') + '>' + (cd > 0 ? '↻ ' + Math.ceil(cd / 60000) + '분 뒤 갱신 가능' : '↻ 내 정보 갱신') + '</button><button class="tf-b" onclick="tftRegOpen(true)">계정 바꾸기</button><button class="tf-b dn" onclick="tftRemove()">등록 해제</button>';
    if (isMaster()) {
      var nM = Object.keys(T.board || {}).filter(function (k) { return /^m_/.test(k); }).length;
      btns += '<button class="tf-b gold" onclick="tftMOpen()">👑 계정 추가</button>' + (nM ? '<button class="tf-b gold" id="tf-mall" onclick="tftMRefreshAll()">↻ 추가한 계정 ' + nM + '개 갱신</button>' : '');
    }
    var srt = [['tier', '티어순'], ['avg', '평균 등수순'], ['t4', '순방률순'], ['w', '1등 많은 순']];
    var modes = [['solo', '♟️ 랭크'], ['du', '👥 깐부 개인'], ['pair', '🤝 깐부 팀']];
    var sets = T.idx && T.idx.sets && T.idx.sets.length ? T.idx.sets : [];
    var modeBar = '<div class="tf-mode"><div class="tf-mtab">' + modes.map(function (m) { return '<button class="' + (T.mode === m[0] ? 'on' : '') + '" onclick="tftMode(\'' + m[0] + '\')">' + m[1] + '</button>'; }).join('') + '</div>' +
      (sets.length ? '<label class="tf-sea">📚 <select onchange="tftSeason(this.value)">' + sets.map(function (n) { return '<option value="' + n + '"' + ((T.sea || T.idx.current) === n ? ' selected' : '') + '>세트 ' + n + (n === T.idx.current ? ' (지금)' : '') + '</option>'; }).join('') + '</select></label>' : '') + '</div>';
    if (T.mode === 'du') srt = [['tier', '더블업 티어순'], ['avg', '평균 팀 등수순'], ['w', '팀 1등 많은 순'], ['n', '많이 한 순']];
    var cname = (document.title || '').split(/[|·\-]/)[0].trim();
    return '<div class="tf-top"><button class="tf-back" onclick="tftSwitch()">◀ 롤 전적으로</button><span class="tf-cm">' + esc(cname) + '</span><span class="tf-me">' + (me() && typeof _discordUser !== 'undefined' ? esc(_discordUser.displayName || _discordUser.username || '') : '') + '</span></div>' +
      '<div class="tf-head"><div class="tf-ttl"><b>♟️ 롤토체스 랭킹</b><span>등록한 회원 ' + Object.keys(T.board || {}).length + '명 · ' + (T.sum ? '세트 ' + T.sum.set + ' 시즌 기록 ' + T.sum.matches.toLocaleString('ko-KR') + '판 기준 · 기록 ' + ago(T.sum.at) + ' 업데이트' : '최근 10판 기준') + ' · 티어 갱신은 1시간에 한 번</span></div>' +
      '<div class="tf-acts">' + btns + '</div></div>' +
      modeBar +
      (T.mode === 'pair' ? '<div class="tf-sort">' + [[1, '전부'], [2, '2판 이상'], [5, '5판 이상'], [10, '10판 이상']].map(function (x) { return '<button class="' + (T.pmin === x[0] ? 'on' : '') + '" onclick="tftPmin(' + x[0] + ')">' + x[1] + '</button>'; }).join('') + '<span class="tf-at">함께 한 판 수</span></div>'
        : '<div class="tf-sort">' + srt.map(function (s) { var cur = T.mode === 'du' ? T.dsort : T.sort; return '<button class="' + (cur === s[0] ? 'on' : '') + '" onclick="' + (T.mode === 'du' ? 'tftDsort' : 'tftSort') + '(\'' + s[0] + '\')">' + s[1] + '</button>'; }).join('') + '<span class="tf-at">표 ' + ago(T.at) + ' 기준</span></div>');
  }
  function tierCell(r) {
    if (!r.r) return '<div class="tf-tier un"><span class="tf-em ph">?</span><div><b>언랭</b><small>랭크 기록 없음</small></div></div>';
    var em = emblem(r.r.t), col = TCOL[r.r.t] || '#aaa', high = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].indexOf(r.r.t) >= 0;
    var dl = typeof r.dl === 'number' && r.dl !== 0 ? '<em class="' + (r.dl > 0 ? 'up' : 'dn') + '">' + (r.dl > 0 ? '▲' : '▼') + Math.abs(r.dl) + '</em>' : '';
    return '<div class="tf-tier" style="--tc:' + col + '">' + (em ? '<img class="tf-em" src="' + em + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="tf-em ph"></span>') +
      '<div><b>' + TKO[r.r.t] + (high ? '' : ' ' + r.r.d) + '</b><small>' + r.r.lp + ' LP ' + dl + '</small></div></div>';
  }
  function gamesCell(r) {
    var g = r.sg || r.g || []; if (!g.length) return '<span class="tf-dim">최근 기록 없음</span>';
    return '<div class="tf-gs">' + g.map(function (x) { return '<i class="p' + x[0] + (x[1] === 1100 ? '' : ' nr') + '" title="' + (QN[x[1]] || '기타') + ' · ' + x[0] + '등 · ' + new Date(x[2]).toLocaleDateString('ko-KR') + '">' + x[0] + '</i>'; }).join('') + '</div>';
  }
  function trCell(r) {
    var t = r.str || r.tr || []; if (!t.length) return '<span class="tf-dim">-</span>';
    return '<div class="tf-trs">' + t.slice(0, 2).map(function (x) { var i = trInfo(x[0]); return '<span class="tf-tr" title="최근 10판 중 ' + x[1] + '판">' + (i.icon ? '<img src="' + i.icon + '" alt="" onerror="this.remove()">' : '') + esc(i.name) + '<small>×' + x[1] + '</small></span>'; }).join('') + '</div>';
  }
  function unCell(r) {
    var u = (r.sun || r.un || [])[0]; if (!u) return '<span class="tf-dim">-</span>';
    var i = unInfo(u[0]);
    return '<div class="tf-un tfc' + (i.cost || 0) + '" title="' + esc(i.name) + ' · 최근 10판 중 ' + u[1] + '판 · 최고 ' + u[2] + '성">' + (i.icon ? '<img src="' + i.icon + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="ph"></span>') + '<span><b>' + esc(i.name) + '</b><small>' + '★'.repeat(Math.min(3, u[2] || 1)) + ' · ' + u[1] + '판</small></span></div>';
  }
  function modeCell(r) {
    var o = [];
    if (r.du && r.du.t) o.push('<span title="더블업">👥 ' + TKO[r.du.t].slice(0, 2) + (['MASTER', 'GRANDMASTER', 'CHALLENGER'].indexOf(r.du.t) >= 0 ? '' : ' ' + r.du.d) + '</span>');
    if (r.tb && r.tb.t) { var tb = TURBO[r.tb.t] || [r.tb.t, '#aaa']; o.push('<span title="초고속 모드 ' + r.tb.r + '점" style="color:' + tb[1] + '">⚡ ' + tb[0] + '</span>'); }
    return o.length ? '<div class="tf-md">' + o.join('') + '</div>' : '<span class="tf-dim">-</span>';
  }
  // 📱 모바일: 표 대신 한 사람당 카드 한 장 (같은 데이터 · 화면 너비 640px 이하에서만 보여요)
  function cardsHtml(L, ti) {
    return '<div class="tf-cards">' + L.map(function (r, i) {
      var s = r.ss || r.s || {}, mine = r.did === me(), games = r.r ? (r.r.w || 0) + (r.r.l || 0) : 0, top = i < 3 && r.r;
      var avgCls = s.avg ? (s.avg <= 3.5 ? 'g' : s.avg <= 4.5 ? 'o' : 'b') : '';
      var mAct = isMaster() && /^m_/.test(r.did) ? '<span class="tf-ma"><button title="갱신" onclick="tftMOne(\'' + r.did + '\',this)">↻</button><button class="x" title="랭킹에서 빼기" onclick="tftMDel(\'' + r.did + '\')">✕</button></span>' : '';
      var tt = (ti[r.did] || []).map(function (x) { return '<span title="' + esc(x[2]) + '">' + x[0] + ' ' + esc(x[1]) + '</span>'; }).join('');
      var tr = (r.str || r.tr || []).slice(0, 3).map(function (x) { var k = trInfo(x[0]); return '<span class="tf-tr">' + (k.icon ? '<img src="' + k.icon + '" alt="" onerror="this.remove()">' : '') + esc(k.name) + '<small>×' + x[1] + '</small></span>'; }).join('');
      var u = (r.sun || r.un || [])[0], un = '';
      if (u) { var ui = unInfo(u[0]); un = '<span class="tf-cu tfc' + (ui.cost || 0) + '">' + (ui.icon ? '<img src="' + ui.icon + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<i></i>') + '<em>최애</em>' + esc(ui.name) + '<small>' + '★'.repeat(Math.max(1, Math.min(3, u[2] || 1))) + '</small></span>'; }
      var md = modeCell(r);
      return '<div class="tf-cd' + (mine ? ' me' : '') + (top ? ' top' + (i + 1) : '') + '" style="animation-delay:' + Math.min(i, 12) * 35 + 'ms">' +
        '<div class="tf-cd-h"><span class="tf-cd-rk">' + (top ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span>' +
          '<div class="tf-cd-nm"><b' + nmClick(r.did) + '>' + esc(r.ln || '') + '</b>' + (r.tn ? '<small>♟️ ' + esc(r.tn) + '</small>' : '') +
            '<span>' + (mine ? '<em>나</em>' : '') + (isMaster() && /^m_/.test(r.did) ? '<em class="tf-mg">👑 추가</em>' : '') + mAct + '</span></div>' +
          '<div class="tf-cd-tier">' + tierCell(r) + '</div></div>' +
        (r.g && r.g.length ? '<div class="tf-cd-g"><small>최근 ' + r.g.length + '판</small>' + gamesCell(r) + '</div>' : '') +
        '<div class="tf-cd-st">' +
          '<div><small>평균 등수</small><b class="tf-avg ' + avgCls + '">' + (s.avg || '-') + '</b></div>' +
          '<div><small>순방률</small><b>' + (s.n ? s.t4 + '%' : '-') + '</b>' + (s.n ? '<i class="tf-cd-bar"><u style="width:' + s.t4 + '%"></u></i>' : '') + '</div>' +
          '<div><small>1등</small><b class="' + (s.w ? 'tf-w' : '') + '">' + (s.n ? s.w || 0 : '-') + '</b></div>' +
          '<div><small>랭크 판수</small><b>' + (games || '-') + '</b></div></div>' +
        (tr || un || md.indexOf('tf-dim') < 0 ? '<div class="tf-cd-x">' + (tr ? '<div class="tf-cd-tr">' + tr + '</div>' : '') + '<div class="tf-cd-xr">' + un + (md.indexOf('tf-dim') < 0 ? md : '') + '</div></div>' : '') +
        '<div class="tf-cd-f">' + (tt ? '<div class="tf-tt">' + tt + '</div>' : '<span></span>') + '<span class="tf-dim">' + ago(r.up) + '</span></div></div>';
    }).join('') + '</div>';
  }
  function tableHtml() {
    var L = rows(), ti = titles(L);
    if (!L.length) return '<div class="tf-empty"><b>아직 등록한 회원이 없어요</b>디스코드 로그인하고 첫 번째로 롤토체스 계정을 등록해 보세요</div>';
    var h = '<div class="tf-tw"><table class="tf-t"><thead><tr><th>#</th><th class="l">소환사</th><th class="l">랭크 티어</th><th>판수</th><th class="l">' + (T.sum ? '시즌 최근 랭크' : '최근 10판') + '</th><th>' + (T.sum ? '시즌 평균 등수' : '평균 등수') + '</th><th>순방률</th><th>1등</th><th class="l">주력 시너지</th><th class="l">최애 유닛</th><th class="l">다른 모드</th><th class="l">칭호</th><th>갱신</th></tr></thead><tbody>';
    L.forEach(function (r, i) {
      var s = r.ss || r.s || {}, mine = r.did === me(), games = r.r ? (r.r.w || 0) + (r.r.l || 0) : 0;
      var avgCls = s.avg ? (s.avg <= 3.5 ? 'g' : s.avg <= 4.5 ? 'o' : 'b') : '';
      h += '<tr class="' + (mine ? 'me' : '') + (i < 3 && r.r ? ' top' + (i + 1) : '') + '">' +
        '<td class="rk">' + (i < 3 && r.r ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</td>' +
        '<td class="l"><div class="tf-nm"><b' + nmClick(r.did) + '>' + esc(r.ln || '') + '</b>' + (r.tn ? '<small title="롤토체스는 다른 계정으로 등록했어요">♟️ ' + esc(r.tn) + '</small>' : '') + (mine ? '<em>나</em>' : '') + (isMaster() && /^m_/.test(r.did) ? '<em class="tf-mg" title="마스터가 추가한 계정">👑 추가</em><span class="tf-ma"><button title="갱신" onclick="tftMOne(\'' + r.did + '\',this)">↻</button><button class="x" title="랭킹에서 빼기" onclick="tftMDel(\'' + r.did + '\')">✕</button></span>' : '') + '</div></td>' +
        '<td class="l">' + tierCell(r) + '</td>' +
        '<td>' + (games ? games + '<small class="tf-u">판</small>' : '-') + '</td>' +
        '<td class="l">' + gamesCell(r) + '</td>' +
        '<td><b class="tf-avg ' + avgCls + '">' + (s.avg || '-') + '</b></td>' +
        '<td>' + (s.n ? '<div class="tf-bar"><i style="width:' + s.t4 + '%"></i><span>' + s.t4 + '%</span></div>' : '-') + '</td>' +
        '<td>' + (s.n ? (s.w ? '<b class="tf-w">' + s.w + '</b>' : '0') : '-') + '</td>' +
        '<td class="l">' + trCell(r) + '</td>' +
        '<td class="l">' + unCell(r) + '</td>' +
        '<td class="l">' + modeCell(r) + '</td>' +
        '<td class="l"><div class="tf-tt">' + (ti[r.did] || []).map(function (x) { return '<span title="' + esc(x[2]) + '">' + x[0] + ' ' + esc(x[1]) + '</span>'; }).join('') + '</div></td>' +
        '<td class="tf-dim">' + ago(r.up) + '</td></tr>';
    });
    return h + '</tbody></table></div>' + cardsHtml(L, ti);
  }
  function draw() {
    var el = document.getElementById('tft-view'); if (!el) return;
    if (T.loading && !T.board) { el.innerHTML = '<div class="tf"><div class="tf-empty">롤토체스 랭킹을 불러오는 중…</div></div>'; return; }
    if (T.err && !T.board) { el.innerHTML = '<div class="tf"><div class="tf-empty"><b>불러오지 못했어요</b>' + esc(T.err) + '<br><button class="tf-b" onclick="tftReload()">다시 시도</button></div></div>'; return; }
    el.innerHTML = '<div class="tf">' + headHtml() + (T.mode === 'du' ? duHtml() : T.mode === 'pair' ? pairHtml() : tableHtml()) + '</div>' + modalHtml();
  }
  // 등록 창
  function modalHtml() { return '<div class="tf-mo" id="tf-mo" onclick="if(event.target===this)tftRegClose()"><div class="tf-mb" id="tf-mb"></div></div>'; }
  window.tftRegOpen = function (change) {
    var lk = typeof _discordLinkData !== 'undefined' ? _discordLinkData : null;
    if (!lk) { alert('먼저 이 커뮤니티에 소환사 계정을 등록해 주세요.\n디스코드 내전 포스트의 "🎮 소환사 계정 등록" 버튼으로 할 수 있어요.'); return; }
    var mb = document.getElementById('tf-mb'), mo = document.getElementById('tf-mo'); if (!mb) return;
    mb.classList.remove('wide2'); mb.classList.remove('dt');
    var ln = lk.riotName + '#' + lk.riotTag;
    mb.innerHTML = '<b class="tf-mt">♟️ 롤토체스 계정 ' + (change ? '바꾸기' : '등록') + '</b>' +
      '<p>연동된 소환사 계정 <b>' + esc(ln) + '</b>으로 등록할까요?</p>' +
      '<button class="tf-b pri wide" onclick="tftReg(false)">' + esc(ln) + ' 으로 등록</button>' +
      '<div class="tf-or">또는 다른 계정</div>' +
      '<p class="tf-sm">롤토체스를 다른 계정으로 한다면 그 계정을 넣어 주세요. 표에는 <b>' + esc(ln) + '</b> 이름이 나오고, 롤토체스 정보만 그 계정 것으로 보여요.</p>' +
      '<div class="tf-in"><input id="tf-rid" placeholder="이름#태그 (예: 롤체장인#KR1)" onkeydown="if(event.key===\'Enter\')tftReg(true)"><button class="tf-b" onclick="tftReg(true)">이 계정으로 등록</button></div>' +
      '<div class="tf-msg" id="tf-msg"></div>' + (change ? '<p class="tf-sm">계정을 바꾸는 것도 갱신처럼 1시간에 한 번만 할 수 있어요.</p>' : '') +
      '<button class="tf-b ghost wide" onclick="tftRegClose()">닫기</button>';
    mo.classList.add('on');
  };
  window.tftRegClose = function () { var mo = document.getElementById('tf-mo'); if (mo) mo.classList.remove('on'); };
  function needToken() {
    var t = dtoken(); if (t) return t;
    if (confirm('롤토체스 등록을 하려면 디스코드에 다시 로그인해야 해요. 로그인할까요?')) window.tftLogin();
    return null;
  }
  window.tftLogin = function () { try { sessionStorage.setItem('tft_after_login', '1'); } catch (e) {} if (typeof discordHeaderLogin === 'function') discordHeaderLogin(); };
  window.tftReg = async function (other) {
    var t = needToken(); if (!t || T.busy) return;
    var body = { op: 'register', dtoken: t, other: !!other }, msg = document.getElementById('tf-msg');
    if (other) {
      var v = (document.getElementById('tf-rid').value || '').trim(), k = v.lastIndexOf('#');
      if (k < 1) { msg.textContent = '이름#태그 형식으로 넣어 주세요'; return; }
      body.name = v.slice(0, k).trim(); body.tag = v.slice(k + 1).trim();
    }
    T.busy = true; msg.className = 'tf-msg'; msg.textContent = '롤토체스 정보를 불러오는 중… (10초 정도 걸려요)';
    try { var j = await post(body); putRow(j.did, j.row); window.tftRegClose(); draw(); toastT('등록했어요!'); }
    catch (e) { msg.className = 'tf-msg err'; msg.textContent = e.message; if (e.j && e.j.relogin) { try { sessionStorage.removeItem('discord_dtoken'); } catch (x) {} } }
    T.busy = false;
  };
  window.tftRefresh = async function () {
    var t = needToken(); if (!t || T.busy) return; var b = document.getElementById('tf-up');
    T.busy = true; if (b) { b.disabled = true; b.textContent = '갱신 중…'; }
    try { var j = await post({ op: 'refresh', dtoken: t }); putRow(j.did, j.row); toastT('갱신했어요'); }
    catch (e) { if (e.j && e.j.row) putRow(me(), e.j.row); toastT(e.message); }
    T.busy = false; draw();
  };
  window.tftRemove = async function () {
    if (!confirm('롤토체스 랭킹에서 내 정보를 지울까요?')) return; var t = needToken(); if (!t) return;
    try { await post({ op: 'remove', dtoken: t }); putRow(me(), null); draw(); toastT('등록을 해제했어요'); } catch (e) { toastT(e.message); }
  };
  // ── 👑 마스터: 계정 여러 개 넣기 ──
  //   한 줄에 하나씩(이름#태그) · 쉼표로 이어 써도 돼요 · 서버 부담을 줄이려고 한 계정씩 차례로 넣어요
  function parseIds(t) {
    var seen = {}, out = [];
    String(t || '').split(/[\n,]+/).forEach(function (x) {
      x = x.trim(); var k = x.lastIndexOf('#'); if (k < 1 || k === x.length - 1) { if (x) out.push({ raw: x, bad: true }); return; }
      var n = x.slice(0, k).trim(), g = x.slice(k + 1).trim(), key = (n + '#' + g).toLowerCase().replace(/\s+/g, '');
      if (seen[key]) return; seen[key] = 1; out.push({ raw: n + '#' + g, name: n, tag: g });
    });
    return out.slice(0, 100);
  }
  window.tftMOpen = function () {
    if (!isMaster()) return;
    var mb = document.getElementById('tf-mb'), mo = document.getElementById('tf-mo'); if (!mb) return;
    mb.classList.remove('dt'); mb.classList.add('wide2');
    mb.innerHTML = '<b class="tf-mt">👑 롤토체스 랭킹에 계정 추가</b>' +
      '<p class="tf-sm">라이엇 ID를 한 줄에 하나씩 넣어 주세요 (쉼표로 이어 써도 돼요 · 한 번에 100개까지). 디스코드 연동 없이 그 계정 이름으로 랭킹에 들어가요. 이미 랭킹에 있는 계정은 건너뛰어요.</p>' +
      '<textarea class="tf-ta" id="tf-mids" placeholder="롤체장인#KR1&#10;순방요정#1234&#10;..."></textarea>' +
      '<div class="tf-prog" id="tf-mp" style="display:none"><i></i></div><div class="tf-ml" id="tf-ml"></div>' +
      '<button class="tf-b pri wide" id="tf-mgo" onclick="tftMAdd()">추가하기</button>' +
      '<button class="tf-b ghost wide" id="tf-mcl" onclick="tftMClose()">닫기</button>';
    mo.classList.add('on');
    setTimeout(function () { var t = document.getElementById('tf-mids'); if (t) t.focus(); }, 50);
  };
  window.tftMClose = function () {
    if (T.mRun && !confirm('아직 넣는 중이에요. 멈추고 닫을까요? (이미 넣은 계정은 그대로 있어요)')) return;
    T.mRun = false; var mb = document.getElementById('tf-mb'); if (mb) mb.classList.remove('wide2'); window.tftRegClose(); draw();
  };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  // 한 계정 처리 (라이엇이 바쁘면 조금 기다렸다 한 번 더)
  async function mCall(body) {
    try { return await post(Object.assign({ token: mToken() }, body)); }
    catch (e) {
      if (e.j && e.j.rl) { await sleep(12000); return await post(Object.assign({ token: mToken() }, body)); }
      throw e;
    }
  }
  window.tftMAdd = async function () {
    if (T.mRun) return;
    var L = parseIds((document.getElementById('tf-mids') || {}).value), ml = document.getElementById('tf-ml'), go = document.getElementById('tf-mgo'), pb = document.getElementById('tf-mp');
    if (!L.length) { toastT('라이엇 ID를 넣어 주세요 (이름#태그)'); return; }
    T.mRun = true; go.disabled = true; go.textContent = '넣는 중…'; pb.style.display = ''; ml.innerHTML = '';
    var rowsEl = L.map(function (x) { var d = document.createElement('div'); d.innerHTML = '<b>' + esc(x.raw) + '</b><span class="wt">' + (x.bad ? '' : '기다리는 중') + '</span>'; ml.appendChild(d); return d; });
    var ok = 0, skip = 0, fail = 0;
    for (var i = 0; i < L.length && T.mRun; i++) {
      var x = L[i], st = rowsEl[i].querySelector('span');
      if (x.bad) { st.className = 'er'; st.textContent = '이름#태그 형식이 아니에요'; fail++; continue; }
      st.className = 'go'; st.textContent = '불러오는 중…'; rowsEl[i].scrollIntoView({ block: 'nearest' });
      try {
        var j = await mCall({ op: 'm-add', name: x.name, tag: x.tag });
        putRow(j.key, j.row); st.className = 'ok'; st.textContent = '✅ ' + (j.row.r ? (TKO[j.row.r.t] || j.row.r.t) + ' ' + (j.row.r.t && TIERS.indexOf(j.row.r.t) < 3 ? '' : (j.row.r.d || '')) + ' ' + (j.row.r.lp || 0) + 'LP' : '랭크 없음'); ok++;
      } catch (e) {
        if (e.j && (e.j.dup || e.j.same)) { st.className = 'wt'; st.textContent = '이미 있어요'; skip++; }
        else { st.className = 'er'; st.textContent = '❌ ' + e.message; fail++; if (e.j && e.j.relogin) { T.mRun = false; break; } }
      }
      pb.firstChild.style.width = Math.round((i + 1) / L.length * 100) + '%';
      if (i < L.length - 1) await sleep(1500);   // 라이엇 요청 한도에 걸리지 않게 천천히
    }
    T.mRun = false; go.disabled = false; go.textContent = '추가하기';
    toastT('추가 ' + ok + ' · 이미 있음 ' + skip + ' · 실패 ' + fail);
  };
  // 마스터가 추가한 계정 갱신 (하나 · 전부)
  window.tftMOne = async function (key, btn) {
    if (!isMaster() || T.busy) return; T.busy = true; if (btn) { btn.disabled = true; btn.textContent = '…'; }
    try { var j = await mCall({ op: 'm-refresh', key: key }); putRow(j.key, j.row); toastT('갱신했어요'); }
    catch (e) { toastT(e.message); }
    T.busy = false; draw();
  };
  window.tftMRefreshAll = async function () {
    if (!isMaster() || T.busy) return;
    var now = Date.now(), keys = Object.keys(T.board || {}).filter(function (k) { return /^m_/.test(k) && !(T.board[k].up && now - T.board[k].up < COOL); });
    if (!keys.length) { toastT('지금 갱신할 수 있는 계정이 없어요 (계정마다 1시간에 한 번)'); return; }
    if (!confirm('마스터가 추가한 계정 ' + keys.length + '개를 갱신할까요?\n한 계정씩 차례로 해서 ' + Math.ceil(keys.length * 4 / 60) + '분쯤 걸려요. 이 화면을 켜 두세요.')) return;
    T.busy = true; var ok = 0, fail = 0;
    for (var i = 0; i < keys.length; i++) {
      var b = document.getElementById('tf-mall'); if (b) { b.disabled = true; b.textContent = '↻ 갱신 중 ' + (i + 1) + ' / ' + keys.length; }
      try { var j = await mCall({ op: 'm-refresh', key: keys[i] }); putRow(j.key, j.row); ok++; } catch (e) { fail++; if (e.j && e.j.relogin) break; }
      if (i < keys.length - 1) await sleep(1500);
    }
    T.busy = false; draw(); toastT('갱신 ' + ok + '개' + (fail ? ' · 실패 ' + fail + '개' : ''));
  };
  window.tftMDel = async function (key) {
    var r = T.board && T.board[key]; if (!r || !confirm('"' + (r.ln || key) + '" 을(를) 롤토체스 랭킹에서 뺄까요?')) return;
    try { await mCall({ op: 'm-remove', key: key }); putRow(key, null); draw(); toastT('뺐어요'); } catch (e) { toastT(e.message); }
  };
  window.tftSort = function (k) { T.sort = k; draw(); };
  window.tftDsort = function (k) { T.dsort = k; draw(); };
  window.tftPmin = function (n) { T.pmin = n; draw(); };
  window.tftMode = function (m) { T.mode = m; draw(); };
  window.tftSeason = async function (n) { T.sea = +n || 0; T.loading = true; await loadSeason(); T.loading = false; draw(); };
  function nmClick(did) { return T.sum && T.sum.players && T.sum.players[did] ? ' class="tf-lk" onclick="tftDetail(\'' + did + '\')" title="시즌 기록 보기"' : ''; }
  function noSeason(what) {
    return '<div class="tf-empty"><b>아직 시즌 기록이 없어요</b>' + what + ' 순위는 시즌 판 기록으로 만들어요.<br>마스터가 룽봇 앱의 ♟️ 롤체 수집을 켜면 자동으로 채워져요.</div>';
  }
  // 깐부 이름: k:키 → 랭킹 이름 · n:라이엇ID → 비회원
  function palName(pk) {
    if (/^k:/.test(pk)) { var k = pk.slice(2), r = (T.board && T.board[k]) || (T.sum && T.sum.players[k]) || {}; return { name: r.ln || '?', mem: true, key: k }; }
    return { name: pk.slice(2) || '?', mem: false };
  }
  function tpChips(list) {
    if (!list.length) return '<span class="tf-dim">기록 없음</span>';
    return '<div class="tf-gs du">' + list.map(function (x) { return '<i class="t' + x[4] + '" title="팀 ' + x[4] + '등 · ' + esc(x[6] || '') + ' · ' + new Date(x[1]).toLocaleDateString('ko-KR') + '">' + x[4] + '</i>'; }).join('') + '</div>';
  }
  function duRows() {
    var SP = T.sum.players, L = Object.keys(SP).filter(function (k) { return SP[k].du && (T.board || {})[k]; }).map(function (k) { return Object.assign({ did: k, sp: SP[k] }, T.board[k]); });
    var key = T.dsort;
    L.sort(function (a, b) {
      var da = a.sp.du, db = b.sp.du;
      if (key === 'avg') return da.avg - db.avg || db.n - da.n;
      if (key === 'w') return db.w - da.w || da.avg - db.avg;
      if (key === 'n') return db.n - da.n || da.avg - db.avg;
      return score(b.du) - score(a.du) || da.avg - db.avg;
    });
    return L;
  }
  function duTier(r) {
    if (!r.du || !r.du.t) return '<div class="tf-tier un"><span class="tf-em ph">?</span><div><b>언랭</b><small>더블업 랭크 없음</small></div></div>';
    var em = emblem(r.du.t), col = TCOL[r.du.t] || '#aaa', high = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].indexOf(r.du.t) >= 0;
    return '<div class="tf-tier" style="--tc:' + col + '">' + (em ? '<img class="tf-em" src="' + em + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="tf-em ph"></span>') + '<div><b>' + TKO[r.du.t] + (high ? '' : ' ' + r.du.d) + '</b><small>' + (r.du.lp || 0) + ' LP</small></div></div>';
  }
  function palsHtml(sp, n) {
    var P = (sp.pals || []).slice(0, n || 2);
    if (!P.length) return '<span class="tf-dim">-</span>';
    return '<div class="tf-pals">' + P.map(function (p) { var x = palName(p[0]); return '<span class="' + (x.mem ? 'm' : '') + '" title="함께 ' + p[1] + '판 · 평균 ' + p[2] + '등 · 1등 ' + p[3] + '번">' + (x.mem ? '🤝 ' : '') + esc(x.name) + ' <small>' + p[1] + '판</small></span>'; }).join('') + '</div>';
  }
  function duHtml() {
    if (!T.sum) return noSeason('깐부(더블업)');
    var L = duRows();
    if (!L.length) return '<div class="tf-empty"><b>이번 시즌 더블업 기록이 없어요</b>등록한 회원이 더블업을 하면 여기에 나와요</div>';
    var avgC = function (v) { return v <= 2 ? 'g' : v <= 2.6 ? 'o' : 'b'; };
    var h = '<div class="tf-tw"><table class="tf-t du"><thead><tr><th>#</th><th class="l">소환사</th><th class="l">더블업 티어</th><th>판수</th><th class="l">최근 10판 (팀 등수)</th><th>평균 팀 등수</th><th>2등 안</th><th>팀 1등</th><th class="l">주 깐부</th></tr></thead><tbody>';
    var cards = '<div class="tf-cards">';
    L.forEach(function (r, i) {
      var d = r.sp.du, mine = r.did === me(), top = i < 3, gl = (r.sp.g || []).filter(function (x) { return x[2] === 1160; }).slice(0, 10);
      h += '<tr class="' + (mine ? 'me' : '') + (top ? ' top' + (i + 1) : '') + '"><td class="rk">' + (top ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</td>' +
        '<td class="l"><div class="tf-nm"><b' + nmClick(r.did) + '>' + esc(r.ln || '') + '</b>' + (r.tn ? '<small>♟️ ' + esc(r.tn) + '</small>' : '') + (mine ? '<em>나</em>' : '') + '</div></td>' +
        '<td class="l">' + duTier(r) + '</td><td>' + d.n + '<small class="tf-u">판</small></td><td class="l">' + tpChips(gl) + '</td>' +
        '<td><b class="tf-avg ' + avgC(d.avg) + '">' + d.avg + '</b></td><td><div class="tf-bar"><i style="width:' + d.t2 + '%"></i><span>' + d.t2 + '%</span></div></td>' +
        '<td>' + (d.w ? '<b class="tf-w">' + d.w + '</b>' : '0') + '</td><td class="l">' + palsHtml(r.sp, 2) + '</td></tr>';
      cards += '<div class="tf-cd' + (mine ? ' me' : '') + (top ? ' top' + (i + 1) : '') + '" style="animation-delay:' + Math.min(i, 12) * 35 + 'ms">' +
        '<div class="tf-cd-h"><span class="tf-cd-rk">' + (top ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span><div class="tf-cd-nm"><b' + nmClick(r.did) + '>' + esc(r.ln || '') + '</b>' + (r.tn ? '<small>♟️ ' + esc(r.tn) + '</small>' : '') + '<span>' + (mine ? '<em>나</em>' : '') + '</span></div><div class="tf-cd-tier">' + duTier(r) + '</div></div>' +
        (gl.length ? '<div class="tf-cd-g"><small>최근 ' + gl.length + '판</small>' + tpChips(gl) + '</div>' : '') +
        '<div class="tf-cd-st"><div><small>평균 팀 등수</small><b class="tf-avg ' + avgC(d.avg) + '">' + d.avg + '</b></div><div><small>2등 안</small><b>' + d.t2 + '%</b><i class="tf-cd-bar"><u style="width:' + d.t2 + '%"></u></i></div><div><small>팀 1등</small><b class="' + (d.w ? 'tf-w' : '') + '">' + d.w + '</b></div><div><small>판수</small><b>' + d.n + '</b></div></div>' +
        '<div class="tf-cd-f">' + palsHtml(r.sp, 3) + '</div></div>';
    });
    return h + '</tbody></table></div>' + cards + '</div>';
  }
  function pairHtml() {
    if (!T.sum) return noSeason('깐부 팀');
    var L = (T.sum.pairs || []).filter(function (p) { return p.n >= T.pmin; }).slice().sort(function (a, b) { return a.avg - b.avg || b.n - a.n; });
    if (!L.length) return '<div class="tf-empty"><b>조건에 맞는 깐부 팀이 없어요</b>' + (T.pmin > 1 ? '판 수 조건을 낮춰 보세요' : '이번 시즌 더블업 기록이 아직 없어요') + '</div>';
    var nm = function (pk) { var x = palName(pk); return '<span class="' + (x.mem ? 'm' : 'nm') + '"' + (x.mem && x.key ? nmClick(x.key).replace(' class="tf-lk"', '') : '') + '>' + esc(x.name) + (x.mem ? '' : '<small>비회원</small>') + '</span>'; };
    return '<div class="tf-pairs">' + L.slice(0, 100).map(function (p, i) {
      var top = i < 3, avgC = p.avg <= 2 ? 'g' : p.avg <= 2.6 ? 'o' : 'b', wr = Math.round(p.w / p.n * 100);
      return '<div class="tf-pr' + (top ? ' top' + (i + 1) : '') + '" style="animation-delay:' + Math.min(i, 14) * 35 + 'ms"><span class="rk">' + (top ? ['🥇', '🥈', '🥉'][i] : i + 1) + '</span>' +
        '<div class="who">' + nm(p.a) + '<i>&amp;</i>' + nm(p.b) + '</div>' +
        '<div class="ns"><div><small>함께</small><b>' + p.n + '<em>판</em></b></div><div><small>평균 팀 등수</small><b class="tf-avg ' + avgC + '">' + p.avg + '</b></div><div><small>팀 1등</small><b class="' + (p.w ? 'tf-w' : '') + '">' + p.w + '<em>(' + wr + '%)</em></b></div><div class="lt"><small>마지막</small><b>' + ago(p.last) + '</b></div></div></div>';
    }).join('') + '</div>';
  }
  // 📊 한 사람 시즌 상세 (이름 누르면)
  window.tftDetail = function (did) {
    var sp = T.sum && T.sum.players[did]; if (!sp) return;
    var br = (T.board || {})[did] || {}, mb = document.getElementById('tf-mb'), mo = document.getElementById('tf-mo'); if (!mb) return;
    mb.classList.remove('wide2'); mb.classList.add('dt');
    var blk = function (t, x, du) { return x ? '<div class="tf-dt-b"><small>' + t + '</small><b>' + x.n + '<em>판</em></b><span>평균 ' + (du ? '팀 ' : '') + x.avg + '등 · ' + (du ? '2등 안 ' + x.t2 : '순방 ' + x.t4) + '% · ' + (du ? '팀 ' : '') + '1등 ' + x.w + '번</span></div>' : '<div class="tf-dt-b off"><small>' + t + '</small><b>-</b><span>이번 시즌 기록 없음</span></div>'; };
    var trs = (sp.tr || []).map(function (x) { var k = trInfo(x[0]); return '<span class="tf-tr">' + (k.icon ? '<img src="' + k.icon + '" alt="" onerror="this.remove()">' : '') + esc(k.name) + '<small>×' + x[1] + '</small></span>'; }).join('');
    var uns = (sp.un || []).map(function (u) { var k = unInfo(u[0]); return '<span class="tf-cu tfc' + (k.cost || 0) + '">' + (k.icon ? '<img src="' + k.icon + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<i></i>') + esc(k.name) + '<small>' + u[1] + '판</small></span>'; }).join('');
    var gl = (sp.g || []).map(function (x) {
      var du = x[2] === 1160, pl = du ? x[4] : x[3], cls = du ? 't' + pl : 'p' + pl;
      return '<div class="tf-dt-g"><i class="' + cls + '">' + pl + '</i><div><b>' + (QN[x[2]] || '기타') + (du && x[6] ? ' · 🤝 ' + esc(x[6]) : '') + '</b><small>' + new Date(x[1]).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' · Lv ' + x[5] + '</small></div>' +
        '<span class="u">' + (x[8] || []).map(function (u) { var k = unInfo(u[0]); return k.icon ? '<img src="' + k.icon + '" alt="" title="' + esc(k.name) + ' ' + u[1] + '성" onerror="this.remove()">' : ''; }).join('') + '</span></div>';
    }).join('');
    mb.innerHTML = '<b class="tf-mt">📊 ' + esc(sp.ln || br.ln || '') + ' · 세트 ' + T.sum.set + ' 시즌</b>' + (sp.tn ? '<p class="tf-sm">♟️ 롤토체스 계정 ' + esc(sp.tn) + '</p>' : '') +
      '<div class="tf-dt-s">' + blk('♟️ 랭크', sp.solo) + blk('👥 더블업', sp.du, 1) + '<div class="tf-dt-b"><small>전체</small><b>' + sp.all + '<em>판</em></b><span>모든 모드</span></div></div>' +
      (sp.pals && sp.pals.length ? '<div class="tf-dt-h">🤝 함께한 깐부</div>' + palsHtml(sp, 5) : '') +
      (trs ? '<div class="tf-dt-h">🧩 많이 쓴 시너지</div><div class="tf-cd-tr">' + trs + '</div>' : '') +
      (uns ? '<div class="tf-dt-h">⭐ 많이 쓴 유닛</div><div class="tf-cd-xr">' + uns + '</div>' : '') +
      '<div class="tf-dt-h">🕹️ 최근 판 <small>(최대 40판)</small></div><div class="tf-dt-gl">' + (gl || '<span class="tf-dim">기록 없음</span>') + '</div>' +
      '<button class="tf-b ghost wide" onclick="tftRegClose()">닫기</button>';
    mo.classList.add('on');
  };
  window.tftReload = function () { T.err = ''; open(true); };
  function toastT(m) { if (typeof toast === 'function') { try { toast(m); return; } catch (e) {} } var d = document.createElement('div'); d.className = 'tf-toast'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }

  // ── 전환 ──
  async function open(force) {
    T.loading = true; draw();
    try { await Promise.all([loadBoard(force), loadDD(), loadSeason(force)]); T.err = ''; } catch (e) { T.err = e.message; }
    T.loading = false; draw();
  }
  window.tftSetMode = function (on) {
    T.on = !!on;
    document.body.classList.toggle('tft-on', T.on);   // 전적 표 · 필터 · 페이지 번호를 CSS로 숨겨요
    var v = document.getElementById('tft-view'), sw = document.getElementById('tft-switch-btn');
    // 롤토체스 화면은 페이지 맨 바깥으로 옮겨서, 나머지(헤더 · 탭 · 필터 · 전적 표)를 전부 가려도 이것만 보이게
    if (v && v.parentNode !== document.body) document.body.appendChild(v);
    if (v) v.style.display = on ? '' : 'none';
    if (sw) { sw.classList.toggle('on', T.on); sw.innerHTML = on ? '⚔️ 롤 전적으로 돌아가기' : '♟️ 롤토체스 랭킹 보기'; }
    if (on) open(false);
  };
  // ── 아케이드풍 전환 화면: 픽셀 타일이 화면을 덮고 → "TFT MODE" → 타일이 걷히면 바뀐 화면 ──
  var _fx = false;
  function arcade(toTft, mid) {
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var cols = window.innerWidth < 640 ? 8 : 16, rws = window.innerWidth < 640 ? 14 : 9, hold = reduce ? 200 : 1500, span = (cols + rws) * 18 + 260, td = reduce ? 0 : Math.max(0, span - 300);
    var pal = toTft ? ['#120A24', '#FFD34D', '#FF5DA2', '#3DE3FF'] : ['#04141A', '#0AC8B9', '#C8AA6E', '#FF4E5E'];
    var o = document.createElement('div'); o.className = 'tfx';
    o.style.cssText = '--c:' + cols + ';--r:' + rws + ';--bg:' + pal[0] + ';--a1:' + pal[1] + ';--a2:' + pal[2] + ';--a3:' + pal[3] + ';--hold:' + hold + 'ms;--td:' + td + 'ms;--txt:' + (hold + 60 - td) + 'ms';
    var tiles = '';
    for (var y = 0; y < rws; y++) for (var x = 0; x < cols; x++) {
      var d = toTft ? (x + y) * 18 : ((cols - 1 - x) + y) * 18;   // 대각선으로 쓸어 덮어요 (돌아갈 땐 반대 방향)
      tiles += '<i style="--d:' + (reduce ? 0 : d) + 'ms"></i>';
    }
    o.innerHTML = '<div class="tfx-g">' + tiles + '</div><div class="tfx-c">' +
      '<div class="tfx-p">' + (toTft ? 'PLAYER 2 HAS ENTERED' : 'CONTINUE?') + '</div>' +
      '<div class="tfx-t">' + (toTft ? 'TFT<br>MODE' : 'LOL<br>MODE') + '</div>' +
      '<div class="tfx-k">' + (toTft ? '♟️ 롤토체스 랭킹' : '⚔️ 롤 전적') + '</div>' +
      (toTft ? '<div class="tfx-hp"><b></b><b></b><b></b><b></b><b></b><b></b><b></b><b></b></div>' : '') +
      '<div class="tfx-s">' + (toTft ? '▶ PRESS START' : '▶ INSERT COIN') + '</div></div>';
    document.body.appendChild(o);
    setTimeout(mid, reduce ? 50 : span);                      // 다 덮였을 때 화면을 바꿔요
    setTimeout(function () { o.remove(); _fx = false; }, (reduce ? 300 : span + hold + 300));
  }
  window.tftToggle = function () {
    if (_fx) return; _fx = true;
    var to = !T.on;
    arcade(to, function () { window.tftSetMode(to); window.scrollTo(0, 0); });
  };
  window.tftIsOn = function () { return T.on; };
  // 로그인하고 돌아오면 등록 창을 바로 열어요
  window.tftAfterLogin = function () {
    var f = null; try { f = sessionStorage.getItem('tft_after_login'); sessionStorage.removeItem('tft_after_login'); } catch (e) {}
    if (f) { window.tftSetMode(true); setTimeout(function () { if (typeof _discordLinkData !== 'undefined' && _discordLinkData) window.tftRegOpen(); }, 1500); }
  };
})();
