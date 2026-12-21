/* 📜 약관 본문 렌더러 (terms.html · admin 약관 관리 미리보기에서 같이 써요)
 *   지원: # 제목, ## 조항, ### 소제목, 1. 번호 목록, - 목록 (들여쓰기 3칸 = 한 단계), | 표 |, > 인용, **굵게**, 주소 자동 링크
 *   HTML 은 모두 글자로 바꿔서 그대로 보여 줘요 (스크립트가 들어갈 수 없어요)
 */
(function (g) {
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function inline(s) {
    var t = esc(s);
    t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // 메일 주소 · 웹 주소 (www.… / 도메인/경로) 링크
    t = t.replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, '<a href="mailto:$1">$1</a>');
    t = t.replace(/(^|[\s(])((?:https?:\/\/|www\.)[^\s<)]+|(?:[a-z0-9-]+\.)+(?:com|kr|go\.kr|or\.kr)(?:\/[^\s<)]*)?)(?=$|[\s),])/gi, function (m, p, u) {
      if (/@/.test(u)) return m;
      var href = /^https?:/i.test(u) ? u : 'https://' + u;
      return p + '<a href="' + href + '" target="_blank" rel="noopener">' + u + '</a>';
    });
    return t;
  }
  function slug(i) { return 'a' + i; }
  // 반환: { html, toc:[{id,text}] }
  function render(md) {
    var lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    var out = [], toc = [], i = 0, hN = 0;
    var listStack = []; // [{type:'ol'|'ul', ind}]
    function closeLists(toInd) {
      while (listStack.length && listStack[listStack.length - 1].ind >= toInd) { out.push('</li></' + listStack.pop().type + '>'); }
    }
    function closeAll() { closeLists(-1); }
    var para = [];
    function flushPara() { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } }
    while (i < lines.length) {
      var ln = lines[i];
      var m;
      if (!ln.trim()) { flushPara(); i++; if (listStack.length) { var nx = lines[i] || ''; if (!/^\s*(\d+\.|[-*])\s/.test(nx)) closeAll(); } continue; }
      if ((m = ln.match(/^(#{1,3})\s+(.*)$/))) {
        flushPara(); closeAll();
        var lv = m[1].length, tx = m[2].trim();
        if (lv === 1) out.push('<h1 class="tm-h1">' + inline(tx) + '</h1>');
        else { var id = slug(++hN); if (lv === 2) toc.push({ id: id, text: tx }); out.push('<h' + lv + ' id="' + id + '" class="tm-h' + lv + '">' + inline(tx) + '</h' + lv + '>'); }
        i++; continue;
      }
      if (/^\s*\|.*\|\s*$/.test(ln)) {
        flushPara(); closeAll();
        var rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(lines[i].trim().slice(1, -1).split('|').map(function (c) { return c.trim(); })); i++; }
        var hasHead = rows.length > 1 && rows[1].every(function (c) { return /^:?-{2,}:?$/.test(c); });
        var h = '<div class="tm-tbl' + ((rows[0] || []).length > 3 ? ' wide' : '') + '"><table>';
        if (hasHead) { h += '<thead><tr>' + rows[0].map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead>'; rows = rows.slice(2); }
        h += '<tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
        out.push(h); continue;
      }
      if (/^>\s?/.test(ln)) {
        flushPara(); closeAll();
        var q = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
        out.push('<blockquote>' + q.map(inline).join('<br>') + '</blockquote>'); continue;
      }
      if ((m = ln.match(/^(\s*)(\d+)\.\s+(.*)$/)) || (m = ln.match(/^(\s*)([-*])\s+(.*)$/))) {
        flushPara();
        var ind = m[1].length, type = /\d/.test(m[2]) ? 'ol' : 'ul';
        var top = listStack[listStack.length - 1];
        if (top && ind < top.ind) { closeLists(ind + 1); top = listStack[listStack.length - 1]; }
        if (top && top.ind === ind && top.type !== type) { closeLists(ind); top = listStack[listStack.length - 1]; }
        if (!top || ind > top.ind) {
          out.push('<' + type + (type === 'ol' && m[2] !== '1' ? ' start="' + m[2] + '"' : '') + '><li>');
          listStack.push({ type: type, ind: ind });
        } else { out.push('</li><li>'); }
        out.push(inline(m[3]));
        i++; continue;
      }
      if (listStack.length && /^\s{2,}\S/.test(ln)) { out.push('<br>' + inline(ln.trim())); i++; continue; }
      closeAll();
      para.push(ln.trim()); i++;
    }
    flushPara(); closeAll();
    return { html: out.join(''), toc: toc };
  }
  g.TermsMD = { render: render, esc: esc };
})(window);
