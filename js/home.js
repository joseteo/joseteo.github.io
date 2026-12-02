// joseteo.github.io home: nav reveal on scroll, theme switch, citation highlighting, mobile menu,
// section reveal, the interview assistant card and the contact form. No dependencies.
(function () {
  'use strict';
  var root = document.documentElement;
  // Site root, from this script's own address, so the Spanish page in /es/ loads the same shared files.
  var ROOT = document.currentScript && document.currentScript.src ? new URL('../', document.currentScript.src).href : '';
  window.TeoRoot = ROOT;
  var ES = root.lang === 'es';
  var T = ES ? {
    toDark: 'Cambiar al tema oscuro', toLight: 'Cambiar al tema claro', open: 'Abrir menú', close: 'Cerrar menú',
    sending: 'Enviando...', sent: 'Gracias, tu mensaje se ha enviado.', failed: 'No se pudo enviar el mensaje. Escríbeme por correo, por favor.'
  } : {
    toDark: 'Switch to dark theme', toLight: 'Switch to light theme', open: 'Open menu', close: 'Close menu',
    sending: 'Sending...', sent: 'Thanks, your message was sent.', failed: 'The message could not be sent. Please email me instead.'
  };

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
      b.setAttribute('aria-label', theme === 'light' ? T.toDark : T.toLight);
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

  // Language switch: the indicator slides to the chosen language, then the page changes, keeping the section.
  document.querySelectorAll('.lang').forEach(function (sw) {
    sw.addEventListener('click', function (e) {
      var a = e.target.closest('.lang-opt');
      if (!a || a.hasAttribute('aria-current') || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      var href = a.href + (location.hash || '');
      sw.querySelector('[aria-current]').removeAttribute('aria-current');
      a.setAttribute('aria-current', 'page');
      var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(function () { location.href = href; }, still ? 0 : 260);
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
    menuBtn.setAttribute('aria-label', T.open);
  }
  menuBtn.addEventListener('click', function () {
    var open = !links.classList.contains('is-open');
    links.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? T.close : T.open);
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

  // Interview assistant: the hero card shows the sources list until interview/chat-config.json enables
  // the assistant (the kill switch); then its scripts and knowledge set load and the card gains the Ask tab.
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  if (document.getElementById('ask') && window.fetch && window.Promise) {
    fetch(ROOT + 'interview/chat-config.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || cfg.enabled !== true) return null;
        return loadScript(ROOT + 'js/interview/retrieval.js')
          .then(function () { return loadScript(ROOT + 'js/interview/panel.js'); })
          .then(function () { return window.TeoInterview.init(); });
      })
      .catch(function () { /* the card keeps the sources list */ });
  }

  // Contact form: submit in place, fall back to a normal POST without JS.
  var form = document.getElementById('contact-form');
  var status = document.getElementById('form-status');
  if (form && window.fetch) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      status.textContent = T.sending;
      var data = {};
      new FormData(form).forEach(function (v, k) { data[k] = v; });
      fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      }).then(function (res) { return res.json().then(function (j) { return { ok: res.ok, j: j }; }); })
        .then(function (r) {
          if (r.ok && r.j && r.j.success) { status.textContent = T.sent; form.reset(); }
          else { status.textContent = T.failed; }
        })
        .catch(function () { status.textContent = T.failed; })
        .then(function () { btn.disabled = false; });
    });
  }
})();
