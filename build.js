#!/usr/bin/env node
/*
 * 그린하우스노트 정적 사이트 생성기 (외부 패키지 없음)
 *   node build.js         → dist/ 에 전체 사이트 생성
 *   node build.js serve   → 생성 후 http://localhost:4000 에서 미리보기 (관리자 포함)
 *   node build.js --admin → 관리자(/admin/)를 포함해 생성 (기본 빌드는 배포용이라 관리자 제외)
 *
 * 데이터: data/*.js  (data/content.json 이 있으면 관리자에서 내보낸 내용으로 덮어씀)
 */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const http = require("http");
const MD = require("./src/assets/js/md.js");

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");
const SRC = path.join(ROOT, "src");
const DATA_FILES = ["site.config.js", "categories.js", "posts.js", "columns.js", "pages.js"];
// 배포용 기본 빌드에는 관리자 화면과 관련 마크업을 넣지 않음
const WITH_ADMIN = process.argv[2] === "serve" || process.argv.includes("--admin");
const adminOnly = (html) => (WITH_ADMIN ? html : "");
const ADMIN_ASSETS = ["admin.js", "admin.css"];

/* ───────── 데이터 로드 ───────── */
function loadData() {
  const ctx = { window: {} };
  vm.createContext(ctx);
  for (const f of DATA_FILES) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "data", f), "utf8"), ctx, { filename: f });
  }
  const d = JSON.parse(JSON.stringify(ctx.window.GHN));
  const override = path.join(ROOT, "data", "content.json");
  if (fs.existsSync(override)) {
    const o = JSON.parse(fs.readFileSync(override, "utf8"));
    for (const k of ["site", "categories", "posts", "columns"]) if (o[k]) d[k] = o[k];
    console.log("· data/content.json 내용을 적용했습니다.");
  }
  return d;
}

/* ───────── 유틸 ───────── */
const esc = MD.esc;
const fmtDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  return `${y}년 ${+m}월 ${+d}일`;
};
const lastDate = (x) => x.updated || x.published;
const byRecent = (a, b) => lastDate(b).localeCompare(lastDate(a));
const json = (o) => JSON.stringify(o).replace(/</g, "\\u003c");

const ICONS = {
  leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  sprout: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
  droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>',
  scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const icon = (name, cls = "icon") =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.leaf}</svg>`;

/* ───────── 빌드 ───────── */
function build() {
  const D = loadData();
  const S = D.site;
  const OWNER = S.owner.name;
  const cats = D.categories;
  const catMap = Object.fromEntries(cats.map((c) => [c.slug, c]));
  const fill = (s) =>
    String(s)
      .replace(/\{\{SITE_NAME\}\}/g, S.name)
      .replace(/\{\{EMAIL\}\}/g, S.email)
      .replace(/\{\{OWNER\}\}/g, OWNER)
      .replace(/\{\{URL\}\}/g, S.url);

  const posts = D.posts
    .filter((p) => p.status !== "draft")
    .map((p) => ({ ...p, ...MD.render(p.body), url: `/posts/${p.slug}/` }))
    .sort(byRecent);
  const columns = D.columns
    .filter((c) => c.status !== "draft")
    .map((c) => ({ ...c, ...MD.render(c.body), url: `/columns/${c.slug}/` }))
    .sort(byRecent);
  const postMap = Object.fromEntries(posts.map((p) => [p.slug, p]));
  const pageMap = Object.fromEntries(D.pages.map((p) => [p.slug, p]));
  const siteUpdated = [...posts, ...columns].map(lastDate).sort().pop();

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  const sitemap = [];

  function emit(urlPath, html, opts = {}) {
    const file = urlPath.endsWith("/")
      ? path.join(DIST, urlPath, "index.html")
      : path.join(DIST, urlPath);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, html);
    if (!opts.noindex) sitemap.push({ loc: urlPath, lastmod: opts.lastmod || siteUpdated, priority: opts.priority || "0.6" });
  }

  /* ── 공통 레이아웃 ── */
  const NAV = [
    ...cats.map((c) => ({ href: `/categories/${c.slug}/`, label: c.short })),
    { href: "/columns/", label: "칼럼" },
    { href: "/about/", label: "소개" },
  ];

  function header(current) {
    return `${adminOnly(`
<div class="admin-strip" data-admin-only>
  <div class="container">관리자 모드(데모) 사용 중 · <a href="/admin/">대시보드</a> · <a href="/admin/#columns/new">새 칼럼 작성</a></div>
</div>`)}
<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="/" aria-label="${esc(S.name)} 홈">
      <span class="brand-mark">${icon("leaf")}</span>
      <span class="brand-name">${esc(S.name)}</span>
    </a>
    <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">${icon("menu")}<span class="sr-only">메뉴 열기</span></button>
    <nav id="site-nav" class="site-nav" aria-label="주요 메뉴">
      <ul>${NAV.map((n) => `<li><a href="${n.href}"${current && current.startsWith(n.href) ? ' aria-current="page"' : ""}>${esc(n.label)}</a></li>`).join("")}</ul>
    </nav>
  </div>
</header>`;
  }

  function footer() {
    return `
