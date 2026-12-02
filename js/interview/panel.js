// Interview assistant panel, quick-answers mode. Loaded by home.js only when the visitor opens it.
// Every string from the knowledge set or the visitor goes in through textContent, never as HTML.
(function () {
  'use strict';
  var R = window.TeoRetrieval;
  var dialog = document.getElementById('interview');
  var log = document.getElementById('iv-log');
  var form = document.getElementById('iv-form');
  var input = document.getElementById('iv-q');
  var submit = form.querySelector('button[type="submit"]');
  var foot = document.getElementById('iv-foot');
  var index = null;
  var owner = [];
  var trigger = null;
  var loading = null;
  var closedByLink = false;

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
      loading = null;
      var a = el('div', 'iv-a');
      a.appendChild(el('p', 'iv-msg', 'The assistant could not load. The CV and the sections of this page have the same information.'));
      log.appendChild(a);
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

  function ask(text) {
    var q = String(text || '').trim().slice(0, 200);
    if (!q || !index) return;
    document.getElementById('iv-suggest').hidden = true; // suggestions only on the empty first view
    log.appendChild(el('p', 'iv-q', q));
    log.appendChild(render(R.answer(index, owner, q)));
    log.scrollTop = log.scrollHeight;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    ask(input.value);
    input.value = '';
  });
  document.getElementById('iv-suggest').addEventListener('click', function (e) {
    var b = e.target.closest('.iv-chip');
    if (b) { ask(b.textContent); input.focus(); }
  });
  dialog.addEventListener('click', function (e) {
    // Backdrop click, the close button, or a link to a section of this page closes the panel.
    var link = e.target.closest('a[href^="#"]');
    closedByLink = !!link;
    if (e.target === dialog || e.target.closest('[data-iv-close]') || link) dialog.close();
  });
  dialog.addEventListener('close', function () {
    // Focus goes back to the button that opened the panel, unless the visitor followed a source link.
    if (trigger && !closedByLink) trigger.focus();
    closedByLink = false;
  });

  window.TeoInterview = {
    open: function (from) {
      trigger = from || null;
      if (!dialog.open) dialog.showModal();
      load().then(function () { if (!input.disabled) input.focus(); });
    }
  };
})();
