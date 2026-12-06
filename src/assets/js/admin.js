/*
 * 그린하우스노트 관리자 — 정적 사이트용 CMS-lite 데모
 * ※ 실제 보안 인증·데이터베이스·권한 관리가 없습니다.
 *   모든 편집 내용은 이 브라우저의 localStorage에만 저장되며,
 *   공개 사이트에 반영하려면 JSON 내보내기 → data/content.json 저장 → node build.js 를 실행합니다.
 * 확장 포인트: storage 객체(load/save)만 교체하면 Supabase·Firebase·Git 기반 CMS 등으로 옮길 수 있습니다.
 */
(function () {
  "use strict";

  var G = window.GHN || {};
  var MD = window.GHN_MD;
  var esc = MD.esc;
  var STORE_KEY = "ghn_cms_data";
  var SESSION_KEY = "ghn_admin_session";
  var ICONS = ["sprout", "droplet", "sun", "search", "scissors"];

  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var DEFAULTS = clone({ site: G.site, categories: G.categories, posts: G.posts, columns: G.columns });
  var ADMIN = (G.site && G.site.admin) || {};

  /* ───────── 저장소 계층 (교체 가능한 부분) ───────── */
  var storage = {
    load: function () {
      try {
        var raw = localStorage.getItem(STORE_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) { /* 무시하고 기본값 사용 */ }
      return null;
    },
    save: function (data) {
      try {
        data._savedAt = new Date().toISOString();
        localStorage.setItem(STORE_KEY, JSON.stringify(data));
        return true;
      } catch (e) {
        toast("저장하지 못했습니다. 브라우저 저장소를 사용할 수 없는 환경입니다.", true);
        return false;
      }
    },
    clear: function () { try { localStorage.removeItem(STORE_KEY); } catch (e) {} },
  };

  var db = storage.load() || clone(DEFAULTS);

  /* ───────── 세션 (데모용) ───────── */
  function getSession() {
    try { var s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); return s && s.active ? s : null; }
    catch (e) { return null; }
  }
  function setSession() {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ active: true, user: db.site.owner.name, at: Date.now() })); }
    catch (e) { toast("브라우저 저장소를 사용할 수 없어 세션을 유지할 수 없습니다.", true); }
  }
  function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} }

  /* ───────── 유틸 ───────── */
  var app = document.getElementById("app");
  var pad = function (n) { return String(n).padStart(2, "0"); };
  function today() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fmt(iso) { if (!iso) return "-"; var p = iso.split("-"); return p[0] + "." + p[1] + "." + p[2]; }
  function lastDate(x) { return x.updated || x.published || ""; }
  function byRecent(a, b) { return lastDate(b).localeCompare(lastDate(a)); }
  function catName(slug) { var c = db.categories.find(function (x) { return x.slug === slug; }); return c ? c.name : "(미분류)"; }
  function lines(v) { return String(v || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var TYPE = {
    posts: { one: "글", list: "모든 글", add: "새 글 추가", base: "/posts/" },
    columns: { one: "칼럼", list: "모든 칼럼", add: "새 칼럼 작성", base: "/columns/" },
  };

  var toastTimer;
  function toast(msg, isError) {
    var t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "toast show" + (isError ? " error" : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 2600);
  }
  function persist(msg) { if (storage.save(db)) toast(msg || "저장했습니다. (이 브라우저에 저장됨)"); }

  /* ───────── 로그인 화면 ───────── */
  function renderLogin() {
    document.title = "로그인 | " + db.site.name + " 관리자";
    app.innerHTML =
      '<div class="login-wrap"><div class="login-box">' +
        '<div class="login-logo"><span class="mark">' + esc(db.site.name.charAt(0)) + "</span><h1>" + esc(ADMIN.title || db.site.name + " 관리자") + "</h1></div>" +
        '<form class="login-card" id="login-form">' +
          '<label for="pw">데모 비밀번호</label>' +
          '<input id="pw" type="password" autocomplete="off" autofocus>' +
          '<p class="login-error" id="login-error"></p>' +
          '<div class="login-actions">' +
            '<button type="button" class="link-btn" id="demo-login">데모로 바로 들어가기</button>' +
            '<button type="submit" class="btn btn-primary btn-lg">로그인</button>' +
          "</div>" +
          '<p class="login-hint">데모 비밀번호: <span class="mono">' + esc(ADMIN.demoPassword || "") + "</span></p>" +
          '<p class="login-notice"><strong>안내</strong> · ' + esc(ADMIN.notice || "") + "</p>" +
        "</form>" +
        '<p class="login-back"><a href="/">← ' + esc(db.site.name) + "(으)로 돌아가기</a></p>" +
      "</div></div>";

    $("#login-form").addEventListener("submit", function (e) {
      e.preventDefault();
      if ($("#pw").value === ADMIN.demoPassword) enter();
      else $("#login-error").textContent = "비밀번호가 일치하지 않습니다. (데모 비밀번호는 아래에 표시되어 있습니다)";
    });
    $("#demo-login").addEventListener("click", enter);
  }
  function enter() { setSession(); renderShell(); route(); }

  /* ───────── 관리자 레이아웃 ───────── */
  var NAV = [
    { key: "dashboard", ico: "◧", label: "대시보드", sub: [] },
    { key: "posts", ico: "✎", label: "일반 글", sub: [["posts", "모든 글"], ["posts/new", "새 글 추가"]] },
    { key: "columns", ico: "❝", label: "칼럼", sub: [["columns", "모든 칼럼"], ["columns/new", "새 칼럼 작성"]] },
    { key: "categories", ico: "▤", label: "카테고리", sub: [] },
    { key: "settings", ico: "⚙", label: "사이트 설정", sub: [] },
    { key: "data", ico: "⇅", label: "데이터 관리", sub: [["data", "내보내기 / 가져오기"]] },
  ];

  function renderShell() {
    document.title = db.site.name + " 관리자";
    app.innerHTML =
      '<header class="wp-top">' +
        '<a class="brand" href="/" target="_blank" rel="noopener">⌂ ' + esc(db.site.name) + "</a>" +
        '<a href="#posts/new">+ 새로 추가</a>' +
        '<span class="spacer"></span>' +
        '<span class="user">안녕하세요, ' + esc(db.site.owner.name) + "님</span>" +
        '<a href="/author/" target="_blank" rel="noopener">운영자 페이지</a>' +
        '<button type="button" id="logout">로그아웃</button>' +
      "</header>" +
      '<div class="wp-notice"><strong>CMS-lite 데모</strong> · ' + esc(ADMIN.notice || "") + "</div>" +
      '<div class="wp-body">' +
        '<nav class="wp-side" aria-label="관리자 메뉴"><ul>' +
          NAV.map(function (n) {
            return '<li class="group" data-group="' + n.key + '"><a href="#' + n.key + '"><span class="ico" aria-hidden="true">' + n.ico + "</span>" + n.label + "</a>" +
              (n.sub.length ? '<div class="sub">' + n.sub.map(function (s) { return '<a href="#' + s[0] + '" data-sub="' + s[0] + '">' + s[1] + "</a>"; }).join("") + "</div>" : "") +
              "</li>";
          }).join("") +
        "</ul></nav>" +
        '<main class="wp-main" id="view"></main>' +
      "</div>";
    $("#logout").addEventListener("click", function () {
      clearSession();
      toast("로그아웃했습니다.");
      location.hash = "";
      renderLogin();
    });
  }

  function highlightNav(parts) {
    var key = parts[0] || "dashboard";
    var subKey = parts.slice(0, 2).join("/");
    $all(".wp-side .group").forEach(function (g) { g.classList.toggle("active", g.dataset.group === key); });
    $all(".wp-side .sub a").forEach(function (a) { a.classList.toggle("current", a.dataset.sub === subKey || (a.dataset.sub === key && parts.length === 1)); });
  }

  /* ───────── 라우팅 ───────── */
  function route() {
    if (!getSession()) return renderLogin();
    if (!$("#view")) renderShell();
    var parts = (location.hash.replace(/^#\/?/, "") || "dashboard").split("/").map(decodeURIComponent);
    highlightNav(parts);
    var view = $("#view");
    window.scrollTo(0, 0);
    var k = parts[0];
    if ((k === "posts" || k === "columns") && parts[1] === "new") return viewEditor(view, k, null);
    if ((k === "posts" || k === "columns") && parts[1] === "edit") return viewEditor(view, k, parts[2]);
    if (k === "posts" || k === "columns") return viewList(view, k);
    if (k === "categories") return viewCategories(view, parts[1]);
    if (k === "settings") return viewSettings(view);
    if (k === "data") return viewData(view);
    return viewDashboard(view);
  }
  window.addEventListener("hashchange", route);

  /* ───────── 대시보드 ───────── */
  function viewDashboard(view) {
    var p = db.posts, c = db.columns;
    var pubP = p.filter(function (x) { return x.status !== "draft"; }).length;
    var pubC = c.filter(function (x) { return x.status !== "draft"; }).length;
    var featured = p.filter(function (x) { return x.featured; }).length;
    var recent = p.map(function (x) { return { t: "posts", x: x }; })
      .concat(c.map(function (x) { return { t: "columns", x: x }; }))
      .sort(function (a, b) { return byRecent(a.x, b.x); }).slice(0, 8);
    var totalAll = p.length + c.length || 1;
    var pubAll = pubP + pubC;
    var modified = !!storage.load();

    view.innerHTML =
      '<div class="page-title"><h1>대시보드</h1></div>' +
      (modified
        ? '<div class="notice-inline warn">이 브라우저에 저장된 수정본을 사용 중입니다. 공개 사이트에 반영하려면 <a href="#data">데이터 관리</a>에서 JSON을 내보내 빌드에 적용하세요.</div>'
        : '<div class="notice-inline">현재 사이트 기본 데이터(data/*.js)를 불러온 상태입니다. 편집하면 이 브라우저에 사본이 저장됩니다.</div>') +
      '<div class="stats">' +
        stat("총 글 수", p.length, "발행 " + pubP + " · 초안 " + (p.length - pubP)) +
        stat("총 칼럼 수", c.length, "발행 " + pubC + " · 초안 " + (c.length - pubC)) +
        stat("카테고리 수", db.categories.length, "글이 연결된 주제") +
        stat("추천 글 수", featured, "홈 ‘먼저 읽어볼 글’ 후보") +
      "</div>" +
      '<div class="dash-grid">' +
        '<section class="box"><div class="box-head">최근 수정한 콘텐츠</div><div class="box-body"><ul class="recent-list">' +
          recent.map(function (r) {
            return '<li><span>' + (r.t === "columns" ? '<span class="type-column">칼럼</span> ' : "") +
              '<a href="#' + r.t + "/edit/" + encodeURIComponent(r.x.slug) + '">' + esc(r.x.title || "(제목 없음)") + "</a> " +
              (r.x.status === "draft" ? '<span class="state state-draft">초안</span>' : "") +
              '</span><span class="when">' + fmt(lastDate(r.x)) + "</span></li>";
          }).join("") +
        "</ul></div></section>" +
        "<div>" +
          '<section class="box"><div class="box-head">발행 / 초안 현황</div><div class="box-body">' +
            '<div class="bar"><span class="pub" style="width:' + (pubAll / totalAll * 100) + '%"></span><span class="draft" style="width:' + ((totalAll - pubAll) / totalAll * 100) + '%"></span></div>' +
            '<div class="legend"><span><i class="dot" style="background:var(--wp-green)"></i>발행 ' + pubAll + "</span><span><i class=\"dot\" style=\"background:var(--wp-amber)\"></i>초안 " + (p.length + c.length - pubAll) + "</span></div>" +
          "</div></section>" +
          '<section class="box"><div class="box-head">빠른 작업</div><div class="box-body" style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<a class="btn btn-primary" href="#posts/new">새 글 추가</a>' +
            '<a class="btn" href="#columns/new">새 칼럼 작성</a>' +
            '<a class="btn" href="#data">JSON 내보내기</a>' +
          "</div></section>" +
          '<section class="box"><div class="box-head">저장 방식 안내</div><div class="box-body"><p style="margin:0">' + esc(ADMIN.storageNotice || "") + "</p></div></section>" +
        "</div>" +
      "</div>";
  }
  function stat(label, value, sub) {
    return '<div class="stat"><div class="stat-label">' + label + '</div><div class="stat-value">' + value + '</div><div class="stat-sub">' + sub + "</div></div>";
  }

  /* ───────── 목록 ───────── */
  var listState = { status: "all", q: "" };
  function viewList(view, type) {
    var T = TYPE[type];
    var items = db[type];
    var counts = {
      all: items.length,
      published: items.filter(function (x) { return x.status !== "draft"; }).length,
      draft: items.filter(function (x) { return x.status === "draft"; }).length,
    };
    view.innerHTML =
      '<div class="page-title"><h1>' + T.list + '</h1><a class="btn" href="#' + type + '/new">' + T.add + "</a></div>" +
      (type === "columns" ? '<p class="page-desc">운영자 칼럼은 작성자가 <strong>' + esc(db.site.owner.name) + "</strong>(으)로 고정되며, 공개 사이트에서 일반 글과 구분된 디자인으로 표시됩니다.</p>" : "") +
      '<div class="list-tools">' +
        '<div class="subsubsub">' +
          [["all", "전체"], ["published", "발행됨"], ["draft", "초안"]].map(function (s, i) {
            return (i ? "| " : "") + '<button type="button" data-status="' + s[0] + '" class="' + (listState.status === s[0] ? "current" : "") + '">' + s[1] + " (" + counts[s[0]] + ")</button>";
          }).join("") +
        "</div>" +
        '<div class="search-box"><input type="search" id="list-q" placeholder="' + T.one + ' 검색" value="' + esc(listState.q) + '"></div>' +
      "</div>" +
      '<table class="wp-table"><thead><tr><th>제목</th>' + (type === "posts" ? "<th>카테고리</th><th>추천</th>" : "<th>작성자</th>") + "<th>상태</th><th>날짜</th></tr></thead><tbody id=\"list-body\"></tbody></table>";

    function draw() {
      var q = listState.q.trim().toLowerCase();
      var rows = items.slice().sort(byRecent).filter(function (x) {
        if (listState.status === "published" && x.status === "draft") return false;
        if (listState.status === "draft" && x.status !== "draft") return false;
        return !q || (x.title + " " + x.slug + " " + (x.summary || "")).toLowerCase().indexOf(q) > -1;
      });
      $("#list-body").innerHTML = rows.length ? rows.map(function (x) {
        var edit = "#" + type + "/edit/" + encodeURIComponent(x.slug);
        return "<tr>" +
          '<td class="title-cell"><a class="row-title" href="' + edit + '">' + esc(x.title || "(제목 없음)") + "</a>" +
            (x.status === "draft" ? " — <span class=\"muted\">초안</span>" : "") +
            '<div class="row-actions"><a href="' + edit + '">편집</a><button type="button" class="link-btn" data-preview="' + esc(x.slug) + '">미리보기</button>' +
            (x.status !== "draft" ? '<a href="' + T.base + encodeURIComponent(x.slug) + '/" target="_blank" rel="noopener">보기</a>' : "") +
            '<button type="button" class="link-btn link-danger" data-del="' + esc(x.slug) + '">삭제</button></div></td>' +
          (type === "posts"
            ? '<td data-label="카테고리">' + esc(catName(x.category)) + '</td><td data-label="추천">' + (x.featured ? '<span class="star">★</span>' : '<span class="muted">—</span>') + "</td>"
            : '<td data-label="작성자">' + esc(db.site.owner.name) + "</td>") +
          '<td data-label="상태"><span class="state state-' + (x.status === "draft" ? "draft" : "published") + '">' + (x.status === "draft" ? "초안" : "발행됨") + "</span></td>" +
          '<td data-label="날짜" class="muted">발행 ' + fmt(x.published) + "<br>수정 " + fmt(x.updated) + "</td>" +
          "</tr>";
      }).join("") : '<tr><td colspan="5" class="empty">조건에 맞는 ' + T.one + "이(가) 없습니다.</td></tr>";
    }
    draw();

    $all(".subsubsub button", view).forEach(function (b) {
      b.addEventListener("click", function () { listState.status = b.dataset.status; viewList(view, type); });
    });
    $("#list-q").addEventListener("input", function (e) { listState.q = e.target.value; draw(); });
    $("#list-body").addEventListener("click", function (e) {
      var pv = e.target.closest("[data-preview]");
      var del = e.target.closest("[data-del]");
      if (pv) openPreview(type, find(type, pv.dataset.preview));
      if (del) removeItem(type, del.dataset.del, function () { viewList(view, type); });
    });
  }

  function find(type, slug) { return db[type].find(function (x) { return x.slug === slug; }); }

  function removeItem(type, slug, done) {
    var item = find(type, slug);
    if (!item) return;
    if (!confirm("‘" + item.title + "’ " + TYPE[type].one + "을(를) 삭제할까요?\n이 브라우저의 저장소에서 즉시 삭제됩니다.")) return;
    db[type] = db[type].filter(function (x) { return x.slug !== slug; });
    ["posts", "columns"].forEach(function (t) {
      db[t].forEach(function (x) { if (x.related) x.related = x.related.filter(function (s) { return s !== slug; }); });
    });
    persist("삭제했습니다.");
    if (done) done();
  }

  /* ───────── 편집기 (글 / 칼럼 공용) ───────── */
  function blank(type) {
    var base = { slug: "", title: "", summary: "", published: today(), updated: today(), status: "draft", body: "## 첫 번째 섹션 제목\n문단을 입력하세요.\n", related: [] };
    if (type === "posts") {
      base.category = db.categories[0] ? db.categories[0].slug : "";
      base.featured = false;
      base.keyPoints = []; base.mistakes = []; base.checklist = []; base.faq = [];
    } else {
      base.perspective = "";
    }
    return base;
  }

  function viewEditor(view, type, slug) {
    var isCol = type === "columns";
    var orig = slug ? find(type, slug) : null;
    if (slug && !orig) {
      view.innerHTML = '<div class="notice-inline warn">‘' + esc(slug) + '’ 항목을 찾을 수 없습니다. <a href="#' + type + '">목록으로</a></div>';
      return;
    }
    var it = orig ? clone(orig) : blank(type);
    var T = TYPE[type];
    var slugTouched = !!orig;

    view.innerHTML =
      '<div class="page-title"><h1>' + (orig ? T.one + " 편집" : T.add) + "</h1>" +
        (isCol ? '<span class="column-flag">❝ 운영자 칼럼 · 관점 글</span>' : "") +
        '<a class="btn" href="#' + type + '/new">' + T.add + "</a>" +
      "</div>" +
      '<form class="editor' + (isCol ? " is-column" : "") + '" id="editor" novalidate>' +
        "<div>" +
          '<input class="title-input" name="title" placeholder="제목을 입력하세요" value="' + esc(it.title) + '" aria-label="제목">' +
          '<div class="slug-row">고유주소: <span>' + esc(db.site.url) + T.base + '</span><input name="slug" value="' + esc(it.slug) + '" placeholder="english-slug" aria-label="슬러그"><span>/</span></div>' +
          '<div class="field"><label for="f-summary">요약</label><textarea id="f-summary" name="summary" rows="2">' + esc(it.summary) + "</textarea><small>목록 카드, 검색 결과 설명(meta description)에 사용됩니다. 120자 안팎을 권장합니다.</small></div>" +
          (isCol ? '<div class="field"><label for="f-persp">칼럼 메모 · 이 칼럼의 관점</label><textarea id="f-persp" name="perspective" rows="3" placeholder="이 칼럼이 어떤 관점에서 쓰였는지 한두 문장으로 적어 주세요.">' + esc(it.perspective) + "</textarea><small>칼럼 상단 ‘이 칼럼의 관점’ 상자로 표시됩니다. 개인 경험을 꾸미지 말고, 최근 자주 보이는 질문이나 관찰을 기준으로 적어 주세요.</small></div>" : "") +
          '<div class="field"><label for="f-body">본문</label><textarea id="f-body" class="body-input" name="body">' + esc(it.body) + "</textarea>" +
            '<div class="md-help"><code>## 제목</code> 섹션(목차에 자동 반영) · <code>### 소제목</code> · <code>- 항목</code> 목록 · <code>1. 항목</code> 번호 목록 · <code>&gt; 문장</code> 팁 상자 · <code>**굵게**</code> · <code>[링크](/posts/slug/)</code> · 빈 줄로 문단 구분</div></div>' +
          (!isCol
            ? '<div class="field"><label for="f-key">핵심 요약 (한 줄에 하나)</label><textarea id="f-key" name="keyPoints" rows="3">' + esc((it.keyPoints || []).join("\n")) + "</textarea></div>" +
              '<div class="field"><label for="f-mis">초보자가 자주 하는 실수 (한 줄에 하나)</label><textarea id="f-mis" name="mistakes" rows="3">' + esc((it.mistakes || []).join("\n")) + "</textarea></div>" +
              '<div class="field"><label for="f-chk">체크리스트 (한 줄에 하나)</label><textarea id="f-chk" name="checklist" rows="4">' + esc((it.checklist || []).join("\n")) + "</textarea></div>" +
              '<div class="field"><span class="field-label">자주 묻는 질문 (FAQ)</span><div id="faq-list"></div><button type="button" class="btn" id="faq-add">+ 질문 추가</button><small>FAQ가 있으면 공개 페이지에 FAQ 구조화 데이터가 함께 생성됩니다.</small></div>'
            : "") +
        "</div>" +
        "<aside>" +
          '<section class="box"><div class="box-head">발행</div><div class="box-body">' +
            '<div class="side-field"><label for="f-status">상태</label><select id="f-status" name="status"><option value="draft"' + (it.status === "draft" ? " selected" : "") + '>초안</option><option value="published"' + (it.status !== "draft" ? " selected" : "") + ">발행</option></select></div>" +
            '<div class="side-field"><label for="f-pub">작성일(발행일)</label><input id="f-pub" type="date" name="published" value="' + esc(it.published) + '"></div>' +
            '<div class="side-field"><label for="f-upd">수정일</label><input id="f-upd" type="date" name="updated" value="' + esc(it.updated) + '"><span class="help">저장할 때 수정일을 바꾸지 않았다면 오늘 날짜로 자동 갱신됩니다.</span></div>' +
            (!isCol ? '<label class="toggle"><input type="checkbox" name="featured"' + (it.featured ? " checked" : "") + "> 추천 글로 표시 (홈 노출 후보)</label>" : "") +
          "</div>" +
          '<div class="box-foot">' +
            (orig ? '<button type="button" class="link-btn link-danger" id="btn-del">삭제</button>' : "<span></span>") +
            '<span style="display:flex;gap:6px"><button type="button" class="btn" id="btn-preview">미리보기</button><button type="submit" class="btn btn-primary">저장</button></span>' +
          "</div></section>" +
          (isCol
            ? '<section class="box"><div class="box-head">작성자</div><div class="box-body"><div class="author-fixed"><span class="av">' + esc(db.site.owner.name.charAt(0).toUpperCase()) + "</span><div><strong>" + esc(db.site.owner.name) + '</strong><br><span class="help" style="margin:0">운영자 칼럼은 운영자 이름으로 고정됩니다. 변경은 사이트 설정에서.</span></div></div></div></section>'
            : '<section class="box"><div class="box-head">카테고리</div><div class="box-body"><div class="check-scroll">' +
                db.categories.map(function (c) { return '<label><input type="radio" name="category" value="' + esc(c.slug) + '"' + (it.category === c.slug ? " checked" : "") + "> " + esc(c.name) + "</label>"; }).join("") +
              "</div></div></section>") +
          '<section class="box"><div class="box-head">관련 글</div><div class="box-body"><div class="check-scroll">' +
            db.posts.filter(function (p) { return p.slug !== it.slug; }).map(function (p) {
              return '<label><input type="checkbox" name="related" value="' + esc(p.slug) + '"' + ((it.related || []).indexOf(p.slug) > -1 ? " checked" : "") + "> " + esc(p.title) + "</label>";
            }).join("") +
          '</div><span class="help">' + (isCol ? "칼럼 하단에 ‘연결된 정보 글’로 표시됩니다." : "3개 안팎을 권장합니다. 부족하면 같은 카테고리 글로 자동 보충됩니다.") + "</span></div></section>" +
        "</aside>" +
      "</form>";

    var form = $("#editor");

    // FAQ 반복 입력
    function faqRow(f) {
      var d = document.createElement("div");
      d.className = "faq-row";
      d.innerHTML = '<input class="faq-q" placeholder="질문" value="' + esc(f.q || "") + '"><textarea class="faq-a" rows="2" placeholder="답변">' + esc(f.a || "") + '</textarea><button type="button" class="link-btn link-danger faq-remove">질문 삭제</button>';
      d.querySelector(".faq-remove").addEventListener("click", function () { d.remove(); });
      return d;
    }
    if (!isCol) {
      var fl = $("#faq-list");
      (it.faq || []).forEach(function (f) { fl.appendChild(faqRow(f)); });
      $("#faq-add").addEventListener("click", function () { fl.appendChild(faqRow({})); fl.lastChild.querySelector("input").focus(); });
    }

    // 슬러그 자동 제안 (영문/숫자만 추출)
    form.slug.addEventListener("input", function () { slugTouched = true; });
    form.title.addEventListener("input", function () {
      if (slugTouched) return;
      form.slug.value = form.title.value.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-");
    });

    function collect() {
      var o = clone(it);
      o.title = form.title.value.trim();
      o.slug = form.slug.value.trim().toLowerCase();
      o.summary = form.summary.value.trim();
      o.body = form.body.value;
      o.status = form.status.value;
      o.published = form.published.value || today();
      o.updated = form.updated.value || o.published;
      o.related = $all('input[name="related"]:checked', form).map(function (i) { return i.value; });
      if (isCol) {
        o.perspective = form.perspective.value.trim();
      } else {
        var cat = $('input[name="category"]:checked', form);
        o.category = cat ? cat.value : "";
        o.featured = form.featured.checked;
        o.keyPoints = lines(form.keyPoints.value);
        o.mistakes = lines(form.mistakes.value);
        o.checklist = lines(form.checklist.value);
        o.faq = $all(".faq-row", form).map(function (r) {
          return { q: r.querySelector(".faq-q").value.trim(), a: r.querySelector(".faq-a").value.trim() };
        }).filter(function (f) { return f.q && f.a; });
      }
      return o;
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var o = collect();
      if (!o.title) { toast("제목을 입력해 주세요.", true); form.title.focus(); return; }
      if (!o.slug) o.slug = (isCol ? "column-" : "post-") + Date.now().toString(36);
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.slug)) { toast("슬러그는 영문 소문자, 숫자, 하이픈(-)만 사용할 수 있습니다.", true); form.slug.focus(); return; }
      var clash = db[type].some(function (x) { return x.slug === o.slug && (!orig || x !== orig); });
      if (clash) { toast("같은 슬러그가 이미 있습니다. 다른 주소를 입력해 주세요.", true); form.slug.focus(); return; }
      if (!isCol && !o.category) { toast("카테고리를 선택해 주세요.", true); return; }
      if (orig && o.updated === orig.updated) o.updated = today();

      if (orig) {
        var idx = db[type].indexOf(orig);
        db[type][idx] = o;
        if (orig.slug !== o.slug) {
          ["posts", "columns"].forEach(function (t) {
            db[t].forEach(function (x) { if (x.related) x.related = x.related.map(function (s) { return s === orig.slug ? o.slug : s; }); });
          });
        }
      } else {
        db[type].unshift(o);
      }
      persist(o.status === "draft" ? "초안으로 저장했습니다." : "발행 상태로 저장했습니다. 공개 반영은 빌드 후 적용됩니다.");
      var target = "#" + type + "/edit/" + encodeURIComponent(o.slug);
      if (location.hash !== target) location.hash = target; else route();
    });

    $("#btn-preview").addEventListener("click", function () { openPreview(type, collect()); });
    if (orig) $("#btn-del").addEventListener("click", function () {
      removeItem(type, orig.slug, function () { location.hash = type; });
    });
  }

  /* ───────── 미리보기 ───────── */
  function openPreview(type, x) {
    if (!x) return;
    var isCol = type === "columns";
    var r = MD.render(x.body);
    var list = function (arr) { return arr && arr.length ? "<ul>" + arr.map(function (i) { return "<li>" + MD.inline(i) + "</li>"; }).join("") + "</ul>" : ""; };
    var modal = document.createElement("div");
    modal.className = "modal";
    modal.innerHTML =
      '<div class="modal-panel" role="dialog" aria-modal="true" aria-label="미리보기">' +
        '<div class="modal-head"><span>미리보기 — 실제 공개 페이지와 레이아웃이 일부 다를 수 있습니다</span><button type="button" data-close>닫기</button></div>' +
        '<article class="pv">' +
          (isCol ? '<span class="pv-badge col">운영자 칼럼</span>' : '<span class="pv-badge">' + esc(catName(x.category)) + "</span>") +
          "<h1>" + esc(x.title || "(제목 없음)") + "</h1>" +
          '<p class="pv-summary">' + esc(x.summary) + "</p>" +
          '<p class="pv-meta">글 ' + esc(db.site.owner.name) + " · 발행 " + fmt(x.published) + " · 수정 " + fmt(x.updated) + (x.status === "draft" ? " · 초안" : "") + "</p>" +
          (isCol && x.perspective ? '<div class="pv-persp"><strong>이 칼럼의 관점</strong><br>' + MD.inline(x.perspective) + "</div>" : "") +
          (!isCol && x.keyPoints && x.keyPoints.length ? '<div class="pv-key"><strong>핵심 요약</strong>' + list(x.keyPoints) + "</div>" : "") +
          r.html +
          (!isCol && x.mistakes && x.mistakes.length ? "<h2>초보자가 자주 하는 실수</h2>" + list(x.mistakes) : "") +
          (!isCol && x.checklist && x.checklist.length ? "<h2>체크리스트</h2>" + list(x.checklist) : "") +
          (!isCol && x.faq && x.faq.length ? "<h2>자주 묻는 질문</h2>" + x.faq.map(function (f) { return "<details><summary>" + esc(f.q) + "</summary><p>" + MD.inline(f.a) + "</p></details>"; }).join("") : "") +
          '<p class="pv-note">목차 ' + r.toc.length + "개 섹션 · 이 미리보기는 브라우저에서만 렌더링되며 공개 사이트에는 빌드 후 반영됩니다.</p>" +
        "</article>" +
      "</div>";
    function close() { modal.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    modal.addEventListener("click", function (e) { if (e.target === modal || e.target.hasAttribute("data-close")) close(); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(modal);
    modal.querySelector("[data-close]").focus();
  }

  /* ───────── 카테고리 ───────── */
  function viewCategories(view, editSlug) {
    var editing = editSlug ? db.categories.find(function (c) { return c.slug === editSlug; }) : null;
    var c = editing || { slug: "", name: "", short: "", icon: "sprout", description: "", intro: [] };
    var count = function (slug) { return db.posts.filter(function (p) { return p.category === slug; }).length; };

    view.innerHTML =
      '<div class="page-title"><h1>카테고리</h1></div>' +
      '<div class="dash-grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1.4fr)">' +
        '<form class="box" id="cat-form"><div class="box-head">' + (editing ? "카테고리 편집" : "새 카테고리 추가") + '</div><div class="box-body">' +
          '<div class="field"><label>이름</label><input type="text" name="name" value="' + esc(c.name) + '" required></div>' +
          '<div class="field"><label>메뉴용 짧은 이름</label><input type="text" name="short" value="' + esc(c.short) + '"><small>상단 메뉴와 배지에 표시됩니다.</small></div>' +
          '<div class="field"><label>슬러그</label><input type="text" name="slug" value="' + esc(c.slug) + '"' + (editing ? " readonly" : "") + ' placeholder="english-slug"><small>' + (editing ? "기존 카테고리의 주소는 글 연결 보호를 위해 변경할 수 없습니다." : "주소에 사용됩니다: /categories/슬러그/") + "</small></div>" +
          '<div class="field"><label>아이콘</label><select name="icon">' + ICONS.map(function (i) { return '<option' + (c.icon === i ? " selected" : "") + ">" + i + "</option>"; }).join("") + "</select></div>" +
          '<div class="field"><label>한 줄 설명</label><textarea name="description" rows="2">' + esc(c.description) + "</textarea></div>" +
          '<div class="field"><label>카테고리 소개 글</label><textarea name="intro" rows="6">' + esc((c.intro || []).join("\n\n")) + "</textarea><small>카테고리 페이지 상단에 표시됩니다. 빈 줄로 문단을 나눕니다. 얇은 중복 페이지처럼 보이지 않도록 2문단 이상을 권장합니다.</small></div>" +
        '</div><div class="box-foot">' + (editing ? '<a href="#categories">취소</a>' : "<span></span>") + '<button class="btn btn-primary" type="submit">' + (editing ? "변경 저장" : "카테고리 추가") + "</button></div></form>" +
        '<table class="wp-table"><thead><tr><th>이름</th><th>슬러그</th><th>글 수</th></tr></thead><tbody>' +
          db.categories.map(function (x) {
            return '<tr><td class="title-cell"><a class="row-title" href="#categories/' + encodeURIComponent(x.slug) + '">' + esc(x.name) + '</a><div class="muted">' + esc(x.description) + '</div>' +
              '<div class="row-actions"><a href="#categories/' + encodeURIComponent(x.slug) + '">편집</a><a href="/categories/' + encodeURIComponent(x.slug) + '/" target="_blank" rel="noopener">보기</a><button type="button" class="link-btn link-danger" data-delcat="' + esc(x.slug) + '">삭제</button></div></td>' +
              '<td data-label="슬러그" class="muted">' + esc(x.slug) + '</td><td data-label="글 수">' + count(x.slug) + "</td></tr>";
          }).join("") +
        "</tbody></table>" +
      "</div>";

    $("#cat-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target;
      var o = {
        slug: f.slug.value.trim().toLowerCase(),
        name: f.name.value.trim(),
        short: f.short.value.trim() || f.name.value.trim(),
        icon: f.icon.value,
        description: f.description.value.trim(),
        intro: f.intro.value.split(/\n\s*\n/).map(function (s) { return s.replace(/\s*\n\s*/g, " ").trim(); }).filter(Boolean),
      };
      if (!o.name) return toast("이름을 입력해 주세요.", true);
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.slug)) return toast("슬러그는 영문 소문자, 숫자, 하이픈만 사용할 수 있습니다.", true);
      if (editing) {
        db.categories[db.categories.indexOf(editing)] = o;
      } else {
        if (db.categories.some(function (x) { return x.slug === o.slug; })) return toast("같은 슬러그의 카테고리가 이미 있습니다.", true);
        db.categories.push(o);
      }
      persist(editing ? "카테고리를 수정했습니다." : "카테고리를 추가했습니다.");
      location.hash = "categories";
      if (!editing) viewCategories(view);
    });
    $all("[data-delcat]", view).forEach(function (b) {
      b.addEventListener("click", function () {
        var s = b.dataset.delcat;
        var n = count(s);
        if (n) return toast("이 카테고리에 글이 " + n + "개 있습니다. 글의 카테고리를 먼저 옮겨 주세요.", true);
        if (!confirm("카테고리를 삭제할까요?")) return;
        db.categories = db.categories.filter(function (x) { return x.slug !== s; });
        persist("카테고리를 삭제했습니다.");
        viewCategories(view);
      });
    });
  }

  /* ───────── 사이트 설정 ───────── */
  function viewSettings(view) {
    var s = db.site;
    var field = function (label, name, value, type, help) {
      return '<div class="field"><label for="s-' + name + '">' + label + '</label><input id="s-' + name + '" type="' + (type || "text") + '" name="' + name + '" value="' + esc(value) + '">' + (help ? "<small>" + help + "</small>" : "") + "</div>";
    };
    var color = function (label, name, value) {
      return '<div class="field"><label>' + label + '</label><div class="color-row"><input type="color" data-sync="' + name + '" value="' + esc(value) + '"><input type="text" name="' + name + '" value="' + esc(value) + '" pattern="#[0-9a-fA-F]{6}"></div></div>';
    };
    view.innerHTML =
      '<div class="page-title"><h1>사이트 설정</h1></div>' +
      '<div class="notice-inline">여기서 바꾼 값은 이 브라우저에 저장됩니다. 공개 사이트에 반영하려면 <a href="#data">JSON 내보내기</a> 후 빌드하거나, <span class="mono">data/site.config.js</span>를 직접 수정하세요.</div>' +
      '<form class="box" id="site-form"><div class="box-body">' +
        '<div class="form-grid">' +
          field("사이트명", "name", s.name) +
          field("기본 도메인", "url", s.url, "url", "canonical, sitemap.xml, Open Graph 주소에 사용됩니다. 끝에 / 없이 입력하세요.") +
        "</div>" +
        field("한줄 소개", "tagline", s.tagline) +
        '<div class="field"><label for="s-description">사이트 설명</label><textarea id="s-description" name="description" rows="2">' + esc(s.description) + "</textarea></div>" +
        '<div class="form-grid">' +
          field("운영자명", "ownerName", s.owner.name, "text", "푸터, 글 하단 편집자 박스, 칼럼 작성자에 표시됩니다.") +
          field("연락 이메일", "email", s.email, "email", "문의 페이지와 푸터에 표시되는 유일한 연락 수단입니다.") +
        "</div>" +
        '<div class="field"><label for="s-ownerBio">운영자 소개 문구</label><textarea id="s-ownerBio" name="ownerBio" rows="2">' + esc(s.owner.bio) + "</textarea></div>" +
        '<div class="form-grid">' + color("메인 컬러", "main", s.colors.main) + color("서브 컬러", "sub", s.colors.sub) + "</div>" +
        '<div class="swatch-preview" id="swatch"></div>' +
      '</div><div class="box-foot"><span class="help" style="margin:0">마지막 저장: ' + (db._savedAt ? new Date(db._savedAt).toLocaleString("ko-KR") : "기본 데이터") + '</span><button class="btn btn-primary" type="submit">설정 저장</button></div></form>';

    var f = $("#site-form");
    function swatch() {
      $("#swatch").innerHTML = '<span class="sw-btn" style="background:' + esc(f.main.value) + '">메인 버튼</span><span class="sw-badge" style="color:' + esc(f.main.value) + ";background:" + esc(f.main.value) + '22">카테고리 배지</span><span class="sw-badge" style="color:#5a3b06;background:' + esc(f.sub.value) + '33;border-left:3px solid ' + esc(f.sub.value) + '">칼럼 배지</span>';
    }
    $all("[data-sync]", f).forEach(function (picker) {
      var text = f[picker.dataset.sync];
      picker.addEventListener("input", function () { text.value = picker.value; swatch(); });
      text.addEventListener("input", function () { if (/^#[0-9a-f]{6}$/i.test(text.value)) { picker.value = text.value; swatch(); } });
    });
    swatch();

    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!f.name.value.trim()) return toast("사이트명을 입력해 주세요.", true);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) return toast("올바른 이메일 형식이 아닙니다.", true);
      if (!/^#[0-9a-f]{6}$/i.test(f.main.value) || !/^#[0-9a-f]{6}$/i.test(f.sub.value)) return toast("색상은 #RRGGBB 형식으로 입력해 주세요.", true);
      s.name = f.name.value.trim();
      s.url = f.url.value.trim().replace(/\/+$/, "");
      s.tagline = f.tagline.value.trim();
      s.description = f.description.value.trim();
      s.owner.name = f.ownerName.value.trim() || s.owner.name;
      s.owner.bio = f.ownerBio.value.trim();
      s.email = f.email.value.trim();
      s.colors.main = f.main.value;
      s.colors.sub = f.sub.value;
      persist("사이트 설정을 저장했습니다.");
      renderShell();
      route();
    });
  }

  /* ───────── 데이터 관리 ───────── */
  function viewData(view) {
    var modified = !!storage.load();
    view.innerHTML =
      '<div class="page-title"><h1>데이터 관리</h1></div>' +
      (modified
        ? '<div class="notice-inline warn">이 브라우저에 수정본이 저장되어 있습니다' + (db._savedAt ? " (마지막 저장: " + new Date(db._savedAt).toLocaleString("ko-KR") + ")" : "") + ".</div>"
        : '<div class="notice-inline ok">기본 데이터 상태입니다. 아직 이 브라우저에서 수정한 내용이 없습니다.</div>') +
      '<div class="dash-grid">' +
        "<div>" +
          '<section class="box"><div class="box-head">JSON 내보내기</div><div class="box-body"><p style="margin-top:0">사이트 설정, 카테고리, 글, 칼럼 전체를 <span class="mono">content.json</span> 파일로 내려받습니다. 백업 용도로도 사용하세요.</p><button class="btn btn-primary" id="export">content.json 내려받기</button></div></section>' +
          '<section class="box"><div class="box-head">JSON 가져오기</div><div class="box-body"><p style="margin-top:0">이전에 내보낸 파일을 불러와 이 브라우저의 데이터를 교체합니다.</p><input type="file" id="import" accept="application/json,.json"></div></section>' +
          '<section class="box"><div class="box-head">기본 데이터로 초기화</div><div class="box-body"><p style="margin-top:0">이 브라우저에 저장된 수정본을 지우고 사이트 기본 데이터(data/*.js)를 다시 불러옵니다.</p><button class="btn btn-danger" id="reset">초기화</button></div></section>' +
        "</div>" +
        "<div>" +
          '<section class="box"><div class="box-head">공개 사이트에 반영하는 방법</div><div class="box-body"><ol class="steps">' +
            "<li>왼쪽의 <strong>content.json 내려받기</strong>를 누릅니다.</li>" +
            "<li>내려받은 파일을 프로젝트의 <code>data/content.json</code> 위치에 저장합니다.</li>" +
            "<li>터미널에서 <code>node build.js</code>를 실행합니다. content.json이 있으면 data/*.js 대신 이 내용으로 페이지를 생성합니다.</li>" +
            "<li>생성된 <code>dist/</code> 폴더를 호스팅 서비스에 다시 배포합니다.</li>" +
          '</ol><p class="help">원본 데이터 파일(data/*.js)을 직접 고치고 싶다면 content.json의 각 항목을 해당 파일에 옮겨 적은 뒤 content.json을 삭제하면 됩니다.</p></div></section>' +
          '<section class="box"><div class="box-head">이 관리자 화면의 한계</div><div class="box-body"><ul class="steps">' +
            "<li>로그인은 데모용이며 실제 보안 인증이 아닙니다. 누구나 /admin/에 접속해 이 브라우저 안에서 편집 화면을 볼 수 있습니다.</li>" +
            "<li>데이터베이스가 없어 편집 내용은 이 브라우저에만 저장되고, 다른 사람이나 다른 기기와 공유되지 않습니다.</li>" +
            "<li>워드프레스와 같은 기능을 제공하지 않으며, 편집 경험만 비슷하게 구성한 정적 CMS-lite입니다.</li>" +
            "<li>여러 사람이 실제로 함께 편집하려면 Supabase·Firebase 같은 백엔드, 또는 Decap CMS 같은 Git 기반 CMS로 확장할 수 있습니다. (admin.js의 storage 객체가 교체 지점입니다)</li>" +
          "</ul></div></section>" +
        "</div>" +
      "</div>";

    $("#export").addEventListener("click", function () {
      var out = { site: db.site, categories: db.categories, posts: db.posts, columns: db.columns, exportedAt: new Date().toISOString() };
      var blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "content.json";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
      toast("content.json 파일을 내려받았습니다.");
    });

    $("#import").addEventListener("change", function (e) {
      var file = e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          var ok = data && data.site && data.site.owner && Array.isArray(data.categories) && Array.isArray(data.posts) && Array.isArray(data.columns);
          if (!ok) throw new Error("형식 오류");
          if (!confirm("글 " + data.posts.length + "개, 칼럼 " + data.columns.length + "개, 카테고리 " + data.categories.length + "개를 불러옵니다.\n현재 브라우저의 데이터는 교체됩니다. 계속할까요?")) return;
          db = { site: data.site, categories: data.categories, posts: data.posts, columns: data.columns };
          persist("JSON 데이터를 불러왔습니다.");
          renderShell();
          route();
        } catch (err) {
          toast("올바른 content.json 파일이 아닙니다. (site, categories, posts, columns 필요)", true);
        }
      };
      reader.readAsText(file);
    });

    $("#reset").addEventListener("click", function () {
      if (!confirm("이 브라우저에 저장된 수정본을 모두 지우고 기본 데이터로 되돌릴까요?\n내보내지 않은 변경 사항은 복구할 수 없습니다.")) return;
      storage.clear();
      db = clone(DEFAULTS);
      toast("기본 데이터로 초기화했습니다.");
      renderShell();
      route();
    });
  }

  /* ───────── 시작 ───────── */
  if (getSession()) { renderShell(); route(); } else { renderLogin(); }
})();