<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <a class="brand" href="/"><span class="brand-mark">${icon("leaf")}</span><span class="brand-name">${esc(S.name)}</span></a>
      <p>${esc(S.tagline)}</p>
      <p class="footer-owner">운영 · <a href="/author/" class="owner-link">${esc(OWNER)}</a><br>문의 · <a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p>
    </div>
    <div>
      <h2 class="footer-title">카테고리</h2>
      <ul>${cats.map((c) => `<li><a href="/categories/${c.slug}/">${esc(c.name)}</a></li>`).join("")}</ul>
    </div>
    <div>
      <h2 class="footer-title">사이트 안내</h2>
      <ul>
        <li><a href="/about/">사이트 소개</a></li>
        <li><a href="/author/">운영자 소개</a></li>
        <li><a href="/columns/">운영자 칼럼</a></li>
        <li><a href="/contact/">문의하기</a></li>
        <li><a href="/sitemap/">사이트맵</a></li>
      </ul>
    </div>
    <div>
      <h2 class="footer-title">정책</h2>
      <ul>
        <li><a href="/privacy/">개인정보처리방침</a></li>
        <li><a href="/terms/">이용약관</a></li>
        <li><a href="/disclaimer/">면책고지</a></li>
      </ul>
    </div>
  </div>
  <div class="container footer-bottom">
    <p>© ${S.since}${new Date().getFullYear() > S.since ? "–" + new Date().getFullYear() : ""} ${esc(S.name)}. 운영자 <a href="/author/" class="owner-link">${esc(OWNER)}</a>. 모든 콘텐츠의 무단 전재를 금합니다.</p>
  </div>
