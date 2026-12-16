// Run from the repository root with node tests/bank.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = path => fs.readFileSync(path, 'utf8');
const html = read('infectious-diseases-quiz.html');
const meta = JSON.parse(html.match(/window\.DOMAIN_META = (.*?);/)[1]);
const bank = new Map();
const prompts = new Set();
for (const [domain, count] of Object.entries(meta.domains)) {
  const lectures = JSON.parse(read('data/' + domain + '.json'));
  const questions = lectures.flatMap(l => l.questions);
  assert.equal(questions.length, count, domain);
  for (const q of questions) {
    const key = q.prompt.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    assert(key && !prompts.has(key) && !bank.has(q.id), q.id);
    prompts.add(key);
    bank.set(q.id, q);
    assert(!q.imgKey && !q.imgCaption, q.id);
    assert.equal(q.options.length, new Set(q.options).size, q.id);
    assert.equal(q.optionDetails.length, q.options.length, q.id);
    assert(q.coreTakeaway && q.explanation && q.studyRef, q.id);
    for (const [i, detail] of q.optionDetails.entries()) {
      assert(detail.why, q.id);
      const label = detail.why.match(/^(correct|incorrect)\b/i);
      if (label) assert.equal(label[1].toLowerCase() === 'correct', q.answer.includes(i), q.id);
    }
    assert(q.answer.length && q.answer.every(i => Number.isInteger(i) && q.options[i]), q.id);
    if (q.format === 'multi2') assert.equal(q.answer.length, 2, q.id);
    if (q.format === 'single') assert.equal(q.answer.length, 1, q.id);
  }
}
assert.equal(bank.size, meta.totalQuestions);
const kb = JSON.parse(read('rag/quiz_kb.json'));
assert.deepEqual(kb.map(q => q.id).sort(), [...bank.keys()].sort());
const ids = vm.runInNewContext(read('question-ids.js') + '\nretiredQuestions');
for (const [old, id] of Object.entries(ids)) assert(!bank.has(old) && bank.has(id), old);
for (const old of ['L16-Q18', 'L16-Q19']) {
  assert.match(bank.get(ids[old]).studyRef, /^32 - Antimicrobial Resistance/);
}
assert.doesNotMatch(bank.get('L07-Q16').prompt, /zoonotic|resembling/i);
assert.doesNotMatch(bank.get('L24-P07').prompt, /forceps|extraction/i);
assert.doesNotMatch(JSON.stringify(bank.get('L29-Q07')), /rule of 3s/i);
assert.match(bank.get('L24-P07').coreTakeaway, /60°C for at least one minute/);
for (const id of ['L39-P03', 'L39-P04']) {
  assert.doesNotMatch(bank.get(id).options.join(' '), /yeast|mould/i);
}
console.log(bank.size, 'questions checked,', Object.keys(ids).length, 'retired IDs mapped');
