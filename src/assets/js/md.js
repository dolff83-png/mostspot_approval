/*
 * 아주 작은 마크다운 변환기 (빌드 스크립트와 관리자 미리보기가 함께 사용)
 * 지원: ## 제목, ### 소제목, 문단, - 목록, 1. 번호 목록, > 팁 박스, **굵게**, [링크](/url),
 *       ![사진 설명](/assets/images/파일.jpg)  ← 한 줄 단독으로 쓰면 사진 + 설명 캡션
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.GHN_MD = factory();
})(typeof self !== "undefined" ? self : this, function () {
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function inline(s) {
    s = esc(s);
    s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, text, url) {
      if (/^\s*javascript:/i.test(url)) return text;
      return '<a href="' + url + '">' + text + "</a>";
    });
    return s;
  }

  function render(text) {
    var lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    var out = [];
    var toc = [];
    var para = [];
    var list = null; // { type: 'ul'|'ol', items: [] }
    var quote = [];
    var h2count = 0;

    function flushPara() {
      if (para.length) out.push("<p>" + inline(para.join(" ")) + "</p>");
      para = [];
    }
    function flushList() {
      if (list) {
        out.push(
          "<" + list.type + ">" +
            list.items.map(function (i) { return "<li>" + inline(i) + "</li>"; }).join("") +
            "</" + list.type + ">"
        );
      }
      list = null;
    }
    function flushQuote() {
      if (quote.length) out.push('<div class="callout"><p>' + inline(quote.join(" ")) + "</p></div>");
      quote = [];
    }
    function flushAll() {
      flushPara();
      flushList();
      flushQuote();
    }

    lines.forEach(function (raw) {
      var line = raw.trim();
      var m;
      if (!line) return flushAll();
      if ((m = line.match(/^##\s+(.+)$/)) && !/^###/.test(line)) {
        flushAll();
        h2count++;
        var id = "sec-" + h2count;
        toc.push({ id: id, text: m[1] });
        out.push('<h2 id="' + id + '">' + inline(m[1]) + "</h2>");
        return;
      }
      if ((m = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/))) {
        flushAll();
        if (/^\s*javascript:/i.test(m[2])) return;
        out.push(
          '<figure class="post-figure"><img src="' + esc(m[2]) + '" alt="' + esc(m[1]) + '" loading="lazy" decoding="async">' +
            (m[1] ? "<figcaption>" + esc(m[1]) + "</figcaption>" : "") +
            "</figure>"
        );
        return;
      }
      if ((m = line.match(/^###\s+(.+)$/))) {
        flushAll();
        out.push("<h3>" + inline(m[1]) + "</h3>");
        return;
      }
      if ((m = line.match(/^>\s?(.*)$/))) {
        flushPara();
        flushList();
        quote.push(m[1]);
        return;
      }
      if ((m = line.match(/^[-*]\s+(.+)$/))) {
        flushPara();
        flushQuote();
        if (!list || list.type !== "ul") { flushList(); list = { type: "ul", items: [] }; }
        list.items.push(m[1]);
        return;
      }
      if ((m = line.match(/^\d+[.)]\s+(.+)$/))) {
        flushPara();
        flushQuote();
        if (!list || list.type !== "ol") { flushList(); list = { type: "ol", items: [] }; }
        list.items.push(m[1]);
        return;
      }
      flushList();
      flushQuote();
      para.push(line);
    });
    flushAll();
    return { html: out.join("\n"), toc: toc };
  }

  return { render: render, esc: esc, inline: inline };
});