</footer>`;
  }

  function breadcrumbs(items) {
    if (!items) return { html: "", ld: null };
    const all = [{ name: "홈", url: "/" }, ...items];
    const html = `<nav class="breadcrumb" aria-label="현재 위치"><ol>${all
      .map((b, i) =>
        i === all.length - 1
          ? `<li aria-current="page">${esc(b.name)}</li>`
          : `<li><a href="${b.url}">${esc(b.name)}</a></li>`
      )
      .join("")}</ol></nav>`;
    const ld = {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: all.map((b, i) => ({ "@type": "ListItem", position: i + 1, name: b.name, item: S.url + b.url })),
    };
    return { html, ld };
  }

  function layout({ title, description, urlPath, body, crumbs, jsonld = [], ogType = "website", noindex, bodyClass = "", serif, fullTitle }) {
    const bc = breadcrumbs(crumbs);
    const lds = [...jsonld, bc.ld].filter(Boolean);
    const docTitle = fullTitle || `${title} | ${S.name}`;
    const canonical = S.url + urlPath;
    return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1491223620328127"
     crossorigin="anonymous"></script>
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-MHP5NR87"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<title>${esc(docTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta name="robots" content="${noindex ? "noindex, follow" : "index, follow"}">
<meta name="author" content="${esc(OWNER)}">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(S.name)}">
<meta property="og:title" content="${esc(docTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(docTitle)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="theme-color" content="${S.colors.main}">
<link rel="icon" href="/assets/icons/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
${serif ? '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&display=swap">' : ""}
<link rel="stylesheet" href="/assets/css/style.css">
<style>:root{--main:${S.colors.main};--sub:${S.colors.sub};}</style>
${adminOnly(`<script>try{var s=JSON.parse(localStorage.getItem("ghn_admin_session")||"null");if(s&&s.active)document.documentElement.classList.add("is-admin")}catch(e){}</script>`)}
${lds.map((o) => `<script type="application/ld+json">${json(o)}</script>`).join("\n")}
</head>
<body class="${bodyClass}">
<a class="skip-link" href="#main">본문 바로가기</a>
${header(urlPath)}
<main id="main">
${bc.html ? `<div class="container">${bc.html}</div>` : ""}
${body}
</main>
${footer()}
<script src="/assets/js/site.js" defer></script>
</body>
</html>`;
  }

  /* ── 컴포넌트 ── */
  const catBadge = (slug) => {
    const c = catMap[slug];
    return c ? `<a class="badge" href="/categories/${c.slug}/">${esc(c.short)}</a>` : "";
  };
  const dateLine = (x) =>
    x.updated && x.updated !== x.published
      ? `<time datetime="${x.updated}">${fmtDate(x.updated)} 수정</time>`
      : `<time datetime="${x.published}">${fmtDate(x.published)}</time>`;

  const postCard = (p) => `
<article class="card post-card">
  <div class="card-top">${catBadge(p.category)}${dateLine(p)}</div>
  <h3 class="card-title"><a href="${p.url}">${esc(p.title)}</a></h3>
  <p class="card-text">${esc(p.summary)}</p>
</article>`;

  const columnCard = (c) => `
<article class="card column-card">
  <div class="card-top"><span class="badge badge-column">운영자 칼럼</span>${dateLine(c)}</div>
  <h3 class="card-title serif"><a href="${c.url}">${esc(c.title)}</a></h3>
  <p class="card-text">${esc(c.summary)}</p>
  <p class="card-byline">글 · ${esc(OWNER)}</p>
</article>`;

  const ownerBox = (heading = "이 글을 정리한 사람") => `
<aside class="owner-box" aria-label="운영자 소개">
  <div class="avatar" aria-hidden="true">${esc(OWNER.charAt(0).toUpperCase())}</div>
  <div>
    <p class="owner-box-label">${esc(heading)}</p>
    <p class="owner-box-name"><a href="/author/" class="owner-link">${esc(OWNER)}</a> <span>· ${esc(S.name)} 운영자</span></p>
    <p class="owner-box-bio">${esc(S.owner.bio)} 내용에 대한 정정 요청이나 질문은 <a href="/contact/">문의하기</a>로 보내 주세요.</p>
    <p class="owner-box-links"><a href="/author/">운영자 소개와 칼럼 보기 →</a></p>
  </div>
</aside>`;

  const principlesList = () => `
<div class="principles">${S.principles
    .map((p, i) => `<div class="principle"><span class="principle-num">${String(i + 1).padStart(2, "0")}</span><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div>`)
    .join("")}</div>`;

  const adminBranch = (visitorText) => `
<div class="admin-branch">
  <p class="branch-visitor" data-visitor-only>${icon("list")} ${esc(visitorText)}</p>
${adminOnly(`  <div class="branch-admin" data-admin-only>
    <p>${icon("pen")} 관리자 모드(데모)로 접속 중입니다. 새 관점 글을 바로 작성할 수 있습니다.</p>
    <a class="btn btn-primary" href="/admin/#columns/new">새 칼럼 작성하기</a>
  </div>`)}
</div>`;

  const orgLd = { "@type": "Organization", name: S.name, url: S.url, logo: { "@type": "ImageObject", url: S.url + "/assets/icons/favicon.svg" } };
  const personLd = { "@type": "Person", name: OWNER, url: S.url + "/author/" };

  /* ── 홈 ── */
  {
    const latest = posts.slice(0, 6);
    const latestSet = new Set(latest.map((p) => p.slug));
    const featured = posts.filter((p) => p.featured && !latestSet.has(p.slug)).slice(0, 4);
    const body = `
<section class="hero">
  <div class="container hero-inner">
    <div class="hero-copy">
      <p class="eyebrow">${esc(S.topic)} 정보 사이트</p>
      <h1>${esc(S.tagline)}</h1>
      <p class="hero-lede">${esc(S.description)}</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="/categories/beginner/">입문 가이드부터 읽기</a>
        <a class="btn btn-ghost" href="/categories/">전체 카테고리</a>
      </div>
    </div>
    <div class="hero-panel" aria-label="이 사이트에서 다루는 내용">
      <p class="hero-panel-title">이런 질문에 답합니다</p>
      <ul>
        <li>${icon("droplet")}<span>물은 날짜가 아니라 무엇을 보고 줘야 할까?</span></li>
        <li>${icon("sun")}<span>북향 방, 거실 안쪽에서도 키울 수 있을까?</span></li>
        <li>${icon("search")}<span>잎이 노래졌을 때 원인을 어떻게 구분할까?</span></li>
        <li>${icon("scissors")}<span>웃자란 줄기는 잘라서 번식할 수 있을까?</span></li>
      </ul>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head"><h2>주제별로 찾아보기</h2><a href="/categories/">전체 보기 →</a></div>
    <div class="cat-grid">${cats
      .map((c) => {
        const n = posts.filter((p) => p.category === c.slug).length;
        return `<a class="cat-card" href="/categories/${c.slug}/"><span class="cat-icon">${icon(c.icon)}</span><span class="cat-name">${esc(c.name)}</span><span class="cat-desc">${esc(c.description)}</span><span class="cat-count">글 ${n}편</span></a>`;
      })
      .join("")}</div>
  </div>
</section>

<section class="section section-alt">
  <div class="container">
    <div class="section-head"><h2>최근 업데이트된 글</h2><a href="/posts/">전체 글 →</a></div>
    <div class="card-grid">${latest.map(postCard).join("")}</div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head"><h2>처음이라면 먼저 읽어볼 글</h2></div>
    <div class="card-grid card-grid-2">${featured.map(postCard).join("")}</div>
  </div>
</section>

<section class="section section-alt">
  <div class="container two-col">
    <div>
      <h2>${esc(S.name)}를 운영하는 이유</h2>
      <div class="purpose-list">${S.purpose.map((p) => `<div class="purpose"><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></div>`).join("")}</div>
    </div>
    <div>
      <h2>콘텐츠 제작 기준</h2>
      <ul class="check-list">${S.principles.map((p) => `<li>${icon("check")}<span><strong>${esc(p.title)}</strong> — ${esc(p.text)}</span></li>`).join("")}</ul>
      <p class="muted-link"><a href="/about/">사이트 소개와 편집 원칙 자세히 보기 →</a></p>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head"><h2>운영자 칼럼</h2><a href="/columns/">칼럼 전체 →</a></div>
    <p class="section-desc">정보 글이 ‘방법’을 정리한다면, 칼럼은 요즘 입문자에게서 자주 보이는 질문과 관리 흐름의 변화를 운영자의 관점으로 짚어 봅니다.</p>
    <div class="card-grid">${columns.slice(0, 3).map(columnCard).join("")}</div>
  </div>
</section>

<section class="section">
  <div class="container">
    ${ownerBox("운영자 소개")}
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="cta">
      <div>
        <h2>다뤄 줬으면 하는 주제가 있나요?</h2>
        <p>궁금한 관리법, 글의 오류 제보, 내용 보완 요청을 이메일로 받고 있습니다. 보내 주신 의견은 글을 점검하고 보완할 때 참고합니다.</p>
      </div>
      <a class="btn btn-primary" href="/contact/">${icon("mail")} 문의하기</a>
    </div>
  </div>
</section>`;
    emit("/", layout({
      fullTitle: `${S.name} — ${S.tagline}`,
      description: S.description,
      urlPath: "/",
      body,
      serif: true,
      bodyClass: "page-home",
      jsonld: [{ "@context": "https://schema.org", "@type": "WebSite", name: S.name, url: S.url, description: S.description, inLanguage: "ko-KR", publisher: orgLd }],
    }), { priority: "1.0" });
  }

  /* ── 카테고리 목록 ── */
  emit("/categories/", layout({
    title: "카테고리",
    description: `${S.name}의 실내 식물 관리 정보를 ${cats.map((c) => c.name).join(", ")} 주제로 나눠 정리했습니다.`,
    urlPath: "/categories/",
    crumbs: [{ name: "카테고리", url: "/categories/" }],
    body: `
<section class="container page-head">
  <h1>카테고리</h1>
  <p class="lede">처음 식물을 키울 때 필요한 내용을 다섯 가지 주제로 나눴습니다. 입문 가이드부터 순서대로 읽어도 좋고, 지금 궁금한 주제를 먼저 골라도 됩니다.</p>
</section>
<section class="container cat-list">${cats
      .map((c) => {
        const list = posts.filter((p) => p.category === c.slug);
        return `
  <article class="cat-block">
    <div class="cat-block-head"><span class="cat-icon">${icon(c.icon)}</span><div><h2><a href="/categories/${c.slug}/">${esc(c.name)}</a></h2><p>${esc(c.description)}</p></div></div>
    <ul class="link-list">${list.map((p) => `<li><a href="${p.url}">${esc(p.title)}</a></li>`).join("")}</ul>
    <a class="more" href="/categories/${c.slug}/">${esc(c.name)} 전체 보기 →</a>
  </article>`;
      })
      .join("")}
</section>`,
  }), { priority: "0.8" });

  /* ── 카테고리 상세 ── */
  for (const c of cats) {
    const list = posts.filter((p) => p.category === c.slug);
    const others = cats.filter((x) => x.slug !== c.slug);
    emit(`/categories/${c.slug}/`, layout({
      title: `${c.name} — 실내 식물 관리 정보`,
      description: c.description,
      urlPath: `/categories/${c.slug}/`,
      crumbs: [{ name: "카테고리", url: "/categories/" }, { name: c.name, url: `/categories/${c.slug}/` }],
      jsonld: [{
        "@context": "https://schema.org", "@type": "CollectionPage", name: c.name, description: c.description, url: `${S.url}/categories/${c.slug}/`,
        mainEntity: { "@type": "ItemList", itemListElement: list.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: S.url + p.url, name: p.title })) },
      }],
      body: `
<section class="container page-head">
  <span class="cat-icon cat-icon-lg">${icon(c.icon)}</span>
  <h1>${esc(c.name)}</h1>
  ${c.intro.map((t) => `<p class="lede">${esc(t)}</p>`).join("")}
  <p class="meta-line">이 카테고리의 글 ${list.length}편 · 최근 업데이트 ${fmtDate(list.map(lastDate).sort().pop())}</p>
</section>
<section class="container section-tight">
  <div class="card-grid">${list.map(postCard).join("")}</div>
</section>
<section class="container section-tight">
  <h2 class="small-head">다른 주제도 살펴보세요</h2>
  <div class="chip-row">${others.map((o) => `<a class="chip" href="/categories/${o.slug}/">${icon(o.icon)} ${esc(o.name)}</a>`).join("")}</div>
</section>`,
    }), { lastmod: list.map(lastDate).sort().pop(), priority: "0.8" });
  }

  /* ── 전체 글 ── */
  emit("/posts/", layout({
    title: "전체 글",
    description: `${S.name}에 게시된 실내 식물 관리 정보 글 전체 목록입니다. 최근 업데이트 순으로 정렬했습니다.`,
    urlPath: "/posts/",
    crumbs: [{ name: "전체 글", url: "/posts/" }],
    body: `
<section class="container page-head">
  <h1>전체 글</h1>
  <p class="lede">게시된 정보 글 ${posts.length}편을 최근 업데이트 순으로 모았습니다. 주제별로 보려면 <a href="/categories/">카테고리</a>를 이용해 주세요.</p>
</section>
<section class="container section-tight"><div class="card-grid">${posts.map(postCard).join("")}</div></section>`,
  }), { priority: "0.7" });

  /* ── 글 상세 ── */
  for (const p of posts) {
    const c = catMap[p.category];
    const toc = [
      ...p.toc,
      p.mistakes && p.mistakes.length && { id: "mistakes", text: "초보자가 자주 하는 실수" },
      p.checklist && p.checklist.length && { id: "checklist", text: "체크리스트" },
      p.faq && p.faq.length && { id: "faq", text: "자주 묻는 질문" },
    ].filter(Boolean);
    let related = (p.related || []).map((s) => postMap[s]).filter(Boolean);
    if (related.length < 3) related = related.concat(posts.filter((x) => x.category === p.category && x.slug !== p.slug && !related.includes(x))).slice(0, 3);
    const tocHtml = `<ol>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join("")}</ol>`;
    const ld = [{
      "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.summary,
      datePublished: p.published, dateModified: lastDate(p), inLanguage: "ko-KR",
      author: personLd, publisher: orgLd, mainEntityOfPage: S.url + p.url, articleSection: c ? c.name : undefined,
    }];
    if (p.faq && p.faq.length) {
      ld.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) });
    }
    const body = `
<div class="container article-layout">
  <article class="article">
    <header class="article-head">
      ${catBadge(p.category)}
      <h1>${esc(p.title)}</h1>
      <p class="article-summary">${esc(p.summary)}</p>
      <p class="article-meta">글 <a href="/author/" class="owner-link">${esc(OWNER)}</a><span aria-hidden="true">·</span>발행 <time datetime="${p.published}">${fmtDate(p.published)}</time>${p.updated && p.updated !== p.published ? `<span aria-hidden="true">·</span>수정 <time datetime="${p.updated}">${fmtDate(p.updated)}</time>` : ""}</p>
      ${adminOnly(`<p class="admin-edit" data-admin-only><a href="/admin/#posts/edit/${p.slug}">${icon("pen")} 관리자에서 이 글 편집</a></p>`)}
    </header>

    <details class="toc toc-mobile"><summary>목차</summary>${tocHtml}</details>

    ${p.keyPoints && p.keyPoints.length ? `<section class="key-box" aria-label="핵심 요약"><h2 class="key-title">${icon("check")} 핵심 요약</h2><ul>${p.keyPoints.map((k) => `<li>${MD.inline(k)}</li>`).join("")}</ul></section>` : ""}

    <div class="prose">${p.html}</div>

    ${p.mistakes && p.mistakes.length ? `<section class="prose"><h2 id="mistakes">초보자가 자주 하는 실수</h2><ul class="mistake-list">${p.mistakes.map((m) => `<li>${icon("alert")}<span>${MD.inline(m)}</span></li>`).join("")}</ul></section>` : ""}

    ${p.checklist && p.checklist.length ? `<section class="prose"><h2 id="checklist">체크리스트</h2><ul class="checklist">${p.checklist.map((m) => `<li>${icon("check")}<span>${MD.inline(m)}</span></li>`).join("")}</ul></section>` : ""}

    ${p.faq && p.faq.length ? `<section class="prose"><h2 id="faq">자주 묻는 질문</h2><div class="faq">${p.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${MD.inline(f.a)}</p></details>`).join("")}</div></section>` : ""}

    <p class="article-note">이 글은 초보자 기준으로 이해하기 쉽게 정리되었으며, 내용은 운영 과정에서 순차적으로 보완될 수 있습니다. 식물의 종류와 키우는 환경에 따라 결과가 다를 수 있습니다.</p>

    ${ownerBox()}

    <section class="related" aria-label="관련 글">
      <h2>함께 읽으면 좋은 글</h2>
      <div class="card-grid">${related.map(postCard).join("")}</div>
    </section>
  </article>
  <aside class="article-side">
    <nav class="toc toc-desktop" aria-label="목차"><p class="toc-title">목차</p>${tocHtml}</nav>
    ${c ? `<div class="side-cat"><p class="toc-title">${esc(c.name)}</p><ul>${posts.filter((x) => x.category === c.slug && x.slug !== p.slug).map((x) => `<li><a href="${x.url}">${esc(x.title)}</a></li>`).join("")}</ul></div>` : ""}
  </aside>
