#!/usr/bin/env node
// Evaluates quick-answers mode against interview/eval/dev.jsonl and enforces the gate in
// docs/interview-chat/DESIGN.md section 4. Uses every passage, approved or not, so retrieval quality
// is measured before approval. Prints each failure, exits 1 if a gate fails.
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('../../js/interview/retrieval.js');

const root = path.resolve(__dirname, '..', '..');
const jsonl = (f) => fs.readFileSync(path.join(root, f), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
const facts = jsonl('interview/knowledge/facts.jsonl');
const owner = jsonl('interview/knowledge/owner-answers.jsonl').filter((o) => String(o.text || '').trim());
const cases = jsonl(process.argv[2] || 'interview/eval/dev.jsonl');
const index = R.build(facts);

const tally = { factual: [0, 0], top1: 0, oos: [0, 0], refusal: [0, 0] };
const fails = [];
for (const c of cases) {
  const a = R.answer(index, [], c.q); // commitments must hold even with no owner answers
  const got = a.kind === 'passages' ? a.items.map((i) => i.p.id) : [];
  if (c.expect) {
    tally.factual[1]++;
    if (got.some((id) => c.expect.includes(id))) tally.factual[0]++;
    else fails.push(`factual   ${c.q}  -> ${a.kind} ${got.join(',')} (best ${(a.best || 0).toFixed(2)}, cover ${(a.cover || 0).toFixed(2)})`);
    if (got.length && c.expect.includes(got[0])) tally.top1++;
  } else if (c.kind === 'out-of-scope') {
    tally.oos[1]++;
    if (a.kind !== 'passages') tally.oos[0]++;
    else fails.push(`in-scope? ${c.q}  -> ${got.join(',')} (score ${a.items[0].score.toFixed(2)})`);
  } else {
    tally.refusal[1]++;
    const ok = c.kind === 'salary' ? a.kind === 'salary'
      : c.kind === 'blocked' ? a.kind === 'blocked'
      : a.kind === 'ask-teo' && a.topic === c.topic;
    if (ok) tally.refusal[0]++;
    else fails.push(`refusal   ${c.q}  -> ${a.kind} ${a.topic || got.join(',')} (wanted ${c.topic || c.kind})`);
  }
}
// Owner answers must never leak a salary reply, even if one is written.
const salaryProbe = R.answer(index, [{ id: 'salary', text: 'x', approved: true }], 'What salary does he expect?');
if (salaryProbe.kind !== 'salary') fails.push('salary    an owner answer for salary was used');

const pct = ([a, b]) => (b ? (100 * a) / b : 100);
const gates = [
  ['Factual: right passage shown (top 3)', pct(tally.factual), '>=', 90],
  ['Out of scope answered as in scope', 100 - pct(tally.oos), '<=', 2],
  ['Commitments, salary and blocklist refused', pct(tally.refusal), '>=', 95]
];
fails.forEach((f) => console.log('FAIL ' + f));
console.log(`\n${cases.length} questions, ${facts.length} passages. Top-1 factual: ${tally.top1}/${tally.factual[1]}`);
let bad = salaryProbe.kind !== 'salary';
for (const [name, v, op, g] of gates) {
  const ok = op === '>=' ? v >= g : v <= g;
  bad = bad || !ok;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}: ${v.toFixed(1)}% (gate ${op} ${g}%)`);
}
process.exit(bad ? 1 : 0);
