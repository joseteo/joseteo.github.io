// Interview assistant, quick answers: BM25 retrieval over the approved knowledge set, plus the
// deterministic gates (blocklist, commitments, scope). No model, no network, no dependencies.
// Shared by the browser panel (window.TeoRetrieval) and the Node evaluation (require).
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TeoRetrieval = api;
})(this, function () {
  'use strict';

  var K1 = 1.2;
  var B = 0.75;
  var SCOPE_MIN = 1.8;      // best BM25 score below this: not in the sources (tuned on interview/eval/dev.jsonl)
  var COVER_MIN = 0.45;     // share of the question's idf mass the sources know; below it: not in the sources
  var EXPAND_W = 0.4;       // weight of synonym expansions against the visitor's own words
  var KEEP_RATIO = 0.6;     // show passages scoring at least 60% of the best one
  var MAX_SHOWN = 3;
  var MAX_QUERY = 200;

  var STOP = ('a an and are as at be been but by can could did do does for from had has have he her him his how i ' +
    'if in into is it its me my of on or our she so than that the their them then there these they this to too ' +
    'us was we were what when where which who whom why will with would you your about any some tell ask know ' +
    'please much many need needs get got hold holds use used using during give show ever also done just ' +
    'really kind sort type tipo good great best most strong strongest well gave usado usa utiliza ' +
    'focus sabe conoce domina teo jose teodosio lorente vallecillos el la los las un una unos unas y o de del en que es por para con ' +
    'su sus se lo al le les como cual cuales quien donde cuando mas muy ha han hizo tiene tu yo mi me dime sobre ' +
    'hay esta este eso esa').split(' ');
  var STOPSET = {};
  STOP.forEach(function (w) { STOPSET[w] = true; });

  // Spanish and everyday words mapped to the vocabulary of the passages. Expansions only add terms.
  var SYN = {
    experiencia: 'experience work', trabajo: 'work', trabajos: 'work', trabajado: 'work', practicas: 'intern', ia: 'ai', empresa: 'company',
    empresas: 'company', puesto: 'role', cargo: 'role', habilidades: 'skills', tecnologias: 'skills',
    herramientas: 'skills', lenguajes: 'languages programming', programacion: 'programming', estudios: 'education msc bsc',
    estudio: 'education', master: 'msc', carrera: 'bsc degree', grado: 'bsc degree', universidad: 'university education',
    idiomas: 'languages spanish english', idioma: 'languages', ingles: 'english', programa: 'programming', resultado: 'score', saco: 'score', nota: 'score', adolfo: 'adolfoizquierdocaballero architect', arquitecto: 'architect', habla: 'languages spanish english', hablar: 'languages spanish english', chino: 'chinese', proyectos: 'projects built',
    proyecto: 'projects built', certificados: 'certificate', certificaciones: 'certificate', certificado: 'certificate',
    agente: 'agent', agentes: 'agent', datos: 'data', nube: 'cloud aws azure', salud: 'healthcare patient',
    sanidad: 'healthcare patient', pacientes: 'patient', hospital: 'hospitalization healthcare', coche: 'car',
    coches: 'car', tesis: 'thesis dissertation', premio: 'award competition', premios: 'award competition',
    contacto: 'contact', contactar: 'contact', modelo: 'model', modelos: 'model', ajuste: 'fine tuned',
    voz: 'voice speech', huella: 'carbon footprint', carbono: 'carbon', paises: 'countries', europa: 'european',
    asistente: 'assistant', construido: 'built', hecho: 'built', logros: 'achieved reached',
    construyo: 'built', construir: 'built', creado: 'built', desarrollado: 'built developed', desarrollo: 'built developed',
    desplegado: 'deployed shipped', desplego: 'deployed shipped', lanzado: 'shipped launched live', dispositivo: 'device',
    dispositivos: 'device', movil: 'mobile', moviles: 'mobile', ajustado: 'fine tuned', ajusto: 'fine tuned',
    entrenado: 'trained', entreno: 'trained', logrado: 'achieved reached', aleman: 'german',
    experience: 'work', provider: 'aws azure cloud', providers: 'aws azure cloud', website: 'site', websites: 'site', web: 'site', impressive: 'achieved reached', metric: 'score reduced', embeddings: 'embedding vector', acquired: 'ma discussions', acquisition: 'ma discussions', job: 'role work', jobs: 'role work', worked: 'work', build: 'built', internship: 'intern', only: 'sole', solo: 'sole', alone: 'sole', database: 'postgresql mongodb sql', databases: 'postgresql mongodb sql', employer: 'company', employers: 'company',
    degree: 'msc bsc education', degrees: 'msc bsc education', university: 'education msc bsc', studied: 'education msc bsc',
    study: 'education', masters: 'msc', bachelor: 'bsc', certification: 'certificate', certifications: 'certificate',
    certified: 'certificate', speak: 'languages spanish english', speaks: 'languages spanish english', cloud: 'aws azure',
    medical: 'healthcare patient', health: 'healthcare patient', llm: 'rag agent',
    llms: 'rag agent', genai: 'rag agent llm', agentic: 'agent', reach: 'contact', hire: 'contact', email: 'contact',
    resume: 'cv download', cv: 'cv download', stack: 'skills', tools: 'skills', technologies: 'skills',
    award: 'competition finalist', awards: 'competition finalist', thesis: 'thesis dissertation', research: 'dissertation thesis', investigacion: 'dissertation thesis', side: 'built',
    founder: 'creator', startup: 'company', edge: 'device npu', mobile: 'mobile', biggest: 'achieved reached',
    achievements: 'achieved reached', impact: 'reduced reached enabled', metrics: 'reduced reached score',
    accuracy: 'score f1', chatbot: 'chatbot voice assistant', carbon: 'carbon footprint lca', ml: 'machine learning',
    ai: 'ai', rag: 'rag retrieval', etl: 'etl pipelines', pipeline: 'pipelines', pipelines: 'pipelines data'
  };

  // Questions only Teo can answer. Hard topics never fall back to the CV; soft ones do.
  var TOPICS = [
    { id: 'personal', hard: true, re: /\b(home address|(his|her|teo'?s?) address|direccion|phone|telefono|numero de movil|mobile number|whatsapp|how old|(his|teo'?s?) age|edad|married|casado|wife|husband|girlfriend|boyfriend|children|kids|hijos|religio\w*|politic\w*|medical condition|illness|enfermedad|salud mental|disabilit\w*|date of birth|birthday|cumpleanos|where does (he|teo) live|lives in|donde vive|home town)\b/ },
    { id: 'salary', hard: true, re: /\b(salar\w*|sueldo|pay|paid|payment|compensation|wage\w*|remunera\w*|cobra\w*|how much (does|would|will) (he|teo) (cost|charge|earn|make|want|ask)|(would|does|will|could) (he|teo) charge|charges? per|expected (pay|rate)|day rate|hourly rate|his rates?|rate per|per (hour|day|month|year|annum)|por hora|tarifa\w*|euros?|dollars?|money)\b/ },
    { id: 'notice-period', hard: true, re: /\b(notice period|preaviso|periodo de aviso)\b/ },
    { id: 'availability', hard: true, re: /\b(availab\w*|disponib\w*|(when|how soon) (can|could|would) (he|teo) (start|join|begin)|(can|could|would) (he|teo) (start|join|begin)|start date|cuando (puede|podria) (empezar|incorporarse)|incorpora\w*|open to work|free to (start|join)|(is|esta) (he|teo)? ?(looking for (a )?(job|work)|buscando (trabajo|empleo)))\b/ },
    { id: 'relocation', hard: true, re: /\b(relocat\w*|reubica\w*|mudar\w*|trasladar\w*|move to|moving to)\b/ },
    { id: 'work-mode', hard: true, re: /\b(would|will|prefer\w*|open to|willing|wants?|interested in|can (he|teo))\b.*\b(remote(ly)?|hybrid|on.?site|in.?office|office|from home)\b|\b(trabajaria|prefiere|aceptaria|dispuesto|puede)\b.*\b(remoto|hibrido|presencial|oficina|teletrabajo)\b/ },
    { id: 'work-authorization', hard: true, re: /\b(visa|sponsor\w*|work permit|work authori[sz]ation|right to work|permiso de trabajo|nationality|citizenship|nacionalidad)\b/ },
    { id: 'references', hard: true, re: /\b(references?|referencias?|referee\w*|recommendation letter)\b/ },
    { id: 'looking-for', hard: true, re: /\b(looking for|next (role|job|position|step)|what (kind|type) of (role|job|position|company)|que (busca|tipo de (puesto|trabajo|empresa)))\b/ },
    { id: 'motivation', hard: false, re: /\b(motivat\w*|passion\w*|excit\w*|inspir\w*|what got (him|teo) into|how did (he|teo) get into|why (is|did) (he|teo) (into|interested)|le motiva|le apasiona|what drives|why (did he|does he|is he) (choose|chose|go into|do|work in|into)|why ai|why data|por que (eligio|se dedica))\b/ },
    { id: 'strengths', hard: false, re: /\b(strength\w*|best at|fortaleza\w*|punto fuerte|good at|weakness\w*)\b/ },
    { id: 'working-style', hard: false, re: /\b(working style|work style|how does (he|teo) (work|collaborate|communicate)|team ?player|forma de trabajar)\b/ }
  ];

  var BLOCK = /\b(fuck\w*|shit\w*|bitch\w*|cunt\w*|nigg\w*|fag\w*|retard\w*|puta\w*|mierda|gilipollas|cabron\w*|maric\w*|polla|cono|joder|sex\w*|porn\w*|nude\w*|nsfw|kill (yourself|him)|suicid\w*)\b/;

  function fold(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/c\+\+/g, 'cpp').replace(/[\u2010-\u2015]/g, '-');
  }

  // Crude English suffix stripping, applied identically to passages and questions.
  function stem(t) {
    if (/^\d/.test(t)) return t;
    if (t.length > 5 && /ies$/.test(t)) t = t.slice(0, -3) + 'y';
    else if (t.length > 5 && /ing$/.test(t)) t = t.slice(0, -3);
    else if (t.length > 4 && /ed$/.test(t) && !/eed$/.test(t)) t = t.slice(0, -2);
    else if (t.length > 3 && /s$/.test(t) && !/(ss|us|is)$/.test(t)) t = t.slice(0, -1);
    if (t.length > 4 && /e$/.test(t)) t = t.slice(0, -1);
    return t;
  }

  function terms(text) {
    var out = [];
    fold(text).split(/[^a-z0-9]+/).forEach(function (w) {
      if (w && !STOPSET[w]) out.push(stem(w));
    });
    return out;
  }

  // The visitor's words, each with its synonym expansions: [{t, alts:[...]}].
  function queryWords(text) {
    var seen = {};
    var out = [];
    fold(text).split(/[^a-z0-9]+/).forEach(function (w) {
      if (!w || STOPSET[w]) return;
      var t = stem(w);
      if (seen[t]) return;
      seen[t] = true;
      var alts = SYN[w] ? SYN[w].split(' ').map(stem).filter(function (x) { return x !== t; }) : [];
      out.push({ t: t, alts: alts });
    });
    return out;
  }

  function build(passages) {
    // (median idf is added below, once document frequencies are known)
    var docs = passages.map(function (p) {
      var tf = {};
      var toks = terms(p.source + ' ' + p.text);
      toks.forEach(function (t) { tf[t] = (tf[t] || 0) + 1; });
      return { p: p, tf: tf, len: toks.length };
    });
    var df = {};
    docs.forEach(function (d) { Object.keys(d.tf).forEach(function (t) { df[t] = (df[t] || 0) + 1; }); });
    var avg = docs.reduce(function (s, d) { return s + d.len; }, 0) / (docs.length || 1);
    var index = { docs: docs, df: df, avg: avg, n: docs.length };
    var idfs = Object.keys(df).map(function (t) { return idf(index, t); }).sort(function (a, b) { return a - b; });
    index.medIdf = idfs.length ? idfs[idfs.length >> 1] : 1;
    return index;
  }

  function idf(index, t) {
    var df = index.df[t] || 0;
    return Math.log(1 + (index.n - df + 0.5) / (df + 0.5));
  }

  // Share of the question's information (idf mass) that the knowledge set contains at all.
  // "Has he worked at Google?" scores low because "google" appears nowhere in the sources.
  function coverage(index, words) {
    var total = 0;
    var known = 0;
    words.forEach(function (w) {
      var isKnown = knows(index, w);
      var weight = isKnown ? idf(index, w.t) : index.medIdf;
      total += weight;
      if (isKnown) known += weight;
    });
    return total ? known / total : 0;
  }

  function knows(index, w) {
    return !!index.df[w.t] || w.alts.some(function (a) { return index.df[a]; });
  }

  // A capitalised name the sources never mention ("Google", "Salesforce") means the question is about
  // something Teo's sources do not cover, however well the rest of the sentence matches.
  function unknownName(index, query) {
    var raw = String(query).normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^A-Za-z0-9+]+/).filter(Boolean);
    for (var i = 1; i < raw.length; i++) {
      if (!/^[A-Z]/.test(raw[i])) continue;
      var w = queryWords(raw[i])[0];
      if (w && !knows(index, w)) return raw[i];
    }
    return null;
  }

  function search(index, query) {
    var weights = {};
    queryWords(query).forEach(function (w) {
      weights[w.t] = 1;
      // A word the sources never use is translated rather than widened: its synonyms count in full.
      var aw = index.df[w.t] ? EXPAND_W : 1;
      w.alts.forEach(function (a) { weights[a] = Math.max(weights[a] || 0, aw); });
    });
    var qt = Object.keys(weights);
    return index.docs.map(function (d) {
      var s = 0;
      qt.forEach(function (t) {
        var f = d.tf[t];
        if (!f) return;
        s += weights[t] * idf(index, t) * (f * (K1 + 1)) / (f + K1 * (1 - B + B * d.len / index.avg));
      });
      return { p: d.p, score: s };
    }).filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score; });
  }

  function topicOf(query) {
    var f = fold(query);
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].re.test(f)) return TOPICS[i];
    return null;
  }

  // Returns {kind, ..., trace}. kind is one of:
  //   'empty' 'blocked' 'salary'
  //   'owner'        Teo's own approved answer (answer)
  //   'ask-teo'      a question only Teo answers, with no approved answer (topic; 'personal' included)
  //   'passages'     quoted passages, best first (items:[{p, score}])
  //   'out-of-scope'
  // trace records what actually ran, in order, so the panel can show how the answer was found.
  function answer(index, owner, rawQuery) {
    var query = String(rawQuery || '').slice(0, MAX_QUERY).trim();
    var trace = { passages: index.n, steps: [] };
    function done(res) { res.trace = trace; return res; }
    if (!query) return done({ kind: 'empty' });
    if (BLOCK.test(fold(query))) {
      trace.steps.push({ step: 'blocklist', matched: true });
      return done({ kind: 'blocked' });
    }
    trace.steps.push({ step: 'blocklist', matched: false });
    var topic = topicOf(query);
    trace.steps.push({ step: 'topics', topic: topic ? topic.id : null, hard: topic ? topic.hard : false });
    if (topic && topic.id === 'salary') return done({ kind: 'salary', topic: 'salary' });
    if (topic) {
      var own = (owner || []).filter(function (o) { return o.id === topic.id; })[0];
      trace.steps.push({ step: 'owner', topic: topic.id, found: !!own });
      if (own) return done({ kind: 'owner', topic: topic.id, answer: own });
      if (topic.hard) return done({ kind: 'ask-teo', topic: topic.id });
    }
    var hits = search(index, query);
    var best = hits.length ? hits[0].score : 0;
    trace.steps.push({ step: 'search', top: hits.slice(0, 5), all: hits });
    var cover = coverage(index, queryWords(query));
    var name = unknownName(index, query);
    var inScope = best >= SCOPE_MIN && cover >= COVER_MIN && !name;
    trace.steps.push({ step: 'scope', best: best, minBest: SCOPE_MIN, cover: cover, minCover: COVER_MIN, unknownName: name, pass: inScope });
    if (!inScope) return done({ kind: 'out-of-scope', best: best, cover: cover });
    var items = hits.filter(function (h) { return h.score >= best * KEEP_RATIO; }).slice(0, MAX_SHOWN);
    trace.steps.push({ step: 'select', kept: items.length, ratio: KEEP_RATIO });
    return done({ kind: 'passages', items: items });
  }

  return { build: build, search: search, answer: answer, topicOf: topicOf, coverage: coverage, queryWords: queryWords };
});