</div>`;
    emit(p.url, layout({
      title: p.title,
      description: p.summary,
      urlPath: p.url,
      ogType: "article",
      crumbs: [{ name: c ? c.name : "글", url: c ? `/categories/${c.slug}/` : "/posts/" }, { name: p.title, url: p.url }],
      jsonld: ld,
      body,
      bodyClass: "page-article",
    }), { lastmod: lastDate(p), priority: "0.7" });
  }

  /* ── 칼럼 목록 ── */
  emit("/columns/", layout({
    title: "운영자 칼럼",
    description: `${S.name} 운영자 ${OWNER}가 요즘 입문자에게서 자주 보이는 질문과 실내 식물 관리 흐름의 변화를 관점 글로 정리합니다.`,
    urlPath: "/columns/",
    crumbs: [{ name: "운영자 칼럼", url: "/columns/" }],
    serif: true,
    bodyClass: "page-columns",
    body: `
<section class="container page-head column-head">
  <span class="badge badge-column">운영자 칼럼</span>
  <h1 class="serif">운영자 칼럼</h1>
  <p class="lede">정보 글이 관리 방법을 차근차근 설명한다면, 칼럼은 최근 입문자들이 많이 헷갈리는 부분과 실내 식물 관리 흐름에서 눈에 띄는 변화를 운영자 <a href="/author/" class="owner-link">${esc(OWNER)}</a>의 관점으로 짧게 정리한 글입니다.</p>
  ${adminBranch("운영자가 정리한 칼럼을 읽어보세요")}
