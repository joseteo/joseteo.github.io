// Interview assistant, quick-answers mode, inline in the hero. home.js loads it only when
// interview/chat-config.json enables it; without it the card shows the sources list alone.
// Every string from the knowledge set or the visitor goes in through textContent, never as HTML.
(function () {
  'use strict';
  var R = window.TeoRetrieval;
  var card = document.getElementById('ask');
  var head = document.getElementById('ask-head');
  var askPanel = document.getElementById('ask-panel');
  var srcPanel = document.getElementById('src-panel');
  var tabAsk = document.getElementById('tab-ask');
  var tabSrc = document.getElementById('tab-src');
  var log = document.getElementById('iv-log');
  var form = document.getElementById('iv-form');
  var input = document.getElementById('iv-q');
  var submit = form.querySelector('button[type="submit"]');
  var foot = document.getElementById('iv-foot');
  var suggest = document.getElementById('iv-suggest');
  var index = null;
  var owner = [];
  var loading = null;
  var ROOT = window.TeoRoot || '';
  var ES = document.documentElement.lang === 'es';
  // Interface strings. The passages themselves are quoted word for word from the CV, which is in English,
  // so the Spanish page says so instead of showing translations Teo has not approved.
  var L = ES ? {
    example: 'Ejemplo', exampleQ: '¿Qué construyó en Devera?', foot: 'Tus preguntas se quedan en esta pestaña. No se envía ni se guarda nada.',
    quoted: 'Citado de su CV y de esta web, en inglés', retrieved: 'Extraído de ', contact: 'Contactar con Teo',
    pay: 'El sueldo lo habla Teo directamente.', personal: 'Teo no publica datos personales en esta web, y este asistente solo conoce su trabajo.',
    askTeo: function (t) { return 'Sobre ' + t + ' responde Teo en persona.'; },
    blocked: 'Este asistente solo habla del trabajo de Teo. Prueba con sus empleos, proyectos, habilidades o estudios.',
    none: 'Eso no aparece en el CV de Teo ni en esta web. Prueba con sus empleos, proyectos, habilidades o estudios, o pregúntale directamente.',
    ready: 'Listo para tus preguntas', sub: function (n) { return n + ' pasajes aprobados, un punto cada uno'; },
    checking: 'Comprobando la pregunta', searching: function (n) { return 'Buscando en ' + n + ' pasajes'; },
    nQuoted: function (k, n) { return k + ' de ' + n + ' pasajes citados'; }, own: 'Respuesta del propio Teo',
    onlyTeo: 'Esto solo lo responde Teo', notWork: 'No es una pregunta sobre su trabajo', notIn: 'No está en las fuentes',
    how: 'Cómo se encontró esta respuesta',
    blockStep: 'La pregunta coincidió con la lista de bloqueo, así que no se buscó nada.',
    topicStep: function (t) { return 'La pregunta trata de ' + t + ', algo que solo responde Teo.'; },
    noTopicStep: 'No es una pregunta que solo responda Teo (sueldo, disponibilidad, datos personales y similares).',
    ownYes: 'Teo ha escrito y aprobado su propia respuesta sobre esto.', ownNo: 'Teo no ha escrito una respuesta sobre esto.',
    searched: function (n) { return 'Búsqueda en ' + n + ' pasajes aprobados (BM25). Mejores resultados:'; }, noneFound: ' ninguno.',
    score: 'puntuación',
    scope: function (pass, cover, minCover, best, minBest, name) {
      return 'Comprobación de alcance ' + (pass ? 'superada' : 'no superada') + ': el ' + cover + '% de las palabras clave está en las fuentes (hace falta el ' +
        minCover + '%), mejor puntuación ' + best + ' (hace falta ' + minBest + ')' + (name ? ', y "' + name + '" no aparece en ninguna fuente' : '') + '.';
    },
    kept: function (k, r) { return 'Se conservaron ' + k + ' pasaje' + (k === 1 ? '' : 's') + ' dentro del ' + r + '% de la mejor puntuación, citados palabra por palabra.'; },
    noModel: 'No se usó ningún modelo de lenguaje. Nada salió de esta pestaña.',
    topicLabel: { availability: 'su disponibilidad', 'notice-period': 'su preaviso', relocation: 'un traslado',
      'work-mode': 'trabajo en remoto, híbrido o presencial', 'work-authorization': 'su permiso de trabajo',
      references: 'referencias', 'looking-for': 'el puesto que busca' },
    topicName: { salary: 'el sueldo', personal: 'datos personales', availability: 'la disponibilidad', 'notice-period': 'el preaviso',
      relocation: 'un traslado', 'work-mode': 'el trabajo en remoto o presencial', 'work-authorization': 'el permiso de trabajo',
      references: 'referencias', 'looking-for': 'el puesto que busca', motivation: 'su motivación', strengths: 'sus puntos fuertes',
      'working-style': 'su forma de trabajar' },
    that: 'eso'
  } : {
    example: 'Example', exampleQ: 'What did he build at Devera?', foot: 'Your questions stay in this tab. Nothing is sent or stored.',
    quoted: 'Quoted from Teo\'s CV and this site', retrieved: 'Retrieved from ', contact: 'Contact Teo',
    pay: 'Pay is something Teo discusses directly.', personal: 'Teo keeps personal details off this site, and this assistant only knows his work.',
    askTeo: function (t) { return 'Teo answers questions about ' + t + ' himself.'; },
    blocked: 'This assistant only talks about Teo\'s work. Try his jobs, projects, skills or education.',
    none: 'That is not in Teo\'s CV or on this site. Try his jobs, projects, skills or education, or ask him directly.',
    ready: 'Ready. Ask about his work', sub: function (n) { return n + ' approved passages, one dot each'; },
    checking: 'Checking the question', searching: function (n) { return 'Searching ' + n + ' passages'; },
    nQuoted: function (k, n) { return k + ' of ' + n + ' passages quoted'; }, own: 'Teo\'s own answer',
    onlyTeo: 'Only Teo answers this', notWork: 'Not a question about his work', notIn: 'Not in the sources',
    how: 'How this answer was found',
    blockStep: 'The question matched the blocklist, so nothing was searched.',
    topicStep: function (t) { return 'The question is about ' + t + ', which only Teo answers.'; },
    noTopicStep: 'Not a question only Teo answers (pay, availability, personal details and similar).',
    ownYes: 'Teo has written and approved his own answer on this.', ownNo: 'Teo has not written an answer on this.',
    searched: function (n) { return 'Searched ' + n + ' approved passages (BM25). Best matches:'; }, noneFound: ' none.',
    score: 'score',
    scope: function (pass, cover, minCover, best, minBest, name) {
      return 'Scope check ' + (pass ? 'passed' : 'failed') + ': ' + cover + '% of the key words are in the sources (needs ' +
        minCover + '%), best score ' + best + ' (needs ' + minBest + ')' + (name ? ', and "' + name + '" is not in any source' : '') + '.';
    },
    kept: function (k, r) { return 'Kept ' + k + ' passage' + (k === 1 ? '' : 's') + ' within ' + r + '% of the best score, quoted word for word.'; },
    noModel: 'No language model was used. Nothing left this tab.',
    topicLabel: { availability: 'his availability', 'notice-period': 'his notice period', relocation: 'relocation',
      'work-mode': 'remote, hybrid or on-site work', 'work-authorization': 'work authorisation',
      references: 'references', 'looking-for': 'the role he is looking for' },
    topicName: { salary: 'pay', personal: 'personal details', availability: 'availability', 'notice-period': 'notice period',
      relocation: 'relocation', 'work-mode': 'remote or on-site work', 'work-authorization': 'work authorisation',
      references: 'references', 'looking-for': 'the role he wants', motivation: 'motivation', strengths: 'strengths',
      'working-style': 'working style' },
    that: 'that'
  };
  // The example is a real retrieval run, labelled as an example; its passages come from the same index.
  var EXAMPLE = L.exampleQ;
  // Passage links are site-relative ("project-pages/..."); in-page anchors stay as they are.
  function siteUrl(u) { return !u || u.charAt(0) === '#' ? u : ROOT + u; }
  var wide = window.matchMedia ? window.matchMedia('(min-width:1101px)') : { matches: true };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function jsonl(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('load');
      return r.text();
    }).then(function (t) {
      return t.split('\n').filter(function (l) { return l.trim(); }).map(function (l) { return JSON.parse(l); });
    });
  }

  function load() {
    if (loading) return loading;
    loading = Promise.all([
      jsonl(ROOT + 'interview/knowledge/facts.jsonl'),
      jsonl(ROOT + 'interview/knowledge/owner-answers.jsonl'),
      fetch(ROOT + 'interview/chat-config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); })
    ]).then(function (all) {
      // Only passages and answers Teo has approved ever reach the visitor.
      index = R.build(all[0].filter(function (p) { return p.approved === true; }));
      owner = all[1].filter(function (o) { return o.approved === true && String(o.text || '').trim(); });
      var note = all[2] && all[2][ES ? 'evalNoteEs' : 'evalNote'];
      if (typeof note === 'string') foot.textContent = L.foot + ' ' + note;
      input.disabled = false;
      submit.disabled = false;
    }).catch(function () {
      // Same as the kill switch: back to the sources list alone.
      card.classList.remove('is-live');
      head.hidden = true;
      askPanel.hidden = true;
      srcPanel.hidden = false;
      throw new Error('assistant unavailable');
    });
    return loading;
  }

  function contactLine(text) {
    var p = el('p', 'iv-msg', text + ' ');
    var a = el('a', null, L.contact);
    a.href = '#contact';
    p.appendChild(a);
    return p;
  }

  function render(res, rd) {
    var a = el('div', 'iv-a');
    a.setAttribute('data-kind', res.kind);
    a.appendChild(signature(res, rd));
    if (res.kind === 'passages') {
      var ol = el('ol', 'iv-cards');
      res.items.forEach(function (it, i) {
        var li = el('li', 'iv-card');
        li.appendChild(el('span', 'cite cite-static', String(i + 1)));
        var txt = li.appendChild(el('p', 'iv-text', it.p.text));
        var src = el('a', 'iv-src', it.p.source);
        if (ES) { txt.lang = 'en'; src.lang = 'en'; }
        src.href = siteUrl(it.p.url);
        li.appendChild(src);
        // The exact document and place the passage was retrieved from.
        var from = el('p', 'iv-doc', L.retrieved);
        var doc = el(it.p.doc_url ? 'a' : 'span', null, it.p.doc);
        if (it.p.doc_url) doc.href = siteUrl(it.p.doc_url);
        from.appendChild(doc);
        from.appendChild(document.createTextNode(', ' + it.p.loc));
        li.appendChild(from);
        linkToBand(li, it.p.id);
        ol.appendChild(li);
      });
      a.appendChild(ol);
    } else if (res.kind === 'owner') {
      var own = a.appendChild(el('p', 'iv-text', res.answer.text));
      if (ES) own.lang = 'en';
    } else if (res.kind === 'salary') {
      a.appendChild(contactLine(L.pay));
    } else if (res.kind === 'ask-teo' && res.topic === 'personal') {
      a.appendChild(contactLine(L.personal));
    } else if (res.kind === 'ask-teo') {
      a.appendChild(contactLine(L.askTeo(L.topicLabel[res.topic] || L.that)));
    } else if (res.kind === 'blocked') {
      a.appendChild(el('p', 'iv-msg', L.blocked));
    } else {
      a.appendChild(contactLine(L.none));
    }
    if (res.trace) a.appendChild(traceView(res));
    return a;
  }

  // "How this answer was found": the steps that actually ran, taken from the retrieval trace.
  function traceView(res) {
    var t = res.trace;
    var d = el('details', 'iv-trace');
    d.appendChild(el('summary', null, L.how));
    var ol = el('ol', 'iv-steps');
    function step(text, sub) {
      var li = el('li', null, text);
      if (sub) li.appendChild(sub);
      ol.appendChild(li);
    }
    t.steps.forEach(function (s) {
      if (s.step === 'blocklist' && s.matched) step(L.blockStep);
      if (s.step === 'topics') {
        step(s.topic ? L.topicStep(L.topicName[s.topic]) : L.noTopicStep);
      }
      if (s.step === 'owner') step(s.found ? L.ownYes : L.ownNo);
      if (s.step === 'search') {
        var ul = el('ul', 'iv-hits');
        s.top.forEach(function (h) {
          var words = h.p.text.split(' ');
          var snippet = words.slice(0, 8).join(' ') + (words.length > 8 ? '...' : '');
          ul.appendChild(el('li', null, '"' + snippet + '" ' + h.p.doc + ', ' + h.p.loc + ', ' + L.score + ' ' + h.score.toFixed(1)));
        });
        step(L.searched(t.passages), s.top.length ? ul : el('span', null, L.noneFound));
      }
      if (s.step === 'scope') {
        step(L.scope(s.pass, Math.round(s.cover * 100), Math.round(s.minCover * 100), s.best.toFixed(1), s.minBest.toFixed(1), s.unknownName));
      }
      if (s.step === 'select') step(L.kept(s.kept, Math.round(s.ratio * 100)));
    });
    step(L.noModel);
    d.appendChild(ol);
    return d;
  }

  // The search readout lives in the card's header band: one dot per approved passage, in index order.
  // For each question it replays the steps that really ran: a scan across the passages, each dot settling
  // at its real BM25 score, and the quoted passages staying lit. Each answer keeps a small static copy.
  // Decorative (the answer and the trace carry the same facts), so aria-hidden.
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ROWS = 4;
  var STEP_MS = 42;
  var READY = L.ready;
  var band = null;
  var docAt = {};

  function finalLabel(res) {
    if (res.kind === 'passages') return L.nQuoted(res.items.length, index.n);
    if (res.kind === 'owner') return L.own;
    if (res.kind === 'salary' || res.kind === 'ask-teo') return L.onlyTeo;
    if (res.kind === 'blocked') return L.notWork;
    return L.notIn;
  }

  // Columns fill top to bottom, so a scan column by column sweeps left to right.
  function grid(cls) {
    var g = el('span', 'iv-dots' + (cls ? ' ' + cls : ''));
    var cols = Math.ceil(index.n / ROWS);
    g.style.setProperty('--cols', cols);
    var dots = [];
    for (var i = 0; i < cols * ROWS; i++) {
      var d = el('i', i >= index.n ? 'is-empty' : null);
      g.appendChild(d);
      dots.push(d);
    }
    return { el: g, cols: cols, dot: function (k) { return dots[(k % ROWS) * cols + Math.floor(k / ROWS)]; } };
  }

  function readings(res) {
    var search = res.trace ? res.trace.steps.filter(function (s) { return s.step === 'search'; })[0] : null;
    var level = {};
    var kept = {};
    if (search) {
      var top = Math.max(search.all.length ? search.all[0].score : 0, 4);
      search.all.forEach(function (h) { level[h.p.id] = h.score / top; });
    }
    if (res.kind === 'passages') res.items.forEach(function (it) { kept[it.p.id] = true; });
    return { search: search, level: level, kept: kept };
  }

  function paint(g, k, rd) {
    var d = g.dot(k);
    var id = index.docs[k].p.id;
    d.style.setProperty('--o', (0.16 + 0.6 * Math.min(1, rd.level[id] || 0)).toFixed(2));
    d.classList.remove('is-head');
    d.classList.toggle('is-on', !!rd.kept[id]);
  }

  function buildBand() {
    var wrap = el('div', 'ask-read');
    wrap.setAttribute('aria-hidden', 'true');
    var g = grid();
    var txt = el('div', 'ask-read-txt');
    var word = el('span', 'iv-word', READY);
    txt.appendChild(word);
    txt.appendChild(el('span', 'ask-read-sub', L.sub(index.n)));
    wrap.appendChild(g.el);
    wrap.appendChild(txt);
    head.appendChild(wrap);
    index.docs.forEach(function (d, k) { docAt[d.p.id] = k; });
    band = { wrap: wrap, g: g, word: word };
  }

  function bandPlay(res, rd, animate, done) {
    var g = band.g;
    var word = band.word;
    function settleAll() { for (var k = 0; k < index.n; k++) paint(g, k, rd); }
    function finish() {
      band.wrap.classList.remove('is-busy');
      word.textContent = finalLabel(res);
      done();
    }
    if (!animate) { settleAll(); finish(); return; }
    for (var k = 0; k < index.n; k++) { var d0 = g.dot(k); d0.className = ''; d0.style.removeProperty('--o'); }
    band.wrap.classList.add('is-busy');
    word.textContent = L.checking;
    if (!rd.search) { setTimeout(function () { settleAll(); finish(); }, 360); return; }
    setTimeout(function () {
      word.textContent = L.searching(index.n);
      var col = 0;
      var timer = setInterval(function () {
        if (col > 0) for (var r = 0; r < ROWS; r++) { var prev = (col - 1) * ROWS + r; if (prev < index.n) paint(g, prev, rd); }
        if (col === g.cols) { clearInterval(timer); setTimeout(finish, 140); return; }
        for (var r2 = 0; r2 < ROWS; r2++) { var cur = col * ROWS + r2; if (cur < index.n) g.dot(cur).classList.add('is-head'); }
        col++;
      }, STEP_MS);
    }, 220);
  }

  // The answer's own header: a small copy of its readout and what it is.
  function signature(res, rd) {
    var p = el('p', 'iv-sig');
    var g = grid('iv-mini');
    g.el.setAttribute('aria-hidden', 'true');
    for (var k = 0; k < index.n; k++) paint(g, k, rd);
    p.appendChild(g.el);
    p.appendChild(document.createTextNode(res.kind === 'passages' ? L.quoted : finalLabel(res)));
    return p;
  }

  // Pointing at a quoted passage lights its dot in the band.
  function linkToBand(li, id) {
    var k = docAt[id];
    if (k == null) return;
    li.addEventListener('mouseenter', function () { band.g.dot(k).classList.add('is-hl'); });
    li.addEventListener('mouseleave', function () { band.g.dot(k).classList.remove('is-hl'); });
  }

  var busy = false;
  // mode: 'play' animates the band, 'settle' sets it at once, 'quiet' leaves it alone (hidden example).
  function run(q, box, mode, done) {
    var res = R.answer(index, owner, q);
    var rd = readings(res);
    function show() { box.appendChild(render(res, rd)); if (done) done(); }
    if (mode === 'quiet') { show(); return; }
    bandPlay(res, rd, mode === 'play', show);
  }

  function ask(text) {
    var q = String(text || '').trim().slice(0, 200);
    if (!q || !index || busy) return;
    busy = true;
    card.classList.add('has-asked');
    var qEl = el('p', 'iv-q', q);
    log.appendChild(qEl);
    // While the readout plays the question sits at the bottom of the log; once the answer is in, the
    // question moves to the top so the answer reads from its start. Compact layouts scroll the page.
    var behavior = reduceMotion ? 'auto' : 'smooth';
    run(q, log, reduceMotion ? 'settle' : 'play', function () {
      busy = false;
      if (wide.matches) log.scrollTo({ top: qEl.offsetTop - 8, behavior: behavior });
    });
    if (wide.matches) { if (busy) log.scrollTop = log.scrollHeight; }
    else qEl.scrollIntoView({ block: 'nearest', behavior: behavior });
  }

  // The example plays once in the band, only where it is visible and motion is welcome. Compact layouts
  // hide the example, so the band stays at Ready and the input sits right under the name.
  function example() {
    var box = el('div', 'iv-ex');
    box.appendChild(el('p', 'iv-label', L.example));
    box.appendChild(el('p', 'iv-q', EXAMPLE));
    log.appendChild(box);
    if (!wide.matches) { run(EXAMPLE, box, 'quiet'); return; }
    if (reduceMotion) { run(EXAMPLE, box, 'settle'); return; }
    busy = true;
    setTimeout(function () { run(EXAMPLE, box, 'play', function () { busy = false; }); }, 700);
  }

  // Tabs: Ask and Sources, with arrow-key movement as in the WAI-ARIA tabs pattern.
  function select(which, focus) {
    var isAsk = which === 'ask';
    tabAsk.setAttribute('aria-selected', String(isAsk));
    tabSrc.setAttribute('aria-selected', String(!isAsk));
    tabAsk.tabIndex = isAsk ? 0 : -1;
    tabSrc.tabIndex = isAsk ? -1 : 0;
    askPanel.hidden = !isAsk;
    srcPanel.hidden = isAsk;
    if (focus) (isAsk ? tabAsk : tabSrc).focus();
  }
  tabAsk.addEventListener('click', function () { select('ask'); });
  tabSrc.addEventListener('click', function () { select('src'); });
  document.getElementById('ask-tabs').addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Home' || k === 'End') {
      e.preventDefault();
      var toAsk = k === 'Home' || (k !== 'End' && tabAsk.getAttribute('aria-selected') !== 'true');
      select(toAsk ? 'ask' : 'src', true);
    }
  });

  // On wide screens a citation in the hero opens the Sources tab and lights its row; on compact
  // screens the card sits above the claims, so the link keeps scrolling to the job instead.
  var flash = null;
  document.querySelectorAll('.hero-body a.cite[data-src]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!wide.matches || !card.classList.contains('is-live')) return;
      e.preventDefault();
      select('src');
      var row = document.getElementById('src-' + a.getAttribute('data-src'));
      if (!row) return;
      document.querySelectorAll('.src.is-flash').forEach(function (r) { r.classList.remove('is-flash'); });
      row.classList.add('is-flash');
      row.scrollIntoView({ block: 'nearest' });
      clearTimeout(flash);
      flash = setTimeout(function () { row.classList.remove('is-flash'); }, 1800);
    });
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    ask(input.value);
    input.value = '';
  });
  suggest.addEventListener('click', function (e) {
    var b = e.target.closest('.iv-chip');
    if (b) ask(b.textContent);
  });

  window.TeoInterview = {
    init: function () {
      askPanel.setAttribute('role', 'tabpanel');
      askPanel.setAttribute('aria-labelledby', 'tab-ask');
      srcPanel.setAttribute('role', 'tabpanel');
      srcPanel.setAttribute('aria-labelledby', 'tab-src');
      srcPanel.tabIndex = 0;
      head.hidden = false;
      card.classList.add('is-live');
      select('ask');
      return load().then(function () { buildBand(); example(); });
    }
  };
})();
