/* 공개 사이트 공통 스크립트 — 필요한 최소 기능만 포함합니다. */
(function () {
  "use strict";

  // 1) 모바일 메뉴
  var toggle = document.querySelector(".nav-toggle");
  if (toggle) {
    toggle.addEventListener("click", function () {
      var open = document.body.classList.toggle("nav-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  // 2) 관리자 세션 감지 (데모: localStorage 값만 확인하며 실제 인증이 아닙니다)
  try {
    var s = JSON.parse(localStorage.getItem("ghn_admin_session") || "null");
    document.documentElement.classList.toggle("is-admin", !!(s && s.active));
  } catch (e) { /* 저장소를 쓸 수 없는 환경이면 일반 방문자 화면 유지 */ }

  // 3) 목차 현재 위치 표시
  var tocLinks = document.querySelectorAll(".toc-desktop a");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var map = {};
    tocLinks.forEach(function (a) { map[a.getAttribute("href").slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          tocLinks.forEach(function (a) { a.classList.remove("active"); });
          var link = map[en.target.id];
          if (link) link.classList.add("active");
        }
      });
    }, { rootMargin: "-80px 0px -70% 0px" });
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) io.observe(el);
    });
  }

  // 4) 문의 폼 → 메일 앱 열기 (서버 전송 없음)
  var form = document.getElementById("contact-form");
  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var status = form.querySelector(".form-status");
      var msg = form.message.value.trim();
      if (!msg) {
        status.textContent = "문의 내용을 입력해 주세요.";
        form.message.focus();
        return;
      }
      var subject = "[" + form.type.value + "] " + (form.name.value.trim() || "방문자") + "님의 문의";
      var body = msg + "\n\n— 보낸 사람: " + (form.name.value.trim() || "(미입력)");
      window.location.href = "mailto:" + form.dataset.email +
        "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      status.textContent = "메일 앱을 여는 중입니다. 열리지 않으면 위 이메일 주소로 직접 보내 주세요.";
    });
  }
})();