</section>
<section class="container section-tight"><div class="card-grid">${columns.map(columnCard).join("")}</div></section>`,
  }), { priority: "0.7" });

  /* ── 칼럼 상세 ── */
  for (const col of columns) {
    const rel = (col.related || []).map((s) => postMap[s]).filter(Boolean);
    const otherCols = columns.filter((x) => x.slug !== col.slug).slice(0, 3);
    emit(col.url, layout({
      title: col.title,
      description: col.summary,
      urlPath: col.url,
      ogType: "article",
      serif: true,
      bodyClass: "page-column",
      crumbs: [{ name: "운영자 칼럼", url: "/columns/" }, { name: col.title, url: col.url }],
      jsonld: [{
        "@context": "https://schema.org", "@type": "Article", headline: col.title, description: col.summary,
        datePublished: col.published, dateModified: lastDate(col), inLanguage: "ko-KR",
        author: personLd, publisher: orgLd, mainEntityOfPage: S.url + col.url, articleSection: "운영자 칼럼",
      }],
      body: `
<div class="container column-wrap">
  <article class="article column-article">
    <header class="article-head">
      <span class="badge badge-column">운영자 칼럼</span>
      <h1 class="serif">${esc(col.title)}</h1>
      <p class="article-summary">${esc(col.summary)}</p>
      <p class="article-meta">글 <a href="/author/" class="owner-link">${esc(OWNER)}</a><span aria-hidden="true">·</span>발행 <time datetime="${col.published}">${fmtDate(col.published)}</time>${col.updated && col.updated !== col.published ? `<span aria-hidden="true">·</span>수정 <time datetime="${col.updated}">${fmtDate(col.updated)}</time>` : ""}</p>
      ${adminOnly(`<p class="admin-edit" data-admin-only><a href="/admin/#columns/edit/${col.slug}">${icon("pen")} 관리자에서 이 칼럼 편집</a></p>`)}
    </header>
    ${col.perspective ? `<aside class="perspective"><p class="perspective-label">이 칼럼의 관점</p><p>${MD.inline(col.perspective)}</p></aside>` : ""}
    <div class="prose">${col.html}</div>
    <p class="article-note">칼럼은 운영자가 최근 자주 접하는 질문과 관리 흐름을 바탕으로 정리한 관점 글입니다. 구체적인 관리 방법은 연결된 정보 글을 함께 참고해 주세요.</p>
    ${ownerBox("칼럼을 쓴 사람")}
    ${rel.length ? `<section class="related"><h2>이 칼럼과 연결된 정보 글</h2><div class="card-grid">${rel.map(postCard).join("")}</div></section>` : ""}
    <section class="related"><h2>다른 칼럼</h2><div class="card-grid">${otherCols.map(columnCard).join("")}</div></section>
  </article>
