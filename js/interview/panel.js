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
  // The example is a real retrieval run, labelled as an example; its passages come from the same index.
  var EXAMPLE = 'What did he build at Devera?';
  var wide = window.matchMedia ? window.matchMedia('(min-width:1101px)') : { matches: true };

  var TOPIC_LABEL = {
    availability: 'his availability', 'notice-period': 'his notice period', relocation: 'relocation',
    'work-mode': 'remote, hybrid or on-site work', 'work-authorization': 'work authorisation',
    references: 'references', 'looking-for': 'the role he is looking for'
  };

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
      jsonl('interview/knowledge/facts.jsonl'),
      jsonl('interview/knowledge/owner-answers.jsonl'),
      fetch('interview/chat-config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); })
    ]).then(function (all) {
      // Only passages and answers Teo has approved ever reach the visitor.
      index = R.build(all[0].filter(function (p) { return p.approved === true; }));
      owner = all[1].filter(function (o) { return o.approved === true && String(o.text || '').trim(); });
      if (all[2] && typeof all[2].evalNote === 'string') {
        foot.textContent = 'Your questions stay in this tab. Nothing is sent or stored. ' + all[2].evalNote;
      }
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
    var a = el('a', null, 'Contact Teo');
    a.href = '#contact';
    p.appendChild(a);
    return p;
  }

  function render(res) {
    var a = el('div', 'iv-a');
    a.setAttribute('data-kind', res.kind);
    if (res.kind === 'passages') {
      a.appendChild(el('p', 'iv-label', 'Quoted from Teo\'s CV and this site'));
      var ol = el('ol', 'iv-cards');
      res.items.forEach(function (it, i) {
        var li = el('li', 'iv-card');
        li.appendChild(el('span', 'cite cite-static', String(i + 1)));
        li.appendChild(el('p', 'iv-text', it.p.text));
        var src = el('a', 'iv-src', it.p.source);
        src.href = it.p.url;
        li.appendChild(src);
        // The exact document and place the passage was retrieved from.
        var from = el('p', 'iv-doc', 'Retrieved from ');
        var doc = el(it.p.doc_url ? 'a' : 'span', null, it.p.doc);
        if (it.p.doc_url) doc.href = it.p.doc_url;
        from.appendChild(doc);
        from.appendChild(document.createTextNode(', ' + it.p.loc));
        li.appendChild(from);
        ol.appendChild(li);
      });
      a.appendChild(ol);
    } else if (res.kind === 'owner') {
      a.appendChild(el('p', 'iv-label', 'Teo\'s own answer'));
      a.appendChild(el('p', 'iv-text', res.answer.text));
    } else if (res.kind === 'salary') {
      a.appendChild(contactLine('Pay is something Teo discusses directly.'));
    } else if (res.kind === 'ask-teo' && res.topic === 'personal') {
      a.appendChild(contactLine('Teo keeps personal details off this site, and this assistant only knows his work.'));
    } else if (res.kind === 'ask-teo') {
      a.appendChild(contactLine('Teo answers questions about ' + (TOPIC_LABEL[res.topic] || 'that') + ' himself.'));
    } else if (res.kind === 'blocked') {
      a.appendChild(el('p', 'iv-msg', 'This assistant only talks about Teo\'s work. Try his jobs, projects, skills or education.'));
    } else {
      a.appendChild(contactLine('That is not in Teo\'s CV or on this site. Try his jobs, projects, skills or education, or ask him directly.'));
    }
    if (res.trace) a.appendChild(traceView(res));
    return a;
  }

  var TOPIC_NAME = {
    salary: 'pay', personal: 'personal details', availability: 'availability', 'notice-period': 'notice period',
    relocation: 'relocation', 'work-mode': 'remote or on-site work', 'work-authorization': 'work authorisation',
    references: 'references', 'looking-for': 'the role he wants', motivation: 'motivation', strengths: 'strengths',
    'working-style': 'working style'
  };

  // "How this answer was found": the steps that actually ran, taken from the retrieval trace.
  function traceView(res) {
    var t = res.trace;
    var d = el('details', 'iv-trace');
    d.appendChild(el('summary', null, 'How this answer was found'));
    var ol = el('ol', 'iv-steps');
    function step(text, sub) {
      var li = el('li', null, text);
      if (sub) li.appendChild(sub);
      ol.appendChild(li);
    }
    t.steps.forEach(function (s) {
      if (s.step === 'blocklist' && s.matched) step('The question matched the blocklist, so nothing was searched.');
      if (s.step === 'topics') {
        step(s.topic
          ? 'The question is about ' + TOPIC_NAME[s.topic] + ', which only Teo answers.'
          : 'Not a question only Teo answers (pay, availability, personal details and similar).');
      }
      if (s.step === 'owner') step(s.found ? 'Teo has written and approved his own answer on this.' : 'Teo has not written an answer on this.');
      if (s.step === 'search') {
        var ul = el('ul', 'iv-hits');
        s.top.forEach(function (h) {
          var words = h.p.text.split(' ');
          var snippet = words.slice(0, 8).join(' ') + (words.length > 8 ? '...' : '');
          ul.appendChild(el('li', null, '"' + snippet + '" ' + h.p.doc + ', ' + h.p.loc + ', score ' + h.score.toFixed(1)));
        });
        step('Searched ' + t.passages + ' approved passages (BM25). Best matches:', s.top.length ? ul : el('span', null, ' none.'));
      }
      if (s.step === 'scope') {
        step('Scope check ' + (s.pass ? 'passed' : 'failed') + ': ' + Math.round(s.cover * 100) + '% of the key words are in the sources (needs ' +
          Math.round(s.minCover * 100) + '%), best score ' + s.best.toFixed(1) + ' (needs ' + s.minBest.toFixed(1) + ')' +
          (s.unknownName ? ', and "' + s.unknownName + '" is not in any source' : '') + '.');
      }
      if (s.step === 'select') step('Kept ' + s.kept + ' passage' + (s.kept === 1 ? '' : 's') + ' within ' + Math.round(s.ratio * 100) + '% of the best score, quoted word for word.');
    });
    step('No language model was used. Nothing left this tab.');
    d.appendChild(ol);
    return d;
  }

  // The search readout: one dot per approved passage, in index order. It replays the steps that really ran
  // for this question: a scan across the passages, each dot settling at its real BM25 score, and the
  // quoted passages staying lit. Decorative (the answer and the trace carry the same facts), so aria-hidden.
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ROWS = 4;
  var STEP_MS = 42;

  function finalLabel(res) {
    if (res.kind === 'passages') return res.items.length + ' of ' + index.n + ' passages quoted';
    if (res.kind === 'owner') return 'Teo\'s own answer';
    if (res.kind === 'salary' || res.kind === 'ask-teo') return 'Only Teo answers this';
    if (res.kind === 'blocked') return 'Not a question about his work';
    return 'Not in the sources';
  }

  function capsule(res) {
    var wrap = el('div', 'iv-think');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.setAttribute('data-kind', res.kind);
    var grid = el('span', 'iv-dots');
    var cols = Math.ceil(index.n / ROWS);
    grid.style.setProperty('--cols', cols);
    var dots = [];
    for (var i = 0; i < cols * ROWS; i++) {
      var d = el('i');
      if (i >= index.n) d.className = 'is-empty';
      grid.appendChild(d);
      dots.push(d);
    }
    var word = el('span', 'iv-word');
    wrap.appendChild(grid);
    wrap.appendChild(word);

    var search = res.trace.steps.filter(function (s) { return s.step === 'search'; })[0];
    var level = {};
    var kept = {};
    if (search) {
      var top = Math.max(search.all.length ? search.all[0].score : 0, 4);
      search.all.forEach(function (h) { level[h.p.id] = h.score / top; });
    }
    if (res.kind === 'passages') res.items.forEach(function (it) { kept[it.p.id] = true; });

    // Dots run column by column, top to bottom, so the scan sweeps left to right.
    function dotFor(docIndex) { var c = Math.floor(docIndex / ROWS); var r = docIndex % ROWS; return dots[r * cols + c]; }
    function settle(docIndex) {
      var d = dotFor(docIndex);
      var id = index.docs[docIndex].p.id;
      d.style.setProperty('--o', (0.16 + 0.6 * Math.min(1, level[id] || 0)).toFixed(2));
      d.classList.remove('is-head');
      if (kept[id]) d.classList.add('is-on');
    }

    function play(done) {
      if (reduceMotion) { settleAll(); done(); return; }
      wrap.classList.add('is-busy');
      word.textContent = 'Checking the question';
      if (!search) {
        setTimeout(function () { finish(); }, 360);
        return;
      }
      setTimeout(function () {
        word.textContent = 'Searching ' + index.n + ' passages';
        var col = 0;
        var timer = setInterval(function () {
          if (col > 0) for (var r = 0; r < ROWS; r++) { var prev = (col - 1) * ROWS + r; if (prev < index.n) settle(prev); }
          if (col === cols) { clearInterval(timer); setTimeout(finish, 140); return; }
          for (var r2 = 0; r2 < ROWS; r2++) { var cur = col * ROWS + r2; if (cur < index.n) dotFor(cur).classList.add('is-head'); }
          col++;
        }, STEP_MS);
      }, 220);
      function finish() {
        wrap.classList.remove('is-busy');
        word.textContent = finalLabel(res);
        done();
      }
    }
    function settleAll() {
      for (var k = 0; k < index.n; k++) settle(k);
      word.textContent = finalLabel(res);
    }
    return { el: wrap, play: play, settle: settleAll };
  }

  // Compact layouts (tablet and phone) show an idle readout instead of the example, so the input sits
  // right under the name.
  function idle() {
    var wrap = el('div', 'iv-think iv-idle');
    wrap.setAttribute('aria-hidden', 'true');
    var grid = el('span', 'iv-dots');
    var cols = Math.ceil(index.n / ROWS);
    grid.style.setProperty('--cols', cols);
    for (var i = 0; i < cols * ROWS; i++) grid.appendChild(el('i', i >= index.n ? 'is-empty' : null));
    wrap.appendChild(grid);
    wrap.appendChild(el('span', 'iv-word', 'Ready. Ask about his work'));
    return wrap;
  }

  var busy = false;
  function run(q, box, animate, done) {
    var res = R.answer(index, owner, q);
    var cap = capsule(res);
    box.appendChild(cap.el);
    var go = animate ? cap.play : function (cb) { cap.settle(); cb(); };
    go(function () { box.appendChild(render(res)); if (done) done(); });
  }

  function ask(text) {
    var q = String(text || '').trim().slice(0, 200);
    if (!q || !index || busy) return;
    busy = true;
    card.classList.add('has-asked');
    var old = log.querySelector('.iv-idle');
    if (old) old.remove();
    var qEl = el('p', 'iv-q', q);
    log.appendChild(qEl);
    // While the readout plays the question sits at the bottom of the log; once the answer is in, the
    // question moves to the top so the answer reads from its start. Compact layouts scroll the page.
    var behavior = reduceMotion ? 'auto' : 'smooth';
    run(q, log, !reduceMotion, function () {
      busy = false;
      if (wide.matches) log.scrollTo({ top: qEl.offsetTop - 8, behavior: behavior });
    });
    // run() has appended the readout by now; the answer follows when it finishes.
    if (wide.matches) { if (busy) log.scrollTop = log.scrollHeight; }
    else qEl.scrollIntoView({ block: 'nearest', behavior: behavior });
  }

  function example() {
    var box = el('div', 'iv-ex');
    box.appendChild(el('p', 'iv-label', 'Example'));
    box.appendChild(el('p', 'iv-q', EXAMPLE));
    log.appendChild(box);
    log.appendChild(idle());
    // Played once, only where it is visible and motion is welcome; otherwise shown settled.
    if (reduceMotion || !wide.matches) { run(EXAMPLE, box, false); return; }
    busy = true;
    setTimeout(function () { run(EXAMPLE, box, true, function () { busy = false; }); }, 700);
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
      return load().then(example);
    }
  };
})();
