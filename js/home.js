// joseteo.github.io home: nav reveal on scroll, theme switch, citation highlighting, mobile menu,
// section reveal, the interview assistant loader and the contact form. No dependencies.
(function () {
  'use strict';
  var root = document.documentElement;

  // Nav: hidden at the top so the first screen is fully visible, shown once the reader scrolls.
  var nav = document.getElementById('nav');
  var ticking = false;
  function updateNav() {
    ticking = false;
    nav.classList.toggle('is-shown', window.scrollY > 80);
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; window.requestAnimationFrame(updateNav); }
  }, { passive: true });
  updateNav();

  // Theme switch.
  var meta = document.querySelector('meta[name="theme-color"]');
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    if (meta) meta.setAttribute('content', theme === 'light' ? '#eceeed' : '#0e1311');
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-label', theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
    });
  }
  applyTheme(root.getAttribute('data-theme') || 'dark');
  document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      applyTheme(next);
      try { localStorage.setItem('theme', next); } catch (e) { /* storage blocked */ }
    });
  });

  // Citations: pointing at a number lights its source in the rail, and the other way round.
  function setActive(n, on) {
    document.querySelectorAll('[data-src="' + n + '"]').forEach(function (el) {
      if (el.classList.contains('src') || el.classList.contains('cite')) el.classList.toggle('on', on);
    });
    var row = document.getElementById('src-' + n);
    if (row) row.classList.toggle('on', on);
  }
  document.querySelectorAll('a.cite[data-src], .src[data-src]').forEach(function (el) {
    var n = el.getAttribute('data-src');
    ['mouseenter', 'focusin'].forEach(function (ev) { el.addEventListener(ev, function () { setActive(n, true); }); });
    ['mouseleave', 'focusout'].forEach(function (ev) { el.addEventListener(ev, function () { setActive(n, false); }); });
  });

  // Mobile menu.
  var menuBtn = document.getElementById('menu-btn');
  var links = document.getElementById('nav-links');
  function closeMenu() {
    links.classList.remove('is-open');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-label', 'Open menu');
  }
  menuBtn.addEventListener('click', function () {
    var open = !links.classList.contains('is-open');
    links.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  links.addEventListener('click', function (e) { if (e.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && links.classList.contains('is-open')) { closeMenu(); menuBtn.focus(); }
  });

  // Gentle reveal for sections below the first screen.
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var targets = document.querySelectorAll('.sec .h2, .sec .h3, .sec .sub, .job, .skill, .card, .edu-item, .certs, .small, .form, .contact-links');
  if (!reduce && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    targets.forEach(function (t) { t.classList.add('reveal'); io.observe(t); });
  }

  // Interview assistant: hidden unless interview/chat-config.json enables it (the kill switch). Its scripts
  // and knowledge set load only when the visitor opens it.
  var ivBtn = document.getElementById('interview-btn');
  var ivReady = null;
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  if (ivBtn && window.fetch && window.Promise && typeof HTMLDialogElement === 'function') {
    fetch('interview/chat-config.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || cfg.enabled !== true) return;
        ivBtn.hidden = false;
        ivBtn.addEventListener('click', function () {
          ivReady = ivReady || loadScript('js/interview/retrieval.js').then(function () { return loadScript('js/interview/panel.js'); });
          ivReady.then(function () { window.TeoInterview.open(ivBtn); }, function () { ivReady = null; });
        });
      })
      .catch(function () { /* assistant stays hidden */ });
  }

  // Contact form: submit in place, fall back to a normal POST without JS.
  var form = document.getElementById('contact-form');
  var status = document.getElementById('form-status');
  if (form && window.fetch) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      status.textContent = 'Sending...';
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      }).then(function (res) { return res.json().then(function (j) { return { ok: res.ok, j: j }; }); })
        .then(function (r) {
          if (r.ok && r.j && r.j.success) { status.textContent = 'Thanks, your message was sent.'; form.reset(); }
          else { status.textContent = 'The message could not be sent. Please email me instead.'; }
        })
        .catch(function () { status.textContent = 'The message could not be sent. Please email me instead.'; })
        .then(function () { btn.disabled = false; });
    });
  }
})();