</div>`,
    }), { lastmod: lastDate(col), priority: "0.6" });
  }

  /* ── 운영자 (칼럼 허브) ── */
  emit("/author/", layout({
    title: `운영자 ${OWNER} 소개와 칼럼`,
    description: `${S.name} 운영자 ${OWNER}의 소개, 사이트 운영 목적과 편집 원칙, 운영자 칼럼과 최근 글을 한곳에서 볼 수 있습니다.`,
    urlPath: "/author/",
    crumbs: [{ name: "운영자 소개", url: "/author/" }],
    serif: true,
    bodyClass: "page-author",
    jsonld: [{ "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: { ...personLd, description: S.owner.bio, worksFor: orgLd } }],
    body: `
<section class="container author-hero">
  <div class="avatar avatar-lg" aria-hidden="true">${esc(OWNER.charAt(0).toUpperCase())}</div>
  <div>
    <p class="eyebrow">${esc(S.name)} 운영자</p>
    <h1>${esc(OWNER)}</h1>
    <p class="lede">${esc(S.owner.bio)}</p>
    <p class="author-contact">${icon("mail")} <a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p>
  </div>
</section>

<section class="container">
  ${adminBranch("운영자가 정리한 칼럼을 읽어보세요")}
</section>

<section class="container section-tight">
  <div class="section-head"><h2>운영자 칼럼</h2><a href="/columns/">칼럼 전체 →</a></div>
  <div class="card-grid">${columns.map(columnCard).join("")}</div>
</section>

<section class="container section-tight two-col">
  <div class="prose">
    <h2>운영자 소개</h2>
    ${S.owner.intro.map((t) => `<p>${esc(t)}</p>`).join("")}
    <h2>사이트 운영 목적</h2>
    <ul>${S.purpose.map((p) => `<li><strong>${esc(p.title)}</strong> — ${esc(p.text)}</li>`).join("")}</ul>
  </div>
  <div class="prose">
    <h2>다루는 주제</h2>
    <ul>${cats.map((c) => `<li><a href="/categories/${c.slug}/">${esc(c.name)}</a> — ${esc(c.description)}</li>`).join("")}</ul>
    <h2>다루지 않는 주제</h2>
    <p>식물 섭취나 약용, 반려동물·사람의 건강과 관련된 판단은 다루지 않습니다. 이런 내용이 필요할 때는 수의사, 의료인 등 해당 분야 전문가에게 확인하시기 바랍니다.</p>
  </div>
</section>

<section class="container section-tight">
  <h2>편집 원칙</h2>
  ${principlesList()}
</section>

<section class="container section-tight">
  <div class="section-head"><h2>운영자가 최근 업데이트한 글</h2><a href="/posts/">전체 글 →</a></div>
  <div class="card-grid">${posts.slice(0, 6).map(postCard).join("")}</div>
</section>`,
  }), { priority: "0.7" });

  /* ── 사이트 소개 ── */
  {
    const pg = pageMap.about;
    emit("/about/", layout({
      title: pg.title,
      description: fill(pg.description),
      urlPath: "/about/",
      crumbs: [{ name: pg.title, url: "/about/" }],
      jsonld: [{ "@context": "https://schema.org", "@type": "AboutPage", name: pg.title, url: S.url + "/about/", publisher: orgLd }],
      body: `
