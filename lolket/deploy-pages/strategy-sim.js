/* ══ 🗺️ 전략 시뮬레이터 (stats 페이지 탭) ══
 *  소환사의 협곡 미니맵 위에 아군 · 상대 말 10개를 자유롭게 놓고, 챔피언 · 크기(강함/약함) · 생존,
 *  포탑 · 억제기 상태, 블루/레드 와드, 전장의 안개 시점, 오브젝트 상황, 화살표 · 펜 · 글자 메모를 그려요.
 *  한 전략 안에 장면을 여러 개 만들어 순서대로 넘기면 말이 움직이는 모션으로 보여줘요.
 *  저장은 이 브라우저(localStorage)에만 해요 · 디스코드 화면 공유로 보여주는 용도
 */
(function () {
  'use strict';
  var U = 14870;                                   // 협곡 좌표 범위 (0 ~ 14870)
  var P = function (x, y) { return [x / U * 1000, (1 - y / U) * 1000]; };   // 지도 좌표 → 화면(0~1000)
  var LANES = ['top', 'jg', 'mid', 'bot', 'sup'], LKO = { top: '탑', jg: '정글', mid: '미드', bot: '원딜', sup: '서폿' };
  var TEAM = { b: { ko: '블루', col: '#3BA4FF', dark: '#0E3A66' }, r: { ko: '레드', col: '#FF4E5E', dark: '#661820' } };
  var LS_KEY = 'roonging_strat_v1';
  var SG_CSS = "#strategy-view{padding:1rem;font-family:'IBM Plex Sans KR',sans-serif}\n.sg{display:flex;flex-direction:column;gap:10px;color:#E8EDF3}\n.sg-top{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap}\n.sg-title b{display:block;font-size:17px;letter-spacing:.5px;color:#FFD54A}\n.sg-title span{font-size:11.5px;color:#8B95A3}\n.sg-strat{display:flex;gap:6px;align-items:center;flex-wrap:wrap}\n.sg-strat select,.sg select{background:#111A24;color:#E8EDF3;border:1px solid rgba(255,255,255,.12);border-radius:6px;height:30px;padding:0 8px;font-family:inherit;font-size:12px}\n.sg-strat select{min-width:200px}\n.sg-b{height:30px;padding:0 11px;border-radius:6px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:#C9D1DC;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;transition:background .15s,border-color .15s;white-space:nowrap}\n.sg-b:hover:not(:disabled){background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.25)}\n.sg-b:disabled{opacity:.35;cursor:default}\n.sg-b.dn{color:#FF8A8A}.sg-b.pl{background:linear-gradient(135deg,#FFD54A,#F0A030);color:#1A1205;border:0}\n.sg-body{display:grid;grid-template-columns:74px minmax(0,1fr) 300px;gap:10px;align-items:start}\n.sg-tools{display:flex;flex-direction:column;gap:4px;position:sticky;top:8px}\n.sg-tool{display:flex;flex-direction:column;align-items:center;gap:1px;padding:7px 2px;border-radius:8px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.03);color:#C9D1DC;cursor:pointer;font-family:inherit;transition:all .15s}\n.sg-tool span{font-size:17px;line-height:1.1;font-weight:900}\n.sg-tool small{font-size:9.5px;font-weight:700;color:#8B95A3}\n.sg-tool:hover{background:rgba(255,255,255,.08)}\n.sg-tool.on{background:rgba(255,213,74,.14);border-color:#FFD54A;box-shadow:0 0 0 1px #FFD54A inset}.sg-tool.on small{color:#FFD54A}\n.sg-cols{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px 2px}\n.sg-col{width:100%;aspect-ratio:1;border-radius:50%;border:2px solid rgba(0,0,0,.5);cursor:pointer}\n.sg-col.on{outline:2px solid #fff;outline-offset:1px}\n.sg-tsep{height:1px;background:rgba(255,255,255,.08);margin:4px 0}\n.sg-stage-w{display:flex;flex-direction:column;gap:8px;min-width:0}\n.sg-scenes{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center}\n.sg-sc-l,.sg-sc-r{display:flex;gap:4px;flex-wrap:wrap;align-items:center}\n.sg-sc{height:30px;padding:0 10px;border-radius:15px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);color:#A6B0BD;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:6px}\n.sg-sc b{display:inline-grid;place-items:center;width:18px;height:18px;border-radius:50%;background:rgba(255,255,255,.08);font-size:10.5px}\n.sg-sc.on{background:rgba(255,213,74,.14);border-color:#FFD54A;color:#FFE38A}.sg-sc.on b{background:#FFD54A;color:#1A1205}\n.sg-sc.add{border-style:dashed;color:#8B95A3}\n.sg-stage{position:relative;width:min(100%,calc(100vh - 150px));min-width:min(100%,520px);aspect-ratio:1/1;margin:0 auto;border-radius:12px;overflow:hidden;background:#05080C;border:1px solid rgba(255,255,255,.08);box-shadow:0 10px 40px rgba(0,0,0,.45);user-select:none;-webkit-user-select:none}\n.sg-stage:fullscreen{max-height:none;border-radius:0;aspect-ratio:auto;background:#000}\n.sg-map,#sg-fog,#sg-svg{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}\n.sg-map{filter:saturate(.85) brightness(.78) contrast(1.08);pointer-events:none}\n#sg-fog{pointer-events:none;transition:opacity .2s}\n#sg-svg{touch-action:none;cursor:default}\n#sg-svg[data-tool=\"ward-b\"],#sg-svg[data-tool=\"ward-r\"],#sg-svg[data-tool=\"ctrl-b\"],#sg-svg[data-tool=\"ctrl-r\"],#sg-svg[data-tool=\"arrow\"],#sg-svg[data-tool=\"pen\"]{cursor:crosshair}\n#sg-svg[data-tool=\"text\"]{cursor:text}#sg-svg[data-tool=\"erase\"]{cursor:cell}\n#sg-svg[data-tool=\"move\"] .sg-pi{cursor:grab}\n#sg-svg[data-tool=\"move\"] .sg-st,#sg-svg[data-tool=\"move\"] .sg-camp,#sg-svg[data-tool=\"move\"] .sg-ob-m{cursor:pointer}\n#sg-svg[data-tool=\"erase\"] .sg-dw:hover,#sg-svg[data-tool=\"erase\"] .sg-wd:hover{opacity:.4}\n.sg-pi{transition:filter .2s}\n.sg-pi.dead{opacity:.8}\n.sg-pi .sg-aura{animation:sgAura 1.6s ease-in-out infinite;transform-origin:center}\n@keyframes sgAura{0%,100%{opacity:.9;stroke-width:3}50%{opacity:.25;stroke-width:8}}\n.sg-selr{animation:sgSpin 6s linear infinite}\n@keyframes sgSpin{to{transform:rotate(360deg)}}\n.sg-pl{fill:#fff;font-weight:900;text-anchor:middle;font-family:'IBM Plex Sans KR',sans-serif}\n.sg-rb{fill:#fff;font-size:11px;font-weight:900;text-anchor:middle;font-family:'IBM Plex Sans KR',sans-serif}\n.sg-dead{fill:#FF4E5E;font-weight:900;text-anchor:middle;stroke:#000;stroke-width:2;paint-order:stroke}\n.sg-nm{fill:#fff;font-size:15px;font-weight:800;text-anchor:middle;stroke:#000;stroke-width:4;paint-order:stroke;font-family:'IBM Plex Sans KR',sans-serif}\n.sg-sg{fill:#5BE38B;font-size:16px;text-anchor:middle;stroke:#000;stroke-width:3;paint-order:stroke}\n.sg-wk{fill:#8FA3B8;font-size:13px;text-anchor:middle;stroke:#000;stroke-width:3;paint-order:stroke}\n.sg-x{fill:#FF6B6B;font-size:16px;font-weight:900;text-anchor:middle;pointer-events:none}.sg-x.big{font-size:24px}\n.sg-cl{fill:#C9D1DC;font-size:11px;font-weight:700;text-anchor:middle;stroke:#000;stroke-width:3;paint-order:stroke;font-family:'IBM Plex Sans KR',sans-serif;pointer-events:none}\n.sg-camp.off text{fill:#666}\n.sg-oi{font-size:24px;text-anchor:middle}.sg-oi.sm{font-size:16px}\n.sg-ol{font-size:13px;font-weight:800;text-anchor:middle;stroke:#000;stroke-width:4;paint-order:stroke;font-family:'IBM Plex Sans KR',sans-serif}\n.sg-pulse{animation:sgPulse 1.1s ease-out infinite;transform-box:fill-box;transform-origin:center}\n@keyframes sgPulse{from{opacity:1;transform:scale(.6)}to{opacity:0;transform:scale(1.35)}}\n.sg-tx{font-size:26px;font-weight:900;stroke:#000;stroke-width:5;paint-order:stroke;font-family:'IBM Plex Sans KR',sans-serif;text-anchor:middle;dominant-baseline:middle}\n#sg-svg[data-tool=\"move\"] .sg-dw text{cursor:move}\n#sg-txt input{position:absolute;transform:translateX(-50%);min-width:180px;height:36px;padding:0 10px;border-radius:6px;border:2px solid #FFD54A;background:rgba(5,8,12,.92);font-family:'IBM Plex Sans KR',sans-serif;font-size:16px;font-weight:800;text-align:center;outline:none;z-index:5}\n.sg-hud{position:absolute;left:10px;right:10px;top:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;pointer-events:none}\n.sg-hs{display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:10px;background:rgba(5,8,12,.72);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.08);font-size:13px;font-weight:700;flex-wrap:wrap}\n.sg-hs.b{border-left:3px solid #3BA4FF}.sg-hs.r{border-right:3px solid #FF4E5E;flex-direction:row-reverse}\n.sg-hs .drs i{font-style:normal;display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:color-mix(in srgb,var(--c) 30%,#0B1118);border:1px solid var(--c);margin:0 1px;font-size:12px}\n.sg-hs em{font-style:normal;color:#6B7684;font-size:11.5px}\n.sg-hs .bf{padding:2px 7px;border-radius:5px;font-size:11.5px}.sg-hs .bf.baron{background:rgba(176,107,255,.25);color:#D6B4FF}.sg-hs .bf.elder{background:rgba(232,226,255,.18);color:#F0ECFF}\n.sg-hc{text-align:center;padding:6px 14px;border-radius:10px;background:rgba(5,8,12,.72);backdrop-filter:blur(6px);border:1px solid rgba(255,213,74,.3)}\n.sg-hc b{display:block;font-size:14px;color:#FFD54A}.sg-hc small{font-size:10.5px;color:#8B95A3}\n#sg-toast{position:absolute;left:50%;bottom:16px;transform:translate(-50%,20px);opacity:0;padding:8px 14px;border-radius:8px;background:rgba(5,8,12,.9);border:1px solid rgba(255,213,74,.4);font-size:12.5px;font-weight:700;transition:all .25s;pointer-events:none;white-space:nowrap}\n#sg-toast.on{opacity:1;transform:translate(-50%,0)}\n.sg-note textarea{width:100%;box-sizing:border-box;resize:vertical;background:#0D141C;border:1px solid rgba(255,255,255,.1);border-radius:8px;color:#F0E6D3;padding:10px 12px;font-family:inherit;font-size:15px;font-weight:600;line-height:1.5}\n.sg-stage:fullscreen ~ .sg-note{display:none}\n.sg-side{display:flex;flex-direction:column;gap:8px;max-height:calc(100vh - 120px);overflow-y:auto;padding-right:2px}\n.sg-card{padding:10px 12px;border-radius:10px;background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.07);display:flex;flex-direction:column;gap:6px}\n.sg-ch{font-size:12.5px;font-weight:800}\n.sg-hint{font-size:10.5px;color:#7A8594;line-height:1.5}\n.sg-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px}\n.sg-seg button{height:30px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:transparent;color:#A6B0BD;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer}\n.sg-seg button.on{background:rgba(255,213,74,.14);border-color:#FFD54A;color:#FFE38A}\n.sg-pc{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:8px;cursor:pointer;border:1px solid transparent;transition:background .15s}\n.sg-pc:hover{background:rgba(255,255,255,.04)}\n.sg-pc.on{background:rgba(255,213,74,.08);border-color:rgba(255,213,74,.4)}\n.sg-pc-i{width:38px;height:38px;border-radius:50%;border:2px solid var(--c);background:#0B1118;padding:0;overflow:hidden;cursor:pointer;flex-shrink:0;display:grid;place-items:center}\n.sg-pc-i img{width:100%;height:100%;object-fit:cover}\n.sg-pc-i span{font-size:11px;font-weight:800;color:#C9D1DC}\n.sg-pc.dead .sg-pc-i img{filter:grayscale(1);opacity:.5}\n.sg-pc-m{flex:1;min-width:0}\n.sg-pc-m b{display:block;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.sg-sz{display:flex;align-items:center;gap:6px}\n.sg-sz input{flex:1;min-width:0;accent-color:#FFD54A;height:16px}\n.sg-sz em{font-style:normal;font-size:10px;color:#8B95A3;width:46px;text-align:right}\n.sg-pc-d{width:30px;height:30px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:transparent;cursor:pointer;font-size:14px}\n.sg-pc-d.on{background:rgba(255,78,94,.15);border-color:rgba(255,78,94,.5)}\n.sg-ob{display:flex;align-items:center;gap:5px;flex-wrap:wrap}\n.sg-ob span{font-size:11.5px;color:#A6B0BD;width:100%;font-weight:700}\n.sg-ob select{flex:1;min-width:0}\n.sg-soul{display:flex;flex-direction:column;gap:3px}\n.sg-soul>span{font-size:11.5px;font-weight:800}\n.sg-soul>div{display:flex;gap:4px;align-items:center;flex-wrap:wrap}\n.sg-soul select{width:52px}\n.sg-soul em{font-style:normal;font-size:11px;color:#FFD54A;font-weight:800}\n.sg-dr{width:28px;height:28px;border-radius:50%;border:1px solid var(--c);background:color-mix(in srgb,var(--c) 25%,#0B1118);cursor:pointer;font-size:14px}\n.sg-tw{display:flex;gap:4px;flex-wrap:wrap}\n.sg-chk{display:flex;align-items:center;gap:6px;font-size:12px;color:#A6B0BD;cursor:pointer}\n.sg-pick{position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:20px}\n.sg-pick.on{display:flex}\n.sg-pick-b{width:min(760px,100%);max-height:80vh;display:flex;flex-direction:column;background:#0D141C;border:1px solid rgba(255,255,255,.1);border-radius:12px;overflow:hidden}\n.sg-pick-h{display:flex;gap:6px;align-items:center;padding:12px;border-bottom:1px solid rgba(255,255,255,.08)}\n.sg-pick-h b{font-size:14px;white-space:nowrap}\n.sg-pick-h input{flex:1;min-width:0;height:32px;padding:0 10px;border-radius:6px;border:1px solid rgba(255,255,255,.12);background:#111A24;color:#E8EDF3;font-family:inherit;font-size:13px}\n.sg-pick-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:6px;padding:12px;overflow-y:auto}\n.sg-ch-i{display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px;border-radius:8px;border:1px solid transparent;background:transparent;color:#C9D1DC;cursor:pointer;font-family:inherit}\n.sg-ch-i:hover{background:rgba(255,213,74,.1);border-color:rgba(255,213,74,.4)}\n.sg-ch-i img{width:48px;height:48px;border-radius:8px}\n.sg-ch-i span{font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:64px}\n@media (max-width:1100px){.sg-body{grid-template-columns:64px minmax(0,1fr)}.sg-side{grid-column:1/-1;max-height:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}}\n@media (max-width:640px){#strategy-view{padding:.5rem}.sg-body{grid-template-columns:1fr}.sg-tools{position:static;flex-direction:row;flex-wrap:wrap}.sg-tool{flex:1 0 54px}.sg-cols{grid-template-columns:repeat(6,1fr);width:100%}.sg-tsep{display:none}.sg-hs{font-size:11px;padding:4px 8px}.sg-hc{display:none}}\n";

  // ── 구조물: 포탑 · 억제기 · 넥서스 ──
  var STRUCT = [
    ['b_t_top1', 'b', 'tw', '탑 1차', 981, 10441], ['b_t_top2', 'b', 'tw', '탑 2차', 1512, 6699], ['b_t_top3', 'b', 'tw', '탑 3차', 1169, 4287],
    ['b_t_mid1', 'b', 'tw', '미드 1차', 5846, 6396], ['b_t_mid2', 'b', 'tw', '미드 2차', 5048, 4812], ['b_t_mid3', 'b', 'tw', '미드 3차', 3651, 3696],
    ['b_t_bot1', 'b', 'tw', '봇 1차', 10504, 1029], ['b_t_bot2', 'b', 'tw', '봇 2차', 6919, 1483], ['b_t_bot3', 'b', 'tw', '봇 3차', 4281, 1253],
    ['b_t_nx1', 'b', 'tw', '쌍둥이 (위)', 1748, 2270], ['b_t_nx2', 'b', 'tw', '쌍둥이 (아래)', 2177, 1807],
    ['b_i_top', 'b', 'in', '탑 억제기', 1171, 3571], ['b_i_mid', 'b', 'in', '미드 억제기', 3203, 3208], ['b_i_bot', 'b', 'in', '봇 억제기', 3452, 1236],
    ['b_nx', 'b', 'nx', '넥서스', 1551, 1659],
    ['r_t_top1', 'r', 'tw', '탑 1차', 4318, 13875], ['r_t_top2', 'r', 'tw', '탑 2차', 7943, 13411], ['r_t_top3', 'r', 'tw', '탑 3차', 10481, 13650],
    ['r_t_mid1', 'r', 'tw', '미드 1차', 8955, 8510], ['r_t_mid2', 'r', 'tw', '미드 2차', 9767, 10113], ['r_t_mid3', 'r', 'tw', '미드 3차', 11134, 11207],
    ['r_t_bot1', 'r', 'tw', '봇 1차', 13866, 4505], ['r_t_bot2', 'r', 'tw', '봇 2차', 13327, 8226], ['r_t_bot3', 'r', 'tw', '봇 3차', 13624, 10572],
    ['r_t_nx1', 'r', 'tw', '쌍둥이 (위)', 12611, 13084], ['r_t_nx2', 'r', 'tw', '쌍둥이 (아래)', 13052, 12612],
    ['r_i_top', 'r', 'in', '탑 억제기', 11261, 13676], ['r_i_mid', 'r', 'in', '미드 억제기', 11598, 11667], ['r_i_bot', 'r', 'in', '봇 억제기', 13604, 11316],
    ['r_nx', 'r', 'nx', '넥서스', 13286, 12971]
  ].map(function (a) { var p = P(a[4], a[5]); return { id: a[0], team: a[1], kind: a[2], name: a[3], x: p[0], y: p[1] }; });
  var SMAP = {}; STRUCT.forEach(function (s) { SMAP[s.id] = s; });

  // ── 오브젝트 ──
  var DRAG = { fire: ['화염', '🔥', '#FF7A3D'], ocean: ['바다', '🌊', '#3DB8FF'], cloud: ['바람', '🌪️', '#BFE3F2'], mountain: ['대지', '⛰️', '#C49A6C'], hextech: ['마법공학', '⚡', '#6FE3E3'], chemtech: ['화학공학', '🧪', '#9BE05A'], elder: ['장로', '🐉', '#E8E2FF'] };
  var OBJ = {
    dragon: { name: '드래곤', pos: P(9866, 4414) },
    baron: { name: '바론', pos: P(5007, 10471) },
    atakhan: { name: '아타칸', pos: P(5900, 9300) }
  };
  var CAMPS = [
    ['b_blue', 'b', '블루', 3821, 8101, '#4AA8FF'], ['b_red', 'b', '레드', 7765, 4108, '#FF6A4A'],
    ['r_blue', 'r', '블루', 11031, 6990, '#4AA8FF'], ['r_red', 'r', '레드', 7101, 10900, '#FF6A4A'],
    ['sc_top', '', '바위게', 4400, 9700, '#9FE3B0'], ['sc_bot', '', '바위게', 10500, 5100, '#9FE3B0']
  ].map(function (a) { var p = P(a[3], a[4]); return { id: a[0], team: a[1], name: a[2], x: p[0], y: p[1], col: a[5] }; });

  // ── 시야 반경 (화면 단위) ──
  var VR = { champ: 1200 / U * 1000, ward: 900 / U * 1000, ctrl: 900 / U * 1000, tw: 1095 / U * 1000, nx: 1700 / U * 1000 };

  // ── 기본 장면 ──
  function defPieces() {
    var o = {}, pos = {
      b_top: P(1500, 9800), b_jg: P(3700, 7600), b_mid: P(6100, 6200), b_bot: P(9800, 1500), b_sup: P(10300, 1900),
      r_top: P(4800, 13400), r_jg: P(11200, 7300), r_mid: P(8700, 8700), r_bot: P(13400, 5100), r_sup: P(13000, 4700)
    };
    ['b', 'r'].forEach(function (t) { LANES.forEach(function (l) { var k = t + '_' + l; o[k] = { x: pos[k][0], y: pos[k][1], champ: '', size: 1, dead: false }; }); });
    return o;
  }
  function defScene(name) {
    var tw = {}; STRUCT.forEach(function (s) { tw[s.id] = true; });
    var camps = {}; CAMPS.forEach(function (c) { camps[c.id] = true; });
    return {
      name: name || '장면 1', pieces: defPieces(), towers: tw, camps: camps, wards: [], draw: [],
      obj: { dragon: { st: 'alive', kind: 'fire' }, baron: { st: 'none' }, herald: { st: 'grubs' }, atakhan: { st: 'none' } },
      souls: { b: [], r: [] }, buff: { baron: '', elder: '' }, note: ''
    };
  }
  function defStrat(name) { return { id: 's' + Date.now().toString(36), name: name || '새 전략', at: Date.now(), scenes: [defScene('장면 1')] }; }

  // ── 상태 ──
  var ST = { list: [], cur: null, si: 0, tool: 'move', color: '#FFD54A', fog: 'none', sel: null, champs: null, ver: '', undo: [], redo: [], anim: null, drag: null, showName: true, el: null, inited: false };
  function scene() { return ST.cur.scenes[ST.si]; }
  function load() {
    try { var j = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (j && Array.isArray(j.list)) { ST.list = j.list; ST.fog = j.fog || 'none'; } } catch (e) {}
    if (!ST.list.length) ST.list = [defStrat('첫 전략')];
    var last = null; try { last = localStorage.getItem(LS_KEY + '_cur'); } catch (e) {}
    ST.cur = ST.list.find(function (s) { return s.id === last; }) || ST.list[0]; ST.si = 0;
  }
  var _svT = 0;
  function save() {
    clearTimeout(_svT);
    _svT = setTimeout(function () {
      ST.cur.at = Date.now();
      try { localStorage.setItem(LS_KEY, JSON.stringify({ list: ST.list, fog: ST.fog })); localStorage.setItem(LS_KEY + '_cur', ST.cur.id); }
      catch (e) { toastS('저장 공간이 부족해요 · 안 쓰는 전략을 지워 주세요'); }
    }, 300);
  }
  function snap() { ST.undo.push(JSON.stringify(ST.cur.scenes)); if (ST.undo.length > 60) ST.undo.shift(); ST.redo = []; }
  function undo() { if (!ST.undo.length) return; ST.redo.push(JSON.stringify(ST.cur.scenes)); ST.cur.scenes = JSON.parse(ST.undo.pop()); ST.si = Math.min(ST.si, ST.cur.scenes.length - 1); ST.sel = null; save(); renderAll(); }
  function redo() { if (!ST.redo.length) return; ST.undo.push(JSON.stringify(ST.cur.scenes)); ST.cur.scenes = JSON.parse(ST.redo.pop()); ST.si = Math.min(ST.si, ST.cur.scenes.length - 1); ST.sel = null; save(); renderAll(); }

  // ── 챔피언 데이터 ──
  function ver() { return ST.ver || (typeof DD_VER !== 'undefined' ? DD_VER : '16.1.1'); }
  function icon(id) { return 'https://ddragon.leagueoflegends.com/cdn/' + ver() + '/img/champion/' + encodeURIComponent(id) + '.png'; }
  async function loadChamps() {
    if (ST.champs) return ST.champs;
    try {
      var vs = await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json(); if (vs && vs[0]) ST.ver = vs[0];
      var cj = await (await fetch('https://ddragon.leagueoflegends.com/cdn/' + ver() + '/data/ko_KR/champion.json')).json();
      ST.champs = Object.keys(cj.data).map(function (k) { return { id: k, name: cj.data[k].name }; }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    } catch (e) { ST.champs = []; }
    return ST.champs;
  }
  function champName(id) { var c = ST.champs && ST.champs.find(function (x) { return x.id === id; }); return c ? c.name : id; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toastS(m) { var t = document.getElementById('sg-toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 2200); }

  // ── 시야 계산 ──
  function visionOf(sc, team, pieces) {
    var v = [];
    Object.keys(pieces).forEach(function (k) { var p = pieces[k]; if (k[0] === team && !p.dead) v.push([p.x, p.y, VR.champ * Math.max(0.8, Math.min(1.25, p.size))]); });
    sc.wards.forEach(function (w) { if (w.team === team) v.push([w.x, w.y, w.type === 'ctrl' ? VR.ctrl : VR.ward]); });
    STRUCT.forEach(function (s) { if (s.team === team && sc.towers[s.id] && s.kind !== 'in') v.push([s.x, s.y, s.kind === 'nx' ? VR.nx : VR.tw]); });
    // 우물(소환 지점)은 항상 보여요
    var f = team === 'b' ? P(400, 400) : P(14400, 14400); v.push([f[0], f[1], 140]);
    return v;
  }
  function seen(v, x, y) { for (var i = 0; i < v.length; i++) { var dx = v[i][0] - x, dy = v[i][1] - y; if (dx * dx + dy * dy <= v[i][2] * v[i][2]) return true; } return false; }
  // 지금 시점에서 이 말/와드가 보이나요?
  function visibleTo(fog, vis, team, x, y) {
    if (fog === 'none' || fog === 'both') return true;
    if (team === fog) return true;
    return seen(vis[fog], x, y);
  }

  // ── 화면 틀 ──
  function shell() {
    return '<div class="sg">' +
      '<div class="sg-top">' +
        '<div class="sg-title"><b>🗺️ 전략 시뮬레이터</b><span>말을 끌어다 놓고, 장면을 넘기며 상황을 설명해요 · 이 브라우저에만 저장돼요</span></div>' +
        '<div class="sg-strat"><select id="sg-strats" onchange="sgOpen(this.value)"></select>' +
          '<button class="sg-b" onclick="sgNew()" title="새 전략">＋ 새 전략</button><button class="sg-b" onclick="sgRename()">이름</button><button class="sg-b" onclick="sgCopyStrat()">복제</button><button class="sg-b dn" onclick="sgDelStrat()">삭제</button></div>' +
      '</div>' +
      '<div class="sg-body">' +
        '<div class="sg-tools" id="sg-tools"></div>' +
        '<div class="sg-stage-w"><div class="sg-scenes" id="sg-scenes"></div>' +
          '<div class="sg-stage" id="sg-stage"><img class="sg-map" id="sg-map" alt="" draggable="false"><canvas id="sg-fog" width="1000" height="1000"></canvas>' +
            '<svg id="sg-svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet"></svg><div id="sg-txt"></div>' +
            '<div class="sg-hud" id="sg-hud"></div><div id="sg-toast"></div></div>' +
          '<div class="sg-note"><textarea id="sg-note" rows="2" placeholder="이 장면 설명 (방송 화면 아래에 크게 보여요)" oninput="sgNote(this.value)"></textarea></div>' +
        '</div>' +
        '<div class="sg-side" id="sg-side"></div>' +
      '</div>' +
      '<div class="sg-pick" id="sg-pick" onclick="if(event.target===this)sgPickClose()"><div class="sg-pick-b"><div class="sg-pick-h"><b id="sg-pick-t">챔피언 고르기</b><input id="sg-pick-q" placeholder="챔피언 이름 검색" oninput="sgPickFilter()"><button class="sg-b" onclick="sgPickSet(\'\')">비우기</button><button class="sg-b" onclick="sgPickClose()">닫기</button></div><div class="sg-pick-g" id="sg-pick-g"></div></div></div>' +
    '</div>';
  }

  // ── 도구 ──
  var TOOLS = [
    ['move', '🖐️', '이동', '말 · 와드를 끌어서 옮겨요 · 포탑/오브젝트를 누르면 상태가 바뀌어요'],
    ['ward-b', '🔵', '블루 와드', '누른 곳에 블루팀 와드'], ['ward-r', '🔴', '레드 와드', '누른 곳에 레드팀 와드'],
    ['ctrl-b', '🟦', '블루 제어', '블루팀 제어 와드'], ['ctrl-r', '🟥', '레드 제어', '레드팀 제어 와드'],
    ['arrow', '➜', '화살표', '끌어서 이동 경로를 그려요'], ['pen', '✏️', '펜', '자유롭게 그려요'], ['text', 'T', '글자', '누른 곳에 글자 메모'],
    ['erase', '🧽', '지우개', '와드 · 그림 · 글자를 눌러서 지워요']
  ];
  var COLORS = ['#FFD54A', '#FFFFFF', '#3BA4FF', '#FF4E5E', '#5BE38B', '#C98BFF'];
  function toolsHtml() {
    return TOOLS.map(function (t) { return '<button class="sg-tool' + (ST.tool === t[0] ? ' on' : '') + '" onclick="sgTool(\'' + t[0] + '\')" title="' + esc(t[3]) + '"><span>' + t[1] + '</span><small>' + t[2] + '</small></button>'; }).join('') +
      '<div class="sg-cols">' + COLORS.map(function (c) { return '<button class="sg-col' + (ST.color === c ? ' on' : '') + '" style="background:' + c + '" onclick="sgColor(\'' + c + '\')" title="그리기 색"></button>'; }).join('') + '</div>' +
      '<div class="sg-tsep"></div>' +
      '<button class="sg-tool" onclick="sgUndo()" title="되돌리기 (Ctrl+Z)"><span>↶</span><small>되돌리기</small></button>' +
      '<button class="sg-tool" onclick="sgRedo()" title="다시 하기 (Ctrl+Y)"><span>↷</span><small>다시</small></button>' +
      '<button class="sg-tool" onclick="sgClearDraw()" title="이 장면의 그림 · 글자 모두 지우기"><span>🗑️</span><small>그림 지움</small></button>' +
      '<button class="sg-tool" onclick="sgClearWards()" title="이 장면의 와드 모두 지우기"><span>🚫</span><small>와드 지움</small></button>' +
      '<button class="sg-tool" onclick="sgFull()" title="방송용 전체 화면"><span>⛶</span><small>전체 화면</small></button>';
  }

  // ── 장면 줄 ──
  function scenesHtml() {
    var n = ST.cur.scenes.length;
    return '<div class="sg-sc-l">' + ST.cur.scenes.map(function (s, i) {
      return '<button class="sg-sc' + (i === ST.si ? ' on' : '') + '" onclick="sgGo(' + i + ',true)" ondblclick="sgSceneRename(' + i + ')" title="두 번 누르면 이름 바꾸기"><b>' + (i + 1) + '</b>' + esc(s.name) + '</button>';
    }).join('') + '<button class="sg-sc add" onclick="sgSceneAdd()" title="지금 장면을 복사해서 다음 장면으로">＋ 장면</button></div>' +
      '<div class="sg-sc-r"><button class="sg-b" onclick="sgGo(' + (ST.si - 1) + ',true)"' + (ST.si ? '' : ' disabled') + '>◀ 이전</button>' +
      '<button class="sg-b pl" onclick="sgPlay()">' + (ST.playing ? '■ 멈춤' : '▶ 처음부터 재생') + '</button>' +
      '<button class="sg-b" onclick="sgGo(' + (ST.si + 1) + ',true)"' + (ST.si < n - 1 ? '' : ' disabled') + '>다음 ▶</button>' +
      '<button class="sg-b" onclick="sgSceneMove(-1)" title="앞으로"' + (ST.si ? '' : ' disabled') + '>⇤</button><button class="sg-b" onclick="sgSceneMove(1)" title="뒤로"' + (ST.si < n - 1 ? '' : ' disabled') + '>⇥</button>' +
      '<button class="sg-b dn" onclick="sgSceneDel()"' + (n > 1 ? '' : ' disabled') + '>장면 삭제</button></div>';
  }

  // ── 오른쪽 패널: 시점 · 말 · 오브젝트 ──
  function sideHtml() {
    var sc = scene(), fogs = [['both', '블루+레드 시점'], ['b', '블루 시점'], ['r', '레드 시점'], ['none', '안개 없애기']];
    var h = '<div class="sg-card"><div class="sg-ch">👁️ 전장의 안개</div><div class="sg-seg">' + fogs.map(function (f) { return '<button class="' + (ST.fog === f[0] ? 'on' : '') + '" onclick="sgFog(\'' + f[0] + '\')">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<div class="sg-hint">' + (ST.fog === 'b' || ST.fog === 'r' ? TEAM[ST.fog].ko + '팀이 못 보는 곳은 어둡고, 그 안의 상대 말 · 와드는 숨겨져요' : ST.fog === 'both' ? '두 팀 모두 못 보는 곳만 어두워져요' : '안개 없이 전부 보여요') + '</div></div>';
    ['b', 'r'].forEach(function (t) {
      h += '<div class="sg-card"><div class="sg-ch" style="color:' + TEAM[t].col + '">' + (t === 'b' ? '🔵 블루팀 (아군)' : '🔴 레드팀 (상대)') + '</div>' + LANES.map(function (l) {
        var k = t + '_' + l, p = sc.pieces[k], on = ST.sel === k;
        return '<div class="sg-pc' + (on ? ' on' : '') + (p.dead ? ' dead' : '') + '" onclick="sgSel(\'' + k + '\')">' +
          '<button class="sg-pc-i" style="--c:' + TEAM[t].col + '" onclick="event.stopPropagation();sgPick(\'' + k + '\')" title="챔피언 고르기">' + (p.champ ? '<img src="' + icon(p.champ) + '" alt="">' : '<span>' + LKO[l] + '</span>') + '</button>' +
          '<div class="sg-pc-m"><b>' + LKO[l] + (p.champ ? ' · ' + esc(champName(p.champ)) : '') + '</b>' +
            '<div class="sg-sz"><input type="range" min="0.5" max="1.8" step="0.05" value="' + p.size + '" oninput="sgSize(\'' + k + '\',this.value)" onclick="event.stopPropagation()" onpointerdown="sgSnap()"><em>' + szLabel(p.size) + '</em></div></div>' +
          '<button class="sg-pc-d' + (p.dead ? ' on' : '') + '" onclick="event.stopPropagation();sgDead(\'' + k + '\')" title="죽음 / 살아남">' + (p.dead ? '💀' : '❤️') + '</button></div>';
      }).join('') + '</div>';
    });
    // 오브젝트
    var o = sc.obj, dk = Object.keys(DRAG);
    var stSel = function (key, opts) { return '<select onchange="sgObj(\'' + key + '\',\'st\',this.value)">' + opts.map(function (x) { return '<option value="' + x[0] + '"' + ((o[key] || {}).st === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select>'; };
    h += '<div class="sg-card"><div class="sg-ch">🐉 오브젝트</div>' +
      '<div class="sg-ob"><span>드래곤</span><select onchange="sgObj(\'dragon\',\'kind\',this.value)">' + dk.map(function (k) { return '<option value="' + k + '"' + (o.dragon.kind === k ? ' selected' : '') + '>' + DRAG[k][1] + ' ' + DRAG[k][0] + '</option>'; }).join('') + '</select>' +
        stSel('dragon', [['alive', '살아 있음'], ['contest', '⚔️ 싸우는 중'], ['b', '블루가 처치'], ['r', '레드가 처치'], ['none', '없음 (리젠 대기)']]) + '</div>' +
      '<div class="sg-ob"><span>공허 유충 / 전령</span><select onchange="sgObj(\'herald\',\'st\',this.value)">' + [['grubs', '🪲 공허 유충'], ['herald', '👁️ 협곡의 전령'], ['contest', '⚔️ 싸우는 중'], ['b', '블루가 처치'], ['r', '레드가 처치'], ['none', '없음']].map(function (x) { return '<option value="' + x[0] + '"' + (o.herald.st === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="sg-ob"><span>바론</span>' + stSel('baron', [['none', '아직 안 나옴'], ['alive', '살아 있음'], ['contest', '⚔️ 싸우는 중'], ['b', '블루가 처치'], ['r', '레드가 처치']]) + '</div>' +
      '<div class="sg-ob"><span>아타칸</span>' + stSel('atakhan', [['none', '아직 안 나옴'], ['alive', '살아 있음'], ['contest', '⚔️ 싸우는 중'], ['b', '블루가 처치'], ['r', '레드가 처치']]) + '</div>' +
      '<div class="sg-ob"><span>버프</span><select onchange="sgBuff(\'baron\',this.value)"><option value="">바론 버프 없음</option><option value="b"' + (sc.buff.baron === 'b' ? ' selected' : '') + '>블루 바론 버프</option><option value="r"' + (sc.buff.baron === 'r' ? ' selected' : '') + '>레드 바론 버프</option></select>' +
        '<select onchange="sgBuff(\'elder\',this.value)"><option value="">장로 버프 없음</option><option value="b"' + (sc.buff.elder === 'b' ? ' selected' : '') + '>블루 장로 버프</option><option value="r"' + (sc.buff.elder === 'r' ? ' selected' : '') + '>레드 장로 버프</option></select></div>' +
      ['b', 'r'].map(function (t) {
        return '<div class="sg-soul"><span style="color:' + TEAM[t].col + '">' + TEAM[t].ko + ' 드래곤</span><div>' + sc.souls[t].map(function (k, i) { return '<button class="sg-dr" style="--c:' + DRAG[k][2] + '" onclick="sgSoulDel(\'' + t + '\',' + i + ')" title="' + DRAG[k][0] + ' (누르면 빼기)">' + DRAG[k][1] + '</button>'; }).join('') +
          (sc.souls[t].length < 4 ? '<select onchange="sgSoulAdd(\'' + t + '\',this.value);this.value=\'\'"><option value="">＋</option>' + dk.filter(function (k) { return k !== 'elder'; }).map(function (k) { return '<option value="' + k + '">' + DRAG[k][1] + ' ' + DRAG[k][0] + '</option>'; }).join('') + '</select>' : '<em>용의 영혼</em>') + '</div></div>';
      }).join('') +
      '<div class="sg-hint">지도에서 포탑 · 억제기 · 정글 캠프를 누르면 파괴 / 복구가 바뀌어요</div>' +
      '<div class="sg-tw"><button class="sg-b" onclick="sgTowersAll(true)">구조물 모두 살리기</button><button class="sg-b" onclick="sgCampsAll()">캠프 모두 살리기</button></div></div>' +
      '<div class="sg-card"><label class="sg-chk"><input type="checkbox"' + (ST.showName ? ' checked' : '') + ' onchange="sgShowName(this.checked)"> 말 아래에 챔피언 이름 보이기</label></div>';
    return h;
  }
  function szLabel(s) { s = +s; return s >= 1.45 ? '매우 강함' : s >= 1.15 ? '강함' : s > 0.86 ? '보통' : s > 0.65 ? '약함' : '매우 약함'; }

  // ── 지도 그리기 ──
  function curPieces() { return ST.anim ? ST.anim.pieces : scene().pieces; }
  function renderMap() {
    var sc = scene(), pieces = curPieces(), svg = document.getElementById('sg-svg'); if (!svg) return;
    var vis = { b: visionOf(sc, 'b', pieces), r: visionOf(sc, 'r', pieces) };
    drawFog(vis);
    var h = '<defs><filter id="sg-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
      '<filter id="sg-gray"><feColorMatrix type="saturate" values="0"/></filter></defs>';
    // 정글 캠프
    CAMPS.forEach(function (c) {
      var on = sc.camps[c.id] !== false;
      h += '<g class="sg-camp' + (on ? '' : ' off') + '" data-camp="' + c.id + '"><circle cx="' + c.x + '" cy="' + c.y + '" r="11" fill="' + (on ? c.col : '#333') + '" fill-opacity="' + (on ? 0.85 : 0.5) + '" stroke="#0B1118" stroke-width="2"/><text x="' + c.x + '" y="' + (c.y + 24) + '" class="sg-cl">' + c.name + '</text></g>';
    });
    // 구조물
    STRUCT.forEach(function (s) {
      var on = sc.towers[s.id] !== false, col = TEAM[s.team].col;
      if (s.kind === 'tw') h += '<g class="sg-st" data-st="' + s.id + '"><rect x="' + (s.x - 11) + '" y="' + (s.y - 11) + '" width="22" height="22" rx="4" transform="rotate(45 ' + s.x + ' ' + s.y + ')" fill="' + (on ? col : '#2A2F38') + '" stroke="' + (on ? '#fff' : '#555') + '" stroke-width="2" ' + (on ? 'filter="url(#sg-glow)"' : '') + '/>' + (on ? '' : '<text x="' + s.x + '" y="' + (s.y + 5) + '" class="sg-x">✕</text>') + '<title>' + TEAM[s.team].ko + ' ' + s.name + ' 포탑</title></g>';
      else if (s.kind === 'in') h += '<g class="sg-st" data-st="' + s.id + '"><circle cx="' + s.x + '" cy="' + s.y + '" r="12" fill="' + (on ? '#1B2330' : '#2A2F38') + '" stroke="' + (on ? col : '#555') + '" stroke-width="4"/>' + (on ? '' : '<text x="' + s.x + '" y="' + (s.y + 5) + '" class="sg-x">✕</text>') + '<title>' + TEAM[s.team].ko + ' ' + s.name + '</title></g>';
      else h += '<g class="sg-st" data-st="' + s.id + '"><polygon points="' + hex(s.x, s.y, 24) + '" fill="' + (on ? TEAM[s.team].dark : '#2A2F38') + '" stroke="' + (on ? col : '#555') + '" stroke-width="4" ' + (on ? 'filter="url(#sg-glow)"' : '') + '/>' + (on ? '' : '<text x="' + s.x + '" y="' + (s.y + 7) + '" class="sg-x big">✕</text>') + '<title>' + TEAM[s.team].ko + ' 넥서스</title></g>';
    });
    // 오브젝트
    h += objSvg('dragon', sc) + objSvg('baron', sc) + objSvg('atakhan', sc);
    // 와드 (시점에 따라 상대 와드는 숨겨요)
    sc.wards.forEach(function (w) {
      var shown = ST.fog === 'none' || ST.fog === 'both' || w.team === ST.fog || seen(vis[ST.fog], w.x, w.y);
      if (!shown) return;
      var col = TEAM[w.team].col, r = VR[w.type === 'ctrl' ? 'ctrl' : 'ward'];
      h += '<g class="sg-wd" data-wd="' + w.id + '"><circle cx="' + w.x + '" cy="' + w.y + '" r="' + r + '" fill="' + col + '" fill-opacity=".06" stroke="' + col + '" stroke-opacity=".35" stroke-dasharray="4 5"/>' +
        (w.type === 'ctrl' ? '<rect x="' + (w.x - 8) + '" y="' + (w.y - 8) + '" width="16" height="16" rx="3" fill="' + col + '" stroke="#fff" stroke-width="2" transform="rotate(45 ' + w.x + ' ' + w.y + ')"/>' : '<path d="M' + w.x + ' ' + (w.y - 11) + 'L' + (w.x + 8) + ' ' + (w.y + 7) + 'L' + (w.x - 8) + ' ' + (w.y + 7) + 'Z" fill="' + col + '" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>') + '</g>';
    });
    // 그림
    sc.draw.forEach(function (d, i) {
      if (d.t === 'arrow') h += '<g class="sg-dw" data-dw="' + i + '">' + arrowSvg(d.p, d.c, 1) + '</g>';
      else if (d.t === 'pen') { var pd = penPath(d.p); h += '<g class="sg-dw" data-dw="' + i + '"><path d="' + pd + '" stroke="#000" stroke-opacity=".4" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="' + pd + '" stroke="' + d.c + '" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>'; }
      else if (d.t === 'text') h += '<g class="sg-dw" data-dw="' + i + '"><text x="' + d.x + '" y="' + d.y + '" class="sg-tx" fill="' + d.c + '">' + esc(d.s) + '</text></g>';
    });
    // 말 (크기 순으로 작은 게 위로 · 선택한 말은 맨 위)
    var keys = Object.keys(pieces).sort(function (a, b) { return (a === ST.sel) - (b === ST.sel) || pieces[b].size - pieces[a].size; });
    keys.forEach(function (k) {
      var p = pieces[k], t = k[0], l = k.slice(2), r = 26 * p.size, col = TEAM[t].col;
      if (!visibleTo(ST.fog, vis, t, p.x, p.y)) return;
      var sel = ST.sel === k, strong = p.size >= 1.15, weak = p.size <= 0.86;
      h += '<g class="sg-pi' + (p.dead ? ' dead' : '') + (strong ? ' strong' : '') + (weak ? ' weak' : '') + '" data-pc="' + k + '" transform="translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ')">' +
        (strong && !p.dead ? '<circle r="' + (r + 9) + '" fill="none" stroke="' + col + '" stroke-width="3" class="sg-aura"/>' : '') +
        (sel ? '<circle r="' + (r + 6) + '" fill="none" stroke="#FFD54A" stroke-width="3" stroke-dasharray="6 4" class="sg-selr"/>' : '') +
        '<circle r="' + (r + 3) + '" fill="' + col + '"/>' +
        '<clipPath id="cp-' + k + '"><circle r="' + r + '"/></clipPath>' +
        (p.champ ? '<image href="' + icon(p.champ) + '" x="' + (-r) + '" y="' + (-r) + '" width="' + (2 * r) + '" height="' + (2 * r) + '" clip-path="url(#cp-' + k + ')"' + (p.dead ? ' filter="url(#sg-gray)" opacity=".55"' : '') + ' preserveAspectRatio="xMidYMid slice"/>'
          : '<circle r="' + r + '" fill="' + TEAM[t].dark + '"/>' + (p.dead ? '' : '<text y="' + (r * 0.32) + '" class="sg-pl" style="font-size:' + (r * 0.8).toFixed(1) + 'px">' + LKO[l] + '</text>')) +
        (p.dead ? '<text y="' + (r * 0.35) + '" class="sg-dead" style="font-size:' + (r * 1.05).toFixed(1) + 'px">✕</text>' : '') +
        '<g transform="translate(' + (r * 0.72).toFixed(1) + ' ' + (-r * 0.72).toFixed(1) + ')"><circle r="10" fill="#0B1118" stroke="' + col + '" stroke-width="2"/><text y="4" class="sg-rb">' + LKO[l][0] + '</text></g>' +
        (ST.showName && p.champ ? '<text y="' + (r + 18) + '" class="sg-nm">' + esc(champName(p.champ)) + '</text>' : '') +
        (weak && !p.dead ? '<text y="' + (-r - 8) + '" class="sg-wk">▼</text>' : strong && !p.dead ? '<text y="' + (-r - 12) + '" class="sg-sg">▲</text>' : '') +
      '</g>';
    });
    // 그리는 중
    if (ST.drag && ST.drag.kind === 'arrow') h += '<g opacity=".85">' + arrowSvg(ST.drag.p, ST.color, 0) + '</g>';
    if (ST.drag && ST.drag.kind === 'pen') h += '<path d="' + penPath(ST.drag.p) + '" stroke="' + ST.color + '" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>';
    svg.innerHTML = h;
    svg.setAttribute('data-tool', ST.tool);
    renderHud();
  }
  // 화살표: 몸통 + 머리(삼각형)를 직접 그려요 · 그림자 포함
  function arrowSvg(a, c, shadow) {
    var dx = a[2] - a[0], dy = a[3] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hl = Math.min(30, L * 0.45), hw = hl * 0.62;
    var bx = a[2] - ux * hl, by = a[3] - uy * hl, px = -uy, py = ux;
    var head = a[2].toFixed(1) + ',' + a[3].toFixed(1) + ' ' + (bx + px * hw).toFixed(1) + ',' + (by + py * hw).toFixed(1) + ' ' + (bx - px * hw).toFixed(1) + ',' + (by - py * hw).toFixed(1);
    var body = 'x1="' + a[0] + '" y1="' + a[1] + '" x2="' + (bx + ux * 2).toFixed(1) + '" y2="' + (by + uy * 2).toFixed(1) + '"';
    return (shadow ? '<line ' + body + ' stroke="#000" stroke-opacity=".45" stroke-width="12" stroke-linecap="round"/><polygon points="' + head + '" fill="#000" fill-opacity=".45" stroke="#000" stroke-opacity=".45" stroke-width="6" stroke-linejoin="round"/>' : '') +
      '<line ' + body + ' stroke="' + c + '" stroke-width="7" stroke-linecap="round" class="sg-arr"/><polygon points="' + head + '" fill="' + c + '" stroke="' + c + '" stroke-width="2" stroke-linejoin="round"/>';
  }
  function hex(x, y, r) { var o = []; for (var i = 0; i < 6; i++) { var a = Math.PI / 3 * i + Math.PI / 6; o.push((x + r * Math.cos(a)).toFixed(1) + ',' + (y + r * Math.sin(a)).toFixed(1)); } return o.join(' '); }
  function penPath(p) { if (!p.length) return ''; var d = 'M' + p[0][0] + ' ' + p[0][1]; for (var i = 1; i < p.length; i++) d += 'L' + p[i][0] + ' ' + p[i][1]; return d; }
  function objSvg(key, sc) {
    var o = key === 'dragon' || key === 'baron' || key === 'atakhan' ? sc.obj[key] : null, pos = OBJ[key].pos, st = o.st;
    var hd = key === 'baron' && (st === 'none') ? sc.obj.herald : null;   // 바론 전에는 같은 자리에 유충/전령
    var label, col, ic, dim = false, ring = '';
    if (key === 'dragon') { var dr = DRAG[o.kind] || DRAG.fire; ic = dr[1]; col = dr[2]; label = dr[0] + ' 드래곤'; }
    else if (key === 'baron') { ic = '🟣'; col = '#B06BFF'; label = '바론'; }
    else { ic = '💀'; col = '#FF8A3D'; label = '아타칸'; }
    if (hd) {
      if (hd.st === 'none') return '';
      ic = hd.st === 'herald' ? '👁️' : hd.st === 'grubs' ? '🪲' : hd.st === 'contest' ? '⚔️' : (hd.st === 'herald' ? '👁️' : '🪲'); col = '#B06BFF';
      label = hd.st === 'herald' ? '협곡의 전령' : hd.st === 'grubs' ? '공허 유충' : hd.st === 'contest' ? '유충/전령 싸움' : TEAM[hd.st].ko + ' 처치';
      dim = hd.st === 'b' || hd.st === 'r'; if (dim) ring = TEAM[hd.st].col;
      st = hd.st === 'contest' ? 'contest' : 'alive';
    } else {
      if (st === 'none' && key !== 'dragon') return '';
      if (st === 'none') { dim = true; label += ' (대기)'; }
      if (st === 'b' || st === 'r') { dim = true; ring = TEAM[st].col; label = TEAM[st].ko + ' ' + label + ' 처치'; }
    }
    var x = pos[0], y = pos[1];
    return '<g class="sg-ob-m' + (st === 'contest' ? ' contest' : '') + (dim ? ' dim' : '') + '" data-ob="' + key + '">' +
      (st === 'contest' ? '<circle cx="' + x + '" cy="' + y + '" r="40" fill="none" stroke="#FFD54A" stroke-width="3" class="sg-pulse"/>' : '') +
      '<circle cx="' + x + '" cy="' + y + '" r="24" fill="#0B1118" fill-opacity=".85" stroke="' + (ring || col) + '" stroke-width="' + (ring ? 5 : 3) + '"/>' +
      '<text x="' + x + '" y="' + (y + 8) + '" class="sg-oi"' + (dim ? ' opacity=".45"' : '') + '>' + ic + '</text>' +
      (st === 'contest' ? '<text x="' + (x + 20) + '" y="' + (y - 16) + '" class="sg-oi sm">⚔️</text>' : '') +
      '<text x="' + x + '" y="' + (y + 42) + '" class="sg-ol" fill="' + (ring || '#E8EDF3') + '">' + esc(label) + '</text></g>';
  }
  // 상단 HUD: 드래곤 · 버프 · 구조물 수
  function renderHud() {
    var el = document.getElementById('sg-hud'); if (!el) return; var sc = scene();
    var cnt = function (t) { return STRUCT.filter(function (s) { return s.team === t && s.kind === 'tw' && sc.towers[s.id] === false; }).length; };
    var side = function (t) {
      var o = TEAM[t];
      return '<div class="sg-hs ' + t + '"><b style="color:' + o.col + '">' + o.ko + '</b>' +
        '<span title="부순 포탑">🏰 ' + cnt(t === 'b' ? 'r' : 'b') + '</span>' +
        '<span class="drs">' + (sc.souls[t].length ? sc.souls[t].map(function (k) { return '<i style="--c:' + DRAG[k][2] + '">' + DRAG[k][1] + '</i>'; }).join('') : '<em>드래곤 0</em>') + '</span>' +
        (sc.buff.baron === t ? '<span class="bf baron">🟣 바론</span>' : '') + (sc.buff.elder === t ? '<span class="bf elder">🐉 장로</span>' : '') + '</div>';
    };
    el.innerHTML = side('b') + '<div class="sg-hc"><b>' + esc(scene().name) + '</b><small>' + (ST.si + 1) + ' / ' + ST.cur.scenes.length + ' · ' + { both: '블루+레드 시점', b: '블루 시점', r: '레드 시점', none: '안개 없음' }[ST.fog] + '</small></div>' + side('r');
    var nt = document.getElementById('sg-note'); if (nt && document.activeElement !== nt) nt.value = sc.note || '';
  }
  // 전장의 안개
  function drawFog(vis) {
    var cv = document.getElementById('sg-fog'); if (!cv) return; var g = cv.getContext('2d');
    g.clearRect(0, 0, 1000, 1000);
    if (ST.fog === 'none') return;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = ST.fog === 'b' ? 'rgba(4,10,24,.74)' : ST.fog === 'r' ? 'rgba(22,6,10,.74)' : 'rgba(6,8,14,.7)';
    g.fillRect(0, 0, 1000, 1000);
    g.globalCompositeOperation = 'destination-out';
    var src = ST.fog === 'both' ? vis.b.concat(vis.r) : vis[ST.fog];
    src.forEach(function (v) {
      var gr = g.createRadialGradient(v[0], v[1], v[2] * 0.72, v[0], v[1], v[2]);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(v[0], v[1], v[2], 0, Math.PI * 2); g.fill();
    });
    g.globalCompositeOperation = 'source-over';
  }

  function renderAll() {
    var t = document.getElementById('sg-tools'); if (t) t.innerHTML = toolsHtml();
    var s = document.getElementById('sg-scenes'); if (s) s.innerHTML = scenesHtml();
    var d = document.getElementById('sg-side'); if (d) d.innerHTML = sideHtml();
    var sel = document.getElementById('sg-strats');
    if (sel) sel.innerHTML = ST.list.slice().sort(function (a, b) { return b.at - a.at; }).map(function (x) { return '<option value="' + x.id + '"' + (x.id === ST.cur.id ? ' selected' : '') + '>' + esc(x.name) + ' (' + x.scenes.length + '장면)</option>'; }).join('');
    renderMap();
  }

  // ── 지도 조작 ──
  function pt(e) { var svg = document.getElementById('sg-svg'), r = svg.getBoundingClientRect(), s = Math.min(r.width, r.height), ox = r.left + (r.width - s) / 2, oy = r.top + (r.height - s) / 2; return [Math.max(0, Math.min(1000, (e.clientX - ox) / s * 1000)), Math.max(0, Math.min(1000, (e.clientY - oy) / s * 1000))]; }
  function bind() {
    var svg = document.getElementById('sg-svg');
    svg.addEventListener('pointerdown', function (e) {
      if (ST.anim) return;
      var p = pt(e), sc = scene(), tg = e.target.closest ? e.target.closest('[data-pc],[data-wd],[data-dw],[data-st],[data-camp],[data-ob]') : null, tool = ST.tool;
      if (tool === 'erase') {
        if (tg && tg.hasAttribute('data-wd')) { snap(); sc.wards = sc.wards.filter(function (w) { return w.id !== tg.getAttribute('data-wd'); }); commit(); }
        else if (tg && tg.hasAttribute('data-dw')) { snap(); sc.draw.splice(+tg.getAttribute('data-dw'), 1); commit(); }
        ST.drag = { kind: 'erase' }; svg.setPointerCapture(e.pointerId); return;
      }
      if (tool === 'move') {
        if (tg && tg.hasAttribute('data-pc')) { var k = tg.getAttribute('data-pc'), pc = sc.pieces[k]; snap(); ST.sel = k; ST.drag = { kind: 'pc', k: k, dx: pc.x - p[0], dy: pc.y - p[1], moved: false }; svg.setPointerCapture(e.pointerId); renderMap(); var d = document.getElementById('sg-side'); if (d) d.innerHTML = sideHtml(); return; }
        if (tg && tg.hasAttribute('data-wd')) { var w = sc.wards.find(function (x) { return x.id === tg.getAttribute('data-wd'); }); snap(); ST.drag = { kind: 'wd', w: w, dx: w.x - p[0], dy: w.y - p[1] }; svg.setPointerCapture(e.pointerId); return; }
        if (tg && tg.hasAttribute('data-dw')) { var di = +tg.getAttribute('data-dw'), dd = sc.draw[di]; if (dd.t === 'text') { snap(); ST.drag = { kind: 'tx', d: dd, dx: dd.x - p[0], dy: dd.y - p[1] }; svg.setPointerCapture(e.pointerId); } return; }
        if (tg && tg.hasAttribute('data-st')) { snap(); var id = tg.getAttribute('data-st'); sc.towers[id] = sc.towers[id] === false; commit(); return; }
        if (tg && tg.hasAttribute('data-camp')) { snap(); var cid = tg.getAttribute('data-camp'); sc.camps[cid] = sc.camps[cid] === false; commit(); return; }
        if (tg && tg.hasAttribute('data-ob')) { cycleObj(tg.getAttribute('data-ob')); return; }
        if (ST.sel) { ST.sel = null; renderMap(); var d2 = document.getElementById('sg-side'); if (d2) d2.innerHTML = sideHtml(); }
        return;
      }
      if (tool === 'ward-b' || tool === 'ward-r' || tool === 'ctrl-b' || tool === 'ctrl-r') {
        var team = tool.slice(-1), type = tool.indexOf('ctrl') === 0 ? 'ctrl' : 'ward';
        snap();
        sc.wards.push({ id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), team: team, type: type, x: Math.round(p[0]), y: Math.round(p[1]) });
        commit(); return;
      }
      if (tool === 'arrow') { ST.drag = { kind: 'arrow', p: [p[0], p[1], p[0], p[1]] }; svg.setPointerCapture(e.pointerId); return; }
      if (tool === 'pen') { ST.drag = { kind: 'pen', p: [[Math.round(p[0]), Math.round(p[1])]] }; svg.setPointerCapture(e.pointerId); return; }
      if (tool === 'text') { e.preventDefault(); setTimeout(function () { textInput(p); }, 0); return; }
    });
    svg.addEventListener('pointermove', function (e) {
      var d = ST.drag; if (!d) return; var p = pt(e), sc = scene();
      if (d.kind === 'pc') { var pc = sc.pieces[d.k]; pc.x = Math.round(p[0] + d.dx); pc.y = Math.round(p[1] + d.dy); d.moved = true; renderMap(); }
      else if (d.kind === 'wd') { d.w.x = Math.round(p[0] + d.dx); d.w.y = Math.round(p[1] + d.dy); renderMap(); }
      else if (d.kind === 'tx') { d.d.x = Math.round(p[0] + d.dx); d.d.y = Math.round(p[1] + d.dy); renderMap(); }
      else if (d.kind === 'arrow') { d.p[2] = p[0]; d.p[3] = p[1]; renderMap(); }
      else if (d.kind === 'pen') { var l = d.p[d.p.length - 1]; if (Math.abs(l[0] - p[0]) + Math.abs(l[1] - p[1]) > 4) { d.p.push([Math.round(p[0]), Math.round(p[1])]); renderMap(); } }
      else if (d.kind === 'erase') {
        var el = document.elementFromPoint(e.clientX, e.clientY), tg = el && el.closest ? el.closest('[data-wd],[data-dw]') : null;
        if (tg && tg.hasAttribute('data-wd')) { snap(); sc.wards = sc.wards.filter(function (w) { return w.id !== tg.getAttribute('data-wd'); }); commit(); }
        else if (tg && tg.hasAttribute('data-dw')) { snap(); sc.draw.splice(+tg.getAttribute('data-dw'), 1); commit(); }
      }
    });
    var up = function () {
      var d = ST.drag; ST.drag = null; if (!d) return; var sc = scene();
      if (d.kind === 'pc') { if (!d.moved) ST.undo.pop(); save(); }
      else if (d.kind === 'wd' || d.kind === 'tx') save();
      else if (d.kind === 'arrow') { var a = d.p; if (Math.hypot(a[2] - a[0], a[3] - a[1]) > 15) { snap(); sc.draw.push({ t: 'arrow', p: a.map(Math.round), c: ST.color }); save(); } renderMap(); }
      else if (d.kind === 'pen') { if (d.p.length > 1) { snap(); sc.draw.push({ t: 'pen', p: d.p, c: ST.color }); save(); } renderMap(); }
    };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    svg.addEventListener('dblclick', function (e) {
      var tg = e.target.closest ? e.target.closest('[data-pc],[data-dw]') : null; if (!tg) return;
      if (tg.hasAttribute('data-pc')) sgPick(tg.getAttribute('data-pc'));
      else { var d = scene().draw[+tg.getAttribute('data-dw')]; if (d && d.t === 'text') textInput([d.x, d.y], d); }
    });
    // 마우스 휠로 선택한 말 크기 조절
    svg.addEventListener('wheel', function (e) {
      var tg = e.target.closest ? e.target.closest('[data-pc]') : null; if (!tg || ST.tool !== 'move') return;
      e.preventDefault(); var k = tg.getAttribute('data-pc'), p = scene().pieces[k];
      p.size = Math.max(0.5, Math.min(1.8, Math.round((p.size + (e.deltaY < 0 ? 0.05 : -0.05)) * 100) / 100)); ST.sel = k; save(); renderMap();
      var d = document.getElementById('sg-side'); if (d) d.innerHTML = sideHtml();
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      var v = document.getElementById('strategy-view'); if (!v || v.style.display === 'none') return;
      if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); window.sgGo(ST.si + 1, true); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); window.sgGo(ST.si - 1, true); }
      else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        var m = { v: 'move', w: 'ward-b', e: 'ward-r', a: 'arrow', p: 'pen', t: 'text', x: 'erase' }[e.key.toLowerCase()];
        if (m) window.sgTool(m);
      }
    });
  }
  function commit() { save(); renderMap(); }
  function cycleObj(key) {
    snap(); var sc = scene();
    if (key === 'baron' && sc.obj.baron.st === 'none') { var o = ['grubs', 'herald', 'contest', 'b', 'r', 'none'], h = sc.obj.herald; h.st = o[(o.indexOf(h.st) + 1) % o.length]; }
    else { var seq = key === 'dragon' ? ['alive', 'contest', 'b', 'r', 'none'] : ['alive', 'contest', 'b', 'r', 'none']; var ob = sc.obj[key]; ob.st = seq[(seq.indexOf(ob.st) + 1) % seq.length]; }
    save(); renderMap(); var d = document.getElementById('sg-side'); if (d) d.innerHTML = sideHtml();
  }
  function textInput(p, edit) {
    var box = document.getElementById('sg-txt'), svg = document.getElementById('sg-svg'), r = svg.getBoundingClientRect(), s = Math.min(r.width, r.height), st = document.getElementById('sg-stage').getBoundingClientRect();
    var lx = (r.left - st.left) + (r.width - s) / 2 + p[0] / 1000 * s, ly = (r.top - st.top) + (r.height - s) / 2 + p[1] / 1000 * s;
    box.innerHTML = '<input id="sg-ti" maxlength="40" placeholder="글자 입력 후 Enter" value="' + esc(edit ? edit.s : '') + '" style="left:' + lx + 'px;top:' + (ly - 18) + 'px;color:' + (edit ? edit.c : ST.color) + '">';
    var inp = document.getElementById('sg-ti'); setTimeout(function () { inp.focus(); inp.select(); }, 20);
    var done = false, fin = function (ok) {
      if (done) return; done = true; var v = inp.value.trim(); box.innerHTML = '';
      if (!ok) return;
      snap();
      if (edit) { if (v) edit.s = v; else scene().draw.splice(scene().draw.indexOf(edit), 1); }
      else if (v) scene().draw.push({ t: 'text', x: Math.round(p[0]), y: Math.round(p[1]), s: v, c: ST.color });
      commit();
    };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); e.stopPropagation(); });
    inp.addEventListener('blur', function () { fin(true); });
  }

  // ── 장면 이동 모션 ──
  function animateTo(i, cb) {
    var from = JSON.parse(JSON.stringify(curPieces())), to = ST.cur.scenes[i].pieces, t0 = performance.now(), D = 750;
    ST.si = i; ST.anim = { pieces: JSON.parse(JSON.stringify(from)) };
    renderAll();
    var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
    (function step(now) {
      var t = Math.min(1, (now - t0) / D), e = ease(t);
      Object.keys(to).forEach(function (k) {
        var a = from[k] || to[k], b = to[k], o = ST.anim.pieces[k];
        o.x = a.x + (b.x - a.x) * e; o.y = a.y + (b.y - a.y) * e; o.size = a.size + (b.size - a.size) * e;
        o.champ = b.champ; o.dead = t > 0.5 ? b.dead : a.dead;
      });
      renderMap();
      if (t < 1) requestAnimationFrame(step); else { ST.anim = null; renderMap(); if (cb) cb(); }
    })(t0);
  }

  // ── 전역 함수 (버튼) ──
  window.sgTool = function (t) { ST.tool = t; var x = document.getElementById('sg-tools'); if (x) x.innerHTML = toolsHtml(); var svg = document.getElementById('sg-svg'); if (svg) svg.setAttribute('data-tool', t); };
  window.sgColor = function (c) { ST.color = c; var x = document.getElementById('sg-tools'); if (x) x.innerHTML = toolsHtml(); };
  window.sgUndo = undo; window.sgRedo = redo; window.sgSnap = snap;
  window.sgFog = function (f) { ST.fog = f; save(); renderAll(); };
  window.sgSel = function (k) { ST.sel = ST.sel === k ? null : k; renderAll(); };
  window.sgSize = function (k, v) { scene().pieces[k].size = +v; save(); renderMap(); var el = document.querySelector('.sg-pc.on .sg-sz em'); var row = document.querySelectorAll('.sg-sz em'); var idx = (k[0] === 'b' ? 0 : 5) + LANES.indexOf(k.slice(2)); if (row[idx]) row[idx].textContent = szLabel(v); };
  window.sgDead = function (k) { snap(); var p = scene().pieces[k]; p.dead = !p.dead; save(); renderAll(); };
  window.sgObj = function (key, f, v) { snap(); scene().obj[key][f] = v; save(); renderAll(); };
  window.sgBuff = function (key, v) { snap(); scene().buff[key] = v; save(); renderAll(); };
  window.sgSoulAdd = function (t, k) { if (!k) return; snap(); var s = scene().souls[t]; if (s.length < 4) s.push(k); save(); renderAll(); };
  window.sgSoulDel = function (t, i) { snap(); scene().souls[t].splice(i, 1); save(); renderAll(); };
  window.sgTowersAll = function () { snap(); var sc = scene(); STRUCT.forEach(function (s) { sc.towers[s.id] = true; }); save(); renderAll(); };
  window.sgCampsAll = function () { snap(); var sc = scene(); CAMPS.forEach(function (c) { sc.camps[c.id] = true; }); save(); renderAll(); };
  window.sgShowName = function (v) { ST.showName = v; renderMap(); };
  window.sgClearDraw = function () { if (!scene().draw.length) return; snap(); scene().draw = []; commit(); toastS('그림 · 글자를 지웠어요 (되돌리기 가능)'); };
  window.sgClearWards = function () { if (!scene().wards.length) return; snap(); scene().wards = []; commit(); toastS('와드를 지웠어요 (되돌리기 가능)'); };
  window.sgNote = function (v) { scene().note = v.slice(0, 300); save(); };
  window.sgFull = function () {
    var el = document.getElementById('sg-stage');
    if (document.fullscreenElement) document.exitFullscreen(); else if (el && el.requestFullscreen) el.requestFullscreen().catch(function () { toastS('전체 화면을 열 수 없어요'); });
  };
  document.addEventListener('fullscreenchange', function () { setTimeout(renderMap, 50); });
  // 장면
  window.sgGo = function (i, anim) {
    if (i < 0 || i >= ST.cur.scenes.length || i === ST.si || ST.anim) return;
    ST.sel = null;
    if (anim) animateTo(i); else { ST.si = i; renderAll(); }
  };
  window.sgSceneAdd = function () {
    snap(); var c = JSON.parse(JSON.stringify(scene())); c.name = '장면 ' + (ST.cur.scenes.length + 1); c.draw = []; c.note = '';
    ST.cur.scenes.splice(ST.si + 1, 0, c); ST.si++; save(); renderAll(); toastS('지금 장면을 복사했어요 · 말을 옮겨 다음 상황을 만들어 보세요');
  };
  window.sgSceneDel = function () { if (ST.cur.scenes.length < 2) return; if (!confirm('"' + scene().name + '" 장면을 지울까요?')) return; snap(); ST.cur.scenes.splice(ST.si, 1); ST.si = Math.max(0, ST.si - 1); save(); renderAll(); };
  window.sgSceneMove = function (d) { var j = ST.si + d, a = ST.cur.scenes; if (j < 0 || j >= a.length) return; snap(); var t = a[ST.si]; a[ST.si] = a[j]; a[j] = t; ST.si = j; save(); renderAll(); };
  window.sgSceneRename = function (i) { var s = ST.cur.scenes[i], v = prompt('장면 이름', s.name); if (v == null) return; s.name = v.trim().slice(0, 30) || s.name; save(); renderAll(); };
  window.sgPlay = function () {
    if (ST.playing) { ST.playing = false; clearTimeout(ST._pt); renderAll(); return; }
    if (ST.cur.scenes.length < 2) return toastS('장면이 2개 이상 있어야 재생할 수 있어요');
    ST.playing = true; ST.si = 0; ST.sel = null; renderAll();
    var next = function () {
      if (!ST.playing) return;
      if (ST.si >= ST.cur.scenes.length - 1) { ST.playing = false; renderAll(); return; }
      animateTo(ST.si + 1, function () { ST._pt = setTimeout(next, 1600); });
    };
    ST._pt = setTimeout(next, 1400);
  };
  // 전략 (저장 묶음)
  window.sgOpen = function (id) { var s = ST.list.find(function (x) { return x.id === id; }); if (!s) return; ST.cur = s; ST.si = 0; ST.sel = null; ST.undo = []; ST.redo = []; save(); renderAll(); };
  window.sgNew = function () { var v = prompt('새 전략 이름', '새 전략'); if (v == null) return; var s = defStrat(v.trim().slice(0, 40) || '새 전략'); ST.list.push(s); window.sgOpen(s.id); };
  window.sgRename = function () { var v = prompt('전략 이름', ST.cur.name); if (v == null) return; ST.cur.name = v.trim().slice(0, 40) || ST.cur.name; save(); renderAll(); };
  window.sgCopyStrat = function () { var c = JSON.parse(JSON.stringify(ST.cur)); c.id = 's' + Date.now().toString(36); c.name = ST.cur.name + ' 사본'; ST.list.push(c); window.sgOpen(c.id); toastS('전략을 복제했어요'); };
  window.sgDelStrat = function () {
    if (!confirm('"' + ST.cur.name + '" 전략을 지울까요? 되돌릴 수 없어요')) return;
    ST.list = ST.list.filter(function (x) { return x !== ST.cur; }); if (!ST.list.length) ST.list.push(defStrat('첫 전략'));
    ST.cur = ST.list[0]; ST.si = 0; ST.undo = []; save(); renderAll();
  };
  // 챔피언 고르기
  var _pk = null;
  window.sgPick = async function (k) {
    _pk = k; var m = document.getElementById('sg-pick'); m.classList.add('on');
    document.getElementById('sg-pick-t').textContent = TEAM[k[0]].ko + ' ' + LKO[k.slice(2)] + ' 챔피언';
    var q = document.getElementById('sg-pick-q'); q.value = ''; setTimeout(function () { q.focus(); }, 30);
    document.getElementById('sg-pick-g').innerHTML = '<div class="sg-hint">불러오는 중…</div>';
    await loadChamps(); window.sgPickFilter();
  };
  window.sgPickFilter = function () {
    var q = (document.getElementById('sg-pick-q').value || '').trim().toLowerCase(), g = document.getElementById('sg-pick-g');
    var list = (ST.champs || []).filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) >= 0 || c.id.toLowerCase().indexOf(q) >= 0; });
    g.innerHTML = list.length ? list.map(function (c) { return '<button class="sg-ch-i" onclick="sgPickSet(\'' + c.id + '\')" title="' + esc(c.name) + '"><img src="' + icon(c.id) + '" loading="lazy" alt=""><span>' + esc(c.name) + '</span></button>'; }).join('') : '<div class="sg-hint">' + (ST.champs && ST.champs.length ? '찾는 챔피언이 없어요' : '챔피언 목록을 불러오지 못했어요') + '</div>';
  };
  window.sgPickSet = function (id) { if (!_pk) return; snap(); scene().pieces[_pk].champ = id; ST.sel = _pk; save(); window.sgPickClose(); renderAll(); };
  window.sgPickClose = function () { document.getElementById('sg-pick').classList.remove('on'); _pk = null; };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var m = document.getElementById('sg-pick'); if (m && m.classList.contains('on')) window.sgPickClose(); } });

  // ── 시작 ──
  window.stratInit = function () {
    var root = document.getElementById('strategy-root'); if (!root) return;
    if (!document.getElementById('sg-css')) { var st = document.createElement('style'); st.id = 'sg-css'; st.textContent = SG_CSS; document.head.appendChild(st); }
    if (!ST.inited) {
      ST.inited = true; load();
      root.innerHTML = shell();
      var img = document.getElementById('sg-map');
      img.onerror = function () { if (!img._fb) { img._fb = 1; img.src = 'https://ddragon.leagueoflegends.com/cdn/6.8.1/img/map/map11.png'; } };
      img.src = 'https://ddragon.leagueoflegends.com/cdn/' + ver() + '/img/map/map11.png';
      bind(); loadChamps().then(function () { renderAll(); });
    }
    renderAll();
  };
})();
