/* ══ 🧑‍⚖️ 임시티어부 — 배심원 토의로 임시티어 정하기 (tempjury.html) ══
 *  보기: 마스터 · 임티 관리자 · 임티 관리자가 임명한 배심원(디스코드 계정)
 *  관리: 마스터 · 임티 관리자 — 토의 개시 · 마감(임시티어 반영) · 배심원 인사 / 임티 관리자 지정은 마스터만
 *  서류: 마감된 토의는 서명된 링크(로그인 없이 열람)와 이미지로 공유할 수 있어요
 *  모든 권한 확인 · 임시티어 저장 · 보상은 서버(/tempjury)가 해요
 */
(function () {
  'use strict';
  var API = 'https://api.roonging.com';
  var AC = '#E6A23C';
  var CSS = [
    ".tj,.tj *,.tj-ov,.tj-ov *{box-sizing:border-box}",
    ".tj{max-width:1080px;margin:0 auto;padding:18px 18px 80px;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3}",
    ".tj-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}.tj-top h1{margin:0;font-size:20px;font-weight:800}.tj-top h1 em{font-style:normal;font-size:13px;color:#F5CB86;margin-left:6px}.tj-top .sp{flex:1}",
    ".tj-b{height:34px;padding:0 13px;border-radius:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,transform .1s}.tj-b:hover{background:rgba(255,255,255,.08)}.tj-b:active{transform:scale(.97)}.tj-b:disabled{opacity:.45;cursor:default}",
    ".tj-b.pri{background:linear-gradient(135deg,#F0B45A,#C9832A);border:0;color:#1E1405}.tj-b.dn{border-color:rgba(255,107,107,.45);color:#FF9A9A}.tj-b.ok{border-color:rgba(91,227,139,.45);color:#7FF0A8}.tj-b.sm{height:28px;padding:0 10px;font-size:11.5px}",
    ".tj-b:focus-visible,.tj-in:focus-visible,.tj-case:focus-visible{outline:2px solid " + AC + ";outline-offset:2px}",
    ".tj-tabs{display:flex;gap:4px;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:14px;overflow-x:auto}.tj-tabs button{height:38px;padding:0 14px;border:0;border-bottom:2px solid transparent;background:none;color:#8B95A3;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap}.tj-tabs button.on{color:#F5CB86;border-bottom-color:" + AC + "}",
    ".tj-c{background:#0E151D;border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:16px 18px;margin-bottom:12px}.tj-c h3{margin:0 0 4px;font-size:14.5px;font-weight:800}.tj-c > p{margin:0 0 12px;font-size:12px;color:#8B95A3;line-height:1.6}",
    ".tj-in{height:36px;border-radius:8px;border:1px solid rgba(255,255,255,.13);background:#0A1017;color:#E8EDF3;padding:0 11px;font-family:inherit;font-size:13px;outline:none;width:100%}.tj-in:focus{border-color:" + AC + "}textarea.tj-in{height:auto;min-height:90px;padding:9px 11px;line-height:1.6;resize:vertical}select.tj-in{cursor:pointer}",
    ".tj-g{font-size:11.5px;color:#A3ACBA;line-height:1.55}.tj-dim{color:#6B7684}",
    ".tj-sec{font-size:12px;font-weight:800;color:#8B95A3;margin:4px 2px 8px;letter-spacing:.3px}",
    ".tj-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px;margin-bottom:18px}",
    ".tj-case{display:flex;flex-direction:column;gap:7px;text-align:left;padding:14px 15px;border-radius:13px;border:1px solid rgba(255,255,255,.08);background:#0E151D;color:inherit;font-family:inherit;cursor:pointer;transition:border-color .15s,transform .15s,background .15s;animation:tjIn .3s cubic-bezier(.2,.8,.2,1) both}.tj-case:hover{border-color:rgba(230,162,60,.45);transform:translateY(-1px);background:#101923}",
    ".tj-case.open{border-color:rgba(230,162,60,.28)}.tj-case .hd{display:flex;align-items:center;gap:8px}.tj-case .hd b{font-size:14.5px}.tj-case .hd small{color:#7A8594;font-size:11.5px}.tj-case .ft{display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:11.5px;color:#8B95A3}",
    "@keyframes tjIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}",
    ".tj-bd{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:12px;font-size:11px;font-weight:800;white-space:nowrap}.tj-bd.open{background:rgba(230,162,60,.14);color:#F5CB86;border:1px solid rgba(230,162,60,.4)}.tj-bd.grant{background:rgba(91,227,139,.1);color:#7FF0A8;border:1px solid rgba(91,227,139,.35)}.tj-bd.reject{background:rgba(255,255,255,.05);color:#A3ACBA;border:1px solid rgba(255,255,255,.14)}.tj-bd.mine{background:rgba(120,160,255,.1);color:#A9C1FF;border:1px solid rgba(120,160,255,.35)}.tj-bd.todo{background:rgba(255,107,107,.1);color:#FF9A9A;border:1px solid rgba(255,107,107,.35)}",
    ".tj-empty{padding:36px 10px;text-align:center;color:#8B95A3;font-size:13px;line-height:1.7}",
    ".tj-ov{position:fixed;inset:0;z-index:9000;background:rgba(2,5,9,.78);backdrop-filter:blur(3px);display:flex;align-items:flex-start;justify-content:center;padding:34px 14px;overflow-y:auto}",
    ".tj-md{width:min(820px,100%);background:#0E151D;border:1px solid rgba(230,162,60,.3);border-radius:16px;padding:20px 22px;box-shadow:0 24px 60px rgba(0,0,0,.6);animation:tjMd .25s cubic-bezier(.2,.8,.2,1) both}@keyframes tjMd{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}",
    ".tj-md h2{margin:0;font-size:18px}.tj-md .x{margin-left:auto;width:34px;height:34px;border-radius:9px;background:none;border:0;color:#8B95A3;font-size:20px;cursor:pointer}.tj-md .x:hover{background:rgba(255,255,255,.06);color:#E8EDF3}",
    ".tj-memo{white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.7;color:#D6DCE6;background:#0A1017;border:1px solid rgba(255,255,255,.06);border-radius:10px;padding:11px 13px}",
    ".tj-vt{display:flex;gap:8px}.tj-vt button{flex:1;height:50px;border-radius:12px;border:2px solid rgba(255,255,255,.08);background:#0A1017;color:#C9D1DC;font-family:inherit;font-size:14.5px;font-weight:900;cursor:pointer;transition:border-color .15s,background .15s}.tj-vt button.g.on{border-color:#5BE38B;background:rgba(91,227,139,.1);color:#7FF0A8}.tj-vt button.r.on{border-color:#FF7B7B;background:rgba(255,107,107,.08);color:#FF9A9A}",
    ".tj-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin-top:10px}.tj-f label{display:flex;flex-direction:column;gap:5px;font-size:11.5px;font-weight:700;color:#A3ACBA}",
    ".tj-op{padding:11px 13px;border-radius:10px;border:1px solid rgba(255,255,255,.07);background:#0A1017;margin-bottom:7px}.tj-op .hd{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px}.tj-op .bd{margin-top:6px;white-space:pre-wrap;word-break:break-word;font-size:12.5px;line-height:1.65;color:#C9D1DC}",
    ".tj-sum{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.tj-sum div{flex:1;min-width:110px;padding:10px 12px;border-radius:10px;background:#0A1017;border:1px solid rgba(255,255,255,.06)}.tj-sum small{display:block;font-size:10.5px;color:#7A8594;font-weight:700}.tj-sum b{font-size:18px}",
    ".tj-res{display:flex;flex-direction:column;gap:4px;max-height:240px;overflow-y:auto;margin-top:8px}.tj-res button{display:flex;align-items:center;gap:8px;text-align:left;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.07);background:#0A1017;color:inherit;font-family:inherit;font-size:12.5px;cursor:pointer}.tj-res button:hover{border-color:rgba(230,162,60,.4)}.tj-res button:disabled{opacity:.5;cursor:default}",
    ".tj-mi{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.tj-mi b{word-break:keep-all}",
    ".tj-ttbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-bottom:10px}.tj-chips{display:flex;gap:5px;flex-wrap:wrap}.tj-chips .tj-b.on{border-color:" + AC + ";color:#F5CB86;background:rgba(230,162,60,.1)}.tj-chips b{margin-left:3px}.tj-ttf{display:flex;gap:6px;flex:1;min-width:240px;max-width:420px}",
    ".tj-tth,.tj-tt{display:grid;grid-template-columns:minmax(170px,1.4fr) 150px minmax(170px,1.2fr);gap:10px;align-items:center}.tj-tth.ed,#tj-ttrows.ed .tj-tt{grid-template-columns:minmax(160px,1.2fr) 150px minmax(200px,1.3fr) 290px}#tj-ttrows.ro .tj-tt,.tj-tth.ro{grid-template-columns:minmax(160px,1.2fr) 150px minmax(200px,1.3fr) 110px}",
    ".tj-tth{padding:6px 10px;font-size:10.5px;font-weight:800;color:#6B7684;border-bottom:1px solid rgba(255,255,255,.07)}.tj-tt{padding:11px 10px;border-bottom:1px solid rgba(255,255,255,.05);font-size:13px;transition:background .15s}.tj-tt:hover{background:rgba(255,255,255,.02)}.tj-tt:last-child{border-bottom:0}",
    ".tj-tt .nm{min-width:0}.tj-tt .nm b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tj-tt .nm small{display:block;font-size:11px;color:#7A8594;margin-top:1px}.tj-tt .src{display:flex;flex-direction:column;align-items:flex-start;gap:3px}.tj-tt .src small{font-size:11px;color:#8B95A3}.tj-tt .act{display:flex;gap:5px;justify-content:flex-end;flex-wrap:wrap}",
    "@media(max-width:760px){.tj-tth{display:none}.tj-tt,#tj-ttrows.ed .tj-tt{grid-template-columns:1fr auto;row-gap:6px}.tj-tt .src{grid-column:1 / -1;flex-direction:row;align-items:center;gap:8px}.tj-tt .act{grid-column:1 / -1;justify-content:flex-start}.tj-ttf{max-width:none}}",
    ".tj-tw{overflow-x:auto}.tj-cmp{width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}.tj-cmp th,.tj-cmp td{padding:8px 10px;border-bottom:1px solid rgba(255,255,255,.06);text-align:right;white-space:nowrap}.tj-cmp th:first-child,.tj-cmp tbody th{text-align:left;color:#8B95A3;font-weight:700}.tj-cmp thead th{font-size:11px;color:#7A8594;font-weight:800}",
    ".tj-strip{display:flex;flex-wrap:wrap;gap:3px}.tj-strip span{width:24px;height:24px;border-radius:5px;display:grid;place-items:center;font-size:10.5px;font-weight:800;cursor:default}.tj-strip .w{background:rgba(91,227,139,.16);color:#7FF0A8;border:1px solid rgba(91,227,139,.4)}.tj-strip .l{background:rgba(255,107,107,.12);color:#FF9A9A;border:1px solid rgba(255,107,107,.35)}",
    ".tj-glist{display:flex;flex-direction:column;margin-top:10px;max-height:320px;overflow-y:auto;border:1px solid rgba(255,255,255,.06);border-radius:10px}.tj-gi{display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.04);font-size:12.5px}.tj-gi:last-child{border-bottom:0}.tj-gi img{border-radius:6px}.tj-gi .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tj-gi .kd{font-variant-numeric:tabular-nums;font-weight:700}.tj-gi .dd{font-size:11px;min-width:74px;text-align:right}",
    ".tj-res2{width:26px;height:22px;border-radius:5px;display:grid;place-items:center;font-size:11px;font-weight:800}.tj-res2.w{background:rgba(91,227,139,.14);color:#7FF0A8}.tj-res2.l{background:rgba(255,107,107,.12);color:#FF9A9A}",
    ".tj-row{display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid rgba(255,255,255,.05);font-size:13px}.tj-row:last-child{border-bottom:0}.tj-row .nm{flex:1;min-width:0}.tj-row .nm small{display:block;font-size:11px;color:#7A8594}",
    ".tj-t{width:100%;border-collapse:collapse;font-size:12px}.tj-t td{padding:8px;border-bottom:1px solid rgba(255,255,255,.05);vertical-align:top}.tj-t td:first-child{white-space:nowrap;color:#7A8594}",
    ".tj-toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:9900;padding:10px 16px;border-radius:10px;background:#0E151D;border:1px solid rgba(230,162,60,.5);color:#F8E3BF;font-size:13px;font-weight:800;font-family:'IBM Plex Sans KR',sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);max-width:90vw;text-align:center}",
    ".tj-load{padding:50px 0;text-align:center;color:#F5CB86;font-size:13px;font-weight:700}.tj-load i{display:inline-block;width:30px;height:30px;border-radius:50%;border:3px solid rgba(230,162,60,.2);border-top-color:" + AC + ";animation:tjSpin .8s linear infinite}@keyframes tjSpin{to{transform:rotate(360deg)}}",
    // 📄 서류 (종이 느낌)
    ".tj-doc{background:#FBF8F1;color:#22262E;border-radius:6px;padding:30px 32px 26px;font-family:'IBM Plex Sans KR',sans-serif;box-shadow:0 16px 40px rgba(0,0,0,.45);position:relative;overflow:hidden}",
    ".tj-doc::before{content:'';position:absolute;inset:10px;border:1px solid rgba(34,38,46,.18);border-radius:3px;pointer-events:none}",
    ".tj-doc .dh{text-align:center;border-bottom:2px solid #22262E;padding-bottom:12px;margin-bottom:14px}.tj-doc .dh small{display:block;font-size:11px;letter-spacing:2px;color:#6B6252}.tj-doc .dh h2{margin:4px 0 2px;font-size:22px;letter-spacing:6px;color:#1A1D24}.tj-doc .dh em{font-style:normal;font-size:11.5px;color:#6B6252}",
    ".tj-doc table{width:100%;border-collapse:collapse;font-size:13px;margin-bottom:14px}.tj-doc th,.tj-doc td{border:1px solid rgba(34,38,46,.3);padding:8px 10px;text-align:left;vertical-align:top}.tj-doc th{width:120px;background:rgba(107,98,82,.1);font-weight:700;color:#3A3F49;white-space:nowrap}",
    ".tj-doc h4{margin:16px 0 7px;font-size:13.5px;color:#1A1D24;border-left:3px solid #B5832F;padding-left:8px}.tj-doc .pb{white-space:pre-wrap;word-break:break-word;font-size:13px;line-height:1.7;color:#2C313A;padding:2px 2px 0 11px}",
    ".tj-doc .stamp{position:absolute;right:34px;top:64px;width:92px;height:92px;border-radius:50%;border:3px solid;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:900;font-size:17px;line-height:1.15;transform:rotate(-14deg);opacity:.82}.tj-doc .stamp.grant{color:#B23A2E;border-color:#B23A2E}.tj-doc .stamp.reject{color:#4E5563;border-color:#4E5563}",
    ".tj-doc .ppl{display:flex;flex-wrap:wrap;gap:5px;padding-left:11px}.tj-doc .ppl span{padding:3px 9px;border-radius:12px;background:rgba(107,98,82,.12);font-size:12px}",
    ".tj-doc .ops details{border:1px solid rgba(34,38,46,.2);border-radius:6px;margin:0 0 6px 11px;background:#fff}.tj-doc .ops summary{display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:pointer;font-size:12.5px;list-style:none}.tj-doc .ops summary::-webkit-details-marker{display:none}.tj-doc .ops summary::after{content:'의견 보기 ▾';margin-left:auto;font-size:11px;color:#8A7E66}.tj-doc .ops details[open] summary::after{content:'접기 ▴'}",
    ".tj-doc .ops .v{font-weight:800}.tj-doc .ops .v.g{color:#1E7A45}.tj-doc .ops .v.r{color:#9A2F2F}.tj-doc .ops .tx{padding:0 12px 10px;white-space:pre-wrap;word-break:break-word;font-size:12.5px;line-height:1.65;color:#2C313A}",
    ".tj-doc .df{margin-top:18px;padding-top:10px;border-top:1px dashed rgba(34,38,46,.35);display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:10.5px;color:#6B6252}",
    ".tj-doc-act{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin:12px 0 4px}",
    "@media(max-width:640px){.tj{padding:14px 12px 70px}.tj-md{padding:16px 14px}.tj-doc{padding:24px 16px 20px}.tj-doc th{width:88px}.tj-doc .stamp{width:64px;height:64px;font-size:12px;right:16px;top:150px;border-width:2px}.tj-doc .dh h2{font-size:18px;letter-spacing:3px}}",
    "@media (prefers-reduced-motion:reduce){.tj-case,.tj-md{animation:none}}"
  ].join('\n');
  if (!document.getElementById('tj-css')) { var st = document.createElement('style'); st.id = 'tj-css'; st.textContent = CSS; document.head.appendChild(st); }

  var TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER'];
  ['DIAMOND', 'EMERALD', 'PLATINUM', 'GOLD', 'SILVER', 'BRONZE', 'IRON'].forEach(function (b) { ['I', 'II', 'III', 'IV'].forEach(function (d) { TIERS.push(b + ' ' + d); }); });
  var LPT = { CHALLENGER: 1, GRANDMASTER: 1, MASTER: 1 };
  var KO = { CHALLENGER: '챌린저', GRANDMASTER: '그랜드마스터', MASTER: '마스터', DIAMOND: '다이아', EMERALD: '에메랄드', PLATINUM: '플래티넘', GOLD: '골드', SILVER: '실버', BRONZE: '브론즈', IRON: '아이언' };
  function tierKo(t, lp) { if (!t) return '-'; var p = String(t).split(' '); return (KO[p[0]] || p[0]) + (p[1] ? ' ' + ({ I: 1, II: 2, III: 3, IV: 4 }[p[1]] || p[1]) : '') + (LPT[p[0]] && lp != null ? ' ' + lp + 'LP' : ''); }
  function tierOpts(sel) { return '<option value="">티어 고르기</option>' + TIERS.map(function (t) { return '<option value="' + t + '"' + (t === sel ? ' selected' : '') + '>' + tierKo(t) + '</option>'; }).join(''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dt(t, y) { if (!t) return '-'; var d = new Date(t); return (y ? d.getFullYear() + '.' : '') + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function day(t) { if (!t) return '-'; var d = new Date(t); return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일'; }
  function toast(m) { var d = document.createElement('div'); d.className = 'tj-toast'; d.setAttribute('role', 'status'); d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2800); }
  function tok() { try { return localStorage.getItem('injeong_session_token') || ''; } catch (e) { return ''; } }
  function dtok() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken) t = j.dtoken; } catch (e) {} }
    return t;
  }
  async function post(b) {
    var r = await fetch(API + '/tempjury', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Session-Token': tok() }, body: JSON.stringify(Object.assign({ cid: S.cid, token: tok(), dtoken: dtok() }, b)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { var er = new Error(j.error || ('오류 ' + r.status)); er.j = j; throw er; }
    return j;
  }
  function root() { return document.getElementById('tj-root'); }
  function ov() { var o = document.getElementById('tj-ov'); if (o) return o; o = document.createElement('div'); o.id = 'tj-ov'; o.className = 'tj-ov'; o.onclick = function (e) { if (e.target === o) closeOv(); }; document.body.appendChild(o); return o; }
  function closeOv() { var o = document.getElementById('tj-ov'); if (o) o.remove(); S.cur = null; }
  window.tjCloseOv = closeOv;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.getElementById('tj-ov')) closeOv(); });

  var S = { cid: '', me: null, list: null, tab: 'cases', cur: null, jr: null, log: null, admins: null, jq: '', jres: null, f: null, cf: null };

  // ══ 시작 ══
  window.tjOpen = async function (cid, q) {
    S.cid = cid; q = q || {};
    if (q.doc) return openPublicDoc(cid, q.doc, q.s);
    root().innerHTML = '<div class="tj"><div class="tj-load"><i></i><br>불러오는 중…</div></div>';
    try { S.me = await post({ op: 'me' }); } catch (e) { root().innerHTML = '<div class="tj"><div class="tj-empty">' + esc(e.message) + '</div></div>'; return; }
    var m = S.me;
    if (m.cname) { document.title = '임시티어부 · ' + m.cname; try { localStorage.setItem('pt_cname_' + cid, m.cname); } catch (e) {} }
    if (!m.isMgr && !m.juror) return gate();
    render(); await loadList();
    if (q.puuid && m.isMgr) newCase({ puuid: q.puuid, name: q.n || '', tag: q.tag || '', cur: q.cur || '' });
  };
  function gate() {
    var m = S.me, h = '<div class="tj"><div class="tj-c" style="max-width:520px;margin:60px auto;text-align:center;padding:30px 24px"><div style="font-size:40px">🧑‍⚖️</div><h3 style="font-size:18px;margin:8px 0">' + esc(m.cname || '') + ' 임시티어부</h3>';
    if (m.why === 'login') h += '<p style="font-size:13px;line-height:1.7;color:#A3ACBA">임시티어부는 <b>배심원으로 임명된 디스코드 계정</b>과 임티 관리자만 들어올 수 있어요.<br>디스코드로 로그인하면 배심원인지 확인해요.</p><button class="tj-b pri" style="height:42px;padding:0 22px" onclick="tjLogin()">디스코드로 로그인</button>';
    else if (m.why === 'ban') h += '<p style="font-size:13px;line-height:1.7;color:#A3ACBA">사법부 <b style="color:#F5CB86">임티부 활동 중지</b> 처분 중이에요.<br><b>' + dt(m.jbUntil, 1) + '</b>까지 토의를 보거나 의견을 낼 수 없어요.</p>';
    else if (m.why === 'nomgr') h += '<p style="font-size:13px;line-height:1.7;color:#A3ACBA">임시티어부는 마스터에게 <b>임티 관리자</b> 권한을 받은 관리자만 관리할 수 있어요.<br>배심원이라면 디스코드로 로그인해 주세요.</p><button class="tj-b" onclick="tjLogin()">디스코드로 로그인</button>';
    else h += '<p style="font-size:13px;line-height:1.7;color:#A3ACBA">' + (m.discord ? '<b>' + esc(m.discord.name || m.discord.did) + '</b> 디스코드 계정은 ' : '') + '임시티어부 배심원이 아니에요.<br>배심원은 임티 관리자가 임명해요.</p>' + (m.discord ? '<button class="tj-b" onclick="tjLogin()">다른 디스코드 계정으로 로그인</button>' : '');
    root().innerHTML = h + '<div style="margin-top:14px"><a href="/" style="color:#F5CB86;font-size:12px">룽잉닷컴 홈으로</a></div></div></div>';
  }
  // 디스코드 로그인은 홈의 로그인 흐름을 써요 (끝나면 이 페이지로 돌아와요)
  window.tjLogin = async function () {
    try {
      var a = new Uint8Array(24); crypto.getRandomValues(a); var n = Array.from(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      var r = await fetch(API + '/discord-oauth-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ communityId: null, puuId: null, redirectUri: location.origin + '/', nonce: n }) });
      var j = await r.json(); if (!j.ok || !j.url) throw new Error(j.error || '로그인 주소를 만들지 못했어요');
      localStorage.setItem('rg_dc_login_pending', JSON.stringify({ n: n, ts: Date.now() }));
      localStorage.setItem('rg_after_login', JSON.stringify({ url: location.href, ts: Date.now() }));
      location.href = j.url;
    } catch (e) { toast('디스코드 로그인 오류: ' + e.message); }
  };
  async function loadList() {
    try { var j = await post({ op: 'list' }); S.list = j.list; } catch (e) { toast(e.message); S.list = S.list || []; }
    if (S.tab === 'cases') render();
  }
  window.tjReload = function () { S.list = null; S.jr = null; S.log = null; render(); loadList(); if (S.tab === 'jr') loadJr(); if (S.tab === 'log') loadLog(); if (S.tab === 'tt') { S.tt = null; loadTt(); } };
  window.tjTab = function (t) { S.tab = t; render(); if (t === 'jr' && !S.jr) loadJr(); if (t === 'log') loadLog(); if (t === 'perm' && !S.admins) loadAdmins(); if (t === 'tt') loadTt(); };

  function render() {
    var m = S.me;
    var tabs = [['cases', '📂 토의'], ['tt', '🏷️ 임시티어']].concat(m.isMgr ? [['jr', '👥 배심원'], ['log', '🧾 기록']] : [], m.isMaster ? [['perm', '🔑 임티 관리자']] : []);
    var h = '<div class="tj"><div class="tj-top"><h1>🧑‍⚖️ 임시티어부<em>' + esc(m.cname || '') + '</em></h1><span class="sp"></span>' +
      (m.isMgr ? '<button class="tj-b pri" onclick="tjNewHelp()">＋ 새 토의</button>' : '') +
      '<button class="tj-b" onclick="tjReload()">↻ 새로고침</button>' +
      '<span class="tj-g">' + (m.isMaster ? '👑 마스터' : m.isMgr ? '🛡️ 임티 관리자' : '') + (m.juror ? (m.isMgr ? ' · ' : '') + '🧑‍⚖️ 배심원' : '') + (m.discord ? ' · 🎮 ' + esc(m.discord.name || m.discord.did) : '') + '</span></div>' +
      (tabs.length > 1 ? '<div class="tj-tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" aria-selected="' + (S.tab === t[0]) + '" class="' + (S.tab === t[0] ? 'on' : '') + '" onclick="tjTab(\'' + t[0] + '\')">' + t[1] + '</button>'; }).join('') + '</div>' : '');
    if (S.tab === 'tt') h += ttHtml();
    else if (S.tab === 'jr' && m.isMgr) h += jrHtml();
    else if (S.tab === 'log' && m.isMgr) h += logHtml();
    else if (S.tab === 'perm' && m.isMaster) h += permHtml();
    else h += casesHtml();
    root().innerHTML = h + '</div>';
  }
  function casesHtml() {
    var L = S.list, m = S.me;
    if (!L) return '<div class="tj-load"><i></i><br>토의 불러오는 중…</div>';
    var open = L.filter(function (c) { return c.st === 'open'; }), done = L.filter(function (c) { return c.st !== 'open'; });
    var card = function (c, i) {
      var t = c.tgt || {};
      var bd = c.st === 'open' ? '<span class="tj-bd open">🗳️ 토의 중</span>' : c.dec && c.dec.v === 'grant' ? '<span class="tj-bd grant">✅ 임티 부여 · ' + esc(c.dec.tier) + '</span>' : '<span class="tj-bd reject">기각</span>';
      var me = m.juror ? (c.mine ? '<span class="tj-bd mine">내 의견 ' + (c.mine.v === 'grant' ? '찬성' : '반대') + '</span>' : c.st === 'open' ? '<span class="tj-bd todo">의견 아직</span>' : '') : '';
      return '<button type="button" class="tj-case' + (c.st === 'open' ? ' open' : '') + '" style="animation-delay:' + Math.min(i, 12) * 30 + 'ms" onclick="tjCase(\'' + c.id + '\')">' +
        '<div class="hd"><b>' + esc(t.name || '-') + '</b><small>#' + esc(t.tag || '') + '</small><span style="flex:1"></span>' + bd + '</div>' +
        '<div class="ft">' + (t.cur ? '<span>지금 티어 ' + esc(t.cur) + '</span>·' : '') + '<span>' + (c.st === 'open' ? '개시 ' + dt(c.t) : (c.dec && c.dec.v === 'grant' ? '부여 ' : '기각 ') + dt(c.dec && c.dec.t)) + '</span>·<span>의견 ' + c.n + '건</span>' + (me ? '<span style="flex:1"></span>' + me : '') + '</div></button>';
    };
    var h = '';
    if (!L.length) return '<div class="tj-c"><div class="tj-empty">아직 토의가 없어요' + (m.isMgr ? '<br><span class="tj-dim">위의 <b>＋ 새 토의</b>로 멤버를 골라 시작해요</span>' : '<br><span class="tj-dim">임티 관리자가 토의를 열면 여기에 나와요</span>') + '</div></div>';
    h += '<div class="tj-sec">🗳️ 진행 중 ' + open.length + '건</div>' + (open.length ? '<div class="tj-list">' + open.map(card).join('') + '</div>' : '<div class="tj-c"><div class="tj-empty" style="padding:18px">진행 중인 토의가 없어요</div></div>');
    if (done.length) h += '<div class="tj-sec">📄 마감 ' + done.length + '건 <span class="tj-dim" style="font-weight:600">· 누르면 서류를 볼 수 있어요</span></div><div class="tj-list">' + done.map(function (c, i) { return card(c, i + open.length); }).join('') + '</div>';
    if (m.juror && !m.isMgr) h += '<div class="tj-g tj-dim" style="padding:0 4px">다른 배심원의 의견은 토의가 마감된 뒤 서류에서 볼 수 있어요 · 내 의견은 마감 전까지 고칠 수 있어요</div>';
    return h;
  }

  // ══ 새 토의 (전적 페이지 임시티어 칸에서 대상 정보를 넘겨받아요) ══
  // 대상 고르기: 커뮤니티 멤버(전적 페이지와 같은 목록)에서 찾아요
  window.tjNewHelp = async function () {
    S.mq = ''; S.mlist = S.mlist || null;
    drawPick();
    if (!S.mlist) {
      try { S.mlist = (await post({ op: 'members' })).list; } catch (e) { S.mErr = e.message; }
      drawPick(true);
    }
  };
  function drawPick(keep) {
    var o = ov(), box = document.getElementById('tj-mres');
    if (keep && box) { box.innerHTML = pickRes(); return; }
    o.innerHTML = '<div class="tj-md" role="dialog" aria-modal="true" aria-labelledby="tj-nh"><div style="display:flex;align-items:center;gap:10px"><h2 id="tj-nh">＋ 새 토의 · 대상 고르기</h2><button class="x" aria-label="닫기" onclick="tjCloseOv()">✕</button></div>' +
      '<p class="tj-g" style="margin:8px 0 10px">임시티어를 정할 멤버를 찾아 주세요 · 전적 페이지의 커뮤니티 멤버 목록이에요</p>' +
      '<input class="tj-in" id="tj-mq" placeholder="소환사 이름 · 태그로 찾기" autocomplete="off" oninput="tjMQ(this.value)" value="' + esc(S.mq) + '">' +
      '<div class="tj-res" id="tj-mres" style="max-height:min(420px,55vh)">' + pickRes() + '</div></div>';
    setTimeout(function () { var x = document.getElementById('tj-mq'); if (x && !/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) x.focus(); }, 40);
  }
  function pickRes() {
    if (S.mErr && !S.mlist) return '<div class="tj-g" style="padding:10px;color:#FF9A9A">' + esc(S.mErr) + '</div>';
    if (!S.mlist) return '<div class="tj-load" style="padding:20px"><i></i><br>멤버 불러오는 중…</div>';
    var q = String(S.mq || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!q) return '<div class="tj-g tj-dim" style="padding:10px">멤버 ' + S.mlist.length + '명 · 이름을 입력하면 찾아 드려요</div>';
    var L = S.mlist.filter(function (m) { return (m.name + '#' + m.tag).toLowerCase().replace(/\s+/g, '').indexOf(q) >= 0; }).slice(0, 30);
    if (!L.length) return '<div class="tj-g tj-dim" style="padding:10px">찾는 멤버가 없어요</div>';
    return L.map(function (m) {
      var i = S.mlist.indexOf(m);
      return '<button type="button" onclick="tjMPick(' + i + ')"' + (m.open ? ' disabled title="이미 진행 중인 토의가 있어요"' : '') + '><span class="tj-mi"><span><b>' + esc(m.name) + '</b> <span class="tj-dim">#' + esc(m.tag) + '</span></span>' +
        '<span class="tj-g">' + esc(m.tier || '언랭') + (m.temp ? ' <span class="tj-bd open" style="margin-left:4px">임시 ' + esc(m.temp) + '</span>' : '') + '</span></span>' +
        '<span class="tj-dim" style="white-space:nowrap;flex-shrink:0">' + (m.open ? '토의 중' : '고르기 →') + '</span></button>';
    }).join('');
  }
  window.tjMQ = function (v) { S.mq = v; var b = document.getElementById('tj-mres'); if (b) b.innerHTML = pickRes(); };
  window.tjMPick = function (i) { var m = S.mlist && S.mlist[i]; if (!m || m.open) return; newCase({ puuid: m.puuid, name: m.name, tag: m.tag, cur: m.tier + (m.temp ? ' (지금 임시티어 ' + m.temp + ')' : '') }, true); };
  function newCase(t, back) {
    S.nc = t;
    ov().innerHTML = '<div class="tj-md" role="dialog" aria-modal="true" aria-labelledby="tj-nc"><div style="display:flex;align-items:center;gap:10px"><h2 id="tj-nc">＋ 임티 토의 열기</h2><button class="x" aria-label="닫기" onclick="tjCloseOv()">✕</button></div>' +
      '<div class="tj-c" style="margin:12px 0;background:#0A1017"><div style="font-size:16px;font-weight:800">' + esc(t.name) + ' <span class="tj-dim">#' + esc(t.tag) + '</span></div><div class="tj-g">지금 티어 ' + esc(t.cur || '-') + '</div></div>' +
      '<label class="tj-g" style="font-weight:700" for="tj-ncm">건의 내용 · 배심원이 참고할 점 (필수)</label>' +
      '<textarea class="tj-in" id="tj-ncm" maxlength="1500" style="margin-top:6px;min-height:130px" placeholder="예: 솔랭은 골드 2인데 내전에서 라인전을 계속 압도한다는 건의가 3건 들어왔어요. 최근 10판 KDA 5.2 · 승률 70%."></textarea>' +
      '<div class="tj-g tj-dim" style="margin-top:6px">열면 배심원들이 바로 볼 수 있어요 · 배심원은 서로의 의견을 마감 전에는 못 봐요</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">' + (back ? '<button class="tj-b" onclick="tjNewHelp()">← 다시 고르기</button>' : '<button class="tj-b" onclick="tjCloseOv()">취소</button>') + '<button class="tj-b pri" style="min-width:140px" onclick="tjNewGo(this)">토의 열기</button></div></div>';
    setTimeout(function () { var x = document.getElementById('tj-ncm'); if (x) x.focus(); }, 40);
  }
  window.tjNewGo = async function (btn) {
    var memo = (document.getElementById('tj-ncm').value || '').trim();
    if (memo.length < 5) return toast('건의 내용을 5자 이상 적어 주세요');
    btn.disabled = true;
    try {
      var j = await post({ op: 'case-new', tgt: S.nc, memo: memo });
      toast('토의를 열었어요'); closeOv(); S.mlist = null;
      try { history.replaceState(null, '', '/tempjury?cid=' + encodeURIComponent(S.cid)); } catch (e) {}
      await loadList(); if (S.tab === 'tt') { S.tt = null; loadTt(); } tjCase(j.id);
    } catch (e) { toast(e.message); btn.disabled = false; }
  };

  // ══ 토의 상세 ══
  window.tjCase = async function (id) {
    ov().innerHTML = '<div class="tj-md"><div class="tj-load"><i></i><br>토의 불러오는 중…</div></div>';
    try { var j = await post({ op: 'case', id: id }); S.cur = j; S.f = null; S.cf = null; drawCase(); } catch (e) { closeOv(); toast(e.message); }
  };
  function drawCase() {
    var o = document.getElementById('tj-ov'); if (!o || !S.cur) return;
    var c = S.cur.c, m = S.me, t = c.tgt || {};
    var h = '<div class="tj-md" role="dialog" aria-modal="true" aria-labelledby="tj-ch"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2 id="tj-ch">' + esc(t.name) + ' <span class="tj-dim" style="font-size:14px">#' + esc(t.tag) + '</span></h2>' +
      (c.st === 'open' ? '<span class="tj-bd open">🗳️ 토의 중</span>' : '') + '<button class="x" aria-label="닫기" onclick="tjCloseOv()">✕</button></div>';
    if (c.st === 'closed' && S.cur.doc) {
      h += '<div style="margin-top:14px">' + docHtml(S.cur.doc) + '</div>' + docActs(true);
      if (m.isMgr && c.paid) h += '<div class="tj-g tj-dim" style="margin-top:6px">🧑‍⚖️ 활동 보상: ' + Object.keys(c.paid).length + '명에게 지급했어요</div>';
      o.innerHTML = h + '</div>'; return;
    }
    h += '<div class="tj-g" style="margin:6px 0 12px">지금 티어 <b>' + esc(t.cur || '-') + '</b> · 개시 ' + dt(c.t, 1) + ' · ' + esc(c.by || '-') + ' · 의견 ' + c.n + '건</div>' +
      '<div class="tj-sec">📝 건의 내용 · 참고할 점</div><div class="tj-memo">' + esc(c.memo || '-') + '</div>';
    if (m.juror) h += myForm(c);
    if (m.isMgr) h += mgrPart(c);
    o.innerHTML = h + '</div>';
  }
  function myForm(c) {
    var f = S.f || (S.f = c.mine ? { v: c.mine.v, tier: c.mine.tier ? c.mine.tier.tier : '', lp: c.mine.tier && c.mine.tier.lp != null ? c.mine.tier.lp : '', text: c.mine.text } : { v: '', tier: '', lp: '', text: '' });
    var tb = f.tier && LPT[f.tier.split(' ')[0]];
    return '<div class="tj-c" style="margin-top:14px;background:#0A1017;border-color:rgba(230,162,60,.25)"><h3>🧑‍⚖️ 내 의견' + (c.mine ? ' <span class="tj-bd mine" style="margin-left:6px">등록됨 · ' + dt(c.mine.upd) + '</span>' : '') + '</h3><p>마감 전까지 몇 번이든 고칠 수 있어요 · 다른 배심원 의견은 마감 뒤 서류에서 공개돼요</p>' +
      '<div class="tj-vt" role="group" aria-label="임티 찬성 또는 반대"><button type="button" class="g' + (f.v === 'grant' ? ' on' : '') + '" aria-pressed="' + (f.v === 'grant') + '" onclick="tjF(\'v\',\'grant\')">✅ 임티 찬성</button><button type="button" class="r' + (f.v === 'reject' ? ' on' : '') + '" aria-pressed="' + (f.v === 'reject') + '" onclick="tjF(\'v\',\'reject\')">✋ 임티 반대</button></div>' +
      (f.v === 'grant' ? '<div class="tj-f"><label>줄 임시티어 (수위)<select class="tj-in" onchange="tjF(\'tier\',this.value)">' + tierOpts(f.tier) + '</select></label>' + (tb ? '<label>LP<input class="tj-in" type="number" min="0" max="9999" value="' + esc(f.lp) + '" oninput="S_f(\'lp\',this.value)"></label>' : '') + '</div>' : '') +
      '<label class="tj-g" style="display:block;font-weight:700;margin-top:12px" for="tj-ftx">의견 (필수 · 5자 이상)</label><textarea class="tj-in" id="tj-ftx" maxlength="1000" style="margin-top:6px" placeholder="왜 그렇게 생각하는지 적어 주세요 · 서류에는 접힌 채로 들어가요" oninput="S_f(\'text\',this.value)">' + esc(f.text) + '</textarea>' +
      '<div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="tj-b pri" style="min-width:150px;height:40px" onclick="tjOpine(this)">' + (c.mine ? '의견 고치기' : '의견 등록') + '</button></div></div>';
  }
  window.S_f = function (k, v) { if (S.f) S.f[k] = v; };
  window.tjF = function (k, v) { var x = document.getElementById('tj-ftx'); if (x && S.f) S.f.text = x.value; S.f[k] = v; drawCase(); };
  window.tjOpine = async function (btn) {
    var f = S.f; if (!f.v) return toast('임티 찬성 / 반대를 골라 주세요');
    if (f.v === 'grant' && !f.tier) return toast('줄 임시티어를 골라 주세요');
    if (String(f.text || '').trim().length < 5) return toast('의견을 5자 이상 적어 주세요');
    btn.disabled = true;
    try {
      var j = await post({ op: 'opine', id: S.cur.c.id, v: f.v, tier: f.v === 'grant' ? f.tier : '', lp: f.lp, text: f.text });
      toast(j.edited ? '의견을 고쳤어요' : '의견을 등록했어요');
      var id = S.cur.c.id; await tjCase(id); loadList();
    } catch (e) { toast(e.message); btn.disabled = false; }
  };
  function mgrPart(c) {
    var ops = c.ops || [], yes = ops.filter(function (o) { return o.v === 'grant'; }), no = ops.length - yes.length;
    var dist = {}; yes.forEach(function (o) { dist[o.tierKo] = (dist[o.tierKo] || 0) + 1; });
    var top = Object.keys(dist).sort(function (a, b) { return dist[b] - dist[a]; });
    var h = '<div class="tj-sec" style="margin-top:16px">🗳️ 배심원 의견 ' + ops.length + '건 <span class="tj-dim" style="font-weight:600">· 관리자에게만 보여요 (마감 전)</span></div>' +
      '<div class="tj-sum"><div><small>찬성</small><b style="color:#7FF0A8">' + yes.length + '</b></div><div><small>반대</small><b style="color:#FF9A9A">' + no + '</b></div><div style="flex:2"><small>제안 티어</small><b style="font-size:13px">' + (top.length ? top.map(function (k) { return esc(k) + ' ' + dist[k]; }).join(' · ') : '-') + '</b></div></div>';
    h += ops.length ? ops.map(function (o) {
      return '<div class="tj-op"><div class="hd"><b>' + esc(o.dn || '-') + '</b>' + (o.v === 'grant' ? '<span class="tj-bd grant">찬성 · ' + esc(o.tierKo) + '</span>' : '<span class="tj-bd reject">반대</span>') + '<span class="tj-dim" style="margin-left:auto;font-size:11px">' + dt(o.upd) + '</span></div><div class="bd">' + esc(o.text) + '</div></div>';
    }).join('') : '<div class="tj-empty" style="padding:16px">아직 의견이 없어요</div>';
    var f = S.cf || (S.cf = { v: '', tier: top.length ? TIERS.filter(function (t) { return tierKo(t) === top[0].replace(/ \d+LP$/, ''); })[0] || '' : '', lp: '', memo: '' });
    var tb = f.tier && LPT[f.tier.split(' ')[0]];
    h += '<div class="tj-c" style="margin-top:14px;background:#0A1017;border-color:rgba(230,162,60,.3)"><h3>🔨 마감 · 관리자 결정</h3><p>마감하면 의견이 서류로 정리되고, <b>임티 부여</b>면 그 멤버의 임시티어에 바로 저장돼요 · 마감 뒤에는 의견을 고칠 수 없어요</p>' +
      '<div class="tj-vt" role="group" aria-label="임티 부여 또는 기각"><button type="button" class="g' + (f.v === 'grant' ? ' on' : '') + '" aria-pressed="' + (f.v === 'grant') + '" onclick="tjCF(\'v\',\'grant\')">✅ 임티 부여</button><button type="button" class="r' + (f.v === 'reject' ? ' on' : '') + '" aria-pressed="' + (f.v === 'reject') + '" onclick="tjCF(\'v\',\'reject\')">✋ 기각</button></div>' +
      (f.v === 'grant' ? '<div class="tj-f"><label>부여할 임시티어<select class="tj-in" onchange="tjCF(\'tier\',this.value)">' + tierOpts(f.tier) + '</select></label>' + (tb ? '<label>LP<input class="tj-in" type="number" min="0" max="9999" value="' + esc(f.lp) + '" oninput="S_cf(\'lp\',this.value)"></label>' : '') + '</div>' : '') +
      '<label class="tj-g" style="display:block;font-weight:700;margin-top:12px" for="tj-cfm">관리자 의견 (필수 · 서류에 그대로 들어가요)</label><textarea class="tj-in" id="tj-cfm" maxlength="1500" style="margin-top:6px" placeholder="예: 배심원 5명 중 4명 찬성 · 제안 티어 중 가장 많은 에메랄드 4로 부여" oninput="S_cf(\'memo\',this.value)">' + esc(f.memo) + '</textarea>' +
      '<div style="display:flex;justify-content:space-between;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="tj-b dn sm" style="height:36px" onclick="tjDel()">토의 삭제</button><button class="tj-b pri" style="min-width:170px;height:42px" onclick="tjClose(this)">마감하고 서류 만들기</button></div></div>';
    return h;
  }
  window.S_cf = function (k, v) { if (S.cf) S.cf[k] = v; };
  window.tjCF = function (k, v) { var x = document.getElementById('tj-cfm'); if (x && S.cf) S.cf.memo = x.value; var y = document.getElementById('tj-ftx'); if (y && S.f) S.f.text = y.value; S.cf[k] = v; drawCase(); };
  window.tjClose = async function (btn) {
    var f = S.cf, c = S.cur.c;
    if (!f.v) return toast('임티 부여 / 기각을 골라 주세요');
    if (f.v === 'grant' && !f.tier) return toast('부여할 임시티어를 골라 주세요');
    if (String(f.memo || '').trim().length < 5) return toast('관리자 의견을 5자 이상 적어 주세요');
    if (!confirm(c.tgt.name + '#' + c.tgt.tag + ' 토의를 마감할까요?\n\n결정: ' + (f.v === 'grant' ? '임티 부여 · ' + tierKo(f.tier, f.lp || 0) + '\n→ 이 멤버의 임시티어에 바로 저장돼요' : '기각 (임시티어는 그대로)') + '\n의견 ' + c.n + '건 · 마감 뒤에는 되돌릴 수 없어요')) return;
    btn.disabled = true;
    try {
      var j = await post({ op: 'close', id: c.id, v: f.v, tier: f.v === 'grant' ? f.tier : '', lp: f.lp, memo: f.memo });
      toast((f.v === 'grant' ? (j.applied ? '임시티어를 저장하고 ' : '⚠️ 임시티어 저장 실패 · ') : '') + '서류를 만들었어요' + (j.paid ? ' · 보상 ' + j.paid + '명' : '') + (j.nowallet && j.nowallet.length ? ' · 지갑 없음 ' + j.nowallet.length + '명' : ''));
      await tjCase(c.id); loadList();
    } catch (e) { toast(e.message); btn.disabled = false; }
  };
  window.tjDel = async function () {
    var c = S.cur.c, memo = prompt(c.tgt.name + '#' + c.tgt.tag + ' 토의를 지울까요? 지우는 이유를 적어 주세요 (기록에 남아요)');
    if (memo == null) return; if (!memo.trim()) return toast('지우는 이유를 적어 주세요');
    try { await post({ op: 'case-del', id: c.id, memo: memo }); toast('토의를 지웠어요'); closeOv(); loadList(); } catch (e) { toast(e.message); }
  };

  // ══ 📄 서류 ══
  function docHtml(d) {
    var g = d.dec && d.dec.v === 'grant';
    var h = '<article class="tj-doc" aria-label="임시티어 토의 결과 서류">' +
      (d.dec ? '<div class="stamp ' + (g ? 'grant' : 'reject') + '" aria-hidden="true">' + (g ? '임티<br>부여' : '기각') + '</div>' : '') +
      '<div class="dh"><small>' + esc(d.cname || '') + ' 임시티어부</small><h2>임시티어 토의 결과서</h2><em>문서번호 ' + esc(d.no) + '</em></div>' +
      '<table><tr><th>대상</th><td><b>' + esc(d.tgt.name) + '</b> #' + esc(d.tgt.tag) + '</td></tr>' +
      '<tr><th>토의 당시 티어</th><td>' + esc(d.tgt.cur || '-') + '</td></tr>' +
      '<tr><th>결정</th><td><b style="color:' + (g ? '#B23A2E' : '#4E5563') + '">' + (d.dec ? (g ? '임시티어 부여 · ' + esc(d.dec.tier) : '기각') : '-') + '</b></td></tr>' +
      '<tr><th>' + (g ? '임티 부여일' : '기각일') + '</th><td>' + day(d.dec && d.dec.t) + '</td></tr>' +
      '<tr><th>토의 기간</th><td>' + dt(d.t, 1) + ' ~ ' + dt(d.dec && d.dec.t, 1) + '</td></tr>' +
      '<tr><th>처리</th><td>개시 ' + esc(d.by || '-') + ' · 결정 ' + esc(d.dec && d.dec.by || '-') + '</td></tr></table>' +
      '<h4>건의 내용 · 참고할 점</h4><div class="pb">' + esc(d.memo || '-') + '</div>' +
      '<h4>토의 참여자 (' + d.sum.n + '명)</h4>' + (d.ops.length ? '<div class="ppl">' + d.ops.map(function (o) { return '<span>' + esc(o.dn) + '</span>'; }).join('') + '</div>' : '<div class="pb">참여한 배심원이 없어요</div>') +
      '<h4>의견 정리</h4><div class="pb" style="margin-bottom:8px">찬성 <b>' + d.sum.yes + '</b> · 반대 <b>' + d.sum.no + '</b>' + (d.sum.dist.length ? ' · 제안 티어 ' + d.sum.dist.map(function (x) { return esc(x.k) + ' ' + x.n + '명'; }).join(', ') : '') + '</div>' +
      '<div class="ops">' + d.ops.map(function (o) {
        return '<details><summary><b>' + esc(o.dn) + '</b><span class="v ' + (o.v === 'grant' ? 'g' : 'r') + '">' + (o.v === 'grant' ? '찬성 · ' + esc(o.tier) : '반대') + '</span></summary><div class="tx">' + esc(o.text) + '</div></details>';
      }).join('') + '</div>' +
      '<h4>관리자 의견</h4><div class="pb">' + esc(d.dec && d.dec.memo || '-') + '</div>' +
      '<div class="df"><span>룽잉닷컴 임시티어부 · 마감 시점의 기록이에요</span><span>' + esc(d.no) + '</span></div></article>';
    return h;
  }
  function docActs(inCase) {
    return '<div class="tj-doc-act"><button class="tj-b" onclick="tjDocImg(this)">🖼️ 이미지로 저장</button><button class="tj-b pri" onclick="tjDocLink(this,' + (inCase ? 1 : 0) + ')">🔗 링크 복사</button></div>' +
      '<div class="tj-g tj-dim" style="text-align:right">링크는 로그인 없이 누구나 볼 수 있어요 (의견 내용은 접혀 있어요) · 항소 · 건의 답변에 붙여 주세요</div>';
  }
  function curDoc() { return S.pub || (S.cur && S.cur.doc); }
  async function copy(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
    try { var a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); var ok = document.execCommand('copy'); a.remove(); return ok; } catch (e) { return false; }
  }
  window.tjDocLink = async function (btn, inCase) {
    var url = S.pubUrl;
    if (inCase) { btn.disabled = true; try { url = (await post({ op: 'share', id: S.cur.c.id })).url; } catch (e) { toast(e.message); btn.disabled = false; return; } btn.disabled = false; }
    if (await copy(url)) toast('서류 링크를 복사했어요'); else prompt('이 링크를 복사해 주세요', url);
  };
  // 이미지: 캔버스로 그려요 (의견 내용은 가려서 · 링크에서 펼쳐 볼 수 있어요)
  window.tjDocImg = async function (btn) {
    var d = curDoc(); if (!d) return;
    btn.disabled = true;
    try {
      try { await document.fonts.load('700 16px "IBM Plex Sans KR"'); await document.fonts.load('400 16px "IBM Plex Sans KR"'); } catch (e) {}
      var cv = drawDocCanvas(d), name = '임시티어부_' + d.no + '.png';
      var blob = await new Promise(function (res) { cv.toBlob(res, 'image/png'); });
      var file = null; try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) {
        try { await navigator.share({ files: [file], title: '임시티어 토의 결과서' }); btn.disabled = false; return; } catch (e) { if (e && e.name === 'AbortError') { btn.disabled = false; return; } }
      }
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast('이미지를 저장했어요');
    } catch (e) { toast('이미지를 만들지 못했어요: ' + e.message); }
    btn.disabled = false;
  };
  function drawDocCanvas(d) {
    var W = 900, P = 56, F = '"IBM Plex Sans KR", sans-serif', sc = 2;
    var cv = document.createElement('canvas'), x = cv.getContext('2d');
    var wrap = function (txt, w, font) { x.font = font; var out = []; String(txt || '-').split('\n').forEach(function (ln) { var cur = ''; Array.from(ln).forEach(function (ch) { if (x.measureText(cur + ch).width > w && cur) { out.push(cur); cur = ch; } else cur += ch; }); out.push(cur); }); return out; };
    var g = d.dec && d.dec.v === 'grant';
    var rows = [['대상', d.tgt.name + ' #' + d.tgt.tag], ['토의 당시 티어', d.tgt.cur || '-'], ['결정', d.dec ? (g ? '임시티어 부여 · ' + d.dec.tier : '기각') : '-'], [g ? '임티 부여일' : '기각일', day(d.dec && d.dec.t)], ['토의 기간', dt(d.t, 1) + ' ~ ' + dt(d.dec && d.dec.t, 1)], ['처리', '개시 ' + (d.by || '-') + ' · 결정 ' + (d.dec && d.dec.by || '-')]];
    var FB = '400 15px ' + F, FBB = '700 15px ' + F, TW = W - P * 2 - 140 - 24;
    var memoL = wrap(d.memo, W - P * 2 - 14, FB), decL = wrap(d.dec && d.dec.memo, W - P * 2 - 14, FB), pplL = wrap(d.ops.map(function (o) { return o.dn; }).join('   ·   ') || '참여한 배심원이 없어요', W - P * 2 - 14, FB);
    var rowH = rows.map(function (r) { return Math.max(1, wrap(r[1], TW, FB).length) * 22 + 16; });
    var H = P + 110 + rowH.reduce(function (a, b) { return a + b; }, 0) + 30 + (40 + memoL.length * 24) + (40 + pplL.length * 24) + (40 + 30 + d.ops.length * 40) + (40 + decL.length * 24) + 70 + P;
    cv.width = W * sc; cv.height = H * sc; x.scale(sc, sc);
    x.fillStyle = '#FBF8F1'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(34,38,46,.25)'; x.lineWidth = 1; x.strokeRect(16, 16, W - 32, H - 32);
    var y = P; x.textAlign = 'center'; x.fillStyle = '#6B6252'; x.font = '500 13px ' + F; x.fillText((d.cname || '') + ' 임시티어부', W / 2, y + 10);
    x.fillStyle = '#1A1D24'; x.font = '800 30px ' + F; x.fillText('임 시 티 어   토 의   결 과 서', W / 2, y + 52);
    x.fillStyle = '#6B6252'; x.font = '400 13px ' + F; x.fillText('문서번호 ' + d.no, W / 2, y + 78);
    x.fillStyle = '#22262E'; x.fillRect(P, y + 94, W - P * 2, 2);
    y += 110; x.textAlign = 'left';
    rows.forEach(function (r, i) {
      var h = rowH[i];
      x.fillStyle = 'rgba(107,98,82,.1)'; x.fillRect(P, y, 140, h);
      x.strokeStyle = 'rgba(34,38,46,.3)'; x.strokeRect(P, y, 140, h); x.strokeRect(P + 140, y, W - P * 2 - 140, h);
      x.fillStyle = '#3A3F49'; x.font = FBB; x.fillText(r[0], P + 12, y + 26);
      x.fillStyle = i === 2 ? (g ? '#B23A2E' : '#4E5563') : '#22262E'; x.font = i === 2 || i === 0 ? FBB : FB;
      wrap(r[1], TW, x.font).forEach(function (ln, k) { x.fillText(ln, P + 152, y + 26 + k * 22); });
      y += h;
    });
    y += 30;
    var sec = function (t) { x.fillStyle = '#B5832F'; x.fillRect(P, y + 4, 4, 18); x.fillStyle = '#1A1D24'; x.font = '800 17px ' + F; x.fillText(t, P + 12, y + 20); y += 40; };
    var para = function (L) { x.fillStyle = '#2C313A'; x.font = FB; L.forEach(function (ln) { x.fillText(ln, P + 14, y + 4); y += 24; }); };
    sec('건의 내용 · 참고할 점'); para(memoL);
    sec('토의 참여자 (' + d.sum.n + '명)'); para(pplL);
    sec('의견 정리'); x.fillStyle = '#2C313A'; x.font = FBB;
    x.fillText('찬성 ' + d.sum.yes + '  ·  반대 ' + d.sum.no + (d.sum.dist.length ? '  ·  제안 티어 ' + d.sum.dist.map(function (q) { return q.k + ' ' + q.n + '명'; }).join(', ') : ''), P + 14, y + 4); y += 30;
    d.ops.forEach(function (o) {
      x.strokeStyle = 'rgba(34,38,46,.2)'; x.fillStyle = '#FFFFFF'; x.fillRect(P + 14, y - 16, W - P * 2 - 14, 32); x.strokeRect(P + 14, y - 16, W - P * 2 - 14, 32);
      x.fillStyle = '#22262E'; x.font = FBB; x.fillText(o.dn, P + 26, y + 5);
      var w1 = x.measureText(o.dn).width; x.fillStyle = o.v === 'grant' ? '#1E7A45' : '#9A2F2F'; x.fillText(o.v === 'grant' ? '찬성 · ' + o.tier : '반대', P + 40 + w1, y + 5);
      var w2 = x.measureText(o.v === 'grant' ? '찬성 · ' + o.tier : '반대').width, bx = P + 56 + w1 + w2, bw = Math.max(40, W - P - 160 - bx);
      x.fillStyle = 'rgba(34,38,46,.12)'; for (var k = 0; k < 3; k++) x.fillRect(bx + k * (bw / 3), y - 4, bw / 3 - 8, 8);
      x.fillStyle = '#8A7E66'; x.font = '400 12px ' + F; x.textAlign = 'right'; x.fillText('의견 내용 가림', W - P - 10, y + 5); x.textAlign = 'left';
      y += 40;
    });
    sec('관리자 의견'); para(decL);
    y += 14; x.setLineDash([4, 4]); x.strokeStyle = 'rgba(34,38,46,.35)'; x.beginPath(); x.moveTo(P, y); x.lineTo(W - P, y); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#6B6252'; x.font = '400 12px ' + F; x.fillText('룽잉닷컴 임시티어부 · 마감 시점의 기록이에요 · 의견 내용은 서류 링크에서 펼쳐 볼 수 있어요', P, y + 24);
    if (d.dec) {   // 도장
      x.save(); x.translate(W - P - 70, P + 150); x.rotate(-0.24); x.globalAlpha = .8; x.strokeStyle = x.fillStyle = g ? '#B23A2E' : '#4E5563'; x.lineWidth = 4;
      x.beginPath(); x.arc(0, 0, 54, 0, Math.PI * 2); x.stroke(); x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, 47, 0, Math.PI * 2); x.stroke();
      x.textAlign = 'center'; x.font = '900 21px ' + F; if (g) { x.fillText('임 티', 0, -4); x.fillText('부 여', 0, 22); } else x.fillText('기 각', 0, 8); x.restore();
    }
    return cv;
  }
  // 서명 링크로 연 서류 (로그인 없이)
  async function openPublicDoc(cid, id, s) {
    root().innerHTML = '<div class="tj"><div class="tj-load"><i></i><br>서류 불러오는 중…</div></div>';
    try {
      var r = await fetch(API + '/tempjury-doc?cid=' + encodeURIComponent(cid) + '&id=' + encodeURIComponent(id) + '&s=' + encodeURIComponent(s || ''));
      var j = await r.json(); if (!r.ok || !j.ok) throw new Error(j.error || '서류를 찾지 못했어요');
      S.pub = j.doc; S.pubUrl = location.href;
      document.title = '임시티어 토의 결과서 · ' + j.doc.tgt.name + (j.doc.cname ? ' · ' + j.doc.cname : '');
      root().innerHTML = '<div class="tj" style="max-width:820px"><div class="tj-top"><h1>🧑‍⚖️ 임시티어부<em>' + esc(j.doc.cname || '') + '</em></h1></div>' + docHtml(j.doc) + docActs(false) + '<div style="text-align:center;margin-top:18px"><a href="/" style="color:#F5CB86;font-size:12px">룽잉닷컴 홈으로</a></div></div>';
    } catch (e) { root().innerHTML = '<div class="tj"><div class="tj-c" style="max-width:460px;margin:60px auto;text-align:center"><div style="font-size:34px">📄</div><p class="tj-g" style="font-size:13px">' + esc(e.message) + '</p><a href="/" style="color:#F5CB86;font-size:12px">룽잉닷컴 홈으로</a></div></div>'; }
  }

  // ══ 🏷️ 지금 등록된 임시티어 (전적 페이지와 같은 목록) ══
  var TV = {}; TIERS.forEach(function (t, i) { TV[t] = TIERS.length - i; });
  function ttVal(x) { return (TV[x.tier] || 0) * 10000 + (x.lp || 0); }
  async function loadTt() {
    try { var j = await post({ op: 'tt-list' }); S.tt = j.list; S.ttEdit = j.canEdit; S.ttMem = j.members; S.peers = j.peers || []; } catch (e) { toast(e.message); S.tt = S.tt || []; }
    if (S.tab === 'tt') render();
  }
  S.tq = ''; S.tf = 'all'; S.ts = 'at';
  function ttRows() {
    var q = String(S.tq || '').trim().toLowerCase().replace(/\s+/g, '');
    var L = (S.tt || []).filter(function (x) { return (S.tf === 'all' || (S.tf === 'jury' ? !!x.jury : S.tf === 'direct' ? !x.jury : S.tf === 'gone' ? !x.member : true)) && (!q || (x.name + '#' + x.tag).toLowerCase().replace(/\s+/g, '').indexOf(q) >= 0); });
    L.sort(S.ts === 'tier' ? function (a, b) { return ttVal(b) - ttVal(a); } : S.ts === 'name' ? function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); } : function (a, b) { return String(b.at).localeCompare(String(a.at)) || ttVal(b) - ttVal(a); });
    if (!L.length) return '<div class="tj-empty">' + ((S.tt || []).length ? '조건에 맞는 멤버가 없어요' : '등록된 임시티어가 없어요') + '</div>';
    var ed = S.ttEdit;
    return L.map(function (x) {
      var i = S.tt.indexOf(x);
      return '<div class="tj-tt"><div class="nm"><b>' + (x.name ? esc(x.name) + ' <span class="tj-dim">#' + esc(x.tag) + '</span>' : '<span class="tj-dim">알 수 없는 멤버</span>') + '</b>' +
        '<small>' + (x.member ? '솔랭 ' + esc(x.cur || '언랭') : S.ttMem ? '⚠️ 지금 커뮤니티 멤버 목록에 없어요' : '') + '</small></div>' +
        '<div class="tr"><span class="tj-bd open" style="font-size:12px">' + esc(x.tierKo) + '</span></div>' +
        '<div class="src"><small>' + esc(x.at || '-') + '</small>' + postLine(x) + (x.jury ? '<a href="' + esc(x.jury.url) + '" target="_blank" rel="noopener" class="tj-bd grant" style="text-decoration:none">📄 토의 서류</a>' : '<span class="tj-g" title="' + esc(x.why || '') + '">' + (x.by ? '✍️ ' + esc(x.by) + ' 직접' : '전적 페이지에서 설정') + '</span>') + '</div>' +
        '<div class="act">' + (x.member ? '<button class="tj-b sm" onclick="tjTrack(' + i + ')" title="부여 전 · 후 내전 비교">📈 관찰</button>' : '') + (ed ? (x.open ? '<button class="tj-b sm" onclick="tjCase(\'' + x.open + '\')">🗳️ 토의 중</button>' : x.member ? '<button class="tj-b sm" onclick="tjTtCase(' + i + ')" title="이 멤버로 새 토의 열기">🗳️ 토의</button>' : '') +
          '<button class="tj-b sm" onclick="tjTtEdit(' + i + ')">바꾸기</button><button class="tj-b sm dn" onclick="tjTtDel(' + i + ')">해제</button>' : '') + '</div></div>';
    }).join('');
  }
  function ttHtml() {
    if (!S.tt) return '<div class="tj-load"><i></i><br>임시티어 불러오는 중…</div>';
    var L = S.tt, nj = L.filter(function (x) { return x.jury; }).length, ng = L.filter(function (x) { return !x.member; }).length;
    var chip = function (k, t, n) { return '<button class="tj-b sm' + (S.tf === k ? ' on' : '') + '" aria-pressed="' + (S.tf === k) + '" onclick="tjTf(\'' + k + '\')">' + t + ' <b>' + n + '</b></button>'; };
    return '<div class="tj-c"><h3>🏷️ 지금 등록된 임시티어</h3><p>전적 페이지의 임시티어 목록과 같아요 · 여기서 바꾸거나 해제하면 전적 페이지에도 바로 반영돼요' + (S.ttEdit ? ' · 바꾸기 · 해제는 사유와 함께 🧾 기록에 남아요' : ' · 배심원은 보기만 할 수 있어요') + '</p>' +
      '<div class="tj-ttbar"><div class="tj-chips">' + chip('all', '전체', L.length) + chip('jury', '📄 토의로 정함', nj) + chip('direct', '✍️ 직접 설정', L.length - nj) + (ng && S.ttMem ? chip('gone', '⚠️ 멤버 목록에 없음', ng) : '') + '</div>' +
      '<div class="tj-ttf"><input class="tj-in" placeholder="소환사 이름 · 태그로 찾기" value="' + esc(S.tq) + '" oninput="tjTq(this.value)"><select class="tj-in" style="width:auto" onchange="tjTs(this.value)" aria-label="정렬">' +
      [['at', '최근 부여 순'], ['tier', '티어 높은 순'], ['name', '이름 순']].map(function (o) { return '<option value="' + o[0] + '"' + (S.ts === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="tj-tth ed' + (S.ttEdit ? '' : ' ro') + '"><span>멤버</span><span>임시티어</span><span>부여일 · 부여 후 · 근거</span><span></span></div>' +
      '<div id="tj-ttrows" class="ed' + (S.ttEdit ? '' : ' ro') + '">' + ttRows() + '</div></div>';
  }
  // 부여 후 요약 (임티 줄 때 저장한 누적 기록 → 지금 누적 기록 차이)
  function postLine(x) {
    if (!x.snap || !x.now) return '';
    var g = Math.max(0, x.now.cnt - x.snap.cnt), w = Math.max(0, Math.min(g, x.now.win - x.snap.win));
    var pre = x.snap.cnt ? Math.round(x.snap.win / x.snap.cnt * 100) : null;
    if (!g) return '<span class="tj-g">부여 후 아직 내전 없음</span>';
    var wr = Math.round(w / g * 100);
    return '<span class="tj-g">부여 후 <b>' + g + '판</b> · 승률 <b style="color:' + (wr >= 55 ? '#7FF0A8' : wr <= 45 ? '#FF9A9A' : '#E8EDF3') + '">' + wr + '%</b>' + (pre != null ? ' <span class="tj-dim">(전 ' + pre + '%)</span>' : '') + '</span>';
  }
  window.tjTq = function (v) { S.tq = v; var b = document.getElementById('tj-ttrows'); if (b) b.innerHTML = ttRows(); };
  window.tjTf = function (k) { S.tf = k; render(); };
  window.tjTs = function (k) { S.ts = k; var b = document.getElementById('tj-ttrows'); if (b) b.innerHTML = ttRows(); };
  window.tjTtCase = function (i) { var x = S.tt[i]; if (!x) return; newCase({ puuid: x.puuid, name: x.name, tag: x.tag, cur: (x.cur || '언랭') + ' (지금 임시티어 ' + x.tierKo + ')' }); };
  window.tjTtEdit = function (i) {
    var x = S.tt[i]; if (!x) return; S.te = { i: i, tier: x.tier, lp: x.lp != null ? x.lp : '' };
    drawTtEdit();
  };
  function drawTtEdit() {
    var x = S.tt[S.te.i], f = S.te, tb = f.tier && LPT[f.tier.split(' ')[0]];
    ov().innerHTML = '<div class="tj-md" role="dialog" aria-modal="true" aria-labelledby="tj-teh" style="width:min(520px,100%)"><div style="display:flex;align-items:center;gap:10px"><h2 id="tj-teh">임시티어 바꾸기</h2><button class="x" aria-label="닫기" onclick="tjCloseOv()">✕</button></div>' +
      '<div class="tj-c" style="margin:12px 0;background:#0A1017"><div style="font-size:15px;font-weight:800">' + esc(x.name || '알 수 없는 멤버') + ' <span class="tj-dim">#' + esc(x.tag) + '</span></div><div class="tj-g">지금 임시티어 <b>' + esc(x.tierKo) + '</b> · 솔랭 ' + esc(x.cur || '-') + '</div></div>' +
      '<div class="tj-f" style="margin-top:0"><label>새 임시티어<select class="tj-in" onchange="tjTeT(this.value)">' + tierOpts(f.tier) + '</select></label>' + (tb ? '<label>LP<input class="tj-in" type="number" min="0" max="9999" value="' + esc(f.lp) + '" oninput="S_te(\'lp\',this.value)"></label>' : '') + '</div>' +
      '<label class="tj-g" style="display:block;font-weight:700;margin-top:12px" for="tj-tew">사유 (필수 · 기록에 남아요)</label><input class="tj-in" id="tj-tew" maxlength="300" style="margin-top:6px" placeholder="예: 시즌 초기화로 한 단계 조정">' +
      '<div class="tj-g tj-dim" style="margin-top:8px">토의 없이 바로 바뀌어요 · 부여일은 오늘로 바뀌어요</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px"><button class="tj-b" onclick="tjCloseOv()">취소</button><button class="tj-b pri" style="min-width:120px" onclick="tjTeSave(this)">저장</button></div></div>';
  }
  window.S_te = function (k, v) { if (S.te) S.te[k] = v; };
  window.tjTeT = function (v) { var w = document.getElementById('tj-tew'), keep = w ? w.value : ''; S.te.tier = v; drawTtEdit(); var w2 = document.getElementById('tj-tew'); if (w2) w2.value = keep; };
  window.tjTeSave = async function (btn) {
    var x = S.tt[S.te.i], why = (document.getElementById('tj-tew').value || '').trim();
    if (!S.te.tier) return toast('임시티어를 골라 주세요');
    if (why.length < 2) return toast('사유를 적어 주세요');
    btn.disabled = true;
    try { await post({ op: 'tt-set', puuid: x.puuid, name: x.name ? x.name + '#' + x.tag : '알 수 없는 멤버 ' + x.puuid.slice(0, 10), tier: S.te.tier, lp: S.te.lp, why: why }); toast('임시티어를 바꿨어요'); closeOv(); S.tt = null; render(); loadTt(); }
    catch (e) { toast(e.message); btn.disabled = false; }
  };
  window.tjTtDel = async function (i) {
    var x = S.tt[i]; if (!x) return;
    var why = prompt((x.name || '이 멤버') + '#' + x.tag + ' 의 임시티어(' + x.tierKo + ')를 해제할까요?\n전적 페이지에서도 바로 사라져요. 사유를 적어 주세요 (기록에 남아요)');
    if (why == null) return; if (why.trim().length < 2) return toast('사유를 적어 주세요');
    try { await post({ op: 'tt-del', puuid: x.puuid, name: x.name ? x.name + '#' + x.tag : '알 수 없는 멤버 ' + x.puuid.slice(0, 10), why: why }); toast('임시티어를 해제했어요'); S.tt = null; render(); loadTt(); } catch (e) { toast(e.message); }
  };

  // ══ 📈 사후 관찰: 임티 부여 전 최근 내전 vs 부여 후 내전 (딥롤 경기 기록 · 전적 페이지와 같은 방식) ══
  var DL = 'https://b2c-api-cdn.deeplol.gg', POSK = { TOP: '탑', JUNGLE: '정글', JUG: '정글', MID: '미드', MIDDLE: '미드', ADC: '원딜', BOT: '원딜', BOTTOM: '원딜', SUP: '서폿', SUPPORT: '서폿', UTILITY: '서폿' };
  var _champ = null;
  async function champs() {
    if (_champ) return _champ;
    try {
      var v = (await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json())[0];
      var d = (await (await fetch('https://ddragon.leagueoflegends.com/cdn/' + v + '/data/ko_KR/champion.json')).json()).data, m = {};
      Object.keys(d).forEach(function (k) { m[d[k].key] = { ko: d[k].name, id: k, v: v }; }); _champ = m;
    } catch (e) { _champ = {}; }
    return _champ;
  }
  function grantTs(x) { if (x.snap && x.snap.t) return x.snap.t; var p = String(x.at || '').split('-'); return p.length === 3 ? Date.UTC(+p[0], +p[1] - 1, +p[2]) - 9 * 3600e3 : 0; }
  window.tjTrack = async function (i) {
    var x = S.tt[i]; if (!x) return;
    var T0 = grantTs(x);
    S.tr = { x: x, t0: T0, st: '경기 목록 불러오는 중…', pct: 0 };
    drawTrack();
    if (!T0) { S.tr.err = '부여일 정보가 없어 비교할 수 없어요'; return drawTrack(); }
    try {
      // 1) 경기 목록: 부여 후 전부(최대 60판) + 부여 전 가까운 것(최대 25판)
      var after = [], before = [], off = 0;
      for (var pg = 0; pg < 20; pg++) {
        var r = await fetch(DL + '/match/matches?puu_id=' + encodeURIComponent(x.puuid) + '&platform_id=KR&offset=' + off + '&count=20&queue_type=CUSTOM&champion_id=0&only_list=1&last_updated_at=1');
        var L = ((await r.json()) || {}).match_id_list || [];
        if (!L.length) break;
        L.forEach(function (it) { var ts = (it.creation_timestamp || 0) * 1000; if (ts >= T0) { if (after.length < 60) after.push(it.match_id); } else if (before.length < 25) before.push(it.match_id); });
        if (before.length >= 25 || L.length < 20) break;
        off += 20; S.tr.st = '경기 목록 불러오는 중… (' + (after.length + before.length) + '판)'; drawTrack(1);
      }
      // 2) 경기 내용 (8개씩)
      var ids = after.concat(before), got = {};
      for (var k = 0; k < ids.length; k += 8) {
        var part = await Promise.all(ids.slice(k, k + 8).map(function (mid) { return fetch(DL + '/match/match-cached?match_id=' + mid + '&platform_id=KR').then(function (r2) { return r2.json(); }).catch(function () { return null; }); }));
        part.forEach(function (d, j) { if (d) got[ids[k + j]] = d; });
        S.tr.pct = Math.round(Math.min(ids.length, k + 8) / Math.max(1, ids.length) * 100); S.tr.st = '경기 분석 중… ' + S.tr.pct + '%'; drawTrack(1);
      }
      var peers = {}; (S.peers || []).forEach(function (p) { peers[p] = 1; });
      var game = function (d) {
        var b = d.match_basic_dict || {}, P = d.participants_list || [];
        if (b.is_remake) return null;
        var pu = b.puu_id_list || P.map(function (p) { return p.puu_id; }), ov = pu.filter(function (p) { return peers[p]; }).length;
        if (S.peers && S.peers.length && ov < Math.min(8, Math.floor((pu.length || 10) * 0.8))) return null;   // 다른 커뮤니티 내전 제외
        var me = P.filter(function (p) { return p.puu_id === x.puuid; })[0]; if (!me) return null;
        var f = me.final_stat_dict || {}, tk = P.filter(function (p) { return p.side === me.side; }).reduce(function (s, p) { return s + ((p.final_stat_dict || {}).kills || 0); }, 0);
        var mins = Math.max(1, (b.game_duration || 0) / 60);
        return { t: (b.creation_timestamp || 0) * 1000, w: !!me.is_win, k: f.kills || 0, d: f.deaths || 0, a: f.assists || 0, cs: (f.cs || 0) / mins, kp: tk ? ((f.kills || 0) + (f.assists || 0)) / tk : null, ai: me.ai_score != null ? +me.ai_score : null, pos: me.position || '', ch: String(me.champion_id || '') };
      };
      S.tr.after = after.map(function (m) { return got[m] && game(got[m]); }).filter(Boolean).sort(function (a, b) { return a.t - b.t; });
      S.tr.before = before.map(function (m) { return got[m] && game(got[m]); }).filter(Boolean).sort(function (a, b) { return a.t - b.t; });
      S.tr.ch = await champs(); S.tr.done = true;
    } catch (e) { S.tr.err = '경기 기록을 불러오지 못했어요 (' + e.message + ')'; }
    drawTrack();
  };
  function agg(G) {
    if (!G.length) return null;
    var s = G.reduce(function (o, g) { o.w += g.w ? 1 : 0; o.k += g.k; o.d += g.d; o.a += g.a; o.cs += g.cs; if (g.kp != null) { o.kp += g.kp; o.kn++; } if (g.ai != null) { o.ai += g.ai; o.an++; } return o; }, { w: 0, k: 0, d: 0, a: 0, cs: 0, kp: 0, kn: 0, ai: 0, an: 0 });
    var n = G.length;
    return { n: n, wr: s.w / n * 100, kda: (s.k + s.a) / Math.max(1, s.d), k: s.k / n, d: s.d / n, a: s.a / n, cs: s.cs / n, kp: s.kn ? s.kp / s.kn * 100 : null, ai: s.an ? s.ai / s.an : null };
  }
  function drawTrack(soft) {
    var R = S.tr; if (!R) return;
    var o = document.getElementById('tj-ov');
    if (soft && o) { var st = document.getElementById('tj-trst'); if (st) { st.textContent = R.st; return; } }
    o = ov(); var x = R.x;
    var h = '<div class="tj-md" role="dialog" aria-modal="true" aria-labelledby="tj-trh"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2 id="tj-trh">📈 사후 관찰 · ' + esc(x.name) + ' <span class="tj-dim" style="font-size:14px">#' + esc(x.tag) + '</span></h2><button class="x" aria-label="닫기" onclick="tjCloseOv()">✕</button></div>' +
      '<div class="tj-g" style="margin:6px 0 12px">임시티어 <b>' + esc(x.tierKo) + '</b> · 부여 ' + dt(R.t0, 1) + (x.snap ? ' · 부여 당시 솔랭 ' + esc(x.snap.tier || '-') + ' · 누적 ' + x.snap.cnt + '판 승률 ' + (x.snap.cnt ? Math.round(x.snap.win / x.snap.cnt * 100) : 0) + '%' : '') + '</div>';
    if (R.err) h += '<div class="tj-c" style="background:#0A1017"><div class="tj-empty" style="padding:16px">' + esc(R.err) + '</div></div>';
    else if (!R.done) h += '<div class="tj-load"><i></i><br><span id="tj-trst">' + esc(R.st) + '</span></div>';
    else {
      var A = agg(R.after), B = agg(R.before);
      var row = function (lb, kf, fmt, better) {
        var a = A && A[kf], b = B && B[kf], diff = a != null && b != null ? a - b : null;
        if (diff != null && !/[1-9]/.test(fmt(Math.abs(diff)))) diff = 0;   // 반올림하면 0 이면 변화 없음
        var col = diff == null || Math.abs(diff) < 1e-9 ? '#A3ACBA' : ((diff > 0) === better ? '#7FF0A8' : '#FF9A9A');
        return '<tr><th scope="row">' + lb + '</th><td>' + (b != null ? fmt(b) : '-') + '</td><td><b>' + (a != null ? fmt(a) : '-') + '</b></td><td style="color:' + col + '">' + (diff == null ? '' : diff === 0 ? '−' : (diff > 0 ? '▲ ' : '▼ ') + fmt(Math.abs(diff))) + '</td></tr>';
      };
      var f1 = function (v) { return v.toFixed(1); }, f2 = function (v) { return v.toFixed(2); }, fp = function (v) { return Math.round(v) + '%'; };
      h += '<div class="tj-sum"><div><small>부여 전 최근</small><b>' + (B ? B.n + '판' : '-') + '</b></div><div><small>부여 후</small><b>' + (A ? A.n + '판' : '0판') + '</b></div><div style="flex:2"><small>한눈에</small><b style="font-size:13px;line-height:1.5">' + verdict(A, B) + '</b></div></div>';
      if (A || B) h += '<div class="tj-tw"><table class="tj-cmp"><thead><tr><th></th><th scope="col">부여 전 최근 ' + (B ? B.n : 0) + '판</th><th scope="col">부여 후 ' + (A ? A.n : 0) + '판</th><th scope="col">변화</th></tr></thead><tbody>' +
        row('승률', 'wr', fp, true) + row('KDA', 'kda', f2, true) + row('평균 킬', 'k', f1, true) + row('평균 데스', 'd', f1, false) + row('평균 어시', 'a', f1, true) + row('킬 관여', 'kp', fp, true) + row('분당 CS', 'cs', f1, true) + (A && A.ai != null || B && B.ai != null ? row('AI 점수', 'ai', f1, true) : '') + '</tbody></table></div>';
      // 부여 후 경기 흐름
      h += '<div class="tj-sec" style="margin-top:14px">🧭 부여 후 경기 흐름 <span class="tj-dim" style="font-weight:600">· 오래된 것 → 최근</span></div>';
      if (!R.after.length) h += '<div class="tj-c" style="background:#0A1017"><div class="tj-empty" style="padding:14px">부여 후 이 커뮤니티 내전 기록이 아직 없어요</div></div>';
      else {
        h += '<div class="tj-strip" role="list" aria-label="부여 후 경기 결과">' + R.after.map(function (g, n) {
          var c = R.ch[g.ch]; return '<span role="listitem" class="' + (g.w ? 'w' : 'l') + '" title="' + (n + 1) + '번째 · ' + dt(g.t) + ' · ' + (c ? c.ko : '') + ' ' + (POSK[String(g.pos).toUpperCase()] || '') + ' · ' + (g.w ? '승' : '패') + ' ' + g.k + '/' + g.d + '/' + g.a + '">' + (g.w ? '승' : '패') + '</span>';
        }).join('') + '</div>';
        var chunk = []; for (var s0 = 0; s0 < R.after.length; s0 += 10) chunk.push(R.after.slice(s0, s0 + 10));
        if (chunk.length > 1) h += '<div class="tj-g" style="margin:6px 0 2px">10판씩 승률: ' + chunk.map(function (cc, ci) { var w = cc.filter(function (g) { return g.w; }).length; return '<b>' + (ci * 10 + 1) + '~' + (ci * 10 + cc.length) + '판 ' + Math.round(w / cc.length * 100) + '%</b>'; }).join(' → ') + '</div>';
        h += '<div class="tj-glist">' + R.after.slice().reverse().slice(0, 30).map(function (g) {
          var c = R.ch[g.ch];
          return '<div class="tj-gi"><span class="tj-res2 ' + (g.w ? 'w' : 'l') + '">' + (g.w ? '승' : '패') + '</span>' + (c ? '<img src="https://ddragon.leagueoflegends.com/cdn/' + c.v + '/img/champion/' + c.id + '.png" alt="" loading="lazy" width="24" height="24" onerror="this.style.visibility=\'hidden\'">' : '') +
            '<span class="nm">' + esc(c ? c.ko : '-') + ' <span class="tj-dim">' + esc(POSK[String(g.pos).toUpperCase()] || '') + '</span></span><span class="kd">' + g.k + ' / ' + g.d + ' / ' + g.a + '</span><span class="tj-dim dd">' + dt(g.t) + '</span></div>';
        }).join('') + '</div>';
      }
      h += '<div class="tj-g tj-dim" style="margin-top:10px">이 커뮤니티 내전만 세요 (참가자 10명 중 8명 이상이 커뮤니티 멤버) · 다시 하기는 재경기 제외 · 부여 전은 부여일 직전 최대 25판 · 부여 후는 최근 60판까지</div>';
    }
    o.innerHTML = h + '</div>';
  }
  // 한 줄 평 (판단은 관리자가 · 숫자만 쉽게)
  function verdict(A, B) {
    if (!A || A.n < 5) return '부여 후 내전이 ' + (A ? A.n : 0) + '판이라 아직 판단하기 일러요 · 5판 넘게 쌓이면 다시 봐 주세요';
    var wr = Math.round(A.wr), d = B ? Math.round(A.wr - B.wr) : null;
    var s = '부여 후 승률 ' + wr + '%' + (d != null ? ' (부여 전보다 ' + (d >= 0 ? '+' : '') + d + '%p)' : '');
    if (wr >= 60) return s + ' · 아직 높아요 — 임시티어를 더 올릴지 살펴볼 만해요';
    if (wr <= 40) return s + ' · 낮아요 — 임시티어가 높게 잡혔는지 살펴볼 만해요';
    return s + ' · 50% 근처라 임시티어가 잘 맞는 편이에요';
  }

  // ══ 👥 배심원 인사 ══
  async function loadJr() { try { S.jr = (await post({ op: 'jr-list' })).list; } catch (e) { toast(e.message); S.jr = []; } if (S.tab === 'jr') render(); }
  function jrHtml() {
    var L = S.jr;
    var h = '<div class="tj-c"><h3>➕ 배심원 임명</h3><p>디스코드 계정 단위로 임명해요 · 소환사가 연동된 멤버나 디스코드 서버 멤버를 찾아 주세요 · 사법부 <b>임티부 활동 중지</b> 중인 배심원은 그 기간 동안 들어올 수 없어요</p>' +
      '<div style="display:flex;gap:6px"><input class="tj-in" id="tj-jq" placeholder="소환사 · 디스코드 이름으로 찾기" value="' + esc(S.jq) + '" onkeydown="if(event.key===\'Enter\')tjJFind(0)"><button class="tj-b" onclick="tjJFind(0)">찾기</button><button class="tj-b" onclick="tjJFind(1)" title="디스코드 서버 멤버에서 찾기">디스코드에서</button></div>' +
      '<div class="tj-res" id="tj-jres">' + jresHtml() + '</div></div>';
    h += '<div class="tj-c"><h3>👥 배심원 ' + (L ? L.length + '명' : '') + '</h3>';
    if (!L) h += '<div class="tj-load" style="padding:20px"><i></i></div>';
    else if (!L.length) h += '<div class="tj-empty" style="padding:18px">아직 배심원이 없어요</div>';
    else h += L.map(function (j) {
      return '<div class="tj-row"><div class="nm"><b>' + esc(j.dn || j.did) + '</b><small>' + (j.riotName ? esc(j.riotName) + '#' + esc(j.riotTag) + ' · ' : '') + '임명 ' + dt(j.at, 1) + ' · ' + esc(j.by || '-') + '</small></div>' +
        (j.jbUntil > Date.now() ? '<span class="tj-bd open" title="사법부 처분">⏸️ 활동 중지 ~' + dt(j.jbUntil) + '</span>' : '') +
        '<button class="tj-b sm dn" onclick="tjJDel(\'' + j.did + '\')">해임</button></div>';
    }).join('');
    return h + '</div>';
  }
  function jresHtml() {
    var R = S.jres; if (!R) return ''; if (!R.length) return '<div class="tj-g tj-dim" style="padding:6px">찾는 사람이 없어요</div>';
    return R.map(function (r, i) { return '<button type="button" onclick="tjJAdd(' + i + ')"' + (r.has ? ' disabled' : '') + '><b>' + esc(r.dn || r.did) + '</b><span class="tj-dim">' + (r.riotName ? esc(r.riotName) + '#' + esc(r.riotTag) : '소환사 연동 없음') + '</span><span style="margin-left:auto" class="tj-dim">' + (r.has ? '이미 배심원' : '임명 →') + '</span></button>'; }).join('');
  }
  window.tjJFind = async function (dc) {
    var q = (document.getElementById('tj-jq').value || '').trim(); S.jq = q; if (!q) return;
    try { S.jres = (await post({ op: dc ? 'dc-search' : 'find', q: q })).list; } catch (e) { toast(e.message); S.jres = []; }
    var b = document.getElementById('tj-jres'); if (b) b.innerHTML = jresHtml();
  };
  window.tjJAdd = async function (i) {
    var r = S.jres[i]; if (!r || !confirm((r.dn || r.did) + ' 님을 배심원으로 임명할까요?')) return;
    try { await post({ op: 'jr-add', did: r.did, dn: r.dn }); toast('배심원으로 임명했어요'); r.has = true; S.jr = null; loadJr(); } catch (e) { toast(e.message); }
  };
  window.tjJDel = async function (did) {
    var j = (S.jr || []).filter(function (x) { return x.did === did; })[0]; if (!j) return;
    var memo = prompt((j.dn || did) + ' 님을 배심원에서 해임할까요? 이유를 적어 주세요 (선택 · 기록에 남아요)', '');
    if (memo == null) return;
    try { await post({ op: 'jr-del', did: did, memo: memo }); toast('해임했어요'); S.jr = null; loadJr(); } catch (e) { toast(e.message); }
  };

  // ══ 🧾 기록 · 🔑 임티 관리자 ══
  async function loadLog() { try { S.log = (await post({ op: 'log' })).list; } catch (e) { toast(e.message); S.log = []; } if (S.tab === 'log') render(); }
  function logHtml() {
    if (!S.log) return '<div class="tj-load"><i></i></div>';
    if (!S.log.length) return '<div class="tj-c"><div class="tj-empty">아직 기록이 없어요</div></div>';
    var K = { new: '🗳️', close: '🔨', del: '🗑️', jr: '👥', perm: '🔑', tt: '🏷️' };
    return '<div class="tj-c"><h3>🧾 임시티어부 기록</h3><p>토의 개시 · 마감 · 삭제 · 임시티어 직접 변경 · 해제 · 배심원 임명 · 해임 · 권한 변경이 남아요</p><table class="tj-t">' + S.log.map(function (l) { return '<tr><td>' + dt(l.t, 1) + '</td><td>' + (K[l.k] || '·') + ' ' + esc(l.m || '') + ' <span class="tj-dim">· ' + esc(l.by || '-') + '</span></td></tr>'; }).join('') + '</table></div>';
  }
  async function loadAdmins() { try { S.admins = (await post({ op: 'mgr-list' })).admins; } catch (e) { toast(e.message); S.admins = []; } if (S.tab === 'perm') render(); }
  function permHtml() {
    var L = S.admins;
    return '<div class="tj-c"><h3>🔑 임티 관리자</h3><p>임티 관리자는 토의를 열고 · 마감(임시티어 반영)하고 · 배심원을 임명 · 해임할 수 있어요 · 마스터만 정할 수 있어요</p>' +
      (!L ? '<div class="tj-load" style="padding:20px"><i></i></div>' : !L.length ? '<div class="tj-empty" style="padding:18px">이 커뮤니티에 일반 관리자가 없어요</div>' :
        L.map(function (a) { return '<div class="tj-row"><div class="nm"><b>' + esc(a.nickname || a.id) + '</b><small>' + esc(a.id) + '</small></div>' + (a.granted ? '<button class="tj-b sm dn" onclick="tjMgr(\'' + esc(a.id) + '\',0)">권한 회수</button>' : '<button class="tj-b sm ok" onclick="tjMgr(\'' + esc(a.id) + '\',1)">권한 주기</button>') + '</div>'; }).join('')) + '</div>';
  }
  window.tjMgr = async function (id, on) {
    try { var j = await post({ op: 'mgr-set', id: id, on: !!on }); S.admins = j.admins; toast(on ? '임티 관리자 권한을 줬어요' : '권한을 회수했어요'); render(); } catch (e) { toast(e.message); }
  };
})();