<section class="container page-head"><h1>${esc(pg.title)}</h1><p class="lede">${esc(S.description)}</p></section>
<section class="container section-tight"><div class="purpose-grid">${S.purpose.map((p) => `<div class="purpose card"><h2 class="h3">${esc(p.title)}</h2><p>${esc(p.text)}</p></div>`).join("")}</div></section>
<section class="container section-tight narrow prose">${MD.render(fill(pg.body)).html}</section>
<section class="container section-tight"><h2>편집 원칙</h2>${principlesList()}</section>
<section class="container section-tight narrow">${ownerBox("운영자")}</section>`,
    }), { lastmod: pg.updated, priority: "0.5" });
  }

  /* ── 정책 페이지 ── */
  for (const slug of ["privacy", "terms", "disclaimer"]) {
    const pg = pageMap[slug];
    emit(`/${slug}/`, layout({
      title: pg.title,
      description: fill(pg.description),
      urlPath: `/${slug}/`,
      crumbs: [{ name: pg.title, url: `/${slug}/` }],
      body: `
<section class="container page-head narrow"><h1>${esc(pg.title)}</h1><p class="meta-line">시행일 ${fmtDate(pg.effective)} · 최종 수정 ${fmtDate(pg.updated)}</p></section>
<section class="container narrow prose policy">${MD.render(fill(pg.body)).html}</section>`,
    }), { lastmod: pg.updated, priority: "0.3" });
  }

  /* ── 문의 ── */
  emit("/contact/", layout({
    title: "문의하기",
    description: `${S.name}에 글 오류 제보, 내용 보완 요청, 다뤄 줬으면 하는 주제를 이메일로 보내실 수 있습니다.`,
    urlPath: "/contact/",
    crumbs: [{ name: "문의하기", url: "/contact/" }],
    jsonld: [{ "@context": "https://schema.org", "@type": "ContactPage", name: "문의하기", url: S.url + "/contact/" }],
    body: `
<section class="container page-head narrow">
  <h1>문의하기</h1>
  <p class="lede">${esc(S.name)}는 이메일로 문의를 받습니다. 글의 오류나 오래된 정보 제보, 다뤄 줬으면 하는 주제, 제휴 관련 문의 모두 아래 주소로 보내 주세요.</p>
</section>
<section class="container narrow contact-grid">
  <div class="card contact-card">
    <h2 class="h3">${icon("mail")} 이메일 문의</h2>
    <p class="contact-email"><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></p>
    <ul class="plain-list">
      <li>보통 영업일 기준 며칠 안에 확인하지만, 운영 상황에 따라 답장이 늦어질 수 있습니다.</li>
      <li>오류 제보 시 해당 글의 제목이나 주소를 함께 적어 주시면 확인이 빠릅니다.</li>
      <li>식물 상태 진단을 원하실 경우 사진과 키우는 환경(창 방향, 물 주는 방식)을 알려 주시면 일반적인 관점에서 참고 의견을 드릴 수 있습니다. 정확한 진단을 보장하지는 않습니다.</li>
    </ul>
  </div>
  <form class="card contact-form" id="contact-form" data-email="${esc(S.email)}" novalidate>
    <h2 class="h3">메일 작성 도우미</h2>
    <p class="form-note">이 양식은 서버로 전송되지 않습니다. ‘메일 앱에서 열기’를 누르면 입력한 내용이 채워진 상태로 기기의 기본 메일 앱이 열립니다.</p>
    <label>문의 유형
      <select name="type">
        <option>글 오류·정정 제보</option>
        <option>다뤄 줬으면 하는 주제</option>
        <option>식물 관리 질문</option>
        <option>제휴·기타 문의</option>
      </select>
    </label>
    <label>이름 또는 닉네임 <input name="name" type="text" autocomplete="nickname"></label>
    <label>내용 <textarea name="message" rows="6" required placeholder="문의하실 내용을 적어 주세요."></textarea></label>
    <button class="btn btn-primary" type="submit">메일 앱에서 열기</button>
    <p class="form-status" role="status"></p>
  </form>
</section>
<section class="container narrow section-tight prose">
  <h2>문의 시 참고해 주세요</h2>
  <p>보내 주신 이메일 주소와 내용은 답변과 콘텐츠 보완 목적으로만 사용하며, 자세한 내용은 <a href="/privacy/">개인정보처리방침</a>에서 확인하실 수 있습니다. 광고성 메일이나 사이트 주제와 무관한 제안에는 답변하지 않을 수 있습니다.</p>
</section>`,
  }), { priority: "0.5" });

  /* ── HTML 사이트맵 ── */
  emit("/sitemap/", layout({
    title: "사이트맵",
    description: `${S.name}의 모든 페이지와 글을 한눈에 볼 수 있는 사이트맵입니다.`,
    urlPath: "/sitemap/",
    crumbs: [{ name: "사이트맵", url: "/sitemap/" }],
    body: `
<section class="container page-head"><h1>사이트맵</h1><p class="lede">${esc(S.name)}의 페이지와 글 목록입니다.</p></section>
<section class="container sitemap-grid">
  <div><h2>기본 페이지</h2><ul class="link-list">
    <li><a href="/">홈</a></li><li><a href="/categories/">카테고리</a></li><li><a href="/posts/">전체 글</a></li>
    <li><a href="/columns/">운영자 칼럼</a></li><li><a href="/about/">사이트 소개</a></li><li><a href="/author/">운영자 소개</a></li>
    <li><a href="/contact/">문의하기</a></li><li><a href="/privacy/">개인정보처리방침</a></li><li><a href="/terms/">이용약관</a></li><li><a href="/disclaimer/">면책고지</a></li>
  </ul></div>
  ${cats.map((c) => `<div><h2><a href="/categories/${c.slug}/">${esc(c.name)}</a></h2><ul class="link-list">${posts.filter((p) => p.category === c.slug).map((p) => `<li><a href="${p.url}">${esc(p.title)}</a></li>`).join("")}</ul></div>`).join("")}
  <div><h2><a href="/columns/">운영자 칼럼</a></h2><ul class="link-list">${columns.map((x) => `<li><a href="${x.url}">${esc(x.title)}</a></li>`).join("")}</ul></div>
