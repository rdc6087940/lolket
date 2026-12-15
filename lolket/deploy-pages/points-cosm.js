/* ══ 🎨 치장 (커뮤니티 포인트) ══
 *  ptCosmOpen(cid, tab)            치장 보관함 (멤버카드 · 전적 페이지 · 지갑)
 *  ptCosmBuy(cid, item, shop, cb)  상점의 치장 구매 화면 — 멤버카드(챔피언 → 스킨 → 위치) · 지갑 · 전적 상세(챔피언 → 스킨 → 구매)
 *  ptDD()                          ddragon 버전 · 챔피언 목록 (stats 를 열 때 미리 불러둬요)
 *  챔피언 · 스킨이 진짜 있는지, 가격 · 잔액은 서버가 다시 확인해요. 화면은 고르고 보여주기만 해요.
 */
(function () {
  'use strict';
  if (window.ptCosmOpen) return;
  var API = 'https://api.roonging.com/points';
  var DD = 'https://ddragon.leagueoflegends.com';
  var IMG_W = 308, IMG_H = 560;   // 로딩 일러스트 크기
  // 멤버 카드 미리보기 (실제 화면의 카드 크기 · 높이는 카드마다 고정)
  var CARDS = [
    { k: 'wait', nm: '내전 대기 카드', w: 300, h: 138, col: '#2BD9C5' },
    { k: 'watch', nm: '관전 페이지 카드', w: 420, h: 112, col: '#FFD34D' },
    { k: 'team', nm: '팀 짜기 카드', w: 440, h: 74, col: '#FF8FD0' }
  ];
  var Y_MAX = Math.round(IMG_H - Math.min.apply(null, CARDS.map(function (c) { return c.h * IMG_W / c.w; })));
  var SLOTS = [{ k: 'card', ic: '🪪', nm: '멤버카드' }, { k: 'stats', ic: '📊', nm: '전적 페이지' }, { k: 'wallet', ic: '🪙', nm: '지갑' }];
  var SLOT_OF = { cardbg: 'card', walletbg: 'wallet', statsbg: 'stats' };
  var SNM = { card: '멤버 카드', stats: '전적 상세 창', wallet: '지갑' };
  window.ptCosmSlotOf = function (orig) { return SLOT_OF[orig] || null; };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('ko-KR'); }
  function myId() { try { var u = (typeof _discordUser !== 'undefined' && _discordUser) || JSON.parse(sessionStorage.getItem('discord_user') || 'null'); return u ? String(u.id) : ''; } catch (e) { return ''; } }
  function dtoken() {
    var t = null; try { t = sessionStorage.getItem('discord_dtoken'); } catch (e) {}
    if (!t) { try { var j = JSON.parse(localStorage.getItem('doom_discord') || 'null'); if (j && j.dtoken && j.user && (!myId() || String(j.user.id) === myId())) t = j.dtoken; } catch (e) {} }
    return t;
  }
  async function post(cid, b) {
    var r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ cid: cid, dtoken: dtoken() || undefined }, b)) });
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok || !j.ok) { var er = new Error(j.error || ('오류 ' + r.status)); er.j = j; throw er; }
    return j;
  }
  function toast(m) {
    var d = document.createElement('div'); d.className = 'cs-toast'; d.textContent = m; document.body.appendChild(d);
    setTimeout(function () { d.classList.add('out'); setTimeout(function () { d.remove(); }, 300); }, 2400);
  }

  // ── ddragon (버전 → 챔피언 목록 → 챔피언 스킨) ──
  var _dd = null, _champ = {};
  window.ptDD = function () {
    if (_dd) return _dd;
    _dd = (async function () {
      try { var c = JSON.parse(sessionStorage.getItem('pt_dd') || 'null'); if (c && c.ver && c.list && Date.now() - c.at < 6 * 3600e3) return c; } catch (e) {}
      var vs = await (await fetch(DD + '/api/versions.json')).json(), ver = vs[0];
      var cj = await (await fetch(DD + '/cdn/' + ver + '/data/ko_KR/champion.json')).json();
      var list = Object.values(cj.data || {}).map(function (c) { return { id: c.id, name: c.name }; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
      var out = { ver: ver, list: list, at: Date.now() };
      try { sessionStorage.setItem('pt_dd', JSON.stringify(out)); } catch (e) {}
      return out;
    })();
    _dd.catch(function () { _dd = null; });
    return _dd;
  };
  async function ddChamp(id) {
    if (_champ[id]) return _champ[id];
    var d = await ptDD();
    var j = await (await fetch(DD + '/cdn/' + d.ver + '/data/ko_KR/champion/' + id + '.json')).json(), c = j.data[id];
    _champ[id] = { id: id, name: c.name, skins: (c.skins || []).filter(function (k) { return k.parentSkin == null; }).map(function (k) { return { num: k.num, name: k.name === 'default' ? c.name : k.name }; }) };
    return _champ[id];
  }
  function loadImg(c, n) { return DD + '/cdn/img/champion/loading/' + c + '_' + n + '.jpg'; }

  var CSS = [
    ".cs-ov{position:fixed;inset:0;z-index:9900;background:rgba(3,6,10,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:14px;font-family:'IBM Plex Sans KR',sans-serif;color:#E8EDF3;animation:csFade .25s ease both}",
    "@keyframes csFade{from{opacity:0}}",
    ".cs-box{position:relative;width:min(980px,100%);max-height:94vh;display:flex;flex-direction:column;border-radius:20px;background:linear-gradient(180deg,#121A24,#0B1118);border:1px solid rgba(255,255,255,.08);box-shadow:0 40px 80px -30px rgba(0,0,0,.9);overflow:hidden;animation:csIn .38s cubic-bezier(.2,.8,.2,1) both}",
    "@keyframes csIn{from{opacity:0;transform:translateY(14px) scale(.985)}}",
    ".cs-hd{display:flex;align-items:center;gap:12px;padding:16px 18px 12px;border-bottom:1px solid rgba(255,255,255,.06)}.cs-hd h3{margin:0;font-size:18px;letter-spacing:-.3px}.cs-hd small{display:block;font-size:11.5px;color:#8B95A3;font-weight:500;margin-top:2px}.cs-hd .sp{flex:1}",
    ".cs-x{width:34px;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#9AA4B2;font-size:15px;cursor:pointer;transition:all .18s}.cs-x:hover{color:#fff;border-color:rgba(255,255,255,.25)}",
    ".cs-bd{flex:1;overflow-y:auto;padding:16px 18px 18px;overscroll-behavior:contain}",
    ".cs-ft{display:flex;align-items:center;gap:8px;padding:12px 18px;border-top:1px solid rgba(255,255,255,.06);background:rgba(0,0,0,.15)}.cs-ft .sp{flex:1}",
    ".cs-b{height:40px;padding:0 16px;border-radius:11px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#DDE3EA;font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:transform .15s,filter .2s,border-color .2s,background .2s}.cs-b:hover:not(:disabled){transform:translateY(-1px);border-color:rgba(255,255,255,.25)}.cs-b:active:not(:disabled){transform:scale(.97)}.cs-b:disabled{opacity:.4;cursor:not-allowed}",
    ".cs-b.pri{border:0;background:linear-gradient(135deg,#FF9AD5,#B98CFF);color:#1B0B22;box-shadow:0 8px 22px -10px rgba(220,120,255,.8)}.cs-b.gold{border:0;background:linear-gradient(135deg,#FFE08A,#F5A623);color:#2A1700}",
    ".cs-b.sm{height:30px;padding:0 11px;font-size:11.5px;border-radius:9px}",
    ".cs-steps{display:flex;gap:6px;align-items:center}.cs-steps span{display:flex;align-items:center;gap:6px;height:28px;padding:0 11px;border-radius:14px;font-size:11.5px;font-weight:800;color:#6B7684;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);transition:all .25s}",
    ".cs-steps span.on{color:#1B0B22;background:linear-gradient(135deg,#FF9AD5,#B98CFF);border-color:transparent}.cs-steps span.ok{color:#C9B5FF;border-color:rgba(185,140,255,.35)}",
    ".cs-in{width:100%;height:42px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:#0A1017;color:#E8EDF3;padding:0 14px;font-family:inherit;font-size:14px;box-sizing:border-box;transition:border-color .2s,box-shadow .2s}.cs-in:focus{outline:none;border-color:#B98CFF;box-shadow:0 0 0 3px rgba(185,140,255,.15)}",
    ".cs-champs{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px;margin-top:12px}",
    ".cs-ch{display:flex;flex-direction:column;align-items:center;gap:5px;padding:8px 4px;border-radius:12px;border:1px solid transparent;background:none;color:#C9D1DC;font-family:inherit;font-size:11px;font-weight:700;cursor:pointer;transition:all .18s}.cs-ch:hover{background:rgba(255,255,255,.04);border-color:rgba(185,140,255,.35);transform:translateY(-2px)}",
    ".cs-ch img{width:54px;height:54px;border-radius:12px;border:1px solid rgba(255,255,255,.1);background:#141C26}.cs-ch span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".cs-skins{display:grid;grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:10px;margin-top:12px}",
    ".cs-sk{position:relative;border-radius:14px;overflow:hidden;border:2px solid transparent;background:#141C26;padding:0;cursor:pointer;aspect-ratio:308/560;transition:transform .2s cubic-bezier(.2,.8,.2,1),border-color .2s,box-shadow .25s;animation:csIn .35s both}.cs-sk:hover{transform:translateY(-3px);border-color:rgba(185,140,255,.6);box-shadow:0 16px 30px -18px rgba(185,140,255,.8)}",
    ".cs-sk.own{cursor:default;border-color:rgba(91,227,139,.45)}.cs-sk.own:hover{transform:none;box-shadow:none;border-color:rgba(91,227,139,.45)}.cs-sk.own img{filter:grayscale(.65) brightness(.55)}" +
    ".cs-own{position:absolute;top:8px;left:8px;z-index:1;display:flex;align-items:center;gap:4px;height:22px;padding:0 9px;border-radius:11px;font-size:11px;font-weight:900;color:#0B1A10;background:linear-gradient(135deg,#7CF0A6,#3FCB78);box-shadow:0 4px 12px -4px rgba(63,203,120,.7)}" +
    ".cs-ownn{display:inline-flex;align-items:center;height:20px;padding:0 8px;margin-left:6px;border-radius:10px;font-size:11px;font-weight:800;color:#7CF0A6;background:rgba(91,227,139,.12);border:1px solid rgba(91,227,139,.3)}" +
    ".cs-ch{position:relative}.cs-ch .cs-chown{position:absolute;top:4px;right:4px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;font-size:10px;font-style:normal;font-weight:900;line-height:18px;text-align:center;color:#0B1A10;background:#5BE38B}" +
    ".cs-sk img{width:100%;height:100%;object-fit:cover;display:block}.cs-sk b{position:absolute;left:0;right:0;bottom:0;padding:24px 8px 8px;font-size:11.5px;text-align:left;color:#fff;background:linear-gradient(0deg,rgba(0,0,0,.85),transparent)}",
    ".cs-pos{display:grid;grid-template-columns:auto 1fr;gap:18px;align-items:start}@media(max-width:720px){.cs-pos{grid-template-columns:1fr}}",
    ".cs-strip{position:relative;width:170px;aspect-ratio:308/560;border-radius:12px;overflow:hidden;background:#141C26;touch-action:none;cursor:ns-resize;user-select:none;-webkit-user-select:none;box-shadow:0 0 0 1px rgba(255,255,255,.1)}@media(max-width:720px){.cs-strip{width:150px;margin:0 auto}}",
    ".cs-strip img{width:100%;height:100%;display:block;pointer-events:none}",
    ".cs-strip .dim{position:absolute;left:0;right:0;background:rgba(3,6,10,.55);pointer-events:none;transition:height .05s}",
    ".cs-strip .fr{position:absolute;left:0;right:0;border:2px solid;border-radius:4px;pointer-events:none;box-sizing:border-box}",
    ".cs-strip .grip{position:absolute;left:50%;transform:translate(-50%,-50%);width:44px;height:16px;border-radius:8px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.5);pointer-events:none}.cs-strip .grip:before{content:'';position:absolute;left:12px;right:12px;top:5px;height:2px;border-top:2px solid #999;border-bottom:2px solid #999;height:2px}",
    ".cs-rng{width:100%;margin:12px 0 2px;accent-color:#B98CFF}",
    ".cs-ylab{display:flex;align-items:center;gap:8px;font-size:12px;color:#8B95A3}.cs-ylab b{color:#E8EDF3;font-variant-numeric:tabular-nums}",
    ".cs-pvs{display:flex;flex-direction:column;gap:14px}.cs-pv h5{margin:0 0 6px;font-size:11.5px;color:#8B95A3;display:flex;align-items:center;gap:6px}.cs-pv h5 i{width:9px;height:9px;border-radius:3px}.cs-pv h5 em{font-style:normal;color:#5E6875;font-weight:500}",
    /* 멤버 카드 모형 + 배경 (실제 페이지와 같은 방식) */
    ".cs-card{position:relative;isolation:isolate;max-width:100%;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:#0F1620;box-shadow:inset 3px 0 0 #0AC8B9;display:flex;align-items:center;gap:10px;padding:10px 12px;box-sizing:border-box;overflow:hidden}",
    ".cs-card .av{width:38px;height:38px;border-radius:10px;background:radial-gradient(circle at 50% 30%,#223246,#0E151E);border:1px solid rgba(255,255,255,.1);flex-shrink:0}",
    ".cs-card .nf{min-width:0;display:flex;flex-direction:column;gap:4px}.cs-card .nf b{font-size:13.5px;color:#F2F5F8}.cs-card .nf b small{color:#7E8896;font-weight:500;margin-left:3px}",
    ".cs-card .tg{display:flex;gap:4px}.cs-card .tg span{font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;background:rgba(87,107,206,.18);color:#8FA0F0}.cs-card .tg span.l{background:rgba(10,200,185,.14);color:#2BD9C5}",
    ".cs-card .sc{font-size:10.5px;color:#8B95A3}.cs-card .sc em{font-style:normal;color:#A78BFA;font-weight:800;margin-left:3px}",
    ".czb{position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:inherit;container-type:size;pointer-events:none}",
    ".czb img{position:absolute;left:0;top:0;width:100cqw;height:auto;max-width:none;transform:translateY(max(calc(var(--cy,0) * -100cqw / 308), calc(100cqh - 100cqw * 560 / 308)))}",
    ".czb:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,rgba(9,13,19,.93) 0%,rgba(9,13,19,.78) 40%,rgba(9,13,19,.4) 75%,rgba(9,13,19,.22) 100%),linear-gradient(0deg,rgba(9,13,19,.55),transparent 60%)}",
    /* 구매 요약 */
    ".cs-sum{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);margin-top:16px}.cs-sum .th{width:44px;height:80px;border-radius:8px;overflow:hidden;flex-shrink:0}.cs-sum .th img{width:100%;height:100%;object-fit:cover}",
    ".cs-sum .if{flex:1;min-width:0}.cs-sum .if b{display:block;font-size:14px}.cs-sum .if small{font-size:11.5px;color:#8B95A3}",
    ".cs-calc{text-align:right;font-size:12px;color:#8B95A3;line-height:1.7}.cs-calc b{color:#FFE08A;font-size:16px}.cs-calc .mi{color:#FF8A8A}",
    ".cs-agree{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:12px;color:#A6B0BD;cursor:pointer;user-select:none}.cs-agree i{width:20px;height:20px;border-radius:6px;border:1.5px solid rgba(255,255,255,.25);display:grid;place-items:center;transition:all .2s;flex-shrink:0}.cs-agree.on i{background:#B98CFF;border-color:#B98CFF}.cs-agree.on i:after{content:'✓';color:#1B0B22;font-size:12px;font-weight:900;font-style:normal}",
    /* 보관함 */
    ".cs-tabs{display:flex;gap:6px;padding:4px;border-radius:14px;background:#0A1017;border:1px solid rgba(255,255,255,.06);margin-bottom:14px}",
    ".cs-tab{flex:1;display:flex;align-items:center;justify-content:center;gap:6px;height:40px;border:0;border-radius:10px;background:none;color:#8B95A3;font-family:inherit;font-size:13px;font-weight:800;cursor:pointer;transition:all .22s}.cs-tab:hover{color:#E8EDF3}.cs-tab.on{color:#1B0B22;background:linear-gradient(135deg,#FF9AD5,#B98CFF);box-shadow:0 8px 20px -10px rgba(220,120,255,.8)}",
    ".cs-tab em{font-style:normal;font-size:10.5px;padding:1px 7px;border-radius:9px;background:rgba(255,255,255,.08)}.cs-tab.on em{background:rgba(0,0,0,.15)}",
    ".cs-hero{padding:16px;border-radius:16px;background:radial-gradient(120% 120% at 0 0,rgba(185,140,255,.12),transparent 60%),rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.07);margin-bottom:16px;display:flex;flex-direction:column;gap:10px}",
    ".cs-hero h4{margin:0;font-size:13px;color:#C9B5FF;display:flex;align-items:center;gap:6px}.cs-hero h4 small{color:#7E8896;font-weight:500;font-size:11.5px}",
    ".cs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}",
    ".cs-it{position:relative;border-radius:16px;background:#0E151D;border:1px solid rgba(255,255,255,.07);overflow:hidden;display:flex;flex-direction:column;transition:transform .2s cubic-bezier(.2,.8,.2,1),border-color .2s,box-shadow .25s;animation:csIn .35s both}",
    ".cs-it:hover{transform:translateY(-2px);border-color:rgba(185,140,255,.35)}.cs-it.eq{border-color:rgba(255,154,213,.6);box-shadow:0 0 0 1px rgba(255,154,213,.25),0 14px 30px -20px rgba(255,154,213,.8)}",
    ".cs-it .ph{position:relative;height:110px;isolation:isolate;overflow:hidden}.cs-it .ph .czb:after{background:linear-gradient(0deg,rgba(14,21,29,.95),transparent 70%)}",
    ".cs-it .bdg{position:absolute;right:8px;top:8px;padding:3px 9px;border-radius:9px;font-size:10.5px;font-weight:900;color:#1B0B22;background:linear-gradient(135deg,#FF9AD5,#B98CFF)}",
    ".cs-it .bo{padding:10px 12px 12px;display:flex;flex-direction:column;gap:8px}.cs-it .bo b{font-size:13.5px}.cs-it .bo small{font-size:11px;color:#7E8896}",
    ".cs-it .ac{display:flex;gap:6px}.cs-it .ac .cs-b{flex:1}",
    ".cs-empty{padding:40px 18px;text-align:center;color:#8B95A3;font-size:13px;line-height:1.7;border:1px dashed rgba(255,255,255,.1);border-radius:16px}.cs-empty b{display:block;font-size:30px;margin-bottom:6px}",
    ".cs-tall{position:relative;flex-shrink:0;width:200px;height:300px;border-radius:14px;overflow:hidden;background:#0E151D;border:1px solid rgba(255,255,255,.1);box-shadow:0 14px 32px -14px rgba(0,0,0,.8);isolation:isolate}" +
    ".cs-tall .tb{position:absolute;inset:0;z-index:-1}.cs-tall .tb img{width:100%;height:100%;object-fit:cover;object-position:center 18%}.cs-tall .tb:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(14,21,29,.35),rgba(14,21,29,.72) 55%,rgba(14,21,29,.92))}" +
    ".cs-tall .tt{display:flex;align-items:center;gap:6px;padding:10px 12px;font-size:11px;font-weight:800;color:#FFE08A;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(0,0,0,.18)}" +
    ".cs-tall .tv{padding:14px 12px 8px;text-align:center}.cs-tall .tv b{display:block;font-size:22px;font-weight:900;color:#FFE08A;text-shadow:0 2px 10px rgba(0,0,0,.6)}.cs-tall .tv small{font-size:10px;color:#C9D0DB}" +
    ".cs-tall .tl{margin:6px 12px 0;height:22px;border-radius:7px;background:rgba(255,255,255,.08)}.cs-tall .tl.s{width:60%}" +
    ".cs-tall.stats .tt{color:#7FE9D8}.cs-tall.stats .tv b{font-size:15px;color:#fff}" +
    ".cs-tall.lg{width:240px;height:360px}" +
    ".cs-soon{padding:46px 18px;text-align:center;border-radius:16px;background:repeating-linear-gradient(135deg,rgba(255,255,255,.015) 0 10px,transparent 10px 20px);border:1px dashed rgba(255,255,255,.1);color:#8B95A3;font-size:13px;line-height:1.7}.cs-soon b{display:block;font-size:34px;margin-bottom:8px}",
    ".cs-ask{text-align:center;padding:8px 4px}.cs-ask b{display:block;font-size:42px;margin-bottom:6px;animation:csPop .5s cubic-bezier(.3,1.6,.5,1) both}.cs-ask h4{margin:0 0 6px;font-size:18px}.cs-ask p{margin:0 0 14px;color:#8B95A3;font-size:12.5px}",
    "@keyframes csPop{from{transform:scale(.4);opacity:0}}",
    ".cs-ask .row{display:flex;flex-direction:column;gap:8px}",
    ".cs-load{padding:40px;text-align:center;color:#8B95A3;font-size:13px}.cs-load i{display:inline-block;width:18px;height:18px;border-radius:50%;border:2px solid rgba(185,140,255,.3);border-top-color:#B98CFF;animation:csSpin .8s linear infinite;vertical-align:-4px;margin-right:8px}@keyframes csSpin{to{transform:rotate(360deg)}}",
    ".cs-toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9990;padding:11px 18px;border-radius:12px;background:rgba(18,26,36,.96);border:1px solid rgba(185,140,255,.45);color:#E8DEFF;font:700 13px 'IBM Plex Sans KR',sans-serif;box-shadow:0 14px 30px -12px rgba(0,0,0,.8);animation:csIn .3s both;transition:opacity .3s}.cs-toast.out{opacity:0}",
    ".cs-bd{scrollbar-gutter:stable}.cs-bd::-webkit-scrollbar{width:8px}.cs-bd::-webkit-scrollbar-track{background:transparent;margin:6px 0}.cs-bd::-webkit-scrollbar-thumb{border-radius:4px;border:2px solid transparent;background:linear-gradient(180deg,#FF9AD5,#B98CFF) padding-box}.cs-bd::-webkit-scrollbar-thumb:hover{border-width:1px}",
    "@supports not selector(::-webkit-scrollbar){.cs-bd{scrollbar-width:thin;scrollbar-color:#B98CFF transparent}}",
    ".cs-pos>div{min-width:0}.cs-ft .cs-b{white-space:nowrap}",
    "@media(max-width:640px){.cs-box{max-height:100%;border-radius:18px}.cs-bd{padding:14px}.cs-hd{padding:14px}.cs-hd h3{font-size:16px}.cs-ft{padding:10px 14px;flex-wrap:wrap}.cs-ft .sp{display:none}.cs-ft .cs-b{flex:1}.cs-ft .cs-b.pri{flex:1 1 100%;order:-1;height:46px}.cs-steps span b{display:none}.cs-tab{font-size:12px;gap:4px}.cs-tab em{display:none}}",
    "@media (prefers-reduced-motion:reduce){.cs-ov,.cs-box,.cs-sk,.cs-it{animation:none}}"
  ].join('\n');
  if (!document.getElementById('cs-css')) { var st = document.createElement('style'); st.id = 'cs-css'; st.textContent = CSS; document.head.appendChild(st); }

  function bgHtml(c, n, y) { return '<div class="czb" style="--cy:' + (+y || 0) + '"><img src="' + esc(loadImg(c, n)) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'"></div>'; }
  function cardMock(cd, c, n, y) {
    var nm = 'Lv.' + (cd.k === 'team' ? '' : ''), me = '';
    try { var u = JSON.parse(sessionStorage.getItem('discord_user') || 'null'); me = u ? (u.global_name || u.username || '') : ''; } catch (e) {}
    return '<div class="cs-card" style="width:' + cd.w + 'px;height:' + cd.h + 'px">' + (c ? bgHtml(c, n, y) : '') + '<span class="av"></span><span class="nf"><b>' + esc(me || '룽잉') + '<small>#KR1</small></b><span class="tg"><span>다이아몬드 II</span><span class="l">MID</span><span class="l">TOP</span></span>' +
      (cd.h > 90 ? '<span class="sc">레이팅 1,820 · 내전<em>42</em></span>' : '') + '</span></div>';
  }
  // 지갑 · 전적 상세 미리보기 (세로로 긴 화면)
  function tallMock(slot, c, n, lg) {
    var me = ''; try { var u = JSON.parse(sessionStorage.getItem('discord_user') || 'null'); me = u ? (u.global_name || u.username || '') : ''; } catch (e) {}
    var inner = slot === 'wallet'
      ? '<div class="tt">🪙 내 지갑</div><div class="tv"><b>12,345</b><small>지금 잔액</small></div><div class="tl"></div><div class="tl s"></div><div class="tl"></div><div class="tl s"></div>'
      : '<div class="tt">📊 전적 상세</div><div class="tv"><b>' + esc(me || '룽잉') + '</b><small>다이아몬드 II · 레이팅 1,820</small></div><div class="tl"></div><div class="tl"></div><div class="tl s"></div><div class="tl"></div>';
    return '<div class="cs-tall ' + slot + (lg ? ' lg' : '') + '">' + (c ? '<div class="tb"><img src="' + esc(loadImg(c, n)) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'"></div>' : '') + inner + '</div>';
  }
  function mockOf(slot, x, lg) { return slot === 'card' ? cardMock(CARDS[0], x && x.c, x && x.n, x && x.y) : tallMock(slot, x && x.c, x && x.n, lg); }
  function shell(id, title, sub, body, foot, head) {
    var old = document.getElementById(id); if (old) old.remove();
    var ov = document.createElement('div'); ov.className = 'cs-ov'; ov.id = id;
    ov.innerHTML = '<div class="cs-box"><div class="cs-hd"><div><h3>' + title + '</h3>' + (sub ? '<small>' + sub + '</small>' : '') + '</div><span class="sp"></span>' + (head || '') + '<button class="cs-x" aria-label="닫기">✕</button></div><div class="cs-bd">' + body + '</div>' + (foot ? '<div class="cs-ft">' + foot + '</div>' : '') + '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    ov.querySelector('.cs-x').onclick = function () { ov.remove(); };
    document.body.appendChild(ov);
    return ov;
  }

  // ── 위치(y) 고르기: 세로 일러스트에서 시작점만 고르고, 높이는 카드마다 고정 ──
  //   y 는 원본 일러스트(308×560) 기준 px · 카드마다 잘리는 높이 = 카드 높이 × 308 / 카드 너비
  function posEditor(el, c, n, y0, onChange) {
    var y = Math.max(0, Math.min(Y_MAX, Math.round(+y0 || 0)));
    el.innerHTML = '<div class="cs-pos"><div><div class="cs-strip" id="cs-strip"><img src="' + esc(loadImg(c, n)) + '" alt="">' +
      '<div class="dim" id="cs-dt"></div><div class="dim" id="cs-db"></div>' + CARDS.map(function (cd) { return '<div class="fr" id="cs-fr-' + cd.k + '" style="border-color:' + cd.col + '"></div>'; }).join('') + '<span class="grip" id="cs-grip"></span></div>' +
      '<input type="range" class="cs-rng" id="cs-rng" min="0" max="' + Y_MAX + '" step="1" value="' + y + '"><div class="cs-ylab">시작 위치 <b id="cs-yv">' + y + '</b><span>/ ' + Y_MAX + '</span></div></div>' +
      '<div class="cs-pvs">' + CARDS.map(function (cd) { return '<div class="cs-pv"><h5><i style="background:' + cd.col + '"></i>' + cd.nm + ' <em>' + cd.w + '×' + cd.h + '</em></h5><div id="cs-pv-' + cd.k + '">' + cardMock(cd, c, n, y) + '</div></div>'; }).join('') +
      '<div class="cs-ylab" style="line-height:1.6">위아래로 끌어서 일러스트의 어느 부분이 보일지 정해요 · 카드마다 높이가 달라서 보이는 범위(색 테두리)가 달라요 · 글자가 잘 보이도록 왼쪽이 어둡게 깔려요</div></div></div>';
    var strip = el.querySelector('#cs-strip'), rng = el.querySelector('#cs-rng');
    function paint() {
      var H = strip.clientHeight || 1, sc = H / IMG_H, top = y * sc, maxCrop = 0;
      CARDS.forEach(function (cd) {
        var ch = cd.h * IMG_W / cd.w, ty = Math.min(y, IMG_H - ch), fr = el.querySelector('#cs-fr-' + cd.k);
        fr.style.top = (ty * sc) + 'px'; fr.style.height = (ch * sc) + 'px'; maxCrop = Math.max(maxCrop, ty + ch);
        var pv = el.querySelector('#cs-pv-' + cd.k + ' .czb'); if (pv) pv.style.setProperty('--cy', y);
      });
      el.querySelector('#cs-dt').style.cssText = 'top:0;height:' + top + 'px';
      el.querySelector('#cs-db').style.cssText = 'bottom:0;height:' + Math.max(0, H - maxCrop * sc) + 'px';
      el.querySelector('#cs-grip').style.top = top + 'px';
      el.querySelector('#cs-yv').textContent = y; rng.value = y;
      onChange(y);
    }
    function setY(v) { y = Math.max(0, Math.min(Y_MAX, Math.round(v))); paint(); }
    rng.oninput = function () { setY(+rng.value); };
    var drag = null;
    strip.addEventListener('pointerdown', function (e) { strip.setPointerCapture(e.pointerId); var r = strip.getBoundingClientRect(), sc = r.height / IMG_H; drag = { sy: e.clientY, y0: y, sc: sc }; var cy = (e.clientY - r.top) / sc; if (cy < y || cy > y + 140) { setY(cy - 30); drag.y0 = y; drag.sy = e.clientY; } });
    strip.addEventListener('pointermove', function (e) { if (!drag) return; setY(drag.y0 + (e.clientY - drag.sy) / drag.sc); });
    strip.addEventListener('pointerup', function () { drag = null; });
    strip.addEventListener('pointercancel', function () { drag = null; });
    var im = strip.querySelector('img'); if (im.complete) paint(); else { im.onload = paint; paint(); }
    window.addEventListener('resize', paint, { once: true });
  }

  // ── 구매: 챔피언 → 스킨 → 위치 ──
  window.ptCosmBuy = async function (cid, it, shop, onDone) {
    if (!dtoken()) return toast('디스코드 로그인이 필요해요');
    var slot = SLOT_OF[it.orig] || 'card', isCard = slot === 'card';
    var S = { step: 1, c: null, cn: '', n: null, sn: '', y: 120, q: '', agree: false, busy: false };
    var unit = esc((shop && shop.cfg && shop.cfg.unit) || ''), q = it.q || {}, bal = shop && shop.wallet ? Number(shop.wallet.bal) || 0 : null;
    var ov = shell('cs-buy', '🎨 ' + esc(it.name), isCard ? '챔피언과 스킨을 고르고, 멤버 카드에 보일 부분을 정해요' : '챔피언과 스킨을 고르면 ' + SNM[slot] + ' 뒤에 일러스트가 보여요', '<div class="cs-load"><i></i>챔피언 목록을 불러오는 중…</div>', '', '<div class="cs-steps" id="cs-steps"></div>');
    var bd = ov.querySelector('.cs-bd'), ft = ov.querySelector('.cs-ft');
    if (!ft) { ft = document.createElement('div'); ft.className = 'cs-ft'; ov.querySelector('.cs-box').appendChild(ft); }
    var dd, own = {}, ownC = {};   // 이미 가진 같은 부위 치장: 'Ahri_3' → true, 챔피언별 개수
    var ownP = post(cid, { op: 'cosm-inv' }).then(function (j) { (j.items || []).forEach(function (x) { if (x.k !== slot || !x.c) return; var k = x.c + '_' + x.n; if (!own[k]) { own[k] = true; ownC[x.c] = (ownC[x.c] || 0) + 1; } }); }).catch(function () {});
    try { dd = await ptDD(); await ownP; } catch (e) { bd.innerHTML = '<div class="cs-empty"><b>⚠️</b>챔피언 목록을 불러오지 못했어요<br>잠시 후 다시 열어 주세요</div>'; return; }
    function steps() {
      var L = [['1', '챔피언'], ['2', '스킨'], ['3', isCard ? '위치 · 구매' : '구매']];
      ov.querySelector('#cs-steps').innerHTML = L.map(function (x, i) { var k = i + 1; return '<span class="' + (S.step === k ? 'on' : S.step > k ? 'ok' : '') + '">' + (S.step > k ? '✓' : x[0]) + ' <b>' + x[1] + '</b></span>'; }).join('');
    }
    function draw() {
      steps();
      if (S.step === 1) {
        bd.innerHTML = '<input class="cs-in" id="cs-q" placeholder="챔피언 이름 검색 (예: 아리, 야스오)" value="' + esc(S.q) + '" autocomplete="off"><div class="cs-champs" id="cs-champs"></div>';
        var qi = bd.querySelector('#cs-q');
        var list = function () {
          var v = qi.value.trim().toLowerCase(); S.q = qi.value;
          var L = dd.list.filter(function (c) { return !v || c.name.toLowerCase().indexOf(v) >= 0 || c.id.toLowerCase().indexOf(v) >= 0; });
          bd.querySelector('#cs-champs').innerHTML = L.length ? L.map(function (c) { return '<button class="cs-ch" data-c="' + esc(c.id) + '"><img src="' + DD + '/cdn/' + dd.ver + '/img/champion/' + esc(c.id) + '.png" alt="" loading="lazy"><span>' + esc(c.name) + '</span>' + (ownC[c.id] ? '<em class="cs-chown" title="보유중인 스킨 ' + ownC[c.id] + '개">' + ownC[c.id] + '</em>' : '') + '</button>'; }).join('') : '<div class="cs-empty" style="grid-column:1/-1">찾는 챔피언이 없어요</div>';
        };
        qi.oninput = list; list(); if (window.innerWidth > 640) qi.focus();
        bd.querySelector('#cs-champs').onclick = function (e) { var b = e.target.closest('.cs-ch'); if (!b) return; S.c = b.getAttribute('data-c'); S.cn = (dd.list.find(function (x) { return x.id === S.c; }) || {}).name || S.c; S.n = null; S.step = 2; draw(); };
        ft.innerHTML = '<span style="font-size:12px;color:#8B95A3">챔피언을 골라 주세요</span><span class="sp"></span><button class="cs-b" id="cs-cancel">취소</button>';
      } else if (S.step === 2) {
        bd.innerHTML = '<div class="cs-load"><i></i>' + esc(S.cn) + ' 스킨을 불러오는 중…</div>';
        ft.innerHTML = '<button class="cs-b" id="cs-back">← 챔피언 다시 고르기</button><span class="sp"></span><button class="cs-b" id="cs-cancel">취소</button>';
        ddChamp(S.c).then(function (ch) {
          if (S.step !== 2) return;
          bd.innerHTML = '<div style="font-size:13px;color:#A6B0BD"><b style="color:#fff">' + esc(ch.name) + '</b> 스킨 ' + ch.skins.length + '개' + (ownC[S.c] ? '<span class="cs-ownn">✓ ' + ownC[S.c] + '개 보유중</span>' : '') + ' · 마음에 드는 스킨을 골라 주세요</div><div class="cs-skins">' + ch.skins.map(function (k, i) { var o = own[S.c + '_' + k.num]; return '<button class="cs-sk' + (o ? ' own' : '') + '" data-n="' + k.num + '" style="animation-delay:' + Math.min(i * 30, 400) + 'ms"' + (o ? ' aria-disabled="true" title="이미 보유중인 스킨이에요"' : '') + '>' + (o ? '<span class="cs-own">✓ 보유중</span>' : '') + '<img src="' + esc(loadImg(S.c, k.num)) + '" alt="" loading="lazy"><b>' + esc(k.name) + '</b></button>'; }).join('') + '</div>';
          bd.querySelector('.cs-skins').onclick = function (e) { var b = e.target.closest('.cs-sk'); if (!b) return; if (b.classList.contains('own')) { toast('이미 보유중인 스킨이에요 · 치장 › ' + (SLOTS.find(function (z) { return z.k === slot; }) || {}).nm + '에서 바로 쓸 수 있어요'); return; } S.n = +b.getAttribute('data-n'); S.sn = (ch.skins.find(function (x) { return x.num === S.n; }) || {}).name || ''; S.step = 3; draw(); };
        }).catch(function () { bd.innerHTML = '<div class="cs-empty"><b>⚠️</b>스킨 목록을 불러오지 못했어요</div>'; });
      } else {
        var after = bal == null ? null : bal - q.price, short = after != null && after < 0;
        bd.innerHTML = (isCard ? '<div id="cs-ed"></div>' : '<div style="display:flex;justify-content:center;padding:6px 0 14px">' + tallMock(slot, S.c, S.n, true) + '</div>') + '<div class="cs-sum"><div class="th"><img src="' + esc(loadImg(S.c, S.n)) + '" alt=""></div><div class="if"><b>' + esc(S.sn) + '</b><small>' + esc(S.cn) + ' · 구매하면 치장 › ' + (SLOTS.find(function (z) { return z.k === slot; }) || {}).nm + '에 보관돼요' + (isCard ? ' · 위치는 나중에도 바꿀 수 있어요' : '') + '</small></div>' +
          '<div class="cs-calc">지금 잔액 ' + (bal == null ? '-' : fmt(bal)) + '<br><b>- ' + fmt(q.price) + ' ' + unit + '</b><br>구매 후 <span class="' + (short ? 'mi' : '') + '">' + (after == null ? '-' : fmt(after)) + '</span></div></div>' +
          (short ? '<div class="cs-ylab" style="color:#FF9C94;margin-top:8px">잔액이 모자라요</div>' : '') +
          '<div class="cs-agree' + (S.agree ? ' on' : '') + '" id="cs-agree"><i></i>구매한 치장은 교환 · 환불이 어려운 걸 확인했어요</div>';
        if (isCard) posEditor(bd.querySelector('#cs-ed'), S.c, S.n, S.y, function (v) { S.y = v; });
        bd.querySelector('#cs-agree').onclick = function () { S.agree = !S.agree; this.classList.toggle('on', S.agree); ov.querySelector('#cs-go').disabled = !S.agree || short || S.busy; };
        ft.innerHTML = '<button class="cs-b" id="cs-back">← 스킨 다시 고르기</button><span class="sp"></span><button class="cs-b" id="cs-cancel">취소</button><button class="cs-b pri" id="cs-go"' + (S.agree && !short ? '' : ' disabled') + '>' + fmt(q.price) + ' ' + unit + ' 구매하기</button>';
        ft.querySelector('#cs-go').onclick = buy;
      }
      var cc = ft.querySelector('#cs-cancel'); if (cc) cc.onclick = function () { ov.remove(); };
      var bk = ft.querySelector('#cs-back'); if (bk) bk.onclick = function () { S.step--; draw(); };
      bd.scrollTop = 0;
    }
    async function buy() {
      if (S.busy || !S.agree) return;
      S.busy = true; var b = ft.querySelector('#cs-go'); b.disabled = true; b.textContent = '구매하는 중…';
      try {
        var j = await post(cid, { op: 'buy', item: it.id, price: q.price, opt: isCard ? { c: S.c, n: S.n, y: S.y } : { c: S.c, n: S.n } });
        ov.remove(); if (onDone) onDone(j);
        askEquip(cid, j.cosm, j.bal, unit, slot);
      } catch (e) {
        S.busy = false; b.disabled = false; b.textContent = fmt(q.price) + ' ' + unit + ' 구매하기';
        toast(e.message);
        if (e.j && e.j.changed) { ov.remove(); if (onDone) onDone(); }
      }
    }
    draw();
  };
  // 구매 후: 바로 치장 · 치장으로 이동 · 계속 쇼핑
  function askEquip(cid, c, bal, unit, slot) {
    slot = slot || (c && c.k) || 'card';
    var ov = shell('cs-ask', '구매 완료', '', '<div class="cs-ask"><b>🎉</b><h4>바로 치장 하시겠어요?</h4><p>' + esc(c ? c.sn + ' (' + c.cn + ')' : '') + ' 치장이 보관함에 들어갔어요' + (bal != null ? ' · 잔액 ' + fmt(bal) + ' ' + unit : '') + '</p>' +
      (c ? '<div style="display:flex;justify-content:center;margin-bottom:16px">' + mockOf(slot, c) + '</div>' : '') +
      '<div class="row"><button class="cs-b pri" id="cs-a1" style="height:46px">✨ 바로 치장</button><button class="cs-b" id="cs-a2">🎨 치장으로 이동</button><button class="cs-b" id="cs-a3">🛍️ 계속 쇼핑</button></div></div>');
    ov.querySelector('.cs-box').style.width = 'min(460px,100%)';
    ov.querySelector('#cs-a1').onclick = async function () {
      this.disabled = true;
      try { await post(cid, { op: 'cosm-equip', slot: slot, id: c.id }); ov.remove(); toast('✨ ' + SNM[slot] + '에 치장했어요'); if (slot === 'wallet' && window.ptWalletCosm) window.ptWalletCosm({ c: c.c, n: c.n }); if (slot === 'stats' && window.ptStatsCosmBust) window.ptStatsCosmBust(); }
      catch (e) { this.disabled = false; toast(e.message); }
    };
    ov.querySelector('#cs-a2').onclick = function () { ov.remove(); ptCosmOpen(cid, slot); };
    ov.querySelector('#cs-a3').onclick = function () { ov.remove(); };
  }

  // ── 치장 보관함 ──
  var B = { cid: '', tab: 'card', d: null };
  window.ptCosmOpen = async function (cid, tab) {
    B.cid = cid; B.tab = tab || B.tab || 'card';
    if (!dtoken()) return toast('디스코드 로그인 후 쓸 수 있어요');
    var ov = shell('cs-inv', '🎨 치장', '모은 치장을 보관하고 언제든 바꿔 낄 수 있어요', '<div class="cs-load"><i></i>보관함을 불러오는 중…</div>', '<span style="font-size:11.5px;color:#7E8896">치장 상품은 상점의 🏷️ 룽잉 오리지널에서 살 수 있어요</span><span class="sp"></span><button class="cs-b" id="cs-shop">🛍️ 상점</button>');
    ov.querySelector('#cs-shop').onclick = function () { var u = '/shop?cid=' + encodeURIComponent(cid); if (window.PT_SHOP_PAGE) { ov.remove(); return; } if (typeof openPtShop === 'function') openPtShop(); else location.href = u; };
    try { B.d = await post(cid, { op: 'cosm-inv' }); } catch (e) { ov.querySelector('.cs-bd').innerHTML = '<div class="cs-empty"><b>⚠️</b>' + esc(e.message) + '</div>'; return; }
    drawInv();
  };
  function drawInv() {
    var ov = document.getElementById('cs-inv'); if (!ov) return;
    var d = B.d, items = d.items || [], eq = d.eq || {};
    var cnt = function (k) { return items.filter(function (x) { return x.k === k; }).length; };
    var h = '<div class="cs-tabs">' + SLOTS.map(function (s) { return '<button class="cs-tab' + (B.tab === s.k ? ' on' : '') + '" data-t="' + s.k + '">' + s.ic + ' ' + s.nm + (cnt(s.k) ? '<em>' + cnt(s.k) + '</em>' : '') + '</button>'; }).join('') + '</div>';
    if (B.tab === 'card') {
      var mine = items.filter(function (x) { return x.k === 'card'; }), cur = mine.find(function (x) { return x.id === eq.card; });
      h += '<div class="cs-hero"><h4>🪪 지금 내 멤버 카드 <small>' + (cur ? esc(cur.sn) + ' 치장 중' : '치장 없음') + '</small></h4><div style="display:flex;flex-wrap:wrap;gap:10px">' + cardMock(CARDS[0], cur && cur.c, cur && cur.n, cur && cur.y) + '</div>' +
        (cur ? '<div style="display:flex;gap:6px"><button class="cs-b sm" data-a="y" data-id="' + cur.id + '">↕ 위치 바꾸기</button><button class="cs-b sm" data-a="off">치장 해제</button></div>' : '') + '</div>';
      h += mine.length ? '<div class="cs-grid">' + mine.map(function (x, i) {
        var on = x.id === eq.card;
        return '<div class="cs-it' + (on ? ' eq' : '') + '" style="animation-delay:' + Math.min(i * 40, 400) + 'ms"><div class="ph">' + bgHtml(x.c, x.n, x.y) + (on ? '<span class="bdg">치장 중</span>' : '') + '</div>' +
          '<div class="bo"><div><b>' + esc(x.sn) + '</b><br><small>' + esc(x.cn) + ' · 위치 ' + (x.y || 0) + '</small></div><div class="ac">' +
          (on ? '<button class="cs-b sm" data-a="off">해제</button>' : '<button class="cs-b sm pri" data-a="on" data-id="' + x.id + '">치장하기</button>') + '<button class="cs-b sm" data-a="y" data-id="' + x.id + '">↕ 위치</button></div></div></div>';
      }).join('') + '</div>' : '<div class="cs-empty"><b>🪪</b>아직 모은 멤버 카드 치장이 없어요<br>상점의 <b style="display:inline;font-size:inherit">내전 카드 치장 - 챔피언 배경</b>으로 내 카드를 꾸며 보세요</div>';
    } else {
      var sl = B.tab, nm = sl === 'stats' ? '전적 상세' : '지갑', ic = sl === 'stats' ? '📊' : '🪙';
      var mine2 = items.filter(function (x) { return x.k === sl; }), cur2 = mine2.find(function (x) { return x.id === eq[sl]; });
      h += '<div class="cs-hero"><h4>' + ic + ' 지금 내 ' + nm + ' <small>' + (cur2 ? esc(cur2.sn) + ' 치장 중' : '치장 없음') + '</small></h4><div style="display:flex;flex-wrap:wrap;gap:10px">' + tallMock(sl, cur2 && cur2.c, cur2 && cur2.n) + '</div>' +
        (cur2 ? '<div style="display:flex;gap:6px"><button class="cs-b sm" data-a="off">치장 해제</button></div>' : '') + '</div>';
      h += mine2.length ? '<div class="cs-grid">' + mine2.map(function (x, i) {
        var on = x.id === eq[sl];
        return '<div class="cs-it' + (on ? ' eq' : '') + '" style="animation-delay:' + Math.min(i * 40, 400) + 'ms"><div class="ph">' + bgHtml(x.c, x.n, 60) + (on ? '<span class="bdg">치장 중</span>' : '') + '</div>' +
          '<div class="bo"><div><b>' + esc(x.sn) + '</b><br><small>' + esc(x.cn) + '</small></div><div class="ac">' +
          (on ? '<button class="cs-b sm" data-a="off">해제</button>' : '<button class="cs-b sm pri" data-a="on" data-id="' + x.id + '">치장하기</button>') + '</div></div></div>';
      }).join('') + '</div>' : '<div class="cs-empty"><b>' + ic + '</b>아직 모은 ' + nm + ' 치장이 없어요<br>상점의 <b style="display:inline;font-size:inherit">' + (sl === 'stats' ? '전적 상세 치장 - 챔피언 배경' : '지갑 치장 - 챔피언 배경') + '</b>으로 꾸며 보세요</div>';
    }
    ov.querySelector('.cs-bd').innerHTML = h;
    ov.querySelector('.cs-tabs').onclick = function (e) { var b = e.target.closest('.cs-tab'); if (!b) return; B.tab = b.getAttribute('data-t'); drawInv(); };
    ov.querySelector('.cs-bd').onclick = async function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a'), id = b.getAttribute('data-id');
      if (a === 'y') return editY(id);
      b.disabled = true;
      try {
        var sl0 = B.tab, j = await post(B.cid, { op: 'cosm-equip', slot: sl0, id: a === 'on' ? id : null });
        var up = {}; up[sl0] = j.eq || null; B.d.eq = Object.assign({}, B.d.eq, up); toast(a === 'on' ? '✨ ' + SNM[sl0] + '에 치장했어요' : '치장을 해제했어요'); drawInv();
        var xi = j.eq ? (B.d.items || []).find(function (v) { return v.id === j.eq; }) : null;
        if (sl0 === 'wallet' && window.ptWalletCosm) window.ptWalletCosm(xi ? { c: xi.c, n: xi.n } : null);
        if (sl0 === 'stats' && window.ptStatsCosmBust) window.ptStatsCosmBust();
      } catch (er) { b.disabled = false; toast(er.message); }
    };
  }
  function editY(id) {
    var x = (B.d.items || []).find(function (v) { return v.id === id; }); if (!x) return;
    var y = x.y || 0;
    var ov = shell('cs-y', '↕ 위치 바꾸기', esc(x.sn) + ' · ' + esc(x.cn), '<div id="cs-ed"></div>', '<span class="sp"></span><button class="cs-b" id="cs-yc">취소</button><button class="cs-b pri" id="cs-ys">저장</button>');
    ov.style.zIndex = 9950;
    posEditor(ov.querySelector('#cs-ed'), x.c, x.n, y, function (v) { y = v; });
    ov.querySelector('#cs-yc').onclick = function () { ov.remove(); };
    ov.querySelector('#cs-ys').onclick = async function () {
      this.disabled = true;
      try { var j = await post(B.cid, { op: 'cosm-y', id: id, y: y }); x.y = j.y; ov.remove(); toast('위치를 저장했어요'); drawInv(); }
      catch (e) { this.disabled = false; toast(e.message); }
    };
  }
  // stats 를 열 때 미리 불러두기
  try { ptDD(); } catch (e) {}
})();