</section>`,
  }), { priority: "0.3" });

  /* ── 404 ── */
  emit("/404.html", layout({
    title: "페이지를 찾을 수 없습니다",
    description: "요청하신 페이지를 찾을 수 없습니다.",
    urlPath: "/404.html",
    noindex: true,
    body: `
<section class="container page-head narrow notfound">
  <p class="notfound-code">404</p>
  <h1>페이지를 찾을 수 없습니다</h1>
  <p class="lede">주소가 바뀌었거나 삭제된 페이지일 수 있습니다. 아래 링크에서 원하는 내용을 찾아보세요.</p>
  <div class="hero-actions"><a class="btn btn-primary" href="/">홈으로</a><a class="btn btn-ghost" href="/sitemap/">사이트맵 보기</a></div>
  <h2 class="small-head">많이 찾는 주제</h2>
  <div class="chip-row">${cats.map((c) => `<a class="chip" href="/categories/${c.slug}/">${icon(c.icon)} ${esc(c.name)}</a>`).join("")}</div>
</section>`,
  }), { noindex: true });

  /* ── 정적 파일 복사 ── */
  fs.cpSync(path.join(SRC, "assets"), path.join(DIST, "assets"), {
    recursive: true,
    filter: (src) => WITH_ADMIN || !ADMIN_ASSETS.includes(path.basename(src)),
  });
  if (WITH_ADMIN) {
    fs.cpSync(path.join(SRC, "admin"), path.join(DIST, "admin"), { recursive: true });
    fs.mkdirSync(path.join(DIST, "assets", "data"), { recursive: true });
    for (const f of DATA_FILES) fs.copyFileSync(path.join(ROOT, "data", f), path.join(DIST, "assets", "data", f));
    // content.json이 적용된 경우 관리자 기본값도 같은 내용이 되도록 함께 복사
    const override = path.join(ROOT, "data", "content.json");
    if (fs.existsSync(override)) {
      fs.writeFileSync(path.join(DIST, "assets", "data", "content.override.js"),
        `(function(o){var G=window.GHN=window.GHN||{};for(var k in o)G[k]=o[k];})(${fs.readFileSync(override, "utf8")});`);
    } else {
      fs.writeFileSync(path.join(DIST, "assets", "data", "content.override.js"), "/* data/content.json 없음 */\n");
    }
  }

  /* ── ads.txt (AdSense 승인 판매자) ── */
  fs.writeFileSync(path.join(DIST, "ads.txt"), "google.com, pub-1491223620328127, DIRECT, f08c47fec0942fa0\n");

  /* ── robots.txt / sitemap.xml ── */
  fs.writeFileSync(path.join(DIST, "robots.txt"), `User-agent: *\nAllow: /\n${WITH_ADMIN ? "Disallow: /admin/\n" : ""}\nSitemap: ${S.url}/sitemap.xml\n`);
  fs.writeFileSync(path.join(DIST, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
      .map((u) => `  <url><loc>${S.url}${u.loc}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.priority}</priority></url>`)
      .join("\n")}\n</urlset>\n`);

  /* ── 내부 링크 검사 ── */
  const broken = [];
  let pageCount = 0;
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { walk(full); continue; }
      if (!e.name.endsWith(".html")) continue;
      pageCount++;
      const html = fs.readFileSync(full, "utf8");
      for (const m of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
        const target = m[1].endsWith("/") ? path.join(DIST, m[1], "index.html") : path.join(DIST, m[1]);
        if (!fs.existsSync(target)) broken.push(`${path.relative(DIST, full)} → ${m[1]}`);
      }
    }
  })(DIST);

  console.log(`✓ 빌드 완료: HTML ${pageCount}개 (정보 글 ${posts.length}, 칼럼 ${columns.length}) → dist/${WITH_ADMIN ? " [관리자 포함]" : " [배포용: 관리자 제외]"}`);
  if (broken.length) {
    console.log(`✗ 깨진 내부 링크 ${broken.length}개:\n  ` + [...new Set(broken)].join("\n  "));
    process.exitCode = 1;
  } else {
    console.log("✓ 내부 링크 검사 통과");
  }
}

/* ───────── 로컬 미리보기 서버 ───────── */
function serve(port = 4000) {
  const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".json": "application/json" };
  http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]);
    let file = path.join(DIST, p);
    if (!file.startsWith(DIST)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!fs.existsSync(file)) {
      if (!p.endsWith("/") && fs.existsSync(path.join(DIST, p, "index.html"))) { res.writeHead(301, { Location: p + "/" }); return res.end(); }
      res.writeHead(404, { "Content-Type": types[".html"] });
      return res.end(fs.readFileSync(path.join(DIST, "404.html")));
    }
    res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }).listen(port, () => console.log(`▶ 미리보기: http://localhost:${port}  (종료: Ctrl+C)`));
}

build();
if (process.argv[2] === "serve") serve(Number(process.argv[3]) || 4000);
